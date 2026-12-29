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
    ) { received, event -> reads.add(received to event) }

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
