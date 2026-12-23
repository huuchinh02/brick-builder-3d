#!/usr/bin/env node
// Golden Parity Test Gate:
// Compares ALL tests/parity-fixtures/*.json across:
//   1. js/packer-core.js (web SSOT)
//   2. skills/brick-builder-3d/shared/check-json.mjs (synced Node CLI) — EXACT field-for-field parity
//   3. Extracted Python full post-pack port from skills/brick-builder-3d/shared/sandbox-checks.md
//      — STRICT 100% `ok` AND `errorCodes` parity (zero exceptions!)

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const FIXTURES_DIR = path.join(ROOT, "tests", "parity-fixtures");
const CATALOG_PATH = path.join(ROOT, "data", "brick-catalog.json");
const SKILL_CLI = path.join(ROOT, "skills", "brick-builder-3d", "shared", "check-json.mjs");
const SANDBOX_MD = path.join(ROOT, "skills", "brick-builder-3d", "shared", "sandbox-checks.md");

const createBrickPackerCore = require(path.join(ROOT, "js", "packer-core.js"));
const catalogData = JSON.parse(fs.readFileSync(CATALOG_PATH, "utf8"));
const webCore = createBrickPackerCore(catalogData);

function detectPython() {
  for (const cmd of ["python3", "python"]) {
    const res = spawnSync(cmd, ["--version"], { encoding: "utf8" });
    if (res.status === 0) return cmd;
  }
  throw new Error("Neither python3 nor python found on PATH.");
}

const fixtures = fs.readdirSync(FIXTURES_DIR).filter(f => f.endsWith(".json")).sort();
if (fixtures.length === 0) {
  throw new Error(`No fixtures found in ${FIXTURES_DIR}`);
}

const sandboxMd = fs.readFileSync(SANDBOX_MD, "utf8");
const pyMatch = sandboxMd.match(/```python\r?\n([\s\S]*?)```/);
if (!pyMatch) throw new Error("No ```python ... ``` block found in sandbox-checks.md");

const pyCmd = detectPython();
const pyDriver = `
import json, sys
${pyMatch[1]}

fixtures = json.loads(sys.stdin.read())
out = {}
for name, payload in fixtures.items():
    out[name] = run_preflight_checks(payload, ${JSON.stringify(CATALOG_PATH.replace(/\\/g, "/"))})
print(json.dumps(out))
`;
const fixtureMap = {};
for (const name of fixtures) {
  fixtureMap[name] = JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, name), "utf8"));
}
const tmpPy = path.join(os.tmpdir(), `bb3d_parity_${process.pid}.py`);
fs.writeFileSync(tmpPy, pyDriver, "utf8");
let pyProc;
try {
  pyProc = spawnSync(pyCmd, [tmpPy], {
    input: JSON.stringify(fixtureMap),
    encoding: "utf8",
    maxBuffer: 10 * 1024 * 1024,
  });
} finally {
  try { fs.unlinkSync(tmpPy); } catch (_) {}
}
if (pyProc.status !== 0 || pyProc.error) {
  console.error("Python runner failed:\n", pyProc.stderr || pyProc.error);
  process.exit(1);
}
const pyResults = JSON.parse(pyProc.stdout);

let failures = 0;
console.log("=".repeat(114));
console.log(
  "FIXTURE".padEnd(52) +
  "WEB".padEnd(7) +
  "CLI".padEnd(7) +
  "PY".padEnd(7) +
  "ERROR CODES (WEB === PY)"
);
console.log("-".repeat(114));

for (const name of fixtures) {
  const fullPath = path.join(FIXTURES_DIR, name);
  const raw = fs.readFileSync(fullPath, "utf8");
  const webRes = webCore.checkPayloadJson(raw);

  const cliProc = spawnSync(process.execPath, [SKILL_CLI, fullPath], { encoding: "utf8" });
  const cliRes = JSON.parse(cliProc.stdout);

  const pyRes = pyResults[name];

  const exactNodeMatch = JSON.stringify(webRes) === JSON.stringify(cliRes);
  const pyOkMatch = webRes.ok === pyRes.ok;
  const pyCodesMatch = JSON.stringify(webRes.errorCodes) === JSON.stringify(pyRes.errorCodes);
  const pyOverMatch = webRes.stats.overBudget === pyRes.stats.overBudget;

  const expectedOk = name.includes("_valid_");
  const expectedMatch = webRes.ok === expectedOk;

  const rowOk = exactNodeMatch && pyOkMatch && pyCodesMatch && pyOverMatch && expectedMatch;
  if (!rowOk) failures++;

  const mark = rowOk ? "PASS" : "FAIL";
  const extra = webRes.stats.overBudget ? " [overBudget]" : "";
  console.log(
    `[${mark}] ${name}`.padEnd(52) +
    String(webRes.ok).padEnd(7) +
    String(cliRes.ok).padEnd(7) +
    String(pyRes.ok).padEnd(7) +
    (webRes.errorCodes.join(", ") || "-") + extra
  );

  if (!exactNodeMatch) {
    console.log(`   -> MISMATCH WEB vs CLI!`);
    console.log(`      WEB: ${JSON.stringify({ ok: webRes.ok, errorCodes: webRes.errorCodes })}`);
    console.log(`      CLI: ${JSON.stringify({ ok: cliRes.ok, errorCodes: cliRes.errorCodes })}`);
  }
  if (!pyOkMatch || !pyCodesMatch || !pyOverMatch) {
    console.log(`   -> MISMATCH WEB vs PY!`);
    console.log(`      WEB: ok=${webRes.ok} codes=[${webRes.errorCodes}] overBudget=${webRes.stats.overBudget}`);
    console.log(`      PY:  ok=${pyRes.ok} codes=[${pyRes.errorCodes}] overBudget=${pyRes.stats.overBudget}`);
  }
  if (!expectedMatch) {
    console.log(`   -> UNEXPECTED RESULT for ${name}: expected ok=${expectedOk}, got ok=${webRes.ok} [${webRes.errorCodes}]`);
  }
}

console.log("=".repeat(114));
console.log(`Total fixtures: ${fixtures.length} | Passed: ${fixtures.length - failures} | Failed: ${failures}`);
if (failures > 0) process.exit(1);
console.log("ALL PARITY CHECKS PASSED (100% STRICT WEB === CLI === PY, ZERO EXCEPTIONS)!");
