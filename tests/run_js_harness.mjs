import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { performance } from "node:perf_hooks";

function parseArgs(argv) {
  const args = {
    source: "index.html",
    mode: "html",
    catalog: "js/catalog.generated.js",
    dumpMeta: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--source" && i + 1 < argv.length) args.source = argv[++i];
    else if (a === "--mode" && i + 1 < argv.length) args.mode = argv[++i];
    else if (a === "--catalog" && i + 1 < argv.length) args.catalog = argv[++i];
    else if (a === "--dump-meta") args.dumpMeta = true;
  }
  return args;
}

function sliceBetween(src, startMarker, endMarker, includeEnd = false, label = "block") {
  const s = src.indexOf(startMarker);
  if (s === -1) throw new Error(`Cannot find start marker for ${label}: ${startMarker}`);
  const e = src.indexOf(endMarker, s);
  if (e === -1) throw new Error(`Cannot find end marker for ${label}: ${endMarker}`);
  return src.slice(s, includeEnd ? e + endMarker.length : e);
}

function extractFromHtml(htmlPath) {
  const html = fs.readFileSync(htmlPath, "utf8");
  const scriptStart = html.lastIndexOf("<script>");
  const scriptEnd = html.lastIndexOf("</script>");
  if (scriptStart === -1 || scriptEnd === -1 || scriptEnd <= scriptStart) {
    throw new Error(`Cannot locate <script>...</script> in ${htmlPath}`);
  }
  const script = html.slice(scriptStart + "<script>".length, scriptEnd);

  const constantsStart = script.indexOf("window.BRICK_CATALOG_DATA =") !== -1
    ? "window.BRICK_CATALOG_DATA ="
    : "const COLORS =";
  const constantsBlock = sliceBetween(
    script,
    constantsStart,
    "/*__PAYLOAD_END__*/",
    true,
    "constantsBlock"
  );
  const hasValidate = script.indexOf("function validatePayload(") !== -1;
  const hasStorageCheck = script.indexOf("function checkLocalStorage(") !== -1;
  const validFnBlock = hasValidate
    ? ""
    : sliceBetween(
        script,
        "function isValidPayloadObj(",
        hasStorageCheck ? "function checkLocalStorage(" : "function toInt(",
        false,
        "isValidPayloadObj"
      );
  const hasUmdCore = script.indexOf("function createBrickPackerCore(") !== -1;
  const stopCandidates = [
    script.indexOf("async function copyTextSafe("),
    script.indexOf("const STATE_KEY ="),
    script.indexOf("function utf8ByteLength("),
  ].filter(i => i !== -1);
  const coreStart = hasUmdCore
    ? script.indexOf("(function (root, factory)")
    : script.indexOf("function toInt(");
  const coreEndIdx = Math.min(...stopCandidates.filter(i => i > coreStart));
  const coreBlock = script.slice(coreStart, coreEndIdx);
  const auditBlock = hasUmdCore
    ? ""
    : sliceBetween(
        script,
        "function auditActiveBricks(",
        "const canvas3d =",
        false,
        "auditActiveBricks"
      );
  const sortBlock = sliceBetween(
    script,
    "function boxOccludes(",
    "function drawStud(",
    false,
    "sortBlock"
  );

  // Convert top-level consts we want accessible on sandbox global cleanly via exports
  const code = [
    `var window = globalThis;`,
    constantsBlock,
    validFnBlock,
    coreBlock,
    auditBlock,
    sortBlock,
    `
    globalThis.__META__ = {
      COLORS,
      SIZE_COLORS,
      CATALOG,
      DEFAULT_MODEL_PAYLOAD,
      STATE_KEY: typeof STATE_KEY !== "undefined" ? STATE_KEY : null,
      DRAFT_KEY: typeof DRAFT_KEY !== "undefined" ? DRAFT_KEY : null,
      WIN_NAME_PREFIX: typeof WIN_NAME_PREFIX !== "undefined" ? WIN_NAME_PREFIX : null,
    };
    const __origSnap = snapColorForType;
    globalThis.__SNAP_LOG__ = [];
    snapColorForType = function(type, desired) {
      const allowed = (CATALOG[type] && CATALOG[type].allowed) || [];
      const snapped = __origSnap(type, desired);
      if (!allowed.includes(desired)) {
        globalThis.__SNAP_LOG__.push({ type, desired, snapped });
      }
      return snapped;
    };
    `,
  ].join("\n\n");

  return { code, hasSort: true, scriptLength: script.length, htmlLength: html.length };
}

function extractFromPacker(packerPath, catalogPath) {
  const catCode = fs.readFileSync(catalogPath, "utf8");
  const corePath = path.join(path.dirname(packerPath), "packer-core.js");
  const coreCode = fs.existsSync(corePath) ? fs.readFileSync(corePath, "utf8") : "";
  const packerCode = fs.readFileSync(packerPath, "utf8");
  const code = [
    `var window = globalThis;`,
    catCode,
    coreCode,
    packerCode,
    `
    globalThis.__META__ = {
      COLORS,
      SIZE_COLORS,
      CATALOG,
      DEFAULT_MODEL_PAYLOAD,
      STATE_KEY: null,
      DRAFT_KEY: null,
      WIN_NAME_PREFIX: null,
    };
    if (typeof snapColorForType === "function") {
      const __origSnap = snapColorForType;
      globalThis.__SNAP_LOG__ = [];
      snapColorForType = function(type, desired) {
        const allowed = (CATALOG[type] && CATALOG[type].allowed) || [];
        const snapped = __origSnap(type, desired);
        if (!allowed.includes(desired)) {
          globalThis.__SNAP_LOG__.push({ type, desired, snapped });
        }
        return snapped;
      };
    } else {
      globalThis.__SNAP_LOG__ = [];
    }
    `,
  ].join("\n\n");

  return { code, hasSort: false, scriptLength: packerCode.length, htmlLength: 0 };
}

function createSandbox(extracted) {
  const sandbox = {
    console,
    Math,
    Number,
    Object,
    Array,
    Set,
    Map,
    JSON,
    Infinity,
    isFinite,
    parseInt,
    parseFloat,
    String,
    Boolean,
    Int32Array,
    Uint8Array,
    Error,
    RegExp,
    payload: null,
    inventory: { "2x6": 14, "2x4": 20, "2x2": 24, "1x2": 24, "chassis-2x6": 2 },
    variantBShifts: {},
    packedResult: null,
  };
  sandbox.globalThis = sandbox;
  const ctx = vm.createContext(sandbox);
  vm.runInContext(extracted.code, ctx, { filename: "extracted_brick_logic.js" });
  return { ctx, sandbox };
}

function readStdin() {
  return new Promise((resolve, reject) => {
    let data = "";
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", chunk => (data += chunk));
    process.stdin.on("end", () => resolve(data));
    process.stdin.on("error", reject);
  });
}

function analyzeGreyAndUnknownColors(level, colorsMap) {
  let greyOrInvalidBoxCount = 0;
  const items = [];
  for (const b of (level && Array.isArray(level.boxes) ? level.boxes : [])) {
    if (!b || typeof b !== "object") continue;
    if (!colorsMap[b.color] || b.color === "grey") {
      greyOrInvalidBoxCount++;
      if (items.length < 10) {
        items.push({ part: b.part || "", color: b.color === undefined ? null : b.color });
      }
    }
  }
  return { greyOrInvalidBoxCount, items };
}

function computeSupportStats(bricks, occ) {
  let sup0 = 0;
  let sup1 = 0;
  let sup2Plus = 0;
  const weakBricks = [];
  for (const br of bricks) {
    if (br.z === 0) continue;
    let sup = 0;
    for (let dx = 0; dx < br.w; dx++) {
      for (let dy = 0; dy < br.d; dy++) {
        if (occ.has(`${br.x + dx},${br.y + dy},${br.z - 1}`)) sup++;
      }
    }
    if (sup === 0) sup0++;
    else if (sup === 1) {
      sup1++;
      if (weakBricks.length < 10) {
        weakBricks.push({ id: br.id, z: br.z, x: br.x, y: br.y, type: br.type, part: br.part });
      }
    } else sup2Plus++;
  }
  return { sup0, sup1, sup2Plus, weakBricks };
}

function checkVariantB(bricksA, bricksB, mapByType, catalog) {
  if (bricksA.length !== bricksB.length) {
    return { ok: false, reason: `length mismatch ${bricksA.length} vs ${bricksB.length}` };
  }
  const countsA = {};
  const countsB = {};
  for (let i = 0; i < bricksA.length; i++) {
    const a = bricksA[i];
    const b = bricksB[i];
    if (a.type !== b.type || a.x !== b.x || a.y !== b.y || a.z !== b.z || a.w !== b.w || a.d !== b.d || a.rot !== b.rot) {
      return { ok: false, reason: `geometry mismatch at index ${i}` };
    }
    const allowed = (catalog[b.type] && catalog[b.type].allowed) || [];
    if (!allowed.includes(b.color)) {
      return { ok: false, reason: `invalid color ${b.color} for ${b.type}` };
    }
    countsA[a.type] = (countsA[a.type] || 0) + 1;
    countsB[b.type] = (countsB[b.type] || 0) + 1;
  }
  for (const t of Object.keys(countsA)) {
    if (countsA[t] !== countsB[t]) {
      return { ok: false, reason: `count mismatch for ${t}` };
    }
  }
  let nonInjectiveTypes = [];
  let fixedPointCount = 0;
  for (const [type, mapping] of Object.entries(mapByType || {})) {
    const vals = Object.values(mapping);
    const uniqueVals = new Set(vals);
    if (uniqueVals.size !== vals.length) nonInjectiveTypes.push(type);
    for (const [src, tgt] of Object.entries(mapping)) {
      if (src === tgt) fixedPointCount++;
    }
  }
  return {
    ok: nonInjectiveTypes.length === 0,
    nonInjectiveTypes,
    fixedPointCount,
    sameSizeCounts: true,
    sameGeometry: true,
  };
}

function checkCatalogAndColors(bricks, catalog) {
  let badType = 0;
  let badColor = 0;
  for (const br of bricks) {
    if (!catalog[br.type]) badType++;
    else if (!catalog[br.type].allowed.includes(br.color)) badColor++;
  }
  return { badType, badColor };
}

function runPackCase(tc, ctx, sandbox) {
  const defaultInv = { "2x6": 14, "2x4": 20, "2x2": 24, "1x2": 24, "chassis-2x6": 2 };
  const p = tc.payload;
  const meta = sandbox.__META__;
  try {
    sandbox.payload = JSON.parse(JSON.stringify(p));
    sandbox.inventory = Object.assign({}, defaultInv, (p && p.defaultInventory) || {});
    sandbox.variantBShifts = {};
    sandbox.packedResult = null;
    const isValid = vm.runInContext("isValidPayloadObj(payload)", ctx);
    if (!isValid) {
      return { id: tc.id, category: tc.category, kind: "pack", isValid: false, error: null, levels: [] };
    }

    const levelResults = [];
    for (let li = 0; li < sandbox.payload.levels.length; li++) {
      sandbox.__SNAP_LOG__ = [];
      const lv = sandbox.payload.levels[li];
      const greyInfo = analyzeGreyAndUnknownColors(lv, meta.COLORS);
      const t0 = performance.now();
      sandbox.__CUR_LEVEL__ = lv;
      const res = vm.runInContext("packLevel(__CUR_LEVEL__)", ctx);
      const elapsedMs = performance.now() - t0;
      sandbox.packedResult = res;

      const auditA = vm.runInContext("auditActiveBricks(packedResult.bricks, packedResult.layers)", ctx);
      const auditB = vm.runInContext("auditActiveBricks(packedResult.bricksB, packedResult.layers)", ctx);
      const linkFail = vm.runInContext("hasLinkFailure(packedResult)", ctx);
      const fixPrompt = linkFail
        ? vm.runInContext("buildFixPrompt(payload, __CUR_LEVEL__, packedResult)", ctx)
        : null;
      const supStats = computeSupportStats(res.bricks, res.occ);
      const varB = checkVariantB(res.bricks, res.bricksB, res.variantBMap, meta.CATALOG);
      const catCheck = checkCatalogAndColors(res.bricks, meta.CATALOG);
      const snapLog = sandbox.__SNAP_LOG__.slice();

      levelResults.push({
        levelIndex: li,
        levelId: lv.id || `L${li + 1}`,
        elapsedMs: Number(elapsedMs.toFixed(3)),
        brickCount: res.bricks.length,
        layers: res.layers,
        maxBricks: res.maxBricks,
        overBudget: res.overBudget,
        shortageCount: res.shortageCount,
        overlapErrors: res.overlapErrors,
        invalidColors: res.invalidColors,
        floating: res.floating,
        weak: res.weak,
        sup0: supStats.sup0,
        sup1: supStats.sup1,
        sup2Plus: supStats.sup2Plus,
        weakBricks: supStats.weakBricks,
        detachedCount: res.detachedCount,
        componentCount: res.componentCount,
        prunedDisconnected: res.prunedDisconnected,
        prunedOrphans: res.prunedOrphans,
        chassisIssues: res.chassisIssues || [],
        warnings: res.warnings || [],
        interlock: res.interlock,
        linkFailure: linkFail,
        fixPrompt,
        auditA,
        auditB,
        variantB: varB,
        catalogCheck: catCheck,
        silentSnapCount: typeof res.silentSnapCount === "number" ? res.silentSnapCount : snapLog.length,
        silentSnaps: (Array.isArray(res.silentSnaps) && res.silentSnaps.length ? res.silentSnaps : snapLog).slice(0, 15),
        greyOrInvalidBoxCount: greyInfo.greyOrInvalidBoxCount,
        greyOrInvalidBoxes: greyInfo.items,
        hasForceCompactWarning: (res.warnings || []).some(w => w.includes("gộp gạch lớn hơn")),
      });
    }

    return {
      id: tc.id,
      category: tc.category,
      kind: "pack",
      isValid: true,
      error: null,
      levels: levelResults,
    };
  } catch (err) {
    return {
      id: tc.id,
      category: tc.category,
      kind: "pack",
      isValid: false,
      error: `${err.name}: ${err.message}`,
      levels: [],
    };
  }
}

function runMalformedCase(tc, ctx, sandbox) {
  const defaultInv = { "2x6": 14, "2x4": 20, "2x2": 24, "1x2": 24, "chassis-2x6": 2 };
  try {
    const rawText = tc.rawText;
    const cleaned = (rawText || "")
      .trim()
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
    if (!cleaned) {
      return { id: tc.id, category: tc.category, kind: "malformed", threw: true, stage: "empty", error: "Chưa có nội dung JSON." };
    }
    const parsed = JSON.parse(cleaned);
    if (typeof sandbox.validatePayload === "function") {
      sandbox.__PARSED__ = parsed;
      const check = vm.runInContext("validatePayload(__PARSED__)", ctx);
      if (!check.ok) {
        return {
          id: tc.id,
          category: tc.category,
          kind: "malformed",
          threw: true,
          stage: "validate",
          error: check.error,
          payloadBytes: Buffer.byteLength(rawText, "utf8"),
        };
      }
    } else if (!parsed || !parsed.levels || !parsed.levels.length) {
      return { id: tc.id, category: tc.category, kind: "malformed", threw: true, stage: "levels", error: "Thiếu mảng levels." };
    }
    sandbox.__PARSED__ = parsed;
    const isValidByFn = vm.runInContext("isValidPayloadObj(__PARSED__)", ctx);
    sandbox.payload = parsed;
    sandbox.inventory = Object.assign({}, defaultInv, parsed.defaultInventory || {});
    sandbox.variantBShifts = {};
    sandbox.packedResult = null;
    sandbox.__SNAP_LOG__ = [];
    sandbox.__CUR_LEVEL__ = parsed.levels[0];
    const t0 = performance.now();
    const res = vm.runInContext("packLevel(__CUR_LEVEL__)", ctx);
    const elapsedMs = Number((performance.now() - t0).toFixed(3));
    const linkFail = vm.runInContext("(() => { packedResult = __LAST_RES__; return hasLinkFailure(packedResult); })", ctx);
    sandbox.__LAST_RES__ = res;
    const hasFail = linkFail();
    return {
      id: tc.id,
      category: tc.category,
      kind: "malformed",
      threw: false,
      stage: "packed",
      isValidByFn,
      brickCount: res.bricks.length,
      linkFailure: hasFail,
      warnings: res.warnings || [],
      prunedOrphans: res.prunedOrphans,
      prunedDisconnected: res.prunedDisconnected,
      detachedCount: res.detachedCount,
      overlapErrors: res.overlapErrors,
      silentSnapCount: typeof res.silentSnapCount === "number" ? res.silentSnapCount : sandbox.__SNAP_LOG__.length,
      elapsedMs,
      payloadBytes: Buffer.byteLength(rawText, "utf8"),
    };
  } catch (err) {
    return {
      id: tc.id,
      category: tc.category,
      kind: "malformed",
      threw: true,
      stage: "exception",
      error: `${err.name}: ${err.message}`,
      payloadBytes: Buffer.byteLength(tc.rawText || "", "utf8"),
    };
  }
}

function runSort3dCase(tc, ctx, sandbox, hasSort) {
  if (!hasSort) {
    return { id: tc.id, category: tc.category, kind: "sort3d", skipped: true, reason: "source has no sortBricksExact" };
  }
  const defaultInv = { "2x6": 14, "2x4": 20, "2x2": 24, "1x2": 24, "chassis-2x6": 2 };
  sandbox.payload = JSON.parse(JSON.stringify(tc.payload));
  sandbox.inventory = Object.assign({}, defaultInv, (tc.payload && tc.payload.defaultInventory) || {});
  sandbox.__CUR_LEVEL__ = sandbox.payload.levels[0];
  const res = vm.runInContext("packLevel(__CUR_LEVEL__)", ctx);
  sandbox.__SORT_BRICKS__ = res.bricks;

  const angles = tc.angles || [
    { name: "Iso", ex: 0.64, ey: 0.64, ez: 0.43 },
    { name: "Front", ex: 0, ey: -1, ez: 0 },
    { name: "Top", ex: 0, ey: 0, ez: 1 },
    { name: "Bottom", ex: 0, ey: 0, ez: -1 },
  ];
  const angleResults = [];
  for (const ang of angles) {
    for (const explode of [false, true]) {
      const gap = explode ? 0.4 : 0;
      const t0 = performance.now();
      const sorted = vm.runInContext(
        `sortBricksExact(__SORT_BRICKS__, ${ang.ex}, ${ang.ey}, ${ang.ez}, ${explode}, ${gap}, 0.92)`,
        ctx
      );
      const elapsedMs = Number((performance.now() - t0).toFixed(3));
      const ids = new Set(sorted.map(b => b.id));
      const ok = sorted.length === res.bricks.length && ids.size === res.bricks.length;
      angleResults.push({
        angle: ang.name,
        explode,
        inputCount: res.bricks.length,
        outputCount: sorted.length,
        uniqueIds: ids.size,
        ok,
        elapsedMs,
      });
    }
  }
  return {
    id: tc.id,
    category: tc.category,
    kind: "sort3d",
    brickCount: res.bricks.length,
    angleResults,
    ok: angleResults.every(a => a.ok),
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const absSource = path.resolve(args.source);
  const extracted = args.mode === "packer"
    ? extractFromPacker(absSource, path.resolve(args.catalog))
    : extractFromHtml(absSource);

  const { ctx, sandbox } = createSandbox(extracted);

  if (args.dumpMeta) {
    process.stdout.write(JSON.stringify({
      source: args.source,
      mode: args.mode,
      meta: sandbox.__META__,
      scriptLength: extracted.scriptLength,
      htmlLength: extracted.htmlLength,
    }, null, 2));
    return;
  }

  const rawInput = await readStdin();
  const cases = JSON.parse(rawInput);
  const results = [];
  for (const tc of cases) {
    if (tc.kind === "malformed") {
      results.push(runMalformedCase(tc, ctx, sandbox));
    } else if (tc.kind === "sort3d") {
      results.push(runSort3dCase(tc, ctx, sandbox, extracted.hasSort));
    } else {
      results.push(runPackCase(tc, ctx, sandbox));
    }
  }
  process.stdout.write(JSON.stringify({ source: args.source, mode: args.mode, count: results.length, results }));
}

main().catch(err => {
  process.stderr.write(String(err.stack || err) + "\n");
  process.exit(1);
});
