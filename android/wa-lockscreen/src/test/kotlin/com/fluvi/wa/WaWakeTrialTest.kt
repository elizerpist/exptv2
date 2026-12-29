package com.fluvi.wa

import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test
import org.mockito.Mockito.*

@Suppress("DEPRECATION")
class WaWakeTrialTest {
    @Test fun reportDistinguishesActiveHintsFromResultsEvenWhenSupersededBeforeWorkerStart() {
        val trial = WaWakeTrial()
        trial.observe(27, WaStage.EPISODE_OPEN, 1)
        trial.observe(28, WaStage.EPISODE_OPEN, 2)
        val queued = trial.begin(28, 29712, 3)!!
        trial.finish(queued, canceled = true, at = 4)
        val lines = trial.lines().lines()
        assertTrue(lines.first().endsWith("nullRoots,nullChildren,activeHint"))
        assertTrue(lines.single { it.startsWith("WAKE_READ") }.endsWith(",SKIPPED,0,0,0,NONE"))
        assertEquals(listOf(0, 0), trial.matches())
    }

    @Test fun experimentRequiresHumanAndroid17OrdinaryTimeoutAndNoAmbient() {
        assertTrue(WaWakeTrial.supported(true, "HUMAN_DIAGNOSTIC", 37, 50, false))
        assertFalse(WaWakeTrial.supported(false, "HUMAN_DIAGNOSTIC", 37, 50, false))
        assertFalse(WaWakeTrial.supported(true, "NORMAL_APP", 37, 50, false))
        assertFalse(WaWakeTrial.supported(true, "HUMAN_DIAGNOSTIC", 36, 50, false))
        assertFalse(WaWakeTrial.supported(true, "HUMAN_DIAGNOSTIC", 37, 0, false))
        assertFalse(WaWakeTrial.supported(true, "HUMAN_DIAGNOSTIC", 37, 50, true))
    }

    @Test fun fourOpeningsPinStrategyAcrossCancellationsAndOnlyMatchFirstWindow() {
        val trial = WaWakeTrial()
        assertNull(trial.begin(4, 1, 1))
        for ((i, active) in listOf(false, true, true, false).withIndex()) {
            val e = i + 5L
            trial.observe(e, WaStage.EPISODE_OPEN, 100)
            assertNull(trial.begin(e - 1, 1, 105))
            val first = trial.begin(e, 1, 110)!!
            assertEquals(active, first.active)
            trial.finish(first, true, 120)
            assertEquals(active, trial.begin(e, 2, 130)!!.active)
            trial.observe(e, WaStage.ATTACH, 200, 7)
            assertNull(trial.begin(e, 3, 210))
            trial.observe(e, WaStage.FIRST_NONZERO, 300, 8)
            assertEquals(-1L, trial.progress().last())
            trial.observe(e, WaStage.FIRST_NONZERO, 9_000_100, 7)
            trial.observe(e, WaStage.ATTACH, 10_000_100, 8)
            trial.observe(e, WaStage.FIRST_NONZERO, 11_000_100, 8)
        }
        trial.observe(9, WaStage.EPISODE_OPEN, 220)
        assertNull(trial.begin(9, 4, 230))
        assertEquals(listOf(9L, 9L, 9L, 9L), trial.progress())
        assertTrue(trial.lines().contains("cancel=1"))
    }

    @Test fun cancellationPreservesWorkerEvidenceWithoutCreditingAResultToMain() {
        val trial = WaWakeTrial()
        trial.observe(1, WaStage.EPISODE_OPEN, 20)
        val sample = trial.begin(1, 33, 25)!!
        sample.workerStart = 50
        sample.fetchStart = 60
        sample.fetchEnd = 90
        sample.workerEnd = 170
        sample.result = WaSceneReading.MAIN
        trial.observe(2, WaStage.EPISODE_OPEN, 200)
        trial.finish(sample, true, 210)
        val first = trial.lines().lineSequence().first { it.startsWith("WAKE_TRIAL ") }
        assertTrue(first, first.contains("e=1 ") && first.contains("cancel=1") && first.contains("mainNs=-1"))
        assertTrue(trial.lines().contains("33,25,50,60,90,170,210,MAIN,1,"))
        assertEquals(listOf(-1L, -1L), trial.progress())
    }

    @Test fun highChurnCannotEvictOpeningOrFinalAttemptOrExceedReportBudget() {
        val trial = WaWakeTrial()
        for (e in 1L..4L) {
            trial.observe(e, WaStage.EPISODE_OPEN, 1)
            for (scan in 1L..200L) {
                trial.finish(trial.begin(e, scan, 2)!!, scan < 200, 10)
            }
        }
        val text = trial.lines()
        assertEquals(4, text.lines().count { it.startsWith("WAKE_TRIAL ") })
        assertTrue(text.contains("attempts=200 cancel=199"))
        assertTrue(text.contains("200,2,"))
        assertTrue(text.length < 32768)
        val report = waCaptureText("$WA_CAPTURE_MAGIC_V2\n$text", emptyList()).first
        assertTrue(report.length <= WA_CAPTURE_BYTES)
        assertTrue(report.endsWith("sha256=${waCaptureDigest(report.substringBeforeLast("sha256="))}\n"))
    }

    @Test fun activeTrialWithoutAnEligibleRootUsesOriginalCredentialRead() = runBlocking {
        val window = mock(AccessibilityWindowInfo::class.java)
        val root = mock(AccessibilityNodeInfo::class.java)
        val copy = mock(AccessibilityNodeInfo::class.java)
        val credential = mock(AccessibilityNodeInfo::class.java)
        `when`(window.type).thenReturn(AccessibilityWindowInfo.TYPE_SYSTEM)
        `when`(window.root).thenReturn(root)
        `when`(root.packageName).thenReturn("com.android.systemui")
        `when`(copy.isVisibleToUser).thenReturn(true)
        `when`(copy.childCount).thenReturn(1)
        `when`(copy.getChild(0, 36)).thenReturn(null)
        `when`(copy.getChild(0)).thenReturn(credential)
        `when`(credential.isVisibleToUser).thenReturn(true)
        `when`(credential.viewIdResourceName).thenReturn("element:BouncerContent")
        val sample = WaWakeSample(2, 4, 60, true) { 101L }
        mockStatic(AccessibilityNodeInfo::class.java).use { nodes ->
            nodes.`when`<AccessibilityNodeInfo> { AccessibilityNodeInfo.obtain(root) }.thenReturn(copy)
            assertEquals(WaSceneReading.NODE_RESTRICTION,
                WaLockscreenScene.inspect(listOf(window), null, sample = sample))
        }
        verify(copy, never()).getChild(0, 36)
        assertEquals(0, sample.missing)
        assertEquals(1, sample.children)
        verify(credential).recycle()
    }

    @Test fun bothArmsUseOrdinaryChildrenAndStillRejectTheShade() = runBlocking {
        for (pkg in listOf("com.android.systemui", "android")) {
            for (active in listOf(false, true)) {
                val system = mock(AccessibilityWindowInfo::class.java)
                val root = mock(AccessibilityNodeInfo::class.java)
                val copy = mock(AccessibilityNodeInfo::class.java)
                val child = mock(AccessibilityNodeInfo::class.java)
                `when`(system.type).thenReturn(AccessibilityWindowInfo.TYPE_SYSTEM)
                `when`(system.root).thenReturn(root)
                `when`(root.packageName).thenReturn(pkg)
                `when`(copy.isVisibleToUser).thenReturn(true)
                `when`(copy.childCount).thenReturn(1)
                `when`(copy.getChild(0)).thenReturn(child)
                `when`(copy.getChild(0, 36)).thenReturn(child)
                `when`(child.isVisibleToUser).thenReturn(true)
                `when`(child.viewIdResourceName).thenReturn("com.android.systemui:id/quick_settings_panel")
                var now = 100L
                val sample = WaWakeSample(2, 4, 60, active) { ++now }
                mockStatic(AccessibilityNodeInfo::class.java).use { nodes ->
                    nodes.`when`<AccessibilityNodeInfo> { AccessibilityNodeInfo.obtain(root) }.thenReturn(copy)
                    assertEquals(WaSceneReading.NODE_RESTRICTION,
                        WaLockscreenScene.inspect(listOf(system), null, sample = sample))
                }
                verify(copy, never()).getChild(0, 36)
                verify(copy).getChild(0)
                verify(system).root
                verify(system).recycle()
                listOf(root, copy, child).forEach { verify(it).recycle() }
                assertEquals(1L, sample.childNs)
                assertEquals(1L, sample.rootNs)
            }
        }
    }
}
