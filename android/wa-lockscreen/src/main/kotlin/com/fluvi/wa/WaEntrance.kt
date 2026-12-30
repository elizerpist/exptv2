package com.fluvi.wa

/**
 * The adapter carries one accepted MAIN to the window. The coordinator's
 * scan id invalidates it synchronously, even if the worker has already returned.
 */
class WaEntrance internal constructor(
    val session: Long,
    val episode: Long,
    private val wake: WaWakeEpisode,
    private val host: WaScanHost,
    private val tracking: WaUnlockTracking,
    private var generation: Long,
    private var expected: WaAttachment?,
    private var attached: Boolean,
    private val retryContent: () -> Unit,
    private val latest: () -> Boolean,
) {
    private var spent = false

    internal val superseded get() = !latest()
    internal val current get() = latest() && !host.hasAmbient

    internal fun targets(owner: WaAttachment?) = current && expected == owner && generation == tracking.generation

    internal fun published() {
        wake.published(episode)
    }

    internal fun materialChanged() {
        if (current) retryContent()
    }

    private fun matches(owner: WaAttachment) = current && expected == owner &&
        owner.service == session && owner.episode == episode && generation == tracking.generation

    /** Reserve exactly one new root, before handing it to WindowManager. */
    internal fun reserve(owner: WaAttachment, ready: () -> Boolean): Boolean {
        if (expected != null || spent) return false
        expected = owner
        fun valid() = matches(owner) && !host.hasOrbAttachment() && ready()
        val allowed = valid() && host.checkState(WaSource.ENTRANCE) && valid()
        if (!allowed) spent = true
        return allowed
    }

    /** The only permitted generation change is this reservation's own attachment. */
    internal fun attached(owner: WaAttachment, before: Long) {
        if (attached || spent || before != generation || generation == tracking.generation ||
            !current || expected != owner || host.orbOwner() != owner || tracking.history(owner) == null
        ) return
        generation = tracking.generation
        attached = true
    }

    private fun active(owner: WaAttachment) = attached && matches(owner) &&
        host.orbOwner() == owner && tracking.history(owner) != null

    internal fun permits(owner: WaAttachment) = !spent && active(owner)

    /** Sample the attached device-lock edge before the first animation tick. */
    internal fun begin(owner: WaAttachment, ready: () -> Boolean) =
        permits(owner) && ready() && host.checkState(WaSource.ENTRANCE) && permits(owner) && ready()

    /** Consume before calling out so a nested check cannot spend the same MAIN twice. */
    internal fun take(owner: WaAttachment, ready: () -> Boolean): Boolean {
        if (!permits(owner) || !ready()) return false
        spent = true
        return host.checkState(WaSource.ENTRANCE) && active(owner) && ready()
    }
}
