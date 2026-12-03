# Day 0.13.2 — nhận diện lại và phản hồi nhanh

Runtime Windows: `50cb9c7078b22e34abcdd8863e3ac3745877774d`, đã tích hợp vào `main`. Các commit sau cập nhật hồ sơ/test, đóng gói, website, CI và dependency Android; không đổi runtime Windows. SHA đầy đủ của source bàn giao nằm trong `CONTEST-SOURCE.json`. [Bản 0.13.1](day-0131-verification.md) và các gói đóng băng được giữ nguyên.

Các lỗi đã sửa trong mã nguồn:

- Bỏ qua/lưu lịch từng khiến cùng nội dung bị ẩn suốt phiên. Nay chỉ ẩn bản nháp hiện tại; xóa, gõ lại, thay rich editor hoặc đổi nội dung sẽ mở lại gợi ý. Kho lịch vẫn chống tạo trùng khi xác nhận lại.
- Mất focus từng làm quên baseline trước khi quay lại gõ nhanh. Baseline ô gần nhất được giữ trong RAM; control/parent khác vẫn tạo baseline mới. Lock, tắt, đổi chế độ vẫn xóa baseline.
- Windows polling 200 ms, debounce 300 ms; extension debounce 300 ms; Mac typing sample 250 ms, debounce 300 ms. OCR giữ nhịp chậm hơn. Vị trí highlight vẫn được đối chiếu với node vật lý hiện tại, toàn văn và caret; không vẽ bằng suy đoán.
- Chiều/tối, thứ trong tuần sau, ngày Việt viết bằng chữ, tên tháng tiếng Anh, năm theo mốc bản nháp; câu hủy/phủ định và lựa chọn nhiều giờ được giữ lại để tránh đề xuất sai.

Thiết kế giữ [hợp đồng nhãn nhỏ](day-0131-design.md): không thêm subtext, nguồn thu gọn, 140 ms chuyển động và reduced motion, không giành focus khi hiện nhãn. Hướng dẫn Apple mới: [build 18](apple/23-DAY-REPEAT-SPEED-REBUILD.md).

`tests/fixtures/day-message-corpus.json` và `preview/inline-message-corpus.test.cjs` định nghĩa các câu/biến thể đã kiểm thử. Chúng bổ sung kiểm thử ứng dụng thật, không thay thế bằng chứng Zalo. Chế độ typing chỉ đọc ô editable đang focus sau opt-in, không quét lịch sử và không gửi nội dung gõ ra mạng.

## Nghiệm thu Zalo và tốc độ

Zalo **26.11.20**, Windows 11; chạy executable giải nén trực tiếp từ NSIS 0.13.2, kiểm tra CRC và hash `app.asar` khớp bản build. Bắt đầu với **0 cửa sổ FRI**. Nhập trong My Documents, không gửi tin nhắn; kho lịch nằm ở profile thử riêng. Ô nhập đã trả về trống như lúc bắt đầu lượt thử này.

**23/23 ca chính đạt**, gồm 15 gợi ý dương và 8 ca giữ im lặng. **2 ca quay demo bổ sung đạt**. Đã kiểm tra câu giống nhau sau lưu, bỏ qua nhãn, hủy form; câu mới trên cùng app; ngày Việt viết bằng chữ, ngày thiếu năm, chiều/tối, tuần sau, `schedule`, `appointment`, tên tháng Anh, khoảng giờ và thời lượng. Câu phủ định/hủy/điều kiện/chưa chốt không tạo nhãn. Hai lần xác nhận cùng lịch chỉ lưu một bản; sau demo kho có đúng hai lịch tổng hợp. [Biên bản Zalo](verification/day-0132-2026-12-03/zalo-installer.json), [ma trận nhập](../tests/fixtures/day-zalo-acceptance.json).

15 gợi ý chính: **trung vị 500 ms, p95 512 ms, nhỏ nhất 430 ms, lớn nhất 512 ms**. Đo từ thời điểm Day quan sát thấy thay đổi cuối cùng trong ô đang focus đến khi cửa sổ highlight được hiện. Số đo **chưa gồm** tối đa một chu kỳ đọc 200 ms trước quan sát và độ trễ compositor màn hình. Đây là số đo trên máy/lượt thử này, không phải cam kết mọi máy. [Mẫu đo và định nghĩa](verification/day-0132-2026-12-03/latency.json).

## Kiểm tra liên quan

| Kiểm tra | Kết quả |
| --- | --- |
| Parser và tracker | 284 test PASS, gồm 34 câu dương × 6 biến thể, 29 câu âm × 2 ngữ cảnh, Unicode/offset, lịch sử, ngày giờ, lặp node và debounce. |
| Core, storage, updater | 24 test PASS. |
| Web Chromium/WebKit | 4 test PASS: nhận diện, xác nhận, duplicate/overlap, lưu/tải lại, form 320–1440 px sáng/tối/chữ lớn và landing CTA. |
| MV3 được cài thật trong profile thử | PASS: input/textarea/contenteditable, IME, vùng highlight, nội dung lặp sau thêm/bỏ qua, handoff sang form web thật, mật khẩu/lịch sử. Hộp thoại cấp quyền site chưa tự động kiểm tra. |
| Installer: tiến trình nguồn riêng | PASS: node thay mỗi ký tự, node cũ không cấp geometry, highlight đúng câu, không giành focus, nhãn giữ >30 giây, lặp sau lưu/hủy, đổi parent không đọc bản nháp cũ, mở lại giữ lịch. |
| Installer: lifecycle, UI, OCR | 3 suite PASS: 0 renderer lịch khi đóng; storage flush và login nền; light/dark, 100%/200%, reduced motion, disclosure, footer/validation; OCR dự phòng trên canvas tổng hợp. |
| Đóng gói source | 6 test PASS; receipt kiểm tra ZIP và tái dựng app từ source sạch nằm cạnh ZIP cuối. |
| Android source | 5 test PASS, typecheck/lint PASS; audit 0 lỗ hổng sau cập nhật dependency gián tiếp `cross-spawn` và `minimatch`, giữ Expo SDK 58. Không thay cho build APK hoặc kiểm thử thiết bị. [Biên bản](verification/day-0132-2026-12-03/android-dependencies.json). |
| Apple CI đã chạy | 5 XCTest + 83 Swift Testing PASS; Mac universal và iOS Simulator/Share build PASS ở `b42df3c63a76159cbbe14746c0e33c6aa475efcd`. Không phải nghiệm thu AX/TCC/Share trên thiết bị thật. |

Các receipt chi tiết nằm trong [thư mục bằng chứng](verification/day-0132-2026-12-03/tests.json). Một lượt phát triển đã lộ lỗi mất ngày khi nhập lại cùng câu sau thời gian dài; đã sửa và kiểm tra lại. Một ca khác bị mất baseline khi quay lại cửa sổ; cả 23 ca trên installer cuối đều đạt. Test harness được sửa để không đợi một đoạn nguồn đang thu gọn trở thành visible, không đua với việc web xóa URL fragment, và dùng extension vừa build. Không bỏ cổng kiểm tra foreground/geometry của sản phẩm để làm test qua.

Video bàn giao **30,5 giây, 1280×720/30 fps, không âm thanh**: VI → bỏ qua → nhập lại cùng câu → EN → form → lưu. Chỉ crop/cắt đoạn chờ, đặt nền trung tính, scale và giữ khung lưu thật; không dựng lại UI. Đã xem các khung ở điểm chuyển và khung cuối. [Biên bản video](verification/day-0132-2026-12-03/demo.json). Video nằm ngoài source ZIP.

## Phạm vi và chạy lại

Các kết quả trên chứng minh bộ ca đã chạy, **không bảo đảm 100% mọi câu tự do**. Discord/Gmail/Instagram chưa có acceptance trực tiếp; Google Docs/Sheets canvas chưa đạt. Mac cần nghiệm thu AX/TCC/IME trên máy thật; iOS cần Share trên thiết bị thật và không có overlay xuyên app. Website FRI độc lập không đọc app khác; cross-site cần extension được cấp quyền hoặc desktop helper. Lịch web và desktop chưa tự đồng bộ.

```sh
node preview/build.mjs
node website/build.mjs
node extension/build.mjs
node desktop/prepare.cjs
node --test preview/inline-capture.test.cjs preview/inline-edit.test.cjs preview/inline-message-corpus.test.cjs
node --test tests/inline-capture.test.cjs tests/inline-extension.test.cjs
node --test --test-concurrency=1 desktop/inline-background.integration.test.cjs desktop/inline-lifecycle.integration.test.cjs desktop/inline-ui.integration.test.cjs desktop/inline.integration.test.cjs
```

Cho `FRI_TEST_EXE` trỏ payload đã giải nén để kiểm tra đúng bản giao. Với `tests/day-background-live.cjs`, đặt `FRI_CASE_MATRIX` thành đường dẫn `tests/fixtures/day-zalo-acceptance.json`; nhập từng câu bằng UI, không gửi. Ma trận ghi ngày kỳ vọng theo **03/12/2026**; khi thử ngày khác phải cập nhật ngày tương đối kỳ vọng. Không dùng dữ liệu lịch thật và không tương tác cửa sổ khác trong phép đo.

Source ZIP là **một tệp dưới 100.000.000 byte**, README ở gốc, toàn bộ blob nguồn ứng dụng khớp commit. Theo yêu cầu bàn giao mới: loại toàn bộ website giới thiệu và media, demo/slide/installer/profile/dependency; giữ `preview/` vì đó là renderer của app desktop. Verifier mới cài dependency, build app từ ZIP không có website, rồi thử executable mới bằng profile riêng. Bằng chứng đóng gói và tái dựng là các JSON cạnh ZIP. Chưa nộp Form thay người dùng.

Không cập nhật/phát hành installer macOS/iOS trong lượt bàn giao này. [Package trong repo](../apple/Handoff/day-0.13.2/README.md) để Codex trên Mac tiếp tục rebuild và nghiệm thu máy thật. CI đã chạy trước yêu cầu đổi phạm vi: [run 47117975252](https://github.com/dakiemdarktharr/FRI/actions/runs/47117975252); receipt tách riêng [Apple build](verification/day-0132-2026-12-03/apple-build.json). Run ARM trước đó không được cấp runner, không có bước code nào chạy; run Intel sau đã đạt. Link tải Mac trên website vẫn trỏ bản 0.13.1 đã phát hành.
