import importlib.util
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("iteration", Path(__file__).with_name("ci-iteration.py"))
ci = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ci)

class ScopeTests(unittest.TestCase):
    def test_isolated_orb(self):
        for p in ["android/wa-lockscreen/src/main/X.kt", "android/app/src/main/kotlin/com/fluvi/app/widget/orb/X.kt", "lib/features/header_orb/presentation/X.dart", "test/features/dashboard/presentation/dashboard_header_orb_material_test.dart"]:
            self.assertEqual(ci.select_scope("auto", [p, "docs/note.md"]), "orb")
    def test_dashboard_core_and_mixed(self):
        self.assertEqual(ci.select_scope("auto", ["lib/features/dashboard/X.dart"]), "dashboard")
        self.assertEqual(ci.select_scope("auto", ["android/fluvi-core/X.kt"]), "core")
        self.assertEqual(ci.select_scope("orb", ["android/wa-lockscreen/X.kt", "lib/features/dashboard/X.dart"]), "shared")
        self.assertEqual(ci.select_scope("orb", ["android/app/build.gradle.kts"]), "shared")
        self.assertEqual(ci.select_scope("auto", ["pubspec.yaml"]), "shared")
        self.assertEqual(ci.select_scope("auto", ["some/unknown.file"]), "shared")
    def test_never_silently_narrow(self):
        self.assertEqual(ci.select_scope("orb", ["lib/core/X.dart"]), "shared")
        self.assertEqual(ci.select_scope("shared", ["android/wa-lockscreen/X.kt"]), "shared")
        self.assertEqual(ci.select_scope("auto", []), "shared")
        self.assertEqual(ci.select_scope("orb", []), "orb") # manual and disclosed
    def test_manual_human_transfer_does_not_build_or_create_artifacts(self):
        root = Path(__file__).resolve().parents[1]
        workflow = (root / ".github/workflows/fluvi-iteration.yml").read_text()
        self.assertIn("if: inputs.lane != 'publish_human'", workflow)
        job = workflow.split("\n  publish-human:\n", 1)[-1]
        self.assertIn("github.event_name == 'workflow_dispatch' && inputs.lane == 'publish_human'", job)
        self.assertNotIn("upload-artifact", job)
        self.assertNotIn("build-human-diagnostic", job)
        self.assertEqual(workflow.count("contents: write"), 1)
        self.assertIn("contents: write", job)
        self.assertIn("persist-credentials: false", job)
        self.assertIn("scripts/publish-human-apk.sh", job)
    def test_human_download_uses_build_commit_and_preserves_rolling_link(self):
        publish = Path(__file__).with_name("publish-human-apk.sh").read_text()
        self.assertIn('name=Fluvi-Human.apk', publish)
        self.assertIn('versioned="Fluvi-Human-${source_sha:0:12}.apk"', publish)
        self.assertLess(publish.index('upload_verified "$versioned"'), publish.index('rename_asset "$old"'))
        self.assertIn('/releases/download/$tag/$versioned', publish)
        self.assertIn('GITHUB_STEP_SUMMARY', publish)
    def test_workflow_gates(self):
        root = Path(__file__).resolve().parents[1]
        fast = (root / ".github/workflows/fluvi-iteration.yml").read_text()
        qualification = (root / ".github/workflows/fluvi-core.yml").read_text()
        trigger = qualification.split("permissions:", 1)[0]
        self.assertIn("  workflow_dispatch:", trigger)
        self.assertNotIn("  push:", trigger)
        self.assertNotIn("  pull_request:", trigger)
        self.assertNotIn("  schedule:", trigger)
        self.assertNotIn("run-dashboard-profile:", fast)
        self.assertIn("github.event_name == 'workflow_dispatch' && inputs.lane != 'checks'", fast)
        self.assertIn("needs.iteration.outputs.wa == 'true'", fast)
        self.assertEqual(fast.count("bash scripts/build-human-diagnostic-apk.sh"), 1)
        self.assertIn("inputs.run_dashboard_profile", qualification)
        self.assertIn("inputs.dashboard_only", qualification)
        self.assertIn("inputs.run_baseline_profile", qualification)
        self.assertNotIn("dashboard-paths:", qualification)
        self.assertNotIn("test-flutter-full:", qualification)
        self.assertNotIn("test-flutter-nightly:", qualification)
if __name__ == "__main__":
    unittest.main()
