package com.fluvi.wa

import android.view.accessibility.AccessibilityNodeInfo as Node
import android.view.accessibility.AccessibilityWindowInfo as Win
import kotlinx.coroutines.*
import org.junit.Assert.*
import org.junit.Test
import org.mockito.Mockito.*
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

@Suppress("DEPRECATION")
class WaWakeOrderTest {
    @Test fun cancelInsideChild() = ordered(false)
    @Test fun completedButUndelivered() = ordered(true)

    private fun ordered(afterResult: Boolean) = runBlocking<Unit> {
        val trial = WaWakeTrial(ordinary = true)
        val now = System::nanoTime
        trial.observe(3, WaStage.EPISODE_OPEN, now())
        val s = trial.begin(3, 10, now(), now)!!
        val reached = CountDownLatch(1)
        val resume = CountDownLatch(1)
        val worker = Executors.newSingleThreadExecutor().asCoroutineDispatcher()
        val window = mock(Win::class.java)
        val root = mock(Node::class.java)
        val copy = root
        val leaf = mock(Node::class.java)
        fun blockWorker() {
            reached.countDown()
            check(resume.await(15,TimeUnit.SECONDS))
        }
        `when`(window.type).thenReturn(Win.TYPE_SYSTEM)
        `when`(window.root).thenReturn(root)
        `when`(root.packageName).thenReturn("com.android.systemui")
        `when`(copy.isVisibleToUser).thenReturn(true)
        `when`(leaf.isVisibleToUser).thenReturn(true)
        `when`(copy.childCount).thenReturn(1)
        `when`(copy.getChild(0)).thenAnswer {
            if (!afterResult) blockWorker()
            leaf
        }
        worker.use {
            val job = launch(start=CoroutineStart.UNDISPATCHED) {
                try {
                    withContext(worker) {
                        mockStatic(Node::class.java).use { statics ->
                            statics.`when`<Node> { Node.obtain(root) }.thenReturn(copy)
                            s.workerStart=now()
                            try {
                                s.fetchBegin(false)
                                val windows = listOf(window)
                                s.fetchEnd(false)
                                val answer=WaLockscreenScene.inspect(windows, null, sample=s)
                                s.completed(answer)
                                if (afterResult) blockWorker()
                            } finally {
                                s.workerEnd=now()
                            }
                        }
                    }
                    fail("Stale result reached caller")
                } catch (e: CancellationException) {
                    trial.finish(s, true, now())
                } finally {
                    trial.end(s)
                }
            }
            try {
                assertTrue(reached.await(15,TimeUnit.SECONDS))
                val c=trial.invalidate(10, now(), WaWakeCause.CONTENT_BATCH, WaSource.ACCESSIBILITY, 2048)!!
                c.cancelRequestNs=now()
                job.cancel()
                assertFalse(trial.lines().contains("WAKE_CUT "))
                assertTrue(trial.lines().contains("unfinished=1"))
            } finally { resume.countDown() }
            job.join()
        }
        val line=trial.lines().lineSequence().single { it.startsWith("WAKE_CUT ") }
        assertTrue(line.contains("applyEl=0"))
        assertTrue(s.canceled)
        if (afterResult) {
            assertTrue(line.contains("phase=RESULT"))
            assertTrue(line.contains("result=MAIN"))
            assertTrue(line.contains("before=YES"))
        } else {
            assertTrue(line.contains("phase=CHILD"))
            assertTrue(line.contains("rootsDone=1 childrenDone=0"))
            assertTrue(line.contains("result=UNOBSERVED"))
            assertTrue(line.contains("before=UNKNOWN"))
        }
        assertTrue(trial.lines().contains("mainScan=0"))
    }
}
