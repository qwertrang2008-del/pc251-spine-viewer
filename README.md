# 1,472 PC251 — Spine Archive & Multi-Version WebGL Viewer

Kho lưu trữ và trình xem tương tác WebGL cho toàn bộ **1,472 tài nguyên Spine 2D** từ bộ **PC251** (`SPINE.rar`), hỗ trợ đầy đủ 4 phiên bản runtime **Spine 2.1.27 / 3.8 / 4.1.24 / 4.2.11** trực tiếp trên trình duyệt:

- **Live Viewer (GitHub Pages):** https://qwertrang2008-del.github.io/pc251-spine-viewer/

## Nội dung bộ tài nguyên

| Danh mục | Mã | Số lượng | Phiên bản Spine | Mô tả |
| --- | --- | ---: | --- | --- |
| Dragon Ball (Krew) | `krew` | 138 | 4.1.24 | Goku, Vegeta, Broly, Android 13–20, Frieza, Cell, Gogeta, Bulma... |
| Cải trang VLT | `vlt` | 165 | 4.1.24 / 3.8.84 | Bộ cải trang VLT & hiệu ứng đi kèm |
| Tiên Hiệp (Hero) | `spinenew_hero` | 170 | 3.8.99 | Bộ nhân vật Tiên Hiệp |
| Linh Thú (Pet) | `spinenew_pet` | 62 | 3.8.99 | Bộ linh thú / pet đồng hành |
| Boss & Vĩ Thú | `boss` | 26 | 3.8.96 / 3.8.99 / 4.1.24 | 14 Boss, 10 Vĩ Thú / Ships & 2 cải trang đặc biệt |
| Ma Thú Tam Quốc | `moshousanguo` | 83 | 2.1.27 | Bộ tướng Tam Quốc (đọc `.skel` 2.1.27 gốc trực tiếp) |
| Tây Du | `taydu` | 76 | 3.8.99 | Bộ nhân vật Tây Du |
| SG441 | `sg441` | 73 | 4.2.11 | Bộ nhân vật Spine 4.2.11 |
| Hiệu ứng Kỹ năng (FX) | `skill` | 679 | 2.1.27 / 3.8.99 / 4.1.24 | 584 FX Tam Quốc, 52 FX VLT, 42 FX Tây Du & 1 Shared `Full_FX` |
| **Tổng cộng** | | **1,472** | **2.1 / 3.8 / 4.1 / 4.2** | **`.skel`/`.json` + `.atlas` + `.png`** |

> **Lưu ý:** Gói `PC251_DragonBones` (75 tệp định dạng DragonBones `rig.bytes` / `atlas.json`) không phải định dạng Spine nên không nằm trong kho Spine này.

## Tính năng trình xem

- **Trình xem WebGL đa phiên bản**: tự động chuyển đổi runtime tương ứng (`Spine 2.1.27` qua bộ đọc nhị phân 2.1 tích hợp trên Spine 3.8 WebGL, `Spine 3.8`, `Spine 4.1.24`, `Spine 4.2.11`) không cần cài phần mềm.
- **Lưới & Bảng** kèm ảnh xem trước kết xuất trực tiếp từ WebGL (`thumbs/`) và tải cuộn mượt cho 1,472 mục.
- **Tìm kiếm & Lọc nhanh** theo tên nhân vật, mã ID, danh mục, phiên bản Spine (`2.1` / `3.8` / `4.1` / `4.2`), hoặc tên animation.
- **Liên kết nhân vật ↔ kỹ năng**: nhảy nhanh giữa nhân vật và các hiệu ứng kỹ năng tương ứng ngay trong cửa sổ xem chi tiết.
- **Điều khiển sân khấu**: đổi nền (`Sáng` / `Caro` / `Tối`), kéo di chuyển, cuộn phóng to/nhỏ, `Căn giữa`, `Lật ngang`, điều chỉnh tốc độ `0.25x–2.00x`, bật/tắt lặp, đổi `Skin` (nếu có), xem `Khung xương`, bật/tắt `PMA`, và `Chụp PNG` khung hình hiện tại.
- **Xuất dữ liệu**: tải toàn bộ danh mục dưới dạng `CSV` / `JSON`, hoặc tải từng file `.skel`/`.json`, `.atlas`, `.png` trực tiếp.
