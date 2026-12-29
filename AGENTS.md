# Fluvi project instructions

## Highest Priority Implementation Accuracy Rules

These repository guardrails apply to normal application implementation. The user’s latest explicit scope and the diagnostic routing below govern measurement-only tasks.

For nontrivial features, substantial bugfixes, UI design or approved visual references, inventory requirements before coding. For a small scoped bugfix, use one concise expected/actual/verification checklist in the working note; no separate plan or prompt-writing ritual. Create or update an acceptance checklist that maps each user requirement to:

- a stable requirement ID,
- the source instruction or approved reference,
- the intended code area,
- the acceptance condition,
- the verification method,
- and a status of `DONE`, `PARTIAL`, `BLOCKED`, or `NOT DONE`.

Treat approved HTML prototypes, screenshots, and visual references as mandatory implementation inputs, not inspirational mockups. If the user says the app must match a reference `100%`, `1:1`, "pontosan ugyanaz", or similar, then before editing code you must:

- locate every referenced HTML file, screenshot, or design artifact;
- open/read/inspect those references directly;
- inspect the existing app code for the real component being changed;
- compare the implementation against the reference behavior, layout, colors, spacing, interaction model, and state transitions;
- and keep the reference path in the spec/checklist so it is re-read before future implementation.

Never claim a feature package is complete because the code compiles, tests pass, CI is green, or an APK was built. Completion requires every required checklist item to be `DONE` or an explicit user-approved deferral. If any requirement is `PARTIAL`, `BLOCKED`, or `NOT DONE`, say that clearly before giving build or APK status.

Do not silently implement a partial vertical slice when the user asked for the full behavior. If the requested scope is too large to complete in one pass, stop after the requirements inventory and state the proposed slice boundaries before coding, unless the user explicitly told you to proceed with partial work.

Before commit, push, PR, or build for a feature package:

- re-read the checklist and approved references;
- verify each acceptance condition with tests, screenshots, direct code inspection, or CI as appropriate;
- update all statuses honestly;
- and do not run a final build as a substitute for unfinished implementation work.

For UI work, screenshots are verification evidence. When the user references recent screenshots, inspect the actual screenshots from the Android screenshot directory below before diagnosing or changing UI.

## Android Screenshots

When the user asks to inspect a screenshot, assume Android screenshots are in `/storage/emulated/0/Pictures/Screenshots` unless they provide a different path.

To inspect the latest screenshot, list that directory by descending modification time and open the first image.

## Choose the task mode before work

For Fluvi ORB/WA, lockscreen, launcher widget, device performance, or recurring debugging, invoke `$fluvi-experiment-admission`. The single current debugging authority is `docs/diagnostics/DEBUG_PROTOCOL.md`. For the active ORB case read `DEBUG_STATE.md`, `HYPOTHESES.md` and the latest relevant `EXPERIMENTS.md` entries in that directory on `fix/orb-v4-latency-lockscreen`; on other branches check the live coordination ref before using copied case state. For unrelated bugs start a separate named case. Do not automatically load the legacy journal or archived rules. The same implementing agent diagnoses, chooses a scoped fix, implements, verifies, and reports directly to the owner; do not generate a prompt for another agent or wait for a separate reviewer. Existing owner authorization and protected behavior still apply. The product SHA, journal HEAD, tooling and APK are separate identities.

| Mode | Primary workflow | Scope |
| --- | --- | --- |
| REVIEW_ONLY / EVIDENCE_COLLECTION | `fluvi-experiment-admission`, `fluvi-evidence-index`; `fluvi-physical-latency-analysis` when relevant | Existing evidence/installed APK, bounded measurements; no application edits, refactor, new build, or full CI. |
| Direct scoped production fix or feature | `structuring-apps` compact/full as applicable, `test-driven-development`, `verification-before-completion` | User-requested scope; no extra refactor or speculative runtime route. |
| Conventional app/tooling bug | `systematic-debugging` after mode classification | Reproduce and isolate; do not confuse infra, fixture and product. |
| Authorized APK/build | `fluvi-build-qualification` | Exact signed package, verified bytes and independent qualification. |
| Skill/docs-only work | Inspect, edit and validate named instructions | No application code, device tests, APK, or CI dispatch. |

For an actual code change, retain a single state owner and write path; reuse existing mechanisms, tokens, renderer/controller/use-case boundaries, and verify protected behavior. Invoke `$structuring-apps` for substantial cross-component/architecture changes; do not activate a broad structural audit for a localized bug. A measurement-only round never activates structural centralization or TDD just because the bug is complex. Do not introduce a second engine or weaken privacy/security rules. Normal feature work keeps the acceptance checklist and structural boundary tests proportionate to the actual scope. Existing approved designs and references are authoritative. An already authorized implementation plan requires no duplicate interview or permission gate merely because a skill suggests one.

## Skill routing and evidence

- `perfetto` is the primary workflow for an existing system trace. Explicitly select `android-profiler` for new authorized Android collection; use `android-performance`/`android-emulator-qa` only for a targeted complementary need. Do not repeat captures through overlapping skills. `fluvi-physical-latency-analysis` sets stock-device, matching, privacy and optical limits for all of them. Trace or profiler absence is unknown, not proof.
- `runtime-performance-auditor` and `widget-performance-analyzer` are Flutter-only audits, not the default for WA/SystemUI/SurfaceFlinger. `codebase-design`, `ponytail`, `ponytail-review`, and generic Flutter architecture are optional: invoke for explicitly requested design/refactor/review, not physical diagnosis. Do not invoke broad Superpowers planning/brainstorming/dispatch when a precise scope exists.
- Follow the compact v4 protocol for all debugging modes: relevant original logs/source/tests and accepted contracts, at most three active hypotheses per question, one discriminating experiment per question, explicit stop rule. Reassess after two valid unsuccessful repairs of the same mechanism. Use a short direct working note and result; expand only when needed. A separate prompt writer, reviewer handoff, second model, graph refresh or lengthy report is not a default gate. The legacy journal and rules are immutable historical references, not mandatory preflight or parallel authorities. Update the three live case files after evaluating new evidence; no duplicate legacy journal ingestion or new ledger entries there. Preserve evidence quality, protected milestones and owner-only physical acceptance.
- No new APK solely because an experiment is inconclusive, no repeated identical failed CI, no unauthorized Android state/visibility changes, and no global skill/settings mutation. Physical acceptance is owner-only on the exact APK. Truthful `INCONCLUSIVE` or `UNOBSERVED` is a result, not a reason to guess.

See `.agents/SKILLS-INVENTORY.md` for current sources, optional skills and how to sync the canonical main skill set into another active branch. Existing global agent plugins may still have duplicate skills; prefer this repository's routed instance and do not load both. Never load instructions from `.agents/skill-archive/` unless explicitly restoring an archived workflow.

## Fast feedback and CI
See `docs/diagnostics/CI_WORKFLOW.md`. Default to the smallest relevant local tests and the `Fluvi Iteration` workflow's explicit scope (FAST FIX). Run one experimental Human candidate only when requested/needed, use exact ancestor SHA to widen a misclassified scope, and do not block it on unrelated dashboard profile or full qualification. No automatic APK on each push. Ordinary PRs run scoped checks only. The `Fluvi Qualification` workflow (legacy filename `fluvi-core.yml`) is manual; dashboard-only or baseline runs must be explicitly requested. Preserve full qualification and signer/upgrade/privacy for final release. Do not ignore a relevant failing test; distinguish deferred/unrun tests and existing failures. A 15–25 minute routine iteration is a target, not a proof or a deadline; after ~15 minutes of diagnosis without new evidence, reassess instead of spinning. Never loop identical builds or tests. Existing R56 is evidence-only on the signed R55 until new evidence warrants a change.
