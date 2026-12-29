package com.fluvi.wa

import android.accessibilityservice.AccessibilityService
import android.os.SystemClock
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test
import org.mockito.Mockito.*

@Suppress("DEPRECATION")
class WaActiveRootTest {
    private val service = mock(AccessibilityService::class.java)
    private val system = window(12, true)
    private val other = window(13, false)
    private val root = node(12)
    private val copy = node(12)
    private var time = 0L
    private val sample = WaWakeSample(2, 1, 0, true) { ++time }
    private val lookup = WaActiveRoot(service, 12, true)

    private fun window(id: Int, active: Boolean) = mock(AccessibilityWindowInfo::class.java).also {
        `when`(it.type).thenReturn(AccessibilityWindowInfo.TYPE_SYSTEM)
        `when`(it.id).thenReturn(id)
        `when`(it.isActive).thenReturn(active)
        `when`(it.displayId).thenReturn(0)
    }

    private fun node(id: Int) = mock(AccessibilityNodeInfo::class.java).also {
        `when`(it.windowId).thenReturn(id)
        `when`(it.packageName).thenReturn("com.android.systemui")
        `when`(it.isVisibleToUser).thenReturn(true)
    }

    init {
        `when`(service.isCacheEnabled).thenReturn(true)
        `when`(service.getRootInActiveWindow(36)).thenReturn(root)
    }

    @Test fun onlyMatchingFreshSingleActiveDefaultSystemWindowQualifies() {
        val both = listOf(other, system)
        assertSame(system, lookup.candidate(both, sample))
        assertNull(lookup.candidate(listOf(other), sample))
        assertNull(lookup.candidate(both + window(14, true), sample))
        assertEquals(WaRootResult.AMBIGUOUS, sample.activeResult)
        assertNull(lookup.candidate(both + window(12, false), sample))
        assertNull(WaActiveRoot(service, -1, true).candidate(both, sample))
        assertNull(WaActiveRoot(service, 14, true).candidate(both, sample))
        assertEquals(WaRootResult.WRONG_TARGET, sample.activeResult)
        assertNull(WaActiveRoot(service, 12, false).candidate(both, sample))
        assertEquals(WaRootResult.DISPLAYS, sample.activeResult)
        `when`(system.displayId).thenReturn(1)
        assertNull(lookup.candidate(both, sample))
        `when`(system.displayId).thenReturn(0)
        `when`(system.type).thenReturn(AccessibilityWindowInfo.TYPE_INPUT_METHOD)
        assertNull(lookup.candidate(both, sample))
        `when`(system.type).thenReturn(AccessibilityWindowInfo.TYPE_SYSTEM)
        `when`(service.isCacheEnabled).thenReturn(false)
        assertNull(lookup.candidate(both, sample))
        assertEquals(WaRootResult.CACHE_OFF, sample.activeResult)
        verify(service, never()).getRootInActiveWindow(anyInt())
    }

    @Test fun applicationVetoPrecedesAnyActiveRead() = runBlocking {
        `when`(other.type).thenReturn(AccessibilityWindowInfo.TYPE_APPLICATION)
        assertEquals(WaSceneReading.APP_WINDOW_PRESENT,
            WaLockscreenScene.inspect(listOf(system, other), null, sample = sample, activeRoot = lookup))
        verify(service, never()).getRootInActiveWindow(anyInt())
        verify(system, never()).root
        verify(other).recycle()
        verify(system).recycle()
    }

    @Test fun earlyHintCannotGrantOnFailedClearOrIncompleteFallbackAndStillChecksVetoes() = runBlocking<Unit> {
        val event = mock(AccessibilityEvent::class.java)
        `when`(event.eventType).thenReturn(AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED)
        `when`(event.packageName).thenReturn("com.android.systemui")
        `when`(event.contentChangeTypes).thenReturn(5)
        `when`(event.windowId).thenReturn(12)
        `when`(event.displayId).thenReturn(0)
        val target = WaWakeTarget.from(event, 37, opening = false)
        `when`(system.root).thenReturn(root)
        mockStatic(AccessibilityNodeInfo::class.java).use { nodes ->
            nodes.`when`<AccessibilityNodeInfo> { AccessibilityNodeInfo.obtain(root) }.thenReturn(copy)
            suspend fun inspect(cleared: Boolean, windows: List<AccessibilityWindowInfo>): WaSceneReading {
                val read = WaWakeSample(28, 29714, 49, true) { ++time }
                val id = target.activeWindow(read)
                assertEquals(12, id)
                val active = WaActiveRoot(service, if (cleared) id else -1, true)
                val result = WaLockscreenScene.inspect(windows, null, sample = read, activeRoot = active)
                if (!cleared && result != WaSceneReading.APP_WINDOW_PRESENT) {
                    assertEquals(WaRootResult.CLEAR_FAILED, read.activeResult)
                }
                return result
            }
            assertEquals(WaSceneReading.UNKNOWN, inspect(false, listOf(system)))
            `when`(system.isActive).thenReturn(false)
            assertEquals(WaSceneReading.UNKNOWN, inspect(true, listOf(system, other)))
            `when`(other.type).thenReturn(AccessibilityWindowInfo.TYPE_APPLICATION)
            assertEquals(WaSceneReading.APP_WINDOW_PRESENT, inspect(false, listOf(system, other)))
            `when`(copy.viewIdResourceName).thenReturn("element:BouncerContent")
            assertEquals(WaSceneReading.NODE_RESTRICTION, inspect(false, listOf(system)))
            verify(service, never()).getRootInActiveWindow(anyInt())
            `when`(system.isActive).thenReturn(true)
            `when`(copy.viewIdResourceName).thenReturn(null)
            assertEquals(WaSceneReading.MAIN, inspect(true, listOf(system)))
            verify(service).getRootInActiveWindow(36)
        }
    }

    @Test fun replacesOnlyTheMatchingRootAndInspectsOtherWindows() = runBlocking {
        val second = node(13)
        val shade = node(13)
        `when`(other.root).thenReturn(second)
        `when`(shade.viewIdResourceName).thenReturn("com.android.systemui:id/quick_settings_panel")
        mockStatic(AccessibilityNodeInfo::class.java).use { nodes ->
            nodes.`when`<AccessibilityNodeInfo> { AccessibilityNodeInfo.obtain(root) }.thenReturn(copy)
            nodes.`when`<AccessibilityNodeInfo> { AccessibilityNodeInfo.obtain(second) }.thenReturn(shade)
            assertEquals(WaSceneReading.NODE_RESTRICTION,
                WaLockscreenScene.inspect(listOf(system, other), null, sample = sample, activeRoot = lookup))
        }
        verify(service).getRootInActiveWindow(36)
        verify(system, never()).root
        verify(other).root
        listOf(root, copy, second, shade).forEach { verify(it).recycle() }
        assertEquals(2L, sample.rootNs)
        assertEquals(1L, sample.activeNs)
        assertEquals(WaRootResult.MATCH, sample.activeResult)
    }

    @Test fun ordinaryChildCheckStillFindsCredentialAndIncompleteEvidenceCannotGrant() = runBlocking {
        val credential = node(12)
        `when`(credential.viewIdResourceName).thenReturn("element:BouncerContent")
        `when`(copy.childCount).thenReturn(1)
        `when`(copy.getChild(0)).thenReturn(credential, null)
        mockStatic(AccessibilityNodeInfo::class.java).use { nodes ->
            nodes.`when`<AccessibilityNodeInfo> { AccessibilityNodeInfo.obtain(root) }.thenReturn(copy)
            assertEquals(WaSceneReading.NODE_RESTRICTION,
                WaLockscreenScene.inspect(listOf(system), null, sample = sample, activeRoot = lookup))
            val incomplete = WaWakeSample(2, 2, 0, true) { ++time }
            assertEquals(WaSceneReading.UNKNOWN,
                WaLockscreenScene.inspect(listOf(system), null, sample = incomplete, activeRoot = lookup))
            assertEquals(1, incomplete.missing)
        }
        verify(copy, never()).getChild(anyInt(), anyInt())
        verify(credential).recycle()
    }

    @Test fun wrongWindowForeignPackageOrMissingActiveRootCannotGrantFromOtherSystemUi() = runBlocking {
        val wrong = node(17)
        val foreign = node(12)
        `when`(foreign.packageName).thenReturn("another")
        `when`(service.getRootInActiveWindow(36)).thenReturn(wrong, foreign, null)
        val second = node(13)
        val secondCopy = node(13)
        `when`(other.root).thenReturn(second)
        mockStatic(AccessibilityNodeInfo::class.java).use { nodes ->
            nodes.`when`<AccessibilityNodeInfo> { AccessibilityNodeInfo.obtain(second) }.thenReturn(secondCopy)
            repeat(3) {
                val read = WaWakeSample(2, it.toLong(), 0, true) { ++time }
                assertEquals(WaSceneReading.UNKNOWN,
                    WaLockscreenScene.inspect(listOf(other, system), null, sample = read, activeRoot = lookup))
                assertEquals(if (it == 2) WaRootResult.MISSING else WaRootResult.MISMATCH, read.activeResult)
            }
        }
        verify(wrong).recycle()
        verify(foreign).recycle()
        verify(system, times(3)).recycle()
    }

    @Test fun supersessionDuringPlatformCallReleasesRootAndWindowsWithoutTraversal() = runBlocking {
        val job = launch {
            val current = coroutineContext[Job]!!
            `when`(service.getRootInActiveWindow(36)).thenAnswer { current.cancel(); root }
            WaLockscreenScene.inspect(listOf(system, other), null, sample = sample, activeRoot = lookup)
            fail("Canceled lookup returned a decision")
        }
        job.join()
        assertTrue(job.isCancelled)
        verify(root).recycle()
        verify(other, never()).root
        verify(system).recycle()
        verify(other).recycle()
    }

    @Test fun bothArmsGrantWithCompleteTreeAndOnlyActiveArmUsesMatchedRoot() = runBlocking {
        `when`(system.root).thenReturn(root)
        val trial = WaWakeTrial()
        mockStatic(AccessibilityNodeInfo::class.java).use { nodes ->
            nodes.`when`<AccessibilityNodeInfo> { AccessibilityNodeInfo.obtain(root) }.thenReturn(copy)
            mockStatic(SystemClock::class.java).use { clock ->
                clock.`when`<Long> { SystemClock.elapsedRealtimeNanos() }.thenAnswer { ++time }
                for (e in 1L..4L) {
                    trial.observe(e, WaStage.EPISODE_OPEN, 1)
                    val read = trial.begin(e, 8, 2)!!
                    read.result = WaLockscreenScene.inspect(listOf(system), null, sample = read, activeRoot = lookup)
                    assertEquals(WaSceneReading.MAIN, read.result)
                    trial.finish(read, e == 2L, 3)
                    if (e != 2L) trial.observe(e, WaStage.SCAN_APPLY, 4, scene = WaLockscreenScene.MAIN, scan = 8)
                }
            }
        }
        verify(service, times(2)).getRootInActiveWindow(36)
        verify(system, times(2)).root
        assertEquals(listOf(0, 1, 1, 0), trial.matches())
        val report = trial.lines()
        assertTrue(report.contains("wakePlan=STOCK,ACTIVE,ACTIVE,STOCK"))
        assertTrue(report.lines().first { it.startsWith("WAKE_TRIAL n=2 ") }.contains("mainScan=0"))
        assertTrue(report.lines().first { it.startsWith("WAKE_TRIAL n=3 ") }.contains("mainScan=8"))
    }

    @Test fun noCacheClearKeepsWindowLookupAndMissingSecondaryRootCannotAuthorizeActiveScan() = runBlocking {
        `when`(system.root).thenReturn(root)
        mockStatic(AccessibilityNodeInfo::class.java).use { nodes ->
            nodes.`when`<AccessibilityNodeInfo> { AccessibilityNodeInfo.obtain(root) }.thenReturn(copy)
            assertEquals(WaSceneReading.MAIN, WaLockscreenScene.inspect(
                listOf(system), null, sample = sample, activeRoot = WaActiveRoot(service, -1, true),
            ))
            assertEquals(WaRootResult.NO_REFRESH, sample.activeResult)
            verify(system).root
            verify(service, never()).getRootInActiveWindow(anyInt())
            val read = WaWakeSample(2, 2, 0, true) { ++time }
            assertEquals(WaSceneReading.UNKNOWN, WaLockscreenScene.inspect(
                listOf(system, other), null, sample = read, activeRoot = lookup,
            ))
            verify(service).getRootInActiveWindow(36)
            assertEquals(1, read.missingRoots)
        }
    }
}
