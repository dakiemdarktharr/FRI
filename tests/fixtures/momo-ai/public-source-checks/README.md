# Nguồn công khai bổ sung

Các tệp ở đây được tải nguyên bản để chạy OCR cục bộ. Không lấy dữ liệu riêng của người dùng, không gửi lên model cloud. `sources.json` giữ URL, tác giả, giấy phép, hash và kỳ vọng được ghi trước khi chạy.

| Tệp | Tác giả và nguồn | Giấy phép |
| --- | --- | --- |
| class-schedule.jpg | lenarc, [Class schedule](https://commons.wikimedia.org/wiki/File:Class_schedule.jpg); ảnh chụp màn hình bằng iPhone 4S theo metadata công khai | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), giữ nguyên ảnh |
| srt-timetable.jpg | Jr8825, [SRT timetable](https://commons.wikimedia.org/wiki/File:SRT_timetable.jpg); bảng giờ tàu công cộng, Samsung Galaxy Ace theo metadata | [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), giữ nguyên ảnh |
| family-timetable.png | Anh Nguyen BB, [Example Family Timetable](https://commons.wikimedia.org/wiki/File:Example_Family_Timetable.png); bảng mẫu tiếng Việt, không phải ảnh điện thoại | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/), giữ nguyên ảnh |

Đây là ba ca bổ sung về thiếu phạm vi/ngày và nguồn lịch cũ. Không gộp vào tập 32/16 đã đóng băng; không dùng để tuyên bố độ chính xác ảnh điện thoại tiếng Việt, usability hoặc tiết kiệm thời gian. Kỳ vọng là không tự tạo/đổi lịch khi người dùng chưa chọn sự kiện, mốc thời gian hay đối tượng phù hợp. Nguồn tiếng Thái nằm ngoài phạm vi ngôn ngữ đã chọn. Các ảnh giữ giấy phép riêng; giấy phép repository không thay thế quyền của tác giả ảnh.

Chạy sau khi build web: `node website/verify-public-source-images.cjs`. Receipt ở `output/momo-implementation-2026-12-02/public-source-images.json`. Việc không tự ghi lịch chỉ xác minh ranh giới thao tác, không chứng minh đọc đúng nội dung bảng.
