package com.fluvi.wa

import android.os.SystemClock
import android.util.Log
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.yield

/** Live service state and window operations. Nothing here is called from the reader. */
internal interface WaScanHost {
    val session: Long
    val lastState: WaSystemState
    val hasAmbient: Boolean
    fun orbOwner(): WaAttachment?
    fun addingOrb(): WaAttachment?
    fun hasOrbAttachment(): Boolean
    fun copyPowerNode(): AccessibilityNodeInfo?
    fun revokeRestrictedAmbient()
    fun scheduleExpiry()
    fun checkState(source: WaSource): Boolean
    fun showOrb(entrance: WaEntrance, animate: Boolean): Boolean
    fun hideOrb(reason: WaHideReason, unlock: WaUnlockTrigger? = null): Long
}

/** Main owns all transitions. A reader only sees whether its scan has been superseded. */
internal class WaScanCoordinator(
    private val host: WaScanHost,
    private val episode: WaWakeEpisode,
    private val tracking: WaUnlockTracking,
    private val scope: CoroutineScope,
    private val wakeRefresh: WaWakeRefresh,
    private val read: suspend (WaReadRequest, () -> Boolean) -> WaScanResult,
) {
    private val session get() = host.session
    private var scan: Job? = null
    private var retriedMaterialEpisode = 0L
    private var wakeRead: WaWakeRead? = null
    private var displayWake: WaDisplayWake? = null
    var scene = WaLockscreenScene.UNKNOWN
        private set
    val isActive get() = scan?.isActive == true
    val hasDisplayWake get() = displayWake != null

    // Publish replacement before Job cancellation, including during a blocking Binder call.
    @Volatile
    private var scanId = 0L

    fun joinScreenOn(): Boolean = isActive && displayWake?.join(
        WaLockscreenCapture.captureId(), session, episode.id, scanId,
        tracking.generation, host.lastState, SystemClock.elapsedRealtimeNanos(),
    ) == true

    fun join(subtreeWindow: Int, sentUp: Long): Boolean =
        wakeRead?.join(subtreeWindow, sentUp) == true

    fun contentChanged(callback: Long, eventTime: Long, target: WaWakeTarget) {
        val type = AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED
        if (wakeRefresh.offer(callback, eventTime, target)) {
            wakeRead = null
            displayWake = null
            val old = scanId++
            WaLockscreenCapture.invalidateWake(old, WaWakeCause.CONTENT_BATCH, WaSource.ACCESSIBILITY,
                type, callback, eventTime)?.cancelRequestNs = SystemClock.elapsedRealtimeNanos()
            scan?.cancel()
            scan = null
        }
    }

    @Suppress("DEPRECATION")
    fun offerScan(
        source: WaSource, type: Int = 0, received: Long = 0, eventTime: Long = 0,
        target: WaWakeTarget = WaWakeTarget.NONE, openingDisplay: Boolean = false,
    ) {
        displayWake = null
        wakeRefresh.cancel()
        val id = ++scanId
        val owner = episode.id
        WaLockscreenCapture.invalidateWake(id - 1, WaWakeCause.REPLACE, source,
            type, received, eventTime)?.cancelRequestNs = SystemClock.elapsedRealtimeNanos()
        scan?.cancel()
        val initial = if (target.subtreeWindow >= 0 && !episode.entranceAdmitted && !host.hasOrbAttachment()) {
            WaWakeRead(target.subtreeWindow, SystemClock.uptimeMillis())
        } else null
        wakeRead = initial
        record(WaStage.SCAN_OFFER, source, type = type, scan = id)
        // Install the job before Main.immediate can re-enter through a host operation.
        scan = scope.launch(start = CoroutineStart.LAZY) {
            val start = SystemClock.uptimeMillis()
            val sessionId = session
            val window = host.orbOwner()
            val adding = host.addingOrb()
            val generation = tracking.generation
            // The same identity is required before applying a result and after suspending for add.
            fun latest() = id == scanId && episode.owns(owner) && sessionId == session
            fun current() = latest() && generation == tracking.generation &&
                window == host.orbOwner() && adding == host.addingOrb()
            var delivered = false
            val history = tracking.history(window)
            var attempt = history?.begin(id)
            fun finish(disposition: WaScanDisposition, atNs: Long = SystemClock.elapsedRealtimeNanos()) {
                val current = attempt ?: return
                attempt = null
                history?.finish(current.finish(disposition, atNs))
            }
            val capture = WaLockscreenCapture.captureId()
            record(WaStage.SCAN_START, source, type = type, scan = id)
            // A job canceled before its first dispatch never executes its finally block.
            val powerNode = host.copyPowerNode()
            val sample = if (capture != null && window == null && !episode.entranceAdmitted &&
                !host.hasOrbAttachment() && !host.hasAmbient && powerNode == null) {
                WaLockscreenCapture.beginWakeRead(capture, sessionId, owner, id)
            } else null
            val display = if (openingDisplay && sample != null && sample.cut == null && capture != null) {
                WaDisplayWake(capture, sessionId, owner, id, generation, host.lastState, sample.coordinateDisplay)
            } else null
            if (display != null) {
                displayWake = display
                sample?.display = display
            }
            try {
                val result = read(
                    WaReadRequest(target, initial != null, powerNode, attempt, sample, display),
                ) { scanId == id }
                if (sample != null) WaLockscreenCapture.finishWakeRead(capture, sample, canceled = false)
                // Only a fresh read can keep covering older events through the
                // first-add yield. A newer event must still supersede it.
                if (!result.cacheCleared && wakeRead === initial) wakeRead = null
                if (capture != null && capture == WaLockscreenCapture.captureId()) {
                    WaLockscreenCapture.record(
                        WaStage.SCAN_RESULT, source, sessionId, owner, window, id,
                        type = type, scene = result.scene, detail = result.begin, detailEnd = result.end,
                    )
                }
                if (!current()) {
                    finish(WaScanDisposition.STALE)
                    if (capture != null && capture == WaLockscreenCapture.captureId()) {
                        WaLockscreenCapture.record(WaStage.STALE, source, sessionId, owner, window, id)
                    }
                    return@launch
                }
                if (result.scene == WaLockscreenScene.RESTRICTED) {
                    host.revokeRestrictedAmbient()
                    scene = result.scene
                    val appWindow = result.reading == WaSceneReading.APP_WINDOW_PRESENT
                    val decision = if (appWindow && window != null) WaTime.now() else null
                    finish(WaScanDisposition.APPLIED, decision?.elapsedNs ?: SystemClock.elapsedRealtimeNanos())
                    val trigger = if (decision != null && window != null) WaUnlockTrigger(
                        window, WaHideReason.RESTRICTED, source, type, eventTime, received, decision, null,
                        WaWithdrawalCause.APP_WINDOW_PRESENT,
                    ) else null
                    if (!appWindow) tracking.discardPending(session)
                    host.hideOrb(WaHideReason.RESTRICTED, trigger)
                    // Only discard an expired diagnostic draft. The view has already been withdrawn.
                    if (trigger != null) host.scheduleExpiry()
                    record(WaStage.SCAN_APPLY, source, type = type, scan = id)
                    return@launch
                }
                if (!host.checkState(WaSource.SCAN_APPLY)) {
                    finish(WaScanDisposition.GATE_DENIED)
                    return@launch
                }
                if (!current()) {
                    finish(WaScanDisposition.STALE)
                    return@launch
                }
                if (initial?.retryNeeded(result.cacheCleared, result.reading) == true) {
                    // A previous MAIN cannot authorize entrance while the new read is pending.
                    scene = WaLockscreenScene.UNKNOWN
                    finish(WaScanDisposition.STALE)
                    // One ordinary (non-sharing) refresh for the delayed notification.
                    wakeRefresh.offer(received, eventTime)
                    return@launch
                }
                finish(WaScanDisposition.APPLIED)
                scene = result.scene
                record(WaStage.SCAN_APPLY, source, type = type, scan = id)
                if (scene != WaLockscreenScene.MAIN) {
                    host.hideOrb(WaHideReason.UNKNOWN)
                    return@launch
                }
                Log.i("FluviBalanceOrb", "eligible session=$session scan=$id reason=$source begin=$start end=${SystemClock.uptimeMillis()}")
                if (window == null && adding == null && episode.entranceAdmitted) {
                    record(WaStage.ADD_WAIT, source, scan = id)
                    delay(50)
                } else if (window == null && adding == null) {
                    // Let queued restrictions win without a restartable first-add timer.
                    yield()
                }
                if (current() && scene == WaLockscreenScene.MAIN &&
                    host.checkState(WaSource.ADD_RECHECK) && current() && !host.hasAmbient) {
                    val entrance = WaEntrance(
                        sessionId, owner, episode, host, tracking, generation, window ?: adding, window != null,
                        retryContent = {
                            // A delivery racing preparation can ask for one new full
                            // read per wake. Never let a publisher drive a retry loop.
                            if (retriedMaterialEpisode != owner) {
                                retriedMaterialEpisode = owner
                                wakeRefresh.offer(0, 0)
                            }
                        },
                    ) { latest() && scene == WaLockscreenScene.MAIN }
                    delivered = host.showOrb(entrance, !episode.entrancePublished)
                    if (delivered) episode.attached(owner)
                }
            } catch (cancelled: CancellationException) {
                if (sample != null && sample.returned == 0L) {
                    WaLockscreenCapture.finishWakeRead(capture, sample, canceled = true)
                }
                finish(WaScanDisposition.CANCELED)
                if (capture != null && capture == WaLockscreenCapture.captureId()) {
                    WaLockscreenCapture.record(WaStage.SCAN_CANCEL, source, sessionId, owner, window, id, type = type)
                }
                throw cancelled
            } finally {
                if (displayWake === display) displayWake = null
                if (wakeRead === initial) wakeRead = null
                WaLockscreenCapture.scanEnded(capture, sample)
                powerNode?.recycle()
                // If this read straddled its own root callback, its generation is
                // stale. Queue one normal read against the now-attached owner.
                if (adding != null && latest() && host.orbOwner() == adding &&
                    generation != tracking.generation && !delivered
                ) wakeRefresh.offer(received, eventTime)
            }
        }
        scan?.start()
    }

    fun withdraw(
        reason: WaHideReason, source: WaSource, received: Long = 0,
        type: Int = 0, eventTime: Long = 0, terminal: Boolean = false,
        state: WaSystemState? = host.lastState,
        read: WaGateRead? = null,
    ) {
        wakeRefresh.cancel()
        wakeRead = null
        displayWake = null
        if (reason == WaHideReason.POWER_MENU) tracking.discardPending(session)
        val revokedScan = scanId++
        val cut = WaLockscreenCapture.invalidateWake(revokedScan, WaWakeCause.WITHDRAW, source,
            type, received, eventTime, reason)
        val revoked = scan
        val owner = host.orbOwner()
        val previousScene = scene
        val unlock = if (owner != null && terminal &&
            (reason == WaHideReason.UNLOCKED || reason == WaHideReason.USER_PRESENT)
        ) WaUnlockTrigger(owner, reason, source, type, eventTime, received, WaTime.now(), read) else null
        val decided = unlock?.decision?.uptimeMs ?: WaLockscreenCapture.callbackTime()
        val decidedElapsed = unlock?.decision?.elapsedNs ?: if (decided != 0L) SystemClock.elapsedRealtimeNanos() else 0
        scan = null
        scene = WaLockscreenScene.UNKNOWN
        if (owner != null && decided != 0L) {
            WaLockscreenCapture.record(
                WaStage.DECISION, source, session, episode.id, owner, revokedScan,
                reason = reason, received = received, type = type, eventTime = eventTime,
                state = state, scene = previousScene, barrier = episode.barrier,
                atUp = decided, atElapsed = decidedElapsed,
            )
        }
        val hide = host.hideOrb(reason, unlock)
        cut?.cancelRequestNs = SystemClock.elapsedRealtimeNanos()
        revoked?.cancel()
        WaLockscreenCapture.record(
            if (terminal) WaStage.TERMINAL else WaStage.DENIED, source,
            session, episode.id, owner, revokedScan, hide = hide, reason = reason, received = received,
            type = type, eventTime = eventTime, state = state, scene = previousScene,
            barrier = episode.barrier, detail = decided, detailEnd = decidedElapsed,
        )
    }

    fun record(
        stage: WaStage, source: WaSource, received: Long = 0, type: Int = 0, eventTime: Long = 0,
        scan: Long = scanId,
    ) = WaLockscreenCapture.record(
        stage, source, session, episode.id, host.orbOwner(), scan,
        received = received, type = type, eventTime = eventTime,
        state = host.lastState, scene = scene, barrier = episode.barrier,
    )
}
