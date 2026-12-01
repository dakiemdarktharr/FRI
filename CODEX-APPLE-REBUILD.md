# Rebuild Fri trên macOS và iOS

Đây là điểm bắt đầu cho Codex trên Mac. Native macOS hiện đã ở **0.9.1 build 9**, universal Apple Silicon/Intel, theo [receipt trên Mac](docs/apple/verification/mac-0.9.1-build9.md). Bộ handoff 0.8.2 ban đầu dùng commit `d31f0077745b85941b4fdd4e1bc3009de1e6a82b`; đó là mốc lịch sử, không phải lý do quay lại native 0.7.

**Cập nhật thiết kế 29/11/2026:** đọc [Apple-guided redesign](docs/apple-design-redesign.md) và [ảnh đối chiếu mới](docs/apple/reference-design/README.md) trước khi chỉnh giao diện. Đây là thay đổi source web/Electron/Android sau native build 8, chưa phải bản port SwiftUI đã kiểm chứng. Giữ mọi tính năng native đang có; chỉ áp dụng phần thiết kế còn thiếu rồi chạy acceptance trên Mac/iOS.

**Bản tham chiếu mới nhất: Windows 0.10.4; Android dừng ở 0.5.0 theo yêu cầu người dùng.** Đọc [Source automation + navigation](docs/apple/14-SOURCE-AUTOMATION-REBUILD.md) trước tiên. Đọc [Aqua + Spotify rebuild](docs/apple/13-AQUA-SPOTIFY-REBUILD.md) trước các runbook cũ. Bộ 104 ảnh palette đã được người dùng duyệt. Native Mac đã là 0.9.1 build 9; không đổi link tải hoặc tuyên bố đã port cho đến khi kiểm chứng trên Mac.

**Âm thanh 0.10.1:** đọc [Sound feedback](docs/apple/15-SOUND-FEEDBACK-REBUILD.md), dùng WAV và Swift adapter trong `apple/Handoff/`. Giữ lựa chọn tắt âm thanh giữa mọi cửa sổ; kiểm chứng Silent/lock/Spotify trên iPhone và Mac thật trước khi phát hành.

**Thiết kế đã duyệt 01/12/2026:** [Opaque workspace](docs/apple/16-OPAQUE-WORKSPACE-REVIEW.md) thay mặc định kính bằng nền đặc theo palette. Người dùng đã duyệt bộ 130 ảnh và cho phép commit, cập nhật installer và deploy. Hướng dẫn mới này ưu tiên hơn yêu cầu main space kính trong các runbook cũ.

**Sidebar 0.10.3:** đọc [Sidebar navigation](docs/apple/17-SIDEBAR-REBUILD.md). Dùng các token sidebar riêng cho từng palette, nhóm Search/Workspace/Sources/Settings rõ ràng và giữ compact rail; main space vẫn opaque.

**Widget 0.10.4:** đọc [Widget composition](docs/apple/18-WIDGET-COMPOSITION-REBUILD.md). Kéo/resize/xóa widget phải giữ nguyên wallpaper, bốn góc trong suốt có khử răng cưa, nội dung vẫn opaque. Win32 chỉ là tham chiếu hành vi; cần kiểm chứng compositor macOS và WidgetKit riêng.

## Prompt để giao cho Codex trên Mac

> Đọc AGENTS.md áp dụng cho workspace, CODEX-APPLE-REBUILD.md và các tài liệu được liên kết bên dưới. Kiểm tra git status và commit mới nhất trước khi sửa; giữ mọi thay đổi đang có của người dùng. Phát triển tiếp native project apple/FRI.xcodeproj, không tạo lại app hoặc thay bằng WebView. Đối chiếu Windows 0.10.4, đặc biệt docs/apple/14-SOURCE-AUTOMATION-REBUILD.md; không tiếp tục port Android mới trong bộ handoff, triển khai mọi mục chưa đạt trong acceptance.json, kiểm thử app macOS và iOS Simulator cùng widget. Giữ tính năng native Apple đang mạnh hơn Windows, đặc biệt Thư ký lịch. Dùng palette Aqua mặc định và 12 palette tùy chọn, Be Vietnam Pro, naive symbols, main space opaque theo palette mặc định và mọi card/control opaque; chỉ bật kính khi người dùng chủ động chọn, theo docs/apple/16-OPAQUE-WORKSPACE-REVIEW.md theo thiết kế đã được duyệt. Form có wheel chọn giờ và một Confirm; thêm keyboard navigation, bảo vệ draft, xử lý focus và widget persistence theo contract. Không thêm Day/AI mới. Sau khi build/test thành công, tạo app/installer macOS và archive iOS phù hợp với signing hiện có, lưu bằng chứng vào receipt. Không gọi unsigned/ad-hoc build là bản notarized hoặc coi Simulator là kiểm chứng thiết bị thật. Cập nhật tài liệu và Obsidian nếu máy có vault; commit và push GitHub. Chỉ thay link tải Mac sau khi bản mới đã được kiểm chứng. Không đổi bundle ID/App Group/Keychain của bản đang cài, không xóa dữ liệu người dùng.

## Đọc theo thứ tự

0. [Source automation / sidebar / OCR 0.10.0](docs/apple/14-SOURCE-AUTOMATION-REBUILD.md): tự thêm lịch hợp lệ, hỏi riêng mục thiếu/xung đột, giữ phiên đăng nhập.
1. [Kế hoạch port 0.8.2 theo từng file](docs/apple/10-082-REBUILD-PLAN.md): trạng thái thực tế, thay đổi bắt buộc, phần phải giữ.
2. [Build, test, installer và iOS archive](docs/apple/11-082-BUILD-RUNBOOK.md): lệnh chạy được, signing và cách ghi kết quả.
3. [Hành vi keyboard/time picker](docs/keyboard-and-time-082.md) và [thiết kế/onboarding](docs/apple/09-FIRST-PLAN-REBUILD.md).
4. [Dữ liệu và migration](docs/apple/02-ARCHITECTURE-DATA.md), [WidgetKit](docs/apple/04-WIDGETKIT.md), [privacy/integrations](docs/apple/06-INTEGRATIONS-PRIVACY.md).
5. [Acceptance cases](apple/Handoff/acceptance.json), [design tokens](apple/Handoff/design-tokens.json), [fixtures](apple/Handoff/interaction-fixtures.json), [ảnh đối chiếu](docs/apple/reference-082/README.md).

Các tài liệu 0.5/0.7 và verification cũ là lịch sử. Khi mâu thuẫn về giao diện, dùng contract Source automation 0.10.0 và Aqua/Spotify 0.9.1; khi nói về tính năng native đã có, đọc source và giữ tính năng đó. Không coi ghi chú “Day deferred” cũ là yêu cầu xóa Day hiện có.

## Bắt đầu trên Mac

```sh
git fetch origin
git status --short
# Chọn branch dựa trên main mới nhất sau khi bảo toàn công việc local.
git switch -c codex/apple-010 origin/main
node apple/Tools/rebuild-handoff.cjs check
bash apple/Tools/rebuild-on-mac.sh doctor
node apple/Tools/rebuild-handoff.cjs receipt
```

Node 22+ và Python 3 dùng để kiểm tra/chuẩn bị; full Xcode + simulator runtime + XcodeGen dùng để build. Không cần OpenAI key để port giao diện và kiểm tra các fixture local. Các file ký mẫu nằm ở `apple/Handoff/Config/`; điền thông tin thật vào **apple/Config/Local.xcconfig** và các export plist local bị gitignore.

Font, logo, icon catalog, guidebook và mã tham chiếu đều đã nằm trong repo. Không cần lấy file từ ổ D: của máy Windows. [Asset catalog sẵn dùng](apple/Handoff/Assets.xcassets) là tài nguyên để tích hợp; nó chưa tự thay tài nguyên trong target Xcode. [Manifest](apple/Handoff/manifest.json) ghi checksum để phát hiện reference bị lệch.

**Phạm vi xác minh của bộ này:** kiểm tra file, checksum, fixture, asset generation và script trên Windows; các lệnh Xcode, signed WidgetKit, notarization và TestFlight cần chạy trên Mac. Xem [receipt của bộ handoff](docs/apple/12-082-HANDOFF-VERIFICATION.md).
