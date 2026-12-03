"""Run real Swift tests; retain diagnostics if a native test stops progressing."""
import os
from pathlib import Path
import signal
import subprocess
import sys
import time

if sys.platform != 'darwin':
    raise SystemExit('Native Swift test runner requires macOS')
root = Path(__file__).resolve().parents[2]
out = root / 'output/day-apple'
out.mkdir(parents=True, exist_ok=True)
env = dict(os.environ, NSUnbufferedIO='YES')
with (out / 'swift-tests.log').open('w') as log:
    process = subprocess.Popen(['swift', 'test', '--package-path', 'apple/Packages/FRICore', '--no-parallel'], cwd=root, env=env, stdout=log, stderr=subprocess.STDOUT, start_new_session=True)
    start = time.monotonic()
    while process.poll() is None and time.monotonic() - start < 210:
        time.sleep(1)
    if process.poll() is None:
        print('Swift tests exceeded 210 seconds; collecting native stacks.', flush=True)
        listing = subprocess.check_output(['ps', '-axo', 'pid=,command='], text=True)
        for line in listing.splitlines():
            fields = line.strip().split(None, 1)
            if len(fields) != 2 or str(root / 'apple/Packages/FRICore/.build') not in fields[1] or 'FRICorePackageTests' not in fields[1]:
                continue
            try:
                subprocess.run(['sample', fields[0], '3', '-file', str(out / ('swift-stack-' + fields[0] + '.txt'))], timeout=12, check=False)
            except subprocess.TimeoutExpired:
                pass
        os.killpg(process.pid, signal.SIGTERM)
        try:
            process.wait(timeout=10)
        except subprocess.TimeoutExpired:
            os.killpg(process.pid, signal.SIGKILL)
        result = 124
    else:
        result = process.returncode
print((out / 'swift-tests.log').read_text(errors='replace'), flush=True)
raise SystemExit(result)
