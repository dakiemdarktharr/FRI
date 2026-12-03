# Prompt cho Codex trên máy Mac

Tiếp tục FRI Day 0.13.2 build 18 từ đúng commit của bản bàn giao trên branch `codex/day-typing-20261203` hoặc `CONTEST-SOURCE.json`. Đọc AGENTS.md nếu có, CODEX-APPLE-REBUILD.md, apple/Handoff/day-0.13.2/README.md, docs/apple/23-DAY-REPEAT-SPEED-REBUILD.md, docs/day-0131-design.md và docs/day-0132-verification.md. Bảo vệ thay đổi local, dữ liệu, bundle ID, App Group, Keychain, widget, Share và các tính năng đã có từ lần Mac rebuild cuối.

Mục tiêu: khởi tạo Day một lần; Close/Cmd-Q/Dock Quit của lịch vẫn giữ helper/tray, có Dừng Day riêng và tùy chọn login. Khi người dùng gõ mới lời hẹn Việt/Anh trong ô được hỗ trợ, highlight đúng câu và hiện nhãn nhỏ; không cần bôi đen/copy. Sau bỏ qua, hủy hoặc lưu, xóa rồi gõ lại cùng câu hay câu khác đều phải được gợi ý. Xác nhận lại cùng lịch không được tạo trùng. Thiếu chứng cứ ngày/giờ không tự đoán để lưu.

Windows đã sửa rich editor thay node và focus baseline; Mac vẫn giữ AX element identity chặt. Phải kiểm tra điều này trên Mac thật, tái hiện trước khi sửa. Không copy cơ chế Win32 một cách máy móc hoặc coi PASS Zalo Windows là PASS Mac. Giữ geometry/UTF-16 chính xác, nhận diện sau input thật, không đọc lịch sử hay ô mật khẩu. Kiểm tra IME Việt, NFD/emoji, nhiều dòng, scroll, Retina/màn phụ, focus/đổi hội thoại, giữ nhãn >30 giây, pause/lock/grant/revoke TCC và login. Đo typing-to-visible với định nghĩa rõ; không làm yếu cổng quyền, focus hay geometry để đạt tốc độ.

Giao diện theo mẫu nhãn nhỏ và apple-design: bỏ mô tả phụ trang trí, giữ label trường/cảnh báo cần thiết, nguồn thu gọn, không clipping khi chữ lớn/sáng/tối, reduced motion, không cướp focus. Chỉ người dùng xác nhận mới lưu.

iOS chỉ dùng Share extension, không triển khai overlay đọc tin nhắn xuyên app. Thử Share Việt/Anh từ Notes/Safari hoặc app có share; ngày tương đối có mốc rõ, duplicate/overlap, lưu chung kho, Dynamic Type/VoiceOver và hủy an toàn trên iPhone/iPad. Giữ widget và migration.

Tự build và chạy các kiểm tra độc lập bằng lệnh trong package. Ghi từng acceptance PASS/FAIL/NOT RUN với OS/device/app/SHA, ảnh/video/log; mọi lỗi sửa phải chạy lại. Chỉ yêu cầu signing, quyền hệ thống hoặc thiết bị thật khi đã làm hết phần không phụ thuộc. Không tự mua dịch vụ hoặc đổi cấu hình định danh. Ký/notarize/IPA dùng cấu hình chủ dự án đã cấp; không gọi bản ad-hoc/Simulator là installer phân phối. Không sửa video/slide cũ. Hoàn tất bằng code/commit và bằng chứng thật, không chỉ danh sách khuyến nghị.
