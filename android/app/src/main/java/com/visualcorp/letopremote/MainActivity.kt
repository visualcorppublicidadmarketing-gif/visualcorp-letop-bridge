package com.visualcorp.letopremote

import android.Manifest
import android.content.ActivityNotFoundException
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.widget.EditText
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.google.android.material.button.MaterialButton
import com.google.android.material.switchmaterial.SwitchMaterial

class MainActivity : AppCompatActivity() {

    private lateinit var configStore: ConfigStore

    private lateinit var tvPairBadge: TextView
    private lateinit var etSetupPayload: EditText
    private lateinit var btnApplySetup: MaterialButton
    private lateinit var switchVolumeTrigger: SwitchMaterial
    private lateinit var btnPauseResume: MaterialButton
    private lateinit var btnPlayPrint: MaterialButton
    private lateinit var etWebUrl: EditText
    private lateinit var btnOpenWeb: MaterialButton
    private lateinit var tvStatus: TextView

    private var suppressSwitchEvents = false

    private val notificationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (!granted) {
            setStatus("Permiso de notificaciones denegado. El servicio funcionará sin aviso visible en barra.")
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
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        configStore = ConfigStore(applicationContext)

        bindViews()
        setupListeners()
        refreshConfigUi()
        syncSwitchState(VolumeTriggerService.isRunning)
        requestNotificationsPermissionIfNeeded()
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
    }

    override fun onStop() {
        try {
            unregisterReceiver(serviceStatusReceiver)
        } catch (_: IllegalArgumentException) {
        }
        super.onStop()
    }

    private fun bindViews() {
        tvPairBadge = findViewById(R.id.tvPairBadge)
        etSetupPayload = findViewById(R.id.etSetupPayload)
        btnApplySetup = findViewById(R.id.btnApplySetup)
        switchVolumeTrigger = findViewById(R.id.switchVolumeTrigger)
        btnPauseResume = findViewById(R.id.btnPauseResume)
        btnPlayPrint = findViewById(R.id.btnPlayPrint)
        etWebUrl = findViewById(R.id.etWebUrl)
        btnOpenWeb = findViewById(R.id.btnOpenWeb)
        tvStatus = findViewById(R.id.tvStatus)
    }

    private fun setupListeners() {
        btnApplySetup.setOnClickListener {
            val rawPayload = etSetupPayload.text.toString()
            val imported = configStore.importSetupPayload(rawPayload)
            if (imported) {
                etSetupPayload.setText("")
                refreshConfigUi()
                setStatus("Clave aplicada. Emparejado al canal letop-bridge:${configStore.pairCode}.")
            } else {
                setStatus("Clave inválida. Verifica que comience por vc-letop://setup?d=... y esté completa.")
            }
        }

        switchVolumeTrigger.setOnCheckedChangeListener { _, isChecked ->
            if (suppressSwitchEvents) {
                return@setOnCheckedChangeListener
            }

            if (isChecked) {
                if (!configStore.isPaired()) {
                    syncSwitchState(false)
                    setStatus("Primero aplica tu clave rápida vc-letop://setup?... antes de activar el botón de volumen.")
                    return@setOnCheckedChangeListener
                }
                requestNotificationsPermissionIfNeeded()
                val serviceIntent = Intent(this, VolumeTriggerService::class.java)
                ContextCompat.startForegroundService(this, serviceIntent)
                setStatus("Activando control de volumen con pantalla bloqueada...")
            } else {
                stopService(Intent(this, VolumeTriggerService::class.java))
                setStatus("Desactivando servicio de botón de volumen...")
            }
        }

        btnPauseResume.setOnClickListener {
            triggerManualCommand("pause_resume", "Pausar / Continuar")
        }

        btnPlayPrint.setOnClickListener {
            triggerManualCommand("play", "Iniciar impresión (Play)")
        }

        btnOpenWeb.setOnClickListener {
            openWebController()
        }
    }

    private fun triggerManualCommand(action: String, label: String) {
        if (!configStore.isPaired()) {
            setStatus("Primero aplica la clave rápida de Visual Corp para enviar \"$label\".")
            return
        }

        setStatus("Enviando \"$label\"...")
        SupabaseBroadcaster.sendCommand(
            configStore = configStore,
            action = action,
            source = "android-button"
        ) { ok, _, detail ->
            setStatus(if (ok) "Comando \"$label\" enviado." else detail)
        }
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

        try {
            val browserIntent = Intent(Intent.ACTION_VIEW, Uri.parse(normalizedUrl))
            startActivity(browserIntent)
            setStatus("Abriendo mando visual en el navegador...")
        } catch (_: ActivityNotFoundException) {
            setStatus("No se encontró un navegador instalado para abrir esa URL.")
        } catch (_: Exception) {
            setStatus("La URL ingresada no es válida.")
        }
    }

    private fun refreshConfigUi() {
        if (configStore.isPaired()) {
            tvPairBadge.text = getString(R.string.pair_status_connected, configStore.pairCode)
            tvPairBadge.setBackgroundResource(R.drawable.bg_pill_connected)
            tvPairBadge.setTextColor(ContextCompat.getColor(this, R.color.pill_connected_text))
            if (!VolumeTriggerService.isRunning) {
                setStatus(getString(R.string.status_paired_idle, "letop-bridge:${configStore.pairCode}"))
            }
        } else {
            tvPairBadge.text = getString(R.string.pair_status_empty)
            tvPairBadge.setBackgroundResource(R.drawable.bg_pill_neutral)
            tvPairBadge.setTextColor(ContextCompat.getColor(this, R.color.text_secondary))
            setStatus(getString(R.string.status_ready))
        }

        if (configStore.webUrl.isNotEmpty() && etWebUrl.text.isNullOrBlank()) {
            etWebUrl.setText(configStore.webUrl)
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
}
