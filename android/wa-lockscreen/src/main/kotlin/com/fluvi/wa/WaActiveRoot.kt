package com.fluvi.wa

import android.accessibilityservice.AccessibilityService
import android.view.Display
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo

internal enum class WaRootResult(val requested: Boolean = false) {
    STOCK, SKIPPED, NO_REFRESH, CLEAR_FAILED, DISPLAYS, AMBIGUOUS, WRONG_TARGET, CACHE_OFF,
    REQUESTED(true), MISSING(true), MISMATCH(true), MATCH(true),
}

/** One opt-in Android 17 read. Never retain a node or reuse an earlier window identity. */
internal class WaActiveRoot(
    private val service: AccessibilityService,
    private val freshWindow: Int,
    private val singleDisplay: Boolean,
) {
    // getRootInActiveWindow targets the current active window globally. Use it only
    // after a cache clear for this scan's event target and the application veto.
    fun candidate(windows: List<AccessibilityWindowInfo>, sample: WaWakeSample): AccessibilityWindowInfo? {
        fun skip(reason: WaRootResult): AccessibilityWindowInfo? {
            sample.activeResult = reason
            return null
        }
        if (freshWindow < 0 && sample.activeHint != WaWakeHint.NONE) return skip(WaRootResult.CLEAR_FAILED)
        if (!singleDisplay) return skip(WaRootResult.DISPLAYS)
        if (freshWindow < 0) return skip(WaRootResult.NO_REFRESH)
        val active = windows.singleOrNull { it.isActive } ?: return skip(WaRootResult.AMBIGUOUS)
        if (active.type != AccessibilityWindowInfo.TYPE_SYSTEM ||
            active.displayId != Display.DEFAULT_DISPLAY || active.id != freshWindow ||
            windows.any { it !== active && it.id == freshWindow }
        ) return skip(WaRootResult.WRONG_TARGET)
        if (!service.isCacheEnabled) return skip(WaRootResult.CACHE_OFF)
        return active
    }

    fun read(): AccessibilityNodeInfo? = service.getRootInActiveWindow(
        AccessibilityNodeInfo.FLAG_PREFETCH_DESCENDANTS_HYBRID or
            AccessibilityNodeInfo.FLAG_PREFETCH_UNINTERRUPTIBLE,
    )
}
