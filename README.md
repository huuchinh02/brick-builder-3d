<div align="center">

# 🧱 Brick Builder 3D

**Offline 3D DUPLO-style brick viewer, structural packer & dual-colorway build guide — zero dependencies, zero CDN.**

[![Version](https://img.shields.io/badge/version-1.8.3-0284c7?style=flat-square)](./CHANGELOG.md)
[![CI](https://img.shields.io/github/actions/workflow/status/huuchinh02/brick-builder-3d/ci.yml?branch=main&style=flat-square&label=CI)](https://github.com/huuchinh02/brick-builder-3d/actions)
[![License: MIT](https://img.shields.io/badge/license-MIT-16a34a?style=flat-square)](./LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-zero%20CDN-64748b?style=flat-square)](#architecture)
[![PWA Ready](https://img.shields.io/badge/mobile-SPA%20ready-d97706?style=flat-square)](#mobile--standalone-spa)

[Live Demo](https://huuchinh02.github.io/brick-builder-3d/) · [Quick Start](#quick-start) · [Gemini Skill](#gemini-skill-integration) · [Contributing](./CONTRIBUTING.md) · [Changelog](./CHANGELOG.md)

</div>

<p align="center">
  <img src="./docs/images/hero-viewer.png" alt="Brick Builder 3D Hero Viewer" />
</p>

---

## ✨ Features

- **Exact 3D Canvas 2D Rendering (Zero WebGL/CDN)** — Minkowski difference + Kahn topological sorting for bricks, exposed studs, bare chassis axles, detachable 3D cylinder wheels (`N=24`), and hitches with deterministic owner/eye-side ordering and zero cycles.
- **Physical-Dimension Single Source of Truth** — Normalized from real brick measurements (`10 mm` stud pitch, `12 mm` body height, `6 mm` stud height, `18 mm` standalone height) defined in [`data/brick-catalog.json`](./data/brick-catalog.json).
- **Zero-Floating Packer & Structural Guardrails** — Validates connectivity (`computeConnectivity`), interlocking layers, running-bond retries, orphan `1×1` detection, chassis axle clearance zones (even when wheels are detached), and generates one-click repair prompts via `#invalidJsonCard`.
- **Dual Colorway (Variant A / B)** — Generates an injective color derangement preserving exact geometry and piece counts per size, with combined `A + B` prep checklists.
- **Step-by-Step Build Guide** — Interactive 2D layer slice canvas showing lower-layer dashed support guides, active bricks, color/size legends, and detached-part warnings.
- **Offline JSON Import / Export & 3-Layer Persistence** — Paste, import `.json` files, or copy raw JSON without losing drafts. Auto-saves via `localStorage` with `window.name` and `#payload=` fallbacks (keeping URLs clean whenever `localStorage` is available).
- **2-Mode Lazy-Load Gemini Skill** — Packaged from the same root source via [`scripts/build_skill.py`](./scripts/build_skill.py) into `dist/brick-builder-3d.zip`, supporting lightweight JSON-only mode (`Mode 1`) and full offline single-file HTML viewer mode (`Mode 2`).

---

## 📸 Preview

### Layer-by-Layer 2D Slice & Dual Colorway (A / B)

![2D Slice and Dual Colorway Preview](./docs/images/build-steps.png)

### Mobile & Standalone SPA

<p align="center">
  <img src="./docs/images/mobile-ui-viewer.jpg" alt="Mobile 3D Viewer" width="31%" />
  &nbsp;
  <img src="./docs/images/mobile-ui-prep.jpg" alt="Mobile Prep Checklist" width="31%" />
  &nbsp;
  <img src="./docs/images/mobile-ui-build.jpg" alt="Mobile Build Steps" width="31%" />
</p>

---

## 🚀 Quick Start

### 1. Use Online (GitHub Pages)
Open **[https://huuchinh02.github.io/brick-builder-3d/](https://huuchinh02.github.io/brick-builder-3d/)** directly in any desktop or mobile browser.

### 2. Run Locally (Zero Build Required)
Open `index.html` directly, or serve from the parent directory to mirror the GitHub Pages subpath:

```bash
python -m http.server 8000
# Open http://localhost:8000/brick-builder-3d/
```

No `npm install`, no bundler, and no external CDN calls required.

### 3. Build, Verify & Run Tests

```bash
# Generate catalog.generated.js, sync skill catalog, bundle viewer.html & build zip
python scripts/build_skill.py --zip

# Verify parity, GitHub Pages hygiene, zero CDN, deterministic SHA256 & zip contents
python scripts/verify_parity.py

# Run 3D wheel/axle z-order & clearance tests (root js/* and bundled viewer.html)
node tests/test_chassis_wheels.mjs

# Run full packer/topology/permutation fuzz suite
python tests/test_suite.py --source js/packer.js --mode packer
python tests/test_suite.py --source skills/brick-builder-3d/templates/viewer.html --mode html
```

---

## 🏗️ Architecture

```text
brick-builder-3d/
├── index.html                  # GitHub Pages entry (classic <script> tags, relative ./ paths)
├── manifest.json               # Standalone SPA manifest (clean start_url: "./")
├── .nojekyll                   # Disable Jekyll processing on GitHub Pages
├── css/
│   └── studio.css              # Light studio theme, responsive mobile & 100dvh fullscreen
├── data/
│   ├── brick-catalog.json      # SINGLE SOURCE OF TRUTH (version, physical mm, colors, sizes)
│   └── default-payload.json    # Default sample model (Con Chó)
├── js/
│   ├── catalog.generated.js    # Auto-generated from data/*.json (window.BRICK_CATALOG_DATA)
│   ├── packer.js               # Pure logic (zero DOM): validation, packer, connectivity, Variant B
│   ├── renderer3d.js           # Canvas 2D: Minkowski + Kahn sort, 3D studs/axles/wheels, 2D slice
│   ├── storage.js              # localStorage, window.name & #payload= fallback, clean URLs
│   └── app.js                  # UI state, tabs 1/2/3, JSON drawer, #invalidJsonCard, zoom/view
├── skills/
│   └── brick-builder-3d/       # Standalone Gemini Skill folder (packaged to dist/*.zip)
│       ├── SKILL.md            # Lightweight lazy-load router (Mode 1 / Mode 2a / Mode 2b)
│       ├── references/         # mode-json.md, mode-viewer.md, payload-schema.md, brick-catalog.json
│       └── templates/
│           └── viewer.html     # Deterministic single-file offline bundle (zero CDN)
├── scripts/
│   ├── build_skill.py          # SSOT sync, deterministic buildHash, HTML bundle & zip packager
│   └── verify_parity.py        # Parity, case-sensitivity, zero-CDN & deterministic SHA256 checks
├── tests/
│   ├── generate_cases.py       # Golden, permutation fuzz, topology & malformed JSON generators
│   ├── run_js_harness.mjs      # Node.js VM harness for js/packer.js and viewer.html
│   ├── test_chassis_wheels.mjs # 51-angle wheel/axle occlusion, groundLift & clearance tests
│   └── test_suite.py           # Main test runner and invariant reporter
├── docs/
│   └── images/                 # README preview screenshots (PNG / JPG)
└── .github/
    ├── workflows/ci.yml        # Automated parity & test checks on push / PR
    ├── ISSUE_TEMPLATE/         # Bug report & feature request templates
    └── pull_request_template.md
```

### Maintenance Workflow (Single Source of Truth)
1. Edit **only root files** (`data/`, `css/`, `js/`, `index.html`, or `skills/brick-builder-3d/*.md`).
2. Bump `appVersion` and `updateDate` in [`data/brick-catalog.json`](./data/brick-catalog.json) (and keep `SKILL.md` / `payload-schema.md` in sync).
3. Run `python scripts/build_skill.py --zip && python scripts/verify_parity.py`.
   - `build_skill.py` computes a deterministic 7-character `buildHash` from `data/`, `css/`, and `js/` (shown in `#appVersionBadge`, e.g., `v1.7.2 · 94b0586`).

---

## 🧩 Brick Catalog & Physical Spec

<table width="100%">
  <thead>
    <tr>
      <th align="center" width="16%">Brick Type</th>
      <th align="center" width="15%">Stud Grid</th>
      <th align="center" width="21%">Body Size (mm)</th>
      <th align="center" width="20%">Standalone (mm)</th>
      <th align="center" width="28%">Allowed Colors</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="center"><code>2x6</code></td>
      <td align="center"><code>6 × 2</code></td>
      <td align="center"><code>60 × 20 × 12</code></td>
      <td align="center"><code>18</code></td>
      <td><code>navy</code>, <code>coral</code>, <code>lime</code></td>
    </tr>
    <tr>
      <td align="center"><code>2x4</code></td>
      <td align="center"><code>4 × 2</code></td>
      <td align="center"><code>40 × 20 × 12</code></td>
      <td align="center"><code>18</code></td>
      <td><code>magenta</code>, <code>sky</code>, <code>teal</code></td>
    </tr>
    <tr>
      <td align="center"><code>2x2</code></td>
      <td align="center"><code>2 × 2</code></td>
      <td align="center"><code>20 × 20 × 12</code></td>
      <td align="center"><code>18</code></td>
      <td><code>coral</code>, <code>lime</code>, <code>cream</code>, <code>navy</code></td>
    </tr>
    <tr>
      <td align="center"><code>1x2</code></td>
      <td align="center"><code>2 × 1</code></td>
      <td align="center"><code>20 × 10 × 12</code></td>
      <td align="center"><code>18</code></td>
      <td><code>magenta</code>, <code>teal</code>, <code>cream</code>, <code>sky</code></td>
    </tr>
    <tr>
      <td align="center"><code>chassis-2x6</code></td>
      <td align="center"><code>6 × 2</code></td>
      <td align="center"><code>60 × 20 × 12</code></td>
      <td align="center"><code>18</code></td>
      <td><code>teal</code>, <code>magenta</code> <em>(fixed axles; detachable <code>wheel</code> pairs)</em></td>
    </tr>
  </tbody>
</table>

- `wheel` is counted separately in `defaultInventory` (`0 / 2 / 4` per `chassis-2x6`).
- `grey` (`#8a8f96`) is reserved for wheel rendering only and should not be used in `boxes`.

---

## 📱 Mobile & Standalone SPA

- Responsive layout with `100dvh` fullscreen 3D viewport and zoom badge (`45%`–`640%`).
- Compact `11px` monospace JSON textareas on touch devices (desktop `11.5px`).
- iOS/Android **Add to Home Screen** support via [`manifest.json`](./manifest.json) with isolated `localStorage` priority (stale frozen `#payload=` hashes never overwrite saved models).
- **Clean URLs:** `#payload=` is only written when `localStorage` is blocked by a browser sandbox; otherwise the address bar stays clean.

> To share a model between devices or between `file://` and `https://`, use **Copy JSON** or **Import `.json`**.

---

## 🤖 Gemini Skill Integration

`skills/brick-builder-3d/` is a self-contained skill package (built into `dist/brick-builder-3d.zip`) using lazy-loaded modes to save context:

| Mode | Trigger | Loaded Files |
| :--- | :--- | :--- |
| **Mode 1 — JSON (Default)** | Design/edit brick models or paste `#invalidJsonCard` fix prompts | `mode-json.md`, `brick-catalog.json`, `payload-schema.md`, `shared/sandbox-checks.md` |
| **Mode 2a — Viewer only** | `"mở viewer"`, `"xuất html"`, `"mở trình xem"` | `mode-viewer.md`, `templates/viewer.html` |
| **Mode 2b — Viewer + Model** | Request HTML viewer together with a new model | All 5 files above + `shared/sandbox-checks.md` (replaces payload between `/*__PAYLOAD_START__*/` and `/*__PAYLOAD_END__*/`) |

> [!IMPORTANT]
> **Gemini Skill Upload & Sandbox Notes**
> - **Only `.md`, `.json`, and `.html` files** are packaged in `dist/brick-builder-3d.zip`. Gemini Skills rejects `.mjs`/`.js` uploads, so `shared/check-json.mjs` and `shared/packer-core.js` stay in the repo strictly for local development and CI (`npm run test:parity`).
> - **With Python sandbox (Gemini Cloud Sandbox):** the skill runs the full 1:1 post-pack validator (`run_preflight_checks` in `shared/sandbox-checks.md`, verified **20/20 strict parity** against `js/packer-core.js`). Failed JSONs auto-repair up to **5 iterations**, and verified outputs (`ok == true`) automatically provide a **downloadable `.json` file** ready for `Import .json` on the Web Viewer.
> - **Without a sandbox:** the agent warns **once**, performs at most **1 self-review round** against `payload-schema.md`, and returns a copiable JSON block (creating a downloadable file only when explicitly requested). Any edge issue caught on import can be repaired via `#invalidJsonCard`.

> [!TIP]
> **Sharing the Skill via Google Drive on Gemini (`permission denied` fallback)**
> - When sharing this skill with others on Gemini, a user may hit `permission denied` if the skill resource folder is not accessible directly in their chat sandbox.
> - Store `dist/brick-builder-3d.zip` in Google Drive and share it with your collaborators.
> - **Gemini-only fallback (in `SKILL.md` v1.8.3+):** if reading a skill resource returns `permission denied`, Gemini checks whether **Google Drive** is connected:
>   - **Connected:** locates, downloads, and extracts `brick-builder-3d.zip` from Google Drive (including ***Shared with me***).
>   - **Not connected:** prompts the user to enable Google Drive in **Settings → Connected apps** (or attach the required files manually).

---

## 🤝 Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a pull request.

## 📄 License

Released under the [MIT License](./LICENSE) © 2026 Nguyen Huu Chinh.
