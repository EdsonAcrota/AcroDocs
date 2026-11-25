import { describe, it, expect, vi } from "vitest";
import { MENSAJES_REGISTRO, tipoMovimientoDePaso, validarRegistro, guardarRegistroMinimo, filasDePasos, resumenDeTramite } from "./pasosTabla.js";
import { calcularFlujo, instanciarPasos } from "./flujo.js";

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

// Pasos de ejemplo y ayudantes a nivel de archivo: los reutilizan las pruebas de resumenDeTramite.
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

describe("filasDePasos", () => {
  it("lista las observaciones y levantamientos de un paso para que no se pierdan", () => {
    const movs = [
      mov({ id: "m1" }),
      mov({ id: "m2", pasoClave: "solicitud", tipo: "presentado", fecha: "2026-11-16" }),
      mov({ id: "m3", pasoClave: "informe", tipo: "observado", fecha: "2026-11-18", numeroDocumento: "OF-77" }),
      mov({ id: "m4", pasoClave: "informe", tipo: "levantado", fecha: "2026-11-20", numeroDocumento: "CA-12" }),
      mov({ id: "m5", pasoClave: "informe", tipo: "observado", fecha: "2026-11-21", anulado: true }),
    ];
    const filas = filasDePasos(flujoDe(movs), movs, HOY);
    expect(filas[2].observaciones.map((m) => `${m.tipo}:${m.numeroDocumento}`)).toEqual(["observado:OF-77", "levantado:CA-12"]);
    expect(filas[0].observaciones).toEqual([]);
  });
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
    const todos = PASOS.map((p, i) => ({ id: `m${i}`, pasoClave: p.clave, tipo: "otro", fecha: `2026-11-1${i}` }));
    const flujo = calcularFlujo({ pasos: PASOS }, todos, { feriados: [], hoy: HOY });
    expect(resumenDeTramite({ id: "i3", codigo: "1.4.4", nombre: "Y" }, flujo, HOY)).toMatchObject({ estado: "Completado", aCargo: "—", pasoActual: "—", hechos: 4 });
  });
});
