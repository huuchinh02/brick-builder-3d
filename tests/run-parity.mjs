#!/usr/bin/env node
// Golden Parity Test Gate:
// Compares all tests/parity-fixtures/*.json across:
//   1. js/packer-core.js (web SSOT)
//   2. skills/brick-builder-3d/shared/check-json.mjs (synced Node CLI) — EXACT field-for-field parity
//   3. Extracted Python fallback from skills/brick-builder-3d/shared/sandbox-checks.md — `ok` parity

import { spawnSync } from "node:child_process";
import fs from "node:fs";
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

// Extract Python fallback from sandbox-checks.md and run all fixtures in 1 batch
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
const pyProc = spawnSync(pyCmd, ["-c", pyDriver], {
  input: JSON.stringify(fixtureMap),
  encoding: "utf8",
  maxBuffer: 10 * 1024 * 1024,
});
if (pyProc.status !== 0) {
  console.error("Python runner failed:\n", pyProc.stderr);
  process.exit(1);
}
const pyResults = JSON.parse(pyProc.stdout);

const POST_PACK_ONLY_CASES = new Set([
  // 3x1 odd bar leaves a 1x1 orphan only after DUPLO brick tiling; Python flags odd_color_region warning.
  "11_fail_orphan_1x1_near_chassis.json"
]);

let failures = 0;
console.log("=".repeat(110));
console.log(
  "FIXTURE".padEnd(50) +
  "WEB".padEnd(7) +
  "CLI".padEnd(7) +
  "PY".padEnd(7) +
  "ERROR CODES (WEB)"
);
console.log("-".repeat(110));

for (const name of fixtures) {
  const fullPath = path.join(FIXTURES_DIR, name);
  const raw = fs.readFileSync(fullPath, "utf8");
  const webRes = webCore.checkPayloadJson(raw);

  const cliProc = spawnSync(process.execPath, [SKILL_CLI, fullPath], { encoding: "utf8" });
  const cliRes = JSON.parse(cliProc.stdout);

  const pyRes = pyResults[name];

  const exactNodeMatch = JSON.stringify(webRes) === JSON.stringify(cliRes);
  const isPostPackOnly = POST_PACK_ONLY_CASES.has(name);
  const pyOkMatch = isPostPackOnly ? true : (webRes.ok === pyRes.ok);

  const expectedOk = name.startsWith("0") && name.includes("_valid_");
  const expectedMatch = webRes.ok === expectedOk;

  const rowOk = exactNodeMatch && pyOkMatch && expectedMatch;
  if (!rowOk) failures++;

  const mark = rowOk ? "PASS" : "FAIL";
  const note = isPostPackOnly ? "  (post-pack only; PY warns)" : "";
  console.log(
    `[${mark}] ${name}`.padEnd(50) +
    String(webRes.ok).padEnd(7) +
    String(cliRes.ok).padEnd(7) +
    String(pyRes.ok).padEnd(7) +
    (webRes.errorCodes.join(", ") || "-") +
    note
  );

  if (!exactNodeMatch) {
    console.log(`   -> MISMATCH WEB vs CLI!`);
    console.log(`      WEB: ${JSON.stringify({ ok: webRes.ok, errorCodes: webRes.errorCodes })}`);
    console.log(`      CLI: ${JSON.stringify({ ok: cliRes.ok, errorCodes: cliRes.errorCodes })}`);
  }
  if (!pyOkMatch) {
    console.log(`   -> MISMATCH WEB vs PY! WEB ok=${webRes.ok} [${webRes.errorCodes}] vs PY ok=${pyRes.ok} [${pyRes.errorCodes}]`);
  }
  if (!expectedMatch) {
    console.log(`   -> UNEXPECTED RESULT for ${name}: expected ok=${expectedOk}, got ok=${webRes.ok} [${webRes.errorCodes}]`);
  }
}

console.log("=".repeat(104));
console.log(`Total fixtures: ${fixtures.length} | Passed: ${fixtures.length - failures} | Failed: ${failures}`);
if (failures > 0) process.exit(1);
console.log("ALL PARITY CHECKS PASSED (WEB === SKILL NODE CLI === PYTHON FALLBACK ok)!");
