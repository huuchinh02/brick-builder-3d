---
name: brick-builder-3d
description: Thiet ke va xuat mo hinh lap ghep gach 3D kieu DUPLO (JSON nap nhanh hoac HTML viewer tuong tac offline). Kich hoat khi nguoi dung yeu cau thiet ke/xay/sua mo hinh gach 3D, xuat JSON mo hinh gach, dan prompt sua loi tu #invalidJsonCard, hoac yeu cau mo trinh xem 3D ("mo viewer", "mo app", "tao app", "xuat html", "mo trinh xem"). KHONG kich hoat cho prompt tao anh (Google Banana, Midjourney, Imagen), tranh 2D anime/minh hoa, hoac thiet ke kien truc khong lien quan gach DUPLO.
version: "1.8.0"
update_date: "2026-12-23"
---

# Brick Builder 3D (Router)

- **Author:** Nguyen Huu Chinh
- **Version:** 1.8.0
- **Update Date:** 2026-12-23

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
2. Neu tao hoac sua JSON (Mode 1 hoac Mode 2b), thiet ke dung bang mau hop le, 1 khoi lien ket 3D duy nhat, va giu trong 2 suon truc cua `chassis-2x6` o tang `z = br.z` (ke ca khi thao banh).
3. **Kiem tra xac dinh bang sandbox:**
   - **Uu tien 1 (Node.js):** neu sandbox co `node`, luu JSON tam va chay `node shared/check-json.mjs <payload.json>` (dung `shared/packer-core.js`, dong bo 100% voi `js/packer-core.js`).
   - **Uu tien 2 (Python fallback):** neu sandbox chi co Python, chay `run_preflight_checks` trong `shared/sandbox-checks.md`.
   - **Vong lap sua khi co sandbox:** neu `ok == false`, doc `errorCodes` / `errors` de tu sua va chay lai **toi da 5 lan**. Sau 5 lan van loi, dung lai va de nghi nguoi dung mo ta ky hon hoac doi kich thuoc / `maxBricks`.
   - **Khong co sandbox:** canh bao nguoi dung **dung 1 lan duy nhat** (khong lap lai o cac buoc hoac luot sau), tu ra soat **toi da 1 round duy nhat** theo checklist trong `references/payload-schema.md`, roi xuat ket qua cuoi (loi con sot se duoc `#invalidJsonCard` tren viewer phat hien de copy sua tay).
4. Xuat ket qua dung dinh dang Mode da chon (khong tu y mo HTML viewer trong Mode 1).

## Rang buoc nhanh

- Khong sua CSS/JS/logic luu tru cua `templates/viewer.html`.
- Khong dung mau `grey` trong `boxes` (chi danh cho banh xe `chassis-2x6`).

## Skill Usage Reporting

Cuoi phan hoi, them 1 dong tom tat ngan:

`[Skill: brick-builder-3d v1.8.0 | Mode: <1-JSON | 1-Repair | 2a-Viewer | 2b-Viewer+Model>]`
