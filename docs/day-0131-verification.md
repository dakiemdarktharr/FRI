# Day 0.13.1 — Zalo và bộ bàn giao

Mã runtime: `7f3977c728b35fb49105b92c00d8dbb4fd6cb40f`, nhánh `codex/day-typing-20261203`. Các commit kế tiếp ghi hồ sơ, test và liên kết tải; nguồn ZIP chính xác nằm trong `CONTEST-SOURCE.json`. Bộ cài và Apple CI đối chiếu SHA riêng. Bản 0.13.0 và các gói dự thi đã đóng băng được giữ nguyên.

## Zalo Windows đã chạy thật

Zalo **26.11.20**, Windows 11, không dùng extension hay OCR trong chế độ đang gõ. Lỗi được tái hiện trên 0.13.0: Zalo thay `richInput` UIA node mỗi lần nhập, khiến baseline bị đặt lại. Bản sửa dùng tên ô duy nhất dưới cùng parent sống để giữ phiên gõ; vị trí highlight vẫn kiểm tra node vật lý hiện tại, nội dung và caret ở probe thứ hai. Chỉ đọc metadata của tối đa 16 sibling, không đọc lịch sử chat.

Payload được giải nén trực tiếp từ NSIS 0.13.1; hash `app.asar` khớp bản build. Bắt đầu với **0 BrowserWindow FRI**, Day vẫn ở nền. Không gửi tin nhắn; mọi lịch lưu trong profile thử riêng; trả lại bản nháp My Documents sau thử.

- `Chào bạn. ngày mai 10:00 hợp nhé`: highlight bỏ “Chào bạn.”, nhãn tự xuất hiện, form Họp / 04-12-2026 / 10:00. Lưu và mở lại đúng lịch.
- `Chào bạn. ngày mai 10:45 họp nhé`: nhận diện, form gọn, mở câu gốc, xác nhận lưu. Đây là luồng quay demo.
- `Got the files. Meet the design team to review our prototype on 18/12/2026 at 09:00`: loại câu đầu, highlight đúng các range qua hai dòng, điền đúng tên/ngày/giờ và lưu.
- `ngày mai 10:00 không họp nhé`: không tạo gợi ý. Tổng 3 lịch tổng hợp sau xác nhận, đúng ngày/giờ khi mở lại.

[Receipt installer Zalo](verification/day-0131-2026-12-03/zalo-installer.json) gồm 8 kiểm tra đạt và một lỗi assertion của harness đã được giải thích: Zalo trả placeholder cho ô rỗng, không phải chuỗi rỗng. Ca thay thế xác nhận không có gợi ý đã đạt. Không che lỗi assertion bằng kết quả sản phẩm.

[12 ca phát triển trên Zalo](verification/day-0131-2026-12-03/zalo-extended-development.json) bổ sung: bản nháp cũ, chuyển hội thoại, bỏ qua không xuất hiện lại, sửa giờ, giữ gợi ý hơn một phút, hủy không lưu, minimize rút gợi ý, highlight nhiều dòng. Chạy trước tinh giản form cuối; không trộn thành một lần test installer.

## Giao diện và hồi quy

Đã bỏ mô tả phụ trong Day Windows/web/SwiftUI và phần Day mới trên landing. Câu gốc và quyền riêng tư có disclosure; diễn giải ngày trong trợ giúp trường ngày. Cảnh báo trùng giờ/đổi lịch và lỗi nhập vẫn hiện khi có tác vụ cần xử lý. Xem [hợp đồng thiết kế](day-0131-design.md).

| Kiểm tra | Kết quả |
| --- | --- |
| Parser, Chromium/WebKit, MV3 thật | 23 test PASS: Việt/English, dấu/emoji/range gốc, phủ định, bản nháp cũ, ngày tương đối, duplicate/overlap, form 320–1440 px sáng/tối/chữ lớn, IME, layout shift và permission scope fixture. |
| Core/storage/updater | 24 test PASS. |
| Payload installer — ô gõ ở tiến trình khác | PASS: 0 cửa sổ FRI, node thay mỗi ký tự, cùng phiên gõ, geometry chỉ node hiện tại, không cướp focus, giữ nhãn >30 giây, xác nhận/lưu/mở lại, parent khác đặt lại baseline. [Receipt](verification/day-0131-2026-12-03/windows-background.json). |
| Payload — lifecycle | PASS: flush dữ liệu trước close, giải phóng renderer, helper còn sống, login không tạo cửa sổ lịch, mở lại giữ lịch, quit riêng kết thúc. [Receipt](verification/day-0131-2026-12-03/windows-lifecycle.json). |
| Payload — giao diện mới | PASS: light/dark, 100%/200%, reduce motion, disclosure, validation, không tràn ngang, footer luôn thấy; settings 100%/200%. Ở 200%, nội dung form cuộn riêng phía trên footer. [Receipt](verification/day-0131-2026-12-03/windows-ui.json). |
| Payload — OCR dự phòng | PASS trên canvas tổng hợp VI/EN: vị trí, focus, save/cancel, pause, dark 200%. [Receipt](verification/day-0131-2026-12-03/windows-ocr.json). Không phải bằng chứng Docs/Sheets. |
| Apple CI build 17 | 4 XCTest + 83 Swift Testing PASS; Mac universal ad-hoc và iOS Simulator/Share build thành công. Kiểm tra ZIP CRC, version/build trong Info.plist. [Receipt](verification/day-0131-2026-12-03/apple-build.json). |

Lần chạy fixture Windows đầu bị Zalo giữ foreground; lần OCR đầu có cửa sổ nguồn chưa được nâng lên. Đã kích hoạt fixture đúng, sửa vòng đời show của fixture OCR và chạy lại đạt. Không đổi cổng bảo vệ foreground trong sản phẩm để làm test qua.

Video bàn giao: **15,53 giây, 1280×720, 30 fps, không âm thanh**. Capture thật composer Zalo và form installer, crop bỏ lịch sử chat, cắt đoạn chờ, giữ khung xác nhận cuối; không dựng lại UI. [Receipt video](verification/day-0131-2026-12-03/demo.json). Video nằm ngoài source ZIP.

## Phạm vi còn thiếu bằng chứng

Discord, Gmail, Instagram và các phiên bản khác chưa được nghiệm thu trực tiếp. Google Docs/Sheets canvas trước đó chưa nhận diện được; bản này không tuyên bố đã khắc phục. macOS cần TCC/AX, IME, Retina và lifecycle trên máy thật; iOS cần Share trên thiết bị thật. iOS không có overlay tự đọc ứng dụng khác. Web độc lập chỉ đọc ô trong FRI; cross-site cần extension được cấp quyền hoặc desktop helper. Lịch web và desktop chưa tự đồng bộ.

## Chạy lại và rebuild

```sh
node preview/build.mjs
node website/build.mjs
node extension/build.mjs
node desktop/prepare.cjs
node --test preview/inline-capture.test.cjs preview/inline-edit.test.cjs tests/inline-capture.test.cjs tests/inline-extension.test.cjs
node --test --test-concurrency=1 desktop/inline-background.integration.test.cjs desktop/inline-lifecycle.integration.test.cjs desktop/inline-ui.integration.test.cjs desktop/inline.integration.test.cjs
```

Native tests cần fixture ở foreground; không thao tác cửa sổ khác trong lúc chạy. `FRI_TEST_EXE` trỏ executable đã giải nén để kiểm tra payload thật. `tests/day-background-live.cjs` dùng profile riêng cho thao tác CUA/manual trên Zalo, không tự gửi tin. [Kit Apple build 17](apple/22-DAY-ZALO-REBUILD.md) chỉ rõ lệnh build và acceptance còn cần trên thiết bị.

Source ZIP: một tệp, README gốc, dưới 100.000.000 byte, mọi blob nguồn byte-identical với commit, giữ 5 media website cần build; loại demo/slide/installer/profile/dependency. Manifest và receipt tái dựng nằm cạnh ZIP. Đây là bộ bàn giao, chưa nộp Form và chưa hoàn thành mục tiêu hỗ trợ mọi ứng dụng.
