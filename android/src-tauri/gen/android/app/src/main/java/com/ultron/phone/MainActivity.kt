package com.ultron.phone

import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.util.Base64
import android.view.View
import android.view.WindowManager
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import android.provider.OpenableColumns
import java.io.ByteArrayOutputStream
import java.util.concurrent.Executors

class MainActivity : TauriActivity() {
  private val io = Executors.newSingleThreadExecutor()

  override fun onCreate(savedInstanceState: Bundle?) {
    // Ultron is always dark: light status and navigation icons, whatever the phone's theme.
    enableEdgeToEdge(SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT))
    window.decorView.setBackgroundColor(Color.parseColor("#050102"))
    window.setFlags(
      WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
      WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED,
    )
    super.onCreate(savedInstanceState)
    // Edge to edge, Android no longer makes room for the keyboard: lift Ultron above it.
    ViewCompat.setOnApplyWindowInsetsListener(findViewById<View>(android.R.id.content)) { view, insets ->
      view.setPadding(0, 0, 0, insets.getInsets(WindowInsetsCompat.Type.ime()).bottom)
      insets
    }
    handleIncomingIntent(intent)
  }

  override fun onResume() {
    super.onResume()
    UltronBridge.appForeground = true
    UltronBridge.notifyEvent()
  }

  override fun onPause() {
    UltronBridge.appForeground = false
    super.onPause()
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    handleIncomingIntent(intent)
  }

  override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
    super.onRequestPermissionsResult(requestCode, permissions, grantResults)
    if (requestCode == UltronProPlugin.REQ_MEDIA_PERM || requestCode == UltronProPlugin.REQ_ALL_PERM) {
      UltronBridge.notifyEvent()
    }
  }

  private fun handleIncomingIntent(intent: Intent?) {
    if (intent == null) return
    val action = intent.action
    if (action == Intent.ACTION_ASSIST || action == Intent.ACTION_VOICE_COMMAND ||
      intent.getBooleanExtra(UltronBridge.EXTRA_AUTO_LISTEN, false)
    ) {
      intent.removeExtra(UltronBridge.EXTRA_AUTO_LISTEN)
      UltronBridge.postAutoListen()
    }
    intent.getStringExtra(UltronBridge.EXTRA_QUICK_ACTION)?.let { qa ->
      intent.removeExtra(UltronBridge.EXTRA_QUICK_ACTION)
      if (qa.isNotBlank()) UltronBridge.postQuickAction(qa)
    }
    if (action == Intent.ACTION_VIEW) {
      val uri = intent.data
      if (uri != null) {
        val mime = intent.type ?: contentResolver.getType(uri) ?: "video/mp4"
        if (mime.startsWith("video/") || mime.startsWith("audio/")) {
          val title = queryDisplayName(uri) ?: uri.lastPathSegment ?: "Phone Media"
          val kind = if (mime.startsWith("audio/")) "audio" else "video"
          val streamUrl = LocalMediaServer.registerExternalUri(this, uri, mime, title)
          UltronBridge.postOpenMedia(streamUrl, title, kind)
        }
      }
    }
    if (action == Intent.ACTION_SEND) {
      val mime = intent.type.orEmpty()
      if (mime.startsWith("text/")) {
        val shared = intent.getStringExtra(Intent.EXTRA_TEXT)
        if (!shared.isNullOrBlank()) UltronBridge.postShareText(shared)
      } else if (mime.startsWith("image/")) {
        val uri: Uri? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
        } else {
          @Suppress("DEPRECATION")
          intent.getParcelableExtra(Intent.EXTRA_STREAM)
        }
        if (uri != null) decodeAndShareImage(uri)
      }
    }
  }

  private fun queryDisplayName(uri: Uri): String? = runCatching {
    contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
      if (c.moveToFirst()) c.getString(0) else null
    }
  }.getOrNull()

  private fun decodeAndShareImage(uri: Uri) {
    io.execute {
      runCatching {
        val raw = contentResolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it) } ?: return@execute
        val maxSide = 1024
        val scale = minOf(1f, maxSide.toFloat() / maxOf(raw.width, raw.height).coerceAtLeast(1))
        val scaled = if (scale < 1f) {
          Bitmap.createScaledBitmap(raw, (raw.width * scale).toInt().coerceAtLeast(1), (raw.height * scale).toInt().coerceAtLeast(1), true)
        } else {
          raw
        }
        val out = ByteArrayOutputStream()
        scaled.compress(Bitmap.CompressFormat.JPEG, 82, out)
        if (scaled !== raw) scaled.recycle()
        raw.recycle()
        val b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        UltronBridge.postShareImage(b64)
      }
    }
  }
}
