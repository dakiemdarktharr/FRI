# Xác minh Apple 0.10.2 build 11

Ngày: 01/12/2026. Nguồn: GitHub `main` tại `ffff3d2` cùng thay đổi native đang được commit trong lần build này. Xcode 27.2 (build 27B52), macOS 26.6.2, SDK macOS/iOS 27.2, máy arm64.

## Build và kiểm tra tự động

- `node apple/Tools/rebuild-handoff.cjs check`: PASS, 210 file tham chiếu, asset catalogs, 37 acceptance case, fixture ngày/giờ và line ending.
- `bash apple/Tools/rebuild-on-mac.sh doctor`: PASS; XcodeGen, Xcode schemes và Simulator runtime có sẵn.
- `bash apple/Tools/rebuild-on-mac.sh unit-test`: PASS, 64 test Swift package (50 FRICore và 14 FRIDesign).
- `bash apple/Tools/rebuild-on-mac.sh build`: PASS cho `FRIMac` Release arm64+x86_64, `FRIMacWidgetKit` Release và `FRIiOS` Release Simulator. Đây là build biên dịch, không chứng nhận ký/phân phối.
- Toàn bộ iOS UI suite trên iPhone 18 Pro Simulator / iOS 27.2: **16 PASS, 10 SKIPPED, 0 FAIL**. Các test skip cần fixture QA riêng, quyền/network opt-in hoặc giao diện sidebar iPad lớn không hỗ trợ trong cấu hình này.
- Mac UI + agent suite: **16 PASS, 9 FAIL, 2 SKIPPED** trên 27 test. Các tích hợp nguồn/WebKit, Vision 30 ảnh lịch, routing và hầu hết Spotify test đã chạy qua; suite chưa xanh.

## Lỗi Mac cần chạy lại trong phiên giao diện tương tác

Tám UI test không tìm thấy cửa sổ lịch/điều khiển accessibility trong phiên hiện tại: `testAquaPaletteSelectionAndRestart`, `testDeadlineClarificationAndPersistence`, `testFirstRunGuideAndBookAfterRelaunch`, `testOpaqueWorkspaceOptInPersistsAndRestoreLookResetsIt`, `testPreparedSourceSurvivesRelaunchAndRefreshKeepsOverlapHeld`, `testRemovedDesktopPanelStaysRemovedAfterRelaunch`, `testTimeBoundariesAndDiscardedEditor` và `testWidgetAutoFitAtEverySize`. Log XCUITest ghi `Application ... Disabled` chỉ có menu bar cùng cảnh báo DisplayManager không tìm được màn hình cho rect `(inf, inf, 0.0, 0.0)`. Lần chạy tập trung sau khi gọi `activate()` vẫn không làm hiện cửa sổ; phiên test có một hộp thoại quyền truy cập Keychain của macOS.

Test còn lại bị lỗi là `FRISpotifyConnectTests.testKeychainRoundTripRefreshAndDisconnectWithMockSpotify`; test runner phải khởi động lại khi test này chạy. Hai case Mac khác được skip theo cấu hình. Không coi các test thất bại này là PASS; cần chạy lại trong phiên Aqua tương tác sau khi xử lý hộp thoại Keychain và kiểm tra crash riêng.

## Gói macOS và giới hạn phân phối

Không có code-signing identity hợp lệ trong Keychain (`security find-identity -v -p codesigning` trả 0 identity). Vì vậy chỉ tạo app ký ad-hoc và DMG `-development` theo runbook. Gói đó phục vụ kiểm tra cục bộ, không phải Developer ID, không notarized, không kiểm chứng Gatekeeper/cài nâng cấp và không thay file tải công khai. Kiểm chứng WidgetKit có ký, thiết bị iPhone thật, âm thanh Silent/lock/headphones và notarization vẫn đang chờ signing/phần cứng phù hợp.

App Release riêng được `codesign --verify --deep --strict` xác nhận; binary có arm64 và x86_64. Đã tạo DMG, xác minh checksum bằng `hdiutil verify`, mount chỉ đọc, kiểm tra `FRI.app`, liên kết `Applications`, chữ ký ad-hoc, version `0.10.2` và build `11`, rồi eject.

- DMG: `apple/artifacts/package-082.cIvumQ2D/FRI-0.10.2-build11-mac-development.dmg`
- Kích thước: 7,108,939 bytes
- SHA-256: `a84b6e750460c92122909bbb060bdc1c5804203cdd869e3db0c9eb0e2b9816f1`
- App đã ký ad-hoc: `apple/artifacts/rebuild-082-20261201T163740Z-37203/local-app/Build/Products/Release/FRIMac.app`

## Bằng chứng cục bộ

Các log `.log`, `.xcresult`, app và DMG nằm trong `apple/artifacts/` (gitignored), được giữ tại máy build:

- Release build ba scheme: `apple/artifacts/rebuild-082-20261201T163515Z-35350/`
- Package app + ad-hoc signature: `apple/artifacts/rebuild-082-20261201T163740Z-37203/`
- Mac UI/agent suite: `apple/artifacts/rebuild-082-20261201T162450Z-34276/mac-tests.xcresult`
- Full iOS Simulator suite: `apple/artifacts/rebuild-082-20261201T160935Z-32207/ios-tests.xcresult`
- Unit tests: `apple/artifacts/rebuild-082-20261201T163515Z-35348/`
