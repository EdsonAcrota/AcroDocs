# Interfaz estilo monday: tableros, Kanban y colores vivos

Fecha: 2026-11-24 · Estado: **aprobado por Edson el 2026-11-24** · Rama: `feature/ui-monday` (desde `feature/nube`, commit `1300047`)

## Intención y por qué

Edson pidió "adaptar el frontend de nuestro software a uno parecido a monday" y precisó que quiere
las dos cosas: **el aspecto** y **la forma de trabajar** de monday (tableros con grupos, columnas
de estado en color, vistas).

No dijo por qué lo quiere. Mi lectura, **por confirmar**: que el equipo ya conoce monday y que el
seguimiento (qué falta, qué vence, quién lo tiene) se lea de un vistazo. Todos los usuarios abren
AcroDocs desde el celular para actualizar documentos, verificar y hacer seguimiento, así que el
celular sigue siendo una pantalla principal, no un caso secundario.

Hace pocos días Edson eligió el estilo "C · cercano y colorido" (ver
`2026-11-18-interfaz-moderna-design.md`). Este diseño **no lo descarta**: conserva su base (crema,
tarjetas redondeadas, botones en píldora, menú flotante en celular) y le agrega la estructura de
monday y colores de estado más vivos. Edson lo eligió así entre dos maquetas ("B, pero con los
colores un poco más vivos").

## Metas

- **Contratos como tablero:** grupos plegables por estado, columnas, estado como celda de color,
  avance con barra.
- **Ficha del contrato, pestaña Expediente, como tablero:** cada etapa es un grupo plegable, cada
  hito una fila. Dos vistas: **Tabla** y **Kanban** (columnas por estado del hito).
- **Colores B más vivos:** estados de color pleno con texto en la celda; verde azulado de marca un
  poco más intenso.
- **Celular primero:** en pantallas angostas las filas se vuelven tarjetas con el mismo orden de
  información, y el Kanban se desplaza en horizontal.
- **Panel** con el mismo lenguaje visual (grupos y celdas de estado).

## No metas

- **Vista Calendario:** queda para después (Edson lo pospuso expresamente).
- **Cambiar el estado desde la tabla o arrastrando tarjetas del Kanban.** El estado de un hito
  depende de reglas de plazos, permisos, observaciones y silencio positivo (nunca se aprueba solo);
  se sigue cambiando dentro de la ventana del hito. Tocar una fila o tarjeta abre esa ventana.
- No cambia la lógica: store, permisos, plazos, alertas, consorcios, catálogo, historial, nube,
  Google Drive. Tampoco la ventana del hito, salvo colores y radios.
- No se agregan librerías de diseño (ni la de monday, ni Tailwind, ni MUI). Sin modo oscuro.
- No hay edición masiva ni casillas de selección (monday las usa para acciones en bloque que aquí no
  existen).

## Anti-metas (sería un fracaso aunque "se vea bien")

- Que la **impresión de la ficha** (`@media print`) deje de funcionar.
- Que una acción que hoy existe quede inalcanzable en celular.
- Que se rompan el **modo nube** o los **permisos**: solo cambia la presentación.
- Que el estado se entienda **solo por el color**: toda celda de estado lleva su texto.
- Que el texto pierda contraste: el ámbar lleva texto oscuro; verde, rojo, azul, violeta y gris
  llevan texto blanco.

## Restricciones

- Casi todo el estilo vive en `src/styles.css` (749 líneas). [TramiteDetalle.jsx](../../../src/pages/TramiteDetalle.jsx)
  tiene 2141 líneas; la pestaña Expediente está en torno a las líneas 1163 a 1310.
- React 18 con `react-router-dom`; sin dependencias nuevas.
- Dos modos de datos (local y nube) deben seguir funcionando.
- El trabajo de workflows que estaba sin guardar se confirmó en `feature/nube` (commit `1300047`)
  antes de abrir la rama. Toca `Panel.jsx`, `Catalogo.jsx`, `LineaTiempo.jsx`, `EditorPlantilla.jsx` y
  `TramiteDetalle.jsx`, que este rediseño también toca; la rama parte de ese commit.
- Forma de trabajo de Edson: yo mismo en la sesión, sin subagentes, sin revisión por tarea, pocas
  pruebas, respuestas en español.

## Enfoques considerados

1. **Reestilizar en sitio, por fases.** Reescribir `styles.css` y reacomodar el marcado pantalla por
   pantalla; el Kanban como componente nuevo dentro de la ficha. Rápido y de bajo riesgo, pero el
   tablero de Contratos y el de la ficha quedan con código y estilos duplicados, y el Calendario
   futuro sería otra copia.
2. **Pocas piezas de tablero compartidas, por fases (elegido por Edson).** Cuatro piezas
   reutilizables (grupo plegable, celda de estado, fila/tarjeta, Kanban) sobre las que se arman
   Contratos, Expediente, Panel y, más adelante, Trámites y Calendario. Más parejo y crece sin
   duplicar; algo más de trabajo inicial.
3. **Librería de diseño de monday (Vibe).** La más literal, pero obliga a reescribir todo, trae mucho
   peso y choca con la identidad crema y verde azulado. Descartada, igual que en el rediseño
   anterior.

## Diseño

### Sistema visual (B vivo)

Variables CSS en `:root`. Los nombres actuales (`--blue`, `--green`, `--amber`, `--red`, `--violet`,
`--paper`, `--sheet`, etc.) se **mantienen como alias** con los valores nuevos, para no romper estilos
sueltos; los pasteles `--*-wash` se conservan para fondos suaves.

| Elemento | Valor |
|---|---|
| Fondo de página | crema `#fbf8f2` (igual que hoy) |
| Superficies | blanco |
| Marca / acción | verde azulado `#0b8fa6` (hover `#0a6f82`); hoy `#1c7a8a` |
| Completado / En ejecución | verde `#18b57a`, texto blanco |
| En revisión | ámbar `#f5a30a`, **texto oscuro** `#3b2a00` |
| Observado / vencido / Paralizado | rojo `#ea4a5f`, texto blanco |
| Pendiente / No aplica / Liquidado | gris `#98a1b0`, texto blanco |
| Suscrito / información | azul `#3b8fe8`, texto blanco |
| Trámite / Recepcionado | violeta `#8d68d9`, texto blanco |
| Celdas de estado | píldora (radio 999 px) de color pleno, texto 10.5 a 12 px en negrita |
| Tarjetas y tablas | radio 12 a 20 px, sombra suave `0 2px 8px rgba(80,60,30,.08)` |
| Letra | pila del sistema como hoy (`system-ui`, Segoe UI), base 15 px; **sin fuente externa** |
| Código de hito | monoespaciada, como hoy |

Los hex salen de la maqueta que Edson vio y aprobó; el constructor puede afinarlos unos puntos si el
contraste lo pide, sin cambiar el criterio "color pleno, más vivo que el pastel".

**Colores de grupo.** El nombre del grupo y el borde izquierdo de sus filas usan un color propio:
- Etapas del expediente, por posición, rotando violeta, verde azulado, azul, verde, naranja y rosa.
- Contratos, por estado: En ejecución verde, Suscrito azul, Paralizado rojo, Recepcionado violeta,
  Liquidado gris.

**Mapa de estados en un solo lugar.** Nuevo `src/lib/estados.js` con la correspondencia estado → color
(hitos: Pendiente, En revisión, Completado, Observado, No aplica; contratos: los cinco de arriba).
Hoy `claseEstado` está suelto en `TramiteDetalle.jsx` y los estados de contrato se calculan en línea
en `Tramites.jsx`. Un estado desconocido se muestra en gris.

### Piezas compartidas (`src/components/tablero/`)

- **`GrupoTablero`:** encabezado plegable (flecha, nombre en el color del grupo, resumen opcional como
  "3/5 completados", barra de avance opcional) y su contenido. Acepta estado plegado desde fuera,
  porque Expediente ya guarda `colapsadas` en `TramiteDetalle.jsx` y debe seguir igual.
- **`EstadoCelda`:** la píldora de estado; recibe el texto del estado y usa el mapa de `estados.js`.
  Reemplaza los `badge ${claseEstado(...)}` de estado.
- **`FilaTablero`:** fila con borde izquierdo del color del grupo. En PC es una cuadrícula de
  columnas; por debajo de unos 700 px la misma marcación se muestra como tarjeta (reutiliza el
  patrón `data-label` que ya usan `.tabla-tarjetas`). Es tocable entera y recibe `onAbrir`.
- **`Kanban`:** columnas por estado con encabezado en el color del estado y contador, y tarjetas.
  **Solo lectura:** tocar una tarjeta abre el hito. Recibe columnas, elementos y una función que
  dibuja la tarjeta, para poder reutilizarlo después. En celular las columnas se desplazan en
  horizontal con ajuste al borde (una columna casi a todo el ancho).

La agrupación de contratos por estado y el reparto de hitos en columnas del Kanban van como
**funciones puras** (fáciles de probar), no dentro de los componentes.

### Pantallas

**Contratos** (`Tramites.jsx`). La tabla de 8 columnas pasa a tablero agrupado por estado; los
grupos vacíos no se muestran. Columnas: Contrato (nombre, y debajo código, entidad y monto), Estado,
Ejecutor (iniciales; consorcio con las de sus integrantes y el detalle en `title`), Expediente (barra
y "completados/total"), Fin (en rojo si venció y ámbar si vence en 30 días o menos, como ya hace el
Panel), y la acción Abrir. Se conservan los filtros (búsqueda, estado, ejecutor) y se agrega **Agrupar: Estado o
Sin agrupar**. "+ Nuevo contrato" y su ventana no cambian. En celular, cada fila es una tarjeta.

**Ficha del contrato** (`TramiteDetalle.jsx`).
- Cabecera, bloque de datos (`ficha`) y caja de avance se conservan con el estilo nuevo; las etiquetas
  de estado y objeto usan las píldoras vivas.
- Pestañas Expediente, Resumen, Trámites, Historial como hoy, con el estilo de la maqueta.
- **Expediente:** una barra con el conmutador **Tabla | Kanban**, los filtros actuales (búsqueda,
  etapa, estado, documentos, tipo de hito) y las acciones de agregar. Hoy son tres botones
  (+ Hito eventual, opcional y propio); pasan a un menú "+ Hito" con las mismas tres opciones y los
  mismos permisos (`permiso.agregar`). Los filtros aplican a las dos vistas. La vista elegida se
  recuerda por usuario en el navegador y por defecto es Tabla.
- **Vista Tabla:** cada etapa es un `GrupoTablero` con su código, nombre, completados, documentos
  pendientes y barra. Las secciones pasan a subtítulos dentro del grupo y conservan sus botones
  ("Configurar fianzas", "+ Agregar mes"). Cada hito es una `FilaTablero` con: código y nombre (con
  las etiquetas que ya existen: clase de hito, trámites, silencio positivo, días de plazo), Estado,
  Responsable (iniciales; el texto completo en `title`), Documentos (`cargados/requeridos` y los
  íconos de archivo), y Plazo (fecha y "vence en N días" o "vencido hace N días", con el color
  actual). Se conservan los controles de subir y bajar posición (con su permiso). Tocar la fila
  abre la ventana del hito, como hoy.
- **Vista Kanban:** columnas Pendiente, En revisión, Observado y Completado. Los hitos "No aplica" no
  tienen columna (se ven en la Tabla). Cada tarjeta muestra código, nombre, la etapa como etiqueta
  pequeña (porque el Kanban cruza etapas), responsable, plazo y documentos.
- Pestaña Trámites e Historial: solo estilo.

**Panel** (`Panel.jsx`). Mismo lenguaje: los indicadores en color vivo; "Tareas por hacer" y "Alertas
y vencimientos" con `GrupoTablero` por categoría (`te_toca`, `otra_parte`, `sin_pasos`,
`plazo_sin_definir`, `contrato`, que ya vienen calculadas del store) y celdas de estado/plazo; "Avance
de expedientes" con barras. No cambia el contenido ni los permisos (`puede("alertas")`).

**Resto** (Ingreso, menú, Catálogo, Configuración, usuarios y permisos, ventanas, cartas
fianza): solo estilo, con los colores y píldoras nuevos. La navegación no cambia de estructura
(lateral en PC, riel en tablet, barra flotante abajo en celular con "Más"), pero se ve con los
colores nuevos y el menú lateral claro de la maqueta.

### Fases (cada una deja la app funcionando y con su commit)

1. **Base:** variables y colores vivos, `lib/estados.js`, botones, píldoras, pestañas, tarjetas y
   formularios en `styles.css`. Todas las pantallas cambian de color.
2. **Piezas:** `GrupoTablero`, `EstadoCelda`, `FilaTablero` y `Kanban`, con sus estilos y las
   funciones puras.
3. **Contratos** como tablero.
4. **Expediente:** vista Tabla por etapas, vista Kanban y conmutador.
5. **Panel, cabecera de la ficha y resto de pantallas:** ajustes de estilo.
6. **Pase final:** celular, tablet y PC, impresión, y que nada quede inalcanzable.

## Verificación

- `npx vitest run` y `npm run build` sin errores tras cada fase.
- Pruebas nuevas, solo las que valen la pena: el mapa de `estados.js` (estados conocidos y uno
  desconocido), la agrupación de contratos por estado y el reparto en columnas del Kanban.
- Revisión visual en el navegador a 390, 768 y 1280 px de ancho: Ingreso, Contratos, ficha con la
  Tabla y con el Kanban, una ventana de hito abierta, Panel, Catálogo y Configuración; y la vista de
  impresión de la ficha.
- No se prueba contra Supabase real: el rediseño no toca `store.js`, `nube.js` ni `drive.js`.

## Decisiones del constructor (a confirmar al leer)

- Rama `feature/ui-monday` partiendo de `feature/nube`, que es la más reciente.
- Sin fuente externa; `system-ui` como hoy (en la maqueta se veía con la fuente del navegador).
- **Sin columna de casillas** (la maqueta la mostraba, pero implica acciones en bloque que no existen).
- Kanban de solo lectura; sin columna "No aplica".
- Mapa de colores de estados de contrato (Suscrito azul, Recepcionado violeta, Liquidado gris);
  hoy solo "En ejecución" es verde, "Paralizado" rojo y el resto gris.
- "+ Hito" como menú con las tres opciones actuales.
- "Agrupar" solo por Estado o Sin agrupar.
- La vista Tabla/Kanban se recuerda en el navegador de cada usuario (`localStorage`), sin tocar la
  base de datos.
- Los nombres de variables CSS actuales se mantienen como alias.

## Resuelto al aprobar

- Edson aprobó el diseño sin cambios (2026-11-24).
- Autorizó el commit del trabajo sin guardar en `feature/nube` (`1300047`); la rama
  `feature/ui-monday` se abrió limpia desde ahí.
- El porqué (que el equipo ya conoce monday y se busca lectura rápida del seguimiento) sigue siendo
  lectura mía; Edson no la corrigió al aprobar.
