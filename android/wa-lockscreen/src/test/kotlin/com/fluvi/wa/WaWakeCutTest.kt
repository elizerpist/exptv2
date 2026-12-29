package com.fluvi.wa

import org.junit.Assert.*
import org.junit.Test

class WaWakeCutTest {
    private val trial = WaWakeTrial(ordinary = true).apply { observe(5, WaStage.EPISODE_OPEN, 100) }
    private fun start(scan: Long) = trial.begin(5, scan, 110)!!
    private fun line(scan: Long) = trial.lines().lineSequence().single { it.startsWith("WAKE_CUT e=5 scan=$scan ") }

    @Test fun ordinaryOneWakeNeverChangesStrategyOrEnablesDisplayJoin() {
        val s = start(1)
        assertFalse(s.active)
        assertFalse(s.coordinateDisplay)
        assertNotNull(s.cut)
        trial.finish(s, false, 130)
        trial.observe(5, WaStage.ATTACH, 140, window = 3)
        assertNull(trial.begin(5, 2, 150))
        trial.observe(6, WaStage.EPISODE_OPEN, 200)
        assertNull(trial.begin(6, 3, 210))
        assertTrue(trial.lines().contains("wakePlan=STOCK displayPlan=OFF"))
        assertTrue(line(1).contains("phase=NONE"))
        val normal = WaWakeTrial()
        normal.observe(5, WaStage.EPISODE_OPEN, 100)
        assertNull(normal.begin(5, 1, 120)!!.cut)
    }

    @Test fun childInFlightKeepsFirstCauseAndDoesNotCreditLaterWorkerResult() {
        var t = 150L
        val s = trial.begin(5, 1, 110) { t }!!
        s.workerStart = 120
        s.fetchStart = 125
        s.fetchEnd = 130
        s.root(false) { t = 160; true }
        s.child { t = 170; true }
        s.child {
            trial.invalidate(1, 180, WaWakeCause.CONTENT_BATCH, WaSource.ACCESSIBILITY, 2048, 41, 39)
            trial.invalidate(1, 185, WaWakeCause.REPLACE, WaSource.DISPLAY)
            t = 210
            true
        }
        s.completed(WaSceneReading.MAIN, 220)
        s.workerEnd = 221
        trial.finish(s, true, 250)
        assertTrue(line(1).contains("cause=CONTENT_BATCH src=ACCESSIBILITY event=2048 recvUp=41 eventUp=39"))
        assertTrue(line(1).contains("phase=CHILD callStart=170 callEnd=210 rootsDone=1 childrenDone=1"))
        assertTrue(line(1).contains("resultEl=220 before=NO"))
        assertTrue(trial.lines().contains("mainScan=0"))
    }

    @Test fun resultBeforeRevocationIsDistinctFromApplyAndFromAttach() {
        val a = start(7)
        a.workerStart = 115
        a.completed(WaSceneReading.MAIN, 132)
        a.workerEnd = 133
        trial.invalidate(7, 136, WaWakeCause.REPLACE, WaSource.DISPLAY)
        val b = start(8)
        trial.finish(a, true, 148)
        trial.end(a)
        b.workerStart = 151
        b.completed(WaSceneReading.MAIN, 160)
        b.workerEnd = 162
        trial.finish(b, false, 164)
        trial.observe(5, WaStage.SCAN_APPLY, 166, scene = WaLockscreenScene.MAIN, scan = 8)
        trial.invalidate(8, 168, WaWakeCause.WITHDRAW, WaSource.SCREEN_OFF, reason = WaHideReason.SCREEN_OFF)
        trial.end(b)
        assertTrue(line(7).contains("phase=RESULT"))
        assertTrue(line(7).contains("before=YES applyEl=0"))
        assertTrue(line(8).contains("phase=APPLIED"))
        assertTrue(line(8).contains("reason=SCREEN_OFF"))
        assertTrue(line(8).contains("before=YES applyEl=166"))
        assertTrue(trial.lines().contains("mainScan=8"))
    }

    @Test fun tiedReturnAndMissingFetchEndDoNotImplyKnownPhase() {
        val a = start(1)
        a.workerStart = 115
        a.completed(WaSceneReading.MAIN, 120)
        trial.finish(a, false, 125)
        trial.invalidate(1, 125, WaWakeCause.REPLACE, WaSource.DISPLAY)
        trial.end(a)
        val b = start(2)
        b.workerStart = 130
        b.fetchStart = 140
        trial.invalidate(2, 145, WaWakeCause.REPLACE, WaSource.DISPLAY)
        trial.finish(b, true, 150)
        assertTrue(line(1).contains("phase=UNKNOWN"))
        assertTrue(line(2).contains("phase=UNKNOWN"))
    }

    @Test fun boundedExportSurvivesChurnAndReportsTiesAndOverflows() {
        repeat(200) { n ->
            val s = start(n+1L)
            if (n == 1) {
                s.workerStart = 115
                s.completed(WaSceneReading.MAIN, 120)
            }
            if (n == 2) {
                s.workerStart = 115
                s.fetchStart = 115
                s.fetchEnd = 116
                repeat(1000) { s.cut!!.call(false, 116, 117) }
            }
            trial.invalidate(s.scan, 120, WaWakeCause.REPLACE, WaSource.DISPLAY)
            trial.finish(s, true, 135)
            trial.end(s)
        }
        assertTrue(line(1).contains("phase=QUEUED"))
        assertTrue(line(2).contains("before=UNKNOWN"))
        assertTrue(line(3).contains("phase=OVERFLOW"))
        assertTrue(line(3).contains("rootsDone=-1 childrenDone=-1"))
        assertTrue(line(200).contains("before=UNKNOWN"))
        assertTrue(trial.lines().contains("omitted=160"))
        val text = waCaptureText("$WA_CAPTURE_MAGIC_V2\n" + trial.lines(), emptyList()).first
        assertTrue(text.length <= WA_CAPTURE_BYTES)
        assertTrue(text.endsWith("sha256=" + waCaptureDigest(text.substringBeforeLast("sha256=")) + "\n"))
    }
}
