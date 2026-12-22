---
name: brick-builder-3d
description: Thiết kế và xuất mô hình lắp ghép gạch 3D kiểu DUPLO (JSON nạp nhanh hoặc HTML viewer tương tác offline). Kích hoạt khi người dùng yêu cầu thiết kế/xây/sửa mô hình gạch 3D, xuất JSON mô hình gạch, dán prompt sửa lỗi từ #invalidJsonCard, hoặc yêu cầu mở trình xem 3D ("mở viewer", "mở app", "tạo app", "xuất html", "mở trình xem"). KHÔNG kích hoạt cho prompt tạo ảnh (Google Banana, Midjourney, Imagen), tranh 2D anime/minh họa, hoặc thiết kế kiến trúc không liên quan gạch DUPLO.
---

# Brick Builder 3D (Router)

- **Author:** Nguyen Huu Chinh
- **Version:** 1.7.2
- **Update Date:** 2026-12-22

## Điều hướng Mode (Bắt buộc thực hiện đầu tiên)

Chỉ đọc đúng tập file tương ứng với yêu cầu của người dùng (lazy-load để giảm tải ngữ cảnh):

1. **Mode 1 — JSON Copiable (MẶC ĐỊNH)**
   - **Trigger:** mọi yêu cầu thiết kế/xây/sửa mô hình gạch 3D, `"chỉ JSON nhanh"`, hoặc dán prompt sửa lỗi từ `#invalidJsonCard`.
   - **ĐƯỢC đọc:**
     - `references/mode-json.md`
     - `references/brick-catalog.json`
     - `references/payload-schema.md`
   - **CẤM đọc:** `references/mode-viewer.md`, `templates/viewer.html`.

2. **Mode 2a — Mở Viewer thuần (KHÔNG kèm model mới)**
   - **Trigger:** `"mở viewer"`, `"mở app"`, `"tạo app"`, `"xuất html"`, `"mở trình xem"` (không yêu cầu thiết kế mô hình mới).
   - **ĐƯỢC đọc:**
     - `references/mode-viewer.md`
     - `templates/viewer.html`
   - **CẤM đọc:** `references/mode-json.md`, `references/brick-catalog.json`, `references/payload-schema.md`.

3. **Mode 2b — Viewer + Model mới**
   - **Trigger:** yêu cầu mở/xuất HTML viewer **KÈM** thiết kế mô hình mới trong cùng prompt.
   - **ĐƯỢC đọc:** cả 5 file (`references/mode-json.md`, `references/brick-catalog.json`, `references/payload-schema.md`, `references/mode-viewer.md`, `templates/viewer.html`).
   - **Quy tắc:** chỉ thay duy nhất nội dung JSON giữa 2 marker `/*__PAYLOAD_START__*/` và `/*__PAYLOAD_END__*/` trong `templates/viewer.html`.

## Ràng buộc nhanh

- Không tự ý mở HTML viewer trong Mode 1.
- Không sửa CSS/JS/logic lưu trữ của `templates/viewer.html`.
- Luôn tuân thủ bảng màu hợp lệ trong `references/brick-catalog.json` và không dùng `grey` trong `boxes`.
- Giữ mô hình là **1 khối liên kết 3D duy nhất** (không để chi/vây đứng rời ở tầng 1).
- Với `chassis-2x6`: cấm đặt gạch sát 2 sườn dài có trục trên tầng `z = br.z` (kể cả khi tháo bánh).

## Skill Usage Reporting

*(Ghi chú bảo trì: repository gốc chưa chứa bản `SKILL.md` cũ nên đây là placeholder chuẩn — hãy thay/khớp nguyên văn block `Skill Usage Reporting` từ bản gốc của bạn nếu khác định dạng.)*

Cuối phản hồi, thêm 1 dòng tóm tắt ngắn:
`[Skill: brick-builder-3d v1.7.2 | Mode: <1-JSON | 1-Repair | 2a-Viewer | 2b-Viewer+Model>]`
