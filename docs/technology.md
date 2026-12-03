# Công nghệ FRI hiện hành

| Lớp | Triển khai |
| --- | --- |
| UI dùng chung | JavaScript, HTML/CSS, React 19.3.1, esbuild; source `preview/` và domain trong `index.html` |
| Windows | Electron 45.4.1, electron-builder 26.18.0, electron-updater 6.8.11, Koffi, UI Automation; source `desktop/` |
| Apple native | Swift 6, SwiftUI/AppKit, JavaScriptCore cho core dùng chung, EventKit, Vision, WidgetKit và Share extension |
| Nhận diện | Tesseract.js OCR local với dữ liệu eng/vie; parser/rules Việt/Anh, kiểm tra ngày giờ/ý định/trạng thái; OpenAI tùy chọn |
| Nguồn và trạng thái | ICS/CSV/JSON/text, OCR có review, PDF/DOCX trên desktop; đối chiếu revision, Undo, backup và lưu trữ native/browser theo client |
| Android | React Native/Expo và module Kotlin/Compose/Room/Glance, alpha 0.5.0 tạm dừng |
| Kiểm thử | node:test, Playwright/Electron, XCTest/Swift Testing, fixture tổng hợp và receipt native |
| Website | Vercel static site + app browser; nằm trong repo, được loại khỏi ZIP source ứng dụng theo phạm vi bàn giao |

Không có backend hoặc tài khoản bắt buộc cho lịch/Day local. Kiến trúc Tauri, SQLite/cloud auth và các connector được nhắc trong proposal cũ không được coi là đã triển khai. Phiên bản dependency gián tiếp xem lockfile và [license](licenses/).

[README chạy app](../README.md), [quyền riêng tư](privacy.md), [biên bản hiện tại](day-0132-verification.md), [tài sản có sẵn](momo-assets-declaration.md).
