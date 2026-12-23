"""Parity, GitHub Pages hygiene, zero-CDN, and deterministic build verifier."""

import hashlib
import json
import os
import re
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SKILL_DIR = ROOT / "skills" / "brick-builder-3d"
VIEWER_HTML = SKILL_DIR / "templates" / "viewer.html"
DIST_ZIP = ROOT / "dist" / "brick-builder-3d.zip"


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def exact_case_exists(base: Path, rel_path: str) -> bool:
    """Verify exact case-sensitive path match on Windows (prevents Linux GitHub Pages 404)."""
    parts = [p for p in rel_path.replace("\\", "/").split("/") if p and p != "."]
    cur = base
    for part in parts:
        try:
            entries = os.listdir(cur)
        except OSError:
            return False
        if part not in entries:
            return False
        cur = cur / part
    return cur.exists()


def main():
    errors = []
    warnings = []

    def check(cond, ok_msg, err_msg):
        if cond:
            print(f"[PASS] {ok_msg}")
        else:
            print(f"[FAIL] {err_msg}")
            errors.append(err_msg)

    # 1. GitHub Pages root files
    check(exact_case_exists(ROOT, ".nojekyll"), ".nojekyll exists at root", "Missing .nojekyll at root")
    check(exact_case_exists(ROOT, "index.html"), "index.html exact lowercase exists", "Missing lowercase index.html")

    gi = (ROOT / ".gitignore").read_text(encoding="utf-8") if (ROOT / ".gitignore").exists() else ""
    check("dist/" in gi, ".gitignore excludes dist/", ".gitignore missing dist/ entry")

    # 2. index.html href/src hygiene & case sensitivity
    index_text = (ROOT / "index.html").read_text(encoding="utf-8")
    refs = re.findall(r"""(?:href|src)\s*=\s*["']([^"']+)["']""", index_text, flags=re.I)
    check(len(refs) >= 6, f"Found {len(refs)} asset references in index.html", f"Unexpectedly few refs in index.html: {refs}")
    for ref in refs:
        if ref.startswith("#"):
            continue
        check(ref.startswith("./"), f"Relative ./ path: {ref}", f"Non-relative or absolute path in index.html: {ref}")
        check(exact_case_exists(ROOT, ref), f"Case-exact file exists: {ref}", f"Case mismatch or missing file on disk: {ref}")

    check(not re.search(r"""<script[^>]+type\s*=\s*["']module["']""", index_text, flags=re.I),
          "Zero <script type=\"module\"> in index.html", "Found forbidden ES module script in index.html")
    check(not re.search(r"""fetch\s*\(\s*['"]\./data/""", index_text, flags=re.I),
          "Zero fetch('./data/...') in index.html", "Found forbidden fetch('./data/...') in index.html")

    # 3. Zero external CDN URLs across root web files + bundled viewer.html
    scan_files = [ROOT / "index.html", VIEWER_HTML]
    for sub in ("css", "js"):
        scan_files.extend(sorted((ROOT / sub).glob("*")))
    cdn_hits = []
    for f in scan_files:
        if not f.is_file():
            continue
        txt = f.read_text(encoding="utf-8", errors="replace")
        for m in re.findall(r"""(?:src|href|@import\s+url\()\s*[='"\(]*\s*(https?://[^'")\s]+)""", txt, flags=re.I):
            cdn_hits.append((f.relative_to(ROOT).as_posix(), m))
        if f.suffix == ".js" and re.search(r"""fetch\s*\(\s*['"]\./data/""", txt):
            errors.append(f"Forbidden fetch('./data/...') in {f.relative_to(ROOT)}")
    check(len(cdn_hits) == 0, "Zero external CDN URLs in index.html, css/, js/, viewer.html", f"External CDN URLs found: {cdn_hits}")

    # 4. Catalog parity across data/, references/, catalog.generated.js, viewer.html
    root_cat = (ROOT / "data" / "brick-catalog.json").read_text(encoding="utf-8").replace("\r\n", "\n")
    skill_cat = (SKILL_DIR / "references" / "brick-catalog.json").read_text(encoding="utf-8").replace("\r\n", "\n")
    check(root_cat == skill_cat, "data/brick-catalog.json == skills/.../references/brick-catalog.json",
          "Catalog JSON out of sync between data/ and skills/.../references/")

    cat_obj = json.loads(root_cat)
    gen_js = (ROOT / "js" / "catalog.generated.js").read_text(encoding="utf-8")
    viewer_text = VIEWER_HTML.read_text(encoding="utf-8")
    check("window.BRICK_CATALOG_DATA" in gen_js, "js/catalog.generated.js exposes window.BRICK_CATALOG_DATA",
          "js/catalog.generated.js missing window.BRICK_CATALOG_DATA")
    for color_key in cat_obj["colors"].keys():
        if color_key not in viewer_text:
            errors.append(f"viewer.html missing color key: {color_key}")
    for brick_type in cat_obj["catalog"].keys():
        if brick_type not in viewer_text:
            errors.append(f"viewer.html missing catalog type: {brick_type}")
    check("grey" in cat_obj["colors"] and cat_obj["colors"]["grey"].get("wheelOnly") is True,
          "grey preserved in COLORS with wheelOnly=true", "grey missing or not marked wheelOnly in catalog")

    # 5. Payload markers in viewer.html
    check("/*__PAYLOAD_START__*/" in viewer_text and "/*__PAYLOAD_END__*/" in viewer_text,
          "Payload markers present in viewer.html", "Missing /*__PAYLOAD_START__*/ or /*__PAYLOAD_END__*/ in viewer.html")

    # 6. Storage keys preserved
    for token in ("brick_builder_3d_state_v1", "brick_builder_3d_draft_v1", "BRICK_BUILDER_3D_STATE:"):
        check(token in viewer_text, f"Storage invariant preserved: {token}", f"Missing storage key in viewer.html: {token}")

    # 6b. Version, buildHash, #appVersionBadge & stale 7 mm / 0.7 / 19 mm checks
    app_ver = cat_obj.get("appVersion") or cat_obj.get("version") or ""
    upd_date = cat_obj.get("updateDate") or ""
    skill_md_text = (SKILL_DIR / "SKILL.md").read_text(encoding="utf-8")
    check(bool(app_ver) and bool(upd_date),
          f"data/brick-catalog.json declares appVersion={app_ver}, updateDate={upd_date}",
          "Missing appVersion or updateDate in data/brick-catalog.json")
    check(f'"appVersion": "{app_ver}"' in gen_js and f'"updateDate": "{upd_date}"' in gen_js,
          "js/catalog.generated.js matches appVersion & updateDate",
          "js/catalog.generated.js appVersion/updateDate mismatch")
    check(f'"appVersion": "{app_ver}"' in viewer_text and f'"updateDate": "{upd_date}"' in viewer_text,
          "viewer.html matches appVersion & updateDate",
          "viewer.html appVersion/updateDate mismatch")
    check(f"Version:** {app_ver}" in skill_md_text and f"Update Date:** {upd_date}" in skill_md_text,
          "SKILL.md matches Version & Update Date",
          "SKILL.md Version/Update Date mismatch")
    m_hash = re.search(r'"buildHash":\s*"([0-9a-f]{7})"', gen_js)
    check(bool(m_hash) and f'"buildHash": "{m_hash.group(1)}"' in viewer_text,
          f"Deterministic 7-char buildHash synced: {m_hash.group(1) if m_hash else 'MISSING'}",
          "buildHash missing, invalid, or out of sync between catalog.generated.js and viewer.html")
    check('id="appVersionBadge"' in index_text and 'id="appVersionBadge"' in viewer_text,
          "#appVersionBadge present in index.html and viewer.html",
          "Missing #appVersionBadge in index.html or viewer.html")

    phys = cat_obj.get("physical") or {}
    check(phys.get("studHeightMm") == 6 and phys.get("standaloneHeightMm") == 18 and phys.get("explodeGapRatio") == 0.85,
          "data/brick-catalog.json physical updated to 12/6/18 mm & explodeGap=0.85",
          f"Unexpected physical metadata: {phys}")

    stale_patterns = [
        (r"studH\s*=\s*0\.7\b", "stale studH = 0.7"),
        (r"studHeightMm[\"']?\s*[:=]\s*7\b", "stale studHeightMm: 7"),
        (r"standaloneHeightMm[\"']?\s*[:=]\s*19\b", "stale standaloneHeightMm: 19"),
        (r"\b7\s*mm\b", "stale '7 mm'"),
        (r"\b19\s*mm\b", "stale '19 mm'"),
    ]
    stale_targets = [ROOT / "js" / "renderer3d.js", ROOT / "data" / "brick-catalog.json", SKILL_DIR / "SKILL.md"]
    stale_targets.extend(sorted((SKILL_DIR / "references").glob("*")))
    stale_hits = []
    for stf in stale_targets:
        if not stf.is_file():
            continue
        st_txt = stf.read_text(encoding="utf-8", errors="replace")
        for pat, desc in stale_patterns:
            if re.search(pat, st_txt):
                stale_hits.append((stf.relative_to(ROOT).as_posix(), desc))
    check(len(stale_hits) == 0,
          "Zero stale 0.7 / 7 mm / 19 mm constants in renderer3d.js, catalog, and skill docs",
          f"Stale constants found: {stale_hits}")

    # 7. SKILL.md router budget check
    skill_md_path = SKILL_DIR / "SKILL.md"
    skill_bytes = skill_md_path.read_bytes()
    skill_lines = len(skill_bytes.decode("utf-8").splitlines())
    check(40 <= skill_lines <= 75, f"SKILL.md line budget OK ({skill_lines} lines)",
          f"SKILL.md line count out of budget: {skill_lines} (expected 40..75)")
    check(len(skill_bytes) <= 5120, f"SKILL.md byte budget OK ({len(skill_bytes):,} bytes)",
          f"SKILL.md too large: {len(skill_bytes):,} bytes (>5120)")

    # 8. Deterministic build check (run build_skill.py --zip twice)
    subprocess.run([sys.executable, str(ROOT / "scripts" / "build_skill.py"), "--zip"], check=True, cwd=str(ROOT), capture_output=True)
    h1_viewer = sha256_file(VIEWER_HTML)
    h1_zip = sha256_file(DIST_ZIP)
    subprocess.run([sys.executable, str(ROOT / "scripts" / "build_skill.py"), "--zip"], check=True, cwd=str(ROOT), capture_output=True)
    h2_viewer = sha256_file(VIEWER_HTML)
    h2_zip = sha256_file(DIST_ZIP)
    check(h1_viewer == h2_viewer, f"Deterministic viewer.html SHA256: {h1_viewer[:16]}",
          f"Non-deterministic viewer.html: {h1_viewer} != {h2_viewer}")
    check(h1_zip == h2_zip, f"Deterministic zip SHA256: {h1_zip[:16]}",
          f"Non-deterministic zip: {h1_zip} != {h2_zip}")

    # 9. Zip contents check (must contain ONLY skills/brick-builder-3d/ internals)
    forbidden_prefixes = ("tests/", "scripts/", "js/", "css/", "data/", ".git/", "dist/", "skills/")
    allowed_exts = (".md", ".json", ".html")
    with zipfile.ZipFile(DIST_ZIP, "r") as zf:
        names = zf.namelist()
    bad_entries = [n for n in names if n.startswith(forbidden_prefixes)]
    bad_exts = [n for n in names if not n.lower().endswith(allowed_exts)]
    check(len(bad_entries) == 0, f"Zip clean ({len(names)} files): {names}",
          f"Zip contains forbidden root paths: {bad_entries}")
    check(len(bad_exts) == 0, "Zip contains only Gemini-compatible files (.md, .json, .html)",
          f"Zip contains disallowed file extensions: {bad_exts}")
    check("SKILL.md" in names and "templates/viewer.html" in names and "references/brick-catalog.json" in names,
          "Zip contains SKILL.md, templates/viewer.html, references/brick-catalog.json",
          f"Zip missing expected skill files: {names}")

    if warnings:
        print("\nWarnings:")
        for w in warnings:
            print(f"  - {w}")

    if errors:
        print(f"\nVERIFY FAILED ({len(errors)} error(s))")
        sys.exit(1)
    print("\nALL PARITY & GITHUB PAGES CHECKS PASSED!")


if __name__ == "__main__":
    main()
