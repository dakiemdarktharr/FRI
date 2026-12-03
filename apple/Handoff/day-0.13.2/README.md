# Package rebuild Day 0.13.2 / build 18

Giao cho Codex trên máy Mac. Package này nằm trong repo và trong source ZIP ứng dụng; không chứa installer Mac/iOS. Source dùng chung và native nằm ở root repo, không chỉ trong thư mục package này. Dùng branch `codex/day-typing-20261203`; pin SHA bàn giao trong `CONTEST-SOURCE.json` hoặc release `v0.13.2-day-preview`, không tự đổi sang `main`.

1. Đọc [prompt](PROMPT-CODEX-MAC.md), [điểm bắt đầu](../../../CODEX-APPLE-REBUILD.md), [thay đổi build 18](../../../docs/apple/23-DAY-REPEAT-SPEED-REBUILD.md), [thiết kế](../../../docs/day-0131-design.md), [kết quả Windows](../../../docs/day-0132-verification.md).
2. Kiểm tra `git status`, lưu SHA và giữ dữ liệu/thay đổi đang có. Với ZIP không có Git, dùng provenance và SHA-256 cạnh ZIP. Bản app source không có `website/`; không cần tải website để build native.
3. Cần full Xcode, XcodeGen, Node.js 22+ và Python 3. Chạy các lệnh bên dưới, không tự cấp tài khoản, thay bundle ID/App Group/Keychain hoặc xóa profile.
4. Chạy [acceptance](acceptance.json) trên Mac và iPhone/iPad; cập nhật bản sao receipt, ghi PASS/FAIL/NOT RUN cùng thiết bị, OS, app nguồn, SHA và bằng chứng. Build thành công không đồng nghĩa AX/Share chạy được.

```sh
node apple/Tools/rebuild-handoff.cjs check
bash apple/Tools/rebuild-on-mac.sh doctor
python3 apple/Tools/run-core-tests.py
bash apple/Tools/rebuild-on-mac.sh generate
bash apple/Tools/rebuild-on-mac.sh build
bash apple/Tools/rebuild-on-mac.sh local-app
```

Script `build` biên dịch Mac, Mac WidgetKit và iOS Simulator; `local-app` tạo Mac ad-hoc để thử. Log ở `apple/artifacts/` từng lượt. Để thử native UI, dùng `mac-test`, `mac-sidebar-test` và `ios-test <SIMULATOR-UDID>` trong cùng script; không thay UDID simulator bằng thiết bị thật. Muốn archive thiết bị/Developer ID, dùng [runbook](../../../docs/apple/11-082-BUILD-RUNBOOK.md) và cấu hình signing chủ dự án đã cấp. Không coi Simulator ZIP là IPA hoặc ad-hoc là notarized.

CI đã chạy trước khi đổi phạm vi bàn giao: [run 47117975252](https://github.com/dakiemdarktharr/FRI/actions/runs/47117975252) ở `b42df3c63a76159cbbe14746c0e33c6aa475efcd`, 5 XCTest + 83 Swift Testing và build Mac/iOS Simulator đạt. Đây chỉ là bằng chứng compile/core; chưa phải kiểm thử máy thật. Không phát hành binary Apple từ lượt này.

Kết quả cần giao lại: commit sửa nếu cần, log/core/UI tests, receipt acceptance, ảnh/video ngắn thật của Day, hash và loại từng artifact. Giữ nguyên video/slide đã đóng băng. Không mang dữ liệu người dùng vào hồ sơ.
