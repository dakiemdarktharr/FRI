# Tài liệu FRI hiện hành

Để chạy và chấm sản phẩm, bắt đầu từ [README ở gốc](../README.md). Nhánh làm việc chính là `main`. Chỉ nộp source ZIP ứng dụng; website được deploy riêng.

| Cần tìm | Tài liệu |
| --- | --- |
| Day 0.13.2, Zalo thật, tốc độ và giới hạn | [Biên bản hiện tại](day-0132-verification.md), [receipt](verification/day-0132-2026-12-03/tests.json) |
| Thiết kế nhãn nhỏ | [Hợp đồng UI](day-0131-design.md), [thiết kế và tương tác](inline-capture-design.md) |
| Rebuild trên Mac | [Package cho Codex](../apple/Handoff/day-0.13.2/README.md), [thay đổi build 18](apple/23-DAY-REPEAT-SPEED-REBUILD.md) |
| Desktop và stack | [Desktop hiện tại](desktop.md), [công nghệ](technology.md), [dependency build](build-dependencies.md) |
| Nguồn lịch và dữ liệu | [Nhập nguồn](smart-import.md), [tự động hóa nguồn](source-automation-010.md), [quyền riêng tư](privacy.md) |
| Tài sản dự thi | [Khai báo nguồn/tài sản](momo-assets-declaration.md), [hồ sơ MoMo](momo-tech-contest-2026.md) |
| Tùy chọn và nền tảng | [Day AI](day-ai.md), [updater](updater.md), [Android alpha](../mobile/README.md), [extension](../extension/README.md) |

30 tài liệu cũ và công cụ đóng gói 0.11 được bỏ khỏi cây hiện hành. Các bundle HTML sinh ra và installer lịch sử không còn được track; build tái tạo HTML, release/tag giữ các bản cũ. Lịch sử đầy đủ vẫn ở [mốc trước khi dọn](https://github.com/dakiemdarktharr/FRI/tree/archive/pre-main-cleanup-20261203); [bản kê](repository-cleanup-2026-12-03.json) ghi từng file và SHA nhánh cũ.

Giữ các hợp đồng Apple, fixture/license và receipt đang được hướng dẫn rebuild tham chiếu. Chúng cần để port đúng tính năng và phân biệt bằng chứng build với nghiệm thu máy thật; không phải tài liệu nên xóa chỉ vì có số phiên bản cũ.
