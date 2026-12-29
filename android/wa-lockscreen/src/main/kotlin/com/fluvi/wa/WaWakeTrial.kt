package com.fluvi.wa

import android.os.SystemClock

/** One opt-in capture, owned by Main. The independent summaries survive raw ring eviction. */
internal class WaWakeTrial(val ordinary: Boolean = false) {
    companion object {
        fun supported(humanBuild: Boolean, purpose: String?, api: Int, armMs: Long, ambient: Boolean) =
            humanBuild && purpose == "HUMAN_DIAGNOSTIC" && api == 37 &&
                armMs == WaCaptureTimeout.ORDINARY && !ambient

        private const val MAX_WAKES = 4
        private const val MAX_SAMPLES = 20
    }

    private val wakes = ArrayList<Wake>(MAX_WAKES)
    private var current: WaWakeSample? = null
    private var callback: WaTraceRing.Row? = null

    fun callback(row: WaTraceRing.Row) {
        if (ordinary) callback = row
    }

    fun invalidate(
        scan: Long, at: Long, cause: WaWakeCause, source: WaSource, type: Int = 0,
        received: Long = 0, eventUp: Long = 0, reason: WaHideReason = WaHideReason.NONE,
    ): WaWakeCut? = current?.takeIf { it.scan == scan }?.cut
        ?.invalidate(at, cause, source, type, received, eventUp, reason, callback)

    fun end(sample: WaWakeSample) {
        if (current === sample) current = null
    }

    fun observe(
        episode: Long, stage: WaStage, at: Long, window: Long = 0, scene: WaLockscreenScene? = null, scan: Long = 0,
    ) {
        if (stage == WaStage.EPISODE_OPEN) {
            if (ordinary && wakes.isNotEmpty()) return
            if (wakes.size < MAX_WAKES && episode > (wakes.lastOrNull()?.episode ?: 0L)) {
                wakes += Wake(episode, at, active = wakes.size == 1 || wakes.size == 2,
                    coordinate = wakes.size == 1 || wakes.size == 3)
            }
            return
        }
        val wake = wakes.lastOrNull()?.takeIf { it.episode == episode } ?: return
        if (stage == WaStage.SCAN_APPLY && current?.scan == scan) current?.cut?.appliedNs = at
        when (stage) {
            WaStage.SCAN_APPLY -> if (scene == WaLockscreenScene.MAIN && wake.main == 0L) {
                wake.main = at
                wake.mainScan = scan
            }
            WaStage.ATTACH -> if (wake.attach == 0L && window != 0L) {
                wake.window = window
                wake.attach = at
            }
            WaStage.FIRST_NONZERO -> if (window != 0L && wake.window == window && wake.nonzero == 0L) {
                wake.nonzero = at
            }
            else -> Unit
        }
    }

    fun begin(
        episode: Long, scan: Long, at: Long, now: () -> Long = SystemClock::elapsedRealtimeNanos,
    ): WaWakeSample? {
        val wake = wakes.lastOrNull()?.takeIf { it.episode == episode && it.attach == 0L } ?: return null
        wake.attempts++
        return WaWakeSample(episode, scan, at, wake.active, now).also {
            it.coordinateDisplay = wake.coordinate && wake.attempts == 1
            if (ordinary) {
                it.cut = WaWakeCut()
                current = it
            }
        }
    }

    // Called after withContext has returned or thrown, including when a worker result
    // was discarded before delivery. A canceled MAIN never becomes an authorization.
    fun finish(sample: WaWakeSample, canceled: Boolean, at: Long) {
        val wake = wakes.firstOrNull { it.episode == sample.episode } ?: return
        sample.returned = at
        sample.canceled = canceled
        if (canceled) wake.canceled++
        wake.finished++
        wake.childNs += sample.childNs
        wake.rootNs += sample.rootNs
        if (sample.activeResult == WaRootResult.MATCH) wake.matches++
        if (sample.activeResult.requested) wake.requests++
        wake.missingRoots += sample.missingRoots
        wake.missing += sample.missing
        // Keep early attempts and the latest scan even if cancellation arrives out of order.
        wake.samples.add(sample)
        val limit = if (ordinary) 40 else MAX_SAMPLES
        if (wake.samples.size > limit) {
            wake.samples.sortBy { it.scan }
            wake.samples.removeAt(limit - 1)
        }
    }

    fun progress() = wakes.map { if (it.nonzero == 0L) -1L else (it.nonzero - it.open) / 1_000_000L }

    // Includes superseded reads. mainScan identifies the first applied MAIN separately.
    fun matches() = wakes.map { it.matches }

    fun lines() = buildString {
        if (ordinary) append("wakePlan=STOCK displayPlan=OFF wakeCut=1 ")
        else append("wakePlan=STOCK,ACTIVE,ACTIVE,STOCK activeFlags=36 displayPlan=CONTROL,JOIN,CONTROL,JOIN ")
        append("wakeClock=elapsedRealtimeNanos zeroTime=UNOBSERVED ")
        append("wakeRead=scan,queued,workerStart,fetchStart,fetchEnd,workerEnd,returned,workerResult,canceled,")
        append("roots,rootNs,children,childNs,maxChildNs,activeResult,activeNs,nullRoots,nullChildren,activeHint\n")
        for ((i, wake) in wakes.withIndex()) {
            fun delta(at: Long) = if (at == 0L) -1L else at - wake.open
            with(wake) {
                append("WAKE_TRIAL n=${i + 1} e=$episode mode=${if (active) "ACTIVE" else "STOCK"} ")
                append("openEl=$open w=$window mainNs=${delta(main)} attachNs=${delta(attach)} nonzeroNs=${delta(nonzero)} ")
                append("attempts=$attempts cancel=$canceled unfinished=${attempts - finished} omitted=${finished - samples.size} ")
                append("rootNs=$rootNs childNs=$childNs mainScan=$mainScan activeRequests=$requests ")
                append("activeMatches=$matches nullRoots=$missingRoots nullChildren=$missing\n")
                for (s in samples.sortedBy { it.scan }) {
                    append("WAKE_READ e=$episode ${s.fields()}\n")
                    s.cut?.let { append(it.line(s)) }
                    s.display?.let { d ->
                        append("WAKE_DISPLAY e=$episode scan=${s.scan} coordinate=$coordinate ")
                        append("signalEl=${d.signalNs} eligible=${d.eligible} joined=${d.joined} refreshEl=${d.refreshNs} ")
                        append("cleared=${d.cleared} refreshFetchStart=${s.refreshFetchStart} refreshFetchEnd=${s.refreshFetchEnd}\n")
                    }
                }
            }
        }
    }

    private class Wake(val episode: Long, val open: Long, val active: Boolean, val coordinate: Boolean) {
        var main = 0L
        var mainScan = 0L
        var window = 0L
        var attach = 0L
        var nonzero = 0L
        var attempts = 0
        var finished = 0
        var canceled = 0
        var rootNs = 0L
        var childNs = 0L
        var requests = 0
        var matches = 0
        var missingRoots = 0
        var missing = 0
        val samples = ArrayList<WaWakeSample>(MAX_SAMPLES + 1)
    }
}

/** Scalars only. No nodes, window titles, package names, view IDs or screen contents. */
internal class WaWakeSample(
    val episode: Long, val scan: Long, val queued: Long, val active: Boolean,
    val now: () -> Long = SystemClock::elapsedRealtimeNanos,
) {
    var coordinateDisplay = false
    var cut: WaWakeCut? = null
    fun completed(reading: WaSceneReading, at: Long = if (cut == null) 0L else now()) {
        result = reading
        cut?.resultNs = at
    }
    var display: WaDisplayWake? = null
    var refreshFetchStart = 0L
    var refreshFetchEnd = 0L
    var workerStart = 0L
    var fetchStart = 0L
    var fetchEnd = 0L
    var workerEnd = 0L
    var result: WaSceneReading? = null
    var returned = 0L
    var canceled = false
    var roots = 0
    var rootNs = 0L
    var children = 0
    var childNs = 0L
    var maxChildNs = 0L
    var activeResult = if (active) WaRootResult.SKIPPED else WaRootResult.STOCK
    var activeHint = WaWakeHint.NONE
    var activeNs = 0L
    var missingRoots = 0
    var missing = 0

    // A signal received while queued makes the refresh the first and only fetch.
    fun fetchBegin(refreshing: Boolean) {
        val at = now()
        if (fetchStart == 0L) fetchStart = at
        if (refreshing) refreshFetchStart = at
    }

    fun fetchEnd(refreshing: Boolean) {
        val at = now()
        if (!refreshing || refreshFetchStart == fetchStart) fetchEnd = at
        if (refreshing) refreshFetchEnd = at
    }

    inline fun <T> root(useActive: Boolean, read: () -> T?): T? {
        roots++
        if (useActive) activeResult = WaRootResult.REQUESTED
        val start = now()
        return try {
            read().also {
                if (it == null) {
                    missingRoots++
                    if (useActive) activeResult = WaRootResult.MISSING
                }
            }
        } finally {
            val end = now()
            cut?.call(true, start, end)
            val elapsed = end - start
            rootNs += elapsed
            if (useActive) activeNs = elapsed
        }
    }

    inline fun <T> child(read: () -> T?): T? {
        children++
        val start = now()
        return try {
            read().also { if (it == null) missing++ }
        } finally {
            val end = now()
            cut?.call(false, start, end)
            val elapsed = end - start
            childNs += elapsed
            maxChildNs = maxOf(maxChildNs, elapsed)
        }
    }

    fun fields() = "$scan,$queued,$workerStart,$fetchStart,$fetchEnd,$workerEnd,$returned," +
        "${result ?: "UNOBSERVED"},${if (canceled) 1 else 0},$roots,$rootNs,$children,$childNs," +
        "$maxChildNs,$activeResult,$activeNs,$missingRoots,$missing,$activeHint"
}
