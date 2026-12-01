# Pilot FRI với sinh viên Việt Nam

**Trạng thái: protocol đã chuẩn bị; chưa tuyển, chưa quan sát người tham gia.** Không có kết quả 4/5, testimonial, thời gian tiết kiệm hay D7. Mục tiêu ban đầu là ít nhất 4/5 người tự hoàn thành luồng chính; đây là ngưỡng cần kiểm tra.

## Người tham gia và phạm vi

Mời ít nhất năm sinh viên Việt Nam từ 18 tuổi, có lịch học/bài nhóm và ít nhất một deadline hoặc ca làm thêm trong hai tuần gần đây. Ghi tần suất quản lý lịch và công cụ họ thường dùng bằng nhóm trả lời; không cần tên, trường, email hay mã sinh viên. Dùng mã P01–P05. Nếu có thể tuyển người thứ sáu, dùng để cân bằng thứ tự; vẫn công bố đủ số người thực sự tham gia.

Chỉ liên hệ sau khi trưởng nhóm cho phép. Protocol này không tự gửi lời mời. Không tự hứa trả thù lao hoặc dùng tài nguyên trả phí. Cho phép dừng bất kỳ lúc nào mà không cần giải thích.

Mỗi người có một phiên 35–45 phút. Dùng cùng thiết bị/bàn phím và kết nối giữa các điều kiện. Ghi OS, browser, kích thước màn hình, phiên bản candidate/commit/hash; chốt candidate trước pilot. Không thay code giữa chừng rồi gộp kết quả vào cùng một phiên bản.

## Consent đọc trước buổi thử

“Chúng tôi đang thử FRI, công cụ giúp đưa thông báo và ảnh lịch vào kế hoạch. Hôm nay chúng tôi muốn xem chỗ nào dễ dùng, chỗ nào cần sửa. Chúng tôi đang kiểm tra công cụ, không đánh giá bạn.

Bạn sẽ làm vài tác vụ với lịch giả và có thể thử một nguồn của riêng bạn nếu bạn có quyền chia sẻ. Bạn không cần cung cấp tài khoản, email, mật khẩu hay lịch cá nhân. Bạn có thể bỏ qua câu hỏi hoặc dừng buổi thử bất kỳ lúc nào.

Chúng tôi ghi thời gian, thao tác cần trợ giúp, lịch sai/bỏ sót và nhận xét của bạn bằng mã người tham gia. Mặc định không quay màn hình, ghi âm hoặc giữ ảnh nguồn của bạn. Nếu bạn đồng ý riêng cho việc quay/giữ ảnh, chúng tôi sẽ ghi rõ phạm vi trước khi làm. Kết quả báo cáo sẽ không có tên hay nội dung lịch riêng tư.

Bạn có thể yêu cầu xóa ghi chép theo mã của mình trong bảy ngày sau buổi thử. Sau khi xóa, chúng tôi không dùng phiên đó trong phân tích. Bạn có muốn tiếp tục không?”

Người điều phối ghi riêng từng lựa chọn, không gộp vào một ô: đồng ý tham gia; đồng ý ghi màn hình; đồng ý ghi âm; cho phép giữ bản nguồn đã làm sạch. Chỉ “đồng ý tham gia” là cần cho phiên. Mọi mục khác mặc định **không**. Không ghi một nguồn chứa dữ liệu người khác nếu chưa có quyền tương ứng.

## Chuẩn bị

1. Tạo profile browser thử nghiệm mới. Không dùng tài khoản thật, calendar cá nhân hoặc bộ nhớ FRI thường ngày. Candidate chạy local OCR; không bật cloud extraction.
2. Chuẩn bị ảnh nguồn và ground truth cho bộ tác vụ A/B/C trong `tests/fixtures/momo-ai/pilot-tasks.json`. Chọn ngày tương lai từ mốc phiên thực tế theo `dayOffset`; ghi ngày đã resolve trước khi bắt đầu. Không đổi giờ máy.
3. Mở `tests/fixtures/momo-ai/pilot-baseline.html` cho nhập thủ công/parser đơn giản. Công cụ này chỉ giữ dữ liệu thử trong bộ nhớ và xuất bản ghi khi người điều phối chủ động tải. Nó không phải sản phẩm FRI.
4. Chuẩn bị cùng trạng thái ban đầu cho từng điều kiện: hai cuộc hẹn giả có ID riêng để đổi/hủy. Kiểm tra baseline và FRI hiện đủ hai cuộc hẹn trước khi tính giờ. Chụp ground truth chỉ trong profile thử được cho phép.
5. Kiểm tra nút Undo, export và restore ở candidate trước buổi thử. Nếu có lỗi kỹ thuật, ghi phiên là lỗi; không nhờ người tham gia sửa hệ thống.

## Phần 1: tác vụ đầu tiên, không hướng dẫn trực tiếp

Đưa người tham gia vào trang `/app/` với profile sạch. Chỉ đọc:

“Bạn có một ảnh/thông báo về lịch sắp tới. Hãy dùng FRI để đưa thông tin này vào kế hoạch. Kiểm tra kết quả, sửa nếu cần và cho biết bạn đã xong khi nào.”

Ưu tiên nguồn mới của người tham gia, đã được họ kiểm tra quyền sử dụng và che nội dung không liên quan. Nếu họ không có nguồn phù hợp, đưa một ảnh tổng hợp mới ngoài demo; ghi rõ loại nguồn trong kết quả. Người điều phối giữ ground truth do người tham gia xác nhận, không tự đoán dữ kiện còn thiếu.

Bắt đầu đồng hồ khi họ thấy nguồn và app. Dừng khi họ nói xong và xác nhận kết quả, hoặc sau năm phút. Không chỉ đường vào nút Import, trả lời hộ câu hỏi làm rõ hay sửa kết quả hộ. Khi họ yêu cầu giúp, chỉ đáp “Bạn có thể làm theo cách bạn thấy hợp lý”; nếu phải hướng dẫn thao tác để tiếp tục, đánh dấu **có trợ giúp** và ghi chính xác lời hướng dẫn. Không xóa người thất bại khỏi mẫu số.

Thành công không trợ giúp: đúng sự kiện cần tạo hoặc đúng câu hỏi còn thiếu; người dùng tự hoàn tất dữ kiện có quyền xác nhận; không có lịch sai còn tồn tại; họ tìm được kết quả và giải thích đúng nó. Nếu nguồn yêu cầu hủy/đổi, phải chọn đúng target và kiểm tra Undo. Ghi thời gian hoàn tất, số lịch sai, bỏ sót, câu hỏi cần thiết/câu hỏi dư và bước dừng.

## Phần 2: so sánh ba cách trên tác vụ tương đương

Sau phần tác vụ đầu tiên, cho 90 giây làm quen với mỗi công cụ bằng một bài riêng, không tính vào kết quả. Đưa ba bộ A/B/C có cùng cấu trúc nhưng khác tên/ngày/giờ. Không đưa cùng một nội dung ba lần để tránh người dùng nhớ đáp án.

| Mã | Điều kiện |
| --- | --- |
| M | Nhập tay trong công cụ lịch thử: đọc nguồn rồi tự tạo/sửa/hủy |
| B | Parser text đơn giản: người dùng gõ/copy text từ nguồn vào baseline rồi tự kiểm tra/sửa |
| F | FRI candidate: người dùng chọn ảnh, xem OCR, trả lời câu hỏi và kiểm tra/sửa |

Tất cả nhận ảnh nguồn cùng kích thước và cùng lượng thông tin. Ở M/B, người dùng có thể gõ lại; không cung cấp sẵn transcript riêng cho B. Nếu OS của họ có copy text từ ảnh, hoặc họ chọn công cụ phụ, cho dùng trong cả M/B và ghi rõ. Chi phí đọc/transcribe thuộc thời gian tác vụ. Baseline không có OCR; điều này phải được nêu khi diễn giải. So sánh tự động trong `verify-ai-quality.cjs` trên cùng OCR text là phép đo khác.

| Người | Lượt 1 | Lượt 2 | Lượt 3 |
| --- | --- | --- | --- |
| P01 | M với A | B với B | F với C |
| P02 | B với C | F với A | M với B |
| P03 | F với B | M với C | B với A |
| P04 | M với B | F với C | B với A |
| P05 | F với A | B với B | M với C |
| P06 nếu có | B với C | M với A | F với B |

Năm người không tạo thiết kế cân bằng hoàn toàn. Báo rõ hạn chế và kiểm tra hiệu ứng thứ tự; không gọi đây là thử nghiệm thống kê đủ lực.

Mỗi bộ gồm sáu bước: tạo lịch đủ dữ kiện; lưu deadline không lên kế hoạch effort; đọc thông báo đổi giờ của lịch đã có; hủy đúng lịch khác; xử lý ngày thiếu năm bằng câu hỏi/kiểm tra nguồn; Undo một thay đổi theo yêu cầu. Cho tối đa tám phút mỗi điều kiện. Giữ cả lần không hoàn thành.

Đồng hồ bắt đầu khi thấy nguồn, gồm đọc, nhập, OCR, câu hỏi và sửa; dừng khi người dùng tuyên bố hoàn tất. Sau đó đối chiếu ground truth mà không sửa trước khi chấm. Ghi riêng thời gian tải model lần đầu và số lần retry, nhưng không trừ chúng khỏi tổng thời gian người dùng thực sự bỏ ra.

## Phần 3: hiểu kết quả, Undo và dùng cùng lịch hiện tại

Hỏi bằng câu trung tính:

- “Lịch nào đang có hiệu lực? Bạn dựa vào thông tin nào để biết?”
- “Nếu việc đổi giờ vừa rồi là nhầm, bạn sẽ làm gì?”
- “Hãy đưa một lịch thử sang công cụ bạn đang dùng, rồi cho biết nhắc việc sẽ do công cụ nào đảm nhiệm.”
- “Dữ liệu này đang được lưu ở đâu? Nếu đổi browser hoặc mất máy, bạn muốn làm gì?”

Trong profile thử, yêu cầu export ICS, kiểm tra UID/ngày/giờ ở lịch thử được phép dùng; export backup rồi restore vào profile thử thứ hai. Không import vào lịch cá nhân chỉ để hoàn tất nghiên cứu. Nếu không có lịch thử bên ngoài, ghi calendar handoff là chưa thực hiện; không đánh dấu PASS từ việc tải file.

Cho một điểm cho mỗi câu giải thích đúng: trạng thái đang có hiệu lực; nguồn/chứng cứ; cách Undo; nơi lưu dữ liệu; giới hạn nhắc việc. Báo số điểm trên năm cùng câu trả lời nguyên ý đã làm sạch, không đổi câu trả lời thành lời khen.

## Định nghĩa chấm

| Chỉ số | Cách ghi |
| --- | --- |
| Hoàn tất độc lập | Đúng ground truth và không nhận hướng dẫn thao tác; tính cả thất bại trong mẫu số |
| Sai nghiêm trọng | Tạo từ lời hủy/phủ định; sửa/hủy sai target; đổi lịch cố định trái ý; lưu ngày/giờ sai mà chưa sửa |
| Bỏ sót | Sự kiện/thao tác phải có nhưng chưa hoàn tất khi dừng |
| Câu hỏi dư | Dữ kiện đã rõ trong nguồn nhưng hệ thống vẫn hỏi lại; hai người chấm đối chiếu khi bất đồng |
| Câu hỏi đúng | Dữ kiện không có/mơ hồ và câu hỏi giúp phân biệt; không tính mọi câu hỏi là lỗi |
| Thời gian | Giây thực đo từ bắt đầu đến tuyên bố hoàn tất; timeout vẫn giữ và gắn nhãn |
| Hỗ trợ | Số lần, bước và nội dung hỗ trợ; không gọi có hỗ trợ là hoàn tất độc lập |
| Lợi ích | So cặp trong từng người giữa F và M/B, đồng thời kiểm tra lỗi cuối; không suy thời gian tiết kiệm từ tốc độ parser |

Người chấm thứ hai kiểm tra tất cả sai nghiêm trọng và ít nhất 20% tác vụ còn lại từ log đã có consent. Nếu không có người chấm thứ hai, báo một người chấm và giữ trường bất đồng trống. Không tạo dữ liệu cho một vai trò chưa tham gia.

## Ghi và phân tích

Dùng `output/momo-implementation-2026-12-02/research-results-template.csv`: một hàng cho mỗi người × điều kiện × tác vụ. Các cột thời gian/kết quả để trống cho đến khi chạy thật. Consent được lưu tách khỏi kết quả; không đặt tên người tham gia trong video hoặc tên file.

Tính số hoàn tất độc lập của phần 1 trên toàn bộ người đã bắt đầu; mục tiêu ≥4/5. Với phần 2, báo median thời gian từng cách, từng chênh lệch trong người, khoảng min–max và số lỗi cuối; giữ timeout riêng. Chỉ tính “giảm thời gian” khi có số đo thực, nói rõ có tăng lỗi không. Không chạy kiểm định ý nghĩa rồi suy rộng từ năm người thuận tiện.

Mặc định xóa ảnh nguồn riêng, recording và bản export có nội dung sau bảy ngày; giữ bảng đã làm sạch theo mã tối đa 30 ngày để tổng hợp rồi xóa. Nếu người tham gia đồng ý thời hạn khác, ghi riêng. Không gửi dữ liệu nghiên cứu lên AI/cloud, Git, ZIP dự thi hay analytics. Chỉ công bố kết quả tổng hợp đã kiểm tra, và không công bố câu trích có thể nhận diện người.

Beta/D7 là nghiên cứu sau: cần cohort đủ bảy ngày và định nghĩa một lần dùng tác vụ thật. Protocol hiện tại không tạo bằng chứng retention và không trì hoãn giao candidate để chờ D7.

## Điều kiện quyết định sau pilot

Nếu có sai nghiêm trọng, dừng mở rộng pilot để sửa và chạy regression tương ứng. Không yêu cầu người tiếp theo dùng nguồn riêng cho đến khi phạm vi rủi ro đã được xử lý. Nếu dưới 4/5 hoàn tất độc lập, dùng điểm vướng đã quan sát để sửa rồi kiểm tra lại trên nguồn/người mới; giữ nguyên kết quả ban đầu. Mọi claim trong slide phải ghi đúng phiên bản candidate và số người thực sự đã thử.
