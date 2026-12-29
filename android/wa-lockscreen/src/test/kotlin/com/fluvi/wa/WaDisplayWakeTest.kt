package com.fluvi.wa

import android.view.Display
import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test
import org.mockito.Mockito.*
import java.util.concurrent.FutureTask
import java.util.concurrent.TimeUnit

@Suppress("DEPRECATION")
class WaDisplayWakeTest {
    private val ready = WaSystemState(Display.STATE_ON, true, true)
    private var time = 0L
    private val sample = WaWakeSample(7, 3722, 1, true) { ++time }
    private val display = WaDisplayWake("trial", 8, 7, 3722, 9, ready)
    private fun screen() = display.join("trial", 8, 7, 3722, 9, ready, 85_699_000)

    @Test fun e7ScreenDuringFirstRootDropsOldTreeAndChecksFreshWindows() = runBlocking {
        val window = mock(AccessibilityWindowInfo::class.java)
        val root = mock(AccessibilityNodeInfo::class.java)
        val app = mock(AccessibilityWindowInfo::class.java)
        `when`(window.type).thenReturn(AccessibilityWindowInfo.TYPE_SYSTEM)
        `when`(app.type).thenReturn(AccessibilityWindowInfo.TYPE_APPLICATION)
        `when`(window.root).thenAnswer {
            assertTrue(screen())
            assertFalse(screen())
            time = 201_090_000
            root
        }
        var clears = 0
        val result = display.inspect(sample, { ++clears; true }) { pending ->
            val list = if (pending == null) listOf(app) else listOf(window)
            WaLockscreenScene.inspect(list, null, sample = sample, pending = pending)
        }
        assertEquals(WaSceneReading.APP_WINDOW_PRESENT, result)
        assertEquals(1, clears)
        verify(root).recycle()
        verify(root, never()).packageName
        verify(window).recycle()
        verify(app).recycle()
        verify(app, never()).root
        assertTrue(display.refreshNs > 201_090_000)
    }

    @Test fun signalWhileQueuedRunsOneFreshPassAndNoOldObservation() = runBlocking {
        assertTrue(screen())
        var reads = 0
        assertEquals(WaSceneReading.MAIN, display.inspect(sample, { true }) {
            assertNull(it)
            sample.fetchBegin(true)
            sample.fetchEnd(true)
            reads++
            WaSceneReading.MAIN
        })
        assertEquals(1, reads)
        assertTrue(sample.fetchStart > 0)
        assertEquals(sample.fetchStart, sample.refreshFetchStart)
        assertEquals(sample.fetchEnd, sample.refreshFetchEnd)
        assertFalse(screen())
    }

    @Test fun crossThreadSignalDuringRootRequiresNewSystemTreeIncludingChildren() = runBlocking {
        for (blocked in listOf(false, true)) {
            val gate = WaDisplayWake("trial", 8, 7, 3722, 9, ready)
            val read = WaWakeSample(7, 3722, 1, false) { ++time }
            val old = mock(AccessibilityWindowInfo::class.java)
            val current = mock(AccessibilityWindowInfo::class.java)
            val stale = mock(AccessibilityNodeInfo::class.java)
            val fresh = mock(AccessibilityNodeInfo::class.java)
            val copy = mock(AccessibilityNodeInfo::class.java)
            val child = mock(AccessibilityNodeInfo::class.java)
            `when`(old.type).thenReturn(AccessibilityWindowInfo.TYPE_SYSTEM)
            `when`(current.type).thenReturn(AccessibilityWindowInfo.TYPE_SYSTEM)
            `when`(old.root).thenAnswer {
                val offer = FutureTask { gate.join("trial", 8, 7, 3722, 9, ready, 2) }
                Thread(offer).start()
                assertTrue(offer.get(2, TimeUnit.SECONDS))
                stale
            }
            `when`(current.root).thenReturn(fresh)
            `when`(fresh.packageName).thenReturn("com.android.systemui")
            `when`(copy.isVisibleToUser).thenReturn(true)
            `when`(copy.childCount).thenReturn(1)
            `when`(copy.getChild(0)).thenReturn(child)
            `when`(child.isVisibleToUser).thenReturn(true)
            if (blocked) `when`(child.viewIdResourceName).thenReturn("element:BouncerContent")
            mockStatic(AccessibilityNodeInfo::class.java).use { nodes ->
                nodes.`when`<AccessibilityNodeInfo> { AccessibilityNodeInfo.obtain(fresh) }.thenReturn(copy)
                val result = gate.inspect(read, { true }) { pending ->
                    val w = if (pending == null) current else old
                    WaLockscreenScene.inspect(listOf(w), null, sample = read, pending = pending)
                }
                assertEquals(if (blocked) WaSceneReading.NODE_RESTRICTION else WaSceneReading.MAIN, result)
            }
            assertEquals(2, read.roots)
            assertEquals(1, read.children)
            verify(stale).recycle()
            verify(stale, never()).packageName
            verify(child).recycle()
            verify(fresh).recycle()
        }
    }

    @Test fun controlsRecordEligibleOverlapWithoutChangingTheScan() = runBlocking {
        val trial = WaWakeTrial()
        for (e in 1L..2L) {
            trial.observe(e, WaStage.EPISODE_OPEN, 1)
            val first = trial.begin(e, 8, 2)!!
            val read = WaWakeSample(e, 8, 2, first.active) { ++time }
            val gate = WaDisplayWake("trial", 1, e, 8, 4, ready, first.coordinateDisplay)
            read.display = gate
            read.fetchBegin(false)
            read.fetchEnd(false)
            val original = read.fetchStart to read.fetchEnd
            assertEquals(e == 2L, gate.join("trial", 1, e, 8, 4, ready, 3))
            if (gate.joined) {
                time = 3
                gate.inspect(read, { true }) {
                    read.fetchBegin(true)
                    read.fetchEnd(true)
                    WaSceneReading.MAIN
                }
                assertEquals(original, read.fetchStart to read.fetchEnd)
            }
            trial.finish(read, !gate.joined, 7)
        }
        val rows = trial.lines().lineSequence().filter { it.startsWith("WAKE_DISPLAY ") }.toList()
        assertEquals(2, rows.size)
        assertTrue(rows[0].contains("e=1 scan=8 coordinate=false signalEl=3 eligible=true joined=false"))
        assertTrue(rows[1].contains("e=2 scan=8 coordinate=true signalEl=3 eligible=true joined=true"))
        assertTrue(rows[1].endsWith("refreshEl=4 cleared=true refreshFetchStart=5 refreshFetchEnd=6"))
        assertFalse(trial.lines().contains("trial"))
    }

    @Test fun noSignalPreservesDisplayResultAndLateSignalRequiresOrdinaryScan() = runBlocking {
        assertEquals(WaSceneReading.MAIN, display.inspect(sample, { fail(); false }) {
            assertSame(display, it)
            assertFalse(display.seal())
            assertFalse(screen())
            WaSceneReading.MAIN
        })
        assertFalse(screen())
    }

    @Test fun differentOwnershipGateOrCaptureCannotJoin() {
        for (invalid in listOf(ready.copy(locked = false), ready.copy(interactive = false),
            ready.copy(displayState = Display.STATE_DOZE), WaSystemState.UNKNOWN)) {
            assertFalse(display.join("trial", 8, 7, 3722, 9, invalid, 4))
        }
        assertFalse(display.join(null, 8, 7, 3722, 9, ready, 4))
        assertFalse(display.join("other", 8, 7, 3722, 9, ready, 4))
        assertFalse(display.join("trial", 0, 7, 3722, 9, ready, 4))
        assertFalse(display.join("trial", 8, 6, 3722, 9, ready, 4))
        assertFalse(display.join("trial", 8, 7, 3723, 9, ready, 4))
        assertFalse(display.join("trial", 8, 7, 3722, 8, ready, 4))
        assertTrue(screen())
    }

    @Test fun freshPassMustBeCompleteAndAllVetoesWin() = runBlocking {
        for (issue in listOf("clear", "throw", "root", "child", "unknown", "restricted", "app", "complete")) {
            val gate = WaDisplayWake("trial", 8, 7, 3722, 9, ready)
            val read = WaWakeSample(7, 3722, 1, true) { ++time }
            var calls = 0
            val got = gate.inspect(read, {
                if (issue == "throw") error("failed cache clear")
                issue != "clear"
            }) { pending ->
                calls++
                if (pending != null) {
                    assertTrue(gate.join("trial", 8, 7, 3722, 9, ready, 4))
                    WaSceneReading.MAIN
                } else {
                    if (issue == "root") read.missingRoots++
                    if (issue == "child") read.missing++
                    when (issue) {
                        "unknown" -> WaSceneReading.UNKNOWN
                        "restricted" -> WaSceneReading.NODE_RESTRICTION
                        "app" -> WaSceneReading.APP_WINDOW_PRESENT
                        else -> WaSceneReading.MAIN
                    }
                }
            }
            assertEquals(2, calls)
            assertEquals(issue, when (issue) {
                "complete" -> WaSceneReading.MAIN
                "app" -> WaSceneReading.APP_WINDOW_PRESENT
                "restricted" -> WaSceneReading.NODE_RESTRICTION
                else -> WaSceneReading.UNKNOWN
            }, got)
        }
    }

    @Test fun interruptedOrRestrictedPassCannotTurnIntoAPositive() = runBlocking {
        val canceled = launch {
            val job = coroutineContext[Job]!!
            display.inspect(sample, { fail(); false }) {
                assertTrue(screen())
                job.cancel(CancellationException("new content"))
                WaSceneReading.MAIN
            }
            fail("canceled worker returned")
        }
        canceled.join()
        assertTrue(canceled.isCancelled)
        val gate = WaDisplayWake("trial", 8, 7, 3722, 9, ready)
        assertEquals(WaSceneReading.NODE_RESTRICTION, gate.inspect(sample, { fail(); false }) {
            assertTrue(gate.join("trial", 8, 7, 3722, 9, ready, 4))
            WaSceneReading.NODE_RESTRICTION
        })
    }

    @Test fun pairLikeRootModesAndKeepTrialBounded() {
        val trial = WaWakeTrial()
        for (e in 1L..4L) {
            trial.observe(e, WaStage.EPISODE_OPEN, 1)
            val read = trial.begin(e, 1, 2)!!
            assertEquals(e == 2L || e == 4L, read.coordinateDisplay)
            assertEquals(e == 2L || e == 3L, read.active)
            assertFalse(trial.begin(e, 2, 3)!!.coordinateDisplay)
        }
        assertTrue(trial.lines().contains("displayPlan=CONTROL,JOIN,CONTROL,JOIN"))
    }
}
