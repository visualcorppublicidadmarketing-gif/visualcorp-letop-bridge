package com.visualcorp.letopremote

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.net.ConnectivityManager
import android.net.Network
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.SystemClock
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.text.Editable
import android.text.InputType
import android.text.TextUtils
import android.text.TextWatcher
import android.util.Base64
import android.view.Gravity
import android.view.HapticFeedbackConstants
import android.view.KeyEvent
import android.view.LayoutInflater
import android.view.View
import android.view.animation.DecelerateInterpolator
import android.widget.EditText
import android.widget.HorizontalScrollView
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.app.AppCompatDelegate
import androidx.browser.customtabs.CustomTabColorSchemeParams
import androidx.browser.customtabs.CustomTabsIntent
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.widget.ImageViewCompat
import androidx.recyclerview.widget.ItemTouchHelper
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import com.google.android.material.button.MaterialButton
import com.google.android.material.snackbar.Snackbar
import com.google.android.material.switchmaterial.SwitchMaterial
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.MessageDigest
import java.security.SecureRandom
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

class MainActivity : AppCompatActivity(), RealtimePresenceClient.Listener {

    private enum class MainTab {
        MANDO,
        VISTA,
        TALLER,
        FLOTA,
        AJUSTES
    }

    private data class LogEntry(
        val time: String,
        val text: String,
        val isError: Boolean
    )

    private data class DoubleTapOption(
        val action: String,
        val targetId: String,
        val targetLabel: String,
        val displayLabel: String
    )

    private lateinit var configStore: ConfigStore
    private lateinit var realtimeClient: RealtimePresenceClient
    private lateinit var voiceAnnouncer: VoiceAnnouncer
    private val mainHandler = Handler(Looper.getMainLooper())
    private val imageDecodeExecutor = Executors.newSingleThreadExecutor()
    private val screenshotDecodeGeneration = AtomicInteger(0)
    private var connectivityManager: ConnectivityManager? = null
    private var networkCallbackRegistered = false
    private var activeNetworkHandle: Long? = null

    // Cabecera
    private lateinit var tvPairBadge: TextView
    private lateinit var tvRealtimeBadge: TextView

    // Contenedores de pestañas
    private lateinit var tabMando: ScrollView
    private lateinit var tabVista: ScrollView
    private lateinit var swipeTaller: SwipeRefreshLayout
    private lateinit var tabTaller: ScrollView
    private lateinit var swipeFlota: SwipeRefreshLayout
    private lateinit var tabFlota: ScrollView
    private lateinit var tabAjustes: ScrollView

    // Barra inferior
    private lateinit var topHeaderBar: LinearLayout
    private lateinit var bottomNavBar: LinearLayout
    private lateinit var navTabMando: LinearLayout
    private lateinit var navTabVista: LinearLayout
    private lateinit var navTabTaller: LinearLayout
    private lateinit var navTabFlota: LinearLayout
    private lateinit var navTabAjustes: LinearLayout
    private lateinit var ivNavMandoIcon: ImageView
    private lateinit var tvNavMandoLabel: TextView
    private lateinit var ivNavVistaIcon: ImageView
    private lateinit var tvNavVistaLabel: TextView
    private lateinit var ivNavTallerIcon: ImageView
    private lateinit var tvNavTallerLabel: TextView
    private lateinit var ivNavFlotaIcon: ImageView
    private lateinit var tvNavFlotaLabel: TextView
    private lateinit var ivNavAjustesIcon: ImageView
    private lateinit var tvNavAjustesLabel: TextView

    // Ubicación en vivo (Mando)
    private lateinit var tvLiveLocationStatus: TextView
    private lateinit var etRouteLabel: EditText
    private lateinit var btnToggleLiveLocation: MaterialButton
    private lateinit var btnGpsCheckin: MaterialButton
    private lateinit var tvLiveLocationCoords: TextView
    private var pendingCheckinAfterPerm = false

    // Pestaña 1: Mando
    private lateinit var cardWatchdogAlert: LinearLayout
    private lateinit var tvWatchdogTitle: TextView
    private lateinit var tvWatchdogBody: TextView
    private lateinit var btnDismissWatchdog: MaterialButton
    private lateinit var cardUnpairedGoogleSignIn: LinearLayout
    private lateinit var btnMandoGoogleSignIn: MaterialButton
    private lateinit var cardActivePrinterSelector: LinearLayout
    private lateinit var tvActivePrinterName: TextView
    private lateinit var tvActivePrinterStateBadge: TextView
    private lateinit var hsvQuickPrinterChips: HorizontalScrollView
    private lateinit var llQuickPrinterChips: LinearLayout
    private lateinit var btnPauseResume: MaterialButton
    private lateinit var btnPlayPrint: MaterialButton
    private lateinit var btnCancelPrint: MaterialButton
    private lateinit var btnPauseAllEmergency: MaterialButton
    private lateinit var cardQuickDeck: LinearLayout
    private lateinit var tvQuickDeckCount: TextView
    private lateinit var llQuickDeckContainer: LinearLayout
    private lateinit var switchVolumeTrigger: SwitchMaterial
    private lateinit var tvStatus: TextView
    private lateinit var tvLatencyBadge: TextView
    private lateinit var tvLastAck: TextView

    // Pestaña 2: Vista y Macros
    private lateinit var tvScreenshotTarget: TextView
    private lateinit var btnCaptureScreenshot: MaterialButton
    private lateinit var progressScreenshot: ProgressBar
    private lateinit var ivPcScreenshot: ImageView
    private lateinit var tvScreenshotPlaceholder: TextView
    private lateinit var tvScreenshotMeta: TextView
    private lateinit var tvMacrosEmpty: TextView
    private lateinit var llMacrosContainer: LinearLayout
    private lateinit var tvSequencesEmpty: TextView
    private lateinit var llSequencesContainer: LinearLayout

    // Pestaña 3: Taller
    private lateinit var tvPrintersCount: TextView
    private lateinit var btnPingPrinters: MaterialButton
    private lateinit var cardAllPrinters: LinearLayout
    private lateinit var tvAllPrintersBadge: TextView
    private lateinit var tvPrintersEmpty: TextView
    private lateinit var llPrintersContainer: LinearLayout
    private lateinit var cardTelemetry: LinearLayout
    private lateinit var tvTelemetryTitle: TextView
    private lateinit var tvTelemetryJob: TextView
    private lateinit var progressTelemetry: ProgressBar
    private lateinit var tvTelemetryEta: TextView
    private lateinit var tvTelemetryMetrics: TextView
    private lateinit var cardMaintenance: LinearLayout
    private lateinit var tvMaintenanceBadge: TextView
    private lateinit var tvMaintenanceDetail: TextView
    private lateinit var tvLogEmpty: TextView
    private lateinit var llLogContainer: LinearLayout

    // Pestaña 3: Cola de Artes e Historial Semanal
    private lateinit var tvArtQueueSummary: TextView
    private lateinit var btnArtRefresh: MaterialButton
    private lateinit var btnArtExportRegistry: MaterialButton
    private lateinit var cardArtNotifications: LinearLayout
    private lateinit var tvArtNotificationsText: TextView
    private lateinit var btnArtMarkNotifsRead: MaterialButton
    private lateinit var btnArtToggleNotifs: MaterialButton
    private var artNotifsCollapsed: Boolean = false

    // Pestaña 4: Flota y Admin
    private lateinit var tvExecSales: TextView
    private lateinit var tvExecCollected: TextView
    private lateinit var tvExecPendingArts: TextView
    private lateinit var tvExecOnlinePcs: TextView
    private lateinit var btnOpenPosWeb: MaterialButton
    private lateinit var btnOpenSuiteAdminWeb: MaterialButton
    private lateinit var tvFlotaSummary: TextView
    private lateinit var btnRefreshFlota: MaterialButton
    private lateinit var tvFlotaEmpty: TextView
    private lateinit var llFlotaContainer: LinearLayout
    private lateinit var btnArtScopePending: MaterialButton
    private lateinit var btnArtScopePrinted: MaterialButton
    private lateinit var btnArtScopeAll: MaterialButton
    private lateinit var btnArtViewCards: MaterialButton
    private lateinit var btnArtViewTable: MaterialButton
    private lateinit var btnArtViewIcons: MaterialButton
    private lateinit var btnArtFilterMaterial: MaterialButton
    private lateinit var btnArtFilterAdvisor: MaterialButton
    private lateinit var btnArtSortMode: MaterialButton
    private lateinit var btnArtGroupMode: MaterialButton
    private lateinit var etArtSearch: EditText
    private lateinit var tvArtQueueEmpty: TextView
    private lateinit var llArtQueueSkeleton: LinearLayout
    private lateinit var rvArtQueue: RecyclerView
    private lateinit var llArtQueueContainer: LinearLayout
    private lateinit var llArtLoadMoreBar: LinearLayout
    private lateinit var btnArtLoadMore: MaterialButton
    private lateinit var btnArtShowAll: MaterialButton
    private lateinit var artQueueAdapter: ArtQueueAdapter
    private var skeletonAnimRunning = false
    private var artVisibleLimit: Int = 60

    private var artItems: List<ArtQueueItem> = emptyList()
    private var artNotifications: List<ArtNotificationItem> = emptyList()
    private val seenArtNotificationIds = HashSet<Long>()
    private var artScopeMode: String = "pending"
    private var artViewMode: String = "cards"
    private var artMaterialFilter: String = ""
    private var artAdvisorFilter: String = ""
    private var artQuickStatusFilter: String = ""
    private var artLastFilteredItems: List<ArtQueueItem> = emptyList()
    private var artSortMode: String = "priority"
    private var artGroupMode: String = "none"
    private val artPollRunnable = object : Runnable {
        override fun run() {
            if (configStore.isPaired()) {
                refreshArtQueueAndNotifications()
                mainHandler.postDelayed(this, 25_000L)
            }
        }
    }

    // Pestaña 4: Ajustes
    private lateinit var etOperatorName: EditText
    private lateinit var btnSaveOperator: MaterialButton
    private lateinit var switchTtsEnabled: SwitchMaterial
    private lateinit var switchBgNotifications: SwitchMaterial
    private lateinit var btnThemeDark: MaterialButton
    private lateinit var btnThemeLight: MaterialButton
    private lateinit var btnThemeSystem: MaterialButton
    private lateinit var btnSingleTapAction: MaterialButton
    private lateinit var btnDoubleTapAction: MaterialButton
    private lateinit var btnTripleTapAction: MaterialButton
    private lateinit var tvVolumeQuickSummary: TextView
    private lateinit var btnOpenVolumeSettings: MaterialButton
    private lateinit var cardVolumeQuick: LinearLayout
    private lateinit var switchVolumeMaster: SwitchMaterial
    private lateinit var tvVolumeDisabledHint: TextView
    private lateinit var llVolumeSettingsBody: LinearLayout
    private var suppressVolumeMasterEvents = false
    private lateinit var btnToggleVolumeTest: MaterialButton
    private lateinit var tvKeycapVolUp: TextView
    private lateinit var tvKeycapVolDown: TextView
    private lateinit var tvVolumeTestReadout: TextView
    private lateinit var btnVolFilterBoth: MaterialButton
    private lateinit var btnVolFilterUp: MaterialButton
    private lateinit var btnVolFilterDown: MaterialButton
    private lateinit var btnTapFast: MaterialButton
    private lateinit var btnTapNormal: MaterialButton
    private lateinit var btnTapComfort: MaterialButton
    private lateinit var btnCooldownFast: MaterialButton
    private lateinit var btnCooldownSafe: MaterialButton
    private lateinit var btnCooldownPocket: MaterialButton
    private lateinit var switchVolumeVibrate: SwitchMaterial
    private lateinit var tvBatteryOptStatus: TextView
    private lateinit var btnOpenBatterySettings: MaterialButton
    private var localTestTapCount = 0
    private var localTestLastMs = 0L
    private val localTestResolveRunnable = Runnable { localTestTapCount = 0 }
    private lateinit var btnGoogleSignIn: MaterialButton
    private lateinit var btnSignOut: MaterialButton
    private lateinit var etSetupPayload: EditText
    private lateinit var btnApplySetup: MaterialButton
    private lateinit var etOrgId: EditText
    private lateinit var etBranchId: EditText
    private lateinit var btnSaveScope: MaterialButton
    private lateinit var etLanHost: EditText
    private lateinit var etLanToken: EditText
    private lateinit var btnDiscoverLan: MaterialButton
    private lateinit var btnSaveLan: MaterialButton
    private lateinit var btnTestLan: MaterialButton
    private lateinit var etWebUrl: EditText
    private lateinit var btnOpenWeb: MaterialButton
    private lateinit var tvAppVersion: TextView
    private lateinit var tvUpdateStatus: TextView
    private lateinit var bannerAppUpdate: LinearLayout
    private lateinit var tvBannerUpdateText: TextView
    private lateinit var btnBannerInstallNow: MaterialButton
    private lateinit var btnBannerDismiss: MaterialButton
    private lateinit var switchAutoUpdate: SwitchMaterial
    private lateinit var btnCheckUpdate: MaterialButton
    private lateinit var btnInstallUpdate: MaterialButton
    private lateinit var progressUpdate: ProgressBar

    private var currentTab: MainTab = MainTab.MANDO
    private var suppressSwitchEvents = false
    private var suppressTtsSwitchEvents = false
    private var availableUpdate: UpdateInfo? = null
    private var pendingInstallUpdate: UpdateInfo? = null
    private var bannerDismissedVersion: String = ""
    private var updateDownloading = false

    private var realtimeState: RealtimeConnectionState = RealtimeConnectionState.DISCONNECTED
    private var livePrinters: List<PrinterNode> = emptyList()
    private var hasReceivedLiveSnapshot = false
    private var activeWatchdogAlert: WatchdogAlert? = null
    private var dismissedAlertId: String = ""
    private var lastScreenshotBitmap: Bitmap? = null
    private val pendingCommandSentAt = LinkedHashMap<String, Long>()
    private var lastCommandSentAtMs: Long = 0L
    private val recentLogs = ArrayDeque<LogEntry>()
    private val timeFormatter = SimpleDateFormat("HH:mm:ss", Locale.getDefault())

    private val networkCallback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) {
            val handle = network.networkHandle
            val previous = activeNetworkHandle
            activeNetworkHandle = handle
            if (!configStore.isPaired() && !configStore.hasPendingEnrollment()) return

            val switchedNetwork = previous != null && previous != handle
            val needsRecovery = realtimeState == RealtimeConnectionState.ERROR ||
                realtimeState == RealtimeConnectionState.DISCONNECTED
            if (switchedNetwork || needsRecovery) {
                val reason = if (switchedNetwork) {
                    "Cambio de red detectado. Reconectando…"
                } else {
                    "Red recuperada. Reconectando…"
                }
                realtimeClient.reconnectImmediately(force = switchedNetwork, reason = reason)
            }
        }

        override fun onLost(network: Network) {
            if (activeNetworkHandle == network.networkHandle) {
                activeNetworkHandle = null
            }
        }
    }

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (!granted) {
            setStatus("Permiso de notificaciones denegado. Los avisos visuales estarán limitados.")
        }
    }

    private val locationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        val granted = results[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            results[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (granted) {
            if (pendingCheckinAfterPerm) {
                pendingCheckinAfterPerm = false
                showGpsCheckinDialog()
            } else {
                startLiveLocationTracking()
            }
        } else {
            pendingCheckinAfterPerm = false
            setStatus("Permiso de ubicación denegado. No se puede compartir ruta en vivo.")
        }
    }

    private val serviceStatusReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (intent?.action != VolumeTriggerService.ACTION_STATUS_UPDATE) {
                return
            }
            val message = intent.getStringExtra(VolumeTriggerService.EXTRA_MESSAGE)
            val running = intent.getBooleanExtra(VolumeTriggerService.EXTRA_RUNNING, VolumeTriggerService.isRunning)

            syncSwitchState(running)
            if (!message.isNullOrBlank()) {
                setStatus(message)
                appendLog(message, isError = message.contains("Error", ignoreCase = true))
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        configStore = ConfigStore(applicationContext)
        applySavedThemeMode(configStore.themeMode)
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        setContentView(R.layout.activity_main)

        ArtQueueClient.initDiskCache(applicationContext)
        voiceAnnouncer = VoiceAnnouncer(applicationContext, configStore)
        realtimeClient = RealtimePresenceClient(configStore, this)
        connectivityManager = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager

        createAlertNotificationChannel()
        NotificationChannels.ensureAll(this)
        if (configStore.bgNotificationsEnabled) {
            ArtBackgroundWorker.schedule(this)
        }
        if (configStore.autoUpdateEnabled) {
            AppUpdateWorker.schedule(this)
        }
        bindViews()
        applyEdgeToEdgeInsets()
        setupArtQueueRecycler()
        setupListeners()
        refreshThemeButtonsUi()
        refreshLiveLocationUi()
        LiveLocationState.listener = { mainHandler.post { if (!isFinishing && !isDestroyed) refreshLiveLocationUi() } }
        selectTab(MainTab.MANDO)

        // Mostrar impresoras cacheadas mientras conecta el WebSocket
        livePrinters = configStore.loadCachedPrinters()
        refreshConfigUi()
        renderAllPrinterViews()
        syncSwitchState(VolumeTriggerService.isRunning)
        requestNotificationsPermissionIfNeeded()

        tvAppVersion.text = getString(R.string.app_version_label, AppUpdater.getInstalledVersion(this))
        showCachedReadyUpdateIfAny()
        handleIncomingIntent(intent)
        checkForUpdates(silent = true)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingIntent(intent)
    }

    override fun onStart() {
        super.onStart()
        val filter = IntentFilter(VolumeTriggerService.ACTION_STATUS_UPDATE)
        ContextCompat.registerReceiver(
            this,
            serviceStatusReceiver,
            filter,
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
        syncSwitchState(VolumeTriggerService.isRunning)
        registerNetworkCallback()
        if (configStore.isPaired() || configStore.hasPendingEnrollment()) {
            realtimeClient.connect()
        }
        mainHandler.removeCallbacks(artPollRunnable)
        if (configStore.isPaired()) {
            mainHandler.post(artPollRunnable)
        }
        refreshBatteryOptStatus()
        VolumeTriggerService.onTestEvent = { direction, tapCount, source, resolved ->
            mainHandler.post {
                if (!isFinishing && !isDestroyed) {
                    renderVolumeTestFeedback(direction, tapCount, source, resolved)
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        val pending = pendingInstallUpdate
        if (pending != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && packageManager.canRequestPackageInstalls()) {
            pendingInstallUpdate = null
            installAvailableUpdate(pending)
        }
    }

    override fun onPause() {
        if (VolumeTriggerService.testModeEnabled) {
            VolumeTriggerService.testModeEnabled = false
            refreshVolumeTestButtonUi()
        }
        super.onPause()
    }

    override fun onStop() {
        mainHandler.removeCallbacks(artPollRunnable)
        unregisterNetworkCallback()
        try {
            unregisterReceiver(serviceStatusReceiver)
        } catch (_: IllegalArgumentException) {
        }
        realtimeClient.disconnect()
        super.onStop()
    }

    override fun onDestroy() {
        VolumeTriggerService.testModeEnabled = false
        VolumeTriggerService.onTestEvent = null
        LiveLocationState.listener = null
        unregisterNetworkCallback()
        mainHandler.removeCallbacksAndMessages(null)
        screenshotDecodeGeneration.incrementAndGet()
        imageDecodeExecutor.shutdownNow()
        if (::ivPcScreenshot.isInitialized) {
            ivPcScreenshot.setImageDrawable(null)
        }
        lastScreenshotBitmap = null
        realtimeClient.disconnect()
        realtimeClient.shutdown()
        voiceAnnouncer.shutdown()
        super.onDestroy()
    }

    private fun registerNetworkCallback() {
        if (networkCallbackRegistered) return
        val cm = connectivityManager ?: return
        try {
            activeNetworkHandle = cm.activeNetwork?.networkHandle
            cm.registerDefaultNetworkCallback(networkCallback)
            networkCallbackRegistered = true
        } catch (_: Exception) {
            networkCallbackRegistered = false
        }
    }

    private fun unregisterNetworkCallback() {
        if (!networkCallbackRegistered) return
        val cm = connectivityManager ?: return
        try {
            cm.unregisterNetworkCallback(networkCallback)
        } catch (_: Exception) {
        } finally {
            networkCallbackRegistered = false
            activeNetworkHandle = null
        }
    }

    private fun bindViews() {
        tvPairBadge = findViewById(R.id.tvPairBadge)
        tvRealtimeBadge = findViewById(R.id.tvRealtimeBadge)

        tabMando = findViewById(R.id.tabMando)
        tabVista = findViewById(R.id.tabVista)
        swipeTaller = findViewById(R.id.swipeTaller)
        tabTaller = findViewById(R.id.tabTaller)
        swipeFlota = findViewById(R.id.swipeFlota)
        tabFlota = findViewById(R.id.tabFlota)
        tabAjustes = findViewById(R.id.tabAjustes)

        navTabMando = findViewById(R.id.navTabMando)
        navTabVista = findViewById(R.id.navTabVista)
        navTabTaller = findViewById(R.id.navTabTaller)
        navTabFlota = findViewById(R.id.navTabFlota)
        navTabAjustes = findViewById(R.id.navTabAjustes)
        topHeaderBar = findViewById(R.id.topHeaderBar)
        bottomNavBar = findViewById(R.id.bottomNavBar)
        ivNavMandoIcon = findViewById(R.id.ivNavMandoIcon)
        tvNavMandoLabel = findViewById(R.id.tvNavMandoLabel)
        ivNavVistaIcon = findViewById(R.id.ivNavVistaIcon)
        tvNavVistaLabel = findViewById(R.id.tvNavVistaLabel)
        ivNavTallerIcon = findViewById(R.id.ivNavTallerIcon)
        tvNavTallerLabel = findViewById(R.id.tvNavTallerLabel)
        ivNavFlotaIcon = findViewById(R.id.ivNavFlotaIcon)
        tvNavFlotaLabel = findViewById(R.id.tvNavFlotaLabel)
        ivNavAjustesIcon = findViewById(R.id.ivNavAjustesIcon)
        tvNavAjustesLabel = findViewById(R.id.tvNavAjustesLabel)

        tvLiveLocationStatus = findViewById(R.id.tvLiveLocationStatus)
        etRouteLabel = findViewById(R.id.etRouteLabel)
        btnToggleLiveLocation = findViewById(R.id.btnToggleLiveLocation)
        btnGpsCheckin = findViewById(R.id.btnGpsCheckin)
        tvLiveLocationCoords = findViewById(R.id.tvLiveLocationCoords)
        etRouteLabel.setText(configStore.liveRouteLabel)

        cardWatchdogAlert = findViewById(R.id.cardWatchdogAlert)
        tvWatchdogTitle = findViewById(R.id.tvWatchdogTitle)
        tvWatchdogBody = findViewById(R.id.tvWatchdogBody)
        btnDismissWatchdog = findViewById(R.id.btnDismissWatchdog)
        cardUnpairedGoogleSignIn = findViewById(R.id.cardUnpairedGoogleSignIn)
        btnMandoGoogleSignIn = findViewById(R.id.btnMandoGoogleSignIn)
        cardActivePrinterSelector = findViewById(R.id.cardActivePrinterSelector)
        tvActivePrinterName = findViewById(R.id.tvActivePrinterName)
        tvActivePrinterStateBadge = findViewById(R.id.tvActivePrinterStateBadge)
        hsvQuickPrinterChips = findViewById(R.id.hsvQuickPrinterChips)
        llQuickPrinterChips = findViewById(R.id.llQuickPrinterChips)
        btnPauseResume = findViewById(R.id.btnPauseResume)
        btnPlayPrint = findViewById(R.id.btnPlayPrint)
        btnCancelPrint = findViewById(R.id.btnCancelPrint)
        btnPauseAllEmergency = findViewById(R.id.btnPauseAllEmergency)
        cardQuickDeck = findViewById(R.id.cardQuickDeck)
        tvQuickDeckCount = findViewById(R.id.tvQuickDeckCount)
        llQuickDeckContainer = findViewById(R.id.llQuickDeckContainer)
        switchVolumeTrigger = findViewById(R.id.switchVolumeTrigger)
        tvStatus = findViewById(R.id.tvStatus)
        tvLatencyBadge = findViewById(R.id.tvLatencyBadge)
        tvLastAck = findViewById(R.id.tvLastAck)

        tvScreenshotTarget = findViewById(R.id.tvScreenshotTarget)
        btnCaptureScreenshot = findViewById(R.id.btnCaptureScreenshot)
        progressScreenshot = findViewById(R.id.progressScreenshot)
        ivPcScreenshot = findViewById(R.id.ivPcScreenshot)
        tvScreenshotPlaceholder = findViewById(R.id.tvScreenshotPlaceholder)
        tvScreenshotMeta = findViewById(R.id.tvScreenshotMeta)
        tvMacrosEmpty = findViewById(R.id.tvMacrosEmpty)
        llMacrosContainer = findViewById(R.id.llMacrosContainer)
        tvSequencesEmpty = findViewById(R.id.tvSequencesEmpty)
        llSequencesContainer = findViewById(R.id.llSequencesContainer)

        tvPrintersCount = findViewById(R.id.tvPrintersCount)
        btnPingPrinters = findViewById(R.id.btnPingPrinters)
        cardAllPrinters = findViewById(R.id.cardAllPrinters)
        tvAllPrintersBadge = findViewById(R.id.tvAllPrintersBadge)
        tvPrintersEmpty = findViewById(R.id.tvPrintersEmpty)
        llPrintersContainer = findViewById(R.id.llPrintersContainer)
        cardTelemetry = findViewById(R.id.cardTelemetry)
        tvTelemetryTitle = findViewById(R.id.tvTelemetryTitle)
        tvTelemetryJob = findViewById(R.id.tvTelemetryJob)
        progressTelemetry = findViewById(R.id.progressTelemetry)
        tvTelemetryEta = findViewById(R.id.tvTelemetryEta)
        tvTelemetryMetrics = findViewById(R.id.tvTelemetryMetrics)
        cardMaintenance = findViewById(R.id.cardMaintenance)
        tvMaintenanceBadge = findViewById(R.id.tvMaintenanceBadge)
        tvMaintenanceDetail = findViewById(R.id.tvMaintenanceDetail)
        tvLogEmpty = findViewById(R.id.tvLogEmpty)
        llLogContainer = findViewById(R.id.llLogContainer)

        tvArtQueueSummary = findViewById(R.id.tvArtQueueSummary)
        btnArtRefresh = findViewById(R.id.btnArtRefresh)
        btnArtExportRegistry = findViewById(R.id.btnArtExportRegistry)
        cardArtNotifications = findViewById(R.id.cardArtNotifications)
        tvArtNotificationsText = findViewById(R.id.tvArtNotificationsText)
        btnArtMarkNotifsRead = findViewById(R.id.btnArtMarkNotifsRead)
        btnArtToggleNotifs = findViewById(R.id.btnArtToggleNotifs)

        tvExecSales = findViewById(R.id.tvExecSales)
        tvExecCollected = findViewById(R.id.tvExecCollected)
        tvExecPendingArts = findViewById(R.id.tvExecPendingArts)
        tvExecOnlinePcs = findViewById(R.id.tvExecOnlinePcs)
        btnOpenPosWeb = findViewById(R.id.btnOpenPosWeb)
        btnOpenSuiteAdminWeb = findViewById(R.id.btnOpenSuiteAdminWeb)
        tvFlotaSummary = findViewById(R.id.tvFlotaSummary)
        btnRefreshFlota = findViewById(R.id.btnRefreshFlota)
        tvFlotaEmpty = findViewById(R.id.tvFlotaEmpty)
        llFlotaContainer = findViewById(R.id.llFlotaContainer)
        btnArtScopePending = findViewById(R.id.btnArtScopePending)
        btnArtScopePrinted = findViewById(R.id.btnArtScopePrinted)
        btnArtScopeAll = findViewById(R.id.btnArtScopeAll)
        btnArtViewCards = findViewById(R.id.btnArtViewCards)
        btnArtViewTable = findViewById(R.id.btnArtViewTable)
        btnArtViewIcons = findViewById(R.id.btnArtViewIcons)
        btnArtFilterMaterial = findViewById(R.id.btnArtFilterMaterial)
        btnArtFilterAdvisor = findViewById(R.id.btnArtFilterAdvisor)
        btnArtSortMode = findViewById(R.id.btnArtSortMode)
        btnArtGroupMode = findViewById(R.id.btnArtGroupMode)
        etArtSearch = findViewById(R.id.etArtSearch)
        tvArtQueueEmpty = findViewById(R.id.tvArtQueueEmpty)
        llArtQueueSkeleton = findViewById(R.id.llArtQueueSkeleton)
        rvArtQueue = findViewById(R.id.rvArtQueue)
        llArtQueueContainer = findViewById(R.id.llArtQueueContainer)
        llArtLoadMoreBar = findViewById(R.id.llArtLoadMoreBar)
        btnArtLoadMore = findViewById(R.id.btnArtLoadMore)
        btnArtShowAll = findViewById(R.id.btnArtShowAll)

        etOperatorName = findViewById(R.id.etOperatorName)
        btnSaveOperator = findViewById(R.id.btnSaveOperator)
        switchTtsEnabled = findViewById(R.id.switchTtsEnabled)
        switchBgNotifications = findViewById(R.id.switchBgNotifications)
        btnThemeDark = findViewById(R.id.btnThemeDark)
        btnThemeLight = findViewById(R.id.btnThemeLight)
        btnThemeSystem = findViewById(R.id.btnThemeSystem)
        switchBgNotifications.isChecked = configStore.bgNotificationsEnabled
        btnSingleTapAction = findViewById(R.id.btnSingleTapAction)
        btnDoubleTapAction = findViewById(R.id.btnDoubleTapAction)
        btnTripleTapAction = findViewById(R.id.btnTripleTapAction)
        tvVolumeQuickSummary = findViewById(R.id.tvVolumeQuickSummary)
        btnOpenVolumeSettings = findViewById(R.id.btnOpenVolumeSettings)
        cardVolumeQuick = findViewById(R.id.cardVolumeQuick)
        switchVolumeMaster = findViewById(R.id.switchVolumeMaster)
        tvVolumeDisabledHint = findViewById(R.id.tvVolumeDisabledHint)
        llVolumeSettingsBody = findViewById(R.id.llVolumeSettingsBody)
        btnToggleVolumeTest = findViewById(R.id.btnToggleVolumeTest)
        tvKeycapVolUp = findViewById(R.id.tvKeycapVolUp)
        tvKeycapVolDown = findViewById(R.id.tvKeycapVolDown)
        tvVolumeTestReadout = findViewById(R.id.tvVolumeTestReadout)
        btnVolFilterBoth = findViewById(R.id.btnVolFilterBoth)
        btnVolFilterUp = findViewById(R.id.btnVolFilterUp)
        btnVolFilterDown = findViewById(R.id.btnVolFilterDown)
        btnTapFast = findViewById(R.id.btnTapFast)
        btnTapNormal = findViewById(R.id.btnTapNormal)
        btnTapComfort = findViewById(R.id.btnTapComfort)
        btnCooldownFast = findViewById(R.id.btnCooldownFast)
        btnCooldownSafe = findViewById(R.id.btnCooldownSafe)
        btnCooldownPocket = findViewById(R.id.btnCooldownPocket)
        switchVolumeVibrate = findViewById(R.id.switchVolumeVibrate)
        tvBatteryOptStatus = findViewById(R.id.tvBatteryOptStatus)
        btnOpenBatterySettings = findViewById(R.id.btnOpenBatterySettings)
        switchVolumeVibrate.isChecked = configStore.volumeVibrateEnabled
        applyVolumeModuleEnabledUi(configStore.volumeModuleEnabled, notifyUser = false)
        refreshVolumeCustomizationUi()
        refreshBatteryOptStatus()
        btnGoogleSignIn = findViewById(R.id.btnGoogleSignIn)
        btnSignOut = findViewById(R.id.btnSignOut)
        etSetupPayload = findViewById(R.id.etSetupPayload)
        btnApplySetup = findViewById(R.id.btnApplySetup)
        etOrgId = findViewById(R.id.etOrgId)
        etBranchId = findViewById(R.id.etBranchId)
        btnSaveScope = findViewById(R.id.btnSaveScope)
        etLanHost = findViewById(R.id.etLanHost)
        etLanToken = findViewById(R.id.etLanToken)
        btnDiscoverLan = findViewById(R.id.btnDiscoverLan)
        btnSaveLan = findViewById(R.id.btnSaveLan)
        btnTestLan = findViewById(R.id.btnTestLan)
        etWebUrl = findViewById(R.id.etWebUrl)
        btnOpenWeb = findViewById(R.id.btnOpenWeb)
        tvAppVersion = findViewById(R.id.tvAppVersion)
        tvUpdateStatus = findViewById(R.id.tvUpdateStatus)
        bannerAppUpdate = findViewById(R.id.bannerAppUpdate)
        tvBannerUpdateText = findViewById(R.id.tvBannerUpdateText)
        btnBannerInstallNow = findViewById(R.id.btnBannerInstallNow)
        btnBannerDismiss = findViewById(R.id.btnBannerDismiss)
        switchAutoUpdate = findViewById(R.id.switchAutoUpdate)
        switchAutoUpdate.isChecked = configStore.autoUpdateEnabled
        btnCheckUpdate = findViewById(R.id.btnCheckUpdate)
        btnInstallUpdate = findViewById(R.id.btnInstallUpdate)
        progressUpdate = findViewById(R.id.progressUpdate)
    }

    private fun setupListeners() {
        // Navegación inferior
        navTabMando.setOnClickListener { selectTab(MainTab.MANDO) }
        navTabVista.setOnClickListener { selectTab(MainTab.VISTA) }
        navTabTaller.setOnClickListener { selectTab(MainTab.TALLER) }
        navTabFlota.setOnClickListener { selectTab(MainTab.FLOTA) }
        navTabAjustes.setOnClickListener { selectTab(MainTab.AJUSTES) }

        // Ubicación en vivo (Mando)
        btnToggleLiveLocation.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
            if (LiveLocationService.hasLocationPermission(this)) {
                if (LiveLocationState.isRunning) {
                    stopLiveLocationTracking()
                } else {
                    startLiveLocationTracking()
                }
            } else {
                pendingCheckinAfterPerm = false
                locationPermissionLauncher.launch(
                    arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
                )
            }
        }
        btnGpsCheckin.setOnClickListener {
            it.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
            if (LiveLocationService.hasLocationPermission(this)) {
                showGpsCheckinDialog()
            } else {
                pendingCheckinAfterPerm = true
                locationPermissionLauncher.launch(
                    arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
                )
            }
        }

        // Alertas en segundo plano y tema (Ajustes)
        switchBgNotifications.setOnCheckedChangeListener { _, isChecked ->
            configStore.bgNotificationsEnabled = isChecked
            if (isChecked) {
                ArtBackgroundWorker.schedule(this)
                Snackbar.make(bottomNavBar, "Alertas en segundo plano activadas.", Snackbar.LENGTH_SHORT).show()
            } else {
                ArtBackgroundWorker.cancel(this)
                Snackbar.make(bottomNavBar, "Alertas en segundo plano pausadas.", Snackbar.LENGTH_SHORT).show()
            }
        }
        btnThemeDark.setOnClickListener { switchAppTheme("dark") }
        btnThemeLight.setOnClickListener { switchAppTheme("light") }
        btnThemeSystem.setOnClickListener { switchAppTheme("system") }

        // Pestaña 1: Mando
        cardActivePrinterSelector.setOnClickListener { showQuickPrinterPickerDialog() }

        btnDismissWatchdog.setOnClickListener {
            dismissedAlertId = activeWatchdogAlert?.id.orEmpty()
            activeWatchdogAlert = null
            renderWatchdogBanner()
        }

        btnPauseResume.setOnClickListener {
            triggerManualCommand("pause_resume", "Pausar / Continuar")
        }

        btnPlayPrint.setOnClickListener {
            triggerManualCommand("play", "Play / Imprimir")
        }

        btnCancelPrint.setOnClickListener {
            confirmAndCancelPrint()
        }

        btnPauseAllEmergency.setOnClickListener {
            confirmAndPauseAll()
        }

        switchVolumeTrigger.setOnCheckedChangeListener { _, isChecked ->
            if (suppressSwitchEvents) return@setOnCheckedChangeListener

            if (isChecked) {
                if (!configStore.isPaired()) {
                    syncSwitchState(false)
                    setStatus("Primero aplica tu clave rápida en Ajustes antes de activar el botón de volumen.")
                    return@setOnCheckedChangeListener
                }
                if (configStore.selectedPrinterId.isBlank()) {
                    syncSwitchState(false)
                    setStatus("Selecciona una impresora específica antes de activar el botón de volumen.")
                    showQuickPrinterPickerDialog()
                    return@setOnCheckedChangeListener
                }
                requestNotificationsPermissionIfNeeded()
                val serviceIntent = Intent(this, VolumeTriggerService::class.java)
                ContextCompat.startForegroundService(this, serviceIntent)
                setStatus("Activando control de volumen para \"${configStore.selectedPrinterName}\"…")
            } else {
                stopService(Intent(this, VolumeTriggerService::class.java))
                setStatus("Desactivando servicio de botón de volumen…")
            }
        }

        // Pestaña 2: Vista y Macros
        btnCaptureScreenshot.setOnClickListener {
            requestPcScreenshot()
        }

        ivPcScreenshot.setOnClickListener {
            showScreenshotFullDialog()
        }

        // Pestaña 3: Taller & Cola de Artes
        swipeTaller.setOnRefreshListener {
            if (configStore.isPaired()) {
                refreshArtQueueAndNotifications()
                livePrinters.filter { it.online }.forEach { printer ->
                    triggerManualCommand("ping", "Actualizar estado", targetIdOverride = printer.printerId)
                }
            } else {
                swipeTaller.isRefreshing = false
            }
        }
        btnArtRefresh.setOnClickListener {
            refreshArtQueueAndNotifications()
        }
        btnArtExportRegistry.setOnClickListener {
            showExportArtRegistryDialog()
        }
        btnArtToggleNotifs.setOnClickListener {
            artNotifsCollapsed = !artNotifsCollapsed
            renderArtNotificationsUi()
        }
        btnArtMarkNotifsRead.setOnClickListener {
            val unreadIds = artNotifications.filter { it.readAt.isBlank() }.map { it.id }
            if (unreadIds.isNotEmpty()) {
                ArtQueueClient.markNotificationsRead(configStore, unreadIds) {
                    refreshArtQueueAndNotifications()
                }
            }
        }

        // Pestaña 4: Flota y Admin
        swipeFlota.setOnRefreshListener {
            refreshFlotaTab()
        }
        btnRefreshFlota.setOnClickListener {
            refreshFlotaTab()
        }
        btnOpenPosWeb.setOnClickListener {
            openSuiteRoute("/operaciones/pos")
        }
        btnOpenSuiteAdminWeb.setOnClickListener {
            openSuiteRoute("/operaciones/herramientas/control-impresora")
        }

        btnSignOut.setOnClickListener {
            confirmAndSignOut()
        }
        btnArtScopePending.setOnClickListener { artScopeMode = "pending"; artVisibleLimit = 60; renderArtQueueUi() }
        btnArtScopePrinted.setOnClickListener { artScopeMode = "printed"; artVisibleLimit = 60; renderArtQueueUi() }
        btnArtScopeAll.setOnClickListener { artScopeMode = "all"; artVisibleLimit = 60; renderArtQueueUi() }
        btnArtLoadMore.setOnClickListener { artVisibleLimit += 60; renderArtQueueUi() }
        btnArtShowAll.setOnClickListener { artVisibleLimit = Int.MAX_VALUE; renderArtQueueUi() }
        btnArtViewCards.setOnClickListener { artViewMode = "cards"; renderArtQueueUi() }
        btnArtViewTable.setOnClickListener { artViewMode = "table"; renderArtQueueUi() }
        btnArtViewIcons.setOnClickListener { artViewMode = "icons"; renderArtQueueUi() }
        etArtSearch.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
            override fun afterTextChanged(s: Editable?) { renderArtQueueUi() }
        })
        btnArtFilterMaterial.setOnClickListener {
            val mats = artItems.map { it.materialCode }.filter { it.isNotBlank() }.distinct().sorted()
            val labels = listOf("Todos") + mats.map { code ->
                val sample = artItems.firstOrNull { it.materialCode == code }?.materialLabel.orEmpty()
                if (sample.isNotBlank()) "${code.uppercase()} · $sample" else code.uppercase()
            }
            val values = listOf("") + mats
            AlertDialog.Builder(this)
                .setTitle("Filtrar por material")
                .setItems(labels.toTypedArray()) { _, which ->
                    artMaterialFilter = values[which]
                    btnArtFilterMaterial.text = if (artMaterialFilter.isBlank()) "Mat: Todos" else "Mat: ${artMaterialFilter.uppercase()}"
                    renderArtQueueUi()
                }.show()
        }
        btnArtFilterAdvisor.setOnClickListener {
            val advs = artItems.map { it.advisorName }.filter { it.isNotBlank() }.distinct().sorted()
            val labels = listOf("Todos") + advs
            val values = listOf("") + advs
            AlertDialog.Builder(this)
                .setTitle("Filtrar por asesor")
                .setItems(labels.toTypedArray()) { _, which ->
                    artAdvisorFilter = values[which]
                    btnArtFilterAdvisor.text = if (artAdvisorFilter.isBlank()) "Asesor: Todos" else "Asesor: $artAdvisorFilter"
                    renderArtQueueUi()
                }.show()
        }
        btnArtSortMode.setOnClickListener {
            val opts = listOf(
                "priority" to "Urgentes, SLA y espera",
                "oldest" to "Más tiempo esperando",
                "newest" to "Más reciente",
                "sqm_desc" to "Mayor área (m²)",
                "material" to "Material (A-Z)",
                "advisor" to "Asesor (A-Z)",
                "filter_sla" to "Filtrar: Riesgo SLA / Atrasado",
                "filter_approved" to "Filtrar: Solo Aprobados",
                "filter_rejected" to "Filtrar: Solo Devueltos",
                "filter_clear" to "Quitar filtro rápido"
            )
            AlertDialog.Builder(this)
                .setTitle("Ordenar / Filtrar cola")
                .setItems(opts.map { it.second }.toTypedArray()) { _, which ->
                    val key = opts[which].first
                    when (key) {
                        "filter_sla" -> artQuickStatusFilter = "sla"
                        "filter_approved" -> artQuickStatusFilter = "approved"
                        "filter_rejected" -> artQuickStatusFilter = "rejected"
                        "filter_clear" -> artQuickStatusFilter = ""
                        else -> {
                            artSortMode = key
                            btnArtSortMode.text = "Orden: ${opts[which].second.take(12)}"
                        }
                    }
                    renderArtQueueUi()
                }.show()
        }
        btnArtGroupMode.setOnClickListener {
            val opts = listOf(
                "none" to "Sin agrupar",
                "material" to "Por Material",
                "advisor" to "Por Asesor",
                "urgency" to "Por Urgencia",
                "date" to "Por Día"
            )
            AlertDialog.Builder(this)
                .setTitle("Agrupar artes")
                .setItems(opts.map { it.second }.toTypedArray()) { _, which ->
                    artGroupMode = opts[which].first
                    btnArtGroupMode.text = if (artGroupMode == "none") "Agrupar: No" else opts[which].second
                    renderArtQueueUi()
                }.show()
        }

        btnPingPrinters.setOnClickListener {
            if (!configStore.isPaired()) {
                setStatus("Primero aplica tu clave rápida en Ajustes para descubrir impresoras.")
                return@setOnClickListener
            }
            if (realtimeState != RealtimeConnectionState.CONNECTED) {
                realtimeClient.connect()
            }
            val targets = livePrinters.filter { it.online }
            if (targets.isEmpty()) {
                setStatus("No hay puentes en línea para actualizar.")
            } else {
                targets.forEach { printer ->
                    triggerManualCommand("ping", "Actualizar estado", targetIdOverride = printer.printerId)
                }
            }
        }

        // Pestaña 4: Ajustes
        btnSaveOperator.setOnClickListener {
            val name = etOperatorName.text.toString().trim()
            configStore.operatorName = name
            val msg = if (name.isNotEmpty()) {
                "Operador guardado: $name"
            } else {
                "Nombre de operador limpiado."
            }
            setStatus(msg)
            appendLog(msg, isError = false)
        }

        switchTtsEnabled.setOnCheckedChangeListener { _, isChecked ->
            if (suppressTtsSwitchEvents) return@setOnCheckedChangeListener
            configStore.ttsEnabled = isChecked
            if (isChecked) {
                voiceAnnouncer.speakPreview("Confirmación por voz activada")
                setStatus("Confirmación por voz (TTS) activada.")
            } else {
                setStatus("Confirmación por voz (TTS) desactivada.")
            }
        }

        btnSingleTapAction.setOnClickListener { showVolumeGesturePickerDialog(1) }
        btnDoubleTapAction.setOnClickListener { showVolumeGesturePickerDialog(2) }
        btnTripleTapAction.setOnClickListener { showVolumeGesturePickerDialog(3) }

        btnOpenVolumeSettings.setOnClickListener {
            selectTab(MainTab.AJUSTES)
        }
        switchVolumeMaster.setOnCheckedChangeListener { _, isChecked ->
            if (suppressVolumeMasterEvents) return@setOnCheckedChangeListener
            configStore.volumeModuleEnabled = isChecked
            applyVolumeModuleEnabledUi(isChecked, notifyUser = true)
        }
        btnToggleVolumeTest.setOnClickListener {
            val next = !VolumeTriggerService.testModeEnabled
            VolumeTriggerService.testModeEnabled = next
            localTestTapCount = 0
            refreshVolumeTestButtonUi()
            tvVolumeTestReadout.text = if (next) {
                "Activo: pulsa VOL + o VOL - ahora"
            } else {
                "Toca Probar y pulsa volumen"
            }
        }
        btnVolFilterBoth.setOnClickListener {
            configStore.volumeButtonFilter = "both"
            refreshVolumeCustomizationUi()
        }
        btnVolFilterUp.setOnClickListener {
            configStore.volumeButtonFilter = "up"
            refreshVolumeCustomizationUi()
        }
        btnVolFilterDown.setOnClickListener {
            configStore.volumeButtonFilter = "down"
            refreshVolumeCustomizationUi()
        }
        btnTapFast.setOnClickListener {
            configStore.volumeTapWindowMs = 320L
            refreshVolumeCustomizationUi()
        }
        btnTapNormal.setOnClickListener {
            configStore.volumeTapWindowMs = 420L
            refreshVolumeCustomizationUi()
        }
        btnTapComfort.setOnClickListener {
            configStore.volumeTapWindowMs = 600L
            refreshVolumeCustomizationUi()
        }
        btnCooldownFast.setOnClickListener {
            configStore.volumeCooldownMs = 550L
            refreshVolumeCustomizationUi()
        }
        btnCooldownSafe.setOnClickListener {
            configStore.volumeCooldownMs = 1200L
            refreshVolumeCustomizationUi()
        }
        btnCooldownPocket.setOnClickListener {
            configStore.volumeCooldownMs = 2000L
            refreshVolumeCustomizationUi()
        }
        switchVolumeVibrate.setOnCheckedChangeListener { _, isChecked ->
            configStore.volumeVibrateEnabled = isChecked
        }
        btnOpenBatterySettings.setOnClickListener {
            openBatteryOptimizationSettings()
        }
        switchAutoUpdate.setOnCheckedChangeListener { _, isChecked ->
            configStore.autoUpdateEnabled = isChecked
            if (isChecked) {
                AppUpdateWorker.schedule(this)
                Snackbar.make(bottomNavBar, "Auto-descarga de actualizaciones activada.", Snackbar.LENGTH_SHORT).show()
                checkForUpdates(silent = true)
            } else {
                AppUpdateWorker.cancel(this)
                Snackbar.make(bottomNavBar, "Auto-descarga pausada.", Snackbar.LENGTH_SHORT).show()
            }
        }
        btnBannerInstallNow.setOnClickListener {
            val ready = availableUpdate
            if (ready != null) {
                installAvailableUpdate(ready)
            } else {
                AppUpdater.getLatestReadyDownloadedApk(this)?.let { (ver, _) ->
                    installAvailableUpdate(UpdateInfo(ver, "", ""))
                }
            }
        }
        btnBannerDismiss.setOnClickListener {
            bannerDismissedVersion = availableUpdate?.latestVersion.orEmpty()
            bannerAppUpdate.visibility = View.GONE
        }

        btnGoogleSignIn.setOnClickListener { startGoogleSignIn() }
        btnMandoGoogleSignIn.setOnClickListener { startGoogleSignIn() }

        btnApplySetup.setOnClickListener {
            val rawPayload = etSetupPayload.text.toString().trim()
            if (rawPayload.startsWith("vc-lan://", ignoreCase = true)) {
                if (configStore.importLanQrUri(rawPayload)) {
                    etSetupPayload.setText("")
                    etLanHost.setText(configStore.lanHost)
                    etLanToken.setText(configStore.lanToken)
                    renderAllPrinterViews()
                    setStatus("Configuración LAN importada (${configStore.lanHost}).")
                    appendLog("Configuración LAN importada desde enlace vc-lan://.", isError = false)
                } else {
                    setStatus("Enlace vc-lan:// inválido. Verifica IP, puerto y token.")
                }
                return@setOnClickListener
            }
            val imported = configStore.importSetupPayload(rawPayload)
            if (imported) {
                etSetupPayload.setText("")
                hasReceivedLiveSnapshot = false
                refreshConfigUi()
                realtimeClient.connect()
                ImpresorasWidgetProvider.refreshAllWidgets(this)
                setStatus("Clave válida. Solicitando autorización del teléfono…")
                appendLog("Solicitud de autorización del teléfono enviada.", isError = false)
            } else {
                setStatus("Clave inválida. Verifica que comience por vc-impresoras://setup?d=... o vc-letop://setup?d=...")
            }
        }

        btnSaveScope.setOnClickListener {
            val orgId = etOrgId.text.toString().trim()
            val brId = etBranchId.text.toString().trim()
            val uuidRegex = Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
            if (!uuidRegex.matches(orgId) || !uuidRegex.matches(brId)) {
                setStatus("Ingresa UUIDs válidos para organización y sucursal.")
                return@setOnClickListener
            }
            configStore.organizationId = orgId
            configStore.branchId = brId
            hasReceivedLiveSnapshot = false
            refreshConfigUi()
            realtimeClient.connect()
            setStatus("Sucursal actualizada; reconectando canal...")
            appendLog("Sucursal actualizada manualmente.", isError = false)
        }

        btnDiscoverLan.setOnClickListener {
            discoverLanBridges()
        }

        btnOpenWeb.setOnClickListener {
            openWebController()
        }

        btnSaveLan.setOnClickListener {
            val host = etLanHost.text.toString().trim()
            val token = etLanToken.text.toString().trim()
            configStore.lanHost = host
            configStore.lanToken = token
            etLanHost.setText(configStore.lanHost)
            renderAllPrinterViews()
            val msg = if (configStore.hasLanConfig()) {
                "Respaldo LAN guardado (${configStore.lanHost})."
            } else {
                "Configuración LAN limpiada o incompleta."
            }
            setStatus(msg)
            appendLog(msg, isError = false)
        }

        btnTestLan.setOnClickListener {
            val host = etLanHost.text.toString().trim().ifBlank { configStore.lanHost }
            val token = etLanToken.text.toString().trim().ifBlank { configStore.lanToken }
            if (host.isBlank()) {
                setStatus("Ingresa IP:Puerto LAN antes de probar.")
                return@setOnClickListener
            }
            btnTestLan.isEnabled = false
            setStatus("Probando conexión LAN con $host…")
            SupabaseBroadcaster.testLanHealth(host, token) { ok, _, detail ->
                if (isFinishing || isDestroyed) return@testLanHealth
                btnTestLan.isEnabled = true
                setStatus(detail)
                appendLog(detail, isError = !ok)
            }
        }

        btnCheckUpdate.setOnClickListener {
            checkForUpdates(silent = false)
        }

        btnInstallUpdate.setOnClickListener {
            showUpdateConfirmDialog()
        }
    }

    private fun applySavedThemeMode(mode: String) {
        val target = when (mode) {
            "light" -> AppCompatDelegate.MODE_NIGHT_NO
            "system" -> AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM
            else -> AppCompatDelegate.MODE_NIGHT_YES
        }
        if (AppCompatDelegate.getDefaultNightMode() != target) {
            AppCompatDelegate.setDefaultNightMode(target)
        }
    }

    private fun switchAppTheme(mode: String) {
        if (configStore.themeMode == mode) return
        configStore.themeMode = mode
        refreshThemeButtonsUi()
        applySavedThemeMode(mode)
    }

    private fun refreshThemeButtonsUi() {
        if (!::btnThemeDark.isInitialized) return
        val mode = configStore.themeMode
        val activeBg = ContextCompat.getColor(this, R.color.brand_blue)
        val activeFg = Color.WHITE
        val inactiveBg = Color.TRANSPARENT
        val inactiveFg = ContextCompat.getColor(this, R.color.text_secondary)
        val map = listOf(
            btnThemeDark to (mode == "dark"),
            btnThemeLight to (mode == "light"),
            btnThemeSystem to (mode == "system")
        )
        for ((btn, active) in map) {
            btn.backgroundTintList = ColorStateList.valueOf(if (active) activeBg else inactiveBg)
            btn.setTextColor(if (active) activeFg else inactiveFg)
        }
    }

    private fun applyEdgeToEdgeInsets() {
        val dp = resources.displayMetrics.density
        val baseTop = (14 * dp).toInt()
        val baseBottom = (10 * dp).toInt()
        ViewCompat.setOnApplyWindowInsetsListener(topHeaderBar) { v, insets ->
            val sys = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            v.setPadding(v.paddingLeft, baseTop + sys.top, v.paddingRight, v.paddingBottom)
            insets
        }
        ViewCompat.setOnApplyWindowInsetsListener(bottomNavBar) { v, insets ->
            val sys = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            val lp = v.layoutParams as? LinearLayout.LayoutParams
            if (lp != null) {
                lp.bottomMargin = baseBottom + sys.bottom
                v.layoutParams = lp
            }
            insets
        }
    }

    private fun startLiveLocationTracking() {
        val label = etRouteLabel.text?.toString().orEmpty().trim()
        configStore.liveRouteLabel = label
        val intent = Intent(this, LiveLocationService::class.java).apply {
            action = LiveLocationService.ACTION_START
            putExtra(LiveLocationService.EXTRA_ROUTE_LABEL, label)
        }
        ContextCompat.startForegroundService(this, intent)
        Snackbar.make(bottomNavBar, "Ubicación en vivo activada.", Snackbar.LENGTH_SHORT).show()
    }

    private fun stopLiveLocationTracking() {
        val intent = Intent(this, LiveLocationService::class.java).apply {
            action = LiveLocationService.ACTION_STOP
        }
        startService(intent)
        Snackbar.make(bottomNavBar, "Ruta en vivo detenida.", Snackbar.LENGTH_SHORT).show()
    }

    private fun showGpsCheckinDialog() {
        val input = EditText(this).apply {
            hint = "Nota (ej: Rótulo instalado / Pedido entregado)"
            setTextColor(ContextCompat.getColor(this@MainActivity, R.color.text_primary))
            setHintTextColor(ContextCompat.getColor(this@MainActivity, R.color.text_secondary))
        }
        val wrap = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            val pad = (18 * resources.displayMetrics.density).toInt()
            setPadding(pad, pad / 2, pad, 0)
            addView(input)
        }
        AlertDialog.Builder(this)
            .setTitle("Check-in con GPS")
            .setMessage("Se enviarán tus coordenadas actuales a Torre de Control.")
            .setView(wrap)
            .setNegativeButton("Cancelar", null)
            .setPositiveButton("Enviar Check-in") { _, _ ->
                val note = input.text?.toString().orEmpty().trim().ifBlank { "Llegada registrada" }
                val label = etRouteLabel.text?.toString().orEmpty().trim()
                configStore.liveRouteLabel = label
                val intent = Intent(this, LiveLocationService::class.java).apply {
                    action = LiveLocationService.ACTION_CHECKIN
                    putExtra(LiveLocationService.EXTRA_CHECKIN_NOTE, note)
                    putExtra(LiveLocationService.EXTRA_ROUTE_LABEL, label)
                }
                startService(intent)
                Snackbar.make(bottomNavBar, "Check-in GPS enviado: $note", Snackbar.LENGTH_SHORT).show()
            }
            .show()
    }

    private fun refreshLiveLocationUi() {
        if (!::tvLiveLocationStatus.isInitialized) return
        val running = LiveLocationState.isRunning
        if (running) {
            tvLiveLocationStatus.text = "En ruta"
            tvLiveLocationStatus.setBackgroundResource(R.drawable.bg_pill_connected)
            tvLiveLocationStatus.setTextColor(ContextCompat.getColor(this, R.color.pill_connected_text))
            btnToggleLiveLocation.text = "Detener ruta"
            btnToggleLiveLocation.backgroundTintList = ColorStateList.valueOf(ContextCompat.getColor(this, R.color.brand_red))
        } else {
            tvLiveLocationStatus.text = "Inactiva"
            tvLiveLocationStatus.setBackgroundResource(R.drawable.bg_pill_neutral)
            tvLiveLocationStatus.setTextColor(ContextCompat.getColor(this, R.color.text_secondary))
            btnToggleLiveLocation.text = "Iniciar ruta"
            btnToggleLiveLocation.backgroundTintList = ColorStateList.valueOf(ContextCompat.getColor(this, R.color.brand_blue))
        }
        val lat = LiveLocationState.lastLat
        val lng = LiveLocationState.lastLng
        tvLiveLocationCoords.text = if (lat != null && lng != null) {
            val spd = LiveLocationState.lastSpeedKmh?.let { "${Math.round(it)} km/h" } ?: "0 km/h"
            val acc = LiveLocationState.lastAccuracyM?.let { "±${Math.round(it)} m" } ?: ""
            "GPS: ${String.format(Locale.US, "%.5f", lat)}, ${String.format(Locale.US, "%.5f", lng)} · $spd $acc · ${LiveLocationState.lastUpdatedLabel}".trim()
        } else {
            "Solo transmite mientras tengas activa la ruta. Torre de Control ve tu avance en tiempo real."
        }
    }

    private fun selectTab(tab: MainTab) {
        val changed = currentTab != tab
        currentTab = tab
        if (changed) {
            bottomNavBar.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
        }
        val targetView: View = when (tab) {
            MainTab.MANDO -> tabMando
            MainTab.VISTA -> tabVista
            MainTab.TALLER -> swipeTaller
            MainTab.FLOTA -> swipeFlota
            MainTab.AJUSTES -> tabAjustes
        }
        tabMando.visibility = if (tab == MainTab.MANDO) View.VISIBLE else View.GONE
        tabVista.visibility = if (tab == MainTab.VISTA) View.VISIBLE else View.GONE
        swipeTaller.visibility = if (tab == MainTab.TALLER) View.VISIBLE else View.GONE
        swipeFlota.visibility = if (tab == MainTab.FLOTA) View.VISIBLE else View.GONE
        tabAjustes.visibility = if (tab == MainTab.AJUSTES) View.VISIBLE else View.GONE
        if (changed) {
            targetView.alpha = 0f
            targetView.translationY = 18f * resources.displayMetrics.density
            targetView.animate()
                .alpha(1f)
                .translationY(0f)
                .setDuration(190L)
                .setInterpolator(DecelerateInterpolator())
                .start()
        }

        updateNavItemStyle(navTabMando, ivNavMandoIcon, tvNavMandoLabel, tab == MainTab.MANDO)
        updateNavItemStyle(navTabVista, ivNavVistaIcon, tvNavVistaLabel, tab == MainTab.VISTA)
        updateNavItemStyle(navTabTaller, ivNavTallerIcon, tvNavTallerLabel, tab == MainTab.TALLER)
        updateNavItemStyle(navTabFlota, ivNavFlotaIcon, tvNavFlotaLabel, tab == MainTab.FLOTA)
        updateNavItemStyle(navTabAjustes, ivNavAjustesIcon, tvNavAjustesLabel, tab == MainTab.AJUSTES)
        if (tab == MainTab.TALLER && configStore.isPaired()) {
            refreshArtQueueAndNotifications()
        } else if (tab == MainTab.FLOTA && configStore.isPaired()) {
            refreshFlotaTab()
        }
    }

    private fun updateNavItemStyle(
        container: LinearLayout,
        icon: ImageView,
        label: TextView,
        selected: Boolean
    ) {
        if (selected) {
            container.setBackgroundResource(R.drawable.bg_nav_item_active)
            ImageViewCompat.setImageTintList(icon, ColorStateList.valueOf(ContextCompat.getColor(this, R.color.brand_cyan_soft)))
            label.setTextColor(ContextCompat.getColor(this, R.color.text_primary))
            icon.animate().scaleX(1.12f).scaleY(1.12f).setDuration(160L).start()
        } else {
            container.background = null
            ImageViewCompat.setImageTintList(icon, ColorStateList.valueOf(ContextCompat.getColor(this, R.color.text_secondary)))
            label.setTextColor(ContextCompat.getColor(this, R.color.text_secondary))
            icon.animate().scaleX(1.0f).scaleY(1.0f).setDuration(140L).start()
        }
    }

    private fun showQuickPrinterPickerDialog() {
        if (livePrinters.isEmpty()) {
            setStatus("No hay computadoras de impresión disponibles para seleccionar.")
            return
        }
        val labels = mutableListOf<String>()
        val ids = mutableListOf<String>()
        val names = mutableListOf<String>()

        for (printer in livePrinters) {
            val statusSuffix = when {
                !printer.online -> " · Última vista"
                printer.uipiBlocked -> " · Requiere Admin"
                printer.appRunning -> " · En vivo"
                else -> " · App cerrada"
            }
            labels.add("${printer.printerName}$statusSuffix")
            ids.add(printer.printerId)
            names.add(printer.printerName)
        }

        val currentIndex = ids.indexOf(configStore.selectedPrinterId)
        AlertDialog.Builder(this)
            .setTitle(R.string.selector_active_label)
            .setSingleChoiceItems(labels.toTypedArray(), currentIndex) { dialog, which ->
                selectTargetPrinter(ids[which], names[which])
                dialog.dismiss()
            }
            .setNegativeButton(R.string.confirm_cancel_negative, null)
            .show()
    }

    private fun showVolumeGesturePickerDialog(taps: Int) {
        val options = mutableListOf(
            DoubleTapOption(
                action = ConfigStore.ACTION_PAUSE_RESUME,
                targetId = "",
                targetLabel = "",
                displayLabel = "Pausar / Continuar"
            ),
            DoubleTapOption(
                action = ConfigStore.ACTION_PLAY,
                targetId = "",
                targetLabel = "",
                displayLabel = "Play / Imprimir"
            ),
            DoubleTapOption(
                action = ConfigStore.ACTION_CANCEL,
                targetId = "",
                targetLabel = "",
                displayLabel = "Cancelar impresión"
            ),
            DoubleTapOption(
                action = ConfigStore.DOUBLE_TAP_FIRST_MACRO,
                targetId = "",
                targetLabel = "",
                displayLabel = "Primera macro personalizada"
            ),
            DoubleTapOption(
                action = ConfigStore.ACTION_CAPTURE_SCREENSHOT,
                targetId = "",
                targetLabel = "",
                displayLabel = "Capturar pantalla de PC"
            ),
            DoubleTapOption(
                action = ConfigStore.DOUBLE_TAP_NONE,
                targetId = "",
                targetLabel = "",
                displayLabel = "Desactivado"
            )
        )

        val selectedId = configStore.selectedPrinterId
        val sourcePrinters = livePrinters.filter { it.printerId == selectedId && selectedId.isNotBlank() }

        val seenMacroIds = HashSet<String>()
        for (printer in sourcePrinters) {
            for (macro in printer.customMacros) {
                if (seenMacroIds.add(macro.id)) {
                    options.add(
                        DoubleTapOption(
                            action = ConfigStore.DOUBLE_TAP_CUSTOM_MACRO,
                            targetId = macro.id,
                            targetLabel = macro.label,
                            displayLabel = "Macro: ${macro.label}"
                        )
                    )
                }
            }
        }

        val seenSequenceIds = HashSet<String>()
        for (printer in sourcePrinters) {
            for (seq in printer.macroSequences) {
                if (seenSequenceIds.add(seq.id)) {
                    val stepsHint = if (seq.stepsCount > 0) " (${seq.stepsCount} pasos)" else ""
                    options.add(
                        DoubleTapOption(
                            action = ConfigStore.DOUBLE_TAP_SEQUENCE,
                            targetId = seq.id,
                            targetLabel = seq.name,
                            displayLabel = "Secuencia: ${seq.name}$stepsHint"
                        )
                    )
                }
            }
        }

        val saved = configStore.volumeGestureBinding(taps)
        val currentIdx = options.indexOfFirst { opt ->
            opt.action == saved.action &&
                (opt.targetId.isEmpty() || opt.targetId == saved.targetId)
        }.coerceAtLeast(0)

        val labels = options.map { it.displayLabel }.toTypedArray()
        AlertDialog.Builder(this)
            .setTitle("Acción al pulsar ${taps}x")
            .setSingleChoiceItems(labels, currentIdx) { dialog, which ->
                val chosen = options[which]
                configStore.setVolumeGestureBinding(
                    taps = taps,
                    action = chosen.action,
                    targetId = chosen.targetId,
                    targetLabel = chosen.targetLabel
                )
                refreshGestureButtonLabels()
                setStatus("Gesto ${taps}x configurado: ${chosen.displayLabel}")
                dialog.dismiss()
            }
            .setNegativeButton(R.string.confirm_cancel_negative, null)
            .show()
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (!configStore.volumeModuleEnabled) {
            return super.dispatchKeyEvent(event)
        }
        val code = event.keyCode
        if ((code == KeyEvent.KEYCODE_VOLUME_UP || code == KeyEvent.KEYCODE_VOLUME_DOWN) &&
            (VolumeTriggerService.isRunning || VolumeTriggerService.testModeEnabled)
        ) {
            val direction = if (code == KeyEvent.KEYCODE_VOLUME_UP) 1 else -1
            val filter = configStore.volumeButtonFilter
            val allowed = VolumeTriggerService.testModeEnabled || filter == "both" ||
                (filter == "up" && direction > 0) ||
                (filter == "down" && direction < 0)
            if (!allowed) return super.dispatchKeyEvent(event)

            if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) {
                val handledByService = VolumeTriggerService.dispatchExternalPress(direction, "KeyEvent")
                if (!handledByService && VolumeTriggerService.testModeEnabled) {
                    val now = SystemClock.elapsedRealtime()
                    if (now - localTestLastMs > configStore.volumeTapWindowMs) localTestTapCount = 0
                    localTestLastMs = now
                    localTestTapCount = (localTestTapCount + 1).coerceAtMost(3)
                    mainHandler.removeCallbacks(localTestResolveRunnable)
                    mainHandler.postDelayed(localTestResolveRunnable, configStore.volumeTapWindowMs)
                    renderVolumeTestFeedback(direction, localTestTapCount, "KeyEvent", localTestTapCount >= 3)
                }
            }
            return true
        }
        return super.dispatchKeyEvent(event)
    }

    private fun applyVolumeModuleEnabledUi(enabled: Boolean, notifyUser: Boolean) {
        if (!::switchVolumeMaster.isInitialized) return
        suppressVolumeMasterEvents = true
        switchVolumeMaster.isChecked = enabled
        suppressVolumeMasterEvents = false
        cardVolumeQuick.visibility = if (enabled) View.VISIBLE else View.GONE
        llVolumeSettingsBody.visibility = if (enabled) View.VISIBLE else View.GONE
        tvVolumeDisabledHint.visibility = if (enabled) View.GONE else View.VISIBLE
        if (!enabled) {
            if (VolumeTriggerService.testModeEnabled) {
                VolumeTriggerService.testModeEnabled = false
                refreshVolumeTestButtonUi()
            }
            if (VolumeTriggerService.isRunning) {
                try {
                    stopService(Intent(this, VolumeTriggerService::class.java))
                } catch (_: Exception) {
                }
            }
            syncSwitchState(false)
            if (notifyUser) {
                Snackbar.make(bottomNavBar, "Teclas de volumen desactivadas · funcionan normal en tu teléfono.", Snackbar.LENGTH_SHORT).show()
            }
        } else if (notifyUser) {
            Snackbar.make(bottomNavBar, "Atajos de teclas de volumen habilitados.", Snackbar.LENGTH_SHORT).show()
        }
    }

    private fun refreshVolumeTestButtonUi() {
        val active = VolumeTriggerService.testModeEnabled
        btnToggleVolumeTest.text = if (active) "Detener" else "Probar"
        btnToggleVolumeTest.backgroundTintList = ColorStateList.valueOf(
            if (active) ContextCompat.getColor(this, R.color.brand_blue) else Color.TRANSPARENT
        )
        btnToggleVolumeTest.setTextColor(
            if (active) Color.WHITE else ContextCompat.getColor(this, R.color.text_primary)
        )
    }

    private fun renderVolumeTestFeedback(direction: Int, tapCount: Int, source: String, resolved: Boolean) {
        val cap = if (direction > 0) tvKeycapVolUp else tvKeycapVolDown
        val label = if (direction > 0) "VOL +" else "VOL -"
        cap.setBackgroundResource(R.drawable.bg_keycap_active)
        cap.setTextColor(Color.WHITE)
        cap.postDelayed({
            if (!isFinishing && !isDestroyed) {
                cap.setBackgroundResource(R.drawable.bg_keycap)
                cap.setTextColor(ContextCompat.getColor(this, R.color.text_primary))
            }
        }, 320L)
        val suffix = if (resolved) " OK" else ""
        tvVolumeTestReadout.text = "$label · ${tapCount}x$suffix ($source)"
    }

    private fun refreshVolumeCustomizationUi() {
        if (!::btnVolFilterBoth.isInitialized) return
        val filter = configStore.volumeButtonFilter
        val windowMs = configStore.volumeTapWindowMs
        val cooldownMs = configStore.volumeCooldownMs
        val activeBg = ContextCompat.getColor(this, R.color.brand_blue)
        val inactiveFg = ContextCompat.getColor(this, R.color.text_secondary)
        val pairs = listOf(
            btnVolFilterBoth to (filter == "both"),
            btnVolFilterUp to (filter == "up"),
            btnVolFilterDown to (filter == "down"),
            btnTapFast to (windowMs <= 360L),
            btnTapNormal to (windowMs in 361L..500L),
            btnTapComfort to (windowMs > 500L),
            btnCooldownFast to (cooldownMs <= 800L),
            btnCooldownSafe to (cooldownMs in 801L..1600L),
            btnCooldownPocket to (cooldownMs > 1600L)
        )
        for ((btn, active) in pairs) {
            btn.backgroundTintList = ColorStateList.valueOf(if (active) activeBg else Color.TRANSPARENT)
            btn.setTextColor(if (active) Color.WHITE else inactiveFg)
        }
        refreshGestureButtonLabels()
    }

    private fun refreshBatteryOptStatus() {
        if (!::tvBatteryOptStatus.isInitialized) return
        val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
        val unrestricted = pm?.isIgnoringBatteryOptimizations(packageName) == true
        if (unrestricted) {
            tvBatteryOptStatus.text = "Segundo plano libre (recomendado)"
            tvBatteryOptStatus.setTextColor(ContextCompat.getColor(this, R.color.pill_connected_text))
            btnOpenBatterySettings.text = "Listo"
        } else {
            tvBatteryOptStatus.text = "Restringido por batería — puede cerrarse"
            tvBatteryOptStatus.setTextColor(ContextCompat.getColor(this, R.color.pill_amber_text))
            btnOpenBatterySettings.text = "Ajustar"
        }
    }

    private fun openBatteryOptimizationSettings() {
        try {
            val intent = Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)
            startActivity(intent)
        } catch (_: Exception) {
            try {
                val appIntent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS).apply {
                    data = Uri.parse("package:$packageName")
                }
                startActivity(appIntent)
            } catch (_: Exception) {
            }
        }
    }

    private fun refreshGestureButtonLabels() {
        btnSingleTapAction.text = volumeGestureLabel(1)
        btnDoubleTapAction.text = volumeGestureLabel(2)
        btnTripleTapAction.text = volumeGestureLabel(3)
        if (::tvVolumeQuickSummary.isInitialized) {
            val btnTxt = when (configStore.volumeButtonFilter) {
                "up" -> "Vol +"
                "down" -> "Vol -"
                else -> "Vol ±"
            }
            tvVolumeQuickSummary.text = "1x ${shortGestureAction(1)} · 2x ${shortGestureAction(2)} · $btnTxt"
        }
    }

    private fun shortGestureAction(taps: Int): String {
        return when (configStore.volumeGestureBinding(taps).action) {
            ConfigStore.ACTION_PAUSE_RESUME -> "Pausa"
            ConfigStore.ACTION_PLAY -> "Play"
            ConfigStore.ACTION_CANCEL -> "Cancelar"
            ConfigStore.ACTION_CAPTURE_SCREENSHOT -> "Captura"
            ConfigStore.DOUBLE_TAP_FIRST_MACRO, ConfigStore.DOUBLE_TAP_CUSTOM_MACRO -> "Macro"
            ConfigStore.DOUBLE_TAP_SEQUENCE -> "Rutina"
            else -> "Off"
        }
    }

    private fun volumeGestureLabel(taps: Int): String {
        val binding = configStore.volumeGestureBinding(taps)
        val label = binding.targetLabel.ifBlank { binding.targetId }
        val actionLabel = when (binding.action) {
            ConfigStore.DOUBLE_TAP_FIRST_MACRO -> "Primera macro"
            ConfigStore.DOUBLE_TAP_CUSTOM_MACRO -> "Macro · ${label.ifBlank { "Personalizada" }}"
            ConfigStore.DOUBLE_TAP_SEQUENCE -> "Secuencia · ${label.ifBlank { "Multi-paso" }}"
            ConfigStore.ACTION_PAUSE_RESUME -> "Pausar / Continuar"
            ConfigStore.ACTION_PLAY -> "Play / Imprimir"
            ConfigStore.ACTION_CANCEL -> "Cancelar impresión"
            ConfigStore.ACTION_CAPTURE_SCREENSHOT -> "Capturar pantalla"
            ConfigStore.DOUBLE_TAP_NONE -> "Desactivado"
            else -> "Acción no disponible"
        }
        return actionLabel
    }

    override fun onConnectionStateChanged(state: RealtimeConnectionState, detail: String) {
        if (isFinishing || isDestroyed) return
        realtimeState = state
        when (state) {
            RealtimeConnectionState.CONNECTED -> {
                tvRealtimeBadge.text = getString(R.string.realtime_connected)
                tvRealtimeBadge.setBackgroundResource(R.drawable.bg_pill_connected)
                tvRealtimeBadge.setTextColor(ContextCompat.getColor(this, R.color.pill_connected_text))
            }
            RealtimeConnectionState.CONNECTING -> {
                tvRealtimeBadge.text = getString(R.string.realtime_connecting)
                tvRealtimeBadge.setBackgroundResource(R.drawable.bg_pill_amber)
                tvRealtimeBadge.setTextColor(ContextCompat.getColor(this, R.color.pill_amber_text))
            }
            RealtimeConnectionState.ERROR -> {
                tvRealtimeBadge.text = getString(R.string.realtime_disconnected)
                tvRealtimeBadge.setBackgroundResource(R.drawable.bg_pill_red)
                tvRealtimeBadge.setTextColor(ContextCompat.getColor(this, R.color.pill_red_text))
            }
            RealtimeConnectionState.DISCONNECTED -> {
                tvRealtimeBadge.text = getString(R.string.realtime_disconnected)
                tvRealtimeBadge.setBackgroundResource(R.drawable.bg_pill_neutral)
                tvRealtimeBadge.setTextColor(ContextCompat.getColor(this, R.color.text_secondary))
            }
        }
        if (state == RealtimeConnectionState.ERROR) {
            setStatus(detail)
        }
    }

    override fun onPrintersUpdated(printers: List<PrinterNode>) {
        if (isFinishing || isDestroyed) return
        hasReceivedLiveSnapshot = true
        livePrinters = printers

        val currentId = configStore.selectedPrinterId
        if (currentId.isNotBlank()) {
            val match = printers.firstOrNull { it.printerId == currentId }
            if (match != null && match.printerName != configStore.selectedPrinterName) {
                configStore.selectPrinter(match.printerId, match.printerName)
                realtimeClient.updateControllerPresence()
                notifyServiceTargetChanged()
                ImpresorasWidgetProvider.refreshAllWidgets(this)
            }
        }

        // Revisar si alguna impresora trae una activeAlert en presence
        val presenceAlert = printers.firstOrNull { it.activeAlert != null && it.activeAlert.hasContent() }?.activeAlert
        if (presenceAlert != null && presenceAlert.id != dismissedAlertId && activeWatchdogAlert?.id != presenceAlert.id) {
            activeWatchdogAlert = presenceAlert
        }

        renderAllPrinterViews()
    }

    override fun onAckReceived(ack: AckEvent) {
        if (isFinishing || isDestroyed) return
        val origin = ack.printerName.ifBlank { ack.machineName }.ifBlank { "PC" }
        val actionText = ack.action.ifBlank { "comando" }
        val detail = ack.message.ifBlank { if (ack.ok) "Ejecutado" else "Error al ejecutar" }

        // Calcular latencia real (ms) desde el envío del comando hasta el ACK
        val nowMs = SystemClock.elapsedRealtime()
        val matchedSentAt = if (ack.commandId.isNotBlank()) {
            pendingCommandSentAt.remove(ack.commandId)
        } else {
            null
        } ?: lastCommandSentAtMs.takeIf { it > 0L && (nowMs - it) in 1L..15000L }
        val latencyMs = matchedSentAt?.let { (nowMs - it).coerceAtLeast(1L) }
        if (latencyMs != null) {
            updateLatencyBadge(latencyMs, isAck = true)
        }
        val latencySuffix = if (latencyMs != null) " · ${latencyMs} ms" else ""

        // Si trae screenshotDataUrl, decodificar de forma asíncrona y segura en segundo plano
        if (ack.screenshotDataUrl.isNotBlank()) {
            decodeScreenshotAsync(ack.screenshotDataUrl, origin)
        } else if (actionText.equals("capture_screenshot", ignoreCase = true)) {
            progressScreenshot.visibility = View.GONE
            btnCaptureScreenshot.isEnabled = true
            if (!ack.ok) {
                tvScreenshotPlaceholder.text = "No se pudo capturar pantalla: $detail"
                tvScreenshotPlaceholder.visibility = View.VISIBLE
            }
        }

        tvLastAck.visibility = View.VISIBLE
        if (ack.ok) {
            vibrateFeedback(FeedbackVibration.SUCCESS)
            val line = "✓ [$origin] $actionText: $detail$latencySuffix"
            tvLastAck.text = line
            tvLastAck.setBackgroundResource(R.drawable.bg_pill_connected)
            tvLastAck.setTextColor(ContextCompat.getColor(this, R.color.pill_connected_text))
            setStatus("Confirmado por $origin: $detail")
            appendLog(line, isError = false)
            announceAckIfRelevant(origin, actionText, ok = true)
        } else {
            vibrateFeedback(FeedbackVibration.ERROR)
            val line = "✕ [$origin] $actionText: $detail$latencySuffix"
            tvLastAck.text = line
            tvLastAck.setBackgroundResource(R.drawable.bg_pill_red)
            tvLastAck.setTextColor(ContextCompat.getColor(this, R.color.pill_red_text))
            setStatus("Error en $origin: $detail")
            appendLog(line, isError = true)
            voiceAnnouncer.speakIfEnabled("Error en $origin")
        }
    }

    override fun onAlertReceived(alert: WatchdogAlert) {
        if (isFinishing || isDestroyed) return
        activeWatchdogAlert = alert
        dismissedAlertId = ""
        renderWatchdogBanner()

        // Vibración fuerte patrón triple + TTS + notificación de alta prioridad
        vibrateFeedback(FeedbackVibration.ALERT_TRIPLE)
        val origin = alert.printerName.ifBlank { alert.machineName }.ifBlank { "impresora" }
        voiceAnnouncer.speakIfEnabled("Alerta en $origin. ${alert.title.ifBlank { alert.message }}")
        showWatchdogNotification(alert)

        val logText = "⚠ ALERTA [$origin]: ${alert.displayBody()}"
        setStatus(logText)
        appendLog(logText, isError = true)
    }

    private fun announceAckIfRelevant(origin: String, action: String, ok: Boolean) {
        if (!ok) return
        val spoken = when (action.lowercase()) {
            "pause_resume" -> "$origin pausada o reanudada"
            "play" -> "Play confirmado en $origin"
            "cancel" -> "Impresión cancelada en $origin"
            "run_sequence" -> "Secuencia ejecutada en $origin"
            "custom_macro" -> "Macro ejecutada en $origin"
            "capture_screenshot" -> "Captura lista de $origin"
            else -> ""
        }
        if (spoken.isNotBlank()) {
            voiceAnnouncer.speakIfEnabled(spoken)
        }
    }

    private fun selectTargetPrinter(printerId: String, printerName: String) {
        if (printerId.isBlank() || printerId.equals(ConfigStore.ALL_PRINTERS_ID, ignoreCase = true)) {
            configStore.selectPrinter("", "")
            renderAllPrinterViews()
            setStatus("Elige una impresora específica para controlar.")
            return
        }
        val target = livePrinters.firstOrNull { it.printerId == printerId }
        if (target == null) {
            setStatus("La impresora ya no está disponible. Actualiza la lista y vuelve a elegir.")
            return
        }
        if (target.branchId.isNotBlank() && target.branchId != configStore.branchId) {
            setStatus("Esta impresora pertenece a otra sucursal y no está autorizada en este teléfono.")
            return
        }
        configStore.selectPrinter(printerId, printerName)
        renderAllPrinterViews()
        realtimeClient.updateControllerPresence()
        notifyServiceTargetChanged()
        ImpresorasWidgetProvider.refreshAllWidgets(this)
        setStatus("Impresora activa: $printerName")
    }

    private fun notifyServiceTargetChanged() {
        if (!VolumeTriggerService.isRunning) return
        try {
            val intent = Intent(this, VolumeTriggerService::class.java).apply {
                action = VolumeTriggerService.ACTION_REFRESH_NOTIFICATION
            }
            startService(intent)
        } catch (_: Exception) {
        }
    }

    private fun renderAllPrinterViews() {
        val selectedId = configStore.selectedPrinterId
        val selectedName = configStore.selectedPrinterName
        val activePrinter = if (selectedId.isBlank()) null else livePrinters.firstOrNull { it.printerId == selectedId }

        // 1) Selector compacto en Pestaña Mando
        tvActivePrinterName.text = selectedName
        when {
            selectedId.isBlank() -> {
                tvActivePrinterStateBadge.text = "Elegir ▾"
                tvActivePrinterStateBadge.setBackgroundResource(R.drawable.bg_pill_neutral)
                tvActivePrinterStateBadge.setTextColor(ContextCompat.getColor(this, R.color.text_secondary))
            }
            activePrinter == null || !activePrinter.online -> {
                tvActivePrinterStateBadge.text = "Offline ▾"
                tvActivePrinterStateBadge.setBackgroundResource(R.drawable.bg_pill_neutral)
                tvActivePrinterStateBadge.setTextColor(ContextCompat.getColor(this, R.color.text_secondary))
            }
            activePrinter.uipiBlocked -> {
                tvActivePrinterStateBadge.text = "Admin ▾"
                tvActivePrinterStateBadge.setBackgroundResource(R.drawable.bg_pill_red)
                tvActivePrinterStateBadge.setTextColor(ContextCompat.getColor(this, R.color.pill_red_text))
            }
            activePrinter.appRunning -> {
                val st = activePrinter.telemetry?.state?.takeIf { it.isNotBlank() } ?: "En vivo"
                tvActivePrinterStateBadge.text = "$st ▾"
                tvActivePrinterStateBadge.setBackgroundResource(R.drawable.bg_pill_connected)
                tvActivePrinterStateBadge.setTextColor(ContextCompat.getColor(this, R.color.pill_connected_text))
            }
            else -> {
                tvActivePrinterStateBadge.text = "App cerrada ▾"
                tvActivePrinterStateBadge.setBackgroundResource(R.drawable.bg_pill_amber)
                tvActivePrinterStateBadge.setTextColor(ContextCompat.getColor(this, R.color.pill_amber_text))
            }
        }

        // Botón "Pausar TODAS" en Mando solo si hay 2+ PCs conectadas
        val onlinePrintersCount = livePrinters.count { it.online }
        if (onlinePrintersCount >= 2) {
            btnPauseAllEmergency.visibility = View.VISIBLE
            btnPauseAllEmergency.text = getString(R.string.btn_pause_all_emergency, onlinePrintersCount)
        } else {
            btnPauseAllEmergency.visibility = View.GONE
        }
        val hasSelectedTarget = activePrinter?.online == true
        val canControlTarget = hasSelectedTarget || (activePrinter != null && configStore.hasLanConfig())
        btnPauseResume.isEnabled = canControlTarget
        btnPlayPrint.isEnabled = canControlTarget
        btnCancelPrint.isEnabled = canControlTarget
        btnCaptureScreenshot.isEnabled = hasSelectedTarget

        renderQuickDeck(activePrinter, canControlTarget)
        renderQuickPrinterChips(selectedId)
        renderWatchdogBanner()

        // 2) Vista y Macros
        tvScreenshotTarget.text = if (!hasSelectedTarget) {
            getString(R.string.screenshot_select_single)
        } else {
            "PC: $selectedName"
        }
        renderCustomMacros(activePrinter)
        renderMacroSequences(activePrinter)

        // 3) Taller: lista completa de PCs
        cardAllPrinters.setBackgroundResource(
            R.drawable.bg_printer_card
        )
        tvAllPrintersBadge.visibility = View.GONE

        tvPrintersCount.text = when {
            !configStore.isPaired() -> "Empareja la app en Ajustes para ver tus PCs"
            onlinePrintersCount > 0 -> "$onlinePrintersCount en línea en tiempo real"
            livePrinters.isNotEmpty() -> "${livePrinters.size} guardadas (esperando conexión en vivo)"
            hasReceivedLiveSnapshot -> "0 computadoras conectadas ahora"
            else -> "Buscando computadoras conectadas…"
        }

        llPrintersContainer.removeAllViews()
        tvPrintersEmpty.visibility = if (livePrinters.isEmpty()) View.VISIBLE else View.GONE

        val inflater = LayoutInflater.from(this)
        for (printer in livePrinters) {
            val card = inflater.inflate(R.layout.item_printer_card, llPrintersContainer, false)
            val root = card.findViewById<LinearLayout>(R.id.printerCardRoot)
            val tvName = card.findViewById<TextView>(R.id.tvPrinterName)
            val tvBadge = card.findViewById<TextView>(R.id.tvPrinterStateBadge)
            val tvMeta = card.findViewById<TextView>(R.id.tvPrinterMeta)
            val tvAlert = card.findViewById<TextView>(R.id.tvPrinterAlert)

            val isSelected = selectedId == printer.printerId
            root.setBackgroundResource(
                if (isSelected) R.drawable.bg_printer_card_selected else R.drawable.bg_printer_card
            )
            tvName.text = if (isSelected) "● ${printer.printerName}" else printer.printerName

            when {
                !printer.online -> {
                    tvBadge.text = "Última vista"
                    tvBadge.setBackgroundResource(R.drawable.bg_pill_neutral)
                    tvBadge.setTextColor(ContextCompat.getColor(this, R.color.text_secondary))
                }
                printer.uipiBlocked -> {
                    tvBadge.text = "Requiere Admin"
                    tvBadge.setBackgroundResource(R.drawable.bg_pill_red)
                    tvBadge.setTextColor(ContextCompat.getColor(this, R.color.pill_red_text))
                }
                printer.appRunning -> {
                    val stateLabel = printer.telemetry?.state?.takeIf { it.isNotBlank() } ?: "Conectada"
                    tvBadge.text = stateLabel
                    tvBadge.setBackgroundResource(R.drawable.bg_pill_connected)
                    tvBadge.setTextColor(ContextCompat.getColor(this, R.color.pill_connected_text))
                }
                else -> {
                    tvBadge.text = "App cerrada"
                    tvBadge.setBackgroundResource(R.drawable.bg_pill_amber)
                    tvBadge.setTextColor(ContextCompat.getColor(this, R.color.pill_amber_text))
                }
            }

            val metaParts = mutableListOf<String>()
            if (printer.machineName.isNotBlank()) metaParts.add("PC: ${printer.machineName}")
            val appInfo = printer.targetWindowTitle.ifBlank { printer.targetProcessName }
            if (appInfo.isNotBlank()) metaParts.add("App: $appInfo")
            if (printer.progressPercent != null) metaParts.add("${printer.progressPercent}%")
            if (printer.etaMinutes != null) metaParts.add("ETA ${printer.etaMinutes} min")
            if (printer.metersToday != null) metaParts.add(String.format(Locale.US, "%.1f m hoy", printer.metersToday))
            if (printer.customMacros.isNotEmpty()) metaParts.add("${printer.customMacros.size} macros")
            if (printer.macroSequences.isNotEmpty()) metaParts.add("${printer.macroSequences.size} sec.")
            tvMeta.text = metaParts.joinToString(" · ")

            val alertText = when {
                printer.activeAlert != null && printer.activeAlert.hasContent() ->
                    "⚠ Watchdog: ${printer.activeAlert.displayBody()}"
                printer.uipiBlocked ->
                    "⚠ Ventana protegida (UIPI): ejecuta Visual Corp Control como Administrador."
                printer.needsMaintenance ->
                    "⚠ Mantenimiento preventivo pendiente en esta impresora."
                printer.online && !printer.allCalibrated ->
                    "⚠ Faltan botones por calibrar en esta PC."
                else -> ""
            }
            if (alertText.isNotBlank()) {
                tvAlert.text = alertText
                tvAlert.visibility = View.VISIBLE
            } else {
                tvAlert.visibility = View.GONE
            }

            root.setOnClickListener {
                selectTargetPrinter(printer.printerId, printer.printerName)
            }
            llPrintersContainer.addView(card)
        }

        renderTelemetryAndMaintenance(activePrinter)
    }

    private fun renderQuickPrinterChips(selectedId: String) {
        llQuickPrinterChips.removeAllViews()
        if (livePrinters.size < 2) {
            hsvQuickPrinterChips.visibility = View.GONE
            return
        }

        hsvQuickPrinterChips.visibility = View.VISIBLE
        val density = resources.displayMetrics.density
        val padH = (14 * density).toInt()
        val padV = (8 * density).toInt()
        val gapPx = (8 * density).toInt()

        fun addChip(id: String, displayText: String, targetName: String, isSelected: Boolean, isLast: Boolean) {
            val chip = TextView(this).apply {
                text = displayText
                textSize = 12f
                typeface = if (isSelected) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
                setTextColor(
                    ContextCompat.getColor(
                        this@MainActivity,
                        if (isSelected) R.color.text_primary else R.color.text_secondary
                    )
                )
                setBackgroundResource(
                    if (isSelected) R.drawable.bg_chip_glass_selected else R.drawable.bg_chip_glass
                )
                setPadding(padH, padV, padH, padV)
                isClickable = true
                isFocusable = true
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply {
                    if (!isLast) marginEnd = gapPx
                }
                setOnClickListener {
                    if (configStore.selectedPrinterId != id) {
                        selectTargetPrinter(id, targetName)
                    }
                }
            }
            llQuickPrinterChips.addView(chip)
        }

        livePrinters.forEachIndexed { index, printer ->
            val dot = when {
                !printer.online -> "○"
                printer.uipiBlocked -> "⚠"
                printer.appRunning -> "●"
                else -> "◐"
            }
            addChip(
                id = printer.printerId,
                displayText = "$dot ${printer.printerName}",
                targetName = printer.printerName,
                isSelected = selectedId == printer.printerId,
                isLast = index == livePrinters.lastIndex
            )
        }
    }

    private fun renderWatchdogBanner() {
        val alert = activeWatchdogAlert
        if (alert == null || !alert.hasContent()) {
            cardWatchdogAlert.visibility = View.GONE
            return
        }
        cardWatchdogAlert.visibility = View.VISIBLE
        tvWatchdogTitle.text = "⚠ ${alert.displayHeadline()}"
        tvWatchdogBody.text = alert.displayBody()
    }

    private fun renderTelemetryAndMaintenance(printer: PrinterNode?) {
        val telemetry = printer?.telemetry
        if (printer == null || telemetry == null || !telemetry.hasVisibleData()) {
            cardTelemetry.visibility = View.GONE
        } else {
            cardTelemetry.visibility = View.VISIBLE
            tvTelemetryTitle.text = "Producción · ${printer.printerName}"

            val jobHeadline = buildString {
                if (telemetry.state.isNotBlank()) append(telemetry.state)
                if (telemetry.jobName.isNotBlank()) {
                    if (isNotEmpty()) append(" — ")
                    append(telemetry.jobName)
                }
            }.ifBlank { "Actividad reportada" }
            tvTelemetryJob.text = jobHeadline

            if (telemetry.progressPercent != null) {
                progressTelemetry.visibility = View.VISIBLE
                progressTelemetry.progress = telemetry.progressPercent
            } else {
                progressTelemetry.visibility = View.GONE
            }

            val etaParts = mutableListOf<String>()
            if (telemetry.progressPercent != null) etaParts.add("Progreso: ${telemetry.progressPercent}%")
            if (telemetry.etaMinutes != null) etaParts.add("ETA: ~${telemetry.etaMinutes} min")
            if (telemetry.metersToday != null) {
                etaParts.add(String.format(Locale.US, "Hoy: %.1f m", telemetry.metersToday))
            }
            if (etaParts.isNotEmpty()) {
                tvTelemetryEta.text = etaParts.joinToString(" · ")
                tvTelemetryEta.visibility = View.VISIBLE
            } else {
                tvTelemetryEta.visibility = View.GONE
            }

            val metrics = mutableListOf<String>()
            if (telemetry.copies.isNotBlank()) metrics.add("Copias: ${telemetry.copies}")
            if (telemetry.speed.isNotBlank()) metrics.add("Velocidad: ${telemetry.speed}")
            if (telemetry.inkSummary.isNotBlank()) metrics.add("Tinta: ${telemetry.inkSummary}")
            if (telemetry.summary.isNotBlank()) metrics.add(telemetry.summary)

            if (metrics.isNotEmpty()) {
                tvTelemetryMetrics.text = metrics.joinToString(" · ")
                tvTelemetryMetrics.visibility = View.VISIBLE
            } else {
                tvTelemetryMetrics.visibility = View.GONE
            }
        }

        if (printer == null) {
            cardMaintenance.visibility = View.GONE
        } else {
            cardMaintenance.visibility = View.VISIBLE
            if (printer.needsMaintenance) {
                tvMaintenanceBadge.text = "Pendiente"
                tvMaintenanceBadge.setBackgroundResource(R.drawable.bg_pill_amber)
                tvMaintenanceBadge.setTextColor(ContextCompat.getColor(this, R.color.pill_amber_text))
                tvMaintenanceDetail.text = telemetry?.maintenanceMessage?.takeIf { it.isNotBlank() }
                    ?: getString(R.string.maintenance_needed)
            } else {
                tvMaintenanceBadge.text = "Al día"
                tvMaintenanceBadge.setBackgroundResource(R.drawable.bg_pill_connected)
                tvMaintenanceBadge.setTextColor(ContextCompat.getColor(this, R.color.pill_connected_text))
                tvMaintenanceDetail.text = getString(R.string.maintenance_ok)
            }
        }
    }

    private fun tileIconSymbol(icon: String): String {
        return when (icon.trim().lowercase(Locale.US)) {
            "sparkles" -> "✨"
            "droplets" -> "💧"
            "play" -> "▶"
            "pause" -> "⏸"
            "folder" -> "📁"
            "wrench" -> "🔧"
            "zap" -> "⚡"
            "camera" -> "📷"
            "sun" -> "☀"
            "moon" -> "🌙"
            "printer" -> "🖨"
            "scissors" -> "✂"
            "check" -> "✔"
            "shield" -> "🛡"
            else -> "⚡"
        }
    }

    private fun renderQuickDeck(printer: PrinterNode?, canControlTarget: Boolean) {
        llQuickDeckContainer.removeAllViews()
        val pinnedMacros = printer?.customMacros.orEmpty().filter { it.pinned }
        val pinnedSequences = printer?.macroSequences.orEmpty().filter { it.pinned }
        val total = pinnedMacros.size + pinnedSequences.size
        if (printer == null || total == 0) {
            cardQuickDeck.visibility = View.GONE
            return
        }

        cardQuickDeck.visibility = View.VISIBLE
        tvQuickDeckCount.text = if (total == 1) "1 botón" else "$total botones"

        val density = resources.displayMetrics.density
        val gapPx = (8 * density).toInt()
        val tileHeightPx = (56 * density).toInt()
        val cornerRadiusPx = (14 * density).toInt()
        val strokePx = (1.5f * density).toInt().coerceAtLeast(1)
        val tileBg = ColorStateList.valueOf(Color.parseColor("#182235"))

        data class DeckItem(
            val title: String,
            val accentColor: Int,
            val enabled: Boolean,
            val onClick: () -> Unit
        )

        val items = mutableListOf<DeckItem>()
        for (macro in pinnedMacros) {
            val glyph = tileIconSymbol(macro.icon)
            val accent = parseOptionalColor(macro.color) ?: Color.parseColor("#06B6D4")
            val suffix = if (macro.ready) "" else " (Pendiente)"
            items.add(
                DeckItem(
                    title = "$glyph ${macro.label}$suffix",
                    accentColor = accent,
                    enabled = canControlTarget && macro.ready,
                    onClick = {
                        triggerManualCommand(
                            action = macro.action.ifBlank { "custom_macro" },
                            label = macro.label,
                            macroId = macro.id,
                            macroLabel = macro.label
                        )
                    }
                )
            )
        }
        for (seq in pinnedSequences) {
            val glyph = tileIconSymbol(seq.icon)
            val accent = parseOptionalColor(seq.color) ?: Color.parseColor("#8B5CF6")
            val stepsTag = if (seq.stepsCount > 0) " (${seq.stepsCount})" else ""
            items.add(
                DeckItem(
                    title = "$glyph ${seq.name}$stepsTag",
                    accentColor = accent,
                    enabled = canControlTarget,
                    onClick = {
                        triggerManualCommand(
                            action = "run_sequence",
                            label = seq.name,
                            sequenceId = seq.id,
                            sequenceLabel = seq.name
                        )
                    }
                )
            )
        }

        for (rowStart in items.indices step 2) {
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply {
                    if (rowStart > 0) topMargin = gapPx
                }
            }
            for (col in 0..1) {
                val idx = rowStart + col
                if (idx < items.size) {
                    val item = items[idx]
                    val btn = MaterialButton(
                        this,
                        null,
                        com.google.android.material.R.attr.materialButtonOutlinedStyle
                    ).apply {
                        layoutParams = LinearLayout.LayoutParams(0, tileHeightPx, 1f).apply {
                            if (col == 0) marginEnd = gapPx / 2 else marginStart = gapPx / 2
                        }
                        text = item.title
                        isAllCaps = false
                        maxLines = 2
                        ellipsize = TextUtils.TruncateAt.END
                        gravity = Gravity.CENTER_VERTICAL or Gravity.START
                        textSize = 13f
                        setTextColor(ContextCompat.getColor(this@MainActivity, R.color.text_primary))
                        backgroundTintList = tileBg
                        strokeColor = ColorStateList.valueOf(item.accentColor)
                        strokeWidth = strokePx
                        cornerRadius = cornerRadiusPx
                        isEnabled = item.enabled
                        alpha = if (item.enabled) 1f else 0.55f
                        setOnClickListener { item.onClick() }
                    }
                    row.addView(btn)
                } else {
                    val spacer = View(this).apply {
                        layoutParams = LinearLayout.LayoutParams(0, tileHeightPx, 1f).apply {
                            marginStart = gapPx / 2
                        }
                    }
                    row.addView(spacer)
                }
            }
            llQuickDeckContainer.addView(row)
        }
    }

    private fun renderCustomMacros(printer: PrinterNode?) {
        val macros = printer?.customMacros.orEmpty()
        llMacrosContainer.removeAllViews()
        if (printer == null || macros.isEmpty()) {
            tvMacrosEmpty.visibility = View.VISIBLE
            return
        }

        tvMacrosEmpty.visibility = View.GONE
        val density = resources.displayMetrics.density
        val topMarginPx = (8 * density).toInt()
        val heightPx = (48 * density).toInt()
        val cornerRadiusPx = (14 * density).toInt()

        for (macro in macros) {
            val btn = MaterialButton(this).apply {
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    heightPx
                ).apply { topMargin = topMarginPx }
                text = "${tileIconSymbol(macro.icon)} ${macro.label}"
                isAllCaps = false
                setTextColor(ContextCompat.getColor(this@MainActivity, R.color.text_primary))
                textSize = 14f
                cornerRadius = cornerRadiusPx
                val parsedColor = parseOptionalColor(macro.color)
                    ?: ContextCompat.getColor(this@MainActivity, R.color.brand_magenta)
                backgroundTintList = ColorStateList.valueOf(parsedColor)
                setOnClickListener {
                    triggerManualCommand(
                        action = macro.action.ifBlank { "custom_macro" },
                        label = macro.label,
                        macroId = macro.id,
                        macroLabel = macro.label
                    )
                }
            }
            llMacrosContainer.addView(btn)
        }
    }

    private fun renderMacroSequences(printer: PrinterNode?) {
        val sequences = printer?.macroSequences.orEmpty()
        llSequencesContainer.removeAllViews()
        if (printer == null || sequences.isEmpty()) {
            tvSequencesEmpty.visibility = View.VISIBLE
            return
        }

        tvSequencesEmpty.visibility = View.GONE
        val density = resources.displayMetrics.density
        val topMarginPx = (8 * density).toInt()
        val heightPx = (52 * density).toInt()
        val cornerRadiusPx = (14 * density).toInt()

        for (seq in sequences) {
            val stepsBadge = if (seq.stepsCount > 0) " (${seq.stepsCount} pasos)" else ""
            val btn = MaterialButton(this).apply {
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    heightPx
                ).apply { topMargin = topMarginPx }
                text = "${tileIconSymbol(seq.icon)} ${seq.name}$stepsBadge"
                isAllCaps = false
                setTextColor(ContextCompat.getColor(this@MainActivity, R.color.text_primary))
                textSize = 14f
                cornerRadius = cornerRadiusPx
                val parsedColor = parseOptionalColor(seq.color)
                    ?: ContextCompat.getColor(this@MainActivity, R.color.brand_blue)
                backgroundTintList = ColorStateList.valueOf(parsedColor)
                setOnClickListener {
                    triggerManualCommand(
                        action = "run_sequence",
                        label = seq.name,
                        sequenceId = seq.id,
                        sequenceLabel = seq.name
                    )
                }
            }
            llSequencesContainer.addView(btn)
        }
    }

    private fun requestPcScreenshot() {
        if (!configStore.isPaired()) {
            setStatus("Primero aplica tu clave rápida en Ajustes.")
            return
        }
        val selectedId = configStore.selectedPrinterId
        if (selectedId.isBlank()) {
            setStatus(getString(R.string.screenshot_select_single))
            showQuickPrinterPickerDialog()
            return
        }

        progressScreenshot.visibility = View.VISIBLE
        btnCaptureScreenshot.isEnabled = false
        tvScreenshotPlaceholder.text = "Solicitando captura en vivo a ${configStore.selectedPrinterName}…"

        triggerManualCommand(
            action = "capture_screenshot",
            label = "Ver pantalla de PC",
            targetIdOverride = selectedId
        )
    }

    private fun decodeScreenshotAsync(dataUrl: String, origin: String) {
        val generation = screenshotDecodeGeneration.incrementAndGet()
        if (imageDecodeExecutor.isShutdown) return
        try {
            imageDecodeExecutor.execute {
                val decoded = decodeDataUrlSafe(dataUrl)
                mainHandler.post {
                    if (isFinishing || isDestroyed) return@post
                    if (generation != screenshotDecodeGeneration.get()) return@post
                    progressScreenshot.visibility = View.GONE
                    btnCaptureScreenshot.isEnabled = true
                    if (decoded != null) {
                        ivPcScreenshot.setImageBitmap(decoded)
                        lastScreenshotBitmap = decoded
                        ivPcScreenshot.visibility = View.VISIBLE
                        tvScreenshotPlaceholder.visibility = View.GONE
                        tvScreenshotMeta.text = "Captura de $origin · ${timeFormatter.format(Date())} (toca para ampliar)"
                        tvScreenshotMeta.visibility = View.VISIBLE
                    } else {
                        tvScreenshotPlaceholder.text = "Se recibió captura pero no se pudo decodificar la imagen."
                        tvScreenshotPlaceholder.visibility = View.VISIBLE
                    }
                }
            }
        } catch (_: Exception) {
            progressScreenshot.visibility = View.GONE
            btnCaptureScreenshot.isEnabled = true
        }
    }

    private fun decodeDataUrlSafe(dataUrl: String): Bitmap? {
        return try {
            val base64Part = if (dataUrl.contains(",")) {
                dataUrl.substringAfter(",")
            } else {
                dataUrl
            }.trim()
            if (base64Part.isEmpty()) return null

            val bytes = Base64.decode(base64Part, Base64.DEFAULT)
            if (bytes.isEmpty()) return null

            val bounds = BitmapFactory.Options().apply {
                inJustDecodeBounds = true
            }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
            val rawW = bounds.outWidth
            val rawH = bounds.outHeight
            if (rawW <= 0 || rawH <= 0) return null

            var sampleSize = 1
            while ((rawW / sampleSize) > MAX_SCREENSHOT_DIMENSION ||
                (rawH / sampleSize) > MAX_SCREENSHOT_DIMENSION
            ) {
                sampleSize *= 2
            }

            val decodeOpts = BitmapFactory.Options().apply {
                inSampleSize = sampleSize
                inPreferredConfig = Bitmap.Config.RGB_565
            }
            try {
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size, decodeOpts)
            } catch (_: OutOfMemoryError) {
                decodeOpts.inSampleSize = sampleSize * 2
                try {
                    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, decodeOpts)
                } catch (_: OutOfMemoryError) {
                    null
                }
            }
        } catch (_: OutOfMemoryError) {
            null
        } catch (_: Exception) {
            null
        }
    }

    private fun showScreenshotFullDialog() {
        val bmp = lastScreenshotBitmap ?: return
        if (bmp.isRecycled) return
        val preview = ImageView(this).apply {
            setImageBitmap(bmp)
            adjustViewBounds = true
            scaleType = ImageView.ScaleType.FIT_CENTER
            setPadding(16, 16, 16, 16)
        }
        AlertDialog.Builder(this)
            .setTitle(tvScreenshotTarget.text)
            .setView(preview)
            .setPositiveButton("Cerrar", null)
            .show()
    }

    private fun appendLog(text: String, isError: Boolean) {
        val entry = LogEntry(
            time = timeFormatter.format(Date()),
            text = text,
            isError = isError
        )
        recentLogs.addFirst(entry)
        while (recentLogs.size > MAX_LOG_ENTRIES) {
            recentLogs.removeLast()
        }
        renderLogs()
    }

    private fun renderLogs() {
        llLogContainer.removeAllViews()
        if (recentLogs.isEmpty()) {
            tvLogEmpty.visibility = View.VISIBLE
            return
        }
        tvLogEmpty.visibility = View.GONE
        val density = resources.displayMetrics.density
        val padV = (6 * density).toInt()
        for (entry in recentLogs) {
            val tv = TextView(this).apply {
                text = "[${entry.time}] ${entry.text}"
                textSize = 12f
                setPadding(0, padV, 0, padV)
                setTextColor(
                    ContextCompat.getColor(
                        this@MainActivity,
                        if (entry.isError) R.color.pill_red_text else R.color.text_secondary
                    )
                )
            }
            llLogContainer.addView(tv)
        }
    }

    private fun parseOptionalColor(colorOrHex: String): Int? {
        val cleaned = colorOrHex.trim().lowercase(Locale.US)
        if (cleaned.isBlank()) return null
        return when (cleaned) {
            "cyan" -> Color.parseColor("#06B6D4")
            "violet" -> Color.parseColor("#8B5CF6")
            "emerald" -> Color.parseColor("#10B981")
            "amber" -> Color.parseColor("#F59E0B")
            "rose" -> Color.parseColor("#F43F5E")
            "blue" -> Color.parseColor("#3B82F6")
            else -> try {
                Color.parseColor(colorOrHex.trim())
            } catch (_: Exception) {
                null
            }
        }
    }

    private fun confirmAndCancelPrint() {
        if (!configStore.isPaired()) {
            setStatus("Primero aplica la clave rápida en Ajustes para enviar \"Cancelar\".")
            return
        }
        val targetName = configStore.selectedPrinterName
        AlertDialog.Builder(this)
            .setTitle(R.string.confirm_cancel_title)
            .setMessage(getString(R.string.confirm_cancel_message, targetName))
            .setPositiveButton(R.string.confirm_cancel_positive) { _, _ ->
                triggerManualCommand("cancel", "Cancelar")
            }
            .setNegativeButton(R.string.confirm_cancel_negative, null)
            .show()
    }

    private fun confirmAndPauseAll() {
        if (!configStore.isPaired()) {
            setStatus("Primero aplica la clave rápida en Ajustes.")
            return
        }
        AlertDialog.Builder(this)
            .setTitle(R.string.confirm_pause_all_title)
            .setMessage(R.string.confirm_pause_all_message)
            .setPositiveButton(R.string.confirm_pause_all_positive) { _, _ ->
                val targets = livePrinters.filter { it.online }
                if (targets.isEmpty()) {
                    setStatus("No hay computadoras conectadas para pausar.")
                } else {
                    targets.forEach { printer ->
                        triggerManualCommand(
                            action = "pause_resume",
                            label = "Pausar TODAS · ${printer.printerName}",
                            targetIdOverride = printer.printerId
                        )
                    }
                }
            }
            .setNegativeButton(R.string.confirm_cancel_negative, null)
            .show()
    }

    private fun triggerManualCommand(
        action: String,
        label: String,
        targetIdOverride: String? = null,
        macroId: String? = null,
        macroLabel: String? = null,
        sequenceId: String? = null,
        sequenceLabel: String? = null
    ) {
        if (!configStore.isPaired()) {
            setStatus("Primero aplica la clave rápida en Ajustes para enviar \"$label\".")
            return
        }

        val targetId = targetIdOverride ?: configStore.selectedPrinterId
        if (targetId.isBlank() || targetId.equals(ConfigStore.ALL_PRINTERS_ID, ignoreCase = true)) {
            setStatus("Selecciona una impresora específica antes de enviar \"$label\".")
            return
        }
        val targetPrinter = livePrinters.firstOrNull { it.printerId == targetId }
        if (targetPrinter == null) {
            setStatus("La impresora seleccionada no aparece en esta sucursal. Actualiza la lista y vuelve a elegir.")
            return
        }
        if (!targetPrinter.online && !configStore.hasLanConfig()) {
            setStatus("El puente de ${targetPrinter.printerName} está desconectado. No se envió el comando.")
            return
        }
        if (targetPrinter.branchId.isNotBlank() && targetPrinter.branchId != configStore.branchId) {
            setStatus("La sucursal de destino no coincide con la autorización del teléfono.")
            return
        }
        val targetName = targetPrinter.printerName.ifBlank { configStore.selectedPrinterName }

        val commandId = UUID.randomUUID().toString()
        val sentAtMs = SystemClock.elapsedRealtime()
        recordCommandSentTime(commandId, sentAtMs)

        setStatus("Enviando \"$label\" a $targetName…")
        SupabaseBroadcaster.sendCommand(
            configStore = configStore,
            action = action,
            source = "android-button",
            targetPrinterId = targetId,
            targetBranchId = targetPrinter.branchId.ifBlank { configStore.branchId },
            targetDeviceId = targetPrinter.deviceId,
            macroId = macroId,
            macroLabel = macroLabel,
            sequenceId = sequenceId,
            sequenceLabel = sequenceLabel,
            commandId = commandId
        ) { ok, _, detail ->
            if (isFinishing || isDestroyed) return@sendCommand
            val httpMs = (SystemClock.elapsedRealtime() - sentAtMs).coerceAtLeast(1L)
            if (ok) {
                updateLatencyBadge(httpMs, isAck = false)
            }
            val msg = if (ok) {
                "Comando \"$label\" enviado a $targetName (${httpMs} ms). Esperando confirmación…"
            } else {
                pendingCommandSentAt.remove(commandId)
                if (action == "capture_screenshot") {
                    progressScreenshot.visibility = View.GONE
                    btnCaptureScreenshot.isEnabled = true
                }
                detail
            }
            setStatus(msg)
            appendLog(msg, isError = !ok)
        }
    }

    private fun recordCommandSentTime(commandId: String, sentAtMs: Long) {
        pendingCommandSentAt[commandId] = sentAtMs
        lastCommandSentAtMs = sentAtMs
        while (pendingCommandSentAt.size > MAX_PENDING_LATENCY_ENTRIES) {
            val oldestKey = pendingCommandSentAt.keys.firstOrNull() ?: break
            pendingCommandSentAt.remove(oldestKey)
        }
    }

    private fun updateLatencyBadge(latencyMs: Long, isAck: Boolean) {
        tvLatencyBadge.visibility = View.VISIBLE
        val prefix = if (isAck) "ACK" else "HTTP"
        tvLatencyBadge.text = "$prefix ${latencyMs} ms"
        when {
            latencyMs <= 450L -> {
                tvLatencyBadge.setBackgroundResource(R.drawable.bg_pill_connected)
                tvLatencyBadge.setTextColor(ContextCompat.getColor(this, R.color.pill_connected_text))
            }
            latencyMs <= 1200L -> {
                tvLatencyBadge.setBackgroundResource(R.drawable.bg_pill_amber)
                tvLatencyBadge.setTextColor(ContextCompat.getColor(this, R.color.pill_amber_text))
            }
            else -> {
                tvLatencyBadge.setBackgroundResource(R.drawable.bg_pill_red)
                tvLatencyBadge.setTextColor(ContextCompat.getColor(this, R.color.pill_red_text))
            }
        }
    }

    private enum class FeedbackVibration {
        SUCCESS,
        ERROR,
        ALERT_TRIPLE
    }

    private fun vibrateFeedback(mode: FeedbackVibration) {
        try {
            val effect = when (mode) {
                FeedbackVibration.SUCCESS ->
                    VibrationEffect.createOneShot(55L, VibrationEffect.DEFAULT_AMPLITUDE)
                FeedbackVibration.ERROR ->
                    VibrationEffect.createWaveform(longArrayOf(0L, 90L, 80L, 140L), -1)
                FeedbackVibration.ALERT_TRIPLE ->
                    VibrationEffect.createWaveform(longArrayOf(0L, 180L, 100L, 180L, 100L, 260L), -1)
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val manager = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
                manager?.defaultVibrator?.vibrate(effect)
            } else {
                @Suppress("DEPRECATION")
                val vibrator = getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
                vibrator?.vibrate(effect)
            }
        } catch (_: Exception) {
        }
    }

    private fun createAlertNotificationChannel() {
        val manager = getSystemService(NotificationManager::class.java) ?: return
        val channel = NotificationChannel(
            ALERT_CHANNEL_ID,
            getString(R.string.notification_alert_channel_name),
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = getString(R.string.notification_alert_channel_desc)
            enableVibration(true)
            vibrationPattern = longArrayOf(0L, 180L, 100L, 180L, 100L, 260L)
        }
        manager.createNotificationChannel(channel)
    }

    private fun showWatchdogNotification(alert: WatchdogAlert) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return
        }
        try {
            val openIntent = Intent(this, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val pendingIntent = PendingIntent.getActivity(
                this,
                5100,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val notification = NotificationCompat.Builder(this, ALERT_CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_notification_letop)
                .setContentTitle("⚠ ${alert.displayHeadline()}")
                .setContentText(alert.displayBody())
                .setStyle(NotificationCompat.BigTextStyle().bigText(alert.displayBody()))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)
                .build()

            val manager = getSystemService(NotificationManager::class.java)
            manager?.notify(ALERT_NOTIFICATION_ID, notification)
        } catch (_: Exception) {
        }
    }

    private fun openInCustomTab(url: String, statusOnOpen: String = "") {
        val uri = Uri.parse(url)
        try {
            val darkParams = CustomTabColorSchemeParams.Builder()
                .setToolbarColor(ContextCompat.getColor(this, R.color.bg_deep))
                .build()
            val customTabsIntent = CustomTabsIntent.Builder()
                .setDefaultColorSchemeParams(darkParams)
                .setShowTitle(true)
                .build()
            customTabsIntent.launchUrl(this, uri)
            if (statusOnOpen.isNotBlank()) setStatus(statusOnOpen)
            return
        } catch (_: Exception) {
        }
        try {
            startActivity(Intent(Intent.ACTION_VIEW, uri))
            if (statusOnOpen.isNotBlank()) setStatus(statusOnOpen)
        } catch (_: ActivityNotFoundException) {
            setStatus("No se encontró un navegador instalado.")
        } catch (_: Exception) {
            setStatus("No se pudo abrir el enlace.")
        }
    }

    private fun openSuiteRoute(routePath: String) {
        val base = configStore.webUrl.trim().trimEnd('/').ifBlank { "https://visualcorp-suite.vercel.app" }
        val cleanPath = if (routePath.startsWith("/")) routePath else "/$routePath"
        openInCustomTab("$base$cleanPath", "Abriendo Visual Corp Suite…")
    }

    private fun openWebController() {
        val rawUrl = etWebUrl.text.toString().trim()
        if (rawUrl.isEmpty()) {
            setStatus("Ingresa la URL del mando visual web de Visual Corp.")
            return
        }

        val normalizedUrl = if (
            rawUrl.startsWith("https://", ignoreCase = true) ||
            rawUrl.startsWith("http://", ignoreCase = true)
        ) {
            rawUrl
        } else {
            "https://$rawUrl"
        }

        configStore.webUrl = normalizedUrl
        etWebUrl.setText(normalizedUrl)
        openInCustomTab(normalizedUrl, "Abriendo mando visual en navegador…")
    }

    private fun refreshConfigUi() {
        val paired = configStore.isPaired()
        cardUnpairedGoogleSignIn.visibility = if (paired) View.GONE else View.VISIBLE
        btnSignOut.visibility = if (paired) View.VISIBLE else View.GONE

        if (paired) {
            tvPairBadge.text = if (configStore.isGoogleStaffMode()) {
                "Google Staff · sucursal"
            } else {
                "Sucursal autorizada"
            }
            tvPairBadge.setTextColor(ContextCompat.getColor(this, R.color.brand_cyan_soft))
            if (!VolumeTriggerService.isRunning) {
                setStatus("Autorizado en canal privado de sucursal.")
            }
        } else if (configStore.hasPendingEnrollment()) {
            tvPairBadge.text = "Autorizando…"
            tvPairBadge.setTextColor(ContextCompat.getColor(this, R.color.brand_cyan_soft))
            setStatus("Solicitud de autorización pendiente.")
        } else {
            tvPairBadge.text = getString(R.string.pair_status_empty)
            tvPairBadge.setTextColor(ContextCompat.getColor(this, R.color.text_secondary))
            setStatus(getString(R.string.status_ready))
        }

        if (configStore.organizationId.isNotEmpty() && etOrgId.text.isNullOrBlank()) {
            etOrgId.setText(configStore.organizationId)
        }
        if (configStore.branchId.isNotEmpty() && etBranchId.text.isNullOrBlank()) {
            etBranchId.setText(configStore.branchId)
        }
        if (configStore.webUrl.isNotEmpty() && etWebUrl.text.isNullOrBlank()) {
            etWebUrl.setText(configStore.webUrl)
        }
        if (configStore.operatorName.isNotEmpty() && etOperatorName.text.isNullOrBlank()) {
            etOperatorName.setText(configStore.operatorName)
        }
        if (configStore.lanHost.isNotEmpty() && etLanHost.text.isNullOrBlank()) {
            etLanHost.setText(configStore.lanHost)
        }
        if (configStore.lanToken.isNotEmpty() && etLanToken.text.isNullOrBlank()) {
            etLanToken.setText(configStore.lanToken)
        }

        suppressTtsSwitchEvents = true
        switchTtsEnabled.isChecked = configStore.ttsEnabled
        suppressTtsSwitchEvents = false
        refreshGestureButtonLabels()
    }

    private fun startGoogleSignIn() {
        val randomBytes = ByteArray(32)
        SecureRandom().nextBytes(randomBytes)
        val flags = Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP
        val codeVerifier = Base64.encodeToString(randomBytes, flags)
        val digest = MessageDigest.getInstance("SHA-256").digest(codeVerifier.toByteArray(Charsets.US_ASCII))
        val codeChallenge = Base64.encodeToString(digest, flags)
        configStore.pendingPkceVerifier = codeVerifier

        val baseWeb = configStore.webUrl.trim().trimEnd('/').ifBlank { "https://visualcorp-suite.vercel.app" }
        val redirectUrl = "$baseWeb/mobile-auth-callback.html"

        val authUrl = Uri.parse("${configStore.supabaseUrl}/auth/v1/authorize")
            .buildUpon()
            .appendQueryParameter("provider", "google")
            .appendQueryParameter("prompt", "select_account")
            .appendQueryParameter("redirect_to", redirectUrl)
            .appendQueryParameter("code_challenge", codeChallenge)
            .appendQueryParameter("code_challenge_method", "S256")
            .build()

        openInCustomTab(authUrl.toString(), "Abriendo Google para iniciar sesión…")
    }

    private fun confirmAndSignOut() {
        AlertDialog.Builder(this)
            .setTitle("¿Cerrar sesión en este teléfono?")
            .setMessage("Se cerrará la sesión actual para que puedas volver a entrar con otra cuenta de Google o código.")
            .setPositiveButton("Sí, salir") { _, _ ->
                configStore.clearAuthSession()
                realtimeClient.disconnect()
                livePrinters = emptyList()
                artItems = emptyList()
                artNotifications = emptyList()
                renderAllPrinterViews()
                renderArtQueueUi()
                renderArtNotificationsUi()
                refreshConfigUi()
                selectTab(MainTab.MANDO)
                setStatus("Sesión cerrada. Inicia con Google cuando estés listo.")
            }
            .setNegativeButton(R.string.confirm_cancel_negative, null)
            .show()
    }

    private fun handleIncomingIntent(intent: Intent?) {
        val triggerVer = intent?.getStringExtra("trigger_install_update").orEmpty().trim()
        if (triggerVer.isNotEmpty()) {
            intent?.removeExtra("trigger_install_update")
            val cachedFile = AppUpdater.getDownloadedApkForVersion(this, triggerVer)
            if (cachedFile != null) {
                val info = UpdateInfo(triggerVer, "", "")
                availableUpdate = info
                installAvailableUpdate(info)
            } else {
                checkForUpdates(silent = false)
            }
        }
        if (intent?.getStringExtra("open_tab") == "taller") {
            intent.removeExtra("open_tab")
            selectTab(MainTab.TALLER)
        }
        val data = intent?.data ?: return
        val scheme = data.scheme.orEmpty().lowercase(Locale.ROOT)
        if (scheme == "vc-lan") {
            intent.data = null
            if (configStore.importLanQrUri(data.toString())) {
                etLanHost.setText(configStore.lanHost)
                etLanToken.setText(configStore.lanToken)
                renderAllPrinterViews()
                setStatus("PC LAN configurada: ${configStore.lanHost}")
                appendLog("LAN directa configurada desde QR (${configStore.lanHost}).", isError = false)
            } else {
                setStatus("El QR LAN no contiene una dirección o token válido.")
            }
            return
        }

        if (scheme == "visualcorp-remote" && data.host.equals("auth", ignoreCase = true)) {
            intent.data = null
            val oauthError = data.getQueryParameter("error_description")
                ?: data.getQueryParameter("error")
                ?: ""
            if (oauthError.isNotBlank()) {
                setStatus("Inicio con Google cancelado: $oauthError")
                appendLog("Error OAuth Google: $oauthError", isError = true)
                return
            }
            val code = data.getQueryParameter("code")?.trim().orEmpty()
            val verifier = configStore.pendingPkceVerifier
            if (code.isBlank() || verifier.isBlank()) {
                setStatus("No se recibió código PKCE válido de Google.")
                return
            }
            btnGoogleSignIn.isEnabled = false
            btnMandoGoogleSignIn.isEnabled = false
            setStatus("Completando acceso con Google y buscando tu sucursal…")
            DeviceEnrollmentClient.exchangeGooglePkceAndDiscoverScope(
                configStore = configStore,
                authCode = code,
                codeVerifier = verifier
            ) { ok, detail ->
                mainHandler.post {
                    if (isFinishing || isDestroyed) return@post
                    btnGoogleSignIn.isEnabled = true
                    btnMandoGoogleSignIn.isEnabled = true
                    if (ok) {
                        hasReceivedLiveSnapshot = false
                        etOrgId.setText(configStore.organizationId)
                        etBranchId.setText(configStore.branchId)
                        refreshConfigUi()
                        realtimeClient.connect()
                        ImpresorasWidgetProvider.refreshAllWidgets(this)
                        setStatus(detail)
                        appendLog(detail, isError = false)
                    } else {
                        setStatus(detail)
                        appendLog(detail, isError = true)
                    }
                }
            }
        }
    }

    private fun discoverLanBridges() {
        btnDiscoverLan.isEnabled = false
        setStatus("Buscando PCs de impresión en Wi‑Fi local…")
        LanDiscoveryClient.discover { bridges ->
            if (isFinishing || isDestroyed) return@discover
            btnDiscoverLan.isEnabled = true
            if (bridges.isEmpty()) {
                setStatus("No se encontraron PCs en el Wi‑Fi local. Verifica que el servidor LAN esté activo en Windows.")
                appendLog("Búsqueda LAN Wi-Fi sin resultados.", isError = false)
                return@discover
            }
            val labels = bridges.map { it.displayTitle() }.toTypedArray()
            AlertDialog.Builder(this)
                .setTitle("PCs encontradas en Wi‑Fi (${bridges.size})")
                .setItems(labels) { _, which ->
                    val chosen = bridges[which]
                    val host = "${chosen.ip}:${chosen.lanPort}"
                    configStore.lanHost = host
                    etLanHost.setText(host)
                    renderAllPrinterViews()
                    val msg = "IP LAN seleccionada: $host (${chosen.printerName.ifBlank { chosen.hostname }})."
                    setStatus(msg)
                    appendLog(msg, isError = false)
                }
                .setNegativeButton(R.string.confirm_cancel_negative, null)
                .show()
        }
    }

    private fun syncSwitchState(running: Boolean) {
        suppressSwitchEvents = true
        switchVolumeTrigger.isChecked = running
        suppressSwitchEvents = false
    }

    private fun setStatus(text: String) {
        tvStatus.text = text
    }

    private fun showCachedReadyUpdateIfAny() {
        val ready = AppUpdater.getLatestReadyDownloadedApk(this) ?: return
        val ver = ready.first
        if (bannerDismissedVersion == ver) return
        if (availableUpdate == null) {
            availableUpdate = UpdateInfo(ver, "", "Descargada y verificada en segundo plano.")
        }
        tvBannerUpdateText.text = "v$ver lista para instalar"
        btnInstallUpdate.text = "Instalar v$ver (lista)"
        btnInstallUpdate.visibility = View.VISIBLE
        bannerAppUpdate.visibility = View.VISIBLE
    }

    private fun setUpdateFeedback(text: String, showSnackbar: Boolean = false) {
        setStatus(text)
        if (::tvUpdateStatus.isInitialized) {
            tvUpdateStatus.text = text
        }
        if (showSnackbar && ::bottomNavBar.isInitialized) {
            Snackbar.make(bottomNavBar, text, Snackbar.LENGTH_SHORT).show()
        }
    }

    private fun checkForUpdates(silent: Boolean) {
        if (!silent) {
            setUpdateFeedback("Buscando actualizaciones…")
        }
        btnCheckUpdate.isEnabled = false
        AppUpdater.checkForUpdate(this) { info, error ->
            if (isFinishing || isDestroyed) return@checkForUpdate
            btnCheckUpdate.isEnabled = true
            if (info != null) {
                availableUpdate = info
                val alreadyDownloaded = AppUpdater.getDownloadedApkForVersion(this, info.latestVersion) != null
                btnInstallUpdate.text = if (alreadyDownloaded) {
                    "Instalar v${info.latestVersion} (lista)"
                } else {
                    getString(R.string.btn_install_update, info.latestVersion)
                }
                btnInstallUpdate.visibility = View.VISIBLE
                if (alreadyDownloaded) {
                    if (bannerDismissedVersion != info.latestVersion) {
                        tvBannerUpdateText.text = "v${info.latestVersion} lista para instalar"
                        bannerAppUpdate.visibility = View.VISIBLE
                    }
                    setUpdateFeedback("v${info.latestVersion} lista para instalar en 1 toque.", showSnackbar = !silent)
                } else if (configStore.autoUpdateEnabled) {
                    setUpdateFeedback("Descargando v${info.latestVersion} en segundo plano…", showSnackbar = !silent)
                    AppUpdater.downloadApkSilentlyAsync(this, info) { file ->
                        if (isFinishing || isDestroyed) return@downloadApkSilentlyAsync
                        if (file != null) {
                            btnInstallUpdate.text = "Instalar v${info.latestVersion} (lista)"
                            if (bannerDismissedVersion != info.latestVersion) {
                                tvBannerUpdateText.text = "v${info.latestVersion} lista para instalar"
                                bannerAppUpdate.visibility = View.VISIBLE
                            }
                            setUpdateFeedback("v${info.latestVersion} descargada y verificada. Toca Actualizar.")
                        } else {
                            setUpdateFeedback("v${info.latestVersion} disponible. Toca Descargar e instalar.")
                        }
                    }
                } else {
                    setUpdateFeedback("Nueva versión disponible: v${info.latestVersion}.", showSnackbar = !silent)
                }
            } else {
                availableUpdate = null
                btnInstallUpdate.visibility = View.GONE
                bannerAppUpdate.visibility = View.GONE
                if (!silent) {
                    val msg = error ?: "Ya tienes la última versión instalada (v${AppUpdater.getInstalledVersion(this)})."
                    setUpdateFeedback(msg, showSnackbar = true)
                }
            }
        }
    }

    private fun showUpdateConfirmDialog() {
        val update = availableUpdate ?: return
        if (updateDownloading) return

        val sizeText = if (update.assetSizeBytes > 0L) {
            val mb = update.assetSizeBytes / (1024.0 * 1024.0)
            String.format("Tamaño aproximado: %.1f MB\n\n", mb)
        } else {
            ""
        }
        val notes = update.releaseNotes.ifBlank { "Mejoras de estabilidad y nuevas funciones para Visual Corp Control." }

        AlertDialog.Builder(this)
            .setTitle(getString(R.string.confirm_update_title, update.latestVersion))
            .setMessage("${sizeText}$notes")
            .setPositiveButton(R.string.confirm_update_positive) { _, _ ->
                installAvailableUpdate(update)
            }
            .setNegativeButton(R.string.confirm_update_negative, null)
            .show()
    }

    private fun installAvailableUpdate(update: UpdateInfo) {
        if (updateDownloading) return

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
            pendingInstallUpdate = update
            setStatus("Autoriza \"Instalar apps desconocidas\"; al volver se abrirá el instalador automáticamente.")
            try {
                val intent = Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:$packageName")
                )
                startActivity(intent)
            } catch (_: Exception) {
            }
            return
        }

        val cached = AppUpdater.getDownloadedApkForVersion(this, update.latestVersion)
        if (cached != null) {
            setStatus("Abriendo instalador v${update.latestVersion}…")
            if (!AppUpdater.launchInstallerForFile(this, cached)) {
                setStatus("APK listo, pero no se pudo abrir el instalador de Android.")
            }
            return
        }

        updateDownloading = true
        btnInstallUpdate.isEnabled = false
        btnCheckUpdate.isEnabled = false
        progressUpdate.visibility = View.VISIBLE
        progressUpdate.progress = 0
        setUpdateFeedback("Descargando v${update.latestVersion} (0%)…")

        AppUpdater.downloadAndInstall(
            context = this,
            downloadUrl = update.downloadUrl,
            version = update.latestVersion,
            onProgress = { pct ->
                if (isFinishing || isDestroyed) return@downloadAndInstall
                progressUpdate.progress = pct
                setUpdateFeedback(
                    if (pct < 100) {
                        "Descargando actualización v${update.latestVersion} ($pct%)…"
                    } else {
                        "Descarga completa. Abriendo instalador de Android…"
                    }
                )
                if (pct >= 100) {
                    updateDownloading = false
                    btnInstallUpdate.isEnabled = true
                    btnCheckUpdate.isEnabled = true
                    progressUpdate.visibility = View.GONE
                }
            },
            onError = { err ->
                if (isFinishing || isDestroyed) return@downloadAndInstall
                updateDownloading = false
                btnInstallUpdate.isEnabled = true
                btnCheckUpdate.isEnabled = true
                progressUpdate.visibility = View.GONE
                setUpdateFeedback(err, showSnackbar = true)
            }
        )
    }

    private fun setArtSkeletonVisible(show: Boolean) {
        if (!::llArtQueueSkeleton.isInitialized) return
        llArtQueueSkeleton.visibility = if (show) View.VISIBLE else View.GONE
        if (show && !skeletonAnimRunning) {
            skeletonAnimRunning = true
            llArtQueueSkeleton.animate().alpha(0.45f).setDuration(600L).withEndAction {
                if (skeletonAnimRunning && llArtQueueSkeleton.visibility == View.VISIBLE) {
                    llArtQueueSkeleton.animate().alpha(1f).setDuration(600L).withEndAction {
                        skeletonAnimRunning = false
                        if (llArtQueueSkeleton.visibility == View.VISIBLE) setArtSkeletonVisible(true)
                    }.start()
                } else {
                    skeletonAnimRunning = false
                }
            }.start()
        } else if (!show) {
            skeletonAnimRunning = false
            llArtQueueSkeleton.animate().cancel()
            llArtQueueSkeleton.alpha = 1f
        }
    }

    private fun setupArtQueueRecycler() {
        artQueueAdapter = ArtQueueAdapter(
            configStore = configStore,
            onClickItem = { showArtZoomDialog(it) },
            onApproveItem = { approveArtQuick(it) },
            onReturnItem = { showArtReviewRejectDialog(it) }
        )
        rvArtQueue.layoutManager = LinearLayoutManager(this)
        rvArtQueue.adapter = artQueueAdapter

        val greenBg = ColorDrawable(ContextCompat.getColor(this, R.color.brand_green))
        val amberBg = ColorDrawable(ContextCompat.getColor(this, R.color.brand_amber))
        val checkIcon = ContextCompat.getDrawable(this, R.drawable.ic_check_circle)
        val undoIcon = ContextCompat.getDrawable(this, R.drawable.ic_undo_return)

        val touchHelper = ItemTouchHelper(object : ItemTouchHelper.SimpleCallback(0, ItemTouchHelper.LEFT or ItemTouchHelper.RIGHT) {
            override fun getSwipeDirs(recyclerView: RecyclerView, viewHolder: RecyclerView.ViewHolder): Int {
                val pos = viewHolder.bindingAdapterPosition
                return if (artQueueAdapter.getItemAtForSwipe(pos) != null) super.getSwipeDirs(recyclerView, viewHolder) else 0
            }

            override fun onMove(rv: RecyclerView, vh: RecyclerView.ViewHolder, target: RecyclerView.ViewHolder): Boolean = false

            override fun onSwiped(viewHolder: RecyclerView.ViewHolder, direction: Int) {
                val pos = viewHolder.bindingAdapterPosition
                val item = artQueueAdapter.getItemAtForSwipe(pos)
                artQueueAdapter.notifyItemChanged(pos)
                if (item == null) return
                if (direction == ItemTouchHelper.RIGHT) {
                    viewHolder.itemView.performHapticFeedback(HapticFeedbackConstants.CONFIRM)
                    approveArtQuick(item)
                } else if (direction == ItemTouchHelper.LEFT) {
                    viewHolder.itemView.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
                    showArtReviewRejectDialog(item)
                }
            }

            override fun onChildDraw(
                c: Canvas,
                recyclerView: RecyclerView,
                viewHolder: RecyclerView.ViewHolder,
                dX: Float,
                dY: Float,
                actionState: Int,
                isCurrentlyActive: Boolean
            ) {
                val v = viewHolder.itemView
                val iconMargin = (20 * resources.displayMetrics.density).toInt()
                val iconSize = (24 * resources.displayMetrics.density).toInt()
                val iconTop = v.top + (v.height - iconSize) / 2
                if (dX > 0) {
                    greenBg.setBounds(v.left, v.top, (v.left + dX).toInt(), v.bottom)
                    greenBg.draw(c)
                    checkIcon?.setTint(Color.WHITE)
                    checkIcon?.setBounds(v.left + iconMargin, iconTop, v.left + iconMargin + iconSize, iconTop + iconSize)
                    checkIcon?.draw(c)
                } else if (dX < 0) {
                    amberBg.setBounds((v.right + dX).toInt(), v.top, v.right, v.bottom)
                    amberBg.draw(c)
                    undoIcon?.setTint(Color.WHITE)
                    undoIcon?.setBounds(v.right - iconMargin - iconSize, iconTop, v.right - iconMargin, iconTop + iconSize)
                    undoIcon?.draw(c)
                }
                super.onChildDraw(c, recyclerView, viewHolder, dX, dY, actionState, isCurrentlyActive)
            }
        })
        touchHelper.attachToRecyclerView(rvArtQueue)
    }

    private fun approveArtQuick(item: ArtQueueItem) {
        val nextStatus = if (item.reviewStatus == "approved") "none" else "approved"
        val author = configStore.operatorName.ifBlank { "Móvil" }
        ArtQueueClient.updateArtReview(configStore, item, "status", status = nextStatus, author = author) { ok, updated, err ->
            if (ok && updated != null) {
                replaceArtItemLocally(updated)
                val msg = if (nextStatus == "approved") "Arte aprobado: ${item.jobTitle.ifBlank { item.fileName }}" else "Aprobación removida"
                Snackbar.make(bottomNavBar, msg, Snackbar.LENGTH_SHORT).show()
            } else {
                Snackbar.make(bottomNavBar, "Error al aprobar: $err", Snackbar.LENGTH_SHORT).show()
            }
        }
    }

    private fun refreshArtQueueAndNotifications() {
        if (!configStore.isPaired()) {
            val offlineItems = ArtQueueClient.loadCachedVault()
            swipeTaller.isRefreshing = false
            setArtSkeletonVisible(false)
            if (offlineItems.isNotEmpty()) {
                artItems = offlineItems
                renderArtQueueUi()
            }
            return
        }
        if (artItems.isEmpty()) setArtSkeletonVisible(true)
        ArtQueueClient.fetchArtQueue(configStore) { ok, list, err ->
            if (isFinishing || isDestroyed) return@fetchArtQueue
            swipeTaller.isRefreshing = false
            setArtSkeletonVisible(false)
            if (ok) {
                artItems = list
                renderArtQueueUi()
                if (err.isNotBlank()) {
                    tvArtQueueSummary.text = "$err · ${tvArtQueueSummary.text}"
                }
            } else if (err.isNotBlank()) {
                tvArtQueueSummary.text = err
            }
        }
        ArtQueueClient.fetchNotifications(configStore) { notifs ->
            if (isFinishing || isDestroyed) return@fetchNotifications
            val fresh = notifs.filter { it.readAt.isBlank() && !seenArtNotificationIds.contains(it.id) }
            notifs.forEach { seenArtNotificationIds.add(it.id) }
            artNotifications = notifs
            fresh.firstOrNull()?.let { showArtQueuePushNotification(it) }
            renderArtNotificationsUi()
        }
    }

    private fun renderArtNotificationsUi() {
        val unread = artNotifications.filter { it.readAt.isBlank() }
        if (unread.isEmpty()) {
            cardArtNotifications.visibility = View.GONE
            return
        }
        cardArtNotifications.visibility = View.VISIBLE
        if (artNotifsCollapsed) {
            tvArtNotificationsText.text = "Avisos minimizados (${unread.size} sin leer)"
            tvArtNotificationsText.maxLines = 1
            btnArtToggleNotifs.text = "Expandir"
        } else {
            tvArtNotificationsText.maxLines = 8
            tvArtNotificationsText.text = unread.take(3).joinToString("\n") { "• ${it.title}: ${it.message}" }
            btnArtToggleNotifs.text = "Minimizar"
        }
    }

    private fun refreshFlotaTab() {
        if (!configStore.isPaired()) {
            swipeFlota.isRefreshing = false
            tvFlotaSummary.text = "Inicia sesión para ver la flota de PCs"
            return
        }
        tvFlotaSummary.text = "Cargando estaciones y métricas en vivo…"
        FleetAdminClient.fetchExecutiveSummary(configStore) { summary ->
            if (isFinishing || isDestroyed) return@fetchExecutiveSummary
            if (summary.ok) {
                tvExecSales.text = "${summary.salesCount} (\$${String.format(Locale.US, "%.2f", summary.salesTotal)})"
                tvExecCollected.text = "\$${String.format(Locale.US, "%.2f", summary.paidToday)}"
                tvExecPendingArts.text = "${summary.artPending} (${summary.artUrgent} urg)"
                tvExecOnlinePcs.text = summary.onlinePcs.toString()
            } else if (summary.message.isNotBlank()) {
                tvExecSales.text = "Admin"
                tvExecCollected.text = "—"
            }
        }
        FleetAdminClient.fetchFleetNodes(configStore) { ok, nodes, err ->
            if (isFinishing || isDestroyed) return@fetchFleetNodes
            swipeFlota.isRefreshing = false
            if (!ok) {
                tvFlotaSummary.text = err.ifBlank { "No se pudo cargar la flota." }
                return@fetchFleetNodes
            }
            val onlineCount = nodes.count { it.online }
            tvFlotaSummary.text = "$onlineCount/${nodes.size} PCs en línea · Control remoto listo"
            renderFlotaNodes(nodes)
        }
    }

    private fun renderFlotaNodes(nodes: List<FleetPcNode>) {
        llFlotaContainer.removeAllViews()
        if (nodes.isEmpty()) {
            tvFlotaEmpty.visibility = View.VISIBLE
            return
        }
        tvFlotaEmpty.visibility = View.GONE
        val dp = resources.displayMetrics.density

        for (node in nodes) {
            val card = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setBackgroundResource(R.drawable.bg_printer_card)
                setPadding((12 * dp).toInt(), (12 * dp).toInt(), (12 * dp).toInt(), (12 * dp).toInt())
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply { bottomMargin = (10 * dp).toInt() }
            }

            val headRow = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
            }
            val tvTitle = TextView(this).apply {
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
                text = node.displayName
                setTextColor(ContextCompat.getColor(this@MainActivity, R.color.text_primary))
                textSize = 14.5f
                setTypeface(null, Typeface.BOLD)
            }
            val tvBadge = TextView(this).apply {
                text = if (node.online) "En línea" else "Offline"
                textSize = 11f
                setTypeface(null, Typeface.BOLD)
                setPadding((8 * dp).toInt(), (3 * dp).toInt(), (8 * dp).toInt(), (3 * dp).toInt())
                setBackgroundResource(if (node.online) R.drawable.bg_pill_connected else R.drawable.bg_pill_neutral)
                setTextColor(
                    ContextCompat.getColor(
                        this@MainActivity,
                        if (node.online) R.color.pill_connected_text else R.color.text_secondary
                    )
                )
            }
            headRow.addView(tvTitle)
            headRow.addView(tvBadge)
            card.addView(headRow)

            val metaParts = listOfNotNull(
                node.assignedPerson.takeIf { it.isNotBlank() },
                node.assignedArea.takeIf { it.isNotBlank() },
                node.bridgeVersion.takeIf { it.isNotBlank() }?.let { "v$it" },
                node.lanIp.takeIf { it.isNotBlank() }?.let { "LAN $it" },
                node.tailscaleIp.takeIf { it.isNotBlank() }?.let { "TS $it" }
            )
            if (metaParts.isNotEmpty()) {
                val tvMeta = TextView(this).apply {
                    text = metaParts.joinToString(" · ")
                    setTextColor(ContextCompat.getColor(this@MainActivity, R.color.text_secondary))
                    textSize = 11.5f
                    setPadding(0, (4 * dp).toInt(), 0, 0)
                }
                card.addView(tvMeta)
            }

            val sysParts = listOfNotNull(
                node.cpuPercent?.let { "CPU $it%" },
                node.ramPercent?.let { "RAM $it%" },
                node.diskFreeGb?.let { "C: ${String.format(Locale.US, "%.1f", it)} GB" },
                if (node.mountedDrives.isNotEmpty()) "Discos: ${node.mountedDrives.joinToString(", ")}" else "Sin discos montados"
            )
            val tvSys = TextView(this).apply {
                text = sysParts.joinToString(" · ")
                setTextColor(ContextCompat.getColor(this@MainActivity, R.color.brand_cyan_soft))
                textSize = 11f
                setPadding(0, (3 * dp).toInt(), 0, (6 * dp).toInt())
            }
            card.addView(tvSys)

            val actionsScroll = HorizontalScrollView(this).apply {
                isHorizontalScrollBarEnabled = false
            }
            val actionsRow = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
            }

            fun addActionBtn(label: String, strokeColorRes: Int, onClick: (MaterialButton) -> Unit) {
                val btn = MaterialButton(
                    this,
                    null,
                    com.google.android.material.R.attr.materialButtonOutlinedStyle
                ).apply {
                    layoutParams = LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                        (38 * dp).toInt()
                    ).apply { marginEnd = (6 * dp).toInt() }
                    text = label
                    isAllCaps = false
                    textSize = 11.5f
                    setTextColor(ContextCompat.getColor(this@MainActivity, R.color.text_primary))
                    strokeColor = ColorStateList.valueOf(ContextCompat.getColor(this@MainActivity, strokeColorRes))
                    strokeWidth = (1 * dp).toInt().coerceAtLeast(1)
                    cornerRadius = (10 * dp).toInt()
                    setOnClickListener { onClick(this) }
                }
                actionsRow.addView(btn)
            }

            addActionBtn("PowerShell", R.color.brand_blue) {
                showRemotePsDialog(node)
            }
            addActionBtn("Mensaje", R.color.bg_card_border) {
                showSendFleetMessageDialog(node)
            }
            if (node.linkedTargetId.isNotBlank() && node.linkedPrinterAssetId.isNotBlank()) {
                addActionBtn("1-Clic SMB", R.color.brand_cyan_soft) { btn ->
                    btn.isEnabled = false
                    val p = JSONObject().put("includeRustDesk", true).put("forceMigrate", false)
                    FleetAdminClient.sendAdminCommand(
                        configStore, node.linkedTargetId, node.linkedPrinterAssetId, node.deviceId, "one_click_setup", p
                    ) { _, msg ->
                        btn.isEnabled = true
                        setStatus(msg)
                        appendLog(msg, isError = false)
                    }
                }
                addActionBtn("Actualizar App", R.color.brand_green) { btn ->
                    btn.isEnabled = false
                    FleetAdminClient.sendAdminCommand(
                        configStore, node.linkedTargetId, node.linkedPrinterAssetId, node.deviceId, "trigger_update"
                    ) { _, msg ->
                        btn.isEnabled = true
                        setStatus(msg)
                        appendLog(msg, isError = false)
                    }
                }
                addActionBtn("Cola W:", R.color.brand_magenta) { btn ->
                    btn.isEnabled = false
                    val p = JSONObject().put("artQueueDirPath", "W:\\").put("artQueueWorkerEnabled", true)
                    FleetAdminClient.sendAdminCommand(
                        configStore, node.linkedTargetId, node.linkedPrinterAssetId, node.deviceId, "configure_bridge", p
                    ) { _, msg ->
                        btn.isEnabled = true
                        setStatus(msg)
                        appendLog(msg, isError = false)
                    }
                }
            }

            actionsScroll.addView(actionsRow)
            card.addView(actionsScroll)
            llFlotaContainer.addView(card)
        }
    }

    private fun showRemotePsDialog(node: FleetPcNode) {
        val options = FleetAdminClient.PRESETS.map { it.label }.toMutableList()
        options.add("Escribir comando PowerShell personalizado…")
        AlertDialog.Builder(this)
            .setTitle("PowerShell Admin → ${node.displayName}")
            .setItems(options.toTypedArray()) { _, which ->
                if (which < FleetAdminClient.PRESETS.size) {
                    val preset = FleetAdminClient.PRESETS[which]
                    executeAndWatchRemotePs(node, preset.title, preset.scriptBody, preset.runAsAdmin)
                } else {
                    val input = EditText(this).apply {
                        hint = "Ej. Get-SmbMapping; tailscale status"
                        inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE
                        minLines = 3
                    }
                    AlertDialog.Builder(this)
                        .setTitle("Comando personalizado → ${node.displayName}")
                        .setView(input)
                        .setPositiveButton("Ejecutar Admin") { _, _ ->
                            val cmd = input.text.toString().trim()
                            if (cmd.isNotBlank()) {
                                executeAndWatchRemotePs(node, "PowerShell móvil", cmd, true)
                            }
                        }
                        .setNegativeButton(R.string.confirm_cancel_negative, null)
                        .show()
                }
            }
            .setNegativeButton(R.string.confirm_cancel_negative, null)
            .show()
    }

    private fun executeAndWatchRemotePs(node: FleetPcNode, title: String, scriptBody: String, runAsAdmin: Boolean) {
        setStatus("Enviando \"$title\" a ${node.displayName}…")
        FleetAdminClient.dispatchRemoteScript(configStore, node.deviceId, title, scriptBody, runAsAdmin) { ok, scriptId, msg ->
            if (isFinishing || isDestroyed) return@dispatchRemoteScript
            setStatus(msg)
            appendLog(msg, isError = !ok)
            if (!ok || scriptId.isBlank()) return@dispatchRemoteScript

            val outputTv = TextView(this).apply {
                text = "Esperando ejecución en ${node.displayName}…"
                textSize = 12f
                typeface = Typeface.MONOSPACE
                setPadding(24, 16, 24, 16)
            }
            val dialog = AlertDialog.Builder(this)
                .setTitle("${node.displayName} · $title")
                .setView(ScrollView(this).apply { addView(outputTv) })
                .setPositiveButton("Cerrar", null)
                .create()
            dialog.show()

            fun pollAttempt(attempt: Int) {
                if (!dialog.isShowing || isFinishing || isDestroyed) return
                FleetAdminClient.pollRemoteScript(configStore, scriptId) { pOk, res, pErr ->
                    if (!dialog.isShowing || isFinishing || isDestroyed) return@pollRemoteScript
                    if (!pOk || res == null) {
                        outputTv.text = "Error consultando resultado: $pErr"
                        return@pollRemoteScript
                    }
                    val done = res.status in setOf("completed", "failed", "timeout")
                    if (done) {
                        val out = buildString {
                            append("Estado: ${res.status} (código ${res.exitCode ?: "--"})\n\n")
                            if (res.stdout.isNotBlank()) append("=== STDOUT ===\n${res.stdout}\n\n")
                            if (res.stderr.isNotBlank()) append("=== STDERR ===\n${res.stderr}")
                        }
                        outputTv.text = out.trim()
                        refreshFlotaTab()
                    } else if (attempt < 16) {
                        outputTv.text = "Ejecutando en ${node.displayName} (${res.status}) · intento ${attempt + 1}…"
                        mainHandler.postDelayed({ pollAttempt(attempt + 1) }, 2500L)
                    } else {
                        outputTv.text = "Sigue en ejecución (${res.status}). Actualiza Flota en unos segundos."
                    }
                }
            }
            mainHandler.postDelayed({ pollAttempt(0) }, 2000L)
        }
    }

    private fun showSendFleetMessageDialog(node: FleetPcNode) {
        val input = EditText(this).apply {
            hint = "Escribe el aviso para ${node.displayName}…"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
        }
        AlertDialog.Builder(this)
            .setTitle("Enviar mensaje → ${node.displayName}")
            .setView(input)
            .setPositiveButton("Enviar") { _, _ ->
                val text = input.text.toString().trim()
                if (text.isNotBlank()) {
                    FleetAdminClient.sendFleetMessage(configStore, node.deviceId, node.displayName, text) { ok, detail ->
                        setStatus(detail)
                        appendLog(detail, isError = !ok)
                    }
                }
            }
            .setNegativeButton(R.string.confirm_cancel_negative, null)
            .show()
    }

    private fun showArtQueuePushNotification(n: ArtNotificationItem) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED
            if (!granted) return
        }
        try {
            val openIntent = Intent(this, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val pendingIntent = PendingIntent.getActivity(
                this,
                5200 + (n.id % 500).toInt(),
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val notification = NotificationCompat.Builder(this, ALERT_CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_notification_letop)
                .setContentTitle(n.title)
                .setContentText(n.message)
                .setStyle(NotificationCompat.BigTextStyle().bigText(n.message))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(pendingIntent)
                .build()
            getSystemService(NotificationManager::class.java)?.notify(5200 + (n.id % 500).toInt(), notification)
        } catch (_: Exception) {
        }
    }

    private fun renderArtQueueUi() {
        val pendingAll = artItems.filter { !it.isPrinted() && it.status != "archived" }
        val printedAll = artItems.filter { it.isPrinted() }
        val urgentCount = pendingAll.count {
            it.isUrgent || it.waitingMinutes() >= 1440L ||
                (it.deliverySla()?.level in setOf("overdue", "critical"))
        }
        val offlineBadge = if (ArtQueueClient.lastLoadWasOffline) "OFFLINE · " else ""
        btnArtScopePending.text = "Pendientes (${pendingAll.size})"
        btnArtScopePrinted.text = "Impresos 60d (${printedAll.size})"
        btnArtScopeAll.text = "Todos (${artItems.size})"

        val cyan = ContextCompat.getColor(this, R.color.brand_cyan_soft)
        val muted = ContextCompat.getColor(this, R.color.text_secondary)
        btnArtScopePending.setTextColor(if (artScopeMode == "pending") cyan else muted)
        btnArtScopePrinted.setTextColor(if (artScopeMode == "printed") cyan else muted)
        btnArtScopeAll.setTextColor(if (artScopeMode == "all") cyan else muted)
        btnArtViewCards.setTextColor(if (artViewMode == "cards") cyan else muted)
        btnArtViewTable.setTextColor(if (artViewMode == "table") cyan else muted)
        btnArtViewIcons.setTextColor(if (artViewMode == "icons") cyan else muted)

        val q = etArtSearch.text.toString().trim().lowercase(Locale.ROOT)
        val scoped = when (artScopeMode) {
            "printed" -> printedAll
            "all" -> artItems
            else -> pendingAll
        }
        val filtered = scoped.filter { item ->
            if (artMaterialFilter.isNotBlank() && !item.materialCode.equals(artMaterialFilter, ignoreCase = true)) return@filter false
            if (artAdvisorFilter.isNotBlank() && !item.advisorName.equals(artAdvisorFilter, ignoreCase = true)) return@filter false
            if (artQuickStatusFilter == "approved" && item.reviewStatus != "approved") return@filter false
            if (artQuickStatusFilter == "rejected" && item.reviewStatus != "rejected") return@filter false
            if (artQuickStatusFilter == "sla") {
                val lvl = item.deliverySla()?.level
                if (lvl != "overdue" && lvl != "critical") return@filter false
            }
            if (q.isNotBlank()) {
                val hay = listOf(
                    item.fileName, item.jobTitle, item.orderCode, item.customerName,
                    item.paymentStatus, item.materialLabel, item.advisorName,
                    item.designerName, item.printedFolder, item.deliveryTimeText,
                    item.reviewReason, item.reviewNotes.joinToString(" ") { it.text },
                    item.finishTags.joinToString(" "), item.preflightWarnings.joinToString(" ")
                ).joinToString(" ").lowercase(Locale.ROOT)
                if (!hay.contains(q)) return@filter false
            }
            true
        }.sortedWith { a, b ->
            when (artSortMode) {
                "oldest" -> a.detectedAt.compareTo(b.detectedAt)
                "newest" -> b.detectedAt.compareTo(a.detectedAt)
                "sqm_desc" -> b.estimatedSqm().compareTo(a.estimatedSqm())
                "material" -> a.materialLabel.compareTo(b.materialLabel, ignoreCase = true)
                "advisor" -> a.advisorName.compareTo(b.advisorName, ignoreCase = true)
                else -> {
                    fun slaRank(it: ArtQueueItem): Int = when (it.deliverySla()?.level) {
                        "overdue" -> 3
                        "critical" -> 2
                        "soon" -> 1
                        else -> 0
                    }
                    val sDiff = slaRank(b) - slaRank(a)
                    if (sDiff != 0) sDiff
                    else {
                        val uDiff = (if (b.isUrgent) 1 else 0) - (if (a.isUrgent) 1 else 0)
                        if (uDiff != 0) uDiff
                        else if (artScopeMode == "printed") b.printedAt.compareTo(a.printedAt)
                        else a.detectedAt.compareTo(b.detectedAt)
                    }
                }
            }
        }
        artLastFilteredItems = filtered

        val totalCopies = filtered.sumOf { it.copies.coerceAtLeast(1) }
        val totalSqm = filtered.sumOf { it.estimatedSqm() }
        val topMats = filtered
            .groupBy { it.materialCode.uppercase(Locale.ROOT).ifBlank { "OTRO" } }
            .mapValues { (_, list) -> list.sumOf { it.estimatedSqm() } }
            .entries.sortedByDescending { it.value }.take(3)
            .joinToString(" · ") { "${it.key} ${String.format(Locale.US, "%.1f", it.value)}m²" }
        val filterLbl = when (artQuickStatusFilter) {
            "sla" -> " · [Riesgo SLA]"
            "approved" -> " · [Aprobados]"
            "rejected" -> " · [Devueltos]"
            else -> ""
        }
        val visibleItems = filtered.take(artVisibleLimit)
        val remainingCount = (filtered.size - visibleItems.size).coerceAtLeast(0)
        val showingText = if (remainingCount > 0) " (viendo ${visibleItems.size} de ${filtered.size})" else ""
        tvArtQueueSummary.text = buildString {
            append("${offlineBadge}${pendingAll.size} pend ($urgentCount urg/SLA) · ${printedAll.size} impr 60d$filterLbl")
            append("\n${filtered.size} en vista$showingText · ${totalCopies}V · ${String.format(Locale.US, "%.2f", totalSqm)} m²")
            if (topMats.isNotBlank()) append(" · $topMats")
        }

        if (filtered.isEmpty()) {
            tvArtQueueEmpty.visibility = View.VISIBLE
            tvArtQueueEmpty.text = "No hay artes que coincidan con el filtro actual."
            artQueueAdapter.submitList(emptyList())
            rvArtQueue.visibility = View.GONE
            llArtQueueContainer.removeAllViews()
            llArtQueueContainer.visibility = View.GONE
            llArtLoadMoreBar.visibility = View.GONE
            return
        }
        tvArtQueueEmpty.visibility = View.GONE

        if (remainingCount > 0) {
            llArtLoadMoreBar.visibility = View.VISIBLE
            btnArtLoadMore.text = "Mostrar +${minOf(60, remainingCount)} (quedan $remainingCount)"
            btnArtShowAll.text = "Ver todos (${filtered.size})"
        } else {
            llArtLoadMoreBar.visibility = View.GONE
        }

        val groups: List<Pair<String, List<ArtQueueItem>>> = when (artGroupMode) {
            "material" -> visibleItems.groupBy { it.materialLabel.ifBlank { "Sin especificar" } }.toList()
            "advisor" -> visibleItems.groupBy { it.advisorName.ifBlank { "Sin asesor" } }.toList()
            "urgency" -> visibleItems.groupBy {
                when {
                    it.isPrinted() -> "Impresos (60d)"
                    it.deliverySla()?.level == "overdue" -> "SLA Atrasado"
                    it.deliverySla()?.level == "critical" -> "SLA Riesgo atraso"
                    it.isUrgent -> "URGENTES"
                    it.waitingMinutes() >= 1440L -> "Rezagados (+24h)"
                    it.waitingMinutes() >= 120L -> "Con demora (+2h)"
                    else -> "Cola normal"
                }
            }.toList()
            "date" -> visibleItems.groupBy { (if (it.isPrinted()) it.printedAt else it.queueDate).take(10).ifBlank { "Hoy" } }.toList()
            else -> listOf("" to visibleItems)
        }

        if (artViewMode == "table") {
            rvArtQueue.visibility = View.GONE
            llArtQueueContainer.visibility = View.VISIBLE
            llArtQueueContainer.removeAllViews()
            val dp = resources.displayMetrics.density
            for ((gTitle, gItems) in groups) {
                if (gTitle.isNotBlank()) {
                    val hdr = TextView(this).apply {
                        text = "$gTitle (${gItems.size})"
                        setTextColor(cyan)
                        textSize = 13f
                        setTypeface(null, Typeface.BOLD)
                        setPadding(0, (8 * dp).toInt(), 0, (4 * dp).toInt())
                    }
                    llArtQueueContainer.addView(hdr)
                }
                renderArtTableAndroid(gItems, dp)
            }
        } else {
            llArtQueueContainer.removeAllViews()
            llArtQueueContainer.visibility = View.GONE
            rvArtQueue.visibility = View.VISIBLE
            val rows = ArrayList<ArtQueueRow>(visibleItems.size + groups.size)
            for ((gTitle, gItems) in groups) {
                if (gTitle.isNotBlank()) rows.add(ArtQueueRow.Header(gTitle, gItems.size))
                if (artViewMode == "icons") {
                    gItems.chunked(2).forEach { pair ->
                        rows.add(ArtQueueRow.IconPair(pair[0], pair.getOrNull(1)))
                    }
                } else {
                    gItems.forEach { rows.add(ArtQueueRow.ItemCard(it)) }
                }
            }
            artQueueAdapter.viewMode = artViewMode
            artQueueAdapter.submitList(rows) {
                rvArtQueue.requestLayout()
            }
        }
    }

    private fun bindArtThumb(iv: ImageView, item: ArtQueueItem) {
        iv.setImageDrawable(null)
        iv.tag = item.thumbPath
        if (item.thumbPath.isBlank()) return
        val cached = ArtQueueClient.getCachedThumbnail(item.thumbPath)
        if (cached != null) {
            iv.setImageBitmap(cached)
            return
        }
        ArtQueueClient.loadThumbnail(configStore, item.thumbPath) { bmp ->
            if (bmp != null && iv.tag == item.thumbPath) {
                iv.setImageBitmap(bmp)
            }
        }
    }

    private fun replaceArtItemLocally(updated: ArtQueueItem) {
        artItems = artItems.map { if (it.id == updated.id && updated.id.isNotBlank()) updated else it }
        renderArtQueueUi()
    }

    private fun showArtReviewRejectDialog(item: ArtQueueItem) {
        val dp = resources.displayMetrics.density
        val reasons = listOf("RGB detectado", "Baja resolución / pixelado", "Medida incorrecta", "Falta sangrado / margen", "Archivo dañado", "Cliente pidió cambios")
        val input = EditText(this).apply {
            hint = "Motivo para Diseño / Asesora"
            setText(item.reviewReason)
            setTextColor(Color.WHITE)
            setHintTextColor(Color.GRAY)
            setPadding((12 * dp).toInt(), (10 * dp).toInt(), (12 * dp).toInt(), (10 * dp).toInt())
        }
        val wrap = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding((16 * dp).toInt(), (8 * dp).toInt(), (16 * dp).toInt(), (4 * dp).toInt())
        }
        reasons.forEach { reason ->
            val btn = MaterialButton(this).apply {
                text = reason
                textSize = 11.5f
                isAllCaps = false
                setOnClickListener { input.setText(reason) }
            }
            wrap.addView(btn)
        }
        wrap.addView(input)
        AlertDialog.Builder(this)
            .setTitle("Devolver a Diseño")
            .setView(wrap)
            .setPositiveButton("Devolver") { _, _ ->
                val author = configStore.operatorName.ifBlank { "Móvil" }
                ArtQueueClient.updateArtReview(
                    configStore, item, "status", status = "rejected",
                    reason = input.text.toString().trim(), author = author
                ) { ok, updated, err ->
                    if (ok && updated != null) {
                        replaceArtItemLocally(updated)
                        appendLog("↩ Arte devuelto: ${updated.jobTitle.ifBlank { updated.fileName }}", false)
                    } else {
                        appendLog("Error devolviendo arte: $err", true)
                    }
                }
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    private fun showArtAddNoteDialog(item: ArtQueueItem) {
        val input = EditText(this).apply {
            hint = "Ej: Dejar 5 cm de bolsillo arriba y abajo…"
            setTextColor(Color.WHITE)
            setHintTextColor(Color.GRAY)
            setPadding(32, 24, 32, 24)
        }
        AlertDialog.Builder(this)
            .setTitle("Agregar nota rápida")
            .setView(input)
            .setPositiveButton("Guardar") { _, _ ->
                val text = input.text.toString().trim()
                if (text.isBlank()) return@setPositiveButton
                val author = configStore.operatorName.ifBlank { "Móvil" }
                ArtQueueClient.updateArtReview(
                    configStore, item, "add_note", noteText = text, author = author
                ) { ok, updated, err ->
                    if (ok && updated != null) {
                        replaceArtItemLocally(updated)
                        appendLog("💬 Nota guardada en ${updated.jobTitle.ifBlank { updated.fileName }}", false)
                    } else {
                        appendLog("Error guardando nota: $err", true)
                    }
                }
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    private fun shareArtWhatsappSummary(item: ArtQueueItem) {
        val text = buildString {
            append("*${item.jobTitle.ifBlank { item.fileName }}*\n")
            append("• Material: ${item.materialLabel.ifBlank { item.materialCode.uppercase() }}\n")
            if (item.widthCm != null && item.heightCm != null) append("• Medida: ${item.widthCm}×${item.heightCm} cm (${item.copies}V)\n")
            if (item.advisorName.isNotBlank()) append("• Asesor: ${item.advisorName}\n")
            if (item.designerName.isNotBlank()) append("• Diseño: ${item.designerName}\n")
            if (item.deliveryTimeText.isNotBlank()) append("• Entrega: ${item.deliveryTimeText}\n")
            if (item.reviewStatus == "approved") append("• Estado: ✅ Aprobado\n")
            if (item.reviewStatus == "rejected") append("• Estado: ↩ Devuelto (${item.reviewReason})\n")
        }
        val intent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, text)
        }
        startActivity(Intent.createChooser(intent, "Compartir ficha del arte"))
    }

    private fun showExportArtRegistryDialog() {
        if (artLastFilteredItems.isEmpty()) {
            appendLog("No hay artes en vista para exportar.", true)
            return
        }
        val opts = arrayOf("HTML Autocontenido con WebP (offline)", "CSV para Excel / Sheets")
        AlertDialog.Builder(this)
            .setTitle("Exportar registro (${artLastFilteredItems.size} artes)")
            .setItems(opts) { _, which ->
                exportArtRegistryAndroid(if (which == 0) "html" else "csv")
            }
            .setNegativeButton("Cancelar", null)
            .show()
    }

    private fun exportArtRegistryAndroid(format: String) {
        val items = artLastFilteredItems
        val stamp = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
        val exportDir = File(cacheDir, "exports").apply { if (!exists()) mkdirs() }
        try {
            val (outFile, mime) = if (format == "csv") {
                val sb = StringBuilder("\uFEFFFecha,Archivo,Estado,Material,AnchoCm,AltoCm,Copias,m2,Asesor,Disenador\r\n")
                for (it in items) {
                    val esc = { v: String -> if (v.contains(',') || v.contains('"')) "\"${v.replace("\"", "\"\"")}\"" else v }
                    sb.append(listOf(
                        (it.printedAt.ifBlank { it.detectedAt }).take(16),
                        it.fileName,
                        if (it.isPrinted()) "Impreso" else "Pendiente",
                        it.materialCode.uppercase(),
                        it.widthCm?.toString() ?: "",
                        it.heightCm?.toString() ?: "",
                        it.copies.toString(),
                        String.format(Locale.US, "%.2f", it.estimatedSqm()),
                        it.advisorName,
                        it.designerName
                    ).joinToString(",") { esc(it) }).append("\r\n")
                }
                val f = File(exportDir, "VisualCorp-Artes-$stamp.csv")
                f.writeText(sb.toString(), Charsets.UTF_8)
                Pair(f, "text/csv")
            } else {
                val jsonArr = JSONArray()
                for (it in items) {
                    val o = JSONObject().apply {
                        put("title", it.jobTitle.ifBlank { it.fileName })
                        put("status", if (it.isPrinted()) "printed" else "pending")
                        put("material", it.materialCode.uppercase().ifBlank { "OTRO" })
                        put("size", if (it.widthCm != null && it.heightCm != null) "${it.widthCm}×${it.heightCm} cm" else "—")
                        put("copies", it.copies)
                        put("sqm", String.format(Locale.US, "%.2f", it.estimatedSqm()))
                        put("advisor", it.advisorName)
                        put("review", it.reviewStatus)
                        put("thumb", ArtQueueClient.getDiskThumbBase64(it.thumbPath))
                    }
                    jsonArr.put(o)
                }
                val safeJson = jsonArr.toString().replace("<", "\\u003c")
                val html = """<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Registro Visual Corp $stamp</title><style>*{box-sizing:border-box}body{margin:0;padding:12px;font-family:system-ui,sans-serif;background:#0b1120;color:#f1f5f9}.g{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}.c{background:#111a2e;border:1px solid rgba(148,163,184,.2);border-radius:10px;overflow:hidden}.t{aspect-ratio:4/3;background:#020617;display:flex;align-items:center;justify-content:center;color:#64748b;font-size:11px}.t img{width:100%;height:100%;object-fit:contain}.b{padding:8px;font-size:11.5px;display:flex;flex-direction:column;gap:3px}</style></head><body><h2 style="margin:0 0 10px;font-size:17px">Registro de Artes Visual Corp ($stamp · ${items.size} artes)</h2><div id="g" class="g"></div><script>const D=$safeJson;const g=document.getElementById('g');for(const x of D){const c=document.createElement('div');c.className='c';const t=document.createElement('div');t.className='t';if(x.thumb){const i=document.createElement('img');i.src=x.thumb;t.appendChild(i);}else{t.textContent='Sin miniatura';}const b=document.createElement('div');b.className='b';b.innerHTML='<strong></strong><span></span><span style="color:#94a3b8"></span>';b.children[0].textContent=x.title;b.children[1].textContent=[x.status==='printed'?'Impreso':'Pendiente',x.material,x.size,x.copies+'V',x.sqm+' m²'].join(' · ');b.children[2].textContent=x.advisor?('Asesor: '+x.advisor):'';c.append(t,b);g.appendChild(c);}</script></body></html>"""
                val f = File(exportDir, "VisualCorp-Registro-Artes-$stamp.html")
                f.writeText(html, Charsets.UTF_8)
                Pair(f, "text/html")
            }
            val uri = FileProvider.getUriForFile(this, "${packageName}.fileprovider", outFile)
            val shareIntent = Intent(Intent.ACTION_SEND).apply {
                type = mime
                putExtra(Intent.EXTRA_STREAM, uri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            startActivity(Intent.createChooser(shareIntent, "Compartir registro (${format.uppercase()})"))
        } catch (e: Exception) {
            appendLog("Error exportando registro: ${e.message}", true)
        }
    }

    private fun showArtZoomDialog(item: ArtQueueItem) {
        val scroll = ScrollView(this)
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(24, 24, 24, 24)
            setBackgroundColor(Color.parseColor("#0B0F1A"))
        }
        val iv = ZoomableImageView(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                (320 * resources.displayMetrics.density).toInt()
            )
            setBackgroundColor(Color.parseColor("#070B14"))
        }
        val zoomHint = TextView(this).apply {
            text = "Pellizca para hacer zoom (1x–4x) · Doble toque"
            setTextColor(Color.parseColor("#94A3B8"))
            textSize = 11f
            gravity = Gravity.CENTER
            setPadding(0, 6, 0, 4)
        }
        bindArtThumb(iv, item)
        val sla = item.deliverySla()
        val revLine = when (item.reviewStatus) {
            "approved" -> "✅ Aprobado${if (item.reviewUpdatedBy.isNotBlank()) " por ${item.reviewUpdatedBy}" else ""}"
            "rejected" -> "↩ Devuelto: ${item.reviewReason.ifBlank { "Revisar con taller" }}"
            else -> null
        }
        val notesText = if (item.reviewNotes.isNotEmpty()) {
            "\nNotas:\n" + item.reviewNotes.takeLast(5).joinToString("\n") { "• ${it.author}: ${it.text}" }
        } else ""
        val info = TextView(this).apply {
            setTextColor(Color.WHITE)
            textSize = 12f
            setPadding(0, 14, 0, 12)
            text = listOfNotNull(
                sla?.let { "⏰ SLA: ${it.label}" },
                revLine,
                item.orderCode.takeIf { it.isNotBlank() }?.let { "Orden: #$it" },
                item.customerName.takeIf { it.isNotBlank() }?.let { "Cliente: $it" },
                when (item.paymentStatus) {
                    "paid" -> "POS Pagado"
                    "partial" -> "Abono · Debe \$${String.format(Locale.US, "%.2f", item.saleBalance ?: 0.0)}"
                    "unpaid" -> "Sin abono · \$${String.format(Locale.US, "%.2f", item.saleBalance ?: 0.0)}"
                    else -> null
                },
                item.fileName,
                item.materialLabel.ifBlank { null },
                if (item.widthCm != null && item.heightCm != null) "${item.widthCm}×${item.heightCm} cm (${item.copies}V)" else null,
                item.advisorName.takeIf { it.isNotBlank() }?.let { "Asesor: $it" },
                item.printedFolder.takeIf { it.isNotBlank() }?.let { "Carpeta: $it" },
                item.preflightWarnings.takeIf { it.isNotEmpty() }?.joinToString(" · ") { "⚠ $it" }
            ).joinToString("\n") + notesText
        }

        val actionRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val approveBtn = MaterialButton(this).apply {
            text = if (item.reviewStatus == "approved") "Quitar ✓" else "✓ Aprobar"
            isAllCaps = false
            textSize = 11f
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = 6 }
            setOnClickListener {
                val nextStatus = if (item.reviewStatus == "approved") "none" else "approved"
                val author = configStore.operatorName.ifBlank { "Móvil" }
                ArtQueueClient.updateArtReview(configStore, item, "status", status = nextStatus, author = author) { ok, updated, err ->
                    if (ok && updated != null) {
                        replaceArtItemLocally(updated)
                        appendLog(if (nextStatus == "approved") "✓ Arte aprobado" else "Aprobación removida", false)
                    } else appendLog("Error: $err", true)
                }
            }
        }
        val rejectBtn = MaterialButton(this).apply {
            text = "↩ Devolver"
            isAllCaps = false
            textSize = 11f
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply { marginEnd = 6 }
            setOnClickListener { showArtReviewRejectDialog(item) }
        }
        val noteBtn = MaterialButton(this).apply {
            text = "💬 Nota"
            isAllCaps = false
            textSize = 11f
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            setOnClickListener { showArtAddNoteDialog(item) }
        }
        actionRow.addView(approveBtn)
        actionRow.addView(rejectBtn)
        actionRow.addView(noteBtn)

        container.addView(iv)
        container.addView(zoomHint)
        container.addView(info)
        container.addView(actionRow)
        scroll.addView(container)

        AlertDialog.Builder(this)
            .setTitle(item.jobTitle.ifBlank { item.fileName })
            .setView(scroll)
            .setPositiveButton("Cerrar", null)
            .setNegativeButton("Compartir") { _, _ -> shareArtWhatsappSummary(item) }
            .apply {
                if (item.thumbPath.isBlank() || item.status == "failed") {
                    setNeutralButton("Regenerar WebP") { _, _ ->
                        ArtQueueClient.retryThumbnailJob(configStore, item.id) { refreshArtQueueAndNotifications() }
                    }
                }
            }
            .show()
    }

    private fun renderArtCardsAndroid(items: List<ArtQueueItem>, dp: Float) {
        for (item in items) {
            val card = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                setBackgroundResource(R.drawable.bg_printer_card)
                setPadding((10 * dp).toInt(), (10 * dp).toInt(), (10 * dp).toInt(), (10 * dp).toInt())
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply { bottomMargin = (8 * dp).toInt() }
                isClickable = true
                setOnClickListener { showArtZoomDialog(item) }
            }
            val iv = ImageView(this).apply {
                layoutParams = LinearLayout.LayoutParams((84 * dp).toInt(), (84 * dp).toInt())
                scaleType = ImageView.ScaleType.CENTER_CROP
                setBackgroundColor(Color.parseColor("#080B14"))
            }
            bindArtThumb(iv, item)
            val col = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                    marginStart = (10 * dp).toInt()
                }
            }
            val title = TextView(this).apply {
                text = item.jobTitle.ifBlank { item.fileName }
                setTextColor(ContextCompat.getColor(this@MainActivity, R.color.text_primary))
                textSize = 13.5f
                setTypeface(null, Typeface.BOLD)
                maxLines = 2
                ellipsize = TextUtils.TruncateAt.END
            }
            val meta = TextView(this).apply {
                setTextColor(ContextCompat.getColor(this@MainActivity, R.color.text_secondary))
                textSize = 11.5f
                text = listOfNotNull(
                    item.orderCode.takeIf { it.isNotBlank() }?.let { "#$it" },
                    item.customerName.ifBlank { null },
                    item.materialLabel.ifBlank { item.materialCode.uppercase().ifBlank { "Sin material" } },
                    if (item.widthCm != null && item.heightCm != null) "${item.widthCm}×${item.heightCm}cm (${item.copies}V)" else null,
                    item.advisorName.takeIf { it.isNotBlank() }?.let { "Asesor: $it" }
                ).joinToString(" · ")
            }
            val statusLine = TextView(this).apply {
                textSize = 11f
                val sla = item.deliverySla()
                val badge = when {
                    item.isPrinted() -> "✅ Impreso${if (item.printedFolder.isNotBlank()) " · ${item.printedFolder}" else ""}"
                    sla?.level == "overdue" -> "🔴 ${sla.label}"
                    sla?.level == "critical" -> "🟠 ${sla.label}"
                    item.isUrgent -> "🔴 URGENTE · Esperando ${item.waitingLabel()}"
                    item.waitingMinutes() >= 240L -> "🟠 Esperando ${item.waitingLabel()}"
                    else -> "⏱ ${item.waitingLabel()}"
                }
                val revBadge = when (item.reviewStatus) {
                    "approved" -> "✅ Aprobado"
                    "rejected" -> "↩ Devuelto${if (item.reviewReason.isNotBlank()) ": ${item.reviewReason}" else ""}"
                    else -> null
                }
                val payLabel = when (item.paymentStatus) {
                    "paid" -> "Pagado"
                    "partial" -> "Debe \$${String.format(Locale.US, "%.2f", item.saleBalance ?: 0.0)}"
                    "unpaid" -> "Sin abono"
                    else -> null
                }
                val warnLabel = item.preflightWarnings.firstOrNull()?.let { "⚠ $it" }
                val noteHint = item.reviewNotes.lastOrNull()?.let { "💬 ${it.text.take(40)}" }
                val extra = (listOfNotNull(revBadge, payLabel, warnLabel, noteHint) + item.finishTags + listOfNotNull(item.deliveryTimeText.takeIf { it.isNotBlank() && sla == null }?.let { "Entrega $it" }))
                    .joinToString(" · ")
                text = if (extra.isNotBlank()) "$badge · $extra" else badge
                setTextColor(
                    when {
                        item.isPrinted() -> Color.parseColor("#6EE7B7")
                        item.reviewStatus == "rejected" -> Color.parseColor("#FCA5A5")
                        sla?.level == "overdue" || item.isUrgent -> Color.parseColor("#FCA5A5")
                        sla?.level == "critical" -> Color.parseColor("#FDBA74")
                        item.reviewStatus == "approved" -> Color.parseColor("#6EE7B7")
                        else -> ContextCompat.getColor(this@MainActivity, R.color.brand_cyan_soft)
                    }
                )
            }
            col.addView(title)
            col.addView(meta)
            col.addView(statusLine)
            card.addView(iv)
            card.addView(col)
            llArtQueueContainer.addView(card)
        }
    }

    private fun renderArtIconsAndroid(items: List<ArtQueueItem>, dp: Float) {
        var row: LinearLayout? = null
        items.forEachIndexed { index, item ->
            if (index % 2 == 0) {
                row = LinearLayout(this).apply {
                    orientation = LinearLayout.HORIZONTAL
                    layoutParams = LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT
                    ).apply { bottomMargin = (8 * dp).toInt() }
                }
                llArtQueueContainer.addView(row)
            }
            val tile = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setBackgroundResource(R.drawable.bg_printer_card)
                setPadding((8 * dp).toInt(), (8 * dp).toInt(), (8 * dp).toInt(), (8 * dp).toInt())
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                    if (index % 2 == 0) marginEnd = (4 * dp).toInt() else marginStart = (4 * dp).toInt()
                }
                setOnClickListener { showArtZoomDialog(item) }
            }
            val iv = ImageView(this).apply {
                layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, (110 * dp).toInt())
                scaleType = ImageView.ScaleType.CENTER_CROP
                setBackgroundColor(Color.parseColor("#080B14"))
            }
            bindArtThumb(iv, item)
            val tvTitle = TextView(this).apply {
                text = item.jobTitle.ifBlank { item.fileName }
                setTextColor(ContextCompat.getColor(this@MainActivity, R.color.text_primary))
                textSize = 12f
                setTypeface(null, Typeface.BOLD)
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
                setPadding(0, (4 * dp).toInt(), 0, 0)
            }
            val tvSub = TextView(this).apply {
                text = listOfNotNull(
                    item.orderCode.takeIf { it.isNotBlank() }?.let { "#$it" },
                    item.materialCode.uppercase().ifBlank { null },
                    item.advisorName.ifBlank { null },
                    if (item.isPrinted()) "Impreso" else if (item.isUrgent) "URG" else item.waitingLabel()
                ).joinToString(" · ")
                setTextColor(ContextCompat.getColor(this@MainActivity, R.color.text_secondary))
                textSize = 10.5f
                maxLines = 1
            }
            tile.addView(iv)
            tile.addView(tvTitle)
            tile.addView(tvSub)
            row?.addView(tile)
        }
    }

    private fun renderArtTableAndroid(items: List<ArtQueueItem>, dp: Float) {
        val hScroll = HorizontalScrollView(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }
        val tbl = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        for (item in items) {
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setBackgroundResource(R.drawable.bg_printer_card)
                setPadding((8 * dp).toInt(), (6 * dp).toInt(), (8 * dp).toInt(), (6 * dp).toInt())
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply { bottomMargin = (4 * dp).toInt() }
                setOnClickListener { showArtZoomDialog(item) }
            }
            val iv = ImageView(this).apply {
                layoutParams = LinearLayout.LayoutParams((44 * dp).toInt(), (36 * dp).toInt())
                scaleType = ImageView.ScaleType.CENTER_CROP
                setBackgroundColor(Color.parseColor("#080B14"))
            }
            bindArtThumb(iv, item)
            val makeCol = { txt: String, widthDp: Int ->
                TextView(this).apply {
                    layoutParams = LinearLayout.LayoutParams((widthDp * dp).toInt(), LinearLayout.LayoutParams.WRAP_CONTENT).apply {
                        marginStart = (10 * dp).toInt()
                    }
                    text = txt
                    setTextColor(ContextCompat.getColor(this@MainActivity, R.color.text_primary))
                    textSize = 11.5f
                    maxLines = 2
                    ellipsize = TextUtils.TruncateAt.END
                }
            }
            row.addView(iv)
            val titleTxt = listOfNotNull(
                item.orderCode.takeIf { it.isNotBlank() }?.let { "#$it" },
                item.jobTitle.ifBlank { item.fileName },
                item.customerName.ifBlank { null }
            ).joinToString(" · ")
            row.addView(makeCol(titleTxt, 160))
            row.addView(makeCol(item.materialLabel.ifBlank { item.materialCode.uppercase() }, 110))
            row.addView(makeCol(if (item.widthCm != null && item.heightCm != null) "${item.widthCm}×${item.heightCm} (${item.copies}V)" else "—", 95))
            row.addView(makeCol(item.advisorName.ifBlank { "—" }, 75))
            row.addView(makeCol(if (item.isPrinted()) "Impreso" else "${if (item.isUrgent) "URG " else ""}${item.waitingLabel()}", 95))
            tbl.addView(row)
        }
        hScroll.addView(tbl)
        llArtQueueContainer.addView(hScroll)
    }

    private fun requestNotificationsPermissionIfNeeded() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.POST_NOTIFICATIONS
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                notificationPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
    }

    companion object {
        private const val ALERT_CHANNEL_ID = "letop_watchdog_alert_channel"
        private const val ALERT_NOTIFICATION_ID = 4199
        private const val MAX_LOG_ENTRIES = 15
        private const val MAX_SCREENSHOT_DIMENSION = 1920
        private const val MAX_PENDING_LATENCY_ENTRIES = 32
    }
}
