# FRI — trợ lý AI quản lý thời gian

Mã nguồn FRI cho MoMo Tech Contest 2026, phiên bản **0.13.2 — Day nhận diện lời hẹn đang gõ**, ngày 03/12/2026. FRI giúp người học chuyển lịch học, lời hẹn và deadline thành kế hoạch có thể kiểm tra, sửa và hoàn tác. Lịch được lưu trên thiết bị; nhận diện Việt/English chạy cục bộ. Day gợi ý câu đang sửa trong ô được hỗ trợ, người dùng xác nhận trước khi lưu. Các ZIP 0.11/0.12 đã đóng băng được giữ nguyên; bản này phát triển trên nhánh riêng.

**Chạy bản web theo mục 1 để nghiệm thu nhanh. Không cần tài khoản hoặc API key.** ZIP này là gói mã nguồn; commit chính xác nằm trong `CONTEST-SOURCE.json` ở cùng cấp README. Thư viện được cài lại từ các lockfile. Video demo dự thi, slide thuyết trình, bộ cài và dữ liệu cá nhân không nằm trong gói. Video tại `website/assets/` là tài nguyên website và được giữ để build đầy đủ.

## 1. Cách chạy bản web

Cần **Node.js 24 LTS kèm npm**, trình duyệt hiện đại và Internet cho lần cài thư viện. Giải nén ZIP vào thư mục riêng, mở terminal tại thư mục chứa README này, rồi chạy lần lượt trên Windows PowerShell hoặc terminal macOS/Linux:

```sh
npm ci --prefix preview
npm ci --prefix website
node preview/build.mjs
node website/build.mjs
node scripts/serve-candidate.cjs
```

Mở **http://127.0.0.1:4173/app/** để dùng lịch hoặc **http://127.0.0.1:4173/** để xem website. Giữ terminal đang chạy; nhấn `Ctrl+C` để dừng. Nếu cổng 4173 đang dùng, đặt biến môi trường `FRI_LOCAL_PORT` thành cổng khác trước lệnh cuối. Không mở app trực tiếp bằng `file://`.

`website/public/` là kết quả build, gồm HTML, JS, WASM và dữ liệu OCR phục vụ từ máy này. Không cần dịch vụ AI trả phí cho luồng chính. Thời tiết, bản đồ, Spotify và OpenAI là các tích hợp tùy chọn cần mạng/thiết lập riêng; các lệnh trên không tự bật chúng.

### Luồng thử khoảng 5 phút

1. Chọn **New → Schedule**, nhập tên và giờ của một lịch trong tương lai rồi xác nhận. Kiểm tra lịch ở ngày tương ứng, hoàn thành một việc và xem tiến độ ngày.
2. Vào **Sources**, nhập văn bản rõ ngày/giờ hoặc ICS/CSV/JSON. Sự kiện mới đủ thông tin có thể được thêm tự động; dữ liệu thiếu, trùng hoặc xung đột cần xem lại. Dùng dữ liệu tự tạo, không cần lịch cá nhân.
3. Nhập ảnh lịch. OCR chạy cục bộ; xem kết quả và **xác nhận từng tên sự kiện** trước khi thêm. Có [fixture OCR](tests/fixtures/momo-ai/README.md) để thử. Ngày cũ không được tự thêm thành lịch mới.
4. Thử bản cập nhật/hủy từ cùng nguồn: xem thay đổi trước khi áp dụng và dùng **Undo**. Khi chưa xác định được lịch đích, FRI giữ lại để kiểm tra.
5. Xuất backup, thử khôi phục qua luồng xem trước, rồi tải lại trang để kiểm tra lịch đã lưu. Dùng profile thử nghiệm; không xóa dữ liệu trình duyệt thật để thử.

Web PDF/Word cần xuất thành ảnh trang hoặc dán văn bản. Desktop có bộ đọc PDF chứa văn bản và DOCX. Xem [nhập nguồn](docs/smart-import.md) và [quyền riêng tư](docs/privacy.md).

### Day · Nhãn nhỏ

Biên bản chạy thật và giới hạn theo ứng dụng: [Day 0.13.2 — Zalo thật](docs/day-0132-verification.md). Mục tiêu là ô chat/email nói chung; chưa có bằng chứng hỗ trợ mọi dịch vụ và iOS không cho overlay nền xuyên app.

- Web: **Sửa → Công cụ lập kế hoạch → Day · Nhận lịch từ văn bản** để dán và kiểm tra câu. [Tiện ích Chrome/Edge](extension/README.md) nhận diện câu đang gõ trong input/textarea/contenteditable sau khi cấp quyền site một lần; riêng website FRI không đọc các ứng dụng khác. Lịch web và desktop chưa tự đồng bộ.
- Windows: **Sửa → Công cụ lập kế hoạch → Day bên ngoài Fri… → Bật nhận diện tự động**. UI Automation đọc ô đang gõ, không cần chọn lại hoặc bôi đen. Close lịch giải phóng renderer sau lưu, giữ Day ở tray. Pause ngừng đọc; “Dừng Day và thoát hoàn toàn” kết thúc phiên. Một lần bật có tùy chọn chạy nền khi đăng nhập. Chỉ xác nhận mới lưu; có thể bỏ qua ứng dụng. Thiếu geometry thì không highlight. OCR chỉ dùng trong chế độ riêng “Văn bản hiển thị”.
- macOS/iOS: xem [rebuild 0.13.2](docs/apple/23-DAY-REPEAT-SPEED-REBUILD.md). Mac dùng Trợ năng cho ô đang gõ; iOS dùng Share extension, không có overlay xuyên ứng dụng. Bằng chứng build và bằng chứng chạy UI được báo riêng.
- Thiết kế được người dùng chọn: [Nhãn nhỏ theo Apple Design](docs/inline-capture-design.md). Không tự sửa lịch cũ khi câu nói “đổi lịch”; phải xác nhận tạo một lịch mới. Các khung giờ chồng nhau và lịch trùng được kiểm tra khi ghi vào kho.

## 2. Chạy và build Windows desktop

Cần Windows x64, Node.js 24 và Internet để tải Electron/phụ thuộc. Tại thư mục gốc:

```sh
npm ci --prefix preview
npm ci --prefix desktop
node desktop/node_modules/electron/install.js
npm start --prefix desktop
```

Lệnh start chuẩn bị giao diện rồi mở Electron. Tạo bộ cài cục bộ bằng:

```sh
npm run dist --prefix desktop
```

Kết quả ở `dist/`; script dùng `--publish never`. Build development chưa có chứng thư ký Windows. Widget, kết nối nguồn được cấp quyền và các tích hợp native cần thử trên hệ điều hành tương ứng.

## 3. Mã nguồn Apple và Android

**Apple:** source Swift hiện nhắm **0.13.2 build 18**, gồm macOS/iOS, WidgetKit và Share extension. Cần macOS, full Xcode cùng simulator runtime, XcodeGen, Node.js 22+ và Python 3. Swift package khai báo Swift 6, macOS 14 / iOS 17 trở lên. Bắt đầu bằng:

```sh
node apple/Tools/rebuild-handoff.cjs check
bash apple/Tools/rebuild-on-mac.sh doctor
```

Làm tiếp theo [kit rebuild Apple](CODEX-APPLE-REBUILD.md) và [Day 0.13.2 build 18](docs/apple/23-DAY-REPEAT-SPEED-REBUILD.md). CI tạo Mac universal ad-hoc và iOS Simulator có Share extension; xem trạng thái kiểm chứng trong [nghiên cứu Day](docs/day-typing-research.md). App Group, Keychain, signing/notarization và kiểm thử trên thiết bị thật cần cấu hình của chủ dự án. [Receipt 0.10.4 build 12](docs/apple/verification/mac-0.10.4-build12.md) được giữ làm lịch sử. Không cần DMG để kiểm tra tính đầy đủ của ZIP mã nguồn này.

**Android:** giữ toàn bộ [source và hướng dẫn](mobile/README.md) ở mốc **0.5.0 alpha**, hiện tạm dừng phát triển. Không coi Android là bản có đủ tính năng 0.11.0. Cấu hình SDK và kiểm thử nằm trong `mobile/`.

## 4. Công nghệ và cấu trúc mã nguồn

| Thành phần | Công nghệ / vai trò |
| --- | --- |
| `preview/` | JavaScript, HTML/CSS, React 19, esbuild; lịch, planner, chuẩn hóa nguồn, review/Undo, backup và lưu trữ trình duyệt |
| `website/` | Website tĩnh và app web; Tesseract.js 7 + WASM, model OCR Anh/Việt phục vụ cục bộ |
| `desktop/` | Electron 45, Node.js, electron-builder; lưu trữ, cửa sổ nguồn, đọc tài liệu và widget native |
| `apple/` | Swift 6, SwiftUI/AppKit, EventKit, Vision, WidgetKit; FRICore/FRIDesign và test native |
| `mobile/` | React Native/Expo, Kotlin, Compose, Room và Glance; Android alpha |
| `integrations/`, `brand/` | Tích hợp dịch vụ, palette, font, icon, âm thanh và thiết kế dùng chung |
| `tests/` | Playwright, axe-core, fixture tổng hợp và dữ liệu OCR có nguồn/giấy phép |
| `scripts/`, `docs/` | Công cụ chạy/build/đóng gói, kiến trúc, kiểm thử và receipt native đã commit |

Không có backend hoặc tài khoản đăng nhập bắt buộc cho lịch/OCR cục bộ. Day tạo gợi ý từ lịch hiện có; adapter OpenAI ở desktop chỉ bật sau khi người dùng cấu hình và đồng ý. Xem [Day và thiết lập tùy chọn](docs/day-ai.md). Mock adapter kiểm chứng luồng dữ liệu/quyền, không chứng minh chất lượng model cloud.

## 5. Tài sản có sẵn, dữ liệu và quyền sử dụng

FRI kế thừa baseline **`880660a01173df44c346d6562c68e22ed83d8915`**, có trước đợt triển khai ngày 02/12/2026: lịch/planner, clients Electron/Swift, Android alpha, widget, website, brand, media và test. Đợt này bổ sung typed intent, xử lý cập nhật/hủy/revision/Undo, bảo vệ lưu trữ/backup, xác nhận OCR, kiểm tra clipping và bằng chứng chạy. Không khai báo toàn bộ sản phẩm kế thừa là được tạo mới trong đợt này.

| Tài sản / dữ liệu | Nguồn, phạm vi và cơ sở sử dụng |
| --- | --- |
| Mã FRI, logo, icon, minh họa, bản quay UI | Tài sản của chủ dự án trong repository `dakiemdarktharr/FRI`. Package ghi `private`/`UNLICENSED`; nộp source không tự cấp giấy phép mã nguồn mở cho mã gốc FRI |
| Be Vietnam Pro | SIL Open Font License; giữ [OFL](brand/fonts/be-vietnam-pro/OFL.txt) và [thông tin font/brand](brand/README.md) |
| Video biển của website | “Waves Breaking at the Beach Shore”, Maor Attias, Pexels 5193615; [nguồn, giấy phép, biến đổi](website/assets/NOTICE.md). Không coi là video quay mới của đội |
| Video website ghi UI FRI | Tài nguyên có sẵn; walkthrough dùng lịch tổng hợp, không quay màn hình/cửa sổ cá nhân. Không phải bằng chứng nghiệm thu candidate mới |
| Model OCR | `@tesseract.js-data/eng` và `/vie` 1.0.0, bộ `4.0.0_best_int` từ naptha/tessdata; không huấn luyện riêng. Model/giấy phép được cài khi build |
| Corpus OCR chính | 48 ảnh tổng hợp (32 development, 16 held-out), không dùng lịch/email/cookie riêng tư. Biến dạng mô phỏng không phải ảnh điện thoại thật; [fixture và manifest](tests/fixtures/momo-ai/README.md) |
| Ba ảnh công khai bổ sung | Class schedule — lenarc; SRT timetable — Jr8825 (CC BY-SA 3.0); Example Family Timetable — Anh Nguyen BB (CC0 1.0). Giữ nguyên ảnh, URL, tác giả, hash, giấy phép tại [bản kê nguồn](tests/fixtures/momo-ai/public-source-checks/README.md) |

Không đưa dữ liệu người dùng, cookie, khóa API, profile trình duyệt hoặc tài liệu doanh nghiệp riêng tư vào ZIP. Ba ảnh công khai được tách khỏi corpus 32/16. Chưa có nghiên cứu người dùng thật chứng minh tiết kiệm thời gian hoặc hiệu quả học tập.

Repository đã có nguồn công khai trước lần đóng gói này. Lịch sử commit không tự chứng minh điều kiện tham dự; chủ dự án chịu trách nhiệm xác nhận quyền sở hữu/quyền dùng và điều kiện tài sản có sẵn theo thể lệ. [Bản khai báo chi tiết](docs/momo-assets-declaration.md) ghi rõ phạm vi kế thừa.

## 6. Thư viện mã nguồn mở

Phiên bản chính xác và phụ thuộc gián tiếp nằm trong `package-lock.json` của từng thành phần. Dùng `npm ci` để tái tạo. Giữ giấy phép khi phân phối; xem [third-party notices](preview/THIRD-PARTY-NOTICES.txt) và [giấy phép desktop](docs/licenses/).

| Thư viện chính | Phiên bản | Giấy phép / vai trò |
| --- | --- | --- |
| React / React DOM | 19.3.1 | MIT; UI |
| Three.js / React Three Fiber / ShaderGradient / camera-controls / esbuild | Theo lockfile `preview/` | MIT; đồ họa/build; attribution trong notices |
| ical.js | 2.2.1 | MPL-2.0; lịch ICS |
| Tesseract.js / WASM core | 7.0.0 | Apache-2.0; OCR |
| Tesseract data eng/vie | 1.0.0 | MIT theo package; giữ upstream attribution |
| Electron / electron-builder / electron-updater | 45.4.1 / 26.18.0 / 6.8.11 | MIT; runtime/đóng gói/cập nhật |
| electron-liquid-glass / Koffi / Leaflet | 0.3.0 / 3.3.8 / 1.9.4 | MIT / MIT / BSD-2-Clause |
| PDF.js / Mammoth | 6.5.438 / 1.13.0 | Apache-2.0 / BSD-2-Clause; đọc tài liệu |
| Playwright / axe-core | Theo lockfile `tests/` | Apache-2.0 / MPL-2.0; kiểm thử |
| fflate | Vendored trong Apple resources | MIT; LICENSE cạnh mã |
| React Native/Expo và thư viện Android | Theo lockfile/cấu hình `mobile/` | Source alpha có sẵn; README và notice của từng package |

## 7. Công cụ AI đã dùng

**OpenAI Codex và các agent hỗ trợ ở các vòng triển khai trước** được dùng để đọc repository, phân tích lỗi, viết/sửa code, tạo fixture, chạy test và soạn tài liệu. Workflow `agency-agents`, hướng dẫn biên tập `Turnitout Humanizer` và `frontend-slides` hỗ trợ theo phạm vi tương ứng. Không sử dụng hoặc tuyên bố có proprietary Turnitout engine. Slide/video dự thi được xử lý riêng, không nằm trong ZIP này.

Trong sản phẩm, Tesseract là đường AI/OCR local có chạy thật; OpenAI là tích hợp tùy chọn. Đợt triển khai này không dùng tài khoản AWS/Kiro tài trợ, không cấp phát Colab, không huấn luyện model và không gọi hosted inference có phí. Đội chịu trách nhiệm kiểm tra code/nội dung có AI hỗ trợ, không dùng kết quả AI thay bằng chứng kiểm thử.

## 8. Kiểm thử và phạm vi đã xác minh

Sau khi build web ở mục 1:

```sh
npm ci --prefix tests
npm exec --prefix tests -- playwright install chromium webkit
node --test --test-concurrency=1 preview/source-safety.test.cjs preview/source-lifecycle.test.cjs preview/source-actions.test.cjs preview/backup.test.cjs preview/browser-store.test.cjs
node apple/Tools/rebuild-handoff.cjs check
node apple/Tools/verify-shared-source-bridge.cjs
node apple/Tools/verify-native-sources.cjs
node website/verify-product.cjs
node website/verify-source-lifecycle.cjs
node website/verify-recovery.cjs
node website/verify-native-source-review.cjs
```

Test trình duyệt dùng profile/nguồn tổng hợp riêng, ghi kết quả vào `output/` hoặc `test-results/`. Mặc định chạy Chromium; đặt biến môi trường `FRI_BROWSER=webkit` theo cú pháp shell rồi chạy lại bốn lệnh cuối để thử WebKit. Kiểm tra Apple portable đối chiếu source/resources và hợp đồng, không chạy Xcode.

Runtime kế thừa commit `6824b006a779ea000b0fe7405218bfa6632396fb`, nơi đã sửa clipping sidebar, viewport thấp, file input và form hẹp. Các receipt bàn giao trước ghi 635 kiểm tra layout, 82 kiểm tra safety/lifecycle/storage và 9 kiểm tra Windows đã cài. ZIP hiện tại được kiểm tra lại sau giải nén; receipt `source-reproduction.json` và SHA-256 nằm cạnh ZIP ở thư mục bàn giao, không cần tải vào ô mã nguồn. Output lịch sử không được sao chép vào source ZIP.

Kiểm thử Day 0.13: `node --test preview/inline-capture.test.cjs preview/inline-edit.test.cjs tests/inline-capture.test.cjs tests/inline-extension.test.cjs`; Windows: `node --test desktop/inline-lifecycle.integration.test.cjs` và `node --test desktop/inline-typing.integration.test.cjs`. Phép thử typing cần cửa sổ thử ở foreground, dùng kho riêng và đăng ký startup với tên riêng rồi dọn entry đó.

Giới hạn: OCR có thể mất dấu/tên; ngày tương đối thiếu timestamp cần chọn ngày cụ thể. Docs/Sheets thực ở cấu hình đã thử chưa có highlight; không tuyên bố hỗ trợ mọi app. TCC macOS, Share trên iPhone/iPad và ký/notarization cần bằng chứng riêng. Theo dõi [nghiên cứu và phạm vi 0.13](docs/day-typing-research.md), [hướng dẫn Apple 0.13](docs/apple/23-DAY-REPEAT-SPEED-REBUILD.md); [biên bản Day 0.12](docs/inline-capture-verification.md) là lịch sử. Xem [phạm vi candidate](docs/momo-candidate-2026-12-02.md). Link `output/` trong tài liệu lịch sử chỉ kết quả các vòng trước, không phải file bị thiếu để build.

## 9. Đóng lại đúng một ZIP mã nguồn

[Yêu cầu README của cuộc thi](https://techday.momo.vn/topic.html): cách chạy, công nghệ, tài sản có sẵn, thư viện mã nguồn mở và công cụ AI đã dùng. Ô mã nguồn theo giới hạn được cung cấp cho đợt bàn giao này nhận **01 ZIP, tối đa 100 MB**. Script áp ngưỡng chặt **100.000.000 byte**.

Với checkout Git, commit đầy đủ rồi chạy (cần Python 3.11+):

```sh
python scripts/package-source-submission.py create --output ../fri-source-submission
python scripts/package-source-submission.py verify --output ../fri-source-submission
python scripts/verify-source-submission.py --delivery ../fri-source-submission --extraction ../fri-source-clean-check
```

Hai thư mục đích phải chưa tồn tại. Công cụ lấy tất cả file đã commit, loại riêng `artifacts/` và `output/` (bộ cài/kết quả sinh ra), từ chối secret/profile/dependency cài sẵn, kiểm tra CRC/SHA-256, resource symlink và link README. Nó giữ source, lockfile, fixture, giấy phép, media cần để build; không render/sửa video hay slide. ZIP có README ngay ở gốc và `CONTEST-SOURCE.json` để xác định commit khi không còn `.git`.

**Tải trực tiếp duy nhất `FRI-MoMo-2026-source.zip` vào mục Mã nguồn của Form.** Không nén thêm thư mục bàn giao bên ngoài. Tạo ZIP/kiểm thử không đồng nghĩa đã gửi Form, deploy hoặc phát hành sản phẩm.
