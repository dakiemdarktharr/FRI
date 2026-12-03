# Day · Nhãn nhỏ cho trình duyệt

Chạy `node extension/build.mjs`, mở trang quản lý tiện ích Chrome/Edge, chọn **Load unpacked / Tải tiện ích đã giải nén** và thư mục `extension/dist`.

Bấm biểu tượng Day và cấp quyền cho **website hiện tại** một lần. Từ đó, Day nhận diện lời hẹn Việt/English **bạn đang gõ** trên website này, kể cả lần mở sau; không cần bôi đen hay bấm lại mỗi câu. Mở hoặc focus một đoạn có sẵn không tạo gợi ý. Bấm biểu tượng lần nữa để tắt và thu hồi quyền của site. Nhãn mở cửa sổ Fri web để xác nhận rồi lưu; bỏ qua bằng nút × hoặc Escape.

Từ 0.13.2, bỏ qua chỉ áp dụng cho bản nháp hiện tại. Gõ lại cùng nội dung hoặc nhập câu khác sẽ hiện gợi ý mới; debounce là 300 ms sau input đã kết thúc composition. Xem [kiểm chứng 0.13.2](../docs/day-0132-verification.md).

Tiện ích không xin quyền tất cả website ngay khi cài. Không đọc khi tab ẩn, mất focus, focus ở ô mật khẩu/OTP hoặc trang có tiêu đề đăng nhập/thanh toán mà bộ lọc nhận biết được. Nhận diện chạy trên máy. Câu chỉ chuyển sang Fri trong URL fragment sau khi bấm; Fri xóa fragment khi mở form. Lịch web lưu ở trình duyệt, chưa tự đồng bộ với desktop.

Hỗ trợ input, textarea và contenteditable cung cấp hình học đáng tin. Chờ kết thúc composition/IME, lấy đúng câu đang sửa và offset UTF-16 gốc; hỗ trợ tiếng Việt dạng dấu tách rời và emoji. Chỉ câu được gõ mới hoàn toàn mới có mốc “hôm nay” cho ngày tương đối; đoạn dán hoặc có sẵn cần chọn ngày cụ thể.

Chưa hỗ trợ canvas Google Docs/Sheets, iframe, shadow DOM đóng, chữ xoay hoặc ô không cung cấp vị trí đáng tin. **Day bên ngoài Fri** trên Windows/macOS có adapter accessibility riêng nhưng cũng phụ thuộc ứng dụng; không tự chuyển sang quét màn hình để đoán lời người dùng vừa gõ. Chưa phát hành lên cửa hàng tiện ích.

Kiểm thử cài extension thật trong profile Chromium riêng với fixture localhost đã xác minh các loại ô nhập, ranh giới underline, tiếng Việt/Anh, IME, click mở Fri, bỏ qua lịch sử, câu phủ định và ô mật khẩu. Fixture không phải bằng chứng Google Docs/Sheets thật; hộp thoại cấp quyền Chrome cần kiểm tra riêng. Xem [nghiên cứu và phạm vi 0.13](../docs/day-typing-research.md).
