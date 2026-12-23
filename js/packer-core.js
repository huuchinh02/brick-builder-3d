// Pure Brick Builder 3D packer & validation core (ZERO DOM / ZERO window / Node.js 18+ & Browser UMD)
// PARITY NOTE: Keep validation, color/grey, chassis axle-clearance, wheel count,
// overlap, support, and connectivity rules in sync with skills/brick-builder-3d/shared/sandbox-checks.md.

(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  }
  if (root) {
    root.createBrickPackerCore = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  function createBrickPackerCore(catalogData, runtimeOpts) {
    const COLORS = (catalogData && catalogData.colors) || {};
    const SIZE_COLORS = (catalogData && catalogData.sizeColors) || {};
    const CATALOG = (catalogData && catalogData.catalog) || {};
    const DEFAULT_INVENTORY = (catalogData && catalogData.defaultInventory) || {};
    const runtime = runtimeOpts || {};

  // Pure packing, validation, connectivity, interlock & Variant B logic (ZERO DOM)
  // PARITY NOTE: Keep validation, color/grey, chassis axle-clearance, wheel count, and connectivity
  // rules in sync with skills/brick-builder-3d/shared/sandbox-checks.md whenever modified.

  function toInt(v, fallback = 0) {
    const n = Number(v);
    return Number.isFinite(n) ? Math.round(n) : fallback;
  }

  function hexToRgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function getLuma(hex) {
    const [r, g, b] = hexToRgb(hex);
    return 0.299 * r + 0.587 * g + 0.114 * b;
  }

  function isDarkBrick(hex) {
    return getLuma(hex) < 115;
  }

  function isLightBrick(hex) {
    return getLuma(hex) > 205;
  }

  function mixWithWhite(hex, amt) {
    const [r, g, b] = hexToRgb(hex);
    const m = v => Math.max(0, Math.min(255, Math.round(v + (255 - v) * amt)));
    return `rgb(${m(r)},${m(g)},${m(b)})`;
  }

  function shadeHex(hex, factor) {
    const [r, g, b] = hexToRgb(hex);
    const c = v => Math.max(0, Math.min(255, Math.round(v * factor)));
    return `rgb(${c(r)},${c(g)},${c(b)})`;
  }

  function brickFaceColor(hex, factor, isDark) {
    const [r, g, b] = hexToRgb(hex);
    const w = isDark ? 0.14 : 0;
    const c = v => Math.max(0, Math.min(255, Math.round((v + (255 - v) * w) * factor)));
    return `rgb(${c(r)},${c(g)},${c(b)})`;
  }

  function isFiniteNumber(v) {
    return typeof v === "number" && Number.isFinite(v);
  }

  function validatePayload(obj) {
    const warnings = [];
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
      return { ok: false, error: "JSON phải là một object hợp lệ.", warnings };
    }
    if (!Array.isArray(obj.levels) || obj.levels.length === 0) {
      return { ok: false, error: "Thiếu mảng levels hoặc mảng levels đang rỗng.", warnings };
    }
    if (obj.maxBricks !== undefined && obj.maxBricks !== null) {
      if (!isFiniteNumber(obj.maxBricks) || obj.maxBricks < 0) {
        return { ok: false, error: "Trường maxBricks phải là số không âm.", warnings };
      }
    }
    for (let li = 0; li < obj.levels.length; li++) {
      const lv = obj.levels[li];
      if (!lv || typeof lv !== "object" || Array.isArray(lv)) {
        return { ok: false, error: `Phần tử levels[${li}] không hợp lệ (bị null hoặc sai kiểu).`, warnings };
      }
      if (lv.maxBricks !== undefined && lv.maxBricks !== null) {
        if (!isFiniteNumber(lv.maxBricks) || lv.maxBricks < 0) {
          return { ok: false, error: `levels[${li}].maxBricks phải là số không âm.`, warnings };
        }
      }
      const hasBoxesField = Object.prototype.hasOwnProperty.call(lv, "boxes");
      if (hasBoxesField && !Array.isArray(lv.boxes)) {
        return { ok: false, error: `levels[${li}].boxes phải là một mảng.`, warnings };
      }
      const hasChassisField = Object.prototype.hasOwnProperty.call(lv, "chassis");
      if (hasChassisField && lv.chassis !== null && !Array.isArray(lv.chassis)) {
        return { ok: false, error: `levels[${li}].chassis phải là một mảng.`, warnings };
      }
      const boxes = Array.isArray(lv.boxes) ? lv.boxes : [];
      const chassis = Array.isArray(lv.chassis) ? lv.chassis : [];
      if (boxes.length === 0 && chassis.length === 0) {
        return { ok: false, error: `levels[${li}] chưa có khối gạch (boxes/chassis trống).`, warnings };
      }
      for (let bi = 0; bi < boxes.length; bi++) {
        const b = boxes[bi];
        if (!b || typeof b !== "object" || Array.isArray(b)) {
          return { ok: false, error: `levels[${li}].boxes[${bi}] không hợp lệ (bị null hoặc sai kiểu).`, warnings };
        }
        if (!isFiniteNumber(b.x) || !isFiniteNumber(b.y) || !isFiniteNumber(b.z)) {
          return { ok: false, error: `levels[${li}].boxes[${bi}] có tọa độ x/y/z không phải số hợp lệ.`, warnings };
        }
        if (!isFiniteNumber(b.w) || !isFiniteNumber(b.d) || !isFiniteNumber(b.h) || b.w <= 0 || b.d <= 0 || b.h <= 0) {
          return { ok: false, error: `levels[${li}].boxes[${bi}] phải có kích thước w, d, h là số > 0.`, warnings };
        }
        if (b.z < 0) {
          return { ok: false, error: `levels[${li}].boxes[${bi}] có tầng z âm (${b.z}).`, warnings };
        }
        if (b.color === "grey") {
          warnings.push(`levels[${li}].boxes[${bi}] dùng màu "grey" (chỉ dành cho bánh xe chassis-2x6).`);
        } else if (b.color && !COLORS[b.color]) {
          warnings.push(`levels[${li}].boxes[${bi}] có màu lạ "${b.color}", sẽ tự ánh xạ về màu hợp lệ.`);
        }
      }
      for (let ci = 0; ci < chassis.length; ci++) {
        const ch = chassis[ci];
        if (!ch || typeof ch !== "object" || Array.isArray(ch)) {
          return { ok: false, error: `levels[${li}].chassis[${ci}] không hợp lệ (bị null hoặc sai kiểu).`, warnings };
        }
        if (!isFiniteNumber(ch.x) || !isFiniteNumber(ch.y) || !isFiniteNumber(ch.z)) {
          return { ok: false, error: `levels[${li}].chassis[${ci}] có tọa độ x/y/z không phải số hợp lệ.`, warnings };
        }
        if (ch.z < 0) {
          return { ok: false, error: `levels[${li}].chassis[${ci}] có tầng z âm (${ch.z}).`, warnings };
        }
        if (Object.prototype.hasOwnProperty.call(ch, "wheels") && ch.wheels !== undefined && ch.wheels !== null) {
          if (typeof ch.wheels !== "object" || Array.isArray(ch.wheels)) {
            return { ok: false, error: `levels[${li}].chassis[${ci}].wheels phải là một object { left, right }.`, warnings };
          }
          if (ch.wheels.left !== undefined && typeof ch.wheels.left !== "boolean") {
            return { ok: false, error: `levels[${li}].chassis[${ci}].wheels.left phải là boolean (true/false).`, warnings };
          }
          if (ch.wheels.right !== undefined && typeof ch.wheels.right !== "boolean") {
            return { ok: false, error: `levels[${li}].chassis[${ci}].wheels.right phải là boolean (true/false).`, warnings };
          }
        }
      }
    }
    return { ok: true, error: null, warnings };
  }

  function isValidPayloadObj(obj) {
    return validatePayload(obj).ok;
  }

  function snapColorForType(type, desired) {
    const allowed = CATALOG[type].allowed;
    if (allowed.includes(desired)) return desired;
    const target = hexToRgb((COLORS[desired] || COLORS.coral).hex);
    let best = allowed[0], bestDist = Infinity;
    for (const c of allowed) {
      const rgb = hexToRgb(COLORS[c].hex);
      const d = (rgb[0] - target[0]) ** 2 + (rgb[1] - target[1]) ** 2 + (rgb[2] - target[2]) ** 2;
      if (d < bestDist) { bestDist = d; best = c; }
    }
    return best;
  }

  function getInjectiveDerangements(usedColors, allowed) {
    const results = [];
    const usedTarget = new Set();
    const cur = {};
    function dfs(idx) {
      if (idx === usedColors.length) {
        results.push(Object.assign({}, cur));
        return;
      }
      const src = usedColors[idx];
      for (const tgt of allowed) {
        if (tgt === src || usedTarget.has(tgt)) continue;
        usedTarget.add(tgt);
        cur[src] = tgt;
        dfs(idx + 1);
        usedTarget.delete(tgt);
      }
    }
    dfs(0);
    return results;
  }

  function buildVariantBData(bricksA) {
    const mapByType = {};
    const optionCountByType = {};
    const byTypeCounts = {};

    for (const br of bricksA) {
      if (!byTypeCounts[br.type]) byTypeCounts[br.type] = {};
      byTypeCounts[br.type][br.color] = (byTypeCounts[br.type][br.color] || 0) + 1;
    }

    for (const [type, counts] of Object.entries(byTypeCounts)) {
      const allowed = CATALOG[type].allowed;
      const usedColors = Object.keys(counts).sort((a, b) => counts[b] - counts[a]);
      let options = getInjectiveDerangements(usedColors, allowed);

      if (!options.length) {
        const fallback = {};
        usedColors.forEach((c, i) => {
          const idx = allowed.indexOf(c);
          fallback[c] = allowed[(idx >= 0 ? idx + 1 : i + 1) % allowed.length];
        });
        options = [fallback];
      } else {
        options = options.map(opt => {
          let overlap = 0;
          const combined = Object.assign({}, counts);
          for (const [src, tgt] of Object.entries(opt)) {
            if (counts[tgt] > 0) overlap++;
            combined[tgt] = (combined[tgt] || 0) + counts[src];
          }
          const vals = Object.values(combined);
          const maxComb = Math.max(...vals);
          const sumSq = vals.reduce((s, v) => s + v * v, 0);
          return { opt, overlap, maxComb, sumSq };
        }).sort((a, b) => (a.overlap - b.overlap) || (a.maxComb - b.maxComb) || (a.sumSq - b.sumSq))
          .map(x => x.opt);
      }

      const __vbShifts = (runtime.getVariantBShifts && runtime.getVariantBShifts()) || {}; const shift = (__vbShifts[type] || 0) % options.length;
      mapByType[type] = options[shift];
      optionCountByType[type] = options.length;
    }

    const bricksB = bricksA.map(br => Object.assign({}, br, {
      color: (mapByType[br.type] && mapByType[br.type][br.color]) || br.color
    }));

    return { bricksB, mapByType, optionCountByType, byTypeCounts };
  }

  function getLayerDominantOrient(layerBricks) {
    let areaX = 0, areaY = 0;
    for (const br of layerBricks) {
      if (br.w > br.d) areaX += br.w * br.d;
      else if (br.d > br.w) areaY += br.w * br.d;
    }
    if (areaX > areaY) return "x";
    if (areaY > areaX) return "y";
    return null;
  }

  function computeInterlockStats(bricks, layers) {
    const byZ = new Map();
    for (const br of bricks) {
      if (!byZ.has(br.z)) byZ.set(br.z, []);
      byZ.get(br.z).push(br);
    }
    let totalTransitions = 0;
    let lockedLayers = 0;
    let crossLayers = 0;
    let bridgedBricks = 0;
    let sameFootprintBricks = 0;

    for (let z = 1; z < layers; z++) {
      const prevBricks = byZ.get(z - 1) || [];
      const curBricks = byZ.get(z) || [];
      if (!prevBricks.length || !curBricks.length) continue;
      totalTransitions++;

      const prevFootprints = new Set(prevBricks.map(pb => `${pb.x},${pb.y},${pb.w},${pb.d}`));
      const prevDom = getLayerDominantOrient(prevBricks);
      const curDom = getLayerDominantOrient(curBricks);
      let layerBridged = 0;
      let layerHasCross = false;

      for (const br of curBricks) {
        if ((br.bridgeCount || 0) >= 2) {
          bridgedBricks++;
          layerBridged++;
        }
        if (br.isCross) layerHasCross = true;
        if (prevFootprints.has(`${br.x},${br.y},${br.w},${br.d}`)) {
          sameFootprintBricks++;
        }
      }

      const isCrossLayer = Boolean((prevDom && curDom && prevDom !== curDom) || layerHasCross);
      if (isCrossLayer) crossLayers++;
      if (isCrossLayer || layerBridged > 0) lockedLayers++;
    }

    return { totalTransitions, lockedLayers, crossLayers, bridgedBricks, sameFootprintBricks };
  }

  function computeConnectivity(bricks, occ) {
    if (!bricks.length) return { detachedIds: new Set(), componentCount: 0, detachedComponents: [] };
    const key = (x, y, z) => `${x},${y},${z}`;
    const adj = new Map();
    const byId = new Map();
    for (const br of bricks) {
      adj.set(br.id, new Set());
      byId.set(br.id, br);
    }
    for (const br of bricks) {
      if (br.z === 0) continue;
      for (let dx = 0; dx < br.w; dx++) {
        for (let dy = 0; dy < br.d; dy++) {
          const belowId = occ.get(key(br.x + dx, br.y + dy, br.z - 1));
          if (belowId !== undefined && adj.has(belowId)) {
            adj.get(br.id).add(belowId);
            adj.get(belowId).add(br.id);
          }
        }
      }
    }

    const visited = new Set();
    const comps = [];
    for (const br of bricks) {
      if (visited.has(br.id)) continue;
      const comp = [];
      const queue = [br.id];
      visited.add(br.id);
      let qi = 0;
      while (qi < queue.length) {
        const curId = queue[qi++];
        const curBr = byId.get(curId);
        if (curBr) comp.push(curBr);
        for (const nxtId of adj.get(curId)) {
          if (!visited.has(nxtId)) {
            visited.add(nxtId);
            queue.push(nxtId);
          }
        }
      }
      comps.push(comp);
    }

    comps.sort((a, b) => {
      if (b.length !== a.length) return b.length - a.length;
      const studsA = a.reduce((s, br) => s + br.w * br.d, 0);
      const studsB = b.reduce((s, br) => s + br.w * br.d, 0);
      return studsB - studsA;
    });

    const detachedComponents = comps.slice(1);
    const detachedIds = new Set();
    for (const comp of detachedComponents) {
      for (const br of comp) detachedIds.add(br.id);
    }
    return { detachedIds, componentCount: comps.length, detachedComponents };
  }

  function normalizeChassisWheels(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { left: true, right: true };
    }
    return {
      left: raw.left !== undefined ? Boolean(raw.left) : true,
      right: raw.right !== undefined ? Boolean(raw.right) : true
    };
  }

  function getChassisClearanceCells(ch) {
    const cells = [];
    if (ch.rot === "x") {
      for (let dx = 0; dx < ch.w; dx++) {
        cells.push({ x: ch.x + dx, y: ch.y - 1, z: ch.z, side: "left" });
        cells.push({ x: ch.x + dx, y: ch.y + ch.d, z: ch.z, side: "right" });
      }
    } else {
      for (let dy = 0; dy < ch.d; dy++) {
        cells.push({ x: ch.x - 1, y: ch.y + dy, z: ch.z, side: "left" });
        cells.push({ x: ch.x + ch.w, y: ch.y + dy, z: ch.z, side: "right" });
      }
    }
    return cells;
  }

  function countChassisWheels(bricks) {
    let total = 0;
    for (const br of (bricks || [])) {
      if (br && br.type === "chassis-2x6") {
        const w = normalizeChassisWheels(br.wheels);
        if (w.left) total += 2;
        if (w.right) total += 2;
      }
    }
    return total;
  }

  function packLevelOnce(level, opts) {
    const options = typeof opts === "boolean"
      ? { forceCompact: opts, flipOrient: false, ignoreColor: false, lookahead: "none", preferSmallBridge: false, stripeMode: null }
      : (opts || {});
    const forceCompact = Boolean(options.forceCompact);
    const flipOrient = Boolean(options.flipOrient);
    const ignoreColor = Boolean(options.ignoreColor);
    const lookaheadMode = options.lookahead || "none"; // "none" | "soft" | "hook"
    const preferSmallBridge = Boolean(options.preferSmallBridge);
    const stripeMode = options.stripeMode || null; // null | "x" | "y" | "alt-x" | "alt-y"

    const key = (x, y, z) => `${x},${y},${z}`;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const rawByZ = new Map();
    const chassisByZ = new Map();
    const chassisCells = new Set();
    const placedOcc = new Map();
    const brickById = new Map();
    const bricks = [];
    const __inv = (runtime.getInventory && runtime.getInventory()) || DEFAULT_INVENTORY; const remaining = Object.assign({}, __inv);
    const warnings = [];
    const prunedItems = [];
    const floatingBricks = [];
    const overlapCoords = [];
    const chassisIssues = [];
    const chassisClearanceErrors = [];
    const silentSnaps = [];
    let silentSnapCount = 0;
    let greyBoxCount = 0;
    let unknownBoxColorCount = 0;
    let shortageCount = 0;
    let maxZ = 0;

    for (const ch of (Array.isArray(level.chassis) ? level.chassis : [])) {
      if (!ch || typeof ch !== "object") continue;
      const rot = ch.rot === "y" ? "y" : "x";
      const w = rot === "x" ? 6 : 2;
      const d = rot === "x" ? 2 : 6;
      const x = toInt(ch.x, 0);
      const y = toInt(ch.y, 0);
      const z = Math.max(0, toInt(ch.z, 0));
      let overlap = false;
      for (let dx = 0; dx < w && !overlap; dx++) {
        for (let dy = 0; dy < d && !overlap; dy++) {
          if (chassisCells.has(key(x + dx, y + dy, z))) overlap = true;
        }
      }
      if (overlap) {
        warnings.push(`Đã bỏ 1 khung xe trùng tọa độ ở tầng ${z + 1}.`);
        chassisIssues.push({ kind: "chassis_overlap", x, y, z, part: ch.part || "Khung xe 2x6" });
        continue;
      }
      for (let dx = 0; dx < w; dx++) {
        for (let dy = 0; dy < d; dy++) chassisCells.add(key(x + dx, y + dy, z));
      }
      if (!chassisByZ.has(z)) chassisByZ.set(z, []);
      chassisByZ.get(z).push({ x, y, z, w, d, rot, color: ch.color || "teal", part: ch.part || "Khung xe 2x6", wheels: normalizeChassisWheels(ch.wheels) });
      if (z > maxZ) maxZ = z;
    }

    for (const b of (Array.isArray(level.boxes) ? level.boxes : [])) {
      if (!b || typeof b !== "object") continue;
      const bx = toInt(b.x, 0);
      const by = toInt(b.y, 0);
      const bz = Math.max(0, toInt(b.z, 0));
      const bw = Math.max(1, toInt(b.w, 1));
      const bd = Math.max(1, toInt(b.d, 1));
      const bh = Math.max(1, toInt(b.h, 1));
      let col = b.color;
      if (col === "grey") {
        greyBoxCount++;
        col = "coral";
      } else if (!COLORS[col]) {
        unknownBoxColorCount++;
        col = "coral";
      }
      const part = b.part || "Khối gạch";
      for (let dz = 0; dz < bh; dz++) {
        const z = bz + dz;
        let zMap = rawByZ.get(z);
        if (!zMap) { zMap = new Map(); rawByZ.set(z, zMap); }
        for (let dy = 0; dy < bd; dy++) {
          const y = by + dy;
          for (let dx = 0; dx < bw; dx++) {
            const x = bx + dx;
            const k = key(x, y, z);
            if (!chassisCells.has(k)) {
              zMap.set(k, { x, y, z, color: col, part });
              if (z > maxZ) maxZ = z;
            } else {
              chassisIssues.push({ kind: "box_chassis_overlap", x, y, z, part });
            }
          }
        }
      }
    }

    // Precompute (x, y) occupancy lookup for z + 1 lookahead (raw boxes + chassis)
    const nextOccXYByZ = new Map();
    for (let z = 0; z < maxZ; z++) {
      const s = new Set();
      const nxtMap = rawByZ.get(z + 1);
      if (nxtMap) {
        for (const c of nxtMap.values()) s.add(`${c.x},${c.y}`);
      }
      const nxtCh = chassisByZ.get(z + 1);
      if (nxtCh) {
        for (const ch of nxtCh) {
          for (let dx = 0; dx < ch.w; dx++) {
            for (let dy = 0; dy < ch.d; dy++) s.add(`${ch.x + dx},${ch.y + dy}`);
          }
        }
      }
      if (s.size > 0) nextOccXYByZ.set(z, s);
    }

    const shapesForLayer = (preferredOrient) => {
      const horiz = [
        { type: "2x6", w: 6, d: 2 }, { type: "2x6", w: 2, d: 6 },
        { type: "2x4", w: 4, d: 2 }, { type: "2x4", w: 2, d: 4 },
        { type: "2x2", w: 2, d: 2 },
        { type: "1x2", w: 2, d: 1 }, { type: "1x2", w: 1, d: 2 }
      ];
      const vert = [
        { type: "2x6", w: 2, d: 6 }, { type: "2x6", w: 6, d: 2 },
        { type: "2x4", w: 2, d: 4 }, { type: "2x4", w: 4, d: 2 },
        { type: "2x2", w: 2, d: 2 },
        { type: "1x2", w: 1, d: 2 }, { type: "1x2", w: 2, d: 1 }
      ];
      return preferredOrient === "y" ? vert : horiz;
    };

    let prunedDisconnected = 0;
    let prunedOrphans = 0;
    const colorToId = new Map();
    const idToColor = [];
    const partToId = new Map();
    const idToPart = [];
    const internColor = (c) => {
      let id = colorToId.get(c);
      if (id === undefined) { id = idToColor.length; colorToId.set(c, id); idToColor.push(c); }
      return id;
    };
    const internPart = (p) => {
      let id = partToId.get(p);
      if (id === undefined) { id = idToPart.length; partToId.set(p, id); idToPart.push(p); }
      return id;
    };

    for (let z = 0; z <= maxZ; z++) {
      const isSup = (x, y) => z === 0 || placedOcc.has(key(x, y, z - 1));
      const prevLayerBricks = z > 0 ? bricks.filter(br => br.z === z - 1) : [];
      const prevDomOrient = z > 0 ? getLayerDominantOrient(prevLayerBricks) : null;
      const prevFootprints = new Set(prevLayerBricks.map(pb => `${pb.x},${pb.y},${pb.w},${pb.d}`));
      let preferredOrient = prevDomOrient === "x"
        ? "y"
        : (prevDomOrient === "y" ? "x" : (z % 2 === 0 ? "x" : "y"));
      if (flipOrient) preferredOrient = preferredOrient === "x" ? "y" : "x";

      for (const ch of (chassisByZ.get(z) || [])) {
        let sup = 0;
        const chBelowIds = new Set();
        for (let dx = 0; dx < ch.w; dx++) {
          for (let dy = 0; dy < ch.d; dy++) {
            if (z === 0) {
              sup++;
            } else {
              const bid = placedOcc.get(key(ch.x + dx, ch.y + dy, z - 1));
              if (bid !== undefined) {
                sup++;
                chBelowIds.add(bid);
              }
            }
          }
        }
        if (z > 0 && sup === 0) {
          warnings.push(`Đã bỏ khung xe không tựa vào tầng ${z} (ở tầng ${z + 1}).`);
          chassisIssues.push({ kind: "chassis_unsupported", x: ch.x, y: ch.y, z, part: ch.part || "Khung xe 2x6" });
          continue;
        }
        const allowedCh = CATALOG["chassis-2x6"].allowed;
        const col = snapColorForType("chassis-2x6", ch.color);
        if (!allowedCh.includes(ch.color)) {
          silentSnapCount++;
          if (silentSnaps.length < 15) silentSnaps.push({ type: "chassis-2x6", desired: ch.color, snapped: col });
        }
        if ((remaining["chassis-2x6"] || 0) > 0) remaining["chassis-2x6"]--;
        else shortageCount++;
        const id = bricks.length + 1;
        const chOrient = ch.w > ch.d ? "x" : "y";
        const chBrick = {
          id, type: "chassis-2x6", x: ch.x, y: ch.y, z, w: ch.w, d: ch.d,
          rot: ch.rot, color: col, part: ch.part,
          wheels: normalizeChassisWheels(ch.wheels),
          bridgeCount: z > 0 ? chBelowIds.size : 0,
          isCross: z > 0 && Boolean(prevDomOrient && chOrient !== prevDomOrient)
        };
        bricks.push(chBrick);
        brickById.set(id, chBrick);
        for (let dx = 0; dx < ch.w; dx++) {
          for (let dy = 0; dy < ch.d; dy++) placedOcc.set(key(ch.x + dx, ch.y + dy, z), id);
        }
      }

      const zRaw = rawByZ.get(z);
      if (!zRaw || zRaw.size === 0) continue;

      // Deterministic order sorted by (y, x) — eliminates sensitivity to input box order
      const layerMap = new Map();
      const sortedCells = [...zRaw.values()].sort((a, b) => (a.y - b.y) || (a.x - b.x));
      for (const v of sortedCells) {
        const ck = key(v.x, v.y, z);
        if (!placedOcc.has(ck)) layerMap.set(ck, v);
      }
      if (layerMap.size === 0) continue;

      // Expand isolated 1x1 cells deterministically if possible
      const initialCells = [...layerMap.values()];
      for (const cell of initialCells) {
        const ck = key(cell.x, cell.y, z);
        if (!layerMap.has(ck)) continue;
        const hasNbr = dirs.some(([dx, dy]) => layerMap.has(key(cell.x + dx, cell.y + dy, z)));
        if (hasNbr) continue;

        let expanded = false;
        const candidates = dirs
          .map(([dx, dy]) => ({ nx: cell.x + dx, ny: cell.y + dy }))
          .filter(({ nx, ny }) => !layerMap.has(key(nx, ny, z)) && !placedOcc.has(key(nx, ny, z)));

        const supNbr = candidates.find(({ nx, ny }) => isSup(nx, ny));
        if (supNbr) {
          layerMap.set(key(supNbr.nx, supNbr.ny, z), { x: supNbr.nx, y: supNbr.ny, z, color: cell.color, part: cell.part });
          expanded = true;
        } else if (isSup(cell.x, cell.y) && candidates.length > 0) {
          const p = candidates[0];
          layerMap.set(key(p.nx, p.ny, z), { x: p.nx, y: p.ny, z, color: cell.color, part: cell.part });
          expanded = true;
        }
        if (!expanded) {
          prunedItems.push({ kind: "orphan", x: cell.x, y: cell.y, z: cell.z, color: cell.color, part: cell.part });
          layerMap.delete(ck);
          prunedOrphans++;
        }
      }

      // Prune cells unreachable from supported anchors at z > 0
      if (z > 0 && layerMap.size > 0) {
        const reachable = new Set();
        const queue = [];
        for (const [ck, cell] of layerMap.entries()) {
          if (isSup(cell.x, cell.y)) {
            reachable.add(ck);
            queue.push(cell);
          }
        }
        let qIdx = 0;
        while (qIdx < queue.length) {
          const cur = queue[qIdx++];
          for (const [dx, dy] of dirs) {
            const nk = key(cur.x + dx, cur.y + dy, z);
            if (layerMap.has(nk) && !reachable.has(nk)) {
              reachable.add(nk);
              queue.push(layerMap.get(nk));
            }
          }
        }
        for (const ck of [...layerMap.keys()]) {
          if (!reachable.has(ck)) {
            const c = layerMap.get(ck);
            prunedItems.push({ kind: "disconnected", x: c.x, y: c.y, z: c.z, color: c.color, part: c.part });
            layerMap.delete(ck);
            prunedDisconnected++;
          }
        }
      }

      if (layerMap.size === 0) continue;

      // Build flat typed-array grid for fast deterministic packing (avoids string key churn)
      let lMinX = Infinity, lMaxX = -Infinity, lMinY = Infinity, lMaxY = -Infinity;
      for (const c of layerMap.values()) {
        if (c.x < lMinX) lMinX = c.x;
        if (c.x > lMaxX) lMaxX = c.x;
        if (c.y < lMinY) lMinY = c.y;
        if (c.y > lMaxY) lMaxY = c.y;
      }
      const GW = lMaxX - lMinX + 1;
      const GH = lMaxY - lMinY + 1;
      const GSIZE = GW * GH;
      const nextXY = nextOccXYByZ.get(z) || null;
      const hasNextLayer = Boolean(nextXY && nextXY.size > 0);
      const shapes = shapesForLayer(preferredOrient);

      const remGrid = new Uint8Array(GSIZE);
      const supIdGrid = new Int32Array(GSIZE);
      supIdGrid.fill(-1);
      const nextGrid = new Uint8Array(GSIZE);
      const colorIdGrid = new Int32Array(GSIZE);
      const partIdGrid = new Int32Array(GSIZE);
      const activeIndices = [];

      let layerNextCount = 0;
      let unsupTotal = 0;

      const orderedCells = [...layerMap.values()].sort((a, b) => (a.y - b.y) || (a.x - b.x));
      for (const c of orderedCells) {
        const gx = c.x - lMinX;
        const gy = c.y - lMinY;
        const idx = gy * GW + gx;
        remGrid[idx] = 1;
        colorIdGrid[idx] = internColor(c.color);
        partIdGrid[idx] = internPart(c.part);
        activeIndices.push(idx);
        if (z === 0) {
          supIdGrid[idx] = 0;
        } else {
          const bid = placedOcc.get(key(c.x, c.y, z - 1));
          if (bid !== undefined) supIdGrid[idx] = bid;
          else unsupTotal++;
        }
        if (hasNextLayer && nextXY.has(`${c.x},${c.y}`)) {
          nextGrid[idx] = 1;
          layerNextCount++;
        }
      }

      // Track cells in z that sit next to a z+1 anchored cell (helps z=0 wings cross seam)
      const layerHasNextOverlap = hasNextLayer && layerNextCount > 0;
      const remCountTotal = activeIndices.length;
      let remCount = remCountTotal;

      const visBuf = new Uint16Array(GSIZE);
      const bfsQueue = new Int32Array(GSIZE);
      let visStamp = 0;

      // Reusable buffers for brick evaluation
      const covIdx = new Int32Array(12);
      const belowIdBuf = new Int32Array(12);
      const nbrSeen = new Uint8Array(GSIZE);
      let nbrStamp = 0;

      // Helper to commit a validated candidate brick onto remGrid / placedOcc
      const commitBrick = (sType, x0, y0, w, d, cList, cLen, belowLen, shapeIsCross) => {
        const colorCounts = new Map();
        const partCounts = new Map();
        for (let ci = 0; ci < cLen; ci++) {
          const idx = cList[ci];
          const cid = colorIdGrid[idx];
          const pid = partIdGrid[idx];
          colorCounts.set(cid, (colorCounts.get(cid) || 0) + 1);
          partCounts.set(pid, (partCounts.get(pid) || 0) + 1);
        }
        let domCid = 0, domCC = -1;
        for (const [cid, cnt] of colorCounts.entries()) {
          if (cnt > domCC) { domCC = cnt; domCid = cid; }
        }
        let domPid = 0, domPC = -1;
        for (const [pid, cnt] of partCounts.entries()) {
          if (cnt > domPC) { domPC = cnt; domPid = pid; }
        }
        const domColor = idToColor[domCid];
        const domPart = idToPart[domPid];
        const allowed = CATALOG[sType].allowed;
        const realColor = snapColorForType(sType, domColor);
        if (!allowed.includes(domColor)) {
          silentSnapCount++;
          if (silentSnaps.length < 15) silentSnaps.push({ type: sType, desired: domColor, snapped: realColor });
        }
        if ((remaining[sType] || 0) > 0) remaining[sType]--;
        else shortageCount++;

        const id = bricks.length + 1;
        const placedBrick = {
          id, type: sType,
          x: x0, y: y0, z, w, d,
          rot: w >= d ? "x" : "y", color: realColor, part: domPart,
          bridgeCount: z > 0 ? belowLen : 0,
          isCross: shapeIsCross
        };
        bricks.push(placedBrick);
        brickById.set(id, placedBrick);

        for (let ci = 0; ci < cLen; ci++) {
          const idx = cList[ci];
          remGrid[idx] = 0;
          if (z > 0 && supIdGrid[idx] < 0) unsupTotal--;
          if (layerHasNextOverlap && nextGrid[idx]) layerNextCount--;
          const cy = (idx / GW) | 0;
          const cx = idx - cy * GW;
          placedOcc.set(key(lMinX + cx, lMinY + cy, z), id);
          remCount--;
        }
      };

      // Fast deterministic stripe-packing strategy (eliminates greedy 1x1 orphan holes on solid/even layers!)
      if (stripeMode) {
        const bandOrient = (stripeMode === "alt-x" || stripeMode === "bond-x")
          ? (stripeMode === "bond-x" ? "x" : (z % 2 === 0 ? "x" : "y"))
          : (stripeMode === "bond-y" ? "y" : (stripeMode === "alt-y" ? (z % 2 === 0 ? "y" : "x") : stripeMode));
        const tryStripeShape = (gx0, gy0, sType, w, d) => {
          if (gx0 < 0 || gy0 < 0 || gx0 + w > GW || gy0 + d > GH) return false;
          let supCount = 0, belowLen = 0, cLen = 0;
          for (let dx = 0; dx < w; dx++) {
            for (let dy = 0; dy < d; dy++) {
              const idx = (gy0 + dy) * GW + (gx0 + dx);
              if (!remGrid[idx]) return false;
              covIdx[cLen++] = idx;
              if (z === 0) supCount++;
              else {
                const bid = supIdGrid[idx];
                if (bid >= 0) {
                  supCount++;
                  let dup = false;
                  for (let bi = 0; bi < belowLen; bi++) {
                    if (belowIdBuf[bi] === bid) { dup = true; break; }
                  }
                  if (!dup) belowIdBuf[belowLen++] = bid;
                }
              }
            }
          }
          if (z > 0 && supCount === 0) return false;
          const shapeOrient = w > d ? "x" : (d > w ? "y" : null);
          const isCross = z > 0 && Boolean(prevDomOrient && w !== d && shapeOrient !== prevDomOrient);
          commitBrick(sType, lMinX + gx0, lMinY + gy0, w, d, covIdx, cLen, belowLen, isCross);
          return true;
        };

        const bandSpecs = bandOrient === "x"
          ? [{ t: "2x6", w: 6, d: 2 }, { t: "2x4", w: 4, d: 2 }, { t: "2x2", w: 2, d: 2 }, { t: "1x2", w: 1, d: 2 }]
          : [{ t: "2x6", w: 2, d: 6 }, { t: "2x4", w: 2, d: 4 }, { t: "2x2", w: 2, d: 2 }, { t: "1x2", w: 2, d: 1 }];

        // Pass A: 2-wide aligned bands (with optional running-bond offset on odd layers to bridge EVERY x & y seam!)
        const isBond = stripeMode === "bond-x" || stripeMode === "bond-y";
        const bondShift = isBond && (z % 2 === 1);
        if (bandOrient === "x") {
          const yStart = bondShift ? 1 : 0;
          if (bondShift) {
            // Single top row gy=0 paired horizontally by 1x2 (2x1) starting staggered if possible
            let gx = 0;
            while (gx < GW) {
              if (!remGrid[gx]) { gx++; continue; }
              if (tryStripeShape(gx, 0, "1x2", 2, 1)) gx += 2;
              else gx++;
            }
          }
          for (let gy = yStart; gy + 1 < GH; gy += 2) {
            let gx = 0;
            if (bondShift) {
              let run = 0;
              while (gx + run < GW && remGrid[gy * GW + gx + run] && remGrid[(gy + 1) * GW + gx + run]) run++;
              if (run >= 6 && run % 2 === 0) {
                if (tryStripeShape(gx, gy, "2x4", 4, 2)) gx += 4;
              }
            } else if ((stripeMode === "x") && (z % 2 === 1) && ((gy >> 1) % 2 === 0)) {
              let run = 0;
              while (gx + run < GW && remGrid[gy * GW + gx + run] && remGrid[(gy + 1) * GW + gx + run]) run++;
              if (run >= 8 && run % 2 === 0) {
                if (tryStripeShape(gx, gy, "2x2", 2, 2)) gx += 2;
              }
            }
            while (gx < GW) {
              if (!remGrid[gy * GW + gx] || !remGrid[(gy + 1) * GW + gx]) { gx++; continue; }
              let placed = false;
              for (const sp of bandSpecs) {
                if (tryStripeShape(gx, gy, sp.t, sp.w, sp.d)) { gx += sp.w; placed = true; break; }
              }
              if (!placed) gx++;
            }
          }
          if (bondShift && ((GH - yStart) % 2 === 1)) {
            const gyLast = GH - 1;
            let gx = 0;
            while (gx < GW) {
              if (!remGrid[gyLast * GW + gx]) { gx++; continue; }
              if (tryStripeShape(gx, gyLast, "1x2", 2, 1)) gx += 2;
              else gx++;
            }
          }
        } else {
          const xStart = bondShift ? 1 : 0;
          if (bondShift) {
            let gy = 0;
            while (gy < GH) {
              if (!remGrid[gy * GW]) { gy++; continue; }
              if (tryStripeShape(0, gy, "1x2", 1, 2)) gy += 2;
              else gy++;
            }
          }
          for (let gx = xStart; gx + 1 < GW; gx += 2) {
            let gy = 0;
            if (bondShift) {
              let run = 0;
              while (gy + run < GH && remGrid[(gy + run) * GW + gx] && remGrid[(gy + run) * GW + gx + 1]) run++;
              if (run >= 6 && run % 2 === 0) {
                if (tryStripeShape(gx, gy, "2x4", 2, 4)) gy += 4;
              }
            } else if ((stripeMode === "y") && (z % 2 === 1) && ((gx >> 1) % 2 === 0)) {
              let run = 0;
              while (gy + run < GH && remGrid[(gy + run) * GW + gx] && remGrid[(gy + run) * GW + gx + 1]) run++;
              if (run >= 8 && run % 2 === 0) {
                if (tryStripeShape(gx, gy, "2x2", 2, 2)) gy += 2;
              }
            }
            while (gy < GH) {
              if (!remGrid[gy * GW + gx] || !remGrid[gy * GW + gx + 1]) { gy++; continue; }
              let placed = false;
              for (const sp of bandSpecs) {
                if (tryStripeShape(gx, gy, sp.t, sp.w, sp.d)) { gy += sp.d; placed = true; break; }
              }
              if (!placed) gy++;
            }
          }
          if (bondShift && ((GW - xStart) % 2 === 1)) {
            const gxLast = GW - 1;
            let gy = 0;
            while (gy < GH) {
              if (!remGrid[gy * GW + gxLast]) { gy++; continue; }
              if (tryStripeShape(gxLast, gy, "1x2", 1, 2)) gy += 2;
              else gy++;
            }
          }
        }

        // Pass B: sweep any leftover strips or single-row/col overhangs cleanly
        const allSpecs = bandOrient === "x"
          ? [{ t: "2x6", w: 6, d: 2 }, { t: "2x4", w: 4, d: 2 }, { t: "2x6", w: 2, d: 6 }, { t: "2x4", w: 2, d: 4 }, { t: "2x2", w: 2, d: 2 }, { t: "1x2", w: 2, d: 1 }, { t: "1x2", w: 1, d: 2 }]
          : [{ t: "2x6", w: 2, d: 6 }, { t: "2x4", w: 2, d: 4 }, { t: "2x6", w: 6, d: 2 }, { t: "2x4", w: 4, d: 2 }, { t: "2x2", w: 2, d: 2 }, { t: "1x2", w: 1, d: 2 }, { t: "1x2", w: 2, d: 1 }];
        let progressed = true;
        while (remCount > 0 && progressed) {
          progressed = false;
          for (let ai = 0; ai < activeIndices.length && remCount > 0; ai++) {
            const idx = activeIndices[ai];
            if (!remGrid[idx]) continue;
            const gy0 = (idx / GW) | 0;
            const gx0 = idx - gy0 * GW;
            for (const sp of allSpecs) {
              if (tryStripeShape(gx0, gy0, sp.t, sp.w, sp.d)) { progressed = true; break; }
            }
          }
        }
      }

      while (!stripeMode && remCount > 0) {
        let best = null;

        for (let ai = 0; ai < activeIndices.length; ai++) {
          const startIdx = activeIndices[ai];
          if (!remGrid[startIdx]) continue;
          const gy0 = Math.floor(startIdx / GW);
          const gx0 = startIdx - gy0 * GW;
          const x0 = lMinX + gx0;
          const y0 = lMinY + gy0;

          for (let si = 0; si < shapes.length; si++) {
            const s = shapes[si];
            if (gx0 + s.w > GW || gy0 + s.d > GH) continue;

            let allInside = true;
            let supCount = 0;
            let unsupportedCovered = 0;
            let nextOverlap = 0;
            let belowLen = 0;
            let covLen = 0;
            const firstColor = colorIdGrid[startIdx];
            let sameColor = true;

            for (let dx = 0; dx < s.w && allInside; dx++) {
              const gx = gx0 + dx;
              for (let dy = 0; dy < s.d; dy++) {
                const idx = (gy0 + dy) * GW + gx;
                if (!remGrid[idx]) { allInside = false; break; }
                covIdx[covLen++] = idx;
                if (colorIdGrid[idx] !== firstColor) sameColor = false;
                if (layerHasNextOverlap && nextGrid[idx]) nextOverlap++;
                if (z === 0) {
                  supCount++;
                } else {
                  const bid = supIdGrid[idx];
                  if (bid >= 0) {
                    supCount++;
                    let dup = false;
                    for (let bi = 0; bi < belowLen; bi++) {
                      if (belowIdBuf[bi] === bid) { dup = true; break; }
                    }
                    if (!dup) belowIdBuf[belowLen++] = bid;
                  } else {
                    unsupportedCovered++;
                  }
                }
              }
            }
            if (!allInside) continue;
            if (z > 0 && supCount === 0) continue;

            // Temporarily clear covered cells for fast neighbor/pocket/BFS checks
            for (let ci = 0; ci < covLen; ci++) remGrid[covIdx[ci]] = 0;

            // Local orphan-pocket check: count adjacent remaining cells left with 0 free neighbors
            nbrStamp = (nbrStamp + 1) & 0xff;
            if (nbrStamp === 0) { nbrSeen.fill(0); nbrStamp = 1; }
            let isolatedAfter = 0;
            for (let ci = 0; ci < covLen; ci++) {
              const cIdx = covIdx[ci];
              const cy = Math.floor(cIdx / GW);
              const cx = cIdx - cy * GW;
              // 4 orthogonal neighbors
              for (let di = 0; di < 4; di++) {
                const nx = cx + dirs[di][0];
                const ny = cy + dirs[di][1];
                if (nx < 0 || nx >= GW || ny < 0 || ny >= GH) continue;
                const nIdx = ny * GW + nx;
                if (!remGrid[nIdx] || nbrSeen[nIdx] === nbrStamp) continue;
                nbrSeen[nIdx] = nbrStamp;
                let freeNbr = 0;
                if (nx > 0 && remGrid[nIdx - 1]) freeNbr++;
                if (nx + 1 < GW && remGrid[nIdx + 1]) freeNbr++;
                if (ny > 0 && remGrid[nIdx - GW]) freeNbr++;
                if (ny + 1 < GH && remGrid[nIdx + GW]) freeNbr++;
                if (freeNbr === 0) isolatedAfter++;
              }
            }

            // Fast local floatingAfter check ONLY on z > 0 when unsupported cells still remain
            let floatingAfter = 0;
            if (z > 0 && (unsupTotal - unsupportedCovered) > 0) {
              if (visStamp >= 60000) { visBuf.fill(0); visStamp = 0; }
              const safeStamp = ++visStamp;
              for (let ci = 0; ci < covLen; ci++) {
                const cIdx = covIdx[ci];
                const cy = (cIdx / GW) | 0;
                const cx = cIdx - cy * GW;
                for (let di = 0; di < 4; di++) {
                  const nx = cx + dirs[di][0];
                  const ny = cy + dirs[di][1];
                  if (nx < 0 || nx >= GW || ny < 0 || ny >= GH) continue;
                  const nIdx = ny * GW + nx;
                  if (!remGrid[nIdx] || supIdGrid[nIdx] >= 0 || visBuf[nIdx] >= safeStamp) continue;
                  if (visStamp >= 65000) break;
                  const curStamp = ++visStamp;
                  let qHead = 0, qTail = 0, foundSup = false;
                  visBuf[nIdx] = curStamp;
                  bfsQueue[qTail++] = nIdx;
                  while (qHead < qTail && !foundSup) {
                    const qIdx = bfsQueue[qHead++];
                    const qy = (qIdx / GW) | 0;
                    const qx = qIdx - qy * GW;
                    if (qx > 0) {
                      const m = qIdx - 1;
                      if (remGrid[m]) {
                        if (supIdGrid[m] >= 0 || visBuf[m] === safeStamp) { foundSup = true; break; }
                        if (visBuf[m] !== curStamp) { visBuf[m] = curStamp; bfsQueue[qTail++] = m; }
                      }
                    }
                    if (qx + 1 < GW) {
                      const m = qIdx + 1;
                      if (remGrid[m]) {
                        if (supIdGrid[m] >= 0 || visBuf[m] === safeStamp) { foundSup = true; break; }
                        if (visBuf[m] !== curStamp) { visBuf[m] = curStamp; bfsQueue[qTail++] = m; }
                      }
                    }
                    if (qy > 0) {
                      const m = qIdx - GW;
                      if (remGrid[m]) {
                        if (supIdGrid[m] >= 0 || visBuf[m] === safeStamp) { foundSup = true; break; }
                        if (visBuf[m] !== curStamp) { visBuf[m] = curStamp; bfsQueue[qTail++] = m; }
                      }
                    }
                    if (qy + 1 < GH) {
                      const m = qIdx + GW;
                      if (remGrid[m]) {
                        if (supIdGrid[m] >= 0 || visBuf[m] === safeStamp) { foundSup = true; break; }
                        if (visBuf[m] !== curStamp) { visBuf[m] = curStamp; bfsQueue[qTail++] = m; }
                      }
                    }
                  }
                  if (foundSup) {
                    for (let qi = 0; qi < qTail; qi++) visBuf[bfsQueue[qi]] = safeStamp;
                  } else {
                    floatingAfter += qTail;
                  }
                }
              }
            }

            // Restore remGrid
            for (let ci = 0; ci < covLen; ci++) remGrid[covIdx[ci]] = 1;

            const area = s.w * s.d;
            const unbridgedCovered = layerHasNextOverlap ? (area - nextOverlap) : 0;
            const inStock = (remaining[s.type] || 0) > 0;
            const isNonSquare = s.w !== s.d;
            const shapeOrient = s.w > s.d ? "x" : (s.d > s.w ? "y" : null);
            const crossBonus = (!isNonSquare || shapeOrient !== preferredOrient)
              ? 0
              : (forceCompact
                  ? (s.type === "2x6" ? 32 : s.type === "2x4" ? 26 : 0)
                  : (s.type === "2x6" ? 55 : s.type === "2x4" ? 48 : 8));
            const bridgeBonus = belowLen * 28 + (belowLen >= 2 ? 45 : 0);
            const sameFootprint = z > 0 && prevFootprints.has(`${x0},${y0},${s.w},${s.d}`);
            const sameFootprintPenalty = sameFootprint
              ? (s.type === "2x2" ? (forceCompact ? -18 : -20) : (forceCompact ? -26 : -40))
              : 0;
            let alignedSeamPenalty = 0;
            if (z > 0 && isNonSquare && belowLen === 1 && !sameFootprint) {
              const belowBr = brickById.get(belowIdBuf[0]);
              if (belowBr) {
                const alignedLongEnds = s.w > s.d
                  ? (belowBr.x === x0 && belowBr.x + belowBr.w === x0 + s.w)
                  : (belowBr.y === y0 && belowBr.y + belowBr.d === y0 + s.d);
                if (alignedLongEnds) alignedSeamPenalty = -18;
              }
            }

            // Bounded z + 1 footprint penetration / anchor lookahead (never proportional so clean layers stay intact)
            let lookaheadScore = 0;
            if (lookaheadMode !== "none" && layerHasNextOverlap) {
              if (lookaheadMode === "hook") {
                if (nextOverlap > 0 && unbridgedCovered > 0 && nextOverlap <= 2) {
                  lookaheadScore = 220;
                } else if (nextOverlap > 2 && unbridgedCovered > 0) {
                  lookaheadScore = 80;
                } else if (nextOverlap === 0) {
                  lookaheadScore = -220;
                }
              } else {
                if (nextOverlap > 0 && unbridgedCovered > 0) {
                  lookaheadScore = 120;
                } else if (nextOverlap === 0) {
                  lookaheadScore = -180;
                }
              }
            }
            const smallBridgeBonus = (preferSmallBridge && z > 0 && s.type === "2x4") ? 75 : 0;

            const score =
              -floatingAfter * 1500
              -isolatedAfter * 1400
              + unsupportedCovered * 160
              + lookaheadScore
              + smallBridgeBonus
              + (supCount >= 2 ? 40 : 0)
              + bridgeBonus
              + crossBonus
              + sameFootprintPenalty
              + alignedSeamPenalty
              + area * (forceCompact ? 34 : 18)
              + (sameColor && !forceCompact && !ignoreColor ? 65 : 0)
              + (inStock ? 20 : 0);

            if (!best || score > best.score) {
              best = {
                s, x0, y0, gx0, gy0,
                covered: covIdx.slice(0, covLen),
                score,
                bridgeCount: z > 0 ? belowLen : 0,
                isCross: z > 0 && Boolean(prevDomOrient && isNonSquare && shapeOrient !== prevDomOrient)
              };
            }
          }
        }

        if (!best) break;
        commitBrick(best.s.type, best.x0, best.y0, best.s.w, best.s.d, best.covered, best.covered.length, best.bridgeCount, best.isCross);
      }

      if (remCount > 0) {
        for (let ai = 0; ai < activeIndices.length; ai++) {
          const idx = activeIndices[ai];
          if (!remGrid[idx]) continue;
          const cy = Math.floor(idx / GW);
          const cx = idx - cy * GW;
          prunedItems.push({
            kind: "orphan",
            x: lMinX + cx,
            y: lMinY + cy,
            z,
            color: idToColor[colorIdGrid[idx]],
            part: idToPart[partIdGrid[idx]]
          });
          prunedOrphans++;
        }
      }
    }

    if (prunedDisconnected > 0) {
      warnings.push(`Đã tự bỏ ${prunedDisconnected} ô lơ lửng không bám được tầng dưới.`);
    }
    if (prunedOrphans > 0) {
      warnings.push(`Đã tự bỏ ${prunedOrphans} ô lẻ không thể ghép bằng gạch 1x2+ mà vẫn giữ bám tầng.`);
    }

    const occ = new Map();
    let overlapErrors = 0;
    let invalidColors = 0;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const br of bricks) {
      if (!CATALOG[br.type] || !CATALOG[br.type].allowed.includes(br.color)) invalidColors++;
      for (let dx = 0; dx < br.w; dx++) {
        for (let dy = 0; dy < br.d; dy++) {
          const vx = br.x + dx, vy = br.y + dy;
          const k = key(vx, vy, br.z);
          if (occ.has(k)) {
            overlapErrors++;
            if (overlapCoords.length < 20) {
              overlapCoords.push({ x: vx, y: vy, z: br.z, part: br.part });
            }
          }
          occ.set(k, br.id);
          if (vx < minX) minX = vx; if (vx > maxX) maxX = vx;
          if (vy < minY) minY = vy; if (vy > maxY) maxY = vy;
        }
      }
    }

    const connectivity = computeConnectivity(bricks, occ);
    const detachedIds = connectivity.detachedIds;
    const detachedCount = detachedIds.size;
    const componentCount = connectivity.componentCount;
    if (detachedCount > 0) {
      warnings.push(`Có ${detachedCount} viên rời khỏi thân chính (${componentCount} cụm tách rời) do chưa có gạch bắc cầu tầng trên.`);
    }

    let floating = 0, weak = 0;
    for (const br of bricks) {
      if (br.z === 0) continue;
      let sup = 0;
      for (let dx = 0; dx < br.w; dx++) {
        for (let dy = 0; dy < br.d; dy++) {
          if (occ.has(key(br.x + dx, br.y + dy, br.z - 1))) sup++;
        }
      }
      if (sup === 0) {
        floating++;
        floatingBricks.push(br);
      } else if (sup < 2) {
        weak++;
      }
    }
    if (floating > 0) warnings.push(`Có ${floating} viên chưa tựa vào tầng dưới.`);
    if (weak > 0) warnings.push(`Có ${weak} viên bám 1 nút vào tầng dưới, nên ấn chặt tay.`);
    if (greyBoxCount > 0) warnings.push(`Có ${greyBoxCount} box dùng màu "grey" (chỉ dành cho bánh xe), đã tự đổi sang màu gạch hợp lệ.`);
    if (unknownBoxColorCount > 0) warnings.push(`Có ${unknownBoxColorCount} box dùng màu không có trong bảng màu, đã tự ánh xạ.`);
    if (shortageCount > 0) warnings.push(`Vượt kho hiện tại ${shortageCount} viên (tăng số lượng trong tab Kho & JSON).`);

    let sumX = 0, sumY = 0, totalStuds = 0;
    let bMinX = Infinity, bMaxX = -Infinity, bMinY = Infinity, bMaxY = -Infinity;
    for (const br of bricks) {
      const area = br.w * br.d;
      sumX += (br.x + br.w / 2) * area;
      sumY += (br.y + br.d / 2) * area;
      totalStuds += area;
      if (br.z === 0) {
        bMinX = Math.min(bMinX, br.x); bMaxX = Math.max(bMaxX, br.x + br.w);
        bMinY = Math.min(bMinY, br.y); bMaxY = Math.max(bMaxY, br.y + br.d);
      }
    }
    if (totalStuds > 0 && bMinX < Infinity) {
      const cgX = sumX / totalStuds, cgY = sumY / totalStuds;
      if (cgX < bMinX - 0.5 || cgX > bMaxX + 0.5 || cgY < bMinY - 0.5 || cgY > bMaxY + 0.5) {
        warnings.push("Trọng tâm hơi lệch nhẹ, đặt trên mặt phẳng để đứng vững.");
      }
    }

    const layers = bricks.length ? Math.max(1, ...bricks.map(b => b.z + 1)) : 1;
    const interlock = computeInterlockStats(bricks, layers);
    if (interlock.totalTransitions >= 3 && interlock.lockedLayers === 0) {
      warnings.push("Các tầng đang xếp thẳng mạch (chưa có tầng đảo hướng hay bắc cầu), nên mở rộng khối thân từ 4 nút trở lên để tăng độ cứng.");
    }

    // Check axle clearance zone on both long sides of every placed chassis-2x6 (regardless of wheel mount state)
    for (const chBrick of bricks) {
      if (chBrick.type !== "chassis-2x6") continue;
      const zRaw = rawByZ.get(chBrick.z);
      const zCh = chassisByZ.get(chBrick.z) || [];
      const zoneCells = getChassisClearanceCells(chBrick);
      for (const zc of zoneCells) {
        const ck = key(zc.x, zc.y, zc.z);
        if (zRaw && zRaw.has(ck)) {
          const hit = zRaw.get(ck);
          chassisClearanceErrors.push({
            kind: "axle_clearance",
            z: zc.z,
            side: zc.side,
            chassisPart: chBrick.part || "Khung xe 2x6",
            chassisX: chBrick.x,
            chassisY: chBrick.y,
            chassisRot: chBrick.rot,
            blockerKind: "brick",
            part: hit.part || "Khối gạch",
            color: hit.color || "coral",
            x: zc.x,
            y: zc.y
          });
        }
        for (const otherCh of zCh) {
          if (otherCh.x === chBrick.x && otherCh.y === chBrick.y && otherCh.z === chBrick.z) continue;
          if (zc.x >= otherCh.x && zc.x < otherCh.x + otherCh.w && zc.y >= otherCh.y && zc.y < otherCh.y + otherCh.d) {
            chassisClearanceErrors.push({
              kind: "axle_clearance",
              z: zc.z,
              side: zc.side,
              chassisPart: chBrick.part || "Khung xe 2x6",
              chassisX: chBrick.x,
              chassisY: chBrick.y,
              chassisRot: chBrick.rot,
              blockerKind: "chassis",
              part: otherCh.part || "Khung xe 2x6",
              color: otherCh.color || "teal",
              x: zc.x,
              y: zc.y
            });
          }
        }
      }
    }
    if (chassisClearanceErrors.length > 0) {
      warnings.unshift(`Phát hiện ${chassisClearanceErrors.length} ô gạch đặt sát sườn có trục bánh xe của chassis-2x6.`);
    }

    const wheelCount = countChassisWheels(bricks);
    const __curInv = (runtime.getInventory && runtime.getInventory()) || DEFAULT_INVENTORY;
    const __curPl = (runtime.getPayload && runtime.getPayload()) || null;
    const hasExplicitWheelInv = Boolean(
      __curInv && Object.prototype.hasOwnProperty.call(__curInv, "wheel") &&
      !(__curPl && __curPl.defaultInventory && !Object.prototype.hasOwnProperty.call(__curPl.defaultInventory, "wheel"))
    );
    const availWheels = hasExplicitWheelInv ? Math.max(0, toInt(__curInv.wheel, 0)) : wheelCount;
    const wheelShortage = Math.max(0, wheelCount - availWheels);
    if (wheelShortage > 0) {
      shortageCount += wheelShortage;
    }

    const variantB = buildVariantBData(bricks);
    const signature = bricks.map(b => {
      const ws = b.type === "chassis-2x6" ? `:w${b.wheels && b.wheels.left === false ? 0 : 1}${b.wheels && b.wheels.right === false ? 0 : 1}` : "";
      return `${b.type}:${b.color}:${b.x},${b.y},${b.z},${b.w}x${b.d}${ws}`;
    }).join("|");

    return {
      bricks, bricksB: variantB.bricksB,
      variantBMap: variantB.mapByType,
      variantBOptions: variantB.optionCountByType,
      variantACountsByType: variantB.byTypeCounts,
      signature,
      interlock,
      occ, layers, warnings, floating, weak, overlapErrors, invalidColors,
      prunedDisconnected, prunedOrphans,
      detachedIds, detachedCount, componentCount,
      detachedComponents: connectivity.detachedComponents,
      prunedItems, floatingBricks, overlapCoords, chassisIssues, chassisClearanceErrors,
      wheelCount, wheelShortage,
      shortageCount, overBudget: false, maxBricks: 0,
      silentSnapCount, silentSnaps, greyBoxCount, unknownBoxColorCount,
      bounds: {
        minX: isFinite(minX) ? minX : 0, maxX: isFinite(maxX) ? maxX : 1,
        minY: isFinite(minY) ? minY : 0, maxY: isFinite(maxY) ? maxY : 1
      }
    };
  }

  function packScoreTuple(res, cap) {
    const linkFail = hasLinkFailure(res) ? 1 : 0;
    const detFloat = (res.floating || 0) + (res.detachedCount || 0);
    const pruned = (res.prunedDisconnected || 0) + (res.prunedOrphans || 0);
    const over = (cap > 0 && res.bricks.length > cap) ? 1 : 0;
    return [
      linkFail,
      detFloat,
      pruned,
      over,
      res.weak || 0,
      res.bricks.length,
      res.silentSnapCount || 0
    ];
  }

  function isBetterPack(cand, best, cap) {
    const a = packScoreTuple(cand, cap);
    const b = packScoreTuple(best, cap);
    for (let i = 0; i < a.length; i++) {
      if (a[i] !== b[i]) return a[i] < b[i];
    }
    return false;
  }

  function isCleanPack(res, cap) {
    const over = cap > 0 && res.bricks.length > cap;
    return !hasLinkFailure(res) && !over && (res.weak || 0) === 0;
  }

  function packLevel(level) {
    const __pl = (runtime.getPayload && runtime.getPayload()) || null; const cap = Number((level && level.maxBricks) || (__pl && __pl.maxBricks) || 0) || 0;
    const baseOpts = { forceCompact: false, flipOrient: false, ignoreColor: false, lookahead: "none", preferSmallBridge: false };
    let best = packLevelOnce(level, baseOpts);
    let bestOpts = baseOpts;

    if (!isCleanPack(best, cap)) {
      const strategies = [
        { forceCompact: false, flipOrient: false, ignoreColor: false, lookahead: "soft", preferSmallBridge: false, stripeMode: null },
        { forceCompact: false, flipOrient: false, ignoreColor: false, lookahead: "hook", preferSmallBridge: false, stripeMode: null },
        { forceCompact: false, flipOrient: false, ignoreColor: false, lookahead: "soft", preferSmallBridge: true, stripeMode: null },
        { forceCompact: true, flipOrient: false, ignoreColor: true, lookahead: "none", preferSmallBridge: false, stripeMode: "bond-x" },
        { forceCompact: true, flipOrient: false, ignoreColor: true, lookahead: "none", preferSmallBridge: false, stripeMode: "bond-y" },
        { forceCompact: true, flipOrient: false, ignoreColor: true, lookahead: "none", preferSmallBridge: false, stripeMode: "alt-x" },
        { forceCompact: true, flipOrient: false, ignoreColor: true, lookahead: "none", preferSmallBridge: false, stripeMode: "alt-y" },
        { forceCompact: true, flipOrient: false, ignoreColor: true, lookahead: "none", preferSmallBridge: false, stripeMode: "x" },
        { forceCompact: true, flipOrient: false, ignoreColor: true, lookahead: "none", preferSmallBridge: false, stripeMode: "y" },
      ];
      if (cap > 0 && best.bricks.length > cap) {
        strategies.push({ forceCompact: true, flipOrient: false, ignoreColor: false, lookahead: "soft", preferSmallBridge: false, stripeMode: null });
      }
      strategies.push({ forceCompact: true, flipOrient: true, ignoreColor: true, lookahead: "hook", preferSmallBridge: true, stripeMode: null });

      for (const st of strategies) {
        const cand = packLevelOnce(level, st);
        if (isBetterPack(cand, best, cap)) {
          best = cand;
          bestOpts = st;
        }
        if (isCleanPack(best, cap)) break;
      }
    }

    if (bestOpts.forceCompact) {
      best.warnings.unshift("Đã tự gộp gạch lớn hơn để tối ưu liên kết / giới hạn số lượng.");
    }
    best.maxBricks = cap;
    if (cap > 0 && best.bricks.length > cap) {
      best.overBudget = true;
      best.warnings.unshift(`Đang dùng ${best.bricks.length} viên, vượt giới hạn ${cap} gạch.`);
    }
    return best;
  }

  function hasLinkFailure(res) {
    if (!res) return false;
    return (
      res.floating > 0 ||
      (res.detachedCount || 0) > 0 ||
      (res.prunedDisconnected || 0) > 0 ||
      (res.prunedOrphans || 0) > 0 ||
      res.overlapErrors > 0 ||
      Boolean(res.chassisIssues && res.chassisIssues.length > 0) ||
      Boolean(res.chassisClearanceErrors && res.chassisClearanceErrors.length > 0)
    );
  }

  function groupPrunedItems(items, kind) {
    const map = new Map();
    for (const it of (items || [])) {
      if (it.kind !== kind) continue;
      const gk = `${it.z}|${it.part}|${it.color}`;
      if (!map.has(gk)) {
        map.set(gk, {
          z: it.z,
          part: it.part || "Khối gạch",
          color: it.color || "coral",
          count: 0,
          minX: it.x, maxX: it.x,
          minY: it.y, maxY: it.y
        });
      }
      const g = map.get(gk);
      g.count++;
      if (it.x < g.minX) g.minX = it.x;
      if (it.x > g.maxX) g.maxX = it.x;
      if (it.y < g.minY) g.minY = it.y;
      if (it.y > g.maxY) g.maxY = it.y;
    }
    return [...map.values()].sort((a, b) => (a.z - b.z) || (a.minX - b.minX) || (a.minY - b.minY));
  }

  function buildFixPrompt(modelPayload, level, res) {
    const title = (modelPayload && modelPayload.title) || "Mô hình gạch";
    const cap = res.maxBricks || (level && level.maxBricks) || (modelPayload && modelPayload.maxBricks) || 0;
    const capText = cap > 0 ? ` (maxBricks: ${cap})` : "";
    const lines = [
      `JSON mô hình "${title}"${capText} vừa nạp chưa thực hiện được vì có block không có liên kết. Hãy sửa lại và trả về duy nhất 1 khối code json hoàn chỉnh (không mở HTML viewer, không giải thích dài).`,
      ""
    ];

    const issues = [];
    const detachedComps = res.detachedComponents || [];
    if (detachedComps.length > 0) {
      issues.push(`- Cụm bị rời khỏi khối chính (${detachedComps.length} cụm):`);
      detachedComps.forEach((comp, idx) => {
        const hasGround = comp.some(br => br.z === 0);
        const hint = hasGround
          ? "ở tầng 1 cần mở rộng/đặt gạch tầng 2 bắc qua đường nối (seam) giữa cụm này và thân chính, hoặc tránh chia ranh giới w lẻ làm packer cắt rời"
          : "bổ sung gạch đỡ bên dưới để nối liền với khối chính";
        issues.push(`  Cụm ${idx + 1} (${comp.length} viên) -> Gợi ý: ${hint}:`);
        comp.slice(0, 5).forEach(br => {
          issues.push(`  • Tầng ${br.z + 1} | ${br.part} | ${br.type} màu ${br.color} tại (${br.x},${br.y}), cỡ ${br.w}×${br.d}`);
        });
        if (comp.length > 5) issues.push(`  • ... và ${comp.length - 5} viên khác`);
      });
    }

    const floatingBricks = res.floatingBricks || [];
    if (floatingBricks.length > 0) {
      issues.push(`- Viên lơ lửng (${floatingBricks.length} viên):`);
      floatingBricks.slice(0, 8).forEach(br => {
        issues.push(`  • Tầng ${br.z + 1} | ${br.part} | ${br.type} màu ${br.color} tại (${br.x},${br.y}), cỡ ${br.w}×${br.d}`);
      });
      if (floatingBricks.length > 8) issues.push(`  • ... và ${floatingBricks.length - 8} viên khác`);
    }

    const discGroups = groupPrunedItems(res.prunedItems, "disconnected");
    if (discGroups.length > 0) {
      issues.push(`- Khối bị cắt vì lơ lửng (${discGroups.length} nhóm):`);
      discGroups.forEach(g => {
        issues.push(`  • Tầng ${g.z + 1} | "${g.part}" (màu ${g.color}, ${g.count} ô tại x:${g.minX}..${g.maxX}, y:${g.minY}..${g.maxY}) -> cần mở rộng tầng dưới đỡ tối thiểu 2 nút`);
      });
    }

    const orphanGroups = groupPrunedItems(res.prunedItems, "orphan");
    if (orphanGroups.length > 0) {
      issues.push(`- Ô lẻ 1x1 bị sót không ghép được gạch 1x2+ (${orphanGroups.length} nhóm):`);
      orphanGroups.forEach(g => {
        issues.push(`  • Tầng ${g.z + 1} | "${g.part}" (màu ${g.color}, ${g.count} ô tại x:${g.minX}..${g.maxX}, y:${g.minY}..${g.maxY}) -> kiểm tra kích thước hẹp/lẻ hoặc tránh tạo góc cụt 1×1 khi bắc cầu`);
      });
    }

    const chassisIssues = res.chassisIssues || [];
    if (chassisIssues.length > 0) {
      issues.push(`- Khung xe lỗi (${chassisIssues.length} mục):`);
      chassisIssues.forEach(ci => {
        const reason = ci.kind === "chassis_overlap"
          ? "trùng tọa độ với khung xe khác"
          : (ci.kind === "box_chassis_overlap"
            ? "box đè trực tiếp lên thân khung xe chassis-2x6"
            : `không tựa vào gạch đỡ ở tầng ${ci.z}`);
        issues.push(`  • Tầng ${ci.z + 1} | "${ci.part}" tại (${ci.x},${ci.y}): ${reason}`);
      });
    }

    const clearanceErrors = res.chassisClearanceErrors || [];
    if (clearanceErrors.length > 0) {
      const grouped = new Map();
      for (const ce of clearanceErrors) {
        const gk = `${ce.z}|${ce.chassisX}|${ce.chassisY}|${ce.side}|${ce.blockerKind}|${ce.part}|${ce.color}`;
        if (!grouped.has(gk)) {
          grouped.set(gk, {
            z: ce.z, side: ce.side, chassisPart: ce.chassisPart, chassisX: ce.chassisX, chassisY: ce.chassisY, chassisRot: ce.chassisRot,
            blockerKind: ce.blockerKind, part: ce.part, color: ce.color, minX: ce.x, maxX: ce.x, minY: ce.y, maxY: ce.y, count: 0
          });
        }
        const g = grouped.get(gk);
        g.count++;
        if (ce.x < g.minX) g.minX = ce.x;
        if (ce.x > g.maxX) g.maxX = ce.x;
        if (ce.y < g.minY) g.minY = ce.y;
        if (ce.y > g.maxY) g.maxY = ce.y;
      }
      issues.push(`- Vi phạm khoảng trống trục bánh xe (${grouped.size} nhóm):`);
      for (const g of grouped.values()) {
        const sideLabel = g.side === "left" ? (g.chassisRot === "x" ? "left/-Y" : "left/-X") : (g.chassisRot === "x" ? "right/+Y" : "right/+X");
        const kindLabel = g.blockerKind === "chassis" ? "khung xe" : "khối gạch";
        issues.push(`  • Tầng ${g.z + 1} | ${kindLabel} "${g.part}" (màu ${g.color}, ${g.count} ô tại x:${g.minX}..${g.maxX}, y:${g.minY}..${g.maxY}) đặt sát sườn có trục ${sideLabel} của "${g.chassisPart}" (${g.chassisX},${g.chassisY}) -> hãy dời gạch ra khỏi vùng trống trục hoặc đổi hướng rot của khung xe (cấm đặt cả khi đã tháo bánh)`);
      }
    }

    if ((res.overlapErrors || 0) > 0) {
      const sample = (res.overlapCoords || []).slice(0, 5)
        .map(o => `(${o.x},${o.y}, tầng ${o.z + 1}${o.part ? " - " + o.part : ""})`)
        .join("; ");
      issues.push(`- Trùng ô (${res.overlapErrors} vị trí)${sample ? ": ví dụ " + sample : ""}`);
    }

    if (res.overBudget) {
      const used = (res.bricks || []).length;
      issues.push(`- Lưu ý số lượng: mô hình đang dùng ${used}/${cap} viên, cần thu gọn để không vượt maxBricks.`);
    }

    if (issues.length > 0) {
      lines.push("Các lỗi cần sửa:");
      lines.push(...issues);
      lines.push("");
    }

    lines.push("Yêu cầu kỹ thuật:");
    lines.push("- Toàn bộ mô hình phải là 1 khối liên kết 3D duy nhất (không để bàn chân/vây/chi tiết đứng rời ở tầng 1 mà tầng 2 không bắc cầu).");
    lines.push("- Mọi viên tầng z > 0 nên tựa tối thiểu 2 nút lên tầng z - 1 (1 nút chỉ cảnh báo bám yếu, 0 nút bị chặn), không tạo ô lẻ 1x1.");
    lines.push("- Chỉ dùng màu hợp lệ theo từng cỡ gạch (2x6: navy/coral/lime; 2x4: magenta/sky/teal; 2x2: coral/lime/cream/navy; 1x2: magenta/teal/cream/sky; chassis-2x6: teal/magenta). Không dùng \"grey\" trong boxes.");
    lines.push("- Với chassis-2x6: cấm đặt gạch/khung khác sát 2 sườn dài có trục trên cùng tầng z (dù gắn hay tháo bánh); hai đầu ngắn và tầng z + 1 phía trên vẫn đặt bình thường.");
    lines.push("- Trả về đúng 1 code block json copiable.");
    return lines.join("\n");
  }

  function auditActiveBricks(bricks, layers) {
    let stepSum = 0;
    let badColors = 0;
    const bySize = {};
    const byKey = {};
    for (let z = 0; z < layers; z++) {
      stepSum += bricks.filter(b => b.z === z).length;
    }
    for (const br of bricks) {
      if (!CATALOG[br.type] || !CATALOG[br.type].allowed.includes(br.color)) badColors++;
      bySize[br.type] = (bySize[br.type] || 0) + 1;
      const k = `${br.type}|${br.color}`;
      byKey[k] = (byKey[k] || 0) + 1;
    }
    const __pr = (runtime.getPackedResult && runtime.getPackedResult()) || { floating: 0, overlapErrors: 0, detachedCount: 0, chassisClearanceErrors: [], invalidColors: 0 };
    const prepSum = Object.values(byKey).reduce((a, b) => a + b, 0);
    const wheelCount = countChassisWheels(bricks);
    const ok = (stepSum === bricks.length) && (prepSum === bricks.length) &&
               __pr.floating === 0 && __pr.overlapErrors === 0 &&
               (__pr.detachedCount || 0) === 0 &&
               !(__pr.chassisClearanceErrors && __pr.chassisClearanceErrors.length > 0) &&
               __pr.invalidColors === 0 && badColors === 0;
    return { total: bricks.length, stepSum, prepSum, bySize, wheelCount, ok };
  }

    function collectErrorCodes(res) {
      const codes = new Set();
      if (!res) return [];
      if ((res.floating || 0) > 0 || (res.prunedDisconnected || 0) > 0) codes.add("FLOATING");
      if ((res.detachedCount || 0) > 0) codes.add("DETACHED");
      if ((res.prunedOrphans || 0) > 0) codes.add("ORPHAN_1X1");
      if ((res.overlapErrors || 0) > 0) codes.add("OVERLAP");
      for (const ci of (res.chassisIssues || [])) {
        if (ci.kind === "chassis_overlap") codes.add("CHASSIS_OVERLAP");
        else if (ci.kind === "box_chassis_overlap") codes.add("BOX_CHASSIS_OVERLAP");
        else if (ci.kind === "chassis_unsupported") codes.add("CHASSIS_UNSUPPORTED");
      }
      if (res.chassisClearanceErrors && res.chassisClearanceErrors.length > 0) codes.add("AXLE_CLEARANCE");
      return [...codes].sort();
    }

    function checkPayloadJson(rawOrObj, opts) {
      let parsed = rawOrObj;
      if (typeof rawOrObj === "string") {
        try {
          const cleaned = rawOrObj.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
          parsed = JSON.parse(cleaned);
        } catch (err) {
          return {
            ok: false,
            errorCodes: ["SCHEMA_INVALID"],
            errors: [`Invalid JSON syntax: ${err && err.message ? err.message : String(err)}`],
            warnings: [],
            stats: { levels: 0, bricks: 0, wheels: 0, layers: 0, components: 0, prunedOrphans: 0, prunedDisconnected: 0, overlapErrors: 0, floating: 0, weak: 0, silentSnaps: 0, overBudget: false }
          };
        }
      }
      const val = validatePayload(parsed);
      if (!val.ok) {
        return {
          ok: false,
          errorCodes: ["SCHEMA_INVALID"],
          errors: [val.error],
          warnings: val.warnings || [],
          stats: { levels: 0, bricks: 0, wheels: 0, layers: 0, components: 0, prunedOrphans: 0, prunedDisconnected: 0, overlapErrors: 0, floating: 0, weak: 0, silentSnaps: 0, overBudget: false }
        };
      }

      const prevPl = runtime.getPayload;
      const prevInv = runtime.getInventory;
      const prevVb = runtime.getVariantBShifts;
      const inv = Object.assign({}, DEFAULT_INVENTORY, (parsed && parsed.defaultInventory) || {}, (opts && opts.inventory) || {});
      const localCore = createBrickPackerCore(catalogData, {
        getPayload: () => parsed,
        getInventory: () => inv,
        getVariantBShifts: () => ({}),
        getPackedResult: () => null
      });

      const errors = [];
      const warnings = (val.warnings || []).slice();
      const codeSet = new Set();
      let totalBricks = 0, totalWheels = 0, maxLayers = 0, maxComps = 0;
      let totalOrph = 0, totalDisc = 0, totalOverlap = 0, totalFloat = 0, totalWeak = 0, totalSnaps = 0;
      let anyOver = false;

      for (let li = 0; li < parsed.levels.length; li++) {
        const lv = parsed.levels[li];
        const res = localCore.packLevel(lv);
        totalBricks += res.bricks.length;
        totalWheels += res.wheelCount || 0;
        if (res.layers > maxLayers) maxLayers = res.layers;
        if ((res.componentCount || 0) > maxComps) maxComps = res.componentCount || 0;
        totalOrph += res.prunedOrphans || 0;
        totalDisc += res.prunedDisconnected || 0;
        totalOverlap += res.overlapErrors || 0;
        totalFloat += res.floating || 0;
        totalWeak += res.weak || 0;
        totalSnaps += res.silentSnapCount || 0;
        if (res.overBudget) anyOver = true;
        for (const w of (res.warnings || [])) warnings.push(`L${li}: ${w}`);

        if (localCore.hasLinkFailure(res)) {
          const lCodes = localCore.collectErrorCodes(res);
          for (const c of lCodes) codeSet.add(c);
          errors.push(`L${li}: failed with codes [${lCodes.join(", ")}]`);
          if ((res.detachedCount || 0) > 0) errors.push(`L${li}: detachedCount=${res.detachedCount} (componentCount=${res.componentCount})`);
          if ((res.prunedOrphans || 0) > 0) errors.push(`L${li}: prunedOrphans=${res.prunedOrphans}`);
          if ((res.prunedDisconnected || 0) > 0) errors.push(`L${li}: prunedDisconnected=${res.prunedDisconnected}`);
          if ((res.floating || 0) > 0) errors.push(`L${li}: floating=${res.floating}`);
          if ((res.overlapErrors || 0) > 0) errors.push(`L${li}: overlapErrors=${res.overlapErrors}`);
          for (const ci of (res.chassisIssues || [])) errors.push(`L${li}: ${ci.kind} at (${ci.x},${ci.y},z=${ci.z})`);
          if (res.chassisClearanceErrors && res.chassisClearanceErrors.length > 0) {
            errors.push(`L${li}: axle_clearance (${res.chassisClearanceErrors.length} blocked cell(s))`);
          }
        }
      }

      return {
        ok: codeSet.size === 0,
        errorCodes: [...codeSet].sort(),
        errors,
        warnings,
        stats: {
          levels: parsed.levels.length,
          bricks: totalBricks,
          wheels: totalWheels,
          layers: maxLayers,
          components: maxComps,
          prunedOrphans: totalOrph,
          prunedDisconnected: totalDisc,
          overlapErrors: totalOverlap,
          floating: totalFloat,
          weak: totalWeak,
          silentSnaps: totalSnaps,
          overBudget: anyOver
        }
      };
    }

    return {
      toInt, hexToRgb, getLuma, isDarkBrick, isLightBrick, mixWithWhite, shadeHex, brickFaceColor,
      isFiniteNumber, validatePayload, isValidPayloadObj, snapColorForType,
      getInjectiveDerangements, buildVariantBData, getLayerDominantOrient, computeInterlockStats,
      computeConnectivity, normalizeChassisWheels, getChassisClearanceCells, countChassisWheels,
      packLevelOnce, packLevel, hasLinkFailure, groupPrunedItems, buildFixPrompt, auditActiveBricks,
      collectErrorCodes, checkPayloadJson
    };
  }

  return createBrickPackerCore;
});
