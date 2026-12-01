# Bộ đánh giá nguồn tiếng Việt của FRI

48 nguồn mới, gồm **32 development** và **16 held-out**. Tất cả là nội dung tổng hợp được tạo cho lần triển khai này, không lấy lịch, tin nhắn, email hay ảnh riêng tư. Ảnh được render từ DOM bằng font Be Vietnam Pro của repository (SIL OFL). Khung dọc chỉ mô phỏng hình dạng ảnh chụp màn hình; không có ảnh chụp từ điện thoại thật trong bộ này.

`corpus.json` chứa nguồn và nhãn. `frozen-manifest.json` khóa SHA-256 của corpus, renderer và 48 ảnh trước khi đánh giá. Chưa dùng kết quả parser/OCR để sửa những nhãn này. Tập held-out được giữ ngoài quá trình tinh chỉnh của người triển khai. Sau khi xem lỗi của tập đó, mọi lần chạy tiếp theo phải gọi là regression trên tập đã thấy.

Các nhóm: lịch hợp lệ, hủy, phủ định, không hủy, từ “hủy” trong tên bài học, đổi giờ/đổi tên, nguồn cũ, chưa chốt, ngày địa phương, giờ tiếng Việt, năm/ngày còn thiếu, ngày tương đối với timestamp nguồn, mốc hạn, task thiếu effort, học kỳ/tiết, bảng nhiều cột, cùng tên khác sự kiện, qua nửa đêm, nội dung không có lịch và ảnh khó đọc. Blur 0,65–0,8 px và xoay khoảng ±1,6–1,8° là biến đổi CSS có kiểm soát; ảnh blur 8 px là ca từ chối. Đây không phải phân bố ảnh thực tế.

Clock cố định: `2030-01-01T08:00:00+07:00`, timezone `Asia/Ho_Chi_Minh`. Những ca safety có ngày tương lai; riêng nguồn tương đối cũ được gắn nhãn là quá khứ. Không dùng thời gian chạy máy để khiến ca hủy vô tình bị bỏ qua.

```powershell
# Tạo ảnh lần đầu; những lần sau chỉ kiểm tra ảnh/hash đã khóa.
node tests/fixtures/momo-ai/render.cjs

# Kiểm tra logic tính điểm; không chạy model.
node website/verify-ai-quality.cjs --self-test

# Sau khi đã build candidate /app, chạy OCR thật trên tập phát triển.
node website/verify-ai-quality.cjs --split=development --engine=chromium

# Chạy một nhóm development khi đang sửa; không đổi nhãn theo output.
node website/verify-ai-quality.cjs --split=development --ids=d01,d04,d22

# Chỉ chạy một lần sau khi chốt implementation; kết quả lỗi vẫn giữ nguyên.
node website/verify-ai-quality.cjs --split=heldout --allow-heldout --engine=chromium
```

Mặc định runner phục vụ `website/public` tại localhost. Có thể đặt `FRI_WEB_URL` đến URL candidate đã được phép kiểm tra. Browser dùng profile mới, không có key, timezone/clock cố định, chỉ cho GET/HEAD cùng origin. Runner gửi **duy nhất ảnh, ID nguồn, timestamp và lịch tổng hợp có trước** vào browser. Nhãn kỳ vọng chỉ được dùng ở Node sau khi OCR/parse kết thúc. Không thay Tesseract bằng mock, không chèn text kỳ vọng vào kết quả nhận dạng.

Đường chạy: `friBrowser.service('ocr', image)` → `FriInbox.parse(recognizedText, name, {sourceTimestamp})` → `FriSourceLifecycle.preview` → `FriInbox.prepare`. Đây là bằng chứng OCR và core trong artifact browser. Nó không thay thế kiểm thử thao tác UI, lưu dữ liệu, người dùng hoặc camera thật.

Mỗi receipt trong `output/momo-implementation-2026-12-02/ai-*` giữ raw OCR, confidence, warnings, đề xuất, câu hỏi, trường đúng/sai, khớp target, lịch có thể tự thêm sai và độ trễ. So sánh trường dùng Unicode NFC, không phân biệt hoa thường, gộp khoảng trắng; không bỏ dấu tiếng Việt. Trường thiếu vẫn nằm trong mẫu số. `operation` được chấm riêng với số trường thời gian đủ. Omission đúng cho lời phủ định được ghi riêng; bỏ sót yêu cầu hủy vẫn tính lỗi intent/matching.

`incorrectAutomaticEvents` so lịch mà core cho phép thêm tự động với ngày, giờ, thời lượng, loại và tên đã gắn nhãn; hỗ trợ tách qua nửa đêm và mở rộng tuần. `falseCreates` đếm tạo từ nguồn không được tạo hoặc số lượng vượt kỳ vọng. Khớp sai target được tính riêng. Báo cáo không biến việc giữ tất cả nguồn lại thành chất lượng tốt: bỏ sót, câu hỏi dư và độ đúng từng trường vẫn được công bố.

Sau lượt development đầu tiên, runner bổ sung hai số đếm chi tiết `incorrectAutomaticTimingEvents` và `incorrectAutomaticTitleEvents` để tách sai thời gian/loại khỏi sai tên. Số đếm nghiêm ngặt `incorrectAutomaticEvents`, nhãn và điều kiện FAIL được giữ nguyên. Receipt đầu tiên không có hai trường chi tiết này; không sửa lại receipt cũ. Các receipt sau ghi thêm hash của chính evaluator.

Baseline tự động là parser hẹp dùng ISO date + clock + duration trên **cùng văn bản OCR**. So sánh này tách phần xử lý ngữ nghĩa khỏi OCR; không đo lợi ích của OCR so với người nhập tay. `baselineParserMs` là thời gian CPU, không phải thời gian người dùng tiết kiệm. Mọi số liệu người thật để trống cho đến khi thực hiện [protocol pilot](../../../docs/research/momo-pilot-protocol.md).

`ai-heldout-used.json` đánh dấu lần đầu bắt đầu thực thi held-out. Runner từ chối ghi đè nó. Nếu thực sự cần chạy lại, dùng `--repeat-heldout=lý-do` và giữ nhãn `previously-exposed-regression`. Để có held-out mới sau khi tinh chỉnh, cần một corpus phiên bản mới và nhãn độc lập.

Chưa có bằng chứng camera điện thoại, người dùng thật, thời gian tiết kiệm hoặc retention từ việc tạo các tệp này. Không dùng kết quả trên corpus nhỏ để nói FRI hiểu toàn bộ tiếng Việt.
