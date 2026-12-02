# Xác minh Apple 0.10.4 build 12

Ngày: 02/12/2026. Nguồn mới nhất: GitHub `main` tại `880660a01173df44c346d6562c68e22ed83d8915`. Commit này thêm brand film cho website; [website/FILM.md](../../../website/FILM.md) xác nhận desktop/native vẫn là 0.10.4, và không có thay đổi Apple target từ `8d55923`. Máy: macOS 26.6.2 build 25G83, Xcode 27.2 build 27B52, Apple Silicon; SDK macOS/iOS 27.2.

## Nội dung được port

- Sidebar 0.10.3: token nền, chữ phụ, đường phân cách và hover riêng theo palette; sidebar desktop rộng 224 px, compact rail 76 px, vùng bấm tối thiểu 44 px. iPhone vẫn giữ điều hướng native; FRI local-first giữ Services, Settings và Guide, không thêm luồng tài khoản.
- Widget composition 0.10.4: panel AppKit giữ vùng ngoài trong suốt với góc bo mượt, nội dung opaque theo palette; WidgetKit dùng nền container của hệ thống.
- Tất cả Apple targets được nâng lên version `0.10.4`, build `12`.

## Build và kiểm tra tự động

- `bash apple/Tools/rebuild-on-mac.sh generate`: PASS.
- `node apple/Tools/rebuild-handoff.cjs check`: PASS sau khi làm mới manifest; checksum tham chiếu, asset catalogs và 39 acceptance cases hợp lệ.
- `swift test --package-path apple/Packages/FRICore`: PASS, 64 test (50 FRICore, 14 FRIDesign), gồm kiểm tra format/độ tương phản token sidebar.
- `bash apple/Tools/rebuild-on-mac.sh build`: PASS cho `FRIMac` Release universal arm64+x86_64, `FRIMacWidgetKit` Release và `FRIiOS` Release Simulator.
- Bản development `FRIMac` Release ký ad-hoc: PASS; universal arm64+x86_64.
- `FRIMacAgentTests.FRISourceImportTests`: PASS 4/4, bao gồm benchmark Vision/planner với 30 ảnh fixture và đọc HTML/JSON-LD tổng hợp bằng WebKit.
- Bộ browser/reference: PASS 13/13 với palette, sidebar, navigation, keyboard và appearance trong Chromium/WebKit. Lượt đầu có một lỗi thoáng qua khi appearance test đọc màu; test riêng và lượt chạy toàn bộ kế tiếp đều PASS.
- Build website theo hướng dẫn commit mới sau `npm ci --prefix website`: PASS, tạo `FRI-website.html` self-contained.
- `node --test --test-concurrency=1 website/verify-film.cjs`: PASS 2/2, Chromium và WebKit kiểm tra autoplay, âm thanh/keyboard, pause/loop, reduced motion và responsive/mobile source.
- Full iOS UI suite trên iPhone 18 Pro Simulator / iOS 27.2: **26 test, 16 PASS, 10 SKIPPED, 0 FAIL**. Những case skip cần fixture QA, opt-in quyền/network hoặc thuộc giao diện thiết bị khác.

## Kiểm tra giao diện macOS

Bài mục tiêu `FRIMacUITests.FRIWorkflowTests.testSidebarCompactRailRetainsPrimaryActions` chưa được xác nhận. Lượt chạy ngày 02/12 không khởi tạo được XCTest automation mode trong 60 giây. Lượt trước trên cùng native source đã thực thi test nhưng không tìm thấy nút `fri.sidebar.search` trong 12 giây (assertion tại `apple/UITests/FRIWorkflowTests.swift:160`). Vì vậy compact sidebar và UI macOS chưa được xác nhận; không coi build Release là bằng chứng cho UI runtime.

- Kết quả lần chạy trước: `apple/artifacts/rebuild-sidebar-mac-20261202.xcresult` (1 test, 0 PASS, 1 FAIL vì Search không xuất hiện).
- Lần chạy mới nhất: `apple/artifacts/rebuild-sidebar-880660a.xcresult`; runner lỗi `Timed out while enabling automation mode` trước khi test bắt đầu.
- Full Mac UI suite chưa chạy xong trên candidate này. Cần xử lý môi trường automation và xác minh sidebar, các panel, widget trong lượt Aqua tương tác.

## DMG macOS và giới hạn phân phối

Không có Developer ID signing identity (`security find-identity -v -p codesigning`: 0 identity). Đã tạo DMG ký ad-hoc ở chế độ development; đây là artifact cục bộ, chưa notarized, không chứng nhận Gatekeeper hay nâng cấp cài đặt, và không thay link tải công khai.

- DMG: `apple/artifacts/package-082.BcENRZhu/FRI-0.10.4-build12-mac-development.dmg`
- Kích thước: 6,778,745 bytes
- SHA-256: `a960cba80dfd32e25932d2cf40d6456da9ae0b3e49eba1a377b76748179734af`
- App ad-hoc: `apple/artifacts/rebuild-082-20261202T131757Z-77124/local-app/Build/Products/Release/FRIMac.app`
- `codesign --verify --deep --strict`: PASS; DMG checksum `hdiutil verify`: PASS; mount chỉ đọc xác nhận `FRI.app`, liên kết `Applications`, version `0.10.4`, build `12` và binary arm64+x86_64.

## Bằng chứng cục bộ

Các log, `.xcresult`, app và DMG trong `apple/artifacts/` được giữ cục bộ và gitignored:

- Release ba schemes: `apple/artifacts/rebuild-082-20261202T131551Z-75199/`
- Full iOS UI: `apple/artifacts/rebuild-082-20261201T165327Z-40679/ios-tests.xcresult`
- FRICore tests: `apple/artifacts/rebuild-082-20261201T165115Z-38695/`
- Mac source-import tests: `apple/artifacts/rebuild-source-agent-880660a.xcresult` (4/4).
- Mac sidebar UI attempt: `apple/artifacts/rebuild-sidebar-880660a.xcresult` (automation initialization timeout).
- Browser/reference tests: 13/13; command nằm trong phần kiểm tra tự động phía trên.
