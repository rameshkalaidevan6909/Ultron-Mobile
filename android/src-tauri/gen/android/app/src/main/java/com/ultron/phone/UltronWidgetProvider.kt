package com.ultron.phone

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews

/**
 * Sleek dark glassmorphic Android Home Screen Widget for Ultron Mobile:
 * tap the orb or bar to open Ultron directly in listening mode, or tap Morning Brief.
 */
class UltronWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        for (id in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_ultron)

            val listenIntent = Intent(context, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                putExtra(UltronBridge.EXTRA_AUTO_LISTEN, true)
            }
            val listenPi = PendingIntent.getActivity(
                context,
                1001 + id,
                listenIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            views.setOnClickPendingIntent(R.id.widget_root, listenPi)
            views.setOnClickPendingIntent(R.id.widget_mic, listenPi)

            val briefIntent = Intent(context, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                putExtra(UltronBridge.EXTRA_QUICK_ACTION, "brief")
            }
            val briefPi = PendingIntent.getActivity(
                context,
                2001 + id,
                briefIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
            )
            views.setOnClickPendingIntent(R.id.widget_brief, briefPi)

            appWidgetManager.updateAppWidget(id, views)
        }
    }
}
