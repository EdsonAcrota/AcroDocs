// Cálculos de plazo y requisitos de un hito. La fecha de hoy es un parámetro opcional
// (por defecto, la de hoy) para poder probarlos con una fecha fija.
import { diasEntre, hoy } from "./fechas.js";

// "sin-plazo" | "vencido" | "por-vencer" (7 días o menos) | "vigente".
export const estadoVencimiento = (tarea, hoyIso = hoy()) => {
  if (!tarea?.fecha_limite) return "sin-plazo";
  if (tarea.estado === "Completado" || tarea.estado === "No aplica") return "sin-plazo";
  const dias = diasEntre(hoyIso, tarea.fecha_limite);
  if (dias < 0) return "vencido";
  if (dias <= 7) return "por-vencer";
  return "vigente";
};

export const textoVencimiento = (tarea, hoyIso = hoy()) => {
  if (!tarea?.fecha_limite) return "Sin plazo";
  if (tarea.estado === "Completado") return "Cumplido";
  if (tarea.estado === "No aplica") return "No aplica";
  const dias = diasEntre(hoyIso, tarea.fecha_limite);
  if (dias < 0) return `Vencido hace ${Math.abs(dias)} día(s)`;
  if (dias === 0) return "Vence hoy";
  return `Vence en ${dias} día(s)`;
};

// Requisitos documentales del hito que todavía no tienen archivo.
export const faltantes = (tarea) =>
  (tarea.docsRequeridos || []).filter(
    (req) => !(tarea.documentos || []).some((doc) => doc.tipoDoc === req)
  );

export const silencioProducido = (tarea, hoyIso = hoy()) =>
  Boolean(tarea.silencioPositivo) &&
  tarea.estado !== "Completado" &&
  tarea.estado !== "No aplica" &&
  Boolean(tarea.fecha_limite) &&
  diasEntre(hoyIso, tarea.fecha_limite) < 0;
