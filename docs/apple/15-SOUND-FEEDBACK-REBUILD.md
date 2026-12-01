# Sound feedback — Windows 0.10.1 reference

Read this after 14-SOURCE-AUTOMATION-REBUILD.md. Preserve the native macOS 0.10.4 build 12 implementation and its stronger native features. See [current Apple verification](verification/mac-0.10.4-build12.md) for Simulator, Mac UI/Keychain and release-signing results. Android development remains paused.

## Product contract

Four original, quiet cues support the existing visual feedback. They never replace text, focus, progress or error states. No launch sound, soundtrack, speech, network request or tracking. No sound on every keystroke, scroll, widget refresh or automatic rerender.

| Cue | Duration | Trigger |
| --- | --- | --- |
| hover | 45 ms | Mouse rests on an enabled action for 110 ms; at most once per 250 ms; suppressed for 300 ms after a click |
| click | 65 ms | Enabled button/menu/toggle activation, including keyboard; at most once per 70 ms |
| success | 240 ms | User marks a plan complete, including in a desktop widget |
| notification | 280 ms | Visible in-app status/toast; throttle 1.6 s and suppress identical messages for 8 s |

These are Fri design choices, not Apple-prescribed frequencies. `brand/sounds.cjs` defines the frequencies, mix levels and sample synthesis; `preview/sound.js` defines the reference lifecycle. Discrete controls make a short sound; dragging/resizing never produces a continuous stream. Stop older feedback when a higher-value cue arrives. Maximum two simultaneous voices. Release idle resources after 15 s.

Persist `settings.sounds: Bool`, default true for existing calendars that lack it. One **Sound effects** toggle belongs under Settings → Comfort. Turning it off immediately stops active cues and applies to every open window/widget; turning it on plays one click preview. Restore look must preserve this setting. Backups, encrypted storage and merge/reload retain it. A new app session starts silent until the user interacts. An unavailable audio device/API must never block an action or show an intrusive error.

Native system reminders retain the OS notification sound and obey notification permission/Focus/volume. When Fri sound effects are off, use a notification with no sound. Do not play the custom cue in addition to the OS notification. Do not play app sounds while the app is inactive or in the background.

## Assets and native adapter

1. From the repository root run `node brand/export-sounds.cjs`. This deterministically exports four 44.1 kHz mono PCM16 WAV files into `apple/Handoff/Sounds/` (about 56 KB total). No third-party sound license or API key is required; these are original mathematical waveforms authored for Fri. Do not normalize, amplify or loop them.
2. Add the four WAV files to the **app targets' Copy Bundle Resources** (macOS and iOS), preserving the basenames `fri-hover.wav`, `fri-click.wav`, `fri-success.wav`, `fri-notification.wav`. Do not add them to the WidgetKit extension. If using Swift Package resources, pass its resource bundle explicitly.
3. `apple/Handoff/FriSoundFeedback.swift` is a native adapter reference, deliberately outside the production target until built/tested on Mac. Merge it into FRIDesign or the app layer. It uses AVAudioPlayer and is not a WebView wrapper. Keep one owner per app; inject the same owner into native windows.
4. In `apple/FRI/FRIApp.swift`, initialize `setEnabled` from the calendar session's settings and observe settings updates. In `FRIWorkspaceView.swift` connect button/keyboard command actions; in `FRIImportView.swift` use notification only when the visible result changes. Never attach sound to `.body`, `.onAppear`, data polling or `onChange` of every task. Confirm actual filenames before editing because the native branch may advance.
5. Settings toggle calls `setEnabled`, persists settings, and optionally plays click when enabled. All actions call `play` *after* enabled/validation checks. Hover is macOS/pointer only, with a cancellable 110 ms delay. The owner implements the cooldown; the view cancels dwell on exit. Touch has no hover sound.
6. On `.scenePhase != .active`, route change/headphone removal, interruption or explicit mute, call `stop()`. Resume only on the next user action; never replay missed cues. The iOS adapter uses `.ambient`, so feedback mixes with music and respects Silent/lock. Do not use `.playback`, duck other music, or add background-audio entitlement for UI feedback.
7. WidgetKit widgets remain silent; they are not miniature persistent app windows. Interactive completion updates the timeline and visual state. Native macOS standalone widget windows can use the app owner only for direct user actions, with the shared mute setting. Do not claim parity by making WidgetKit execute background audio.

The website demo autoplays **silently**. Its explicit Sound off/on button auditions the same palette. This marketing preview preference is separate from a user's calendar settings.

## Required verification on Mac/iPhone

Run the existing build/test/archive runbook, then record these cases in the handoff receipt:

- A fresh launch and a widget timeline refresh are silent. Click, keyboard activation and pointer dwell produce exactly one appropriate cue. Disabled controls and typing stay silent.
- Rapid pointer traversal cancels dwell; repeated click/notifications are throttled. Successful completion keeps the visual checkmark. Errors remain readable with sound off and VoiceOver on.
- Toggle off during playback; switch windows, complete from widget, restart, restore a backup: mute stays off. Restore look does not re-enable sound.
- Test iPhone Silent switch/Action Button silent mode, lock, app backgrounding, interruptions, wired/Bluetooth headphones and Spotify/music playing. Music must continue unchanged. No cue resumes after an interruption without a new action.
- Test system reminders with and without notification authorization/Focus and with Fri sounds disabled. No duplicate in-app + OS sound.
- Confirm assets are in both app archives, absent from WidgetKit; no extra audio entitlement, no network audio, no always-running engine. Verify comfortable loudness on actual headphones/speakers; automated waveform checks cannot establish perceived loudness.

Do not mark macOS/iOS verified from Windows tests. Keep the current public Mac download until native verification, signing and packaging are completed on Mac.

## Primary references checked 2026-12-01

- [Apple: Playing audio](https://developer.apple.com/design/human-interface-guidelines/playing-audio) — sound should follow user/device audio choices.
- [AVAudioSession ambient](https://developer.apple.com/documentation/avfaudio/avaudiosession/category-swift.struct/ambient) — mixes with other audio and is silenced by Silent/lock.
- [AVAudioPlayer](https://developer.apple.com/documentation/avfaudio/avaudioplayer) — local file/buffer playback and preparation.
- Local skill: `apple-design/references/hig/feedback.md` → Best practices; `settings.md` → Best practices. Audio remains optional, with visual equivalents.
