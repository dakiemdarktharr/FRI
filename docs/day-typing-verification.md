# Day 0.13 — biên bản kiểm chứng ngày 03/12/2026

Biên bản này giữ mốc 0.13.0. Bản sửa Zalo và giao diện cuối: [0.13.1](day-0131-verification.md).

Đã triển khai tự nhận diện trong ô đang soạn, highlight nhẹ đúng câu và nhãn nhỏ để mở bản nháp. Không cần bôi đen hoặc chọn cửa sổ mỗi lần. Lịch chỉ được ghi khi người dùng xác nhận. Cơ chế dùng loại ô nhập, không có allowlist riêng cho Zalo/Instagram/Discord/Gmail.

Mã Windows: `87e6e8c`; mã parser/web/native Apple: `310cd2c`. Commit sau đó chỉ bổ sung hồ sơ kiểm chứng. Những phép thử dưới đây dùng lịch, tài liệu và câu tổng hợp; không gửi tin cho người khác hoặc dùng lịch riêng làm benchmark.

| Phạm vi | Kết quả và giới hạn |
| --- | --- |
| Parser và web | 23 kiểm thử PASS: VI/EN, ranh giới UTF-16/NFD/emoji/CR, câu phủ định/điều kiện, bản nháp cũ, ngày tương đối, form Chromium/WebKit, giao diện 320–1440 px, extension thật trong profile riêng. Không phải số liệu accuracy ngoài thực tế. |
| Chrome thật qua Windows UIA | Gõ `ngày mai 10:00 hợp nhé` trong contenteditable ở fixture HTML riêng, không cài extension: highlight đúng câu, nhãn tự xuất hiện, form Họp / 04-12-2026 / 10:00, xác nhận lưu đúng một lịch. [Receipt kho thử](verification/day-typing-2026-12-03/chrome-draft-save.json). Không suy ra đã kiểm thử tài khoản của từng dịch vụ. |
| Notepad thật | Đã quan sát highlight câu Việt/English và lưu `Meet study team`, 18/12/2026, 09:00 tại mốc b63ad85. Chỉ đọc ô nhập đang có con trỏ; không chọn chữ. |
| Installer Windows cuối | Payload được giải nén từ NSIS 0.13.0; kiểm thử UIA ngày tương đối, start/end, focus, occlusion, xác nhận, lưu/mở lại và lifecycle đều PASS. [Typing](verification/day-typing-2026-12-03/windows-installer-typing.json), [lifecycle](verification/day-typing-2026-12-03/windows-installer-lifecycle.json). |
| Kho dữ liệu và cập nhật | 25 kiểm thử core/storage/updater/lifecycle PASS; lifecycle có giao với hàng trên, không cộng thành số ca độc lập. Upgrade NSIS 0.12 → 0.13 PASS, giữ lịch/deadline/settings. [Receipt bộ cài, hash và upgrade](verification/day-typing-2026-12-03/windows-build.json). |
| Extension Chromium | Cài MV3 thật trong profile riêng, trusted input/IME, input/textarea/contenteditable, rich text nhiều node, wrap, layout shift, mật khẩu, phủ định, highlight và handoff. [Receipt](verification/day-typing-2026-12-03/extension.json). Hộp cấp quyền site thật và từng dịch vụ đăng nhập chưa được kiểm chứng. |
| Docs/Sheets thật | **Chưa đạt:** đã thử tài liệu/bảng riêng bằng Chrome cấu hình mặc định, zoom 75%; không xuất hiện nhãn. Không dùng fixture hoặc OCR whole-window để ghi PASS cho canvas. |
| Instagram/Zalo/Discord/Gmail | **Chưa kiểm chứng từng dịch vụ/phiên bản.** Adapter chuẩn có thể dùng chung nếu ô nhập cung cấp text, caret và bounds. Cần phiên thử đăng nhập được phép để xác nhận UI thực tế. Không tự đăng nhập hoặc gửi tin. |
| macOS/iOS | Xem [receipt CI](verification/day-typing-2026-12-03/apple-build.json) và [hướng dẫn build 16](apple/21-DAY-TYPING-REBUILD.md). CI build/test không thay cho TCC, IME, Retina, Dock Quit hay Share trên thiết bị thật. iOS chỉ Share extension; không có overlay nền xuyên ứng dụng. |

## Hành vi quan trọng đã sửa

- Chỉ câu đang sửa được phân tích; bỏ lịch sử, lời chào và câu không liên quan. `không họp` / `hủy họp` sau ngày giờ không tạo gợi ý.
- Với toàn câu mới trong phiên soạn, native đề xuất ngày tương đối theo thời điểm quan sát bản nháp và ghi rõ trong form. Không giả làm thời điểm tác giả. Sửa vài chữ trong bản nháp cũ, đổi ô hoặc idle quá 30 giây không đổi mốc ngầm thành hôm nay.
- `hợp` chỉ được hiểu thành `họp` trong ngữ cảnh hẹp, có giải thích trong form. `hợp đồng` không bị sửa. Nguồn giữ nguyên.
- Highlight teal nhẹ và gạch dưới theo từng range. Nhãn không lấy focus khi xuất hiện; chỉ bấm mới mở form. Windows kiểm tra hit target đầu/giữa/cuối dòng; cửa sổ khác che chữ thì rút gợi ý. Đây là phép kiểm tra lấy mẫu, không phải chứng minh mọi pixel đều không bị che.
- Nút xác nhận trong mini editor luôn ở vùng footer; nội dung dài cuộn phía trên. Đóng lịch flush dữ liệu rồi giải phóng renderer, Day vẫn ở tray; login chạy nền; nút dừng riêng kết thúc tiến trình.

## Tái chạy

```sh
node preview/build.mjs
node website/build.mjs
node extension/build.mjs
node desktop/prepare.cjs
node --test preview/inline-capture.test.cjs preview/inline-edit.test.cjs tests/inline-capture.test.cjs tests/inline-extension.test.cjs
node --test desktop/inline-typing.integration.test.cjs desktop/inline-lifecycle.integration.test.cjs
```

Native typing cần cửa sổ `Day test typing` nhìn thấy ở foreground. Không được coi Playwright fill hoặc UIA focus dưới cửa sổ che là bằng chứng hình ảnh. `FRI_TEST_RELATIVE=1` dùng đúng câu người dùng đưa; `FRI_TEST_EXE` trỏ payload bộ cài; `FRI_RECORD_TYPING=1` ghi desktop không âm thanh. Video bàn giao là capture thật trong fixture, cắt/crop để loại cửa sổ riêng tư, có cảnh nhận diện và xác nhận lưu; không phải video chạy Zalo/Docs/Sheets. Video nằm ngoài source ZIP.

Source ZIP có README ở gốc, đủ nguồn build và media website cần thiết; loại demo/slide, installer, dependency và profile. Trần là **100.000.000 byte**, không phải 100 MiB. Gói cũ, video/slide cũ và repository gốc được kiểm tra giữ nguyên. Bàn giao chưa đồng nghĩa đã nộp Form hoặc mọi nền tảng đã đạt yêu cầu.
