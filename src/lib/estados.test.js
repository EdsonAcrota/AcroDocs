import { describe, it, expect } from "vitest";
import {
  colorEstadoHito, colorEstadoContrato, colorDeGrupo, ESTADOS_CONTRATO, COLUMNAS_KANBAN,
} from "./estados.js";

describe("mapa de estados", () => {
  it("colorea los estados de hito", () => {
    expect(colorEstadoHito("Completado")).toBe("verde");
    expect(colorEstadoHito("En revisión")).toBe("ambar");
    expect(colorEstadoHito("Observado")).toBe("rojo");
    expect(colorEstadoHito("Pendiente")).toBe("gris");
    expect(colorEstadoHito("No aplica")).toBe("gris");
    expect(colorEstadoHito(undefined)).toBe("gris");
  });
  it("colorea los estados de contrato", () => {
    expect(colorEstadoContrato("En ejecución")).toBe("verde");
    expect(colorEstadoContrato("Suscrito")).toBe("azul");
    expect(colorEstadoContrato("Paralizado")).toBe("rojo");
    expect(colorEstadoContrato("Recepcionado")).toBe("violeta");
    expect(colorEstadoContrato("Liquidado")).toBe("gris");
    expect(colorEstadoContrato("Archivado")).toBe("gris");
  });
  it("rota los colores de grupo y fija el orden de grupos y columnas", () => {
    expect(colorDeGrupo(0)).toBe("violeta");
    expect(colorDeGrupo(1)).toBe("marca");
    expect(colorDeGrupo(6)).toBe("violeta");
    expect(ESTADOS_CONTRATO).toEqual(["En ejecución", "Suscrito", "Paralizado", "Recepcionado", "Liquidado"]);
    expect(COLUMNAS_KANBAN).toEqual(["Pendiente", "En revisión", "Observado", "Completado"]);
  });
});
