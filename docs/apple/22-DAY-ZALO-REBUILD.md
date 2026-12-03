# Day 0.13.1 · macOS/iOS build 17

Rebuild từ đúng commit ghi trong `CONTEST-SOURCE.json`. Gói nguồn có toàn bộ native app, WidgetKit, Share extension và tài nguyên; không cần bản Windows để build. Giữ dữ liệu, bundle ID, App Group và Keychain hiện có. Đọc tiếp [hợp đồng build 16](21-DAY-TYPING-REBUILD.md) cho các tính năng đã kế thừa.

## Thay đổi từ lần rebuild trước

- Windows sửa lỗi Zalo thay UIA node mỗi lần gõ: baseline theo ô có tên duy nhất dưới cùng parent sống, hình học vẫn kiểm tra đúng node hiện tại. Đây là sửa Windows, không phải bằng chứng AX của macOS cũng gặp hoặc đã xử lý được tình huống tương tự.
- Mini editor trên Windows, web, SwiftUI: bỏ mô tả phụ, bỏ dòng ngày giờ lặp lại, thu gọn câu gốc bằng disclosure. Thông tin diễn giải ngày nằm trong trợ giúp của trường ngày; cảnh báo trùng lịch/đổi lịch vẫn yêu cầu xác nhận.
- Nhãn Windows và extension có chuyển động xuất hiện 140 ms, hover, hỗ trợ giảm chuyển động. Nhãn không cướp focus. Windows và extension giữ gợi ý đang hiển thị khi bản nháp không thay đổi, không tự hết hạn sau 30 giây.
- SwiftUI giữ các điều khiển native, màu ngữ nghĩa và chữ động. Build 17 chưa được coi là đã đạt UI thật chỉ dựa trên biên dịch.

## Lệnh build

```sh
node apple/Tools/rebuild-handoff.cjs check
xcodegen generate --spec apple/project.yml
python3 apple/Tools/run-core-tests.py
xcodebuild build -project apple/FRI.xcodeproj -scheme FRIMac -configuration Release -destination 'generic/platform=macOS' -derivedDataPath output/day-apple/mac ARCHS='arm64 x86_64' ONLY_ACTIVE_ARCH=NO CODE_SIGNING_ALLOWED=YES CODE_SIGN_STYLE=Manual CODE_SIGN_IDENTITY=- DEVELOPMENT_TEAM= FRI_MAC_STORAGE_MODE=standalone FRI_MAC_ENTITLEMENTS=Config/MacStandalone.entitlements
xcodebuild build -project apple/FRI.xcodeproj -scheme FRIiOS -configuration Release -destination 'generic/platform=iOS Simulator' -derivedDataPath output/day-apple/ios CODE_SIGNING_ALLOWED=NO
```

Workflow [day-inline-apple.yml](../../.github/workflows/day-inline-apple.yml) lưu SHA, host, log, Mac universal và iOS Simulator. Mac ad-hoc chưa notarized; Simulator ZIP không phải IPA. Ký bản thiết bị bằng tài khoản và provisioning của chủ dự án theo [runbook](11-082-BUILD-RUNBOOK.md).

## Kiểm tra bắt buộc trên máy thật

Mac: bật Day một lần, đóng hết cửa sổ, gõ câu VI/EN trong TextEdit và ô nhắn tin. Kiểm tra quyền Trợ năng grant/revoke, IME, node thay thế, đổi hội thoại, câu cũ, phủ định, khung chữ nhiều dòng, scroll/Retina/màn phụ, nhãn không cướp focus, không clipping ở chữ lớn/sáng/tối. Bấm nhãn → sửa/hủy/xác nhận → mở lại lịch; kiểm tra Pause/lock/login/Cmd-Q/Dock Quit/Dừng Day. Kiểm tra gợi ý sau 30 giây: native AX vẫn cần xác minh riêng.

iOS: Share từ Notes/Safari, ngày tương đối chưa rõ, trùng lịch/đổi lịch, lưu cùng kho, Dynamic Type/VoiceOver, disclosure câu gốc, hủy. iOS dùng Share extension; không có overlay nền đọc ứng dụng khác.

Ghi PASS/FAIL/NOT RUN theo thiết bị, phiên bản ứng dụng nguồn và commit; không suy kết quả Zalo Windows sang Mac/iOS hoặc các dịch vụ khác. Không sửa video/slide cũ.
