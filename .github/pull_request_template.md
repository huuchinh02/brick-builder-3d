## Summary
Briefly describe the changes made in this PR.

## Checklist
- [ ] Edited only root source files (`data/`, `css/`, `js/`, `index.html`, `skills/brick-builder-3d/*.md`)
- [ ] Ran `python scripts/build_skill.py --zip`
- [ ] Ran `python scripts/verify_parity.py` (all checks pass)
- [ ] Ran `node tests/test_chassis_wheels.mjs`
- [ ] Ran `python tests/test_suite.py` (both `packer` and `viewer.html`)
- [ ] Updated `CHANGELOG.md` and version in `data/brick-catalog.json` if user-facing
