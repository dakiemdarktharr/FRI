# Day · Nhãn nhỏ, bản 0.13.1

Mục đích: nhận ra một lời hẹn đang soạn, đánh dấu đúng câu và đưa một hành động xác nhận gọn. Thiết kế dựa trên skill `apple-design`: HIG `disclosure-controls.md / Best practices` (ẩn chi tiết cho đến khi cần), `entering-data.md / Best practices` (điền trước, xác thực động), `focus-and-selection.md`, `motion.md`, `accessibility.md`. Tham khảo [Disclosure controls](https://developer.apple.com/design/human-interface-guidelines/disclosure-controls) và [Entering data](https://developer.apple.com/design/human-interface-guidelines/entering-data).

## Hợp đồng giao diện

- Highlight teal mờ và gạch dưới theo đúng range, không sửa hay chọn văn bản nguồn. Nhãn nhỏ có biểu tượng Day, “Thêm vào Fri” / “Add to Fri” và nút bỏ qua có accessible name.
- Nhãn xuất hiện không lấy focus. Chỉ thao tác bấm mới mở form. Form có Tên lịch, Ngày, Giờ bắt đầu, Thời lượng, Hủy và Thêm vào Fri. Câu gốc nằm trong disclosure; không có dòng mô tả phụ hay dòng ngày giờ lặp lại.
- Thông tin diễn giải ngày trong trợ giúp/accessible description của trường ngày. Ngày chưa rõ để trống. Trùng giờ hoặc đổi lịch không được xác nhận ngầm. Lỗi là phản hồi tác vụ cần thiết, không phải subtext trang trí.
- Gợi ý đang thấy được giữ khi bản nháp và con trỏ không đổi. Đổi cửa sổ, khóa máy, che chữ, đổi nội dung hoặc bỏ qua làm mất gợi ý. Không dùng gợi ý cũ làm bằng chứng cho một lần gõ mới.
- Motion xuất hiện 140 ms, dịch 2 px trên nhãn, không lặp; tôn trọng Reduce Motion. Hover dùng màu nền ngữ nghĩa. Editor có footer riêng luôn thấy được; phần nội dung dài cuộn.
- Settings giữ điều khiển và trạng thái, thông tin quyền riêng tư thu gọn. Native SwiftUI dùng DisclosureGroup và hệ thống chữ/màu sẵn có. Không giả Liquid Glass trên Windows/web.

## Phạm vi bằng chứng

Ảnh, video và receipt thực tế được ghi riêng cho mỗi bản chạy. Fixture chứng minh regression, không thay cho Zalo. Zalo Windows không chứng minh Discord/Gmail/Instagram/Docs/Sheets hay AX macOS. CI Swift không thay kiểm thử TCC và UI thiết bị thật.
