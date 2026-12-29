# Fluvi DEBUG_STATE — ORB / R56

**Reviewed evidence checkpoint:** 2026-11-28, coordination `b39f22275b48a1f734e3f3842ccf9356280cffc4`. Workflow migration: 2026-12-29, not a new experiment. Active coordination: `fix/orb-v4-latency-lockscreen`. Verify the current branch head and latest EXPERIMENTS entry before using this snapshot. Main carries an initial copy; do not overwrite newer live coordination state.

## Current decision
**EVIDENCE_COLLECTION — D56.1 (ambient ON) and D56.2 (ordinary unlock OFF)**. Existing signed R55 only. No repair, APK, CI or production changes selected. Owner reports ORB absent when screen is dark and roughly 2 seconds late disappearing at unlock. Ordinary W-HIDE physically rejected. Exact optical latency, cause, and enabled steady ambient behavior remain unobserved.

## Authoritative tested identities
- Product `implement/r55-wa-early-withdrawal` @ `1e15c448de5344825c4560b51d0f48e1204f3c46`; full HUMAN `com.fluvi.app` 0.1.6 (8).
- Delivered APK SHA-256 `5f9c3bafd22491b4e8db925f12a1e8e7ef9ab1186f1e6c4529bc057fbac26b4c`; signed upgrade established, independent installed-byte digest not in owner report.
- Device Nothing Phone (2a), A142/API 37; matched capture configuration/owner/clock identity in E56.1–6. Four checksum-verified owner reports; private frozen snapshot hash `102b53b586a1f8a860f447ed4650cf2cade29bf22ca6d1b69f87d5ecc7c4108e`. Do not export private raw material.
- [Exact R56 review / original evidence and full experiment contract](https://github.com/elizerpist/exptv2/blob/b39f22275b48a1f734e3f3842ccf9356280cffc4/docs/FLUVI_ENGINEERING_JOURNAL.md#2026-11-28--r56-reviewer-decision-on-the-r55-handset-test-disabled-ambient-request-and-persistent-unlock-tail); [protected milestones](https://github.com/elizerpist/exptv2/blob/b39f22275b48a1f734e3f3842ccf9356280cffc4/MILESTONE_COMMITS.md); [R55 source](https://github.com/elizerpist/exptv2/commit/1e15c448de5344825c4560b51d0f48e1204f3c46).

## PROVEN within reviewed scope
- E56.2–3: five unique ordinary withdrawals; decision → first remove return 11.512–22.137 ms. w5 child apply returned +0.741 ms, commit callback +29.075 ms, observed PUBLIC_NEGATIVE winner. These are software durations only. No joined physical endpoints.
- E56.4: type-first classifier zero roots/children on matched fixture; it did not win actual w5. Do not repeat classifier reorder or timeout A/B without new evidence.
- E56.5–6: exported ambient request false/DISABLED. Earlier DOZE samples are not matched enabled submission. The owner report does not prove a specific enabled-case failure.
- R55 implementation/delivery/signed update recorded; CI mixed (core/curated Flutter/build passed; full Flutter, host, dashboard/material qualification failures retained). No claim that all tests or panel acceptance pass.

## OPEN and protected
See [HYPOTHESES](HYPOTHESES.md) for active sets and archived reject ledger. Pre-decision vs post-apply vs measurement/destination effects not isolated. R51 owner-approved WA entrance fade, historical R22.4 fast hide and R41 wake plus dashboard and privacy behavior remain protected. Historical API35 evidence is not current API37/10 ms proof. Preserve data/binding, mask/plain BOTH sizes, palette, location, separate ambient and launcher routes, shade and credentials.

## Next action
Run the two separately labeled experiments in [EXPERIMENTS](EXPERIMENTS.md#d561--ambient-on--pending); one ON hold with Copy before a second redark; one ordinary manual capture-OFF unlock with ambient OFF, independent clear destination and same-trial Copy; external video if available. No further settings change, product patch, rebuild or full CI for these trials. The implementing agent interprets resulting evidence; a valid owner rejection needs no precision video. Physical targets and controls unchanged.

**PHYSICAL VALIDATION — PENDING, USER ONLY.** Update this file only after inspecting new evidence; no physical progress inferred from documentation migration.
