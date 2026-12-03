# Bắt đầu rebuild FRI trên Apple

**Source hiện tại: 0.13.2 build 18, nhánh main.** Bắt đầu ở [package cho Codex trên Mac](../../apple/Handoff/day-0.13.2/README.md) và [CODEX-APPLE-REBUILD.md](../../CODEX-APPLE-REBUILD.md). Package có prompt, lệnh build và acceptance chưa chạy trên thiết bị thật.

Ưu tiên [Day build 18](23-DAY-REPEAT-SPEED-REBUILD.md), [thiết kế nhãn nhỏ](../day-0131-design.md), [biên bản hiện tại](../day-0132-verification.md). Các chương 0.5–0.10 còn lại ghi hợp đồng nền và lịch sử; dùng source và hướng dẫn mới khi có mâu thuẫn. Những yêu cầu “không phát triển Day” hoặc workspace glass trong ghi chú cũ đã được thay thế bởi yêu cầu Day và thiết kế opaque hiện hành.

Giữ dữ liệu, bundle ID, App Group, Keychain, WidgetKit, Share, nguồn, backup/Undo và các tính năng đã có. Các tài liệu kiến trúc, tích hợp, build/signing và receipt nền được giữ để tránh mất tính năng khi rebuild.

Xcode/core PASS không chứng minh AX/TCC, nhận diện Zalo Mac hoặc Share iPhone/iPad đã đạt. Chạy từng acceptance thật, ghi SHA/thiết bị/OS/app và PASS/FAIL/NOT RUN. Không phát hành installer Apple từ máy Windows; việc rebuild tiếp tục trên Mac theo package.
