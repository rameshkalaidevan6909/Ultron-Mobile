package com.ultron.phone

import java.util.concurrent.atomic.AtomicBoolean

/**
 * In-process bridge between Android entry points (MainActivity intents, Quick Settings Tile,
 * Floating Orb, Home Screen Widget) and UltronProPlugin so both cold-start and warm-resume
 * triggers reach the HUD reliably.
 */
object UltronBridge {
    const val EXTRA_AUTO_LISTEN = "com.ultron.phone.AUTO_LISTEN"
    const val EXTRA_QUICK_ACTION = "com.ultron.phone.QUICK_ACTION"

    @Volatile var floatingOrbRunning: Boolean = false
    @Volatile var appForeground: Boolean = false

    private val autoListen = AtomicBoolean(false)
    @Volatile private var shareText: String? = null
    @Volatile private var shareImage: String? = null
    @Volatile private var quickAction: String? = null
    @Volatile private var openMediaUrl: String? = null
    @Volatile private var openMediaTitle: String? = null
    @Volatile private var openMediaKind: String? = null
    @Volatile private var onEvent: (() -> Unit)? = null

    fun setListener(listener: (() -> Unit)?) {
        onEvent = listener
    }

    fun notifyEvent() {
        onEvent?.invoke()
    }

    fun postAutoListen() {
        autoListen.set(true)
        onEvent?.invoke()
    }

    fun postQuickAction(action: String) {
        quickAction = action
        onEvent?.invoke()
    }

    fun postShareText(text: String) {
        if (text.isBlank()) return
        shareText = text.take(8000)
        onEvent?.invoke()
    }

    fun postShareImage(base64Jpeg: String) {
        if (base64Jpeg.isBlank()) return
        shareImage = base64Jpeg
        onEvent?.invoke()
    }

    fun postOpenMedia(url: String, title: String, kind: String) {
        if (url.isBlank()) return
        openMediaUrl = url
        openMediaTitle = title.ifBlank { "Phone Media" }
        openMediaKind = kind
        onEvent?.invoke()
    }

    data class Pending(
        val autoListen: Boolean,
        val shareText: String?,
        val shareImage: String?,
        val quickAction: String?,
        val openMediaUrl: String?,
        val openMediaTitle: String?,
        val openMediaKind: String?,
    )

    @Synchronized
    fun consume(): Pending {
        val listen = autoListen.getAndSet(false)
        val text = shareText.also { shareText = null }
        val img = shareImage.also { shareImage = null }
        val qa = quickAction.also { quickAction = null }
        val mUrl = openMediaUrl.also { openMediaUrl = null }
        val mTitle = openMediaTitle.also { openMediaTitle = null }
        val mKind = openMediaKind.also { openMediaKind = null }
        return Pending(listen, text, img, qa, mUrl, mTitle, mKind)
    }
}
