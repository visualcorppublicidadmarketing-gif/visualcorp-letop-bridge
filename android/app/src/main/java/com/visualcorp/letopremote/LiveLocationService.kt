package com.visualcorp.letopremote

import android.Manifest
import android.annotation.SuppressLint
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.BatteryManager
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

object LiveLocationState {
    @Volatile var isRunning: Boolean = false
    @Volatile var lastLat: Double? = null
    @Volatile var lastLng: Double? = null
    @Volatile var lastSpeedKmh: Double? = null
    @Volatile var lastAccuracyM: Double? = null
    @Volatile var lastUpdatedLabel: String = ""
    @Volatile var lastCheckinNote: String = ""
    @Volatile var lastCheckinAtIso: String = ""
    @Volatile var routeLabel: String = ""
    @Volatile var listener: (() -> Unit)? = null
}

class LiveLocationService : Service(), LocationListener {

    private lateinit var configStore: ConfigStore
    private var locationManager: LocationManager? = null
    private val uploadExecutor = Executors.newSingleThreadExecutor()
    private val client = OkHttpClient.Builder()
        .connectTimeout(10, TimeUnit.SECONDS)
        .readTimeout(12, TimeUnit.SECONDS)
        .build()
    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()
    private var lastUploadedAtMs = 0L
    private var currentRouteLabel = ""

    override fun onCreate() {
        super.onCreate()
        configStore = ConfigStore(applicationContext)
        locationManager = getSystemService(Context.LOCATION_SERVICE) as? LocationManager
        NotificationChannels.ensureAll(this)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP -> {
                stopAndReportInactive()
                return START_NOT_STICKY
            }
            ACTION_CHECKIN -> {
                val note = intent.getStringExtra(EXTRA_CHECKIN_NOTE).orEmpty().trim()
                if (note.isNotEmpty()) {
                    LiveLocationState.lastCheckinNote = note
                    LiveLocationState.lastCheckinAtIso = nowIsoUtc()
                }
                val loc = getBestLastKnownLocation()
                if (loc != null) {
                    handleNewLocation(loc, forceUpload = true)
                } else {
                    uploadPayload(active = LiveLocationState.isRunning, lat = LiveLocationState.lastLat, lng = LiveLocationState.lastLng, accuracyM = LiveLocationState.lastAccuracyM, speedKmh = LiveLocationState.lastSpeedKmh)
                }
                if (!LiveLocationState.isRunning) {
                    stopSelf()
                }
                return START_NOT_STICKY
            }
            else -> {
                currentRouteLabel = intent?.getStringExtra(EXTRA_ROUTE_LABEL).orEmpty().trim()
                    .ifBlank { configStore.liveRouteLabel }
                LiveLocationState.routeLabel = currentRouteLabel
                if (!hasLocationPermission(this)) {
                    stopSelf()
                    return START_NOT_STICKY
                }
                startForeground(NOTIF_ID, buildNotification("Iniciando GPS en vivo…"))
                LiveLocationState.isRunning = true
                LiveLocationState.listener?.invoke()
                startLocationUpdates()
                return START_STICKY
            }
        }
    }

    @SuppressLint("MissingPermission")
    private fun startLocationUpdates() {
        val lm = locationManager ?: return
        try {
            val provider = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && lm.allProviders.contains(LocationManager.FUSED_PROVIDER)) {
                LocationManager.FUSED_PROVIDER
            } else if (lm.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                LocationManager.GPS_PROVIDER
            } else {
                LocationManager.NETWORK_PROVIDER
            }
            lm.requestLocationUpdates(provider, 20_000L, 20f, this, Looper.getMainLooper())
            if (provider == LocationManager.GPS_PROVIDER && lm.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                lm.requestLocationUpdates(LocationManager.NETWORK_PROVIDER, 45_000L, 50f, this, Looper.getMainLooper())
            }
            getBestLastKnownLocation()?.let { handleNewLocation(it, forceUpload = true) }
        } catch (_: Exception) {
        }
    }

    @SuppressLint("MissingPermission")
    private fun getBestLastKnownLocation(): Location? {
        val lm = locationManager ?: return null
        if (!hasLocationPermission(this)) return null
        return try {
            val providers = listOfNotNull(
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) LocationManager.FUSED_PROVIDER else null,
                LocationManager.GPS_PROVIDER,
                LocationManager.NETWORK_PROVIDER
            )
            providers.mapNotNull { p ->
                try { lm.getLastKnownLocation(p) } catch (_: Exception) { null }
            }.minByOrNull { it.accuracy }
        } catch (_: Exception) {
            null
        }
    }

    override fun onLocationChanged(location: Location) {
        handleNewLocation(location, forceUpload = false)
    }

    @Deprecated("Required for API 26-28 compatibility")
    override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) {}
    override fun onProviderEnabled(provider: String) {}
    override fun onProviderDisabled(provider: String) {}

    private fun handleNewLocation(loc: Location, forceUpload: Boolean) {
        val speedKmh = if (loc.hasSpeed()) (loc.speed * 3.6).coerceAtLeast(0.0) else 0.0
        val accuracyM = if (loc.hasAccuracy()) loc.accuracy.toDouble() else 0.0
        val timeFmt = SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(Date())

        LiveLocationState.lastLat = loc.latitude
        LiveLocationState.lastLng = loc.longitude
        LiveLocationState.lastSpeedKmh = speedKmh
        LiveLocationState.lastAccuracyM = accuracyM
        LiveLocationState.lastUpdatedLabel = timeFmt
        LiveLocationState.listener?.invoke()

        val now = System.currentTimeMillis()
        if (forceUpload || now - lastUploadedAtMs >= 18_000L) {
            lastUploadedAtMs = now
            uploadPayload(active = true, lat = loc.latitude, lng = loc.longitude, accuracyM = accuracyM, speedKmh = speedKmh)
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? android.app.NotificationManager
            nm?.notify(NOTIF_ID, buildNotification("En ruta · ${Math.round(speedKmh)} km/h · act. $timeFmt"))
        }
    }

    private fun uploadPayload(active: Boolean, lat: Double?, lng: Double?, accuracyM: Double?, speedKmh: Double?) {
        if (!configStore.isPaired() || lat == null || lng == null) return
        val devId = configStore.enrolledDeviceId.ifBlank { configStore.deviceId }
        val orgId = configStore.organizationId
        val branchId = configStore.branchId
        if (devId.isBlank() || orgId.isBlank() || branchId.isBlank()) return

        uploadExecutor.execute {
            if (!ArtQueueClient.ensureFreshToken(configStore)) return@execute
            val urlBase = configStore.supabaseUrl
            val anonKey = configStore.supabaseKey
            val token = configStore.accessToken

            val bm = getSystemService(Context.BATTERY_SERVICE) as? BatteryManager
            val batteryPct = bm?.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)?.takeIf { it in 0..100 }
            val nowIso = nowIsoUtc()

            val locObj = JSONObject().apply {
                put("active", active)
                put("lat", lat)
                put("lng", lng)
                if (accuracyM != null) put("accuracy_m", Math.round(accuracyM))
                if (speedKmh != null) put("speed_kmh", Math.round(speedKmh))
                if (batteryPct != null) put("battery_pct", batteryPct)
                put("route_label", currentRouteLabel.ifBlank { LiveLocationState.routeLabel })
                put("operator_name", configStore.operatorName.ifBlank { "Móvil Android" })
                put("updated_at", nowIso)
                if (LiveLocationState.lastCheckinNote.isNotBlank()) {
                    put("last_checkin_note", LiveLocationState.lastCheckinNote)
                    put("last_checkin_at", LiveLocationState.lastCheckinAtIso.ifBlank { nowIso })
                }
            }
            val healthObj = JSONObject().put("live_location", locObj)
            val payload = JSONObject().apply {
                put("device_id", devId)
                put("organization_id", orgId)
                put("branch_id", branchId)
                put("hostname", Build.MODEL.orEmpty().ifBlank { "Android" }.take(64))
                put("bridge_version", AppUpdater.getInstalledVersion(applicationContext))
                put("health_summary", healthObj)
            }.toString()

            val req = Request.Builder()
                .url("$urlBase/rest/v1/fleet_device_telemetry?on_conflict=device_id")
                .post(payload.toRequestBody(jsonMediaType))
                .header("apikey", anonKey)
                .header("Authorization", "Bearer $token")
                .header("Prefer", "resolution=merge-duplicates,return=minimal")
                .header("Content-Type", "application/json")
                .build()
            try {
                client.newCall(req).execute().use { /* fire & forget */ }
            } catch (_: Exception) {
            }
        }
    }

    private fun stopAndReportInactive() {
        try {
            locationManager?.removeUpdates(this)
        } catch (_: Exception) {
        }
        LiveLocationState.isRunning = false
        LiveLocationState.listener?.invoke()
        val lat = LiveLocationState.lastLat
        val lng = LiveLocationState.lastLng
        if (lat != null && lng != null) {
            uploadPayload(active = false, lat = lat, lng = lng, accuracyM = LiveLocationState.lastAccuracyM, speedKmh = 0.0)
        }
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun buildNotification(statusText: String) = NotificationCompat.Builder(this, NotificationChannels.CHANNEL_LIVE_LOCATION)
        .setSmallIcon(R.drawable.ic_gps_live)
        .setContentTitle("Visual Corp · Ubicación en vivo")
        .setContentText(if (currentRouteLabel.isNotBlank()) "$currentRouteLabel — $statusText" else statusText)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setContentIntent(
            PendingIntent.getActivity(
                this,
                912,
                Intent(this, MainActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
                },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        )
        .addAction(
            0,
            "Detener",
            PendingIntent.getBroadcast(
                this,
                913,
                Intent(this, NotificationActionReceiver::class.java).apply {
                    action = NotificationActionReceiver.ACTION_STOP_LOCATION
                },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
        )
        .build()

    private fun nowIsoUtc(): String = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
        timeZone = TimeZone.getTimeZone("UTC")
    }.format(Date())

    override fun onDestroy() {
        try {
            locationManager?.removeUpdates(this)
        } catch (_: Exception) {
        }
        LiveLocationState.isRunning = false
        uploadExecutor.shutdown()
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    companion object {
        const val ACTION_START = "com.visualcorp.letopremote.LOC_START"
        const val ACTION_STOP = "com.visualcorp.letopremote.LOC_STOP"
        const val ACTION_CHECKIN = "com.visualcorp.letopremote.LOC_CHECKIN"
        const val EXTRA_ROUTE_LABEL = "route_label"
        const val EXTRA_CHECKIN_NOTE = "checkin_note"
        private const val NOTIF_ID = 4782

        fun hasLocationPermission(context: Context): Boolean {
            return ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED ||
                ContextCompat.checkSelfPermission(context, Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        }
    }
}
