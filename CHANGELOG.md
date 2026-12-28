# Changelog

All notable changes to `brick-builder-3d` are documented here.

## [1.8.5] - 2026-12-29

### Added
- **2D slice mobile 9:16 experience (`drawSlice2D`, `.slice-wrap`):**
  - Inline view scales dynamically to the full container width with `devicePixelRatio` sharpness (no horizontal/vertical scroll outside fullscreen).
  - Fullscreen 2D overlay (`⤢` / double-tap / `Esc`) with pinch-to-zoom (2 fingers), drag-pan (1 finger), `−` / `Fit` / `＋` controls, and thumb-zone layer navigation (`← Prev` · `Layer X/N` · `Next →`).
  - Smart Crop (`Focus layer` / `Full model`) framing `curBricks` + 2-cell margin while preserving `z - 1` and `< z - 1` projections.
  - `↻ Rotate 90°` toggle swapping `X ↔ Y` axes synchronously across grid, axis labels, deeper projections, `chassis-2x6` axles/wheels, `curBricks`, and `#idx` badges.
  - Full VI/EN `i18n` labels for all new 2D slice controls.

## [1.8.4] - 2026-12-29

### Added
- **2D slice top-down projection for deeper layers (`drawSlice2D`):** Displays all lower layers `0 <= x.z < z - 1` as a uniform flat `#e8edf3` footprint with a subtle dotted outer silhouette (no alpha stacking) plus ghosted `chassis-2x6` axles/wheels below the dashed `z - 1` support layer.
- **4-item `.slice-legend` (VI/EN):** Added `Deeper layers (< z - 1)` / `Các tầng sâu hơn (< z - 1)` legend entry and `.leg-deep` styling.

## [1.8.3] - 2026-12-24

### Added
- **Gemini-only Google Drive fallback on `permission denied`:** Added Step 2 fallback in `skills/brick-builder-3d/SKILL.md` (explicitly scoped to Gemini only) to download & extract `brick-builder-3d.zip` from Google Drive (including *Shared with me*) when connected, or guide enabling Google Drive in `Settings -> Connected apps` / manual attachment.
- **README highlights:** Documented Gemini upload constraints (`.md/.json/.html` only), full post-pack Python sandbox parity & retry rules, downloadable `.json` output behavior, and Google Drive sharing fallback.

## [1.8.2] - 2026-12-23

### Added
- **Full post-pack Python parity in `shared/sandbox-checks.md`:** Ported `validatePayload`, `snapColorForType`, `packLevelOnce` (greedy + `stripeMode` retries), `computeConnectivity`, `hasLinkFailure`, `shortageCount`, and `overBudget` directly from `js/packer-core.js` using Python stdlib only.
- **Strict 20/20 Parity Test Gate:** Added `19_fail_fire_truck_ladder_2x1_orphan.json` and `20_valid_inventory_1x2_exhausted.json`, removed all `post-pack only` exceptions in `tests/run-parity.mjs`, and enforced exact `WEB === CLI === PY` (`ok`, `errorCodes`, and `overBudget`).
- **Downloadable `.json` output rule:** Verified sandbox runs (`ok == true`) now always output a downloadable `.json` file alongside the code block; no-sandbox runs return a copiable code block unless requested otherwise.

## [1.8.1] - 2026-12-23

### Fixed
- **Gemini Skill zip compatibility:** Filtered `dist/brick-builder-3d.zip` in `scripts/build_skill.py` to include only `.md`, `.json`, and `.html` files (excluding `shared/check-json.mjs` and `shared/packer-core.js` while keeping them in the repo for `npm run test:parity` and CI). Added extension check to `scripts/verify_parity.py`.

## [1.8.0] - 2026-12-23

### Added
- Extracted UMD `js/packer-core.js` SSOT, `scripts/sync-skill-checker.mjs`, `tests/run-parity.mjs` (18 fixtures), `skills/brick-builder-3d/shared/sandbox-checks.md`, and EN/VI `i18n` with inline SVG flag switcher.

## [1.7.2] - 2026-12-22

### Fixed
- **Mobile JSON readability:** Lowered JSON textarea font size from `16px` to `11px` on touch devices (`11.5px` for error prompts and desktop).
- **iOS Standalone SPA persistence:** Added `isStandaloneApp()` so Home Screen apps prioritize `localStorage` over frozen launch `#payload=` URLs, restored drafts to both textareas, and flushed debounced saves on `pagehide` / `visibilitychange`.
- **Clean URLs:** Automatically cleared `#payload=` from the address bar whenever `localStorage` is available (retaining `#payload=` strictly as a fallback when `localStorage` is blocked).

### Added
- `manifest.json` (`start_url: "./"`, `display: "standalone"`) and Apple mobile web app meta tags for clean Home Screen installs (automatically stripped from offline single-file `viewer.html`).

## [1.7.1] - 2026-12-21

### Added
- **Visible version badge** (`#appVersionBadge` & footer) reading `appVersion`, `updateDate`, and deterministic 7-character `buildHash` from `window.BRICK_CATALOG_DATA`.
- **Zoom controls:** Doubled `MAX_ZOOM` to `6.4` (`640%`) with interactive `#zoomLevelBadge` reset chip and disabled boundary states.
- **Offline JSON import/copy UX:** Added `Import .json` file pickers and `Copy JSON` button in both `#quickDrawer` and Tab 3 while preserving raw textarea content and `DRAFT_KEY`.
- **3D chassis axles & detachable wheels:** Fixed bare axles on both long sides of `chassis-2x6`, optional `wheels: { left, right }` per-side mounting, separate `wheel` inventory tracking, automatic `groundLift`, and axle clearance zone validation.
- **Deterministic running-bond packer retries:** Reduced orphan `1×1` holes on large solid layers.

### Fixed
- **Stud & wheel z-order:** Promoted exposed studs, axles, and wheels to independent AABB primitives in `sortPrimitivesExact` with 8-corner screen-space AABB reject and hard owner/eye-side ordering (`0` Kahn cycles across 51 tested angles).
- **Physical dimensions SSOT:** Standardized catalog metrics to `10 mm` pitch, `12 mm` body height, `6 mm` stud height (`18 mm` standalone).

## [1.7.0] - 2026-12-21

### Changed
- Modularized repository into GitHub Pages Web Viewer (`index.html`, `css/`, `data/`, `js/`) and standalone 2-mode lazy-load Gemini Skill (`skills/brick-builder-3d/`).
- Added deterministic build pipeline (`scripts/build_skill.py`), parity/hygiene checker (`scripts/verify_parity.py`), `.nojekyll`, and automated test suite (`tests/`).
- Added `±30%` brick-count flexibility guidance to Gemini Skill docs.

## [1.6.0] - Initial Release
- Single-file offline 3D brick viewer with Minkowski + Kahn sort, Variant A/B colorways, `#invalidJsonCard`, and 3-layer storage.
