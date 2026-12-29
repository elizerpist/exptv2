package com.fluvi.wa

import android.appwidget.AppWidgetHostView
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetManager.*
import android.appwidget.AppWidgetProviderInfo
import android.content.Context
import android.content.res.Configuration
import android.os.Bundle
import org.junit.Assert.*
import org.junit.Test
import org.mockito.Mockito.*

class WaOrbWidgetTest {
    private val context = mock(Context::class.java)
    private val host = mock(WaOrbHost::class.java)
    private val manager = mock(AppWidgetManager::class.java)
    private val info = mock(AppWidgetProviderInfo::class.java)
    private val view = mock(AppWidgetHostView::class.java)
    private val fresh = mock(AppWidgetHostView::class.java)
    private var revision: Long? = 5
    private val key = WaWidgetKey(1, 2, 36, 112, mock(Configuration::class.java))
    private val widget = WaOrbWidget(context, host, manager) { revision }
    private val options = mock(Bundle::class.java)
    private val dimensions = listOf(OPTION_APPWIDGET_MIN_WIDTH, OPTION_APPWIDGET_MAX_WIDTH,
        OPTION_APPWIDGET_MIN_HEIGHT, OPTION_APPWIDGET_MAX_HEIGHT)

    init {
        `when`(manager.getAppWidgetOptions(36)).thenReturn(options)
        dimensions.forEach { `when`(options.getInt(it)).thenReturn(112) }
        `when`(options.getInt(OPTION_APPWIDGET_HOST_CATEGORY)).thenReturn(AppWidgetProviderInfo.WIDGET_CATEGORY_KEYGUARD)
        `when`(host.createView(context, 36, info)).thenReturn(view, fresh)
    }

    @Test fun ordinaryWakeInflatesOnceBeforeAdmissionWithoutListeningOrRepublishing() {
        widget.prepare(key, info)
        verify(host).createView(context, 36, info)
        verifyNoMoreInteractions(host)
        assertSame(view, widget.obtain(key, info))
        verify(host).createView(context, 36, info)
        verify(manager, times(2)).getAppWidgetOptions(36)
        verifyNoMoreInteractions(manager)
        assertSame(fresh, widget.obtain(key, info))
    }

    @Test fun coldWakeWithCurrentOptionsDoesNotCauseAnotherProviderDelivery() {
        assertSame(view, widget.obtain(key, info))
        verify(manager).getAppWidgetOptions(36)
        verifyNoMoreInteractions(manager)
    }

    @Test fun changedConfigurationOrOwnerAlwaysDropsThePreparedRegistration() {
        for (next in listOf(key.copy(service = 8), key.copy(episode = 3),
                key.copy(configuration = mock(Configuration::class.java)))) {
            clearInvocations(host)
            `when`(host.createView(context, 36, info)).thenReturn(view, fresh)
            widget.prepare(key, info)
            assertSame(fresh, widget.obtain(next, info))
            verify(host).discardDetachedView()
        }
    }

    @Test fun withdrawalDropsTheViewOnceEvenWithoutAnAttachedWindow() {
        widget.prepare(key, info)
        widget.discard()
        widget.discard()
        verify(host).discardDetachedView()
        assertSame(fresh, widget.obtain(key, info))
        verify(host, never()).startListening()
    }

    @Test fun speculativePreparationDoesNotRepairOptionsOrPublishOnMismatch() {
        for (field in dimensions + OPTION_APPWIDGET_HOST_CATEGORY) {
            val current = options.getInt(field)
            `when`(options.getInt(field)).thenReturn(0)
            widget.prepare(key, info)
            `when`(options.getInt(field)).thenReturn(current)
        }
        verifyNoInteractions(host)
        verify(manager, times(5)).getAppWidgetOptions(36)
        verifyNoMoreInteractions(manager)
    }

    @Test fun resizeAfterPreparationRepairsOptionsBeforeNewInflation() {
        widget.prepare(key, info)
        mockConstruction(Bundle::class.java).use { bundles ->
            assertSame(fresh, widget.obtain(key.copy(dp = 56), info))
            val replacement = bundles.constructed().single()
            dimensions.forEach { verify(replacement).putInt(it, 56) }
            verify(replacement).putInt(OPTION_APPWIDGET_HOST_CATEGORY, AppWidgetProviderInfo.WIDGET_CATEGORY_KEYGUARD)
            val order = inOrder(host, manager)
            order.verify(host).discardDetachedView()
            order.verify(manager).updateAppWidgetOptions(36, replacement)
            order.verify(host).createView(context, 36, info)
        }
    }

    @Test fun changedWidgetWithSameSizeRequiresAnotherHostView() {
        widget.prepare(key, info)
        `when`(manager.getAppWidgetOptions(37)).thenReturn(options)
        `when`(host.createView(context, 37, info)).thenReturn(fresh)
        assertSame(fresh, widget.obtain(key.copy(id = 37), info))
        verify(host).discardDetachedView()
    }

    @Test fun optionReadFailureTakesOriginalPathOnlyAtAdmission() {
        `when`(manager.getAppWidgetOptions(36)).thenThrow(IllegalStateException())
        widget.prepare(key, info)
        verifyNoInteractions(host)
        mockConstruction(Bundle::class.java).use { bundles ->
            assertSame(view, widget.obtain(key, info))
            verify(manager).updateAppWidgetOptions(36, bundles.constructed().single())
        }
    }

    @Test fun matchingDpWithoutCurrentPixelDeliveryStillRefreshesAtAdmission() {
        revision = null
        widget.prepare(key, info)
        verifyNoInteractions(host)
        mockConstruction(Bundle::class.java).use { bundles ->
            assertSame(view, widget.obtain(key, info))
            verify(manager).updateAppWidgetOptions(36, bundles.constructed().single())
        }
    }

    @Test fun noReuseIfThePreparedViewHasSinceBeenAttached() {
        widget.prepare(key, info)
        `when`(view.isAttachedToWindow).thenReturn(true)
        assertSame(fresh, widget.obtain(key, info))
        verify(host).discardDetachedView()
    }

    @Test fun publicationDuringOptionsReadInvalidatesTheEarlierView() {
        widget.prepare(key, info)
        `when`(manager.getAppWidgetOptions(36)).thenAnswer {
            revision = 6
            options
        }
        assertSame(fresh, widget.obtain(key, info))
        verify(host).discardDetachedView()
        verify(manager, times(2)).getAppWidgetOptions(36)
        verifyNoMoreInteractions(manager)
    }

    @Test fun failedInflationLeavesOrdinaryCreationAvailable() {
        `when`(host.createView(context, 36, info)).thenThrow(IllegalStateException()).thenReturn(fresh)
        widget.prepare(key, info)
        verify(host).discardDetachedView()
        assertSame(fresh, widget.obtain(key, info))
    }
}
