// Lightweight offline i18n (VI / EN) with inline SVG flag icons (zero CDN)

const LANG_KEY = "brick_builder_3d_lang_v1";

const FLAG_SVG = {
  vi: `<svg class="lang-flag" width="18" height="12" viewBox="0 0 18 12" aria-hidden="true"><rect width="18" height="12" rx="1.5" fill="#da251d"/><polygon points="9,2.1 9.9,4.9 12.8,4.9 10.4,6.6 11.3,9.4 9,7.7 6.7,9.4 7.6,6.6 5.2,4.9 8.1,4.9" fill="#ffff00"/></svg>`,
  en: `<svg class="lang-flag" width="18" height="12" viewBox="0 0 18 12" aria-hidden="true"><rect width="18" height="12" rx="1.5" fill="#012169"/><path d="M0,0 L18,12 M18,0 L0,12" stroke="#ffffff" stroke-width="2.4"/><path d="M0,0 L18,12 M18,0 L0,12" stroke="#c8102e" stroke-width="1.2"/><path d="M9,0 V12 M0,6 H18" stroke="#ffffff" stroke-width="3.6"/><path d="M9,0 V12 M0,6 H18" stroke="#c8102e" stroke-width="2.1"/></svg>`
};

const COLOR_LABELS_EN = {
  magenta: "Magenta",
  teal: "Teal",
  cream: "Cream",
  sky: "Sky Blue",
  coral: "Coral",
  lime: "Lime",
  navy: "Navy",
  grey: "Grey"
};

const BRICK_LABELS_EN = {
  "2x6": "Brick 2x6",
  "2x4": "Brick 2x4",
  "2x2": "Brick 2x2",
  "1x2": "Brick 1x2",
  "chassis-2x6": "Chassis 2x6"
};

const UI_I18N = {
  vi: {
    btnQuickJson: "Nạp JSON",
    btnQuickJsonTitle: "Dán JSON mô hình mới để xem ngay",
    statusSolid: "Vững chắc ✓",
    statusWarn: "Lưu ý nhẹ",
    statusErr: "Chưa thực hiện được",
    statusOver: "Vượt {cap} gạch",
    quickTitle: "Dán JSON mô hình mới",
    quickSub: "Copy khung JSON từ cuộc trò chuyện rồi dán vào ô dưới",
    quickClose: "Đóng",
    quickPlaceholder: "Dán đoạn JSON bắt đầu bằng { \"title\": ... } vào đây...",
    btnImport: "Import .json",
    btnPaste: "Dán từ Clipboard",
    btnApply: "Nạp mô hình",
    btnCopyJson: "Copy JSON",
    btnClear: "Xóa",
    errTitle: "JSON này chưa thực hiện được",
    errDesc: "Phát hiện block không có liên kết với khối chính. Hãy copy nội dung chỉnh sửa bên dưới dán vào cuộc trò chuyện trước đó để tạo lại JSON mới.",
    btnCopyFix: "Copy yêu cầu sửa",
    btnFixPaste: "Dán JSON mới",
    vpHint: "Kéo xoay 360° · Chụm zoom",
    btnMaxEnter: "⛶ Phóng to",
    btnMaxExit: "✕ Thu nhỏ",
    btnMaxEnterAria: "Phóng to khung 3D",
    btnMaxExitAria: "Thu nhỏ khung 3D",
    btnMaxTitle: "Phóng to / Thu nhỏ toàn màn hình",
    zoomInAria: "Phóng to mô hình",
    zoomOutAria: "Thu nhỏ mô hình",
    zoomBadgeTitle: "Bấm để đặt lại 100%",
    btnAutoSpin: "Tự xoay",
    btnExplode: "Tách tầng",
    btnColorReal: "Màu thật",
    btnColorSize: "Mã cỡ gạch",
    viewIso: "Iso",
    viewFront: "Trước",
    viewTop: "Trên",
    viewBottom: "Dưới",
    variantLabel: "Phiên bản màu (xếp 2 con giống nhau)",
    variantSubA: "Đang xem Bản A · Màu gốc",
    variantSubB: "Đang xem Bản B · Phối màu khác (cùng hình, cùng số gạch từng cỡ)",
    btnVarA: "Bản A",
    btnVarB: "Bản B",
    tabPrep: "1. Chuẩn bị",
    tabBuild: "2. Lắp ghép",
    tabInv: "3. Kho & JSON",
    prepSub: "Chạm vào từng thẻ để đánh dấu đã nhặt",
    prepByColor: "Theo màu",
    prepBySize: "Theo cỡ",
    btnToggleAB: "Gộp A+B",
    btnToggleABTitle: "Cộng gộp số gạch của cả Bản A và Bản B",
    prepHeader: "Chuẩn bị {tag}: {count} viên{wheel}{cap} ({done}/{groups} nhóm)",
    prepTagAB: "Cả 2 bản (A + B)",
    prepTagSingle: "Bản {v}",
    prepWheelHdr: " + {n} bánh xe",
    prepCapSuffix: " / tối đa {cap}",
    btnStartBuild: "Bắt đầu lắp Bản {v} (Tầng 1) →",
    auditTitle: "Đối soát Chuẩn bị ↔ Lắp ghép (Bản {v}):",
    auditBody: "{prep} viên chuẩn bị = {step} viên trong {layers} tầng · <strong>{floating} viên lơ lửng</strong> · <strong>{overlap} trùng ô</strong> · <strong>{detached} viên rời thân</strong>{mark}",
    auditSizeLabel: "Tổng theo cỡ{ab}:",
    auditSizeAB: " (gộp A+B)",
    auditWheelLabel: "Bánh xe rời:",
    auditInterlockLabel: "Khóa mạch:",
    auditInterlockVal: "{locked}/{total} chuyển tầng khóa mạch · {cross} tầng đảo hướng · {bridged} viên bắc cầu",
    auditInterlockSame: " · {same} viên trùng khuôn tầng dưới",
    auditSingleLayer: "Mô hình 1 tầng (chưa có chuyển tầng)",
    swapHeader: "Bảng đổi màu Bản B (cùng hình dáng & tọa độ, chạm chip có ↻ để đổi màu khác):",
    wheelName: "Bánh xe",
    wheelSub: "Xám (rời theo trục)",
    anyColor: "Màu tùy ý",
    stepTitleAll: "Toàn bộ Bản {v} ({count} viên · {layers} tầng)",
    stepTitleLayer: "Bản {v} · Tầng {cur} / {layers}",
    stepDescAll: "Đang hiện cả mô hình 3D. Danh sách bên dưới là Tầng {cur} ({layerCount} viên · lũy kế {cum}/{total}).",
    stepDescLayer: "Tầng này: {layerCount} viên · Lũy kế đã lắp: {cum}/{total} viên",
    btnShowAll: "Xem đủ mô hình",
    btnPrevStep: "← Trước",
    btnNextStep: "Sau →",
    legSolid: "Tầng hiện tại",
    legDash: "Tầng dưới liền kề (z - 1)",
    legDeep: "Các tầng sâu hơn (< z - 1)",
    legErr: "Rời khỏi thân",
    sliceCropOn: "Phóng tầng này",
    sliceCropOff: "Cả mô hình",
    sliceRotate: "↻ Xoay 90°",
    sliceFit: "Vừa khung",
    sliceZoomInAria: "Phóng to mặt cắt 2D",
    sliceZoomOutAria: "Thu nhỏ mặt cắt 2D",
    sliceMaxEnterAria: "Mở toàn màn hình mặt cắt 2D",
    sliceMaxExitAria: "Đóng toàn màn hình mặt cắt 2D",
    sliceMaxEnterTitle: "Mở toàn màn hình 2D",
    sliceMaxExitTitle: "Thu nhỏ mặt cắt 2D (Esc)",
    sliceFsLabel: "Tầng {cur} / {layers}",
    colorModeWarn: "Đang bật chế độ Mã cỡ gạch: màu trên hình 3D/2D chỉ phân biệt cỡ gạch. Hãy nhặt gạch theo đúng TÊN MÀU THẬT ghi ở từng dòng bên dưới.",
    badgeDetached: "rời khỏi thân",
    badgeBridge: "khóa {n} viên dưới",
    badgeCross: "đảo hướng",
    orientSquare: "vuông",
    orientH: "ngang",
    orientV: "dọc",
    wheelNoteBoth: " · gắn cả 2 bên (4 bánh)",
    wheelNoteLeft: " · gắn trái (2 bánh)",
    wheelNoteRight: " · gắn phải (2 bánh)",
    wheelNoteNone: " · tháo hết bánh (chỉ trục)",
    invTitle: "Kho gạch & Bảng màu thực tế",
    btnResetInv: "Mặc định",
    invUsage: "(1 bản dùng {one} · 2 bản {two})",
    invWheelSwatch: "Xám (bánh xe rời)",
    jsonCardTitle: "Nạp dữ liệu JSON mô hình mới",
    jsonCardSub: "Hỗ trợ #payload= dự phòng khi bộ nhớ bị chặn",
    btnLoadJson: "Nạp JSON",
    btnResetDefault: "Về mô hình mẫu",
    vpStat: "Bản {v} · {brick} · {layers} tầng",
    vpBrickCap: "{n}/{cap} gạch",
    vpBrickPlain: "{n} gạch",
    verTitle: "Phiên bản {ver}{date}{hash}",
    storageOk: "Bộ nhớ tự động: localStorage đang bật (tự giữ JSON cuối cùng & bản nháp).{src}",
    storageQuota: "Bộ nhớ tự động: localStorage đang bật nhưng đã vượt hạn mức lưu trữ — thử fallback window.name / URL #payload=.{src}",
    storageBlockedWin: "Bộ nhớ tự động: localStorage bị trình duyệt/sandbox chặn — đang lưu tạm qua window.name (< 250KB) & URL #payload= (< 16KB).{src}",
    storageBlockedOther: "Bộ nhớ tự động: localStorage bị trình duyệt/sandbox chặn — chỉ giữ tạm qua window.name (< 250KB) / URL #payload= (< 16KB) khi còn hạn mức.{src}",
    storageRestored: " · Đã khôi phục từ {src}.",
    storageCleared: "Đã xóa dữ liệu đã lưu và quay về mô hình mẫu.",
    draftKept: "Đang giữ bản nháp lần trước — bấm Nạp mô hình hoặc Xóa.",
    msgEmptyCopy: "Ô JSON đang trống — chưa có nội dung để copy.",
    msgCopied: "Đã copy JSON vào bộ nhớ tạm.",
    msgCopiedGeneric: "Đã copy vào bộ nhớ tạm.",
    msgCopiedFix: "Đã copy yêu cầu sửa — hãy dán vào cuộc trò chuyện trước đó để tạo lại JSON.",
    msgCopyBlocked: "Trình duyệt chặn copy tự động — hãy nhấn giữ vào ô văn bản phía trên để chọn tất cả và bấm Sao chép.",
    msgClipEmpty: "Clipboard đang trống. Hãy Copy khung JSON trước rồi bấm lại.",
    msgClipBlocked: "Trình duyệt chặn đọc Clipboard tự động — hãy nhấn giữ (hoặc Ctrl+V) để dán vào ô trên rồi bấm Nạp mô hình.",
    msgFileEmpty: "File JSON đang rỗng — mô hình hiện tại vẫn được giữ nguyên.",
    msgFileErr: "Không đọc được file JSON: {err}",
    msgJsonErr: "Lỗi JSON: {err}",
    msgLoadedOk: "Đã nạp mô hình thành công!",
    msgLoadedLinkFail: "JSON có block không có liên kết — xem yêu cầu sửa bên dưới.",
    langSwitchTitle: "Switch to English",
    langSwitchCode: "EN"
  },
  en: {
    btnQuickJson: "Load JSON",
    btnQuickJsonTitle: "Paste new model JSON to preview immediately",
    statusSolid: "Solid ✓",
    statusWarn: "Minor notes",
    statusErr: "Cannot build yet",
    statusOver: "Over {cap} bricks",
    quickTitle: "Paste new model JSON",
    quickSub: "Copy the JSON block from chat and paste it below",
    quickClose: "Close",
    quickPlaceholder: "Paste JSON starting with { \"title\": ... } here...",
    btnImport: "Import .json",
    btnPaste: "Paste Clipboard",
    btnApply: "Load Model",
    btnCopyJson: "Copy JSON",
    btnClear: "Clear",
    errTitle: "This JSON cannot be built yet",
    errDesc: "Some blocks are disconnected or violate structural rules. Copy the repair prompt below and paste it into your previous chat to regenerate the JSON.",
    btnCopyFix: "Copy repair prompt",
    btnFixPaste: "Paste new JSON",
    vpHint: "Drag 360° · Pinch zoom",
    btnMaxEnter: "⛶ Expand",
    btnMaxExit: "✕ Shrink",
    btnMaxEnterAria: "Expand 3D viewport",
    btnMaxExitAria: "Shrink 3D viewport",
    btnMaxTitle: "Toggle fullscreen 3D viewport",
    zoomInAria: "Zoom in",
    zoomOutAria: "Zoom out",
    zoomBadgeTitle: "Click to reset to 100%",
    btnAutoSpin: "Auto-spin",
    btnExplode: "Explode",
    btnColorReal: "Real colors",
    btnColorSize: "Size codes",
    viewIso: "Iso",
    viewFront: "Front",
    viewTop: "Top",
    viewBottom: "Bottom",
    variantLabel: "Colorways (build 2 identical shapes)",
    variantSubA: "Viewing Variant A · Original colors",
    variantSubB: "Viewing Variant B · Swapped colors (same shape & counts)",
    btnVarA: "Var A",
    btnVarB: "Var B",
    tabPrep: "1. Prep",
    tabBuild: "2. Build",
    tabInv: "3. Stock & JSON",
    prepSub: "Tap each card to check off picked pieces",
    prepByColor: "By color",
    prepBySize: "By size",
    btnToggleAB: "Merge A+B",
    btnToggleABTitle: "Sum brick counts for both Variant A and B",
    prepHeader: "Prep {tag}: {count} pcs{wheel}{cap} ({done}/{groups} groups)",
    prepTagAB: "Both (A + B)",
    prepTagSingle: "Var {v}",
    prepWheelHdr: " + {n} wheels",
    prepCapSuffix: " / max {cap}",
    btnStartBuild: "Start building Var {v} (Layer 1) →",
    auditTitle: "Prep ↔ Build Check (Var {v}):",
    auditBody: "{prep} prepped = {step} across {layers} layers · <strong>{floating} floating</strong> · <strong>{overlap} overlaps</strong> · <strong>{detached} detached</strong>{mark}",
    auditSizeLabel: "Totals by size{ab}:",
    auditSizeAB: " (A+B)",
    auditWheelLabel: "Separate wheels:",
    auditInterlockLabel: "Interlock:",
    auditInterlockVal: "{locked}/{total} locked transitions · {cross} cross-layers · {bridged} bridging bricks",
    auditInterlockSame: " · {same} same-footprint bricks",
    auditSingleLayer: "Single-layer model (no transitions yet)",
    swapHeader: "Variant B color swap (same geometry & positions; tap chips with ↻ to cycle):",
    wheelName: "Wheel",
    wheelSub: "Grey (detachable axle)",
    anyColor: "Any color",
    stepTitleAll: "Full Var {v} ({count} pcs · {layers} layers)",
    stepTitleLayer: "Var {v} · Layer {cur} / {layers}",
    stepDescAll: "Showing full 3D model. List below is Layer {cur} ({layerCount} pcs · cumulative {cum}/{total}).",
    stepDescLayer: "This layer: {layerCount} pcs · Cumulative placed: {cum}/{total} pcs",
    btnShowAll: "Show full model",
    btnPrevStep: "← Prev",
    btnNextStep: "Next →",
    legSolid: "Current layer",
    legDash: "Layer below (z - 1)",
    legDeep: "Deeper layers (< z - 1)",
    legErr: "Detached",
    sliceCropOn: "Focus layer",
    sliceCropOff: "Full model",
    sliceRotate: "↻ Rotate 90°",
    sliceFit: "Fit",
    sliceZoomInAria: "Zoom in 2D slice",
    sliceZoomOutAria: "Zoom out 2D slice",
    sliceMaxEnterAria: "Open fullscreen 2D slice",
    sliceMaxExitAria: "Close fullscreen 2D slice",
    sliceMaxEnterTitle: "Open fullscreen 2D",
    sliceMaxExitTitle: "Exit fullscreen 2D (Esc)",
    sliceFsLabel: "Layer {cur} / {layers}",
    colorModeWarn: "Size-code mode is on: 3D/2D colors only distinguish brick sizes. Pick real bricks by the TRUE COLOR NAME on each row below.",
    badgeDetached: "detached",
    badgeBridge: "locks {n} below",
    badgeCross: "cross-layer",
    orientSquare: "square",
    orientH: "horiz",
    orientV: "vert",
    wheelNoteBoth: " · both sides (4 wheels)",
    wheelNoteLeft: " · left only (2 wheels)",
    wheelNoteRight: " · right only (2 wheels)",
    wheelNoteNone: " · wheels off (axles only)",
    invTitle: "Brick Stock & Real Colors",
    btnResetInv: "Defaults",
    invUsage: "(1× uses {one} · 2× uses {two})",
    invWheelSwatch: "Grey (separate wheels)",
    jsonCardTitle: "Load New Model JSON",
    jsonCardSub: "Supports #payload= fallback when storage is blocked",
    btnLoadJson: "Load JSON",
    btnResetDefault: "Reset Default",
    vpStat: "Var {v} · {brick} · {layers} layers",
    vpBrickCap: "{n}/{cap} pcs",
    vpBrickPlain: "{n} pcs",
    verTitle: "Version {ver}{date}{hash}",
    storageOk: "Auto-save: localStorage enabled (keeps last JSON & draft).{src}",
    storageQuota: "Auto-save: localStorage enabled but quota exceeded — trying window.name / #payload= fallback.{src}",
    storageBlockedWin: "Auto-save: localStorage blocked — saving temporarily via window.name (< 250KB) & #payload= (< 16KB).{src}",
    storageBlockedOther: "Auto-save: localStorage blocked — limited to window.name (< 250KB) / #payload= (< 16KB).{src}",
    storageRestored: " · Restored from {src}.",
    storageCleared: "Cleared saved data and restored the default model.",
    draftKept: "Keeping previous draft — click Load Model or Clear.",
    msgEmptyCopy: "JSON box is empty — nothing to copy.",
    msgCopied: "Copied JSON to clipboard.",
    msgCopiedGeneric: "Copied to clipboard.",
    msgCopiedFix: "Copied repair prompt — paste it into your previous chat to regenerate the JSON.",
    msgCopyBlocked: "Browser blocked auto-copy — select the text box above and copy manually.",
    msgClipEmpty: "Clipboard is empty. Copy a JSON block first and try again.",
    msgClipBlocked: "Browser blocked clipboard read — paste (Ctrl+V / long press) into the box above and click Load Model.",
    msgFileEmpty: "JSON file is empty — current model kept unchanged.",
    msgFileErr: "Failed to read JSON file: {err}",
    msgJsonErr: "JSON error: {err}",
    msgLoadedOk: "Model loaded successfully!",
    msgLoadedLinkFail: "JSON has disconnected or invalid blocks — see repair prompt below.",
    langSwitchTitle: "Chuyển sang Tiếng Việt",
    langSwitchCode: "VI"
  }
};

function getInitialLang() {
  try {
    const saved = window.localStorage.getItem(LANG_KEY);
    if (saved === "vi" || saved === "en") return saved;
  } catch (_) {}
  return "vi";
}

let currentLang = getInitialLang();

function getLang() {
  return currentLang;
}

function t(key, vars) {
  const dict = UI_I18N[currentLang] || UI_I18N.vi;
  let str = dict[key] !== undefined ? dict[key] : (UI_I18N.vi[key] !== undefined ? UI_I18N.vi[key] : key);
  if (vars && typeof vars === "object") {
    for (const [k, v] of Object.entries(vars)) {
      str = str.split(`{${k}}`).join(String(v));
    }
  }
  return str;
}

function colorLabel(colorKey) {
  if (!colorKey) return t("anyColor");
  if (currentLang === "en" && COLOR_LABELS_EN[colorKey]) return COLOR_LABELS_EN[colorKey];
  return (COLORS[colorKey] && COLORS[colorKey].name) || colorKey;
}

function brickLabel(type) {
  if (currentLang === "en" && BRICK_LABELS_EN[type]) return BRICK_LABELS_EN[type];
  return (CATALOG[type] && CATALOG[type].label) || type;
}

function renderLangToggle() {
  const btn = document.getElementById("btnLangToggle");
  if (!btn) return;
  const targetLang = currentLang === "vi" ? "en" : "vi";
  btn.innerHTML = `${FLAG_SVG[targetLang]}<span>${t("langSwitchCode")}</span>`;
  btn.title = t("langSwitchTitle");
  btn.setAttribute("aria-label", t("langSwitchTitle"));
}

function applyStaticTranslations() {
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.lang = currentLang;
  }
  const setText = (id, key) => {
    const el = document.getElementById(id);
    if (el) el.textContent = t(key);
  };
  const setAttr = (id, attr, key) => {
    const el = document.getElementById(id);
    if (el) el.setAttribute(attr, t(key));
  };
  const setSelText = (sel, key) => {
    const el = document.querySelector(sel);
    if (el) el.textContent = t(key);
  };

  setText("btnQuickJson", "btnQuickJson");
  setAttr("btnQuickJson", "title", "btnQuickJsonTitle");
  setText("quickDrawerTitle", "quickTitle");
  setText("quickDrawerSub", "quickSub");
  setText("btnCloseQuick", "quickClose");
  setAttr("quickJsonInput", "placeholder", "quickPlaceholder");
  setText("btnQuickImport", "btnImport");
  setText("btnQuickPaste", "btnPaste");
  setText("btnQuickApply", "btnApply");
  setText("btnQuickCopy", "btnCopyJson");
  setText("btnQuickClear", "btnClear");

  setText("invalidCardTitle", "errTitle");
  setText("invalidCardDesc", "errDesc");
  setText("btnCopyFixPrompt", "btnCopyFix");
  setText("btnFixPasteNew", "btnFixPaste");

  setText("vpHintChip", "vpHint");
  setAttr("btnMax3d", "title", "btnMaxTitle");
  setAttr("btnZoomIn", "aria-label", "zoomInAria");
  setAttr("btnZoomOut", "aria-label", "zoomOutAria");
  setAttr("zoomLevelBadge", "title", "zoomBadgeTitle");
  setText("btnAutoSpin", "btnAutoSpin");
  setText("btnExplode", "btnExplode");
  setText("btnAutoSpin", "btnAutoSpin");

  const card = document.querySelector(".viewport-card");
  const isFs = Boolean(card && card.classList.contains("fullscreen"));
  const btnMax = document.getElementById("btnMax3d");
  if (btnMax) {
    btnMax.textContent = t(isFs ? "btnMaxExit" : "btnMaxEnter");
    btnMax.setAttribute("aria-label", t(isFs ? "btnMaxExitAria" : "btnMaxEnterAria"));
  }
  const btnColor = document.getElementById("btnColorMode");
  if (btnColor && typeof cam !== "undefined") {
    btnColor.textContent = t(cam.realColors ? "btnColorReal" : "btnColorSize");
  }

  setSelText('[data-view="iso"]', "viewIso");
  setSelText('[data-view="front"]', "viewFront");
  setSelText('[data-view="top"]', "viewTop");
  setSelText('[data-view="bottom"]', "viewBottom");

  setSelText(".variant-label", "variantLabel");
  setText("btnVarA", "btnVarA");
  setText("btnVarB", "btnVarB");

  setSelText('.tab-btn[data-tab="prep"]', "tabPrep");
  setSelText('.tab-btn[data-tab="build"]', "tabBuild");
  setSelText('.tab-btn[data-tab="inv"]', "tabInv");

  setText("prepSub", "prepSub");
  setText("prepByColor", "prepByColor");
  setText("prepBySize", "prepBySize");
  setText("btnToggleAB", "btnToggleAB");
  setAttr("btnToggleAB", "title", "btnToggleABTitle");

  setText("btnShowAll", "btnShowAll");
  setText("btnPrevStep", "btnPrevStep");
  setText("btnNextStep", "btnNextStep");
  setText("legSolidText", "legSolid");
  setText("legDashText", "legDash");
  setText("legDeepText", "legDeep");
  setText("legErrText", "legErr");
  setText("btnSliceRotate", "sliceRotate");
  setText("btnSliceZoomFit", "sliceFit");
  setAttr("btnSliceZoomIn", "aria-label", "sliceZoomInAria");
  setAttr("btnSliceZoomOut", "aria-label", "sliceZoomOutAria");
  setText("btnFsPrevStep", "btnPrevStep");
  setText("btnFsNextStep", "btnNextStep");
  if (typeof syncSliceToolbarUI === "function") syncSliceToolbarUI();

  setText("invCardTitle", "invTitle");
  setText("btnResetInv", "btnResetInv");
  setText("jsonCardTitle", "jsonCardTitle");
  setText("jsonCardSub", "jsonCardSub");
  setText("btnImportJson", "btnImport");
  setText("btnLoadJson", "btnLoadJson");
  setText("btnCopyJson", "btnCopyJson");
  setText("btnResetDefaultModel", "btnResetDefault");

  renderLangToggle();
}

function setLang(next) {
  currentLang = next === "en" ? "en" : "vi";
  try {
    window.localStorage.setItem(LANG_KEY, currentLang);
  } catch (_) {}
  applyStaticTranslations();
  if (typeof renderVersionBadge === "function") renderVersionBadge();
  if (typeof renderStorageStatus === "function") renderStorageStatus();
  if (typeof renderAllViews === "function" && typeof packedResult !== "undefined" && packedResult) {
    renderAllViews();
  }
}
