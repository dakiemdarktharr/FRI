**Website tải ứng dụng: [getfri.vercel.app](https://getfri.vercel.app/)**

**Nếu khởi chạy từ mã nguồn gặp lỗi, hãy tải bộ cài Windows tại website trên để tiếp tục trải nghiệm và chấm sản phẩm.** Có thể mở [FRI trên trình duyệt](https://getfri.vercel.app/app/) để thử lịch và nhập nguồn; nhận diện trong Zalo cần ứng dụng Windows đã bật Day.

# FRI — trợ lý AI quản lý thời gian

[Mục lục tài liệu hiện hành](docs/README.md) · Nhánh chính: **main**

**MoMo Tech Contest 2026 · Mã nguồn ứng dụng 0.13.2 · Bàn giao 03/12/2026.**

FRI giúp sinh viên đưa lịch học, bài nhóm, deadline và lời hẹn rời rạc vào một kế hoạch có thể kiểm tra, sửa và hoàn tác. Điểm mới của **Day**: khi người dùng gõ một lời hẹn Việt/Anh trong ô được hỗ trợ, FRI highlight đúng đoạn, hiện nhãn nhỏ và cho xác nhận thêm lịch. Đóng hết cửa sổ lịch vẫn giữ Day chạy nền.

## Video demo

[![Xem video demo FRI — MoMo Tech Contest 2026](https://github.com/dakiemdarktharr/FRI/releases/download/v0.13.2-day-preview/FRI-MoMo-demo-preview.jpg)](https://github.com/dakiemdarktharr/FRI/releases/download/v0.13.2-day-preview/FRI-MoMo-demo-latest.mp4)

**[▶ Mở / tải video demo FRI](https://github.com/dakiemdarktharr/FRI/releases/download/v0.13.2-day-preview/FRI-MoMo-demo-latest.mp4)** · 2 phút 59 giây · Full HD · MP4

Bản ZIP nộp bài chứa **source ứng dụng** Windows/Electron, macOS/iOS native, Android alpha và tiện ích trình duyệt, kèm tài nguyên, lockfile, kiểm thử và hướng dẫn rebuild. **Không chứa mã website giới thiệu, video, slide, bộ cài, dependency đã cài hoặc dữ liệu cá nhân.** Video demo được cung cấp riêng qua GitHub Releases. Thư mục `preview/` là giao diện dùng chung để build app desktop nên vẫn được giữ. SHA chính xác nằm trong `CONTEST-SOURCE.json` ở gốc ZIP.

## 1. Cách chạy ứng dụng từ mã nguồn

Đường nghiệm thu ưu tiên: **Windows 11 x64**, Node.js **24 LTS kèm npm**, Internet cho lần tải thư viện. Không cần tài khoản FRI hoặc API key cho lịch, Day nhận diện cục bộ và OCR.

Giải nén ZIP vào một thư mục riêng. Mở PowerShell tại thư mục chứa README này, chạy lần lượt:

```sh
npm ci --prefix preview
npm ci --prefix desktop
node preview/build.mjs
node desktop/node_modules/electron/install.js
npm start --prefix desktop
```

Giữ terminal đang chạy trong lúc thử. Lệnh build tạo giao diện từ source; lệnh start chuẩn bị UI rồi mở Electron. Không cần thư mục `website/`. Nếu tải Electron bị gián đoạn, chạy lại lệnh `node desktop/node_modules/electron/install.js`. Nếu chưa thể chạy, dùng bộ cài tại website ở đầu README.

Để tự tạo bộ cài Windows sau các bước trên:

```sh
npm run dist --prefix desktop
```

Bộ cài nằm trong `dist/`; script không tự publish. Bản preview Windows chưa có chứng thư ký số. Khi thử nghiệm, dùng dữ liệu tổng hợp và giữ nguyên kho lịch đang dùng.

## 2. Luồng để ban tổ chức thử trong khoảng 5 phút

| Bước | Thao tác | Kết quả cần thấy |
| --- | --- | --- |
| 1. Lịch cơ bản | Tạo một lịch hoặc deadline trong tương lai; mở lại và sửa | Lịch xuất hiện đúng ngày, thay đổi được lưu |
| 2. Bật Day một lần | **Sửa → Công cụ lập kế hoạch → Day bên ngoài Fri… → Bật nhận diện tự động**, rồi đóng mọi cửa sổ lịch | Day vẫn ở tray; không cần để cửa sổ FRI mở |
| 3. Gõ lời hẹn Việt | Trong ô soạn thảo Zalo, gõ `ngày mai 10:00 hợp nhé` hoặc `Chiều mai 3h họp team`; không cần gửi | Highlight đoạn hẹn và nhãn nhỏ; bấm nhãn thấy ngày/giờ, chiều 3h là 15:00 |
| 4. Gõ lại và thử tiếng Anh | Bỏ qua, xóa rồi gõ lại cùng câu; tiếp tục với `Schedule a meeting tomorrow at 10 am` | Cùng câu hoặc câu khác đều được gợi ý lại sau khi người dùng nhập mới |
| 5. Xác nhận và kiểm tra trùng | Thêm lịch, mở FRI kiểm tra; nhập và xác nhận lại cùng lịch | Chỉ lưu sau xác nhận; không tạo hai bản của cùng lịch |
| 6. Nhập nguồn và khôi phục | Trong **Sources**, nhập văn bản/ICS/CSV/JSON hoặc ảnh lịch; xuất backup và thử xem trước khôi phục | Có bước xem lại dữ kiện thiếu/xung đột; OCR cần xác nhận tên; backup có kiểm tra trước khi ghi |

Day chỉ xử lý ô đang được chỉnh sửa sau khi bật nhận diện. Chỉ focus vào bản nháp cũ không được coi là một lời hẹn vừa gõ. Câu hủy, phủ định hoặc chưa chốt không được tự chuyển thành lịch mới. Với nguồn có cập nhật/hủy, FRI đối chiếu danh tính và revision; thao tác mơ hồ cần xem lại. Riêng nhãn Day không tự sửa lịch cũ bằng câu “đổi lịch”.

Có thể bật chạy nền khi đăng nhập. **Pause** ngừng đọc; **Dừng Day và thoát hoàn toàn** kết thúc Day. Việc đóng cửa sổ lịch giữ Day ở tray là hành vi có chủ đích.

## 3. Tính năng và bằng chứng thực tế

- **Từ lời hẹn tới lịch:** nhận diện Việt/Anh cục bộ, đúng ranh giới câu và thời gian, nhãn nhỏ không giành focus, form sửa/xác nhận, chống trùng và kiểm tra giờ chồng nhau.
- **Từ nguồn tới kế hoạch:** OCR lịch bằng Tesseract, nhập dữ liệu lịch, review nguồn và xử lý create/update/cancel có kiểm tra chứng cứ; giữ Undo cho thay đổi có hỗ trợ.
- **Quản lý mỗi ngày:** lịch, deadline, planner, tìm kiếm, tiến độ, widget và nhắc việc theo nền tảng.
- **Giữ quyền kiểm soát:** lưu trên thiết bị, backup/khôi phục có kiểm tra; không gửi nội dung gõ tới cloud trong chế độ Day cục bộ.

| Đã kiểm chứng cho Day 0.13.2 | Kết quả / bằng chứng |
| --- | --- |
| Zalo Windows 26.11.20 với executable lấy trực tiếp từ installer | **23/23 ca chính + 2 ca demo đạt**, bắt đầu với 0 cửa sổ lịch; gồm Việt/Anh, nhập lặp, bỏ qua/lưu/hủy, nhiều dòng và dữ kiện chưa chốt |
| Tốc độ highlight trong 15 ca có gợi ý | Trung vị **500 ms**, p95 **512 ms**, từ lúc Day quan sát thay đổi cuối tới khi hiện highlight; chưa gồm tối đa 200 ms polling trước quan sát và compositor |
| Parser / theo dõi thao tác sửa | **284 test đạt**, gồm biến thể dấu, Unicode, ngày/giờ, phủ định, câu lặp và thay node |
| Core / storage / updater | **24 test đạt** |
| Installer, giao diện và chạy nền | Kiểm tra khởi động/đóng cửa sổ, lưu/mở lại, chống trùng, light/dark, chữ 100%/200%, reduced motion và OCR fixture |

Xem [biên bản đầy đủ](docs/day-0132-verification.md), [receipt Zalo](docs/verification/day-0132-2026-12-03/zalo-installer.json), [số đo tốc độ](docs/verification/day-0132-2026-12-03/latency.json) và [ma trận câu thử](tests/fixtures/day-zalo-acceptance.json). Ngày kỳ vọng trong ma trận live được ghi theo 03/12/2026; khi chạy ngày khác phải đổi kỳ vọng ngày tương đối.

Các kết quả trên không phải cam kết đúng 100% mọi câu tự do hoặc mọi ứng dụng. Discord/Gmail/Instagram chưa có acceptance trực tiếp; canvas Google Docs/Sheets chưa đạt highlight. Mac cần thử AX/TCC và IME thật; iOS dùng Share extension, không có overlay đọc xuyên app. Lịch web và desktop chưa tự đồng bộ. Không có nghiên cứu người dùng chứng minh mức tiết kiệm thời gian.

## 4. Công nghệ và cấu trúc mã nguồn

| Thư mục | Công nghệ / vai trò |
| --- | --- |
| `desktop/` | Electron 45, Node.js, UI Automation Windows, lưu trữ native, cửa sổ Day, widget, bộ đọc PDF/DOCX và đóng gói |
| `preview/`, `index.html` | JavaScript, HTML/CSS, React 19, esbuild; giao diện và core dùng để build ứng dụng desktop |
| `apple/` | Swift 6, SwiftUI/AppKit, EventKit, Vision, WidgetKit, Share extension; macOS/iOS **0.13.2 build 18** |
| `mobile/` | React Native/Expo, Kotlin, Compose, Room, Glance; Android **0.5.0 alpha**, hiện tạm dừng |
| `extension/` | Tiện ích Chrome/Edge MV3; nhận diện ở site đã được cấp quyền, chuyển sang form FRI |
| `integrations/`, `brand/` | Adapter, palette, font, icon, âm thanh và tài nguyên dùng chung |
| `tests/`, `scripts/`, `docs/` | Kiểm thử, fixture, đóng gói, kiến trúc và bằng chứng |

OCR dùng Tesseract.js và model Anh/Việt có sẵn. Nhận diện lời hẹn dùng parser/rules cục bộ cùng kiểm tra trạng thái và thời gian; không mô tả nó là LLM hiểu mọi hội thoại. OpenAI là adapter tùy chọn chỉ bật khi người dùng cấu hình và đồng ý. Thời tiết, bản đồ, Spotify cũng là tích hợp tùy chọn, không cần cho luồng chấm chính. Xem [Day](docs/day-ai.md), [nhập nguồn](docs/smart-import.md), [quyền riêng tư](docs/privacy.md).

**Mac/iOS:** giao source và [package cho Codex trên máy Mac](apple/Handoff/day-0.13.2/README.md), gồm prompt, lệnh và acceptance. Bắt đầu từ [CODEX-APPLE-REBUILD.md](CODEX-APPLE-REBUILD.md). Cần Mac, full Xcode, XcodeGen, Node.js 22+ và Python 3; target tối thiểu macOS 14 / iOS 17. Gói bàn giao này không cập nhật installer Mac/iOS.
**Android:** [hướng dẫn riêng](mobile/README.md); không coi alpha 0.5.0 là bản có đủ tính năng Day mới.

## 5. Tài sản có sẵn, dữ liệu và quyền sử dụng

FRI kế thừa baseline `880660a01173df44c346d6562c68e22ed83d8915`, có trước đợt triển khai 02/12/2026: lịch/planner, Electron/Swift, Android alpha, widget, brand và test. Đợt này bổ sung xử lý ý định/vòng đời nguồn, bảo vệ lưu trữ, Day gợi ý khi gõ và bằng chứng chạy thật. Không khai báo toàn bộ baseline là được tạo mới trong đợt này.

| Tài sản / dữ liệu | Nguồn và quyền sử dụng |
| --- | --- |
| Mã FRI, logo, icon, minh họa và bản quay UI | Tài sản của chủ dự án trong repository `dakiemdarktharr/FRI`; package `private`/`UNLICENSED`, việc nộp source không tự cấp giấy phép mã nguồn mở cho mã FRI |
| Be Vietnam Pro | SIL Open Font License; giữ [OFL](brand/fonts/be-vietnam-pro/OFL.txt) và [hướng dẫn brand](brand/README.md) |
| Model OCR Anh/Việt | `@tesseract.js-data/eng`, `/vie` 1.0.0, `4.0.0_best_int` từ naptha/tessdata; không huấn luyện riêng, tải theo lockfile |
| Corpus OCR | 48 ảnh tổng hợp: 32 development, 16 held-out; [fixture và manifest](tests/fixtures/momo-ai/README.md); biến dạng mô phỏng không phải ảnh điện thoại thật |
| Ba ảnh công khai bổ sung | Class schedule — lenarc; SRT timetable — Jr8825 (CC BY-SA 3.0); Example Family Timetable — Anh Nguyen BB (CC0 1.0); [nguồn, giấy phép và hash](tests/fixtures/momo-ai/public-source-checks/README.md) |
| Câu và lịch dùng trong test Day | Dữ liệu tổng hợp; không dùng lịch, cookie hay tin nhắn cá nhân làm benchmark |

Website và các video của website không nằm trong ZIP ứng dụng này. Các giấy phép/khai báo kế thừa được giữ trong [bản khai báo tài sản](docs/momo-assets-declaration.md). Chủ dự án chịu trách nhiệm xác nhận quyền sở hữu/quyền dùng và điều kiện dự thi; lịch sử commit không tự chứng minh điều kiện tham dự.

## 6. Thư viện mã nguồn mở

Phiên bản chính xác, dependency gián tiếp nằm trong lockfile từng thành phần. Dùng `npm ci`; giữ [third-party notices](preview/THIRD-PARTY-NOTICES.txt) và [giấy phép desktop](docs/licenses/).

| Thư viện | Giấy phép / vai trò |
| --- | --- |
| React / React DOM 19.3.1; esbuild; Three.js; React Three Fiber; ShaderGradient; camera-controls | MIT; giao diện, đồ họa và build |
| Electron 45.4.1; electron-builder 26.18.0; electron-updater 6.8.11 | MIT; runtime và đóng gói/cập nhật |
| Tesseract.js / WASM core 7.0.0 | Apache-2.0; OCR; model eng/vie theo notice của package |
| ical.js 2.2.1 | MPL-2.0; đọc ICS |
| PDF.js 6.5.438; Mammoth 1.13.0 | Apache-2.0 / BSD-2-Clause; PDF/DOCX |
| electron-liquid-glass; Koffi; Leaflet | MIT / MIT / BSD-2-Clause; tích hợp native/bản đồ |
| Playwright; axe-core | Apache-2.0 / MPL-2.0; kiểm thử |
| fflate; React Native/Expo và thư viện Android | Notice cạnh source vendored và các package tương ứng |

## 7. Công cụ AI đã dùng

OpenAI Codex và các agent hỗ trợ ở những vòng trước được dùng để phân tích, viết/sửa code, tạo fixture, chạy test và soạn tài liệu. Hướng dẫn `agency-agents`, `apple-design`, `Turnitout Humanizer` và `frontend-slides` được dùng theo phạm vi công việc; không dùng proprietary Turnitout engine. Video/slide dự thi được bàn giao riêng.

Trong sản phẩm, Tesseract là OCR local chạy thật; adapter OpenAI là tùy chọn. Không dùng AWS/Kiro tài trợ, cấp phát Colab, huấn luyện model hoặc gọi hosted inference có phí trong đợt này. Đội chịu trách nhiệm kiểm tra code/nội dung có AI hỗ trợ; kết quả sinh ra không thay thế bằng chứng chạy.

## 8. Chạy lại kiểm thử và đóng gói

Sau các bước build ở mục 1:

```sh
npm ci --prefix tests
node --test preview/inline-capture.test.cjs preview/inline-edit.test.cjs preview/inline-message-corpus.test.cjs
node --test desktop/core.test.cjs desktop/storage-durability.test.cjs desktop/updates.test.cjs
node --test desktop/inline-ui.integration.test.cjs
node apple/Tools/rebuild-handoff.cjs check
node apple/Tools/verify-shared-source-bridge.cjs
node apple/Tools/verify-native-sources.cjs
```

Kiểm thử UI dùng profile riêng. Kiểm tra Apple portable đối chiếu source/resources, không thay thế chạy Xcode và thiết bị thật. Cách chạy lại Zalo có trong biên bản Day; không dùng lịch thật để thử.

Để đóng lại từ checkout Git đã commit đầy đủ, cần Python 3.11+:

```sh
python scripts/package-source-submission.py create --output ../fri-app-source-submission
python scripts/package-source-submission.py verify --output ../fri-app-source-submission
python scripts/verify-source-submission.py --delivery ../fri-app-source-submission --extraction ../fri-app-source-clean-check
```

Hai thư mục đích phải chưa tồn tại. Script lấy source app đã commit, loại website và output, kiểm tra CRC/SHA-256 từng tệp, resource link và link README; ngưỡng **100.000.000 byte**. Sau giải nén sạch, verifier cài dependency, build giao diện và app Windows, kiểm tra IPC/lưu mở lại/form bằng executable vừa tạo.

**Nộp Form: chỉ tải lên `FRI-MoMo-2026-source.zip`**, có README ngay ở gốc. Manifest, SHA-256, receipt `source-reproduction.json`, bộ cài và demo nằm cạnh ZIP để đối chiếu, không cần tải vào ô mã nguồn. Chưa nộp Form thay người dùng.
