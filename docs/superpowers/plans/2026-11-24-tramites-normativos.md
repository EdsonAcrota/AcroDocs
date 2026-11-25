# Trámites normativos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reemplazar la línea de tiempo y el formulario de siete datos por una tabla de pasos con registro mínimo (N.º de registro o foto y la fecha de hoy), y listar los trámites normativos en la pestaña Trámites del contrato.

**Architecture:** Tres funciones puras nuevas en `src/lib/pasosTabla.js` (tipo de movimiento, validación y guardado del registro, filas de la tabla) sobre el motor actual `flujo.js`, que no cambia. Dos componentes de React (`RegistroMinimo`, `TablaPasos`) reemplazan a `LineaTiempo` en la ventana del hito y reutilizan las piezas de tablero de `feature/ui-monday`. Los pasos del catálogo ganan `norma` y `nota`.

**Tech Stack:** React 18, react-router-dom 6, Vite 5, Vitest 2 con jsdom. Sin dependencias nuevas.

**Spec:** [docs/superpowers/specs/2026-11-24-tramites-normativos-design.md](../specs/2026-11-24-tramites-normativos-design.md)

## Global Constraints

- Rama `feature/tramites-normativos`, ya creada desde `feature/ui-monday`. No se commitea la carpeta `.claude/`.
- `src/lib/flujo.js` no cambia. Tampoco `nube.js`, `drive.js` ni las funciones de movimientos de `store.js` (`registrarMovimiento`, `anularMovimiento`, `registrarSilencio`, `flujoDeItem`, `listarMovimientos`).
- El N.º de registro se guarda en `numeroDocumento`. Los movimientos antiguos conservan sus campos (`asientoCO`, `nota`) y se siguen viendo.
- Registro mínimo: al menos el N.º de registro o un archivo; la fecha es la de hoy por defecto y no puede ser futura.
- Tipo de movimiento deducido del paso (nunca elegido): `notificacion` → `notificado`; `archivar` → `archivado`; `tipoRegistro` otro → `otro`; contratista con `tipoRegistro` asiento → `asiento`; contratista → `presentado`; supervisión → `conformidad`; entidad → `pronunciamiento`; los botones Observado y Levantar dan `observado` y `levantado`.
- "por verificar" cuando el plazo del paso es 0 y su `tipoRegistro` no es `asiento`.
- Ningún plazo legal se inventa: el contenido normativo es el Proyecto B, no este plan.
- Las filas pasan a tarjetas por debajo de 1100 px, como los demás tableros. En celular nada queda inalcanzable: Registrar, Observado, Levantar observaciones, aprobación por silencio y Anular.
- Español en textos, comentarios y mensajes de commit (`feat:`, `refactor:`, `style:`, `docs:`). Cada mensaje termina con `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`.
- Pocas pruebas: solo las de este plan. Correr con `npx vitest run --dir src` (a secas, Vitest también recoge copias en `.claude/worktrees/`). Compilar con `npm run build`.
- Revisión visual con la configuración `dev-local` de `.claude/launch.json` (`preview_start` con name `dev-local`, puerto 5175, modo local con datos de demostración); el servidor `dev` arranca en modo nube con datos reales y no se usa. Entrar con un usuario de demostración de la pantalla de ingreso. Tamaños: 390, 768 y 1280 px.
- Los encabezados de tarea de este plan usan la palabra `Task` porque las herramientas de ejecución la exigen.

## Review Focus

- N.º de registro solo con espacios y sin archivo: debe dar error y no guardar nada. Prueba en Task 1.
- Fecha vacía o futura: error con mensaje claro. Prueba en Task 1.
- Falla la subida del archivo o el guardado del movimiento: no queda un movimiento a medias ni un archivo huérfano. Pruebas en Task 2.
- Movimiento antiguo con `asientoCO` y sin `numeroDocumento`, o anulado: la tabla muestra "Asiento 112" o vacío, nunca "undefined". Pruebas en Task 3.
- Hito observado: aparece la fila «Subsanar observaciones» con su plazo y ningún paso ofrece Registrar. Prueba en Task 3.

---

### Task 1: Tipo de movimiento y validación del registro

**Files:**
- Create: `src/lib/pasosTabla.js`
- Test: `src/lib/pasosTabla.test.js`

**Interfaces:**
- Produces:
  - `MENSAJES_REGISTRO: { sinEvidencia: string, sinFecha: string, fechaFutura: string }` con los textos «Anota el número de registro o sube la foto del documento.», «Indica la fecha del registro.» y «La fecha del registro no puede ser futura.».
  - `tipoMovimientoDePaso(paso: { clave: string, responsable: string, tipoRegistro: string }, accion?: "observar" | "levantar" | null): string`. Las reglas están en Global Constraints; `accion` tiene prioridad sobre todas.
  - `validarRegistro({ numero, archivo, fecha }: { numero: string, archivo: object | null, fecha: string }, hoy: string): { ok: boolean, error: string }`. Orden de las comprobaciones: evidencia (número recortado vacío y sin archivo), fecha vacía, fecha posterior a `hoy` (comparación de cadenas ISO). `error` es `""` si `ok`.

- [ ] **Step 1: Escribir las pruebas que fallan** en `src/lib/pasosTabla.test.js`

```js
import { describe, it, expect } from "vitest";
import { MENSAJES_REGISTRO, tipoMovimientoDePaso, validarRegistro } from "./pasosTabla.js";

const p = (extra) => ({ clave: "x", responsable: "contratista", tipoRegistro: "presentacion", ...extra });

describe("tipoMovimientoDePaso", () => {
  it("deduce el tipo del paso y de la acción", () => {
    expect(tipoMovimientoDePaso(p({ tipoRegistro: "asiento" }))).toBe("asiento");
    expect(tipoMovimientoDePaso(p({}))).toBe("presentado");
    expect(tipoMovimientoDePaso(p({ responsable: "supervision", tipoRegistro: "respuesta" }))).toBe("conformidad");
    expect(tipoMovimientoDePaso(p({ responsable: "entidad", tipoRegistro: "respuesta" }))).toBe("pronunciamiento");
    expect(tipoMovimientoDePaso(p({ clave: "notificacion", responsable: "entidad" }))).toBe("notificado");
    expect(tipoMovimientoDePaso(p({ clave: "archivar", responsable: "supervision" }))).toBe("archivado");
    expect(tipoMovimientoDePaso(p({ responsable: "entidad", tipoRegistro: "otro" }))).toBe("otro");
    expect(tipoMovimientoDePaso(p({ responsable: "entidad" }), "observar")).toBe("observado");
    expect(tipoMovimientoDePaso(p({ responsable: "entidad" }), "levantar")).toBe("levantado");
  });
});

describe("validarRegistro", () => {
  const HOY = "2026-11-24";
  it("exige el número o el archivo", () => {
    expect(validarRegistro({ numero: "", archivo: null, fecha: HOY }, HOY)).toEqual({ ok: false, error: MENSAJES_REGISTRO.sinEvidencia });
    expect(validarRegistro({ numero: "   ", archivo: null, fecha: HOY }, HOY).ok).toBe(false);
    expect(validarRegistro({ numero: "2026-004512", archivo: null, fecha: HOY }, HOY)).toEqual({ ok: true, error: "" });
    expect(validarRegistro({ numero: "", archivo: { name: "cargo.jpg" }, fecha: HOY }, HOY).ok).toBe(true);
  });
  it("rechaza la fecha vacía o futura y acepta una pasada", () => {
    expect(validarRegistro({ numero: "1", archivo: null, fecha: "" }, HOY)).toEqual({ ok: false, error: MENSAJES_REGISTRO.sinFecha });
    expect(validarRegistro({ numero: "1", archivo: null, fecha: "2026-11-25" }, HOY)).toEqual({ ok: false, error: MENSAJES_REGISTRO.fechaFutura });
    expect(validarRegistro({ numero: "1", archivo: null, fecha: "2026-11-20" }, HOY).ok).toBe(true);
  });
});
```

- [ ] **Step 2: Verificar que falla**

Run: `npx vitest run src/lib/pasosTabla.test.js`
Expected: FAIL (no se puede resolver `./pasosTabla.js`).

- [ ] **Step 3: Implementar** `MENSAJES_REGISTRO`, `tipoMovimientoDePaso` y `validarRegistro` en `src/lib/pasosTabla.js`. Orden de las reglas del tipo: `accion`, claves `notificacion` y `archivar`, `tipoRegistro` otro, y por último el responsable.

- [ ] **Step 4: Verificar que pasa**

Run: `npx vitest run src/lib/pasosTabla.test.js`
Expected: PASS (3 pruebas).

- [ ] **Step 5: Commit**

```bash
git add src/lib/pasosTabla.js src/lib/pasosTabla.test.js
git commit -m "feat: tipo de movimiento deducido y validación del registro mínimo"
```

---

### Task 2: Guardado del registro mínimo con archivo

**Files:**
- Modify: `src/lib/pasosTabla.js`
- Test: `src/lib/pasosTabla.test.js`

**Interfaces:**
- Consumes: nada de Task 1.
- Produces: `guardarRegistroMinimo(datos, deps): Promise<object>`.
  - `datos: { itemId: string, tramiteId: string, pasoClave: string, tipo: string, fecha: string, numero: string, archivo: File | null }`.
  - `deps: { guardarArchivo, eliminarArchivo, registrarMovimiento }`, con las firmas de `archivos.js` y `store.js`.
  - Si hay `archivo`, lo sube con `guardarArchivo(archivo, { tramiteId, tareaId: itemId, tipoDoc: "Movimiento", nombre: archivo.name, permiso: "registrar" })`. Luego llama a `registrarMovimiento(itemId, { pasoClave, tipo, fecha, numeroDocumento: numero.trim(), archivoId: subido?.archivoId, archivoNombre: subido?.nombre })` y devuelve su resultado. Si `registrarMovimiento` falla y se había subido un archivo, lo borra con `eliminarArchivo(subido.archivoId)` (ignorando un error de borrado) y relanza el error. Si la subida falla, relanza el error sin llamar a `registrarMovimiento`.

- [ ] **Step 1: Escribir las pruebas que fallan** al final de `src/lib/pasosTabla.test.js` (agregar `vi` al import de `vitest` y `guardarRegistroMinimo` al de `./pasosTabla.js`)

```js
describe("guardarRegistroMinimo", () => {
  const datos = { itemId: "i1", tramiteId: "t1", pasoClave: "solicitud", tipo: "presentado", fecha: "2026-11-24", numero: " 2026-004512 ", archivo: { name: "cargo.jpg" } };
  const hacerDeps = (extra = {}) => ({
    guardarArchivo: vi.fn().mockResolvedValue({ archivoId: "a1", nombre: "cargo.jpg" }),
    eliminarArchivo: vi.fn().mockResolvedValue(undefined),
    registrarMovimiento: vi.fn().mockReturnValue({ id: "m1" }),
    ...extra,
  });

  it("sube el archivo y registra el movimiento con el número recortado", async () => {
    const deps = hacerDeps();
    await expect(guardarRegistroMinimo(datos, deps)).resolves.toEqual({ id: "m1" });
    expect(deps.registrarMovimiento).toHaveBeenCalledWith("i1", {
      pasoClave: "solicitud", tipo: "presentado", fecha: "2026-11-24",
      numeroDocumento: "2026-004512", archivoId: "a1", archivoNombre: "cargo.jpg",
    });
  });
  it("registra solo con el número cuando no hay archivo", async () => {
    const deps = hacerDeps();
    await guardarRegistroMinimo({ ...datos, archivo: null }, deps);
    expect(deps.guardarArchivo).not.toHaveBeenCalled();
    expect(deps.registrarMovimiento.mock.calls[0][1].archivoId).toBeUndefined();
  });
  it("si el movimiento falla, borra el archivo subido y relanza el error", async () => {
    const deps = hacerDeps({ registrarMovimiento: vi.fn(() => { throw new Error("sin permiso"); }) });
    await expect(guardarRegistroMinimo(datos, deps)).rejects.toThrow("sin permiso");
    expect(deps.eliminarArchivo).toHaveBeenCalledWith("a1");
  });
  it("si el archivo no se puede subir, no registra el movimiento", async () => {
    const deps = hacerDeps({ guardarArchivo: vi.fn().mockRejectedValue(new Error("sin espacio")) });
    await expect(guardarRegistroMinimo(datos, deps)).rejects.toThrow("sin espacio");
    expect(deps.registrarMovimiento).not.toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Verificar que falla**

Run: `npx vitest run src/lib/pasosTabla.test.js`
Expected: FAIL (`guardarRegistroMinimo` no está definida) y las pruebas de Task 1 siguen pasando.

- [ ] **Step 3: Implementar** `guardarRegistroMinimo` en `src/lib/pasosTabla.js`, con la firma y el comportamiento de Interfaces.

- [ ] **Step 4: Verificar que pasa**

Run: `npx vitest run src/lib/pasosTabla.test.js`
Expected: PASS (7 pruebas).

- [ ] **Step 5: Commit**

```bash
git add src/lib/pasosTabla.js src/lib/pasosTabla.test.js
git commit -m "feat: guardado del registro mínimo sin movimientos a medias ni archivos huérfanos"
```

---

### Task 3: Filas de la tabla de pasos

**Files:**
- Modify: `src/lib/pasosTabla.js`
- Test: `src/lib/pasosTabla.test.js`

**Interfaces:**
- Consumes: `diasEntre` de `./fechas.js`; `ROTULO_AREA_ENTIDAD` de `./catalogo.js`; el resultado de `calcularFlujo` de `./flujo.js` (pasos con `estado` `pendiente|actual|cumplido|sin_respuesta`, `fechaLimite`, `movimiento`; y `actual`, `observado`, `levantamientoLimite`).
- Produces: `filasDePasos(flujo: object | null, movimientos: object[], hoy: string, plazoLevantamiento?: { dias: number, habiles: boolean } | null): Fila[]`, con `[]` si `flujo` es nulo o no tiene pasos. Cada `Fila` es:

```text
{ tipo: "paso" | "subsanar", clave, pasoClave, marca: "cumplido"|"actual"|"pendiente"|"sin_respuesta",
  observado: boolean, nombre, desde: string, hecho: string (ISO o ""),
  responsable, quien: string, plazo: string, porVerificar: boolean, dia: string,
  vence: string (ISO o ""), venceTexto: string, nivelVence: "vencido"|"pronto"|"",
  notas: string[], registro: string, archivo: { id, nombre } | null, movimientoId: string,
  anulados: object[], puedeRegistrar, puedeObservar, puedeLevantar: boolean }
```

Reglas, con los textos exactos:
- `clave` es la del paso; en la fila sintética es `<clave del paso observado>__subsanar`. `pasoClave` es siempre la clave del paso real (en la fila sintética, la del paso que observó).
- `marca` es `paso.estado` del motor, salvo `actual` y `pendiente` que se conservan igual. `hecho` es la fecha del movimiento válido del paso (`paso.movimiento`), o `""`.
- `quien`: "Contratista", "Supervisión", "Entidad" o "Entidad · <ROTULO_AREA_ENTIDAD[area]>" si hay área.
- `plazo`: `String(plazoDias)` si es mayor que 0 (con `porVerificar = !verificado`); si es 0 y `tipoRegistro` es `asiento`, "—" y `porVerificar` falso; si es 0 en otro caso, "por verificar" y `porVerificar` verdadero. `dia`: "hábiles" o "calendario" si hay plazo; si no, "—".
- `desde`: el nombre del paso al que apunta `paso.desde` cuando `plazoDias` es mayor que 0; si no, `""`.
- `vence`: `paso.fechaLimite` o `""`, solo en pasos `actual` y `pendiente`; en los demás, `""`. `venceTexto`: "venció hace N día(s)" si pasó, "hoy" si es hoy, "en N día(s)" si falta. `nivelVence`: `vencido` si pasó, `pronto` si faltan 5 días o menos, si no `""`.
- `notas`: `paso.norma` y `paso.nota` recortadas y no vacías, más «Si no responde: posible silencio positivo» cuando `alVencer` es `silencio_positivo` y el paso no está cumplido.
- `registro`: `numeroDocumento` del movimiento válido, o `Asiento <asientoCO>` si solo tiene `asientoCO`, o `""`. `archivo`: `{ id: archivoId, nombre: archivoNombre || "Archivo" }` o `null`. `movimientoId`: su `id` o `""`. `anulados`: los movimientos anulados de ese `pasoClave`.
- `puedeRegistrar`: el paso es el `actual` y el flujo no está observado. `puedeObservar`: `puedeRegistrar` y el responsable no es el contratista. Si el flujo está **observado**, el paso que observó lleva `observado: true` y, justo después de él, va la fila `subsanar`: `nombre` «Subsanar observaciones», `responsable` contratista, `marca` `actual`, `plazo`/`dia` desde `plazoLevantamiento` (`dias` mayor que 0; si no "—"), `vence` = `flujo.levantamientoLimite || ""`, `puedeLevantar` verdadero y los demás `puede…` falsos.

- [ ] **Step 1: Escribir las pruebas que fallan** al final de `src/lib/pasosTabla.test.js` (importar `filasDePasos`, y `calcularFlujo`, `instanciarPasos` de `./flujo.js`). Las constantes `base`, `PASOS`, `HOY`, `flujoDe` y `mov` se declaran a nivel de archivo, antes del `describe`, porque Task 7 las reutiliza.

```js
describe("filasDePasos", () => {
  const base = { area: "", habiles: true, alertas: [5, 3, 1], alVencer: "aviso", verificado: false };
  const PASOS = instanciarPasos([
    { ...base, clave: "asiento", nombre: "Asiento de inicio", responsable: "contratista", tipoRegistro: "asiento", plazoDias: 0, desde: null, norma: "Cuaderno de obra" },
    { ...base, clave: "solicitud", nombre: "Presentar la solicitud", responsable: "contratista", tipoRegistro: "presentacion", plazoDias: 10, desde: "asiento", verificado: true, norma: "Reglamento, art. X", nota: "Dentro del plazo" },
    { ...base, clave: "informe", nombre: "Informe de la supervisión", responsable: "supervision", tipoRegistro: "respuesta", plazoDias: 0, desde: "solicitud" },
    { ...base, clave: "pronunciamiento", nombre: "Pronunciamiento de la entidad", responsable: "entidad", area: "asesoria_legal", tipoRegistro: "respuesta", plazoDias: 0, desde: "informe", alVencer: "silencio_positivo" },
  ]);
  const HOY = "2026-11-24";
  const flujoDe = (movs, extra = {}) => calcularFlujo({ pasos: PASOS, ...extra }, movs, { feriados: [], hoy: HOY });
  const mov = (extra) => ({ id: "m", pasoClave: "asiento", tipo: "asiento", fecha: "2026-11-12", ...extra });

  it("sin movimientos, solo el primer paso se puede registrar", () => {
    const filas = filasDePasos(flujoDe([]), [], HOY);
    expect(filas.map((f) => f.marca)).toEqual(["actual", "pendiente", "pendiente", "pendiente"]);
    expect(filas.filter((f) => f.puedeRegistrar).map((f) => f.clave)).toEqual(["asiento"]);
    expect(filas[0]).toMatchObject({ plazo: "—", porVerificar: false, dia: "—", notas: ["Cuaderno de obra"], puedeObservar: false });
    expect(filas[1]).toMatchObject({ plazo: "10", porVerificar: false, dia: "hábiles", desde: "Asiento de inicio", notas: ["Reglamento, art. X", "Dentro del plazo"] });
    expect(filas[2]).toMatchObject({ plazo: "por verificar", porVerificar: true });
    expect(filas[3]).toMatchObject({ quien: "Entidad · Asesoría Legal", notas: ["Si no responde: posible silencio positivo"] });
  });
  it("muestra un movimiento antiguo con su asiento y calcula el vencimiento siguiente", () => {
    const m = mov({ asientoCO: "112", archivoId: "f1", archivoNombre: "foto.jpg" });
    const filas = filasDePasos(flujoDe([m]), [m], HOY);
    expect(filas[0]).toMatchObject({ marca: "cumplido", hecho: "2026-11-12", registro: "Asiento 112", archivo: { id: "f1", nombre: "foto.jpg" }, movimientoId: "m", puedeRegistrar: false });
    expect(filas[1]).toMatchObject({ marca: "actual", puedeRegistrar: true, vence: "2026-11-26", venceTexto: "en 2 día(s)", nivelVence: "pronto" });
  });
  it("ofrece Observado solo en pasos de supervisión o entidad", () => {
    const movs = [mov({ id: "m1" }), mov({ id: "m2", pasoClave: "solicitud", tipo: "presentado", fecha: "2026-11-16" })];
    const filas = filasDePasos(flujoDe(movs), movs, HOY);
    expect(filas[2]).toMatchObject({ clave: "informe", puedeRegistrar: true, puedeObservar: true });
  });
  it("un movimiento anulado no cuenta, queda en la lista y no deja valores indefinidos", () => {
    const m = mov({ numeroDocumento: "A-1", anulado: true, motivoAnulacion: "error" });
    const filas = filasDePasos(flujoDe([m]), [m], HOY);
    expect(filas[0]).toMatchObject({ marca: "actual", registro: "", movimientoId: "" });
    expect(filas[0].anulados).toHaveLength(1);
    expect(Object.values(filas[0])).not.toContain(undefined);
  });
  it("con el hito observado agrega la fila Subsanar observaciones y no ofrece Registrar", () => {
    const movs = [mov({ id: "m1" }), mov({ id: "m2", pasoClave: "solicitud", tipo: "presentado", fecha: "2026-11-16" }), mov({ id: "m3", pasoClave: "informe", tipo: "observado", fecha: "2026-11-18" })];
    const plazoLev = { dias: 5, habiles: true };
    const filas = filasDePasos(flujoDe(movs, { plazoLevantamiento: plazoLev }), movs, HOY, plazoLev);
    expect(filas.map((f) => f.clave)).toEqual(["asiento", "solicitud", "informe", "informe__subsanar", "pronunciamiento"]);
    expect(filas[2]).toMatchObject({ observado: true, puedeRegistrar: false });
    expect(filas[3]).toMatchObject({ tipo: "subsanar", pasoClave: "informe", nombre: "Subsanar observaciones", quien: "Contratista", plazo: "5", dia: "hábiles", vence: "2026-11-25", venceTexto: "en 1 día(s)", puedeLevantar: true });
    expect(filas.some((f) => f.puedeRegistrar)).toBe(false);
  });
});
```

- [ ] **Step 2: Verificar que falla**

Run: `npx vitest run src/lib/pasosTabla.test.js`
Expected: FAIL (`filasDePasos` no está definida); las pruebas anteriores siguen pasando.

- [ ] **Step 3: Implementar** `filasDePasos` en `src/lib/pasosTabla.js` con la firma y las reglas de Interfaces.

- [ ] **Step 4: Verificar que pasa**

Run: `npx vitest run src/lib/pasosTabla.test.js`
Expected: PASS (12 pruebas).

- [ ] **Step 5: Commit**

```bash
git add src/lib/pasosTabla.js src/lib/pasosTabla.test.js
git commit -m "feat: filas de la tabla de pasos (plazo, vencimiento, registro, observaciones)"
```

---

### Task 4: `norma` y `nota` en los pasos del catálogo

**Files:**
- Modify: `src/lib/catalogo.js` (`pasoNuevo` y `normalizarPasos`, líneas 927 a 972)
- Modify: `src/lib/pasosSemilla.js` (constructor `paso`, línea 17)
- Modify: `src/components/EditorPlantilla.jsx` (campos de cada paso, después de "Plazo verificado", línea 244)
- Test: `src/lib/catalogo.test.js`

**Interfaces:**
- Produces: cada paso lleva `norma: string` y `nota: string` (vacíos por defecto). `pasoNuevo()` los incluye; `normalizarPasos` los recorta y los conserva; `paso(clave, nombre, responsable, tipoRegistro, opciones)` de la semilla acepta `opciones.norma` y `opciones.nota`. `instanciarPasos` ya copia el paso completo, así que no cambia.

- [ ] **Step 1: Escribir la prueba que falla** al final de `src/lib/catalogo.test.js` (importar `normalizarPasos` y `pasoNuevo` de `./catalogo.js` y `instanciarPasos` de `./flujo.js` si el archivo no los importa)

```js
it("conserva la norma y la nota de un paso, deja vacío lo que no tiene y las copia al hito", () => {
  const [con, sin] = normalizarPasos([
    { nombre: "Presentar", norma: "  Reglamento, art. 200 ", nota: " Dentro del plazo " },
    { nombre: "Informe" },
  ]);
  expect(con).toMatchObject({ norma: "Reglamento, art. 200", nota: "Dentro del plazo" });
  expect(sin).toMatchObject({ norma: "", nota: "" });
  expect(pasoNuevo()).toMatchObject({ norma: "", nota: "" });
  expect(instanciarPasos([con])[0]).toMatchObject({ norma: "Reglamento, art. 200" });
});
```

- [ ] **Step 2: Verificar que falla**

Run: `npx vitest run src/lib/catalogo.test.js`
Expected: FAIL (`con.norma` es `undefined`).

- [ ] **Step 3: Implementar.** `pasoNuevo()` suma `norma: ""` y `nota: ""`; `normalizarPasos` los convierte a texto recortado; el constructor `paso` de `pasosSemilla.js` suma `norma: opciones.norma || ""` y `nota: opciones.nota || ""`. En `EditorPlantilla.jsx`, dos campos nuevos por paso, después de "Plazo verificado": «Base legal (artículo)» para `norma` y «Nota» para `nota`, ambos de texto, con `ponerPaso(i, "norma" | "nota", valor)` y `disabled={dis}` como los demás.

- [ ] **Step 4: Verificar todo el conjunto**

Run: `npx vitest run --dir src`
Expected: todo pasa. Si una prueba existente compara un paso completo con `toEqual`, agrega `norma: ""` y `nota: ""` a lo esperado: es el cambio buscado.

- [ ] **Step 5: Revisión visual.** En el navegador, Catálogo → editar un hito eventual con pasos (por ejemplo "Ampliación de plazo"): cada paso muestra los dos campos nuevos, se pueden llenar y, al aplicar y guardar, se conservan al reabrir.

- [ ] **Step 6: Commit**

```bash
git add src/lib/catalogo.js src/lib/pasosSemilla.js src/components/EditorPlantilla.jsx src/lib/catalogo.test.js
git commit -m "feat: norma y nota en cada paso del catálogo"
```

---

### Task 5: Formulario de registro mínimo

**Files:**
- Create: `src/components/RegistroMinimo.jsx`
- Create: `src/components/tabla-pasos.css`

**Interfaces:**
- Consumes: `validarRegistro`, `MENSAJES_REGISTRO` de `../lib/pasosTabla.js`; `SubirArchivo` (default, con `etiqueta`, `ocupado`, `onChange`) de `./SubirArchivo.jsx`.
- Produces: `RegistroMinimo({ titulo: string, hoy: string, onGuardar: (datos: { numero: string, archivo: File | null, fecha: string }) => Promise<void>, onCancelar: () => void })`. Dibuja el cuadro «Registrar: <titulo>» con tres datos: el campo «N.º de registro (mesa de partes)», el selector de archivo con «Subir archivo» y «Tomar foto» (este solo en pantallas táctiles, ya lo resuelve `SubirArchivo`), y la fecha «Hoy, <fecha>» con el enlace «cambiar» que muestra un `<input type="date" max={hoy}>`. Al guardar valida con `validarRegistro`; si hay error lo muestra y no llama a `onGuardar`; si `onGuardar` lanza, muestra `error.message`. Mientras guarda, deshabilita los botones. Debajo del botón «Guardar» va el texto «Basta con el número o con la foto; no hace falta llenar los dos.».
- Clases de `tabla-pasos.css` que usan las Tasks 5 y 6: `.registro-minimo` (borde de 2 px `var(--blue)`, radio 12 px, fondo blanco) y las de la tabla, que se agregan en Task 6.

- [ ] **Step 1: Crear `RegistroMinimo.jsx` y el bloque `.registro-minimo` de `tabla-pasos.css`** con la interfaz de arriba. El archivo elegido se muestra por su nombre.

- [ ] **Step 2: Verificar la sintaxis** (el componente aún no se usa, así que `build` no lo compila)

Run: `npx esbuild src/components/RegistroMinimo.jsx --loader:.jsx=jsx --log-level=warning --outdir=<carpeta temporal del scratchpad>`
Expected: termina sin errores y escribe `RegistroMinimo.js`.

- [ ] **Step 3: Commit**

```bash
git add src/components/RegistroMinimo.jsx src/components/tabla-pasos.css
git commit -m "feat: formulario de registro mínimo (N.º de registro o foto, fecha de hoy)"
```

---

### Task 6: La tabla de pasos reemplaza a la línea de tiempo

**Files:**
- Create: `src/components/TablaPasos.jsx`
- Modify: `src/components/tabla-pasos.css`
- Modify: `src/pages/TramiteDetalle.jsx` (importación y uso de `LineaTiempo`, línea 1413)
- Delete: `src/components/LineaTiempo.jsx`

**Interfaces:**
- Consumes: de `../lib/store.js`: `flujoDeItem(itemId)`, `listarMovimientos(itemId)`, `registrarMovimiento`, `anularMovimiento(id, motivo)`, `activarPasos(itemId)`, `registrarSilencio(itemId)`, `pasosDisponibles(itemId)`, `hoyISO`; de `../lib/pasosTabla.js`: `filasDePasos`, `tipoMovimientoDePaso`, `guardarRegistroMinimo`; de `../lib/archivos.js`: `guardarArchivo`, `eliminarArchivo`, `descargarArchivo`; de `./tablero/index.js`: `Tablero`, `FilaTablero`; `RegistroMinimo`.
- Produces: `TablaPasos({ item, permiso, onCambio })`, con las mismas props que `LineaTiempo`.

Contenido de `TablaPasos`:
- **Sin pasos** (`flujoDeItem` nulo): si `permiso.estado` y `pasosDisponibles(item.id)`, el mismo recuadro «Seguimiento por pasos» con el botón «Activar seguimiento por pasos» de `LineaTiempo`; si no, nada.
- **Encabezado:** «A cargo de: <responsable del paso actual>» (el contratista si está observado), «Observación N» si hay ciclo, la etiqueta «N de M pasos» y la fecha de vencimiento del paso actual. Los avisos de observado y de **posible silencio** de `LineaTiempo` se conservan, con el botón «Registrar aprobación por silencio» (`permiso.registrar`, con confirmación).
- **Tabla:** `Tablero` con `columnas="minmax(0,2.2fr) 84px 56px 70px 96px minmax(0,1.5fr) 96px 90px"` y encabezados `["Paso", "Quién", "Plazo", "Día", "Vence", "Nota", "N.º de registro", "Adjunto"]`, y una `FilaTablero` por cada fila de `filasDePasos(flujo, listarMovimientos(item.id), hoyISO(), item.plazoLevantamiento)`. La celda `principal` lleva la marca (✔ ● ○ ⊘), el nombre, la etiqueta «Observado» si corresponde y, debajo, "Hecho el <fecha>" o "Desde: <desde>". Quién va como etiqueta con color por responsable. Plazo muestra la etiqueta «por verificar» (`badge ambar`) cuando `porVerificar`. Vence muestra la fecha y `venceTexto`, con `texto-rojo` si `nivelVence` es `vencido` y `texto-ambar` si es `pronto`. Nota muestra cada línea de `notas`, o «—». La fila del paso actual lleva `className="paso-actual"` (fondo suave).
- **Acciones:** en la fila con `puedeRegistrar` y `permiso.registrar`, una celda que ocupa las dos últimas columnas (`gridColumn: "span 2"`) con «Registrar» y, si `puedeObservar`, «Observado»; en la fila `subsanar` con `puedeLevantar`, «Levantar observaciones». Estos botones abren `RegistroMinimo` justo debajo de su fila. Con `permiso.corregir`, una «×» junto al registro anula el movimiento (`window.prompt` pide el motivo). Los movimientos anulados de un paso se ven tachados, con su motivo, en una línea que ocupa todo el ancho de la fila (`gridColumn: "1 / -1"`). El adjunto es un botón con el nombre del archivo que descarga con `descargarArchivo`.
- **Guardar:** `guardarRegistroMinimo({ itemId: item.id, tramiteId: item.tramite_id, pasoClave: fila.pasoClave, tipo: tipoMovimientoDePaso(pasoDelFlujo, accion), fecha, numero, archivo }, { guardarArchivo, eliminarArchivo, registrarMovimiento })`, donde `accion` es `null`, `"observar"` o `"levantar"` según el botón; después `onCambio?.()` y cerrar el formulario. Los errores se muestran con la clase `alerta`.

- [ ] **Step 1: Crear `TablaPasos.jsx` y completar `tabla-pasos.css`** (marcas, etiquetas de quién, `.paso-actual`, líneas de anulados) con el contenido de arriba.

- [ ] **Step 2: Reemplazar `LineaTiempo` por `TablaPasos` en `TramiteDetalle.jsx`** (la importación y la línea 1413) y borrar `src/components/LineaTiempo.jsx`.

- [ ] **Step 3: Verificar**

Run: `npx vitest run --dir src` y `npm run build`
Expected: todo pasa y compila.

- [ ] **Step 4: Revisión visual** con `dev-local` a 1280, 768 y 390 px. Contratos → DEMO-OC-2026-001 → agregar un trámite eventual «Ampliación de plazo» → abrir su hito. Comprobar: la tabla muestra las columnas de la maqueta; Registrar en el paso actual abre el formulario; guardar solo con el número y también solo con un archivo funciona, y sin ninguno de los dos muestra el mensaje; la fecha futura se rechaza; el paso siguiente pasa a ser el actual con su vencimiento; en un paso de supervisión aparece Observado y, al usarlo, la fila «Subsanar observaciones» con «Levantar observaciones»; con un rol que no puede registrar no aparecen los botones; en celular las filas son tarjetas y se alcanzan todas las acciones.

- [ ] **Step 5: Commit**

```bash
git add src/components/TablaPasos.jsx src/components/tabla-pasos.css src/pages/TramiteDetalle.jsx
git rm -q src/components/LineaTiempo.jsx
git commit -m "feat: tabla de pasos con registro mínimo en la ventana del hito"
```

---

### Task 7: Pestaña Trámites con los trámites normativos

**Files:**
- Modify: `src/lib/pasosTabla.js`
- Test: `src/lib/pasosTabla.test.js`
- Modify: `src/pages/TramiteDetalle.jsx` (cabecera en la línea 944, pestaña Trámites en la 1114, bloque «Trámites vinculados a este hito» en la 1415, ventana «Nuevo hito eventual» en la 1858)

**Interfaces:**
- Consumes: `calcularFlujo` de `./flujo.js` (en la prueba); `flujoDeItem`, `hoyISO` de `../lib/store.js`; `colorEstadoHito` de `../lib/estados.js`; `Tablero`, `FilaTablero`, `EstadoCelda` de `./tablero/index.js`.
- Produces: `resumenDeTramite(item: { id, codigo, nombre }, flujo: object | null, hoy: string): { id, codigo, nombre, estado: string, aCargo: string, pasoActual: string, vence: string, venceTexto: string, nivelVence: "vencido"|"pronto"|"", hechos: number, total: number }`. `estado` es `flujo.estado`; `aCargo` es "Contratista", "Supervisión" o "Entidad" (con área, como `quien`), y «—» si el trámite está completado; `pasoActual` es el nombre del paso actual o «—»; `vence`, `venceTexto` y `nivelVence` siguen las mismas reglas de `filasDePasos` y salen de `flujo.fechaLimite`; `hechos` cuenta los pasos `cumplido`; `total`, todos. Con `flujo` nulo devuelve `estado: "Pendiente"` y ceros.

- [ ] **Step 1: Escribir la prueba que falla** al final de `src/lib/pasosTabla.test.js` (importar `resumenDeTramite`; reutiliza `PASOS` y `HOY` de Task 3)

```js
describe("resumenDeTramite", () => {
  it("resume el paso actual, quién lo tiene y cuánto vence", () => {
    const m = { id: "m", pasoClave: "asiento", tipo: "asiento", fecha: "2026-11-12" };
    const flujo = calcularFlujo({ pasos: PASOS }, [m], { feriados: [], hoy: HOY });
    expect(resumenDeTramite({ id: "i1", codigo: "1.4.2", nombre: "Ampliación de plazo" }, flujo, HOY)).toMatchObject({
      id: "i1", estado: "Pendiente", aCargo: "Contratista", pasoActual: "Presentar la solicitud",
      vence: "2026-11-26", venceTexto: "en 2 día(s)", nivelVence: "pronto", hechos: 1, total: 4,
    });
  });
  it("un trámite sin pasos o completado no marca a nadie a cargo", () => {
    expect(resumenDeTramite({ id: "i2", codigo: "1.4.3", nombre: "X" }, null, HOY)).toMatchObject({ estado: "Pendiente", hechos: 0, total: 0, pasoActual: "—" });
    const todos = PASOS.map((p, i) => ({ id: `m${i}`, pasoClave: p.clave, tipo: "otro", fecha: "2026-11-1" + i }));
    const flujo = calcularFlujo({ pasos: PASOS }, todos, { feriados: [], hoy: HOY });
    expect(resumenDeTramite({ id: "i3", codigo: "1.4.4", nombre: "Y" }, flujo, HOY)).toMatchObject({ estado: "Completado", aCargo: "—", pasoActual: "—", hechos: 4 });
  });
});
```

- [ ] **Step 2: Verificar que falla**

Run: `npx vitest run src/lib/pasosTabla.test.js`
Expected: FAIL (`resumenDeTramite` no está definida).

- [ ] **Step 3: Implementar** `resumenDeTramite` en `src/lib/pasosTabla.js`, reutilizando la lógica de `quien` y de vencimiento que ya usa `filasDePasos`.

- [ ] **Step 4: Verificar que pasa**

Run: `npx vitest run src/lib/pasosTabla.test.js`
Expected: PASS (14 pruebas).

- [ ] **Step 5: Cambiar la interfaz en `TramiteDetalle.jsx`.**
  - **Pestaña Trámites:** una `useMemo` arma los trámites normativos: los hitos con `claseDeHito(i) === "eventual"` y `i.pasos?.length`, mapeados con `resumenDeTramite(i, flujoDeItem(i.id), hoyISO())`, dependiendo de `items`. Se dibujan con `Tablero` (columnas `minmax(0,2fr) 110px 100px minmax(0,1.4fr) 110px`, encabezados «Trámite», «Estado», «A cargo», «Paso actual», «Vence»); cada `FilaTablero` abre `abrirTarea(item)`, el estado es un `EstadoCelda` con `colorEstadoHito(estado)` y la celda de Vence usa `texto-rojo` o `texto-ambar` según `nivelVence`. Sin trámites: «Todavía no hay trámites. Agrega uno con «+ Nuevo trámite».».
  - **«+ Nuevo trámite»** (cabecera y pestaña) pasa a abrir el selector de trámites del catálogo: `() => { setEventualSel(""); setModalEventual(true); }`. El título de esa ventana cambia de «Nuevo hito eventual» a «Nuevo trámite».
  - **Trámites internos:** la lista actual de `procedimientos` pasa a una sección `<details className="ejecutor-detalle">` con el resumen «Trámites internos anteriores (N)», que solo se dibuja si `procedimientos.length > 0`; conserva «Abrir trámite». En la ventana del hito, el bloque «Trámites vinculados a este hito» solo se dibuja si el hito tiene trámites internos (`procedimientosDelHito.length > 0`), sin el botón «+ Iniciar trámite».

- [ ] **Step 6: Verificar**

Run: `npx vitest run --dir src` y `npm run build`
Expected: todo pasa y compila.

- [ ] **Step 7: Revisión visual** con `dev-local`: la pestaña Trámites del contrato lista los trámites agregados y tocar una fila abre su ventana con la tabla; «+ Nuevo trámite» abre el selector de trámites del catálogo y crea el trámite; en un contrato sin trámites aparece el texto vacío; la ventana de un hito ya no ofrece «+ Iniciar trámite».

- [ ] **Step 8: Commit**

```bash
git add src/lib/pasosTabla.js src/lib/pasosTabla.test.js src/pages/TramiteDetalle.jsx
git commit -m "feat: pestaña Trámites con los trámites normativos del contrato"
```

---

### Task 8: Pase final

**Files:**
- Modify: `src/components/tabla-pasos.css` (impresión)
- Modify: `README.md`

- [ ] **Step 1: Impresión.** En `tabla-pasos.css`, dentro de `@media print`, ocultar `.registro-minimo` y los botones de acción de la tabla (las reglas de impresión de `styles.css` ya ocultan `.tb-fila .btn`); las filas no se parten entre páginas (`break-inside: avoid`).

- [ ] **Step 2: README.** Reemplazar la sección que describe el registro de movimientos de un paso (la de «Seguimiento por pasos») por: la tabla de pasos, el registro mínimo (N.º de registro o foto, con la fecha de hoy), el botón Observado, y que los pasos y plazos salen del catálogo con su base legal en `norma`; mencionar que el contenido normativo se carga por lotes y que un plazo "por verificar" no genera alertas.

- [ ] **Step 3: Verificar todo**

Run: `npx vitest run --dir src` y `npm run build`
Expected: todas las pruebas pasan y el build termina sin errores.

- [ ] **Step 4: Revisión visual completa** a 390, 768 y 1280 px: Catálogo (campos nuevos), ficha del contrato → pestaña Trámites, ventana de un trámite con la tabla (PC y celular), registrar con número, con foto, observar y levantar, y un contrato sin trámites. Comprobar que un hito normal sin pasos conserva su comportamiento y que el recuadro «Activar seguimiento por pasos» sigue apareciendo donde corresponde.

- [ ] **Step 5: Impresión.** La vista de impresión no se puede abrir desde aquí: revisar el CSS leyéndolo y pedirle a Edson que confirme con Ctrl+P sobre la ventana de un trámite que se imprime completa y legible.

- [ ] **Step 6: Commit**

```bash
git add src/components/tabla-pasos.css README.md
git commit -m "docs: README y impresión de la tabla de pasos"
```
