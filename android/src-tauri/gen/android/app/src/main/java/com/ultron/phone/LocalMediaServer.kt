package com.ultron.phone

import android.content.ContentUris
import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import android.util.Size
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.BufferedReader
import java.io.ByteArrayOutputStream
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.URL
import java.net.URLDecoder
import java.net.URLEncoder
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

data class RegisteredUri(val uri: Uri, val mime: String, val title: String)

data class OnlineVideoItem(
    val videoId: String,
    val title: String,
    val channel: String,
    val duration: String,
    val views: String,
    val thumbnail: String,
) {
    fun toJson(): JSONObject = JSONObject().apply {
        put("videoId", videoId)
        put("title", title)
        put("channel", channel)
        put("duration", duration)
        put("views", views)
        put("thumbnail", thumbnail)
        put("embedUrl", "https://www.youtube-nocookie.com/embed/$videoId?autoplay=1&playsinline=1&rel=0&modestbranding=1")
        put("watchUrl", "https://www.youtube.com/watch?v=$videoId")
    }
}

/**
 * Pure parser for YouTube search HTML (`ytInitialData`) — unit-tested in JVM without Android dependencies.
 */
object YouTubeSearchParser {
    private val VID_RE = Regex("^[A-Za-z0-9_-]{11}$")

    fun parseSearchHtml(html: String, limit: Int = 12): List<OnlineVideoItem> {
        val jsonStr = extractInitialDataJson(html) ?: return emptyList()
        val root = runCatching { JSONObject(jsonStr) }.getOrNull() ?: return emptyList()
        val out = mutableListOf<OnlineVideoItem>()
        val seen = HashSet<String>()
        collectVideoRenderers(root, out, seen, limit.coerceIn(1, 24))
        return out
    }

    internal fun extractInitialDataJson(html: String): String? {
        val markers = listOf("var ytInitialData = ", "window[\"ytInitialData\"] = ", "ytInitialData = ")
        for (marker in markers) {
            val idx = html.indexOf(marker)
            if (idx < 0) continue
            val start = html.indexOf('{', idx + marker.length)
            if (start < 0) continue
            var depth = 0
            var inStr = false
            var esc = false
            for (i in start until html.length) {
                val ch = html[i]
                if (inStr) {
                    if (esc) esc = false
                    else if (ch == '\\') esc = true
                    else if (ch == '"') inStr = false
                } else {
                    when (ch) {
                        '"' -> inStr = true
                        '{' -> depth++
                        '}' -> {
                            depth--
                            if (depth == 0) return html.substring(start, i + 1)
                        }
                    }
                }
            }
        }
        return null
    }

    private fun collectVideoRenderers(node: Any?, out: MutableList<OnlineVideoItem>, seen: MutableSet<String>, limit: Int) {
        if (out.size >= limit || node == null) return
        when (node) {
            is JSONObject -> {
                val vr = node.optJSONObject("videoRenderer")
                if (vr != null) {
                    val id = vr.optString("videoId", "")
                    if (VID_RE.matches(id) && seen.add(id)) {
                        val title = extractRunsText(vr.optJSONObject("title")).ifBlank { "Untitled Video" }
                        val channel = extractRunsText(vr.optJSONObject("ownerText"))
                            .ifBlank { extractRunsText(vr.optJSONObject("longBylineText")) }
                            .ifBlank { "YouTube" }
                        val duration = vr.optJSONObject("lengthText")?.optString("simpleText")
                            ?.ifBlank { extractRunsText(vr.optJSONObject("lengthText")) }
                            ?: "LIVE"
                        val views = vr.optJSONObject("shortViewCountText")?.optString("simpleText")
                            ?.ifBlank { extractRunsText(vr.optJSONObject("viewCountText")) }
                            ?: ""
                        val thumbs = vr.optJSONObject("thumbnail")?.optJSONArray("thumbnails")
                        val thumb = (thumbs?.optJSONObject(thumbs.length() - 1)?.optString("url") ?: "")
                            .ifBlank { "https://i.ytimg.com/vi/$id/hqdefault.jpg" }
                        out.add(OnlineVideoItem(id, title, channel, duration, views, thumb))
                        if (out.size >= limit) return
                    }
                }
                val keys = node.keys()
                while (keys.hasNext() && out.size < limit) {
                    val k = keys.next()
                    if (k == "videoRenderer") continue
                    collectVideoRenderers(node.opt(k), out, seen, limit)
                }
            }
            is JSONArray -> {
                for (i in 0 until node.length()) {
                    if (out.size >= limit) break
                    collectVideoRenderers(node.opt(i), out, seen, limit)
                }
            }
        }
    }

    private fun extractRunsText(obj: JSONObject?): String {
        if (obj == null) return ""
        val simple = obj.optString("simpleText", "")
        if (simple.isNotBlank()) return simple.trim()
        val runs = obj.optJSONArray("runs") ?: return ""
        val sb = StringBuilder()
        for (i in 0 until runs.length()) {
            sb.append(runs.optJSONObject(i)?.optString("text", "") ?: "")
        }
        return sb.toString().trim()
    }

    fun fetchYouTubeSearch(query: String, limit: Int = 12): List<OnlineVideoItem> {
        val q = query.trim()
        if (q.isEmpty()) return emptyList()
        val encoded = URLEncoder.encode(q, "UTF-8")

        val direct = runCatching {
            val url = URL("https://www.youtube.com/results?search_query=$encoded&hl=en")
            val conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 9000
                readTimeout = 10000
                setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36")
                setRequestProperty("Accept-Language", "en-US,en;q=0.9,ta;q=0.8")
            }
            try {
                if (conn.responseCode !in 200..299) emptyList()
                else parseSearchHtml(conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }, limit)
            } finally {
                conn.disconnect()
            }
        }.getOrDefault(emptyList())

        if (direct.isNotEmpty()) return direct

        // Privacy-friendly Piped JSON fallback if YouTube HTML is throttled or altered
        return runCatching {
            val url = URL("https://pipedapi.kavin.rocks/search?q=$encoded&filter=videos")
            val conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 8000
                readTimeout = 9000
                setRequestProperty("Accept", "application/json")
            }
            try {
                if (conn.responseCode !in 200..299) emptyList()
                else parsePipedJson(conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }, limit)
            } finally {
                conn.disconnect()
            }
        }.getOrDefault(emptyList())
    }

    internal fun parsePipedJson(rawJson: String, limit: Int = 12): List<OnlineVideoItem> {
        val root = runCatching { JSONObject(rawJson) }.getOrNull() ?: return emptyList()
        val items = root.optJSONArray("items") ?: return emptyList()
        val out = mutableListOf<OnlineVideoItem>()
        for (i in 0 until items.length()) {
            if (out.size >= limit) break
            val obj = items.optJSONObject(i) ?: continue
            val u = obj.optString("url", "")
            val id = u.substringAfter("v=", "").take(11)
            if (!VID_RE.matches(id)) continue
            val title = obj.optString("title", "Untitled Video")
            val channel = obj.optString("uploaderName", "Online Video")
            val secs = obj.optLong("duration", 0L)
            val duration = if (secs > 0L) "${secs / 60}:${(secs % 60).toString().padStart(2, '0')}" else "LIVE"
            val views = obj.optLong("views", -1L).let { if (it > 0L) "$it views" else "" }
            val thumb = obj.optString("thumbnail", "").ifBlank { "https://i.ytimg.com/vi/$id/hqdefault.jpg" }
            out.add(OnlineVideoItem(id, title, channel, duration, views, thumb))
        }
        return out
    }
}

/**
 * Loopback-only HTTP/1.1 byte-range streaming server (127.0.0.1) so Ultron's VLC player
 * can stream multi-GB local phone videos & songs directly from Android MediaStore / content:// URIs
 * with instant seeking (HTTP 206 Partial Content), CORS headers for 10-band Web Audio EQ, and JPEG thumbnails.
 */
object LocalMediaServer {
    @Volatile
    private var serverSocket: ServerSocket? = null

    @Volatile
    private var appContext: Context? = null

    @Volatile
    var port: Int = 0
        private set

    private val acceptExec = Executors.newSingleThreadExecutor()
    private val workerExec = Executors.newCachedThreadPool()
    private val uriRegistry = ConcurrentHashMap<String, RegisteredUri>()

    @Synchronized
    fun ensureStarted(context: Context): Int {
        appContext = context.applicationContext
        val existing = serverSocket
        if (existing != null && !existing.isClosed && port > 0) return port

        val ss = ServerSocket(0, 24, InetAddress.getByName("127.0.0.1"))
        serverSocket = ss
        port = ss.localPort
        acceptExec.execute {
            while (!ss.isClosed) {
                val client = runCatching { ss.accept() }.getOrNull() ?: break
                workerExec.execute { handleClient(client) }
            }
        }
        return port
    }

    fun registerExternalUri(context: Context, uri: Uri, mime: String, title: String): String {
        val p = ensureStarted(context)
        val token = UUID.randomUUID().toString().replace("-", "").take(16)
        uriRegistry[token] = RegisteredUri(uri, mime.ifBlank { "video/mp4" }, title)
        return "http://127.0.0.1:$p/uri?t=$token"
    }

    fun mediaStreamUrl(mediaId: Long, isVideo: Boolean): String =
        "http://127.0.0.1:$port/stream?id=$mediaId&kind=${if (isVideo) "video" else "audio"}"

    fun thumbUrl(mediaId: Long): String =
        "http://127.0.0.1:$port/thumb?id=$mediaId"

    private fun handleClient(socket: Socket) {
        socket.use { s ->
            s.soTimeout = 20000
            val reader = BufferedReader(InputStreamReader(s.getInputStream()))
            val reqLine = reader.readLine() ?: return
            val parts = reqLine.split(" ")
            if (parts.size < 2) return
            val method = parts[0].uppercase()
            val rawPath = parts[1]

            var rangeHeader: String? = null
            while (true) {
                val line = reader.readLine() ?: break
                if (line.isEmpty()) break
                val colon = line.indexOf(':')
                if (colon > 0) {
                    val key = line.substring(0, colon).trim().lowercase()
                    if (key == "range") rangeHeader = line.substring(colon + 1).trim()
                }
            }

            val out = BufferedOutputStream(s.getOutputStream())
            if (method == "OPTIONS") {
                val resp = "HTTP/1.1 204 No Content\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, HEAD, OPTIONS\r\nAccess-Control-Allow-Headers: Range\r\nConnection: close\r\n\r\n"
                out.write(resp.toByteArray())
                out.flush()
                return
            }

            val ctx = appContext
            if (ctx == null) {
                sendSimple(out, 503, "Service Unavailable")
                return
            }

            val qIdx = rawPath.indexOf('?')
            val path = if (qIdx >= 0) rawPath.substring(0, qIdx) else rawPath
            val params = parseQuery(if (qIdx >= 0) rawPath.substring(qIdx + 1) else "")

            when (path) {
                "/thumb" -> {
                    val id = params["id"]?.toLongOrNull()
                    if (id == null) {
                        sendSimple(out, 400, "Bad Request")
                        return
                    }
                    serveThumb(ctx, id, out)
                }
                "/stream" -> {
                    val id = params["id"]?.toLongOrNull()
                    val kind = params["kind"] ?: "video"
                    if (id == null) {
                        sendSimple(out, 400, "Bad Request")
                        return
                    }
                    val base = if (kind == "audio") MediaStore.Audio.Media.EXTERNAL_CONTENT_URI else MediaStore.Video.Media.EXTERNAL_CONTENT_URI
                    val uri = ContentUris.withAppendedId(base, id)
                    val mime = ctx.contentResolver.getType(uri) ?: if (kind == "audio") "audio/mpeg" else "video/mp4"
                    serveContentUri(ctx, uri, mime, rangeHeader, method == "HEAD", out)
                }
                "/uri" -> {
                    val token = params["t"].orEmpty()
                    val reg = uriRegistry[token]
                    if (reg == null) {
                        sendSimple(out, 404, "Not Found")
                        return
                    }
                    serveContentUri(ctx, reg.uri, reg.mime, rangeHeader, method == "HEAD", out)
                }
                else -> sendSimple(out, 404, "Not Found")
            }
        }
    }

    private fun serveThumb(ctx: Context, mediaId: Long, out: BufferedOutputStream) {
        val bytes = runCatching {
            val uri = ContentUris.withAppendedId(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, mediaId)
            val bmp: Bitmap? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ctx.contentResolver.loadThumbnail(uri, Size(320, 180), null)
            } else {
                @Suppress("DEPRECATION")
                MediaStore.Video.Thumbnails.getThumbnail(ctx.contentResolver, mediaId, MediaStore.Video.Thumbnails.MINI_KIND, null)
            }
            if (bmp == null) return@runCatching null
            val baos = ByteArrayOutputStream()
            bmp.compress(Bitmap.CompressFormat.JPEG, 78, baos)
            bmp.recycle()
            baos.toByteArray()
        }.getOrNull()

        if (bytes == null) {
            sendSimple(out, 404, "No Thumbnail")
            return
        }
        val headers = buildString {
            append("HTTP/1.1 200 OK\r\n")
            append("Content-Type: image/jpeg\r\n")
            append("Content-Length: ${bytes.size}\r\n")
            append("Cache-Control: public, max-age=3600\r\n")
            append("Access-Control-Allow-Origin: *\r\n")
            append("Connection: close\r\n\r\n")
        }
        out.write(headers.toByteArray())
        out.write(bytes)
        out.flush()
    }

    private fun serveContentUri(
        ctx: Context,
        uri: Uri,
        mime: String,
        rangeHeader: String?,
        headOnly: Boolean,
        out: BufferedOutputStream,
    ) {
        val afd = runCatching { ctx.contentResolver.openAssetFileDescriptor(uri, "r") }.getOrNull()
        if (afd == null) {
            sendSimple(out, 404, "Cannot open media")
            return
        }
        afd.use { fd ->
            val totalLen = fd.length
            val isKnownSize = totalLen > 0L

            var start = 0L
            var end = if (isKnownSize) totalLen - 1L else -1L
            var partial = false

            if (isKnownSize && rangeHeader != null && rangeHeader.startsWith("bytes=")) {
                val spec = rangeHeader.removePrefix("bytes=").substringBefore(",").trim()
                val dash = spec.indexOf('-')
                if (dash >= 0) {
                    val sPart = spec.substring(0, dash).trim()
                    val ePart = spec.substring(dash + 1).trim()
                    if (sPart.isNotEmpty()) {
                        start = sPart.toLongOrNull()?.coerceAtLeast(0L) ?: 0L
                        end = ePart.toLongOrNull()?.coerceAtMost(totalLen - 1L) ?: (totalLen - 1L)
                    } else if (ePart.isNotEmpty()) {
                        val suffix = ePart.toLongOrNull()?.coerceAtLeast(1L) ?: 0L
                        start = (totalLen - suffix).coerceAtLeast(0L)
                        end = totalLen - 1L
                    }
                    if (start >= totalLen) {
                        val resp = "HTTP/1.1 416 Range Not Satisfiable\r\nContent-Range: bytes */$totalLen\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n"
                        out.write(resp.toByteArray())
                        out.flush()
                        return
                    }
                    partial = true
                }
            }

            val contentLen = if (isKnownSize) (end - start + 1L).coerceAtLeast(0L) else -1L
            val headers = buildString {
                append(if (partial) "HTTP/1.1 206 Partial Content\r\n" else "HTTP/1.1 200 OK\r\n")
                append("Content-Type: $mime\r\n")
                append("Accept-Ranges: bytes\r\n")
                append("Access-Control-Allow-Origin: *\r\n")
                if (contentLen >= 0L) append("Content-Length: $contentLen\r\n")
                if (partial) append("Content-Range: bytes $start-$end/$totalLen\r\n")
                append("Connection: close\r\n\r\n")
            }
            out.write(headers.toByteArray())
            out.flush()
            if (headOnly) return

            BufferedInputStream(fd.createInputStream(), 65536).use { inp ->
                if (start > 0L) skipFully(inp, start)
                val buf = ByteArray(65536)
                var remaining = contentLen
                while (true) {
                    val toRead = if (remaining < 0L) buf.size else minOf(buf.size.toLong(), remaining).toInt()
                    if (toRead <= 0) break
                    val n = inp.read(buf, 0, toRead)
                    if (n <= 0) break
                    out.write(buf, 0, n)
                    if (remaining > 0L) remaining -= n
                }
                out.flush()
            }
        }
    }

    private fun skipFully(inp: BufferedInputStream, bytes: Long) {
        var left = bytes
        val scratch = ByteArray(16384)
        while (left > 0L) {
            val skipped = inp.skip(left)
            if (skipped > 0L) {
                left -= skipped
            } else {
                val n = inp.read(scratch, 0, minOf(scratch.size.toLong(), left).toInt())
                if (n <= 0) break
                left -= n
            }
        }
    }

    private fun parseQuery(qs: String): Map<String, String> {
        if (qs.isEmpty()) return emptyMap()
        val map = HashMap<String, String>()
        for (pair in qs.split('&')) {
            val eq = pair.indexOf('=')
            if (eq > 0) {
                val k = runCatching { URLDecoder.decode(pair.substring(0, eq), "UTF-8") }.getOrDefault(pair.substring(0, eq))
                val v = runCatching { URLDecoder.decode(pair.substring(eq + 1), "UTF-8") }.getOrDefault(pair.substring(eq + 1))
                map[k] = v
            }
        }
        return map
    }

    private fun sendSimple(out: BufferedOutputStream, code: Int, msg: String) {
        val body = msg.toByteArray()
        val resp = "HTTP/1.1 $code $msg\r\nContent-Type: text/plain\r\nContent-Length: ${body.size}\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\n\r\n"
        out.write(resp.toByteArray())
        out.write(body)
        out.flush()
    }
}
