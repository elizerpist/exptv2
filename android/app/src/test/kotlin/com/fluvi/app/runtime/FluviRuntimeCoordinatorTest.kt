package com.fluvi.app.runtime

import android.content.ComponentName
import android.content.ContextWrapper
import android.content.Intent
import android.provider.Settings
import com.fluvi.app.FluviPushNotificationListenerService
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34], manifest = Config.NONE)
class FluviRuntimeCoordinatorTest {
    private val coordinator = FluviRuntimeCoordinator
    private lateinit var context: RecordingContext

    private class RecordingContext : ContextWrapper(RuntimeEnvironment.getApplication()) {
        val calls = mutableListOf<String>()
        var servicePresent = false
        var rejectStop = false

        override fun startForegroundService(service: Intent): ComponentName? {
            calls.add("start")
            return service.component
        }

        override fun stopService(service: Intent): Boolean {
            assertEquals(FluviMonitoringForegroundService::class.java.name, service.component?.className)
            calls.add("stop")
            if (rejectStop) throw SecurityException()
            return servicePresent.also { servicePresent = false }
        }
    }

    @Before fun setUp() {
        coordinator.resetEphemeralState()
        context = RecordingContext()
    }

    @After fun tearDown() = coordinator.resetEphemeralState()

    @Test fun resumeListenerConnectionAndStopOnlyCheckAnAbsentServiceOnce() {
        // A142 e19. These callbacks share the main thread with the lockscreen service.
        grantListenerAccess()
        coordinator.onAppSurfaceVisibilityChanged(context, true)
        coordinator.onListenerConnected(context)
        assertTrue(coordinator.status(context).captureAllowed)
        coordinator.onAppSurfaceVisibilityChanged(context, false)

        assertEquals(listOf("stop"), context.calls)
        val hidden = coordinator.status(context)
        assertFalse(hidden.appSurfaceVisible)
        assertFalse(hidden.captureAllowed)
        assertEquals("off", hidden.state)
    }

    @Test fun hiddenBackgroundMonitoringStillRespondsToSwitchChanges() {
        grantListenerAccess()
        coordinator.onAppSurfaceVisibilityChanged(context, true)
        coordinator.onListenerConnected(context)
        coordinator.setBackgroundRequested(context, true)
        coordinator.onAppSurfaceVisibilityChanged(context, false)
        assertTrue(coordinator.status(context).captureAllowed)
        assertFalse(coordinator.setBackgroundRequested(context, false).captureAllowed)
        assertEquals(listOf("stop"), context.calls)
    }

    @Test fun newStartNeedsAStopEvenBeforeTheServiceReportsRunning() {
        coordinator.onAppSurfaceVisibilityChanged(context, true)
        coordinator.setForegroundRequested(context, true)
        coordinator.setForegroundRequested(context, false)
        assertEquals(listOf("stop", "start", "stop"), context.calls)
    }

    @Test fun lateRunningCallbackInvalidatesAbsenceAndARealStopGetsRechecked() {
        coordinator.onAppSurfaceVisibilityChanged(context, true)
        context.servicePresent = true
        coordinator.onForegroundServiceChanged(context, true)
        coordinator.onAppSurfaceVisibilityChanged(context, false)
        assertFalse(context.servicePresent)
        coordinator.onAppSurfaceVisibilityChanged(context, true)
        coordinator.onAppSurfaceVisibilityChanged(context, false)
        assertEquals(listOf("stop", "stop", "stop"), context.calls)
    }

    @Test fun userStopStillReachesAndroidAndProcessResetForgetsThePreviousCheck() {
        coordinator.onAppSurfaceVisibilityChanged(context, true)
        assertTrue(coordinator.stopMonitoring(context).stoppedByUser)
        assertEquals(listOf("stop", "stop"), context.calls)
        coordinator.resetEphemeralState()
        coordinator.onAppSurfaceVisibilityChanged(context, false)
        assertEquals(listOf("stop", "stop", "stop"), context.calls)
    }

    @Test fun aFailedStopCannotSuppressTheNextAttempt() {
        coordinator.onAppSurfaceVisibilityChanged(context, true)
        context.rejectStop = true
        assertThrows(SecurityException::class.java) {
            coordinator.stopMonitoring(context)
        }
        context.rejectStop = false
        coordinator.onAppSurfaceVisibilityChanged(context, false)
        assertEquals(listOf("stop", "stop", "stop"), context.calls)
    }

    private fun grantListenerAccess() {
        Settings.Secure.putString(
            context.contentResolver,
            "enabled_notification_listeners",
            ComponentName(context, FluviPushNotificationListenerService::class.java).flattenToString(),
        )
    }
}
