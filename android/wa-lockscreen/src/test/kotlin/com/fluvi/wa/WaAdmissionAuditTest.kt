package com.fluvi.wa

import android.accessibilityservice.AccessibilityService
import android.view.accessibility.AccessibilityNodeInfo as Node
import android.view.accessibility.AccessibilityWindowInfo as Win
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test
import org.mockito.Mockito.*

@Suppress("DEPRECATION")
class WaAdmissionAuditTest {
    private val credential = "element:BouncerContent"
    private val quick = "com.android.systemui:id/quick_settings_panel"
    internal class Tree {
        val service = mock(AccessibilityService::class.java)
        var cutAfter = -1
        var veto = -1
        var token = ""
        var missing = -1
        var invisible = -1
        val read = mutableListOf<Int>()
        val inspected = mutableListOf<Int>()
        val nodes = List(2) { List(35) { mock(Node::class.java) } }
        val roots = nodes.map { it[0] }
        val windows = List(2) { mock(Win::class.java) }
        val app = mock(Win::class.java)
        init {
            `when`(app.type).thenReturn(Win.TYPE_APPLICATION)
            `when`(service.isCacheEnabled).thenReturn(true)
            `when`(service.getRootInActiveWindow(36)).thenReturn(roots.first())
            for (r in 0..1) {
                val w = windows[r]
                val root = roots[r]
                `when`(w.type).thenReturn(Win.TYPE_SYSTEM)
                `when`(w.id).thenReturn(10+r)
                `when`(w.displayId).thenReturn(0)
                `when`(w.isActive).thenReturn(r == 0)
                `when`(w.root).thenReturn(root)
                `when`(root.windowId).thenReturn(10+r)
                `when`(root.packageName).thenReturn("com.android.systemui")
                `when`(root.isVisibleToUser).thenReturn(true)
                for ((i,n) in nodes[r].withIndex()) {
                    val id = if (i==0) -10-r else r*34+i
                    `when`(n.isVisibleToUser).thenAnswer { id != invisible }
                    `when`(n.viewIdResourceName).thenAnswer {
                        inspected.add(id)
                        if (veto==id) token else null
                    }
                    val children = listOf(i*2+1,i*2+2).filter { it<=34 }
                    `when`(n.childCount).thenReturn(children.size)
                    for ((j,c) in children.withIndex()) {
                        val index = r*34+c
                        `when`(n.getChild(j)).thenAnswer {
                            read.add(index)
                            if (missing==index) null else nodes[r][c]
                        }
                    }
                }
            }
        }
        suspend fun inspect(mode:String, withApp:Boolean=false, power:Node?=null): WaSceneReading {
            read.clear()
            inspected.clear()
            val active = mode=="active"
            val sample = if (mode=="ordinary") null else WaWakeSample(2, 1, 0, active) { 1L }
            if (mode=="cut") sample!!.cut = WaWakeCut()
            val list = if (withApp) windows+app else windows
            val result = WaLockscreenScene.inspect(list, power, sample=sample, activeRoot=if (active) WaActiveRoot(service,10,true) else null, isCurrent={ read.size != cutAfter })
            if (sample!=null) {
                assertEquals(read.size,sample.children)
                if (active && !withApp) assertEquals(WaRootResult.MATCH, sample.activeResult)
            }
            return result
        }
    }

    @Test fun missingChildAtAnyPositionCannotAuthorizeEvenWithoutCapture() = runBlocking<Unit> {
        val tree = Tree()
        val unexpected = mutableListOf<String>()
        for (mode in listOf("ordinary", "stock", "active", "cut")) {
            for (position in 1..68) {
                tree.missing = position
                val result = tree.inspect(mode)
                assertTrue(position in tree.read)
                if (result != WaSceneReading.UNKNOWN) unexpected += "$mode/$position=$result"
            }
            tree.missing = -1
            assertEquals(WaSceneReading.MAIN, tree.inspect(mode))
            assertEquals((1..68).toList(), tree.read)
        }
        assertTrue("${unexpected.size} unexpected results, first ${unexpected.take(4)}", unexpected.isEmpty())
    }

    @Test fun incompleteBranchStillAllowsALaterVetoToWin() = runBlocking<Unit> {
        val tree = Tree()
        for (mode in listOf("ordinary", "stock", "active", "cut")) {
            for (marker in listOf(credential, quick)) {
                tree.token = marker
                tree.missing = 1
                // Sibling in the same root, then a different root.
                for (id in listOf(2, 67)) {
                    tree.veto = id
                    assertEquals(WaSceneReading.NODE_RESTRICTION, tree.inspect(mode))
                    assertEquals(id, tree.read.last())
                    assertFalse(3 in tree.read || 4 in tree.read)
                }
            }
        }
    }

    @Test fun invalidatedAfterEveryPosition() = runBlocking<Unit> {
        val f = Tree()
        for (mode in listOf("ordinary","stock","active","cut")) {
            for (id in 1..68) for (absent in listOf(true,false)) {
                f.cutAfter = id
                f.missing = if (absent) id else -1
                val result = runCatching { f.inspect(mode) }
                assertTrue("$mode id=$id absent=$absent $result",result.exceptionOrNull() is kotlinx.coroutines.CancellationException)
                assertEquals((1..id).toList(),f.read)
                assertEquals((1 until id).toList(),f.inspected.filter { it>0 })
            }
            f.cutAfter=-1
            f.missing=-1
            assertEquals(WaSceneReading.MAIN, f.inspect(mode))
            assertEquals((1..68).toList(),f.read)
        }
    }

    @Test fun cleanVersusOneRestrictionAtEachOf68Positions() = runBlocking<Unit> {
        val f = Tree()
        mockStatic(Node::class.java).use { statics ->

            val modes = listOf("ordinary","stock","active","cut")
            for (mode in modes) {
                f.veto=-1
                assertEquals(WaSceneReading.MAIN, f.inspect(mode))
                assertEquals((1..68).toList(), f.read)
                val clean = f.inspected.toList()
                assertEquals((1..68).toList(), clean.filter { it>0 })
                for (id in 1..68) for (value in listOf(credential, quick)) {
                    f.token=value
                    f.veto=id
                    assertEquals("$mode $id $value",WaSceneReading.NODE_RESTRICTION, f.inspect(mode))
                    assertEquals(clean.takeWhile { it != id } + id, f.inspected)
                    if (id==68) assertEquals((1..68).toList(), f.read)
                    assertEquals((1..f.read.size).toList(), f.read)
                    assertEquals(id,f.read.size)
                }
                f.veto=-1
                assertEquals(WaSceneReading.APP_WINDOW_PRESENT,f.inspect(mode,true))
                assertTrue(f.read.isEmpty() && f.inspected.isEmpty())
            }
            // Only ordinary reads can carry a non-null power hint in the service.
            assertEquals(WaSceneReading.NODE_RESTRICTION, f.inspect("ordinary", power=f.nodes[1][12]))
            f.invisible=1
            assertEquals(WaSceneReading.MAIN, f.inspect("ordinary"))
            assertTrue(1 in f.read && 3 !in f.read && 4 !in f.read)
            statics.verifyNoInteractions()
        }
    }
}
