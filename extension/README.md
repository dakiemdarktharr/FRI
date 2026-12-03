# Day · Nhãn nhỏ cho trình duyệt

Chạy `node extension/build.mjs`, mở trang quản lý tiện ích của Chrome/Edge, chọn **Load unpacked / Tải tiện ích đã giải nén** và thư mục `extension/dist`.

Bấm biểu tượng Day để bật trên **tab hiện tại**. Bôi đen một câu lịch hoặc nhập trong vùng `contenteditable` để thấy nhãn nhỏ; bấm nhãn mở cửa sổ Fri web và xác nhận ngày/giờ trước khi lưu. Bấm biểu tượng lần nữa để tắt; điều hướng trang sẽ kết thúc quyền tạm thời. Có thêm mục **Thêm lịch vào Fri…** khi nhấp phải đoạn được chọn.

Không có quyền đọc mọi trang, không gửi đoạn văn đến máy chủ nhận diện. Đoạn được chọn chỉ chuyển sang Fri trong URL fragment sau khi bấm; Fri xóa fragment khỏi thanh địa chỉ khi mở form. Lịch lưu ở trình duyệt hiện tại, không tự đồng bộ với ứng dụng desktop.

Giới hạn: chưa đọc được canvas của Google Docs/Sheets, ô nhập dạng `input`/`textarea`, iframe hoặc shadow DOM đóng; khi không có text/geometry đáng tin thì không vẽ nhãn. Dùng **Day bên ngoài Fri** trên Windows (UI Automation/OCR của cửa sổ đã chọn) hoặc đưa đoạn văn vào Fri. Chưa được phát hành lên cửa hàng tiện ích. Không coi fixture DOM là bằng chứng Docs/Sheets thật.
