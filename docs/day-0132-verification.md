# Day 0.13.2 — nhận diện lại và phản hồi nhanh

Đây là nhánh phát triển tiếp sau [0.13.1](day-0131-verification.md). Chưa được chứng nhận là hỗ trợ mọi câu tự do hoặc mọi ứng dụng. Biên bản installer và số đo cuối được bổ sung sau vòng nghiệm thu.

Các lỗi đã sửa trong mã nguồn:

- Bỏ qua/lưu lịch từng khiến cùng nội dung bị ẩn suốt phiên. Nay chỉ ẩn bản nháp hiện tại; xóa, gõ lại, thay rich editor hoặc đổi nội dung sẽ mở lại gợi ý. Kho lịch vẫn chống tạo trùng khi xác nhận lại.
- Mất focus từng làm quên baseline trước khi quay lại gõ nhanh. Baseline ô gần nhất được giữ trong RAM; control/parent khác vẫn tạo baseline mới. Lock, tắt, đổi chế độ vẫn xóa baseline.
- Windows polling 200 ms, debounce 300 ms; extension debounce 300 ms; Mac typing sample 250 ms, debounce 300 ms. OCR giữ nhịp chậm hơn. Vị trí highlight vẫn được đối chiếu với node vật lý hiện tại, toàn văn và caret; không vẽ bằng suy đoán.
- Chiều/tối, thứ trong tuần sau, ngày Việt viết bằng chữ, tên tháng tiếng Anh, năm theo mốc bản nháp; câu hủy/phủ định và lựa chọn nhiều giờ được giữ lại để tránh đề xuất sai.

Thiết kế giữ [hợp đồng nhãn nhỏ](day-0131-design.md): không thêm subtext, nguồn thu gọn, 140 ms chuyển động và reduced motion, không giành focus khi hiện nhãn. Hướng dẫn Apple mới: [build 18](apple/23-DAY-REPEAT-SPEED-REBUILD.md).

`tests/fixtures/day-message-corpus.json` và `preview/inline-message-corpus.test.cjs` định nghĩa các câu/biến thể đã kiểm thử. Chúng bổ sung kiểm thử ứng dụng thật, không thay thế bằng chứng Zalo. Chế độ typing chỉ đọc ô editable đang focus sau opt-in, không quét lịch sử và không gửi nội dung gõ ra mạng.
