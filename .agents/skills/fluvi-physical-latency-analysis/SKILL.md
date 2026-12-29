---
name: fluvi-physical-latency-analysis
description: Analyze Fluvi native Android ORB show/hide latency, AOD and overlay lifecycle
  using matched system traces, app receipts and actual screen observations; not general
  widget rebuild auditing.
---

# Fluvi physical latency analysis
Follow `$fluvi-experiment-admission`. Android Perfetto is primary for a provided trace; use `$perfetto`. For authorized collection select `$android-profiler` or the already-established project capture path. `$android-performance` is a targeted alternative for Simpleperf/logcat/adb; never run multiple full captures for the same question by default.
- Establish exact app SHA/APK, route, device/OS/display, capture mode, same attachment generation and clock domain. Retain raw trace and receipts privately. No `adb logcat -c`, destructive setup, install, root, forced DOZE or permission changes during an ordinary evidence trial unless separately approved. Keep existing capture buffers and user data.
- Measure event generation → app callback → public/scene gate → decision → child hide/request/apply → detach and removal → compositor/layer presentation → visible pixels, only as evidenced. Report missing endpoints and coverage, not fabricated timing. App draw/submit, callback, and `FrameTimeline` are distinct from optical display. Match actual layer/owner and clock mapping before subtraction. Use original camera PTS and bracket exposure/gaps; if clocks cannot be joined, report independent durations.
- Validate the positive and negative destination/locked controls and distinguish `INCONCLUSIVE` from absence. A sampled first clear image is not proof of no earlier ORB or ≤10 ms. Compare like devices/routes/configuration only. No fallback from emulator timing to handset acceptance.
- Split the requested ambient ON/OFF, eligible DOZE/DOZE_SUSPEND, material, owner and actual optical visibility from W-SHOW/W-HIDE. No unapproved probes in the hot path. Report traced scheduler, Binder, SystemUI, WM/SF or GPU spans with reproducible SQL and timestamps if actually available. Report if not accessible on stock device.
- Keep regression milestones (R51 fade, R22.4 fast-hide and R41 wake historical, dashboard) and privacy first. Never authorize visibility merely from diagnostics. Physical acceptance belongs to owner; avoid premature fix claims.
