package com.ultron.phone

import android.app.ActivityOptions
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.os.Build
import android.widget.RemoteViews

/**
 * Sleek dark glassmorphic Android Home Screen Widget for Ultron Mobile:
 * tap the orb or bar to open Ultron directly in listening mode, or tap Morning Brief.
 * Includes Android 15+ PendingIntent creator BAL opt-in.
 */
class UltronWidgetProvider : AppWidgetProvider() {
    @Suppress("DEPRECATION")
    private fun creatorOptions(): android.os.Bundle? =
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            ActivityOptions.makeBasic()
                .setPendingIntentCreatorBackgroundActivityStartMode(
                    ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED,
                )
                .toBundle()
        } else {
            null
        }

    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        val opts = creatorOptions()
        for (id in appWidgetIds) {
            val views = RemoteViews(context.packageName, R.layout.widget_ultron)

            val listenIntent = Intent(context, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
                putExtra(UltronBridge.EXTRA_AUTO_LISTEN, true)
            }
            val listenPi = PendingIntent.getActivity(
                context,
                1001 + id,
                listenIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                opts,
            )
            views.setOnClickPendingIntent(R.id.widget_root, listenPi)
            views.setOnClickPendingIntent(R.id.widget_mic, listenPi)

            val briefIntent = Intent(context, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
                putExtra(UltronBridge.EXTRA_QUICK_ACTION, "brief")
            }
            val briefPi = PendingIntent.getActivity(
                context,
                2001 + id,
                briefIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
                opts,
            )
            views.setOnClickPendingIntent(R.id.widget_brief, briefPi)

            appWidgetManager.updateAppWidget(id, views)
        }
    }
}
