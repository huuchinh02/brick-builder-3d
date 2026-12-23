// Storage layer: localStorage + window.name fallback + URL #payload=

const STATE_KEY = "brick_builder_3d_state_v1";
const DRAFT_KEY = "brick_builder_3d_draft_v1";
const WIN_NAME_PREFIX = "BRICK_BUILDER_3D_STATE:";
const WIN_NAME_MAX_BYTES = 250 * 1024;
const HASH_MAX_BYTES = 16 * 1024;

function utf8ByteLength(str) {
  try {
    if (typeof TextEncoder !== "undefined") return new TextEncoder().encode(str).length;
  } catch (_) {}
  try {
    return unescape(encodeURIComponent(str)).length;
  } catch (_) {
    return String(str || "").length;
  }
}

function checkLocalStorage() {
  try {
    const testKey = "__bb3d_test__";
    window.localStorage.setItem(testKey, "1");
    window.localStorage.removeItem(testKey);
    localStorageAvailable = true;
    return true;
  } catch (_) {
    localStorageAvailable = false;
    return false;
  }
}

function renderStorageStatus() {
  const el = document.getElementById("storageStatus");
  if (!el) return;
  const srcMap = {
    hash: "URL #payload=",
    localStorage: "localStorage",
    "window.name": "window.name",
    default: ""
  };
  const srcSuffix = srcMap[restoredFrom] ? (typeof t === "function" ? t("storageRestored", { src: srcMap[restoredFrom] }) : ` · Đã khôi phục từ ${srcMap[restoredFrom]}.`) : "";
  if (localStorageAvailable) {
    if (lastSaveLayer === "quota") {
      el.className = "storage-status blocked";
      el.textContent = typeof t === "function" ? t("storageQuota", { src: srcSuffix }) : `Bộ nhớ tự động: localStorage đang bật nhưng đã vượt hạn mức lưu trữ — thử fallback window.name / URL #payload=.${srcSuffix}`;
    } else {
      el.className = "storage-status";
      el.textContent = typeof t === "function" ? t("storageOk", { src: srcSuffix }) : `Bộ nhớ tự động: localStorage đang bật (tự giữ JSON cuối cùng & bản nháp).${srcSuffix}`;
    }
  } else {
    el.className = "storage-status blocked";
    if (typeof t === "function") {
      el.textContent = t(lastSaveLayer === "window.name" ? "storageBlockedWin" : "storageBlockedOther", { src: srcSuffix });
    } else {
      const fb = lastSaveLayer === "window.name"
        ? "đang lưu tạm qua window.name (< 250KB) & URL #payload= (< 16KB)."
        : "chỉ giữ tạm qua window.name (< 250KB) / URL #payload= (< 16KB) khi còn hạn mức.";
      el.textContent = `Bộ nhớ tự động: localStorage bị trình duyệt/sandbox chặn — ${fb}${srcSuffix}`;
    }
  }
}

function buildStateSnapshot() {
  return {
    v: 1,
    savedAt: Date.now(),
    payload,
    inventory,
    activeLevelIdx,
    activeStep,
    activeVariant,
    showCombinedAB,
    variantBShifts,
    checkedPrepKeys,
    lastPackSignature
  };
}

function isStandaloneApp() {
  try {
    return (typeof window !== "undefined" && window.navigator && window.navigator.standalone === true) ||
      (typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches);
  } catch (_) {
    return false;
  }
}

function clearUrlHashPayload() {
  try {
    if (location.hash && location.hash.startsWith("#payload=") && history && history.replaceState) {
      history.replaceState(null, "", location.href.split("#")[0]);
    }
  } catch (_) {}
}

function syncUrlHashPayload() {
  if (localStorageAvailable || isStandaloneApp()) {
    clearUrlHashPayload();
    return;
  }
  try {
    const encoded = "#payload=" + encodeURIComponent(JSON.stringify(payload));
    const baseUrl = location.href.split("#")[0];
    if (utf8ByteLength(encoded) < HASH_MAX_BYTES) {
      if (location.hash !== encoded && history && history.replaceState) {
        history.replaceState(null, "", baseUrl + encoded);
      }
    } else if (location.hash.startsWith("#payload=") && history && history.replaceState) {
      history.replaceState(null, "", baseUrl);
    }
  } catch (_) {}
}

function saveAppState() {
  let serialized = "";
  try {
    serialized = JSON.stringify(buildStateSnapshot());
  } catch (_) {
    return;
  }

  let savedToLocal = false;
  let localBlocked = false;
  try {
    window.localStorage.setItem(STATE_KEY, serialized);
    savedToLocal = true;
    localStorageAvailable = true;
    lastSaveLayer = "localStorage";
  } catch (err) {
    if (err && (err.name === "QuotaExceededError" || err.name === "NS_ERROR_DOM_QUOTA_REACHED")) {
      localStorageAvailable = true;
    } else {
      localStorageAvailable = false;
      localBlocked = true;
    }
  }

  if (savedToLocal) {
    try {
      if (typeof window.name === "string" && window.name.startsWith(WIN_NAME_PREFIX)) {
        window.name = "";
      }
    } catch (_) {}
  } else {
    let savedToWin = false;
    try {
      const packed = WIN_NAME_PREFIX + serialized;
      if (utf8ByteLength(packed) < WIN_NAME_MAX_BYTES) {
        window.name = packed;
        savedToWin = true;
        lastSaveLayer = "window.name";
      }
    } catch (_) {}
    if (!savedToWin) lastSaveLayer = localBlocked ? "hash-only" : "quota";
  }

  syncUrlHashPayload();
  renderStorageStatus();
}

function scheduleSaveState() {
  if (saveDebounceTimer) clearTimeout(saveDebounceTimer);
  saveDebounceTimer = setTimeout(() => {
    saveDebounceTimer = null;
    saveAppState();
  }, 120);
}

function saveDraft(text) {
  const prev = localStorageAvailable;
  try {
    if (!text) {
      window.localStorage.removeItem(DRAFT_KEY);
    } else {
      window.localStorage.setItem(DRAFT_KEY, text);
    }
    localStorageAvailable = true;
  } catch (_) {
    localStorageAvailable = false;
  }
  if (prev !== localStorageAvailable) renderStorageStatus();
}

function loadDraft() {
  try {
    const val = window.localStorage.getItem(DRAFT_KEY);
    localStorageAvailable = true;
    return typeof val === "string" ? val : "";
  } catch (_) {
    localStorageAvailable = false;
    return "";
  }
}

function clearDraft() {
  const prev = localStorageAvailable;
  try {
    window.localStorage.removeItem(DRAFT_KEY);
    localStorageAvailable = true;
  } catch (_) {
    localStorageAvailable = false;
  }
  if (prev !== localStorageAvailable) renderStorageStatus();
}

function readHashPayload() {
  if (!location.hash || !location.hash.startsWith("#payload=")) return null;
  try {
    const raw = decodeURIComponent(location.hash.slice(9));
    const parsed = JSON.parse(raw);
    if (isValidPayloadObj(parsed)) return parsed;
  } catch (_) {}
  return null;
}

function readLocalState() {
  try {
    const raw = window.localStorage.getItem(STATE_KEY);
    localStorageAvailable = true;
    if (!raw) return null;
    const st = JSON.parse(raw);
    if (st && isValidPayloadObj(st.payload)) return st;
  } catch (_) {
    localStorageAvailable = false;
  }
  return null;
}

function readWindowNameState() {
  try {
    if (typeof window.name !== "string" || !window.name.startsWith(WIN_NAME_PREFIX)) return null;
    const raw = window.name.slice(WIN_NAME_PREFIX.length);
    if (!raw) return null;
    const st = JSON.parse(raw);
    if (st && isValidPayloadObj(st.payload)) return st;
  } catch (_) {}
  return null;
}

function applySavedMeta(st) {
  const defaultInv = Object.assign({ "2x6": 14, "2x4": 20, "2x2": 24, "1x2": 24, "chassis-2x6": 2 }, payload.defaultInventory || {});
  if (st.inventory && typeof st.inventory === "object") {
    const cleanInv = Object.assign({}, defaultInv);
    for (const k of Object.keys(CATALOG)) {
      if (st.inventory[k] !== undefined && Number.isFinite(Number(st.inventory[k]))) {
        cleanInv[k] = Math.max(0, Math.round(Number(st.inventory[k])));
      }
    }
    inventory = cleanInv;
  } else {
    inventory = defaultInv;
  }
  const lvLen = payload.levels.length;
  activeLevelIdx = (Number.isInteger(st.activeLevelIdx) && st.activeLevelIdx >= 0 && st.activeLevelIdx < lvLen)
    ? st.activeLevelIdx : 0;
  activeVariant = st.activeVariant === "B" ? "B" : "A";
  showCombinedAB = Boolean(st.showCombinedAB);
  variantBShifts = (st.variantBShifts && typeof st.variantBShifts === "object" && !Array.isArray(st.variantBShifts))
    ? st.variantBShifts : {};
  checkedPrepKeys = (st.checkedPrepKeys && typeof st.checkedPrepKeys === "object" && !Array.isArray(st.checkedPrepKeys))
    ? st.checkedPrepKeys : {};
  lastPackSignature = typeof st.lastPackSignature === "string" ? st.lastPackSignature : "";
  activeStep = (Number.isInteger(st.activeStep) && st.activeStep >= 1) ? st.activeStep : 1;
}

function restoreInitialState() {
  checkLocalStorage();
  const hashPayload = readHashPayload();
  const lsState = readLocalState();
  const wnState = readWindowNameState();
  const savedDraft = loadDraft();
  const quickTa = document.getElementById("quickJsonInput");
  if (quickTa && savedDraft) quickTa.value = savedDraft;
  const fullTa = document.getElementById("jsonInput");
  if (fullTa && savedDraft) fullTa.value = savedDraft;

  const standalone = isStandaloneApp();
  let shouldResetStep = true;
  if (standalone && lsState) {
    // In iOS/Android Home Screen standalone mode, the launch URL may contain a stale frozen #payload=.
    // Always prefer the user's latest saved localStorage state.
    payload = lsState.payload;
    applySavedMeta(lsState);
    restoredFrom = "localStorage";
    lastSaveLayer = "localStorage";
    shouldResetStep = false;
  } else if (hashPayload) {
    payload = hashPayload;
    restoredFrom = "hash";
    const hashStr = JSON.stringify(hashPayload);
    const matchingState = (lsState && JSON.stringify(lsState.payload) === hashStr)
      ? lsState
      : ((wnState && JSON.stringify(wnState.payload) === hashStr) ? wnState : null);
    if (matchingState) {
      applySavedMeta(matchingState);
      shouldResetStep = false;
      lastSaveLayer = matchingState === lsState ? "localStorage" : "window.name";
    } else {
      inventory = Object.assign({ "2x6": 14, "2x4": 20, "2x2": 24, "1x2": 24, "chassis-2x6": 2 }, payload.defaultInventory || {});
      activeLevelIdx = 0;
      activeVariant = "A";
      showCombinedAB = false;
      variantBShifts = {};
      checkedPrepKeys = {};
      lastPackSignature = "";
      shouldResetStep = true;
    }
  } else if (lsState) {
    payload = lsState.payload;
    applySavedMeta(lsState);
    restoredFrom = "localStorage";
    lastSaveLayer = "localStorage";
    shouldResetStep = false;
  } else if (wnState) {
    payload = wnState.payload;
    applySavedMeta(wnState);
    restoredFrom = "window.name";
    lastSaveLayer = "window.name";
    shouldResetStep = false;
  } else {
    payload = JSON.parse(JSON.stringify(DEFAULT_MODEL_PAYLOAD));
    inventory = Object.assign({ "2x6": 14, "2x4": 20, "2x2": 24, "1x2": 24, "chassis-2x6": 2 }, payload.defaultInventory || {});
    restoredFrom = "default";
    lastSaveLayer = localStorageAvailable ? "localStorage" : "none";
    shouldResetStep = true;
  }
  return shouldResetStep;
}

function clearSavedState() {
  if (saveDebounceTimer) {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
  }
  try {
    window.localStorage.removeItem(STATE_KEY);
    window.localStorage.removeItem(DRAFT_KEY);
    localStorageAvailable = true;
  } catch (_) {
    localStorageAvailable = false;
  }
  try {
    if (typeof window.name === "string" && window.name.startsWith(WIN_NAME_PREFIX)) {
      window.name = "";
    }
  } catch (_) {}
  try {
    if (location.hash.startsWith("#payload=") && history && history.replaceState) {
      history.replaceState(null, "", location.href.split("#")[0]);
    }
  } catch (_) {}

  payload = JSON.parse(JSON.stringify(DEFAULT_MODEL_PAYLOAD));
  inventory = Object.assign({ "2x6": 14, "2x4": 20, "2x2": 24, "1x2": 24, "chassis-2x6": 2 }, payload.defaultInventory || {});
  activeLevelIdx = 0;
  activeStep = 1;
  showAllMode = true;
  activeVariant = "A";
  showCombinedAB = false;
  variantBShifts = {};
  checkedPrepKeys = {};
  lastPackSignature = "";
  restoredFrom = "default";
  lastSaveLayer = localStorageAvailable ? "localStorage" : "none";
  document.getElementById("quickJsonInput").value = "";
  document.getElementById("quickJsonMsg").textContent = "";
  document.getElementById("fixCopyMsg").textContent = "";
  rebuildActiveLevel(true);
  renderStorageStatus();
  const msgEl = document.getElementById("jsonMsg");
  if (msgEl) msgEl.textContent = typeof t === "function" ? t("storageCleared") : "Đã xóa dữ liệu đã lưu và quay về mô hình mẫu.";
}

function flushPendingSave() {
  if (saveDebounceTimer) {
    clearTimeout(saveDebounceTimer);
    saveDebounceTimer = null;
    saveAppState();
  }
}

try {
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("pagehide", flushPendingSave);
  }
  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flushPendingSave();
    });
  }
} catch (_) {}
