"""Package a committed source tree plus explicitly selected evidence, then verify every ZIP entry.
Never reads ignored credential/profile directories. Does not deploy or submit.
"""
from pathlib import Path
import subprocess, hashlib, zipfile, json, re, stat

ROOT=Path(__file__).resolve().parent.parent
OUT=ROOT/'output/momo-implementation-2026-12-02'
PACKAGE=OUT/'contest'; PACKAGE.mkdir(parents=True,exist_ok=True)
def git(*args): return subprocess.check_output(['git',*args],cwd=ROOT)
def sha(data): return hashlib.sha256(data).hexdigest()
commit=git('rev-parse','HEAD').decode().strip()
entries=[]; violations=[]
def audit(name,data):
    lower=name.lower()
    if any(part in lower.split('/') for part in ['node_modules','.git','profile','profiles','user-data','test-profile']): violations.append({'path':name,'reason':'profile/dependency directory'})
    base=Path(lower).name
    if (base.startswith('.env') and not base.endswith(('.example','.sample'))) or base in ['ai-config.json','source-sessions.json','day.env'] or base.endswith(('.encrypted','.pem','.key','.p12','.pfx')): violations.append({'path':name,'reason':'credential/private file'})
    if len(data)<4_000_000 and b'\0' not in data:
        text=data.decode('utf-8',errors='ignore')
        for pattern,label in [(r'sk-(?:proj-|svcacct-)?[A-Za-z0-9_-]{40,}','possible API credential'),(r'gh[pousr]_[A-Za-z0-9]{35,}','possible GitHub credential'),(r'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----','private key')]:
            if re.search(pattern,text): violations.append({'path':name,'reason':label})
def add(z,name,data,mode=0o100644,origin='commit'):
    audit(name,data)
    info=zipfile.ZipInfo(name,date_time=(2026,12,2,0,0,0));info.create_system=3;info.external_attr=mode<<16;info.compress_type=zipfile.ZIP_DEFLATED
    z.writestr(info,data);entries.append({'path':name,'bytes':len(data),'sha256':sha(data),'origin':origin,'symlink':stat.S_ISLNK(mode)})
source=PACKAGE/'FRI-0.11.0-source.zip'
with zipfile.ZipFile(source,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=7) as z:
    for row in git('ls-tree','-rz',commit).split(b'\0'):
        if not row: continue
        head,name=row.split(b'\t',1); mode,kind,oid=head.split(); name=name.decode()
        if kind!=b'blob': continue
        if name.startswith(('artifacts/','output/')): continue # Historical built binaries are not required source.
        add(z,name,git('cat-file','blob',oid.decode()),int(mode,8))
    # Reproduction tools/receipts are deliberate additions, not hidden working-tree code changes.
    for evidence_root in [OUT,ROOT/'output/apple-source-followup-2026-12-02']:
        if not evidence_root.is_dir(): continue
        for p in sorted(evidence_root.rglob('*')):
            if not p.is_file(): continue
            relative=p.relative_to(evidence_root)
            if relative.parts[0] in ['contest','ocr-best-probe-models','documents']: continue
            # Preserve selected metadata, not copies of the external rules site.
            if 'official' in relative.parts and p.suffix.lower() not in ['.json','.md']: continue
            if p.suffix.lower() not in ['.json','.md','.cjs','.ps1','.log','.tap','.txt','.csv','.png','.ics']: continue
            if p.stat().st_size>8_000_000: continue
            add(z,p.relative_to(ROOT).as_posix(),p.read_bytes(),origin='evidence')
    add(z,'CONTEST-SOURCE.json',json.dumps({'sourceCommit':commit,'candidateVersion':'0.11.0','exclusions':['historical artifacts/ binaries','node_modules','dist','private/ignored files','downloaded experimental models'],'evidenceNote':'Additional output receipts retain their original timestamps, source hashes and mock/live scope. Public deployment is pending authorization.'},ensure_ascii=False,indent=2).encode(),origin='manifest')
if violations:
    (PACKAGE/'source-audit-failures.json').write_text(json.dumps(violations,indent=2),encoding='utf-8')
    raise RuntimeError('Source audit failed; inspect path/reason report. No secret values printed.')
with zipfile.ZipFile(source) as z:
    assert z.testzip() is None
    for e in entries: assert sha(z.read(e['path']))==e['sha256'],e['path']
(PACKAGE/'source-entries.json').write_text(json.dumps({'commit':commit,'entries':entries,'secretScan':{'status':'PASS','scope':'Explicit filename and recognizable credential patterns; not a full security audit'}},ensure_ascii=False,indent=2),encoding='utf-8')
web=PACKAGE/'FRI-0.11.0-web.zip';web_entries=[]
with zipfile.ZipFile(web,'w',compression=zipfile.ZIP_DEFLATED,compresslevel=7) as z:
    for p in sorted((ROOT/'website/public').rglob('*')):
        if p.is_file():
            name=p.relative_to(ROOT/'website/public').as_posix();data=p.read_bytes();audit(name,data);z.writestr(name,data);web_entries.append({'path':name,'sha256':sha(data),'bytes':len(data)})
if violations: raise RuntimeError('Web audit failed')
with zipfile.ZipFile(web) as z:
    assert z.testzip() is None
    for e in web_entries: assert sha(z.read(e['path']))==e['sha256']
(PACKAGE/'web-entries.json').write_text(json.dumps(web_entries,indent=2),encoding='utf-8')
receipt={'createdAtClientDate':'2026-12-02','sourceCommit':commit,'source':{'file':source.name,'sha256':sha(source.read_bytes()),'bytes':source.stat().st_size,'files':len(entries)},'web':{'file':web.name,'sha256':sha(web.read_bytes()),'bytes':web.stat().st_size,'files':len(web_entries)},'verification':'All ZIP bytes reread and SHA-256 matched; CRC checked','published':False,'submitted':False}
(PACKAGE/'archives-receipt.json').write_text(json.dumps(receipt,indent=2),encoding='utf-8');print(json.dumps(receipt,indent=2))
