# Day đang gõ — native 0.13.0 build 16

Thay đổi sau 0.12.0 build 14; không sửa artifact đã đóng băng. Đọc [nghiên cứu và giới hạn nền tảng](../day-typing-research.md), [thiết kế Nhãn nhỏ](../inline-capture-design.md).

- Parser dùng chung bổ sung câu đang sửa, sourceSpan UTF-16 gốc, baseline theo control, loại phủ định/điều kiện/trích dẫn và phân biệt timestamp tác giả với mốc soạn bản nháp. Toàn câu mới có thể được điền ngày tương đối theo thời điểm quan sát, giải thích trong form; bản nháp cũ không được đổi ngày ngầm. Có highlight nền nhẹ + gạch dưới, nhận câu “ngày mai 10:00 hợp nhé”, loại “không họp”.
- `FRIEditAccessibility.swift` đọc ô AX có focus, writable, không secure; lấy caret và bounds theo từng dòng. Không đọc clipboard, hook phím hoặc chụp màn hình trong chế độ mặc định.
- `FRIInlineAgent.swift` mặc định “Lời hẹn đang gõ”, permission Trợ năng; kiểm tra lại nguồn và text trước vẽ. “Văn bản hiển thị” vẫn dùng ScreenCaptureKit/Vision với quyền riêng.
- Close/Cmd-Q/Dock Quit giữ Day; nút dừng riêng kết thúc app. SMAppService main app đăng ký khi bật lần đầu, không bật lại login item chỉ vì đổi chế độ. Logout/tắt máy không bị chặn. Apple Event login launch tránh mở lịch bình thường; cần xác minh trên máy thật.
- iOS dùng chung parser và Share extension như trước. Không có luồng cross-app tự động do giới hạn nền tảng.

## Rebuild và kiểm tra

1. Checkout đúng SHA; `xcodegen generate --spec apple/project.yml` để đưa adapter mới vào project.
2. `python3 apple/Tools/run-core-tests.py`: có test raw NFD/emoji, sourceSpan, đổi control và ngày tuyệt đối.
3. Workflow `day-inline-apple.yml` build Mac universal arm64/x86_64 ad-hoc và iOS Simulator kèm Share; lưu host/Xcode/log/project/SHA.
4. Thiết bị thật cần signing/provisioning cho app/widget/share. ZIP Simulator không phải IPA, Mac ad-hoc chưa notarized.

## Acceptance trên Mac/iPhone thật còn cần

Mac: Trợ năng grant/revoke; TextEdit và ô nhắn tin thật; IME tiếng Việt; đúng start/end với wrap/scroll/Retina/màn phụ; nhãn không lấy focus; bỏ qua/xác nhận; lưu rồi đóng/mở; Cmd-Q/Dock Quit; Pause, khóa/ngủ; logout/login không bật cửa sổ lịch; dừng riêng không tự hồi sinh trong phiên.

iOS: Share từ Notes/Safari, ngày tương đối chưa rõ, duplicate/overlap, lưu cùng kho, chữ lớn/VoiceOver. Không dùng CI compile làm bằng chứng tương tác native. Cập nhật receipt riêng khi các phép thử thực sự đã chạy.
