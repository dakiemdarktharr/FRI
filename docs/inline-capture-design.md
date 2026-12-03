# Day Inline Capture — lựa chọn thiết kế và phạm vi triển khai

Trạng thái 03/12/2026: người dùng đã chọn **mẫu 2 — Nhãn nhỏ**, yêu cầu áp dụng skill Apple Design. Bản 0.13 trên branch `codex/day-typing-20261203` bổ sung nhận diện ô đang gõ. Prototype là mô phỏng; biên bản chạy thật được ghi riêng, không dùng prototype làm bằng chứng nhận diện.

## Hợp đồng 0.13: lời hẹn đang gõ

- Bật một lần; đóng lịch vẫn giữ Day ở tray/menu bar. Tự chạy khi đăng nhập theo tùy chọn đã bật; “Dừng Day và thoát hoàn toàn” kết thúc phiên. Pause và khóa màn hình xóa baseline nhận diện; tiếp tục cần thay đổi mới.
- Mặc định đọc ô editable có con trỏ, theo dõi thay đổi và đợi ổn định. Không quét tin cũ hoặc tự tạo lịch. Câu cần có ý định hẹn và thời gian; giữ đúng ranh giới UTF-16 của chuỗi gốc.
- Highlight nền teal 15% và gạch dưới 2 px toàn câu hẹn đang sửa, bỏ phần chào và câu không liên quan. Nhãn vẫn nhỏ, không giành focus, cạnh đúng đoạn; chỉ click mới mở form. Nếu không xác định được geometry thì không vẽ.
- Browser extension đọc sự kiện nhập; Windows đọc UIA; macOS đọc AX và yêu cầu Trợ năng. Chế độ cũ “Văn bản hiển thị” được giữ riêng và có thể gồm tin cũ. iOS giữ Share extension, không tuyên bố đọc/overlay app khác.
- Với câu hoàn toàn mới trong ô nhập, native điền ngày tương đối theo thời điểm soạn và ghi rõ cơ sở đó trong form; không giả làm timestamp tác giả. Sửa vài chữ trong bản nháp cũ hoặc trở lại sau thời gian hết hạn vẫn yêu cầu chọn ngày. Browser giữ mốc từ sự kiện nhập tin cậy. Lỗi gõ “hợp” chỉ được hiểu thành “họp” trong ngữ cảnh hẹp, có giải thích; không sửa chữ nguồn.
- Windows hiển thị khả năng của ô đang dùng trong cài đặt. Docs/Sheets canvas hiện chưa đạt; không mô tả là hỗ trợ mọi ứng dụng. Xem [nghiên cứu, nguồn và trạng thái kiểm chứng](day-typing-research.md).

Các mục lịch sử 0.12 bên dưới mô tả chế độ đọc văn bản hiển thị; hợp đồng 0.13 phía trên thay thế hành vi mặc định và Quit.

## Thiết kế đã chọn và hướng dẫn triển khai

- Nhãn một dòng “Thêm vào Fri” / “Add to Fri”, Day mark 20 px, nền sáng/tối có viền rõ; chữ 13 px, chiều cao 36–42 px trên desktop, tối thiểu 44 px khi dùng cảm ứng. Bo nhãn 9–11 px, không dùng hiệu ứng kính làm giảm độ đọc.
- Nền highlight teal 15% cùng gạch dưới 2 px theo bounding rectangles của văn bản. Nhãn đặt trên cụm với khoảng cách 8 px; chuyển xuống dưới và kẹp vào work area khi sát mép. Không vẽ highlight nếu không có tọa độ đáng tin.
- Xuất hiện không giành focus. Nhãn có nút bỏ qua; chỉ mở editor sau click. Editor có tên, ngày, giờ, thời lượng, xác nhận câu đổi lịch và xác nhận trùng giờ. Không tự lưu nội dung nguồn vào ghi chú.
- Windows dùng cửa sổ editor riêng; web dùng dialog của app; macOS dùng NSPanel + SwiftUI controls; iOS dùng Share extension và form native. Không mô phỏng overlay toàn hệ thống trên iOS.
- Font hệ thống trên Apple; Be Vietnam Pro đã có của FRI trên Electron/web. Màu theo vai trò semantic, focus ring rõ, hỗ trợ forced colors và reduced motion. Không thêm animation vào nhãn để tránh làm phân tán khi gõ.
- Theo skill `apple-design`: `references/hig/popovers.md` (Best practices), `accessibility.md` (Vision), `typography.md` (Best practices), `layout.md` (Best practices), `color.md` (Best practices), `designing-for-macos.md`, `designing-for-ios.md`, `entering-data.md`, `focus-and-selection.md` và `cross-platform.md`. Các tài liệu này hướng dẫn thiết kế, không chứng nhận sản phẩm đã qua native QA.

## Bổ sung về tự động hóa ngày 03/12/2026

Bật một lần để tự đọc cửa sổ đang dùng; chuyển ứng dụng không cần chọn nguồn lại. Chỉ lịch được người dùng xác nhận mới được lưu. Không hứa nhận diện hoàn hảo: OCR có thể mất dấu tên; ngày tương đối trong tin cũ thiếu timestamp vẫn yêu cầu ngày cụ thể. Windows dùng UI Automation trước, PrintWindow đúng HWND foreground rồi OCR local khi cần; không chụp các cửa sổ nền. macOS dùng ScreenCaptureKit và Vision, bounding box theo range từ Vision. iOS chỉ Share extension do giới hạn hệ điều hành.

## Yêu cầu đã nhận

- Đóng cửa sổ FRI vẫn còn trợ lý nhỏ ở tray/menu bar; Quit tắt hoàn toàn. Nhận diện tiếng Việt và tiếng Anh từ nội dung đang làm việc.
- Nhận biết ý định hẹn/lịch và mốc thời gian, không chỉ dò từ khóa. Câu mẫu của người dùng: “hay đổi sang thứ 2 làm tiếp bài này”. Câu này thiếu giờ, phải hỏi trong cửa sổ tạo lịch.
- Highlight nhẹ đúng cụm thời gian/nội dung, đặt bong bóng có logo Day ở trên. Bấm mở cửa sổ nhỏ cho sửa tên/ngày/giờ và xác nhận tạo lịch.
- Cho chọn thiết kế trước khi triển khai. Sau đó code, kiểm thử thực tế các ứng dụng/document/sheet/chat, commit, cập nhật installer và deploy web; quay video ngắn in action cho Claude cập nhật demo; lưu hướng dẫn thiết kế/rebuild macOS/iOS.
- Bản ZIP/source đã đóng băng trước đó được giữ nguyên. Làm trên branch riêng từ `215a09199dba25e2a472cbc018c6f6bc65b85491`; không suy ra đã nộp Form từ việc có ZIP.

## Các phương án

| Mẫu | Interaction | Ưu/nhược điểm |
| --- | --- | --- |
| Bong bóng Day — đề xuất | Highlight Aqua + pill “Bạn muốn thêm vào Fri?” ngay trên cụm; mở mini editor sau click | Sát ảnh người dùng, nhận ra dễ; chiếm nhiều ngang hơn nhãn nhỏ |
| Nhãn nhỏ | Gạch dưới mảnh + chip trắng “Thêm vào Fri”; mini editor sau click | Ít che tài liệu/bảng tính; kém nổi bật hơn khi mới dùng |
| Thẻ xem trước | Highlight + card hiện tên/ngày/giờ còn thiếu rồi mới mở mini editor | Kiểm tra cách hiểu nhanh; chiếm nhiều diện tích hơn hai mẫu trên |

Người dùng chọn Nhãn nhỏ sau khi xem prototype. Dữ liệu mẫu trong prototype neo ngày 03/12/2026; runtime không suy ngày của tin cũ từ thời điểm OCR. Ngày tương đối thiếu timestamp sẽ để trống cho xác nhận.

## Tham khảo đã xem trực tiếp trên Pinterest

Ngày 03/12/2026, xem ảnh Pin bằng trình duyệt; chỉ tham khảo cấu trúc interaction, không sao chép media/thương hiệu:

- Tooltip/action bubble: https://www.pinterest.com/pin/152278031144245877/ — bubble cạnh nội dung, nút hành động và mũi chỉ.
- Compact tooltip chips: https://www.pinterest.com/pin/383228249560851447/ — nhãn một dòng, góc bo, metadata ngắn.
- Contextual floating menu: https://www.pinterest.com/pin/395894623509397178/ — thẻ nổi có nhấn mạnh hành động, khoảng đệm và bóng nhẹ.

Màu, font Be Vietnam Pro, Day orb và nội dung sẽ theo FRI hiện tại. Ảnh người dùng là tham chiếu gần nhất, không phải ảnh sản phẩm đã triển khai.

## Kết quả kiểm tra repository trước khi chọn

- `desktop/meeting-agent.cjs`: đã có tray, Pause/Forget/Quit, login item và nguồn người dùng chọn. Bộ lọc hiện chỉ cho Zalo/Messenger; chỉ nhận diện cửa sổ đã cấp quyền và foreground.
- `desktop/main.cjs`: khi meeting agent/widget đang hoạt động, Close ẩn cửa sổ chính. Đây là nền tảng dùng lại, chưa phải helper mới tối ưu tài nguyên.
- `desktop/meeting-prompt.cjs`: popup hiện ở góc dưới màn hình, không bám cụm chữ; cần thay/ bổ sung anchored overlay và mini editor riêng.
- `desktop/meeting-frames.cjs`: typed-intent boundary, không tạo lịch cho update/cancel; mốc ngày tương đối từ OCR thiếu authored timestamp phải xác nhận. Luồng mới phải giữ tính phân biệt create/update/cancel và không đoán ngày/giờ lịch sử.
- Apple đã có `FRIMeetingAgent.swift`, `FRIMeetingBrowser.swift`, core recognizer và OCR; cần mở rộng theo contract sau lựa chọn, không thay bằng WebView.
- GitHub main khi kiểm tra vẫn ở `d229869`, đã là tổ tiên của branch mới.

## Ranh giới nền tảng cần giữ trong thiết kế

- Windows/macOS: sau khi người dùng bật nhận diện tự động một lần, helper theo cửa sổ foreground; hiển thị trạng thái, pause/quit, không lấy focus khi hiện gợi ý. Ưu tiên text accessibility với bounding rectangles; OCR local có vị trí là fallback cho vùng render không xuất text. Khi vị trí không tin cậy, không vẽ highlight sai lên nội dung khác.
- Web FRI: có thể nhận diện trong chính trang app. Để gợi ý trên trang web khác cần browser extension có quyền theo site hoặc helper desktop; riêng website/PWA không được tự đọc mọi tab/ứng dụng.
- Google Docs dùng canvas; không giả định DOM text search là đủ. Test ở Docs/Sheets thật sau khi có implementation, phân biệt với fixture. Không lấy test HTML giả thành bằng chứng Docs/Sheets.
- iOS: không có helper đọc và vẽ overlay trên mọi app. Hướng khả thi là Share/Action extension đưa đoạn được chọn sang mini editor Fri; có thể mở rộng Safari extension khi phù hợp. Rebuild/test native cần Mac/Xcode và thiết bị/simulator, không báo PASS từ Windows.

Nguồn kỹ thuật đã đối chiếu:

- Microsoft UI Automation TextPattern bounds: https://learn.microsoft.com/en-us/dotnet/api/system.windows.automation.text.textpatternrange.getboundingrectangles
- Chrome content scripts/permissions: https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts và https://developer.chrome.com/docs/extensions/develop/concepts/declare-permissions
- Google Docs canvas rendering: https://workspaceupdates.googleblog.com/2021/05/Google-Docs-Canvas-Based-Rendering-Update.html
- Apple background lifetime: https://developer.apple.com/documentation/uikit/extending-your-app-s-background-execution-time
- Apple Share extensions: https://developer.apple.com/library/archive/documentation/General/Conceptual/ExtensibilityPG/Share.html

## Các gate nghiệm thu

1. Trích xuất tiếng Việt/Anh: từ khóa + câu không có từ khóa, giờ AM/PM, thứ/ngày tương đối theo timestamp, phủ định, câu trích dẫn, reschedule/cancel, dữ kiện thiếu, trùng lịch.
2. Overlay: tọa độ theo DPI và nhiều màn hình; scroll/resize/zoom; multiline; cạnh màn hình; bỏ qua/ESC; không chiếm focus/không sửa nội dung app gốc; không giữ highlight khi đổi cửa sổ.
3. Lifecycle: Close giữ helper, Pause dừng nhận diện, Quit tắt, restart giữ consent; sleep/lock không đọc; hồi phục lỗi OCR và nguồn bị mất.
4. Lưu: mini editor dùng repository thật; confirm mới lưu, duplicate guard, Undo nếu luồng cho phép, lỗi lưu không báo thành công.
5. Ứng dụng thật: Docs, Sheets, ít nhất một messaging app và text editor; dùng tài liệu/hội thoại thử do tác vụ tạo, không gửi tin cho người khác. Ghi rõ PASS/FAIL/SKIP, tên/version app và giới hạn.
6. Release: regression FRI hiện có, installer upgrade giữ lịch; production web deployment được người dùng yêu cầu; quay capture ngắn không voice của implementation thật; docs design/rebuild/native acceptance, commit đầy đủ.

Người dùng đã chọn mẫu 2 và bổ sung yêu cầu tự động: không chọn cửa sổ/bôi đen từng lần. Windows/macOS giữ opt-in, pause và ứng dụng bỏ qua; extension xin quyền từng site một lần. Các quyền hệ điều hành/tài khoản chỉ hỏi khi thực sự cần, sau khi hoàn tất phần độc lập.
