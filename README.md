# Visual Corp Control (v2.17.0) — Centro de Control Windows & Mando Remoto

Sistema de control remoto multi-impresora, operación de taller, oficina remota y telemetría en vivo para programas de impresión y producción en Windows (**LETOP, Galaxy, PrintExp, Maintop, PhotoPrint, Hoson, UltraPrint, LightBurn, RDWorks, SignMaster, AcroRIP** o variantes OEM), con interfaz glassmorphism y modos de vista por rol:

1. **Visual Corp Suite (Web)**: panel central en `visualcorp-suite` con mando remoto, vistas y macros, telemetría/costos, mantenimiento, bitácora y Modo TV / Pantalla de Taller.
2. **App Windows (`Visual Corp Control`, antes *Visual Corp Impresoras*)**: app Electron (`visualcorp-letop-bridge`) con navegación lateral (*Control*, *Marketing y video*, *Cola de impresión diaria*, *Macros y Secuencias*, *Telemetría y Watchdog*, *Mantenimiento*, *Diagnóstico PC*, *Red y Paquetes*, *Ajustes*), 6 modos de vista por rol (*Admin*, *Impresor*, *Taller*, *Inventario*, *Diseñador*, *Marketing y Video*), motor Win32 persistente DPI-aware (`scripts/win32-letop.ps1`), asistente de oficina remota (Tailscale + montaje automático SMB `W:`), Hot Folders (Diseño → RIP), diagnóstico de hardware/limpieza segura de PC, presets QR VDO.Ninja y confirmación por voz TTS.
3. **App Android (`Visual Corp Control`)**: app nativa Kotlin (`com.visualcorp.letopremote`) con descubrimiento en vivo por WebSocket Realtime, gestos en botón físico de volumen (1x/2x/3x), confirmación por voz TTS, alertas Watchdog, widget de escritorio y soporte retrocompatible de enlaces `vc-control://`, `vc-impresoras://` y `vc-letop://`.

---

## Auto-actualización (Windows y Android)

La versión de trabajo **v2.17.0** preserva los identificadores internos de versiones anteriores para no romper auto-actualizaciones ni configuraciones locales:
- **Repositorio GitHub:** `visualcorppublicidadmarketing-gif/visualcorp-letop-bridge`
- **Windows:** mantiene `appId: "com.visualcorp.letopbridge"` y `name: "visualcorp-letop-bridge"` (conservando `userData`). Al iniciar, `electron-updater` busca `latest.yml` y descarga el instalador `Visual-Corp-Control-Setup-<version>.exe`.
- **Android:** mantiene `applicationId: "com.visualcorp.letopremote"`. Al iniciar, `AppUpdater.kt` busca un APK adjunto al último release y Android solicita confirmación para instalarlo.
- **Publicación:** `.github/workflows/release.yml` compila y publica el instalador Windows, `latest.yml` y su blockmap al subir un tag `v*`. Adjunta el APK solo cuando se configura la firma persistente.
- **Firma Android:** el build de release se omite si faltan los secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` y `ANDROID_KEY_PASSWORD`; nunca publica un APK firmado con la clave debug. Conserva el mismo keystore que usan las instalaciones Android que deben actualizarse.

### Cómo publicar una versión

```bash
cd "E:\VISUAL CORP\apps\visualcorp-letop-bridge"
git tag v2.2.0
git push origin v2.2.0
```

El tag debe coincidir con `package.json`. `APP_VERSION_CODE` aumenta por ejecución de Actions y parte de 4 para superar la versión base actual.

---

## Novedades clave en v2.2.0

- **Control por sucursal:** registra varias impresoras, PCs puente y celulares; asigna programas y triggers por sucursal sin mezclar Gigaprint con Visual Corp.
- **Enrolamiento controlado:** códigos temporales de un solo uso, revocación de dispositivos y comandos persistentes con validación de destino.

## Novedades clave en v2.1.0

- **Interfaz Minimalista Glassmorphism sin sobrecarga:** menú lateral de 5 vistas en Windows, barra inferior de 4 pestañas en Android, 4 pestañas + Modo TV Kiosco en Visual Corp Suite.
- **Captura de pantalla en vivo bajo demanda (`capture_screenshot`):** verifica visualmente la ventana del RIP desde la web o el celular (< 90 KB JPEG vía Realtime), más soporte opcional para URL de cámara web del cabezal.
- **Watchdog automático de errores y atascos (`check_popups` + evento `alert`):** detecta popups/diálogos de error en Windows y dispara alerta inmediata con vibración fuerte y voz TTS en Android y Web.
- **Secuencias Multi-Paso (`run_sequence`):** encadena acciones, macros, atajos y pausas (ej. *Pausar → Espera → Limpieza → Continuar*).
- **Gestos 1x/2x/3x en botón físico de volumen + Voz TTS + Widget Android:** 1 toque pausa/continúa, 2 toques ejecutan acción secundaria, 3 toques pausan TODAS las impresoras; anuncios por voz en español y widget de escritorio de 1 toque.
- **Telemetría, Costos y Mantenimiento:** tinta CMYK/W, progreso/ETA, calculadora de costo real vs. cotizado con descuento rápido de rollo y exportación CSV, mantenimiento preventivo por horas de inactividad y bitácora multi-operador.

---

## Continuidad del trabajo

- **Objetivo:** Evolucionar la app de escritorio Windows a **Visual Corp Control** (rebranding completo desde *Visual Corp Impresoras*, conservando `com.visualcorp.letopbridge`, `visualcorp-letop-bridge` y `userData`), integrando control de impresoras, oficina remota (Tailscale/SMB), diagnóstico PC, hot folders y operación por roles.
- **Versión actual:** `2.17.0` (Windows Electron + Android Kotlin).
- **Novedades v2.17.0 (2026-12-08):**
  - Motor WebP/TIFF a prueba de errores (P0): cascada de 3 motores (`8BIM` embebido → `sharp` sin `sequentialRead` + `concurrency(1)` → Windows `IShellItemImageFactory` fallback), *lease* de 180 s, 3 reintentos automáticos y botón **Reintentar** en escritorio y web.
  - Discos a prueba de fallos y Roaming LAN ↔ Tailscale (P1): pre-vuelo TCP 445 (`runDiskPreflightDiagnostics`), traductor de errores Windows (`translateWindowsSmbError`), auto-recuperación de Error 1219, auto-detección de `New Artes Finales` y conmutación automática LAN ↔ Tailscale.
- **Novedades v2.16.0 (2026-12-08):**
  - Enlace automático Google → Rol/Vista mediante `get_my_visualcorp_access` y `src/role-profile-mapper.js`: al conectar con Google, la app fija la vista predeterminada y restringe el selector `#viewModeSelect` a los modos autorizados del trabajador.
  - Cola de Artes Finales WebP distribuida, Torre de Control Admin estilo Web, y publicación de release `v2.16.0`.
- **Cambios aplicados (2026-12-08):**
  - Rebranding completo en Windows (`package.json`, `src/main.js`, `src/renderer/index.html`, `src/renderer/app.js`, `scripts/win32-letop.ps1`, `scripts/test-bridge.mjs`, `.github/workflows/release.yml`), Android (`strings.xml`, `ConfigStore.kt` con soporte `vc-control://`, `MainActivity.kt`, `AppUpdater.kt`) y `visualcorp-suite` (`navigation.ts`, `ToolsHubPage.tsx`, `CreativeToolsPage.tsx`, `PrinterRemoteControl.tsx`).
  - Modularización de `src/main.js` extrayendo `src/hardware-audit.js`, `src/macros-routines.js` y `src/lan-utils.js` (conservando `module.exports` completo).
  - Modularización y mejoras UX/UI del renderer: `src/renderer/view-modes.js`, `src/renderer/renderer-utils.js`, barra lateral agrupada en 3 secciones dinámicas por rol y menú desplegable `Más acciones` en la cabecera de Control, con estilos glassmorphism y responsive sin overflow hasta 360 px.
  - **Cola de Artes Finales, Worker Pool distribuido y Torre de Control Admin:**
    - Migración aplicada en Supabase (`fleet_art_queue`, `fleet_pc_roles_map`, bucket privado `art-queue-thumbs` y RPCs `claim_next_art_queue_job` + `purge_expired_art_queue`).
    - Motor en `src/art-nomenclature.js` y `src/art-queue-worker.js` con escaneo exclusivo en raíz de `New Artes Finales`, debounce de estabilidad (3.5 s), lectura binaria de cabecera TIFF (64 KB), generación WebP con `sharp` (desempaquetado vía `asarUnpack`), caché diaria auto-depurable, etiquetado automático por PC de origen + nomenclatura estricta (con soporte futuro `dynamic_pool`) y archivado automático al mover archivos a subcarpetas.
    - Vistas `Cola de Artes` (`#view-art-queue`) y `Torre de Control` (`#view-fleet-tower`, exclusiva para Admin) con filtros, ordenamiento, zoom de miniatura y mando remoto multi-PC.
  - Verificación y empaquetado local: `npm.cmd test` (30/30 en `test-bridge.mjs` + 23/23 en `node --test`, incluyendo `scripts/test-art-queue.mjs`), `npm.cmd run dist` (`dist/Visual-Corp-Control-Setup-2.15.0.exe`, `.blockmap` y `latest.yml`) y `npm.cmd run build:checked` en `visualcorp-suite` completados sin errores.
- **Pendientes:** Compilar APK Android firmado (requiere secrets/keystore de release) y publicar release cuando se autorice un tag `v*` o despliegue de `visualcorp-suite`.
- **Estado de aprobación:** Implementado, probado y empaquetado localmente; sin publicación ni tag remoto ejecutado.
