"""Repackage committed source and a verified delivery, excluding contest video/slides.

Website media remain build resources. Existing runtime is reused only when all
changes since its verified source commit are documentation or packaging files.
An optional Mac DMG must match the separately committed native receipt exactly.
"""
from pathlib import Path
import argparse, importlib.util, json, shutil, subprocess, zipfile

ROOT = Path(__file__).resolve().parent.parent
spec = importlib.util.spec_from_file_location('handoff', ROOT / 'scripts/package-handoff.py')
pkg = importlib.util.module_from_spec(spec)
spec.loader.exec_module(pkg)
EXCLUDED = {'FRI-0.11.0-demo.mp4', 'FRI-0.11.0-slides.pdf'}
MAC_RECEIPT = 'docs/apple/verification/rebuild-d229869.json'


def ensure_no_presentation(names, label):
    for name in names:
        base = Path(name).name.lower()
        if base in {s.lower() for s in EXCLUDED} or Path(name).suffix.lower() in {'.ppt', '.pptx', '.odp', '.key'} or ('slides' in base and base.endswith(('.pdf', '.html'))) or ('demo' in base and base.endswith(('.mp4', '.mov', '.webm'))):
            raise ValueError('Excluded presentation in ' + label + ': ' + name)


def verify_mac(path, metadata):
    item = metadata['artifact']
    assert path.is_file() and path.stat().st_size == item['bytes'] and pkg.file_sha(path) == item['sha256'], 'Mac artifact must match the committed native receipt'


def prepare(args):
    base, out = Path(args.base).resolve(), Path(args.output).resolve()
    assert not out.exists(), 'Use a new delivery directory'
    pkg.verify_outer(base)
    old = pkg.read(base / 'manifest.json')
    base_receipt = pkg.read(base / 'delivery-receipt.json')
    head = pkg.git('rev-parse', 'HEAD').decode().strip()
    assert not pkg.git('status', '--porcelain', '--untracked-files=no').strip(), 'Commit all tracked changes first'
    subprocess.run(['git', 'merge-base', '--is-ancestor', old['sourceCommit'], head], cwd=ROOT, check=True)
    changes = pkg.git('diff', '--name-only', old['sourceCommit'], head).decode().splitlines()
    allowed = lambda p: p.startswith('docs/') or p in {'README.md', 'CODEX-APPLE-REBUILD.md', 'apple/Handoff/manifest.json', 'scripts/package-handoff.py', 'scripts/repackage-handoff.py', 'scripts/verify-handoff-source.py', 'scripts/repackage_handoff_test.py'}
    assert all(allowed(p) for p in changes), 'Runtime changed; rebuild/reverify its artifacts before reusing them'
    mac = pkg.read(ROOT / MAC_RECEIPT)
    subprocess.run(['git', 'merge-base', '--is-ancestor', mac['receiptCommit'], head], cwd=ROOT, check=True)
    mac_path = Path(args.mac_artifact).resolve() if args.mac_artifact else None
    if mac_path:
        verify_mac(mac_path, mac)
    out.mkdir(parents=True)
    (out / 'verification').mkdir()
    source = out / 'FRI-0.11.0-source.zip'
    entries = {}
    base_entries = pkg.read(base / 'verification/source-entries.json')['entries']
    with zipfile.ZipFile(source, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=7) as z:
        for mode, name, data in pkg.committed_blobs(head):
            ensure_no_presentation([name], 'source')
            pkg.add(z, name, data, entries, 'commit', mode)
        with zipfile.ZipFile(base / 'FRI-0.11.0-source.zip') as old_source:
            for entry in base_entries:
                if entry['origin'] == 'reference-evidence':
                    name = entry['path']; ensure_no_presentation([name], 'evidence')
                    pkg.add(z, name, old_source.read(name), entries, 'reference-evidence')
        provenance = {
            'sourceCommit': head, 'artifactSourceCommit': old['artifactSourceCommit'],
            'installerBuiltFrom': old['installerBuiltFrom'], 'candidateVersion': '0.11.0',
            'referenceCandidateCommit': old['referenceCandidateCommit'],
            'previousHandoffCommit': old['sourceCommit'], 'integratedMacReceiptCommit': mac['receiptCommit'],
            'runtimeSourceUnchangedSincePreviousHandoff': True, 'changesSincePreviousHandoff': changes,
            'presentationVideoIncluded': False, 'presentationSlidesIncluded': False,
            'websiteMediaIncluded': True, 'mediaEdited': False, 'published': False, 'submitted': False,
            'macNativeReceiptVersion': f"{mac['nativeVersion']} build {mac['nativeBuild']}",
            'macSourceTarget': mac['handoffSourceTarget'], 'macArtifactIncluded': bool(mac_path)
        }
        pkg.add(z, 'CONTEST-SOURCE.json', json.dumps(provenance, ensure_ascii=False, indent=2).encode(), entries, 'provenance')
    with zipfile.ZipFile(source) as z:
        assert z.testzip() is None
        for e in entries.values():
            assert pkg.sha(z.read(e['path'])) == e['sha256']
    pkg.write(out / 'verification/source-entries.json', {'sourceCommit': head, 'entries': list(entries.values())})
    artifacts = [{'file': source.name, 'bytes': source.stat().st_size, 'sha256': pkg.file_sha(source), 'role': 'Complete committed source and historical reference evidence'}]
    for item in old['artifacts']:
        if item['file'] in EXCLUDED or item['file'] == source.name:
            continue
        shutil.copyfile(base / item['file'], out / item['file'])
        artifacts.append({**item, 'reusedFromVerifiedHandoff': old['sourceCommit']})
    # Keep previous receipts in an explicitly historical folder. Do not copy old
    # archives or top-level presentation artifacts back through the evidence path.
    for entry in base_receipt['entries']:
        name = entry['path']
        if name.startswith('verification/'):
            target = out / 'verification/previous' / name.removeprefix('verification/')
        elif name.startswith('evidence/'):
            target = out / name
        else:
            continue
        ensure_no_presentation([name], 'base evidence')
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(base / name, target)
    if mac_path:
        item = mac['artifact']; target = out / item['file']
        shutil.copyfile(mac_path, target); verify_mac(target, mac)
        artifacts.append({**{k: item[k] for k in ('file', 'bytes', 'sha256')}, 'role': 'Mac development DMG; native 0.10.4 build 12, separately versioned from 0.11.0 source'})
    pkg.write(out / 'verification/mac-rebuild-receipt.json', {**mac, 'artifactIncluded': bool(mac_path)})
    shutil.copyfile(ROOT / mac['receiptPath'], out / 'verification/mac-rebuild-record.md')
    inventory = {'sourceCommit': head, 'parents': pkg.git('show', '-s', '--format=%P', head).decode().strip().split(),
                 'includesPreviousHandoff': old['sourceCommit'], 'includesMacCommit': mac['receiptCommit'],
                 'trackedWorktreeClean': True, 'changedFiles': changes,
                 'commitsSincePreviousHandoff': pkg.git('log', '--format=%H %P %s', old['sourceCommit'] + '..' + head).decode().splitlines()}
    pkg.write(out / 'verification/commit-inventory.json', inventory)
    pkg.write(out / 'manifest.json', {**provenance, 'schema': 2, 'status': 'PREPARED_PENDING_SOURCE_REPRODUCTION',
              'preparedAt': pkg.now(), 'artifacts': artifacts, 'sourceFiles': len(entries),
              'baseDelivery': str(base), 'baseArchiveSHA256': base_receipt['sha256'],
              'excludedPresentationArtifacts': sorted(EXCLUDED),
              'macBinaryAvailability': 'included' if mac_path else 'DMG recorded on Mac; not present in the Git commit or accessible delivery',
              'openGates': old['openGates']})
    (out / 'README-HANDOFF.md').write_text(f'''# FRI — bàn giao sau khi gộp commit Mac

Source commit: `{head}`. Đã gộp đầy đủ bản bàn giao `{old['sourceCommit']}` và commit Mac `{mac['receiptCommit']}`. Working tree của các file tracked sạch khi đóng source ZIP.

Gói chứa source đầy đủ, web đã build, installer Windows 0.11.0, guide và bằng chứng. Video demo và slide thuyết trình được loại khỏi ZIP; tài nguyên video của website được giữ để build đầy đủ. Media gốc không bị sửa.

Web/Windows giữ nguyên byte từ bản đã xác minh tại `{old['artifactSourceCommit']}` vì phần thay đổi mới chỉ là tài liệu, metadata và đóng gói. Source ZIP được cài dependency, build và kiểm thử lại; xem `verification/source-reproduction.json`. Bằng chứng trước nằm trong `verification/previous/`, không được gọi là lượt chạy mới.

**Mac:** commit mới nhất trên GitHub ghi native **{mac['nativeVersion']} build {mac['nativeBuild']}**; source mục tiêu hiện là **{mac['handoffSourceTarget']}**. {'DMG đúng checksum của biên bản được kèm theo, ký ad-hoc và chưa notarized.' if mac_path else 'Commit chỉ chứa biên bản; DMG trong apple/artifacts bị gitignore và chưa có trong gói. Không dùng DMG cũ khác phiên bản để thay thế.'} Kết quả Mac Sidebar vẫn chưa qua theo biên bản; việc build thành công không phải full UI PASS.

Đọc `docs/momo-complete-handoff-2026-12-02.md` và `CODEX-APPLE-REBUILD.md` trong source. Các hạn chế về native Apple, notification sleep/lock, human validation và public candidate vẫn giữ đúng theo bằng chứng. Chưa push, deploy hoặc nộp bài.
''', encoding='utf-8')
    print(json.dumps({'status': 'PREPARED', 'sourceCommit': head, 'sourceFiles': len(entries), 'macArtifactIncluded': bool(mac_path), 'output': str(out)}))


def check_archive(out):
    pkg.verify_outer(out)
    receipt = pkg.read(out / 'delivery-receipt.json')
    with zipfile.ZipFile(out / receipt['file']) as outer:
        ensure_no_presentation(outer.namelist(), 'outer ZIP')
    for name in ['FRI-0.11.0-source.zip', 'FRI-0.11.0-web.zip']:
        with zipfile.ZipFile(out / name) as z:
            ensure_no_presentation(z.namelist(), name)
    print('PASS: contest video/slides absent; website resources retained')


def seal(args):
    out = Path(args.output).resolve(); manifest = pkg.check_files(out)
    repro = pkg.read(out / 'verification/source-reproduction.json')
    source = next(a for a in manifest['artifacts'] if a['file'].endswith('-source.zip'))
    assert repro['status'] == 'PASS' and repro['archiveSHA256'] == source['sha256'] and repro['sourceCommit'] == manifest['sourceCommit']
    archive = out / ('FRI-0.11.0-handoff-' + manifest['sourceCommit'][:7] + '.zip')
    assert not archive.exists() and not (out / 'delivery-receipt.json').exists(), 'Never replace a sealed delivery'
    base_receipt = pkg.read(Path(manifest['baseDelivery']) / 'delivery-receipt.json')
    assert base_receipt['sha256'] == manifest['baseArchiveSHA256']
    assert pkg.file_sha(Path(manifest['baseDelivery']) / base_receipt['file']) == manifest['baseArchiveSHA256']
    manifest.update(status='VERIFIED_COMMITTED_HANDOFF', sealedAt=pkg.now(), reproductionReceiptSHA256=pkg.file_sha(out / 'verification/source-reproduction.json'))
    pkg.write(out / 'manifest.json', manifest)
    (out / 'SHA256SUMS.txt').write_text(''.join(a['sha256'] + '  ' + a['file'] + '\n' for a in manifest['artifacts']) + pkg.file_sha(out / 'manifest.json') + '  manifest.json\n', encoding='utf-8')
    entries=[]; files=sorted(p for p in out.rglob('*') if p.is_file())
    ensure_no_presentation([p.relative_to(out).as_posix() for p in files], 'delivery')
    with zipfile.ZipFile(archive, 'w') as z:
        for p in files:
            name=p.relative_to(out).as_posix();pkg.safe_name(name)
            z.write(p,name,compress_type=zipfile.ZIP_STORED if p.suffix.lower() in {'.zip','.exe','.png','.dmg'} else zipfile.ZIP_DEFLATED)
            entries.append({'path':name,'bytes':p.stat().st_size,'sha256':pkg.file_sha(p)})
    pkg.write(out / 'delivery-receipt.json', {'createdAt':pkg.now(),'file':archive.name,'bytes':archive.stat().st_size,'sha256':pkg.file_sha(archive),'entries':entries})
    check_archive(out)


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action',choices=['prepare','seal','verify'])
    parser.add_argument('--base',help='Previous sealed and verified local handoff')
    parser.add_argument('--mac-artifact',help='Optional real DMG matching the committed Mac receipt')
    parser.add_argument('--output',required=True)
    args=parser.parse_args()
    if args.action=='prepare':
        if not args.base:parser.error('prepare requires --base')
        prepare(args)
    elif args.action=='seal':seal(args)
    else:check_archive(Path(args.output).resolve())
