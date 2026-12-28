// App UI state, tabs, quick drawer, #invalidJsonCard, fullscreen & event bindings

let payload = JSON.parse(JSON.stringify(DEFAULT_MODEL_PAYLOAD));
let inventory = Object.assign({}, (window.BRICK_CATALOG_DATA && window.BRICK_CATALOG_DATA.defaultInventory) || { "2x6": 14, "2x4": 20, "2x2": 24, "1x2": 24, "chassis-2x6": 2, "wheel": 8 }, payload.defaultInventory || {});
let activeLevelIdx = 0;
let activeStep = 999;
let showAllMode = true;
let prepGroupMode = "color";
let activeVariant = "A";
let showCombinedAB = false;
let variantBShifts = {};
let checkedPrepKeys = {};
let lastPackSignature = "";
let packedResult = null;
let localStorageAvailable = false;
let restoredFrom = "default";
let lastSaveLayer = "none";
let saveDebounceTimer = null;
let zoomResetTimer = null;

const MIN_PITCH = -Math.PI / 2;
const MAX_PITCH = Math.PI / 2;
const MIN_ZOOM = 0.45;
const MAX_ZOOM = 6.4;

const cam = {
  yaw: 0.72, pitch: 0.56, zoom: 1.0,
  vx: 0, vy: 0, autoSpin: false, explode: false, realColors: true
};

const SLICE_MIN_ZOOM = 0.5;
const SLICE_MAX_ZOOM = 4.0;
const sliceView = {
  fullscreen: false,
  crop: false,
  rotated: false,
  zoom: 1.0,
  panX: 0,
  panY: 0,
  lastLayerKey: ""
};

function applySliceTransform() {
  const stage = document.getElementById("sliceStage");
  if (!stage) return;
  if (sliceView.fullscreen) {
    stage.style.transform = `translate(${sliceView.panX.toFixed(1)}px, ${sliceView.panY.toFixed(1)}px) scale(${sliceView.zoom.toFixed(3)})`;
  } else {
    stage.style.transform = "";
  }
}

function resetSlicePanZoom() {
  sliceView.zoom = 1.0;
  sliceView.panX = 0;
  sliceView.panY = 0;
  applySliceTransform();
  syncSliceToolbarUI();
}

function setSliceZoom(next) {
  sliceView.zoom = Math.max(SLICE_MIN_ZOOM, Math.min(SLICE_MAX_ZOOM, next));
  applySliceTransform();
  syncSliceToolbarUI();
}

function syncSliceToolbarUI() {
  const btnCrop = document.getElementById("btnSliceCrop");
  if (btnCrop) {
    btnCrop.classList.toggle("on", sliceView.crop);
    btnCrop.setAttribute("aria-pressed", sliceView.crop ? "true" : "false");
    btnCrop.textContent = typeof t === "function"
      ? t(sliceView.crop ? "sliceCropOn" : "sliceCropOff")
      : (sliceView.crop ? "Phóng tầng này" : "Cả mô hình");
  }
  const btnRot = document.getElementById("btnSliceRotate");
  if (btnRot) {
    btnRot.classList.toggle("on", sliceView.rotated);
    btnRot.setAttribute("aria-pressed", sliceView.rotated ? "true" : "false");
  }
  const btnMax2d = document.getElementById("btnMax2d");
  if (btnMax2d) {
    btnMax2d.classList.toggle("on", sliceView.fullscreen);
    btnMax2d.textContent = sliceView.fullscreen ? "✕" : "⤢";
    if (typeof t === "function") {
      btnMax2d.setAttribute("aria-label", t(sliceView.fullscreen ? "sliceMaxExitAria" : "sliceMaxEnterAria"));
      btnMax2d.title = t(sliceView.fullscreen ? "sliceMaxExitTitle" : "sliceMaxEnterTitle");
    }
  }
  const btnZoomIn = document.getElementById("btnSliceZoomIn");
  if (btnZoomIn) btnZoomIn.disabled = sliceView.zoom >= SLICE_MAX_ZOOM - 1e-6;
  const btnZoomOut = document.getElementById("btnSliceZoomOut");
  if (btnZoomOut) btnZoomOut.disabled = sliceView.zoom <= SLICE_MIN_ZOOM + 1e-6;
  const btnFit = document.getElementById("btnSliceZoomFit");
  if (btnFit && typeof t === "function") {
    btnFit.textContent = Math.abs(sliceView.zoom - 1.0) > 0.02
      ? `${Math.round(sliceView.zoom * 100)}%`
      : t("sliceFit");
  }
  if (packedResult) {
    const total = packedResult.layers || 1;
    const cur = Math.min(total, Math.max(1, activeStep));
    const fsLabel = document.getElementById("sliceFsLabel");
    if (fsLabel && typeof t === "function") {
      fsLabel.textContent = t("sliceFsLabel", { cur, layers: total });
    }
    const fsPrev = document.getElementById("btnFsPrevStep");
    const fsNext = document.getElementById("btnFsNextStep");
    if (fsPrev) fsPrev.disabled = cur <= 1;
    if (fsNext) fsNext.disabled = cur >= total;
  }
}

function setSliceFullscreen(open) {
  const wrap = document.getElementById("sliceWrap");
  if (!wrap) return;
  const next = Boolean(open);
  const wasOpen = sliceView.fullscreen;
  sliceView.fullscreen = next;
  wrap.classList.toggle("fullscreen", next);
  if (next) {
    sliceView.zoom = 1.0;
    sliceView.panX = 0;
    sliceView.panY = 0;
  }
  const vpCard = document.querySelector(".viewport-card");
  const anyFs = next || Boolean(vpCard && vpCard.classList.contains("fullscreen"));
  document.body.style.overflow = anyFs ? "hidden" : "";
  applySliceTransform();
  syncSliceToolbarUI();
  if (wasOpen !== next && packedResult && !hasLinkFailure(packedResult)) {
    drawSlice2D();
    requestAnimationFrame(() => {
      if (packedResult && !hasLinkFailure(packedResult)) drawSlice2D();
    });
  }
}

function resetPageZoom() {
  const ae = document.activeElement;
  if (ae && (ae.tagName === "INPUT" || ae.tagName === "TEXTAREA") && typeof ae.blur === "function") {
    try { ae.blur(); } catch (_) {}
  }
  try { window.scrollTo(0, 0); } catch (_) {}
  const meta = document.querySelector('meta[name="viewport"]');
  if (meta) {
    const baseContent = meta.getAttribute("content") || "width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover";
    const setMaxScale = (val) => {
      if (/maximum-scale\s*=/.test(baseContent)) {
        meta.setAttribute("content", baseContent.replace(/maximum-scale\s*=\s*[\d.]+/, `maximum-scale=${val}`));
      } else {
        meta.setAttribute("content", `${baseContent}, maximum-scale=${val}`);
      }
    };
    if (zoomResetTimer) clearTimeout(zoomResetTimer);
    setMaxScale("1.01");
    zoomResetTimer = setTimeout(() => {
      zoomResetTimer = null;
      setMaxScale("1.0");
      try { window.scrollTo(0, 0); } catch (_) {}
      if (!(packedResult && hasLinkFailure(packedResult))) {
        resizeCanvas3d();
        render3D();
      }
    }, 60);
  } else if (!(packedResult && hasLinkFailure(packedResult))) {
    resizeCanvas3d();
    render3D();
  }
}

function renderZoomBadge() {
  const badge = document.getElementById("zoomLevelBadge");
  if (badge) badge.textContent = `${Math.round(cam.zoom * 100)}%`;
  const btnIn = document.getElementById("btnZoomIn");
  if (btnIn) btnIn.disabled = cam.zoom >= MAX_ZOOM - 1e-6;
  const btnOut = document.getElementById("btnZoomOut");
  if (btnOut) btnOut.disabled = cam.zoom <= MIN_ZOOM + 1e-6;
}

function setZoom(next) {
  cam.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, next));
  renderZoomBadge();
  render3D();
}

function getActiveBricks() {
  if (!packedResult) return [];
  return activeVariant === "B" ? packedResult.bricksB : packedResult.bricks;
}

async function copyTextSafe(text, taEl, msgEl, okMsg) {
  const value = String(text || "");
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(value);
      if (msgEl) msgEl.textContent = okMsg || t("msgCopiedGeneric");
      return true;
    }
  } catch (_) {}
  try {
    if (taEl) {
      taEl.focus();
      taEl.select();
      if (taEl.setSelectionRange) taEl.setSelectionRange(0, value.length);
      const ok = document.execCommand && document.execCommand("copy");
      if (ok) {
        if (msgEl) msgEl.textContent = okMsg || t("msgCopiedGeneric");
        return true;
      }
    }
  } catch (_) {}
  if (msgEl) msgEl.textContent = t("msgCopyBlocked");
  return false;
}

function setDetailVisibility(visible) {
  [".viewport-card", ".variant-bar", "#levelStrip", ".tabs"].forEach(sel => {
    const el = document.querySelector(sel);
    if (el) el.style.display = visible ? "" : "none";
  });
  const activeBtn = document.querySelector(".tab-btn.active");
  const curTab = activeBtn ? activeBtn.dataset.tab : "prep";
  document.querySelectorAll(".tab-pane").forEach(p => {
    if (visible) {
      p.style.display = "";
      p.classList.toggle("active", p.id === "tab-" + curTab);
    } else {
      p.classList.remove("active");
      p.style.display = "none";
    }
  });
}

function renderSwapStrip() {
  const strip = document.getElementById("swapStrip");
  if (!packedResult || (activeVariant !== "B" && !showCombinedAB)) {
    strip.style.display = "none";
    strip.innerHTML = "";
    return;
  }
  strip.style.display = "flex";
  const chips = [];
  for (const [type, cmap] of Object.entries(packedResult.variantBMap || {})) {
    const canCycle = (packedResult.variantBOptions[type] || 1) > 1;
    const pairs = Object.entries(cmap).map(([src, tgt]) =>
      `<span class="swap-pair"><span class="dot" style="background:${COLORS[src].hex}"></span>${colorLabel(src)} → <span class="dot" style="background:${COLORS[tgt].hex}"></span><strong>${colorLabel(tgt)}</strong></span>`
    ).join("");
    chips.push(`<button class="swap-chip ${canCycle ? "cycle" : ""}" data-swap-type="${type}" title="${brickLabel(type)}"><span>${brickLabel(type)}:</span>${pairs}${canCycle ? `<span class="swap-cycle">↻</span>` : ""}</button>`);
  }
  strip.innerHTML = `
    <div style="font-size:11.5px;color:#92400e;font-weight:700">${t("swapHeader")}</div>
    <div class="swap-chips">${chips.join("")}</div>
  `;
  strip.querySelectorAll("[data-swap-type]").forEach(btn => {
    btn.addEventListener("click", () => {
      const t = btn.dataset.swapType;
      const optLen = packedResult.variantBOptions[t] || 1;
      if (optLen <= 1) return;
      variantBShifts[t] = ((variantBShifts[t] || 0) + 1) % optLen;
      const vb = buildVariantBData(packedResult.bricks);
      packedResult.bricksB = vb.bricksB;
      packedResult.variantBMap = vb.mapByType;
      packedResult.variantBOptions = vb.optionCountByType;
      renderAllViews();
      saveAppState();
    });
  });
}

function renderPrepChecklist() {
  const grid = document.getElementById("prepGrid");
  const isAB = showCombinedAB;
  const sourceBricks = isAB ? packedResult.bricks.concat(packedResult.bricksB) : getActiveBricks();
  const scopePrefix = `${isAB ? "AB" : activeVariant}|${prepGroupMode}|`;
  const groups = new Map();
  for (const br of sourceBricks) {
    const k = prepGroupMode === "color" ? `${br.type}|${br.color}` : `${br.type}|ALL`;
    if (!groups.has(k)) groups.set(k, { key: scopePrefix + k, type: br.type, color: prepGroupMode === "color" ? br.color : null, count: 0 });
    groups.get(k).count++;
  }
  const list = [...groups.values()].sort((a,b) => CATALOG[b.type].studs - CATALOG[a.type].studs || b.count - a.count);
  const audit = auditActiveBricks(getActiveBricks(), packedResult.layers);
  const wheelTotal = isAB ? (audit.wheelCount || 0) * 2 : (audit.wheelCount || 0);
  if (wheelTotal > 0) {
    list.push({ key: scopePrefix + "wheel|grey", type: "wheel", color: "grey", count: wheelTotal, isWheel: true });
  }
  const doneCount = list.filter(g => checkedPrepKeys[g.key]).length;
  const capSuffix = (!isAB && packedResult.maxBricks > 0) ? t("prepCapSuffix", { cap: packedResult.maxBricks }) : "";
  const titleTag = isAB ? t("prepTagAB") : t("prepTagSingle", { v: activeVariant });
  const wheelHdr = wheelTotal > 0 ? t("prepWheelHdr", { n: wheelTotal }) : "";
  document.getElementById("prepHeader").textContent = t("prepHeader", { tag: titleTag, count: sourceBricks.length, wheel: wheelHdr, cap: capSuffix, done: doneCount, groups: list.length });
  document.getElementById("prepProgFill").style.width = list.length ? `${Math.round((doneCount / list.length) * 100)}%` : "0%";
  document.getElementById("btnToggleAB").classList.toggle("on", showCombinedAB);
  document.getElementById("btnStartBuild").textContent = t("btnStartBuild", { v: activeVariant });

  const detachedCount = packedResult.detachedCount || 0;
  const sizeSummary = Object.entries(audit.bySize)
    .sort((a, b) => CATALOG[b[0]].studs - CATALOG[a[0]].studs)
    .map(([tp, c]) => `${tp}: ${isAB ? c * 2 : c}`)
    .join(" · ");
  const wheelLine = (audit.wheelCount || 0) > 0
    ? ` · <strong>${t("auditWheelLabel")}</strong> ${wheelTotal}`
    : "";
  const il = packedResult.interlock || { totalTransitions: 0, lockedLayers: 0, crossLayers: 0, bridgedBricks: 0, sameFootprintBricks: 0 };
  const hasInterlockWarn = il.totalTransitions >= 3 && il.lockedLayers === 0;
  const interlockText = il.totalTransitions > 0
    ? t("auditInterlockVal", { locked: il.lockedLayers, total: il.totalTransitions, cross: il.crossLayers, bridged: il.bridgedBricks }) + (il.sameFootprintBricks > 0 ? t("auditInterlockSame", { same: il.sameFootprintBricks }) : "")
    : t("auditSingleLayer");
  const auditBox = document.getElementById("auditBox");
  auditBox.className = "audit-box" + (!audit.ok ? " err" : ((packedResult.weak > 0 || hasInterlockWarn) ? " warn" : ""));
  auditBox.innerHTML = `
    <div><strong>${t("auditTitle", { v: activeVariant })}</strong> ${t("auditBody", { prep: audit.prepSum, step: audit.stepSum, layers: packedResult.layers, floating: packedResult.floating, overlap: packedResult.overlapErrors, detached: detachedCount, mark: audit.ok ? " ✓" : " ⚠" })}</div>
    <div><strong>${t("auditSizeLabel", { ab: isAB ? t("auditSizeAB") : "" })}</strong> ${sizeSummary || "0"}${wheelLine}</div>
    <div><strong>${t("auditInterlockLabel")}</strong> ${interlockText}</div>
  `;

  renderSwapStrip();

  grid.innerHTML = "";
  for (const g of list) {
    const isChecked = !!checkedPrepKeys[g.key];
    const div = document.createElement("div");
    div.className = "prep-item" + (isChecked ? " checked" : "");
    const colorText = g.isWheel ? t("wheelSub") : (g.color ? colorLabel(g.color) : t("anyColor"));
    const labelText = g.isWheel ? t("wheelName") : brickLabel(g.type);
    const svgHtml = g.isWheel ? miniWheelSvg() : miniBrickSvg(g.type, g.color, g.type === "chassis-2x6" ? { left: false, right: false } : undefined);
    div.innerHTML = `
      <div class="prep-check">${isChecked ? "✓" : ""}</div>
      ${svgHtml}
      <div class="prep-info">
        <div class="prep-name">${labelText}</div>
        <div class="prep-sub">${colorText}</div>
      </div>
      <div class="prep-qty ${isAB ? "ab" : ""}">×${g.count}</div>
    `;
    div.addEventListener("click", () => {
      checkedPrepKeys[g.key] = !checkedPrepKeys[g.key];
      renderPrepChecklist();
      saveAppState();
    });
    grid.appendChild(div);
  }

  const alertsEl = document.getElementById("prepAlerts");
  if (packedResult.warnings.length) {
    alertsEl.style.display = "block";
    alertsEl.innerHTML = packedResult.warnings.map(w => `<li>${w}</li>`).join("");
  } else {
    alertsEl.style.display = "none";
  }
}

function renderStepPanel() {
  const activeBricks = getActiveBricks();
  const detachedIds = packedResult.detachedIds || new Set();
  const total = packedResult.layers;
  const cur = Math.min(total, Math.max(1, activeStep));
  const slider = document.getElementById("stepSlider");
  slider.max = total; slider.value = cur;
  document.getElementById("btnPrevStep").disabled = cur <= 1;
  document.getElementById("btnNextStep").disabled = cur >= total;

  const layerBricks = activeBricks.filter(b => b.z === cur - 1);
  const cumCount = activeBricks.filter(b => b.z <= cur - 1).length;
  document.getElementById("stepTitle").textContent = showAllMode
    ? t("stepTitleAll", { v: activeVariant, count: activeBricks.length, layers: total })
    : t("stepTitleLayer", { v: activeVariant, cur, layers: total });
  document.getElementById("stepDesc").textContent = showAllMode
    ? t("stepDescAll", { cur, layerCount: layerBricks.length, cum: cumCount, total: activeBricks.length })
    : t("stepDescLayer", { layerCount: layerBricks.length, cum: cumCount, total: activeBricks.length });
  document.getElementById("btnShowAll").classList.toggle("on", showAllMode);

  const warnEl = document.getElementById("colorModeWarn");
  if (!cam.realColors) {
    warnEl.style.display = "block";
    warnEl.textContent = t("colorModeWarn");
  } else {
    warnEl.style.display = "none";
  }

  document.getElementById("stepParts").innerHTML = layerBricks.map((br, idx) => {
    const orient = br.w === br.d ? t("orientSquare") : (br.w > br.d ? t("orientH") : t("orientV"));
    const isDetached = detachedIds.has(br.id);
    const badges = [];
    if (isDetached) {
      badges.push(`<span class="lock-badge detached">${t("badgeDetached")}</span>`);
    }
    if ((br.bridgeCount || 0) >= 2) {
      badges.push(`<span class="lock-badge">${t("badgeBridge", { n: br.bridgeCount })}</span>`);
    }
    if (br.isCross) {
      badges.push(`<span class="lock-badge cross">${t("badgeCross")}</span>`);
    }
    const badgeHtml = badges.length ? `<span class="lock-badges">${badges.join("")}</span>` : "";
    let wheelNote = "";
    if (br.type === "chassis-2x6") {
      const wl = !(br.wheels && br.wheels.left === false);
      const wr = !(br.wheels && br.wheels.right === false);
      wheelNote = wl && wr ? t("wheelNoteBoth") : (wl ? t("wheelNoteLeft") : (wr ? t("wheelNoteRight") : t("wheelNoteNone")));
    }
    return `
    <div class="step-part-row${isDetached ? " detached" : ""}">
      <strong style="color:${isDetached ? "var(--danger)" : "var(--accent)"};min-width:20px">#${idx+1}</strong>
      ${miniBrickSvg(br.type, br.color, br.wheels)}
      <div class="step-part-body">
        <strong>${brickLabel(br.type)}</strong> · <span class="color-dot-inline" style="background:${COLORS[br.color].hex}"></span>${colorLabel(br.color)}${badgeHtml}
        <div class="muted">${br.part} · (${br.x}, ${br.y}) · ${br.w}×${br.d} (${orient})${wheelNote}</div>
      </div>
    </div>
  `;
  }).join("");
  drawSlice2D();
  syncSliceToolbarUI();
}

function renderInventory() {
  const el = document.getElementById("invList");
  el.innerHTML = "";
  const activeBricks = getActiveBricks();
  for (const [type, meta] of Object.entries(CATALOG)) {
    const used = activeBricks.filter(b => b.type === type).length;
    const row = document.createElement("div");
    row.className = "inv-row";
    const swHtml = meta.allowed.map(c => `<span class="sw" title="${colorLabel(c)}" style="background:${COLORS[c].hex}"></span>`).join("");
    row.innerHTML = `
      <div style="min-width:0">
        <strong>${brickLabel(type)}</strong> <span class="muted">${t("invUsage", { one: used, two: used * 2 })}</span>
        <div class="swatches">${swHtml}</div>
      </div>
      <div class="qty-ctrl">
        <button data-d="-1">-</button>
        <span>${inventory[type] || 0}</span>
        <button data-d="1">+</button>
      </div>
    `;
    row.querySelectorAll("button").forEach(btn => {
      btn.addEventListener("click", () => {
        inventory[type] = Math.max(0, (inventory[type] || 0) + Number(btn.dataset.d));
        rebuildActiveLevel(false);
        saveAppState();
      });
    });
    el.appendChild(row);
  }
  const wheelUsed = countChassisWheels(activeBricks);
  const wheelRow = document.createElement("div");
  wheelRow.className = "inv-row";
  wheelRow.innerHTML = `
    <div style="min-width:0">
      <strong>${t("wheelName")}</strong> <span class="muted">${t("invUsage", { one: wheelUsed, two: wheelUsed * 2 })}</span>
      <div class="swatches"><span class="sw" title="${t("invWheelSwatch")}" style="background:${(COLORS.grey && COLORS.grey.hex) || "#8a8f96"}"></span></div>
    </div>
    <div class="qty-ctrl">
      <button data-d="-1">-</button>
      <span>${inventory.wheel !== undefined ? inventory.wheel : 8}</span>
      <button data-d="1">+</button>
    </div>
  `;
  wheelRow.querySelectorAll("button").forEach(btn => {
    btn.addEventListener("click", () => {
      const baseVal = inventory.wheel !== undefined ? inventory.wheel : 8;
      inventory.wheel = Math.max(0, baseVal + Number(btn.dataset.d));
      rebuildActiveLevel(false);
      saveAppState();
    });
  });
  el.appendChild(wheelRow);
}

function renderLevelStrip() {
  const strip = document.getElementById("levelStrip");
  if (!payload.levels || payload.levels.length <= 1) {
    strip.classList.add("hidden");
    strip.innerHTML = "";
    return;
  }
  strip.classList.remove("hidden");
  strip.innerHTML = "";
  payload.levels.forEach((lv, i) => {
    const btn = document.createElement("button");
    btn.className = "lvl-btn" + (i === activeLevelIdx ? " active" : "");
    btn.innerHTML = `<span class="b">${lv.badge || ("L"+(i+1))}</span><span class="n">${lv.name}</span>`;
    btn.addEventListener("click", () => {
      activeLevelIdx = i;
      checkedPrepKeys = {};
      variantBShifts = {};
      rebuildActiveLevel(true);
      saveAppState();
    });
    strip.appendChild(btn);
  });
}

function renderVariantBar() {
  document.getElementById("btnVarA").classList.toggle("active", activeVariant === "A");
  document.getElementById("btnVarB").classList.toggle("active", activeVariant === "B");
  document.getElementById("btnVarB").classList.toggle("vb", activeVariant === "B");
  document.getElementById("variantHint").textContent = t(activeVariant === "A" ? "variantSubA" : "variantSubB");
}

function renderAllViews() {
  if (!packedResult) return;
  const pill = document.getElementById("physicsPill");
  const invalidCard = document.getElementById("invalidJsonCard");
  const fixPromptBox = document.getElementById("fixPromptBox");
  const fixCopyMsg = document.getElementById("fixCopyMsg");
  const linkError = hasLinkFailure(packedResult);

  if (linkError) {
    setViewportFullscreen(false);
    setSliceFullscreen(false);
    const lv = payload.levels[activeLevelIdx] || payload.levels[0];
    fixPromptBox.value = buildFixPrompt(payload, lv, packedResult);
    invalidCard.classList.add("open");
    pill.className = "status-pill err";
    pill.textContent = t("statusErr");
    setDetailVisibility(false);
    return;
  }

  invalidCard.classList.remove("open");
  fixCopyMsg.textContent = "";
  setDetailVisibility(true);
  resizeCanvas3d();

  const activeBricks = getActiveBricks();
  if (packedResult.overBudget) {
    pill.className = "status-pill err";
    pill.textContent = t("statusOver", { cap: packedResult.maxBricks });
  } else if (packedResult.warnings.length > 0) {
    pill.className = "status-pill warn";
    pill.textContent = t("statusWarn");
  } else {
    pill.className = "status-pill";
    pill.textContent = t("statusSolid");
  }

  const brickLabelText = packedResult.maxBricks > 0
    ? t("vpBrickCap", { n: activeBricks.length, cap: packedResult.maxBricks })
    : t("vpBrickPlain", { n: activeBricks.length });
  document.getElementById("vpStat").textContent = t("vpStat", { v: activeVariant, brick: brickLabelText, layers: packedResult.layers });

  renderVariantBar();
  renderLevelStrip();
  renderPrepChecklist();
  renderStepPanel();
  renderInventory();
  render3D();
}

function rebuildActiveLevel(resetStep, opts) {
  const preserveJsonInput = Boolean(opts && opts.preserveJsonInput);
  const lv = payload.levels[activeLevelIdx] || payload.levels[0];
  document.getElementById("modelTitle").textContent = payload.title || "Brick Builder 3D";
  const subParts = [lv.badge || "", lv.name || "", lv.tagline || payload.subtitle || ""].filter(Boolean);
  document.getElementById("modelSubtitle").textContent = payload.levels.length <= 1
    ? (payload.subtitle || subParts.join(" · "))
    : subParts.join(" · ");

  packedResult = packLevel(lv);
  if (packedResult.signature !== lastPackSignature) {
    checkedPrepKeys = {};
    lastPackSignature = packedResult.signature;
  }
  if (resetStep) { activeStep = 1; showAllMode = true; }
  else { activeStep = Math.max(1, Math.min(activeStep, packedResult.layers)); }

  if (!preserveJsonInput) {
    document.getElementById("jsonInput").value = JSON.stringify(payload, null, 2);
  }
  renderAllViews();
}

function readJsonFileText(file) {
  if (file && typeof file.text === "function") {
    return file.text();
  }
  return new Promise((resolve, reject) => {
    try {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(reader.error || new Error("Không thể đọc file."));
      reader.readAsText(file, "UTF-8");
    } catch (err) {
      reject(err);
    }
  });
}

function syncJsonTextareas(text) {
  const quickTa = document.getElementById("quickJsonInput");
  const fullTa = document.getElementById("jsonInput");
  if (quickTa && quickTa.value !== text) quickTa.value = text;
  if (fullTa && fullTa.value !== text) fullTa.value = text;
}

async function handleJsonFileSelect(fileInput, targetTa, msgEl, closeQuickOnOk) {
  const file = fileInput && fileInput.files && fileInput.files[0];
  if (!file) return;
  try {
    const text = await readJsonFileText(file);
    if (!text || !text.trim()) {
      if (msgEl) msgEl.textContent = t("msgFileEmpty");
      return;
    }
    if (targetTa) targetTa.value = text;
    syncJsonTextareas(text);
    saveDraft(text);
    applyJsonText(text, msgEl, closeQuickOnOk);
  } catch (err) {
    if (msgEl) msgEl.textContent = t("msgFileErr", { err: err && err.message ? err.message : String(err) });
  } finally {
    if (fileInput) fileInput.value = "";
  }
}

function applyJsonText(rawText, msgEl, closeQuickOnOk) {
  const text = typeof rawText === "string" ? rawText : "";
  syncJsonTextareas(text);
  saveDraft(text);
  try {
    const cleaned = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
    if (!cleaned) throw new Error("Empty JSON.");
    const parsed = JSON.parse(cleaned);
    const check = validatePayload(parsed);
    if (!check.ok) throw new Error(check.error);
    payload = parsed;
    if (parsed.defaultInventory) inventory = Object.assign({}, inventory, parsed.defaultInventory);
    activeLevelIdx = 0; activeVariant = "A"; showCombinedAB = false; variantBShifts = {}; checkedPrepKeys = {};
    restoredFrom = "default";
    document.getElementById("fixCopyMsg").textContent = "";
    rebuildActiveLevel(true, { preserveJsonInput: true });
    saveAppState();
    if (msgEl) {
      msgEl.textContent = t(hasLinkFailure(packedResult) ? "msgLoadedLinkFail" : "msgLoadedOk");
    }
    if (closeQuickOnOk) toggleQuickDrawer(false);
    switchTab("prep");
    resetPageZoom();
  } catch (err) {
    if (msgEl) msgEl.textContent = t("msgJsonErr", { err: err.message });
  }
}

function toggleQuickDrawer(forceOpen) {
  const drawer = document.getElementById("quickDrawer");
  const btn = document.getElementById("btnQuickJson");
  const next = typeof forceOpen === "boolean" ? forceOpen : !drawer.classList.contains("open");
  drawer.classList.toggle("open", next);
  btn.classList.toggle("on", next);
  if (next) {
    const ta = document.getElementById("quickJsonInput");
    document.getElementById("quickJsonMsg").textContent = ta.value.trim() ? t("draftKept") : "";
  } else {
    resetPageZoom();
  }
}

function switchTab(name) {
  document.querySelectorAll(".tab-btn").forEach(b => b.classList.toggle("active", b.dataset.tab === name));
  const blocked = Boolean(packedResult && hasLinkFailure(packedResult));
  document.querySelectorAll(".tab-pane").forEach(p => {
    const isTarget = !blocked && p.id === "tab-" + name;
    p.classList.toggle("active", isTarget);
    p.style.display = blocked ? "none" : "";
  });
  if (!blocked && name === "build") drawSlice2D();
}
document.querySelectorAll(".tab-btn").forEach(b => b.addEventListener("click", () => switchTab(b.dataset.tab)));

document.getElementById("btnMax3d").addEventListener("click", () => {
  const card = document.querySelector(".viewport-card");
  setViewportFullscreen(!card.classList.contains("fullscreen"));
});

document.getElementById("btnZoomIn").addEventListener("click", () => {
  setZoom(cam.zoom * 1.2);
});
document.getElementById("btnZoomOut").addEventListener("click", () => {
  setZoom(cam.zoom / 1.2);
});
document.getElementById("zoomLevelBadge").addEventListener("click", () => {
  setZoom(1.0);
});

window.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (sliceView.fullscreen) {
      setSliceFullscreen(false);
      return;
    }
    const card = document.querySelector(".viewport-card");
    if (card && card.classList.contains("fullscreen")) setViewportFullscreen(false);
  }
});

const quickInputEl = document.getElementById("quickJsonInput");
const fullJsonInputEl = document.getElementById("jsonInput");
const quickJsonFileEl = document.getElementById("quickJsonFile");
const fullJsonFileEl = document.getElementById("jsonFile");

quickInputEl.addEventListener("input", () => {
  saveDraft(quickInputEl.value);
});
quickInputEl.addEventListener("paste", () => {
  setTimeout(() => saveDraft(quickInputEl.value), 0);
});
fullJsonInputEl.addEventListener("input", () => {
  saveDraft(fullJsonInputEl.value);
});
fullJsonInputEl.addEventListener("paste", () => {
  setTimeout(() => saveDraft(fullJsonInputEl.value), 0);
});

document.getElementById("btnQuickJson").addEventListener("click", () => toggleQuickDrawer());
document.getElementById("btnCloseQuick").addEventListener("click", () => toggleQuickDrawer(false));
document.getElementById("btnQuickImport").addEventListener("click", () => {
  if (quickJsonFileEl) quickJsonFileEl.click();
});
quickJsonFileEl.addEventListener("change", () => {
  handleJsonFileSelect(quickJsonFileEl, quickInputEl, document.getElementById("quickJsonMsg"), true);
});
document.getElementById("btnQuickCopy").addEventListener("click", () => {
  const msg = document.getElementById("quickJsonMsg");
  if (!quickInputEl.value.trim()) {
    msg.textContent = t("msgEmptyCopy");
    return;
  }
  copyTextSafe(quickInputEl.value, quickInputEl, msg, t("msgCopied"));
});
document.getElementById("btnQuickClear").addEventListener("click", () => {
  quickInputEl.value = "";
  clearDraft();
  quickInputEl.focus();
  document.getElementById("quickJsonMsg").textContent = "";
});
document.getElementById("btnQuickApply").addEventListener("click", () => {
  applyJsonText(quickInputEl.value, document.getElementById("quickJsonMsg"), true);
});
document.getElementById("btnQuickPaste").addEventListener("click", async () => {
  const msg = document.getElementById("quickJsonMsg");
  const ta = document.getElementById("quickJsonInput");
  try {
    if (!navigator.clipboard || !navigator.clipboard.readText) throw new Error("not-supported");
    const txt = await navigator.clipboard.readText();
    if (!txt || !txt.trim()) {
      msg.textContent = t("msgClipEmpty");
      return;
    }
    ta.value = txt;
    saveDraft(txt);
    applyJsonText(txt, msg, true);
  } catch (_) {
    ta.focus();
    msg.textContent = t("msgClipBlocked");
  }
});

document.getElementById("btnCopyFixPrompt").addEventListener("click", () => {
  const ta = document.getElementById("fixPromptBox");
  const msg = document.getElementById("fixCopyMsg");
  copyTextSafe(ta.value, ta, msg, t("msgCopiedFix"));
});
document.getElementById("btnFixPasteNew").addEventListener("click", () => {
  toggleQuickDrawer(true);
});

document.getElementById("btnVarA").addEventListener("click", () => {
  if (activeVariant === "A") return;
  activeVariant = "A";
  renderAllViews();
  saveAppState();
});
document.getElementById("btnVarB").addEventListener("click", () => {
  if (activeVariant === "B") return;
  activeVariant = "B";
  renderAllViews();
  saveAppState();
});
document.getElementById("btnToggleAB").addEventListener("click", () => {
  showCombinedAB = !showCombinedAB;
  renderPrepChecklist();
  saveAppState();
});

document.getElementById("prepByColor").addEventListener("click", () => {
  prepGroupMode = "color";
  document.getElementById("prepByColor").classList.add("active");
  document.getElementById("prepBySize").classList.remove("active");
  renderPrepChecklist();
});
document.getElementById("prepBySize").addEventListener("click", () => {
  prepGroupMode = "size";
  document.getElementById("prepBySize").classList.add("active");
  document.getElementById("prepByColor").classList.remove("active");
  renderPrepChecklist();
});
document.getElementById("btnStartBuild").addEventListener("click", () => {
  showAllMode = false; activeStep = 1; switchTab("build"); renderStepPanel(); render3D(); saveAppState();
});
document.getElementById("btnPrevStep").addEventListener("click", () => {
  showAllMode = false; activeStep = Math.max(1, activeStep - 1); renderStepPanel(); render3D(); saveAppState();
});
document.getElementById("btnNextStep").addEventListener("click", () => {
  showAllMode = false; activeStep = Math.min(packedResult.layers, activeStep + 1); renderStepPanel(); render3D(); saveAppState();
});
document.getElementById("btnFsPrevStep").addEventListener("click", () => {
  showAllMode = false; activeStep = Math.max(1, activeStep - 1); renderStepPanel(); render3D(); saveAppState();
});
document.getElementById("btnFsNextStep").addEventListener("click", () => {
  showAllMode = false; activeStep = Math.min(packedResult.layers, activeStep + 1); renderStepPanel(); render3D(); saveAppState();
});
document.getElementById("btnSliceCrop").addEventListener("click", () => {
  sliceView.crop = !sliceView.crop;
  if (sliceView.fullscreen) resetSlicePanZoom();
  else syncSliceToolbarUI();
  drawSlice2D();
});
document.getElementById("btnSliceRotate").addEventListener("click", () => {
  sliceView.rotated = !sliceView.rotated;
  if (sliceView.fullscreen) resetSlicePanZoom();
  else syncSliceToolbarUI();
  drawSlice2D();
});
document.getElementById("btnMax2d").addEventListener("click", () => {
  setSliceFullscreen(!sliceView.fullscreen);
});
document.getElementById("btnSliceZoomIn").addEventListener("click", () => {
  setSliceZoom(sliceView.zoom * 1.25);
});
document.getElementById("btnSliceZoomOut").addEventListener("click", () => {
  setSliceZoom(sliceView.zoom / 1.25);
});
document.getElementById("btnSliceZoomFit").addEventListener("click", () => {
  resetSlicePanZoom();
});
document.getElementById("stepSlider").addEventListener("input", (e) => {
  showAllMode = false; activeStep = Number(e.target.value); renderStepPanel(); render3D(); scheduleSaveState();
});
document.getElementById("btnShowAll").addEventListener("click", () => {
  showAllMode = !showAllMode; renderStepPanel(); render3D();
});
document.getElementById("btnAutoSpin").addEventListener("click", (e) => {
  cam.autoSpin = !cam.autoSpin; e.target.classList.toggle("on", cam.autoSpin);
});
document.getElementById("btnExplode").addEventListener("click", (e) => {
  cam.explode = !cam.explode; e.target.classList.toggle("on", cam.explode); render3D();
});
document.getElementById("btnColorMode").addEventListener("click", (e) => {
  cam.realColors = !cam.realColors;
  e.target.textContent = t(cam.realColors ? "btnColorReal" : "btnColorSize");
  e.target.classList.toggle("on", !cam.realColors);
  render3D(); renderStepPanel();
});
document.querySelectorAll("[data-view]").forEach(btn => {
  btn.addEventListener("click", () => {
    cam.autoSpin = false; document.getElementById("btnAutoSpin").classList.remove("on");
    if (btn.dataset.view === "iso") { cam.yaw = 0.72; cam.pitch = 0.56; cam.zoom = 1.0; }
    if (btn.dataset.view === "front") { cam.yaw = 0; cam.pitch = 0.12; cam.zoom = 1.05; }
    if (btn.dataset.view === "top") { cam.yaw = 0; cam.pitch = Math.PI / 2; cam.zoom = 1.0; }
    if (btn.dataset.view === "bottom") { cam.yaw = 0; cam.pitch = -Math.PI / 2; cam.zoom = 1.0; }
    renderZoomBadge();
    render3D();
  });
});
document.getElementById("btnResetInv").addEventListener("click", () => {
  inventory = Object.assign({ "2x6": 14, "2x4": 20, "2x2": 24, "1x2": 24, "chassis-2x6": 2, "wheel": 8 }, payload.defaultInventory || {});
  rebuildActiveLevel(false);
  saveAppState();
});
document.getElementById("btnImportJson").addEventListener("click", () => {
  if (fullJsonFileEl) fullJsonFileEl.click();
});
fullJsonFileEl.addEventListener("change", () => {
  handleJsonFileSelect(fullJsonFileEl, fullJsonInputEl, document.getElementById("jsonMsg"), false);
});
document.getElementById("btnLoadJson").addEventListener("click", () => {
  applyJsonText(fullJsonInputEl.value, document.getElementById("jsonMsg"), false);
});
document.getElementById("btnCopyJson").addEventListener("click", () => {
  const msg = document.getElementById("jsonMsg");
  if (!fullJsonInputEl.value.trim()) {
    msg.textContent = t("msgEmptyCopy");
    return;
  }
  copyTextSafe(fullJsonInputEl.value, fullJsonInputEl, msg, t("msgCopied"));
});
document.getElementById("btnResetDefaultModel").addEventListener("click", () => {
  clearSavedState();
});

const pointers = new Map();
let lastPinchDist = 0, lastTap = 0;
canvas3d.addEventListener("pointerdown", (e) => {
  try { canvas3d.setPointerCapture(e.pointerId); } catch (_) {}
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  cam.vx = 0; cam.vy = 0;
  if (pointers.size === 1) {
    const now = Date.now();
    if (now - lastTap < 280) { cam.yaw = 0.72; cam.pitch = 0.56; cam.zoom = 1.0; renderZoomBadge(); render3D(); }
    lastTap = now;
  }
  if (pointers.size === 2) {
    const [a,b] = [...pointers.values()];
    lastPinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    lastTap = 0;
  }
});
canvas3d.addEventListener("pointermove", (e) => {
  if (!pointers.has(e.pointerId)) return;
  const prev = pointers.get(e.pointerId);
  const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) {
    cam.yaw += dx * 0.011;
    cam.pitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, cam.pitch + dy * 0.009));
    cam.vx = dx * 0.009; cam.vy = dy * 0.007;
    render3D();
  } else if (pointers.size === 2) {
    const [a,b] = [...pointers.values()];
    const dist = Math.hypot(a.x - b.x, a.y - b.y);
    if (lastPinchDist > 0 && dist > 0) {
      setZoom(cam.zoom * (dist / lastPinchDist));
    }
    lastPinchDist = dist;
  }
});
canvas3d.addEventListener("touchstart", (e) => {
  if (e.touches.length >= 2) e.preventDefault();
}, { passive: false });
canvas3d.addEventListener("touchmove", (e) => {
  if (e.touches.length >= 2) e.preventDefault();
}, { passive: false });
const endPtr = (e) => { pointers.delete(e.pointerId); if (pointers.size < 2) lastPinchDist = 0; };
canvas3d.addEventListener("pointerup", endPtr);
canvas3d.addEventListener("pointercancel", endPtr);
canvas3d.addEventListener("wheel", (e) => {
  e.preventDefault();
  setZoom(cam.zoom * (e.deltaY > 0 ? 0.90 : 1.11));
}, { passive: false });

function animate() {
  let dirty = false;
  if (cam.autoSpin && pointers.size === 0) { cam.yaw += 0.012; dirty = true; }
  else if (pointers.size === 0 && (Math.abs(cam.vx) > 0.0006 || Math.abs(cam.vy) > 0.0006)) {
    cam.yaw += cam.vx;
    cam.pitch = Math.max(MIN_PITCH, Math.min(MAX_PITCH, cam.pitch + cam.vy));
    cam.vx *= 0.9; cam.vy *= 0.9; dirty = true;
  }
  if (dirty && !(packedResult && hasLinkFailure(packedResult))) render3D();
  requestAnimationFrame(animate);
}

window.addEventListener("resize", () => {
  if (packedResult && hasLinkFailure(packedResult)) return;
  resizeCanvas3d();
  render3D();
  if (sliceView.fullscreen || document.getElementById("tab-build").classList.contains("active")) {
    drawSlice2D();
  }
});

// Interactive 2D slice gestures (double-tap fullscreen + fullscreen pinch-zoom/pan)
const sliceScrollEl = document.getElementById("sliceScroll");
const sliceCanvasEl = document.getElementById("sliceCanvas");
const slicePtrs = new Map();
let sliceLastPinch = 0;
let sliceLastTap = 0;
if (sliceScrollEl && sliceCanvasEl) {
  sliceScrollEl.addEventListener("pointerdown", (e) => {
    if (!sliceView.fullscreen) {
      if (e.target === sliceCanvasEl && e.pointerType !== "mouse") {
        const now = Date.now();
        if (now - sliceLastTap < 280) {
          sliceLastTap = 0;
          setSliceFullscreen(true);
          return;
        }
        sliceLastTap = now;
      }
      return;
    }
    try { sliceScrollEl.setPointerCapture(e.pointerId); } catch (_) {}
    slicePtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (slicePtrs.size === 1) {
      const now = Date.now();
      if (now - sliceLastTap < 280) {
        sliceLastTap = 0;
        resetSlicePanZoom();
        return;
      }
      sliceLastTap = now;
    } else if (slicePtrs.size === 2) {
      const [a, b] = [...slicePtrs.values()];
      sliceLastPinch = Math.hypot(a.x - b.x, a.y - b.y);
      sliceLastTap = 0;
    }
  });
  sliceScrollEl.addEventListener("pointermove", (e) => {
    if (!sliceView.fullscreen || !slicePtrs.has(e.pointerId)) return;
    const prev = slicePtrs.get(e.pointerId);
    const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
    slicePtrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (slicePtrs.size === 1) {
      sliceView.panX += dx;
      sliceView.panY += dy;
      applySliceTransform();
    } else if (slicePtrs.size === 2) {
      const [a, b] = [...slicePtrs.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (sliceLastPinch > 0 && dist > 0) {
        setSliceZoom(sliceView.zoom * (dist / sliceLastPinch));
      }
      sliceLastPinch = dist;
    }
  });
  const endSlicePtr = (e) => {
    slicePtrs.delete(e.pointerId);
    if (slicePtrs.size < 2) sliceLastPinch = 0;
  };
  sliceScrollEl.addEventListener("pointerup", endSlicePtr);
  sliceScrollEl.addEventListener("pointercancel", endSlicePtr);
  sliceScrollEl.addEventListener("touchstart", (e) => {
    if (sliceView.fullscreen && e.touches.length >= 2) e.preventDefault();
  }, { passive: false });
  sliceScrollEl.addEventListener("touchmove", (e) => {
    if (sliceView.fullscreen) e.preventDefault();
  }, { passive: false });
  sliceScrollEl.addEventListener("wheel", (e) => {
    if (!sliceView.fullscreen) return;
    e.preventDefault();
    setSliceZoom(sliceView.zoom * (e.deltaY > 0 ? 0.90 : 1.11));
  }, { passive: false });
  sliceCanvasEl.addEventListener("dblclick", () => {
    if (!sliceView.fullscreen) setSliceFullscreen(true);
    else resetSlicePanZoom();
  });
}
const shouldResetStep = restoreInitialState();
resizeCanvas3d();
rebuildActiveLevel(shouldResetStep);
if (restoredFrom === "hash" && shouldResetStep) {
  saveAppState();
} else if (restoredFrom === "localStorage" || restoredFrom === "window.name") {
  syncUrlHashPayload();
} else if (localStorageAvailable) {
  clearUrlHashPayload();
}
function renderVersionBadge() {
  const data = (typeof window !== "undefined" && window.BRICK_CATALOG_DATA) || {};
  const ver = data.appVersion || data.version || "1.8.4";
  const date = data.updateDate || "";
  const hash = data.buildHash || "";
  const shortText = hash ? `v${ver} · ${hash}` : `v${ver}`;
  const fullTitle = typeof t === "function"
    ? t("verTitle", { ver, date: date ? " · " + date : "", hash: hash ? " · build " + hash : "" })
    : `Phiên bản ${ver}${date ? " · " + date : ""}${hash ? " · build " + hash : ""}`;
  const badge = document.getElementById("appVersionBadge");
  if (badge) {
    badge.textContent = shortText;
    badge.title = fullTitle;
  }
  const footer = document.getElementById("appVersionFooter");
  if (footer) {
    footer.textContent = fullTitle;
  }
}

const langBtnEl = document.getElementById("btnLangToggle");
if (langBtnEl) {
  langBtnEl.addEventListener("click", () => {
    setLang(getLang() === "vi" ? "en" : "vi");
  });
}

applyStaticTranslations();
renderVersionBadge();
renderZoomBadge();
renderStorageStatus();
requestAnimationFrame(animate);
