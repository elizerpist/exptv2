---
name: fluvi-experiment-admission
description: Decide whether a Fluvi ORB/WA/lockscreen investigation can use existing
  evidence, needs one discriminating measurement, or authorizes a scoped implementation.
  Use before any new candidate or debugging round.
---

# Fluvi experiment admission
- Read root AGENTS.md and the current evidence index: `docs/diagnostics/FLUVI_ACTIVE_DEBUG_STATE.md` on coordination branch `fix/orb-v4-latency-lockscreen`. Use the latest journal entry and cited relevant historical sections; retrieve the exact product SHA and original sources. Do not confuse main, journal, tooling or artifact commits with the tested package.
- Classify `REVIEW_ONLY`, `EVIDENCE_COLLECTION`, `IMPLEMENTATION`, or `BUILD_DELIVERY`. The reviewer owns causal interpretation and repair choice; the coder executes the approved bounded plan. No production edits or APK during evidence-only. A missing measurement is not a failing code test.
- Before approving implementation, require one named hypothesis and falsifier, scoped change, protected milestones and privacy, baseline, the smallest valid control and stop condition. If existing data or installed APK can answer the question, use it first. Multiple plausible causes may coexist; classify unknowns explicitly.
- Do not retry a rejected mechanism or unchanged failed build without a specific new premise or repaired fixture. Limit retries to a documented acquisition problem. Stop on contradictory results and return to reviewer; do not pick a new runtime route. No new authorization, device changes, or permission escalation implied.
- For a small round use one evidence card: symptom/route; product SHA/APK/device/OS/config; source and evidence IDs; hypothesis/prediction/falsifier; control; max attempts; raw artifact; observed result/unknowns; next decision. Use the existing 21-part handoff only for complex implementation or when explicitly requested. Preserve old journal, existing exact contracts and owner acceptance gates.
- R56 is evidence-only on R55; ambient ON and ordinary unlock are separate controls. No another timeout tuning, teardown rewrite, privacy bypass, or APK absent a new reviewer-approved decision.
