package com.fluvi.wa

import android.accessibilityservice.AccessibilityService
import android.os.SystemClock
import android.util.Log
import android.view.accessibility.AccessibilityWindowInfo
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test
import org.mockito.Mockito.*

@Suppress("DEPRECATION")
class WaSceneReaderTest {
    private val service = mock(AccessibilityService::class.java)
    private val reader = WaSceneReader(service, Dispatchers.Unconfined)

    @Test fun replacementBeforeFetchSkipsAndroidAndCannotReturnAResult() = runBlocking<Unit> {
        val failure = runCatching { reader.read(WaReadRequest()) { false } }.exceptionOrNull()
        assertTrue(failure is CancellationException)
        verifyNoInteractions(service)
    }

    @Test fun applicationVetoAndMetadataSurviveTheReaderBoundary() = runBlocking<Unit> {
        mockStatic(SystemClock::class.java).use {
            val window = mock(AccessibilityWindowInfo::class.java)
            `when`(window.type).thenReturn(AccessibilityWindowInfo.TYPE_APPLICATION)
            `when`(service.windows).thenReturn(listOf(window))
            val attempts = WaWindowAttempts()
            val attempt = WaWindowAttempt(84, attempts)
            val result = reader.read(WaReadRequest(observation = attempt)) { true }
            assertEquals(WaSceneReading.APP_WINDOW_PRESENT, result.reading)
            assertSame(attempt, attempts.order.firstPositive)
            assertFalse(result.cacheCleared)
            verify(window, never()).root
            verify(window).recycle()
        }
    }

    @Test fun androidFailureIsUnknownButCancellationPropagates() = runBlocking<Unit> {
        mockStatic(SystemClock::class.java).use {
            mockStatic(Log::class.java).use {
                `when`(service.windows).thenThrow(IllegalStateException()).thenThrow(CancellationException())
                assertEquals(WaSceneReading.UNKNOWN, reader.read(WaReadRequest()) { true }.reading)
                val failure = runCatching { reader.read(WaReadRequest()) { true } }.exceptionOrNull()
                assertTrue(failure is CancellationException)
            }
        }
    }
}
