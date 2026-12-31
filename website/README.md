# FRI website

Production: https://getfri.vercel.app

Home, pricing and the browser calendar are one small app without a framework. The week is a swimming pool: seven lanes, the hours run down the water, plans are inflatable mats and deadlines carry a lifebuoy.

## Build and open it

Run from the repository root:

```sh
npm ci --prefix preview
npm ci --prefix website
node preview/build.mjs
node website/build.mjs
node scripts/serve-candidate.cjs
```

Open http://127.0.0.1:4173/. The build also writes `FRI-website.html`, the whole site in one file that opens with a double-click. Only the hosted build can read pictures and open the classic calendar. Both outputs are ignored by git.

For work on `src/` alone, `node website/build-site.mjs` is quicker. It clears `public/`, so run the full build before you serve the classic calendar again.

## Where things are

| Path | What it does |
| --- | --- |
| `src/main.js` | Pages, navigation, transitions and loading screen |
| `src/pool.js`, `src/shaders.js` | The water, lane ropes and mats, in three.js and GLSL |
| `src/home.js`, `src/messages.js`, `src/pricing.js` | Home and pricing |
| `src/calendar.js`, `src/import-panel.js` | The calendar at `/app/` |
| `src/engine.js` | Loads the storage, reading and planning code shared with the desktop app |
| `src/i18n.js` | English and Vietnamese text |
| `browser-runtime.js` | The classic calendar at `/app/classic/` |

Both calendars use the same storage, so plans made in one appear in the other. Without WebGL the pool is drawn with plain page elements. With reduced motion the water stands still.

## Privacy and security

Plans stay in the browser and nothing is uploaded. Pictures are read on the device by Tesseract from `/ocr/`. `vercel.json` blocks inline scripts and all other origins on every page. The classic calendar has its own, looser policy because its scripts are part of the page.

## Check it

`npm ci --prefix tests`, then `node website/verify-site.cjs`. Set `FRI_BROWSER=webkit` for the second engine or `FRI_WEB_URL` for a deployed address. `verify-calendar` covers one person using the calendar and `verify-undo` two tabs; both accept part of a scenario name to run only that one. `verify-product`, `verify-source-lifecycle` and `verify-recovery` cover the classic calendar and the shared engine.

`/build.json` shows the deployed source revision and platform versions only. See [asset licences](assets/NOTICE.md).
