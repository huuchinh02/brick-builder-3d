import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");

function makeMockCtx() {
  return {
    fillStyle: "", strokeStyle: "", lineWidth: 1, lineJoin: "miter", lineCap: "butt",
    globalAlpha: 1, font: "", textAlign: "", textBaseline: "",
    setTransform() {}, clearRect() {}, save() {}, restore() {}, setLineDash() {},
    beginPath() {}, closePath() {},
    moveTo() {}, lineTo() {}, fillRect() {}, strokeRect() {},
    fill() {}, stroke() {}, ellipse() {},
    arc() { throw new Error("Unexpected ctx.arc() call in 3D renderer!"); },
    fillText() {},
  };
}

function loadEnv(mode) {
  const ctx = makeMockCtx();
  const canvas = { width: 660, height: 340, getBoundingClientRect: () => ({ width: 660, height: 340 }), getContext: () => ctx };
  const sandbox = {
    console, Math, Number, Array, Object, Set, Map, Uint8Array, Int32Array, Float64Array, JSON,
    Infinity, isFinite, parseInt, parseFloat, String, Boolean, Error, RegExp,
    window: { devicePixelRatio: 1 },
    document: {
      getElementById: (id) => id === "canvas3d" ? canvas : null,
      querySelector: () => null,
      body: { style: {} },
    },
    requestAnimationFrame: () => 0,
    cam: { yaw: 0.72, pitch: 0.56, zoom: 1.0, realColors: true, explode: false },
    showAllMode: true,
    activeStep: 1,
    payload: null,
    inventory: {},
    variantBShifts: {},
    packedResult: null,
    getActiveBricks: () => sandbox.packedResult.bricks,
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  if (mode === "root") {
    for (const rel of ["js/catalog.generated.js", "js/packer-core.js", "js/packer.js", "js/renderer3d.js"]) {
      vm.runInContext(fs.readFileSync(path.join(ROOT, rel), "utf8"), sandbox, { filename: rel });
    }
  } else if (mode === "viewer") {
    const html = fs.readFileSync(path.join(ROOT, "skills/brick-builder-3d/templates/viewer.html"), "utf8");
    const s = html.lastIndexOf("<script>") + "<script>".length;
    const e = html.lastIndexOf("</script>");
    const script = html.slice(s, e);
    const catEnd = script.indexOf("function toInt(");
    const storageStart = script.indexOf("const STATE_KEY =");
    const rendererStart = script.indexOf("const canvas3d =");
    const appStart = script.indexOf("let payload =");
    const slice = script.slice(0, storageStart) + "\n" + script.slice(rendererStart, appStart);
    vm.runInContext(slice, sandbox, { filename: "viewer_extracted.js" });
  } else {
    throw new Error(`Unknown mode: ${mode}`);
  }
  sandbox.inventory = Object.assign({}, sandbox.window.BRICK_CATALOG_DATA.defaultInventory);
  return sandbox;
}

function buildSweepAngles() {
  const angles = [];
  for (let yi = 0; yi < 12; yi++) {
    const yaw = (yi * Math.PI * 2) / 12;
    for (const pitch of [-0.6, -0.25, 0.25, 0.56]) angles.push({ yaw, pitch });
  }
  angles.push({ yaw: 0.72, pitch: 0 });
  angles.push({ yaw: 0.72, pitch: 0.56 });
  angles.push({ yaw: 0.72, pitch: Math.PI / 2 });
  angles.push({ yaw: 0.72, pitch: -Math.PI / 2 });
  return angles;
}

function checkKahnCycles(sandbox, primitives, ex, ey, ez, cyaw, syaw, cp, sp) {
  const n = primitives.length;
  const PAD = 0.02;
  const EPS = 1e-6;
  const nodes = primitives.map((p) => {
    let sxMin = Infinity, sxMax = -Infinity, syMin = Infinity, syMax = -Infinity;
    for (const x of [p.x0, p.x1]) for (const y of [p.y0, p.y1]) for (const z of [p.z0, p.z1]) {
      const rx = x * cyaw - y * syaw;
      const ry = x * syaw + y * cyaw;
      const sy = -(ry * sp + z * cp);
      if (rx < sxMin) sxMin = rx; if (rx > sxMax) sxMax = rx;
      if (sy < syMin) syMin = sy; if (sy > syMax) syMax = sy;
    }
    return { p, x0: p.x0, x1: p.x1, y0: p.y0, y1: p.y1, z0: p.z0, z1: p.z1, sxMin: sxMin - PAD, sxMax: sxMax + PAD, syMin: syMin - PAD, syMax: syMax + PAD };
  });
  const adj = Array.from({ length: n }, () => []);
  const inDeg = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const a = nodes[i];
    for (let j = i + 1; j < n; j++) {
      const b = nodes[j];
      if (a.p.ownerId === b.p.ownerId) {
        if ((a.p.kind === "brick" && b.p.kind === "stud") || (a.p.kind === "stud" && b.p.kind === "brick")) {
          const aIsBrick = a.p.kind === "brick";
          if (ez >= 0) { if (aIsBrick) { adj[i].push(j); inDeg[j]++; } else { adj[j].push(i); inDeg[i]++; } }
          else { if (aIsBrick) { adj[j].push(i); inDeg[i]++; } else { adj[i].push(j); inDeg[j]++; } }
          continue;
        }
        const aCh = a.p.kind === "axle" || a.p.kind === "wheel";
        const bCh = b.p.kind === "axle" || b.p.kind === "wheel";
        if ((a.p.kind === "brick" && bCh) || (b.p.kind === "brick" && aCh)) {
          const pn = aCh ? a : b;
          const ea = pn.p.axis === "y" ? ey : ex;
          if (Math.abs(ea) > EPS) {
            const near = (pn.p.isNegSide && ea < 0) || (!pn.p.isNegSide && ea > 0);
            if (near) { if (aCh) { adj[j].push(i); inDeg[i]++; } else { adj[i].push(j); inDeg[j]++; } }
            else { if (aCh) { adj[i].push(j); inDeg[j]++; } else { adj[j].push(i); inDeg[i]++; } }
            continue;
          }
        }
        if (aCh && bCh && a.p.side === b.p.side && a.p.slotIdx === b.p.slotIdx && a.p.kind !== b.p.kind) {
          const ea = a.p.axis === "y" ? ey : ex;
          if (Math.abs(ea) > EPS) {
            const near = (a.p.isNegSide && ea < 0) || (!a.p.isNegSide && ea > 0);
            const aAx = a.p.kind === "axle";
            if (near) { if (aAx) { adj[i].push(j); inDeg[j]++; } else { adj[j].push(i); inDeg[i]++; } }
            else { if (aAx) { adj[j].push(i); inDeg[i]++; } else { adj[i].push(j); inDeg[j]++; } }
            continue;
          }
        }
      }
      if (a.sxMax <= b.sxMin + EPS || b.sxMax <= a.sxMin + EPS || a.syMax <= b.syMin + EPS || b.syMax <= a.syMin + EPS) continue;
      if (sandbox.boxOccludes(b, a, ex, ey, ez)) { adj[i].push(j); inDeg[j]++; }
      else if (sandbox.boxOccludes(a, b, ex, ey, ez)) { adj[j].push(i); inDeg[i]++; }
    }
  }
  const q = [];
  for (let i = 0; i < n; i++) if (inDeg[i] === 0) q.push(i);
  let visited = 0;
  while (q.length) { const u = q.shift(); visited++; for (const v of adj[u]) if (--inDeg[v] === 0) q.push(v); }
  return n - visited;
}

function runSuite(mode) {
  const sb = loadEnv(mode);
  const phys = sb.getPhysicalMetrics();
  assert.equal(phys.wheelRadius, 0.60, "wheelRadius must be 0.60");
  assert.equal(phys.wheelWidth, 0.36, "wheelWidth must be 0.36");
  assert.equal(phys.wheelGap, 0.04, "wheelGap must be 0.04");
  assert.equal(phys.wheelInset, 1.20, "wheelInset must be 1.20");
  assert.equal(phys.axleZ, 0.20, "axleZ must be 0.20");
  assert.equal(phys.axleRadius, 0.14, "axleRadius must be 0.14");
  assert.equal(phys.axleLength, 0.44, "axleLength must be 0.44");
  assert.ok(phys.axleZ < phys.layerH / 2, `axleZ (${phys.axleZ}) must be < layerH/2 (${phys.layerH / 2})`);

  const angles = buildSweepAngles();
  let isoTrace = null;

  // 1. 2-chassis truck (rot=x and rot=y, WITH overhanging z=1 fender!) across 51 angles
  for (const rot of ["x", "y"]) {
    const p = rot === "x"
      ? {
          title: "Truck 2-Chassis X", maxBricks: 40,
          levels: [{
            title: "L1",
            chassis: [
              { part: "Chassis Teal", x: 2, y: 0, z: 0, rot: "x", color: "teal" },
              { part: "Chassis Magenta", x: 10, y: 0, z: 0, rot: "x", color: "magenta" },
            ],
            boxes: [
              { part: "Navy Front", x: 0, y: 0, z: 0, w: 2, d: 2, h: 1, color: "navy" },
              { part: "Navy Middle", x: 8, y: 0, z: 0, w: 2, d: 2, h: 1, color: "navy" },
              { part: "Teal Rear", x: 16, y: 0, z: 0, w: 2, d: 2, h: 1, color: "teal" },
              { part: "Fender Overhang", x: 0, y: -1, z: 1, w: 18, d: 4, h: 1, color: "sky" },
            ],
          }],
        }
      : {
          title: "Truck 2-Chassis Y", maxBricks: 40,
          levels: [{
            title: "L1",
            chassis: [
              { part: "Chassis Teal", x: 0, y: 2, z: 0, rot: "y", color: "teal" },
              { part: "Chassis Magenta", x: 0, y: 10, z: 0, rot: "y", color: "magenta" },
            ],
            boxes: [
              { part: "Navy Front", x: 0, y: 0, z: 0, w: 2, d: 2, h: 1, color: "navy" },
              { part: "Navy Middle", x: 0, y: 8, z: 0, w: 2, d: 2, h: 1, color: "navy" },
              { part: "Teal Rear", x: 0, y: 16, z: 0, w: 2, d: 2, h: 1, color: "teal" },
              { part: "Fender Overhang", x: -1, y: 0, z: 1, w: 4, d: 18, h: 1, color: "sky" },
            ],
          }],
        };

    sb.payload = p;
    assert.equal(sb.validatePayload(p).ok, true, `truck ${rot} must validate`);
    const res = sb.packLevel(p.levels[0]);
    sb.packedResult = res;
    assert.equal(sb.hasLinkFailure(res), false, `truck ${rot} must pass with overhanging z=1 fender`);
    assert.equal(res.chassisClearanceErrors.length, 0);
    assert.equal(res.wheelCount, 8);
    assert.ok(Math.abs(sb.computeGroundLift(res.bricks, phys) - 0.40) < 1e-9, "groundLift must be 0.40");

    // Confirm wheel AABBs stay inside chassis span and bottom === 0
    for (const ch of res.bricks.filter((b) => b.type === "chassis-2x6")) {
      const specs = sb.getChassisPartSpecs(ch, 0.40, phys);
      assert.equal(specs.axles.length, 4);
      assert.equal(specs.wheels.length, 4);
      for (const wd of specs.wheels) {
        assert.ok(Math.abs(wd.z0 - 0.0) < 1e-9, `wheelBottom must be 0.0, got ${wd.z0}`);
        assert.ok(wd.z1 < 0.40 + phys.layerH, `wheelTop (${wd.z1}) must stay below z=1 bottom (${0.40 + phys.layerH})`);
        if (rot === "x") {
          assert.ok(wd.x0 >= ch.x && wd.x1 <= ch.x + ch.w, `wheel x [${wd.x0},${wd.x1}] out of [${ch.x},${ch.x + ch.w}]`);
        } else {
          assert.ok(wd.y0 >= ch.y && wd.y1 <= ch.y + ch.d, `wheel y [${wd.y0},${wd.y1}] out of [${ch.y},${ch.y + ch.d}]`);
        }
      }
    }

    const origSort = sb.sortPrimitivesExact;
    let cycles = 0;
    sb.sortPrimitivesExact = function(prims, ex, ey, ez, cyaw, syaw, cp, sp) {
      cycles += checkKahnCycles(sb, prims, ex, ey, ez, cyaw, syaw, cp, sp);
      const out = origSort.call(this, prims, ex, ey, ez, cyaw, syaw, cp, sp);
      const pos = new Map();
      out.forEach((pr, idx) => pos.set(pr, idx));
      const chMap = new Map();
      out.forEach((pr) => { if (pr.kind === "brick" && pr.br.type === "chassis-2x6") chMap.set(pr.ownerId, pr); });

      const eyeAxis = rot === "x" ? ey : ex;
      if (Math.abs(eyeAxis) > 0.05) {
        for (const pr of out) {
          if (pr.kind !== "wheel" && pr.kind !== "axle") continue;
          const ch = chMap.get(pr.ownerId);
          assert.ok(ch, "owner chassis missing");
          const isNear = pr.isNegSide ? (eyeAxis < 0) : (eyeAxis > 0);
          if (isNear) {
            assert.ok(pos.get(pr) > pos.get(ch), `${rot}: near ${pr.kind} (${pr.side}) drew BEFORE chassis at eyeAxis=${eyeAxis.toFixed(3)}`);
          } else {
            assert.ok(pos.get(pr) < pos.get(ch), `${rot}: far ${pr.kind} (${pr.side}) drew AFTER chassis at eyeAxis=${eyeAxis.toFixed(3)}`);
          }
          if (pr.kind === "wheel") {
            const pairAx = out.find((x) => x.kind === "axle" && x.ownerId === pr.ownerId && x.slotIdx === pr.slotIdx);
            assert.ok(pairAx, "matching axle missing");
            if (isNear) assert.ok(pos.get(pr) > pos.get(pairAx), "near wheel must draw after axle");
            else assert.ok(pos.get(pr) < pos.get(pairAx), "far wheel must draw before axle");
          }
        }
      }
      if (rot === "x" && Math.abs(sb.cam.yaw - 0.72) < 1e-6 && Math.abs(sb.cam.pitch - 0.56) < 1e-6) {
        isoTrace = out
          .filter((pr) => pr.kind === "wheel" || (pr.kind === "brick" && pr.br.z === 0))
          .map((pr, _) => ({
            idx: pos.get(pr),
            label: pr.kind === "brick"
              ? `brick#${pr.ownerId}(${pr.br.type}:${pr.br.color}@${pr.br.x},${pr.br.y})`
              : `wheel#${pr.ownerId}[u=${pr.uCenter.toFixed(2)},${pr.side}]`,
          }));
      }
      return out;
    };
    for (const a of angles) {
      sb.cam.yaw = a.yaw;
      sb.cam.pitch = a.pitch;
      sb.render3D();
    }
    sb.sortPrimitivesExact = origSort;
    assert.equal(cycles, 0, `${rot}: expected 0 Kahn cycles across ${angles.length} angles, got ${cycles}`);
  }

  // 2. Mount/detach wheel variants + groundLift=0 when detached + validator checks
  const wheelCases = [
    { name: "left_only", wheels: { left: true, right: false }, expWheels: 2, expLift: 0.40 },
    { name: "right_only", wheels: { left: false, right: true }, expWheels: 2, expLift: 0.40 },
    { name: "none", wheels: { left: false, right: false }, expWheels: 0, expLift: 0.0 },
    { name: "partial_left_false", wheels: { left: false }, expWheels: 2, expLift: 0.40 },
    { name: "default_omitted", wheels: undefined, expWheels: 4, expLift: 0.40 },
  ];
  for (const wc of wheelCases) {
    const ch = { part: "Chassis", x: 0, y: 0, z: 0, rot: "x", color: "teal" };
    if (wc.wheels !== undefined) ch.wheels = wc.wheels;
    const pl = { title: wc.name, levels: [{ title: "L1", chassis: [ch], boxes: [{ part: "Top", x: 0, y: 0, z: 1, w: 6, d: 2, h: 1, color: "navy" }] }] };
    assert.equal(sb.validatePayload(pl).ok, true, wc.name);
    sb.payload = pl;
    const r = sb.packLevel(pl.levels[0]);
    sb.packedResult = r;
    assert.equal(r.wheelCount, wc.expWheels, `${wc.name}: wheelCount`);
    assert.ok(Math.abs(sb.computeGroundLift(r.bricks, phys) - wc.expLift) < 1e-9, `${wc.name}: groundLift`);
    const chBr = r.bricks.find((b) => b.type === "chassis-2x6");
    const sp = sb.getChassisPartSpecs(chBr, wc.expLift, phys);
    assert.equal(sp.axles.length, 4, `${wc.name}: always 4 bare axles`);
    assert.equal(sp.wheels.length, wc.expWheels, `${wc.name}: rendered wheels`);
  }

  // Chassis at z > 0 must NOT lift the ground
  const elevated = {
    title: "Elevated", levels: [{
      title: "L1",
      boxes: [{ part: "Base", x: 0, y: 0, z: 0, w: 6, d: 2, h: 1, color: "navy" }],
      chassis: [{ part: "Upper Chassis", x: 0, y: 0, z: 1, rot: "x", color: "teal" }],
    }],
  };
  sb.payload = elevated;
  const er = sb.packLevel(elevated.levels[0]);
  assert.equal(sb.computeGroundLift(er.bricks, phys), 0, "chassis at z > 0 must not lift ground");

  // Invalid wheels schema rejected
  for (const badWheels of ["yes", [], { left: "true" }, { right: 1 }]) {
    const bp = { title: "Bad", levels: [{ title: "L1", chassis: [{ x: 0, y: 0, z: 0, rot: "x", wheels: badWheels }], boxes: [] }] };
    assert.equal(sb.validatePayload(bp).ok, false, `bad wheels ${JSON.stringify(badWheels)} must fail`);
  }

  // Legacy JSON without "wheel" in defaultInventory must NOT trigger false wheel shortage
  const legacy = {
    title: "Legacy",
    defaultInventory: { "2x6": 14, "2x4": 20, "2x2": 24, "1x2": 24, "chassis-2x6": 2 },
    levels: [{ title: "L1", chassis: [{ x: 0, y: 0, z: 0, rot: "x", color: "teal" }], boxes: [{ x: 0, y: 0, z: 1, w: 6, d: 2, h: 1, color: "navy" }] }],
  };
  sb.payload = legacy;
  sb.inventory = Object.assign({}, legacy.defaultInventory);
  const lr = sb.packLevel(legacy.levels[0]);
  assert.equal(lr.wheelCount, 4);
  assert.equal(lr.wheelShortage, 0, "legacy JSON without wheel key must not report shortage");

  // Explicit insufficient wheel inventory MUST report shortage
  sb.payload = { title: "ShortWheel", defaultInventory: { "2x6": 14, "2x4": 20, "2x2": 24, "1x2": 24, "chassis-2x6": 2, "wheel": 2 }, levels: legacy.levels };
  sb.inventory = Object.assign({}, sb.payload.defaultInventory);
  const sr = sb.packLevel(sb.payload.levels[0]);
  assert.equal(sr.wheelShortage, 2, "explicit wheel=2 with 4 mounted wheels must report shortage=2");
  sb.inventory = Object.assign({}, sb.window.BRICK_CATALOG_DATA.defaultInventory);

  // 3. Axle clearance enforcement (both mounted and detached sides, both rot=x and rot=y, parallel chassis)
  const clrFails = [
    { name: "rotX_left_mounted", ch: [{ part: "Chassis", x: 0, y: 0, z: 0, rot: "x", color: "teal" }], bx: [{ part: "Blocker Left", x: 2, y: -1, z: 0, w: 2, d: 1, h: 1, color: "sky" }], expectSide: "left/-Y" },
    { name: "rotX_right_detached", ch: [{ part: "Chassis", x: 0, y: 0, z: 0, rot: "x", color: "teal", wheels: { left: false, right: false } }], bx: [{ part: "Blocker Right", x: 2, y: 2, z: 0, w: 2, d: 1, h: 1, color: "sky" }], expectSide: "right/+Y" },
    { name: "rotY_left_mounted", ch: [{ part: "ChassisY", x: 0, y: 0, z: 0, rot: "y", color: "magenta" }], bx: [{ part: "Blocker X-", x: -1, y: 1, z: 0, w: 1, d: 2, h: 1, color: "teal" }], expectSide: "left/-X" },
    { name: "rotY_right_detached", ch: [{ part: "ChassisY", x: 0, y: 0, z: 0, rot: "y", color: "magenta", wheels: { left: false, right: false } }], bx: [{ part: "Blocker X+", x: 2, y: 1, z: 0, w: 1, d: 2, h: 1, color: "teal" }], expectSide: "right/+X" },
    { name: "parallel_chassis", ch: [{ part: "Ch1", x: 0, y: 0, z: 0, rot: "x", color: "teal" }, { part: "Ch2", x: 0, y: 2, z: 0, rot: "x", color: "magenta" }], bx: [], expectSide: "right/+Y" },
  ];
  for (const cf of clrFails) {
    const pl = { title: cf.name, levels: [{ title: "L1", chassis: cf.ch, boxes: cf.bx }] };
    sb.payload = pl;
    const r = sb.packLevel(pl.levels[0]);
    assert.equal(sb.hasLinkFailure(r), true, `${cf.name}: must trigger link failure`);
    assert.ok(r.chassisClearanceErrors.length > 0, `${cf.name}: must report chassisClearanceErrors`);
    const fp = sb.buildFixPrompt(pl, pl.levels[0], r);
    assert.ok(fp.includes("khoảng trống trục bánh xe"), `${cf.name}: fix prompt must mention axle clearance`);
    assert.ok(fp.includes(cf.expectSide), `${cf.name}: fix prompt must name side ${cf.expectSide}`);
  }

  // Short ends allowed!
  const endOk = {
    title: "EndsAllowed",
    levels: [{
      title: "L1",
      chassis: [{ part: "Chassis", x: 2, y: 0, z: 0, rot: "x", color: "teal" }],
      boxes: [
        { part: "Front Bumper", x: 0, y: 0, z: 0, w: 2, d: 2, h: 1, color: "navy" },
        { part: "Rear Bumper", x: 8, y: 0, z: 0, w: 2, d: 2, h: 1, color: "navy" },
        { part: "Top Deck", x: 0, y: -1, z: 1, w: 10, d: 4, h: 1, color: "sky" },
      ],
    }],
  };
  sb.payload = endOk;
  const er2 = sb.packLevel(endOk.levels[0]);
  assert.equal(sb.hasLinkFailure(er2), false, "short ends + z+1 overhang must PASS");
  assert.equal(er2.chassisClearanceErrors.length, 0);

  return { isoTrace };
}

const rRoot = runSuite("root");
const rViewer = runSuite("viewer");
console.log("[PASS] test_chassis_wheels (root js/*) — 51 angles x 2 rots, 0 cycles, 0 order conflicts, wheel/axle/clearance OK");
console.log("[PASS] test_chassis_wheels (bundled viewer.html) — 51 angles x 2 rots, 0 cycles, 0 order conflicts, wheel/axle/clearance OK");
console.log("\nIso (yaw=0.72, pitch=0.56) drawOrder (z=0 bricks & wheels):");
for (const it of rRoot.isoTrace) {
  console.log(`  [${String(it.idx).padStart(2)}] ${it.label}`);
}
