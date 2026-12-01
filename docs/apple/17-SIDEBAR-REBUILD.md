# Sidebar navigation — Windows/browser 0.10.3

December 1, 2026. Implemented in the shared Windows/browser UI from the user's sidebar references. Native macOS/iOS execution is still a separate release gate.

## Surfaces

Use `brand/palettes.json` (also mirrored into FRIDesign resources). Each Light/Dark palette now includes `sidebar`, `sidebarMuted`, `sidebarLine`, and `sidebarHover`. Main space continues to use opaque `bg`; cards and the selected navigation row use `paper`.

The sidebar is a separate opaque plane. Its surface contrast against main space is at least 1.2:1, a visual distinction target, not a WCAG text requirement. Sidebar body/secondary text meets 4.5:1 or higher. Do not reuse `bg` for both areas, apply opacity to the whole sidebar, or dim text through an ancestor opacity. The optional moving gradient/custom image is confined to a 90 px header wash; labels and navigation remain readable on their dedicated surface.

## Layout and interactions

- Expanded desktop width remains 224 px; compact rail is 76 px. Internal horizontal padding: 14 px expanded / 10 px compact. Use 44 px minimum navigation/search targets, 12 px row corners, consistent 21 px symbols, and restrained separators.
- Header: Fri mark/wordmark and a sidebar toggle. Below: one Search row with icon, label and `/` keyboard hint. Follow with Today navigation and the primary New action.
- Workspace group: My feed and Calendar. Selected row uses an opaque card, semibold label and accent icon; the selection is not communicated by color alone.
- Sources group: a full-width Add a source row, existing sources and import progress. Keep existing auto-import, draft protection, cancellation and conflict handling.
- Settings and profile form the bottom group. Keep Settings available from the menu and keyboard too. Short windows can scroll the sidebar so no action is trapped offscreen.
- Compact: hide text/group labels and day switch; retain searchable accessible names/tooltips on search, create, feed, calendar, sources, Settings and profile. Keep the sidebar visible as an icon rail.
- Mobile web uses a 260 px drawer, a 44 px Close target, focus containment, an inert background, Escape to close and focus restoration. Native iPhone should retain its native navigation pattern; apply the palette distinction to drawers/side panels and do not force a desktop rail into the phone layout.

Native FRI is local-first and has no signed-in account/profile surface. Keep its Services, Settings and Guide actions available in the footer; do not invent an account flow to mimic the Windows profile row.

Canonical implementation: `preview/navigation.css`, `preview/shell.html`, `brand/palettes.cjs`. Website demonstration: `website/app.js` and `website/design.css`. Visual references: `docs/apple/reference-0103/`.

## Verification on Mac/iOS

Run every palette in Light/Dark; verify distinct surfaces, selected state, larger text, compact/expanded layout, Search, source dialog close, Settings, profile, keyboard focus and resize. Preserve calendar data, account settings and all native capabilities. Check `sidebar-navigation-surfaces` in `apple/Handoff/acceptance.json` only after executing the native case.

Windows/browser tests: `brand/palettes.test.cjs`, `preview/sidebar.test.cjs`, `preview/navigation.test.cjs`, `preview/keyboard.test.cjs`, `preview/appearance.test.cjs` and `desktop/brand.test.cjs`.

Design basis: installed Apple Design references `sidebars.md` → Best practices (grouping, familiar symbols, hiding/revealing); `layout.md` → Visual hierarchy; `accessibility.md` → Vision and Mobility; `dark-mode.md` → Colors. These principles are translated to Electron/web; the custom palette surface and spacing are Fri design decisions. The user's opaque-background preference takes precedence over material recommendations.
