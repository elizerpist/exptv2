package com.fluvi.wa

import android.view.accessibility.AccessibilityNodeInfo
import android.view.accessibility.AccessibilityWindowInfo
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import org.mockito.Mockito.*

@Suppress("DEPRECATION")
class WaSceneInspectionTest {
    private fun window(type: Int) = mock(AccessibilityWindowInfo::class.java).also {
        `when`(it.type).thenReturn(type)
    }

    @Test fun applicationInEitherOrderNeverTouchesRootsAndReleasesTheWholeList() = runBlocking {
        for (appFirst in listOf(false, true)) {
            val overlay = window(AccessibilityWindowInfo.TYPE_ACCESSIBILITY_OVERLAY)
            val system = window(AccessibilityWindowInfo.TYPE_SYSTEM)
            val app = window(AccessibilityWindowInfo.TYPE_APPLICATION)
            `when`(system.root).thenThrow(IllegalStateException("unavailable root"))
            val windows = if (appFirst) listOf(app, system, overlay) else listOf(overlay, system, app)
            val metadata = mutableListOf<Boolean>()
            assertEquals(WaSceneReading.APP_WINDOW_PRESENT, WaLockscreenScene.inspect(windows, null, metadata::add))
            assertEquals(listOf(true), metadata)
            windows.forEach {
                verify(it, never()).root
                verify(it).recycle()
            }
        }
    }

    @Test fun noApplicationKeepsNodeClassifiersAndReleasesEveryAcquiredNode() = runBlocking {
        for (shade in listOf(false, true)) {
            val system = window(AccessibilityWindowInfo.TYPE_SYSTEM)
            val root = mock(AccessibilityNodeInfo::class.java)
            val child = mock(AccessibilityNodeInfo::class.java)
            `when`(system.root).thenReturn(root)
            `when`(root.packageName).thenReturn("com.android.systemui")
            `when`(root.isVisibleToUser).thenReturn(true)
            `when`(root.childCount).thenReturn(1)
            `when`(root.getChild(0)).thenReturn(child)
            `when`(child.isVisibleToUser).thenReturn(true)
            if (shade) `when`(child.viewIdResourceName).thenReturn("com.android.systemui:id/quick_settings_panel")
            val metadata = mutableListOf<Boolean>()
            assertEquals(if (shade) WaSceneReading.NODE_RESTRICTION else WaSceneReading.MAIN,
                WaLockscreenScene.inspect(listOf(system), null, metadata::add))
            assertEquals(listOf(false), metadata)
            verify(system).root
            verify(root).getChild(0)
            listOf(root, child).forEach { verify(it).recycle() }
            verify(system).recycle()
        }
    }

    @Test fun visibleVetoStopsBeforeNextSiblingOrAnyQueuedGrandchild() = runBlocking {
        for (marker in listOf("element:BouncerContent", "com.android.systemui:id/quick_settings_panel", null)) {
            val system = window(AccessibilityWindowInfo.TYPE_SYSTEM)
            val root = mock(AccessibilityNodeInfo::class.java)
            val branch = mock(AccessibilityNodeInfo::class.java)
            val blocked = mock(AccessibilityNodeInfo::class.java)
            `when`(system.root).thenReturn(root)
            `when`(root.packageName).thenReturn("com.android.systemui")
            `when`(root.childCount).thenReturn(3)
            `when`(root.getChild(0)).thenReturn(branch)
            `when`(root.getChild(1)).thenReturn(blocked)
            for (child in listOf(branch, blocked)) {
                `when`(child.isVisibleToUser).thenReturn(true)
                `when`(child.childCount).thenReturn(1)
            }
            `when`(blocked.viewIdResourceName).thenReturn(marker)
            val power = if (marker == null) blocked else null
            val sample = WaWakeSample(1, 1, 0, false) { 1L }
            assertEquals(WaSceneReading.NODE_RESTRICTION,
                WaLockscreenScene.inspect(listOf(system), power, sample = sample))
            assertEquals(2, sample.children)
            verify(root, never()).getChild(2)
            verify(branch, never()).getChild(anyInt())
            verify(blocked, never()).getChild(anyInt())
            listOf(root, branch, blocked).forEach { verify(it).recycle() }
            verify(system).recycle()
        }
    }

    @Test fun cleanReadUsesTheOwnedRootAndChecksTheLastBranchEvenUnderAnInvisibleRoot() = runBlocking {
        val system = window(AccessibilityWindowInfo.TYPE_SYSTEM)
        val root = mock(AccessibilityNodeInfo::class.java)
        val hidden = mock(AccessibilityNodeInfo::class.java)
        val branch = mock(AccessibilityNodeInfo::class.java)
        val last = mock(AccessibilityNodeInfo::class.java)
        `when`(system.root).thenReturn(root)
        `when`(root.packageName).thenReturn("com.android.systemui")
        `when`(root.childCount).thenReturn(2)
        `when`(root.getChild(0)).thenReturn(hidden)
        `when`(root.getChild(1)).thenReturn(branch)
        `when`(hidden.childCount).thenReturn(1)
        `when`(branch.isVisibleToUser).thenReturn(true)
        `when`(branch.childCount).thenReturn(1)
        `when`(branch.getChild(0)).thenReturn(last)
        `when`(last.isVisibleToUser).thenReturn(true)
        mockStatic(AccessibilityNodeInfo::class.java).use { nodes ->
            assertEquals(WaSceneReading.MAIN, WaLockscreenScene.inspect(listOf(system), null))
            nodes.verifyNoInteractions()
        }
        verify(hidden, never()).getChild(anyInt())
        verify(last).viewIdResourceName
        listOf(root, hidden, branch, last).forEach { verify(it).recycle() }
        verify(system).recycle()
    }

    @Test fun supersededScanStopsAfterTheInFlightChildEvenWhileItsJobIsActive() = runBlocking {
        // A142 scan 50. Main advances the scan ID while getChild(2) is in flight.
        // Hold off Job.cancel() so this covers the gap before cancellation is observed.
        val system = window(AccessibilityWindowInfo.TYPE_SYSTEM)
        val root = mock(AccessibilityNodeInfo::class.java)
        val branch = mock(AccessibilityNodeInfo::class.java)
        val leaf = mock(AccessibilityNodeInfo::class.java)
        val stale = mock(AccessibilityNodeInfo::class.java)
        `when`(system.root).thenReturn(root)
        `when`(root.packageName).thenReturn("com.android.systemui")
        `when`(root.childCount).thenReturn(4)
        `when`(branch.isVisibleToUser).thenReturn(true)
        `when`(branch.childCount).thenReturn(1)
        `when`(root.getChild(0)).thenReturn(branch)
        `when`(root.getChild(1)).thenReturn(leaf)
        var current = 50L
        `when`(root.getChild(2)).thenAnswer { current++; stale }
        val sample = WaWakeSample(1, current, 0, false) { 1L }
        val result = runCatching {
            WaLockscreenScene.inspect(listOf(system), null, sample = sample, isCurrent = { current == sample.scan })
        }
        assertTrue(coroutineContext[Job]!!.isActive)
        assertEquals(51L, current)
        assertEquals(3, sample.children)
        assertTrue(result.exceptionOrNull() is CancellationException)
        verify(root, never()).getChild(3)
        verify(branch, never()).getChild(anyInt())
        verify(stale, never()).isVisibleToUser
        listOf(root, branch, leaf, stale).forEach { verify(it).recycle() }
        verify(system).recycle()
    }

    @Test fun replacementDuringRootReadReleasesItAndSkipsTheNextWindowWithoutCapture() = runBlocking {
        val system = window(AccessibilityWindowInfo.TYPE_SYSTEM)
        val next = window(AccessibilityWindowInfo.TYPE_SYSTEM)
        val stale = mock(AccessibilityNodeInfo::class.java)
        var current = true
        `when`(system.root).thenAnswer { current = false; stale }
        val result = runCatching {
            WaLockscreenScene.inspect(listOf(system, next), null, isCurrent = { current })
        }
        assertTrue(result.exceptionOrNull() is CancellationException)
        verify(stale, never()).packageName
        verify(stale).recycle()
        verify(next, never()).root
        listOf(system, next).forEach { verify(it).recycle() }
    }

    @Test fun replacementDuringFinalMissingChildCannotReturnMain() = runBlocking {
        val system = window(AccessibilityWindowInfo.TYPE_SYSTEM)
        val root = mock(AccessibilityNodeInfo::class.java)
        `when`(system.root).thenReturn(root)
        `when`(root.packageName).thenReturn("com.android.systemui")
        `when`(root.childCount).thenReturn(1)
        var current = true
        `when`(root.getChild(0)).thenAnswer { current = false; null }
        val result = runCatching {
            WaLockscreenScene.inspect(listOf(system), null, isCurrent = { current })
        }
        assertTrue(result.exceptionOrNull() is CancellationException)
        verify(root).recycle()
        verify(system).recycle()
    }

    @Test fun cancellationInsideChildReadReleasesPendingAndReturnedNodesBeforeInspection() = runBlocking {
        val system = window(AccessibilityWindowInfo.TYPE_SYSTEM)
        val root = mock(AccessibilityNodeInfo::class.java)
        val branch = mock(AccessibilityNodeInfo::class.java)
        val stale = mock(AccessibilityNodeInfo::class.java)
        `when`(system.root).thenReturn(root)
        `when`(root.packageName).thenReturn("com.android.systemui")
        `when`(root.childCount).thenReturn(2)
        `when`(root.getChild(0)).thenReturn(branch)
        `when`(branch.isVisibleToUser).thenReturn(true)
        `when`(branch.childCount).thenReturn(1)
        val job = launch {
            val current = coroutineContext[Job]!!
            `when`(root.getChild(1)).thenAnswer { current.cancel(); stale }
            WaLockscreenScene.inspect(listOf(system), null)
            fail("Canceled child lookup returned a decision")
        }
        job.join()
        assertTrue(job.isCancelled)
        verify(stale, never()).isVisibleToUser
        verify(branch, never()).getChild(anyInt())
        listOf(root, branch, stale).forEach { verify(it).recycle() }
        verify(system).recycle()
    }

    @Test fun missingRootInEitherOrderStopsGrant() = runBlocking {
        for (missingFirst in listOf(true, false)) {
            val tree = WaAdmissionAuditTest.Tree()
            val missing = if (missingFirst) 0 else 1
            `when`(tree.windows[missing].root).thenReturn(null)
            assertEquals(WaSceneReading.UNKNOWN, tree.inspect("ordinary"))
            verify(tree.roots[1 - missing]).recycle()
            tree.windows.forEach { verify(it).recycle() }
        }
    }

    @Test fun missingFirstRootStillChecksTheOtherWindowForRestrictions() = runBlocking {
        val tree = WaAdmissionAuditTest.Tree()
        `when`(tree.windows.first().root).thenReturn(null)
        tree.veto = 68
        tree.token = "element:BouncerContent"
        assertEquals(WaSceneReading.NODE_RESTRICTION, tree.inspect("ordinary"))
    }

    @Test fun supersededFinalNullRootStillCancelsAndReleasesAllWindows() = runBlocking {
        val tree = WaAdmissionAuditTest.Tree()
        var current = true
        `when`(tree.windows.last().root).thenAnswer {
            current = false
            null
        }
        val result = runCatching { WaLockscreenScene.inspect(tree.windows, null, isCurrent = { current }) }
        assertTrue(result.exceptionOrNull() is CancellationException)
        tree.windows.forEach { verify(it).recycle() }
        tree.nodes.first().forEach { verify(it).recycle() }
    }

    @Test fun unidentifiableRootCannotBeClearedByAnotherSystemUiWindow() = runBlocking {
        val tree = WaAdmissionAuditTest.Tree()
        `when`(tree.roots.last().packageName).thenReturn(null, "")
        assertEquals(WaSceneReading.UNKNOWN, tree.inspect("ordinary"))
        assertEquals(WaSceneReading.UNKNOWN, tree.inspect("stock"))
    }

    @Test fun ignoredOverlayDoesNotCountAsAMissingRoot() = runBlocking {
        val tree = WaAdmissionAuditTest.Tree()
        val overlay = window(AccessibilityWindowInfo.TYPE_ACCESSIBILITY_OVERLAY)
        assertEquals(WaSceneReading.MAIN, WaLockscreenScene.inspect(tree.windows + overlay, null))
        verify(overlay, never()).root
        verify(overlay).recycle()
    }

    @Test fun missingListIsUnknownAndAnEmptyObservedListHasACompletedNegative() = runBlocking {
        val metadata = mutableListOf<Boolean>()
        assertEquals(WaSceneReading.UNKNOWN, WaLockscreenScene.inspect(null, null, metadata::add))
        assertTrue(metadata.isEmpty())
        assertEquals(WaSceneReading.UNKNOWN, WaLockscreenScene.inspect(emptyList(), null, metadata::add))
        val overlay = window(AccessibilityWindowInfo.TYPE_ACCESSIBILITY_OVERLAY)
        assertEquals(WaSceneReading.UNKNOWN, WaLockscreenScene.inspect(listOf(overlay), null, metadata::add))
        assertEquals(listOf(false, false), metadata)
        verify(overlay, never()).root
        verify(overlay).recycle()
    }

    @Test fun canceledMetadataIsUnknownAndThrowingNodeReleasesTheQueueAndAllWindows() = runBlocking {
        val before = window(AccessibilityWindowInfo.TYPE_SYSTEM)
        val after = window(AccessibilityWindowInfo.TYPE_APPLICATION)
        val metadata = mutableListOf<Boolean>()
        val job = launch {
            val current = coroutineContext[Job]!!
            `when`(before.type).thenAnswer { current.cancel(CancellationException("superseded")); AccessibilityWindowInfo.TYPE_SYSTEM }
            WaLockscreenScene.inspect(listOf(before, after), null, metadata::add)
        }
        job.join()
        assertTrue(job.isCancelled)
        assertTrue(metadata.isEmpty())
        listOf(before, after).forEach { verify(it, never()).root; verify(it).recycle() }

        val system = window(AccessibilityWindowInfo.TYPE_SYSTEM)
        val root = mock(AccessibilityNodeInfo::class.java)
        val queued = mock(AccessibilityNodeInfo::class.java)
        `when`(system.root).thenReturn(root)
        `when`(root.packageName).thenReturn("com.android.systemui")
        `when`(root.isVisibleToUser).thenReturn(true)
        `when`(root.childCount).thenReturn(2)
        `when`(queued.isVisibleToUser).thenReturn(true)
        `when`(queued.childCount).thenReturn(1)
        `when`(root.getChild(0)).thenReturn(queued)
        `when`(root.getChild(1)).thenThrow(IllegalStateException("detached"))
        try {
            WaLockscreenScene.inspect(listOf(system), null, metadata::add)
            fail("A throwing node must reach the service's UNKNOWN fallback")
        } catch (_: IllegalStateException) {
            assertEquals(listOf(false), metadata)
        }
        listOf(root, queued).forEach { verify(it).recycle() }
        verify(system).recycle()
    }
}
