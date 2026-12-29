# Fluvi canonical skill inventory

Canonical source: `elizerpist/exptv2` main. Sync only the instruction paths into active coordination/development branches; no runtime merges or modification of tested product SHAs. Repo-local skills are branch-scoped, not equivalent to global ~/.agents/skills. For another branch, first inspect local changes and the main diff; use `git fetch origin main` and copy/restore only the listed non-runtime paths, plus current CI and its scheduling-contract tests where appropriate: `AGENTS.md`, `.agents/skills`, `.agents/SKILLS-INVENTORY.md` and `docs/diagnostics/DEBUG_PROTOCOL.md`, legacy redirects and archive as applicable. Read current ORB `DEBUG_STATE.md`, `HYPOTHESES.md`, `EXPERIMENTS.md` from coordination; never overwrite a newer active case with main's initial copy. Review the diff, retain any legitimate branch-specific rules, record source SHA, and commit separately `[skip ci]`. Never reset workspace or cherry-pick unrelated product history. New cloud/local session should show the same canonical skills after checkout/sync; verify actual discovery. Existing sessions may have already loaded earlier instructions. Global install/settings untouched.

## Why this change
Main had 63 manifests, 44 names: 17 duplicate-name groups (19 excess copies). The root AGENTS embedded the whole structuring-apps body; redundant Antigravity and generic Claude/Factory/Gemini Flutter variants duplicated behavior or prescribed different workflows. Coordination branch only contained two Ponytail skills; no root AGENTS. Archived irrelevant cross-agent variants outside discoverable `.agents/skills/` on main, kept original inventory/checklist as history. Original code, tests, APKs and journal untouched. Ponytail is now optional, same copy in both active branches. Existing project-specific rules prevail.

## Pinned upstream imports
- Perfetto assembled v60.0: https://github.com/google/perfetto/tree/ab05088cfd655acbb44d3807b730b593e110f31d/plugins/perfetto/skills/perfetto (upstream main da6354b20172392171a5008d12c0413ebcdf90ce; Apache-2.0 license).
- Android profiler: https://github.com/android/skills/tree/c3391a1fd07434c7d4e4b34838cbca26e5f569d0/profilers/android-profiler (Apache-2.0).
- OpenAI Android performance and required emulator QA: https://github.com/openai/plugins/tree/e9ae26d8afef9899c8e7cf6b3d50b1755d337cf3/plugins/test-android-apps/skills (upstream plugin manifest retained; emulator skill license retained).
- Matt Pocock codebase-design: https://github.com/mattpocock/skills/tree/558baad362af1352fb24c7998d758ba15ed8d581/skills/engineering/codebase-design (MIT).
- Ponytail existing coordination b39f2227, license preserved. Existing Dart/Flutter license retained. Upstream skills copied with support files, not executed or globally installed; invocation policy narrows overlap. All Fluvi constraints in AGENTS take precedence over generic capture/build instructions.

## Routing
The v4 single-agent `docs/diagnostics/DEBUG_PROTOCOL.md` is the single active debugging workflow; the three case files carry current decisions and results. Old rules/21-part handoffs are optional historical references, not default reads. Repo skill count unchanged.
Existing traces: `perfetto`. New authorized Android captures: explicitly select `android-profiler` or existing repo tooling; `android-performance` and `android-emulator-qa` only when needed. `fluvi-experiment-admission` blocks evidence-to-build drift; `fluvi-physical-latency-analysis` and `fluvi-evidence-index` preserve actual evidence; `fluvi-build-qualification` only for authorized build. No redundant captures or automatic refactors, no guarantee of physical efficacy from skill installation.

## Active repository skills (50 total, 16 explicit-only entries)

| Skill | Mode |
|---|---|
| `android-emulator-qa` | Explicit |
| `android-performance` | Explicit |
| `android-profiler` | Explicit |
| `brainstorming` | Explicit |
| `codebase-design` | Explicit |
| `dart-add-unit-test` | Scoped automatic |
| `dart-build-cli-app` | Scoped automatic |
| `dart-collect-coverage` | Scoped automatic |
| `dart-fix-runtime-errors` | Scoped automatic |
| `dart-generate-test-mocks` | Scoped automatic |
| `dart-migrate-to-checks-package` | Scoped automatic |
| `dart-resolve-package-conflicts` | Scoped automatic |
| `dart-run-static-analysis` | Scoped automatic |
| `dart-setup-ffi-assets` | Scoped automatic |
| `dart-use-ffigen` | Scoped automatic |
| `dart-use-pattern-matching` | Scoped automatic |
| `dart-use-primary-constructors` | Scoped automatic |
| `dispatching-parallel-agents` | Explicit |
| `executing-plans` | Explicit |
| `finishing-a-development-branch` | Explicit |
| `flutter-add-integration-test` | Scoped automatic |
| `flutter-add-widget-preview` | Scoped automatic |
| `flutter-add-widget-test` | Scoped automatic |
| `flutter-apply-architecture-best-practices` | Explicit |
| `flutter-build-responsive-layout` | Scoped automatic |
| `flutter-fix-layout-issues` | Scoped automatic |
| `flutter-implement-json-serialization` | Scoped automatic |
| `flutter-setup-declarative-routing` | Scoped automatic |
| `flutter-setup-localization` | Scoped automatic |
| `flutter-use-http-package` | Scoped automatic |
| `fluvi-build-qualification` | Scoped automatic |
| `fluvi-evidence-index` | Scoped automatic |
| `fluvi-experiment-admission` | Scoped automatic |
| `fluvi-physical-latency-analysis` | Scoped automatic |
| `perfetto` | Scoped automatic |
| `ponytail` | Explicit |
| `ponytail-review` | Explicit |
| `receiving-code-review` | Scoped automatic |
| `requesting-code-review` | Scoped automatic |
| `runtime-performance-auditor` | Explicit |
| `structuring-apps` | Scoped automatic |
| `subagent-driven-development` | Explicit |
| `systematic-debugging` | Scoped automatic |
| `test-driven-development` | Scoped automatic |
| `using-git-worktrees` | Scoped automatic |
| `using-superpowers` | Explicit |
| `verification-before-completion` | Scoped automatic |
| `widget-performance-analyzer` | Explicit |
| `writing-plans` | Explicit |
| `writing-skills` | Scoped automatic |

## Archived variants (original copies preserved on main)

- `flutter-antigravity-flutter-expert`
- `flutter-antigravity-flutter-parallel-agents`
- `flutter-claude-flutter-development`
- `flutter-claude-flutter-expert`
- `flutter-claude-flutter-feature`
- `flutter-claude-flutter-parallel-agents`
- `flutter-factory-flutter-development`
- `flutter-factory-flutter-parallel-agents`
- `flutter-gemini-flutter-parallel-agents`
- `superpowers-antigravity-brainstorming`
- `superpowers-antigravity-dispatching-parallel-agents`
- `superpowers-antigravity-executing-plans`
- `superpowers-antigravity-finishing-a-development-branch`
- `superpowers-antigravity-receiving-code-review`
- `superpowers-antigravity-requesting-code-review`
- `superpowers-antigravity-subagent-driven-development`
- `superpowers-antigravity-superpowers-lab`
- `superpowers-antigravity-systematic-debugging`
- `superpowers-antigravity-test-driven-development`
- `superpowers-antigravity-using-git-worktrees`
- `superpowers-antigravity-using-superpowers`
- `superpowers-antigravity-verification-before-completion`
- `superpowers-antigravity-writing-plans`
- `superpowers-antigravity-writing-skills`

One agent diagnoses, implements and verifies; no mandatory prompt-writer handoff, second agent, or separate review approval. CI scope and explicit full/dashboard lanes: `docs/diagnostics/CI_WORKFLOW.md`. Keep active skills on canonical main and sync only instruction/config paths to new product branches; do not merge legacy coordination runtime into tested product.
