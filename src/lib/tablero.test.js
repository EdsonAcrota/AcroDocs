import { describe, it, expect, vi, afterEach } from "vitest";
import {
  agruparContratosPorEstado, repartirEnColumnas, iniciales, colorAvatar, avataresEjecutor, leerVista, guardarVista,
} from "./tablero.js";
import { COLORES_GRUPO } from "./estados.js";

const c = (id, estado) => ({ id, estado });
afterEach(() => { vi.restoreAllMocks(); localStorage.clear(); });

describe("agruparContratosPorEstado", () => {
  it("agrupa en orden fijo y omite los grupos vacíos", () => {
    const g = agruparContratosPorEstado([c(1, "Paralizado"), c(2, "En ejecución"), c(3, "En ejecución")]);
    expect(g.map((x) => x.estado)).toEqual(["En ejecución", "Paralizado"]);
    expect(g[0].contratos.map((x) => x.id)).toEqual([2, 3]);
    expect(g[0].color).toBe("verde");
  });
  it("manda al final los estados desconocidos y vacíos", () => {
    const g = agruparContratosPorEstado([c(1, "Liquidado"), c(2, "Archivado"), c(3, "")]);
    expect(g.map((x) => x.estado)).toEqual(["Liquidado", "Archivado", "Sin estado"]);
    expect(g[1].color).toBe("gris");
  });
});

describe("repartirEnColumnas", () => {
  it("ordena por plazo, deja al final los sin plazo y omite No aplica", () => {
    const items = [
      { id: 1, estado: "Pendiente", fecha_limite: "2026-12-10", codigo: "1.2.3" },
      { id: 2, estado: "Pendiente", fecha_limite: "2026-11-19", codigo: "1.2.2" },
      { id: 3, estado: "Pendiente", codigo: "1.2.1" },
      { id: 4, estado: "No aplica" },
    ];
    const col = repartirEnColumnas(items);
    expect(col.map((x) => x.estado)).toEqual(["Pendiente", "En revisión", "Observado", "Completado"]);
    expect(col[0].items.map((i) => i.id)).toEqual([2, 1, 3]);
    expect(col.flatMap((x) => x.items).some((i) => i.id === 4)).toBe(false);
  });
  it("devuelve las cuatro columnas vacías si no hay hitos", () => {
    const col = repartirEnColumnas([]);
    expect(col).toHaveLength(4);
    expect(col.every((x) => x.items.length === 0)).toBe(true);
  });
});

describe("avatares", () => {
  it("saca iniciales", () => {
    expect(iniciales("Luis Pérez")).toBe("LP");
    expect(iniciales("residente")).toBe("R");
    expect(iniciales("")).toBe("");
    expect(iniciales(undefined)).toBe("");
  });
  it("da un color estable de la paleta", () => {
    expect(colorAvatar("Luis Pérez")).toBe(colorAvatar("Luis Pérez"));
    expect(COLORES_GRUPO).toContain(colorAvatar("Luis Pérez"));
  });
  it("arma los avatares del ejecutor", () => {
    expect(avataresEjecutor({ ejecutor: { tipo: "empresa" } }, "Acro SAC"))
      .toEqual({ avatares: [{ texto: "Acro SAC", titulo: "Acro SAC" }], extra: 0 });
    expect(avataresEjecutor({ ejecutor: { tipo: "consorcio", integrantes: [] } }, "Consorcio Sur").avatares)
      .toEqual([{ texto: "Consorcio Sur", titulo: "Consorcio Sur" }]);
    const cinco = Array.from({ length: 5 }, (_, i) => ({ razonSocial: `Empresa ${i + 1}` }));
    const r = avataresEjecutor({ ejecutor: { tipo: "consorcio", integrantes: cinco } }, "Consorcio Sur");
    expect(r.avatares).toHaveLength(3);
    expect(r.extra).toBe(2);
  });
});

describe("vista del expediente", () => {
  it("recuerda la vista elegida", () => {
    guardarVista("kanban");
    expect(leerVista()).toBe("kanban");
  });
  it("cae a tabla con un valor inválido o si localStorage falla", () => {
    localStorage.setItem("acrodocs_vista_expediente", "calendario");
    expect(leerVista()).toBe("tabla");
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("bloqueado"); });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("bloqueado"); });
    expect(leerVista()).toBe("tabla");
    expect(() => guardarVista("kanban")).not.toThrow();
  });
});
