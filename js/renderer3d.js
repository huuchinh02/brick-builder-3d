// 3D Canvas renderer (Minkowski + Kahn sort) & 2D slice renderer
const canvas3d = document.getElementById("canvas3d");
const ctx3d = canvas3d.getContext("2d");

function resizeCanvas3d() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const rect = canvas3d.getBoundingClientRect();
  canvas3d.width = Math.max(1, Math.round(rect.width * dpr));
  canvas3d.height = Math.max(1, Math.round(rect.height * dpr));
  ctx3d.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function setViewportFullscreen(open) {
  const card = document.querySelector(".viewport-card");
  const btn = document.getElementById("btnMax3d");
  if (!card || !btn) return;
  const next = Boolean(open);
  const wasOpen = card.classList.contains("fullscreen");
  card.classList.toggle("fullscreen", next);
  btn.classList.toggle("on", next);
  const enterText = typeof t === "function" ? t("btnMaxEnter") : "⛶ Phóng to";
  const exitText = typeof t === "function" ? t("btnMaxExit") : "✕ Thu nhỏ";
  const enterAria = typeof t === "function" ? t("btnMaxEnterAria") : "Phóng to khung 3D";
  const exitAria = typeof t === "function" ? t("btnMaxExitAria") : "Thu nhỏ khung 3D";
  btn.textContent = next ? exitText : enterText;
  btn.setAttribute("aria-label", next ? exitAria : enterAria);
  document.body.style.overflow = next ? "hidden" : "";
  if (wasOpen !== next && !(packedResult && hasLinkFailure(packedResult))) {
    resizeCanvas3d();
    render3D();
    requestAnimationFrame(() => {
      if (packedResult && hasLinkFailure(packedResult)) return;
      resizeCanvas3d();
      render3D();
    });
  }
}

function projectPt(x, y, z, cx, cy, cz, scale, cw, ch) {
  const dx = x - cx, dy = y - cy, dz = z - cz;
  const cyaw = Math.cos(cam.yaw), syaw = Math.sin(cam.yaw);
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const rx = dx * cyaw - dy * syaw;
  const ry = dx * syaw + dy * cyaw;
  const rz = dz;
  const sx = rx;
  const sy = -(ry * sp + rz * cp);
  const camZ = -ry * cp + rz * sp;
  return { x: cw / 2 + sx * scale, y: ch / 2 + sy * scale + 10, camZ };
}

function drawBrickFace(pts, fill, stroke, lw = 1.0) {
  ctx3d.beginPath();
  ctx3d.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx3d.lineTo(pts[i].x, pts[i].y);
  ctx3d.closePath();
  ctx3d.fillStyle = fill;
  ctx3d.fill();
  if (stroke) {
    ctx3d.strokeStyle = stroke;
    ctx3d.lineWidth = lw;
    ctx3d.lineJoin = "round";
    ctx3d.stroke();
  }
}

function faceHasExposedCell(br, face, visSet, explode) {
  if (explode) return true;
  const z = br.z;
  if (face === "+Z") {
    for (let dx = 0; dx < br.w; dx++) {
      for (let dy = 0; dy < br.d; dy++) {
        if (!visSet.has(`${br.x + dx},${br.y + dy},${z + 1}`)) return true;
      }
    }
    return false;
  }
  if (face === "-Z") {
    const nz = z - 1;
    if (nz < 0) return true;
    for (let dx = 0; dx < br.w; dx++) {
      for (let dy = 0; dy < br.d; dy++) {
        if (!visSet.has(`${br.x + dx},${br.y + dy},${nz}`)) return true;
      }
    }
    return false;
  }
  if (face === "+X") {
    const nx = br.x + br.w;
    for (let dy = 0; dy < br.d; dy++) {
      if (!visSet.has(`${nx},${br.y + dy},${z}`)) return true;
    }
    return false;
  }
  if (face === "-X") {
    const nx = br.x - 1;
    for (let dy = 0; dy < br.d; dy++) {
      if (!visSet.has(`${nx},${br.y + dy},${z}`)) return true;
    }
    return false;
  }
  if (face === "+Y") {
    const ny = br.y + br.d;
    for (let dx = 0; dx < br.w; dx++) {
      if (!visSet.has(`${br.x + dx},${ny},${z}`)) return true;
    }
    return false;
  }
  if (face === "-Y") {
    const ny = br.y - 1;
    for (let dx = 0; dx < br.w; dx++) {
      if (!visSet.has(`${br.x + dx},${ny},${z}`)) return true;
    }
    return false;
  }
  return true;
}

function boxOccludes(b, a, ex, ey, ez) {
  const EPS = 1e-6;
  const axes = [
    [b.x0 - a.x1, b.x1 - a.x0, ex],
    [b.y0 - a.y1, b.y1 - a.y0, ey],
    [b.z0 - a.z1, b.z1 - a.z0, ez]
  ];
  let tMin = 0, tMax = Infinity;
  for (let i = 0; i < 3; i++) {
    const lo = axes[i][0], hi = axes[i][1], d = axes[i][2];
    if (Math.abs(d) < EPS) {
      if (!(lo < -EPS && hi > EPS)) return false;
    } else {
      let t1 = lo / d;
      let t2 = hi / d;
      if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
      if (t1 > tMin) tMin = t1;
      if (t2 < tMax) tMax = t2;
      if (tMax - tMin <= EPS) return false;
    }
  }
  return tMax > EPS && tMin < tMax - EPS;
}

function sortBricksExact(bricks, ex, ey, ez, explode, explodeGap, brickHeight) {
  const n = bricks.length;
  if (n <= 1) return bricks.slice();
  const nodes = bricks.map(br => {
    const z0 = br.z * (1 + explodeGap);
    const z1 = explode ? (z0 + brickHeight) : (br.z + 1);
    const cx = br.x + br.w / 2;
    const cy = br.y + br.d / 2;
    const cz = (z0 + z1) / 2;
    return {
      br,
      x0: br.x, x1: br.x + br.w,
      y0: br.y, y1: br.y + br.d,
      z0, z1,
      layerKey: ez >= 0 ? br.z : -br.z,
      camZ: cx * ex + cy * ey + cz * ez
    };
  });

  const adj = Array.from({ length: n }, () => []);
  const inDeg = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      if (boxOccludes(nodes[j], nodes[i], ex, ey, ez)) {
        adj[i].push(j);
        inDeg[j]++;
      } else if (boxOccludes(nodes[i], nodes[j], ex, ey, ez)) {
        adj[j].push(i);
        inDeg[i]++;
      }
    }
  }

  const cmpTie = (a, b) => (
    (nodes[a].layerKey - nodes[b].layerKey) ||
    (nodes[a].camZ - nodes[b].camZ) ||
    (nodes[a].br.id - nodes[b].br.id)
  );

  const ready = [];
  for (let i = 0; i < n; i++) {
    if (inDeg[i] === 0) ready.push(i);
  }

  const emitted = new Uint8Array(n);
  const out = [];
  while (ready.length > 0) {
    let bestPos = 0;
    for (let k = 1; k < ready.length; k++) {
      if (cmpTie(ready[k], ready[bestPos]) < 0) bestPos = k;
    }
    const u = ready.splice(bestPos, 1)[0];
    emitted[u] = 1;
    out.push(nodes[u].br);
    for (const v of adj[u]) {
      inDeg[v]--;
      if (inDeg[v] === 0) ready.push(v);
    }
  }

  if (out.length < n) {
    const rest = [];
    for (let i = 0; i < n; i++) {
      if (!emitted[i]) rest.push(i);
    }
    rest.sort(cmpTie);
    for (const idx of rest) out.push(nodes[idx].br);
  }
  return out;
}

function getPhysicalMetrics() {
  const phys = (typeof window !== "undefined" && window.BRICK_CATALOG_DATA && window.BRICK_CATALOG_DATA.physical) || {};
  const unitPitchMm = Number(phys.unitPitchMm) > 0 ? Number(phys.unitPitchMm) : 10;
  const layerHeightMm = Number(phys.layerHeightMm) > 0 ? Number(phys.layerHeightMm) : 12;
  const studHeightMm = Number(phys.studHeightMm) > 0 ? Number(phys.studHeightMm) : 6;
  const layerH = layerHeightMm / unitPitchMm;
  const studH = studHeightMm / unitPitchMm;
  const brickHeight = Math.max(0.1, layerH - 0.01);
  const studR = Number(phys.studRadiusRatio) > 0 ? Number(phys.studRadiusRatio) : 0.29;
  const explodeGap = Number(phys.explodeGapRatio) > 0 ? Number(phys.explodeGapRatio) : 0.85;
  const wheelRadius = Number(phys.wheelRadius) > 0 ? Number(phys.wheelRadius) : 0.60;
  const wheelWidth = Number(phys.wheelWidth) > 0 ? Number(phys.wheelWidth) : 0.36;
  const wheelGap = Number(phys.wheelGap) >= 0 ? Number(phys.wheelGap) : 0.04;
  const wheelInset = Number(phys.wheelInset) > 0 ? Number(phys.wheelInset) : 1.20;
  const axleZ = Number(phys.axleZ) >= 0 ? Number(phys.axleZ) : 0.20;
  const axleRadius = Number(phys.axleRadius) > 0 ? Number(phys.axleRadius) : 0.14;
  const axleLength = Number(phys.axleLength) > 0 ? Number(phys.axleLength) : 0.44;
  return { unitPitchMm, layerHeightMm, studHeightMm, layerH, brickHeight, studH, studR, explodeGap, wheelRadius, wheelWidth, wheelGap, wheelInset, axleZ, axleRadius, axleLength };
}

function sortPrimitivesExact(primitives, ex, ey, ez, cyaw, syaw, cp, sp) {
  const n = primitives.length;
  if (n <= 1) return primitives.slice();

  const PAD = 0.02;
  const nodes = new Array(n);
  for (let i = 0; i < n; i++) {
    const p = primitives[i];
    const cx = (p.x0 + p.x1) * 0.5;
    const cy = (p.y0 + p.y1) * 0.5;
    const cz = (p.z0 + p.z1) * 0.5;
    // Project all 8 corners of the 3D AABB (+ small stroke pad) to prevent false screen-AABB rejects
    let sxMin = Infinity, sxMax = -Infinity, syMin = Infinity, syMax = -Infinity;
    const xs = [p.x0, p.x1], ys = [p.y0, p.y1], zs = [p.z0, p.z1];
    for (let xi = 0; xi < 2; xi++) {
      for (let yi = 0; yi < 2; yi++) {
        for (let zi = 0; zi < 2; zi++) {
          const rx = xs[xi] * cyaw - ys[yi] * syaw;
          const ry = xs[xi] * syaw + ys[yi] * cyaw;
          const sy = -(ry * sp + zs[zi] * cp);
          if (rx < sxMin) sxMin = rx;
          if (rx > sxMax) sxMax = rx;
          if (sy < syMin) syMin = sy;
          if (sy > syMax) syMax = sy;
        }
      }
    }
    nodes[i] = {
      p,
      x0: p.x0, x1: p.x1,
      y0: p.y0, y1: p.y1,
      z0: p.z0, z1: p.z1,
      sxMin: sxMin - PAD, sxMax: sxMax + PAD,
      syMin: syMin - PAD, syMax: syMax + PAD,
      layerKey: ez >= 0 ? p.zLayer : -p.zLayer,
      camZ: cx * ex + cy * ey + cz * ez,
      orderKey: p.orderKey
    };
  }

  const EPS = 1e-6;
  const adj = Array.from({ length: n }, () => []);
  const inDeg = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const a = nodes[i];
    for (let j = i + 1; j < n; j++) {
      const b = nodes[j];
      if (a.p.ownerId === b.p.ownerId) {
        // 1. Lock ownerBrick <-> stud relation explicitly at shared z1 contact plane
        const isOwnerStudPair = (a.p.kind === "brick" && b.p.kind === "stud") || (a.p.kind === "stud" && b.p.kind === "brick");
        if (isOwnerStudPair) {
          const aIsBrick = a.p.kind === "brick";
          if (ez >= 0) {
            if (aIsBrick) { adj[i].push(j); inDeg[j]++; }
            else { adj[j].push(i); inDeg[i]++; }
          } else {
            if (aIsBrick) { adj[j].push(i); inDeg[i]++; }
            else { adj[i].push(j); inDeg[j]++; }
          }
          continue;
        }
        // 2. Hard eye-side ordering for chassis ownerBrick <-> axle <-> wheel
        const aChPart = a.p.kind === "axle" || a.p.kind === "wheel";
        const bChPart = b.p.kind === "axle" || b.p.kind === "wheel";
        if ((a.p.kind === "brick" && bChPart) || (b.p.kind === "brick" && aChPart)) {
          const partNode = aChPart ? a : b;
          const partIsA = aChPart;
          const eyeAxis = partNode.p.axis === "y" ? ey : ex;
          if (Math.abs(eyeAxis) > EPS) {
            const isNear = (partNode.p.isNegSide && eyeAxis < 0) || (!partNode.p.isNegSide && eyeAxis > 0);
            if (isNear) {
              // ownerChassis -> axle/wheel (draw behind -> near)
              if (partIsA) { adj[j].push(i); inDeg[i]++; }
              else { adj[i].push(j); inDeg[j]++; }
            } else {
              // far axle/wheel -> ownerChassis
              if (partIsA) { adj[i].push(j); inDeg[j]++; }
              else { adj[j].push(i); inDeg[i]++; }
            }
            continue;
          }
        }
        if (aChPart && bChPart && a.p.side === b.p.side && a.p.slotIdx === b.p.slotIdx && a.p.kind !== b.p.kind) {
          const eyeAxis = a.p.axis === "y" ? ey : ex;
          if (Math.abs(eyeAxis) > EPS) {
            const isNear = (a.p.isNegSide && eyeAxis < 0) || (!a.p.isNegSide && eyeAxis > 0);
            const aIsAxle = a.p.kind === "axle";
            if (isNear) {
              // near: axle -> wheel
              if (aIsAxle) { adj[i].push(j); inDeg[j]++; }
              else { adj[j].push(i); inDeg[i]++; }
            } else {
              // far: wheel -> axle
              if (aIsAxle) { adj[j].push(i); inDeg[i]++; }
              else { adj[i].push(j); inDeg[j]++; }
            }
            continue;
          }
        }
      }
      // Fast 2D screen-space AABB reject before Minkowski occlusion test
      if (a.sxMax <= b.sxMin + EPS || b.sxMax <= a.sxMin + EPS ||
          a.syMax <= b.syMin + EPS || b.syMax <= a.syMin + EPS) {
        continue;
      }
      if (boxOccludes(b, a, ex, ey, ez)) {
        adj[i].push(j);
        inDeg[j]++;
      } else if (boxOccludes(a, b, ex, ey, ez)) {
        adj[j].push(i);
        inDeg[i]++;
      }
    }
  }

  const cmpTie = (a, b) => (
    (nodes[a].layerKey - nodes[b].layerKey) ||
    (nodes[a].camZ - nodes[b].camZ) ||
    (nodes[a].orderKey - nodes[b].orderKey)
  );

  const ready = [];
  for (let i = 0; i < n; i++) {
    if (inDeg[i] === 0) ready.push(i);
  }

  const emitted = new Uint8Array(n);
  const out = [];
  while (ready.length > 0) {
    let bestPos = 0;
    for (let k = 1; k < ready.length; k++) {
      if (cmpTie(ready[k], ready[bestPos]) < 0) bestPos = k;
    }
    const u = ready.splice(bestPos, 1)[0];
    emitted[u] = 1;
    out.push(nodes[u].p);
    for (const v of adj[u]) {
      inDeg[v]--;
      if (inDeg[v] === 0) ready.push(v);
    }
  }

  if (out.length < n) {
    const rest = [];
    for (let i = 0; i < n; i++) {
      if (!emitted[i]) rest.push(i);
    }
    rest.sort(cmpTie);
    for (const idx of rest) out.push(nodes[idx].p);
  }
  return out;
}

function drawStud(vx, vy, z1, hex, isDark, isLight, scale, sp, P, studH = 0.6, studR = 0.29) {
  const sBot = P(vx + 0.5, vy + 0.5, z1);
  const sTop = P(vx + 0.5, vy + 0.5, z1 + studH);
  const rx = Math.max(1.8, scale * studR);
  const ry = rx * Math.abs(sp);
  const sideH = Math.max(0, sBot.y - sTop.y);
  const bodyFill = isDark ? mixWithWhite(hex, 0.04) : shadeHex(hex, 0.86);
  const capFill = isDark ? mixWithWhite(hex, 0.26) : (isLight ? shadeHex(hex, 0.99) : shadeHex(hex, 1.14));
  const strokeCol = isLight ? "rgba(51,65,85,0.58)" : (isDark ? "rgba(255,255,255,0.32)" : "rgba(15,23,42,0.34)");
  const capLw = isLight ? 0.9 : 0.75;

  if (sideH > 0.2) {
    ctx3d.fillStyle = bodyFill;
    if (ry > 0.25) {
      ctx3d.beginPath();
      ctx3d.ellipse(sBot.x, sBot.y, rx, ry, 0, 0, Math.PI * 2);
      ctx3d.fill();
    }
    ctx3d.fillRect(sTop.x - rx, sTop.y, rx * 2, sideH);
    ctx3d.fillStyle = isDark ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.22)";
    ctx3d.fillRect(sTop.x - rx * 0.55, sTop.y, Math.max(1, rx * 0.32), sideH);
    ctx3d.strokeStyle = strokeCol;
    ctx3d.lineWidth = Math.max(0.55, capLw * 0.8);
    ctx3d.beginPath();
    ctx3d.moveTo(sTop.x - rx, sTop.y);
    ctx3d.lineTo(sBot.x - rx, sBot.y);
    ctx3d.moveTo(sTop.x + rx, sTop.y);
    ctx3d.lineTo(sBot.x + rx, sBot.y);
    ctx3d.stroke();
  }

  ctx3d.beginPath();
  ctx3d.ellipse(sTop.x, sTop.y, rx, Math.max(0.5, ry), 0, 0, Math.PI * 2);
  ctx3d.fillStyle = capFill;
  ctx3d.fill();
  ctx3d.strokeStyle = strokeCol;
  ctx3d.lineWidth = capLw;
  ctx3d.stroke();
}

function computeGroundLift(bricks, phys) {
  const liftNeeded = Math.max(0, phys.wheelRadius - phys.axleZ);
  if (liftNeeded <= 0) return 0;
  for (const br of (bricks || [])) {
    if (br && br.type === "chassis-2x6" && br.z === 0) {
      const wLeft = !(br.wheels && br.wheels.left === false);
      const wRight = !(br.wheels && br.wheels.right === false);
      if (wLeft || wRight) return liftNeeded;
    }
  }
  return 0;
}

function getChassisPartSpecs(br, zBase, phys) {
  const wheels = {
    left: !(br.wheels && br.wheels.left === false),
    right: !(br.wheels && br.wheels.right === false)
  };
  const r = phys.wheelRadius;
  const wThick = phys.wheelWidth;
  const wGap = phys.wheelGap;
  const inset = phys.wheelInset;
  const axR = phys.axleRadius;
  const axLen = phys.axleLength;
  const zCenter = zBase + phys.axleZ;

  const isRotX = br.rot === "x";
  const axis = isRotX ? "y" : "x";
  const uList = isRotX
    ? [br.x + inset, br.x + br.w - inset]
    : [br.y + inset, br.y + br.d - inset];
  const sideDefs = isRotX
    ? [
        { side: "left", isNegSide: true, aBody: br.y, aTip: br.y - axLen, w0: br.y - wGap - wThick, w1: br.y - wGap, mounted: wheels.left },
        { side: "right", isNegSide: false, aBody: br.y + br.d, aTip: br.y + br.d + axLen, w0: br.y + br.d + wGap, w1: br.y + br.d + wGap + wThick, mounted: wheels.right }
      ]
    : [
        { side: "left", isNegSide: true, aBody: br.x, aTip: br.x - axLen, w0: br.x - wGap - wThick, w1: br.x - wGap, mounted: wheels.left },
        { side: "right", isNegSide: false, aBody: br.x + br.w, aTip: br.x + br.w + axLen, w0: br.x + br.w + wGap, w1: br.x + br.w + wGap + wThick, mounted: wheels.right }
      ];

  const axles = [];
  const wheelSpecs = [];
  sideDefs.forEach((sd, sIdx) => {
    const aa0 = Math.min(sd.aBody, sd.aTip);
    const aa1 = Math.max(sd.aBody, sd.aTip);
    uList.forEach((u, uIdx) => {
      const slotIdx = sIdx * 2 + uIdx;
      axles.push({
        side: sd.side,
        slotIdx,
        isNegSide: sd.isNegSide,
        axis,
        uCenter: u,
        zCenter,
        r: axR,
        aBody: sd.aBody,
        aTip: sd.aTip,
        x0: axis === "y" ? u - axR : aa0,
        x1: axis === "y" ? u + axR : aa1,
        y0: axis === "y" ? aa0 : u - axR,
        y1: axis === "y" ? aa1 : u + axR,
        z0: zCenter - axR,
        z1: zCenter + axR
      });
      if (sd.mounted) {
        wheelSpecs.push({
          side: sd.side,
          slotIdx,
          isNegSide: sd.isNegSide,
          axis,
          uCenter: u,
          zCenter,
          r,
          aInner: sd.isNegSide ? sd.w1 : sd.w0,
          aOuter: sd.isNegSide ? sd.w0 : sd.w1,
          x0: axis === "y" ? u - r : sd.w0,
          x1: axis === "y" ? u + r : sd.w1,
          y0: axis === "y" ? sd.w0 : u - r,
          y1: axis === "y" ? sd.w1 : u + r,
          z0: zCenter - r,
          z1: zCenter + r
        });
      }
    });
  });

  const hGap = 0.02;
  const hitches = isRotX
    ? [
        { x0: br.x + br.w + hGap, x1: br.x + br.w + hGap + 0.26, y0: br.y + 0.76, y1: br.y + 1.24, z0: zBase + 0.28, z1: zBase + 0.62, shape: "pin" },
        { x0: br.x - hGap - 0.28, x1: br.x - hGap, y0: br.y + 0.68, y1: br.y + 1.32, z0: zBase + 0.26, z1: zBase + 0.64, shape: "clip" }
      ]
    : [
        { x0: br.x + 0.76, x1: br.x + 1.24, y0: br.y + br.d + hGap, y1: br.y + br.d + hGap + 0.26, z0: zBase + 0.28, z1: zBase + 0.62, shape: "pin" },
        { x0: br.x + 0.68, x1: br.x + 1.32, y0: br.y - hGap - 0.28, y1: br.y - hGap, z0: zBase + 0.26, z1: zBase + 0.64, shape: "clip" }
      ];

  return { axles, wheels: wheelSpecs, hitches };
}

function drawPoly3D(pts, fill, stroke, lw = 0.9) {
  ctx3d.beginPath();
  ctx3d.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx3d.lineTo(pts[i].x, pts[i].y);
  ctx3d.closePath();
  ctx3d.fillStyle = fill;
  ctx3d.fill();
  if (stroke) {
    ctx3d.strokeStyle = stroke;
    ctx3d.lineWidth = lw;
    ctx3d.lineJoin = "round";
    ctx3d.stroke();
  }
}

function drawWheelCap3D(axis, aCoord, uCenter, zCenter, r, P, scale) {
  const N = 24;
  const buildRing = (rad) => {
    const arr = new Array(N);
    for (let i = 0; i < N; i++) {
      const ang = (i * Math.PI * 2) / N;
      const du = Math.cos(ang) * rad;
      const dz = Math.sin(ang) * rad;
      arr[i] = axis === "y"
        ? P(uCenter + du, aCoord, zCenter + dz)
        : P(aCoord, uCenter + du, zCenter + dz);
    }
    return arr;
  };
  const lwMain = Math.max(0.5, Math.min(1.15, scale * 0.032));
  const lwSub = Math.max(0.4, Math.min(0.85, scale * 0.022));
  drawPoly3D(buildRing(r), "#8a8f96", "#334155", lwMain);
  drawPoly3D(buildRing(r * 0.58), "#cbd5e1", "#475569", lwSub);
  drawPoly3D(buildRing(r * 0.22), "#334155", "#1e293b", lwSub);
}

function drawAxle3D(prim, eyeX, eyeY, eyeZ, P, scale) {
  const N = 16;
  const axis = prim.axis;
  const r = prim.r;
  const uCenter = prim.uCenter;
  const zCenter = prim.zCenter;
  const aBody = prim.aBody;
  const aTip = prim.aTip;
  const ringBody = new Array(N);
  const ringTip = new Array(N);
  for (let i = 0; i < N; i++) {
    const ang = (i * Math.PI * 2) / N;
    const du = Math.cos(ang) * r;
    const dz = Math.sin(ang) * r;
    if (axis === "y") {
      ringBody[i] = P(uCenter + du, aBody, zCenter + dz);
      ringTip[i] = P(uCenter + du, aTip, zCenter + dz);
    } else {
      ringBody[i] = P(aBody, uCenter + du, zCenter + dz);
      ringTip[i] = P(aTip, uCenter + du, zCenter + dz);
    }
  }
  const quads = [];
  for (let i = 0; i < N; i++) {
    const ni = (i + 1) % N;
    const midAng = ((i + 0.5) * Math.PI * 2) / N;
    const nu = Math.cos(midAng);
    const nz = Math.sin(midAng);
    const dot = (axis === "y" ? nu * eyeX : nu * eyeY) + nz * eyeZ;
    if (dot < -0.15) continue;
    const camZ = (ringBody[i].camZ + ringBody[ni].camZ + ringTip[i].camZ + ringTip[ni].camZ) * 0.25;
    const lit = Math.max(0, Math.min(1, 0.45 + 0.45 * nz + 0.12 * nu));
    const cr = Math.round(88 + 56 * lit);
    const cg = Math.round(98 + 56 * lit);
    const cb = Math.round(112 + 54 * lit);
    const fill = `rgb(${cr},${cg},${cb})`;
    quads.push({ pts: [ringBody[i], ringBody[ni], ringTip[ni], ringTip[i]], fill, camZ });
  }
  quads.sort((a, b) => a.camZ - b.camZ);
  const lw = Math.max(0.35, Math.min(0.65, scale * 0.015));
  for (const q of quads) drawPoly3D(q.pts, q.fill, q.fill, lw);
  const eyeAxis = axis === "y" ? eyeY : eyeX;
  const tipFacing = prim.isNegSide ? (eyeAxis < 0) : (eyeAxis > 0);
  if (tipFacing) {
    drawPoly3D(ringTip, "#cbd5e1", "#475569", Math.max(0.45, Math.min(0.95, scale * 0.025)));
  }
}

function drawWheel3D(prim, eyeX, eyeY, eyeZ, P, scale) {
  const N = 24;
  const axis = prim.axis; // "y" when chassis rot === "x", "x" when chassis rot === "y"
  const r = prim.r;
  const uCenter = prim.uCenter;
  const zCenter = prim.zCenter;
  const aInner = prim.aInner;
  const aOuter = prim.aOuter;
  const eyeAxis = axis === "y" ? eyeY : eyeX;
  const outerFacing = prim.isNegSide ? (eyeAxis < 0) : (eyeAxis > 0);
  const innerFacing = !outerFacing && Math.abs(eyeAxis) > 1e-4;

  if (innerFacing) {
    drawWheelCap3D(axis, aInner, uCenter, zCenter, r, P, scale);
  }

  // Build 3D tread quad strips around circumference and sort back-to-front
  const ringIn = new Array(N);
  const ringOut = new Array(N);
  for (let i = 0; i < N; i++) {
    const ang = (i * Math.PI * 2) / N;
    const du = Math.cos(ang) * r;
    const dz = Math.sin(ang) * r;
    if (axis === "y") {
      ringIn[i] = P(uCenter + du, aInner, zCenter + dz);
      ringOut[i] = P(uCenter + du, aOuter, zCenter + dz);
    } else {
      ringIn[i] = P(aInner, uCenter + du, zCenter + dz);
      ringOut[i] = P(aOuter, uCenter + du, zCenter + dz);
    }
  }

  const quads = [];
  for (let i = 0; i < N; i++) {
    const ni = (i + 1) % N;
    const midAng = ((i + 0.5) * Math.PI * 2) / N;
    const nu = Math.cos(midAng);
    const nz = Math.sin(midAng);
    const dot = (axis === "y" ? nu * eyeX : nu * eyeY) + nz * eyeZ;
    if (dot < -0.15) continue;
    const camZ = (ringIn[i].camZ + ringIn[ni].camZ + ringOut[i].camZ + ringOut[ni].camZ) * 0.25;
    // Shade tread from #4f565f (79,86,95) to #69707a (105,112,122) with subtle tread ribs
    const lit = Math.max(0, Math.min(1, 0.45 + 0.45 * nz + 0.15 * nu));
    const rib = (i % 2 === 0) ? 0.92 : 1.04;
    const cr = Math.round(Math.max(58, Math.min(125, (79 + 26 * lit) * rib)));
    const cg = Math.round(Math.max(64, Math.min(132, (86 + 26 * lit) * rib)));
    const cb = Math.round(Math.max(72, Math.min(142, (95 + 27 * lit) * rib)));
    const fill = `rgb(${cr},${cg},${cb})`;
    quads.push({ pts: [ringIn[i], ringIn[ni], ringOut[ni], ringOut[i]], fill, camZ });
  }
  quads.sort((a, b) => a.camZ - b.camZ);
  const seamLw = Math.max(0.35, Math.min(0.65, scale * 0.015));
  for (const q of quads) {
    drawPoly3D(q.pts, q.fill, q.fill, seamLw);
  }

  if (outerFacing) {
    drawWheelCap3D(axis, aOuter, uCenter, zCenter, r, P, scale);
  }
}

function drawHitch3D(prim, eyeX, eyeY, eyeZ, P, scale) {
  const { x0, x1, y0, y1, z0, z1, hex, isDark, shape } = prim;
  const v000 = P(x0,y0,z0), v100 = P(x1,y0,z0), v110 = P(x1,y1,z0), v010 = P(x0,y1,z0);
  const v001 = P(x0,y0,z1), v101 = P(x1,y0,z1), v111 = P(x1,y1,z1), v011 = P(x0,y1,z1);
  const stroke = isDark ? "rgba(255,255,255,0.28)" : "rgba(15,23,42,0.45)";
  const lw = Math.max(0.5, Math.min(0.9, scale * 0.024));
  if (eyeY < 0) drawBrickFace([v000, v100, v101, v001], brickFaceColor(hex, 0.88, isDark), stroke, lw);
  if (eyeY > 0) drawBrickFace([v010, v110, v111, v011], brickFaceColor(hex, 0.76, isDark), stroke, lw);
  if (eyeX < 0) drawBrickFace([v000, v010, v011, v001], brickFaceColor(hex, 0.82, isDark), stroke, lw);
  if (eyeX > 0) drawBrickFace([v100, v110, v111, v101], brickFaceColor(hex, 0.94, isDark), stroke, lw);
  if (eyeZ < 0) drawBrickFace([v000, v100, v110, v010], brickFaceColor(hex, 0.72, isDark), stroke, lw);
  if (eyeZ >= 0) {
    drawBrickFace([v001, v101, v111, v011], brickFaceColor(hex, 1.04, isDark), stroke, lw);
    if (shape === "clip") {
      const mx = (x0 + x1) * 0.5, my = (y0 + y1) * 0.5;
      const hx = (x1 - x0) * 0.28, hy = (y1 - y0) * 0.28;
      drawBrickFace(
        [P(mx-hx,my-hy,z1+0.005), P(mx+hx,my-hy,z1+0.005), P(mx+hx,my+hy,z1+0.005), P(mx-hx,my+hy,z1+0.005)],
        "#e2e8f0", stroke, lw * 0.8
      );
    }
  }
}

function render3D() {
  if (!packedResult) return;
  const rect = canvas3d.getBoundingClientRect();
  const cw = rect.width, ch = rect.height;
  ctx3d.clearRect(0, 0, cw, ch);

  const activeBricks = getActiveBricks();
  const b = packedResult.bounds;
  const maxLayer = showAllMode ? packedResult.layers : activeStep;
  const visibleBricks = activeBricks.filter(br => br.z < maxLayer);
  const phys = getPhysicalMetrics();
  const layerH = phys.layerH;
  const brickHeight = phys.brickHeight;
  const studH = phys.studH;
  const studR = phys.studR;
  const gap = cam.explode ? phys.explodeGap : 0;
  const layerStep = layerH + gap;

  const groundLift = computeGroundLift(activeBricks, phys);
  const hasChassis = activeBricks.some(br => br.type === "chassis-2x6");
  const sidePad = hasChassis ? (Math.max(phys.wheelGap + phys.wheelWidth, phys.axleLength) + 0.06) : 0;

  const spanX = (b.maxX - b.minX + 1) + sidePad * 2;
  const spanY = (b.maxY - b.minY + 1) + sidePad * 2;
  const spanZ = groundLift + packedResult.layers * layerStep + studH;
  const maxSpan = Math.max(spanX, spanY, spanZ, 5);
  const scale = (Math.min(cw, ch) * 0.62 / maxSpan) * cam.zoom;

  const cx = (b.minX + b.maxX + 1) / 2;
  const cy = (b.minY + b.maxY + 1) / 2;
  const cz = spanZ / 2;

  const P = (x,y,z) => projectPt(x,y,z, cx, cy, cz, scale, cw, ch);

  const cyaw = Math.cos(cam.yaw), syaw = Math.sin(cam.yaw);
  const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
  const eyeX = -syaw * cp, eyeY = -cyaw * cp, eyeZ = sp;

  if (eyeZ < 0) {
    ctx3d.strokeStyle = "rgba(15,23,42,0.08)";
    ctx3d.setLineDash([4, 4]);
  } else {
    ctx3d.strokeStyle = "rgba(15,23,42,0.11)";
    ctx3d.setLineDash([]);
  }
  ctx3d.lineWidth = 1;
  const gx0 = b.minX - 1, gx1 = b.maxX + 2, gy0 = b.minY - 1, gy1 = b.maxY + 2;
  for (let gx = gx0; gx <= gx1; gx++) {
    const p1 = P(gx, gy0, 0), p2 = P(gx, gy1, 0);
    ctx3d.beginPath(); ctx3d.moveTo(p1.x, p1.y); ctx3d.lineTo(p2.x, p2.y); ctx3d.stroke();
  }
  for (let gy = gy0; gy <= gy1; gy++) {
    const p1 = P(gx0, gy, 0), p2 = P(gx1, gy, 0);
    ctx3d.beginPath(); ctx3d.moveTo(p1.x, p1.y); ctx3d.lineTo(p2.x, p2.y); ctx3d.stroke();
  }
  ctx3d.setLineDash([]);

  const visSet = new Set();
  for (const br of visibleBricks) {
    for (let dx = 0; dx < br.w; dx++) {
      for (let dy = 0; dy < br.d; dy++) {
        visSet.add(`${br.x + dx},${br.y + dy},${br.z}`);
      }
    }
  }

  const detachedIds = packedResult.detachedIds || new Set();
  const primitives = [];
  for (const br of visibleBricks) {
    const zBase = groundLift + br.z * layerStep;
    const z0 = zBase;
    const z1 = zBase + brickHeight;
    const hex = cam.realColors ? COLORS[br.color].hex : SIZE_COLORS[br.type];
    const isDark = isDarkBrick(hex);
    const isLight = isLightBrick(hex);
    const isDim = !showAllMode && br.z < maxLayer - 1;
    const isHighlight = !showAllMode && br.z === maxLayer - 1;
    const isDetached = detachedIds.has(br.id);

    primitives.push({
      kind: "brick",
      ownerId: br.id,
      orderKey: br.id * 100,
      zLayer: br.z,
      x0: br.x, x1: br.x + br.w,
      y0: br.y, y1: br.y + br.d,
      z0, z1,
      br, zBase, hex, isDark, isLight, isDim, isHighlight, isDetached
    });

    let studIdx = 0;
    for (let dx = 0; dx < br.w; dx++) {
      for (let dy = 0; dy < br.d; dy++) {
        const vx = br.x + dx, vy = br.y + dy;
        if (cam.explode || !visSet.has(`${vx},${vy},${br.z + 1}`)) {
          studIdx++;
          primitives.push({
            kind: "stud",
            ownerId: br.id,
            orderKey: br.id * 100 + studIdx,
            zLayer: br.z + 0.45,
            x0: vx + 0.5 - studR, x1: vx + 0.5 + studR,
            y0: vy + 0.5 - studR, y1: vy + 0.5 + studR,
            z0: z1, z1: z1 + studH,
            vx, vy, hex, isDark, isLight, isDim
          });
        }
      }
    }

    if (br.type === "chassis-2x6") {
      const specs = getChassisPartSpecs(br, zBase, phys);
      specs.axles.forEach((ax) => {
        primitives.push(Object.assign({
          kind: "axle",
          ownerId: br.id,
          orderKey: br.id * 100 + 40 + ax.slotIdx,
          zLayer: br.z,
          isDim
        }, ax));
      });
      specs.wheels.forEach((wd) => {
        primitives.push(Object.assign({
          kind: "wheel",
          ownerId: br.id,
          orderKey: br.id * 100 + 50 + wd.slotIdx,
          zLayer: br.z,
          isDim
        }, wd));
      });
      specs.hitches.forEach((hd, hi) => {
        primitives.push(Object.assign({
          kind: "hitch",
          ownerId: br.id,
          orderKey: br.id * 100 + 60 + hi,
          zLayer: br.z,
          hex, isDark, isDim
        }, hd));
      });
    }
  }

  const sortedPrimitives = sortPrimitivesExact(primitives, eyeX, eyeY, eyeZ, cyaw, syaw, cp, sp);

  for (const prim of sortedPrimitives) {
    if (prim.kind === "stud") {
      ctx3d.save();
      if (prim.isDim) ctx3d.globalAlpha = 0.28;
      drawStud(prim.vx, prim.vy, prim.z0, prim.hex, prim.isDark, prim.isLight, scale, sp, P, studH, studR);
      ctx3d.restore();
      continue;
    }
    if (prim.kind === "axle") {
      ctx3d.save();
      if (prim.isDim) ctx3d.globalAlpha = 0.28;
      drawAxle3D(prim, eyeX, eyeY, eyeZ, P, scale);
      ctx3d.restore();
      continue;
    }
    if (prim.kind === "wheel") {
      ctx3d.save();
      if (prim.isDim) ctx3d.globalAlpha = 0.28;
      drawWheel3D(prim, eyeX, eyeY, eyeZ, P, scale);
      ctx3d.restore();
      continue;
    }
    if (prim.kind === "hitch") {
      ctx3d.save();
      if (prim.isDim) ctx3d.globalAlpha = 0.28;
      drawHitch3D(prim, eyeX, eyeY, eyeZ, P, scale);
      ctx3d.restore();
      continue;
    }

    const br = prim.br;
    const zBase = prim.zBase;
    const z0 = prim.z0;
    const z1 = prim.z1;
    const x0 = prim.x0, x1 = prim.x1;
    const y0 = prim.y0, y1 = prim.y1;
    const hex = prim.hex;
    const isDark = prim.isDark;
    const isLight = prim.isLight;
    const isHighlight = prim.isHighlight;
    const isDim = prim.isDim;
    const isDetached = prim.isDetached;

    const sideStroke = isDetached
      ? "rgba(220,38,38,0.92)"
      : (isHighlight
        ? "rgba(2,132,199,0.88)"
        : (isLight ? "rgba(51,65,85,0.62)" : (isDark ? "rgba(255,255,255,0.24)" : "rgba(15,23,42,0.34)")));
    const sideLw = (isDetached || isHighlight) ? 1.35 : (isLight ? 1.1 : 0.9);
    const topStroke = isDetached
      ? "#dc2626"
      : (isHighlight
        ? "#0284c7"
        : (isLight ? "rgba(51,65,85,0.82)" : (isDark ? "rgba(255,255,255,0.38)" : "rgba(15,23,42,0.52)")));
    const topLw = (isDetached || isHighlight) ? 1.9 : (isLight ? 1.3 : 1.0);

    ctx3d.save();
    if (isDim) ctx3d.globalAlpha = 0.28;

    const v000 = P(x0,y0,z0), v100 = P(x1,y0,z0), v110 = P(x1,y1,z0), v010 = P(x0,y1,z0);
    const v001 = P(x0,y0,z1), v101 = P(x1,y0,z1), v111 = P(x1,y1,z1), v011 = P(x0,y1,z1);

    if (eyeY < 0 && faceHasExposedCell(br, "-Y", visSet, cam.explode)) {
      drawBrickFace([v000, v100, v101, v001], brickFaceColor(hex, 0.90, isDark), sideStroke, sideLw);
    }
    if (eyeY > 0 && faceHasExposedCell(br, "+Y", visSet, cam.explode)) {
      drawBrickFace([v010, v110, v111, v011], brickFaceColor(hex, 0.78, isDark), sideStroke, sideLw);
    }
    if (eyeX < 0 && faceHasExposedCell(br, "-X", visSet, cam.explode)) {
      drawBrickFace([v000, v010, v011, v001], brickFaceColor(hex, 0.83, isDark), sideStroke, sideLw);
    }
    if (eyeX > 0 && faceHasExposedCell(br, "+X", visSet, cam.explode)) {
      drawBrickFace([v100, v110, v111, v101], brickFaceColor(hex, 0.95, isDark), sideStroke, sideLw);
    }
    if (eyeZ < 0 && faceHasExposedCell(br, "-Z", visSet, cam.explode)) {
      drawBrickFace([v000, v100, v110, v010], brickFaceColor(hex, 0.74, isDark), sideStroke, sideLw);
      if (eyeZ < -0.08 && scale >= 12) {
        const botRx = Math.max(2.0, scale * 0.27);
        const botRy = Math.max(1.0, botRx * Math.abs(sp));
        ctx3d.strokeStyle = isDark ? "rgba(255,255,255,0.18)" : "rgba(15,23,42,0.18)";
        ctx3d.lineWidth = 0.85;
        for (let dx = 0; dx < br.w; dx++) {
          for (let dy = 0; dy < br.d; dy++) {
            const vx = br.x + dx, vy = br.y + dy;
            if (cam.explode || br.z === 0 || !visSet.has(`${vx},${vy},${br.z - 1}`)) {
              const bp = P(vx + 0.5, vy + 0.5, z0);
              ctx3d.beginPath();
              ctx3d.ellipse(bp.x, bp.y, botRx, botRy, 0, 0, Math.PI * 2);
              ctx3d.stroke();
            }
          }
        }
      }
    }
    if (eyeZ > 0 && faceHasExposedCell(br, "+Z", visSet, cam.explode)) {
      drawBrickFace([v001, v101, v111, v011], brickFaceColor(hex, isLight ? 1.01 : 1.06, isDark), topStroke, topLw);
    }

    ctx3d.restore();
  }

  let gx = cw - 34, gy = 74;
  const gl = 18;
  const btnMaxEl = document.getElementById("btnMax3d");
  if (btnMaxEl) {
    const maxRect = btnMaxEl.getBoundingClientRect();
    if (maxRect.height > 0) {
      gy = Math.max(74, Math.round((maxRect.bottom - rect.top) + 28));
      gx = Math.min(cw - 34, Math.round((maxRect.right - rect.left) - 24));
    }
  }
  const gProj = (ax, ay, az) => {
    const rx = ax * cyaw - ay * syaw;
    const ry = ax * syaw + ay * cyaw;
    return { x: gx + rx * gl, y: gy - (ry * sp + az * cp) * gl };
  };
  ctx3d.font = "bold 9px sans-serif";
  for (const a of [
    { p: gProj(1,0,0), col: "#dc2626", lbl: "X" },
    { p: gProj(0,1,0), col: "#16a34a", lbl: "Y" },
    { p: gProj(0,0,1), col: "#0284c7", lbl: "Z" }
  ]) {
    ctx3d.strokeStyle = a.col; ctx3d.lineWidth = 1.6;
    ctx3d.beginPath(); ctx3d.moveTo(gx, gy); ctx3d.lineTo(a.p.x, a.p.y); ctx3d.stroke();
    ctx3d.fillStyle = a.col; ctx3d.fillText(a.lbl, a.p.x + 2, a.p.y + 3);
  }
}

function miniWheelSvg() {
  return `<svg width="36" height="24" viewBox="0 0 36 24" style="flex-shrink:0"><circle cx="18" cy="12" r="9" fill="#69707a" stroke="#334155" stroke-width="1.2"/><circle cx="18" cy="12" r="5.2" fill="#cbd5e1" stroke="#475569" stroke-width="0.9"/><circle cx="18" cy="12" r="2" fill="#334155"/></svg>`;
}

function miniBrickSvg(type, colorKey, wheelsOpt) {
  const c = colorKey ? COLORS[colorKey].hex : SIZE_COLORS[type];
  const isDark = isDarkBrick(c);
  const isLight = isLightBrick(c);
  const isChassis = type === "chassis-2x6";
  const wLeft = !(wheelsOpt && wheelsOpt.left === false);
  const wRight = !(wheelsOpt && wheelsOpt.right === false);
  const cols = type === "2x6" || isChassis ? 6 : type === "2x4" ? 4 : 2;
  const rows = type === "1x2" ? 1 : 2;
  const cell = 8, pad = 4;
  const w = cols * cell + pad * 2, h = rows * cell + pad * 2 + (isChassis ? 12 : 0);
  const studFill = isDark ? mixWithWhite(c, 0.26) : (isLight ? shadeHex(c, 0.99) : shadeHex(c, 1.12));
  const studStroke = isLight ? "rgba(51,65,85,0.55)" : (isDark ? "rgba(255,255,255,0.34)" : "rgba(15,23,42,0.32)");
  const bodyStroke = isLight ? "rgba(51,65,85,0.78)" : "rgba(15,23,42,0.48)";
  let studs = "";
  for (let i = 0; i < cols; i++) {
    for (let j = 0; j < rows; j++) {
      studs += `<circle cx="${pad + i*cell + cell/2}" cy="${pad + (isChassis?6:0) + j*cell + cell/2}" r="2.6" fill="${studFill}" stroke="${studStroke}" stroke-width="0.8"/>`;
    }
  }
  let chassisExtras = "";
  if (isChassis) {
    // 4 bare axles always shown on both long sides
    chassisExtras += `<rect x="12.4" y="1" width="2.4" height="6.2" rx="0.8" fill="#64748b" stroke="#334155" stroke-width="0.4"/>`;
    chassisExtras += `<rect x="41.2" y="1" width="2.4" height="6.2" rx="0.8" fill="#64748b" stroke="#334155" stroke-width="0.4"/>`;
    chassisExtras += `<rect x="12.4" y="${h-7.2}" width="2.4" height="6.2" rx="0.8" fill="#64748b" stroke="#334155" stroke-width="0.4"/>`;
    chassisExtras += `<rect x="41.2" y="${h-7.2}" width="2.4" height="6.2" rx="0.8" fill="#64748b" stroke="#334155" stroke-width="0.4"/>`;
    if (wLeft) {
      chassisExtras += `<rect x="8.8" y="1.5" width="9.6" height="4" rx="1.2" fill="#69707a" stroke="#334155" stroke-width="0.6"/><rect x="37.6" y="1.5" width="9.6" height="4" rx="1.2" fill="#69707a" stroke="#334155" stroke-width="0.6"/>`;
    }
    if (wRight) {
      chassisExtras += `<rect x="8.8" y="${h-5.5}" width="9.6" height="4" rx="1.2" fill="#69707a" stroke="#334155" stroke-width="0.6"/><rect x="37.6" y="${h-5.5}" width="9.6" height="4" rx="1.2" fill="#69707a" stroke="#334155" stroke-width="0.6"/>`;
    }
  }
  return `<svg width="${Math.max(36,w)}" height="${Math.max(22,h)}" viewBox="0 0 ${w} ${h}" style="flex-shrink:0">${chassisExtras}<rect x="2" y="${isChassis?7:1}" width="${w-4}" height="${rows*cell+pad*2-2}" rx="3" fill="${isDark ? mixWithWhite(c, 0.14) : c}" stroke="${bodyStroke}" stroke-width="${isLight ? 1.3 : 1}"/>${studs}</svg>`;
}

function drawSlice2D() {
  const sc = document.getElementById("sliceCanvas");
  if (!sc) return;
  const ctx = sc.getContext("2d");
  if (!packedResult) return;
  const sv = (typeof sliceView !== "undefined" && sliceView)
    ? sliceView
    : { fullscreen: false, crop: false, rotated: false, zoom: 1.0, panX: 0, panY: 0, lastLayerKey: "" };
  const activeBricks = getActiveBricks();
  const detachedIds = packedResult.detachedIds || new Set();
  const z = Math.min(packedResult.layers - 1, Math.max(0, activeStep - 1));
  const curBricks = activeBricks.filter(x => x.z === z);
  const fullB = packedResult.bounds;

  // Smart crop: bounding box of curBricks + 2-cell margin, clamped to full bounds
  let vb = fullB;
  if (sv.crop && curBricks.length > 0) {
    let cMinX = Infinity, cMaxX = -Infinity, cMinY = Infinity, cMaxY = -Infinity;
    for (const br of curBricks) {
      if (br.x < cMinX) cMinX = br.x;
      if (br.x + br.w - 1 > cMaxX) cMaxX = br.x + br.w - 1;
      if (br.y < cMinY) cMinY = br.y;
      if (br.y + br.d - 1 > cMaxY) cMaxY = br.y + br.d - 1;
    }
    vb = {
      minX: Math.max(fullB.minX, cMinX - 2),
      maxX: Math.min(fullB.maxX, cMaxX + 2),
      minY: Math.max(fullB.minY, cMinY - 2),
      maxY: Math.min(fullB.maxY, cMaxY + 2)
    };
  }

  const mCols = vb.maxX - vb.minX + 1;
  const mRows = vb.maxY - vb.minY + 1;
  const dispCols = sv.rotated ? mRows : mCols;
  const dispRows = sv.rotated ? mCols : mRows;

  const padLeft = 28, padTop = 26, padRight = 24, padBottom = 20;
  const scrollEl = document.getElementById("sliceScroll");
  const wrapEl = document.getElementById("sliceWrap");
  const winW = (typeof window !== "undefined" && window.innerWidth) || 390;
  const winH = (typeof window !== "undefined" && window.innerHeight) || 720;
  const isMobile = winW <= 640;

  let availW, availH;
  if (sv.fullscreen) {
    availW = Math.max(240, (scrollEl && scrollEl.clientWidth > 0 ? scrollEl.clientWidth : winW - 20) - 8);
    availH = Math.max(220, (scrollEl && scrollEl.clientHeight > 0 ? scrollEl.clientHeight : winH - 160) - 8);
  } else {
    const rawW = (scrollEl && scrollEl.clientWidth > 0)
      ? scrollEl.clientWidth
      : ((wrapEl && wrapEl.clientWidth > 0) ? wrapEl.clientWidth - 18 : winW - 44);
    availW = Math.max(240, rawW - 4);
    availH = Math.max(220, Math.min(340, winH * 0.44));
  }

  const minCell = sv.fullscreen ? (isMobile ? 16 : 14) : (isMobile ? 22 : 16);
  const maxCell = sv.fullscreen ? 52 : 40;
  const fitW = Math.floor((availW - padLeft - padRight) / Math.max(dispCols, 4));
  const fitH = Math.floor((availH - padTop - padBottom) / Math.max(dispRows, 3));
  const cell = sv.fullscreen
    ? Math.max(minCell, Math.min(maxCell, fitW, fitH))
    : Math.max(minCell, Math.min(maxCell, Math.min(fitW, Math.max(fitH, minCell))));

  const cssW = dispCols * cell + padLeft + padRight;
  const cssH = dispRows * cell + padTop + padBottom;
  const dpr = Math.min((typeof window !== "undefined" && window.devicePixelRatio) || 1, 2.5);
  sc.width = Math.max(1, Math.round(cssW * dpr));
  sc.height = Math.max(1, Math.round(cssH * dpr));
  if (sc.style) {
    sc.style.width = `${cssW}px`;
    sc.style.height = `${cssH}px`;
  }
  if (typeof ctx.setTransform === "function") {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const mapRect = (x0, y0, x1, y1) => {
    if (sv.rotated) {
      return {
        x: padLeft + (y0 - vb.minY) * cell,
        y: padTop + (x0 - vb.minX) * cell,
        w: (y1 - y0) * cell,
        h: (x1 - x0) * cell
      };
    }
    return {
      x: padLeft + (x0 - vb.minX) * cell,
      y: padTop + (y0 - vb.minY) * cell,
      w: (x1 - x0) * cell,
      h: (y1 - y0) * cell
    };
  };

  const inCropRect = (x0, y0, x1, y1) => {
    return x1 > vb.minX && x0 <= vb.maxX + 1 && y1 > vb.minY && y0 <= vb.maxY + 1;
  };

  const inCropCell = (cx, cy) => {
    return cx >= vb.minX && cx <= vb.maxX && cy >= vb.minY && cy <= vb.maxY;
  };

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, cssW, cssH);

  ctx.strokeStyle = "rgba(15,23,42,0.14)";
  ctx.lineWidth = 0.9;
  for (let i = 0; i <= dispCols; i++) {
    ctx.beginPath(); ctx.moveTo(padLeft + i * cell, padTop); ctx.lineTo(padLeft + i * cell, padTop + dispRows * cell); ctx.stroke();
  }
  for (let j = 0; j <= dispRows; j++) {
    ctx.beginPath(); ctx.moveTo(padLeft, padTop + j * cell); ctx.lineTo(padLeft + dispCols * cell, padTop + j * cell); ctx.stroke();
  }
  ctx.strokeStyle = "rgba(15,23,42,0.34)";
  ctx.lineWidth = 1;
  ctx.strokeRect(padLeft, padTop, dispCols * cell, dispRows * cell);

  ctx.font = "bold 9px sans-serif";
  ctx.fillStyle = "#475569";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = 0; i < dispCols; i++) {
    const label = sv.rotated ? (vb.minY + i) : (vb.minX + i);
    ctx.fillText(String(label), padLeft + (i + 0.5) * cell, padTop - 10);
  }
  ctx.textAlign = "right";
  for (let j = 0; j < dispRows; j++) {
    const label = sv.rotated ? (vb.minX + j) : (vb.minY + j);
    ctx.fillText(String(label), padLeft - 6, padTop + (j + 0.5) * cell);
  }
  ctx.fillStyle = "#0284c7";
  ctx.textAlign = "left";
  ctx.fillText(sv.rotated ? "Y→" : "X→", padLeft + dispCols * cell + 3, padTop - 10);
  ctx.textAlign = "center";
  ctx.fillText(sv.rotated ? "X↓" : "Y↓", padLeft - 12, padTop + dispRows * cell + 10);

  // Clip layer artwork to grid area so cropped edge wheels/axles never spill onto axis labels
  const canClip = typeof ctx.save === "function" && typeof ctx.clip === "function" && typeof ctx.restore === "function";
  if (canClip) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(padLeft, padTop, dispCols * cell, dispRows * cell);
    ctx.clip();
  }

  if (z > 0) {
    const phys2d = getPhysicalMetrics();
    const adjBricks = activeBricks.filter(x => x.z === z - 1);
    const upperOccXY = new Set();
    for (const br of adjBricks) {
      for (let dx = 0; dx < br.w; dx++) {
        for (let dy = 0; dy < br.d; dy++) {
          upperOccXY.add(`${br.x + dx},${br.y + dy}`);
        }
      }
    }
    for (const br of curBricks) {
      for (let dx = 0; dx < br.w; dx++) {
        for (let dy = 0; dy < br.d; dy++) {
          upperOccXY.add(`${br.x + dx},${br.y + dy}`);
        }
      }
    }

    // 1. Deeper layers (0 <= x.z < z - 1): top-down footprint projection with NO alpha stacking
    if (z >= 2) {
      const deepTopByXY = new Map();
      const deepChassis = [];
      for (const br of activeBricks) {
        if (br.z >= z - 1) continue;
        if (br.type === "chassis-2x6") deepChassis.push(br);
        for (let dx = 0; dx < br.w; dx++) {
          for (let dy = 0; dy < br.d; dy++) {
            const cx = br.x + dx, cy = br.y + dy;
            const k = `${cx},${cy}`;
            const prev = deepTopByXY.get(k);
            if (!prev || br.z > prev.z) deepTopByXY.set(k, { x: cx, y: cy, z: br.z });
          }
        }
      }

      // Ghosted axles/wheels for chassis in deeper layers
      for (const br of deepChassis) {
        const specs = getChassisPartSpecs(br, 0, phys2d);
        ctx.fillStyle = "rgba(100,116,139,0.16)";
        ctx.strokeStyle = "rgba(100,116,139,0.32)";
        ctx.lineWidth = 0.7;
        for (const ax of specs.axles) {
          if (!inCropRect(ax.x0, ax.y0, ax.x1, ax.y1)) continue;
          const r = mapRect(ax.x0, ax.y0, ax.x1, ax.y1);
          ctx.fillRect(r.x, r.y, r.w, r.h);
          ctx.strokeRect(r.x, r.y, r.w, r.h);
        }
        ctx.fillStyle = "rgba(100,116,139,0.20)";
        ctx.strokeStyle = "rgba(100,116,139,0.36)";
        ctx.lineWidth = 0.7;
        for (const wd of specs.wheels) {
          if (!inCropRect(wd.x0, wd.y0, wd.x1, wd.y1)) continue;
          const r = mapRect(wd.x0, wd.y0, wd.x1, wd.y1);
          ctx.fillRect(r.x, r.y, r.w, r.h);
          ctx.strokeRect(r.x, r.y, r.w, r.h);
        }
      }

      // Uniform light fill only on cells NOT covered by z-1 or z
      ctx.fillStyle = "#e8edf3";
      for (const [k, pt] of deepTopByXY.entries()) {
        if (upperOccXY.has(k) || !inCropCell(pt.x, pt.y)) continue;
        const r = mapRect(pt.x, pt.y, pt.x + 1, pt.y + 1);
        ctx.fillRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
      }

      // Subtle outer silhouette border for the projected deeper footprint
      ctx.strokeStyle = "rgba(100,116,139,0.28)";
      ctx.lineWidth = 0.8;
      ctx.setLineDash([2, 2]);
      ctx.beginPath();
      for (const [k, pt] of deepTopByXY.entries()) {
        if (upperOccXY.has(k) || !inCropCell(pt.x, pt.y)) continue;
        const r = mapRect(pt.x, pt.y, pt.x + 1, pt.y + 1);
        if (sv.rotated) {
          if (!deepTopByXY.has(`${pt.x},${pt.y - 1}`)) { ctx.moveTo(r.x + 0.5, r.y); ctx.lineTo(r.x + 0.5, r.y + cell); }
          if (!deepTopByXY.has(`${pt.x},${pt.y + 1}`)) { ctx.moveTo(r.x + cell - 0.5, r.y); ctx.lineTo(r.x + cell - 0.5, r.y + cell); }
          if (!deepTopByXY.has(`${pt.x - 1},${pt.y}`)) { ctx.moveTo(r.x, r.y + 0.5); ctx.lineTo(r.x + cell, r.y + 0.5); }
          if (!deepTopByXY.has(`${pt.x + 1},${pt.y}`)) { ctx.moveTo(r.x, r.y + cell - 0.5); ctx.lineTo(r.x + cell, r.y + cell - 0.5); }
        } else {
          if (!deepTopByXY.has(`${pt.x},${pt.y - 1}`)) { ctx.moveTo(r.x, r.y + 0.5); ctx.lineTo(r.x + cell, r.y + 0.5); }
          if (!deepTopByXY.has(`${pt.x},${pt.y + 1}`)) { ctx.moveTo(r.x, r.y + cell - 0.5); ctx.lineTo(r.x + cell, r.y + cell - 0.5); }
          if (!deepTopByXY.has(`${pt.x - 1},${pt.y}`)) { ctx.moveTo(r.x + 0.5, r.y); ctx.lineTo(r.x + 0.5, r.y + cell); }
          if (!deepTopByXY.has(`${pt.x + 1},${pt.y}`)) { ctx.moveTo(r.x + cell - 0.5, r.y); ctx.lineTo(r.x + cell - 0.5, r.y + cell); }
        }
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // 2. Adjacent layer (x.z === z - 1): direct support zone
    for (const br of adjBricks) {
      if (br.type === "chassis-2x6") {
        const specs = getChassisPartSpecs(br, 0, phys2d);
        ctx.fillStyle = "rgba(100,116,139,0.22)";
        ctx.strokeStyle = "rgba(51,65,85,0.42)";
        ctx.lineWidth = 0.8;
        ctx.setLineDash([3, 2]);
        for (const ax of specs.axles) {
          if (!inCropRect(ax.x0, ax.y0, ax.x1, ax.y1)) continue;
          const r = mapRect(ax.x0, ax.y0, ax.x1, ax.y1);
          ctx.fillRect(r.x, r.y, r.w, r.h);
          ctx.strokeRect(r.x, r.y, r.w, r.h);
        }
        for (const wd of specs.wheels) {
          if (!inCropRect(wd.x0, wd.y0, wd.x1, wd.y1)) continue;
          const r = mapRect(wd.x0, wd.y0, wd.x1, wd.y1);
          ctx.fillRect(r.x, r.y, r.w, r.h);
          ctx.strokeRect(r.x, r.y, r.w, r.h);
        }
        ctx.setLineDash([]);
      }
      if (!inCropRect(br.x, br.y, br.x + br.w, br.y + br.d)) continue;
      const r = mapRect(br.x, br.y, br.x + br.w, br.y + br.d);
      ctx.fillStyle = "rgba(100,116,139,0.16)";
      ctx.fillRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      ctx.strokeStyle = "rgba(15,23,42,0.52)";
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(r.x + 1, r.y + 1, r.w - 2, r.h - 2);
      ctx.setLineDash([]);
    }
  }

  curBricks.forEach((br, idx) => {
    const r = mapRect(br.x, br.y, br.x + br.w, br.y + br.d);
    const hex = cam.realColors ? COLORS[br.color].hex : SIZE_COLORS[br.type];
    const isDark = isDarkBrick(hex);
    const isLight = isLightBrick(hex);
    const useDarkDot = getLuma(hex) >= 140;
    const isDetached = detachedIds.has(br.id);

    if (br.type === "chassis-2x6") {
      const phys2d = getPhysicalMetrics();
      const specs2d = getChassisPartSpecs(br, 0, phys2d);
      ctx.fillStyle = "#64748b";
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 0.7;
      for (const ax of specs2d.axles) {
        const ar = mapRect(ax.x0, ax.y0, ax.x1, ax.y1);
        ctx.fillRect(ar.x, ar.y, ar.w, ar.h);
        ctx.strokeRect(ar.x, ar.y, ar.w, ar.h);
      }
      ctx.fillStyle = "#69707a";
      ctx.strokeStyle = "#334155";
      ctx.lineWidth = 0.9;
      for (const wd of specs2d.wheels) {
        const wr = mapRect(wd.x0, wd.y0, wd.x1, wd.y1);
        ctx.fillRect(wr.x, wr.y, wr.w, wr.h);
        ctx.strokeRect(wr.x, wr.y, wr.w, wr.h);
      }
    }

    ctx.fillStyle = isDark ? mixWithWhite(hex, 0.14) : hex;
    ctx.fillRect(r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3);
    if (isDetached) {
      ctx.strokeStyle = "#dc2626";
      ctx.lineWidth = 2.6;
      ctx.setLineDash([4, 2]);
      ctx.strokeRect(r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3);
      ctx.setLineDash([]);
    } else {
      ctx.strokeStyle = "#0f172a";
      ctx.lineWidth = 2.2;
      ctx.strokeRect(r.x + 1.5, r.y + 1.5, r.w - 3, r.h - 3);
    }

    for (let dx = 0; dx < br.w; dx++) {
      for (let dy = 0; dy < br.d; dy++) {
        const sr = mapRect(br.x + dx, br.y + dy, br.x + dx + 1, br.y + dy + 1);
        ctx.beginPath();
        ctx.arc(sr.x + cell * 0.5, sr.y + cell * 0.5, cell * 0.21, 0, Math.PI * 2);
        if (useDarkDot) {
          ctx.fillStyle = isLight ? "rgba(15,23,42,0.20)" : "rgba(15,23,42,0.16)";
          ctx.fill();
          ctx.strokeStyle = isLight ? "rgba(15,23,42,0.48)" : "rgba(15,23,42,0.34)";
          ctx.lineWidth = 0.9;
          ctx.stroke();
        } else {
          ctx.fillStyle = mixWithWhite(hex, 0.26);
          ctx.fill();
          ctx.strokeStyle = "rgba(255,255,255,0.52)";
          ctx.lineWidth = 0.9;
          ctx.stroke();
        }
      }
    }

    const brR = Math.max(7.5, Math.min(10.5, cell * 0.34));
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    ctx.fillStyle = isDetached ? "#dc2626" : "#0f172a";
    ctx.beginPath(); ctx.arc(cx, cy, brR, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.4; ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = `bold ${brR >= 9.5 ? 11 : 10}px sans-serif`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(String(idx + 1), cx, cy);
  });

  if (canClip) ctx.restore();

  // Auto-center scroll container onto curBricks when changing layer/mode in normal view
  const layerKey = `${typeof activeLevelIdx !== "undefined" ? activeLevelIdx : 0}:${typeof activeVariant !== "undefined" ? activeVariant : "A"}:${z}:${sv.crop ? 1 : 0}:${sv.rotated ? 1 : 0}:${sv.fullscreen ? 1 : 0}`;
  if (layerKey !== sv.lastLayerKey) {
    sv.lastLayerKey = layerKey;
    if (!sv.fullscreen && scrollEl && curBricks.length > 0 && scrollEl.clientWidth > 0) {
      if (cssW > scrollEl.clientWidth || cssH > scrollEl.clientHeight) {
        let sumX = 0, sumY = 0;
        for (const br of curBricks) {
          const r = mapRect(br.x, br.y, br.x + br.w, br.y + br.d);
          sumX += r.x + r.w / 2;
          sumY += r.y + r.h / 2;
        }
        const avgX = sumX / curBricks.length;
        const avgY = sumY / curBricks.length;
        scrollEl.scrollLeft = Math.max(0, Math.round(avgX - scrollEl.clientWidth / 2));
        scrollEl.scrollTop = Math.max(0, Math.round(avgY - scrollEl.clientHeight / 2));
      } else {
        scrollEl.scrollLeft = 0;
        scrollEl.scrollTop = 0;
      }
    }
  }
}
