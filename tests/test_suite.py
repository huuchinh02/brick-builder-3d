"""Phase 1/2 QA test runner & baseline parity auditor for brick-builder-3d."""

import argparse
import json
import os
import re
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT / "tests") not in sys.path:
    sys.path.insert(0, str(ROOT / "tests"))

from generate_cases import generate_all


def file_metrics(path: Path):
    if not path.exists():
        return {"exists": False, "bytes": 0, "lines": 0, "est_tokens": 0}
    data = path.read_bytes()
    text = data.decode("utf-8", errors="replace")
    return {
        "exists": True,
        "bytes": len(data),
        "lines": len(text.splitlines()),
        "est_tokens": round(len(data) / 4),
    }


def run_harness(source, mode, catalog, payload_stdin=None, dump_meta=False):
    cmd = ["node", str(ROOT / "tests" / "run_js_harness.mjs"), "--source", str(source), "--mode", mode]
    if catalog:
        cmd.extend(["--catalog", str(catalog)])
    if dump_meta:
        cmd.append("--dump-meta")
    proc = subprocess.run(
        cmd,
        input=json.dumps(payload_stdin) if payload_stdin is not None else None,
        text=True,
        encoding="utf-8",
        capture_output=True,
        cwd=str(ROOT),
        check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"Harness failed (rc={proc.returncode}):\nSTDERR:\n{proc.stderr}\nSTDOUT:\n{proc.stdout}")
    return json.loads(proc.stdout)


def check_parity_and_baseline(html_path: Path, meta: dict):
    text = html_path.read_text(encoding="utf-8", errors="replace")
    colors = meta["COLORS"]
    catalog = meta["CATALOG"]

    findings = []
    # 1. Every CATALOG allowed color exists in COLORS
    missing_colors = []
    for t, info in catalog.items():
        for c in info.get("allowed", []):
            if c not in colors:
                missing_colors.append((t, c))
    if missing_colors:
        findings.append(f"FAIL: CATALOG references undefined COLORS: {missing_colors}")
    else:
        findings.append("OK: All CATALOG[*].allowed colors exist in COLORS.")

    # 2. Check colors in COLORS unused in any CATALOG allowed
    all_allowed = {c for info in catalog.values() for c in info.get("allowed", [])}
    unused_colors = sorted(set(colors.keys()) - all_allowed)
    if unused_colors:
        findings.append(f"WARN: Colors in COLORS excluded from all CATALOG[*].allowed: {unused_colors}")

    # 3. Check supCount policy mismatch between packLevelOnce and buildFixPrompt
    blocks_sup0 = "if (z > 0 && supCount === 0) continue;" in text
    prompt_claims_sup2 = "tựa tối thiểu 2 nút lên tầng z - 1" in text
    if blocks_sup0 and prompt_claims_sup2:
        findings.append("WARN: Policy mismatch — packLevelOnce only blocks supCount === 0 (warns on sup === 1), while buildFixPrompt claims >= 2 studs required.")

    # 4. Payload markers
    has_start = "/*__PAYLOAD_START__*/" in text
    has_end = "/*__PAYLOAD_END__*/" in text
    findings.append(f"{'OK' if (has_start and has_end) else 'FAIL'}: Payload markers start={has_start}, end={has_end}.")

    # 5. External CDN check
    ext_urls = re.findall(r"""(?:src|href)\s*=\s*["'](https?://[^"']+)["']""", text, flags=re.I)
    if ext_urls:
        findings.append(f"FAIL: External CDN URLs found: {ext_urls}")
    else:
        findings.append("OK: Zero external CDN src/href URLs in HTML.")

    # 6. Storage keys check
    for key_label, val in [
        ("STATE_KEY", meta.get("STATE_KEY")),
        ("DRAFT_KEY", meta.get("DRAFT_KEY")),
        ("WIN_NAME_PREFIX", meta.get("WIN_NAME_PREFIX")),
    ]:
        findings.append(f"INFO: {key_label} = {val}")

    # 7. Baseline file stats
    stats_paths = [
        "index.html",
        "README.md",
        "SKILL.md",
        "skills/brick-builder-3d/SKILL.md",
        "skills/brick-builder-3d/references/brick-catalog.json",
        "skills/brick-builder-3d/references/payload-schema.md",
        "skills/brick-builder-3d/references/mode-json.md",
        "skills/brick-builder-3d/references/mode-viewer.md",
        "skills/brick-builder-3d/templates/viewer.html",
    ]
    file_stats = {p: file_metrics(ROOT / p) for p in stats_paths}
    return findings, file_stats


def evaluate_results(results):
    by_cat = defaultdict(list)
    timings = []
    total_silent_snaps = 0
    total_grey_boxes = 0
    invariant_failures = []

    perm_groups = defaultdict(list)
    malformed_rows = []
    sort_rows = []
    fix_prompt_samples = []

    for r in results:
        cat = r["category"]
        if r["kind"] == "pack":
            if r.get("error"):
                by_cat[cat].append((r["id"], False, r["error"]))
                invariant_failures.append(f"{r['id']}: exception {r['error']}")
                continue
            for lv in r["levels"]:
                timings.append(lv["elapsedMs"])
                total_silent_snaps += lv["silentSnapCount"]
                total_grey_boxes += lv["greyOrInvalidBoxCount"]

                # Core invariants
                inv_ok = (
                    lv["overlapErrors"] == 0
                    and lv["sup0"] == 0
                    and lv["catalogCheck"]["badType"] == 0
                    and lv["catalogCheck"]["badColor"] == 0
                    and lv["auditA"]["prepSum"] == lv["brickCount"]
                    and lv["auditA"]["stepSum"] == lv["brickCount"]
                    and lv["variantB"]["ok"]
                )
                if not inv_ok:
                    invariant_failures.append(
                        f"{r['id']}[{lv['levelId']}]: overlap={lv['overlapErrors']} sup0={lv['sup0']} "
                        f"cat={lv['catalogCheck']} auditA={lv['auditA']} varB={lv['variantB']}"
                    )

                if cat.startswith("perm:"):
                    perm_groups[cat].append(lv)
                    by_cat[cat].append((r["id"], not lv["linkFailure"], None))
                else:
                    by_cat[cat].append((r["id"], not lv["linkFailure"], lv))

                if lv["linkFailure"] and lv.get("fixPrompt") and len(fix_prompt_samples) < 8:
                    fix_prompt_samples.append((r["id"], lv["fixPrompt"]))

        elif r["kind"] == "malformed":
            malformed_rows.append(r)
            ok = True
            if r["id"] == "mal_fenced_markdown":
                ok = not r["threw"] and r.get("brickCount", 0) > 0
            elif r["id"] in ("mal_empty", "mal_whitespace", "mal_invalid_syntax", "mal_missing_levels", "mal_levels_empty", "mal_levels_null_elem", "mal_boxes_null_elem"):
                ok = r["threw"]
            by_cat[cat].append((r["id"], ok, r))

        elif r["kind"] == "sort3d":
            sort_rows.append(r)
            by_cat[cat].append((r["id"], r.get("ok", True), r))

    return {
        "by_cat": by_cat,
        "timings": timings,
        "total_silent_snaps": total_silent_snaps,
        "total_grey_boxes": total_grey_boxes,
        "invariant_failures": invariant_failures,
        "perm_groups": perm_groups,
        "malformed_rows": malformed_rows,
        "sort_rows": sort_rows,
        "fix_prompt_samples": fix_prompt_samples,
    }


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser()
    parser.add_argument("--source", default="index.html")
    parser.add_argument("--mode", default="html", choices=["html", "packer"])
    parser.add_argument("--catalog", default="js/catalog.generated.js")
    parser.add_argument("--json-out", default="")
    args = parser.parse_args()

    source_path = ROOT / args.source
    meta_dump = run_harness(args.source, args.mode, args.catalog, dump_meta=True)
    meta = meta_dump["meta"]

    print("=" * 72)
    print(f"BRICK BUILDER 3D TEST SUITE — source={args.source} mode={args.mode}")
    print("=" * 72)

    if args.mode == "html":
        findings, file_stats = check_parity_and_baseline(source_path, meta)
        print("\n[1] Parity Check:")
        for f in findings:
            print(f"  - {f}")
        print("\n[2] File Size Baseline (bytes / lines / ~tokens):")
        for p, st in file_stats.items():
            if st["exists"]:
                print(f"  - {p}: {st['bytes']:,} bytes | {st['lines']:,} lines | ~{st['est_tokens']:,} tokens")
            else:
                print(f"  - {p}: (not present yet)")

    cases = generate_all(meta["DEFAULT_MODEL_PAYLOAD"])
    run_out = run_harness(args.source, args.mode, args.catalog, payload_stdin=cases)
    ev = evaluate_results(run_out["results"])

    print(f"\n[3] Category Pass/Fail (total cases: {len(cases)}):")
    for cat in sorted(ev["by_cat"].keys()):
        items = ev["by_cat"][cat]
        passed = sum(1 for _, ok, _ in items if ok)
        print(f"  - {cat:28s}: {passed:3d}/{len(items):3d} pass")

    print("\n[4] Permutation Stability:")
    for pcat in sorted(ev["perm_groups"].keys()):
        lvs = ev["perm_groups"][pcat]
        n = len(lvs)
        pass_n = sum(1 for lv in lvs if not lv["linkFailure"])
        comps = [lv["componentCount"] for lv in lvs]
        bricks = [lv["brickCount"] for lv in lvs]
        orphans = [lv["prunedOrphans"] for lv in lvs]
        snaps = [lv["silentSnapCount"] for lv in lvs]
        print(
            f"  - {pcat:28s}: {pass_n}/{n} ({pass_n*100/n:.1f}%) | "
            f"comps={min(comps)}..{max(comps)} | bricks={min(bricks)}..{max(bricks)} | "
            f"orphans={min(orphans)}..{max(orphans)} | snaps={min(snaps)}..{max(snaps)}"
        )

    print("\n[5] Detailed Non-Permutation Pack Cases:")
    for cat in ("golden", "topology", "color_variantb"):
        for cid, ok, lv in ev["by_cat"].get(cat, []):
            if not isinstance(lv, dict):
                print(f"  - {cid:32s}: EXCEPTION {lv}")
                continue
            status = "PASS" if ok else "FAIL"
            print(
                f"  - [{status}] {cid:30s} | bricks={lv['brickCount']:3d} layers={lv['layers']} "
                f"comps={lv['componentCount']} det={lv['detachedCount']} orph={lv['prunedOrphans']} "
                f"disc={lv['prunedDisconnected']} sup1={lv['sup1']} snap={lv['silentSnapCount']} "
                f"grey={lv['greyOrInvalidBoxCount']} over={lv['overBudget']} chErr={len(lv['chassisIssues'])} "
                f"t={lv['elapsedMs']}ms lock={lv['interlock']['lockedLayers']}/{lv['interlock']['totalTransitions']}"
            )
            if lv["silentSnaps"]:
                print(f"       snaps: {lv['silentSnaps'][:5]}")

    print("\n[6] Malformed JSON Fuzzing:")
    for r in ev["malformed_rows"]:
        if r["threw"]:
            print(f"  - [THREW:{r['stage']:9s}] {r['id']:28s} | {r.get('error', '')} | bytes={r.get('payloadBytes', 0)}")
        else:
            print(
                f"  - [PACKED         ] {r['id']:28s} | validFn={r.get('isValidByFn')} bricks={r.get('brickCount')} "
                f"linkFail={r.get('linkFailure')} orph={r.get('prunedOrphans')} snap={r.get('silentSnapCount')} "
                f"t={r.get('elapsedMs')}ms bytes={r.get('payloadBytes', 0)}"
            )

    print("\n[7] Sort3D Smoke Check:")
    for r in ev["sort_rows"]:
        if r.get("skipped"):
            print(f"  - {r['id']}: SKIPPED ({r['reason']})")
        else:
            max_t = max(a["elapsedMs"] for a in r["angleResults"])
            print(f"  - {r['id']:28s}: ok={r['ok']} bricks={r['brickCount']} angles={len(r['angleResults'])} max_t={max_t}ms")

    print("\n[8] Core Invariants & Performance:")
    t_avg = sum(ev["timings"]) / len(ev["timings"]) if ev["timings"] else 0
    t_max = max(ev["timings"]) if ev["timings"] else 0
    print(f"  - packLevel runs: {len(ev['timings'])} | avg={t_avg:.2f}ms | max={t_max:.2f}ms")
    print(f"  - total silent color snaps: {ev['total_silent_snaps']}")
    print(f"  - total grey/invalid box colors: {ev['total_grey_boxes']}")
    print(f"  - hard invariant failures: {len(ev['invariant_failures'])}")
    for msg in ev["invariant_failures"][:10]:
        print(f"      * {msg}")

    if ev["fix_prompt_samples"]:
        print("\n[9] Sample buildFixPrompt Outputs (first 3 failed cases):")
        for cid, fp in ev["fix_prompt_samples"][:3]:
            print(f"--- {cid} ---")
            print(fp)

    if args.json_out:
        out_path = Path(args.json_out)
        out_path.write_text(json.dumps(run_out, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"\nSaved raw JSON results to {out_path}")


if __name__ == "__main__":
    main()
