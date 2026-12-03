# FRI website

Production: https://getfri.vercel.app

Build from source at the repository root:

```sh
npm ci --prefix preview
npm ci --prefix website
node preview/build.mjs
node website/build.mjs
node scripts/serve-candidate.cjs
```

Open http://127.0.0.1:4173/ or `/app/`. The generated `FRI-website.html` and `FRI-liquid-glass.html` are ignored build outputs, not tracked source. Vercel builds the shared app renderer first. Website source/media remain in this repo for deployment and are excluded from the app-only contest ZIP.

The intro loads, opens a black screen and builds from one notification into a 1,300 ms burst. A single-action Windows XP-style popup opens the landing page. One full demo window begins halfway down the hero and is revealed as the visitor scrolls. Hero text cycles through Fri, its mission and the naive Fri mark with 300 ms scramble transitions and 1,300 ms holds.

Real beach footage is processed to halftone every frame. The 9.2-second loop runs at 1.18 times the source speed; a soft closing dissolve avoids a hard cut. Footer tiles move continuously and fade/blur behind copy. The footer reveals beneath the main page. Pricing has its own URL, curtain transition and pointer-relative tilt. Premium is Coming soon; there is no payment or signup backend.

Reduced-motion users see a still ocean and still demo. A keyboard-focus-only motion control remains available for accessibility; the previously marked visual pause/replay/down controls are removed. The download menu includes Windows, macOS, Linux HTML and Android local alpha. Windows downloads the x64 installer, macOS opens a choice between Apple silicon and Intel, and Linux downloads the standalone HTML app.

Run `node website/verify-v2.cjs` after installing tests dependencies and Chromium/WebKit. Set FRI_SKIP_FRAMES=1 for an interaction-only run. See [current Day evidence](../docs/day-0132-verification.md) and [asset provenance/license](assets/NOTICE.md).

## Working calendar

`/app/` is the real browser calendar, separate from the autoplay marketing demonstration. Data stays in this browser. Images are recognized locally with lazily loaded Tesseract; text, ICS, CSV and JSON imports are staged before explicit commit. Authenticated websites, PDF/DOCX and native widgets require desktop. Run `node website/verify-product.cjs`; set `FRI_WEB_URL=https://getfri.vercel.app/` to test production. `/build.json` exposes the deployed source revision and platform versions only.
