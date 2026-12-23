# Sandbox Deterministic Checks (Node.js Primary + Python Fallback)

<!--
PARITY NOTE: Primary truth is js/packer-core.js synced to shared/packer-core.js
via scripts/sync-skill-checker.mjs. Keep the Python fallback below aligned with
shared error codes and run `npm run test:parity` after any change.
-->

## Priority 1: Node.js CLI (100% Parity with Web Viewer)

Only use this when the sandbox has `node` **AND** `shared/packer-core.js` already exists on the mounted filesystem. If running in a cloud sandbox where `shared/packer-core.js` is not mounted on disk, skip straight to **Priority 2 (Python Fallback)** and do **NOT** copy or write the 72 KB `packer-core.js` out from context.

```bash
node shared/check-json.mjs <payload.json>
```

Output format (exit code `0` on pass, `1` on fail):

```json
{
  "ok": true,
  "errorCodes": [],
  "errors": [],
  "warnings": [],
  "stats": { "levels": 1, "bricks": 15, "wheels": 0, "layers": 7, "components": 1 }
}
```

Standardized `errorCodes`: `SCHEMA_INVALID`, `FLOATING`, `DETACHED`, `ORPHAN_1X1`, `OVERLAP`, `CHASSIS_UNSUPPORTED`, `CHASSIS_OVERLAP`, `BOX_CHASSIS_OVERLAP`, `AXLE_CLEARANCE`.

- If `ok` is `true`: output the JSON.
- If `ok` is `false`: fix the reported errors and re-run (**maximum 5 iterations**). If still failing after 5 attempts, stop and ask the user to clarify the description or adjust dimensions / `maxBricks`.

## Priority 2: Python Fallback (if sandbox lacks Node.js)

Only use this fallback when `node` is not available in the sandbox.

```python
import json
import math
from collections import deque
from pathlib import Path


def is_finite_number(val):
    return isinstance(val, (int, float)) and not isinstance(val, bool) and math.isfinite(val)


def normalize_wheels(raw):
    if not isinstance(raw, dict):
        return {"left": True, "right": True}
    return {
        "left": bool(raw["left"]) if "left" in raw else True,
        "right": bool(raw["right"]) if "right" in raw else True,
    }


def validate_payload_schema(payload):
    errors = []
    if not isinstance(payload, dict):
        return ["Payload must be a JSON object."]
    levels = payload.get("levels")
    if not isinstance(levels, list) or len(levels) == 0:
        return ["Missing or empty 'levels' array."]
    if payload.get("maxBricks") is not None:
        if not is_finite_number(payload["maxBricks"]) or payload["maxBricks"] < 0:
            errors.append("Top-level 'maxBricks' must be a non-negative number.")

    for li, lv in enumerate(levels):
        if not isinstance(lv, dict):
            errors.append(f"levels[{li}] must be an object.")
            continue
        if lv.get("maxBricks") is not None:
            if not is_finite_number(lv["maxBricks"]) or lv["maxBricks"] < 0:
                errors.append(f"levels[{li}].maxBricks must be a non-negative number.")
        boxes = lv.get("boxes", [])
        chassis = lv.get("chassis", [])
        if "boxes" in lv and not isinstance(boxes, list):
            errors.append(f"levels[{li}].boxes must be an array.")
            boxes = []
        if "chassis" in lv and chassis is not None and not isinstance(chassis, list):
            errors.append(f"levels[{li}].chassis must be an array.")
            chassis = []
        chassis = chassis or []
        if len(boxes) == 0 and len(chassis) == 0:
            errors.append(f"levels[{li}] has no boxes or chassis.")
        for bi, b in enumerate(boxes):
            if not isinstance(b, dict):
                errors.append(f"levels[{li}].boxes[{bi}] must be an object.")
                continue
            for k in ("x", "y", "z"):
                if not is_finite_number(b.get(k)):
                    errors.append(f"levels[{li}].boxes[{bi}].{k} must be a finite number.")
            for k in ("w", "d", "h"):
                if not is_finite_number(b.get(k)) or b.get(k) <= 0:
                    errors.append(f"levels[{li}].boxes[{bi}].{k} must be > 0.")
            if is_finite_number(b.get("z")) and b["z"] < 0:
                errors.append(f"levels[{li}].boxes[{bi}].z must be >= 0.")
        for ci, ch in enumerate(chassis):
            if not isinstance(ch, dict):
                errors.append(f"levels[{li}].chassis[{ci}] must be an object.")
                continue
            for k in ("x", "y", "z"):
                if not is_finite_number(ch.get(k)):
                    errors.append(f"levels[{li}].chassis[{ci}].{k} must be a finite number.")
            if is_finite_number(ch.get("z")) and ch["z"] < 0:
                errors.append(f"levels[{li}].chassis[{ci}].z must be >= 0.")
            if "wheels" in ch and ch["wheels"] is not None:
                w = ch["wheels"]
                if not isinstance(w, dict):
                    errors.append(f"levels[{li}].chassis[{ci}].wheels must be an object.")
                else:
                    for side in ("left", "right"):
                        if side in w and not isinstance(w[side], bool):
                            errors.append(f"levels[{li}].chassis[{ci}].wheels.{side} must be boolean.")
    return errors


def check_colors_and_snap_risks(level, catalog):
    warnings = []
    colors = catalog["colors"]
    one_by_two_allowed = set(catalog["catalog"]["1x2"]["allowed"])
    chassis_allowed = set(catalog["catalog"]["chassis-2x6"]["allowed"])
    for bi, b in enumerate(level.get("boxes", [])):
        if not isinstance(b, dict):
            continue
        col = b.get("color")
        if col == "grey":
            warnings.append(f"boxes[{bi}] uses 'grey' (wheel-only color; viewer will snap it).")
        elif col not in colors:
            warnings.append(f"boxes[{bi}] uses unknown color '{col}'.")
        elif col not in one_by_two_allowed:
            w, d = round(b.get("w", 0)), round(b.get("d", 0))
            if (w % 2 == 1) or (d % 2 == 1):
                warnings.append(
                    f"boxes[{bi}] ({b.get('part', '')}) color '{col}' has odd size {w}x{d}: may snap color on 1x2 cut."
                )
    for ci, ch in enumerate(level.get("chassis") or []):
        if not isinstance(ch, dict):
            continue
        col = ch.get("color", "teal")
        if col not in chassis_allowed:
            warnings.append(
                f"chassis[{ci}] color '{col}' is not in allowed {sorted(chassis_allowed)} (will snap)."
            )
    return warnings


def check_chassis_and_wheels(level):
    errors = []
    codes = set()
    wheel_count = 0
    chassis_list = level.get("chassis") or []
    occ_chassis = {}
    box_cells_by_z = {}

    for b in level.get("boxes", []):
        if not isinstance(b, dict):
            continue
        bx, by, bz = round(b["x"]), round(b["y"]), max(0, round(b["z"]))
        bw, bd, bh = max(1, round(b["w"])), max(1, round(b["d"])), max(1, round(b["h"]))
        for dz in range(bh):
            s = box_cells_by_z.setdefault(bz + dz, set())
            for dx in range(bw):
                for dy in range(bd):
                    s.add((bx + dx, by + dy))

    parsed = []
    for ci, ch in enumerate(chassis_list):
        if not isinstance(ch, dict):
            continue
        rot = "y" if ch.get("rot") == "y" else "x"
        w, d = (6, 2) if rot == "x" else (2, 6)
        x, y, z = round(ch["x"]), round(ch["y"]), max(0, round(ch["z"]))
        wheels = normalize_wheels(ch.get("wheels"))
        wheel_count += (2 if wheels["left"] else 0) + (2 if wheels["right"] else 0)
        bcells = box_cells_by_z.get(z, set())
        for dx in range(w):
            for dy in range(d):
                key = (x + dx, y + dy, z)
                if key in occ_chassis:
                    codes.add("CHASSIS_OVERLAP")
                    errors.append(f"CHASSIS_OVERLAP: chassis[{ci}] overlaps another chassis at {key}.")
                occ_chassis[key] = ci
                if (x + dx, y + dy) in bcells:
                    codes.add("BOX_CHASSIS_OVERLAP")
                    errors.append(f"BOX_CHASSIS_OVERLAP: box overlaps chassis[{ci}] body at {key}.")
        parsed.append({"idx": ci, "x": x, "y": y, "z": z, "w": w, "d": d, "rot": rot})

    for ch in parsed:
        z = ch["z"]
        if z > 0:
            below_boxes = box_cells_by_z.get(z - 1, set())
            sup = 0
            for dx in range(ch["w"]):
                for dy in range(ch["d"]):
                    if (ch["x"] + dx, ch["y"] + dy) in below_boxes or (ch["x"] + dx, ch["y"] + dy, z - 1) in occ_chassis:
                        sup += 1
            if sup == 0:
                codes.add("CHASSIS_UNSUPPORTED")
                errors.append(
                    f"CHASSIS_UNSUPPORTED: chassis[{ch['idx']}] at ({ch['x']},{ch['y']},z={z}) has 0 support on z={z - 1}."
                )

    for ch in parsed:
        z = ch["z"]
        zone = []
        if ch["rot"] == "x":
            for dx in range(ch["w"]):
                zone.append((ch["x"] + dx, ch["y"] - 1, "left/-Y"))
                zone.append((ch["x"] + dx, ch["y"] + ch["d"], "right/+Y"))
        else:
            for dy in range(ch["d"]):
                zone.append((ch["x"] - 1, ch["y"] + dy, "left/-X"))
                zone.append((ch["x"] + ch["w"], ch["y"] + dy, "right/+X"))
        bcells = box_cells_by_z.get(z, set())
        for zx, zy, side in zone:
            if (zx, zy) in bcells:
                codes.add("AXLE_CLEARANCE")
                errors.append(
                    f"AXLE_CLEARANCE: chassis[{ch['idx']}] blocked by box at ({zx},{zy},z={z}) on {side}."
                )
            other = occ_chassis.get((zx, zy, z))
            if other is not None and other != ch["idx"]:
                codes.add("AXLE_CLEARANCE")
                errors.append(
                    f"AXLE_CLEARANCE: chassis[{ch['idx']}] blocked by chassis[{other}] at ({zx},{zy},z={z}) on {side}."
                )

    return errors, codes, wheel_count


def check_connectivity_and_support(level):
    """Region-level vertical-only connectivity matching computeConnectivity in js/packer-core.js,
    plus per-color (excluding chassis) orphan 1x1 detection."""
    errors = []
    warnings = []
    codes = set()
    nodes = []
    chassis_cells = set()
    box_cells_by_z_color = {}
    all_cells_by_z = {}

    for ci, ch in enumerate(level.get("chassis") or []):
        if not isinstance(ch, dict):
            continue
        rot = "y" if ch.get("rot") == "y" else "x"
        w, d = (6, 2) if rot == "x" else (2, 6)
        x, y, z = round(ch["x"]), round(ch["y"]), max(0, round(ch["z"]))
        cset = {(x + dx, y + dy) for dx in range(w) for dy in range(d)}
        for cx, cy in cset:
            chassis_cells.add((cx, cy, z))
            all_cells_by_z.setdefault(z, set()).add((cx, cy))
        nodes.append({"id": f"chassis[{ci}]", "label": ch.get("part", "Chassis 2x6"), "z": z, "cells": cset})

    for bi, b in enumerate(level.get("boxes", [])):
        if not isinstance(b, dict):
            continue
        bx, by, bz = round(b["x"]), round(b["y"]), max(0, round(b["z"]))
        bw, bd, bh = max(1, round(b["w"])), max(1, round(b["d"])), max(1, round(b["h"]))
        col = b.get("color", "coral")
        for dz in range(bh):
            z = bz + dz
            cset = set()
            for dx in range(bw):
                for dy in range(bd):
                    pt = (bx + dx, by + dy)
                    if (pt[0], pt[1], z) not in chassis_cells:
                        cset.add(pt)
                        box_cells_by_z_color.setdefault((z, col), set()).add(pt)
                        all_cells_by_z.setdefault(z, set()).add(pt)
            if cset:
                nodes.append({"id": f"boxes[{bi}]@z={z}", "label": b.get("part", "Box"), "z": z, "cells": cset})

    if not nodes:
        codes.add("SCHEMA_INVALID")
        return ["No cells found."], warnings, codes, 0

    if not all_cells_by_z.get(0):
        codes.add("FLOATING")
        errors.append("FLOATING: no cells on ground layer z=0.")
        return errors, warnings, codes, 0

    for (z, col), layer in sorted(box_cells_by_z_color.items()):
        seen = set()
        for start in sorted(layer):
            if start in seen:
                continue
            q = deque([start])
            seen.add(start)
            region = []
            while q:
                cx, cy = q.popleft()
                region.append((cx, cy))
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    nxt = (cx + dx, cy + dy)
                    if nxt in layer and nxt not in seen:
                        seen.add(nxt)
                        q.append(nxt)
            if len(region) == 1:
                ox, oy = region[0]
                codes.add("ORPHAN_1X1")
                errors.append(f"ORPHAN_1X1: isolated 1x1 cell of color '{col}' at ({ox},{oy},z={z}).")
            elif len(region) % 2 == 1:
                warnings.append(f"odd_color_region: color '{col}' at z={z} has odd cell count ({len(region)}).")

    for nd in nodes:
        if nd["z"] == 0:
            continue
        below = all_cells_by_z.get(nd["z"] - 1, set())
        sup = sum(1 for pt in nd["cells"] if pt in below)
        if sup == 0:
            if nd["id"].startswith("chassis["):
                codes.add("CHASSIS_UNSUPPORTED")
            else:
                codes.add("FLOATING")
            errors.append(f"FLOATING: {nd['id']} '{nd['label']}' has 0 support on z={nd['z'] - 1}.")
        elif sup == 1:
            warnings.append(f"weak_support: {nd['id']} '{nd['label']}' rests on only 1 stud.")

    occ_to_nodes = {}
    for idx, nd in enumerate(nodes):
        for pt in nd["cells"]:
            occ_to_nodes.setdefault((pt[0], pt[1], nd["z"]), []).append(idx)

    adj = [set() for _ in nodes]
    for idx, nd in enumerate(nodes):
        if nd["z"] == 0:
            continue
        for pt in nd["cells"]:
            for below_idx in occ_to_nodes.get((pt[0], pt[1], nd["z"] - 1), ()):
                adj[idx].add(below_idx)
                adj[below_idx].add(idx)

    visited = set()
    components = 0
    for i in range(len(nodes)):
        if i in visited:
            continue
        components += 1
        q = deque([i])
        visited.add(i)
        while q:
            u = q.popleft()
            for v in adj[u]:
                if v not in visited:
                    visited.add(v)
                    q.append(v)

    if components > 1:
        codes.add("DETACHED")
        errors.append(f"DETACHED: model has {components} disconnected 3D regions (add z=1 bridge across seams).")

    return errors, warnings, codes, components


def check_budget_and_inventory(payload, level, wheel_count, catalog):
    warnings = []
    inv = payload.get("defaultInventory") or catalog.get("defaultInventory", {})
    if "wheel" in inv and inv["wheel"] < wheel_count:
        warnings.append(f"defaultInventory.wheel ({inv['wheel']}) < mounted wheels ({wheel_count}).")
    return warnings


def run_preflight_checks(payload, catalog_path="references/brick-catalog.json"):
    catalog = json.loads(Path(catalog_path).read_text(encoding="utf-8"))
    schema_errors = validate_payload_schema(payload)
    if schema_errors:
        return {
            "ok": False,
            "errorCodes": ["SCHEMA_INVALID"],
            "errors": schema_errors,
            "warnings": [],
            "stats": {"levels": 0, "wheels": 0, "components": 0},
        }

    errors = []
    warnings = []
    code_set = set()
    total_wheels = 0
    max_comps = 0
    for li, lv in enumerate(payload["levels"]):
        warnings.extend([f"L{li}: {w}" for w in check_colors_and_snap_risks(lv, catalog)])
        ch_err, ch_codes, wc = check_chassis_and_wheels(lv)
        errors.extend([f"L{li}: {e}" for e in ch_err])
        code_set.update(ch_codes)
        total_wheels += wc
        c_err, c_warn, c_codes, comps = check_connectivity_and_support(lv)
        errors.extend([f"L{li}: {e}" for e in c_err])
        warnings.extend([f"L{li}: {w}" for w in c_warn])
        code_set.update(c_codes)
        if comps > max_comps:
            max_comps = comps
        warnings.extend([f"L{li}: {w}" for w in check_budget_and_inventory(payload, lv, wc, catalog)])

    return {
        "ok": len(errors) == 0,
        "errorCodes": sorted(code_set),
        "errors": errors,
        "warnings": warnings,
        "stats": {"levels": len(payload["levels"]), "wheels": total_wheels, "components": max_comps},
    }
```
