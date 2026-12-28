package com.ultron.phone

import android.service.notification.NotificationListenerService

/**
 * Enables Android MediaSessionManager.getActiveSessions() when the user opts in via
 * Notification Access settings so Ultron's Media HUD can display live track titles,
 * artists, and album art from Spotify, YouTube Music, YouTube, JioSaavn, etc.
 */
class UltronMediaListenerService : NotificationListenerService()
