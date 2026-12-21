# Mode 2 — Full HTML Viewer (On-Demand)

> Chỉ đọc file này khi người dùng chủ động yêu cầu mở/xuất trình xem HTML (`"mở viewer"`, `"mở app"`, `"tạo app"`, `"xuất html"`, `"mở trình xem"`).

## Nhánh 2a — Mở Viewer thuần (KHÔNG kèm model mới)

1. Đọc toàn bộ `templates/viewer.html` (đã tích hợp sẵn mô hình mẫu `Con Chó`, CSS Light Theme, Canvas 3D/2D, Bản A/B, `#invalidJsonCard`, lưu trữ `localStorage` + `window.name` + `#payload=`).
2. **Không** sửa bất kỳ dòng CSS/JS/marker nào trong file.
3. Render `templates/viewer.html` qua công cụ `web_code_canvas` (nếu có trong môi trường Gemini Chat).

## Nhánh 2b — Viewer + Model mới

1. Hoàn thành thiết kế JSON hợp lệ theo `references/mode-json.md`, `references/brick-catalog.json` và `references/payload-schema.md`.
2. Đọc `templates/viewer.html`.
3. **Chỉ thay duy nhất** khối JSON gán cho `DEFAULT_MODEL_PAYLOAD` nằm giữa 2 marker:
   - `/*__PAYLOAD_START__*/`
   - `/*__PAYLOAD_END__*/`
   Giữ nguyên dạng:
   ```js
   /*__PAYLOAD_START__*/
   const DEFAULT_MODEL_PAYLOAD = { ...JSON mới... };
   /*__PAYLOAD_END__*/
   ```
4. Render HTML đã thay payload qua `web_code_canvas`.

## Fallback bắt buộc (khi `web_code_canvas` lỗi hoặc không khả dụng)

Nếu công cụ render HTML bị lỗi, quá giới hạn kích thước, hoặc môi trường không hỗ trợ `web_code_canvas`:

1. **Tùy chọn A (Offline):** Xuất toàn bộ HTML trong 1 code block ```` ```html ```` (hoặc nếu quá dài bị cắt, báo rõ và ưu tiên xuất khối ```` ```json ```` ở Mode 1).
2. **Tùy chọn B (GitHub Pages — khuyến nghị khi chỉ đổi model):** Trả về **1 khối code ```` ```json ````** của mô hình kèm hướng dẫn mở trực tiếp Web Viewer trên GitHub Pages của repo (`https://<user>.github.io/brick-builder-3d/`) → bấm nút **`Nạp JSON`** để dán vào xem ngay mà không cần render lại toàn bộ file HTML.

> Lưu ý origin tách biệt: `localStorage` của bản mở bằng `file://` và bản trên `https://<user>.github.io/brick-builder-3d/` không dùng chung. Muốn chuyển mô hình giữa 2 nơi, dùng nút **Copy JSON** hoặc URL `#payload=`.
