import { describe, it, expect } from "vitest";
import { estadoVisible, resumenCamino } from "./camino.js";

const paso = (clave, responsable, estado, extra = {}) => ({ clave, nombre: `Paso ${clave}`, responsable, estado, ...extra });

describe("estado visible del hito", () => {
  it("dice quién tiene el trámite según el paso actual", () => {
    const item = { estado: "En revisión", docsRequeridos: [] };
    const flujo = (actual, extra = {}) => ({
      actual,
      observado: false,
      pasos: [paso("a", "contratista", "cumplido"), paso("b", "supervision", "pendiente"), paso("c", "entidad", "pendiente", { area: "asesoria_legal" })]
        .map((p, i) => (i === actual ? { ...p, estado: "actual" } : p)),
      ...extra,
    });
    expect(estadoVisible(item, flujo(1)).texto).toBe("Con el supervisor");
    expect(estadoVisible(item, flujo(2)).texto).toBe("En la entidad · Asesoría Legal");
    expect(estadoVisible(item, flujo(1, { observado: true })).texto).toBe("Observado: te toca subsanar");
    expect(estadoVisible({ ...item, estado: "Completado" }, flujo(-1)).texto).toBe("Completado");
    expect(estadoVisible({ estado: "Pendiente", docsRequeridos: ["Carta"], documentos: [] }, null).texto).toBe("Reuniendo documentos");
  });

  it("el resumen del camino cuenta documentos, pasos y documento final", () => {
    const item = { estado: "Pendiente", docsRequeridos: ["Carta"], documentos: [{ tipoDoc: "Carta" }], docCumplimiento: "Resolución" };
    const flujo = { actual: 1, observado: false, pasos: [paso("a", "contratista", "cumplido"), paso("b", "supervision", "actual"), paso("c", "entidad", "pendiente")] };
    expect(resumenCamino(item, flujo)).toMatchObject({
      segmentos: ["hecho", "hecho", "actual", "pendiente", "pendiente"],
      hechos: 2,
      total: 5,
      ahora: "paso b",
      faltan: ["paso c", "subir «Resolución»"],
    });
  });
});
