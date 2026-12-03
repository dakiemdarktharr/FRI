# Day: tự nhận diện lời hẹn đang gõ

Ngày nghiên cứu: 03/12/2026. Nhánh phát triển: `codex/day-typing-20261203`, từ bản đã phát hành `9c54f86` (0.12.0). Đây là nghiên cứu kỹ thuật bằng nguồn sơ cấp và kiểm tra implementation, không phải khảo sát độ chính xác trên dữ liệu người dùng. Không dùng API nghiên cứu có tính phí, Colab, nhật ký bàn phím hay hội thoại riêng để làm benchmark.

## Mục tiêu và quyết định

Người dùng xác nhận: bật một lần; đóng hoặc thoát cửa sổ lịch vẫn giữ Day ở tray/menu bar; tự chạy khi đăng nhập máy; có nút dừng riêng. Khi đang soạn một lời hẹn, Day xác định đúng câu, gạch dưới đúng vị trí và mở bản nháp để người dùng xác nhận. Thiết kế vẫn là **mẫu 2 — Nhãn nhỏ**, theo Apple Design.

Chọn kiến trúc **đọc ô soạn thảo đang có con trỏ**, thay vì coi mọi chữ trên màn hình là tin nhắn vừa gõ. Browser dùng sự kiện nhập; desktop dùng accessibility của ô đang sửa. Cả hai dùng chung parser, ranh giới UTF-16 và kiểm tra trước khi ghi lịch. OCR toàn cửa sổ được giữ trong chế độ riêng “Văn bản đang hiển thị”, có cảnh báo tin cũ; không tự chuyển sang OCR khi chế độ “Lời hẹn đang gõ” thiếu tọa độ.

```mermaid
flowchart LR
  A[Ô soạn thảo được phép] --> B[Thay đổi và con trỏ]
  B --> C[Đợi nhập ổn định]
  C --> D[Tách câu đang sửa]
  D --> E[Ý định + ngày giờ + nội dung]
  E --> F[Phạm vi ký tự gốc + tọa độ thật]
  F --> G[Nhãn nhỏ, không lấy focus]
  G --> H[Người dùng xác nhận]
  H --> I[Ghi nguyên tử vào lịch mã hóa]
```

## Bằng chứng nền tảng

| Nguồn sơ cấp | Điều có thể kết luận | Hệ quả cho FRI |
| --- | --- | --- |
| [Microsoft: GetCaretRange](https://learn.microsoft.com/en-us/windows/win32/api/uiautomationclient/nf-uiautomationclient-iuiautomationtextpattern2-getcaretrange) | TextPattern2 có thể trả phạm vi rỗng tại con trỏ, kèm trạng thái active. | Đây là hướng adapter native mở rộng; không có nghĩa mọi app hỗ trợ. Wrapper .NET trên host hiện tại không có TextPattern2. |
| [Microsoft: TextPattern.GetSelection](https://learn.microsoft.com/en-us/dotnet/api/system.windows.automation.textpattern.getselection) | Khi không bôi đen, provider có thể trả một range rỗng tại vị trí nhập; nếu thiếu con trỏ có thể không trả range. | Implementation Windows dùng range rỗng, không tự chọn văn bản và không đoán con trỏ nếu thiếu. |
| [Microsoft: TextEdit control pattern](https://learn.microsoft.com/en-us/windows/win32/winauto/textedit-control-pattern) | Provider hỗ trợ có sự kiện composition/finalized/autocorrect. Chất lượng phụ thuộc provider. | Browser có gate composition đầy đủ; desktop polling chưa được coi là chứng minh mọi IME. Native TextEdit là bước mở rộng có kiểm chứng riêng. |
| [W3C Input Events Level 2](https://www.w3.org/TR/input-events-2/) | `inputType` phân biệt gõ, dán, undo và composition; input/textarea không cung cấp target ranges như contenteditable. Đây vẫn là Working Draft. | Chỉ sự kiện nhập tin cậy tạo đề xuất; đợi kết thúc composition; đo DOM Range hoặc mirror riêng cho input/textarea. |
| [Chrome: content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts) | Script extension chạy trong isolated world, có quyền site riêng; không phải đặc quyền truy cập toàn bộ hệ điều hành. | Bật một lần cho từng website; nội dung nằm tại máy, chỉ chuyển câu hẹn sang FRI khi click. Không cài âm thầm vào Chrome của người dùng. |
| [Google: Docs canvas rendering](https://workspaceupdates.googleblog.com/2021/05/Google-Docs-Canvas-Based-Rendering-Update.html) | Docs chuyển sang canvas; extension vốn phụ thuộc HTML có thể không hoạt động. | Cần kiểm tra Docs thật; không suy từ textarea fixture. Adapter chuyên biệt chỉ được dùng khi có metadata/tọa độ đáng tin. |
| [Apple: selected text range](https://developer.apple.com/documentation/applicationservices/kaxselectedtextrangeattribute) và [parameterized attributes](https://developer.apple.com/documentation/applicationservices/1461203-axuielementcopyparameterizedattr) | Accessibility cung cấp selection/range và truy vấn hình học; API có thể trả unsupported/no value. | Mac chỉ đọc ô writable có focus và tọa độ theo từng dòng, xin Trợ năng khi bật. Thiếu dữ kiện thì không highlight. |
| [Apple: SMAppService](https://developer.apple.com/documentation/servicemanagement/smappservice) | Login item/agent cần đăng ký và có thể cần người dùng chấp thuận. | Dùng login item chuẩn; không thêm daemon hệ thống hoặc tự hồi sinh sau Force Quit. |
| [Electron: app API](https://www.electronjs.org/docs/latest/api/app) | Có tray lifecycle, single instance, login arguments và trạng thái startup. | Day giữ main process và kho lịch; renderer lịch có thể đóng sau khi flush. Login có cờ mở nền. |
| [Electron 45.4.1: Windows implementation](https://github.com/electron/electron/blob/v45.4.1/shell/browser/browser_win.cc) | `openAtLogin` cũ tra AppUserModelID; launchItems liệt kê entry theo executable. `GetArgs()` không chứa switches. | Test đã phát hiện kiểm tra sai entry tên riêng. Bản mới kiểm tra đúng tên entry và enabled, dùng tên AppUserModelID trong sản phẩm. |
| [Apple: logout notification](https://developer.apple.com/documentation/appkit/nsworkspace/willpoweroffnotification) | Workspace báo logout/power-off. | Ordinary Quit giữ Day; dừng riêng và logout vẫn kết thúc app, tránh cản tắt máy. |
| [Apple: background execution](https://developer.apple.com/documentation/uikit/about-the-background-execution-sequence) và [custom keyboard](https://developer.apple.com/documentation/uikit/configuring-a-custom-keyboard-interface) | iOS background bị giới hạn; keyboard có ngoại lệ secure field và app có thể từ chối keyboard ngoài. | Không hứa overlay tự do trên mọi app iOS. Giữ Share extension; keyboard không phải cách tương đương để đạt yêu cầu highlight toàn hệ thống. |

## Vì sao chưa chọn các cách khác

- **Hook mọi phím:** không khôi phục chắc chắn nội dung khi undo/paste/IME/di chuyển con trỏ, không có tọa độ ngữ nghĩa và dễ thu thập dư dữ liệu. Không triển khai.
- **OCR liên tục toàn màn hình:** nhìn thấy tin cũ và lời người khác; không chứng minh được ai vừa gõ hoặc mốc “mai” thuộc ngày nào. Chỉ giữ chế độ đọc hiển thị do người dùng chủ động chọn.
- **LLM đám mây cho mọi keystroke:** tăng độ trễ, chi phí và phạm vi dữ liệu truyền đi, vẫn không giải quyết tọa độ. Chưa có lý do để thay đường xử lý local đang kiểm chứng được.
- **Service hệ thống tự khởi động lại bất kể Quit:** không phù hợp sự kiểm soát của người dùng và UI phiên đăng nhập. Dùng tray/menu bar, login item chuẩn, pause và dừng thực sự.
- **Website/PWA đơn thuần:** không có quyền đọc app khác khi đóng trình duyệt. Cần desktop helper hoặc extension theo site.

## Ranh giới chính xác

1. Khoanh ô đang sửa, không quét sidebar/lịch sử chat. Mỗi control có identity riêng; đổi tiêu đề Notepad không phải đổi control.
2. Có baseline rồi mới nhận thay đổi. Chỉ việc mở/focus một tin cũ không kích hoạt gợi ý.
3. Debounce 650 ms trong browser; Windows lấy mẫu 900 ms. Hủy kết quả khi đổi focus, nguồn, nội dung hoặc caret trước lúc vẽ.
4. Parser lấy câu đang sửa, có ý định và thời gian; loại phủ định, hủy, điều kiện, ví dụ, trích dẫn và trường hợp chưa rõ. Nhiều lời hẹn chưa tách được thì không ghép thành một lịch.
5. Dùng offset của chuỗi gốc. NFC chỉ dùng để hiểu chữ; không dùng offset sau chuẩn hóa để vẽ trên chuỗi NFD/emoji.
6. Vẽ đúng các dòng chứa đoạn hẹn. Windows dùng [WindowFromPoint](https://learn.microsoft.com/en-us/windows/win32/api/winuser/nf-winuser-windowfrompoint) và GetAncestor tại đầu/giữa/cuối dòng để bỏ highlight khi cửa sổ khác che chữ; foreground focus đơn thuần chưa đủ. Overlay của Day disabled/click-through để không tự chặn phép đo. Offscreen, clipped, provider không có bounds hoặc bố cục không chứng minh được thì bỏ gợi ý.
7. Browser theo dõi từng phần được gõ mới. Văn bản dán hoặc baseline cũ không được gán authored timestamp. Native accessibility change cũng không chứng minh được ngày tác giả viết. Nếu toàn câu mới xuất hiện trong phiên soạn hiện tại, form điền ngày theo `draftObservedAt`, kèm giải thích và bắt buộc xác nhận; `sourceTimestamp` vẫn rỗng. Sửa bản nháp có sẵn hoặc idle quá 30 giây không được đổi mốc thành hôm nay.
8. Lưu chỉ sau xác nhận, kiểm tra trùng, trùng giờ và câu đổi lịch ngay trong transaction hiện tại. Không lưu câu nguồn thành nhật ký.

## Trạng thái kiểm chứng và đường tới mục tiêu

- Đã chạy parser VI/EN, Unicode gốc, ranh giới câu, các ca âm tính và tracker; đây là regression tự biên soạn, không phải con số accuracy phổ quát.
- MV3 extension thực được nạp trong Chromium profile riêng: input, textarea, contenteditable, vị trí đầu/cuối range, IME, password, no-history và click handoff đã qua test. Cấu hình cấp quyền localhost của test không thay cho kiểm tra hộp xin quyền site thật.
- Windows reader/UIA thực đã nhận câu đang gõ, hiện nhãn không lấy focus, lưu và khởi động lại với kho mã hóa riêng. Kiểm thử xác minh đầu/cuối highlight, title-change, giải phóng renderer sau flush và login không tạo renderer lịch. Bộ cài được giải nén để đối chiếu payload và chạy cùng phép thử, tách khỏi việc chạy NSIS/upgrade.
- **Notepad thật:** đã thấy highlight đúng câu Việt/English, không bôi đen; đã bấm nhãn và xác nhận lưu `Meet study team`, ngày 18/12/2026, 09:00, đúng một sự kiện trong kho thử. Các lỗi title-change, newline CR đơn và nhãn bị hủy khi hỗ trợ truy cập focus đã được sửa. Bằng chứng Notepad không thay cho Docs/Sheets hay mọi IME.
- **Chrome thật, Windows UIA, 03/12 lúc 17:07:** fixture contenteditable riêng đã tự highlight “ngày mai 10:00 hợp nhé”, nhãn nhỏ không cần chọn chữ, form điền Họp / 04-12-2026 / 10:00, xác nhận lưu đúng một lịch. Chrome không cài extension trong phép thử này. Đây là bằng chứng cơ chế ô chat chuẩn, không phải bằng chứng đã chạy Instagram/Zalo/Discord/Gmail.
- **Docs và Sheets thật, cấu hình mặc định, Chrome 75%:** đã mở tài liệu/bảng thử riêng, nhập câu mới; không thấy nhãn. Cần adapter/cấu hình accessibility và đo tọa độ đúng, chưa đạt universal support. Không ghi PASS bằng OCR whole-window hoặc bằng ảnh prototype.
- **macOS:** build 15 đã compile/test tại [CI b63ad85](https://github.com/dakiemdarktharr/FRI/actions/runs/47078965512), gồm parser CR đơn. Build 16 thêm highlight nền, bản nháp tương đối và thông tin giải thích, đã qua [CI 310cd2c](https://github.com/dakiemdarktharr/FRI/actions/runs/47083520828): 4 XCTest + 83 Swift Testing, Mac universal và iOS Simulator có Share. Parser trong hai ZIP và project sinh bởi XcodeGen đã đối chiếu source. Windows không xác minh được TCC, bounds Retina/multi-monitor, IME Mac và Dock Quit.
- **iOS:** rebuild Shared core/Share extension; không nhận là đạt luồng cross-app tự động.

Acceptance tiếp theo phải gắn với từng adapter/app/version: câu vừa gõ, đúng start/end, title/date/time, không lấy focus, không đổi nội dung nguồn, không thu nhận trường bí mật, pause/quit/login/sleep và save/restart. Precision, recall, exact-span và latency cần tập ca độc lập với parser trước khi đưa ra số liệu sản phẩm. Những app không có bằng chứng phải được ghi rõ trong UI/tài liệu, thay vì quảng cáo “mọi nơi”.
