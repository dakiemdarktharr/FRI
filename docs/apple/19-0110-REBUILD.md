# Rebuild Apple 0.11.0 build 13 từ bản bàn giao

Ngày 02/12/2026. Target source là **0.11.0 build 13** trong cả `apple/project.yml` và project Xcode đã lưu. Đây là cấu hình cho lần rebuild kế tiếp, chưa phải một binary đã chạy. Receipt native gần nhất vẫn là [0.10.4 build 12](verification/mac-0.10.4-build12.md); không thay receipt đó bằng kết quả trên Windows.

Đọc commit từ `CONTEST-SOURCE.json` của source ZIP hoặc HEAD branch bàn giao. Các thay đổi này chưa được push. Không lấy `origin/main` thay cho source được giao. Khi dùng ZIP trên Mac, giải nén bằng `unzip` để giữ các resource symlink; chạy handoff check trước Xcode. Runner rebuild/archive đọc provenance của ZIP khi không có `.git`, nên không ghi nhầm commit của thư mục Git cha hoặc dừng chỉ vì đây là source ZIP.

## Những thay đổi phải có sau rebuild

| So với build 12 | Source hiện có | Xác minh trên Mac |
| --- | --- | --- |
| Tách create/update/cancel/ignore; không biến hủy/phủ định thành lịch mới | Shared `source-intent`, `SourceInbox`, `SourcePlanner` | `SourceLifecycleTests`; thử ảnh/text mới qua native UI |
| ICS identity/revision, reimport, đổi/hủy, lịch sử, tombstone và Undo | Shared `source-lifecycle`/`source-actions`, Codable trong `CalendarState`, native `FRIImportView` | Swift tests + create → update → cancel → Undo → relaunch |
| JSON-LD giữ reschedule/cancel, EventKit dùng ID và ngày occurrence gốc | `native-source.cjs`, `AssistedSourceRead`, `FRISourceWebsite` | `NativeSourceTests`, `FRISourceImportTests`; synthetic EventKit account |
| Thiếu/equal revision và manual edit cần xem chứng cứ, xác nhận rõ trước Apply | `FRIImportView`, source decision/receipt bridge | Reject chưa xác nhận; confirm → Apply; retry; stale editor không ghi đè |
| Backup schema 2, checksum, legacy warning và từ chối mất trường | `BackupIntegrity`, `CalendarState`, shared `backup.cjs` | `BackupIntegrityTests`; export → profile tổng hợp mới → restore/relaunch |
| Search tách hàng, compact rail giữ target 44 pt | `FRIWorkspaceView`, `FRIWorkflowTests` | Bài Search cũ vẫn giữ assertion; thêm expanded/compact ở cửa sổ thấp, footer/content không chồng nhau |
| Cập nhật tham chiếu web/Windows chống nguồn che Cài đặt | `preview/navigation.css`, `website/verify-layout.cjs` | Native dùng ScrollView riêng; kiểm chứng bằng XCTest, không sao chép CSS vào SwiftUI |

Các tài liệu chi tiết: [shared source/backup](verification/apple-candidate-2026-12-02.md), [JSON-LD/EventKit follow-up](verification/native-source-followup-2026-12-02.md). Phần follow-up đã có trong source bàn giao; không cần quay về branch cũ hoặc cherry-pick lại.

Giữ Day, planner/deadline, Thư ký lịch, source sessions/permissions, âm thanh, 13 palette, widget và dữ liệu hiện có. Android vẫn dừng. Không sửa video hoặc slide.

## Trình tự chạy trên Mac

```sh
node apple/Tools/rebuild-handoff.cjs check
bash apple/Tools/rebuild-on-mac.sh doctor
bash apple/Tools/rebuild-on-mac.sh generate
bash apple/Tools/rebuild-on-mac.sh unit-test
node apple/Tools/verify-shared-source-bridge.cjs
node apple/Tools/verify-native-sources.cjs
node --test apple/Tools/handoff-digest.test.cjs
bash apple/Tools/rebuild-on-mac.sh mac-sidebar-test
bash apple/Tools/rebuild-on-mac.sh mac-test
bash apple/Tools/rebuild-on-mac.sh ios-test <QA-iPhone-Simulator-UDID>
bash apple/Tools/rebuild-on-mac.sh ios-test <QA-iPad-Simulator-UDID>
bash apple/Tools/rebuild-on-mac.sh build
bash apple/Tools/rebuild-on-mac.sh local-app
```

`generate` phải giữ version/build 0.11.0/13. Full Mac/iOS tests và focused Sidebar là các gate riêng. Dùng fixture và quyền opt-in được ghi trong [candidate gates](verification/apple-candidate-2026-12-02.md), không dùng lịch cá nhân. Không đổi test thành skip để tạo kết quả xanh.

Rà clipping ở expanded/compact sidebar, cửa sổ khoảng 1050×600 và cửa sổ hẹp; nhập tên/nguồn dài, tăng cỡ chữ, mở menu, editor, source preview, activity và Settings. Mọi nút Close/Apply/Undo phải còn nhìn thấy hoặc cuộn tới được, hit target không bị lớp khác che. Chụp cả light/dark và iPad landscape. Trên Mac kiểm tra riêng native widget; ảnh Chromium/WebKit không chứng minh SwiftUI.

Ghi commit/dirty status, host/Xcode, số PASS/FAIL/SKIPPED, `.xcresult`, screenshot, hash app/DMG và trạng thái upgrade giữ dữ liệu. Sau build kiểm tra version thực trong cả host app và widget extensions. Signing, notarization, App Group/Keychain, physical device và notification sleep/lock vẫn cần bằng chứng riêng. Không phát hành hoặc thay link tải chỉ vì compile thành công.
