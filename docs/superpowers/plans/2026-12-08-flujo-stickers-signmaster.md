# Flujo de stickers y SignMaster — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers-executing-plans to implement this plan task-by-task after the user reviews and approves the detailed implementation plan. Track steps with checkbox syntax.

**Goal:** Diseñar e implementar, por etapas, un flujo trazable de stickers en Visual Corp Control desde la entrega del diseño hasta la devolución del vinil troquelado, investigando antes si existe una forma oficial y segura de integrar SignMaster con la Foison.

**Architecture:** Visual Corp Control gestionará las órdenes, archivos, responsables, estados, evidencias y traspasos entre diseño, impresión y corte. SignMaster seguirá interpretando el archivo de corte y controlando la plotter; solo se automatizará el envío físico si existe una interfaz oficialmente documentada, está soportada por la unidad instalada y Esteban autoriza una prueba supervisada.

**Tech Stack:** Repositorio actual apps/visualcorp-letop-bridge (Electron/Node.js, renderer y helpers Windows); Supabase y apps/visualcorp-suite únicamente si la arquitectura existente y una necesidad comprobada requieren consultar o enlazar datos. Confirmar tecnologías, almacenamiento y contratos en el código antes de proponer cambios.

**Spec:** docs/FLUJO_STICKERS_Y_EQUIPO_2026-12-08.md, estas instrucciones y las guías de proyecto indicadas abajo.

## Global Constraints

- La fecha inicial 2026-12-01 de las fichas de personal es provisional y no acredita fecha real de ingreso.
- No activar ni modificar cálculos operativos de salarios, pagos, deudas u otros valores financieros hasta que Esteban lo confirme.
- No duplicar personal ni crear cuentas o permisos por inferencia; asociar Google/CRM solo con identidad existente coincidente.
- Priorizar opciones sin costo adicional y reutilizar componentes, servicios e infraestructura existentes.
- Conservar originales y cambios locales; no publicar, desplegar, escribir en producción ni enviar mensajes externos.
- No ejecutar cortes ni enviar trabajos físicos a la Foison durante esta etapa.
- No inventar modelo, conexión, licencia, ajustes de cuchilla, presión, velocidad, sangrado ni tipo de corte.
- No enviar código privado, datos de clientes ni credenciales a generadores externos.
- Los cargos y parejas de trabajo describen la operación; no son permisos de acceso.
- Antes de cambiar cualquier interfaz, seguir las instrucciones de AGENTS.md para arquitectura, patrones, accesibilidad y responsive.

## Review Focus

- El PNG puede ser solo una imagen y carecer de vector de troquel; bloquear el avance hasta verificar o crear y revisar el contorno.
- Las marcas ARMS deben pertenecer a la misma salida de impresión que recibe Billy y debe conservarse la escala, orientación y versión que luego corta Jonathan.
- Un preset o control remoto de la ventana de SignMaster no demuestra que Visual Corp Control pueda emitir órdenes al hardware.
- No cambiar fichas de personal ni crear vínculos de cuenta sin una coincidencia única y auditable; tampoco inferir permisos desde el cargo.
- Toda desconexión, archivo faltante, reimpresión o reproceso debe conservar historial y evitar marcar el trabajo como terminado antes de la confirmación humana.

---

## Encargo para Antigravity

Actúa como ingeniero de producto e integración para Visual Corp. Necesito que investigues cómo añadir a Visual Corp Control el flujo real de etiquetas y stickers de Visual Corp, y que prepares una propuesta de implementación concreta, creativa y de bajo costo. Usa como fuente de verdad el repositorio y los documentos del proyecto; separa claramente lo confirmado, lo inferido y lo pendiente.

### 1. Contexto operativo confirmado

El flujo actual es:

1. Un diseñador entrega a Jonathan un archivo Illustrator o PNG para fabricar etiquetas o stickers.
2. Jonathan prepara el trabajo y lo envía a impresión.
3. Billy imprime el vinil y devuelve a Jonathan exactamente esa impresión.
4. Jonathan coloca el material en la plotter Foison de 1,30 m, valida el archivo y las marcas en SignMaster, y troquela el vinil.
5. El trabajo queda listo para entregar o, si falla, vuelve a impresión/diseño para reproceso.

Equipo indicado:

| Persona | Función conocida |
|---|---|
| Vicky | Asesora 1 y coordinadora de taller; trabaja habitualmente con Jonathan |
| Jonathan | Diseñador 1; recibe los artes de etiquetas y realiza el troquelado |
| Karla | Asesora 2 |
| Diana | Diseñadora 2; trabaja habitualmente con Karla |
| Arianna | Marketing |
| Esteban | Diseñador de marketing y administrador general; su cargo actual en las fichas es Marketing |
| Billy | Impresión; maneja dos computadoras y dos impresoras |
| Camila | Sublimación e inventario |
| Jefferson, Geovanny, Omar y Sandro | Taller |

Las parejas de trabajo son habituales, no exclusivas. Los registros del personal y la corrección de fechas ya existen en el sistema; verifica el estado actual antes de tocar datos. El inicio 2026-12-01 es provisional para el sistema, no una fecha laboral confirmada. Esteban avisará cuándo usar Visual Corp Control para cálculos reales de pagos, deudas, salarios u otros valores. No cambies salarios, períodos laborales, fichas existentes ni saldos como parte del flujo de stickers.

Revisa si las personas ya tienen vínculos correctos con CRM y Google. No dupliques empleados, usuarios ni contactos. Usa solamente una coincidencia única basada en la identidad existente autorizada; si falta una cuenta o hay ambigüedad, deja ese vínculo pendiente para revisión. Nunca pidas ni guardes contraseñas. No conviertas los cargos anteriores automáticamente en permisos.

### 2. Auditoría obligatoria antes de proponer arquitectura

Primero lee:

- AGENTS.md y las reglas locales del repositorio.
- 00_Guia_y_contexto/CONTEXTO_MAESTRO.md y 00_Guia_y_contexto/INDICE.md.
- .agents/skills/visualcorp-coordinator/SKILL.md y el router de skills.
- docs/FLUJO_STICKERS_Y_EQUIPO_2026-12-08.md.
- La nota de continuidad de Visual Corp Control en Obsidian, si el vault está disponible; si no, decláralo pendiente.
- El estado real de Git, rama y cambios sin commit. Hay trabajo local en curso en este repositorio; inspecciona cada cambio y conserva todos los archivos modificados o sin seguimiento. No los reviertas, sobrescribas, resetees ni incluyas en un commit ajeno.

Inspecciona, como mínimo, los puntos de entrada existentes en:

- src/main.js: preset de SignMaster, IPC, permisos y ventanas.
- src/preload.js: APIs que el renderer puede invocar.
- src/renderer/: navegación, vistas, diseño, permisos y patrones compartidos.
- src/art-queue-worker.js y src/art-nomenclature.js: comportamiento de la cola actual, rutas y nomenclatura.
- scripts/win32-letop.ps1: capacidades reales de interacción con ventanas/procesos de Windows.
- README.md, configuración, almacenamiento, sincronización y migraciones relacionadas.
- apps/visualcorp-suite/supabase/migrations solo si se confirma que la función requiere datos o permisos de esa aplicación.

La cola genérica de artes tiene reglas de alcance propias. No la amplíes ni cambies el escaneo de New Artes Finales sin comprobar cómo funciona y por qué sería apropiado para una orden que atraviesa impresión, retorno de material y troquelado.

Comprueba el release/código actual en vez de asumir que una versión publicada garantiza el estado de la rama de trabajo. Como pista para la investigación, Visual Corp Control v2.18.0 tiene un preset denominado SignMaster / CutStudio — Plotter de Corte; el código consultado selecciona el proceso/ventana y configura supervisión/telemetría. Esto ayuda a identificar o vigilar la aplicación, pero no demuestra una API de corte.

### 3. Investigación técnica de la máquina y SignMaster

Investiga documentación oficial y la instalación real, si hay acceso autorizado a la PC de Jonathan:

- Modelo y número de serie en la placa de la plotter; no deducirlos solo por “Foison de 1,30 m”.
- Conexión real de la unidad (USB, red u otra), driver/controlador instalado, puerto configurado y PC que la opera.
- Nombre, edición, versión y licencia de SignMaster; distinguir CUT, CUT+ARMS, PRO u otra edición.
- Si el modelo y la edición concreta soportan lectura de las marcas que se utilizarán, impresión en otra máquina y corte de contorno.
- Formatos de entrada de cada edición y qué pasa con AI/PDF/SVG/PNG; confirmar si el archivo raster necesita vectorizar o dibujar el contorno.
- Si existe una API, CLI, mecanismo de línea de comandos, spooler o integración oficialmente documentada para que otra aplicación abra un trabajo o solicite el corte. Busca manuales/FAQ del fabricante y documentación del driver. Registra evidencia y limitaciones.

Fuentes iniciales oficiales que debes volver a comprobar y complementar:

- Foison S48 PRO CAM, solo como posible modelo candidato, no como identificación de nuestra máquina: https://loja.foison.com.br/plotter-de-recorte-profissional-foison-s48-pro-cam-multimark-servo
- SignMaster CUT/CUT+ARMS y comparación de módulos: https://www.signmaster.software/products/cut/
- Asistente de corte de contorno: https://www.signmaster.software/products/product_feature/vinyl-cutting/contour-cutting-wizard/
- Importación de vectores: https://www.signmaster.software/products/product_feature/import-export-publish/import-vectors/
- Importación de imágenes raster: https://www.signmaster.software/products/product_feature/images-bitmaps/import-export/
- Lista de cortadoras e impresoras compatibles y centro de ayuda desde el sitio oficial de SignMaster. Si el listado exige número de serie, no introduzcas ni compartas uno sin autorización.
- Release de Visual Corp Control v2.18.0 como referencia de versión, no sustituto de revisar el código actual: https://github.com/visualcorppublicidadmarketing-gif/visualcorp-letop-bridge/releases/tag/v2.18.0

Devuelve una matriz de factibilidad que compare: API/CLI oficial; archivo o proyecto que SignMaster abra de forma normal; apertura de carpeta/archivo y enfoque de ventana con supervisión; y automatización GUI no oficial. Para cada opción incluye evidencia, costo adicional, riesgo, dependencias y recomendación. Si no encuentras una API oficial, dilo directamente y plantea la alternativa asistida. No llames “integración directa” a enfocar una ventana, mostrar telemetría o poner un botón que haga clic por coordenadas.

### 4. Diseño de la experiencia y de los datos

Propón una sección o cola propia para Etiquetas y stickers, reutilizando piezas compartidas cuando corresponda. Debe representar la transferencia física entre estaciones, no solo la existencia de un archivo en una carpeta.

Como base para validar contra la arquitectura actual, considera:

- Identificador consecutivo o código único de orden y vínculo al cliente/CRM solo si existe una referencia confiable.
- Solicitante, asesora, diseñador, responsable actual y timestamps de cada traspaso.
- Cantidad, ancho y alto finales, material/acabado y notas de producción; campos que el equipo no haya confirmado deben poder quedar pendientes.
- Archivo original inmutable y referencias versionadas a arte de impresión, contorno de corte y evidencia/foto de devolución. No sobrescribir el original ni mover archivos sin preservar su procedencia.
- Historial de estados con usuario, fecha y motivo; acciones de reproceso, cancelación y devolución.
- Computadora/impresora seleccionada para Billy solo si los recursos actuales están identificados; no asumas nombres, capacidad o asignación automática.
- Responsables sugeridos por el flujo (Jonathan prepara/valida corte; Billy imprime) como valor editable, no como bloqueo permanente de asignaciones cruzadas.
- Permisos explícitos para ver, preparar, imprimir, validar y confirmar el corte. Derívalos del modelo de acceso existente, no del nombre del puesto.

Etapas a evaluar: Recibido → Revisión de arte → Preparando contorno/marcas → Listo para imprimir → En impresión → Impreso/retorno pendiente → Devuelto a Jonathan → Validación de marcas y contorno → Listo para troquelar → Corte confirmado por operador → Terminado; permitir Reproceso, En espera o Cancelado con motivo e historial.

El sistema debe mostrar que “corte confirmado por operador” es una confirmación humana. No marcar como terminado al solo abrir SignMaster, enviar a imprimir, detectar actividad de la ventana o recibir un estado del spooler.

### 5. Ideas creativas que puedes evaluar

Prioriza ideas útiles, sencillas, gratuitas y compatibles con la forma real de trabajar:

1. **Tarjeta de producción tipo “pasaporte del sticker”**: cada orden muestra arte, tamaño, cantidad, responsable y paso actual.
2. **QR interno por orden** para abrir la ficha al recibir o devolver la impresión; debe identificar la orden, no exponer datos sensibles.
3. **Vista previa con capas alternables**: arte de impresión, línea de troquel y marcas de registro. Alerta visible si solo hay PNG y todavía no existe contorno revisado.
4. **Checklist de pre-vuelo breve**: tamaño/escala, cantidad, orientación, sangrado/contorno si aplica, marcas de registro, versión enviada a Billy y confirmación de que volvió la misma tirada.
5. **Botón “Abrir en SignMaster / enfocar ventana”** solo si el código y el entorno confirman que es seguro y soportado; junto a él, un paso manual explícito de “Jonathan validó y confirmó”.
6. **Reproceso de un clic** que conserve la orden original, explique el motivo (arte, registro, escala, impresión, material u otro) y deje rastreable qué versión se repitió.
7. **Panel de trabajos detenidos**: cuánto tiempo lleva cada trabajo en impresión o esperando retorno/corte, sin convertir tiempos en metas laborales.
8. **Resumen operativo no financiero**: órdenes completadas, tiempo entre etapas y causas de reproceso. No calcular pagos, deudas, salarios, comisiones ni productividad laboral individual.

No crees presets de materiales con presión, velocidad, cuchilla o márgenes inventados. Se pueden proponer como mejora futura solo después de recopilar valores confirmados por Jonathan, el fabricante o una prueba autorizada.

### 6. Entregable de esta primera fase

En esta interacción realiza lectura e investigación y prepara:

1. Un resumen de lo que ya existe en Visual Corp Control y qué conviene reutilizar.
2. La matriz de factibilidad SignMaster/Foison con hechos, enlaces, incertidumbres y costos.
3. Un flujo propuesto paso a paso, incluyendo las responsabilidades de Jonathan y Billy y el control del retorno físico.
4. Un modelo de datos e interfaces propuestos, indicando qué se conoce y qué depende de revisar el código o confirmar la máquina.
5. Ideas creativas priorizadas por valor, costo y riesgo.
6. Un plan de implementación ejecutable, con archivos concretos a crear/modificar, interfaces, permisos, migraciones si fueran necesarias y verificaciones por tarea. Guárdalo bajo docs/superpowers/plans/ con fecha y nombre; si hay subsistemas independientes, sepáralos en planes distintos.

**No escribas código ni cambies datos en esta primera fase.** Presenta el plan para que Esteban confirme que refleja el flujo y después se decidirá la ejecución. No publiques ni despliegues. No ejecutes ninguna acción física en la plotter.

### 7. Criterios de aceptación para el futuro desarrollo

El plan de desarrollo solo se considera adecuado si permite:

- Seguir una orden desde el archivo original hasta la devolución y troquelado, con responsable e historial en cada paso.
- Mantener separados arte imprimible y contorno de corte y evitar confusiones de escala/orientación/versión.
- Registrar los dos recursos de impresión de Billy sin afirmar que están disponibles hasta verificarlos.
- Mantener el corte dentro de SignMaster con confirmación manual, salvo que una API oficial y el modelo/licencia reales demuestren otra posibilidad y Esteban autorice probarla.
- Reutilizar autenticación, permisos, almacenamiento y componentes existentes sin copiar módulos ni abrir brechas.
- Mantener responsive, accesible y sin desbordamiento, incluido ancho laptop de 1280–1366 px con barra lateral abierta.
- No duplicar ni modificar de forma colateral las fichas del personal, el CRM, las cuentas de Google o cálculos financieros.
- Declarar cada dato todavía pendiente y cerrar el informe con la diferencia entre lo investigado, lo implementado y lo probado.

Fin del prompt.