"""Rebuild the application-only Form ZIP in a fresh folder; preserve sealed inputs."""
from pathlib import Path
import argparse
import importlib.util
import json
import os
import re
import shutil
import subprocess
import sys

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location('submission', Path(__file__).with_name('package-source-submission.py'))
submission = importlib.util.module_from_spec(spec)
spec.loader.exec_module(submission)
pkg = submission.pkg


def reproduce(delivery, extraction):
    delivery, dest = Path(delivery).resolve(), Path(extraction).resolve()
    if (delivery / 'source-reproduction.json').exists():
        raise ValueError('Preserve the existing receipt; use a new delivery for another run')
    verified = submission.extract(delivery, dest)
    node = shutil.which('node')
    if not node:
        raise ValueError('Node.js is required')
    npm = Path(node).parent / 'node_modules/npm/bin/npm-cli.js'
    env = {**os.environ, 'TZ': 'Asia/Ho_Chi_Minh', 'FRI_TEST_HIDDEN': '1'}
    env.pop('FRI_TEST_EXE', None)
    env.pop('ELECTRON_RUN_AS_NODE', None)
    logs = delivery / 'verification'
    logs.mkdir()
    result = {
        'status': 'RUNNING', 'startedAt': pkg.now(), 'sourceCommit': verified['sourceCommit'],
        'sourceScope': 'application-only', 'archiveSHA256': verified['sha256'],
        'extraction': str(dest), 'commands': [], 'archiveVerification': verified,
        'websitePresent': (dest / 'website').exists(), 'submitted': False,
    }

    def run(command, extra=None, timeout=600):
        args = command
        if command[0] == 'npm' and os.name == 'nt':
            args = [node, str(npm), *command[1:]]
        item = {'command': subprocess.list2cmdline(command), 'environment': extra or {}, 'startedAt': pkg.now()}
        result['commands'].append(item)
        logfile = logs / f'{len(result["commands"]):02d}.log'
        print('RUN', item['command'], flush=True)
        with logfile.open('w', encoding='utf-8') as stream:
            process = subprocess.run(args, cwd=dest, env={**env, **(extra or {})}, stdout=stream, stderr=subprocess.STDOUT, timeout=timeout)
        text = logfile.read_text(encoding='utf-8', errors='replace')
        item.update(exitCode=process.returncode, finishedAt=pkg.now(), log=logfile.relative_to(delivery).as_posix())
        for key in ['pass', 'fail']:
            if count := re.search(r'^[#ℹ]\s+' + key + r'\s+(\d+)', text, re.M):
                item[key] = int(count.group(1))
        if process.returncode:
            raise RuntimeError(item['command'] + ' failed; inspect ' + str(logfile))

    try:
        assert not result['websitePresent'], 'This must be the app source ZIP, without website/'
        for directory in ['preview', 'tests', 'desktop']:
            run(['npm', 'ci', '--prefix', directory, '--no-audit', '--no-fund'])
            if (dest / directory / 'node_modules').is_symlink():
                raise ValueError('Dependencies must belong to the fresh extraction')
        run(['npm', 'exec', '--prefix', 'tests', '--', 'playwright', 'install', 'chromium'])
        run(['node', 'desktop/node_modules/electron/install.js'])
        run(['node', '--test', 'desktop/scripts/build-dependency.test.cjs'])
        run(['node', 'preview/build.mjs'])
        run(['node', 'desktop/prepare.cjs'])
        run(['node', '--test', '--test-concurrency=1', 'preview/source-safety.test.cjs', 'preview/source-lifecycle.test.cjs', 'preview/source-actions.test.cjs', 'preview/backup.test.cjs', 'preview/browser-store.test.cjs'])
        run(['node', '--test', 'preview/inline-capture.test.cjs', 'preview/inline-edit.test.cjs', 'preview/inline-message-corpus.test.cjs'])
        run(['node', '--test', 'desktop/core.test.cjs', 'desktop/storage-durability.test.cjs', 'desktop/updates.test.cjs'])
        run(['node', 'extension/build.mjs'])
        run(['node', 'apple/Tools/rebuild-handoff.cjs', 'check'])
        run(['node', 'apple/Tools/verify-shared-source-bridge.cjs'])
        run(['node', 'apple/Tools/verify-native-sources.cjs'])
        run([sys.executable, '-m', 'unittest', 'discover', '-s', 'scripts', '-p', 'source_submission_test.py'])
        if os.name == 'nt':
            run(['npm', 'run', 'pack', '--prefix', 'desktop', '--', '--publish', 'never'])
            executable = dest / 'dist/win-unpacked/FRI.exe'
            if not executable.is_file():
                raise ValueError('Fresh Windows build absent')
            result['freshWindowsExecutable'] = {'path': str(executable), 'sha256': pkg.file_sha(executable)}
            run(['node', '--test', '--test-concurrency=1', '--test-name-pattern=native window|Day forms', 'desktop/desktop.test.cjs', 'desktop/inline-ui.integration.test.cjs'], {'FRI_TEST_EXE': str(executable)})
        else:
            result['windowsBuild'] = 'NOT RUN: requires Windows; native Apple instructions are in apple/Handoff/day-0.13.2/'
        frozen = pkg.read(dest / 'tests/fixtures/momo-ai/frozen-manifest.json')
        if pkg.file_sha(dest / 'tests/fixtures/momo-ai/corpus.json') != frozen['corpusSha256']:
            raise ValueError('Frozen OCR corpus changed')
        source = dest / 'desktop/test-results/inline-ui/receipt.json'
        if source.exists():
            shutil.copyfile(source, logs / 'fresh-windows-ui.json')
        submission.verify(delivery)
        result.update(status='PASS', frozenCorpusSHA256=frozen['corpusSha256'])
        result['scope'] = 'Fresh npm ci and app renderer build without website sources; parser, storage and lifecycle tests; extension build; Apple source/resource integrity; on Windows, a new unpacked desktop build with isolated IPC/persistence and Day form UI tests.'
        result['limits'] = ['Native macOS/iOS execution belongs to the Mac handoff.', 'Real Zalo acceptance and the published NSIS have separate receipts; they are not inferred from this source rebuild.', 'No Form upload, deployment, personal data or hosted inference.']
    except Exception as error:
        result.update(status='FAIL', failure=str(error))
        raise
    finally:
        result['finishedAt'] = pkg.now()
        pkg.write(delivery / 'source-reproduction.json', result)
        print(json.dumps({'status': result['status'], 'commands': len(result['commands']), 'failure': result.get('failure')}), flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--delivery', required=True)
    parser.add_argument('--extraction', required=True)
    args = parser.parse_args()
    reproduce(args.delivery, args.extraction)
