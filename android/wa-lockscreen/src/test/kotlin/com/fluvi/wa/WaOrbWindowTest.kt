package com.fluvi.wa

import android.animation.ValueAnimator
import android.app.Activity
import android.appwidget.AppWidgetHostView
import android.appwidget.AppWidgetProviderInfo
import android.content.Context
import android.content.ContextWrapper
import android.content.res.Configuration
import android.graphics.Rect
import android.os.Build
import android.os.Looper
import android.view.Display
import android.view.SurfaceView
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowManager
import android.view.WindowMetrics
import android.view.accessibility.AccessibilityNodeInfo
import android.widget.FrameLayout
import java.time.Duration
import java.util.concurrent.TimeUnit
import kotlin.coroutines.CoroutineContext
import kotlinx.coroutines.CoroutineDispatcher
import kotlinx.coroutines.CoroutineScope
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.mockito.Mockito.*
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowChoreographer
import org.robolectric.util.ReflectionHelpers

/** Real coordinator, window, view callbacks and animators. The system window and widget host are doubles. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], manifest = Config.NONE)
class WaOrbWindowTest {
    private companion object { var nextSession = 0L }
    private class Windows(private val activity: Activity) : WindowManager by activity.windowManager {
        val container = FrameLayout(activity)
        fun attach() = activity.setContentView(container)
        override fun getCurrentWindowMetrics() = WindowMetrics(
            Rect(0, 0, 1080, 2400), WindowInsets.Builder().build(), 1f,
        )
        var adds = 0
        var touchEnables = 0
        var flags = 0
        var failEnable = false
        val transparentToInput get() = flags and WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE != 0
        override fun addView(view: View, params: ViewGroup.LayoutParams) {
            adds++
            flags = (params as WindowManager.LayoutParams).flags
            container.addView(view)
        }
        override fun updateViewLayout(view: View, params: ViewGroup.LayoutParams) {
            if (failEnable) throw IllegalArgumentException("detached")
            flags = (params as WindowManager.LayoutParams).flags
            if (!transparentToInput) touchEnables++
        }
        override fun removeViewImmediate(view: View) = container.removeView(view)
    }

    private class Fixture(activity: Activity) : WaScanHost {
        val wm = Windows(activity)
        val context = object : ContextWrapper(activity) {
            override fun getSystemService(name: String): Any? =
                if (name == WINDOW_SERVICE) wm else super.getSystemService(name)
        }
        val host = mock(WaOrbHost::class.java)
        val info = AppWidgetProviderInfo()
        val widget = AppWidgetHostView(context)
        val visual get() = widget.parent as FrameLayout
        var revision = 1L
        var sizeDp = 112
        val orb = WaOrbWindow(context, host, {}) { revision }
        val queue = ArrayDeque<Runnable>()
        val dispatcher = object : CoroutineDispatcher() {
            override fun dispatch(context: CoroutineContext, block: Runnable) { queue.addLast(block) }
        }
        val episode = WaWakeEpisode()
        override val session = ++nextSession
        override val lastState = WaSystemState(Display.STATE_ON, true, true)
        override var hasAmbient = false
        var reading = WaSceneReading.MAIN
        var animateFirst = false
        var gateChecks = 0
        var onGate: () -> Unit = {}
        var pending: Runnable? = null
        val scans: WaScanCoordinator = WaScanCoordinator(
            this, episode, WaLastUnlock.tracking, CoroutineScope(dispatcher),
            WaWakeRefresh({ pending = it }, { pending = null }) { _, _, _ -> offer() },
        ) { _, _ -> WaScanResult(reading, 1, 2, false) }
        init {
            doAnswer { if (widget.parent == null) widget else AppWidgetHostView(context) }
                .`when`(host).createView(context, 36, info)
            check(WaLastUnlock.tracking.connect(session))
            episode.connect()
            check(episode.admit(lastState))
        }
        override fun orbOwner() = orb.owner
        override fun addingOrb() = orb.addingOwner
        override fun hasOrbAttachment() = orb.hasAttachment
        override fun copyPowerNode(): AccessibilityNodeInfo? = null
        override fun revokeRestrictedAmbient() = Unit
        override fun scheduleExpiry() = Unit
        override fun checkState(source: WaSource): Boolean {
            if (source == WaSource.ENTRANCE) {
                gateChecks++
                onGate()
            }
            return true
        }
        override fun showOrb(entrance: WaEntrance, animate: Boolean): Boolean {
            val expected = revision
            val dp = sizeDp
            return orb.show(entrance, 36, info, dp, OrbPlacement.CENTER, animate && animateFirst, WaOrbStyle.ORB) {
                revision == expected && dp == sizeDp
            }
        }
        override fun hideOrb(reason: WaHideReason, unlock: WaUnlockTrigger?) = orb.hide(reason, unlock)
        fun offer() = scans.offerScan(WaSource.ACCESSIBILITY)
        fun drain() {
            repeat(10) { (queue.removeFirstOrNull() ?: return).run() }
            fail("Unexpected scan loop")
        }
        fun show() {
            offer()
            drain()
            assertTrue(orb.hasAttachment)
        }
        fun draw() { visual.viewTreeObserver.dispatchOnPreDraw() }
        fun tick(ms: Long) = shadowOf(Looper.getMainLooper()).idleFor(ms, TimeUnit.MILLISECONDS)
        fun withdraw() = scans.withdraw(WaHideReason.SCREEN_OFF, WaSource.SCREEN_OFF)
    }

    private fun window(deferred: Boolean = false, legacy: Boolean = true, test: Fixture.() -> Unit) {
        Robolectric.buildActivity(Activity::class.java).setup().use { activity ->
            val fixture = Fixture(activity.get())
            val sdk = Build.VERSION.SDK_INT
            try {
                // Select the pre-34 presenter in the same API 34 sandbox used by the app suite.
                if (legacy) ReflectionHelpers.setStaticField(Build.VERSION::class.java, "SDK_INT", 33)
                if (!deferred) fixture.wm.attach()
                fixture.test()
            } finally {
                fixture.withdraw()
                WaLastUnlock.tracking.disconnect(fixture.session)
                ReflectionHelpers.setStaticField(Build.VERSION::class.java, "SDK_INT", sdk)
            }
        }
    }

    @Test fun nonAnimatedWindowStartsTransparentAndCannotInterceptInputUntilDraw() = window {
        show()
        assertEquals(0f, visual.alpha)
        assertTrue(wm.transparentToInput)
        draw()
        assertEquals(1f, visual.alpha)
        assertFalse(wm.transparentToInput)
        assertEquals(2, gateChecks)
        show()
        draw()
        assertEquals(1, wm.adds)
        assertEquals(1, wm.touchEnables)
        assertEquals(2, gateChecks)
        verify(host).startListening()
    }

    @Test fun replacementBeforeRootCallbackCanResumeAfterWindowManagerReturned() = window(deferred = true) {
        show()
        assertNull(orb.owner)
        assertNotNull(orb.addingOwner)
        show()
        wm.attach()
        draw()
        assertEquals(1f, visual.alpha)
        assertEquals(1, wm.adds)
        assertEquals(1, wm.touchEnables)
    }

    @Test fun pendingReadDuringDrawWaitsForNewMainOnTheSameRoot() = window {
        show()
        val first = visual
        offer()
        draw()
        assertTrue(wm.transparentToInput)
        assertEquals(0f, first.alpha)
        drain()
        assertSame(first, visual)
        assertEquals(1f, first.alpha)
        assertEquals(1, wm.adds)
        assertEquals(1, wm.touchEnables)
    }

    @Test fun newerScanBetweenAnimationStartAndFirstPositiveRestartsFromZero() = window {
        ShadowChoreographer.setPaused(true)
        ShadowChoreographer.setFrameDelay(Duration.ofMillis(16))
        assertTrue(ValueAnimator.areAnimatorsEnabled())
        animateFirst = true
        show()
        draw()
        assertEquals(0f, visual.alpha)
        offer()
        repeat(5) { tick(16) }
        assertEquals(0f, visual.alpha)
        assertTrue(wm.transparentToInput)
        drain()
        assertEquals(0f, visual.alpha)
        repeat(5) { tick(16) }
        assertTrue("alpha=${visual.alpha} checks=$gateChecks enabled=${wm.touchEnables}",
            visual.alpha > 0f && visual.alpha < 1f)
        assertFalse(wm.transparentToInput)
        repeat(20) { tick(16) }
        assertEquals(1f, visual.alpha)
        assertEquals(1, wm.touchEnables)
        assertEquals(1, wm.adds)
        assertEquals(4, gateChecks)
    }

    @Test fun deviceUnlockBetweenFirstDrawAndFirstAlphaKeepsTheOrbHidden() = window {
        ShadowChoreographer.setPaused(true)
        ShadowChoreographer.setFrameDelay(Duration.ofMillis(16))
        animateFirst = true
        var deviceLocked = true
        onGate = {
            val reason = episode.terminal(lastState.copy(deviceLocked = deviceLocked), orb.owner)
            if (reason != null) scans.withdraw(reason, WaSource.ENTRANCE)
        }
        show()
        val first = visual
        draw()
        assertEquals(0f, first.alpha)
        deviceLocked = false
        repeat(5) { tick(16) }
        assertEquals(0f, first.alpha)
        assertFalse(orb.hasAttachment)
        assertEquals(0, wm.touchEnables)
    }

    @Test fun restrictionBeforeFirstPositiveNeverEnablesInputOrPublishes() = window {
        show()
        val first = visual
        reading = WaSceneReading.NODE_RESTRICTION
        offer()
        draw()
        drain()
        first.alpha = 1f
        tick(100)
        assertEquals(0f, first.alpha)
        assertEquals(0, wm.touchEnables)
        assertFalse(orb.hasAttachment)
        verify(host).stopOrbListening()
    }

    @Test fun terminalDuringLastCheckCannotBeUndoneByDrawOrBackup() = window {
        show()
        val first = visual
        onGate = { withdraw() }
        draw()
        repeat(5) { tick(16) }
        assertEquals(0f, first.alpha)
        assertFalse(orb.hasAttachment)
        assertEquals(0, wm.touchEnables)
    }

    @Test fun deliveryChangedDuringLastGateRetiresOldRootBeforeRequestingNewRead() = window {
        show()
        val first = visual
        onGate = { revision++ }
        draw()
        assertEquals(0f, first.alpha)
        assertFalse(orb.hasAttachment)
        assertEquals(0, wm.touchEnables)
        assertNotNull(pending)
        withdraw()
        assertNull(pending)
    }

    @Test fun unknownResultRetiresPendingRootEvenWhenTheBackupDrawRuns() = window {
        show()
        val first = visual
        reading = WaSceneReading.UNKNOWN
        offer()
        draw()
        drain()
        tick(100)
        assertFalse(orb.hasAttachment)
        assertEquals(0f, first.alpha)
        assertEquals(0, wm.touchEnables)
        assertNull(pending)
        verify(host).stopOrbListening()
    }

    @Test fun resizeWhileTransparentInvalidatesTheOriginalMaterial() = window {
        show()
        val first = visual
        sizeDp = 80
        orb.resize(sizeDp, WaOrbStyle.ORB)
        assertTrue(wm.transparentToInput)
        draw()
        assertFalse(orb.hasAttachment)
        assertEquals(0f, first.alpha)
        assertEquals(0, wm.touchEnables)
        assertNotNull(pending)
    }

    @Test fun newConfigurationBetweenReservationAndDrawNeedsFreshMaterial() = window {
        show()
        val first = visual
        val config = context.resources.configuration
        val initial = config.uiMode
        try {
            config.uiMode = initial xor Configuration.UI_MODE_NIGHT_YES
            draw()
            assertFalse(orb.hasAttachment)
            assertEquals(0f, first.alpha)
            assertEquals(0, wm.touchEnables)
            assertNotNull(pending)
        } finally {
            config.uiMode = initial
        }
    }

    @Test fun ambientHandoffDuringFinalReadCannotPublishOrRetry() = window {
        show()
        val first = visual
        onGate = { hasAmbient = true }
        draw()
        tick(100)
        assertFalse(orb.hasAttachment)
        assertEquals(0f, first.alpha)
        assertEquals(0, wm.touchEnables)
        assertNull(pending)
    }

    @Test fun disabledMotionStillWaitsForFinalAdmission() = window {
        val scale = ValueAnimator.getDurationScale()
        try {
            ReflectionHelpers.setStaticField(ValueAnimator::class.java, "sDurationScale", 0f)
            assertFalse(ValueAnimator.areAnimatorsEnabled())
            animateFirst = true
            show()
            assertEquals(0f, visual.alpha)
            offer()
            draw()
            assertEquals(0f, visual.alpha)
            drain()
            assertEquals(1f, visual.alpha)
            assertEquals(1, wm.touchEnables)
        } finally {
            ReflectionHelpers.setStaticField(ValueAnimator::class.java, "sDurationScale", scale)
        }
    }

    @Test fun lossBeforeFirstSurfaceDrawFallsBackAndStillNeedsFreshMain() = window(legacy = false) {
        show()
        val frame = wm.container.getChildAt(0) as FrameLayout
        val surface = frame.getChildAt(0) as SurfaceView
        val holder = shadowOf(surface).fakeSurfaceHolder
        val listener = holder.callbacks.filterIsInstance<WaSurfaceChild>().single()
        offer()
        listener.surfaceDestroyed(holder)
        assertSame(visual, frame.getChildAt(0))
        draw()
        assertTrue(wm.transparentToInput)
        assertEquals(0f, visual.alpha)
        drain()
        assertEquals(1f, visual.alpha)
        listener.surfaceCreated(holder)
        assertEquals(1, wm.adds)
        assertEquals(1, wm.touchEnables)
    }

    @Test fun recordedWindowOrdersDoNotSpendSupersededMain() {
        // Order only. The test clock supplies draw opportunities, never device latency.
        data class Order(val beforeDraw: Int, val afterDraw: Int, val later: Int, val refreshed: Boolean)
        val orders = listOf(
            Order(1, 1, 1, true),  // R66
            Order(0, 0, 0, false), // R67 clean control
            Order(0, 5, 0, true),  // R68
            Order(0, 5, 0, true),  // R69
            Order(0, 4, 5, false), // R70 unlock precedes any new MAIN
        )
        for (order in orders) window {
            ShadowChoreographer.setPaused(true)
            ShadowChoreographer.setFrameDelay(Duration.ofMillis(16))
            animateFirst = true
            show()
            val first = visual
            repeat(order.beforeDraw) { offer() }
            draw()
            repeat(order.afterDraw) { offer() }
            repeat(3) { tick(16) }
            val clean = order.beforeDraw + order.afterDraw == 0
            assertEquals(order.toString(), clean, first.alpha > 0f)
            repeat(order.later) { offer() }
            if (order.refreshed) {
                drain()
                repeat(3) { tick(16) }
                assertSame(first, visual)
                assertTrue(order.toString(), first.alpha > 0f)
            }
            scans.withdraw(WaHideReason.UNLOCKED, WaSource.ACCESSIBILITY)
            drain()
            tick(400)
            assertFalse(orb.hasAttachment)
            assertEquals(0f, first.alpha)
            assertEquals(1, wm.adds)
            assertEquals(if (order.refreshed || clean) 1 else 0, wm.touchEnables)
        }
    }

    @Test fun failedReservationCannotLaterBeConfirmed() = window {
        onGate = { revision++ }
        offer()
        drain()
        assertEquals(0, wm.adds)
        assertFalse(orb.hasAttachment)
        val retry = checkNotNull(pending)
        pending = null
        retry.run()
        drain()
        assertNull("A changing publisher must not start a self-sustaining rescan", pending)
        assertEquals(0, wm.adds)
    }

    @Test fun failedTouchEnableWithdrawsTheWindow() = window {
        wm.failEnable = true
        show()
        val first = visual
        draw()
        assertFalse(orb.hasAttachment)
        assertEquals(0f, first.alpha)
    }
}
