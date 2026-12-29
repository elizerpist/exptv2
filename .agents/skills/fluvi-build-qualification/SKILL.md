---
name: fluvi-build-qualification
description: Classify Fluvi Android build/CI/fixture failures and verify an authorized
  candidate APK delivery without conflating physical acceptance. Use for explicit
  build or test-delivery work, not measurement-only.
---

# Fluvi build qualification
Use the existing project build/signing path, following approved exact-source plan. `EVIDENCE_COLLECTION` is NO NEW APK unless separately approved. Distinguish toolchain/runner failure, fixture/acquisition failure, code test failure, product regression, and unobserved physical outcome. Do not rerun unchanged full CI for an unchanged cause. Record baseline and candidate, exact command and evidence. A valid partial candidate may be delivered for owner testing under the existing explicit authorization; label experimental and cite any failures. Ordinary release/promotion requirements remain intact.
- Verify exact product commit, signed full com.fluvi.app artifact, version, ABI, real payload, SHA-256, byte count and signer compatibility on independently retrieved bytes; do not uninstall or wipe user data. Preserve existing immutable URLs and old evidence. Native/Flutter/core tests and dashboard protected milestones are independent from passing build and physical acceptance.
- Prefer established GitHub Release attachments for new approved APKs, when available. Do not move or purge existing LFS objects, overwrite immutable artifacts, buy storage or change budget. Check actual LFS usage before new LFS transfers. No publish or dispatch for skill/instruction-only changes.
- Report implementation, automated qualification, verified downloadable artifact, and physical acceptance separately. If a signed profile APK is available for a requested diagnostic experiment, a pending physical test is not a reason to block delivery; privacy risks require explicit disclosure and safe demo data. Final physical status remains `PHYSICAL VALIDATION — PENDING, USER ONLY` until exact APK owner acceptance.

- For routine authorized iteration use `Fluvi Iteration` and the relevant scope; the candidate is experimental, not released/signed merely by CI. Do not run A–K dashboard profiles or full qualification for unrelated local fixes. Use existing candidate bytes for subsequent relevant device checks, no duplicate APK build. One agent handles diagnosis, fix and check; final release still requires the explicit `Fluvi Qualification` gates, independent signer/upgrade/package identity and owner physical acceptance.
