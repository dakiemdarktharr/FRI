# Fri 0.10.3 — a clearer place to navigate

The sidebar now has a separate palette surface from the opaque calendar workspace across all 13 palettes, Light and Dark. Search has its own row; workspace, sources and account controls are grouped with quieter separators. The current view sits in an opaque rounded row. Expanded and compact sidebar controls share the same symbols, spacing and accessible names.

The moving gradient or custom image remains as a header wash. Existing calendar, import, widget and sound features are retained. Website demo and Apple rebuild references match this revision. No Android release or native macOS/iOS binary is included.

## Verification

- All 26 palette/mode combinations have distinct sidebar/workspace surfaces; text and secondary labels meet WCAG AA. Surface separation is at least 1.2:1, a design target separate from text contrast requirements.
- Chromium and WebKit passed sidebar actions in expanded, compact and mobile modes, with no horizontal overflow or runtime errors.
- Twelve focused regression checks passed: appearance/accessibility, keyboard, navigation/dialog closure, and opaque workspace behavior.

- Four tests passed against the extracted 0.10.3 NSIS payload: native appearance/sidebar actions, keyboard/widgets, offline image import and sound persistence. Its ASAR hash matches the unpacked build; the package audit found required offline resources and no development credentials.
- Upgrade from 0.10.2 preserved the isolated synthetic calendar, other settings and explicit material choice. A changed material choice persisted across restart.
- Website passed 18 main checks and four control/demo-sound checks in Chromium/WebKit. An additional control rerun verified sidebar/profile bounds at 1440/900 px and mobile layout at 390 px after correcting the demo's vertical spacing. Axe found no WCAG A/AA violations in the tested view. The unchanged ocean frame suite was not repeated.
- The widget walkthrough was recorded again with the 0.10.3 Windows binary. Mobile lint/typecheck passed after the generated palette resource was synchronized; Android development remains paused.
- Apple handoff validation passed for 218 reference files and 38 native acceptance cases. Native execution remains unverified and is defined in [the sidebar contract](apple/17-SIDEBAR-REBUILD.md).

Windows artifact: `FRI-0.10.3-win-x64.exe`, 139,241,954 bytes. SHA-256:

```text
20ba49dbea598862c07793d5fd66989998058a251e4dfbbd4d9dab3bc14fe56e
```

Signing is unchanged (unsigned). Package tests used extracted installer payloads and isolated profiles; no personal installation or calendar was modified.
