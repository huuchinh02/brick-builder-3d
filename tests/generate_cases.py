"""Generate deterministic test cases for brick-builder-3d QA audit."""

import copy
import json
import random


def box(x, y, z, w, d, h, color="coral", part="Part"):
    return {"x": x, "y": y, "z": z, "w": w, "d": d, "h": h, "color": color, "part": part}


def make_payload(title, boxes, max_bricks=60, chassis=None, inv=None, subtitle="Test"):
    return {
        "title": title,
        "subtitle": subtitle,
        "maxBricks": max_bricks,
        "defaultInventory": inv
        or {"2x6": 40, "2x4": 40, "2x2": 50, "1x2": 50, "chassis-2x6": 4},
        "levels": [
            {
                "id": "M1",
                "badge": "Test",
                "name": "Test",
                "tagline": title,
                "maxBricks": max_bricks,
                "chassis": chassis or [],
                "boxes": boxes,
            }
        ],
    }


def make_octopus_buggy():
    """Octopus original bug: z=0 12x2 strips at y=2..3 and y=6..7 with core x=3..8 declared BEFORE wings."""
    boxes = [
        # Core declared FIRST -> leaves odd/awkward 3x2 wings on both sides
        box(3, 2, 0, 6, 2, 1, "coral", "Xúc tu giữa trên"),
        box(0, 2, 0, 3, 2, 1, "coral", "Xúc tu trái trên"),
        box(9, 2, 0, 3, 2, 1, "coral", "Xúc tu phải trên"),
        box(3, 6, 0, 6, 2, 1, "coral", "Xúc tu giữa dưới"),
        box(0, 6, 0, 3, 2, 1, "coral", "Xúc tu trái dưới"),
        box(9, 6, 0, 3, 2, 1, "coral", "Xúc tu phải dưới"),
        # Middle strip y=4..5
        box(3, 4, 0, 6, 2, 1, "navy", "Đế giữa"),
        # Body bridging z=1..2
        box(3, 2, 1, 6, 6, 1, "sky", "Thân dưới"),
        box(4, 3, 2, 4, 4, 1, "magenta", "Thân giữa"),
        box(4, 3, 3, 4, 4, 1, "cream", "Đỉnh đầu"),
    ]
    return make_payload("Bạch Tuộc lỗi gốc", boxes, max_bricks=35)


def make_octopus_fixed():
    """Octopus fixed: x=0..5 then x=6..11 at y=2..3 and y=6..7, navy strip at y=4..5."""
    boxes = [
        box(0, 2, 0, 6, 2, 1, "coral", "Xúc tu trái trên"),
        box(6, 2, 0, 6, 2, 1, "coral", "Xúc tu phải trên"),
        box(0, 6, 0, 6, 2, 1, "coral", "Xúc tu trái dưới"),
        box(6, 6, 0, 6, 2, 1, "coral", "Xúc tu phải dưới"),
        box(3, 4, 0, 6, 2, 1, "navy", "Đế giữa"),
        box(3, 2, 1, 6, 6, 1, "sky", "Thân dưới"),
        box(4, 3, 2, 4, 4, 1, "magenta", "Thân giữa"),
        box(4, 3, 3, 4, 4, 1, "cream", "Đỉnh đầu"),
    ]
    return make_payload("Bạch Tuộc đã sửa", boxes, max_bricks=35)


def make_sea_reptile_100():
    """Large ~100-brick multi-layer sea reptile with flippers, dorsal spines, and jaw/teeth."""
    boxes = [
        # Long body base z=0..1 (24 x 6 core + tail)
        box(0, 4, 0, 8, 2, 2, "teal", "Đuôi sau"),
        box(8, 2, 0, 16, 6, 2, "teal", "Thân chính"),
        box(24, 3, 0, 6, 4, 2, "sky", "Cổ & Ngực"),
        box(30, 3, 0, 6, 4, 2, "coral", "Hàm dưới"),
        # Rear flippers at z=0
        box(10, 0, 0, 4, 2, 1, "navy", "Vây sau trái"),
        box(10, 8, 0, 4, 2, 1, "navy", "Vây sau phải"),
        # Front flippers at z=0 (wider)
        box(18, 0, 0, 6, 2, 1, "navy", "Vây trước trái"),
        box(18, 8, 0, 6, 2, 1, "navy", "Vây trước phải"),
        # Layer z=2 bridging everything
        box(2, 4, 2, 8, 2, 1, "sky", "Đuôi trên"),
        box(8, 2, 2, 18, 6, 1, "sky", "Lưng giữa"),
        box(10, 0, 2, 4, 2, 1, "teal", "Khớp vây sau trái"),
        box(10, 8, 2, 4, 2, 1, "teal", "Khớp vây sau phải"),
        box(18, 0, 2, 6, 2, 1, "teal", "Khớp vây trước trái"),
        box(18, 8, 2, 6, 2, 1, "teal", "Khớp vây trước phải"),
        box(26, 3, 2, 6, 4, 1, "navy", "Họng"),
        # Layer z=3 torso dome + upper jaw
        box(8, 3, 3, 18, 4, 1, "lime", "Sống lưng"),
        box(26, 3, 3, 10, 4, 1, "coral", "Hàm trên"),
        # Layer z=4 dorsal spines & head crest
        box(8, 4, 4, 2, 2, 1, "magenta", "Gai lưng 1"),
        box(12, 4, 4, 2, 2, 1, "magenta", "Gai lưng 2"),
        box(16, 4, 4, 2, 2, 1, "magenta", "Gai lưng 3"),
        box(20, 4, 4, 2, 2, 1, "magenta", "Gai lưng 4"),
        box(26, 3, 4, 6, 4, 1, "cream", "Đỉnh đầu"),
        # Teeth accents overhanging jaw edge? Keep inside jaw footprint for connected model
        box(32, 3, 4, 2, 1, 1, "cream", "Răng trái"),
        box(32, 6, 4, 2, 1, 1, "cream", "Răng phải"),
        # Eye crest layer z=5
        box(26, 3, 5, 4, 4, 1, "navy", "Mắt & Mào"),
    ]
    return make_payload(
        "Bò sát biển 100 gạch",
        boxes,
        max_bricks=100,
        inv={"2x6": 60, "2x4": 60, "2x2": 60, "1x2": 60, "chassis-2x6": 4},
    )


def make_plus_shape(wing_w):
    """z=0 '+' shape with central 2x2 core and 4 wings of length wing_w (width 2), bridged by z=1 2x2+."""
    c = 6
    boxes = [
        box(c, c, 0, 2, 2, 1, "navy", "Lõi"),
        box(c - wing_w, c, 0, wing_w, 2, 1, "coral", "Cánh trái"),
        box(c + 2, c, 0, wing_w, 2, 1, "coral", "Cánh phải"),
        box(c, c - wing_w, 0, 2, wing_w, 1, "lime", "Cánh sau"),
        box(c, c + 2, 0, 2, wing_w, 1, "lime", "Cánh trước"),
        # Bridge on z=1 covering core + 1..2 studs into each arm
        box(c - 1, c, 1, 4, 2, 1, "sky", "Cầu X"),
        box(c, c - 1, 1, 2, 4, 1, "teal", "Cầu Y"),
    ]
    return make_payload(f"Chữ thập cánh w={wing_w}", boxes, max_bricks=60)


def make_h_shape(wing_w):
    """z=0 'H' shape with two legs of length wing_w*2+2 and crossbar of width wing_w."""
    left_x = 2
    right_x = left_x + 2 + wing_w
    h_len = 6
    boxes = [
        box(left_x, 0, 0, 2, h_len, 1, "coral", "Cột trái"),
        box(right_x, 0, 0, 2, h_len, 1, "coral", "Cột phải"),
        box(left_x + 2, 2, 0, wing_w, 2, 1, "navy", "Thanh ngang"),
        box(left_x, 2, 1, 4 + wing_w, 2, 1, "sky", "Cầu trên"),
    ]
    return make_payload(f"Chữ H thanh ngang w={wing_w}", boxes, max_bricks=60)


def make_permutations(base_payload, base_id, rng, count=40):
    cases = []
    boxes = base_payload["levels"][0]["boxes"]
    n = len(boxes)

    # Perm 0: middle box first
    mid = n // 2
    p_mid = copy.deepcopy(base_payload)
    p_mid["levels"][0]["boxes"] = [boxes[mid]] + boxes[:mid] + boxes[mid + 1 :]
    cases.append({
        "id": f"perm_{base_id}_00_mid_first",
        "category": f"perm:{base_id}",
        "kind": "pack",
        "payload": p_mid,
        "expectConnected": True,
    })

    # Perm 1: reversed
    p_rev = copy.deepcopy(base_payload)
    p_rev["levels"][0]["boxes"] = list(reversed(boxes))
    cases.append({
        "id": f"perm_{base_id}_01_reversed",
        "category": f"perm:{base_id}",
        "kind": "pack",
        "payload": p_rev,
        "expectConnected": True,
    })

    for i in range(2, count):
        perm = copy.deepcopy(boxes)
        rng.shuffle(perm)
        p_shuf = copy.deepcopy(base_payload)
        p_shuf["levels"][0]["boxes"] = perm
        cases.append({
            "id": f"perm_{base_id}_{i:02d}_rand",
            "category": f"perm:{base_id}",
            "kind": "pack",
            "payload": p_shuf,
            "expectConnected": True,
        })
    return cases


def make_sea_reptile_100_connected():
    """Same ~100-brick sea reptile with flippers h=2 bridging z=0..1 directly into z=2."""
    p = make_sea_reptile_100()
    p["title"] = "Bò sát biển 100 gạch (đã nối vây z=1)"
    for b in p["levels"][0]["boxes"]:
        if b["z"] == 0 and b["part"].startswith("Vây "):
            b["h"] = 2
    # Add continuous torso-to-flipper bridge layer at z=2 covering y=0..9 cleanly
    p["levels"][0]["boxes"].extend([
        box(10, 1, 2, 4, 2, 1, "teal", "Cầu vây sau trái"),
        box(10, 7, 2, 4, 2, 1, "teal", "Cầu vây sau phải"),
        box(18, 1, 2, 6, 2, 1, "teal", "Cầu vây trước trái"),
        box(18, 7, 2, 6, 2, 1, "teal", "Cầu vây trước phải"),
    ])
    return p


def generate_all(default_payload):
    rng = random.Random(42)
    cases = []

    # 1. Golden / Regression
    oct_buggy = make_octopus_buggy()
    oct_fixed = make_octopus_fixed()
    reptile = make_sea_reptile_100()
    reptile_conn = make_sea_reptile_100_connected()
    plus_odd3 = make_plus_shape(3)

    cases.extend([
        {"id": "golden_default_dog", "category": "golden", "kind": "pack", "payload": default_payload, "expectConnected": True},
        {"id": "golden_octopus_buggy", "category": "golden", "kind": "pack", "payload": oct_buggy, "expectConnected": True},
        {"id": "golden_octopus_fixed", "category": "golden", "kind": "pack", "payload": oct_fixed, "expectConnected": True},
        {"id": "golden_sea_reptile_100", "category": "golden", "kind": "pack", "payload": reptile, "expectConnected": True},
        {"id": "golden_sea_reptile_100_conn", "category": "golden", "kind": "pack", "payload": reptile_conn, "expectConnected": True},
    ])

    # 2. Permutation / Order-Sensitivity Fuzzing (40 each)
    cases.extend(make_permutations(default_payload, "default_dog", rng, 40))
    cases.extend(make_permutations(oct_buggy, "octopus_buggy", rng, 40))
    cases.extend(make_permutations(oct_fixed, "octopus_fixed", rng, 40))
    cases.extend(make_permutations(reptile, "sea_reptile_100", rng, 40))
    cases.extend(make_permutations(plus_odd3, "plus_w3", rng, 40))

    # 3. Topology & Edge Cases
    for w in [1, 2, 3, 4, 5, 6]:
        cases.append({
            "id": f"topo_plus_w{w}",
            "category": "topology",
            "kind": "pack",
            "payload": make_plus_shape(w),
            "expectConnected": True,
        })
        cases.append({
            "id": f"topo_h_w{w}",
            "category": "topology",
            "kind": "pack",
            "payload": make_h_shape(w),
            "expectConnected": True,
        })

    # Separated legs: no bridge, bridge z=1, bridge z=2
    cases.append({
        "id": "topo_legs_no_bridge",
        "category": "topology",
        "kind": "pack",
        "payload": make_payload("Chân rời không cầu", [
            box(0, 0, 0, 2, 2, 1, "teal", "Chân trái"),
            box(4, 0, 0, 2, 2, 1, "teal", "Chân phải"),
        ]),
        "expectConnected": False,
    })
    cases.append({
        "id": "topo_legs_bridge_z1",
        "category": "topology",
        "kind": "pack",
        "payload": make_payload("Chân cầu z=1", [
            box(0, 0, 0, 2, 2, 1, "teal", "Chân trái"),
            box(4, 0, 0, 2, 2, 1, "teal", "Chân phải"),
            box(0, 0, 1, 6, 2, 1, "coral", "Cầu z=1"),
        ]),
        "expectConnected": True,
    })
    cases.append({
        "id": "topo_legs_bridge_z2",
        "category": "topology",
        "kind": "pack",
        "payload": make_payload("Chân h=2 cầu z=2", [
            box(0, 0, 0, 2, 2, 2, "teal", "Chân trái"),
            box(4, 0, 0, 2, 2, 2, "teal", "Chân phải"),
            box(0, 0, 2, 6, 2, 1, "coral", "Cầu z=2"),
        ]),
        "expectConnected": True,
    })

    # Standalone 1x1 column at z=0 and z=1
    cases.append({
        "id": "topo_orphan_1x1_z0",
        "category": "topology",
        "kind": "pack",
        "payload": make_payload("Cột 1x1 độc lập z=0", [
            box(0, 0, 0, 1, 1, 2, "sky", "Cột lẻ"),
        ]),
        "expectConnected": True,
    })
    cases.append({
        "id": "topo_orphan_1x1_z1_on_base",
        "category": "topology",
        "kind": "pack",
        "payload": make_payload("Cột 1x1 trên đế 2x2", [
            box(0, 0, 0, 2, 2, 1, "coral", "Đế"),
            box(0, 0, 1, 1, 1, 2, "sky", "Chóp 1x1"),
        ]),
        "expectConnected": True,
    })

    # Cantilever overhang supported by 1, 2, 3 studs on z-1
    for sup_studs in [1, 2, 3]:
        # Base x=0..3 (4x2), overhang 4x2 starting at x = 4 - sup_studs (width 4, depth 2 -> overlap = sup_studs * 2 studs)
        # To get EXACTLY 1, 2, 3 studs of overlap, use 1x2 or 2x2 overhang shifted in x and y
        if sup_studs == 1:
            over = box(3, 1, 1, 2, 1, 1, "teal", "Mỏ tựa 1 nút")
        elif sup_studs == 2:
            over = box(3, 0, 1, 2, 2, 1, "coral", "Mỏ tựa 2 nút")
        else:
            over = box(2, 0, 1, 3, 2, 1, "sky", "Mỏ tựa 3 nút")
        cases.append({
            "id": f"topo_cantilever_sup{sup_studs}",
            "category": "topology",
            "kind": "pack",
            "payload": make_payload(f"Nhô ngang tựa {sup_studs} nút", [
                box(0, 0, 0, 4, 2, 1, "teal", "Thân"),
                over,
            ]),
            "expectConnected": True,
        })

    # Tall multi-layer tower (z=0..7)
    tower_boxes = [box(0, 0, z, 4, 4, 1, "coral" if z % 2 == 0 else "sky", f"Tầng {z+1}") for z in range(8)]
    cases.append({
        "id": "topo_tall_tower_8",
        "category": "topology",
        "kind": "pack",
        "payload": make_payload("Tháp 8 tầng", tower_boxes, max_bricks=40),
        "expectConnected": True,
    })

    # Chassis cases
    cases.append({
        "id": "topo_chassis_valid_x",
        "category": "topology",
        "kind": "pack",
        "payload": make_payload("Xe khung X hợp lệ", [
            box(0, 0, 1, 4, 2, 1, "sky", "Ca-bin"),
        ], chassis=[{"x": 0, "y": 0, "z": 0, "rot": "x", "color": "teal", "part": "Khung xe"}]),
        "expectConnected": True,
    })
    cases.append({
        "id": "topo_chassis_valid_y",
        "category": "topology",
        "kind": "pack",
        "payload": make_payload("Xe khung Y hợp lệ", [
            box(0, 1, 1, 2, 4, 1, "magenta", "Ca-bin"),
        ], chassis=[{"x": 0, "y": 0, "z": 0, "rot": "y", "color": "magenta", "part": "Khung xe Y"}]),
        "expectConnected": True,
    })
    cases.append({
        "id": "topo_chassis_overlap",
        "category": "topology",
        "kind": "pack",
        "payload": make_payload("Xe khung chồng nhau", [
            box(0, 0, 1, 4, 2, 1, "sky", "Thân"),
        ], chassis=[
            {"x": 0, "y": 0, "z": 0, "rot": "x", "color": "teal", "part": "Khung 1"},
            {"x": 2, "y": 0, "z": 0, "rot": "x", "color": "magenta", "part": "Khung 2"},
        ]),
        "expectConnected": False,
    })
    cases.append({
        "id": "topo_chassis_floating",
        "category": "topology",
        "kind": "pack",
        "payload": make_payload("Xe khung lơ lửng z=2", [
            box(0, 0, 0, 6, 2, 1, "coral", "Đế"),
        ], chassis=[
            {"x": 0, "y": 0, "z": 2, "rot": "x", "color": "teal", "part": "Khung bay"},
        ]),
        "expectConnected": False,
    })

    # Multi-level JSON (levels.length == 2)
    cases.append({
        "id": "topo_multilevel_2",
        "category": "topology",
        "kind": "pack",
        "payload": {
            "title": "Mô hình 2 cấp độ",
            "subtitle": "Nhỏ & Lớn",
            "maxBricks": 30,
            "defaultInventory": {"2x6": 14, "2x4": 20, "2x2": 24, "1x2": 24, "chassis-2x6": 2},
            "levels": [
                {
                    "id": "S1", "badge": "Nhỏ", "name": "Nhỏ", "tagline": "Cơ bản",
                    "maxBricks": 10, "chassis": [],
                    "boxes": [box(0, 0, 0, 4, 2, 2, "teal", "Khối nhỏ")],
                },
                {
                    "id": "M1", "badge": "Vừa", "name": "Vừa", "tagline": "Mở rộng",
                    "maxBricks": 25, "chassis": [],
                    "boxes": [
                        box(0, 0, 0, 6, 4, 1, "coral", "Đế"),
                        box(1, 1, 1, 4, 2, 2, "sky", "Thân"),
                    ],
                },
            ],
        },
        "expectConnected": True,
    })

    # Over-budget model triggering forceCompact=true (with potential link sensitivity)
    cases.append({
        "id": "topo_force_compact_budget",
        "category": "topology",
        "kind": "pack",
        "payload": make_payload("Ép gộp vượt maxBricks", [
            box(0, 0, 0, 6, 2, 1, "coral", "Đế 1"),
            box(6, 0, 0, 6, 2, 1, "lime", "Đế 2"),
            box(0, 2, 0, 6, 2, 1, "navy", "Đế 3"),
            box(6, 2, 0, 6, 2, 1, "coral", "Đế 4"),
            box(0, 4, 0, 3, 2, 1, "lime", "Cánh lẻ trái"),
            box(9, 4, 0, 3, 2, 1, "navy", "Cánh lẻ phải"),
            box(0, 2, 1, 12, 2, 1, "sky", "Cầu tầng 2"),
        ], max_bricks=8),
        "expectConnected": True,
    })

    # 4. Color-Snapping & Variant B
    cases.append({
        "id": "color_snap_odd_coral_lime_navy",
        "category": "color_variantb",
        "kind": "pack",
        "payload": make_payload("Bẫy màu w lẻ buộc cắt 1x2", [
            box(0, 0, 0, 3, 2, 1, "coral", "Khối coral w=3"),
            box(0, 3, 0, 3, 2, 1, "lime", "Khối lime w=3"),
            box(0, 6, 0, 3, 2, 1, "navy", "Khối navy w=3"),
            box(0, 0, 1, 2, 8, 1, "teal", "Thanh nối"),
        ]),
        "expectConnected": True,
    })
    cases.append({
        "id": "color_snap_grey_in_boxes",
        "category": "color_variantb",
        "kind": "pack",
        "payload": make_payload("Dùng màu grey trong boxes", [
            box(0, 0, 0, 4, 2, 1, "grey", "Khối xám 1"),
            box(0, 0, 1, 2, 2, 1, "grey", "Khối xám 2"),
        ]),
        "expectConnected": True,
    })
    cases.append({
        "id": "color_variantb_all_colors_used",
        "category": "color_variantb",
        "kind": "pack",
        "payload": make_payload("Variant B dùng đủ tất cả màu mỗi cỡ", [
            box(0, 0, 0, 6, 2, 1, "navy", "2x6 navy"),
            box(0, 2, 0, 6, 2, 1, "coral", "2x6 coral"),
            box(0, 4, 0, 6, 2, 1, "lime", "2x6 lime"),
            box(0, 0, 1, 4, 2, 1, "magenta", "2x4 magenta"),
            box(0, 2, 1, 4, 2, 1, "sky", "2x4 sky"),
            box(0, 4, 1, 4, 2, 1, "teal", "2x4 teal"),
            box(0, 0, 2, 2, 2, 1, "coral", "2x2 coral"),
            box(2, 0, 2, 2, 2, 1, "lime", "2x2 lime"),
            box(0, 2, 2, 2, 2, 1, "cream", "2x2 cream"),
            box(2, 2, 2, 2, 2, 1, "navy", "2x2 navy"),
        ]),
        "expectConnected": True,
    })

    # 5. Malformed JSON Fuzzing
    fenced_ok = "```json\n" + json.dumps(make_payload("Fenced OK", [box(0, 0, 0, 4, 2, 1, "teal", "OK")])) + "\n```"
    huge_20k_boxes = [box(0, (i * 2), 0, 6, 2, 1, "coral", f"B{i}" + ("x" * 200)) for i in range(70)]
    huge_260k_boxes = [box(0, (i % 50) * 2, i // 50, 6, 2, 1, "coral", f"B{i}" + ("y" * 2500)) for i in range(105)]

    malformed_raws = [
        ("mal_empty", ""),
        ("mal_whitespace", "   \n\t  "),
        ("mal_invalid_syntax", "{title: bad}"),
        ("mal_fenced_markdown", fenced_ok),
        ("mal_missing_levels", json.dumps({"title": "No levels"})),
        ("mal_levels_empty", json.dumps({"title": "Empty levels", "levels": []})),
        ("mal_levels_null_elem", json.dumps({"title": "Null level", "levels": [None]})),
        ("mal_missing_boxes", json.dumps({"title": "No boxes", "levels": [{"id": "M1"}]})),
        ("mal_boxes_string", json.dumps({"title": "Boxes string", "levels": [{"id": "M1", "boxes": "not-array"}]})),
        ("mal_boxes_null_elem", json.dumps({"title": "Boxes null elem", "levels": [{"id": "M1", "boxes": [None]}]})),
        ("mal_wdh_zero_neg", json.dumps(make_payload("wdh<=0", [box(0, 0, 0, 0, -2, -1, "teal", "Bad wdh")]))),
        ("mal_xyz_negative", json.dumps(make_payload("xyz<0", [box(-5, -3, -2, 4, 2, 1, "teal", "Neg xyz")]))),
        ("mal_coords_string_null_nan", json.dumps({"title": "Bad coords", "levels": [{"id": "M1", "boxes": [{"x": "abc", "y": None, "z": "NaN", "w": "2", "d": 2, "h": 1, "color": "teal", "part": "Str"}]}]})),
        ("mal_unknown_color", json.dumps(make_payload("Bad color", [box(0, 0, 0, 4, 2, 1, "purple", "Purple")]))),
        ("mal_negative_maxbricks", json.dumps(make_payload("Neg maxBricks", [box(0, 0, 0, 4, 2, 1, "teal", "Neg cap")], max_bricks=-5))),
        ("mal_huge_20kb", json.dumps(make_payload("Huge ~20KB", huge_20k_boxes, max_bricks=200))),
        ("mal_huge_260kb", json.dumps(make_payload("Huge ~260KB", huge_260k_boxes, max_bricks=200))),
    ]
    for mid, raw in malformed_raws:
        cases.append({
            "id": mid,
            "category": "malformed",
            "kind": "malformed",
            "rawText": raw,
        })

    # 6. Render sort3d smoke check
    cases.append({
        "id": "sort3d_default_dog",
        "category": "sort3d",
        "kind": "sort3d",
        "payload": default_payload,
    })
    cases.append({
        "id": "sort3d_sea_reptile_100",
        "category": "sort3d",
        "kind": "sort3d",
        "payload": reptile,
    })

    return cases


if __name__ == "__main__":
    print("Use tests/test_suite.py to run the full suite.")
