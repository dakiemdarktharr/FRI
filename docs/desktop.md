# Desktop FRI 0.13.2

[Chạy/build ứng dụng](../README.md) · [Biên bản Day](day-0132-verification.md)

Ứng dụng Windows dùng Electron với renderer sinh từ `preview/`. Chạy `node preview/build.mjs` trước `npm start --prefix desktop`; `desktop/prepare.cjs` chép tài nguyên và tạo CSP theo hash. Renderer giữ context isolation, sandbox và không có Node trực tiếp. Lưu trữ native và IPC được kiểm tra riêng bằng profile tổng hợp.

Day dùng UI Automation để đọc ô đang sửa sau opt-in. Cửa sổ lịch có thể đóng hết, helper vẫn ở tray. Một nhãn nhỏ không giành focus dẫn tới form xác nhận; lưu qua kho lịch, kiểm tra trùng/overlap. Chế độ typing chỉ vẽ khi geometry hiện tại đã đối chiếu, không dùng OCR để đoán ranh giới. Xóa/gõ lại cùng nội dung được gợi ý lại; bản nháp không đổi vừa bỏ qua vẫn được giữ im lặng. Pause, lock và Dừng Day có phạm vi riêng. Tùy chọn login được người dùng bật một lần.

Lịch/planner, nguồn, backup/Undo, widget và adapter dịch vụ vẫn là các module độc lập. Xem [nhập nguồn](smart-import.md), [quyền riêng tư](privacy.md), [Day tùy chọn](day-ai.md), [updater](updater.md) và [widget compositor](widget-compositor-0104.md). Workspace mặc định opaque theo thiết kế đã duyệt; không dùng mô tả glass của bản cũ làm mặc định mới.

Source Mac/iOS native ở `apple/`, được bàn giao qua [package rebuild](../apple/Handoff/day-0.13.2/README.md). Bản build hoặc preview Electron không thay thế kiểm thử native AX/TCC, WidgetKit và Share trên thiết bị.

Các biên bản 0.3–0.8, số đo/bộ cài cũ nằm trong [snapshot lịch sử](https://github.com/dakiemdarktharr/FRI/tree/archive/pre-main-cleanup-20261203/docs), không phải trạng thái hiện tại.
