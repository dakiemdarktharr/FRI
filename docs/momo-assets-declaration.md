# Khai báo tài sản và công cụ — FRI candidate0.11.0

Bản kê này phục vụ việc đội kiểm tra hồ sơ, không xác nhận eligibility thay BTC. Toàn bộ baseline `880660a01173df44c346d6562c68e22ed83d8915` là tài sản đã tồn tại trước goal ngày02/12/2026: lịch FRI, planner, Electron/Swift clients, thiết kế/brand, widget, website, video và test. Candidate kế thừa nền tảng đó rồi thêm typed intent, lifecycle/revision/Undo, persistence/backup/handoff, safeguards OCR và bằng chứng mới. Không mô tả toàn bộ sản phẩm kế thừa như được tạo mới trong vòng này.

Repository đã có remote công khai `github.com/dakiemdarktharr/FRI`. Tác vụ không public/push thêm source, không đổi quyền truy cập và không gửi cho đội khác. Git timestamps chỉ là thông tin lịch sử, không đủ kết luận quyền dự thi hoặc tuân thủ quy định tài sản có sẵn. Trưởng nhóm cần xác nhận lịch sử phát triển, quyền sở hữu/quyền dùng và điều kiện nguồn công khai trước khi nộp; chưa có bằng chứng đăng ký/đóng băng nào được tác vụ này xác nhận.

| Tài sản | Nguồn / quyền sử dụng cần giữ |
|---|---|
| Mã FRI, logo, minh họa/brand và các bản demo cũ | Repository baseline; quyền tác giả theo chủ dự án. `private`/`UNLICENSED` không tự cấp giấy phép mã nguồn mở cho người khác |
| BeVietnamPro | Bundled font, SIL Open Font License; xem `brand/fonts/be-vietnam-pro/OFL.txt` và `brand/README.md` |
| Tesseract.js7 và WASM core | Package pinned trong lockfile; Apache-2.0, các LICENSE được chép vào web OCR assets và desktopresources |
| Dữ liệu Tesseract vie/eng1.0.0 | `@tesseract.js-data/vie`, `/eng`, bản `4.0.0_best_int`; MIT theo package, upstream naptha/tessdata. Không huấn luyện model riêng |
| ical.js2.2.1 | MPL-2.0; source/notice đi kèm. `apple/.../ical-LICENSE.txt` |
| Electron, electron-builder, React, esbuild và các phụ thuộc khác | Lockfile exactversions; giấy phép package và `preview/THIRD-PARTY-NOTICES.txt` |
| Thư viện native glass và bản đồ | MIT/BSD theo `docs/licenses/`; tích hợp có sẵn, không claim tác giả của thư viện |
| Ocean footage/website demo trước nhiệm vụ | Pexels clip5193615 của MaorAttias và các demoFRI đã có; `website/assets/NOTICE.md` có nguồn/chuyển đổi. Không phải video nghiệm thu candidate mới |
| Corpusmomo-ai và nguồn quay video mới | Dữ liệu tổng hợp được tạo trong nhiệm vụ; không dùng lịch/email/cookie riêng tư, không lấy ảnh người dùng. Biến dạng mô phỏng không phải ảnh điện thoại thật |
| Hồ sơ, code và kiểm thử mới | Có hỗ trợ bởi OpenAI Codex và subagents; đội chịu trách nhiệm xem xét. Skill agency-agents/Turnitout/frontend và công cụ authoring được dùng theo phạm vi thực tế; không tuyên bố có proprietary Turnitout engine |

Không dùng tài khoảnAWS/Kiro tài trợ, không cấp phát Colab, không training, không gọi hosted inference có phí. ColabCLI không áp dụng cho các phép kiểm thử cục bộ này và không chạy native trên Windows host. Các integration OpenAI mock chỉ kiểm tra schema/cancel/consent; đường OCR local mới là bằng chứng inference chạy thật.

Các probe model ngoài production chỉ dùng cho đo local và được ghi riêng; không thay model đã đóng gói. SourceZIP phải loại những probe tải về, profile, log chứa credentials và artifacts không cần tái tạo. Manifest cuối liệt kê phạm vi ZIP và SHA-256.

## Nguồn công khai kiểm tra bổ sung

Ảnh Class schedule của lenarc và SRT timetable của Jr8825 giữ giấy phép CC BY-SA 3.0; bảng Example Family Timetable của Anh Nguyen BB dùng CC0 1.0. Ảnh được giữ nguyên byte, chỉ xử lý trong OCR cục bộ. [Bản kê nguồn và giấy phép](../tests/fixtures/momo-ai/public-source-checks/README.md) cùng sources.json ghi URL, hash và ranh giới phép thử. Không gộp ba nguồn này vào kết quả 32/16 đã công bố hoặc coi chúng là human validation.
