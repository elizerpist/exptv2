package com.fluvi.wa

import android.accessibilityservice.AccessibilityService
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.res.Configuration
import android.graphics.Bitmap
import android.hardware.display.DisplayManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.Display
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancelChildren
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.yield
import kotlin.coroutines.CoroutineContext
import kotlin.coroutines.coroutineContext

/** Default-display, ordinary lockscreen branch from WA 4.7.5. */
@Suppress("DEPRECATION")
abstract class WaLockscreenService : AccessibilityService(), DisplayManager.DisplayListener {
    private val main = Handler(Looper.getMainLooper())
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val reader = Dispatchers.Default.limitedParallelism(1)
    private val displays by lazy { getSystemService(DisplayManager::class.java) }
    private val platform by lazy { WaSystemReader(this) }
    private val episode = WaWakeEpisode()
    private var wakeRead: WaWakeRead? = null
    private var displayWake: WaDisplayWake? = null
    private val wakeRefresh = WaWakeRefresh(
        post = { main.post(it) }, remove = { main.removeCallbacks(it) },
    ) { received, eventTime, target ->
        val type = AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED
        if (checkState(WaSource.ACCESSIBILITY, received, type, eventTime)) {
            offerScan(WaSource.ACCESSIBILITY, type, received, eventTime, target)
        }
    }
    private var lastState = WaSystemState.UNKNOWN
    private var scan: Job? = null
    private var scene = WaLockscreenScene.UNKNOWN
    private var connected = false
    // Only main advances this ID. A reader returning from a blocking Android call
    // can see the replacement before cancellation has propagated to its Job.
    @Volatile
    private var scanId = 0L
    private val tracking get() = WaLastUnlock.tracking
    private val expireUnlockObservation = Runnable { tracking.hasPending(session, SystemClock.elapsedRealtimeNanos()) }
    private var powerMenuSource: AccessibilityNodeInfo? = null
    private lateinit var ambientProduct: WaUnlockProduct
    private var ambient: WaAmbientOrbWindow? = null
    private var ambientFenced = false
    private var ambientSleepRecorded = false
    protected var session: Long = 0
        private set

    protected abstract fun contentAvailable(): Boolean
    protected abstract fun prepareOrb(episode: Long)
    protected abstract fun showOrb(episode: Long, animate: Boolean): Boolean
    protected abstract fun hideOrb(reason: WaHideReason, unlock: WaUnlockTrigger? = null): Long
    protected abstract fun orbOwner(): WaAttachment?
    protected abstract fun hasOrbAttachment(): Boolean
    protected abstract fun ownsOrbEvent(windowId: Int): Boolean
    protected abstract fun permanentOrbRequested(): Boolean
    protected abstract fun ambientMaterial(): WaAmbientMaterial?
    protected abstract fun ambientLayout(material: WaAmbientMaterial): WindowManager.LayoutParams?
    protected abstract fun ambientMask(): Bitmap
    protected open fun geometryChanged() = Unit

    private val screenEvents = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (!connected) return
            val received = WaLockscreenCapture.callbackTime()
            when (intent.action) {
                Intent.ACTION_SCREEN_OFF -> {
                    markCallback(WaSource.SCREEN_OFF, received)
                    terminalSignal(WaSource.SCREEN_OFF, WaHideReason.SCREEN_OFF, received)
                    ambientFenced = false
                    val enabled = permanentOrbRequested()
                    if (!ambientSleepRecorded) startAmbientObservation(enabled)
                    reconcileAmbient(WaSource.SCREEN_OFF, platform.read(includeAmbient = enabled), enabled)
                }
                Intent.ACTION_USER_PRESENT -> {
                    markCallback(WaSource.USER_PRESENT, received)
                    val callback = received.takeIf { it != 0L } ?: SystemClock.uptimeMillis()
                    fenceAmbient("USER_PRESENT")
                    terminalSignal(WaSource.USER_PRESENT, WaHideReason.USER_PRESENT, callback)
                }
                Intent.ACTION_SCREEN_ON -> {
                    markCallback(WaSource.SCREEN_ON, received)
                    fenceAmbient("SCREEN_ON")
                    episode.wakeSignal()
                    refreshScene(WaSource.SCREEN_ON, received)
                }
            }
        }
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        if (connected) return
        connected = true
        session = SystemClock.elapsedRealtimeNanos()
        ambientProduct = WaUnlockProduct.read(applicationContext)
        ambientFenced = false
        ambientSleepRecorded = false
        episode.connect()
        WaLastUnlock.connected(session)
        WaLockscreenCapture.serviceConnected(
            applicationContext, session,
            WaCaptureTimeout(
                readTimeout = { serviceInfo?.notificationTimeout },
                writeTimeout = { value ->
                    val info = checkNotNull(serviceInfo)
                    info.notificationTimeout = value
                    serviceInfo = info
                },
            ),
            hasWindow = ::hasOrbAttachment,
            ambient = ::permanentOrbRequested,
        )
        displays.registerDisplayListener(this, main)
        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_SCREEN_ON)
            addAction(Intent.ACTION_SCREEN_OFF)
            addAction(Intent.ACTION_USER_PRESENT)
        }
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(screenEvents, filter, RECEIVER_NOT_EXPORTED)
        else registerReceiver(screenEvents, filter)
        refreshScene(WaSource.CONNECT)
    }

    final override fun onAccessibilityEvent(event: AccessibilityEvent) {
        val received = WaLockscreenCapture.callbackTime()
        val receivedElapsed = if (received != 0L) SystemClock.elapsedRealtimeNanos() else 0L
        val type = event.eventType
        val callback = if (received != 0L || (orbOwner() == null && !tracking.awaiting(session)))
            received else SystemClock.uptimeMillis()
        val eventTime = event.eventTime.takeIf { it in 1..callback } ?: 0L
        val otherDisplay = Build.VERSION.SDK_INT >= 33 && event.displayId >= 0 && event.displayId != Display.DEFAULT_DISPLAY
        if (received != 0L) {
            WaLockscreenCapture.ingress(
                if (otherDisplay) WaSource.OTHER_DISPLAY else WaSource.ACCESSIBILITY,
                session, episode.id, orbOwner(), received, receivedElapsed, event, eventTime,
            )
        }
        if (otherDisplay) {
            record(WaStage.FILTERED, WaSource.OTHER_DISPLAY, received, type, eventTime)
            return
        }
        // Only batch while nothing can be visible. A late subtree notification can
        // share a newer full read. All other changes still revoke it immediately.
        if (type == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED &&
            episode.barrier == WaBarrier.OPEN && !episode.entranceAdmitted &&
            !hasOrbAttachment() && ambient?.hasWindow != true && !tracking.awaiting(session) &&
            event.packageName?.toString() in WaLockscreenScene.systemUiPackages
        ) {
            val target = WaWakeTarget.from(event, Build.VERSION.SDK_INT, opening = false)
            val subtreeWindow = target.subtreeWindow
            // The diagnostic eventTime is zero when capture is off and there is no owner.
            if (wakeRead?.join(subtreeWindow, event.eventTime) == true) {
                record(WaStage.FILTERED, WaSource.ACCESSIBILITY, received, type, eventTime)
                return
            }
            if (wakeRefresh.offer(callback, eventTime, target)) {
                wakeRead = null
                displayWake = null
                val old = scanId++
                WaLockscreenCapture.invalidateWake(old, WaWakeCause.CONTENT_BATCH, WaSource.ACCESSIBILITY,
                    type, callback, eventTime)?.cancelRequestNs = SystemClock.elapsedRealtimeNanos()
                scan?.cancel()
                scan = null
            }
            return
        }
        // Visible owners always check for a negative before filtering.
        val beforeCheck = episode.id
        if (!checkState(WaSource.ACCESSIBILITY, callback, type, eventTime)) return
        if (ownsOrbEvent(event.windowId) ||
            (type == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED &&
                event.packageName != null && event.packageName.toString() !in WaLockscreenScene.systemUiPackages)
        ) {
            record(WaStage.FILTERED, WaSource.ACCESSIBILITY, received, type, eventTime)
            return
        }
        if (type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED &&
            event.packageName == "android" && event.className == "com.android.internal.policy.DecorView"
        ) {
            val source = event.source
            if (source != null && isPowerMenuHint(event, source)) {
                fenceAmbient("POWER_MENU")
                withdraw(WaHideReason.POWER_MENU, WaSource.ACCESSIBILITY, received, type, eventTime)
                powerMenuSource?.recycle()
                powerMenuSource = source
                return
            }
            source?.recycle()
        }
        val target = if (episode.id != beforeCheck) {
            WaWakeTarget.from(event, Build.VERSION.SDK_INT, opening = true)
        } else WaWakeTarget.NONE
        offerScan(WaSource.ACCESSIBILITY, type, callback, eventTime, target)
    }

    private fun isPowerMenuHint(event: AccessibilityEvent, source: AccessibilityNodeInfo): Boolean {
        val texts = listOf("global_action_power_off", "power_dialog").mapNotNull { name ->
            resources.getIdentifier(name, "string", "android").takeIf { it != 0 }?.let(resources::getString)
        }
        return event.text.any { it.toString() in texts } || source.window?.let { window ->
            try {
                window.title?.toString() in texts
            } finally {
                window.recycle()
            }
        } == true
    }

    protected fun orbContentChanged(readinessChanged: Boolean) {
        if (!checkState(WaSource.CONTENT, WaLockscreenCapture.callbackTime())) return
        if (readinessChanged) offerScan(WaSource.CONTENT)
        else geometryChanged()
    }

    protected fun entranceAllowed(expectedEpisode: Long): Boolean =
        episode.owns(expectedEpisode) && scene == WaLockscreenScene.MAIN &&
            checkState(WaSource.ENTRANCE) && ambient?.hasWindow != true

    private fun startAmbientObservation(enabled: Boolean) {
        WaAmbientCapture.start(ambientProduct, session, enabled)
        ambientSleepRecorded = true
    }

    private fun fenceAmbient(reason: String) {
        ambientFenced = true
        if (ambientSleepRecorded) WaAmbientCapture.edge(session, "SIGNAL", reason)
        ambient?.revoke(reason)
    }

    private fun reconcileAmbient(source: WaSource, state: WaSystemState, enabled: Boolean) {
        if (state.isDozing && !ambientSleepRecorded && !ambientFenced) startAmbientObservation(enabled)
        val material = if (enabled && state.isDozing) ambientMaterial() else null
        val gate = WaAmbientGate.read(enabled, ambientFenced, state, material != null, hasOrbAttachment())
        WaAmbientCapture.observe(session, source.name, state, gate)
        ambient?.observe(gate, material?.identity)
        if (gate != WaAmbientGate.DOZE || material == null) return
        if (ambient?.session != session) {
            if (ambient?.hasWindow == true) return
            ambient = null
        }
        val expectedSession = session
        val presenter = ambient ?: WaAmbientOrbWindow(
            this, main, expectedSession, ::ambientLayout, ::ambientMask,
            { canDrawAmbient(expectedSession, it) },
        ).also { ambient = it }
        presenter.show(material)
    }

    private fun canDrawAmbient(expectedSession: Long, identity: WaAmbientIdentity): Boolean {
        if (!connected || session != expectedSession || ambientFenced || !permanentOrbRequested() || hasOrbAttachment() ||
            ambientMaterial()?.identity != identity
        ) return false
        val state = platform.read(includeAmbient = true)
        val gate = WaAmbientGate.read(true, false, state, material = true, interactiveOwner = false)
        WaAmbientCapture.observe(session, "PUBLISH_RECHECK", state, gate)
        return gate == WaAmbientGate.DOZE
    }

    private fun refreshScene(source: WaSource, received: Long = WaLockscreenCapture.callbackTime(), geometry: Boolean = false) {
        val previous = episode.id
        if (!checkState(source, received)) return
        if (geometry) geometryChanged()
        if (source == WaSource.SCREEN_ON && displayWake != null &&
            episode.owns(previous) && !episode.entranceAdmitted && !hasOrbAttachment() &&
            ambient?.hasWindow != true && !permanentOrbRequested() && powerMenuSource == null &&
            scan?.isActive == true && displayWake?.join(
                WaLockscreenCapture.captureId(), session, episode.id, scanId,
                tracking.generation, lastState, SystemClock.elapsedRealtimeNanos(),
            ) == true
        ) return
        offerScan(source, received = received, openingDisplay = source == WaSource.DISPLAY && episode.id != previous)
    }

    private fun checkState(
        source: WaSource, received: Long = WaLockscreenCapture.callbackTime(), type: Int = 0, eventTime: Long = 0,
    ): Boolean {
        if (!connected) return false
        val owner = orbOwner()
        val tracked = tracking.history(owner)
        val observeRead = received != 0L || tracked != null || tracking.awaiting(session)
        val readUp = if (observeRead) SystemClock.uptimeMillis() else 0L
        val readBegin = if (observeRead) SystemClock.elapsedRealtimeNanos() else 0L
        val ambientEnabled = permanentOrbRequested()
        lastState = platform.read(includeAmbient = ambientEnabled, observeDeviceLock = owner != null)
        if (!lastState.isDozing && ambient?.hasWindow == true) {
            if (lastState.displayState == Display.STATE_ON || lastState.locked == false) fenceAmbient("AWAKE")
            else ambient?.revoke("DISPLAY")
        }
        val negative = episode.terminal(lastState, owner)
        val recording = WaLockscreenCapture.captureId() != null
        val readEnd = if (observeRead && (tracked != null || recording || negative == WaHideReason.UNLOCKED)) {
            SystemClock.elapsedRealtimeNanos()
        } else 0L
        val gate = if (readEnd != 0L && (tracked != null || negative == WaHideReason.UNLOCKED)) {
            WaGateRead(WaTime(readUp, readBegin), WaTime(SystemClock.uptimeMillis(), readEnd), lastState)
        } else null
        if (recording && readEnd != 0L) {
            WaLockscreenCapture.record(
                WaStage.STATE_READ, source, session, episode.id, orbOwner(),
                received = received, type = type, eventTime = eventTime, state = lastState,
                detail = readBegin, detailEnd = readEnd, atElapsed = readEnd,
            )
        }
        if (tracked != null && gate != null) tracked.previousRead = gate
        if (negative != null) {
            // A device unlock alone is not a keyguard exit. Keep the barrier closed
            // against stale MAIN results until keyguard actually exits or we sleep.
            terminalSignal(source, negative, received, observed = lastState.terminal != null,
                type = type, eventTime = eventTime, read = gate)
            if (lastState.locked == false) fenceAmbient("UNLOCKED")
            if (lastState.displayState == Display.STATE_ON) ambientSleepRecorded = false
            if (lastState.isDozing || source == WaSource.DISPLAY || ambient?.hasWindow == true) {
                reconcileAmbient(source, lastState, ambientEnabled)
            }
            return false
        }
        if (lastState.displayState == Display.STATE_ON && ambientSleepRecorded) {
            reconcileAmbient(source, lastState, ambientEnabled)
            ambientSleepRecorded = false
        }
        if (lastState.ready) ambientFenced = false
        val previous = episode.id
        val admitted = episode.admit(lastState)
        if (episode.id != previous) {
            tracking.invalidate(session)
            record(WaStage.EPISODE_OPEN, source)
        }
        if (!admitted || !contentAvailable()) {
            val reason = if (admitted) WaHideReason.CONTENT else WaHideReason.UNKNOWN
            withdraw(reason, source, received, type, eventTime)
            return false
        }
        if (episode.id != previous && !ambientEnabled) {
            val opening = episode.id
            val service = session
            // One idle opportunity per wake. Never hold up the scan to wait for material.
            Looper.myQueue().addIdleHandler {
                if (connected && session == service && episode.owns(opening) &&
                    !episode.entranceAdmitted && scene == WaLockscreenScene.UNKNOWN &&
                    scan?.isActive == true && !hasOrbAttachment() && powerMenuSource == null &&
                    ambient?.hasWindow != true && !permanentOrbRequested() && platform.read().ready
                ) prepareOrb(opening)
                false
            }
        }
        record(WaStage.INGRESS, source, received, type, eventTime)
        return true
    }

    private fun offerScan(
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
        val initial = if (target.subtreeWindow >= 0 && !episode.entranceAdmitted && !hasOrbAttachment()) {
            WaWakeRead(target.subtreeWindow, SystemClock.uptimeMillis())
        } else null
        wakeRead = initial
        val powerNode = powerMenuSource?.let(AccessibilityNodeInfo::obtain)
        record(WaStage.SCAN_OFFER, source, type = type, scan = id)
        scan = scope.launch {
            val start = SystemClock.uptimeMillis()
            val sessionId = session
            val window = orbOwner()
            val generation = tracking.generation
            val history = tracking.history(window)
            var attempt = history?.begin(id)
            fun finish(disposition: WaScanDisposition, atNs: Long = SystemClock.elapsedRealtimeNanos()) {
                val current = attempt ?: return
                attempt = null
                history?.finish(current.finish(disposition, atNs))
            }
            val capture = WaLockscreenCapture.captureId()
            record(WaStage.SCAN_START, source, type = type, scan = id)
            val sample = if (capture != null && window == null && !episode.entranceAdmitted &&
                !hasOrbAttachment() && ambient?.hasWindow != true && powerNode == null) {
                WaLockscreenCapture.beginWakeRead(capture, sessionId, owner, id)
            } else null
            val display = if (openingDisplay && sample != null && sample.cut == null && capture != null) {
                WaDisplayWake(capture, sessionId, owner, id, generation, lastState, sample.coordinateDisplay)
            } else null
            if (display != null) {
                displayWake = display
                sample?.display = display
            }
            try {
                val result = withContext(reader) {
                    sample?.workerStart = SystemClock.elapsedRealtimeNanos()
                    try {
                        val isCurrent = { scanId == id }
                        coroutineContext.ensureScanActive(isCurrent)
                        val begin = SystemClock.uptimeMillis()
                        val observation = attempt
                        // Android may cache both the window list and nodes until a callback
                        // is delivered. Read after invalidating both on the serial reader.
                        val activeWindow = target.activeWindow(sample)
                        val cleared = (initial != null || activeWindow >= 0) && Build.VERSION.SDK_INT >= 33 && try {
                            clearCache()
                        } catch (_: RuntimeException) {
                            false
                        }
                        suspend fun read(pending: WaDisplayWake?): WaSceneReading = try {
                            coroutineContext.ensureScanActive(isCurrent)
                            if (observation != null) observation.fetchBeginNs = SystemClock.elapsedRealtimeNanos()
                            val refreshing = display != null && pending == null
                            sample?.fetchBegin(refreshing)
                            val displays = if (Build.VERSION.SDK_INT >= 30) windowsOnAllDisplays else null
                            val windows = if (displays != null) displays[Display.DEFAULT_DISPLAY]
                                else this@WaLockscreenService.windows
                            sample?.fetchEnd(refreshing)
                            if (observation != null) observation.fetchEndNs = SystemClock.elapsedRealtimeNanos()
                            val active = if (sample?.active == true && Build.VERSION.SDK_INT == 37) {
                                WaActiveRoot(this@WaLockscreenService, if (cleared) activeWindow else -1,
                                    displays?.size() == 1)
                            } else null
                            val reading = WaLockscreenScene.inspect(windows, powerNode, observation?.let { row ->
                                { app ->
                                    row.metadata(app, SystemClock.elapsedRealtimeNanos())
                                }
                            }, sample, active, pending, isCurrent)
                            if (refreshing && displays?.size() != 1 && reading == WaSceneReading.MAIN)
                                WaSceneReading.UNKNOWN else reading
                        } catch (cancelled: CancellationException) {
                            throw cancelled
                        } catch (error: RuntimeException) {
                            Log.w(TAG, "scan failed: ${error.javaClass.simpleName}")
                            WaSceneReading.UNKNOWN
                        }
                        val observed = if (display != null && sample != null) {
                            display.inspect(sample, { clearCache() }, ::read)
                        } else read(null)
                        sample?.completed(observed)
                        ScanResult(observed, begin, SystemClock.uptimeMillis(), cleared)
                    } finally {
                        sample?.workerEnd = SystemClock.elapsedRealtimeNanos()
                    }
                }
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
                if (id != scanId || !episode.owns(owner) || sessionId != session ||
                    generation != tracking.generation || window != orbOwner()) {
                    finish(WaScanDisposition.STALE)
                    if (capture != null && capture == WaLockscreenCapture.captureId()) {
                        WaLockscreenCapture.record(WaStage.STALE, source, sessionId, owner, window, id)
                    }
                    return@launch
                }
                if (result.scene == WaLockscreenScene.RESTRICTED) {
                    ambient?.revoke("RESTRICTED")
                    scene = result.scene
                    val appWindow = result.reading == WaSceneReading.APP_WINDOW_PRESENT
                    val decision = if (appWindow && window != null) WaTime.now() else null
                    finish(WaScanDisposition.APPLIED, decision?.elapsedNs ?: SystemClock.elapsedRealtimeNanos())
                    val trigger = if (decision != null && window != null) WaUnlockTrigger(
                        window, WaHideReason.RESTRICTED, source, type, eventTime, received, decision, null,
                        WaWithdrawalCause.APP_WINDOW_PRESENT,
                    ) else null
                    if (!appWindow) tracking.discardPending(session)
                    hideOrb(WaHideReason.RESTRICTED, trigger)
                    // Only discard an expired diagnostic draft. The view has already been withdrawn.
                    if (trigger != null) {
                        main.removeCallbacks(expireUnlockObservation)
                        main.postDelayed(expireUnlockObservation, WaUnlockTracking.CONFIRM_NS / 1_000_000L + 1)
                    }
                    record(WaStage.SCAN_APPLY, source, type = type, scan = id)
                    return@launch
                }
                if (!checkState(WaSource.SCAN_APPLY)) {
                    finish(WaScanDisposition.GATE_DENIED)
                    return@launch
                }
                if (initial?.retryNeeded(result.cacheCleared, result.reading) == true) {
                    finish(WaScanDisposition.STALE)
                    // One ordinary (non-sharing) refresh for the delayed notification.
                    wakeRefresh.offer(received, eventTime)
                    return@launch
                }
                finish(WaScanDisposition.APPLIED)
                scene = result.scene
                record(WaStage.SCAN_APPLY, source, type = type, scan = id)
                if (scene != WaLockscreenScene.MAIN) {
                    hideOrb(WaHideReason.UNKNOWN)
                    return@launch
                }
                Log.i(TAG, "eligible session=$session scan=$id reason=$source begin=$start end=${SystemClock.uptimeMillis()}")
                if (window == null && episode.entranceAdmitted) {
                    record(WaStage.ADD_WAIT, source, scan = id)
                    delay(50)
                } else if (window == null) {
                    // Let queued restrictions win without a restartable first-add timer.
                    yield()
                }
                if (id == scanId && episode.owns(owner) && generation == tracking.generation &&
                    window == orbOwner() && scene == WaLockscreenScene.MAIN &&
                    checkState(WaSource.ADD_RECHECK) && episode.owns(owner) && ambient?.hasWindow != true) {
                    if (showOrb(owner, !episode.entranceAdmitted)) episode.attached(owner)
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
            }
        }
    }

    private data class ScanResult(
        val reading: WaSceneReading, val begin: Long, val end: Long, val cacheCleared: Boolean,
    ) {
        val scene get() = reading.scene
    }

    private fun terminalSignal(
        source: WaSource, reason: WaHideReason, received: Long, observed: Boolean = false,
        type: Int = 0, eventTime: Long = 0, read: WaGateRead? = null,
    ) {
        if (!connected) return
        val barrier = when (reason) {
            WaHideReason.USER_PRESENT, WaHideReason.UNLOCKED -> WaBarrier.UNLOCKED
            WaHideReason.DISCONNECT -> WaBarrier.DISCONNECTED
            else -> WaBarrier.SLEEP
        }
        if (reason == WaHideReason.USER_PRESENT || reason == WaHideReason.UNLOCKED) {
            if (tracking.awaiting(session)) {
                tracking.confirm(session, episode.id, orbOwner(), reason, source, WaTime.now(), read)
            }
        }
        episode.close(barrier, observed, newSleepSignal = reason == WaHideReason.SCREEN_OFF)
        withdraw(reason, source, received, type, eventTime, terminal = true,
            state = read?.state ?: lastState.takeIf { observed }, read = read)
        tracking.invalidate(session)
        powerMenuSource?.recycle()
        powerMenuSource = null
    }

    private fun withdraw(
        reason: WaHideReason, source: WaSource, received: Long = 0,
        type: Int = 0, eventTime: Long = 0, terminal: Boolean = false,
        state: WaSystemState? = lastState,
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
        val owner = orbOwner()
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
        val hide = hideOrb(reason, unlock)
        cut?.cancelRequestNs = SystemClock.elapsedRealtimeNanos()
        revoked?.cancel()
        WaLockscreenCapture.record(
            if (terminal) WaStage.TERMINAL else WaStage.DENIED, source,
            session, episode.id, owner, revokedScan, hide = hide, reason = reason, received = received,
            type = type, eventTime = eventTime, state = state, scene = previousScene,
            barrier = episode.barrier, detail = decided, detailEnd = decidedElapsed,
        )
    }

    private fun record(
        stage: WaStage, source: WaSource, received: Long = 0, type: Int = 0, eventTime: Long = 0,
        scan: Long = scanId,
    ) = WaLockscreenCapture.record(
        stage, source, session, episode.id, orbOwner(), scan,
        received = received, type = type, eventTime = eventTime,
        state = lastState, scene = scene, barrier = episode.barrier,
    )

    private fun markCallback(source: WaSource, received: Long) {
        if (received == 0L) return
        WaLockscreenCapture.ingress(
            source, session, episode.id, orbOwner(), received, SystemClock.elapsedRealtimeNanos(),
        )
    }

    override fun onDisplayAdded(displayId: Int) = onDisplayChanged(displayId)

    override fun onDisplayRemoved(displayId: Int) {
        if (displayId == Display.DEFAULT_DISPLAY) {
            val received = WaLockscreenCapture.callbackTime()
            markCallback(WaSource.DISPLAY, received)
            lastState = WaSystemState(WaSystemState.DISPLAY_MISSING)
            ambient?.revoke("DISPLAY_REMOVED")
            terminalSignal(WaSource.DISPLAY, WaHideReason.DISPLAY, received, observed = true)
            reconcileAmbient(WaSource.DISPLAY, lastState, permanentOrbRequested())
        }
    }

    override fun onDisplayChanged(displayId: Int) {
        if (displayId != Display.DEFAULT_DISPLAY) return
        val received = WaLockscreenCapture.callbackTime()
        markCallback(WaSource.DISPLAY, received)
        refreshScene(WaSource.DISPLAY, received, geometry = true)
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        refreshScene(WaSource.CONFIGURATION, geometry = true)
    }

    override fun onInterrupt() {
        fenceAmbient("INTERRUPT")
        withdraw(WaHideReason.INTERRUPT, WaSource.INTERRUPT)
    }

    override fun onUnbind(intent: Intent?): Boolean {
        disconnect()
        return super.onUnbind(intent)
    }

    override fun onDestroy() {
        disconnect()
        super.onDestroy()
    }

    private fun disconnect() {
        if (!connected) return
        fenceAmbient("DISCONNECT")
        if (ambient?.hasWindow == false) ambient = null
        terminalSignal(WaSource.DISCONNECT, WaHideReason.DISCONNECT, WaLockscreenCapture.callbackTime())
        connected = false
        main.removeCallbacks(expireUnlockObservation)
        WaLastUnlock.disconnected(session)
        WaLockscreenCapture.serviceDisconnected(session)
        scope.coroutineContext.cancelChildren()
        displays.unregisterDisplayListener(this)
        unregisterReceiver(screenEvents)
    }

    private companion object {
        const val TAG = "FluviBalanceOrb"
    }
}

private fun CoroutineContext.ensureScanActive(isCurrent: () -> Boolean) {
    ensureActive()
    if (!isCurrent()) throw CancellationException("Superseded lockscreen scan")
}

internal enum class WaSceneReading(val scene: WaLockscreenScene) {
    UNKNOWN(WaLockscreenScene.UNKNOWN),
    MAIN(WaLockscreenScene.MAIN),
    NODE_RESTRICTION(WaLockscreenScene.RESTRICTED),
    APP_WINDOW_PRESENT(WaLockscreenScene.RESTRICTED),
}

internal enum class WaLockscreenScene {
    UNKNOWN, RESTRICTED, MAIN;

    companion object {
        val systemUiPackages = setOf(
            "com.android.systemui", "miui.systemui.plugin", "com.sec.android.app.launcher",
            "com.android.keyguard", "android",
        )
        private val restrictedIds = setOfNotNull(
            "com.android.systemui:id/keyguard_host_view",
            "com.android.systemui:id/keyguard_security_container",
            "element:BouncerContent",
            "com.android.systemui:id/quick_settings_panel",
            "com.android.systemui:id/settings_button",
            "com.android.systemui:id/tile_label",
            "com.android.systemui:id/header_label",
            "com.android.systemui:id/split_shade_status_bar",
            "com.android.systemui:id/notification_shade_shortcut",
            "com.android.systemui:id/qs_footer".takeIf { Build.VERSION.SDK_INT <= 28 },
            "com.android.systemui:id/quick_qs_panel".takeIf { Build.VERSION.SDK_INT in 33..35 },
            "miui.systemui.plugin:id/main_panel_container",
            "com.android.systemui:id/sec_global_actions_icon",
            "com.android.systemui:id/global_actions_container",
            "com.samsung.android.app.cocktailbarservice:id/panel_rootview",
            "com.samsung.android.app.cocktailbarservice:id/panel_root_view",
        )

        @Suppress("DEPRECATION")
        suspend fun inspect(
            windows: List<AccessibilityWindowInfo>?, powerNode: AccessibilityNodeInfo?,
            metadataComplete: ((Boolean) -> Unit)? = null,
            sample: WaWakeSample? = null,
            activeRoot: WaActiveRoot? = null,
            pending: WaDisplayWake? = null,
            isCurrent: () -> Boolean = { true },
        ): WaSceneReading {
            if (windows == null) return WaSceneReading.UNKNOWN
            var systemUiSeen = false
            try {
                for (window in windows) {
                    coroutineContext.ensureScanActive(isCurrent)
                    if (window.type == AccessibilityWindowInfo.TYPE_APPLICATION) {
                        metadataComplete?.invoke(true)
                        return WaSceneReading.APP_WINDOW_PRESENT
                    }
                }
                coroutineContext.ensureScanActive(isCurrent)
                metadataComplete?.invoke(false)
                if (pending?.pending() == true) return WaSceneReading.UNKNOWN
                val target = if (sample?.active == true) activeRoot?.candidate(windows, sample) else null
                for (window in windows) {
                    coroutineContext.ensureScanActive(isCurrent)
                    if (window.type == AccessibilityWindowInfo.TYPE_ACCESSIBILITY_OVERLAY) continue
                    val useActive = window === target
                    val root = if (sample == null) window.root else sample.root(useActive) {
                        if (useActive) checkNotNull(activeRoot).read() else window.root
                    }
                    if (pending?.seal() == true) {
                        root?.recycle()
                        return WaSceneReading.UNKNOWN
                    }
                    if (root == null) continue
                    try {
                        coroutineContext.ensureScanActive(isCurrent)
                        val pkg = root.packageName?.toString()
                        // The active window can change during the Binder call. A different
                        // window or package must never supply a positive for this scan.
                        if (useActive) {
                            if (root.windowId != window.id || pkg != "com.android.systemui") {
                                checkNotNull(sample).activeResult = WaRootResult.MISMATCH
                                return WaSceneReading.UNKNOWN
                            }
                            checkNotNull(sample).activeResult = WaRootResult.MATCH
                        }
                        if (window.type == -1 && pkg == "com.google.android.googlequicksearchbox") return WaSceneReading.NODE_RESTRICTION
                        if (root.isVisibleToUser && (pkg == "com.samsung.android.app.cocktailbarservice" ||
                                pkg == "com.samsung.android.app.notes")) return WaSceneReading.NODE_RESTRICTION
                        if (pkg in systemUiPackages) {
                            systemUiSeen = true
                            if (restricted(root, powerNode, sample, isCurrent)) return WaSceneReading.NODE_RESTRICTION
                        }
                    } finally {
                        root.recycle()
                    }
                }
                // A final null root or child bypasses the returned-node checks.
                coroutineContext.ensureScanActive(isCurrent)
                // A failed refresh or incomplete fallback can still veto, never grant.
                if (target != null && sample?.activeResult != WaRootResult.MATCH) return WaSceneReading.UNKNOWN
                if (sample != null && (target != null || sample.activeHint != WaWakeHint.NONE) &&
                    (sample.activeResult == WaRootResult.CLEAR_FAILED || sample.missingRoots != 0 || sample.missing != 0)
                ) return WaSceneReading.UNKNOWN
            } finally {
                windows.forEach { it.recycle() }
            }
            return if (systemUiSeen) WaSceneReading.MAIN else WaSceneReading.UNKNOWN
        }

        @Suppress("DEPRECATION")
        private suspend fun restricted(
            root: AccessibilityNodeInfo, powerNode: AccessibilityNodeInfo?, sample: WaWakeSample?,
            isCurrent: () -> Boolean,
        ): Boolean {
            val pending = ArrayDeque<AccessibilityNodeInfo>()
            val context = coroutineContext

            // inspect owns the root. The queue holds only nodes with children.
            fun release(node: AccessibilityNodeInfo) {
                if (node !== root) node.recycle()
            }

            // Check in breadth-first order as nodes arrive, before another Binder call.
            fun vetoOrEnqueue(node: AccessibilityNodeInfo): Boolean {
                var queued = false
                try {
                    context.ensureScanActive(isCurrent)
                    val visible = node.isVisibleToUser
                    if (!visible && node != root) return false
                    if (visible && node.viewIdResourceName in restrictedIds) return true
                    if (node.childCount == 0) return false
                    if (visible && powerNode != null && node == powerNode) return true
                    pending.addLast(node)
                    queued = true
                    return false
                } finally {
                    if (!queued) release(node)
                }
            }

            try {
                if (vetoOrEnqueue(root)) return true
                while (pending.isNotEmpty()) {
                    val parent = pending.first()
                    repeat(parent.childCount) { index ->
                        context.ensureScanActive(isCurrent)
                        val child = if (sample == null) parent.getChild(index) else sample.child { parent.getChild(index) }
                        if (child != null && vetoOrEnqueue(child)) return true
                    }
                    release(pending.removeFirst())
                }
                return false
            } finally {
                pending.forEach(::release)
            }
        }
    }
}
