package com.fluvi.wa

import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.ensureActive
import kotlin.coroutines.coroutineContext

/**
 * One opening DISPLAY on the opt-in wake trial. Main offers SCREEN_ON only after
 * checking the gate. The serial reader seals the offer at its first root.
 * The lock protects only the handoff, never an Android call or a suspension.
 */
internal class WaDisplayWake(
    private val capture: String, private val service: Long, private val episode: Long,
    private val scan: Long, private val generation: Long, private val initial: WaSystemState,
    private val enabled: Boolean = true,
) {
    private var closed = false
    var signalNs = 0L
        private set
    var eligible = false
        private set
    var joined = false
        private set
    var refreshNs = 0L
        private set
    var cleared = false
        private set

    @Synchronized
    fun join(
        recording: String?, session: Long, owner: Long, current: Long,
        version: Long, state: WaSystemState, at: Long,
    ): Boolean {
        if (recording != capture || session != service || owner != episode || current != scan ||
            version != generation || !state.ready || state != initial || signalNs != 0L) return false
        signalNs = at
        eligible = !closed
        joined = enabled && eligible
        return joined
    }

    @Synchronized
    fun seal(): Boolean {
        closed = true
        return joined
    }

    @Synchronized
    fun pending() = joined

    // A pre-signal observation can veto but never grant. If SCREEN_ON arrived
    // while still queued, no provisional work is needed at all.
    suspend fun inspect(
        sample: WaWakeSample, clear: () -> Boolean,
        read: suspend (WaDisplayWake?) -> WaSceneReading,
    ): WaSceneReading {
        if (!pending()) {
            val first = read(this)
            if (!seal() || first.scene == WaLockscreenScene.RESTRICTED) return first
        }
        coroutineContext.ensureActive()
        refreshNs = sample.now()
        cleared = try {
            clear()
        } catch (cancelled: CancellationException) {
            throw cancelled
        } catch (_: RuntimeException) {
            false
        }
        coroutineContext.ensureActive()
        val fresh = read(null)
        coroutineContext.ensureActive()
        if (fresh == WaSceneReading.MAIN && (!cleared || sample.missingRoots != 0 || sample.missing != 0)) {
            return WaSceneReading.UNKNOWN
        }
        return fresh
    }
}
