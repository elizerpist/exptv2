package com.fluvi.wa

import android.view.accessibility.AccessibilityEvent
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.mockito.Mockito.*

class WaWakeRefreshTest {
    private val queue = ArrayDeque<Runnable>()
    private val reads = mutableListOf<Pair<Long, Long>>()
    private val refresh = WaWakeRefresh(
        post = { queue.add(it) }, remove = { queue.remove(it) },
    ) { received, event, _ -> reads.add(received to event) }

    private fun target(
        window: Int, changes: Int = 1, opening: Boolean = false, api: Int = 37,
        display: Int = 0, pkg: String? = "com.android.systemui", type: Int = 2048,
    ): WaWakeTarget {
        val event = mock(AccessibilityEvent::class.java)
        `when`(event.eventType).thenReturn(type)
        `when`(event.contentChangeTypes).thenReturn(changes)
        `when`(event.windowId).thenReturn(window)
        `when`(event.displayId).thenReturn(display)
        `when`(event.packageName).thenReturn(pkg)
        return WaWakeTarget.from(event, api, opening)
    }

    @Test fun e28OpeningAndMixedContentCanRequestFreshRootsWithoutSharingPriorNotifications() {
        val opening = target(8, opening = true)
        val first = WaWakeSample(28, 29711, 0, true)
        assertEquals(8, opening.activeWindow(first))
        assertEquals(WaWakeHint.OPENING, first.activeHint)
        assertEquals(-1, opening.subtreeWindow)
        // The display scan at +7 ms must not inherit the opening window.
        assertEquals(-1, WaWakeTarget.NONE.activeWindow(WaWakeSample(28, 29712, 7, true)))
        val read = WaWakeRead(8, 1000)
        val mixed = target(8, changes = 5)
        assertFalse(read.join(mixed.subtreeWindow, 906))
        val sample = WaWakeSample(28, 29714, 49, true)
        val batch = WaWakeRefresh({ queue.add(it) }, { queue.remove(it) }) { _, _, current ->
            assertEquals(8, current.activeWindow(sample))
            assertEquals(WaWakeHint.CONTENT, sample.activeHint)
            assertEquals(-1, current.subtreeWindow)
        }
        assertTrue(batch.offer(1043, 906, mixed))
        queue.removeFirst().run()
        val later = target(8)
        assertFalse(read.join(later.subtreeWindow, 1166))
        assertTrue(WaWakeRead(later.subtreeWindow, 1630).join(8, 1581))
        val final = WaWakeSample(28, 29721, 630, true)
        assertEquals(8, later.activeWindow(final))
        assertEquals(WaWakeHint.SUBTREE, final.activeHint)
    }

    @Test fun ordinaryAndStockReceiveNoExtraClearAndOnlyExactSubtreesRemainShareable() {
        val stock = WaWakeSample(26, 1, 0, false)
        for (changes in listOf(0, 1, 2, 4, 5, 7, 4097)) {
            val hint = target(8, changes)
            assertEquals(if (changes == 1) 8 else -1, hint.subtreeWindow)
            assertEquals(-1, hint.activeWindow(null))
            assertEquals(-1, hint.activeWindow(stock))
            assertEquals(8, hint.activeWindow(WaWakeSample(28, 1, 0, true)))
        }
        assertEquals(-1, target(8, opening = true).activeWindow(stock))
        assertEquals(WaWakeHint.NONE, stock.activeHint)
        assertEquals(8, target(8, api = 36).subtreeWindow)
        assertEquals(8, target(8, pkg = "android").subtreeWindow)
    }

    @Test fun ambiguousOrUnrelatedEventsCannotSelectAnActiveWindow() {
        for (hint in listOf(
            target(-1), target(8, display = -1), target(8, display = 1),
            target(8, type = 32, opening = true), target(8, type = 4194304),
            target(8, pkg = null), target(8, pkg = "another"), target(8, pkg = "android"),
            target(8, api = 32), target(8, api = 36), target(8, api = 38),
        )) {
            val sample = WaWakeSample(28, 1, 0, true)
            assertEquals(-1, hint.activeWindow(sample))
            assertEquals(WaWakeHint.NONE, sample.activeHint)
        }
    }

    @Test fun queuedSubtreeEventsOlderThanAnActiveReadCannotStarveItsResult() {
        // A142 R57 e4. Times relative to the episode, in uptime ms. Scan 366
        // was requested at +239. All eleven notifications arrived after it.
        val read = WaWakeRead(window = 2, requestedUp = 239)
        val sent = listOf(65L, 118, 119, 119, 119, 119, 119, 119, 120, 120, 181)
        assertEquals(11, sent.count { read.join(2, it) })
        assertFalse(read.retryNeeded(cacheCleared = true, WaSceneReading.MAIN))
        assertTrue(read.retryNeeded(cacheCleared = false, WaSceneReading.MAIN))
        assertTrue(read.retryNeeded(cacheCleared = true, WaSceneReading.UNKNOWN))
        assertFalse(read.retryNeeded(cacheCleared = false, WaSceneReading.NODE_RESTRICTION))
        assertFalse(read.retryNeeded(cacheCleared = false, WaSceneReading.APP_WINDOW_PRESENT))
    }

    @Test fun laterAmbiguousOrUnrelatedContentStillSupersedesAndCannotReuseARead() {
        val read = WaWakeRead(window = 2, requestedUp = 239)
        assertFalse(read.join(2, 0))
        assertFalse(read.join(2, 239))
        assertFalse(read.join(2, 240))
        assertFalse(read.join(-1, 200))
        assertFalse(read.join(14, 200))
        assertFalse(read.retryNeeded(cacheCleared = false, WaSceneReading.MAIN))
        assertFalse(WaWakeRead(-1, 239).join(-1, 65))
    }

    @Test fun independentRecordedBurstsSeparateDelayedFromNewSubtreeEvents() {
        // Replay each R57 dispatch separately. Keeping a scan changes future dispatch times.
        val groups = listOf(
            239L to listOf(65L, 118, 119, 119, 119, 119, 119, 119, 120, 120, 181),
            409L to listOf(225L, 225, 225, 225, 282, 327, 327, 327, 327, 327),
            442L to listOf(399L), 492L to listOf(428L, 428, 428),
            509L to listOf(506L), 564L to listOf(511L, 529, 529, 529),
        )
        for ((request, events) in groups) {
            val read = WaWakeRead(2, request)
            assertTrue(events.all { read.join(2, it) })
            assertFalse(read.join(2, request + 1))
        }
        assertFalse(WaWakeRead(2, 586).join(2, 610))
    }

    @Test fun pendingReadUsesTheLatestWindowAndDropsItOnCancellation() {
        val windows = mutableListOf<Pair<Int, Int>>()
        val current = WaWakeRefresh({ queue.add(it) }, { queue.remove(it) }) { _, _, w ->
            windows += w.subtreeWindow to w.activeWindow(WaWakeSample(28, 1, 0, true))
        }
        current.offer(100, 91, target(2))
        current.offer(101, 92, target(3))
        queue.removeFirst().run()
        current.offer(102, 93, target(3))
        current.offer(103, 94, target(5, changes = 4))
        queue.removeFirst().run()
        current.offer(110, 95, target(4))
        current.cancel()
        current.offer(111, 96)
        queue.removeFirst().run()
        assertEquals(listOf(3 to 3, -1 to 5, -1 to -1), windows)
    }

    @Test fun queuedSystemUiBurstNeedsOneFreshReadWithTheLatestTimes() {
        assertTrue(refresh.offer(100, 50))
        repeat(35) { assertFalse(refresh.offer(101L + it, 51L + it)) }
        assertEquals(1, queue.size)
        assertTrue(reads.isEmpty())
        queue.removeFirst().run()
        assertEquals(listOf(135L to 85L), reads)
        assertTrue(refresh.offer(201, 140))
        queue.removeFirst().run()
        assertEquals(2, reads.size)
    }

    @Test fun terminalOrDirectRefreshDropsPendingWorkBeforeAnotherWake() {
        assertTrue(refresh.offer(100, 50))
        refresh.cancel()
        refresh.cancel()
        assertTrue(queue.isEmpty())
        assertTrue(reads.isEmpty())
        assertTrue(refresh.offer(600, 510))
        queue.removeFirst().run()
        assertEquals(listOf(600L to 510L), reads)
    }
}
