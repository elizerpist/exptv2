package com.fluvi.wa

import android.os.SystemClock
import android.util.Log
import android.view.Display
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import kotlin.coroutines.CoroutineContext
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.currentCoroutineContext
import org.junit.Assert.*
import org.junit.Test
import org.mockito.Mockito.*

class WaScanCoordinatorTest {
    private class MainQueue : CoroutineDispatcher() {
        private val tasks = LinkedBlockingQueue<Runnable>()
        override fun dispatch(context: CoroutineContext, block: Runnable) { tasks.add(block) }
        fun step() = tasks.remove().run()
        fun awaitReattach() = checkNotNull(tasks.poll(2, TimeUnit.SECONDS)).run()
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
        var reader: WaSceneReader? = null
        var cacheCleared = false
        var copies = 0
        var onRead: () -> Unit = {}
        var onHide: () -> Unit = {}
        var job: Job? = null
        var post: Runnable? = null
        val calls = mutableListOf<String>()
        val scans: WaScanCoordinator = WaScanCoordinator(
            this, episode, tracking, CoroutineScope(main),
            WaWakeRefresh({ post = it }, { post = null }) { _, _, target ->
                post = null
                offer(target)
            },
        ) { request, current ->
            check(current())
            job = currentCoroutineContext()[Job]
            onRead()
            reader?.read(request, current) ?: WaScanResult(reading, 1, 2, cacheCleared)
        }

        init {
            tracking.connect(session)
            episode.connect()
            check(episode.admit(lastState))
        }

        fun offer(target: WaWakeTarget = WaWakeTarget.NONE) {
            scans.offerScan(WaSource.ACCESSIBILITY, target = target)
        }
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
        mockStatic(SystemClock::class.java).use { clock ->
            clock.`when`<Long> { SystemClock.uptimeMillis() }.thenReturn(200L)
            mockStatic(Log::class.java).use {
                val h = Harness()
                h.test()
                h.main.drain()
                assertFalse(h.scans.isActive)
            }
        }
    }

    private fun subtree(): WaWakeTarget {
        val event = mock(AccessibilityEvent::class.java)
        `when`(event.eventType).thenReturn(AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED)
        `when`(event.contentChangeTypes).thenReturn(AccessibilityEvent.CONTENT_CHANGE_TYPE_SUBTREE)
        `when`(event.windowId).thenReturn(11)
        `when`(event.packageName).thenReturn("com.android.systemui")
        `when`(event.displayId).thenReturn(Display.DEFAULT_DISPLAY)
        return WaWakeTarget.from(event, 37, opening = false)
    }

    private fun replacement(expected: WaLockscreenScene, marker: String? = null, missing: Boolean = false) = replay {
        val first = WaAdmissionAuditTest.Tree()
        val second = WaAdmissionAuditTest.Tree()
        if (marker != null) {
            second.veto = 68
            second.token = marker
        }
        if (missing) second.missing = 68
        `when`(first.service.windows).thenReturn(first.windows, second.windows)
        reader = WaSceneReader(first.service, Dispatchers.Unconfined)
        val target = subtree()
        val before = lastState
        val id = episode.id
        assertEquals(first.windows.map { it.id }, second.windows.map { it.id })
        offer()
        main.step()
        assertEquals(WaLockscreenScene.MAIN, scans.scene)
        assertEquals(listOf("SCAN_APPLY"), calls)
        assertFalse(scans.join(target.subtreeWindow, 102))
        scans.contentChanged(155, 102, target)
        checkNotNull(post).run()
        main.drain()
        assertEquals(before, lastState)
        assertEquals(id, episode.id)
        assertEquals((1..68).toList(), first.read)
        assertEquals(first.read, second.read)
        verify(first.service, times(2)).windows
        val allowed = expected == WaLockscreenScene.MAIN
        assertEquals(if (allowed) 1 else 0, calls.count { it.startsWith("show:") })
        assertEquals(expected, scans.scene)
        assertEquals(allowed, episode.entranceAdmitted)
        assertEquals(allowed, "ADD_RECHECK" in calls)
        val hides = calls.filter { it.startsWith("hide:") }
        assertEquals(if (allowed) emptyList() else listOf("hide:$expected"), hides)
    }

    @Test fun completeReplacementShowsExactlyOnce() = replacement(WaLockscreenScene.MAIN)

    @Test fun latePinVetoesFirstAdd() =
        replacement(WaLockscreenScene.RESTRICTED, "element:BouncerContent")

    @Test fun lateShadeVetoesFirstAdd() =
        replacement(WaLockscreenScene.RESTRICTED, "com.android.systemui:id/quick_settings_panel")

    @Test fun missingLastChildCannotAuthorizeFirstAdd() =
        replacement(WaLockscreenScene.UNKNOWN, "element:BouncerContent", missing = true)

    @Test fun missingChildOnLiveOwnerWithdrawsImmediatelyWithoutRetry() = replay {
        val tree = WaAdmissionAuditTest.Tree()
        `when`(tree.service.windows).thenReturn(tree.windows)
        reader = WaSceneReader(tree.service, Dispatchers.Unconfined)
        offer()
        main.drain()
        assertTrue(episode.entranceAdmitted)
        owner = WaAttachment(session, episode.id, 9, 36, 112)
        tracking.attached(owner!!, Display.DEFAULT_DISPLAY)
        calls.clear()
        tree.missing = 68
        offer()
        main.drain()
        assertEquals(listOf("SCAN_APPLY", "hide:UNKNOWN"), calls)
        assertEquals(WaLockscreenScene.UNKNOWN, scans.scene)
        assertNull(post)

        // Simulate detach and a later independent notification in the same episode.
        owner = null
        tree.missing = -1
        calls.clear()
        offer()
        main.step()
        assertEquals(listOf("SCAN_APPLY"), calls)
        main.awaitReattach()
        assertEquals(listOf("SCAN_APPLY", "ADD_RECHECK", "show:1:false"), calls)
    }

    @Test fun joinedIncompleteReadClearsPriorMainBeforeOneRefreshThenRecoversOnNewEvent() = replay {
        offer()
        main.step()
        assertEquals(WaLockscreenScene.MAIN, scans.scene)
        val target = subtree()
        scans.contentChanged(155, 102, target)
        checkNotNull(post).run()
        assertTrue(scans.join(target.subtreeWindow, 199))
        reading = WaSceneReading.UNKNOWN
        cacheCleared = true
        main.drain()
        assertEquals(WaLockscreenScene.UNKNOWN, scans.scene)
        assertFalse(episode.entranceAdmitted)
        checkNotNull(post).run()
        assertFalse(scans.join(target.subtreeWindow, 199))
        main.drain()
        assertNull(post)
        assertFalse(episode.entranceAdmitted)
        assertEquals(listOf("SCAN_APPLY", "SCAN_APPLY", "SCAN_APPLY", "hide:UNKNOWN"), calls)
        reading = WaSceneReading.MAIN
        offer()
        main.drain()
        assertEquals(listOf("show:1:true"), calls.filter { it.startsWith("show:") })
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
