# Fluvi HYPOTHESES — ORB R56

Use one question at a time; each has at most three active discriminators. They may coexist. Existing E/H/D IDs and full support/limitations remain in [pinned R56 review](https://github.com/elizerpist/exptv2/blob/b39f22275b48a1f734e3f3842ccf9356280cffc4/docs/FLUVI_ENGINEERING_JOURNAL.md#2026-11-28--r56-reviewer-decision-on-the-r55-handset-test-disabled-ambient-request-and-persistent-unlock-tail). No status is changed by workflow migration.

## D56.1: why is steady ambient ORB absent?

| ID / status | Evidence and limit | Prediction / falsifier |
| --- | --- | --- |
| H56.A1 / PROVEN for exported OFF episode, OPEN for expected ON persistence | E56.5–6: request=false, DISABLED, no prior UI intent logged. | Fresh reopened ON plus same-service same-episode request=true makes OFF explanation inapplicable there; verified ON but false supports mismatch. |
| H56.A2 / OPEN | Earlier DOZE exists but no complete eligible ON gate/material or matched ticket. | ON report separates OFF/UNKNOWN, suspended, awake, WAIT_MATERIAL, eligible DOZE; valid ATTACHED + APP_SUBMITTED on ticket rules out lack of first admission for that ticket. |
| H56.A3 / OPEN | No matched enabled submission or panel output. | Sustained visible ORB with correct ticket weakens suppression for that configuration; still-authorized submit without pixels leaves post-submit presentation open. Separate unrelated outside-ORB content. |

Discriminator: one ON trial D56.1, compare existing OFF, observe 10/60/180 seconds; no new build.

## D56.2: where does ordinary unlock tail arise?

| ID / status | Evidence and limit | Prediction / falsifier |
| --- | --- | --- |
| H55.1 / OPEN, pre-decision contribution | Fast gate/decision and removals, but no independently identified physical onset for this phone. | Valid joined clock bracket showing forbidden destination before decision supports pre-decision delay. If definitely after apply, cannot explain all remaining tail alone. |
| H55.3 / OPEN, post-apply presentation or a different image source | w5 apply returned and callback received; R53 historical recorder showed ORB with destination, not joined A142 panel evidence. | After-apply ORB on independently clear destination for every admissible mapping supports residual post-apply time; layer identity needs own witness. Clear baseline rules out permanent destination ORB, not every transient source. |
| H55.5 / H53.2 / OPEN, acquisition load/ambiguous gesture or destination | Lost sampled rows, canceled scans, optical gaps and no A142 video. Lock dwell isn't delay. | Normal manual-capture-OFF trial, clear destination plus settled locked controls. Persistent overlap weakens capture-only explanation; missing alignment remains unknown, not a pass. |

Discriminator: D56.2 on existing APK. Report optical and software durations separately without a validated join.

## Parked/rejected (do not repeat without new premise)
- H55.2: detector-order implementation proven in code/fixture, sufficiency rejected for actual PUBLIC_NEGATIVE w5; earlier input in other episodes remains possible, but no repeat/reorder on same evidence.
- H55.4: seconds-long timeout or synchronous removal as sufficient cause contradicted on five observed post-decision intervals; reattach/new delayed owner would be a different test, not permission to retune.
- The unsubmitted child-hide explanation refuted for w5 (E56.3), not a universal proof of compositor behavior.
- Retain earlier hypothesis history in the pinned journal. For a new valid result record supporting/contradicting E IDs, change status and next discriminator; two valid failed repairs of the same mechanism require hypothesis reassessment. Keep old hypotheses/history rather than silently discarding them.
