package com.fluvi.wa

internal enum class WaWakeCause { CONTENT_BATCH, REPLACE, WITHDRAW }

/**
 * Diagnostic only. Main owns the revocation and application stamps. The serial reader owns
 * the call intervals and result stamp. Join only after the worker has returned and the
 * recording is frozen, never lock across an Android read or query a node for this report.
 */
internal class WaWakeCut {
    private val starts = LongArray(256)
    private val ends = LongArray(starts.size)
    private val roots = BooleanArray(starts.size)
    private var count = 0
    var resultNs = 0L
    var appliedNs = 0L
    var cancelRequestNs = 0L
    private var revokedNs = 0L
    private var cause: WaWakeCause? = null
    private var source: WaSource? = null
    private var reason = WaHideReason.NONE
    private var type = 0
    private var received = 0L
    private var eventUp = 0L
    private var eventClass = WaEventClass.UNKNOWN
    private var alias = 0
    private var changes = -1
    private var display = -1

    fun call(root: Boolean, start: Long, end: Long) {
        if (count < starts.size) {
            starts[count] = start
            ends[count] = end
            roots[count] = root
        }
        count++
    }

    fun invalidate(
        at: Long, why: WaWakeCause, src: WaSource, event: Int, recv: Long, sent: Long,
        hide: WaHideReason, callback: WaTraceRing.Row?,
    ): WaWakeCut? {
        if (revokedNs != 0L) return null
        revokedNs = at
        cause = why
        source = src
        reason = hide
        type = event
        received = recv
        eventUp = sent
        if (src == WaSource.ACCESSIBILITY && callback != null && callback.stage == WaStage.CALLBACK &&
            callback.source == src && callback.type == event && callback.received == recv && callback.eventTime == sent
        ) {
            eventClass = callback.eventClass
            alias = callback.windowAlias
            changes = callback.contentChanges
            display = callback.displayId
        }
        return this
    }

    fun line(s: WaWakeSample): String = buildString {
        val at = revokedNs
        var rootCount = 0
        var childCount = 0
        var start = 0L
        var end = 0L
        var phase = when {
            at == 0L -> "NONE"
            at == resultNs || at == s.workerStart || at == appliedNs || at == s.returned -> "UNKNOWN"
            appliedNs in 1 until at -> "APPLIED"
            s.returned in 1 until at -> "RETURNED"
            resultNs in 1 until at -> "RESULT"
            s.workerStart == 0L || s.workerStart > at -> "QUEUED"
            s.fetchStart == 0L || at < s.fetchStart -> "PRE_FETCH"
            at > s.fetchStart && at < s.fetchEnd -> "FETCH"
            at == s.fetchStart || at == s.fetchEnd || s.fetchEnd == 0L -> "UNKNOWN"
            else -> "INSPECT"
        }
        if (at != 0L) {
            for (i in 0 until minOf(count, starts.size)) {
                if (starts[i] > at) break
                if (ends[i] >= at) {
                    start = starts[i]
                    end = ends[i]
                    phase = when {
                        at == start || at == end -> "UNKNOWN"
                        roots[i] -> "ROOT"
                        else -> "CHILD"
                    }
                    break
                }
                if (roots[i]) rootCount++ else childCount++
            }
            if (count > starts.size && at > ends.last()) {
                rootCount = -1
                childCount = -1
                if (phase == "INSPECT") phase = "OVERFLOW"
            }
        }
        val before = when {
            at == 0L || resultNs == 0L || resultNs == at -> "UNKNOWN"
            resultNs < at -> "YES"
            else -> "NO"
        }
        append("WAKE_CUT e=${s.episode} scan=${s.scan} revokeEl=$at cancelRequestEl=$cancelRequestNs ")
        append("cause=${cause ?: "NONE"} src=${source ?: "NONE"} event=$type recvUp=$received eventUp=$eventUp ")
        append("class=$eventClass alias=$alias displayId=$display contentChanges=$changes reason=$reason ")
        append("phase=$phase callStart=$start callEnd=$end rootsDone=$rootCount childrenDone=$childCount ")
        append("overflow=${count > starts.size} result=${s.result ?: "UNOBSERVED"} resultEl=$resultNs before=$before applyEl=$appliedNs\n")
    }
}
