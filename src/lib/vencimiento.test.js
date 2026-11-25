import { describe, it, expect } from "vitest";
import { faltantes, estadoVencimiento, textoVencimiento, silencioProducido } from "./vencimiento.js";

const HOY = "2026-11-24";
const hito = (extra) => ({ estado: "Pendiente", ...extra });

describe("vencimiento", () => {
  it("clasifica el estado del plazo", () => {
    expect(estadoVencimiento(hito({}), HOY)).toBe("sin-plazo");
    expect(estadoVencimiento(hito({ fecha_limite: "2026-11-19" }), HOY)).toBe("vencido");
    expect(estadoVencimiento(hito({ fecha_limite: "2026-11-28" }), HOY)).toBe("por-vencer");
    expect(estadoVencimiento(hito({ fecha_limite: "2026-12-10" }), HOY)).toBe("vigente");
    expect(estadoVencimiento(hito({ fecha_limite: "2026-11-19", estado: "Completado" }), HOY)).toBe("sin-plazo");
  });
  it("redacta el plazo", () => {
    expect(textoVencimiento(hito({ fecha_limite: "2026-11-19" }), HOY)).toBe("Vencido hace 5 día(s)");
    expect(textoVencimiento(hito({ fecha_limite: "2026-11-24" }), HOY)).toBe("Vence hoy");
    expect(textoVencimiento(hito({ fecha_limite: "2026-11-28" }), HOY)).toBe("Vence en 4 día(s)");
    expect(textoVencimiento(hito({ estado: "Completado", fecha_limite: "2026-11-19" }), HOY)).toBe("Cumplido");
    expect(textoVencimiento(hito({}), HOY)).toBe("Sin plazo");
  });
  it("lista los requisitos sin archivo y detecta el silencio positivo", () => {
    expect(faltantes({ docsRequeridos: ["A", "B"], documentos: [{ tipoDoc: "A" }] })).toEqual(["B"]);
    expect(silencioProducido(hito({ silencioPositivo: true, fecha_limite: "2026-11-19" }), HOY)).toBe(true);
    expect(silencioProducido(hito({ silencioPositivo: true, fecha_limite: "2026-11-19", estado: "Completado" }), HOY)).toBe(false);
  });
});
