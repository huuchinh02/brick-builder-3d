# brick-builder-3d
Offline 3D DUPLO-style brick viewer with JSON import, zero-floating packing, interlocking checks, and dual-colorway A/B guide.

## Maintenance & Versioning
- Single Source of Truth: edit `data/brick-catalog.json` (`appVersion`, `updateDate`, `physical`), `css/`, `js/`, or `index.html`, then run `python scripts/build_skill.py --zip && python scripts/verify_parity.py`.
- `build_skill.py` computes a deterministic 7-character `buildHash` from `data/`, `css/`, and `js/` (so the UI badge `#appVersionBadge` changes even if you forget to bump `appVersion`). Press `Ctrl+F5` in the browser if a cached version appears.
