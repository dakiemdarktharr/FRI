"""Actual fresh source ZIP reproduction; never renders or edits video/slides."""
from pathlib import Path, PurePosixPath
import json, os, subprocess, hashlib, zipfile, datetime, shutil, re, stat, argparse
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--delivery',required=True)
parser.add_argument('--extraction',required=True,help='New empty destination; existing directories are refused')
args=parser.parse_args()
delivery=Path(args.delivery).resolve()
verify=delivery/'verification'
manifest=json.loads((delivery/'manifest.json').read_text(encoding='utf-8'))
archive=delivery/'FRI-0.11.0-source.zip'
dest=Path(args.extraction).resolve()
def sha(p):
    with p.open('rb') as f:return hashlib.file_digest(f,'sha256').hexdigest()
def now():return datetime.datetime.now(datetime.timezone.utc).isoformat()
r={'startedAt':now(),'sourceCommit':manifest['sourceCommit'],'artifactSourceCommit':manifest['artifactSourceCommit'],'archiveSHA256':sha(archive),'extraction':str(dest),'status':'RUNNING','commands':[],'artifactComparisons':[],'mediaRendered':False,'nativeInstalledSuiteRerun':False}
assert not dest.exists(),'Fresh source extraction only'
dest.mkdir(parents=True)
entries=json.loads((verify/'source-entries.json').read_text(encoding='utf-8'))['entries']
expected={e['path']:e for e in entries}
with zipfile.ZipFile(archive) as z:
    assert z.testzip() is None and len(z.infolist())==len(entries)
    for i in z.infolist():
        name=PurePosixPath(i.filename)
        assert not name.is_absolute() and '..' not in name.parts and ':' not in i.filename and '\\' not in i.filename
        target=dest.joinpath(*name.parts)
        assert target.resolve().is_relative_to(dest.resolve())
        data=z.read(i)
        assert hashlib.sha256(data).hexdigest()==expected[i.filename]['sha256']
        if stat.S_ISLNK(i.external_attr>>16):
            assert (target.parent/data.decode('utf-8')).resolve().is_relative_to(dest.resolve())
        target.parent.mkdir(parents=True,exist_ok=True)
        if stat.S_ISLNK(i.external_attr>>16) and os.name!='nt':target.symlink_to(data.decode('utf-8'))
        else:target.write_bytes(data)
r['extractedFiles']=len(entries)
r['symlinksAsWindowsTextPlaceholders']=sum(e['symlink'] for e in entries) if os.name=='nt' else 0
source=json.loads((dest/'CONTEST-SOURCE.json').read_text(encoding='utf-8'))
assert source['sourceCommit']==manifest['sourceCommit']
env=dict(os.environ);env['VERCEL_GIT_COMMIT_SHA']=source['artifactSourceCommit'];env['TZ']='Asia/Ho_Chi_Minh'
node=shutil.which('node');npm=Path(node).parent/'node_modules/npm/bin/npm-cli.js'
logs=verify/'source-logs';logs.mkdir()
def run(args,extra=None,timeout=600):
    invocation=[node,str(npm),*args[1:]] if args[0]=='npm' else args
    item={'command':subprocess.list2cmdline(args),'environment':extra or {},'startedAt':now()}
    r['commands'].append(item);print('RUN',item['command'],json.dumps(extra or {}),flush=True)
    logfile=logs/(f'{len(r["commands"]):02d}-'+Path(args[-1]).name.replace('.cjs','')+'.log')
    with logfile.open('w',encoding='utf-8') as stream:
        p=subprocess.run(invocation,cwd=dest,env={**env,**(extra or {})},stdout=stream,stderr=subprocess.STDOUT,timeout=timeout)
    text=logfile.read_text(encoding='utf-8',errors='replace')
    item.update(exitCode=p.returncode,finishedAt=now(),log=logfile.relative_to(delivery).as_posix())
    count=re.search(r'^[#ℹ]\s+pass\s+(\d+)',text,re.M)
    if count:item['pass']=int(count.group(1));item['fail']=int(re.search(r'^[#ℹ]\s+fail\s+(\d+)',text,re.M).group(1))
    assert p.returncode==0,item['command']+' failed; inspect '+str(logfile)
try:
    for directory in ['preview','website','tests','desktop']:
        run(['npm','ci','--prefix',directory,'--no-audit','--no-fund'])
        assert not (dest/directory/'node_modules').is_symlink()
    run(['node','desktop/node_modules/electron/install.js'])
    run(['node','--test','desktop/scripts/build-dependency.test.cjs'])
    run(['node','preview/build.mjs'])
    run(['node','website/build.mjs'])
    with zipfile.ZipFile(delivery/'FRI-0.11.0-web.zip') as z:
        for n in z.namelist():
            old=z.read(n);new=(dest/'website/public'/n).read_bytes()
            raw=old==new
            text_file=n.endswith('.html') or n=='assets/FONT-LICENSE.txt'
            if text_file:
                old.decode('utf-8');new.decode('utf-8')
            equal=old.replace(b'\r\n',b'\n')==new.replace(b'\r\n',b'\n') if text_file else raw
            r['artifactComparisons'].append({'path':n,'shippedSHA256':hashlib.sha256(old).hexdigest(),'rebuiltSHA256':hashlib.sha256(new).hexdigest(),'byteIdentical':raw,'equalAfterLineEndingNormalization':equal})
            assert equal,n
    r['frozenCorpusSHA256']=sha(dest/'tests/fixtures/momo-ai/corpus.json')
    assert r['frozenCorpusSHA256']==json.loads((dest/'tests/fixtures/momo-ai/frozen-manifest.json').read_text(encoding='utf-8'))['corpusSha256']
    run(['node','--test','--test-concurrency=1','preview/source-safety.test.cjs','preview/source-lifecycle.test.cjs','preview/source-actions.test.cjs','preview/backup.test.cjs','preview/browser-store.test.cjs'])
    run(['node','apple/Tools/rebuild-handoff.cjs','check'])
    run(['node','apple/Tools/verify-shared-source-bridge.cjs'])
    run(['node','apple/Tools/verify-native-sources.cjs'])
    for engine in ['chromium','webkit']:
        for filename in ['verify-product','verify-source-lifecycle','verify-recovery','verify-native-source-review']:
            run(['node','website/'+filename+'.cjs'],{'FRI_BROWSER':engine})
        for rel in ['output/momo-implementation-2026-12-02/lifecycle-browser-'+engine+'.json','output/momo-implementation-2026-12-02/recovery-'+engine+'.json','output/momo-implementation-2026-12-02/lifecycle-'+engine+'.png','output/momo-implementation-2026-12-02/recovery-'+engine+'-stale-editor.png','output/apple-source-followup-2026-12-02/source-review-'+engine+'.json','output/apple-source-followup-2026-12-02/source-revision-review-'+engine+'.png','output/apple-source-followup-2026-12-02/source-apply-control-'+engine+'.png']:
            p=dest/rel
            if p.exists():
                target=verify/'current'/p.name;target.parent.mkdir(exist_ok=True);shutil.copyfile(p,target)
        for name in ['web-calendar.png','web-calendar-mobile.png']:
            p=dest/'test-results/first-plan'/name
            if p.exists():shutil.copyfile(p,verify/'current'/(engine+'-'+name))
    assert sha(archive)==r['archiveSHA256']
    r['status']='PASS'
    r['scope']='Fresh npm ci in four independent dependency directories; actual tar/node-gyp extraction/checksum test; source build; selected safety/lifecycle/storage tests; new-image OCR, lifecycle, restore/concurrency and native-source JSON review through real Chromium/WebKit UI'
    r['limits']=['No video or slide generation/editing.','All shipped web files compared; HTML and font-license LF/CRLF equality is distinguished from raw bytes. All other files require raw equality.','Native Windows/installer results belong to separate receipts; this source-reproduction run does not execute the installed EXE or native Apple code.','No public deployment, hosted inference, participant contact or personal data used.']
except Exception as e:
    r['status']='FAIL';r['failure']=str(e);raise
finally:
    r['finishedAt']=now()
    (verify/'source-reproduction.json').write_text(json.dumps(r,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(json.dumps({'status':r['status'],'commands':len(r['commands']),'failure':r.get('failure')}),flush=True)
