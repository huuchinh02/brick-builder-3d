# Mode 1 — JSON Copiable (Mặc định) & Repair Mode

> Chỉ đọc file này khi ở **Mode 1** hoặc **Mode 2b**.
> Bắt buộc đọc kèm `references/brick-catalog.json` và `references/payload-schema.md`.

## Quy trình tạo mô hình mới (Mode 1)

1. Xác định chủ đề và **ngân sách gạch linh hoạt (dung sai `±30%`)**:
   - Nếu người dùng không nêu số lượng: mặc định thiết kế gọn đẹp khoảng `25..35` gạch (`maxBricks: 45`).
   - Nếu người dùng nêu số lượng ước chừng `N` (ví dụ `"khoảng 150 gạch"`): coi phạm vi sáng tạo là **`N ± 30%`** (không tự khóa cứng sát `N`), và đặt `maxBricks` dư khoảng **`+20..30%`** so với số gạch dự kiến để tránh báo `overBudget` khi packer tối ưu khóa mạch.
   - Chỉ khi người dùng ghi giới hạn cứng (vd `"tối đa đúng 35 viên"`) thì bám sát trần đó. Nếu ý tưởng đẹp hơn cần vượt **`+30%`** so với yêu cầu ban đầu, có thể xuất bản nằm trong ngưỡng kèm 1 dòng gợi ý hoặc **hỏi ngắn gọn để người dùng xác nhận** tăng số gạch.
   - Luôn nâng `defaultInventory` tương ứng quy mô mô hình (tránh cảnh báo `"Vượt kho hiện tại"` trên mô hình lớn `60..200+` gạch).
2. Kiểm tra `references/brick-catalog.json` để dùng đúng tên cỡ gạch, tồn kho mặc định và màu hợp lệ.
3. Thiết kế các `boxes` (và `chassis` nếu là xe) theo đúng quy tắc trong `references/payload-schema.md`:
   - 1 khối liên kết 3D duy nhất (đặc biệt chi tỏa ngang tầng `z = 0` phải có tầng `z = 1` bắc cầu qua đường nối `seam`).
   - Tránh đặt `w`/`d` lẻ (`1, 3, 5`) với màu chỉ thuộc `2x6`/`2x2` (`coral`, `lime`, `navy`).
   - **Không** dùng màu `"grey"` trong `boxes` (chỉ dành cho bánh xe `chassis-2x6`).
   - Với `chassis-2x6`: có thể gắn/tháo bánh theo từng bên qua `wheels: { "left": bool, "right": bool }` (tách đếm `wheel` trong `defaultInventory`), và **cấm** đặt gạch sát 2 sườn dài có trục trên cùng tầng `z` (dù tháo bánh).
   - Tự rà **Pre-flight Checklist** trước khi trả lời.
4. **Định dạng đầu ra:**
   - **Khi có sandbox và đã verify pass (`ok == true`):** **bắt buộc xuất luôn file `.json` tải về được** (tên dạng `<model-slug>.json`) để người dùng import thẳng qua nút **`Import .json`** trên Web Viewer, đồng thời kèm 1 khối code ```` ```json ```` copiable.
   - **Khi không có sandbox:** chỉ trả về **1 khối code ```` ```json ```` duy nhất, copiable** (chỉ tạo file `.json` khi người dùng chủ động yêu cầu).
   - Không chèn comment `//` hay trailing comma trong JSON.
   - **Không** sinh mã HTML viewer (`web_code_canvas` chỉ dùng ở Mode 2).
   - Thêm tối đa 2–3 dòng tóm tắt ngắn (tên mô hình, số tầng, `maxBricks`, hướng dẫn bấm nút `Nạp JSON` hoặc `Import .json` trên Web Viewer để xem ngay).

## Repair Mode (khi người dùng dán prompt lỗi từ `#invalidJsonCard`)

Khi người dùng dán thông báo bắt đầu bằng `JSON mô hình "..." vừa nạp chưa thực hiện được`:

1. Đọc kỹ danh sách **Cụm bị rời**, **Viên lơ lửng**, **Khối bị cắt vì lơ lửng**, **Ô lẻ 1x1**, **Khung xe lỗi**, hoặc **overBudget**.
2. Sửa nguyên nhân gốc thay vì vá lẻ:
   - Cụm tầng `z = 0` rời thân → mở rộng gạch tầng `z = 1` bắc qua `seam` giữa cụm đó và thân chính, hoặc tránh chia `boxes` rời theo dải `w` lẻ.
   - Viên lơ lửng / bị cắt tầng `z > 0` → mở rộng tầng `z - 1` đỡ tối thiểu 2 nút.
   - Ô lẻ `1x1` → kiểm tra chiều hẹp/lẻ (`w=1` hoặc `d=1`) hoặc ranh giới màu làm gãy mảng, chỉnh về chiều chẵn `>= 2`.
   - Khung xe lỗi / vi phạm khoảng trống trục → giữ `chassis-2x6` ở `z = 0`, không trùng tọa độ, và dời mọi gạch sát 2 sườn dài có trục (`left`/`right`) ra khỏi tầng `z = br.z` (hoặc đổi hướng `rot`).
3. Xuất lại **1 khối code ```` ```json ```` hoàn chỉnh** duy nhất (không chỉ xuất phần diff) để người dùng dán thẳng vào `Nạp JSON`.
