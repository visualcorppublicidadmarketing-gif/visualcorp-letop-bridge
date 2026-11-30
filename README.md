# Visual Corp LETOP Bridge & Mando Remoto

Sistema de control remoto para el software de impresión **LETOP (Galaxy)** en taller, compuesto por tres piezas sincronizadas en tiempo real sin exponer puertos locales ni exigir que la PC y el celular compartan la misma red Wi-Fi:

1. **Visual Corp Suite (Web)**: panel visual de control, generación de la clave rápida `vc-letop://setup?d=...` y seguimiento de estado/presencia.
2. **Puente Windows (`Visual Corp LETOP Bridge`)**: aplicación de escritorio Electron que permanece en la bandeja del sistema, escucha comandos por **Supabase Realtime** (`letop-bridge:<pairCode>`) y ejecuta clics precisos sobre la ventana de **LETOP** mediante automatización Win32 (`scripts/win32-letop.ps1`).
3. **App Android (`Visual Corp LETOP Remote`)**: aplicación ligera en Kotlin pensada para el operador de impresión, capaz de capturar el **botón físico de volumen incluso con la pantalla bloqueada** para pausar o reanudar la impresión al instante.

---

## Arquitectura general

```text
┌───────────────────────────┐        ┌──────────────────────────────┐
│  Visual Corp Suite (Web)  │        │  App Android (Operador)      │
│  - Genera clave setup     │        │  - Configura clave rápida    │
│  - Botones Play / Pausa   │        │  - Botón Volumen (bloqueado) │
└─────────────┬─────────────┘        └──────────────┬───────────────┘
              │                                     │
              │ Broadcast (event: "command")        │ HTTPS POST /realtime/v1/api/broadcast
              └──────────────────┬──────────────────┘
                                 ▼
              ┌─────────────────────────────────────┐
              │         Supabase Realtime           │
              │   Canal: letop-bridge:<pairCode>    │
              │   Eventos: command / ack / presence │
              └──────────────────┬──────────────────┘
                                 │ WebSocket Realtime
                                 ▼
              ┌─────────────────────────────────────┐
              │   Windows Bridge (Electron + PS1)   │
              │   - Restaura/enfoca ventana LETOP   │
              │   - Clic en coordenadas relativas   │
              │   - Responde ack y presencia        │
              └─────────────────────────────────────┘
```

### Seguridad y credenciales
- **No hay claves privadas ni URLs de Supabase incrustadas** en el repositorio ni en el APK.
- La configuración se entrega dinámicamente mediante la clave rápida `vc-letop://setup?d=<base64url>` generada en Visual Corp Web (contiene `code`, `url` y `key` pública `anon`).
- Cada instalación guarda sus propios datos localmente:
  - **Windows**: `%APPDATA%\visualcorp-letop-bridge\config.json` (`app.getPath('userData')`).
  - **Android**: `SharedPreferences` privadas de la app (`letop_remote_prefs`).

---

## Cómo calibrar LETOP en 10 segundos (Windows)

1. Abre **LETOP** en la PC de impresión y deja visible su ventana principal.
2. Abre **Visual Corp LETOP Bridge** y pega la clave rápida `vc-letop://setup?d=...` en el paso **1. Emparejar con Visual Corp Web** y haz clic en **Conectar con clave**.
3. En el paso **2. Programa LETOP en esta PC**, verifica el filtro de título (`LETOP` por defecto) y, opcionalmente, selecciona el ejecutable `.exe` de LETOP para que el puente pueda abrirlo si estuviera cerrado.
4. En el paso **3. Calibrar botones de LETOP**:
   - Pulsa **Calibrar en 3s** en **Play / Print**, mueve el cursor sobre el botón *Play/Print* de LETOP antes de que el conteo llegue a `0`.
   - Repite con **Pausa / Continuar**.
   - Repite con **Cancelar**.
5. Usa **Probar clic** en cada tarjeta para confirmar que el puente enfoca LETOP y presiona el punto exacto.

> La calibración guarda coordenadas **relativas** (`relX`, `relY`) respecto al tamaño y posición de la ventana de LETOP, por lo que sigue funcionando aunque muevas la ventana en pantalla.

---

## Cómo conectar el celular Android

1. Descarga e instala el APK `visualcorp-letop-remote.apk` desde la sección **Releases** del repositorio en GitHub (en Android, habilita *Instalar aplicaciones desconocidas* si es la primera vez).
2. Abre **Visual Corp LETOP Remote** y acepta el permiso de notificaciones (necesario en Android 13+ para mostrar el estado del servicio activo).
3. Copia la clave rápida `vc-letop://setup?d=...` desde **Visual Corp Suite (Web)**.
4. Pégala en el campo **Clave rápida de configuración** y toca **Aplicar clave**.
5. El indicador mostrará el código emparejado (por ejemplo `Emparejado: TALLER-GALAXY-01`).
6. *(Opcional)* Guarda la URL del mando web en el campo correspondiente para abrir el panel visual completo desde **Abrir mando visual en navegador**.

---

## Cómo funciona el botón físico de volumen con pantalla bloqueada

1. Al activar el interruptor **Activar botón de volumen con pantalla bloqueada**, la app inicia `VolumeTriggerService` como **Foreground Service** (`mediaPlayback`) con una notificación persistente:
   > *"Control LETOP activo — Pulsa Volumen para Pausar/Continuar"*
2. El servicio reproduce un búfer de silencio en bucle (`AudioTrack` en `MODE_STATIC`, PCM 16-bit mono a 8000 Hz) y registra una `MediaSessionCompat` activa con un `VolumeProviderCompat` (`VOLUME_CONTROL_RELATIVE`).
3. Gracias a esta sesión multimedia activa, Android dirige las pulsaciones de los botones físicos **Volumen +** o **Volumen -** al método `onAdjustVolume(direction)` del servicio **incluso cuando la pantalla está apagada o bloqueada**.
4. Al detectar una pulsación válida:
   - Aplica un **debounce de 900 ms** para evitar múltiples envíos accidentales en una sola pulsación.
   - Emite una **vibración corta de confirmación (70 ms)** en el teléfono.
   - Envía por HTTPS (`POST ${supabaseUrl}/realtime/v1/api/broadcast`) el evento `command` con acción `pause_resume` y `source: "android-volume"` al canal `letop-bridge:<pairCode>`.
5. Al apagar el interruptor o cerrar el servicio, se detienen y liberan `AudioTrack`, `MediaSessionCompat` y el `WakeLock`.

> **Tip de uso en taller:** Si tu teléfono tiene optimización agresiva de batería (Xiaomi, Samsung, Realme, etc.), permite la ejecución sin restricciones para **Visual Corp LETOP Remote** en *Ajustes → Aplicaciones → Batería* para evitar que el sistema suspenda el servicio tras varias horas con la pantalla apagada.

---

## Estructura del proyecto

```text
apps/visualcorp-letop-bridge/
├── .github/workflows/release.yml   # CI/CD: compila Windows NSIS + Android APK en cada tag v*
├── android/                        # Proyecto Android nativo (Kotlin, minSdk 26, targetSdk 34)
│   ├── app/src/main/java/com/visualcorp/letopremote/
│   │   ├── ConfigStore.kt          # Persistencia y decodificación de vc-letop://setup?d=...
│   │   ├── SupabaseBroadcaster.kt  # Envío HTTP broadcast a Supabase Realtime
│   │   ├── VolumeTriggerService.kt # Foreground Service + AudioTrack silencioso + MediaSession
│   │   └── MainActivity.kt         # UI principal y control del servicio
│   └── ...
├── scripts/win32-letop.ps1         # Detección, restauración y clic Win32 sobre LETOP
├── src/                            # App Electron de Windows (main.js, preload.js, renderer/)
├── package.json
└── README.md
```

---

## Publicar nuevas versiones y auto-actualización

La app de Windows utiliza `electron-updater` apuntando a los Releases de GitHub configurados en `package.json`, y el workflow `.github/workflows/release.yml` automatiza la compilación tanto del instalador Windows (`.exe` + `latest.yml`) como del APK Android (`visualcorp-letop-remote.apk`).

Para liberar una nueva versión:

```bash
git status
npm version patch
git push --follow-tags
```

Al crearse el tag `v*` (por ejemplo `v1.0.1`), GitHub Actions ejecutará:
1. **`build-windows`** (`windows-latest`): compila y publica el instalador NSIS y metadatos de auto-actualización con `electron-builder --win --publish always`.
2. **`build-android`** (`ubuntu-latest`): compila `assembleRelease` con Gradle 8.7 / JDK 17 y adjunta `visualcorp-letop-remote.apk` al mismo Release de GitHub.

La aplicación instalada en la PC de taller detectará la nueva versión automáticamente (o al pulsar **Buscar actualizaciones**).
