package com.fluvi.wa

/** Main-thread lifetime of one initial subtree read. Both timestamps use uptime. */
internal class WaWakeRead(private val window: Int, private val requestedUp: Long) {
    private var joined = false

    fun join(subtreeWindow: Int, sentUp: Long): Boolean {
        if (window < 0 || window != subtreeWindow || sentUp <= 0 || sentUp >= requestedUp) return false
        joined = true
        return true
    }

    // A cached result cannot cover a delayed invalidation. Vetoes always win.
    fun retryNeeded(cacheCleared: Boolean, reading: WaSceneReading): Boolean =
        joined && reading.scene != WaLockscreenScene.RESTRICTED &&
            (!cacheCleared || reading == WaSceneReading.UNKNOWN)
}

/** Main thread only. Collapse queued content changes into a fresh read, never an allow. */
internal class WaWakeRefresh(
    private val post: (Runnable) -> Unit,
    private val remove: (Runnable) -> Unit,
    private val refresh: (Long, Long, Int) -> Unit,
) : Runnable {
    private var queued = false
    private var received = 0L
    private var eventTime = 0L
    private var window = -1

    fun offer(received: Long, eventTime: Long, subtreeWindow: Int = -1): Boolean {
        this.received = received
        this.eventTime = eventTime
        window = subtreeWindow
        if (queued) return false
        queued = true
        post(this)
        return true
    }

    override fun run() {
        if (!queued) return
        queued = false
        refresh(received, eventTime, window)
    }

    fun cancel() {
        if (queued) remove(this)
        queued = false
    }
}
