# Visual Corp Impresoras (v2.2.0) — Centro de Operaciones Multi-Impresora & Mando Remoto

Sistema multi-impresora de control remoto, protección contra errores y telemetría en vivo para programas de impresión en Windows (**LETOP, Galaxy, PrintExp, Maintop, PhotoPrint, Hoson, UltraPrint** o cualquier variante OEM), con estética **minimalista glassmorphism** y navegación por vistas/pestañas para mantener limpia la pantalla principal:

1. **Visual Corp Suite (Web)**: panel central con **4 pestañas** (*Mando*, *Vista y Macros*, *Telemetría y Costos*, *Mantenimiento y Bitácora*) + **Modo TV / Pantalla de Taller (Kiosco)**, clave persistente fija, calculadora de costo real/descuento de rollo, captura en vivo/cámara y voz TTS.
2. **Puente Windows (`Visual Corp Impresoras`)**: app Electron con **menú lateral glassmorphism de 5 vistas** (*Control*, *Macros y Secuencias*, *Telemetría y Watchdog*, *Mantenimiento*, *Ajustes*), motor Win32 persistente DPI-aware v2 (`scripts/win32-letop.ps1`), selector de ventanas sin `.exe`, detección UIPI + reinicio como Administrador, `SendInput`, captura de pantalla JPEG, Watchdog de popups de error, secuencias multi-paso, voz TTS e inspector REA (JSON).
3. **App Android (`Impresoras`)**: app nativa Kotlin con **barra inferior de 4 pestañas** (*Mando*, *Vista y Macros*, *Taller*, *Ajustes*), descubrimiento en vivo por WebSocket Realtime, gestos diferenciados en botón físico de volumen (1x Pausar/Continuar, 2x Acción secundaria, 3x Pausar TODAS), confirmación por voz TTS, alertas Watchdog con vibración fuerte y **Widget de escritorio Android**.

---

## Auto-actualización (Windows y Android)

La versión de trabajo **v2.2.0** preserva los identificadores internos de v1.0.0 y v2.1.0:
- **Repositorio GitHub:** `visualcorppublicidadmarketing-gif/visualcorp-letop-bridge`
- **Windows:** mantiene `appId: "com.visualcorp.letopbridge"`. Al iniciar, `electron-updater` busca `latest.yml` y descarga la versión nueva; aplica la instalación cuando se cierra la app o se elige reiniciarla.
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

- **Objetivo:** Evolucionar **Visual Corp Impresoras** a v2.2.0 para controlar equipos, puentes, celulares, programas y triggers por sucursal.
- **Versión anterior:** `2.1.0` (Windows Electron + Android Kotlin + Visual Corp Suite Web).
- **Cambios aplicados (2026-11-30):** Menú lateral 5 vistas en Windows + `screenshot` + `check_popups` + secuencias + mantenimiento + bitácora + TTS; barra inferior 4 pestañas en Android + `VoiceAnnouncer` + gestos 1x/2x/3x + `ImpresorasWidgetProvider`; 4 pestañas + Modo TV Kiosco + calculadora costos/rollo + TTS en Visual Corp Suite.
- **Pendientes:** Verificar la compilación Android firmada y probar el enrolamiento y control con las PCs e impresoras reales; confirmar en cada celular la firma compatible de la instalación actual.
- **Estado de aprobación:** La funcionalidad multi-sucursal está implementada localmente; la publicación depende de los checks y de la disponibilidad de la clave Android persistente.
