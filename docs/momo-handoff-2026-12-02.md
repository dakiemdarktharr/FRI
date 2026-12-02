# FRI 0.11.0 — bàn giao code và ZIP

Yêu cầu cập nhật ngày 02/12/2026: hoàn tất phần cục bộ, rà clipping app/web trước commit cuối, cập nhật source cho lần rebuild Mac, đóng gói và bàn giao; giữ nguyên video và slide. Bản bàn giao kế thừa candidate `8a97d3907349016cfd7dc33be5cb798ea593d9c4`, sửa layout bị che/tràn và rebuild runtime. Media không được dựng lại.

## Mở bộ bàn giao

Giải nén ZIP bàn giao và đọc `README-HANDOFF.md`. Thư mục có source ZIP, web ZIP, installer Windows, bản sao nguyên byte của guide/slide/video đã có, manifest, checksums và bằng chứng kiểm tra cuối. Source ZIP chứa cả các receipt cuối của candidate; chúng giữ nguyên commit, thời gian và phạm vi lịch sử. Manifest ngoài cùng gắn source mới với các artifact runtime đã kiểm tra. Source ZIP không chứa `.git`, dependencies, profile, credential hoặc các binary release lịch sử không cần để build.

Video và slide không được chỉnh sửa, render lại hoặc đổi nội dung. Các video website có sẵn vẫn được giữ trong source vì website cần chúng khi build. Bản sao media trong bộ bàn giao được đối chiếu SHA-256 với candidate gốc. Không có deploy, push, nộp bài hoặc liên hệ bên ngoài trong bước đóng gói này.

## Chạy từ source ZIP

Dùng Node.js 24, npm và Python 3. Từ thư mục đã giải nén source:

```powershell
npm ci --prefix preview
npm ci --prefix website
npm ci --prefix tests
npm ci --prefix desktop
node desktop/node_modules/electron/install.js
node preview/build.mjs
node website/build.mjs
node scripts/serve-candidate.cjs
```

Mở `http://127.0.0.1:4173/app/`. Đây là địa chỉ cục bộ. Để chạy Windows desktop, dùng `npm start --prefix desktop`. Muốn tạo installer mới, dùng `npm run dist --prefix desktop`; cấu hình dùng `--publish never`. Không thử upgrade trên profile đang sử dụng.

`CONTEST-SOURCE.json` ghi `sourceCommit` của gói và `artifactSourceCommit` của web đã kiểm tra. Sau lượt rà clipping, web và installer được rebuild từ commit mới; video/slide vẫn là bản sao nguyên byte của candidate trước. Đặt `VERCEL_GIT_COMMIT_SHA` thành `artifactSourceCommit` trước `node website/build.mjs` để khớp metadata. Receipt tái tạo ghi riêng SHA thô và so sánh LF/CRLF, không gọi là EXE tái tạo bit-for-bit.

Source Apple đã cập nhật từ mốc native 0.10.4 build 12 và nhắm 0.11.0 build 13. Đọc `CODEX-APPLE-REBUILD.md` và [hướng dẫn rebuild 0.11.0](apple/19-0110-REBUILD.md); Windows không chạy được XCTest/SwiftUI.

## Kiểm tra ứng dụng

```powershell
node --test --test-concurrency=1 preview/source-safety.test.cjs preview/source-lifecycle.test.cjs preview/source-actions.test.cjs preview/backup.test.cjs preview/browser-store.test.cjs
node website/verify-product.cjs
node website/verify-source-lifecycle.cjs
node website/verify-recovery.cjs
node website/verify-native-source-review.cjs
node website/verify-layout.cjs
```

Đổi `FRI_BROWSER` thành `webkit` để chạy lại các kiểm tra browser trên WebKit. Nếu máy chưa có browser binary, dùng `npm exec --prefix tests -- playwright install chromium webkit`. Các phép kiểm tra tạo profile và dữ liệu tổng hợp, không cần key cloud. Bộ 132 kiểm tra desktop và 9 kiểm tra trên app đã cài trong evidence thuộc candidate cũ. Lượt kiểm tra mới chỉ được xác nhận bởi receipt trong `verification/`; không cộng với lịch sử thành một suite mới.

Rà layout dùng tên nguồn dài, cửa sổ thấp, chữ lớn, sidebar, day/week/month/year, editor, Settings, intake, search, activity và website/pricing. Bốn sửa đổi nằm trong `preview/navigation.css`: nguồn không co đè footer, khung app theo chiều cao viewport, file input không gây tràn ngang WebKit, hàng form chuyển một cột dưới 401 px để hiện đủ ngày và nút chọn ngày. Test kiểm tra kích thước và khả năng bấm sau khi cuộn; screenshot được rà trực quan. Đặt `FRI_LAYOUT_NATIVE=1` để thêm Windows desktop, `FRI_BROWSER=none` để chỉ chạy native. Đây không phải bằng chứng SwiftUI hay Safari trên thiết bị Apple.

## Tạo và xác minh bộ ZIP

Từ checkout Git sạch chứa script này, cung cấp đường dẫn candidate đã kiểm tra và một thư mục đích chưa tồn tại:

```powershell
python scripts/package-handoff.py prepare --candidate D:/FRI-worktrees/momo-candidate2-20261202 --output D:/FRI/output/fri-handoff-2026-12-02
```

Script xác minh sáu artifact cùng các receipt trước khi đọc và chỉ lấy code từ HEAD đã commit. Nếu runtime đã thay đổi, thêm `--runtime <thư-mục-build>` chứa web ZIP/EXE mới và `runtime-build.json` ghi commit, kích thước, SHA cùng kết quả build/kiểm tra thật. Script từ chối receipt khác HEAD hoặc hash sai; guide/slide/video vẫn lấy nguyên byte từ candidate gốc. Đích đã có sẵn bị từ chối để không ghi đè bản bàn giao. Dùng verifier dưới đây với thư mục giải nén mới; nó cài dependency, build, chạy test và tự ghi receipt thật trước khi seal:

```powershell
python scripts/verify-handoff-source.py --delivery D:/FRI/output/fri-handoff-2026-12-02 --extraction D:/FRI-work/fri-source-reproduction-new
python scripts/package-handoff.py seal --output D:/FRI/output/fri-handoff-2026-12-02
python scripts/package-handoff.py verify --output D:/FRI/output/fri-handoff-2026-12-02
```

`seal` yêu cầu receipt tái tạo PASS, kiểm tra lại artifact và các tệp candidate được bảo vệ, rồi đọc lại CRC và SHA của từng entry trong ZIP bàn giao. `verify` kiểm tra lại gói đã tạo, không cần cài ứng dụng. Scan credential chỉ bao gồm tên file và một số mẫu nhận diện; đây không phải full security audit.

## Phạm vi nghiệm thu

- Web/Windows: code, OCR thật, typed intent, lifecycle/revision, preview/Undo, persistence/backup và installer/upgrade có bằng chứng candidate; xem ledger và receipts.
- OCR vẫn có thể sai tên. Lần held-out đầu FAIL được giữ; xác nhận tên ảnh kiểm soát lỗi trước khi lưu, không chứng minh model chính xác hơn.
- macOS/iOS: portable/source checks đã có; Swift/Xcode/EventKit, signing/notarization và thiết bị thật còn cần môi trường phù hợp.
- Chưa có human validation, time saved hoặc D7; protocol/consent/tasks đã chuẩn bị. Nhắc việc OS khi sleep/lock/đóng app chưa có bằng chứng đầy đủ.
- Chưa có URL candidate được phép deploy, chưa nộp bài và chưa chứng nhận production ready. Các gate này được bàn giao rõ, không chuyển thành PASS vì ZIP đã hoàn tất.

[Cách dùng và phục hồi](momo-candidate-2026-12-02.md) · [Tài sản, model, thư viện và công cụ AI](momo-assets-declaration.md) · [Ledger candidate](../output/momo-implementation-2026-12-02/README.md).
