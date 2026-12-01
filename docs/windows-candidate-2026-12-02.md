# Windows candidate — 02/12/2026

Worktree: `D:/FRI-worktrees/momo-trust-20261202`, branch `codex/momo-trust-20261202`, baseline `880660a01173df44c346d6562c68e22ed83d8915`. Phiên bản candidate là **0.11.0**, chưa publish. Trạng thái dưới đây là bằng chứng triển khai mới, chưa phải phát hành. Bản gốc `D:/FRI` và installer 0.10.4 hiện có không bị thay thế.

## Cổng kiểm tra

| Cổng | Trạng thái | Bằng chứng / giới hạn |
| --- | --- | --- |
| Encrypted store, gộp thay đổi, khôi phục | PASS trong phạm vi đã chạy | `../output/momo-implementation-2026-12-02/storage-verification.json`: 33 ca core + 12 ca browser; mã hóa AES-GCM bằng key tổng hợp trong unit tests; không thay cho kiểm tra keychain OS |
| Native Day transaction và restart | PASS | `storage-native-day.json`: Electron thật trên Windows, profile tổng hợp, IPC → apply → đóng/mở → dữ liệu còn đúng |
| Network/updater/source/meeting boundary | PASS | `windows-all-verification.json`: 44 tests, không skip. Updater/request/session lỗi có injection; OCR neural đọc ảnh tổng hợp thật. Không gọi API AI trả phí |
| Native UI và standalone Chromium | PASS trên artifact đã ghi hash | Cùng receipt: 3 tests, sandbox/IPC, form/menu/window commands, persistence, keyboard, backup không hợp lệ, responsive, sample có nhãn |
| Dependency runtime và build | PASS sau cập nhật hẹp | Audit toàn bộ trước sửa phát hiện 1 critical ở build-only `cross-spawn` 7.0.6. Override 7.1.0 và `npm ci --ignore-scripts` trong dependency directory riêng; `windows-all-dependency-summary-fixed.json`: `npm audit --json`, exit 0, không có advisory được báo tại thời điểm chạy. Không phải full security audit |
| Toàn bộ suite desktop | PASS 130/130, không skip | `windows-full-verification.json`: lượt 22:24 UTC trên UI có guard tên ảnh, hash UI `76abde29…`. Sau đó chỉ sửa test chờ đóng cửa sổ hướng dẫn; hành vi đó được chạy lại trong 8/8 tests trên installer cuối, không đổi runtime |
| Package candidate | PASS | `windows-package-verification.json`: build 22:29 UTC, ASAR so byte với nguồn đã kiểm tra; `--publish never`. Installer SHA-256 `6092e2009a66c72a0f6016decf9c09e8c7c72046a454f22147f5d9817cdff608` |
| Install/upgrade thật | PASS | `windows-installer-verification.json`, `windows-upgrade-verification.json`, `windows-installed-native-tests.tap`: NSIS 0.10.4 → 0.11.0, lịch/deadline/settings giữ đúng; 8/8 native checks gồm OCR offline; installed ASAR khớp package; gỡ cài thử và phục hồi cache đúng hash |
| Ký code/SmartScreen | NOT SIGNED | Authenticode trên installer cuối trả `NotSigned`; không quảng cáo signed, SmartScreen reputation hoặc GA |
| Notification OS thực sự giao / sleep-lock thật | NEEDS EVIDENCE | Unit tests kiểm tra lịch/receipt/cancel/race; không chứng minh OS hiển thị đúng lúc trên thiết bị vật lý |

## Sửa ở đường native

Meeting observer trước đây nhận câu `Không tạo lịch: Họp nhóm 15/01/2030 lúc 10h sáng nhé` thành đề xuất `{title,date,time}` và làm mất câu gốc trước màn hình tạo lịch. Đây là đề xuất cần người dùng bấm xác nhận, không phải một thao tác auto-save đã quan sát. `desktop/meeting-frames.cjs` hiện kiểm tra typed intent trước popup, giữ `sourceEvidence`, `sourceTimestamp` khi thực sự có và `observedAt` riêng. Ngày tương đối hoặc DD/MM thiếu năm không được điền bằng ngày quan sát OCR. Timestamp của trường ngày phải đến từ chính tin chứa trường đó, không phải một câu trả lời tới sau. Tin hủy mới hơn trong cùng khung nhận dạng chặn đề xuất tạo cũ. Tin chưa chốt bị từ chối không được chiếm cache dedupe rồi làm mất tin chốt hợp lệ sau đó. Các luồng đổi/hủy đầy đủ dùng intake/review của ứng dụng.

Source browser trước đây chỉ hủy các cửa sổ đang mở; vòng lặp đọc trang liên quan có thể tiếp tục sau Cancel. Bây giờ mỗi thao tác có generation và AbortController: hủy DNS chờ, request/redirect, browser load và vòng lặp trang liên quan; callback đến muộn không được tạo thêm cửa sổ hoặc trả kết quả thành công. Cả nút Cancel trong cửa sổ nguồn và thao tác đóng cửa sổ đều hủy việc lưu đăng nhập đang chờ. Cookie restore/save/forget dùng một hàng đợi để một lần lưu muộn không khôi phục lại đăng nhập vừa thu hồi. Metadata kết nối hỏng không bị thay bằng danh sách rỗng, nhưng không ngăn xóa đăng nhập của nguồn đã chỉ định.

Các cổng network vẫn giữ HTTPS công khai, chặn địa chỉ private/loopback/link-local và URL có credential; related links chỉ đi theo link đã quan sát ở cùng origin và whitelist view đọc. Những kiểm tra này không phải một full security audit.

`cross-spawn` chỉ nằm trong chuỗi công cụ electron-builder, không xuất hiện trong ASAR đã kiểm tra. Advisory [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) mô tả command injection khi Windows batch nhận argument không tin cậy, sửa từ 7.1.0. Override chỉ cập nhật module này. Trước khi cài, junction `desktop/node_modules` sang repository gốc đã được xác minh rồi chỉ xóa liên kết, thay bằng dependency directory riêng. `windows-isolated-dependencies.json` chứng minh hash tám tệp gốc đã ghi nhận (package/lock, cross-spawn và Electron) không đổi; Electron binary cùng phiên bản được copy đọc từ bản gốc và đối chiếu SHA-256. Không dùng npm install qua junction.

## Rà mất dữ liệu ở UI

Rà độc lập phát hiện Undo khôi phục backup dùng baseline mới nhất và xóa lịch mà tab khác vừa thêm. `windows-restore-undo-before.json` tái hiện bằng hai tab Chromium thật: có hai lịch trước Undo nhưng chỉ còn lịch cũ sau Undo và reload. Bản sửa gắn Undo với snapshot đã khôi phục, kiểm tra lại ở store và không thay state cục bộ trước khi ghi thành công. `windows-restore-undo-after.json` xác nhận giữ cả hai lịch sau lần Undo bị từ chối và reload; mỗi receipt ghi hash của bundle, profile tổng hợp và thời gian cố định. Đây là kiểm tra nguồn web dùng chung với desktop UI; không tự thay thế cổng installer.

Bản chẩn đoán chỉ giữ mã cho phép và thời điểm ISO; chuỗi timestamp cũ được chuẩn hóa để annotation trong ngày RFC không lọt vào file chẩn đoán. Mã lỗi không ghi nội dung lỗi/stack, tên lịch, nguồn, URL hay tài khoản. Kiểm tra storage và hai tab vẫn là bằng chứng riêng, không gộp việc xuất chẩn đoán thành chứng nhận không mất dữ liệu.

## Installer kiểm tra an toàn

NSIS candidate cấu hình per-user, không elevation, cho chọn thư mục cài, không xóa AppData khi uninstall. Mặc dù chọn `/D` riêng, NSIS vẫn ghi registry/shortcut và `%LOCALAPPDATA%/fri-desktop-updater/installer.exe`. Preflight trên host chưa thấy FRI đăng ký hoặc shortcut FRI, nhưng tìm thấy cache installer 139241954 bytes; không được ghi đè mà không bảo vệ bản cũ.

Harness mới chỉ chạy nếu:

1. Test root là thư mục con mới, xác minh bằng đường dẫn tuyệt đối, dưới `D:/FRI-work/`; không đi qua symlink/junction/reparse point.
2. Không có FRI ở HKCU/HKLM uninstall keys hoặc install metadata, không có tiến trình FRI đang chạy, không có shortcut FRI ở Desktop/Public Desktop/Start Menu.
3. Cache updater hiện có đã được copy sang test root và so SHA-256.
4. Hai installer được chạy qua script upgrade hiện có, app dùng `FRI_TEST_MODE=1` và profile tổng hợp riêng. Sau upgrade, kiểm tra dữ liệu/settings, chạy UI/Day/keyboard/brand/OCR offline/Spotify trên executable đã cài, và ghi hash `app.asar`. Không dùng dữ liệu ứng dụng thật.
5. Uninstall chỉ áp dụng khi registration chỉ đúng thư mục test; cache chỉ khôi phục khi nội dung hiện tại khớp một trong hai installer vừa thử hoặc bản gốc. Nếu có thay đổi không nhận biết thì giữ cả hai bản để kiểm tra, không ghi đè.
6. Sau test, hash cache gốc phải đúng, registration và shortcut của test phải được gỡ. Tệp dữ liệu tổng hợp/receipt giữ trong test root để kiểm tra.

Lệnh đã chạy với installer cuối và test root `D:/FRI-work/momo-upgrade-20261202-final3`; để tái chạy cần thư mục test mới:

```powershell
./output/momo-implementation-2026-12-02/windows-installer-check.ps1 `
  -Before 'D:/FRI/dist/FRI-0.10.4-win-x64.exe' `
  -After '<absolute path to candidate installer>' `
  -BeforeVersion '0.10.4' -AfterVersion '0.11.0' `
  -TestRoot 'D:/FRI-work/<new unique test directory>'
```

Không chạy nếu các gate bảo vệ không đạt. Bản portable/payload chạy được không tự chứng minh NSIS install/upgrade đã qua.

## Bằng chứng lịch sử

`docs/verification/widget-compositor-0104.json` ghi installer 0.10.4 SHA-256 `e41ec85955f24ae35c0657a1db17865447fb8ebed436ee03fb3f50432a2e3257`, app.asar `3dbba270c1660d33528baae44cba5a194b8aef67f945147ea5c6fad032bbb85f`, 7 installer tests và 13 source tests. Đây là receipt của build trước, không được dùng để đánh dấu candidate mới PASS.

Lượt kiểm tra mới ban đầu phát hiện selector test Search bám vào `.brand-row` cũ và heading tiếng Anh sau khi UI đã chuyển tiếng Việt. Test đã được cập nhật sang control có accessible name/data-kind tương ứng; không bỏ kiểm tra hành vi. Log chạy sau có timestamp riêng để không tráo bằng chứng giữa các revision.

Lượt cuối trước guard tên ảnh có một lần `capturePage` trả `UnknownVizError` ở screenshot meeting assistant trong lúc host chạy đồng thời đánh giá OCR. Test không được sửa: chạy riêng đạt 8/8, rồi toàn suite đạt 130/130. Log thất bại được giữ, không gọi đây là lỗi hành vi đã chứng minh đã sửa. Guard tên ảnh được thêm sau khi đánh giá nguồn thực thấy OCR đổi tên hoạt động dù confidence cao; kết quả trước guard không đại diện build sau guard.

## Hai lần kiểm tra installer không đạt trước lượt cuối

Lượt đầu dừng vì upgrade probe tìm nhãn Done trên form cũ dùng Confirm. Probe nay chọn button submit theo value, giữ nguyên kiểm tra dữ liệu. Lượt thứ hai đã giữ đúng dữ liệu qua upgrade nhưng 1/8 test UI chờ click hoàn tất trên cửa sổ hướng dẫn chủ động đóng; test nay chờ sự kiện close và đặt noWaitAfter, vẫn kiểm tra lịch không đổi. Cả hai lượt có receipt FAIL riêng và khôi phục cache/registry/shortcut thành công. Lượt cuối dùng cùng installer SHA-256 của lượt thứ hai và đạt 8/8; không bỏ assertion hay skip. Đây là sửa test harness, không tuyên bố đã sửa một crash sản phẩm.
