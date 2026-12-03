# Day · Nhãn nhỏ cho trình duyệt

Chạy `node extension/build.mjs`, mở trang quản lý tiện ích Chrome/Edge, chọn **Load unpacked / Tải tiện ích đã giải nén** và thư mục `extension/dist`.

Bấm biểu tượng Day và cấp quyền cho **website hiện tại** một lần. Từ đó, Day tự tìm lời hẹn trong chữ đang hiển thị trên website này, kể cả lần mở sau; không cần bôi đen hay bấm lại mỗi câu. Bấm biểu tượng lần nữa để tắt và thu hồi quyền của site. Nhãn mở cửa sổ Fri web để xác nhận rồi lưu; bỏ qua bằng nút × hoặc Escape.

Tiện ích không xin quyền tất cả website ngay khi cài. Không đọc khi tab ẩn, mất focus, focus ở ô mật khẩu/OTP hoặc trang có tiêu đề đăng nhập/thanh toán mà bộ lọc nhận biết được. Nhận diện chạy trên máy. Câu chỉ chuyển sang Fri trong URL fragment sau khi bấm; Fri xóa fragment khi mở form. Lịch web lưu ở trình duyệt, chưa tự đồng bộ với desktop.

Giới hạn: DOM text đơn có hình học đáng tin; chưa đọc canvas Google Docs/Sheets, input/textarea, iframe hoặc shadow DOM đóng. **Day bên ngoài Fri** trên Windows/macOS dùng nhận diện cửa sổ để xử lý các ứng dụng không xuất DOM text. Không vẽ nhãn nếu không định vị được cụm chữ. Chưa phát hành lên cửa hàng tiện ích.

Kiểm thử cài extension thật trong profile Chromium riêng với fixture localhost đã xác minh tự nhận diện, thay đổi nội dung, vị trí underline, tiếng Việt/Anh, click mở Fri, bỏ qua câu phủ định và ô mật khẩu. Fixture không phải bằng chứng Google Docs/Sheets thật; hộp thoại cấp quyền Chrome cần kiểm tra riêng. Xem [biên bản](../docs/inline-capture-verification.md).
