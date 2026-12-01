# Visual Corp Impresoras (v2.1.0) — Centro de Operaciones Multi-Impresora & Mando Remoto

Sistema multi-impresora de control remoto, protección contra errores y telemetría en vivo para programas de impresión en Windows (**LETOP, Galaxy, PrintExp, Maintop, PhotoPrint, Hoson, UltraPrint** o cualquier variante OEM), con estética **minimalista glassmorphism** y navegación por vistas/pestañas para mantener limpia la pantalla principal:

1. **Visual Corp Suite (Web)**: panel central con **4 pestañas** (*Mando*, *Vista y Macros*, *Telemetría y Costos*, *Mantenimiento y Bitácora*) + **Modo TV / Pantalla de Taller (Kiosco)**, clave persistente fija, calculadora de costo real/descuento de rollo, captura en vivo/cámara y voz TTS.
2. **Puente Windows (`Visual Corp Impresoras`)**: app Electron con **menú lateral glassmorphism de 5 vistas** (*Control*, *Macros y Secuencias*, *Telemetría y Watchdog*, *Mantenimiento*, *Ajustes*), motor Win32 persistente DPI-aware v2 (`scripts/win32-letop.ps1`), selector de ventanas sin `.exe`, detección UIPI + reinicio como Administrador, `SendInput`, captura de pantalla JPEG, Watchdog de popups de error, secuencias multi-paso, voz TTS e inspector REA (JSON).
3. **App Android (`Impresoras`)**: app nativa Kotlin con **barra inferior de 4 pestañas** (*Mando*, *Vista y Macros*, *Taller*, *Ajustes*), descubrimiento en vivo por WebSocket Realtime, gestos diferenciados en botón físico de volumen (1x Pausar/Continuar, 2x Acción secundaria, 3x Pausar TODAS), confirmación por voz TTS, alertas Watchdog con vibración fuerte y **Widget de escritorio Android**.

---

## Auto-actualización (Windows y Android)

Esta versión **v2.1.0** preserva los identificadores internos de v1.0.0 para que todas las instalaciones existentes se actualicen automáticamente al publicar el release:
- **Repositorio GitHub:** `visualcorppublicidadmarketing-gif/visualcorp-letop-bridge`
- **Windows:** mantiene `appId: "com.visualcorp.letopbridge"` (`electron-updater` descarga `latest.yml` + `Visual-Corp-Impresoras-Setup-2.1.0.exe`).
- **Android:** mantiene `applicationId: "com.visualcorp.letopremote"` (`AppUpdater.kt` descarga `visualcorp-letop-remote.apk` desde `releases/latest`).
- **CI/CD activado:** `.github/workflows/release.yml` compila y publica ambos artefactos automáticamente al subir el tag `v2.1.0`.

### Cómo publicar v2.1.0 para disparar las auto-actualizaciones

```bash
cd "E:\VISUAL CORP\apps\visualcorp-letop-bridge"
git add .
git commit -m "feat: Visual Corp Impresoras v2.1.0 glassmorphism, vistas/pestanas, Watchdog, captura, TTS y widget"
git tag v2.1.0
git push origin main --follow-tags
```

> **Importante (Android):** verifica que los secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` y `ANDROID_KEY_PASSWORD` en GitHub correspondan al mismo keystore con el que se firmó el APK instalado, para que Android permita actualizar sin desinstalar.

---

## Novedades clave en v2.1.0

- **Interfaz Minimalista Glassmorphism sin sobrecarga:** menú lateral de 5 vistas en Windows, barra inferior de 4 pestañas en Android, 4 pestañas + Modo TV Kiosco en Visual Corp Suite.
- **Captura de pantalla en vivo bajo demanda (`capture_screenshot`):** verifica visualmente la ventana del RIP desde la web o el celular (< 90 KB JPEG vía Realtime), más soporte opcional para URL de cámara web del cabezal.
- **Watchdog automático de errores y atascos (`check_popups` + evento `alert`):** detecta popups/diálogos de error en Windows y dispara alerta inmediata con vibración fuerte y voz TTS en Android y Web.
- **Secuencias Multi-Paso (`run_sequence`):** encadena acciones, macros, atajos y pausas (ej. *Pausar → Espera → Limpieza → Continuar*).
- **Gestos 1x/2x/3x en botón físico de volumen + Voz TTS + Widget Android:** 1 toque pausa/continúa, 2 toques ejecutan acción secundaria, 3 toques pausan TODAS las impresoras; anuncios por voz en español y widget de escritorio de 1 toque.
- **Telemetría, Costos y Mantenimiento:** tinta CMYK/W, progreso/ETA, calculadora de costo real vs. cotizado con descuento rápido de rollo y exportación CSV, mantenimiento preventivo por horas de inactividad y bitácora multi-operador.

---

## Continuidad del trabajo

- **Objetivo:** Evolucionar **Visual Corp Impresoras** a v2.1.0 como centro de operaciones multi-impresora con diseño minimalista glassmorphism, vistas/pestañas limpias, Watchdog, captura en vivo, secuencias, TTS, costos, mantenimiento, Modo TV y widget Android.
- **Versión de trabajo:** `2.1.0` (Windows Electron + Android Kotlin + Visual Corp Suite Web).
- **Cambios aplicados (2026-11-30):** Menú lateral 5 vistas en Windows + `screenshot` + `check_popups` + secuencias + mantenimiento + bitácora + TTS; barra inferior 4 pestañas en Android + `VoiceAnnouncer` + gestos 1x/2x/3x + `ImpresorasWidgetProvider`; 4 pestañas + Modo TV Kiosco + calculadora costos/rollo + TTS en Visual Corp Suite.
- **Pendientes:** Hacer commit/tag `v2.1.0` y push (acción del usuario) para que GitHub Actions publique Windows + Android y desplegar Visual Corp Suite; probar en vivo frente a las PCs reales de impresoras y capturar diagnóstico REA para calibrar lectura exacta de tinta/metros del software RIP instalado.
- **Estado de aprobación:** Implementado y verificado localmente (`node --check`, `win32-letop.ps1 -Mode worker`, 30 XML + 9 Kotlin estático, `npm run build:checked` en Suite); pendiente de publicación por el usuario.
