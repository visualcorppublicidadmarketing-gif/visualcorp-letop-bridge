package com.visualcorp.letopremote

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

data class UpdateInfo(
    val latestVersion: String,
    val downloadUrl: String,
    val releaseNotes: String,
    val assetSizeBytes: Long = 0L
)

object AppUpdater {

    private const val LATEST_RELEASE_API =
        "https://api.github.com/repos/visualcorppublicidadmarketing-gif/visualcorp-letop-bridge/releases/latest"
    private const val PREFERRED_APK_NAME = "visualcorp-letop-remote.apk"

    private val executor = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())

    fun getInstalledVersion(context: Context): String {
        return try {
            val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                context.packageManager.getPackageInfo(
                    context.packageName,
                    PackageManager.PackageInfoFlags.of(0)
                )
            } else {
                @Suppress("DEPRECATION")
                context.packageManager.getPackageInfo(context.packageName, 0)
            }
            info.versionName ?: "2.2.0"
        } catch (_: Exception) {
            "2.2.0"
        }
    }

    fun isNewerVersion(remote: String, current: String): Boolean {
        val remoteParts = parseVersionParts(remote)
        val currentParts = parseVersionParts(current)
        val count = maxOf(remoteParts.size, currentParts.size)
        for (i in 0 until count) {
            val r = remoteParts.getOrElse(i) { 0 }
            val c = currentParts.getOrElse(i) { 0 }
            if (r != c) {
                return r > c
            }
        }
        return false
    }

    private fun parseVersionParts(raw: String): List<Int> {
        val cleaned = raw.trim().removePrefix("v").removePrefix("V")
            .substringBefore('-')
            .substringBefore('+')
        if (cleaned.isEmpty()) return listOf(0)
        return cleaned.split('.').map { it.trim().toIntOrNull() ?: 0 }
    }

    fun checkForUpdate(
        context: Context,
        onResult: (UpdateInfo?, String?) -> Unit
    ) {
        val appContext = context.applicationContext
        val installed = getInstalledVersion(appContext)

        executor.execute {
            var connection: HttpURLConnection? = null
            try {
                connection = (URL(LATEST_RELEASE_API).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 7000
                    readTimeout = 7000
                    setRequestProperty("Accept", "application/vnd.github+json")
                    setRequestProperty("User-Agent", "VisualCorpImpresoras/$installed")
                }

                val code = connection.responseCode
                val stream = if (code in 200..299) connection.inputStream else connection.errorStream
                val body = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()

                if (code !in 200..299) {
                    mainHandler.post { onResult(null, "No se pudo consultar GitHub Releases (HTTP $code).") }
                    return@execute
                }

                val json = JSONObject(body)
                val tagName = json.optString("tag_name", "").trim()
                val cleanRemote = tagName.removePrefix("v").removePrefix("V")
                val notes = json.optString("body", "").trim()
                val assets = json.optJSONArray("assets")

                var apkUrl = ""
                var apkSize = 0L
                if (assets != null) {
                    for (i in 0 until assets.length()) {
                        val asset = assets.optJSONObject(i) ?: continue
                        val name = asset.optString("name", "")
                        val url = asset.optString("browser_download_url", "")
                        val size = asset.optLong("size", 0L)
                        if (name.equals(PREFERRED_APK_NAME, ignoreCase = true) && url.isNotEmpty()) {
                            apkUrl = url
                            apkSize = size
                            break
                        }
                        if (apkUrl.isEmpty() && name.endsWith(".apk", ignoreCase = true) && url.isNotEmpty()) {
                            apkUrl = url
                            apkSize = size
                        }
                    }
                }

                if (cleanRemote.isEmpty() || apkUrl.isEmpty()) {
                    mainHandler.post {
                        onResult(null, "Aún no hay un APK publicado en el último Release de GitHub.")
                    }
                    return@execute
                }

                if (isNewerVersion(cleanRemote, installed)) {
                    mainHandler.post {
                        onResult(
                            UpdateInfo(
                                latestVersion = cleanRemote,
                                downloadUrl = apkUrl,
                                releaseNotes = notes,
                                assetSizeBytes = apkSize
                            ),
                            null
                        )
                    }
                } else {
                    mainHandler.post { onResult(null, null) }
                }
            } catch (ex: Exception) {
                mainHandler.post {
                    onResult(null, "Error al buscar actualizaciones: ${ex.message ?: ex.javaClass.simpleName}")
                }
            } finally {
                connection?.disconnect()
            }
        }
    }

    fun downloadAndInstall(
        context: Context,
        downloadUrl: String,
        onProgress: (Int) -> Unit,
        onError: (String) -> Unit
    ) {
        val appContext = context.applicationContext
        executor.execute {
            var connection: HttpURLConnection? = null
            try {
                val updatesDir = File(appContext.cacheDir, "updates")
                if (!updatesDir.exists()) {
                    updatesDir.mkdirs()
                }
                val apkFile = File(updatesDir, "visualcorp-letop-remote-update.apk")
                if (apkFile.exists()) {
                    apkFile.delete()
                }

                connection = openFollowingRedirects(downloadUrl, 5)
                val code = connection.responseCode
                if (code !in 200..299) {
                    mainHandler.post { onError("No se pudo descargar el APK (HTTP $code).") }
                    return@execute
                }

                val totalBytes = connection.contentLengthLong
                var downloadedBytes = 0L
                var lastPct = -1

                BufferedInputStream(connection.inputStream).use { input ->
                    FileOutputStream(apkFile).use { output ->
                        val buffer = ByteArray(16 * 1024)
                        while (true) {
                            val read = input.read(buffer)
                            if (read <= 0) break
                            output.write(buffer, 0, read)
                            downloadedBytes += read
                            if (totalBytes > 0) {
                                val pct = ((downloadedBytes * 100L) / totalBytes).toInt().coerceIn(0, 100)
                                if (pct != lastPct) {
                                    lastPct = pct
                                    mainHandler.post { onProgress(pct) }
                                }
                            }
                        }
                        output.flush()
                    }
                }

                mainHandler.post {
                    try {
                        onProgress(100)
                        val uri = FileProvider.getUriForFile(
                            appContext,
                            "${appContext.packageName}.fileprovider",
                            apkFile
                        )
                        val installIntent = Intent(Intent.ACTION_VIEW).apply {
                            setDataAndType(uri, "application/vnd.android.package-archive")
                            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        }
                        appContext.startActivity(installIntent)
                    } catch (ex: Exception) {
                        onError("APK descargado, pero no se pudo abrir el instalador: ${ex.message ?: "error"}")
                    }
                }
            } catch (ex: Exception) {
                mainHandler.post {
                    onError("Error al descargar actualización: ${ex.message ?: ex.javaClass.simpleName}")
                }
            } finally {
                connection?.disconnect()
            }
        }
    }

    private fun openFollowingRedirects(initialUrl: String, maxRedirects: Int): HttpURLConnection {
        var currentUrl = initialUrl
        var redirects = 0
        while (true) {
            val conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = true
                connectTimeout = 15000
                readTimeout = 20000
                setRequestProperty("User-Agent", "VisualCorpImpresorasUpdater")
            }
            val status = conn.responseCode
            if (status in listOf(
                    HttpURLConnection.HTTP_MOVED_TEMP,
                    HttpURLConnection.HTTP_MOVED_PERM,
                    HttpURLConnection.HTTP_SEE_OTHER,
                    307,
                    308
                ) && redirects < maxRedirects
            ) {
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                if (location.isNullOrBlank()) {
                    throw IllegalStateException("Redirección sin cabecera Location")
                }
                currentUrl = URL(URL(currentUrl), location).toString()
                redirects++
                continue
            }
            return conn
        }
    }
}
