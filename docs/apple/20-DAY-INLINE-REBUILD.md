# Day Nhãn nhỏ — native 0.12.0 build 14

Đây là thay đổi sau bản Mac 0.10.4 build 12 và nguồn 0.11.0 build 13. Gói cũ đã đóng băng không bị sửa. Đọc [thiết kế chung](../inline-capture-design.md).

## Thành phần mới

- `InlineCapture.swift` + resource `inline-capture.cjs`: dùng cùng parser Việt/English với Windows/web; ngày tương đối trong nội dung được đọc lại cần xác nhận. `InlineCaptureSave.append` chạy trong transaction của kho mã hóa, kiểm tra trùng và chồng giờ trước khi thêm.
- `FRIInlineAgent.swift`: macOS bật một lần rồi tự theo cửa sổ foreground, ScreenCaptureKit + Vision local, NSPanel nhãn nhỏ bám word-range của cụm thời gian. Dừng khi khóa/ngủ/secure input; menu bar giữ hoạt động sau Close. Opt-in, pause và app bỏ qua được lưu; Quit tắt hoàn toàn. Cần native QA để xác nhận Retina, nhiều màn hình, TCC và các ứng dụng thực tế.
- `FRIInlineEditor.swift`: form native dùng chung Mac/iOS. Câu đổi lịch cần xác nhận tạo mới, dữ kiện thiếu không tự lưu, trùng giờ cần xác nhận riêng.
- `FRIiOSShare`: Share extension nhận đoạn văn người dùng chọn. App Group + Keychain Group dùng chung với FRIiOS. iOS không đọc nền hay vẽ nhãn trên ứng dụng khác.

## Sửa lỗi phát hiện khi rebuild thật

- Resource JS của SwiftPM phải là file thật: symlink tương đối bị copy nguyên vào bundle và trỏ sai vị trí. `preview/build.mjs` đồng bộ 7 file từ source canonical; resource đã được commit để Xcode build trực tiếp.
- Tương thích Swift 6 / Xcode 16.4: callback EventKit giữ store trên actor, imported SDK dùng preconcurrency theo API, result Spotify yêu cầu Sendable, audio dùng interruptionNotification được SDK hỗ trợ; tách biểu thức contrast để compiler xử lý được.
- CI lưu log, host, commit và project Xcode sinh ra. Bộ runner test có timeout và stack sample để không treo mất log.
- Test backdrop phải tôn trọng Reduce Transparency/Increase Contrast của host; runner bật Reduce Transparency cần nền đặc. Test AppKit riêng vẫn xác minh khôi phục thuộc tính cửa sổ. Editor Day được kẹp cả title bar vào visibleFrame, form cuộn khi màn hình thấp.
- Menu bar Day dùng trạng thái `paused` để đổi Tạm dừng/Tiếp tục và hiện điều khiển ngay sau opt-in, kể cả khi chưa có cửa sổ được nhận diện. Không dùng `enabled` để quyết định Resume: paused vẫn là một helper đã bật.

## Rebuild

1. Checkout đúng commit bàn giao; trên Mac chạy `xcodegen generate --spec apple/project.yml` để có target Share mới. Không dùng project cũ chưa generate.
2. `swift test --package-path apple/Packages/FRICore` gồm `InlineCaptureTests`.
3. `bash apple/Tools/rebuild-on-mac.sh build` để compile Mac và iOS Simulator. `local-app` tạo Mac ad-hoc để thử; đây chưa phải Developer ID/notarized distribution.
4. Kiểm tra `FRIiOS.app/PlugIns/FRIiOSShare.appex` trong bundle. Khi archive thiết bị thật, provision cả app, widget và share extension với cùng App Group/Keychain Group.
5. Workflow `.github/workflows/day-inline-apple.yml` tạo log theo SHA và ZIP Mac universal ad-hoc / iOS Simulator. Build thành công không chứng minh OCR overlay, Share sheet hoặc quyền TCC đã chạy đúng trên máy người dùng.

## Native acceptance cần bằng chứng

- Mac: bật một lần, tự chuyển giữa cửa sổ Docs/Sheets/chat thử, chữ Việt/English, di chuyển/resize/scroll, màn Retina + màn phụ, nhãn không cướp focus, bỏ qua và đóng editor bằng X/ESC, Close lịch vẫn nhận, Pause/Quit ngừng nhận, lock/sleep ngừng capture.
- iOS: share đoạn từ Notes/Safari/ứng dụng nhắn tin; relative date trống, ngày tuyệt đối/giờ đúng, chữ lớn và VoiceOver, không clip nút lưu; lưu rồi mở app thấy đúng một lịch; duplicate/overlap; thiếu App Group/Keychain báo lỗi không ghi sai kho.
- Không gửi tin thử tới người khác. Không dùng ảnh dựng hoặc test DOM thay cho bằng chứng ứng dụng thật. Thu log, ảnh/video, SHA, Xcode/OS/device trong receipt; ghi riêng PASS / FAIL / NOT RUN.

## Giới hạn bằng chứng hiện tại

Windows đã nhận lịch và lưu qua Notepad thật; không phải bằng chứng Mac/iOS. Trạng thái CI/native được cập nhật trong biên bản bàn giao sau khi chạy. Việc mở Chrome cho Docs/Sheets đã bị công cụ UI dừng vì không xác định được URL, nên chưa được đánh dấu PASS.
