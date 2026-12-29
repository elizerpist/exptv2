package com.fluvi.wa

import android.os.SystemClock

/** One opt-in capture, owned by Main. The independent summaries survive raw ring eviction. */
internal class WaWakeTrial {
    companion object {
        fun supported(humanBuild: Boolean, purpose: String?, api: Int, armMs: Long, ambient: Boolean) =
            humanBuild && purpose == "HUMAN_DIAGNOSTIC" && api == 37 &&
                armMs == WaCaptureTimeout.ORDINARY && !ambient

        private const val MAX_WAKES = 4
        private const val MAX_SAMPLES = 20
    }

    private val wakes = ArrayList<Wake>(MAX_WAKES)

    fun observe(episode: Long, stage: WaStage, at: Long, window: Long = 0, scene: WaLockscreenScene? = null) {
        if (stage == WaStage.EPISODE_OPEN) {
            if (wakes.size < MAX_WAKES && episode > (wakes.lastOrNull()?.episode ?: 0L)) {
                wakes += Wake(episode, at, batch = wakes.size == 1 || wakes.size == 2)
            }
            return
        }
        val wake = wakes.lastOrNull()?.takeIf { it.episode == episode } ?: return
        when (stage) {
            WaStage.SCAN_APPLY -> if (scene == WaLockscreenScene.MAIN && wake.main == 0L) wake.main = at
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

    fun begin(episode: Long, scan: Long, at: Long): WaWakeSample? {
        val wake = wakes.lastOrNull()?.takeIf { it.episode == episode && it.attach == 0L } ?: return null
        wake.attempts++
        return WaWakeSample(episode, scan, at, wake.batch)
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
        wake.batchedCalls += sample.batchedCalls
        wake.missing += sample.missing
        // Keep early attempts and the latest scan even if cancellation arrives out of order.
        wake.samples.add(sample)
        if (wake.samples.size > MAX_SAMPLES) {
            wake.samples.sortBy { it.scan }
            wake.samples.removeAt(MAX_SAMPLES - 1)
        }
    }

    fun progress() = wakes.map { if (it.nonzero == 0L) -1L else (it.nonzero - it.open) / 1_000_000L }

    fun lines() = buildString {
        append("wakePlan=STOCK,BATCH,BATCH,STOCK wakeClock=elapsedRealtimeNanos zeroTime=UNOBSERVED ")
        append("wakeRead=scan,queued,workerStart,fetchStart,fetchEnd,workerEnd,returned,workerResult,canceled,")
        append("roots,rootNs,children,childNs,maxChildNs,batchRequests,nullChildren\n")
        for ((i, wake) in wakes.withIndex()) {
            fun delta(at: Long) = if (at == 0L) -1L else at - wake.open
            with(wake) {
                append("WAKE_TRIAL n=${i + 1} e=$episode mode=${if (batch) "BATCH" else "STOCK"} ")
                append("openEl=$open w=$window mainNs=${delta(main)} attachNs=${delta(attach)} nonzeroNs=${delta(nonzero)} ")
                append("attempts=$attempts cancel=$canceled unfinished=${attempts - finished} omitted=${finished - samples.size} ")
                append("rootNs=$rootNs childNs=$childNs batchRequests=$batchedCalls nullChildren=$missing\n")
                for (s in samples.sortedBy { it.scan }) append("WAKE_READ e=$episode ${s.fields()}\n")
            }
        }
    }

    private class Wake(val episode: Long, val open: Long, val batch: Boolean) {
        var main = 0L
        var window = 0L
        var attach = 0L
        var nonzero = 0L
        var attempts = 0
        var finished = 0
        var canceled = 0
        var rootNs = 0L
        var childNs = 0L
        var batchedCalls = 0
        var missing = 0
        val samples = ArrayList<WaWakeSample>(MAX_SAMPLES + 1)
    }
}

/** Scalars only. No nodes, window titles, package names, view IDs or screen contents. */
internal class WaWakeSample(
    val episode: Long, val scan: Long, val queued: Long, val batch: Boolean,
    val now: () -> Long = SystemClock::elapsedRealtimeNanos,
) {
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
    var batchedCalls = 0
    var missing = 0

    inline fun <T> root(read: () -> T): T {
        roots++
        val start = now()
        return try { read() } finally { rootNs += now() - start }
    }

    inline fun <T> child(batched: Boolean, read: () -> T?): T? {
        children++
        if (batched) batchedCalls++
        val start = now()
        return try {
            read().also { if (it == null) missing++ }
        } finally {
            val elapsed = now() - start
            childNs += elapsed
            maxChildNs = maxOf(maxChildNs, elapsed)
        }
    }

    fun fields() = "$scan,$queued,$workerStart,$fetchStart,$fetchEnd,$workerEnd,$returned," +
        "${result ?: "UNOBSERVED"},${if (canceled) 1 else 0},$roots,$rootNs,$children,$childNs," +
        "$maxChildNs,$batchedCalls,$missing"
}
