# Rebuild Fri trên macOS và iOS

Đây là điểm bắt đầu cho Codex trên Mac. Bản native đang theo mốc mới nhất **0.10.4 build 12**, universal Apple Silicon/Intel. Kết quả build và kiểm chứng của mốc này nằm trong [verification macOS/iOS 0.10.4 build 12](docs/apple/verification/mac-0.10.4-build12.md). Bộ handoff 0.8.2 ban đầu dùng commit `d31f0077745b85941b4fdd4e1bc3009de1e6a82b`; đó là mốc lịch sử, không phải lý do quay lại native 0.7.

**Cập nhật thiết kế 29/11/2026:** đọc [Apple-guided redesign](docs/apple-design-redesign.md) và [ảnh đối chiếu mới](docs/apple/reference-design/README.md) trước khi chỉnh giao diện. Đây là mốc lịch sử cho thiết kế ban đầu; tiếp tục giữ mọi tính năng native đang có và dùng các hợp đồng mới bên dưới.

**Bản tham chiếu mới nhất trên GitHub: Windows 0.10.4; Android dừng ở 0.5.0 theo yêu cầu người dùng.** Đọc [Source automation + navigation](docs/apple/14-SOURCE-AUTOMATION-REBUILD.md) trước tiên. Đọc [Aqua + Spotify rebuild](docs/apple/13-AQUA-SPOTIFY-REBUILD.md) trước các runbook cũ. Bộ 104 ảnh palette đã được người dùng duyệt. Native 0.10.4 build 12 giữ các tính năng Apple và port theo các hợp đồng 0.10.0–0.10.4. Không đổi link tải hoặc gọi bản ad-hoc là bản phát hành.

**Âm thanh 0.10.1:** đọc [Sound feedback](docs/apple/15-SOUND-FEEDBACK-REBUILD.md). Giữ lựa chọn tắt âm thanh giữa mọi cửa sổ; kiểm chứng Silent/lock/Spotify trên iPhone và Mac thật trước khi phát hành.

**Thiết kế đã duyệt 01/12/2026:** [Opaque workspace](docs/apple/16-OPAQUE-WORKSPACE-REVIEW.md) thay mặc định kính bằng nền đặc theo palette. Hướng dẫn mới này ưu tiên hơn yêu cầu main space kính trong các runbook cũ.

**Sidebar 0.10.3:** đọc [Sidebar navigation](docs/apple/17-SIDEBAR-REBUILD.md). Dùng các token sidebar riêng cho từng palette, nhóm Search/Workspace/Sources/Settings rõ ràng và giữ compact rail; main space vẫn opaque.

**Widget 0.10.4:** đọc [Widget composition](docs/apple/18-WIDGET-COMPOSITION-REBUILD.md). Kéo/resize/xóa widget phải giữ nguyên wallpaper, bốn góc trong suốt có khử răng cưa, nội dung vẫn opaque. Win32 chỉ là tham chiếu hành vi; cần kiểm chứng compositor macOS và WidgetKit riêng.

## Prompt để giao cho Codex trên Mac

> Đọc AGENTS.md áp dụng cho workspace, CODEX-APPLE-REBUILD.md và các tài liệu mới nhất được liên kết. Kiểm tra branch, git status và commit GitHub mới nhất; giữ mọi thay đổi đang có. Phát triển native `apple/FRI.xcodeproj`, không thay bằng WebView. Đối chiếu Windows 0.10.4, đặc biệt docs/apple/14–18; giữ tính năng native Apple, nhất là Thư ký lịch. Dùng palette Aqua và 12 palette còn lại, Be Vietnam Pro, main space opaque, sidebar riêng theo palette, và widget có viền ngoài trong suốt. Chỉ bật kính khi người dùng chủ động chọn. Kiểm tra đủ Mac/iOS Simulator và widget; báo PASS/FAIL/SKIPPED, không biến build-only hoặc Simulator thành xác nhận thiết bị thật. Nếu có lỗi UI/signing, ghi đúng trạng thái và tiếp tục các bước build/gói an toàn. Khi người dùng yêu cầu, commit với tác giả `ank-less` và push. Chỉ thay link tải Mac sau khi Developer ID, notarization, mở app và nâng cấp đã kiểm chứng. Không đổi bundle ID/App Group/Keychain, không xóa dữ liệu người dùng.

## Đọc theo thứ tự

0. [Source automation / sidebar / OCR 0.10.0](docs/apple/14-SOURCE-AUTOMATION-REBUILD.md): tự thêm lịch hợp lệ, hỏi riêng mục thiếu/xung đột, giữ phiên đăng nhập.
1. [Kế hoạch port 0.8.2 theo từng file](docs/apple/10-082-REBUILD-PLAN.md): trạng thái thực tế, thay đổi bắt buộc, phần phải giữ.
2. [Build, test, installer và iOS archive](docs/apple/11-082-BUILD-RUNBOOK.md): lệnh chạy được, signing và cách ghi kết quả.
3. [Hành vi keyboard/time picker](docs/keyboard-and-time-082.md) và [thiết kế/onboarding](docs/apple/09-FIRST-PLAN-REBUILD.md).
4. [Dữ liệu và migration](docs/apple/02-ARCHITECTURE-DATA.md), [WidgetKit](docs/apple/04-WIDGETKIT.md), [privacy/integrations](docs/apple/06-INTEGRATIONS-PRIVACY.md).
5. [Acceptance cases](apple/Handoff/acceptance.json), [design tokens](apple/Handoff/design-tokens.json), [fixtures](apple/Handoff/interaction-fixtures.json), [ảnh đối chiếu](docs/apple/reference-082/README.md).
6. [Sidebar 0.10.3](docs/apple/17-SIDEBAR-REBUILD.md) và [widget composition 0.10.4](docs/apple/18-WIDGET-COMPOSITION-REBUILD.md).

Các tài liệu 0.5/0.7 và verification cũ là lịch sử. Khi mâu thuẫn về giao diện, dùng contract 0.10.0–0.10.4 và verification mới; khi nói về tính năng native đã có, đọc source và giữ tính năng đó. Không coi ghi chú “Day deferred” cũ là yêu cầu xóa Day hiện có.

## Bắt đầu trên Mac

```sh
git fetch origin
git status --short
git log -1 --oneline --decorate
# Giữ công việc local; so sánh với origin/main trước khi cập nhật branch.
git diff --stat origin/main...HEAD
node apple/Tools/rebuild-handoff.cjs check
bash apple/Tools/rebuild-on-mac.sh doctor
node apple/Tools/rebuild-handoff.cjs receipt
```

Node 22+ và Python 3 dùng để kiểm tra/chuẩn bị; full Xcode + simulator runtime + XcodeGen dùng để build. Không cần OpenAI key để port giao diện và kiểm tra các fixture local. Các file ký mẫu nằm ở `apple/Handoff/Config/`; điền thông tin thật vào **apple/Config/Local.xcconfig** và các export plist local bị gitignore.

Font, logo, icon catalog, guidebook và mã tham chiếu đều đã nằm trong repo. Không cần lấy file từ ổ D: của máy Windows. [Asset catalog sẵn dùng](apple/Handoff/Assets.xcassets) là tài nguyên để tích hợp; nó chưa tự thay tài nguyên trong target Xcode. [Manifest](apple/Handoff/manifest.json) ghi checksum để phát hiện reference bị lệch.

**Phạm vi xác minh của bộ này:** kiểm tra file, checksum, fixture, asset generation và script trên Windows; các lệnh Xcode, signed WidgetKit, notarization và TestFlight cần chạy trên Mac. Xem [receipt của bộ handoff](docs/apple/12-082-HANDOFF-VERIFICATION.md).
