"""Create and verify a local FRI delivery without changing the reference candidate.

prepare: commit-only source + reference media + optional verified rebuilt runtime.
seal: require an actual source-reproduction receipt, then make one delivery ZIP.
verify: independently re-read every delivered artifact and every outer ZIP entry.
No rendering, deployment, publishing, account access or user-data migration.
"""
from pathlib import Path, PurePosixPath
import argparse, datetime, hashlib, io, json, re, shutil, stat, subprocess, zipfile

ROOT = Path(__file__).resolve().parent.parent
EVIDENCE = Path('output/momo-implementation-2026-12-02')
ALLOWED_CHANGES = {'README.md', 'docs/momo-handoff-2026-12-02.md', 'scripts/package-handoff.py'}
TEXT_SUFFIXES = {'.json', '.md', '.cjs', '.ps1', '.py', '.log', '.tap', '.txt', '.csv', '.png', '.ics'}
PRIVATE_DIRS = {'node_modules', '.git', 'profile', 'profiles', 'user-data', 'test-profile'}


def git(*args, cwd=ROOT):
    return subprocess.check_output(['git', *args], cwd=cwd)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def file_sha(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def now():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()


def read(path):
    return json.loads(path.read_text(encoding='utf-8-sig'))


def write(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')


def safe_name(name):
    p = PurePosixPath(name)
    if p.is_absolute() or '..' in p.parts or ':' in name or '\\' in name:
        raise ValueError('Unsafe archive path: ' + name)


def audit(name, data):
    safe_name(name)
    parts = PurePosixPath(name.lower()).parts
    base = parts[-1]
    if PRIVATE_DIRS.intersection(parts) or (base.startswith('.env') and not base.endswith(('.example', '.sample'))) or base in {'ai-config.json', 'source-sessions.json', 'day.env'} or base.endswith(('.encrypted', '.pem', '.key', '.p12', '.pfx')):
        raise ValueError('Private filename refused: ' + name)
    if len(data) < 4_000_000 and b'\0' not in data:
        text = data.decode('utf-8', errors='ignore')
        for pattern in [r'sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{40,}', r'gh[pousr]_[A-Za-z0-9]{35,}', r'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----']:
            if re.search(pattern, text):
                raise ValueError('Possible credential refused; inspect locally: ' + name)


def verify_reference(candidate):
    manifest_path = candidate / EVIDENCE / 'contest/artifact-manifest.json'
    manifest = read(manifest_path)
    if git('rev-parse', 'HEAD', cwd=candidate).decode().strip() != manifest['sourceCommit']:
        raise ValueError('Reference HEAD no longer matches its verified manifest')
    if git('status', '--porcelain', '--untracked-files=no', cwd=candidate).strip():
        raise ValueError('Reference candidate has uncommitted tracked changes')
    for item in manifest['artifacts']:
        if file_sha(manifest_path.parent / item['file']) != item['sha256']:
            raise ValueError('Reference artifact changed: ' + item['file'])
    for item in manifest['receipts']:
        if file_sha(candidate / EVIDENCE / item['path']) != item['sha256']:
            raise ValueError('Reference receipt changed: ' + item['path'])
    return manifest


def add(z, name, data, entries, origin, mode=0o100644):
    audit(name, data)
    if name in entries:
        raise ValueError('Duplicate archive path: ' + name)
    item = zipfile.ZipInfo(name, date_time=(2026, 12, 2, 0, 0, 0))
    item.create_system = 3
    item.external_attr = mode << 16
    item.compress_type = zipfile.ZIP_DEFLATED
    z.writestr(item, data)
    entries[name] = {'path': name, 'bytes': len(data), 'sha256': sha(data), 'origin': origin, 'symlink': stat.S_ISLNK(mode)}


def committed_blobs(head):
    rows = []
    for line in git('ls-tree', '-rz', head).split(b'\0'):
        if not line:
            continue
        header, name = line.split(b'\t', 1)
        mode, kind, oid = header.split()
        name = name.decode('utf-8')
        if kind == b'blob' and not name.startswith(('artifacts/', 'output/')):
            rows.append((int(mode, 8), oid, name))
    # One batched Git read avoids one process per file. The size/oid headers are checked.
    payload = subprocess.check_output(['git', 'cat-file', '--batch'], cwd=ROOT, input=b''.join(oid + b'\n' for _, oid, _ in rows))
    stream = io.BytesIO(payload)
    for mode, oid, name in rows:
        actual_oid, kind, size = stream.readline().rstrip(b'\n').split()
        assert actual_oid == oid and kind == b'blob'
        data = stream.read(int(size))
        assert len(data) == int(size) and stream.read(1) == b'\n'
        yield mode, name, data
    assert not stream.read(1)


def selected_evidence(candidate):
    for relative_root in [EVIDENCE, Path('output/apple-source-followup-2026-12-02')]:
        base = candidate / relative_root
        for p in sorted(base.rglob('*')):
            if not p.is_file() or p.is_symlink():
                continue
            relative = p.relative_to(base)
            if relative.parts[0] == 'ocr-best-probe-models' or PRIVATE_DIRS.intersection(relative.parts):
                continue
            if any(part in relative.parts for part in ['official', 'documents', 'contest']) and p.suffix.lower() not in {'.json', '.md', '.txt', '.cjs'}:
                continue
            if p.suffix.lower() in TEXT_SUFFIXES and p.stat().st_size <= 8_000_000:
                yield p, p.relative_to(candidate).as_posix()


def prepare(args):
    candidate = Path(args.candidate).resolve()
    output = Path(args.output).resolve()
    if output.exists():
        raise ValueError('Use a new output directory; existing deliveries are never overwritten')
    reference = verify_reference(candidate)
    head = git('rev-parse', 'HEAD').decode().strip()
    if git('status', '--porcelain', '--untracked-files=no').strip():
        raise ValueError('Commit tracked changes before packaging')
    subprocess.run(['git', 'merge-base', '--is-ancestor', reference['sourceCommit'], head], cwd=ROOT, check=True)
    changes = git('diff', '--name-only', reference['sourceCommit'], head).decode().splitlines()
    runtime_dir = Path(args.runtime).resolve() if args.runtime else None
    runtime = read(runtime_dir / 'runtime-build.json') if runtime_dir else None
    if runtime:
        assert runtime['status'] == 'PASS' and runtime['sourceCommit'] == head
        assert {a['file'] for a in runtime['artifacts']} == {'FRI-0.11.0-web.zip', 'FRI-0.11.0-win-x64.exe'}
        for item in runtime['artifacts']:
            p = runtime_dir / item['file']
            assert p.stat().st_size == item['bytes'] and file_sha(p) == item['sha256'], item['file']
        assert not any(Path(p).suffix.lower() in {'.mp4', '.webm', '.pdf', '.pptx'} for p in changes), 'Protected media changed'
    elif not set(changes).issubset(ALLOWED_CHANGES):
        raise ValueError('Runtime changed; build new artifacts and evidence before packaging: ' + ', '.join(changes))
    artifact_commit = head if runtime else reference['sourceCommit']
    installer_commit = head if runtime else reference['installerBuiltFrom']
    output.mkdir(parents=True)
    (output / 'verification').mkdir()
    source = output / 'FRI-0.11.0-source.zip'
    entries = {}
    with zipfile.ZipFile(source, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=7) as z:
        for mode, name, data in committed_blobs(head):
            add(z, name, data, entries, 'commit', mode)
        for p, name in selected_evidence(candidate):
            data = p.read_bytes()
            add(z, name, data, entries, 'reference-evidence')
            target = output / 'evidence' / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
        provenance = {'sourceCommit': head, 'artifactSourceCommit': artifact_commit, 'installerBuiltFrom': installer_commit, 'referenceCandidateCommit': reference['sourceCommit'], 'candidateVersion': '0.11.0', 'changesSinceReference': changes, 'runtimeRebuilt': bool(runtime), 'runtimeSourceUnchanged': not bool(runtime), 'mediaEdited': False, 'published': False, 'submitted': False, 'evidenceNote': 'Selected reference receipts retain their original hashes/times/scope. New build and UI/source verification are in the outer verification folder. Original media remain byte-identical reference captures; no new native Apple proof is claimed.'}
        add(z, 'CONTEST-SOURCE.json', json.dumps(provenance, ensure_ascii=False, indent=2).encode('utf-8'), entries, 'provenance')
    with zipfile.ZipFile(source) as z:
        assert z.testzip() is None
        for e in entries.values():
            assert sha(z.read(e['path'])) == e['sha256'], e['path']
    write(output / 'verification/source-entries.json', {'sourceCommit': head, 'entries': list(entries.values()), 'audit': 'Filename and three recognizable credential patterns; not a full security audit'})
    artifacts = [{'file': source.name, 'bytes': source.stat().st_size, 'sha256': file_sha(source), 'role': 'Source and selected evidence from committed HEAD', 'referenceUnchanged': False}]
    for item in reference['artifacts']:
        if item['file'] == source.name:
            continue
        target = output / item['file']
        replacement = next((a for a in runtime['artifacts'] if a['file'] == item['file']), None) if runtime else None
        selected = replacement or item
        shutil.copyfile((runtime_dir if replacement else candidate / EVIDENCE / 'contest') / item['file'], target)
        assert file_sha(target) == selected['sha256']
        artifacts.append({**selected, 'referenceUnchanged': not bool(replacement)})
    if runtime:
        shutil.copyfile(runtime_dir / 'runtime-build.json', output / 'verification/runtime-build.json')
    manifest = {'schema': 1, 'preparedAt': now(), 'status': 'PREPARED_PENDING_SOURCE_REPRODUCTION', 'sourceCommit': head, 'artifactSourceCommit': artifact_commit, 'installerBuiltFrom': installer_commit, 'referenceCandidateCommit': reference['sourceCommit'], 'sourceChangesSinceReference': changes, 'runtimeRebuilt': bool(runtime), 'runtimeSourceUnchanged': not bool(runtime), 'mediaEdited': False, 'referenceCandidate': str(candidate), 'referenceManifestSHA256': file_sha(candidate / EVIDENCE / 'contest/artifact-manifest.json'), 'artifacts': artifacts, 'sourceFiles': len(entries), 'published': False, 'submitted': False, 'contestFrozen': False, 'deployment': None, 'openGates': reference['openGates'], 'historicalVerification': reference['verification']}
    write(output / 'manifest.json', manifest)
    write(output / 'verification/reference-protection.json', {'at': now(), 'status': 'PASS', 'referenceCandidate': str(candidate), 'artifactHashesVerified': len(reference['artifacts']), 'receiptHashesVerified': len(reference['receipts']), 'referenceManifestSHA256': manifest['referenceManifestSHA256'], 'sourceCommit': head, 'sourceChangesSinceReference': changes, 'referenceFilesUnchanged': True, 'deliveredRuntimeRebuilt': bool(runtime), 'deliveredMediaUnchanged': True})
    (output / 'README-HANDOFF.md').write_text(f'''# FRI 0.11.0 — bộ bàn giao

Source đã commit: `{head}`. Web build từ `{artifact_commit}`; installer build từ `{installer_commit}`. {'Runtime đã được rebuild sau kiểm tra và sửa clipping. Bộ source Mac nhắm 0.11.0 build 13, còn chờ chạy Xcode.' if runtime else 'Giữa source bàn giao và artifact chỉ đổi README, tài liệu và script đóng gói; runtime giữ nguyên.'}

- `FRI-0.11.0-source.zip`: giải nén để đọc code, README, tài sản/license và receipt. Xem `docs/momo-handoff-2026-12-02.md` để chạy.
- `FRI-0.11.0-web.zip`: web đã build, có model OCR cục bộ.
- `FRI-0.11.0-win-x64.exe`: installer unsigned đã kiểm tra upgrade bằng dữ liệu tổng hợp.
- Guide, slide và video: bản sao nguyên byte đã có, không chỉnh sửa hoặc render lại trong lần bàn giao này.
- `verification/`: kiểm tra source ZIP mới, bảo vệ artifact và manifest từng entry.
- `CODEX-APPLE-REBUILD.md` và `docs/apple/19-0110-REBUILD.md` trong source: các tính năng đã cập nhật từ Mac build 12 và trình tự rebuild/test native.
- `evidence/`: các biên bản candidate đầy đủ đã chọn; giữ phân biệt lịch sử, mock, runtime thật và chưa xác minh.

Mở `manifest.json` và `SHA256SUMS.txt` để đối chiếu phiên bản/hash. `verification/source-reproduction.json` ghi lượt kiểm tra từ source ZIP mới. Không cộng số kiểm tra cũ với lượt mới thành một suite giả.

Candidate đã có 132 desktop checks và 9 checks trên app cài thật; 186 preview + 33 domain/browser, các luồng core Chromium/WebKit. Các số này thuộc lượt candidate được ghi trong evidence, không phải tất cả vừa chạy lại khi đóng ZIP.

OCR tên vẫn cần đối chiếu; lần held-out đầu FAIL được giữ nguyên. Chưa có URL candidate được phép deploy, chưa nộp bài. Apple native/signing/device, nhắc việc OS khi đóng app và human validation còn thiếu bằng chứng. Đây là bàn giao cục bộ, chưa phải chứng nhận production ready hoặc xác nhận đủ điều kiện dự thi.

Video/slide và các phiên bản cũ đã được bảo vệ. Không có push, deploy, nộp bài hoặc liên hệ bên ngoài.
''', encoding='utf-8')
    print(json.dumps({'status': manifest['status'], 'sourceCommit': head, 'sourceFiles': len(entries), 'artifacts': len(artifacts), 'output': str(output)}))


def check_files(output):
    manifest = read(output / 'manifest.json')
    for item in manifest['artifacts']:
        path = output / item['file']
        assert path.stat().st_size == item['bytes'] and file_sha(path) == item['sha256'], item['file']
    return manifest


def verify_outer(output):
    manifest = check_files(output)
    receipt = read(output / 'delivery-receipt.json')
    archive = output / receipt['file']
    assert file_sha(archive) == receipt['sha256']
    with zipfile.ZipFile(archive) as z:
        assert z.testzip() is None
        assert len(z.infolist()) == len(receipt['entries'])
        for entry in receipt['entries']:
            safe_name(entry['path'])
            assert sha(z.read(entry['path'])) == entry['sha256'], entry['path']
            assert file_sha(output / entry['path']) == entry['sha256'], entry['path']
    print(json.dumps({'status': 'PASS', 'sourceCommit': manifest['sourceCommit'], 'archive': str(archive), 'bytes': archive.stat().st_size, 'sha256': receipt['sha256'], 'verifiedEntries': len(receipt['entries'])}))


def seal(args):
    output = Path(args.output).resolve()
    manifest = check_files(output)
    repro = read(output / 'verification/source-reproduction.json')
    source = next(a for a in manifest['artifacts'] if a['file'].endswith('-source.zip'))
    assert repro['status'] == 'PASS' and repro['archiveSHA256'] == source['sha256'] and repro['sourceCommit'] == manifest['sourceCommit']
    candidate = Path(manifest['referenceCandidate'])
    verify_reference(candidate)
    assert file_sha(candidate / EVIDENCE / 'contest/artifact-manifest.json') == manifest['referenceManifestSHA256']
    manifest.update(status='VERIFIED_LOCAL_HANDOFF', sealedAt=now(), reproductionReceiptSHA256=file_sha(output / 'verification/source-reproduction.json'))
    archive = output / ('FRI-0.11.0-handoff-' + manifest['sourceCommit'][:7] + '.zip')
    if archive.exists() or (output / 'delivery-receipt.json').exists():
        raise ValueError('Delivery already sealed; never replace an existing archive')
    write(output / 'manifest.json', manifest)
    (output / 'SHA256SUMS.txt').write_text(''.join(a['sha256'] + '  ' + a['file'] + '\n' for a in manifest['artifacts']) + file_sha(output / 'manifest.json') + '  manifest.json\n', encoding='utf-8')
    entries = []
    files = sorted(p for p in output.rglob('*') if p.is_file())
    with zipfile.ZipFile(archive, 'w') as z:
        for p in files:
            name = p.relative_to(output).as_posix()
            safe_name(name)
            compression = zipfile.ZIP_STORED if p.suffix.lower() in {'.zip', '.exe', '.mp4', '.png'} else zipfile.ZIP_DEFLATED
            z.write(p, name, compress_type=compression)
            entries.append({'path': name, 'bytes': p.stat().st_size, 'sha256': file_sha(p)})
    write(output / 'delivery-receipt.json', {'createdAt': now(), 'file': archive.name, 'bytes': archive.stat().st_size, 'sha256': file_sha(archive), 'entries': entries, 'scope': 'Complete local handoff; no publication/submission; final receipt is external to avoid circular hashes'})
    verify_outer(output)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['prepare', 'seal', 'verify'])
    parser.add_argument('--candidate')
    parser.add_argument('--runtime', help='Directory with freshly built web/EXE and a matching runtime-build.json receipt')
    parser.add_argument('--output', required=True)
    args = parser.parse_args()
    if args.action == 'prepare':
        if not args.candidate:
            parser.error('prepare requires --candidate')
        prepare(args)
    elif args.action == 'seal':
        seal(args)
    else:
        verify_outer(Path(args.output).resolve())


if __name__ == '__main__':
    main()
