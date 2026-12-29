package com.fluvi.wa

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class WaWakeRefreshTest {
    private val queue = ArrayDeque<Runnable>()
    private val reads = mutableListOf<Pair<Long, Long>>()
    private val refresh = WaWakeRefresh(
        post = { queue.add(it) }, remove = { queue.remove(it) },
    ) { received, event, _ -> reads.add(received to event) }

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
        val windows = mutableListOf<Int>()
        val current = WaWakeRefresh({ queue.add(it) }, { queue.remove(it) }) { _, _, w -> windows.add(w) }
        current.offer(100, 91, 2)
        current.offer(101, 92, 3)
        queue.removeFirst().run()
        current.offer(110, 93, 4)
        current.cancel()
        current.offer(111, 94)
        queue.removeFirst().run()
        assertEquals(listOf(3, -1), windows)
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
