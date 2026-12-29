package com.fluvi.wa

import android.os.SystemClock
import android.util.Log
import android.view.Display
import android.view.accessibility.AccessibilityNodeInfo
import kotlin.coroutines.CoroutineContext
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.currentCoroutineContext
import org.junit.Assert.*
import org.junit.Test
import org.mockito.Mockito.mockStatic

class WaScanCoordinatorTest {
    private class MainQueue : CoroutineDispatcher() {
        private val tasks = ArrayDeque<Runnable>()
        override fun dispatch(context: CoroutineContext, block: Runnable) { tasks.addLast(block) }
        fun step() = tasks.removeFirst().run()
        fun drain() {
            repeat(20) {
                if (tasks.isEmpty()) return
                step()
            }
            fail("Unexpected scan loop")
        }
    }

    private class Harness : WaScanHost {
        val main = MainQueue()
        val episode = WaWakeEpisode()
        val tracking = WaUnlockTracking()
        override var session = 1L
        override var lastState = WaSystemState(Display.STATE_ON, true, true)
        override var hasAmbient = false
        var owner: WaAttachment? = null
        var reading = WaSceneReading.MAIN
        var copies = 0
        var onRead: () -> Unit = {}
        var onHide: () -> Unit = {}
        var job: Job? = null
        var post: Runnable? = null
        val calls = mutableListOf<String>()
        val scans: WaScanCoordinator = WaScanCoordinator(
            this, episode, tracking, CoroutineScope(main),
            WaWakeRefresh({ post = it }, { post = null }) { _, _, _ -> offer() },
        ) { _, current ->
            check(current())
            job = currentCoroutineContext()[Job]
            onRead()
            WaScanResult(reading, 1, 2, false)
        }

        init {
            tracking.connect(session)
            episode.connect()
            check(episode.admit(lastState))
        }

        fun offer() { scans.offerScan(WaSource.ACCESSIBILITY) }
        override fun orbOwner() = owner
        override fun hasOrbAttachment() = owner != null
        override fun copyPowerNode(): AccessibilityNodeInfo? {
            copies++
            return null
        }
        override fun revokeRestrictedAmbient() { calls += "revoke" }
        override fun scheduleExpiry() { calls += "expiry" }
        override fun checkState(source: WaSource): Boolean {
            calls += source.name
            return lastState.ready
        }
        override fun showOrb(episode: Long, animate: Boolean): Boolean {
            calls += "show:$episode:$animate"
            return true
        }
        override fun hideOrb(reason: WaHideReason, unlock: WaUnlockTrigger?): Long {
            onHide()
            calls += "hide:$reason"
            return 1
        }
    }

    private fun replay(test: Harness.() -> Unit) {
        mockStatic(SystemClock::class.java).use {
            mockStatic(Log::class.java).use {
                val h = Harness()
                h.test()
                h.main.drain()
                assertFalse(h.scans.isActive)
            }
        }
    }

    @Test fun replacementDuringFirstYieldAllowsOnlyTheSuccessorToAdd() = replay {
        // R65 e7. Request 621 reached MAIN, then content changed before add.
        offer()
        main.step()
        assertEquals(listOf("SCAN_APPLY"), calls)
        assertEquals(WaLockscreenScene.MAIN, scans.scene)
        scans.contentChanged(10, 9, WaWakeTarget.NONE)
        checkNotNull(post).run()
        main.drain()
        assertEquals(listOf("SCAN_APPLY", "SCAN_APPLY", "ADD_RECHECK", "show:1:true"), calls)
        assertTrue(episode.entranceAdmitted)
    }

    @Test fun withdrawalHidesBeforeCancelAndClearsPendingRefresh() = replay {
        offer()
        main.step()
        onHide = {
            assertTrue(job!!.isActive)
            assertEquals(WaLockscreenScene.UNKNOWN, scans.scene)
        }
        episode.close(WaBarrier.SLEEP)
        scans.withdraw(WaHideReason.SCREEN_OFF, WaSource.SCREEN_OFF, terminal = true)
        assertTrue(job!!.isCancelled)
        main.drain()
        assertEquals(listOf("SCAN_APPLY", "hide:SCREEN_OFF"), calls)
        onHide = {}
        scans.contentChanged(5, 3, WaWakeTarget.NONE)
        val stale = checkNotNull(post)
        scans.withdraw(WaHideReason.INTERRUPT, WaSource.INTERRUPT)
        assertNull(post)
        stale.run()
        assertFalse(scans.isActive)
    }

    @Test fun appWindowRevokesLiveContentBeforeSchedulingConfirmation() = replay {
        owner = WaAttachment(session, episode.id, 9, 36, 112)
        tracking.attached(owner!!, Display.DEFAULT_DISPLAY)
        reading = WaSceneReading.APP_WINDOW_PRESENT
        offer()
        main.drain()
        assertEquals(listOf("revoke", "hide:RESTRICTED", "expiry"), calls)
        assertEquals(WaLockscreenScene.RESTRICTED, scans.scene)
    }

    @Test fun staleResultWithoutJobCancellationCannotHideAnotherOwner() = replay {
        reading = WaSceneReading.APP_WINDOW_PRESENT
        onRead = { owner = WaAttachment(session, episode.id, 9, 36, 112) }
        offer()
        main.drain()
        assertTrue(calls.isEmpty())
    }

    @Test fun generationOrEpisodeOrSessionChangeBlocksAddEvenWhenJobStillActive() {
        for (change in 1..3) replay {
            offer()
            main.step()
            when (change) {
                1 -> tracking.attached(WaAttachment(session, episode.id, 1, 36, 112), 0)
                2 -> episode.close(WaBarrier.SLEEP)
                3 -> session++
            }
            main.drain()
            assertEquals(listOf("SCAN_APPLY"), calls)
            assertFalse(episode.entranceAdmitted)
        }
    }

    @Test fun freshNegativeOrAmbientAtAddPreventsEntrance() {
        for (change in 1..3) replay {
            offer()
            main.step()
            when (change) {
                1 -> lastState = lastState.copy(locked = false)
                2 -> hasAmbient = true
                3 -> lastState = lastState.copy(displayState = Display.STATE_DOZE)
            }
            main.drain()
            assertEquals(listOf("SCAN_APPLY", "ADD_RECHECK"), calls)
            assertFalse(episode.entranceAdmitted)
        }
    }

    @Test fun restrictionWinsImmediatelyAndUnknownNeverAuthorizes() = replay {
        reading = WaSceneReading.NODE_RESTRICTION
        offer()
        main.drain()
        assertEquals(listOf("revoke", "hide:RESTRICTED"), calls)
        calls.clear()
        reading = WaSceneReading.UNKNOWN
        offer()
        main.drain()
        assertEquals(listOf("SCAN_APPLY", "hide:UNKNOWN"), calls)
    }

    @Test fun screenOnAloneCannotGrantAnEntranceAndLateSignalDoesNotReopen() = replay {
        episode.close(WaBarrier.SLEEP, newSleepSignal = true)
        episode.wakeSignal()
        lastState = lastState.copy(locked = false)
        assertFalse(episode.admit(lastState))
        episode.close(WaBarrier.UNLOCKED, observed = true)
        lastState = lastState.copy(locked = true)
        assertTrue(episode.admit(lastState))
        offer()
        offer()
        offer()
        main.drain()
        // The first two were canceled before launch. They cannot release a power
        // hint from their finally block, so they must not obtain one either.
        assertEquals(1, copies)
        assertEquals(listOf("SCAN_APPLY", "ADD_RECHECK", "show:2:true"), calls)
        episode.wakeSignal()
        assertTrue(episode.admit(lastState))
        assertEquals(2L, episode.id)
    }
}
