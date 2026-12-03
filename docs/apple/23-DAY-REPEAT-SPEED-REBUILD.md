# Day 0.13.2 / build 18 — nhận diện lại và phản hồi nhanh

Dùng toàn bộ source của commit bàn giao, đọc `CODEX-APPLE-REBUILD.md` và bản nền `22-DAY-ZALO-REBUILD.md`. Giữ dữ liệu, bundle ID, App Group, Keychain, widget, Share và mọi tính năng kế thừa.

Thay đổi kể từ build 17:

- Parser dùng chung hiểu chiều/tối, thứ trong tuần sau, ngày Việt viết bằng chữ, tên tháng Anh, ngày chưa ghi năm có mốc bản nháp. Không ghép hai giờ lựa chọn, câu hủy hoặc phủ định thành lịch mới.
- Mac đọc ô đang sửa mỗi 250 ms, chờ chữ ổn định 300 ms. Windows đọc mỗi 200 ms. OCR giữ chu kỳ chậm hơn; không dùng OCR thay ranh giới ô nhập trong chế độ gõ.
- Dismissal thuộc bản nháp hiện tại. Mac xóa trạng thái bỏ qua khi văn bản đổi; nhãn đang hiện không tự mất sau 30 giây. Extension xóa dismissal trên input tin cậy. Windows còn theo dõi thay node của rich editor và giữ baseline khi chuyển focus.
- Giao diện giữ thiết kế nhãn nhỏ, nguồn thu gọn, không thêm subtext. Không thêm quyền mới hay gửi nội dung gõ ra mạng.

Chạy `node apple/Tools/rebuild-handoff.cjs check`, `python3 apple/Tools/run-core-tests.py`, tạo project bằng `xcodegen generate --spec apple/project.yml`, rồi build FRIMac và FRIiOS như hướng dẫn bản nền. Target là **0.13.2 build 18**. CI chỉ chứng minh build/core tests; không chứng minh AX/TCC hoặc thiết bị thật.

Trên Mac thật, kiểm tra với 0 cửa sổ lịch: gõ → bỏ qua → xóa/gõ lại cùng câu → thêm → gõ lại → câu khác; xác minh không tạo trùng, ngày/giờ và nhiều dòng. Thử mất focus/đổi hội thoại, IME Việt, pause/lock/login, Close/Cmd-Q/Dock Quit và Dừng Day. Mac AX vẫn giữ nhận diện element chặt; việc Zalo thay node đã được sửa và kiểm chứng riêng trên Windows, cần nghiệm thu tương ứng trên Mac trước khi tuyên bố tương đương.

Trên iPhone/iPad, thử Share Việt/Anh, nguồn lịch sử không tự lấy hôm nay, duplicate/overlap, kho dùng chung, Dynamic Type/VoiceOver. iOS dùng Share extension, không có overlay đọc app khác. Ký/notarize/IPA chỉ bằng cấu hình chủ dự án đã cấp. Ghi PASS/FAIL/NOT RUN theo SHA và thiết bị, kèm log/ảnh/video; không sửa video/slide đã đóng băng.
