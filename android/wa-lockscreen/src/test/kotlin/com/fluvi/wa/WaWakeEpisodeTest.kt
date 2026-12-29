package com.fluvi.wa

import android.app.KeyguardManager
import android.content.Context
import android.hardware.display.DisplayManager
import android.os.PowerManager
import android.view.Display
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.mockito.Mockito.*

class WaWakeEpisodeTest {
    private val main = WaSystemState(Display.STATE_ON, interactive = true, locked = true)

    @Test fun readerChecksUserLockOnlyForAnAttachedInteractiveKeyguard() {
        val context = mock(Context::class.java)
        val displays = mock(DisplayManager::class.java)
        val display = mock(Display::class.java)
        val power = mock(PowerManager::class.java)
        val keyguard = mock(KeyguardManager::class.java)
        `when`(context.getSystemService(DisplayManager::class.java)).thenReturn(displays)
        `when`(context.getSystemService(PowerManager::class.java)).thenReturn(power)
        `when`(context.getSystemService(KeyguardManager::class.java)).thenReturn(keyguard)
        `when`(displays.getDisplay(Display.DEFAULT_DISPLAY)).thenReturn(display)
        `when`(display.state).thenReturn(Display.STATE_ON)
        `when`(power.isInteractive).thenReturn(true)
        `when`(keyguard.isKeyguardLocked).thenReturn(true)
        val reader = WaSystemReader(context)
        assertEquals(main, reader.read())
        assertEquals(main, reader.read(complete = true))
        `when`(display.state).thenReturn(Display.STATE_DOZE)
        assertTrue(reader.read(includeAmbient = true, observeDeviceLock = true).isDozing)
        `when`(display.state).thenReturn(Display.STATE_ON)
        `when`(keyguard.isKeyguardLocked).thenReturn(false, true)
        assertEquals(WaHideReason.UNLOCKED, reader.read(observeDeviceLock = true).terminal)
        verify(keyguard, never()).isDeviceLocked
        `when`(keyguard.isDeviceLocked).thenReturn(true).thenThrow(SecurityException()).thenReturn(false)
        assertEquals(main.copy(deviceLocked = true), reader.read(observeDeviceLock = true))
        assertEquals(main, reader.read(observeDeviceLock = true))
        assertEquals(main.copy(deviceLocked = false), reader.read(observeDeviceLock = true))
    }

    @Test fun authenticationWithdrawsTheLiveWindowBeforeKeyguardOrAppWindowChanges() {
        val episode = WaWakeEpisode().apply { connect(); assertTrue(admit(main)) }
        val owner = WaAttachment(42, episode.id, 114, 3, 112)
        val secured = main.copy(deviceLocked = true)
        val authenticated = main.copy(deviceLocked = false)
        assertEquals(null, episode.terminal(secured, owner))
        assertEquals(null, episode.terminal(secured, owner))
        assertEquals(null, episode.terminal(main, owner))
        assertTrue(authenticated.ready)
        assertEquals(WaHideReason.UNLOCKED, episode.terminal(authenticated, owner))
        episode.close(WaBarrier.UNLOCKED, observed = authenticated.terminal != null)
        assertFalse(episode.owns(owner.episode))
        repeat(3) { assertFalse(episode.admit(main)) }
        episode.close(WaBarrier.UNLOCKED, observed = true)
        assertTrue(episode.admit(main))
        assertFalse(episode.owns(owner.episode))
    }

    @Test fun swipeOnlyUnknownAndAnotherWindowDoNotSupplyAnUnlockEdge() {
        val episode = WaWakeEpisode().apply { connect(); assertTrue(admit(main)) }
        val owner = WaAttachment(42, episode.id, 1, 3, 56)
        val swipe = main.copy(deviceLocked = false)
        repeat(3) { assertEquals(null, episode.terminal(swipe, owner)) }
        assertEquals(null, episode.terminal(main.copy(deviceLocked = true), null))
        assertEquals(null, episode.terminal(swipe, owner))
        assertEquals(null, episode.terminal(main.copy(deviceLocked = true), owner))
        assertEquals(null, episode.terminal(swipe, owner.copy(window = 2)))
        assertEquals(null, episode.terminal(swipe, owner))
        assertTrue(episode.admit(swipe))
    }

    @Test fun displayAndPublicNegativesKeepPriorityAndSleepResetsTheEdge() {
        val episode = WaWakeEpisode().apply { connect(); assertTrue(admit(main)) }
        val owner = WaAttachment(42, episode.id, 1, 3, 112)
        val unlocked = main.copy(deviceLocked = false)
        assertEquals(null, episode.terminal(main.copy(deviceLocked = true), owner))
        assertEquals(WaHideReason.DISPLAY, episode.terminal(unlocked.copy(displayState = Display.STATE_DOZE), owner))
        assertEquals(WaHideReason.NONINTERACTIVE, episode.terminal(unlocked.copy(interactive = false), owner))
        assertEquals(WaHideReason.UNLOCKED, episode.terminal(main.copy(locked = false), null))
        episode.close(WaBarrier.SLEEP, newSleepSignal = true)
        episode.wakeSignal()
        assertTrue(episode.admit(main))
        assertEquals(null, episode.terminal(main.copy(deviceLocked = true), owner))
        assertEquals(null, episode.terminal(unlocked, owner))
        assertEquals(null, episode.terminal(unlocked, owner.copy(episode = episode.id)))
    }

    @Test fun requiresLiveDisplayInteractiveAndLocked() {
        val noninteractive = main.copy(interactive = false)
        assertEquals(WaHideReason.NONINTERACTIVE, noninteractive.terminal)
        assertEquals(WaHideReason.UNLOCKED, main.copy(locked = false).terminal)
        assertEquals(WaHideReason.DISPLAY, main.copy(displayState = Display.STATE_DOZE).terminal)
        assertEquals(WaHideReason.DISPLAY, main.copy(displayState = WaSystemState.DISPLAY_MISSING).terminal)
        val episode = WaWakeEpisode().apply { connect() }
        for (uncertain in listOf(
            noninteractive, main.copy(interactive = null), main.copy(locked = null),
            main.copy(displayState = Display.STATE_UNKNOWN),
        )) {
            assertFalse(episode.admit(uncertain))
            assertEquals(0L, episode.id)
        }
        assertTrue(episode.admit(main))
    }

    @Test fun explicitSleepClosesEvenWithStaleOnState() {
        val episode = WaWakeEpisode().apply { connect(); assertTrue(admit(main)) }
        val old = episode.id
        episode.close(WaBarrier.SLEEP, newSleepSignal = true)
        assertFalse(episode.owns(old))
        repeat(5) { assertFalse(episode.admit(main)) }
        episode.wakeSignal()
        assertFalse(episode.admit(main.copy(displayState = Display.STATE_OFF)))
        episode.close(WaBarrier.SLEEP, observed = true)
        assertTrue(episode.admit(main))
        assertFalse(episode.owns(old))
        assertEquals(old + 1, episode.id)
        episode.attached(old)
        assertFalse(episode.entranceAdmitted)
    }

    @Test fun verifiedDefaultDisplayEdgePermitsNewWakeWithoutBroadcast() {
        val episode = WaWakeEpisode().apply { connect(); assertTrue(admit(main)) }
        val old = episode.id
        episode.close(WaBarrier.SLEEP, observed = true)
        assertFalse(episode.admit(main.copy(locked = null)))
        assertTrue(episode.admit(main))
        assertFalse(episode.owns(old))
        assertTrue(episode.owns(old + 1))
    }

    @Test fun unlockNeedsRealLockTransitionOrSubsequentSleepAndWake() {
        val episode = WaWakeEpisode().apply { connect(); assertTrue(admit(main)) }
        val old = episode.id
        episode.close(WaBarrier.UNLOCKED)
        episode.wakeSignal()
        assertFalse(episode.admit(main))
        episode.close(WaBarrier.UNLOCKED, observed = true)
        assertFalse(episode.admit(main.copy(locked = false)))
        assertTrue(episode.admit(main))
        assertFalse(episode.owns(old))
        episode.close(WaBarrier.UNLOCKED)
        episode.close(WaBarrier.SLEEP, newSleepSignal = true)
        episode.wakeSignal()
        assertTrue(episode.admit(main))
    }

    @Test fun temporaryRestrictionRetainsSingleEntranceAndDisconnectInvalidatesIt() {
        val episode = WaWakeEpisode().apply { connect(); assertTrue(admit(main)) }
        val old = episode.id
        episode.attached(old)
        repeat(3) {
            assertTrue(episode.admit(main))
            assertEquals(old, episode.id)
            assertTrue(episode.entranceAdmitted)
        }
        episode.close(WaBarrier.DISCONNECTED)
        assertFalse(episode.admit(main))
        episode.connect()
        assertTrue(episode.admit(main))
        assertFalse(episode.entranceAdmitted)
    }
}
