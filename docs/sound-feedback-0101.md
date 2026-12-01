# Fri 0.10.1 — quiet feedback

December 1, 2026. Windows and browser release; Android development remains paused. Native macOS/iOS changes are a rebuild handoff, not a verified Apple binary.

## Behavior

- Four original, local cues: 45 ms hover, 65 ms click, 240 ms completion, 280 ms in-app notification. No downloaded audio, added dependency, microphone permission or telemetry.
- Hover requires mouse dwell; rapid traversal is silent. Click supports keyboard activation. Repeated notifications are rate limited. Startup, typing, scrolling, automatic widget refresh and background pages are silent.
- Settings → Comfort → **Sound effects** persists in calendar storage and propagates to desktop widgets. Off immediately stops feedback. Restore look preserves mute. Native reminders use the system notification sound, suppressed when this setting is off.
- Web Audio is created lazily after user input, uses cached short buffers, and closes after 15 seconds idle or when hidden/muted. Missing Web Audio fails silently without affecting any calendar interaction.
- Settings switches now have a visible off track and distinct on/off thumb treatment in all palette tokens.
- The autoplay website story includes completion and sound settings, with an explicit **Sound off/on** audition control. Its sound starts off. The widget walkthrough is recorded from the packaged Windows app in an isolated synthetic profile, on a virtual desktop composition; it does not expose the user's desktop.

## Product promise

**Your chaos has a time slot.** is the new website slogan. It appears in the footer and page/social metadata. The hero headline is “Life doesn’t come in calendar format. Fri fixes that.” It promises to organize the plans people supply, backed by source extraction, automatic valid imports and targeted clarification; it does not claim that every arbitrary source is supported or that fixed commitments can be automatically rescheduled. The existing product stories demonstrate import, clarification, conflict review and preparation.

## Verification

- Desktop regression suite: **98/98**, including actual Electron interactions, encrypted persistence, source handling, image OCR, keyboard and widget lifecycle.
- App regression suite: **62/62**. Includes real Web Audio buffer creation and output data, lazy allocation/idle release, input gating, notification throttling, mute/reload and keyboard behavior.
- After correcting off-switch visibility: **5/5** targeted sound/appearance checks, including Vietnamese text and light/dark views.
- Website: **18/18** existing interaction checks on Chromium/WebKit, zero axe violations; **4/4** download layout and sound demo checks at desktop/mobile widths.
- Final installer payload: **3/3** packaged checks (sound persistence/widget sync, keyboard/widget lifecycle, actual OCR import). Extracted `app.asar` matches the packaged source payload.
- Packaged live HTTPS source lab: **1/1**, login, delayed handoff, three linked schedule sections, auto-apply and remembered session after restart.
- Browser product journey passed: actual local image OCR, import/review, persistence, conflict correction, recovery and 375/768/1440 widths; no outbound uploads.
- Apple handoff: **198** reference checksums, **35** acceptance cases. Four PCM WAV resources plus a native Swift adapter reference and explicit integration/test instructions.

Windows Playwright WebKit does not expose AudioContext. That engine's tests verify settings and graceful silent fallback; audio synthesis/playback plumbing is exercised in Chromium and Electron. These automated checks do not establish perceived loudness on every speaker/headphone or verify iPhone Silent mode. Those Apple checks are explicitly required on Mac/iPhone before publishing a native update.

Windows installer remains unsigned. Packaging verification uses an extracted installer payload with isolated user data; it does not replace the user's existing installation or run the interactive NSIS wizard. Live Spotify account playback and real UEH server availability are not certified by this sound release.

## Rebuild

```sh
node brand/export-sounds.cjs
node preview/build.mjs
node desktop/prepare.cjs
npm test --prefix preview
npm test --prefix desktop
node --test website/verify-controls.cjs website/verify-sound.cjs
npm run dist --prefix desktop
node website/capture-widget-demo.cjs
node website/build.mjs
node apple/Tools/rebuild-handoff.cjs check
```

For Apple, start with [CODEX-APPLE-REBUILD.md](../CODEX-APPLE-REBUILD.md) and [Sound feedback rebuild](apple/15-SOUND-FEEDBACK-REBUILD.md). Do not replace the native SwiftUI app with the Windows/web implementation.

## Windows artifact

`FRI-0.10.1-win-x64.exe` — 139,240,935 bytes; SHA-256 `45ebd320fcfbde5b53f42e8d6179aa7fffd0515b0041dbb22da1785fea5c967c`.
