---
name: brick-builder-3d
description: Thiet ke va xuat mo hinh lap ghep gach 3D kieu DUPLO (JSON nap nhanh hoac HTML viewer tuong tac offline). Kich hoat khi nguoi dung yeu cau thiet ke/xay/sua mo hinh gach 3D, xuat JSON mo hinh gach, dan prompt sua loi tu #invalidJsonCard, hoac yeu cau mo trinh xem 3D ("mo viewer", "mo app", "tao app", "xuat html", "mo trinh xem"). KHONG kich hoat cho prompt tao anh (Google Banana, Midjourney, Imagen), tranh 2D anime/minh hoa, hoac thiet ke kien truc khong lien quan gach DUPLO.
version: "1.8.3"
update_date: "2026-12-24"
---

# Brick Builder 3D (Router)

- **Author:** Nguyen Huu Chinh
- **Version:** 1.8.3
- **Update Date:** 2026-12-24

## Dieu huong Mode (Bat buoc thuc hien dau tien)

Chi doc dung tap file tuong ung voi yeu cau cua nguoi dung (lazy-load):

1. **Mode 1: JSON Copiable (MAC DINH)**
   - **Trigger:** moi yeu cau thiet ke/xay/sua mo hinh gach 3D, `"chi JSON nhanh"`, hoac dan prompt sua loi tu `#invalidJsonCard`.
   - **DUOC doc:** `references/mode-json.md`, `references/brick-catalog.json`, `references/payload-schema.md`, `shared/sandbox-checks.md`.
   - **CAM doc:** `references/mode-viewer.md`, `templates/viewer.html`.

2. **Mode 2a: Mo Viewer thuan (KHONG kem model moi)**
   - **Trigger:** `"mo viewer"`, `"mo app"`, `"tao app"`, `"xuat html"`, `"mo trinh xem"`.
   - **DUOC doc:** `references/mode-viewer.md`, `templates/viewer.html`.
   - **CAM doc:** `references/mode-json.md`, `references/brick-catalog.json`, `references/payload-schema.md`.

3. **Mode 2b: Viewer + Model moi**
   - **Trigger:** yeu cau mo/xuat HTML viewer KEM thiet ke mo hinh moi trong cung prompt.
   - **DUOC doc:** ca 5 file tren va `shared/sandbox-checks.md`.
   - **Quy tac:** chi thay duy nhat noi dung JSON giua `/*__PAYLOAD_START__*/` va `/*__PAYLOAD_END__*/` trong `templates/viewer.html`.

## Steps

1. Chon dung Mode 1 / 2a / 2b theo bang dieu huong tren va chi nap file duoc phep.
2. **Fallback khi loi `permission denied` (CHI ap dung cho Gemini, khong ap dung cho agent/nen tang khac):**
   - Neu doc tai nguyen skill bi loi `permission denied`, kiem tra xem nguoi dung da ket noi **Google Drive** chua.
   - Neu **da ket noi**: tim, tai va giai nen `brick-builder-3d.zip` tu Google Drive (bao gom ca muc *Shared with me*) roi tiep tuc doc dung file cua Mode da chon.
   - Neu **chua ket noi**: huong dan nguoi dung bat Google Drive trong `Settings -> Connected apps` (hoac dinh kem thu cong cac file can thiet cho Mode do).
3. Neu tao hoac sua JSON (Mode 1 hoac Mode 2b), thiet ke dung bang mau hop le, 1 khoi lien ket 3D duy nhat, va giu trong 2 suon truc cua `chassis-2x6` o tang `z = br.z` (ke ca khi thao banh).
4. **Kiem tra xac dinh bang sandbox:**
   - **Co sandbox Python (Gemini Cloud Sandbox):** ngay sau khi tao JSON, nap va chay `run_preflight_checks(payload)` (ban full post-pack 1:1 voi `js/packer-core.js`) trong `shared/sandbox-checks.md`. Neu `ok == False`, doc `errorCodes` / `errors` de tu sua va chay lai **toi da 5 lan**. Sau 5 lan van loi, dung lai va de nghi nguoi dung mo ta ky hon hoac doi kich thuoc / `maxBricks`.
   - **Khong co sandbox:** canh bao nguoi dung **dung 1 lan duy nhat** (khong lap lai o cac buoc hoac luot sau), tu ra soat **toi da 1 round duy nhat** theo checklist trong `references/payload-schema.md`, roi xuat ket qua cuoi (loi con sot se duoc `#invalidJsonCard` tren viewer phat hien de copy sua tay).
5. Xuat ket qua dung dinh dang Mode da chon (khong tu y mo HTML viewer trong Mode 1):
   - **Co sandbox va da pass (`ok == true`):** bat buoc luu thanh file `.json` (vd `<ten-mo-hinh>.json`) de nguoi dung tai ve nap thang vao `Import .json` tren Web Viewer, kem 1 khoi code `json` copiable.
   - **Khong co sandbox:** chi tra 1 khoi code `json` copiable; chi tao file `.json` tai ve khi nguoi dung chu dong yeu cau.

## Rang buoc nhanh

- Khong sua CSS/JS/logic luu tru cua `templates/viewer.html`.
- Khong dung mau `grey` trong `boxes` (chi danh cho banh xe `chassis-2x6`).

## Skill Usage Reporting

Cuoi phan hoi, them 1 dong tom tat ngan:

`[Skill: brick-builder-3d v1.8.3 | Mode: <1-JSON | 1-Repair | 2a-Viewer | 2b-Viewer+Model>]`
