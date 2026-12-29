---
name: fluvi-evidence-index
description: Maintain and consult compact active Fluvi debugging state while preserving
  the engineering journal and immutable raw evidence; use when reviewing or handing
  off a new round.
---

# Fluvi evidence index
Use `docs/diagnostics/FLUVI_ACTIVE_DEBUG_STATE.md` on coordination branch. Check source head and latest journal heading before using it. Update only with reviewed facts; if stale, read changed entries and trace exact relevant predecessors. Full journal is a historical archive; do not truncate or rewrite it. No repeated full-journal ingestion for a scoped round unless relevant lineage cannot otherwise be resolved or user requests it. Read applicable current policy and pertinent original evidence, not summaries alone.
- Keep exact tested SHA/package/APK hash and signer status, owner/episode/device/OS/config, frozen input hashes, source/graph/trace coverage, E/H/D ledger, falsified/weak/open hypotheses, and protected milestones. Label source, runtime, optical and causal statements. Never count duplicates or merge mismatched episodes/timebases. Do not copy private raw traces or phone data into public Git.
- At the end update the active index and append new evidence to the coordination journal, maintaining prior history. No new build, app edit or checkout reset solely to index. Use concise links instead of copying old contracts. Keep reviewer and coder roles distinct; report missing evidence truthfully.
