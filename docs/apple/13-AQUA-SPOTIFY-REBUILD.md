# Aqua / Spotify: Windows 0.9.1 and Android 0.5.0 parity

This contract supersedes older Cloud/Ink/Teal and Spotify Embed-only guidance. The user approved the 104 palette screenshots on 2026-11-29. Native Mac 0.9.1 build 9 now includes the Aqua/Spotify port; see verification/mac-0.9.1-build9.md for its exact limits. Preserve those features and storage identities. The newer source/navigation behavior is specified in 14-SOURCE-AUTOMATION-REBUILD.md; new Android work is paused.

## Visual source of truth

- `brand/palettes.json` contains all 13 palettes with identical semantic light/dark values. Default `aqua`; names are Aqua, Harbor, Peach, Bloom, Dune, Iris, Slate, Linen, Tide, Cedar, Berry, Grove, Meadow. Persist the ID, not derived colors. Migrate unknown legacy IDs to Aqua without altering calendar data.
- `apple/Handoff/design-tokens.json` maps Aqua roles to native naming. Keep Be Vietnam Pro and Dynamic Type. Main workspace uses native material; cards, controls, menus and dialogs are opaque. Respect Reduce Transparency and Reduce Motion.
- Use `preview/polish.css`, `preview/app.js`, `preview/chrome.js` and `desktop/widget.css` for the final spacing. Modal maximum width 480, inset 24 desktop / 20 compact; one full-width Confirm. Do not add outer and inner padding twice. Keep a visible dismiss affordance and Escape.
- File menu: New plan, Add source, Check sources, Widgets, Calendar backup. Put planning tools and Settings in Edit. Preserve keyboard accessibility when removing decorative arrows; arrow key navigation still works.
- Custom file selection shows selected names/count, supports multiple files and folder selection. Advanced source settings retain explicit optional AI consent. Do not silently enable network inference.
- Day ring label stays inside the circle. Widget size reveals more content without scaling all typography. Native calendar rows remain the scrollable daily feed, with week/month/year modes.
- Sidebar/Day motion uses the selected palette's colors. Web shader speed is 0.24; reproduce its perceived movement, not the WebGL implementation, and stop animation offscreen or with Reduce Motion.

Generate the reference gallery locally with `node preview/build.mjs` then `node preview/capture-palettes.cjs` after installing `tests` dependencies. `test-results/palette-review/index.html` includes feed, month, form, and mobile-web views for each theme. This is not evidence of native iOS rendering.

## Spotify account connection

Use `integrations/spotify.cjs` as the behavioral contract and its tests for edge cases; port to Swift networking, never embed a Node process. The Windows reference is `desktop/spotify.cjs`; Android is `SpotifyConnection.kt`.

1. Adding Spotify opens a sheet with a public Client ID field, setup disclosure containing the exact redirect URI, and Connect. Validate 32 hexadecimal characters. Never request a Client Secret.
2. Authorization Code with PKCE S256, cryptographically random verifier and state, ten-minute transaction lifetime, exact redirect/state validation, single use. Request only `user-read-playback-state`, `user-read-currently-playing`, `user-modify-playback-state`.
3. macOS may use a loopback listener bound only to `127.0.0.1` with an ephemeral port. Register `http://127.0.0.1/spotify/callback` as documented by Spotify; display the actual setup URI. Close the listener on cancellation/timeout. Do not bind to all interfaces.
4. iOS needs a separately validated authentication return strategy. Prefer ASWebAuthenticationSession with an owned HTTPS Universal Link, Associated Domains entitlement and deployed AASA file. No domain or Apple signing entitlement is provisioned by this handoff. Do not invent a functioning callback or promise that the desktop loopback flow survives iOS background suspension. Complete the setup and test cold/warm returns on device before enabling Connect in a release.
5. Store tokens in Keychain; public Client ID can be preferences. Never put tokens in App Group UserDefaults, logs, clipboard, screenshots or Git. Keep calendar content entirely out of Spotify requests. Refresh tokens single-flight; handle rotated refresh tokens and serialize writes. Changing ID/disconnecting invalidates old in-flight requests.
6. Fetch current playback and available devices while the app is visible; approximately 15 seconds is sufficient. Pause on background, obey Retry-After, bound request time/body size. Handle 204 as no active playback, 401 refresh once, 403 account/app access or Premium requirement, 404 open Spotify, 429 backoff. Disable restricted device/actions.
7. Display intact album art and title/artist with the official Spotify logo from `brand/spotify/`. Link to its Spotify item. No recoloring/cropping/rotating album art. Use the supplied black or white logo with adequate contrast; do not recreate it from Fri symbols.
8. Controls act on the user's active Spotify device; this is not an embedded streaming player. Test phone-to-laptop device transfer with a real eligible account. Development-mode limits and Spotify Premium requirements remain external constraints.

Disconnect removes local credentials. Revoking app authorization on Spotify remains a separate user action. All providers should return actionable errors without clearing unrelated calendar data.

## Desktop widgets and WidgetKit

macOS floating widgets share selected palette/state with the host; redraw on preference changes. Preserve create, drag, resize, completion and deletion behavior. The Spotify slot opens account/playback controls in the host; it does not need a constantly running audio engine.

WidgetKit is system scheduled and cannot poll every 15 seconds. Supply a cached snapshot with an honest timestamp and use App Intents/deep links for supported actions. Keep credentials in an appropriate Keychain access group only when provisioning permits it. Do not claim Finder icon displacement, continuous playback animation, or immediate background updates unless independently implemented and verified.

## Build and acceptance

Run `node apple/Tools/rebuild-handoff.cjs check` and the existing `rebuild-on-mac.sh` / `archive-on-mac.sh` runbooks. Merge the handoff asset catalog deliberately into existing targets. Retain bundle IDs, App Groups, keychain access and migration behavior. Use `acceptance.json` plus existing date/time/import/keyboard fixtures; record results with `rebuild-handoff.cjs receipt`.

Verify macOS desktop widgets, iOS app and WidgetKit on their actual targets. Cover all palettes, accessibility text sizes, VoiceOver/focus, reduced motion/transparency, offline startup, cancelled/replayed OAuth, token expiry/revocation, restricted devices, and installation over the previous release without data loss. Simulator success is not physical-device OAuth evidence. Signing, notarization and TestFlight are independent gates. Keep current Mac download links until a replacement passes them.

## Primary references

- [Spotify redirects](https://developer.spotify.com/documentation/web-api/concepts/redirect_uri), [PKCE](https://developer.spotify.com/documentation/web-api/tutorials/code-pkce-flow), [design requirements](https://developer.spotify.com/documentation/design).
- [Spotify development-mode migration](https://developer.spotify.com/documentation/web-api/tutorials/february-2026-migration-guide).
- [ASWebAuthenticationSession](https://developer.apple.com/documentation/authenticationservices/aswebauthenticationsession), [associated domains](https://developer.apple.com/documentation/xcode/supporting-associated-domains), [WidgetKit](https://developer.apple.com/documentation/widgetkit).
