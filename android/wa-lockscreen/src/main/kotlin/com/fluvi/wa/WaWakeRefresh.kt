package com.fluvi.wa

import android.view.Display
import android.view.accessibility.AccessibilityEvent

internal enum class WaWakeHint { NONE, OPENING, CONTENT, SUBTREE }

/** Snapshot just the current notification. A lookup hint never makes a read shareable. */
internal class WaWakeTarget private constructor(
    val subtreeWindow: Int, private val window: Int, private val hint: WaWakeHint,
) {
    companion object {
        val NONE = WaWakeTarget(-1, -1, WaWakeHint.NONE)

        fun from(event: AccessibilityEvent, api: Int, opening: Boolean): WaWakeTarget {
            if (api < 33 || event.eventType != AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED ||
                event.displayId != Display.DEFAULT_DISPLAY || event.windowId < 0
            ) return NONE
            val pkg = event.packageName?.toString()
            if (pkg !in WaLockscreenScene.systemUiPackages) return NONE
            val share = !opening && event.contentChangeTypes == AccessibilityEvent.CONTENT_CHANGE_TYPE_SUBTREE
            val subtree = if (share) event.windowId else -1
            if (api != 37 || pkg != "com.android.systemui") {
                return if (share) WaWakeTarget(subtree, -1, WaWakeHint.NONE) else NONE
            }
            val hint = when {
                opening -> WaWakeHint.OPENING
                share -> WaWakeHint.SUBTREE
                else -> WaWakeHint.CONTENT
            }
            return WaWakeTarget(subtree, event.windowId, hint)
        }
    }

    fun activeWindow(sample: WaWakeSample?): Int {
        if (sample?.active != true) return -1
        sample.activeHint = hint
        return window
    }
}

/** Main-thread lifetime of one initial subtree read. Both timestamps use uptime. */
internal class WaWakeRead(private val window: Int, private val requestedUp: Long) {
    private var joined = false

    fun join(subtreeWindow: Int, sentUp: Long): Boolean {
        if (window < 0 || window != subtreeWindow || sentUp <= 0 || sentUp >= requestedUp) return false
        joined = true
        return true
    }

    // A cached result cannot cover a delayed invalidation. Vetoes always win.
    fun retryNeeded(cacheCleared: Boolean, reading: WaSceneReading): Boolean =
        joined && reading.scene != WaLockscreenScene.RESTRICTED &&
            (!cacheCleared || reading == WaSceneReading.UNKNOWN)
}

/** Main thread only. Collapse queued content changes into a fresh read, never an allow. */
internal class WaWakeRefresh(
    private val post: (Runnable) -> Unit,
    private val remove: (Runnable) -> Unit,
    private val refresh: (Long, Long, WaWakeTarget) -> Unit,
) : Runnable {
    private var queued = false
    private var received = 0L
    private var eventTime = 0L
    private var target = WaWakeTarget.NONE

    fun offer(received: Long, eventTime: Long, target: WaWakeTarget = WaWakeTarget.NONE): Boolean {
        this.received = received
        this.eventTime = eventTime
        this.target = target
        if (queued) return false
        queued = true
        post(this)
        return true
    }

    override fun run() {
        if (!queued) return
        queued = false
        val current = target
        target = WaWakeTarget.NONE
        refresh(received, eventTime, current)
    }

    fun cancel() {
        if (queued) remove(this)
        queued = false
        target = WaWakeTarget.NONE
    }
}
