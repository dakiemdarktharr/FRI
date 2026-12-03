# Day tự nhận diện — biên bản 03/12/2026

Biên bản lịch sử 0.12.0. Bản hiện tại: [Day 0.13.1 — Zalo và bộ bàn giao](day-0131-verification.md).

Candidate **0.12.0**, branch `codex/inline-capture-20261203`, kế thừa source đã đóng băng `215a09199dba25e2a472cbc018c6f6bc65b85491`. Commit của ZIP nằm trong `CONTEST-SOURCE.json`; checksum và biên bản giải nén nằm cạnh ZIP bàn giao. Không sửa video, slide hoặc ZIP dự thi cũ.

## Hành vi đã triển khai

Windows: bật **Day bên ngoài Fri → Bật nhận diện tự động** một lần. Sau đó dùng ứng dụng bình thường: không bôi đen, không chọn lại cửa sổ. Day đọc cửa sổ foreground qua UI Automation hoặc OCR local, gạch dưới cụm thời gian rồi hiện nhãn nhỏ. Bấm nhãn mở form đã điền; **Thêm vào Fri** mới ghi lịch. Bỏ qua, Hủy hoặc đóng form không thêm lịch. Close cửa sổ lịch giữ helper ở tray; Pause dừng đọc, Quit tắt ứng dụng.

Web app nhận câu được dán hoặc chuyển vào form. Tiện ích Chrome/Edge tự nhận diện DOM trên từng website sau quyền một lần; website FRI đơn lẻ không đọc các app khác. macOS có helper ScreenCaptureKit/Vision; iOS có Share extension do hệ điều hành không cho helper đọc/overlay mọi app.

Ngày tương đối trong nội dung không có thời điểm gửi **không được đoán là ngày hiện tại**. Những câu thiếu ngày/giờ cần người dùng bổ sung. Câu đổi lịch yêu cầu xác nhận tạo mới; trùng giờ phải xác nhận giữ cả hai. Nhận diện là parser cục bộ theo ý định và thời gian, không phải chứng nhận hiểu mọi câu bằng model cloud.

## Kết quả chạy

| Phần | Kết quả và phạm vi bằng chứng |
| --- | --- |
| Parser chung | **PASS 8 tests**: Việt/English, phủ định/hủy, ngày tương đối thiếu timestamp, tiêu đề/ngày/giờ, nhiều dòng độc lập, duplicate/overlap, placement và dữ kiện không hợp lệ. |
| Windows đã cài | **PASS 10 native tests** trên bộ cài 0.12.0 cuối cùng. Bao gồm Day automatic, menu, keyboard/widget, OCR source review, source revision/recovery và mã hóa Spotify bằng fixture cục bộ. [Log](verification/day-2026-12-03/installed-native-tests.tap). |
| Nâng cấp Windows | **PASS 0.11.0 → 0.12.0**: giữ lịch/cài đặt, xóa file app cũ, một registry entry đúng version. Cài và gỡ trong thư mục thử riêng; không thay bản cài cá nhân. [Receipt](verification/day-2026-12-03/windows-upgrade.json). |
| Day automatic Windows | **PASS** PrintWindow + Tesseract thật trên hai cửa sổ canvas có nhãn thử nghiệm, không có DOM text, không chọn/bôi đen. Tự đổi cửa sổ; label topmost không cướp focus; vị trí underline lệch dưới 8 px trong fixture; lưu kho mã hóa; cancel/pause; editor dark 200%. [Receipt](verification/day-2026-12-03/windows-automatic.json). |
| Notepad thật | **PASS ở vòng trước** UIA → label → editor → lưu/restart. Vòng này còn dùng chọn nguồn thủ công; **không thay thế bằng chứng automatic foreground cuối cùng**. |
| Web app | **PASS Chromium + WebKit**: nhận diện, xác nhận, lưu/reload, chống trùng, xác nhận chồng giờ. Form ở 320/390/768/1440 px, theme sáng/tối thật và chế độ chữ lớn; ngày thiếu và câu đổi lịch không cho lưu sớm. |
| Landing web | **PASS 390/1440 px**: section Day nằm trong viewport, CTA mở draft thật với ngày 09/12/2026. Kiểm tra positioning Chromium/WebKit cũng đạt ở 320/390/768/1440 px, CTA, reduced motion và nút pause. [Ảnh mobile](verification/day-2026-12-03/landing-mobile.png). |
| Extension | **PASS 1 integration test** trên Chromium với MV3 cài thật, fixture DOM localhost, tự nhận sau mutation, Việt/English, range đúng vị trí, click handoff, phủ định/password focus. Quyền localhost được cấp trước trong bản test; **chưa thử hộp xin quyền của browser bằng UI**. [Receipt](verification/day-2026-12-03/extension.json). |
| Regression có liên quan | **PASS 47 tests** ở lớp parser/storage/reminders/source boundary/updater; gồm 8 parser Day ở trên, không cộng trùng vào tổng mới. |
| Apple portable | **PASS 12 shared-source + 20 native-source contract checks** trên Windows; đây không phải chạy Swift/Xcode. |
| Apple native build | **PASS** Mac universal ad-hoc và iOS Simulator có `FRIiOSShare.appex` tại [run 6fde301](https://github.com/dakiemdarktharr/FRI/actions/runs/47053624881); đã có clamping editor theo màn hình. Xcode 16.4, macOS 15.8.2. Không phải Developer ID/notarized hoặc IPA thiết bị. SHA của artifact giao cuối nằm trong receipt cạnh artifact. |
| Apple Swift native | Bước **Run native shared-core tests PASS** ở [run 0124962](https://github.com/dakiemdarktharr/FRI/actions/runs/47054876566), sau sửa kỳ vọng Reduce Transparency. Suite gồm 2 Day XCTest và 83 Swift Testing cases. Các lần c29e2c8/6fde301 build app đạt nhưng overall FAIL vì test cũ luôn đòi nền trong suốt khi runner bật trợ năng; không đổi các lần cũ thành PASS. |
| Docs / Sheets / messaging thật | **NOT RUN** luồng automatic cuối cùng. Đã tạo tài liệu thử riêng; công cụ Computer Use dừng vì không xác định được URL Chrome đủ chắc chắn. Không dùng API tạo tài liệu hoặc fixture để gắn nhãn PASS ứng dụng thật. |
| Mac overlay / iPhone Share UI | **NOT RUN** TCC, Retina/nhiều màn, OCR foreground trên app thật, Share sheet và App Group/Keychain trên thiết bị người dùng. Cần vòng native UI theo acceptance. |

Các kiểm tra độc lập dùng profile và dữ liệu tổng hợp. Không gửi tin nhắn tới người khác, không dùng tài liệu cá nhân làm fixture.

Test nền SwiftUI hiện kiểm tra đúng chế độ trợ năng của host; hai test AppKit riêng vẫn kiểm tra bật/tắt material, chuyển window và khôi phục nền ban đầu. Theo [tài liệu Apple](https://developer.apple.com/documentation/swiftui/environmentvalues/accessibilityreducetransparency), Reduce Transparency yêu cầu nền đặc. Kiểm tra này không thay cho việc xem toàn bộ app bằng mắt trên Mac.

## Clip chạy thật

File bàn giao riêng `FRI-Day-automatic-in-action.mp4`: quay màn hình bộ cài Windows, khoảng 17 giây, H.264, không track âm thanh. Cửa sổ nguồn có ghi rõ **“Cửa sổ thử nghiệm canvas — OCR thật, lưu vào Fri thật”**. Nội dung `Hẹn họp nhóm ngày 09/12/2026 lúc 15h30` tự tạo gợi ý; người thử chỉ bấm nhãn rồi xác nhận. Không dùng clip này để nói đã chạy trên Google Docs/Sheets. Video không nằm trong ZIP mã nguồn.

## Giới hạn còn lại

- OCR có thể mất dấu hoặc đọc sai tên: fixture `họp thiết kế` từng đọc thành `hop thiết kế`; ngày/giờ vẫn đúng. Form cho kiểm tra và sửa trước khi lưu. Không tuyên bố nhận diện 100%.
- Extension hiện đọc DOM text hiển thị, không đọc canvas, input/textarea, iframe khác origin hay closed shadow DOM. Docs/Sheets dạng canvas cần desktop OCR; độ đúng trên ứng dụng thật chưa được nghiệm thu.
- Bộ lọc password/OTP/private window và danh sách bỏ qua là lớp bảo vệ bổ sung, không bảo đảm phát hiện mọi trang nhạy cảm. Opt-in/Pause/Quit luôn sẵn có; ảnh OCR ở bộ nhớ, không gửi lên server, không chép toàn đoạn nguồn vào ghi chú lịch.
- Chưa có bằng chứng nhiều màn hình/DPI lẫn nhau, app chạy quyền admin, cửa sổ chống capture, toàn bộ hotkey/VoiceOver hay physical iPhone/iPad. Không ghi những mục này thành PASS từ kiểm thử DOM.
- Bản Windows unsigned; Mac ad-hoc dùng để thử; iOS ZIP dành cho Simulator. Cần signing/provisioning của chủ dự án để phát hành thiết bị Apple.

## Chạy lại

```sh
node --test preview/inline-capture.test.cjs
node preview/build.mjs
node website/build.mjs
node extension/build.mjs
node --test tests/inline-capture.test.cjs
node --test tests/inline-extension.test.cjs
node desktop/prepare.cjs
node --test desktop/inline.integration.test.cjs
npm run dist --prefix desktop
node desktop/verify-package.cjs
```

Trên Windows, `desktop/verify-upgrade.ps1 -ExtendedNativeChecks` cần `-Before`, `-After`, version tương ứng và một `-TestRoot` mới dưới `D:/FRI-work/`. Script từ chối ghi đè FRI đã đăng ký của người dùng. Trên Mac, dùng `python3 apple/Tools/run-core-tests.py` và workflow [Day inline Apple candidate](../.github/workflows/day-inline-apple.yml). Lệnh build/hướng dẫn thiết kế đầy đủ ở [rebuild Apple](apple/20-DAY-INLINE-REBUILD.md) và [design contract](inline-capture-design.md).

## Điều kiện phát hành rộng rãi

Candidate được bàn giao cùng các giới hạn trên. Trước khi gọi tính năng “hoạt động trên mọi ứng dụng”, cần chạy tiếp Docs, Sheets và một messaging app thật; kiểm tra foreground/scroll/zoom, pause/lock/quit, nhiều màn/DPI. Apple cần chạy các case Day trong [acceptance.json](../apple/Handoff/acceptance.json). Kết quả build và source ZIP đầy đủ không thay thế các bằng chứng UI này.
