# Fri design review · 29 November 2026

This is a visual update to the browser/Electron UI, marketing website and Android source. It builds on `d5f28972c95d2375e245f72623a781f63420a10c`, including the native Mac 0.8.2 build 8 changes. It does not replace that Mac release or declare a new signed installer.

## Method and source

The requested [apple-design skill](https://github.com/dickwu/apple-design-skill), upstream revision `ab027f02f51572fcf494cbc182dd26b888a1d2bd`, is installed locally as `apple-design`. The review used its layout, typography, color, accessibility, buttons, sidebars, motion and Liquid Glass references. Primary design references: [Apple HIG](https://developer.apple.com/design/human-interface-guidelines/), especially [layout](https://developer.apple.com/design/human-interface-guidelines/layout), [typography](https://developer.apple.com/design/human-interface-guidelines/typography) and [accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility).

Apply the principles to each platform; do not add fake macOS traffic lights to Windows or replace Android navigation with an Apple imitation. Keep Fri's naive mark, Be Vietnam Pro, Cloud/Ink/Teal palette and existing interactions. The user's material decision takes precedence over the skill's default: the main desktop workspace retains its native translucent backdrop, while appointment cards, controls and dialogs remain opaque. Browser previews cannot see other applications behind the browser window.

## Audit and implemented changes

| Before | Change | User benefit |
| --- | --- | --- |
| Large date area separated from view/filter controls | Compact title, date, view, filter and day-progress toolbar | The first appointment appears earlier; navigation stays together |
| Every appointment looked like a separate floating panel | One opaque group per day, aligned time column, restrained separators | Easier scanning of time, title, location and completion |
| Calendar views kept the day widget rail | Week/month/year use the full workspace; day feed retains Up next | More useful space for the calendar |
| Several similarly prominent sidebar surfaces | One primary New action, quiet navigation and source list, smaller Day entry | More obvious entry point without removing actions |
| Inconsistent radii, spacing and metadata sizes | 4px spacing basis, 12px controls, 20px grouped cards, 26px sheets; 32/17/13px type roles | A consistent visual hierarchy |
| Completion edge became indistinct during redesign | Explicit 2px control edge and tinted completed state with a check | Completion remains visible in both themes |
| Website navigation competed with the ocean | Light navigation surface, muted halftone footage and teal action | Brand and product actions remain legible |
| Demo showed old Refresh wording and card hierarchy | Grouped demo feed; Add ready plans and concise state labels | Demonstration matches the actual workflow |
| Product illustrations and Pricing used different surface rules | Shared spacing, radii, headings and quiet backgrounds; premium gloss retained | A coherent website, including small screens |
| Android stacked every event field at the same level | Time/duration column, title/status hierarchy, explicit detail affordance | Faster event scanning; cards stack again for large system text |
| Desktop widget used a large accent-filled task area | Opaque task card with a focused teal Done button | The task and next action are easier to distinguish |

The existing import queue, missing-information cards, conflict handling, time wheel with one Confirm, keyboard shortcuts, native glass engine, widget geometry and data storage are unchanged. Website intro, moving halftone video, scramble timing, prismatic Pricing card and footer motion remain. No UI framework, font or animation dependency was added.

## Source ownership

- `preview/design.css` is the final shared app styling layer. `preview/shell.html` groups the toolbar; `preview/app.js` exposes the current view for layout.
- `desktop/widget.css` styles the native Electron widget; the window/resize/persistence logic is unchanged.
- `mobile/src/components/ui.tsx` owns Android page, button, card and event presentation. `mobile/src/app/(tabs)/calendar.tsx` keeps the month grid aligned to the page width.
- `website/design.css` is the final marketing styling layer. `website/app.js` and `website/product-stories.html` align demo language with the app.
- Both standalone HTML files are generated, not primary editing surfaces.

## Run and verify

```sh
node preview/build.mjs
node desktop/prepare.cjs
node website/build.mjs
npm test --prefix preview
node website/verify-product.cjs
node website/verify-responsive.cjs
npm run typecheck --prefix mobile
npm run lint --prefix mobile
node apple/Tools/rebuild-handoff.cjs check
```

For hidden Electron widget tests on Windows: set `FRI_TEST_HIDDEN=1`, then run `node --test desktop/widget.test.cjs`. For website interaction checks without re-rendering the unchanged ocean source: set `FRI_SKIP_FRAMES=1` and `FRI_BROWSER=chromium`, then run `node website/verify-v2.cjs`.

Observed checks are recorded in [the verification receipt](apple-design-verification.md). Do not interpret a browser screenshot, Android compilation or Windows test as native Apple verification. Reference screenshots contain synthetic appointments only.

## Mac and iOS adaptation

Continue from native Mac **0.8.2 build 8**, not the historical 0.7 baseline mentioned in older handoff records. Preserve its working calendar assistant, native menu bar and verified universal packaging.

1. Follow the toolbar hierarchy and grouped day feed in [reference images](apple/reference-design/README.md). Keep platform-native menu/window controls and keyboard behavior.
2. Apply the semantic light/dark colors and Be Vietnam Pro roles in `apple/Handoff/design-tokens.json`. Use scalable type and test Vietnamese diacritics; allow rows to grow rather than clipping content.
3. Use a persistent sidebar on wide Mac windows, a compact navigation presentation on narrow windows, and native phone navigation on iOS. Keep month/week content spacious by moving day-only supplementary widgets out of those views.
4. Preserve main-workspace native material and opaque content surfaces. Test reduced transparency, contrast and motion rather than assuming a screenshot proves material behavior.
5. WidgetKit should use the same content hierarchy and fixed type roles. System widget families control density; do not reproduce Windows free-form icon displacement on iOS.
6. Run the existing keyboard, time, import, persistence and widget acceptance cases after the visual port. Update a new native receipt with actual Xcode/device evidence before publishing a replacement DMG or iOS archive.

Install the skill on the Mac through Codex's skill installer using the repository above. The installed Windows copy is not a build dependency and its downloaded HIG reference corpus is not vendored into Fri.
