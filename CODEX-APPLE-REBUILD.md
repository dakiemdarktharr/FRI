# Rebuild Fri trên macOS và iOS

**Package bàn giao hiện tại:** [Day 0.13.2 cho Codex trên Mac](apple/Handoff/day-0.13.2/README.md), gồm prompt, lệnh và acceptance chưa chạy trên thiết bị thật. Source ZIP chỉ chứa ứng dụng, không cần website để rebuild. Theo phạm vi bàn giao mới, không cập nhật installer macOS/iOS ở máy Windows.

Đây là điểm bắt đầu cho Codex trên Mac. **Bản hiện tại: 0.13.2 build 18 — Day nhận diện lời hẹn đang gõ, mẫu Nhãn nhỏ.** Ưu tiên [hướng dẫn Day mới](docs/apple/23-DAY-REPEAT-SPEED-REBUILD.md) và [nghiên cứu/phạm vi đã kiểm chứng](docs/day-typing-research.md). Các đoạn 0.11/0.12 dưới đây mô tả mốc kế thừa, không thay thế source hiện tại.

Lịch sử: source 0.11.0 build 13 bổ sung các thay đổi sau lần Mac rebuild 0.10.4 build 12. Đọc [hợp đồng 0.11.0](docs/apple/19-0110-REBUILD.md) để giữ các tính năng kế thừa. [Receipt build 12](docs/apple/verification/mac-0.10.4-build12.md) là bằng chứng của bản cũ. Bản 0.12.0 đã có build Mac universal và iOS Simulator từ runner Mac; trạng thái test và giới hạn UI hiện tại nằm trong biên bản Day.

**Cập nhật thiết kế 29/11/2026:** đọc [Apple-guided redesign](docs/apple-design-redesign.md) và [ảnh đối chiếu mới](docs/apple/reference-design/README.md) trước khi chỉnh giao diện. Đây là mốc lịch sử cho thiết kế ban đầu; tiếp tục giữ mọi tính năng native đang có và dùng các hợp đồng mới bên dưới.

**Source hiện tại là 0.13.2 trên branch `codex/day-typing-20261203`, đã push lên GitHub. Android dừng ở 0.5.0.** Dùng commit trong `CONTEST-SOURCE.json` của source ZIP hoặc commit bàn giao, không tự thay bằng `origin/main`. Các hợp đồng 0.10.0–0.10.4 và bộ 104 ảnh palette đã duyệt vẫn được giữ. Mac ad-hoc và iOS Simulator chỉ là bản thử, chưa phải bản ký để phân phối thiết bị.

**Âm thanh 0.10.1:** đọc [Sound feedback](docs/apple/15-SOUND-FEEDBACK-REBUILD.md). Giữ lựa chọn tắt âm thanh giữa mọi cửa sổ; kiểm chứng Silent/lock/Spotify trên iPhone và Mac thật trước khi phát hành.

**Thiết kế đã duyệt 01/12/2026:** [Opaque workspace](docs/apple/16-OPAQUE-WORKSPACE-REVIEW.md) thay mặc định kính bằng nền đặc theo palette. Hướng dẫn mới này ưu tiên hơn yêu cầu main space kính trong các runbook cũ.

**Sidebar 0.10.3:** đọc [Sidebar navigation](docs/apple/17-SIDEBAR-REBUILD.md). Dùng các token sidebar riêng cho từng palette, nhóm Search/Workspace/Sources/Settings rõ ràng và giữ compact rail; main space vẫn opaque.

**Widget 0.10.4:** đọc [Widget composition](docs/apple/18-WIDGET-COMPOSITION-REBUILD.md). Kéo/resize/xóa widget phải giữ nguyên wallpaper, bốn góc trong suốt có khử răng cưa, nội dung vẫn opaque. Win32 chỉ là tham chiếu hành vi; cần kiểm chứng compositor macOS và WidgetKit riêng.

## Prompt để giao cho Codex trên Mac

> Đọc AGENTS.md, CODEX-APPLE-REBUILD.md, docs/apple/23-DAY-REPEAT-SPEED-REBUILD.md và docs/day-typing-research.md. Checkout đúng commit của branch codex/day-typing-20261203, giữ thay đổi local và dữ liệu. Rebuild native 0.13.2 build 18 bằng project.yml/XcodeGen. Xác minh AX chỉ đọc ô đang sửa sau opt-in, UTF-16 range gốc, nhãn không cướp focus, IME/pause/lock, Close/Cmd-Q/Dock Quit giữ Day, dừng riêng và login/logout, rồi lưu transaction. Kiểm tra ứng dụng thật từng adapter, không suy từ fixture. Test Share trên iPhone/iPad, group/keychain, duplicate/overlap, chữ lớn/VoiceOver. Giữ tính năng kế thừa và các thiết kế đã duyệt. Ghi PASS/FAIL/NOT RUN theo thiết bị/SHA kèm ảnh/video/log. Không sửa video/slide cũ, bundle ID/App Group/Keychain hoặc xóa dữ liệu. Build CI không thay thế TCC/overlay/Share thật.

## Đọc theo thứ tự

0. [Day 0.12.0 build 14](docs/apple/20-DAY-INLINE-REBUILD.md), [biên bản hiện tại](docs/inline-capture-verification.md), rồi [0.11.0 từ baseline build 12](docs/apple/19-0110-REBUILD.md). Sau đó đọc [Source automation / sidebar / OCR 0.10.0](docs/apple/14-SOURCE-AUTOMATION-REBUILD.md) như hợp đồng nền.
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

**Phạm vi xác minh:** Windows kiểm tra file/checksum/fixture; CI macOS thực sự compile Swift, build Mac và iOS Simulator. Native UI trên ứng dụng thật, signed WidgetKit/Share, notarization và TestFlight vẫn cần vòng nghiệm thu tương ứng. Xem [biên bản Day](docs/inline-capture-verification.md); [receipt handoff 0.8.2](docs/apple/12-082-HANDOFF-VERIFICATION.md) chỉ là lịch sử.
