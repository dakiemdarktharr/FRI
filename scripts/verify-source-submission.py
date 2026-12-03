"""Reproduce the Form source ZIP in a new directory; preserve all sealed inputs."""
from pathlib import Path
import argparse
import importlib.util
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import time
import urllib.request

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('submission', Path(__file__).with_name('package-source-submission.py'))
submission = importlib.util.module_from_spec(spec)
spec.loader.exec_module(submission)
pkg = submission.pkg


def reproduce(delivery, extraction):
    delivery, dest = Path(delivery).resolve(), Path(extraction).resolve()
    if (delivery / 'source-reproduction.json').exists():
        raise ValueError('A receipt already exists; preserve it and use a new delivery for another run')
    verified = submission.extract(delivery, dest)
    node = shutil.which('node')
    if not node:
        raise ValueError('Node.js is required')
    npm = Path(node).parent / 'node_modules/npm/bin/npm-cli.js'
    env = {**os.environ, 'VERCEL_GIT_COMMIT_SHA': verified['sourceCommit'], 'TZ': 'Asia/Ho_Chi_Minh'}
    logs = delivery / 'verification'
    logs.mkdir()
    result = {
        'status': 'RUNNING', 'startedAt': pkg.now(), 'sourceCommit': verified['sourceCommit'],
        'archiveSHA256': verified['sha256'], 'extraction': str(dest), 'commands': [],
        'archiveVerification': verified, 'websiteMediaUnchanged': False,
        'mediaEdited': False, 'submitted': False, 'published': False,
    }

    def run(command, extra=None, timeout=600):
        args = command
        if command[0] == 'npm' and os.name == 'nt':
            args = [node, str(npm), *command[1:]]
        item = {'command': subprocess.list2cmdline(command), 'environment': extra or {}, 'startedAt': pkg.now()}
        result['commands'].append(item)
        logfile = logs / f'{len(result["commands"]):02d}.log'
        print('RUN', item['command'], json.dumps(extra or {}), flush=True)
        with logfile.open('w', encoding='utf-8') as stream:
            process = subprocess.run(args, cwd=dest, env={**env, **(extra or {})}, stdout=stream, stderr=subprocess.STDOUT, timeout=timeout)
        text = logfile.read_text(encoding='utf-8', errors='replace')
        item.update(exitCode=process.returncode, finishedAt=pkg.now(), log=logfile.relative_to(delivery).as_posix())
        if count := re.search(r'^[#ℹ]\s+pass\s+(\d+)', text, re.M):
            item['pass'] = int(count.group(1))
        if count := re.search(r'^[#ℹ]\s+fail\s+(\d+)', text, re.M):
            item['fail'] = int(count.group(1))
        if process.returncode:
            raise RuntimeError(item['command'] + ' failed; inspect ' + str(logfile))

    server = None
    try:
        for directory in ['preview', 'website', 'tests', 'desktop']:
            run(['npm', 'ci', '--prefix', directory, '--no-audit', '--no-fund'])
            if (dest / directory / 'node_modules').is_symlink():
                raise ValueError('Dependency directory must belong to the fresh extraction')
        run(['npm', 'exec', '--prefix', 'tests', '--', 'playwright', 'install', 'chromium', 'webkit'])
        run(['node', 'desktop/node_modules/electron/install.js'])
        run(['node', '--test', 'desktop/scripts/build-dependency.test.cjs'])
        run(['node', 'preview/build.mjs'])
        run(['node', 'website/build.mjs'])
        # Run the actual server documented in README, not only the test servers.
        with socket.socket() as sock:
            sock.bind(('127.0.0.1', 0))
            port = sock.getsockname()[1]
        with (logs / 'readme-server.log').open('w', encoding='utf-8') as stream:
            server = subprocess.Popen([node, 'scripts/serve-candidate.cjs'], cwd=dest, env={**env, 'FRI_LOCAL_PORT': str(port)}, stdout=stream, stderr=subprocess.STDOUT)
            origin = f'http://127.0.0.1:{port}'
            for attempt in range(50):
                try:
                    with urllib.request.urlopen(origin + '/build.json', timeout=1) as response:
                        build = json.load(response)
                    break
                except OSError:
                    if server.poll() is not None:
                        raise RuntimeError('README server exited')
                    time.sleep(0.1)
            else:
                raise RuntimeError('README server did not start')
            expected_version = json.loads((dest / 'desktop/package.json').read_text(encoding='utf-8'))['version']
            if build['revision'] != verified['sourceCommit'] or build['windows'] != expected_version:
                raise ValueError('Fresh web build provenance differs')
            http_results = []
            for path in ['/', '/app/', '/ocr/tesseract.min.js', '/ocr/vie.traineddata.gz', '/ocr/eng.traineddata.gz']:
                with urllib.request.urlopen(origin + path, timeout=10) as response:
                    content = response.read()
                    if response.status != 200 or not content:
                        raise ValueError('README HTTP smoke failed: ' + path)
                    http_results.append({'path': path, 'status': response.status, 'bytes': len(content)})
            result['readmeServer'] = {'status': 'PASS', 'build': build, 'responses': http_results}
            for engine in ['chromium', 'webkit']:
                run(['node', 'website/verify-product.cjs'], {'FRI_BROWSER': engine, 'FRI_WEB_URL': origin})
            server.terminate()
            server.wait(timeout=10)
            server = None
        run(['node', '--test', '--test-concurrency=1', 'preview/source-safety.test.cjs', 'preview/source-lifecycle.test.cjs', 'preview/source-actions.test.cjs', 'preview/backup.test.cjs', 'preview/browser-store.test.cjs'])
        run(['node', '--test', 'preview/inline-capture.test.cjs', 'preview/inline-edit.test.cjs', 'preview/inline-message-corpus.test.cjs'])
        run(['node', 'extension/build.mjs'])
        run(['node', '--test', 'tests/inline-capture.test.cjs'])
        run(['node', '--test', 'tests/inline-extension.test.cjs'])
        run(['node', 'apple/Tools/rebuild-handoff.cjs', 'check'])
        run(['node', 'apple/Tools/verify-shared-source-bridge.cjs'])
        run(['node', 'apple/Tools/verify-native-sources.cjs'])
        for engine in ['chromium', 'webkit']:
            for filename in ['verify-source-lifecycle', 'verify-recovery', 'verify-native-source-review']:
                run(['node', 'website/' + filename + '.cjs'], {'FRI_BROWSER': engine})
        frozen = pkg.read(dest / 'tests/fixtures/momo-ai/frozen-manifest.json')
        if pkg.file_sha(dest / 'tests/fixtures/momo-ai/corpus.json') != frozen['corpusSha256']:
            raise ValueError('Frozen OCR corpus changed')
        entries = {e['path']: e for e in pkg.read(delivery / 'source-manifest.json')['entries']}
        for name in submission.WEBSITE_MEDIA:
            if pkg.file_sha(dest / name) != entries[name]['sha256']:
                raise ValueError('Website source video changed during build: ' + name)
        for relative in ['output/momo-implementation-2026-12-02', 'output/apple-source-followup-2026-12-02', 'test-results/first-plan']:
            source = dest / relative
            if source.exists():
                for path in source.iterdir():
                    if path.is_file() and path.suffix in {'.png', '.json'}:
                        target = logs / 'current' / relative / path.name
                        target.parent.mkdir(parents=True, exist_ok=True)
                        shutil.copyfile(path, target)
        submission.verify(delivery)
        result.update(status='PASS', websiteMediaUnchanged=True, frozenCorpusSHA256=frozen['corpusSha256'])
        result['scope'] = 'Fresh npm ci; documented preview/web builds and real README server; actual OCR in Chromium and WebKit; Day parser, real web forms and installed MV3 extension on localhost; lifecycle, restore/concurrency and native-source review UI; portable safety/storage and Apple source/resource checks.'
        result['limits'] = ['No native Xcode execution in this portable source-package check.', 'No installer generation, native Windows rerun or media rendering in this source-package check.', 'No Form upload, deployment, participant contact, hosted inference or personal data.']
    except Exception as error:
        result.update(status='FAIL', failure=str(error))
        raise
    finally:
        if server is not None and server.poll() is None:
            server.terminate()
            server.wait(timeout=10)
        result['finishedAt'] = pkg.now()
        pkg.write(delivery / 'source-reproduction.json', result)
        print(json.dumps({'status': result['status'], 'commands': len(result['commands']), 'failure': result.get('failure')}), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--delivery', required=True)
    parser.add_argument('--extraction', required=True)
    args = parser.parse_args()
    reproduce(args.delivery, args.extraction)
