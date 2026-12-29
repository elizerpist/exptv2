#!/usr/bin/env python3
"""Proportionate Fluvi checks. No build/CI dispatch here, no shell interpolation."""
from pathlib import Path
import argparse, os, re, subprocess, sys, time

SCOPES = ("orb", "dashboard", "core", "flutter", "shared")
ROOT = Path.cwd()
def classify(path):
    if path.startswith(("docs/", ".agents/")) or path.endswith(".md") or path == "AGENTS.md":
        return None
    if path.startswith(("android/wa-lockscreen/", "lib/features/header_orb/", "test/features/header_orb/")):
        return "orb"
    if re.search(r"/(?:lockscreen|widget/orb)/", path) or re.search(r"(header_orb|header_widget|lockscreen_capture|r50_lock_screen|keyguard_first_render|dashboard_header_orb|dashboard_orb_).*\.dart$", path):
        return "orb"
    if path.startswith(("lib/features/dashboard/", "test/features/dashboard/", "integration_test/dashboard", "android/app/src/main/kotlin/com/fluvi/app/dashboard/", "android/app/src/test/kotlin/com/fluvi/app/dashboard/")):
        return "dashboard"
    if path.startswith(("android/fluvi-core/", "lib/core/", "test/core/")):
        return "core"
    if path.startswith(("lib/", "test/")) and path.endswith(".dart"):
        return "flutter"
    return "shared"  # build wiring, dependencies, shared native bridges, unknown paths

def select_scope(requested, paths):
    affected = {s for p in paths if (s := classify(p))}
    detected = next(iter(affected)) if len(affected) == 1 else "shared"
    if requested == "auto":
        return detected
    return requested if not affected or affected == {requested} or requested == "shared" else "shared"

def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()

def changed_paths(base):
    if not base:
        return []
    if not re.fullmatch(r"[a-fA-F0-9]{40}", base):
        raise SystemExit("base_sha must be an exact 40-character commit")
    # PRs use the base commit and merge checkout; never trust an arbitrary ref.
    git("rev-parse", "--verify", base + "^{commit}")
    subprocess.run(["git", "merge-base", "--is-ancestor", base, "HEAD"], check=True)
    return git("diff", "--name-only", base, "HEAD").splitlines()

def run(*args, cwd=None):
    begin = time.monotonic()
    print("+", *args, flush=True)
    try:
        subprocess.run(args, cwd=cwd, check=True)
    finally:
        print(f"elapsed {time.monotonic()-begin:.1f}s", flush=True)

def exists(paths):
    return sorted({p for p in paths if (ROOT / p).is_file()})

def files_under(prefix):
    return [str(p.relative_to(ROOT)) for p in (ROOT / prefix).rglob("*_test.dart")]

def flutter_tests(scope, paths, integration):
    changed = [p for p in paths if p.startswith("test/") and p.endswith("_test.dart")]
    # Add direct counterpart of edited source files. For an unmapped change,
    # use the relevant domain suite instead of pretending coverage.
    mapped = ["test/" + p[4:-5] + "_test.dart" for p in paths if p.startswith("lib/") and p.endswith(".dart")]
    mapped = exists(mapped + changed)
    if scope == "orb":
        candidates = [
            "test/features/dashboard/presentation/dashboard_header_orb_material_test.dart",
            "test/core/debug/debug_lockscreen_capture_test.dart",
            "test/boundary/r50_lock_screen_host_boundary_test.dart",
            "test/boundary/keyguard_first_render_architecture_boundary_test.dart",
            "test/boundary/human_diagnostic_apk_delivery_boundary_test.dart",
        ] + files_under("test/features/header_orb")
        candidates += [p for p in files_under("test/app/platform") if re.search(r"orb|header|r50_balance_material", p)]
    elif scope == "dashboard":
        candidates = files_under("test/features/dashboard") if integration or not mapped else mapped
        candidates += [p for p in files_under("test/boundary") if "dashboard" in p]
    elif scope == "core":
        candidates = files_under("test/core") + ["test/boundary/fluvi_boundary_test.dart"]
    elif scope == "flutter":
        candidates = mapped + ["test/boundary/fluvi_boundary_test.dart"]
        if not mapped or integration:
            # Unknown or cross-feature Flutter surface: use the existing
            # curated suite as conservative fallback, not an empty green.
            return None, exists(changed)
    else:
        return None, exists(changed)
    selected = exists(candidates + mapped)
    if not selected:
        raise SystemExit(f"No Flutter tests for {scope} on this source; select correct branch/scope")
    return selected, []

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--scope", choices=("auto", *SCOPES), default="shared")
    parser.add_argument("--base", default="")
    parser.add_argument("--lane", choices=("checks", "fast_fix", "integration"), default="checks")
    parser.add_argument("--plan-only", action="store_true")
    args = parser.parse_args()
    paths = changed_paths(args.base)
    scope = select_scope(args.scope, paths)
    wa = (ROOT / "android/wa-lockscreen/build.gradle.kts").is_file()
    legacy = (ROOT / "android/app/src/test/kotlin/com/fluvi/app/lockscreen").is_dir()
    if scope == "orb" and not wa and not legacy:
        raise SystemExit("No WA/keyguard ORB implementation in this checkout; use the actual product continuation or shared scope.")
    print(f"scope={scope}; requested={args.scope}; lane={args.lane}; changed={len(paths)}; WA={wa}; legacy={legacy}", flush=True)
    paths_to_run, extra = flutter_tests(scope, paths, args.lane == "integration")
    print("Flutter selection:", paths_to_run or "curated fallback", "additional changed tests:", extra, flush=True)
    if args.plan_only:
        return
    run("flutter", "analyze", "--no-fatal-infos")
    if paths_to_run is None:
        run("bash", "scripts/test-fluvi-fast.sh")
        missing = [p for p in extra if p not in Path("scripts/test-fluvi-fast.sh").read_text()]
        if missing:
            run("flutter", "test", *missing)
    else:
        run("flutter", "test", *paths_to_run)
    # Shared/interface changes or integration require broader native checks.
    gradle = ("./gradlew", "--console=plain", "--no-daemon")
    native = ROOT / "android"
    if scope == "shared" or args.lane == "integration":
        run("bash", "scripts/verify-fluvi-boundaries.sh")
        tasks = [":fluvi-core:testDebugUnitTest", ":app:testDebugUnitTest"]
        if wa:
            tasks.append(":wa-lockscreen:testDebugUnitTest")
        run(*gradle, *tasks, cwd=native)
    elif scope == "orb":
        if wa:
            run(*gradle, ":wa-lockscreen:testDebugUnitTest", cwd=native)
            run(*gradle, ":app:testDebugUnitTest", "--tests", "com.fluvi.app.widget.orb.*", cwd=native)
        elif legacy:
            run(*gradle, ":app:testDebugUnitTest", "--tests", "com.fluvi.app.lockscreen.*", "--tests", "com.fluvi.app.widget.orb.*", cwd=native)
    elif scope == "core":
        run(*gradle, ":fluvi-core:testDebugUnitTest", cwd=native)
    elif scope == "dashboard":
        # Native dashboard owners, not unrelated WA/emulator cases.
        run(*gradle, ":app:testDebugUnitTest", "--tests", "com.fluvi.app.dashboard.*", cwd=native)
    if out := os.getenv("GITHUB_OUTPUT"):
        with open(out, "a") as f:
            f.write(f"scope={scope}\nwa={'true' if wa else 'false'}\n")
    print("Targeted checks passed; this is not physical validation.", flush=True)

if __name__ == "__main__":
    main()
