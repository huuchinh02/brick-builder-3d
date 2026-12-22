# Contributing to Brick Builder 3D

Thanks for your interest in contributing! This repo has **zero npm/bundler dependencies** and runs directly on GitHub Pages and offline via `file://`.

## Golden Rule: Single Source of Truth

Edit **only root source files**:
- `data/brick-catalog.json` / `data/default-payload.json`
- `css/studio.css`
- `js/*.js` (do **not** edit `js/catalog.generated.js` by hand)
- `index.html`
- `skills/brick-builder-3d/SKILL.md` and `skills/brick-builder-3d/references/*.md`

Do **not** edit `skills/brick-builder-3d/templates/viewer.html` or `skills/brick-builder-3d/references/brick-catalog.json` manually — they are generated automatically.

## Key Invariants

- Use relative `./` asset paths in `index.html` (no leading `/`, no `<script type="module">`, no `fetch('./data/...')`, no external CDN URLs).
- Preserve payload markers `/*__PAYLOAD_START__*/` and `/*__PAYLOAD_END__*/` in `viewer.html`.
- Preserve storage keys: `brick_builder_3d_state_v1`, `brick_builder_3d_draft_v1`, `BRICK_BUILDER_3D_STATE:`.
- Keep `grey` in `COLORS` marked with `"wheelOnly": true`.
- Do not relax `computeConnectivity`.

## Local Checks Before Opening a PR

```bash
# 1. Rebuild generated files, offline viewer.html, and skill zip
python scripts/build_skill.py --zip

# 2. Verify parity, GitHub Pages hygiene, deterministic SHA256 & zip contents
python scripts/verify_parity.py

# 3. Check JS syntax & run tests
node --check js/packer.js js/storage.js js/renderer3d.js js/app.js
node tests/test_chassis_wheels.mjs
python tests/test_suite.py --source js/packer.js --mode packer
python tests/test_suite.py --source skills/brick-builder-3d/templates/viewer.html --mode html
```

## Versioning

When shipping user-facing changes:
1. Update `version`, `appVersion`, and `updateDate` in `data/brick-catalog.json`.
2. Sync `Version` / `Update Date` in `skills/brick-builder-3d/SKILL.md` and `skills/brick-builder-3d/references/payload-schema.md`.
3. Add an entry to `CHANGELOG.md`.
4. Run `python scripts/build_skill.py --zip && python scripts/verify_parity.py`.
