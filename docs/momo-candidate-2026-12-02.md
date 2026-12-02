# FRI 0.11.0 — candidate MoMo, cách chạy và nghiệm thu

Bản này dành cho sinh viên Việt Nam quản lý lịch học, việc nhóm và deadline. Candidate thay thế được chuẩn bị riêng tại `codex/momo-candidate2-20261202`, kế thừa bản sửa `43d1bfe` từ baseline `880660a01173df44c346d6562c68e22ed83d8915`. Candidate cũ `39c74a3` và sáu artifact của nó được giữ nguyên. Bản mới cho phép thử lại Apply sau một thao tác bị từ chối, đồng thời vẫn chặn thao tác nguồn khi bản sửa lịch chưa lưu được; bổ sung đối chiếu revision từ nguồn Apple. Các URL công khai và release 0.10.4 có trước nhiệm vụ được bảo vệ; chưa có quyền deploy hoặc nộp bài. [Ledger bằng chứng](../output/momo-implementation-2026-12-02/README.md) là nguồn trạng thái, không suy luận PASS từ nội dung tài liệu này.

## Chạy lại trên máy mới

Dùng Node.js 24 và npm theo lockfile. Từ thư mục gốc source ZIP:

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

Mở `http://127.0.0.1:4173/app/` bằng profile mới. Đây là địa chỉ cục bộ để kiểm tra source, không phải URL nộp cho giám khảo. Đường OCR không cần tài khoản/API key; web tải model ở lần đầu. Windows: `npm start --prefix desktop`. Build installer: `npm run dist --prefix desktop` (script dùng `--publish never`). Không chạy quy trình installer trên profile hay bản cài đang dùng. Dockerfile chuẩn bị phục vụ toàn bộ `website/public`, gồm `/app/` và model; Docker chưa chạy được trên host Windows của vòng này vì không có Docker CLI.

Không dùng source ZIP hoặc branch này để thay deployment đã nộp sau hạn. Manifest cuối sẽ ghi commit, build, hashes và trạng thái deployment thực; hiện chưa có một URL candidate trực tuyến được xác minh.

## Luồng đầu tiên

Chọn **Thêm nguồn** và đưa ảnh hoặc văn bản của bạn vào. Ảnh được OCR trên thiết bị; tên đọc từ ảnh luôn cần đối chiếu với ảnh gốc rồi xác nhận/sửa vì confidence cao vẫn có thể đọc sai từ. Văn bản/ICS rõ ràng, đủ dữ kiện và không trùng giờ được tự thêm. Ngày thiếu năm, lời “mai” không có thời điểm nguồn, thời lượng tiết học hoặc effort chưa biết được hỏi riêng.

Mốc hạn được lưu không chiếm một khối làm việc. Muốn lập kế hoạch thực hiện trước hạn, chọn loại công việc và cung cấp effort/thời gian chuẩn bị. FRI giữ lịch cố định, không âm thầm dời lịch từ nguồn. Nếu không đủ giờ trống, phần thiếu được giữ để sửa.

Khi đọc lại ICS, chọn đúng **Nguồn lịch** đã dùng lần trước. Tên tệp không đủ phân biệt hai nguồn cùng tên. UID, occurrence và revision trong cùng nguồn được đối chiếu; bản cũ không ghi đè bản mới. Sửa/hủy có preview, chứng cứ và Apply. **Cài đặt → Lịch sử nguồn** có Undo, và chỉ hoàn tác khi bản đang có vẫn phù hợp với receipt. Nguồn tạm thiếu sự kiện không tự hủy lịch.

Web hỗ trợ ảnh PNG/JPEG/WebP, ICS, văn bản, CSV/JSON và HTML có nội dung phù hợp. PDF/Word cần xuất trang thành ảnh hoặc dán văn bản; desktop có đọc text PDF/DOCX và website được chọn. FRI không tự theo dõi thư mục và không tự đồng bộ website nguồn.

## Kiểm thử có thể chạy lại

```powershell
npm test --prefix preview
npm test --prefix desktop
npm test --prefix tests
node website/verify-product.cjs
node website/verify-source-lifecycle.cjs
node website/verify-recovery.cjs
node website/verify-native-source-review.cjs
$env:FRI_BROWSER='webkit'
node website/verify-product.cjs
node website/verify-source-lifecycle.cjs
node website/verify-recovery.cjs
node website/verify-native-source-review.cjs
Remove-Item Env:FRI_BROWSER
node website/verify-ai-quality.cjs --split=development
node --test scripts/check-contest-freeze.test.cjs
```

Playwright browsers phải được cài trong môi trường kiểm thử (`npm exec --prefix tests -- playwright install chromium webkit`). Nêu rõ host khi báo kết quả. Corpus 48 ảnh là dữ liệu tổng hợp mới, tách 32 development / 16 heldout. Lần heldout đầu đã lộ lỗi tên OCR; báo cáo đó được giữ nguyên. Rerun heldout phải có `--repeat-heldout=<reason>` và được gọi là regression trên dữ liệu đã thấy. Không được đổi nhãn để gọi đó là một lần kiểm chứng mù mới.

Các test provider, confidence giả lập và lỗi lưu trữ được ghi là kiểm tra ranh giới/control, không phải đánh giá AI thật. Các report `ai-*` dùng model thực với ảnh thực sự được đưa qua browser. Corpus chính vẫn là ảnh tổng hợp. Ba nguồn công khai có giấy phép được kiểm tra bổ sung, gồm hai ảnh điện thoại và một bảng mẫu tiếng Việt; kết quả ranh giới đó không đại diện độ chính xác trên ảnh điện thoại tiếng Việt. Chưa có người dùng thật hoặc số liệu retention. [Protocol 5 người](research/momo-pilot-protocol.md) đã chuẩn bị; mục tiêu 4/5 không phải kết quả.

## Sao lưu và phục hồi

Xuất backup JSON qua Cài đặt trước khi thay phiên bản, đổi profile hoặc dọn dữ liệu trang. Backup chứa toàn bộ lịch, nháp, chứng cứ, hàng chờ và lịch sử; giữ riêng tư. Schema 2 có kiểm tra SHA-256, không phải mã hóa/chữ ký. Khôi phục luôn có preview; bản bị sửa sai checksum bị từ chối. Undo khôi phục bị chặn nếu đã có thay đổi mới để tránh ghi đè công việc ở tab khác.

Nếu báo chưa lưu, giữ cửa sổ mở, **Xuất bản đang sửa** trước. Sau đó mở bản đã lưu để đối chiếu hoặc thử lưu lại. Hai tab sửa cùng trường không được âm thầm ghi đè. Biểu mẫu đã mở từ bản cũ cũng bị chặn nếu lịch được sửa/xóa ở tab khác.

Nếu không load/giải mã được, dừng ghi. Không reset lịch rỗng, xóa database hay dùng localStorage mirror thay dữ liệu chính. Native: sao chép tệp chính, `.previous`, `.pending` và giữ keychain/profile gốc trước khi phục hồi. Không gửi khóa, cookie, ảnh hoặc toàn bộ lịch vào ticket hỗ trợ. Có thể xuất chẩn đoán không chứa nội dung lịch. [Runbook kỹ thuật](../output/momo-implementation-2026-12-02/storage-runbook.md) và [privacy](privacy.md) mô tả ranh giới cụ thể.

Xuất ICS rồi nhập vào ứng dụng lịch đang dùng để chuyển nhắc việc khi đóng FRI. Tệp có UID ổn định và VALARM trước 10 phút; đây là snapshot thủ công, không phải đồng bộ 2 chiều. Kiểm tra quyền nhắc việc trên thiết bị nhận. Parse ICS đúng không chứng minh hệ điều hành đã phát thông báo.

## Release, rollback và đóng băng

1. Chạy các check theo ledger, lưu code/artifact hashes và phân biệt mock/live/historical.
2. Tạo local source ZIP, web bundle và installer; kiểm tra từ đúng artifact. Không đóng gói `.env`, key, profile, cookie hay dữ liệu người dùng.
3. Chỉ sau khi candidate có thể xem xét, xin quyền tạo một preview deployment riêng. Không đổi `getfri.vercel.app` hay release 0.10.4. Kiểm tra URL mới bằng browser sạch, model/ảnh mới và tải lại các file hồ sơ.
4. Khi người dùng duyệt bản nộp, ghi immutable commit/deployment/files vào manifest. Không dùng branch phát triển để tự cập nhật URL nộp.
5. Sau hạn, tiếp tục sản phẩm ở branch, version và deployment khác. `scripts/check-contest-freeze.cjs` bảo vệ target đã khai báo và workflow không `--clobber` release asset. Guard này không ngăn được thao tác thủ công ngoài pipeline; chủ deployment vẫn phải khóa/cố định target.
6. Rollback chỉ code/deployment ở stream phát triển đã được phép. Không rollback bằng cách xóa dữ liệu hoặc dùng bản cũ không hiểu schema. Bản nộp đã đóng băng không được thay nội dung để che lỗi; lưu sự cố và báo đúng phạm vi.

[Đề thi](https://techday.momo.vn/topic.html), [FAQ live](https://techday.momo.vn/index.html) và [thể lệ](https://techday.momo.vn/assets/docs/the-le-cuoc-thi.pdf) được đọc lại ngày 02/12/2026: hạn 03/12 lúc 23:59:59 GMT+7; duy trì truy cập tới hết 11/12; không đổi source/slide/URL đã nộp sau hạn. Live có 11 hồ sơ giám khảo, PDF ghi 7; không suy ra trọng số. Raw snapshot/hash nằm ở `output/momo-implementation-2026-12-02/official/`. Chính sách cục bộ không tự xác nhận quyền tham gia, quyền tài sản hoặc tình trạng đã nộp của đội.

## Readiness riêng

Web và Windows là scope candidate chính, kết quả cuối theo ledger/manifest. macOS/iOS có sửa Search, bridge lifecycle/backup và test mới, nhưng Windows không thể chạy Xcode/XCTest, signing, notarization hoặc thiết bị thật. [Apple gate](apple/verification/apple-candidate-2026-12-02.md) ghi rõ phần đã kiểm tra qua JavaScript và phần chưa chạy native. Android giữ nguyên trạng thái tạm dừng. Commercial readiness, đồng bộ tài khoản, SLA, thanh toán và retention chưa được chứng minh và không nằm trong claim candidate.
