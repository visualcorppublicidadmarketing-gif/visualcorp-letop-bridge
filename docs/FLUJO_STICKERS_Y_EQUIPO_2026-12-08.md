# Flujo de etiquetas y equipo operativo

Fecha: 2026-12-08. Estado: información proporcionada por Esteban; pendiente de implementación y validación.

## Flujo actual de etiquetas y stickers

1. Los diseñadores envían a Jonathan un archivo de Illustrator o PNG para etiquetas o stickers.
2. Jonathan, diseñador que trabaja con Vicky (asesora 1), envía el trabajo a imprimir.
3. El impresor devuelve la impresión a Jonathan.
4. Jonathan troquela el vinil impreso enviándolo a cortar en la plotter Foison de 1,30 m con SignMaster; así se completa el flujo.

El modelo exacto de la plotter, la conexión y las posibilidades de integración automática están pendientes de confirmar. No se ha implementado ni probado la integración.

## Equipo indicado

- Vicky: asesora 1 y coordinadora de taller; diseñador asociado Jonathan.
- Jonathan: diseñador 1, trabaja con Vicky y realiza el troquelado.
- Karla: asesora 2; diseñadora asociada Diana.
- Diana: diseñadora 2, trabaja con Karla.
- Arianna: marketing.
- Esteban: diseñador de marketing y administrador general; cargo actual en marketing.
- Billy: impresión; maneja dos computadoras y dos impresoras.
- Camila: sublimación e inventario.
- Jefferson, Geovanny, Omar y Sandro: taller.

Las asociaciones describen el funcionamiento actual y no impiden otras asignaciones. Fechas de ingreso, apellidos faltantes y vinculación de cuentas pendientes de verificación; no inferir permisos desde el cargo.

Fuente: instrucciones de Esteban en este chat, 2026-12-08.

## Fecha provisional para puesta en marcha (2026-12-08)

Esteban indicó usar el 1 de diciembre de 2026 como fecha inicial provisional de las nuevas fichas mientras se comienza con el sistema. Esta fecha no confirma el ingreso laboral real. Esteban avisará cuándo se utilizará realmente el sistema para cálculos de pagos, deudas, salarios y similares; hasta entonces las cifras automáticas son referenciales y no están autorizadas como base operativa. En producción, Jonathan quedó por error con 8 de diciembre por el selector y su período laboral no permite editar la fecha inicial; corrección pendiente. La ficha previa de Esteban conserva 28 de septiembre de 2026 y su historial existente.

## Análisis de SignMaster y del flujo de stickers (2026-12-08)

### Compatibilidad encontrada

La ficha oficial de Foison para la S48 PRO CAM coincide con la medida mencionada: 130 cm de boca, 120 cm de área útil para corte simple y 116,5 cm para corte de contorno. La ficha indica conexión por USB, pendrive o red y compatibilidad con SignMaster Cut + Arms y SignMaster V5 PRO. La unidad instalada todavía no está identificada por su placa, así que S48 PRO CAM es un modelo candidato, no una confirmación.

SignMaster importa vectores AI y formatos como DXF, EPS, PDF y SVG; también importa imágenes PNG/JPG. Su Contour Cutting Wizard permite definir el contorno y marcas de registro y trabajar con una impresora y una cortadora separadas. Para una impresión PNG, el bitmap no garantiza por sí solo un trazado de corte limpio: Jonathan tendría que crear o revisar el vector de contorno en SignMaster. El archivo AI sirve mejor para conservar líneas vectoriales si el diseñador las prepara correctamente.

La versión publicada de Visual Corp Control v2.18.0 ya incluye un preset SignMaster / CutStudio. El preset selecciona la ventana y proceso de SignMaster y configura el Watchdog y las reglas de telemetría. La app también dispone de control remoto de ventanas de Windows. Esto puede facilitar supervisión, captura e interacción asistida con el programa en la PC de Jonathan, pero no demuestra que Visual Corp Control tenga una API externa de SignMaster ni que pueda enviar por sí mismo una orden de corte al hardware. La documentación pública consultada describe el envío desde SignMaster mediante Send-To-Cutter / Vinyl Spooler; no confirma una API o una interfaz de línea de comandos para que otra app dispare ese envío.

### Flujo recomendado para el equipo

1. El diseñador entrega a Jonathan el original AI o PNG. Jonathan registra una referencia de trabajo, cantidad, tamaño final, material y archivo fuente sin sustituir el original.
2. Antes de imprimir, Jonathan revisa o prepara el vector de troquel y las marcas de registro del trabajo en SignMaster. Esto mantiene alineado el corte con la impresión cuando se usa la cámara/ARMS.
3. Jonathan entrega a Billy la salida de impresión con sus marcas ya incluidas. Billy imprime y devuelve exactamente esa tirada, conservando tamaño, orientación y escala del trabajo.
4. Jonathan carga la devolución en la Foison, abre el mismo trabajo en SignMaster, valida la lectura de marcas y el contorno, y confirma manualmente el envío del corte.
5. Jonathan registra el resultado en Visual Corp Control como terminado o para reproceso y devuelve el material al flujo de entrega.

Estados útiles para la futura cola: recibido; revisión de diseño/troquel; listo para impresión; en impresión; impreso y devuelto; listo para troquelar; en corte; terminado o reproceso. Billy debe figurar como responsable de impresión cuando el trabajo le llegue; Jonathan como responsable de preparar el corte y ejecutar el troquelado. La asociación actual con Vicky se registra como contexto de asesoría, sin bloquear otras asignaciones.

### Integración con Visual Corp Control

- Aprovechar el preset existente de SignMaster para identificar la PC y la ventana del programa, y para soporte remoto supervisado.
- Mantener en Visual Corp Control la referencia, responsables, fechas, estado y ubicación de los archivos originales y listos para impresión/corte.
- Recomiendo una cola dedicada de stickers o un tipo de trabajo con sus estados propios; la Cola de Artes Finales existente inspecciona una carpeta específica y no registra por sí sola el retorno de impresión ni el troquelado.
- Dejar a SignMaster como responsable de interpretar marcas, parámetros de corte y envío al controlador Foison. No automatizar el clic de envío al plotter hasta identificar el modelo/driver/puerto exactos y validar en la máquina un trabajo real con supervisión.

No se hizo prueba física con la Foison. Antes de automatizar hay que confirmar la etiqueta del modelo, la edición/licencia exacta de SignMaster en la PC de Jonathan y si está conectada por USB o red. Las presiones, velocidades, cuchilla, sangrado, distancia del contorno y corte kiss-cut o through-cut dependen del vinil y del acabado del trabajo; no están definidos en este análisis.

### Fuentes

- [Foison S48 PRO CAM: medidas, conexiones y software compatible](https://loja.foison.com.br/plotter-de-recorte-profissional-foison-s48-pro-cam-multimark-servo)
- [SignMaster CUT y módulos de contorno / Vinyl Spooler](https://www.signmaster.software/products/cut/)
- [SignMaster: marcas de registro y corte en dispositivo separado](https://www.signmaster.software/products/product_feature/vinyl-cutting/contour-cutting-wizard/)
- [SignMaster: importación de vectores AI](https://www.signmaster.software/products/product_feature/import-export-publish/import-vectors/)
- [SignMaster: importación de imágenes PNG](https://www.signmaster.software/products/product_feature/images-bitmaps/import-export/)
- [Visual Corp Control v2.18.0 publicado](https://github.com/visualcorppublicidadmarketing-gif/visualcorp-letop-bridge/releases/tag/v2.18.0)
- Código local: ../src/main.js (preset SignMaster y configuración del preset); ../scripts/win32-letop.ps1 (interacción Win32 de ventana, mouse y teclado).
