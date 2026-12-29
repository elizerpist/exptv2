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
import android.view.Display
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancelChildren

/** Default-display, ordinary lockscreen branch from WA 4.7.5. */
@Suppress("DEPRECATION")
abstract class WaLockscreenService : AccessibilityService(), DisplayManager.DisplayListener {
    private val main = Handler(Looper.getMainLooper())
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val sceneReader = WaSceneReader(this)
    private val displays by lazy { getSystemService(DisplayManager::class.java) }
    private val platform by lazy { WaSystemReader(this) }
    private val episode = WaWakeEpisode()
    private val scans: WaScanCoordinator by lazy(LazyThreadSafetyMode.NONE) {
        val host = object : WaScanHost {
            override val session get() = this@WaLockscreenService.session
            override val lastState get() = this@WaLockscreenService.lastState
            override val hasAmbient get() = ambient?.hasWindow == true
            override fun orbOwner() = this@WaLockscreenService.orbOwner()
            override fun hasOrbAttachment() = this@WaLockscreenService.hasOrbAttachment()
            override fun copyPowerNode() = powerMenuSource?.let(AccessibilityNodeInfo::obtain)
            override fun revokeRestrictedAmbient() { ambient?.revoke("RESTRICTED") }
            override fun scheduleExpiry() {
                main.removeCallbacks(expireUnlockObservation)
                main.postDelayed(expireUnlockObservation, WaUnlockTracking.CONFIRM_NS / 1_000_000L + 1)
            }
            override fun checkState(source: WaSource) = this@WaLockscreenService.checkState(source)
            override fun showOrb(episode: Long, animate: Boolean) =
                this@WaLockscreenService.showOrb(episode, animate)
            override fun hideOrb(reason: WaHideReason, unlock: WaUnlockTrigger?) =
                this@WaLockscreenService.hideOrb(reason, unlock)
        }
        WaScanCoordinator(host, episode, tracking, scope, wakeRefresh, sceneReader::read)
    }
    private val wakeRefresh = WaWakeRefresh(
        post = { main.post(it) }, remove = { main.removeCallbacks(it) },
    ) { received, eventTime, target ->
        val type = AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED
        if (checkState(WaSource.ACCESSIBILITY, received, type, eventTime)) {
            scans.offerScan(WaSource.ACCESSIBILITY, type, received, eventTime, target)
        }
    }
    private var lastState = WaSystemState.UNKNOWN
    private var connected = false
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
            scans.record(WaStage.FILTERED, WaSource.OTHER_DISPLAY, received, type, eventTime)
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
            if (scans.join(subtreeWindow, event.eventTime)) {
                scans.record(WaStage.FILTERED, WaSource.ACCESSIBILITY, received, type, eventTime)
                return
            }
            scans.contentChanged(callback, eventTime, target)
            return
        }
        // Visible owners always check for a negative before filtering.
        val beforeCheck = episode.id
        if (!checkState(WaSource.ACCESSIBILITY, callback, type, eventTime)) return
        if (ownsOrbEvent(event.windowId) ||
            (type == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED &&
                event.packageName != null && event.packageName.toString() !in WaLockscreenScene.systemUiPackages)
        ) {
            scans.record(WaStage.FILTERED, WaSource.ACCESSIBILITY, received, type, eventTime)
            return
        }
        if (type == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED &&
            event.packageName == "android" && event.className == "com.android.internal.policy.DecorView"
        ) {
            val source = event.source
            if (source != null && isPowerMenuHint(event, source)) {
                fenceAmbient("POWER_MENU")
                scans.withdraw(WaHideReason.POWER_MENU, WaSource.ACCESSIBILITY, received, type, eventTime)
                powerMenuSource?.recycle()
                powerMenuSource = source
                return
            }
            source?.recycle()
        }
        val target = if (episode.id != beforeCheck) {
            WaWakeTarget.from(event, Build.VERSION.SDK_INT, opening = true)
        } else WaWakeTarget.NONE
        scans.offerScan(WaSource.ACCESSIBILITY, type, callback, eventTime, target)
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
        if (readinessChanged) scans.offerScan(WaSource.CONTENT)
        else geometryChanged()
    }

    protected fun entranceAllowed(expectedEpisode: Long): Boolean =
        episode.owns(expectedEpisode) && scans.scene == WaLockscreenScene.MAIN &&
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
        if (source == WaSource.SCREEN_ON && scans.hasDisplayWake &&
            episode.owns(previous) && !episode.entranceAdmitted && !hasOrbAttachment() &&
            ambient?.hasWindow != true && !permanentOrbRequested() && powerMenuSource == null &&
            scans.joinScreenOn()
        ) return
        scans.offerScan(source, received = received, openingDisplay = source == WaSource.DISPLAY && episode.id != previous)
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
            scans.record(WaStage.EPISODE_OPEN, source)
        }
        if (!admitted || !contentAvailable()) {
            val reason = if (admitted) WaHideReason.CONTENT else WaHideReason.UNKNOWN
            scans.withdraw(reason, source, received, type, eventTime)
            return false
        }
        if (episode.id != previous && !ambientEnabled) {
            val opening = episode.id
            val service = session
            // One idle opportunity per wake. Never hold up the scan to wait for material.
            Looper.myQueue().addIdleHandler {
                if (connected && session == service && episode.owns(opening) &&
                    !episode.entranceAdmitted && scans.scene == WaLockscreenScene.UNKNOWN &&
                    scans.isActive && !hasOrbAttachment() && powerMenuSource == null &&
                    ambient?.hasWindow != true && !permanentOrbRequested() && platform.read().ready
                ) prepareOrb(opening)
                false
            }
        }
        scans.record(WaStage.INGRESS, source, received, type, eventTime)
        return true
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
        scans.withdraw(reason, source, received, type, eventTime, terminal = true,
            state = read?.state ?: lastState.takeIf { observed }, read = read)
        tracking.invalidate(session)
        powerMenuSource?.recycle()
        powerMenuSource = null
    }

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
        scans.withdraw(WaHideReason.INTERRUPT, WaSource.INTERRUPT)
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
}
