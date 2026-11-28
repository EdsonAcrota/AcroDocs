// Cómo se muestra el trámite de un hito: quién lo tiene, qué sigue y el resumen de su camino.
// Es puro: recibe el hito y su flujo ya calculado (flujoDeItem, o null si no tiene pasos).
import { avanceRequisitos } from "./requisitos.js";
import { ROTULO_AREA_ENTIDAD } from "./catalogo.js";
import { colorEstadoHito } from "./estados.js";
import { vencimiento } from "./pasosTabla.js";

const minuscula = (texto) => (texto ? texto.charAt(0).toLowerCase() + texto.slice(1) : "");

const pasoActual = (flujo) => (flujo && flujo.actual >= 0 ? flujo.pasos[flujo.actual] : null);

// "Entidad · Asesoría legal", "Supervisor" o "Contratista (tú)".
const quienTiene = (paso) => {
  if (paso.responsable === "contratista") return "Contratista (tú)";
  if (paso.responsable === "supervision") return "Supervisor";
  const area = ROTULO_AREA_ENTIDAD[paso.area];
  return area ? `Entidad · ${area}` : "Entidad";
};

// Texto del documento final: «el contrato suscrito», «el documento final».
export const nombreDocumentoFinal = (item) => (item.docCumplimiento ? `«${item.docCumplimiento}»` : "el documento final");

export const plazoLegalDe = (item) => {
  if (Number(item.plazoDias) > 0) return `${item.plazoDias} días ${item.plazoHabiles === false ? "calendario" : "hábiles"}`;
  if (item.recurrente) return item.frecuencia === "anual" ? `${item.diaLimite} días antes del vencimiento` : `Día ${item.diaLimite} de cada mes`;
  return "Sin plazo automático";
};

// La píldora de estado: dice quién tiene el trámite. El estado guardado del hito no cambia.
export const estadoVisible = (item, flujo) => {
  if (item.estado === "Completado") return { texto: "Completado", color: "verde" };
  if (item.estado === "No aplica") return { texto: "No aplica", color: "gris" };
  const paso = pasoActual(flujo);
  if (!paso) {
    // Hitos antiguos sin pasos pueden traer un estado puesto a mano: se muestra tal cual.
    if (["En revisión", "Observado"].includes(item.estado)) return { texto: item.estado, color: colorEstadoHito(item.estado) };
    const { cumplidos, total } = avanceRequisitos(item);
    return { texto: total > cumplidos ? "Reuniendo documentos" : "Pendiente", color: "gris" };
  }
  if (flujo.observado) return { texto: "Observado: te toca subsanar", color: "rojo" };
  if (paso.responsable === "contratista") return { texto: `Te toca: ${minuscula(paso.nombre)}`, color: "ambar" };
  if (paso.responsable === "supervision") return { texto: "Con el supervisor", color: "violeta" };
  const area = ROTULO_AREA_ENTIDAD[paso.area];
  return { texto: area ? `En la entidad · ${area}` : "En la entidad", color: "violeta" };
};

// La tarjeta «Lo tiene ahora»: quién, desde cuándo, plazo, vencimiento o cita y el siguiente paso.
export const ahoraDelHito = (item, flujo, hoy) => {
  if (item.estado === "Completado") {
    return { completado: true, quien: "Nadie: el hito está completado", fecha: item.fecha || "", siguiente: "" };
  }
  const paso = pasoActual(flujo);
  const { cumplidos, total } = avanceRequisitos(item);
  if (!paso) {
    return {
      sinPasos: true,
      quien: "Contratista (tú)",
      plazo: plazoLegalDe(item),
      norma: item.norma || "",
      ...vencimiento(item.fecha_limite || "", hoy),
      siguiente: total > cumplidos
        ? `Reunir los documentos que faltan (${total - cumplidos}) y subir ${nombreDocumentoFinal(item)}.`
        : `Subir ${nombreDocumentoFinal(item)} cuando llegue.`,
    };
  }
  if (flujo.observado) {
    return {
      quien: "Contratista (tú)",
      desde: paso.inicio || "",
      plazo: "Plazo para subsanar",
      ...vencimiento(flujo.levantamientoLimite || "", hoy),
      siguiente: "Subsanar las observaciones y registrarlo.",
    };
  }
  const dias = Number(paso.plazoDias) || 0;
  return {
    quien: quienTiene(paso),
    desde: paso.inicio || "",
    plazo: dias > 0 ? `${dias} días ${paso.habiles === false ? "calendario" : "hábiles"}` : "Sin plazo definido",
    porVerificar: !paso.verificado && paso.tipoRegistro !== "asiento",
    cita: paso.citacion ? { fecha: paso.citacion.fechaCita, hora: paso.citacion.horaCita || "" } : null,
    ...vencimiento(paso.fechaLimite || "", hoy),
    siguiente: paso.responsable === "contratista"
      ? (paso.citacion ? "Ir a la cita y registrar lo que pase." : `${paso.nombre}.`)
      : "Esperar su respuesta y registrarla cuando llegue.",
  };
};

// El camino contraído: un segmento por tramo (documentos, cada paso, documento final), qué se hace
// ahora y qué falta.
export const resumenCamino = (item, flujo) => {
  const { cumplidos, total } = avanceRequisitos(item);
  const docs = total === 0 || cumplidos >= total ? "hecho" : "falta";
  const completado = item.estado === "Completado";
  const pasos = (flujo?.pasos || []).map((p) => {
    if (p.estado === "cumplido") return "hecho";
    if (completado || p.estado === "sin_respuesta") return "saltado";
    return p.estado === "actual" ? "actual" : "pendiente";
  });
  const segmentos = [docs, ...pasos, completado ? "hecho" : "pendiente"];
  const paso = pasoActual(flujo);
  let ahora;
  if (completado) ahora = "";
  else if (flujo?.observado) ahora = "subsanar las observaciones";
  else if (paso) ahora = minuscula(paso.nombre);
  else if (docs === "falta") ahora = "reunir los documentos";
  else ahora = `subir ${nombreDocumentoFinal(item)}`;
  const faltan = completado ? [] : (flujo?.pasos || []).filter((p) => p.estado === "pendiente").map((p) => minuscula(p.nombre));
  if (!completado) faltan.push(`subir ${nombreDocumentoFinal(item)}`);
  return { segmentos, hechos: segmentos.filter((s) => s === "hecho").length, total: segmentos.length, ahora, faltan };
};
