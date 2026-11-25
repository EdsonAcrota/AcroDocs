import { describe, it, expect } from "vitest";
import { generarPasosWorkflow, AREAS_ENTIDAD } from "./pasosSemilla.js";
import {
  catalogoSemilla, generarPasosEnCatalogo, normalizarPasos, recorrerPlantillas, ROTULO_AREA_ENTIDAD,
} from "./catalogo.js";
import { calcularFlujo, instanciarPasos } from "./flujo.js";

const CLAVES_WORKFLOW = ["inicio", "solicitud", "opinion_supervisor", "opinion_infraestructura", "opinion_planta", "opinion_legal", "resolucion", "notificacion", "archivar"];

describe("workflow documental generado", () => {
  it("sigue la secuencia inicio → solicitud → conformidad → pronunciamiento → notificación → archivo", () => {
    const pasos = generarPasosWorkflow({
      plazoDias: 10,
      verificado: true,
      responsableRevision: "entidad",
      areaEntidad: "asesoria_legal",
      diasPronunciamiento: 10,
    });

    expect(pasos.map((p) => p.clave)).toEqual(CLAVES_WORKFLOW);
    expect(pasos[1]).toMatchObject({
      responsable: "contratista", plazoDias: 10, habiles: true, alertas: [5, 3, 1],
      desde: "inicio", verificado: true,
    });
    expect(pasos[2]).toMatchObject({ clave: "opinion_supervisor", responsable: "supervision", desde: "solicitud" });
    expect(pasos[6]).toMatchObject({
      clave: "resolucion", responsable: "entidad", area: "gerencia_municipal", desde: "opinion_legal", alVencer: "silencio_positivo", plazoDias: 10,
    });
    expect(pasos[7]).toMatchObject({ clave: "notificacion", responsable: "entidad", area: "gerencia_municipal" });
    expect(pasos[8]).toMatchObject({ clave: "archivar", responsable: "supervision" });
  });

  it("las observaciones devuelven al contratista al paso observado sin agregar pasos", () => {
    const pasos = instanciarPasos(generarPasosWorkflow({
      plazoDias: 10,
      diasPronunciamiento: 5,
      responsableRevision: "entidad",
      areaEntidad: "asesoria_legal",
    }), "");
    const item = { pasos, plazoLevantamiento: { dias: 5, habiles: true } };
    const movs = [
      { id: "m1", pasoClave: "inicio", tipo: "asiento", fecha: "2026-11-03" },
      { id: "m2", pasoClave: "solicitud", tipo: "presentado", fecha: "2026-11-17" },
      { id: "m3", pasoClave: "opinion_supervisor", tipo: "observado", fecha: "2026-11-19" },
    ];

    const observado = calcularFlujo(item, movs, { feriados: [], hoy: "2026-11-17" });
    expect(observado.estado).toBe("Observado");
    expect(observado.aCargo).toBe("contratista");
    expect(observado.levantamientoLimite).toBe("2026-11-26");
    expect(observado.pasos).toHaveLength(CLAVES_WORKFLOW.length);

    const levantado = calcularFlujo(item, [...movs, {
      id: "m4", pasoClave: "opinion_supervisor", tipo: "levantado", fecha: "2026-11-24",
    }], { feriados: [], hoy: "2026-11-17" });
    expect(levantado.observado).toBe(false);
    expect(levantado.pasos[levantado.actual].clave).toBe("opinion_supervisor");
    expect(levantado.aCargo).toBe("supervision");
    expect(levantado.ciclo).toBe(1);
  });

  it("genera el workflow en todas las plantillas y puede respetar las que ya tienen pasos", () => {
    const catalogo = catalogoSemilla();
    const inicial = new Map();
    recorrerPlantillas(catalogo, ({ plantilla }) => inicial.set(plantilla.id, plantilla.pasos?.length || 0));
    const total = inicial.size;
    const conPasos = [...inicial.values()].filter((n) => n > 0).length;

    expect(generarPasosEnCatalogo(catalogo, { soloSinPasos: true })).toBe(total - conPasos);
    recorrerPlantillas(catalogo, ({ plantilla }) => {
      const antes = inicial.get(plantilla.id);
      if (!plantilla.pasos?.length) throw new Error(`Sin pasos: ${plantilla.nombre}`);
      // Las semillas ya definidas (ampliación, valorización, etc.) se conservan.
      expect(plantilla.pasos).toHaveLength(antes || CLAVES_WORKFLOW.length);
      if (!antes) expect(plantilla.plazoLevantamiento).toEqual({ dias: 5, habiles: true });
    });

    expect(generarPasosEnCatalogo(catalogo, { soloSinPasos: false, areaEntidad: "gerencia_municipal" })).toBe(total);
    recorrerPlantillas(catalogo, ({ plantilla }) => {
      expect(plantilla.pasos.map((p) => p.clave)).toEqual(CLAVES_WORKFLOW);
      expect(plantilla.pasos[6].area).toBe("gerencia_municipal");
    });
  });

  it("normaliza el área: solo la entidad puede tenerla y debe ser una de las cuatro", () => {
    const [sinArea] = normalizarPasos([{ clave: "a", nombre: "A", responsable: "contratista", area: "asesoria_legal" }]);
    expect(sinArea.area).toBe("");

    const [conArea] = normalizarPasos([{ clave: "b", nombre: "B", responsable: "entidad", area: "opinion_infraestructura" }]);
    expect(conArea.area).toBe("opinion_infraestructura");

    const [invalida] = normalizarPasos([{ clave: "c", nombre: "C", responsable: "entidad", area: "otra" }]);
    expect(invalida.area).toBe("");

    expect(AREAS_ENTIDAD.map((a) => ROTULO_AREA_ENTIDAD[a])).toEqual([
      "Opinión de Infraestructura", "Supervisión de Planta", "Asesoría Legal", "Gerencia Municipal",
    ]);
  });
});
