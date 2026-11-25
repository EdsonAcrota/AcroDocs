import { describe, it, expect, vi } from "vitest";
import { MENSAJES_REGISTRO, tipoMovimientoDePaso, validarRegistro, guardarRegistroMinimo } from "./pasosTabla.js";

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
