# Fri source lab

Synthetic authenticated integration fixture: https://fri-source-lab.vercel.app

This is not a UEH website and contains no student records. The dashboard exposes three read-only links: class schedule, exams and assignments. Dates are generated relative to the server date; one deliberately past record must be excluded. `?slow=1` deliberately stalls the post-login handoff so Fri's bounded retry is exercised.

Deploy this folder to Vercel with Node 22 and three encrypted production environment variables:

- `LAB_USERNAME`: a dedicated test username.
- `LAB_PASSWORD_HASH`: SHA-256 hex of a randomly generated test password.
- `SESSION_SECRET`: a separate cryptographically random secret of at least 32 bytes.

Do not put plaintext passwords, cookies, tokens or environment files in Git. The local integration runner reads ignored `test-results/source-lab/credentials.json` with `username` and `password` properties. On another machine, provision your own test account/environment; the repository intentionally contains no login credentials.

```sh
npm test --prefix test-portal
# PowerShell, after building the desktop UI:
$env:FRI_SOURCE_LIVE='1'
node --test desktop/source-live.test.cjs
# Optional packaged executable:
$env:FRI_TEST_EXE='D:/FRI/dist/win-unpacked/FRI.exe'
node --test desktop/source-live.test.cjs
```

The live test uses isolated app data and hidden windows. It logs in, follows the three same-origin links, auto-inserts valid appointments and assignment work, skips the past item, restarts Fri, reuses the encrypted session and verifies no duplicate appointments. It never signs into a real school account. Cookies are HttpOnly/Secure/SameSite=Lax; login rejects mismatched Origin. Same-origin referrer policy is required for browser form POSTs. This small private test fixture is not a reusable production identity service.
