# Brand film

The supplied promotional film sits immediately below the app demo. “Your chaos has a time slot.” is the section headline. The hero above keeps the brand and download action.

The video preserves its full 16:9 frame, loops without native player controls, and starts muted when at least 35% is visible. It pauses offscreen, when the tab is hidden, on the Pricing route, during the intro, or when the existing Pause animations control is active. Reduced-motion preference uses that same pause control. A 44px sound button sits outside the frame, aligned bottom-right, and supports keyboard activation. Enabling either film audio or demo sound mutes the other.

Media loads only when within 400px of the viewport. The source is selected once at load: 720p at viewport widths up to 700px; 1080p otherwise. Resizing does not restart the film or download the second rendition. A blocked autoplay attempt can be retried by activating the sound button.

## Assets

The user-supplied `S7IbDu4fn4dYT0hfbXnuqQ.mp4` is the source, preserved locally. It is not needed to rebuild the website: the derived assets below are committed. No content or timing was cut.

| Asset | Encoding | Size |
| --- | --- | --- |
| `assets/fri-film.mp4` | H.264, 1920×1080, yuv420p, AAC 128k, faststart | 10,556,510 bytes |
| `assets/fri-film-mobile.mp4` | H.264, 1280×720, yuv420p, AAC 112k, faststart | 5,343,939 bytes |
| `assets/fri-film-poster.jpg` | JPEG, 1600px wide, source frame at 1.5s | 157,193 bytes |

Both video renditions run approximately 42.52 seconds. The original was 47,973,659 bytes. Production serves external MP4 files; the standalone `FRI-website.html` embeds them for offline review.

## Build and verification

```sh
node website/build.mjs
node --test --test-concurrency=1 website/verify-film.cjs
```

Set `FRI_WEB_URL=https://getfri.vercel.app` to run against production. `FRI_BROWSER=chromium` or `webkit` selects one engine. Tests cover viewport playback, sound/keyboard, loop, route and tab pause, reduced motion, 320–1440px layout, mobile rendition selection and autoplay-policy retry. Existing controls, sound, responsive, positioning and website tests cover adjacent flows.

Windows WebKit on this host reports CSS-sized video dimensions and times out while capturing its video surface. It is used for media-state and layout checks only; decoded-size assertions and screenshots remain enabled for Chromium and Linux/macOS WebKit, including Linux CI. This is not a claim of a physical iPhone/Safari test.

Playback implementation follows [WebKit's inline/autoplay policies](https://webkit.org/blog/6784/new-video-policies-for-ios/) and [MDN's autoplay guidance](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay). Browser settings can still block autoplay; explicit sound-button activation retries it. This is a website-only change; desktop/native version remains 0.10.4.
