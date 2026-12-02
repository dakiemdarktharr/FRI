# FRI

> Candidate MoMo 0.11.0 (02/12/2026): [bàn giao ZIP và cách kiểm tra](docs/momo-handoff-2026-12-02.md) · [cách chạy, nghiệm thu và giới hạn](docs/momo-candidate-2026-12-02.md) · [tài sản/công cụ](docs/momo-assets-declaration.md) · [ledger](output/momo-implementation-2026-12-02/README.md). Các link/release bên dưới mô tả nền tảng công khai có trước, chưa phải deployment của candidate. Ảnh cần xác nhận tên OCR; văn bản/ICS rõ ràng vẫn tự thêm.

**Your chaos has a time slot.**

[Open the website](https://getfri.vercel.app/) · [Use Fri in your browser](https://getfri.vercel.app/app/) · [Download Windows 0.10.4](https://github.com/dakiemdarktharr/FRI/releases/tag/v0.10.4)

The browser calendar stores data in this browser and reads uploaded images locally. It supports manual plans and text/ICS/CSV/JSON imports. Every image-derived appointment title requires explicit review; eligible text/ICS creations can still be added automatically. Updates and cancellations require a preview and confirmation. Connected websites, native desktop widgets and behind-window glass belong to the desktop app. Android remains at the previous locally debug-signed 0.5.0 alpha; new Android work is paused. Current platform focus is Windows and native macOS/iOS.

A local-first calendar with an opaque palette workspace, optional native glass and desktop widgets. **Premium: 50,000 VND/month, coming soon. No payments or account signup are enabled.**

- **Website:** https://getfri.vercel.app — XP-style opening, halftone surf, continuous app demo and Pricing.
- **Installers:** [GitHub Releases](https://github.com/dakiemdarktharr/FRI/releases).
- **Review files:** [website HTML](FRI-website.html) and [app HTML](FRI-liquid-glass.html), both self-contained.
- **Design handoff:** [fri_design_guidebook.pdf](docs/fri_design_guidebook.pdf) and [Apple platform handoff](docs/apple-handoff.md).
- **Latest update:** [Clean desktop widget composition](docs/widget-compositor-0104.md) — moving and resizing widgets preserves the wallpaper, with smooth transparent corners. Previous: [Distinct sidebar](docs/sidebar-0103.md) and [opaque palette workspace](docs/opaque-workspace-0102.md). [Quiet sound feedback](docs/sound-feedback-0101.md) — optional local hover, click, completion and notification cues, shared widget mute and an opt-in website sound preview; Windows 0.10.2.
- **Previous update:** [Source automation and navigation](docs/source-automation-010.md) — automatic valid imports, authenticated portal verification, 30-image OCR corpus, two-state sidebar and custom menus; Windows 0.10.0. All 13 approved palettes remain.
- **Rebuild on a Mac:** [Codex Apple rebuild kit](CODEX-APPLE-REBUILD.md) — current source targets 0.11.0 build 13, including typed source operations, lifecycle review/Undo, integrity-checked backups and sidebar regressions. The latest native receipt remains 0.10.4 build 12; the new source still needs Xcode execution.

## First-plan release

Windows **0.8.2** and Android **0.4.2/code 6** use the newest shared recognition rules, an optional first-plan sample and the original naive Fri identity. Windows reads selected foreground chat windows with Pause/Forget; Android accepts explicit text/image shares and requires review before saving. [Keyboard and time picker](docs/keyboard-and-time-082.md) · [Appearance update](docs/appearance-081.md) · [First-plan release and verification](docs/first-plan-release.md) · [MoMo research](docs/momo-tech-contest-2026.md) · [Exact Apple rebuild](docs/apple/09-FIRST-PLAN-REBUILD.md). [Android share flow](mobile/docs/meeting-share.md) · [Build verification](docs/build4-windows-android-verification.md). All current web/Electron/Android app screens use bundled [Be Vietnam Pro typography](brand/README.md), with simplified actions and decorative subtext removed. Native system controls and Glance widgets keep platform fonts.

## Aqua and Spotify update

Windows **0.9.1** / Android **0.5.0** add 13 approved palettes, compact forms and menus, and user-configurable Spotify account linking. [Release scope and verification](docs/palette-spotify-release.md) · [Apple rebuild contract](docs/apple/13-AQUA-SPOTIFY-REBUILD.md).

## Use FRI

Start with **New → Schedule** or **One-time deadline**. Name your plan, choose the time with the hour/minute/AM–PM wheels, then press **Confirm**. FRI asks for missing information one card at a time and checks overlaps before saving. Complete each task to fill the day ring. The default feed scrolls through Today, Tomorrow and following days. One selector switches to week, month or year; date tabs stay available. Search, edit, bulk delete, undo, backup and restore are available from the sidebar and menus.

**File → Widgets → Create on desktop** opens a drawing overlay. Drag out an area, then release. Move the widget by its header, resize from its bottom-right grip (or use arrow keys on the focused header/grip), and complete the current task directly. Its content adapts to the available space. Windows Explorer icons move out of its area when Auto arrange icons is off, and unchanged positions are restored when the last widget closes. The Electron macOS variant uses a floating window without Finder icon reflow. The separate native Apple app has AppKit/WidgetKit source; signed extensions and device behavior retain their own verification gates.

**Desktop Sources → Add a source** accepts links, images, folders and files (ICS, JSON, CSV, text, HTML, PDF with text, DOCX). Structured readers and Windows OCR run locally; optional OpenAI handles complex sources. Eligible future creations from non-image sources are added automatically; image titles must be reviewed, and updates/cancellations stay pending until confirmed. Required missing details appear one card at a time, and fixed-time conflicts stay in Sources for review. Past/duplicate records are skipped. **Check sources** retries held records; it is no longer required after a successful import. Web PDF/Word input requires exported page images or pasted text. [Import flow and boundaries](docs/smart-import.md).

Weather fetches a real Open-Meteo forecast for a chosen city. Spotify links your account with your own Client ID via PKCE. Add the widget, enter the ID, register the displayed Redirect URI, and connect. Choose an active Spotify device to control playback and see its album cover. Spotify Premium and developer-app access apply; no Client Secret is required. Maps opens an interactive OpenStreetMap view for a city you choose. Health is a manual step entry. These optional actions disclose the provider receiving the request. [Privacy boundaries](docs/privacy.md).

Fri uses **Aqua** by default, plus 12 selectable palettes with light and dark themes. The workspace is opaque by default; transparency is an explicit setting. The Windows x64 option uses a guarded Direct3D desktop-refraction layer from @hicccc77/electron-liquid-glass with solid fallbacks; it is not Apple's compositor. The native Apple implementation and its gates are described in the rebuild kit. Appointment cards, buttons and dialogs remain opaque. Desktop widgets keep fixed type sizes and reveal additional content as they grow, with + in empty integration slots.

### Thư ký lịch cho Zalo và Messenger

Windows 0.8.2 uses **Edit → Calendar assistant** and reads only the exact approved foreground window. It detects newly visible sent invitations or confirmed exchanges, not the unsent composer. Pause retains the source; Forget removes it. Android uses explicit Share. The native Mac behavior below is broader and is not a Windows/Android parity claim.

**macOS native 0.9.1 build 9** có Aqua, 12 palette bổ sung, Spotify Connect và widget AppKit. [DMG development cho Apple Silicon và Intel](artifacts/macos/development/FRI-0.9.1-build9-mac-universal-development.dmg) · [Kết quả kiểm thử](docs/apple/verification/mac-0.9.1-build9.md).

**macOS native 0.8.2 build 8** có lịch mẫu tùy chọn, bộ chọn giờ theo từng phút, phím tắt và nút **Add ready plans**. Thư ký lịch vẫn chạy trên thanh menu và ghi nhớ nguồn đã chọn. Bản DMG dùng chung cho Apple Silicon và Intel, ký ad-hoc để thử nghiệm và chưa được Apple notarize. [Tải DMG](artifacts/macos/latest/FRI-mac-arm64.dmg) · [Kết quả kiểm thử](docs/apple/verification/mac-0.8.2-build8.md).

Mở **File → Thư ký lịch…** rồi chọn cửa sổ chat muốn dùng. Trên Mac, bấm **Cho phép chọn cửa sổ chat…** khi mới thiết lập. Bạn có thể bấm **Thử với hội thoại mẫu** để xem gợi ý trước khi cấp quyền. Muốn dùng sau khi khởi động lại, bật **Mở FRI khi đăng nhập**.

Trên macOS, khi bạn đang gõ “ê xíu 9h trạm k” trong cửa sổ Zalo đã chọn, FRI có thể hiện **Bạn có muốn lên lịch hẹn này?** ngay trước khi gửi. Bạn vẫn gõ tiếp được. Nếu ngày hoặc buổi chưa rõ, bạn chọn lại khi lưu. Với lời rủ như “ê xíu trạm k”, FRI giữ địa điểm và hỏi giờ cụ thể. Nếu bạn gửi trước khi gợi ý kịp hiện, FRI có thể nhận ra lời rủ từ tin mới của bạn trong cửa sổ Zalo đang xem.

Ví dụ, một người hỏi “Thứ sáu 19:00 họp nhé?” và bạn trả lời “Ok, mình đi”. FRI đề xuất lịch họp khi nhận diện được phần hỏi và phần chốt trong vùng chat. Chọn **Xem và lưu** để sửa và xác nhận hoặc **Bỏ qua** để đóng. Trên Mac, đưa cửa sổ chat ra trước. Trên Mac, chọn **Nhớ trang** cho Chrome/Safari để tự nhận lại đúng dịch vụ. Nếu chỉ chọn một cửa sổ, chọn lại khi cửa sổ thay đổi. Trên Linux dùng PipeWire, chọn cửa sổ trong hộp thoại của hệ thống mỗi phiên nếu được yêu cầu. Bạn có thể tắt nhận diện từ biểu tượng FRI trên thanh menu hoặc khay hệ thống.

## Day and calendar insights

Day’s circular wave opens source intake. **Edit → Calendar insights** retains the existing local planner, which automatically checks Fri's existing calendar for conflicts and approaching deadlines. It proposes moving only flexible work; the user clicks to apply. There is no chat prompt requirement. Optional OpenAI **GPT-6 Luna, max reasoning** ranks the validated suggestions through the desktop main process.

Enter `OPENAI_API_KEY` in the ignored `desktop/.env.day`, run `node start-day.cjs`, then enable OpenAI inside Day → **Cách Day hoạt động**. The HTML preview supports local suggestions. See [Day setup, architecture and limitations](docs/day-ai.md). No hosted inference service is deployed by this branch.

## Android

The [Android local alpha](mobile/README.md) starts with an Expo/React Native app, Kotlin/Room storage, native Compose configuration, and two Glance home-screen widgets. Read its [verification status](mobile/docs/verification.md) before relying on a feature. Android does not yet include all desktop integrations; APKs are local test builds, not a store release.

The accepted design and source workflow are recorded in [Cloud feed ground truth](docs/cloud-feed-redesign.md).

## Native Apple development

Open `apple/FRI.xcodeproj` in Xcode. `FRIMac` is the standalone SwiftUI/AppKit Mac app, with encrypted local storage, a login-Keychain key and desktop widget windows. Use **File → Widgets → New Desktop Widget**; the top bar moves it, the bottom-right grip resizes it, and its menu provides sizes, placement, date and keep-on-top controls. Widget windows restore with the app and share its calendar directly. They require FRI to remain running.

`FRIMacWidgetKit` and `FRIiOS` embed the system WidgetKit extensions and use App Group/Keychain sharing; those configurations require the owning developer team. The standalone Mac configuration never silently falls back from a failed shared store. Transfer calendars between the standalone and App Group configurations using a JSON backup. These native apps are separate from the Electron download described above.

The native 0.7.0 development build opens in the Cloud feed and includes week, month and year views. Add files, text or links under **Sources**, review missing details and use **Refresh** to apply prepared plans. The shared Windows planner reserves fixed appointments first and keeps unresolved conflicts for review. See the [production acceptance ledger](docs/apple/verification/PRODUCTION-READINESS.md) and [earlier WidgetKit build evidence](docs/apple/verification/WIDGETS-2026-11-23.md).


## Develop and verify

Use Node.js 24. Run commands from the repository root:

```powershell
npm ci --prefix preview
npm ci --prefix tests
npm exec --prefix tests -- playwright install chromium webkit
npm ci --prefix desktop
node desktop/node_modules/electron/install.js
npm run build --prefix preview
npm start --prefix desktop

npm run prepare:ui --prefix desktop
npm test --prefix desktop
npm test --prefix preview
npm test --prefix tests
npm ci --prefix website
node website/build.mjs
node website/verify-v2.cjs
node website/verify-responsive.cjs
npm run dist --prefix desktop
```

The website builder writes a standalone HTML with embedded video, plus a smaller served page and video asset in website/public. Website tests generate screenshots and 276 frame captures under test-results. See [web verification](docs/web-verification-2026-11-23.md) and [desktop ground truth](docs/desktop.md) and [release verification](docs/release-verification.md).

Docker serves the browser version, without OS glass or native widgets:

```powershell
docker compose up --build -d
# http://127.0.0.1:8080
docker compose down
```

## Release boundaries

For the macOS “damaged” download failure and the required signed release pipeline, see [macOS download repair](docs/macos-download-repair.md). On macOS, `npm run dist --prefix desktop` now requires Developer ID signing and notarization. Use `npm run dist:mac:development --prefix desktop` only for local development artifacts.

v0.8.2 is a Windows-first release. Core calendar, ICS import and local planning work without API keys; optional source extraction uses the user’s OpenAI key. Calendar data is encrypted locally with OS-provided keys. No calendar-content server or telemetry exists. Windows installers replace old application files and retain user data; update installation happens after download succeeds. Builds are unsigned until signing certificates are supplied. Mac CI artifacts are development builds requiring signing, notarization and physical-device review before a supported Mac release.

Premium entitlement, account signup, OAuth/Spotify Web Playback SDK, Google Places/Routes APIs, automatic shared-calendar linking, multimodal Day and an iOS app are not shipped. Day has local suggestions plus separately opted-in OpenAI ranking; import consent does not enable Day. ICS import expands bounded recurrences and splits overnight events. Nested travel/context planning remains in the earlier research workspace in index.html and is not exposed in this desktop UI.

[Apple build and parity guide](docs/apple/00-START-HERE.md) · [0.7.0 redesign verification](docs/release-verification-0.7.0.md) · [0.6.1 import verification](docs/release-verification-0.6.1.md) · [0.6 verification](docs/release-verification-0.6.0.md) · [Current release scope](docs/release-plan.md) · [Technology](docs/technology.md) · [Ocean asset license](website/assets/NOTICE.md)
