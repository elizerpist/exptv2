package com.fluvi.wa

import android.accessibilityservice.AccessibilityService
import android.os.Build
import android.os.SystemClock
import android.util.Log
import android.view.Display
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import kotlin.coroutines.CoroutineContext
import kotlin.coroutines.coroutineContext

/** The caller owns the power hint even when cancellation prevents dispatch. */
internal class WaReadRequest(
    val target: WaWakeTarget = WaWakeTarget.NONE,
    val subtree: Boolean = false,
    val powerNode: AccessibilityNodeInfo? = null,
    val observation: WaWindowAttempt? = null,
    val sample: WaWakeSample? = null,
    val display: WaDisplayWake? = null,
)

internal data class WaScanResult(
    val reading: WaSceneReading, val begin: Long, val end: Long, val cacheCleared: Boolean,
) {
    val scene get() = reading.scene
}

/** All Android tree reads for one service share this serial dispatcher. */
internal class WaSceneReader(
    private val service: AccessibilityService,
    private val reader: CoroutineDispatcher = Dispatchers.Default.limitedParallelism(1),
) {
    suspend fun read(request: WaReadRequest, isCurrent: () -> Boolean): WaScanResult = withContext(reader) {
        val sample = request.sample
        val observation = request.observation
        val display = request.display
        sample?.workerStart = SystemClock.elapsedRealtimeNanos()
        try {
            coroutineContext.ensureScanActive(isCurrent)
            val begin = SystemClock.uptimeMillis()
            // Android may cache both the window list and nodes until a callback
            // is delivered. Read after invalidating both on the serial reader.
            val activeWindow = request.target.activeWindow(sample)
            val cleared = (request.subtree || activeWindow >= 0) && Build.VERSION.SDK_INT >= 33 && try {
                service.clearCache()
            } catch (_: RuntimeException) {
                false
            }
            suspend fun read(pending: WaDisplayWake?): WaSceneReading = try {
                coroutineContext.ensureScanActive(isCurrent)
                if (observation != null) observation.fetchBeginNs = SystemClock.elapsedRealtimeNanos()
                val refreshing = display != null && pending == null
                sample?.fetchBegin(refreshing)
                val displays = if (Build.VERSION.SDK_INT >= 30) service.windowsOnAllDisplays else null
                val windows = if (displays != null) displays[Display.DEFAULT_DISPLAY]
                    else service.windows
                sample?.fetchEnd(refreshing)
                if (observation != null) observation.fetchEndNs = SystemClock.elapsedRealtimeNanos()
                val active = if (sample?.active == true && Build.VERSION.SDK_INT == 37) {
                    WaActiveRoot(service, if (cleared) activeWindow else -1,
                        displays?.size() == 1)
                } else null
                val reading = WaLockscreenScene.inspect(windows, request.powerNode, observation?.let { row ->
                    { app ->
                        row.metadata(app, SystemClock.elapsedRealtimeNanos())
                    }
                }, sample, active, pending, isCurrent)
                if (refreshing && displays?.size() != 1 && reading == WaSceneReading.MAIN)
                    WaSceneReading.UNKNOWN else reading
            } catch (cancelled: CancellationException) {
                throw cancelled
            } catch (error: RuntimeException) {
                Log.w("FluviBalanceOrb", "scan failed: ${error.javaClass.simpleName}")
                WaSceneReading.UNKNOWN
            }
            val observed = if (display != null && sample != null) {
                display.inspect(sample, { service.clearCache() }, ::read)
            } else read(null)
            sample?.completed(observed)
            WaScanResult(observed, begin, SystemClock.uptimeMillis(), cleared)
        } finally {
            sample?.workerEnd = SystemClock.elapsedRealtimeNanos()
        }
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

    private enum class TreeResult { CLEAR, INCOMPLETE, RESTRICTED }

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
            // Missing evidence rules out MAIN, but later windows can still veto.
            var complete = true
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
                    if (root == null) {
                        complete = false
                        continue
                    }
                    try {
                        coroutineContext.ensureScanActive(isCurrent)
                        val pkg = root.packageName?.toString()
                        if (pkg.isNullOrBlank()) complete = false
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
                            when (inspectTree(root, powerNode, sample, isCurrent)) {
                                TreeResult.RESTRICTED -> return WaSceneReading.NODE_RESTRICTION
                                TreeResult.INCOMPLETE -> complete = false
                                TreeResult.CLEAR -> Unit
                            }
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
            return if (complete && systemUiSeen) WaSceneReading.MAIN else WaSceneReading.UNKNOWN
        }

        @Suppress("DEPRECATION")
        private suspend fun inspectTree(
            root: AccessibilityNodeInfo, powerNode: AccessibilityNodeInfo?, sample: WaWakeSample?,
            isCurrent: () -> Boolean,
        ): TreeResult {
            val pending = ArrayDeque<AccessibilityNodeInfo>()
            val context = coroutineContext
            var result = TreeResult.CLEAR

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
                if (vetoOrEnqueue(root)) return TreeResult.RESTRICTED
                while (pending.isNotEmpty()) {
                    val parent = pending.first()
                    repeat(parent.childCount) { index ->
                        context.ensureScanActive(isCurrent)
                        val child = if (sample == null) parent.getChild(index) else sample.child { parent.getChild(index) }
                        if (child == null) result = TreeResult.INCOMPLETE
                        else if (vetoOrEnqueue(child)) return TreeResult.RESTRICTED
                    }
                    release(pending.removeFirst())
                }
                return result
            } finally {
                pending.forEach(::release)
            }
        }
    }
}
