package com.fluvi.wa

/** Main thread only. Collapse queued content changes into a fresh read, never an allow. */
internal class WaWakeRefresh(
    private val post: (Runnable) -> Unit,
    private val remove: (Runnable) -> Unit,
    private val refresh: (Long, Long) -> Unit,
) : Runnable {
    private var queued = false
    private var received = 0L
    private var eventTime = 0L

    fun offer(received: Long, eventTime: Long): Boolean {
        this.received = received
        this.eventTime = eventTime
        if (queued) return false
        queued = true
        post(this)
        return true
    }

    override fun run() {
        if (!queued) return
        queued = false
        refresh(received, eventTime)
    }

    fun cancel() {
        if (queued) remove(this)
        queued = false
    }
}
