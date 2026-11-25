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
