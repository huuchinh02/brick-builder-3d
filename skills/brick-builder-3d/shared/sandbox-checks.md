# Sandbox Deterministic Checks (Full Post-Pack Python, v1.8.2)

<!--
PARITY NOTE: 1:1 stdlib-only Python port of js/packer-core.js.
Whenever validation, packing, connectivity, chassis clearance, or error-code
rules change in js/packer-core.js, update this file to match and run
`npm run test:parity` (must pass 20/20 with WEB === CLI === PY exact parity).
-->

On Gemini Cloud Sandbox (where `.mjs`/`.js` files are excluded from the skill zip), run `run_preflight_checks(payload)` directly in Python immediately after generating JSON and before replying to the user:

- If `ok` is `True`: **always save a downloadable `.json` file** (e.g., `<model-slug>.json`) for direct `Import .json` on the Web Viewer, and also output the JSON block.
- If `ok` is `False`: use `errorCodes` and `errors` to self-repair the JSON and re-run (**maximum 5 iterations**). If still failing after 5 attempts, stop and ask the user to clarify the description or adjust dimensions / `maxBricks`.
- If no sandbox is available: warn once, do at most 1 self-review round, and return only a copiable JSON block (only create a `.json` file when explicitly requested).

Standardized `errorCodes`: `SCHEMA_INVALID`, `FLOATING`, `DETACHED`, `ORPHAN_1X1`, `OVERLAP`, `CHASSIS_UNSUPPORTED`, `CHASSIS_OVERLAP`, `BOX_CHASSIS_OVERLAP`, `AXLE_CLEARANCE`.

```python
import json
import math
from collections import deque
from pathlib import Path

DIRS = ((1, 0), (-1, 0), (0, 1), (0, -1))


def to_int(v, fallback=0):
    try:
        n = float(v)
        return round(n) if math.isfinite(n) else fallback
    except Exception:
        return fallback


def is_finite_number(val):
    return isinstance(val, (int, float)) and not isinstance(val, bool) and math.isfinite(val)


def hex_to_rgb(hx):
    n = int(hx.lstrip("#"), 16)
    return ((n >> 16) & 255, (n >> 8) & 255, n & 255)


def snap_color_for_type(btype, desired, catalog):
    allowed = catalog["catalog"][btype]["allowed"]
    if desired in allowed:
        return desired
    colors = catalog["colors"]
    target = hex_to_rgb(colors.get(desired, colors["coral"])["hex"])
    best = allowed[0]
    best_dist = float("inf")
    for c in allowed:
        rgb = hex_to_rgb(colors[c]["hex"])
        d = (rgb[0] - target[0]) ** 2 + (rgb[1] - target[1]) ** 2 + (rgb[2] - target[2]) ** 2
        if d < best_dist:
            best_dist = d
            best = c
    return best


def normalize_wheels(raw):
    if not isinstance(raw, dict):
        return {"left": True, "right": True}
    return {
        "left": bool(raw["left"]) if "left" in raw else True,
        "right": bool(raw["right"]) if "right" in raw else True,
    }


def get_chassis_clearance_cells(ch):
    cells = []
    if ch["rot"] == "x":
        for dx in range(ch["w"]):
            cells.append((ch["x"] + dx, ch["y"] - 1, ch["z"], "left"))
            cells.append((ch["x"] + dx, ch["y"] + ch["d"], ch["z"], "right"))
    else:
        for dy in range(ch["d"]):
            cells.append((ch["x"] - 1, ch["y"] + dy, ch["z"], "left"))
            cells.append((ch["x"] + ch["w"], ch["y"] + dy, ch["z"], "right"))
    return cells


def count_chassis_wheels(bricks):
    total = 0
    for br in bricks:
        if br["type"] == "chassis-2x6":
            w = normalize_wheels(br.get("wheels"))
            if w["left"]:
                total += 2
            if w["right"]:
                total += 2
    return total


def validate_payload(obj, catalog):
    warnings = []
    if not isinstance(obj, dict):
        return {"ok": False, "error": "Payload must be a JSON object.", "warnings": warnings}
    levels = obj.get("levels")
    if not isinstance(levels, list) or len(levels) == 0:
        return {"ok": False, "error": "Missing or empty 'levels' array.", "warnings": warnings}
    if obj.get("maxBricks") is not None:
        if not is_finite_number(obj["maxBricks"]) or obj["maxBricks"] < 0:
            return {"ok": False, "error": "Top-level 'maxBricks' must be a non-negative number.", "warnings": warnings}
    colors = catalog["colors"]
    for li, lv in enumerate(levels):
        if not isinstance(lv, dict):
            return {"ok": False, "error": f"levels[{li}] must be an object.", "warnings": warnings}
        if lv.get("maxBricks") is not None:
            if not is_finite_number(lv["maxBricks"]) or lv["maxBricks"] < 0:
                return {"ok": False, "error": f"levels[{li}].maxBricks must be a non-negative number.", "warnings": warnings}
        if "boxes" in lv and not isinstance(lv["boxes"], list):
            return {"ok": False, "error": f"levels[{li}].boxes must be an array.", "warnings": warnings}
        if "chassis" in lv and lv["chassis"] is not None and not isinstance(lv["chassis"], list):
            return {"ok": False, "error": f"levels[{li}].chassis must be an array.", "warnings": warnings}
        boxes = lv["boxes"] if isinstance(lv.get("boxes"), list) else []
        chassis = lv["chassis"] if isinstance(lv.get("chassis"), list) else []
        if len(boxes) == 0 and len(chassis) == 0:
            return {"ok": False, "error": f"levels[{li}] has no boxes or chassis.", "warnings": warnings}
        for bi, b in enumerate(boxes):
            if not isinstance(b, dict):
                return {"ok": False, "error": f"levels[{li}].boxes[{bi}] must be an object.", "warnings": warnings}
            for k in ("x", "y", "z"):
                if not is_finite_number(b.get(k)):
                    return {"ok": False, "error": f"levels[{li}].boxes[{bi}].{k} must be a finite number.", "warnings": warnings}
            for k in ("w", "d", "h"):
                if not is_finite_number(b.get(k)) or b[k] <= 0:
                    return {"ok": False, "error": f"levels[{li}].boxes[{bi}].{k} must be > 0.", "warnings": warnings}
            if b["z"] < 0:
                return {"ok": False, "error": f"levels[{li}].boxes[{bi}].z must be >= 0.", "warnings": warnings}
            col = b.get("color")
            if col == "grey":
                warnings.append(f'levels[{li}].boxes[{bi}] uses color "grey" (wheel-only).')
            elif col and col not in colors:
                warnings.append(f'levels[{li}].boxes[{bi}] uses unknown color "{col}".')
        for ci, ch in enumerate(chassis):
            if not isinstance(ch, dict):
                return {"ok": False, "error": f"levels[{li}].chassis[{ci}] must be an object.", "warnings": warnings}
            for k in ("x", "y", "z"):
                if not is_finite_number(ch.get(k)):
                    return {"ok": False, "error": f"levels[{li}].chassis[{ci}].{k} must be a finite number.", "warnings": warnings}
            if ch["z"] < 0:
                return {"ok": False, "error": f"levels[{li}].chassis[{ci}].z must be >= 0.", "warnings": warnings}
            if "wheels" in ch and ch["wheels"] is not None:
                w = ch["wheels"]
                if not isinstance(w, dict):
                    return {"ok": False, "error": f"levels[{li}].chassis[{ci}].wheels must be an object.", "warnings": warnings}
                for side in ("left", "right"):
                    if side in w and not isinstance(w[side], bool):
                        return {"ok": False, "error": f"levels[{li}].chassis[{ci}].wheels.{side} must be boolean.", "warnings": warnings}
    return {"ok": True, "error": None, "warnings": warnings}


def get_layer_dominant_orient(layer_bricks):
    area_x = 0
    area_y = 0
    for br in layer_bricks:
        if br["w"] > br["d"]:
            area_x += br["w"] * br["d"]
        elif br["d"] > br["w"]:
            area_y += br["w"] * br["d"]
    if area_x > area_y:
        return "x"
    if area_y > area_x:
        return "y"
    return None


def compute_connectivity(bricks, occ):
    if not bricks:
        return {"detachedIds": set(), "componentCount": 0}
    adj = {br["id"]: set() for br in bricks}
    by_id = {br["id"]: br for br in bricks}
    for br in bricks:
        if br["z"] == 0:
            continue
        for dx in range(br["w"]):
            for dy in range(br["d"]):
                below_id = occ.get((br["x"] + dx, br["y"] + dy, br["z"] - 1))
                if below_id is not None and below_id in adj:
                    adj[br["id"]].add(below_id)
                    adj[below_id].add(br["id"])
    visited = set()
    comps = []
    for br in bricks:
        bid = br["id"]
        if bid in visited:
            continue
        comp = []
        q = deque([bid])
        visited.add(bid)
        while q:
            cur = q.popleft()
            comp.append(by_id[cur])
            for nxt in adj[cur]:
                if nxt not in visited:
                    visited.add(nxt)
                    q.append(nxt)
        comps.append(comp)
    comps.sort(key=lambda c: (-len(c), -sum(b["w"] * b["d"] for b in c)))
    detached_ids = set()
    for comp in comps[1:]:
        for br in comp:
            detached_ids.add(br["id"])
    return {"detachedIds": detached_ids, "componentCount": len(comps)}


def _shapes_for_layer(preferred_orient):
    horiz = [
        ("2x6", 6, 2), ("2x6", 2, 6),
        ("2x4", 4, 2), ("2x4", 2, 4),
        ("2x2", 2, 2),
        ("1x2", 2, 1), ("1x2", 1, 2),
    ]
    vert = [
        ("2x6", 2, 6), ("2x6", 6, 2),
        ("2x4", 2, 4), ("2x4", 4, 2),
        ("2x2", 2, 2),
        ("1x2", 1, 2), ("1x2", 2, 1),
    ]
    return vert if preferred_orient == "y" else horiz


def pack_level_once(level, payload, inventory, catalog, options):
    force_compact = bool(options.get("forceCompact"))
    flip_orient = bool(options.get("flipOrient"))
    ignore_color = bool(options.get("ignoreColor"))
    lookahead_mode = options.get("lookahead", "none")
    prefer_small_bridge = bool(options.get("preferSmallBridge"))
    stripe_mode = options.get("stripeMode")

    colors = catalog["colors"]
    cat = catalog["catalog"]
    raw_by_z = {}
    chassis_by_z = {}
    chassis_cells = set()
    placed_occ = {}
    brick_by_id = {}
    bricks = []
    remaining = dict(inventory)
    warnings = []
    chassis_issues = []
    chassis_clearance_errors = []
    silent_snap_count = 0
    grey_box_count = 0
    unknown_box_color_count = 0
    shortage_count = 0
    max_z = 0

    for ch in (level.get("chassis") if isinstance(level.get("chassis"), list) else []):
        if not isinstance(ch, dict):
            continue
        rot = "y" if ch.get("rot") == "y" else "x"
        w, d = (6, 2) if rot == "x" else (2, 6)
        x = to_int(ch.get("x"), 0)
        y = to_int(ch.get("y"), 0)
        z = max(0, to_int(ch.get("z"), 0))
        overlap = any((x + dx, y + dy, z) in chassis_cells for dx in range(w) for dy in range(d))
        if overlap:
            chassis_issues.append({"kind": "chassis_overlap", "x": x, "y": y, "z": z})
            continue
        for dx in range(w):
            for dy in range(d):
                chassis_cells.add((x + dx, y + dy, z))
        chassis_by_z.setdefault(z, []).append({
            "x": x, "y": y, "z": z, "w": w, "d": d, "rot": rot,
            "color": ch.get("color") or "teal",
            "part": ch.get("part") or "Chassis 2x6",
            "wheels": normalize_wheels(ch.get("wheels")),
        })
        if z > max_z:
            max_z = z

    for b in (level.get("boxes") if isinstance(level.get("boxes"), list) else []):
        if not isinstance(b, dict):
            continue
        bx = to_int(b.get("x"), 0)
        by = to_int(b.get("y"), 0)
        bz = max(0, to_int(b.get("z"), 0))
        bw = max(1, to_int(b.get("w"), 1))
        bd = max(1, to_int(b.get("d"), 1))
        bh = max(1, to_int(b.get("h"), 1))
        col = b.get("color")
        if col == "grey":
            grey_box_count += 1
            col = "coral"
        elif col not in colors:
            unknown_box_color_count += 1
            col = "coral"
        part = b.get("part") or "Box"
        for dz in range(bh):
            z = bz + dz
            z_map = raw_by_z.setdefault(z, {})
            for dy in range(bd):
                y = by + dy
                for dx in range(bw):
                    x = bx + dx
                    k = (x, y, z)
                    if k not in chassis_cells:
                        z_map[k] = {"x": x, "y": y, "z": z, "color": col, "part": part}
                        if z > max_z:
                            max_z = z
                    else:
                        chassis_issues.append({"kind": "box_chassis_overlap", "x": x, "y": y, "z": z, "part": part})

    next_occ_xy = {}
    for z in range(max_z):
        s = set()
        for c in raw_by_z.get(z + 1, {}).values():
            s.add((c["x"], c["y"]))
        for ch in chassis_by_z.get(z + 1, []):
            for dx in range(ch["w"]):
                for dy in range(ch["d"]):
                    s.add((ch["x"] + dx, ch["y"] + dy))
        if s:
            next_occ_xy[z] = s

    pruned_disconnected = 0
    pruned_orphans = 0
    color_to_id = {}
    id_to_color = []
    part_to_id = {}
    id_to_part = []

    def intern_color(c):
        if c not in color_to_id:
            color_to_id[c] = len(id_to_color)
            id_to_color.append(c)
        return color_to_id[c]

    def intern_part(p):
        if p not in part_to_id:
            part_to_id[p] = len(id_to_part)
            id_to_part.append(p)
        return part_to_id[p]

    for z in range(max_z + 1):
        prev_layer_bricks = [br for br in bricks if br["z"] == z - 1] if z > 0 else []
        prev_dom_orient = get_layer_dominant_orient(prev_layer_bricks) if z > 0 else None
        prev_footprints = {(pb["x"], pb["y"], pb["w"], pb["d"]) for pb in prev_layer_bricks}
        preferred_orient = ("y" if prev_dom_orient == "x" else ("x" if prev_dom_orient == "y" else ("x" if z % 2 == 0 else "y")))
        if flip_orient:
            preferred_orient = "y" if preferred_orient == "x" else "x"

        for ch in chassis_by_z.get(z, []):
            sup = 0
            below_ids = set()
            for dx in range(ch["w"]):
                for dy in range(ch["d"]):
                    if z == 0:
                        sup += 1
                    else:
                        bid = placed_occ.get((ch["x"] + dx, ch["y"] + dy, z - 1))
                        if bid is not None:
                            sup += 1
                            below_ids.add(bid)
            if z > 0 and sup == 0:
                chassis_issues.append({"kind": "chassis_unsupported", "x": ch["x"], "y": ch["y"], "z": z})
                continue
            allowed_ch = cat["chassis-2x6"]["allowed"]
            col = snap_color_for_type("chassis-2x6", ch["color"], catalog)
            if ch["color"] not in allowed_ch:
                silent_snap_count += 1
            if remaining.get("chassis-2x6", 0) > 0:
                remaining["chassis-2x6"] -= 1
            else:
                shortage_count += 1
            bid = len(bricks) + 1
            ch_brick = {
                "id": bid, "type": "chassis-2x6",
                "x": ch["x"], "y": ch["y"], "z": z, "w": ch["w"], "d": ch["d"],
                "rot": ch["rot"], "color": col, "part": ch["part"],
                "wheels": normalize_wheels(ch["wheels"]),
                "bridgeCount": len(below_ids) if z > 0 else 0,
            }
            bricks.append(ch_brick)
            brick_by_id[bid] = ch_brick
            for dx in range(ch["w"]):
                for dy in range(ch["d"]):
                    placed_occ[(ch["x"] + dx, ch["y"] + dy, z)] = bid

        z_raw = raw_by_z.get(z)
        if not z_raw:
            continue

        sorted_cells = sorted(z_raw.values(), key=lambda v: (v["y"], v["x"]))
        layer_map = {}
        for v in sorted_cells:
            ck = (v["x"], v["y"], z)
            if ck not in placed_occ:
                layer_map[ck] = v
        if not layer_map:
            continue

        def is_sup(cx, cy):
            return z == 0 or (cx, cy, z - 1) in placed_occ

        # Expand isolated 1x1 cells deterministically if possible
        for cell in list(layer_map.values()):
            ck = (cell["x"], cell["y"], z)
            if ck not in layer_map:
                continue
            if any((cell["x"] + dx, cell["y"] + dy, z) in layer_map for dx, dy in DIRS):
                continue
            candidates = [
                (cell["x"] + dx, cell["y"] + dy)
                for dx, dy in DIRS
                if (cell["x"] + dx, cell["y"] + dy, z) not in layer_map
                and (cell["x"] + dx, cell["y"] + dy, z) not in placed_occ
            ]
            expanded = False
            sup_nbr = next(((nx, ny) for nx, ny in candidates if is_sup(nx, ny)), None)
            if sup_nbr is not None:
                nx, ny = sup_nbr
                layer_map[(nx, ny, z)] = {"x": nx, "y": ny, "z": z, "color": cell["color"], "part": cell["part"]}
                expanded = True
            elif is_sup(cell["x"], cell["y"]) and candidates:
                nx, ny = candidates[0]
                layer_map[(nx, ny, z)] = {"x": nx, "y": ny, "z": z, "color": cell["color"], "part": cell["part"]}
                expanded = True
            if not expanded:
                del layer_map[ck]
                pruned_orphans += 1

        # Prune cells unreachable from supported anchors at z > 0
        if z > 0 and layer_map:
            reachable = set()
            q = deque()
            for ck, cell in layer_map.items():
                if is_sup(cell["x"], cell["y"]):
                    reachable.add(ck)
                    q.append(cell)
            while q:
                cur = q.popleft()
                for dx, dy in DIRS:
                    nk = (cur["x"] + dx, cur["y"] + dy, z)
                    if nk in layer_map and nk not in reachable:
                        reachable.add(nk)
                        q.append(layer_map[nk])
            for ck in list(layer_map.keys()):
                if ck not in reachable:
                    del layer_map[ck]
                    pruned_disconnected += 1

        if not layer_map:
            continue

        xs = [c["x"] for c in layer_map.values()]
        ys = [c["y"] for c in layer_map.values()]
        l_min_x, l_max_x = min(xs), max(xs)
        l_min_y, l_max_y = min(ys), max(ys)
        gw = l_max_x - l_min_x + 1
        gh = l_max_y - l_min_y + 1
        gsize = gw * gh
        next_xy = next_occ_xy.get(z)
        has_next = bool(next_xy)
        shapes = _shapes_for_layer(preferred_orient)

        rem_grid = [0] * gsize
        sup_id_grid = [-1] * gsize
        next_grid = [0] * gsize
        color_id_grid = [0] * gsize
        part_id_grid = [0] * gsize
        active_indices = []
        layer_next_count = 0
        unsup_total = 0

        for c in sorted(layer_map.values(), key=lambda v: (v["y"], v["x"])):
            gx = c["x"] - l_min_x
            gy = c["y"] - l_min_y
            idx = gy * gw + gx
            rem_grid[idx] = 1
            color_id_grid[idx] = intern_color(c["color"])
            part_id_grid[idx] = intern_part(c["part"])
            active_indices.append(idx)
            if z == 0:
                sup_id_grid[idx] = 0
            else:
                bid = placed_occ.get((c["x"], c["y"], z - 1))
                if bid is not None:
                    sup_id_grid[idx] = bid
                else:
                    unsup_total += 1
            if has_next and (c["x"], c["y"]) in next_xy:
                next_grid[idx] = 1
                layer_next_count += 1

        layer_has_next_overlap = has_next and layer_next_count > 0
        rem_count = len(active_indices)

        def commit_brick(s_type, x0, y0, w, d, c_list, below_len):
            nonlocal silent_snap_count, shortage_count, unsup_total, layer_next_count, rem_count
            cc = {}
            pc = {}
            for idx in c_list:
                cid = color_id_grid[idx]
                pid = part_id_grid[idx]
                cc[cid] = cc.get(cid, 0) + 1
                pc[pid] = pc.get(pid, 0) + 1
            dom_cid = max(cc.items(), key=lambda kv: kv[1])[0]
            dom_pid = max(pc.items(), key=lambda kv: kv[1])[0]
            dom_color = id_to_color[dom_cid]
            dom_part = id_to_part[dom_pid]
            allowed = cat[s_type]["allowed"]
            real_color = snap_color_for_type(s_type, dom_color, catalog)
            if dom_color not in allowed:
                silent_snap_count += 1
            if remaining.get(s_type, 0) > 0:
                remaining[s_type] -= 1
            else:
                shortage_count += 1
            bid = len(bricks) + 1
            br = {
                "id": bid, "type": s_type,
                "x": x0, "y": y0, "z": z, "w": w, "d": d,
                "rot": "x" if w >= d else "y", "color": real_color, "part": dom_part,
                "bridgeCount": below_len if z > 0 else 0,
            }
            bricks.append(br)
            brick_by_id[bid] = br
            for idx in c_list:
                rem_grid[idx] = 0
                if z > 0 and sup_id_grid[idx] < 0:
                    unsup_total -= 1
                if layer_has_next_overlap and next_grid[idx]:
                    layer_next_count -= 1
                cy = idx // gw
                cx = idx - cy * gw
                placed_occ[(l_min_x + cx, l_min_y + cy, z)] = bid
                rem_count -= 1

        if stripe_mode:
            if stripe_mode in ("alt-x", "bond-x"):
                band_orient = "x" if stripe_mode == "bond-x" else ("x" if z % 2 == 0 else "y")
            elif stripe_mode == "bond-y":
                band_orient = "y"
            elif stripe_mode == "alt-y":
                band_orient = "y" if z % 2 == 0 else "x"
            else:
                band_orient = stripe_mode

            def try_stripe(gx0, gy0, s_type, w, d):
                if gx0 < 0 or gy0 < 0 or gx0 + w > gw or gy0 + d > gh:
                    return False
                sup_cnt = 0
                below_ids = set()
                clist = []
                for dx in range(w):
                    for dy in range(d):
                        idx = (gy0 + dy) * gw + (gx0 + dx)
                        if not rem_grid[idx]:
                            return False
                        clist.append(idx)
                        if z == 0:
                            sup_cnt += 1
                        else:
                            bid = sup_id_grid[idx]
                            if bid >= 0:
                                sup_cnt += 1
                                below_ids.add(bid)
                if z > 0 and sup_cnt == 0:
                    return False
                commit_brick(s_type, l_min_x + gx0, l_min_y + gy0, w, d, clist, len(below_ids))
                return True

            band_specs = (
                [("2x6", 6, 2), ("2x4", 4, 2), ("2x2", 2, 2), ("1x2", 1, 2)]
                if band_orient == "x"
                else [("2x6", 2, 6), ("2x4", 2, 4), ("2x2", 2, 2), ("1x2", 2, 1)]
            )
            is_bond = stripe_mode in ("bond-x", "bond-y")
            bond_shift = is_bond and (z % 2 == 1)
            if band_orient == "x":
                y_start = 1 if bond_shift else 0
                if bond_shift:
                    gx = 0
                    while gx < gw:
                        if not rem_grid[gx]:
                            gx += 1
                            continue
                        gx += 2 if try_stripe(gx, 0, "1x2", 2, 1) else 1
                gy = y_start
                while gy + 1 < gh:
                    gx = 0
                    if bond_shift:
                        run = 0
                        while gx + run < gw and rem_grid[gy * gw + gx + run] and rem_grid[(gy + 1) * gw + gx + run]:
                            run += 1
                        if run >= 6 and run % 2 == 0 and try_stripe(gx, gy, "2x4", 4, 2):
                            gx += 4
                    elif stripe_mode == "x" and (z % 2 == 1) and ((gy >> 1) % 2 == 0):
                        run = 0
                        while gx + run < gw and rem_grid[gy * gw + gx + run] and rem_grid[(gy + 1) * gw + gx + run]:
                            run += 1
                        if run >= 8 and run % 2 == 0 and try_stripe(gx, gy, "2x2", 2, 2):
                            gx += 2
                    while gx < gw:
                        if not rem_grid[gy * gw + gx] or not rem_grid[(gy + 1) * gw + gx]:
                            gx += 1
                            continue
                        placed = False
                        for st, sw, sd in band_specs:
                            if try_stripe(gx, gy, st, sw, sd):
                                gx += sw
                                placed = True
                                break
                        if not placed:
                            gx += 1
                    gy += 2
                if bond_shift and ((gh - y_start) % 2 == 1):
                    gy_last = gh - 1
                    gx = 0
                    while gx < gw:
                        if not rem_grid[gy_last * gw + gx]:
                            gx += 1
                            continue
                        gx += 2 if try_stripe(gx, gy_last, "1x2", 2, 1) else 1
            else:
                x_start = 1 if bond_shift else 0
                if bond_shift:
                    gy = 0
                    while gy < gh:
                        if not rem_grid[gy * gw]:
                            gy += 1
                            continue
                        gy += 2 if try_stripe(0, gy, "1x2", 1, 2) else 1
                gx = x_start
                while gx + 1 < gw:
                    gy = 0
                    if bond_shift:
                        run = 0
                        while gy + run < gh and rem_grid[(gy + run) * gw + gx] and rem_grid[(gy + run) * gw + gx + 1]:
                            run += 1
                        if run >= 6 and run % 2 == 0 and try_stripe(gx, gy, "2x4", 2, 4):
                            gy += 4
                    elif stripe_mode == "y" and (z % 2 == 1) and ((gx >> 1) % 2 == 0):
                        run = 0
                        while gy + run < gh and rem_grid[(gy + run) * gw + gx] and rem_grid[(gy + run) * gw + gx + 1]:
                            run += 1
                        if run >= 8 and run % 2 == 0 and try_stripe(gx, gy, "2x2", 2, 2):
                            gy += 2
                    while gy < gh:
                        if not rem_grid[gy * gw + gx] or not rem_grid[gy * gw + gx + 1]:
                            gy += 1
                            continue
                        placed = False
                        for st, sw, sd in band_specs:
                            if try_stripe(gx, gy, st, sw, sd):
                                gy += sd
                                placed = True
                                break
                        if not placed:
                            gy += 1
                    gx += 2
                if bond_shift and ((gw - x_start) % 2 == 1):
                    gx_last = gw - 1
                    gy = 0
                    while gy < gh:
                        if not rem_grid[gy * gw + gx_last]:
                            gy += 1
                            continue
                        gy += 2 if try_stripe(gx_last, gy, "1x2", 1, 2) else 1

            all_specs = (
                [("2x6", 6, 2), ("2x4", 4, 2), ("2x6", 2, 6), ("2x4", 2, 4), ("2x2", 2, 2), ("1x2", 2, 1), ("1x2", 1, 2)]
                if band_orient == "x"
                else [("2x6", 2, 6), ("2x4", 2, 4), ("2x6", 6, 2), ("2x4", 4, 2), ("2x2", 2, 2), ("1x2", 1, 2), ("1x2", 2, 1)]
            )
            progressed = True
            while rem_count > 0 and progressed:
                progressed = False
                for idx in active_indices:
                    if rem_count <= 0:
                        break
                    if not rem_grid[idx]:
                        continue
                    gy0 = idx // gw
                    gx0 = idx - gy0 * gw
                    for st, sw, sd in all_specs:
                        if try_stripe(gx0, gy0, st, sw, sd):
                            progressed = True
                            break
        else:
            vis_buf = [0] * gsize
            vis_stamp = 0
            nbr_seen = [0] * gsize
            nbr_stamp = 0
            while rem_count > 0:
                best = None
                for start_idx in active_indices:
                    if not rem_grid[start_idx]:
                        continue
                    gy0 = start_idx // gw
                    gx0 = start_idx - gy0 * gw
                    x0 = l_min_x + gx0
                    y0 = l_min_y + gy0
                    first_color = color_id_grid[start_idx]
                    for s_type, sw, sd in shapes:
                        if gx0 + sw > gw or gy0 + sd > gh:
                            continue
                        all_in = True
                        sup_cnt = 0
                        unsup_cov = 0
                        next_ov = 0
                        below_ids = []
                        below_set = set()
                        clist = []
                        same_color = True
                        for dx in range(sw):
                            gx = gx0 + dx
                            for dy in range(sd):
                                idx = (gy0 + dy) * gw + gx
                                if not rem_grid[idx]:
                                    all_in = False
                                    break
                                clist.append(idx)
                                if color_id_grid[idx] != first_color:
                                    same_color = False
                                if layer_has_next_overlap and next_grid[idx]:
                                    next_ov += 1
                                if z == 0:
                                    sup_cnt += 1
                                else:
                                    bid = sup_id_grid[idx]
                                    if bid >= 0:
                                        sup_cnt += 1
                                        if bid not in below_set:
                                            below_set.add(bid)
                                            below_ids.append(bid)
                                    else:
                                        unsup_cov += 1
                            if not all_in:
                                break
                        if not all_in or (z > 0 and sup_cnt == 0):
                            continue

                        for idx in clist:
                            rem_grid[idx] = 0

                        nbr_stamp = (nbr_stamp + 1) & 0xFF
                        if nbr_stamp == 0:
                            nbr_seen = [0] * gsize
                            nbr_stamp = 1
                        isolated_after = 0
                        for c_idx in clist:
                            cy = c_idx // gw
                            cx = c_idx - cy * gw
                            for dx, dy in DIRS:
                                nx, ny = cx + dx, cy + dy
                                if nx < 0 or nx >= gw or ny < 0 or ny >= gh:
                                    continue
                                n_idx = ny * gw + nx
                                if not rem_grid[n_idx] or nbr_seen[n_idx] == nbr_stamp:
                                    continue
                                nbr_seen[n_idx] = nbr_stamp
                                free_n = 0
                                if nx > 0 and rem_grid[n_idx - 1]:
                                    free_n += 1
                                if nx + 1 < gw and rem_grid[n_idx + 1]:
                                    free_n += 1
                                if ny > 0 and rem_grid[n_idx - gw]:
                                    free_n += 1
                                if ny + 1 < gh and rem_grid[n_idx + gw]:
                                    free_n += 1
                                if free_n == 0:
                                    isolated_after += 1

                        floating_after = 0
                        if z > 0 and (unsup_total - unsup_cov) > 0:
                            if vis_stamp >= 60000:
                                vis_buf = [0] * gsize
                                vis_stamp = 0
                            vis_stamp += 1
                            safe_stamp = vis_stamp
                            for c_idx in clist:
                                cy = c_idx // gw
                                cx = c_idx - cy * gw
                                for dx, dy in DIRS:
                                    nx, ny = cx + dx, cy + dy
                                    if nx < 0 or nx >= gw or ny < 0 or ny >= gh:
                                        continue
                                    n_idx = ny * gw + nx
                                    if not rem_grid[n_idx] or sup_id_grid[n_idx] >= 0 or vis_buf[n_idx] >= safe_stamp:
                                        continue
                                    vis_stamp += 1
                                    cur_stamp = vis_stamp
                                    bq = [n_idx]
                                    qh = 0
                                    found_sup = False
                                    vis_buf[n_idx] = cur_stamp
                                    while qh < len(bq) and not found_sup:
                                        q_idx = bq[qh]
                                        qh += 1
                                        qy = q_idx // gw
                                        qx = q_idx - qy * gw
                                        for ddx, ddy in DIRS:
                                            mx, my = qx + ddx, qy + ddy
                                            if mx < 0 or mx >= gw or my < 0 or my >= gh:
                                                continue
                                            m = my * gw + mx
                                            if rem_grid[m]:
                                                if sup_id_grid[m] >= 0 or vis_buf[m] == safe_stamp:
                                                    found_sup = True
                                                    break
                                                if vis_buf[m] != cur_stamp:
                                                    vis_buf[m] = cur_stamp
                                                    bq.append(m)
                                    if found_sup:
                                        for m in bq:
                                            vis_buf[m] = safe_stamp
                                    else:
                                        floating_after += len(bq)

                        for idx in clist:
                            rem_grid[idx] = 1

                        area = sw * sd
                        unbridged = (area - next_ov) if layer_has_next_overlap else 0
                        in_stock = remaining.get(s_type, 0) > 0
                        is_non_sq = sw != sd
                        shape_orient = "x" if sw > sd else ("y" if sd > sw else None)
                        if not is_non_sq or shape_orient != preferred_orient:
                            cross_bonus = 0
                        elif force_compact:
                            cross_bonus = 32 if s_type == "2x6" else (26 if s_type == "2x4" else 0)
                        else:
                            cross_bonus = 55 if s_type == "2x6" else (48 if s_type == "2x4" else 8)
                        below_len = len(below_ids)
                        bridge_bonus = below_len * 28 + (45 if below_len >= 2 else 0)
                        same_fp = z > 0 and (x0, y0, sw, sd) in prev_footprints
                        same_fp_pen = ((-18 if force_compact else -20) if s_type == "2x2" else (-26 if force_compact else -40)) if same_fp else 0
                        aligned_pen = 0
                        if z > 0 and is_non_sq and below_len == 1 and not same_fp:
                            bb = brick_by_id.get(below_ids[0])
                            if bb is not None:
                                if (bb["x"] == x0 and bb["x"] + bb["w"] == x0 + sw) if sw > sd else (bb["y"] == y0 and bb["y"] + bb["d"] == y0 + sd):
                                    aligned_pen = -18

                        la_score = 0
                        if lookahead_mode != "none" and layer_has_next_overlap:
                            if lookahead_mode == "hook":
                                if 0 < next_ov <= 2 and unbridged > 0:
                                    la_score = 220
                                elif next_ov > 2 and unbridged > 0:
                                    la_score = 80
                                elif next_ov == 0:
                                    la_score = -220
                            else:
                                if next_ov > 0 and unbridged > 0:
                                    la_score = 120
                                elif next_ov == 0:
                                    la_score = -180

                        sb_bonus = 75 if (prefer_small_bridge and z > 0 and s_type == "2x4") else 0
                        score = (
                            -floating_after * 1500
                            - isolated_after * 1400
                            + unsup_cov * 160
                            + la_score
                            + sb_bonus
                            + (40 if sup_cnt >= 2 else 0)
                            + bridge_bonus
                            + cross_bonus
                            + same_fp_pen
                            + aligned_pen
                            + area * (34 if force_compact else 18)
                            + (65 if (same_color and not force_compact and not ignore_color) else 0)
                            + (20 if in_stock else 0)
                        )
                        if best is None or score > best["score"]:
                            best = {
                                "type": s_type, "x0": x0, "y0": y0, "w": sw, "d": sd,
                                "covered": clist, "score": score,
                                "bridge_len": below_len if z > 0 else 0,
                            }
                if best is None:
                    break
                commit_brick(best["type"], best["x0"], best["y0"], best["w"], best["d"], best["covered"], best["bridge_len"])

        if rem_count > 0:
            for idx in active_indices:
                if rem_grid[idx]:
                    pruned_orphans += 1

    occ = {}
    overlap_errors = 0
    for br in bricks:
        for dx in range(br["w"]):
            for dy in range(br["d"]):
                k = (br["x"] + dx, br["y"] + dy, br["z"])
                if k in occ:
                    overlap_errors += 1
                occ[k] = br["id"]

    conn = compute_connectivity(bricks, occ)
    detached_count = len(conn["detachedIds"])
    component_count = conn["componentCount"]

    floating = 0
    weak = 0
    for br in bricks:
        if br["z"] == 0:
            continue
        sup = sum(1 for dx in range(br["w"]) for dy in range(br["d"]) if (br["x"] + dx, br["y"] + dy, br["z"] - 1) in occ)
        if sup == 0:
            floating += 1
        elif sup < 2:
            weak += 1

    for ch_brick in bricks:
        if ch_brick["type"] != "chassis-2x6":
            continue
        z_raw = raw_by_z.get(ch_brick["z"], {})
        z_ch = chassis_by_z.get(ch_brick["z"], [])
        for zx, zy, zz, side in get_chassis_clearance_cells(ch_brick):
            if (zx, zy, zz) in z_raw:
                chassis_clearance_errors.append({"kind": "axle_clearance", "x": zx, "y": zy, "z": zz, "side": side})
            for oc in z_ch:
                if oc["x"] == ch_brick["x"] and oc["y"] == ch_brick["y"] and oc["z"] == ch_brick["z"]:
                    continue
                if oc["x"] <= zx < oc["x"] + oc["w"] and oc["y"] <= zy < oc["y"] + oc["d"]:
                    chassis_clearance_errors.append({"kind": "axle_clearance", "x": zx, "y": zy, "z": zz, "side": side})

    wheel_count = count_chassis_wheels(bricks)
    has_explicit_wheel_inv = (
        isinstance(inventory, dict) and "wheel" in inventory
        and not (isinstance(payload.get("defaultInventory"), dict) and "wheel" not in payload["defaultInventory"])
    )
    avail_wheels = max(0, to_int(inventory.get("wheel"), 0)) if has_explicit_wheel_inv else wheel_count
    wheel_shortage = max(0, wheel_count - avail_wheels)
    if wheel_shortage > 0:
        shortage_count += wheel_shortage

    if grey_box_count > 0:
        warnings.append(f'{grey_box_count} box(es) use "grey" (wheel-only).')
    if unknown_box_color_count > 0:
        warnings.append(f"{unknown_box_color_count} box(es) use unknown color.")
    if shortage_count > 0:
        warnings.append(f"Inventory shortage: {shortage_count} piece(s).")

    layers = max((b["z"] + 1 for b in bricks), default=1)
    return {
        "bricks": bricks,
        "layers": layers,
        "warnings": warnings,
        "floating": floating,
        "weak": weak,
        "overlapErrors": overlap_errors,
        "prunedDisconnected": pruned_disconnected,
        "prunedOrphans": pruned_orphans,
        "detachedCount": detached_count,
        "componentCount": component_count,
        "chassisIssues": chassis_issues,
        "chassisClearanceErrors": chassis_clearance_errors,
        "wheelCount": wheel_count,
        "shortageCount": shortage_count,
        "overBudget": False,
        "silentSnapCount": silent_snap_count,
    }


def has_link_failure(res):
    return (
        res["floating"] > 0
        or res["detachedCount"] > 0
        or res["prunedDisconnected"] > 0
        or res["prunedOrphans"] > 0
        or res["overlapErrors"] > 0
        or len(res["chassisIssues"]) > 0
        or len(res["chassisClearanceErrors"]) > 0
    )


def _score_tuple(res, cap):
    return (
        1 if has_link_failure(res) else 0,
        res["floating"] + res["detachedCount"],
        res["prunedDisconnected"] + res["prunedOrphans"],
        1 if (cap > 0 and len(res["bricks"]) > cap) else 0,
        res["weak"],
        len(res["bricks"]),
        res["silentSnapCount"],
    )


def _is_clean(res, cap):
    return not has_link_failure(res) and not (cap > 0 and len(res["bricks"]) > cap) and res["weak"] == 0


def pack_level(level, payload, inventory, catalog):
    cap = to_int(level.get("maxBricks") or payload.get("maxBricks") or 0, 0)
    base_opts = {"forceCompact": False, "flipOrient": False, "ignoreColor": False, "lookahead": "none", "preferSmallBridge": False, "stripeMode": None}
    best = pack_level_once(level, payload, inventory, catalog, base_opts)
    if not _is_clean(best, cap):
        strategies = [
            {"forceCompact": False, "flipOrient": False, "ignoreColor": False, "lookahead": "soft", "preferSmallBridge": False, "stripeMode": None},
            {"forceCompact": False, "flipOrient": False, "ignoreColor": False, "lookahead": "hook", "preferSmallBridge": False, "stripeMode": None},
            {"forceCompact": False, "flipOrient": False, "ignoreColor": False, "lookahead": "soft", "preferSmallBridge": True, "stripeMode": None},
            {"forceCompact": True, "flipOrient": False, "ignoreColor": True, "lookahead": "none", "preferSmallBridge": False, "stripeMode": "bond-x"},
            {"forceCompact": True, "flipOrient": False, "ignoreColor": True, "lookahead": "none", "preferSmallBridge": False, "stripeMode": "bond-y"},
            {"forceCompact": True, "flipOrient": False, "ignoreColor": True, "lookahead": "none", "preferSmallBridge": False, "stripeMode": "alt-x"},
            {"forceCompact": True, "flipOrient": False, "ignoreColor": True, "lookahead": "none", "preferSmallBridge": False, "stripeMode": "alt-y"},
            {"forceCompact": True, "flipOrient": False, "ignoreColor": True, "lookahead": "none", "preferSmallBridge": False, "stripeMode": "x"},
            {"forceCompact": True, "flipOrient": False, "ignoreColor": True, "lookahead": "none", "preferSmallBridge": False, "stripeMode": "y"},
        ]
        if cap > 0 and len(best["bricks"]) > cap:
            strategies.append({"forceCompact": True, "flipOrient": False, "ignoreColor": False, "lookahead": "soft", "preferSmallBridge": False, "stripeMode": None})
        strategies.append({"forceCompact": True, "flipOrient": True, "ignoreColor": True, "lookahead": "hook", "preferSmallBridge": True, "stripeMode": None})
        for st in strategies:
            cand = pack_level_once(level, payload, inventory, catalog, st)
            if _score_tuple(cand, cap) < _score_tuple(best, cap):
                best = cand
            if _is_clean(best, cap):
                break
    if cap > 0 and len(best["bricks"]) > cap:
        best["overBudget"] = True
        best["warnings"].insert(0, f"Over budget: {len(best['bricks'])}/{cap} bricks.")
    return best


def collect_error_codes(res):
    codes = set()
    if res["floating"] > 0 or res["prunedDisconnected"] > 0:
        codes.add("FLOATING")
    if res["detachedCount"] > 0:
        codes.add("DETACHED")
    if res["prunedOrphans"] > 0:
        codes.add("ORPHAN_1X1")
    if res["overlapErrors"] > 0:
        codes.add("OVERLAP")
    for ci in res["chassisIssues"]:
        if ci["kind"] == "chassis_overlap":
            codes.add("CHASSIS_OVERLAP")
        elif ci["kind"] == "box_chassis_overlap":
            codes.add("BOX_CHASSIS_OVERLAP")
        elif ci["kind"] == "chassis_unsupported":
            codes.add("CHASSIS_UNSUPPORTED")
    if res["chassisClearanceErrors"]:
        codes.add("AXLE_CLEARANCE")
    return sorted(codes)


def run_preflight_checks(payload, catalog_path="references/brick-catalog.json"):
    catalog = json.loads(Path(catalog_path).read_text(encoding="utf-8"))
    val = validate_payload(payload, catalog)
    if not val["ok"]:
        return {
            "ok": False,
            "errorCodes": ["SCHEMA_INVALID"],
            "errors": [val["error"]],
            "warnings": val["warnings"],
            "stats": {
                "levels": 0, "bricks": 0, "wheels": 0, "layers": 0, "components": 0,
                "prunedOrphans": 0, "prunedDisconnected": 0, "overlapErrors": 0,
                "floating": 0, "weak": 0, "silentSnaps": 0, "shortageCount": 0, "overBudget": False,
            },
        }
    inv = dict(catalog.get("defaultInventory", {}))
    if isinstance(payload.get("defaultInventory"), dict):
        inv.update(payload["defaultInventory"])
    errors = []
    warnings = list(val["warnings"])
    code_set = set()
    total_bricks = total_wheels = max_layers = max_comps = 0
    total_orph = total_disc = total_ov = total_float = total_weak = total_snaps = total_short = 0
    any_over = False
    for li, lv in enumerate(payload["levels"]):
        res = pack_level(lv, payload, inv, catalog)
        total_bricks += len(res["bricks"])
        total_wheels += res["wheelCount"]
        max_layers = max(max_layers, res["layers"])
        max_comps = max(max_comps, res["componentCount"])
        total_orph += res["prunedOrphans"]
        total_disc += res["prunedDisconnected"]
        total_ov += res["overlapErrors"]
        total_float += res["floating"]
        total_weak += res["weak"]
        total_snaps += res["silentSnapCount"]
        total_short += res["shortageCount"]
        if res["overBudget"]:
            any_over = True
        for w in res["warnings"]:
            warnings.append(f"L{li}: {w}")
        if has_link_failure(res):
            lcodes = collect_error_codes(res)
            code_set.update(lcodes)
            errors.append(f"L{li}: failed with codes [{', '.join(lcodes)}]")
    return {
        "ok": len(code_set) == 0,
        "errorCodes": sorted(code_set),
        "errors": errors,
        "warnings": warnings,
        "stats": {
            "levels": len(payload["levels"]), "bricks": total_bricks, "wheels": total_wheels,
            "layers": max_layers, "components": max_comps, "prunedOrphans": total_orph,
            "prunedDisconnected": total_disc, "overlapErrors": total_ov,
            "floating": total_float, "weak": total_weak, "silentSnaps": total_snaps,
            "shortageCount": total_short, "overBudget": any_over,
        },
    }
```
