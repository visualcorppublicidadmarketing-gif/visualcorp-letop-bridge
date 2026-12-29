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

    private const val REPO_WEB_LATEST_URL =
        "https://github.com/visualcorppublicidadmarketing-gif/visualcorp-letop-bridge/releases/latest"
    private const val LATEST_YML_URL =
        "https://github.com/visualcorppublicidadmarketing-gif/visualcorp-letop-bridge/releases/latest/download/latest.yml"
    private const val RELEASE_DOWNLOAD_BASE =
        "https://github.com/visualcorppublicidadmarketing-gif/visualcorp-letop-bridge/releases/download"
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
            if (r != c) return r > c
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

    private fun sanitizeVersionForFile(version: String): String {
        return version.trim().removePrefix("v").removePrefix("V").replace(Regex("[^0-9A-Za-z._-]"), "_")
    }

    private fun updatesDir(context: Context): File {
        val dir = File(context.applicationContext.cacheDir, "updates")
        if (!dir.exists()) dir.mkdirs()
        return dir
    }

    private fun isValidApkForApp(context: Context, apkFile: File): Boolean {
        if (!apkFile.isFile || apkFile.length() < 100_000L) return false
        return try {
            val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                context.packageManager.getPackageArchiveInfo(
                    apkFile.absolutePath,
                    PackageManager.PackageInfoFlags.of(0)
                )
            } else {
                @Suppress("DEPRECATION")
                context.packageManager.getPackageArchiveInfo(apkFile.absolutePath, 0)
            }
            info != null && info.packageName == context.packageName
        } catch (_: Exception) {
            false
        }
    }

    fun getDownloadedApkForVersion(context: Context, version: String): File? {
        val clean = sanitizeVersionForFile(version)
        if (clean.isEmpty()) return null
        val file = File(updatesDir(context), "visualcorp-v$clean.apk")
        return if (isValidApkForApp(context, file)) file else null
    }

    fun getLatestReadyDownloadedApk(context: Context): Pair<String, File>? {
        val installed = getInstalledVersion(context)
        val dir = updatesDir(context)
        val candidates = dir.listFiles { f ->
            f.isFile && f.name.startsWith("visualcorp-v") && f.name.endsWith(".apk")
        }.orEmpty()
        var bestVer = ""
        var bestFile: File? = null
        for (f in candidates) {
            val ver = f.name.removePrefix("visualcorp-v").removeSuffix(".apk")
            if (isNewerVersion(ver, installed) && isValidApkForApp(context, f)) {
                if (bestVer.isEmpty() || isNewerVersion(ver, bestVer)) {
                    bestVer = ver
                    bestFile = f
                }
            }
        }
        return if (bestFile != null) bestVer to bestFile else null
    }

    fun checkForUpdateSync(context: Context): Pair<UpdateInfo?, String?> {
        val appContext = context.applicationContext
        val installed = getInstalledVersion(appContext)

        // Nivel 1: Redirección web de GitHub Releases (sin límite de API 60/h)
        checkLatestViaWebRedirect(installed)?.let { (ver, apkUrl) ->
            return if (isNewerVersion(ver, installed)) {
                UpdateInfo(
                    latestVersion = ver,
                    downloadUrl = apkUrl,
                    releaseNotes = "Nueva versión disponible de Visual Corp Control (v$ver)."
                ) to null
            } else {
                null to null
            }
        }

        // Nivel 2: latest.yml publicado en Releases (sin límite de API 60/h)
        checkLatestViaLatestYml(installed)?.let { (ver, apkUrl) ->
            return if (isNewerVersion(ver, installed)) {
                UpdateInfo(
                    latestVersion = ver,
                    downloadUrl = apkUrl,
                    releaseNotes = "Nueva versión disponible de Visual Corp Control (v$ver)."
                ) to null
            } else {
                null to null
            }
        }

        // Nivel 3: GitHub REST API (último respaldo)
        var connection: HttpURLConnection? = null
        return try {
            connection = (URL(LATEST_RELEASE_API).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 8000
                readTimeout = 8000
                setRequestProperty("Accept", "application/vnd.github+json")
                setRequestProperty("User-Agent", "VisualCorpControl/$installed")
            }

            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val body = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }.orEmpty()

            if (code !in 200..299) {
                return null to "No se pudo consultar GitHub Releases (HTTP $code)."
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
                return null to "Aún no hay un APK publicado en el último Release de GitHub."
            }

            if (isNewerVersion(cleanRemote, installed)) {
                UpdateInfo(
                    latestVersion = cleanRemote,
                    downloadUrl = apkUrl,
                    releaseNotes = notes,
                    assetSizeBytes = apkSize
                ) to null
            } else {
                null to null
            }
        } catch (ex: Exception) {
            null to "Error al buscar actualizaciones: ${ex.message ?: ex.javaClass.simpleName}"
        } finally {
            connection?.disconnect()
        }
    }

    private fun checkLatestViaWebRedirect(installed: String): Pair<String, String>? {
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(REPO_WEB_LATEST_URL).openConnection() as HttpURLConnection).apply {
                requestMethod = "HEAD"
                instanceFollowRedirects = false
                connectTimeout = 7000
                readTimeout = 7000
                setRequestProperty("User-Agent", "VisualCorpControl/$installed")
            }
            val code = conn.responseCode
            if (code !in 300..399) return null
            val location = conn.getHeaderField("Location").orEmpty().trim()
            val marker = "/releases/tag/"
            val idx = location.indexOf(marker)
            if (idx < 0) return null
            val tag = location.substring(idx + marker.length).substringBefore('?').substringBefore('#').trim()
            val cleanVer = tag.removePrefix("v").removePrefix("V")
            if (cleanVer.isBlank() || !cleanVer.any { it.isDigit() }) return null
            val apkUrl = "$RELEASE_DOWNLOAD_BASE/$tag/$PREFERRED_APK_NAME"
            cleanVer to apkUrl
        } catch (_: Exception) {
            null
        } finally {
            conn?.disconnect()
        }
    }

    private fun checkLatestViaLatestYml(installed: String): Pair<String, String>? {
        var conn: HttpURLConnection? = null
        return try {
            conn = openFollowingRedirects(LATEST_YML_URL, 5)
            val code = conn.responseCode
            if (code !in 200..299) return null
            val text = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
            val line = text.lineSequence()
                .map { it.trim() }
                .firstOrNull { it.startsWith("version:") }
                ?: return null
            val cleanVer = line.removePrefix("version:").trim().trim('\'', '"').removePrefix("v").removePrefix("V")
            if (cleanVer.isBlank() || !cleanVer.any { it.isDigit() }) return null
            val tag = if (cleanVer.startsWith("v")) cleanVer else "v$cleanVer"
            val apkUrl = "$RELEASE_DOWNLOAD_BASE/$tag/$PREFERRED_APK_NAME"
            cleanVer to apkUrl
        } catch (_: Exception) {
            null
        } finally {
            conn?.disconnect()
        }
    }

    fun checkForUpdate(
        context: Context,
        onResult: (UpdateInfo?, String?) -> Unit
    ) {
        val appContext = context.applicationContext
        executor.execute {
            val (info, error) = checkForUpdateSync(appContext)
            mainHandler.post { onResult(info, error) }
        }
    }

    fun downloadApkSilentlySync(
        context: Context,
        info: UpdateInfo,
        onProgress: ((Int) -> Unit)? = null
    ): File? {
        val appContext = context.applicationContext
        getDownloadedApkForVersion(appContext, info.latestVersion)?.let {
            onProgress?.invoke(100)
            return it
        }
        val clean = sanitizeVersionForFile(info.latestVersion)
        val dir = updatesDir(appContext)
        val targetFile = File(dir, "visualcorp-v$clean.apk")
        val tmpFile = File(dir, "visualcorp-v$clean.apk.tmp")
        if (tmpFile.exists()) tmpFile.delete()

        var connection: HttpURLConnection? = null
        return try {
            connection = openFollowingRedirects(info.downloadUrl, 5)
            val code = connection.responseCode
            if (code !in 200..299) return null

            val totalBytes = connection.contentLengthLong
            var downloadedBytes = 0L
            var lastPct = -1

            BufferedInputStream(connection.inputStream).use { input ->
                FileOutputStream(tmpFile).use { output ->
                    val buffer = ByteArray(16 * 1024)
                    while (true) {
                        val read = input.read(buffer)
                        if (read <= 0) break
                        output.write(buffer, 0, read)
                        downloadedBytes += read
                        if (totalBytes > 0 && onProgress != null) {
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

            if (!isValidApkForApp(appContext, tmpFile)) {
                tmpFile.delete()
                return null
            }
            if (targetFile.exists()) targetFile.delete()
            if (!tmpFile.renameTo(targetFile)) {
                tmpFile.copyTo(targetFile, overwrite = true)
                tmpFile.delete()
            }
            // Cleanup older cached APKs
            dir.listFiles()?.forEach { f ->
                if (f.name != targetFile.name && (f.name.endsWith(".apk") || f.name.endsWith(".tmp"))) {
                    f.delete()
                }
            }
            onProgress?.let { cb -> mainHandler.post { cb(100) } }
            targetFile
        } catch (_: Exception) {
            if (tmpFile.exists()) tmpFile.delete()
            null
        } finally {
            connection?.disconnect()
        }
    }

    fun downloadApkSilentlyAsync(
        context: Context,
        info: UpdateInfo,
        onDone: (File?) -> Unit
    ) {
        val appContext = context.applicationContext
        executor.execute {
            val file = downloadApkSilentlySync(appContext, info, onProgress = null)
            mainHandler.post { onDone(file) }
        }
    }

    fun launchInstallerForFile(context: Context, apkFile: File): Boolean {
        return try {
            val appContext = context.applicationContext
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
            true
        } catch (_: Exception) {
            false
        }
    }

    fun downloadAndInstall(
        context: Context,
        downloadUrl: String,
        version: String = "",
        onProgress: (Int) -> Unit,
        onError: (String) -> Unit
    ) {
        val appContext = context.applicationContext
        if (version.isNotBlank()) {
            getDownloadedApkForVersion(appContext, version)?.let { cached ->
                mainHandler.post {
                    onProgress(100)
                    if (!launchInstallerForFile(appContext, cached)) {
                        onError("APK listo, pero no se pudo abrir el instalador de Android.")
                    }
                }
                return
            }
        }
        executor.execute {
            val info = UpdateInfo(
                latestVersion = version.ifBlank { "latest" },
                downloadUrl = downloadUrl,
                releaseNotes = ""
            )
            val downloaded = downloadApkSilentlySync(appContext, info, onProgress = onProgress)
            mainHandler.post {
                if (downloaded != null) {
                    if (!launchInstallerForFile(appContext, downloaded)) {
                        onError("APK descargado, pero no se pudo abrir el instalador de Android.")
                    }
                } else {
                    onError("No se pudo descargar o verificar el APK de actualización.")
                }
            }
        }
    }

    private fun openFollowingRedirects(initialUrl: String, maxRedirects: Int): HttpURLConnection {
        var currentUrl = initialUrl
        var redirects = 0
        while (true) {
            val conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                connectTimeout = 15000
                readTimeout = 25000
                setRequestProperty("User-Agent", "VisualCorpControlUpdater")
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
