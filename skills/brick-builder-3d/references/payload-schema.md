# Payload Schema & Quy tắc Thiết kế (`brick-builder-3d` v1.8.2)

> Single Source of Truth cho bảng màu, cỡ gạch và tồn kho mặc định là `references/brick-catalog.json`.

## 1. Cấu trúc JSON chuẩn

```json
{
  "title": "Tên mô hình",
  "subtitle": "Mô tả ngắn (tùy chọn)",
  "maxBricks": 35,
  "defaultInventory": { "2x6": 14, "2x4": 20, "2x2": 24, "1x2": 24, "chassis-2x6": 2, "wheel": 8 },
  "levels": [
    {
      "id": "M1",
      "badge": "Vừa",
      "name": "Cỡ vừa",
      "tagline": "Tối đa 35 gạch",
      "maxBricks": 35,
      "chassis": [
        { "x": 0, "y": 0, "z": 0, "rot": "x", "color": "teal", "part": "Khung xe", "wheels": { "left": true, "right": true } }
      ],
      "boxes": [
        { "x": 0, "y": 0, "z": 0, "w": 2, "d": 2, "h": 1, "color": "coral", "part": "Thân" }
      ]
    }
  ]
}
```

- **Field bắt buộc (Validator v1.8.2 chặn nếu sai):**
  - `levels`: mảng không rỗng các object.
  - Mỗi `level` phải có `boxes` (mảng) hoặc `chassis` (mảng) với tổng số phần tử `>= 1`.
  - Mỗi `box`: `x, y, z` là số hữu hạn (`z >= 0`), `w, d, h` là số hữu hạn `> 0`.
  - Mỗi `chassis`: `x, y, z` là số hữu hạn (`z >= 0`), `rot` là `"x"` (`6×2`) hoặc `"y"` (`2×6`). Trường tùy chọn `wheels: { "left": true, "right": true }` (boolean; thiếu key tự mặc định `true` cả 2 bên để tương thích ngược).
  - `wheel` (bánh xe rời) được **tách đếm khỏi `chassis-2x6`** trong `defaultInventory` (`left` = 2 bánh, `right` = 2 bánh, tối đa 4 bánh/khung xe). Khung xe luôn có sẵn 2 trục cố định mỗi bên dù tháo bánh.
  - `maxBricks` (nếu có): số hữu hạn `>= 0`.
- **Field tùy chọn (tương thích JSON cũ trong `localStorage`):** `subtitle`, `id`, `badge`, `name`, `tagline`, `part`, `chassis`, `defaultInventory`, `maxBricks`.

## 2. Bảng màu hợp lệ theo cỡ gạch

| Cỡ gạch | Kích thước | Màu `allowed` |
| :--- | :---: | :--- |
| `2x6` | `6×2` | `navy`, `coral`, `lime` |
| `2x4` | `4×2` | `magenta`, `sky`, `teal` |
| `2x2` | `2×2` | `coral`, `lime`, `cream`, `navy` |
| `1x2` | `2×1` | `magenta`, `teal`, `cream`, `sky` |
| `chassis-2x6` | `6×2` | `teal`, `magenta` |

> **Lưu ý về `grey` (wheel-only):** Màu `grey` (`#8a8f96`) chỉ giữ trong `COLORS` để vẽ bánh xe của `chassis-2x6` / render. **KHÔNG** dùng `"grey"` trong `boxes` (viewer sẽ tự cảnh báo và đổi sang màu gạch hợp lệ).

## 3. Quy tắc hình khối & Bẫy thường gặp

1. **Liên kết 3D duy nhất (`computeConnectivity`):**
   - Hai viên đặt sát nhau ngang ở tầng `z = 0` **vẫn bị tính là rời nhau** nếu không có gạch tầng `z = 1` bắc cầu lên trên cả hai.
   - Với mô hình có **chi tỏa ngang tầng `z = 0`** (dấu `+`, chữ `H`, bạch tuộc, rùa, bò sát có vây): hãy để cánh ăn sâu vào vùng dưới thân ở `z = 1` hoặc cho tầng `z = 1` bắc qua đúng đường nối (`seam`) giữa thân và cánh.
2. **Bẫy `w`/`d` lẻ với màu `coral` / `lime` / `navy`:**
   - Gạch nhỏ nhất để bù số dư lẻ là `1x2`, nhưng `1x2` **chỉ có** `magenta`, `teal`, `cream`, `sky`.
   - Nếu bạn đặt dải rộng lẻ (`w = 3, 5` hoặc `d = 3, 5`) màu `coral`, `lime` hoặc `navy`, packer buộc phải cắt dư `1x2` và **tự động snap màu** (`coral → cream`, `lime → magenta`, `navy → teal`)!
   - **Cách tránh:** ưu tiên chiều rộng **chẵn** (`2, 4, 6, 8, 12`) cho vùng màu `coral`/`lime`/`navy`, hoặc dùng màu của `1x2`/`2x4` cho chi tiết có cạnh lẻ.
3. **Quy tắc tựa tầng (`supCount`):**
   - `sup === 0` ở `z > 0`: **bị chặn** (cắt bỏ như ô lơ lửng).
   - `sup === 1` ở `z > 0`: bám yếu (cho phép nhưng bật **cảnh báo vàng**).
   - `sup >= 2` ở `z > 0`: **chuẩn khuyến nghị** để mô hình vững chắc.
4. **Không tạo ô lẻ `1×1` & tránh vách mỏng `1` ô giao góc:** Mọi `box` nên có ít nhất 1 cạnh `>= 2`. Với cabin, thùng xe, hoặc khối phức tạp nhiều tầng, ưu tiên thành dày `>= 2` ô tại các góc giao nhau và mảng màu liền mạch để packer không cắt sót ô lẻ `1×1`.
5. **Tọa độ không âm & lề chẵn đối xứng:**
   - Ưu tiên `x, y >= 0` (vẫn chạy nếu âm nhưng tọa độ không âm dễ đọc và dễ sửa hơn).
   - Với mô hình tỏa đối xứng (bạch tuộc, cua, nhện), nếu thân rộng `W` gắn chi rộng `2` ở chính giữa thì `(W - 2) / 2` nên là **số chẵn** (vd `W = 6` → lề `2|2`, `W = 10` → lề `4|4`; tránh `W = 8` → lề lẻ `3|3`).
6. **Khung xe `chassis-2x6`, bánh xe rời & vùng cấm sát trục:**
   - Ưu tiên đặt ở `z = 0`, không chồng tọa độ với khung khác.
   - `wheels: { "left": true, "right": true }`:
     - Với `rot = "x"`: `left` là phía `-Y` (`y - 1`), `right` là phía `+Y` (`y + 2`).
     - Với `rot = "y"`: `left` là phía `-X` (`x - 1`), `right` là phía `+X` (`x + 2`).
   - **Cấm đặt gạch / khung xe khác sát 2 sườn dài có trục trên cùng tầng `z = br.z`** — áp dụng **kể cả khi đã tháo bánh** (`wheels.left = false` / `wheels.right = false`) vì trục cố định luôn thò ra 2 bên:
     - `rot = "x"`: cấm ô `(x, br.y - 1, br.z)` và `(x, br.y + 2, br.z)` với `x ∈ [br.x, br.x + 5]`.
     - `rot = "y"`: cấm ô `(br.x - 1, y, br.z)` và `(br.x + 2, y, br.z)` với `y ∈ [br.y, br.y + 5]`.
   - Hai đầu ngắn (`x - 1`, `x + 6` với `rot = "x"`; `y - 1`, `y + 6` với `rot = "y"`) vẫn đặt cản/móc kéo sát bình thường; tầng `z = br.z + 1` phía trên vẫn cho phép đặt vè/thân xe nhô qua sườn vì bánh/trục thấp hơn đáy tầng trên.
   - Khi có `chassis-2x6` gắn bánh ở `z = 0`, viewer tự nâng mô hình (`groundLift = 0.40`) để bánh chạm mặt đất `z = 0` và tâm trục thấp (`axleZ = 0.20`).

## 4. Pre-flight Checklist (tự kiểm tra trước khi xuất JSON)

> Khi có sandbox Python, ưu tiên chạy `run_preflight_checks(payload)` trong `shared/sandbox-checks.md` thay vì kiểm tra thủ công.

- [ ] JSON hợp lệ chuẩn RFC 8259 (không comment, không trailing comma, mọi `x/y/z/w/d/h` là number).
- [ ] Mọi `box` có `z >= 0` (ưu tiên `x, y >= 0`) và `w, d, h >= 1`; không có `box` màu `"grey"` hay màu ngoài catalog.
- [ ] Mọi chi/cánh/vây/chân ở `z = 0` đều được bắc cầu ở tầng `z = 1` (hoặc `z = 2` nếu chân cao `h = 2`); thân đối xứng có lề chẵn quanh chi.
- [ ] Các dải `coral` / `lime` / `navy` ưu tiên độ rộng chẵn (`2, 4, 6, 12`) để tránh snap màu im lặng sang `1x2`; hạn chế vách mỏng `1` ô giao góc vuông.
- [ ] Mọi viên `z > 0` tựa tối thiểu `2` nút lên `z - 1`.
- [ ] Với `chassis-2x6`: không có gạch/khung khác đặt sát 2 sườn dài có trục ở tầng `z = br.z` (kể cả khi tháo bánh), và `defaultInventory.wheel` đủ số bánh cần gắn (`0 / 2 / 4` mỗi khung xe).
- [ ] `maxBricks` có biên thoáng theo dung sai `±30%` và `defaultInventory` đủ rộng cho số gạch dự kiến.
