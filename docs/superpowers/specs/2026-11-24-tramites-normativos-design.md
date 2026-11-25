# Trámites normativos: pasos predefinidos y registro con datos mínimos

Fecha: 2026-11-24 · Estado: **aprobado por Edson el 2026-11-24** · Rama: `feature/tramites-normativos` (desde `feature/ui-monday`)

## Intención y por qué

Edson, sobre el flujo de trámites actual: *"al registrar los pasos hay muchos datos; en lugar de ello solo
quiero datos mínimos, tales como número de registro o foto del documento. Entonces ya deberían estar
predefinidos los pasos del trámite de acuerdo a la ley y el reglamento de la 32069, y los demás por la Ley
del Procedimiento Administrativo General; prácticamente una tabla con nombre de paso, plazo, tipo de día,
nota y adjunto."* Pidió "algo similar a Bizagi". Lo que toma de Bizagi (interpretación mía, que Edson aceptó)
es **el proceso ya definido, donde la persona solo completa cada actividad con lo mínimo**; no pidió dibujar
diagramas.

Hoy registrar un paso pide siete datos: qué se registra, fecha, n.º de documento, asiento del cuaderno,
nota, archivo y foto. Quienes usan AcroDocs lo abren desde el celular, en obra o frente a la mesa de partes;
necesitan anotar el número de registro o fotografiar el cargo y seguir.

Los dos casos reales que originaron el flujo (spec `2026-11-17-flujo-tramite-design.md`) siguen siendo el
criterio: se pasó el plazo de 10 días hábiles para presentar una ampliación de plazo, y la entidad se pasó
de su plazo para pronunciarse.

## Dos proyectos, en este orden

- **A. El mecanismo** (este documento): la tabla del trámite, el registro mínimo y los campos que los pasos
  necesitan para mostrar su base legal.
- **B. El contenido normativo** (se diseña aparte, por lotes): cargar en el catálogo los trámites de la Ley
  32069 y su Reglamento (D.S. 009-2025-EF, vigente desde el 22-04-2025 y modificado por el D.S. 001-2026-EF)
  y del TUO de la Ley del Procedimiento Administrativo General (D.S. 004-2019-JUS), con su artículo y su
  plazo extraídos del **texto oficial**. Edson acordó para el primer lote los 9 trámites que ya están más
  recepción de obra, liquidación, resolución de contrato y los recursos de reconsideración y apelación.
  Hasta que Edson confirme un plazo queda como "por verificar" y no genera alertas.

El mecanismo se construye primero y funciona con el contenido que el catálogo tiene hoy.

## Metas

- **Ficha del trámite como tabla**, con las columnas Paso, Quién, Plazo, Día (hábiles o calendario), Vence,
  Nota, N.º de registro y Adjunto; en celular, una tarjeta por paso.
- **Registro mínimo:** un N.º de registro o una foto/archivo (basta uno), y la fecha de hoy con opción de
  cambiarla.
- **Cada paso muestra su base legal** (`norma`) y una `nota`, y su tipo de día.
- El motor actual se conserva: plazos encadenados, alertas, observaciones y su levantamiento, silencio
  positivo confirmado por una persona.
- La pestaña **Trámites** del contrato lista los trámites normativos del contrato (no los internos).

## No metas

- Diagramas, ramas, pasos en paralelo o un editor visual de procesos (podrían venir después).
- Cargar el contenido de la norma (Proyecto B), salvo lo que el catálogo ya trae.
- Pantalla de Mesa de partes, notificaciones, OCR de cargos, firma digital.
- Cambiar cómo se calcula el plazo, el estado derivado o las alertas: `src/lib/flujo.js` no cambia.
- Migrar o borrar datos existentes.
- Cambiar el generador «Generar workflows de trámite» del Catálogo: el Proyecto B decidirá su destino.

## Anti-metas (sería un fracaso aunque "funcione")

- Que se muestre o cargue un **plazo legal sin su artículo o sin la marca "por verificar"**: el sistema no
  inventa plazos.
- Que se **pierda o se reescriba un movimiento anterior**: registrar nunca borra; anular sigue pidiendo motivo.
- Que el registro mínimo **descuadre un plazo sin que se note**: la fecha de hoy es la predeterminada y no
  se acepta una fecha futura.
- Que en celular quede **inalcanzable** una acción que hoy existe: Registrar, Observado, Levantar
  observaciones, Registrar aprobación por silencio, Anular.
- Que el silencio positivo se apruebe solo.

## Restricciones

- Reutiliza las piezas de tablero de `feature/ui-monday` (`Tablero`, `FilaTablero`, `EstadoCelda`, `Avatar`,
  `GrupoTablero`, en `src/components/tablero/`); esa rama sigue sin fusionar (ver "Pendiente de Edson").
- Modo local y modo nube deben seguir: no se toca `nube.js` ni `drive.js`; los campos nuevos son opcionales.
- Los movimientos ya guardados conservan sus campos (`asientoCO`, `numeroDocumento`, `nota`) y se siguen viendo.
- Forma de trabajo de Edson: sin subagentes, sin revisión por tarea, pocas pruebas, en español.
- Antes de decidir un plazo legal se pregunta o se marca "por verificar".

## Enfoques considerados

1. **Sobre el motor actual (elegido por Edson).** Se conserva `flujo.js`, los movimientos y la copia de pasos
   por hito. Cambia el registro, la tabla reemplaza la línea de tiempo y los pasos ganan `norma` y `nota`.
   Bajo riesgo, no migra datos. Límite: cada hito guarda una copia de sus pasos al crearse, así que si la
   norma cambia los casos ya abiertos no se actualizan solos.
2. **Biblioteca normativa con versiones.** Los pasos se definen una vez por norma y versión y los casos la
   consultan; al salir un decreto se ve qué casos afecta. Más cercana a Bizagi, pero exige una estructura de
   datos nueva y migración. Se puede llegar a ella desde la 1.
3. **Tabla simple sin cálculo de plazos.** Más rápida, pero pierde las alertas, que son los dos casos que
   motivaron el sistema. Descartada.

## Diseño

### Registrar un paso

El botón **Registrar** del paso actual abre un formulario con tres datos:

| Dato | Detalle |
|---|---|
| N.º de registro | Texto, opcional. Número de mesa de partes, asiento o carta. Se guarda en `numeroDocumento`. |
| Foto o archivo | Opcional. "Tomar foto" (solo en pantallas táctiles, como hoy) y "Subir archivo", con `guardarArchivo`. |
| Fecha | Hoy por defecto, con el enlace "cambiar" que muestra un campo de fecha. No puede ser futura. |

Se exige **al menos el número o el archivo**: si faltan ambos, el mensaje es «Anota el número de registro o
sube la foto del documento». La validación vive en la interfaz y en una función pura; `registrarMovimiento` del
store no cambia, porque también lo usa "Registrar aprobación por silencio", que no lleva evidencia.

El **tipo de movimiento ya no se elige**: lo deduce `tipoMovimientoDePaso(paso)`.

| Paso | Tipo |
|---|---|
| clave `notificacion` | `notificado` |
| clave `archivar` | `archivado` |
| responsable contratista y `tipoRegistro` asiento | `asiento` |
| responsable contratista, otro `tipoRegistro` | `presentado` |
| responsable supervisión | `conformidad` |
| responsable entidad | `pronunciamiento` |
| `tipoRegistro` otro, en cualquier responsable | `otro` |

En los pasos de supervisión y entidad aparece además **Observado**, con el mismo formulario y el tipo
`observado`. Cuando el hito está observado, aparece **Levantar observaciones** (`levantado`) en la fila
«Subsanar observaciones». Ya no se piden el asiento del cuaderno, el n.º de documento aparte ni la nota.

### La tabla

Una función pura `filasDePasos(flujo, movimientos, hoy)` arma las filas a partir de `flujoDeItem` y
`listarMovimientos`; el componente solo las dibuja.

| Columna | Contenido |
|---|---|
| Marca | ✔ cumplido, ● actual, ○ pendiente, ⊘ sin respuesta |
| Paso | Nombre. Debajo, "Hecho el dd mmm" o "Desde <paso de referencia>" cuando el plazo corre desde otro paso |
| Quién | Contratista, Supervisión o Entidad (con el área si la hay), como etiqueta fija |
| Plazo | Días si hay; "por verificar" si el plazo es 0 y el paso no es un asiento; "—" si es un asiento |
| Día | "hábiles" o "calendario"; "—" si no hay plazo |
| Vence | Fecha límite y los días que faltan; "—" si no hay |
| Nota | `norma` y `nota` del paso; en un paso con silencio positivo, la advertencia |
| N.º de registro | El del último movimiento válido; en movimientos antiguos, "Asiento <asientoCO>" |
| Adjunto | Botón con el nombre del archivo; descarga con `descargarArchivo` |

Cuando el hito está **observado**, la tabla agrega la fila sintética «Subsanar observaciones» bajo el paso que
observó, con el plazo de `levantamientoLimite`. Un movimiento **anulado** se ve tachado en la misma celda,
con su motivo; con `corregir` aparece "×" para anular, como hoy.

Encabezado de la ficha: "A cargo de", los días que faltan del paso actual, "N de M pasos" y, si corresponde,
el aviso de posible silencio con su botón.

**Celular** (menos de 1100 px, como los demás tableros): cada paso es una tarjeta; los cumplidos van
compactos (nombre, fecha y registro), el actual va desplegado con el formulario y los pendientes muestran su
responsable y su plazo.

### Dónde aparece

- **Ventana del hito:** la tabla reemplaza el bloque "Seguimiento por pasos" de `LineaTiempo.jsx` en todo
  hito que tenga `pasos` (los eventuales, valorizaciones, informes mensuales y los que se activen). En un
  hito sin pasos cuyo catálogo sí los define se conserva el recuadro «Activar seguimiento por pasos».
- **Pestaña Trámites del contrato:** lista los hitos eventuales con pasos como filas: nombre, a cargo, paso
  actual, vence y estado; tocar una fila abre la ventana del hito. "+ Nuevo trámite" (en la cabecera y en la
  pestaña) abre el selector de trámites del catálogo, el mismo de "Hito eventual".
- **Trámites internos** (`procedimientos`, con estados Borrador, Visado, Por despacho…): se conservan en los
  datos. Sin nuevos desde la interfaz; si el contrato ya tiene alguno, aparece en una sección plegada
  «Trámites internos anteriores». El botón "Iniciar trámite" de la ventana del hito se oculta.

### Catálogo

Cada paso suma dos campos opcionales: `norma` (cita, por ejemplo "Reglamento, art. 200") y `nota` (texto
corto). `normalizarPasos` los acepta y los conserva, `instanciarPasos` los copia al hito y
`EditorPlantilla.jsx` los muestra en cada paso. Un paso sin ellos muestra "—". El contenido normativo real
llega con el Proyecto B.

### Fases (cada una deja la app funcionando, con commit propio)

1. **Lógica pura:** `src/lib/pasosTabla.js` con `tipoMovimientoDePaso`, `validarRegistro` y `filasDePasos`; los
   campos `norma` y `nota` en `normalizarPasos` e `instanciarPasos`; sus pruebas.
2. **La tabla y el registro mínimo:** `src/components/TablaPasos.jsx` reemplaza a `LineaTiempo.jsx` en la
   ventana del hito: observaciones, silencio, anular y la vista de celular.
3. **Pestaña Trámites** y "+ Nuevo trámite"; trámites internos plegados.
4. **Catálogo:** `norma` y `nota` por paso en el editor.
5. **Pase final:** celular, tablet y PC, impresión, README.

## Verificación

- `npx vitest run --dir src` y `npm run build` tras cada fase.
- Pruebas nuevas, solo las que valen la pena: la deducción del tipo, la validación del registro (con
  número, con archivo, sin ninguno, fecha futura) y las filas (paso actual, observado, anulado, hito sin
  movimientos, plazo en 0). Una prueba de que `normalizarPasos` conserva `norma` y `nota`.
- Revisión visual en el navegador a 390, 768 y 1280 px, en modo local (`dev-local`), con un rol que puede
  registrar y uno que no; registrar con solo el número, con solo la foto, observar y levantar.
- No se prueba contra Supabase real: el cambio no toca el almacenamiento ni la sincronización.

## Decisiones del constructor (a confirmar al leer)

- La rama parte de `feature/ui-monday` para reutilizar las piezas de tablero.
- La tabla vive **dentro de la ventana del hito**, no en una página nueva.
- El adjunto se muestra como botón con el nombre del archivo, no como miniatura.
- La fecha futura no se acepta.
- El N.º de registro se guarda en `numeroDocumento`; no se agrega un campo nuevo a los movimientos.
- Los trámites internos se ocultan, no se borran.
- No se pide una nota al registrar; la `nota` de la tabla es la del paso.
- "por verificar" aparece cuando el plazo es 0 en un paso que no es un asiento.

## Pendiente de Edson

- ¿Se parte de `feature/ui-monday`, que sigue sin fusionar? Si esa rama se descarta, la tabla se arma sin
  esas piezas y cuesta algo más.
- Para el Proyecto B: quién confirma cada plazo extraído del texto oficial antes de quitarle "por verificar".
