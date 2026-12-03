"""Shared committed-source ZIP primitives; no legacy release/media packaging."""
from pathlib import Path, PurePosixPath
import datetime, hashlib, io, json, re, stat, subprocess, zipfile

ROOT = Path(__file__).resolve().parent.parent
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
