"""One committed-source ZIP for the MoMo Form, with a strict 100,000,000-byte cap.

No installers, generated evidence, contest film/slides, dependencies or profiles.
Application sources and their build inputs remain byte-identical. The marketing
website and its media are excluded from this application-only submission.
"""
from pathlib import Path, PurePosixPath
import argparse
import importlib.util
import json
import os
import posixpath
import re
import stat
import sys
import zipfile
from urllib.parse import unquote

sys.dont_write_bytecode = True
ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('handoff', ROOT / 'scripts/source-package-common.py')
pkg = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pkg)
MAX_BYTES = 100_000_000
ARCHIVE = 'FRI-MoMo-2026-source.zip'
EXCLUDED_ROOTS = {'artifacts', 'output', 'website'}
EXCLUDED_FILES = {
    'FRI-website.html', 'Dockerfile', 'compose.yaml', '.dockerignore',
    '.github/workflows/web.yml', '.github/workflows/production-smoke.yml',
    'scripts/serve-candidate.cjs', 'tests/inline-capture.test.cjs',
    'tests/inline-extension.test.cjs', 'tests/verify-inline-deployment.cjs',
}
REQUIRED = {
    'README.md', 'CONTEST-SOURCE.json', 'preview/build.mjs',
    'scripts/source-package-common.py',
    'index.html', 'preview/package-lock.json',
    'desktop/main.cjs', 'desktop/package-lock.json', 'tests/package-lock.json',
    'desktop/prepare.cjs', 'desktop/scripts/dist.cjs', 'desktop/scripts/prepare-build-dependencies.cjs',
    'mobile/package-lock.json', 'apple/FRI.xcodeproj/project.pbxproj',
    'apple/Packages/FRICore/Package.swift', 'apple/Handoff/manifest.json',
    'preview/THIRD-PARTY-NOTICES.txt', 'brand/fonts/be-vietnam-pro/OFL.txt',
    'docs/inline-capture-design.md', 'docs/inline-capture-verification.md',
    'preview/inline-capture.cjs', 'desktop/inline-reader.ps1',
    'extension/manifest.json', 'extension/README.md',
    'apple/Share/ShareViewController.swift', 'apple/Shared/FRIInlineEditor.swift',
    'apple/FRI/FRIEditAccessibility.swift', 'preview/inline-edit.test.cjs',
    'docs/day-typing-research.md', 'docs/apple/21-DAY-TYPING-REBUILD.md',
    'docs/apple/23-DAY-REPEAT-SPEED-REBUILD.md',
    'apple/Handoff/day-0.13.2/README.md', 'apple/Handoff/day-0.13.2/PROMPT-CODEX-MAC.md',
    'tests/fixtures/day-message-corpus.json', 'tests/fixtures/day-zalo-acceptance.json',
}


def excluded_path(name):
    return PurePosixPath(name).parts[0].lower() in EXCLUDED_ROOTS or name in EXCLUDED_FILES


def allowed_path(name):
    pkg.safe_name(name)
    if not name or name != PurePosixPath(name).as_posix():
        raise ValueError('Non-canonical archive path: ' + name)
    p = PurePosixPath(name.lower())
    if excluded_path(name) or any(part in pkg.PRIVATE_DIRS for part in p.parts):
        raise ValueError('Website, generated or private input excluded: ' + name)
    if p.suffix in {'.zip', '.exe', '.msi', '.dmg', '.apk', '.ipa', '.ppt', '.pptx', '.odp', '.key'}:
        raise ValueError('Installer, archive or presentation: ' + name)
    if p.suffix in {'.mp4', '.webm', '.mov', '.mkv', '.avi'}:
        raise ValueError('Videos are outside the application source submission: ' + name)
    if ('slides' in p.name or 'presentation' in p.name) and p.suffix in {'.pdf', '.html'}:
        raise ValueError('Contest slides: ' + name)


def check_paths(names):
    seen = set()
    for name in names:
        allowed_path(name)
        if name.casefold() in seen:
            raise ValueError('Duplicate/case-colliding ZIP path: ' + name)
        seen.add(name.casefold())


def check_readme(data, names):
    text = data.decode('utf-8')
    for heading in ['Cách chạy', 'Công nghệ', 'Tài sản có sẵn', 'Thư viện mã nguồn mở', 'Công cụ AI']:
        if heading not in text:
            raise ValueError('Required README declaration missing: ' + heading)
    links = []
    for url in re.findall(r'\[[^\]]+\]\(([^)]+)\)', text):
        target = unquote(url.split('#', 1)[0])
        if not target or re.match(r'^[a-zA-Z][a-zA-Z0-9+.-]*:', target):
            continue
        pkg.safe_name(target)
        if target not in names and not any(n.startswith(target.rstrip('/') + '/') for n in names):
            raise ValueError('README link absent from ZIP: ' + target)
        links.append(target)
    return links


def check_symlink(name, data, names):
    target = data.decode('utf-8')
    if not target or target.startswith('/') or '\\' in target or ':' in target:
        raise ValueError('Unsafe resource link: ' + name)
    resolved = posixpath.normpath(posixpath.join(posixpath.dirname(name), target))
    pkg.safe_name(resolved)
    if resolved not in names:
        raise ValueError('Resource link target absent: ' + name)


def verify(output):
    output = Path(output).resolve()
    manifest = pkg.read(output / 'source-manifest.json')
    archive = output / ARCHIVE
    size = archive.stat().st_size
    if size > MAX_BYTES:
        raise ValueError(f'ZIP exceeds {MAX_BYTES} bytes: {size}')
    if size != manifest['bytes'] or pkg.file_sha(archive) != manifest['sha256']:
        raise ValueError('ZIP size/hash differs from receipt')
    expected = {e['path']: e for e in manifest['entries']}
    if len(expected) != len(manifest['entries']):
        raise ValueError('Duplicate manifest entry')
    check_paths(expected)
    if missing := REQUIRED - expected.keys():
        raise ValueError('Required source/resources absent: ' + ', '.join(sorted(missing)))
    symlinks = 0
    with zipfile.ZipFile(archive) as z:
        check_paths(z.namelist())
        if set(z.namelist()) != expected.keys() or len(z.infolist()) != len(expected):
            raise ValueError('ZIP inventory differs from receipt')
        if z.testzip() is not None:
            raise ValueError('ZIP CRC failed')
        for item in z.infolist():
            data, entry = z.read(item), expected[item.filename]
            pkg.audit(item.filename, data)
            if len(data) != entry['bytes'] or pkg.sha(data) != entry['sha256']:
                raise ValueError('Entry changed: ' + item.filename)
            is_link = stat.S_ISLNK(item.external_attr >> 16)
            if is_link != entry['symlink']:
                raise ValueError('Resource mode changed: ' + item.filename)
            if is_link:
                check_symlink(item.filename, data, expected)
                symlinks += 1
        links = check_readme(z.read('README.md'), expected)
        provenance = json.loads(z.read('CONTEST-SOURCE.json'))
        if provenance['sourceCommit'] != manifest['sourceCommit']:
            raise ValueError('Source provenance does not match receipt')
        if provenance.get('sourceScope') != 'application-only' or manifest.get('sourceScope') != 'application-only':
            raise ValueError('Expected the application-only source package')
        if provenance['excludedTrackedFiles'] != manifest['excludedTrackedFiles']:
            raise ValueError('Excluded source inventory differs')
    result = {
        'status': 'PASS', 'at': pkg.now(), 'sourceCommit': manifest['sourceCommit'],
        'file': ARCHIVE, 'bytes': size, 'maxBytes': MAX_BYTES,
        'sha256': manifest['sha256'], 'files': len(expected), 'symlinks': symlinks,
        'readmeLinksChecked': len(links), 'sourceScope': 'application-only',
        'websiteIncluded': False, 'videoFilesIncluded': 0,
        'allIncludedGitBlobsByteIdentical': True,
        'excludedTrackedFiles': manifest['excludedTrackedFiles'],
        'scope': 'CRC, SHA-256 of every entry, manifest, paths, resource links, root README links; recognizable credential patterns only, not a full security audit.',
        'submitted': False, 'published': False,
    }
    pkg.write(output / 'archive-verification.json', result)
    return result


def create(output):
    output = Path(output).resolve()
    if output.exists():
        raise ValueError('Use a new output directory; sealed deliveries are preserved')
    if pkg.git('status', '--porcelain', '--untracked-files=no').strip():
        raise ValueError('Commit tracked changes before packaging')
    untracked = pkg.git('ls-files', '--others', '--exclude-standard', '-z').decode().split('\0')
    if any(n and not n.startswith('output/') for n in untracked):
        raise ValueError('Untracked source exists; review and commit it before packaging')
    head = pkg.git('rev-parse', 'HEAD').decode().strip()
    tracked = pkg.git('ls-tree', '-rz', head).split(b'\0')
    excluded, committed = [], set()
    for line in filter(None, tracked):
        header, name = line.split(b'\t', 1)
        kind = header.split()[1]
        name = name.decode()
        if kind != b'blob':
            raise ValueError('Submodule content requires explicit inclusion: ' + name)
        if excluded_path(name):
            excluded.append(name)
        else:
            committed.add(name)
    check_paths(committed)
    output.mkdir(parents=True)
    entries = {}
    with zipfile.ZipFile(output / ARCHIVE, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for mode, name, data in pkg.committed_blobs(head):
            if name in committed:
                pkg.add(z, name, data, entries, 'committed-source', mode)
        if set(entries) != committed:
            raise ValueError('Committed source coverage differs')
        provenance = {
            'sourceCommit': head, 'sourceTree': pkg.git('rev-parse', head + '^{tree}').decode().strip(),
            'candidateVersion': json.loads(pkg.git('show', head + ':desktop/package.json'))['version'], 'artifactSourceCommit': head,
            'previousFrozenSourceCommit': '215a09199dba25e2a472cbc018c6f6bc65b85491',
            'verificationDocument': 'docs/day-0132-verification.md',
            'kind': 'source-only-form-upload', 'sourceScope': 'application-only', 'sizeLimitBytes': MAX_BYTES,
            'exclusions': ['artifacts/: built installers', 'output/: generated evidence and contest demo/slides', 'website/: marketing site and media', 'website-only entry points, deployment and browser checks'],
            'excludedTrackedFiles': sorted(excluded),
            'sharedDesktopRendererIncluded': True, 'websiteBuildMediaIncluded': False, 'mediaEdited': False,
            'nativeUIRequiresSeparateEvidence': True, 'published': False, 'submitted': False,
        }
        pkg.add(z, 'CONTEST-SOURCE.json', (json.dumps(provenance, ensure_ascii=False, indent=2) + '\n').encode(), entries, 'provenance')
    archive = output / ARCHIVE
    manifest = {
        'schema': 1, 'createdAt': pkg.now(), 'sourceScope': 'application-only', 'sourceCommit': head, 'file': ARCHIVE,
        'bytes': archive.stat().st_size, 'sha256': pkg.file_sha(archive), 'maxBytes': MAX_BYTES,
        'entries': list(entries.values()), 'committedFilesIncluded': len(committed),
        'excludedTrackedFiles': sorted(excluded),
    }
    pkg.write(output / 'source-manifest.json', manifest)
    result = verify(output)
    (output / 'SHA256SUMS.txt').write_text(result['sha256'] + '  ' + ARCHIVE + '\n', encoding='utf-8')
    return result


def extract(output, destination):
    result = verify(output)
    dest = Path(destination).resolve()
    if dest.exists():
        raise ValueError('Fresh extraction destination only')
    dest.mkdir(parents=True)
    with zipfile.ZipFile(Path(output) / ARCHIVE) as z:
        # Regular files first; symlinks must never redirect a later extraction write.
        items = sorted(z.infolist(), key=lambda i: stat.S_ISLNK(i.external_attr >> 16))
        for item in items:
            target = dest.joinpath(*PurePosixPath(item.filename).parts)
            if not target.resolve().is_relative_to(dest):
                raise ValueError('Extraction escaped destination')
            data, mode = z.read(item), item.external_attr >> 16
            target.parent.mkdir(parents=True, exist_ok=True)
            if stat.S_ISLNK(mode) and os.name != 'nt':
                target.symlink_to(data.decode())
            else:
                target.write_bytes(data)
                if os.name != 'nt':
                    target.chmod(mode & 0o777)
    result['extraction'] = str(dest)
    result['symlinksAsWindowsTextPlaceholders'] = result['symlinks'] if os.name == 'nt' else 0
    return result


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['create', 'verify'])
    parser.add_argument('--output', required=True)
    args = parser.parse_args()
    print(json.dumps((create if args.action == 'create' else verify)(args.output), ensure_ascii=False, indent=2))
