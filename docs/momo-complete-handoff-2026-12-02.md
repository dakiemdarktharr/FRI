# Bàn giao sau commit Mac, không kèm video demo/slide

Nhánh bàn giao tích hợp cả commit `6824b00` (web/Windows 0.11.0, clipping và source Apple build 13) và commit Mac mới nhất `d229869` trên GitHub. Việc merge giữ lịch sử của cả hai, không thay source 0.11.0 bằng nhánh main cũ hơn.

`d229869` cập nhật biên bản [Mac 0.10.4 build 12](apple/verification/mac-0.10.4-build12.md) và checksum của biên bản. Nó không chứa source thay đổi cho native 0.11.0 và không chứa DMG: biên bản ghi DMG tại `apple/artifacts/package-082.BcENRZhu/FRI-0.10.4-build12-mac-development.dmg`, thư mục gitignored trên Mac. [Metadata kiểm tra artifact](apple/verification/rebuild-d229869.json) ghi nguyên phiên bản, kích thước và SHA đã báo cáo; không biến chúng thành bằng chứng đã đọc binary trên Windows.

Mã Apple trong source ZIP vẫn nhắm 0.11.0 build 13. Bản Mac được rebuild từ 0.10.4 không chứng minh các thay đổi lifecycle/backup/sidebar mới trong source 0.11.0 đã chạy native. Xem [các tính năng từ build 12](apple/19-0110-REBUILD.md). Signing/notarization, Mac UI và các gate còn thiếu giữ nguyên theo biên bản.

## Nội dung gói

- Source ZIP từ đúng Git HEAD sạch, đủ code, license, tài nguyên build và bằng chứng tham chiếu.
- Web ZIP và installer Windows đã xác minh. Chỉ tái sử dụng khi diff từ source gốc không có thay đổi runtime; artifact giữ nguyên SHA, commit build được ghi riêng với commit source bàn giao.
- Guide, receipt, screenshot và checksum. Video demo và slide thuyết trình không đi vào ZIP. Video làm tài nguyên website vẫn được giữ theo yêu cầu người dùng.
- DMG Mac chỉ được thêm nếu có file thật khớp metadata đã commit. Không đổi tên một DMG cũ để giả làm bản mới. Nếu chưa có file, manifest và README phải ghi rõ thiếu binary, dù source và biên bản đã được tích hợp đầy đủ.

## Tạo gói mới

```powershell
python scripts/repackage-handoff.py prepare --base D:/FRI/output/fri-handoff-2026-12-02-final --output D:/FRI/output/fri-handoff-2026-12-02-mac-merged
# Khi có DMG đúng biên bản, thêm --mac-artifact <đường-dẫn-DMG> vào lệnh prepare.
python scripts/verify-handoff-source.py --delivery D:/FRI/output/fri-handoff-2026-12-02-mac-merged --extraction D:/FRI-work/fri-mac-merged-source-new
python scripts/repackage-handoff.py seal --output D:/FRI/output/fri-handoff-2026-12-02-mac-merged
```

Đích phải mới; không ghi đè gói đã niêm phong. `prepare` xác minh từng entry của gói trước, kiểm tra ancestry và scope diff, rồi đọc code từ HEAD. `seal` yêu cầu lượt tái tạo source mới PASS, đọc lại checksum/CRC của từng entry và kiểm tra video demo/slide không tồn tại trong cả ZIP ngoài lẫn source/web ZIP. Source ZIP không chứa `.git`; `CONTEST-SOURCE.json` và `verification/commit-inventory.json` ghi commit đã gộp. Đây là đóng gói cục bộ, không push/deploy/nộp bài.
