# Rebuild Fri trên macOS và iOS

Đây là điểm bắt đầu cho Codex trên Mac. **Bản hiện tại: 0.12.0 build 14 — Day tự nhận diện, mẫu Nhãn nhỏ.** Ưu tiên [hướng dẫn Day mới](docs/apple/20-DAY-INLINE-REBUILD.md) và [biên bản xác minh](docs/inline-capture-verification.md). Các đoạn 0.11.0 dưới đây mô tả mốc kế thừa, không thay thế source hiện tại.

Lịch sử: **Source bàn giao hiện nhắm 0.11.0 build 13; chưa được rebuild native trên máy Windows.** Đọc [các thay đổi từ lần rebuild Mac gần nhất và bộ kiểm tra 0.11.0](docs/apple/19-0110-REBUILD.md) trước các hướng dẫn cũ. Bản native có receipt gần nhất là **0.10.4 build 12**, universal Apple Silicon/Intel; kết quả và lỗi còn lại nằm trong [verification build 12](docs/apple/verification/mac-0.10.4-build12.md). Bộ handoff 0.8.2 ban đầu là lịch sử, không phải source cần rebuild.

**Cập nhật thiết kế 29/11/2026:** đọc [Apple-guided redesign](docs/apple-design-redesign.md) và [ảnh đối chiếu mới](docs/apple/reference-design/README.md) trước khi chỉnh giao diện. Đây là mốc lịch sử cho thiết kế ban đầu; tiếp tục giữ mọi tính năng native đang có và dùng các hợp đồng mới bên dưới.

**Tham chiếu hiện tại là source 0.11.0 trong bộ bàn giao; chưa push hoặc phát hành lên GitHub. Android dừng ở 0.5.0.** Dùng commit trong `CONTEST-SOURCE.json` của source ZIP hoặc HEAD của branch bàn giao, không tự thay bằng `origin/main`. Các hợp đồng 0.10.0–0.10.4 và bộ 104 ảnh palette đã duyệt vẫn được giữ. Không đổi link tải hoặc gọi bản ad-hoc là bản phát hành.

**Âm thanh 0.10.1:** đọc [Sound feedback](docs/apple/15-SOUND-FEEDBACK-REBUILD.md). Giữ lựa chọn tắt âm thanh giữa mọi cửa sổ; kiểm chứng Silent/lock/Spotify trên iPhone và Mac thật trước khi phát hành.

**Thiết kế đã duyệt 01/12/2026:** [Opaque workspace](docs/apple/16-OPAQUE-WORKSPACE-REVIEW.md) thay mặc định kính bằng nền đặc theo palette. Hướng dẫn mới này ưu tiên hơn yêu cầu main space kính trong các runbook cũ.

**Sidebar 0.10.3:** đọc [Sidebar navigation](docs/apple/17-SIDEBAR-REBUILD.md). Dùng các token sidebar riêng cho từng palette, nhóm Search/Workspace/Sources/Settings rõ ràng và giữ compact rail; main space vẫn opaque.

**Widget 0.10.4:** đọc [Widget composition](docs/apple/18-WIDGET-COMPOSITION-REBUILD.md). Kéo/resize/xóa widget phải giữ nguyên wallpaper, bốn góc trong suốt có khử răng cưa, nội dung vẫn opaque. Win32 chỉ là tham chiếu hành vi; cần kiểm chứng compositor macOS và WidgetKit riêng.

## Prompt để giao cho Codex trên Mac

> Đọc AGENTS.md, CODEX-APPLE-REBUILD.md, docs/apple/20-DAY-INLINE-REBUILD.md và docs/inline-capture-verification.md. Checkout đúng commit của branch codex/inline-capture-20261203, giữ thay đổi local và dữ liệu. Rebuild native 0.12.0 build 14 bằng project.yml/XcodeGen; xác minh Day tự theo cửa sổ foreground sau opt-in, nhãn nhỏ đúng word-range, không cướp focus, pause/lock/quit, bỏ qua ứng dụng và lưu transaction. Test Share extension trên iPhone/iPad, group/keychain, duplicate/overlap, chữ lớn và VoiceOver. Giữ tất cả tính năng 0.11.0, font/palette/opaque workspace/sidebar/widget đã duyệt. Ghi PASS/FAIL/NOT RUN theo thiết bị và SHA, kèm ảnh/video/log. Không sửa video/slide cũ, không đổi bundle ID/App Group/Keychain, không xóa dữ liệu. Build CI thành công không thay thế kiểm thử TCC/overlay/Share thật.

## Đọc theo thứ tự

0. [0.11.0 từ baseline build 12](docs/apple/19-0110-REBUILD.md): source/tính năng hiện hành, thứ tự test và các gate native còn thiếu. Sau đó đọc [Source automation / sidebar / OCR 0.10.0](docs/apple/14-SOURCE-AUTOMATION-REBUILD.md) như hợp đồng nền.
1. [Kế hoạch port 0.8.2 theo từng file](docs/apple/10-082-REBUILD-PLAN.md): trạng thái thực tế, thay đổi bắt buộc, phần phải giữ.
2. [Build, test, installer và iOS archive](docs/apple/11-082-BUILD-RUNBOOK.md): lệnh chạy được, signing và cách ghi kết quả.
3. [Hành vi keyboard/time picker](docs/keyboard-and-time-082.md) và [thiết kế/onboarding](docs/apple/09-FIRST-PLAN-REBUILD.md).
4. [Dữ liệu và migration](docs/apple/02-ARCHITECTURE-DATA.md), [WidgetKit](docs/apple/04-WIDGETKIT.md), [privacy/integrations](docs/apple/06-INTEGRATIONS-PRIVACY.md).
5. [Acceptance cases](apple/Handoff/acceptance.json), [design tokens](apple/Handoff/design-tokens.json), [fixtures](apple/Handoff/interaction-fixtures.json), [ảnh đối chiếu](docs/apple/reference-082/README.md).
6. [Sidebar 0.10.3](docs/apple/17-SIDEBAR-REBUILD.md) và [widget composition 0.10.4](docs/apple/18-WIDGET-COMPOSITION-REBUILD.md).

Các tài liệu 0.5/0.7 và verification cũ là lịch sử. Khi mâu thuẫn về giao diện, dùng contract 0.10.0–0.10.4 và verification mới; khi nói về tính năng native đã có, đọc source và giữ tính năng đó. Không coi ghi chú “Day deferred” cũ là yêu cầu xóa Day hiện có.

## Bắt đầu trên Mac

```sh
# Với checkout Git, xem HEAD và giữ công việc local.
# Với source ZIP, đọc provenance, không dùng Git từ thư mục cha.
if [ -e .git ]; then
  git status --short
  git log -1 --oneline --decorate
else
  cat CONTEST-SOURCE.json
fi
node apple/Tools/rebuild-handoff.cjs check
bash apple/Tools/rebuild-on-mac.sh doctor
node apple/Tools/rebuild-handoff.cjs receipt
```

Node 22+ và Python 3 dùng để kiểm tra/chuẩn bị; full Xcode + simulator runtime + XcodeGen dùng để build. Không cần OpenAI key để port giao diện và kiểm tra các fixture local. Các file ký mẫu nằm ở `apple/Handoff/Config/`; điền thông tin thật vào **apple/Config/Local.xcconfig** và các export plist local bị gitignore.

Font, logo, icon catalog, guidebook và mã tham chiếu đều đã nằm trong repo. Không cần lấy file từ ổ D: của máy Windows. [Asset catalog sẵn dùng](apple/Handoff/Assets.xcassets) là tài nguyên để tích hợp; nó chưa tự thay tài nguyên trong target Xcode. [Manifest](apple/Handoff/manifest.json) ghi checksum để phát hiện reference bị lệch.

**Phạm vi xác minh của bộ này:** kiểm tra file, checksum, fixture, asset generation và script trên Windows; các lệnh Xcode, signed WidgetKit, notarization và TestFlight cần chạy trên Mac. Xem [receipt của bộ handoff](docs/apple/12-082-HANDOFF-VERIFICATION.md).
