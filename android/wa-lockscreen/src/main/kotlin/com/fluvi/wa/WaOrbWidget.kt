package com.fluvi.wa

import android.appwidget.AppWidgetHostView
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProviderInfo
import android.content.Context
import android.content.res.Configuration

internal data class WaWidgetKey(
    val service: Long, val episode: Long, val id: Int, val dp: Int,
    val configuration: Configuration,
)

/** Main only. A detached AppWidgetHostView is material, never permission to add a window. */
internal class WaOrbWidget(
    private val context: Context,
    private val host: WaOrbHost,
    private val manager: AppWidgetManager,
    private val widgetRevision: (Int) -> Long?,
) {
    private class Prepared(val key: WaWidgetKey, val revision: Long, val view: AppWidgetHostView)
    private var prepared: Prepared? = null

    fun prepare(key: WaWidgetKey, info: AppWidgetProviderInfo) {
        discard()
        val revision = widgetRevision(key.dp) ?: return
        if (!currentOptions(key)) return
        try {
            prepared = Prepared(key, revision, host.createView(context, key.id, info))
        } catch (_: RuntimeException) {
            // createView may register the view before failing to retrieve its RemoteViews.
            host.discardDetachedView()
        }
    }

    fun discard() {
        if (prepared == null) return
        prepared = null
        host.discardDetachedView()
    }

    fun obtain(key: WaWidgetKey, info: AppWidgetProviderInfo): AppWidgetHostView {
        // An update can land on the publisher thread during the options Binder call.
        val revision = if (currentOptions(key)) widgetRevision(key.dp) else null
        val candidate = prepared
        if (candidate?.key == key && candidate.revision == revision &&
            candidate.view.parent == null && !candidate.view.isAttachedToWindow
        ) {
            prepared = null
            return candidate.view
        }
        discard()
        // Even writing unchanged options broadcasts APPWIDGET_UPDATE_OPTIONS on A142,
        // decoding and applying the full frame sequence again during the entrance.
        if (revision == null) manager.updateAppWidgetOptions(key.id, WaOrbHost.options(key.dp))
        return host.createView(context, key.id, info)
    }

    private fun currentOptions(key: WaWidgetKey): Boolean = try {
        val options = manager.getAppWidgetOptions(key.id)
        options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH) == key.dp &&
            options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH) == key.dp &&
            options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT) == key.dp &&
            options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT) == key.dp &&
            options.getInt(AppWidgetManager.OPTION_APPWIDGET_HOST_CATEGORY) ==
                AppWidgetProviderInfo.WIDGET_CATEGORY_KEYGUARD
    } catch (_: RuntimeException) {
        false
    }
}
