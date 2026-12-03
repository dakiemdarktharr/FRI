# FRI — dữ liệu và quyền riêng tư

Áp dụng cho candidate 0.11.0 ngày 02/12/2026. Đây là mô tả hành vi của mã nguồn candidate; không phải chứng nhận bản đang chạy tại URL công khai. Xem [trạng thái nghiệm thu](../output/momo-implementation-2026-12-02/README.md).

## Dữ liệu lưu ở đâu

Web lưu lịch, bản nháp, hàng chờ nguồn, chứng cứ trích ngắn, lịch sử sửa/hủy, câu trả lời và cài đặt trong IndexedDB của trình duyệt. Không có tài khoản FRI hay máy chủ đồng bộ lịch. Một bản localStorage tương thích được giữ để chẩn đoán/migration; IndexedDB là kho chính. Web không mã hóa bằng khóa hệ điều hành. Xóa dữ liệu trang, đổi profile hoặc để trình duyệt thu hồi kho có thể mất dữ liệu. Cần xuất sao lưu định kỳ.

Windows dùng tệp ghi nguyên tử, được mã hóa qua Electron safeStorage và khóa hệ điều hành. Lỗi đọc, giải mã hoặc migration không được thay kho bằng lịch rỗng. OS encryption không ngăn phần mềm độc hại đang chạy dưới cùng tài khoản hoặc người đang dùng thiết bị đã mở khóa.

Sao lưu JSON và tệp ICS là văn bản có thể đọc được. Chúng có thể chứa tên, thời gian, địa điểm, ghi chú và chứng cứ nguồn. Mã SHA-256 phát hiện hỏng/thay đổi tệp, không mã hóa và không chứng minh ai tạo tệp. Người dùng tự chọn nơi cất và chia sẻ. Sao lưu schema 2 giữ đầy đủ state; schema 1 có cảnh báo khi khôi phục.

## OCR và hiểu nguồn

Ảnh do người dùng chọn được đọc bằng Tesseract neural OCR và model tiếng Việt/Anh đi kèm. Web tải mã/model từ cùng origin; lần đầu cần mạng, các lần sau phụ thuộc cache trình duyệt. Windows đóng gói model để đọc ảnh khi offline. Không cần API key cho đường OCR này. Ảnh không được gửi tới một dịch vụ inference của FRI.

Ảnh gốc được giữ tạm trong bộ nhớ để đối chiếu ở lần đọc hiện tại, không ghi vào state/backup. Sau khi mở lại ứng dụng, người dùng cần chọn lại ảnh để đối chiếu. Văn bản trích ngắn, kết quả OCR theo trường và quyết định xác nhận có thể được lưu cùng nguồn và lịch. Vì vậy, không nên đưa tài liệu chứa dữ liệu nhạy cảm không liên quan vào nguồn.

Lịch tạo mới đủ dữ kiện, có ý định rõ và không xung đột có thể được thêm tự động. Trường OCR đọc kém được hỏi lại. Điểm confidence không bảo đảm đúng; tên và dấu tiếng Việt vẫn có thể sai ngay cả ở điểm cao. Sửa/hủy từ nguồn cần xem trước, chọn đúng target khi cần và áp dụng rõ ràng. FRI không tự sửa lịch ở nhà cung cấp nguồn.

## Các lựa chọn gửi dữ liệu ra ngoài

| Thao tác | Dữ liệu ra ngoài / nơi nhận |
|---|---|
| Mở website, tải model hoặc kiểm tra cập nhật | Metadata HTTP thông thường tới host website hoặc hạ tầng phát hành GitHub; không kèm nội dung lịch |
| Desktop đọc URL do người dùng chọn | URL và metadata mạng tới website đó; đăng nhập diễn ra trong cửa sổ nguồn riêng |
| Cho phép gửi nguồn này tới OpenAI | Nguồn ảnh/văn bản được chọn và ngữ cảnh thời gian giới hạn tới OpenAI; tùy chọn tắt mặc định mỗi lần nhập, cần khóa người dùng; không tự gửi toàn bộ lịch |
| Bật Day OpenAI ranking | Các tiêu đề/giờ/thông tin gợi ý liên quan; không gửi ghi chú, ảnh hay toàn bộ nội dung nguồn. Đây là lựa chọn riêng với nhập nguồn |
| Weather / Maps / Spotify | Thành phố hoặc vùng bản đồ do người dùng chọn; hoặc thông tin OAuth, thiết bị và lệnh phát nhạc tới nhà cung cấp tương ứng. Không gửi nội dung lịch |
| Xuất chẩn đoán | Tệp cục bộ chỉ có mã lỗi cố định, thời điểm và cờ khả năng trình duyệt; không có tên lịch, URL nguồn, cookie, API key. FRI không tự gửi tệp này |

Khóa nhập nguồn ở Windows được giữ trong kho mã hóa, không trả về renderer. Khóa Day có cấu hình riêng; tệp khóa Day cục bộ không được mã hóa bởi kho lịch. Không đưa tệp khóa vào source ZIP hoặc hỗ trợ chẩn đoán. `store: false` không phải cam kết về thời hạn lưu dữ liệu của nhà cung cấp. Hủy/tắt ngăn kết quả muộn được áp dụng nhưng không thu hồi nội dung đã gửi.

## Nguồn đăng nhập và cuộc trò chuyện

Desktop chỉ đọc nguồn được chọn. Mỗi origin có phiên trình duyệt cách ly, không có Node/FRI bridge và bị chặn quyền thiết bị/download. Cookie đã lưu được mã hóa. Ngắt kết nối xóa phiên cục bộ; không đồng nghĩa thu hồi quyền tại website. Hủy đọc đóng cửa sổ và hủy tác vụ đang chờ để kết quả muộn không tự tiếp tục.

Meeting assistant chỉ bắt đầu sau khi người dùng chọn cửa sổ trò chuyện và cấp quyền capture. Pixel/văn bản nhìn thấy trong vùng chọn có thể chứa nội dung nhạy cảm; xử lý nhận dạng cục bộ. Chứng cứ lời hẹn được giữ khi người dùng chấp nhận lưu lịch. FRI không ghi log toàn bộ cuộc trò chuyện. Thời điểm quan sát không được giả làm thời điểm gửi tin gốc. Có thể dừng capture hoặc thu hồi quyền hệ điều hành.

## Nhắc việc, chẩn đoán và xóa dữ liệu

**Day · Nhãn nhỏ 0.13** là tùy chọn riêng: bật một lần để đọc ô soạn thảo đang có con trỏ qua accessibility, không hook bàn phím hoặc đọc clipboard. Baseline và câu đang sửa chỉ giữ tạm trong bộ nhớ, không ghi nhật ký hội thoại. Với toàn câu mới trong phiên soạn, native đề xuất ngày tương đối từ thời điểm quan sát bản nháp, ghi rõ trong form; không coi đó là thời điểm gửi gốc. Bản nháp cũ thiếu mốc vẫn cần chọn ngày cụ thể. Chế độ “Văn bản hiển thị” có thể dùng OCR local và gồm tin cũ; không tự bật để thay cho ô nhập không được hỗ trợ. Bỏ qua mật khẩu/cửa sổ riêng tư khi nền tảng nhận biết; bộ lọc không chứng minh mọi website đều được phân loại đúng. Có Pause, danh sách bỏ qua, dừng hoàn toàn và tùy chọn login item. Chỉ ghi lịch khi xác nhận.

Extension cấp quyền theo website, chỉ theo dõi sự kiện nhập tại tab đang dùng. Câu được gửi sang FRI web trong URL fragment sau click; form xóa fragment khi nhận. Đây không phải URL query gửi tới máy chủ, nhưng fragment có thể hiện trong lịch sử trình duyệt. Website FRI không đọc app khác; lịch web và desktop chưa tự đồng bộ. iOS giữ Share, không có quyền đọc nền xuyên ứng dụng.

Web không hứa nhắc khi tab đóng. Xuất ICS có VALARM rồi nhập vào ứng dụng lịch của người dùng là đường chuyển giao; mỗi lần xuất là snapshot, không đồng bộ hai chiều. Quyền, thời điểm và việc phát thông báo cuối cùng do ứng dụng lịch/hệ điều hành nhận quyết định, cần tự kiểm tra trên thiết bị.

Windows chỉ thử nhắc khi FRI đang chạy và quyền cho phép. Ledger mã hóa tránh lặp sau relaunch/restore; ưu tiên không lặp có thể làm mất một lần nhắc nếu crash ngay sau khi ghi nhận trước lúc hệ điều hành nhận. Không có SLA cho sleep, khóa máy hoặc app đã đóng.

Chẩn đoán tối thiểu lưu tối đa 30 mã lỗi/thời điểm trong sessionStorage, không có telemetry tự động. Xuất sao lưu trước khi xóa lịch hoặc dữ liệu trang. Không xóa kho bị hỏng để “sửa lỗi”; xem [runbook phục hồi](https://github.com/dakiemdarktharr/FRI/blob/archive/pre-main-cleanup-20261203/docs/momo-candidate-2026-12-02.md). Gate Apple và giới hạn native được ghi riêng; kiểm thử trên Windows không chứng nhận macOS/iOS.
