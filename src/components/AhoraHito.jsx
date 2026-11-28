import React from "react";
import { ahoraDelHito } from "../lib/camino.js";
import "./camino.css";

const fecha = (f) => (f ? new Date(`${f}T12:00:00`).toLocaleDateString("es-PE", { day: "2-digit", month: "short", year: "numeric" }) : "—");

// Tarjeta «Lo tiene ahora»: quién tiene el trámite, desde cuándo, su plazo o cita y el siguiente paso.
// En un hito sin pasos muestra la fecha límite, el plazo legal y la norma.
export default function AhoraHito({ item, flujo, hoy }) {
  const ahora = ahoraDelHito(item, flujo, hoy);
  const claseVence = ahora.nivelVence === "vencido" ? "texto-rojo" : ahora.nivelVence === "pronto" ? "texto-ambar" : "";

  if (ahora.completado) {
    return (
      <section className="ahora-hito" aria-label="Estado del trámite">
        <div>
          <span className="ahora-etiqueta">Trámite terminado</span>
          <span className="ahora-valor">Completado{ahora.fecha ? ` el ${fecha(ahora.fecha)}` : ""}</span>
        </div>
      </section>
    );
  }

  return (
    <section className="ahora-hito" aria-label="Lo tiene ahora">
      <div>
        <span className="ahora-etiqueta">Lo tiene ahora</span>
        <span className="ahora-valor">{ahora.quien}</span>
      </div>
      <div className="ahora-grid">
        {ahora.sinPasos ? (
          <div>
            <span className="ahora-etiqueta">Fecha límite</span>
            <span className="ahora-dato">{ahora.vence ? fecha(ahora.vence) : "Sin fecha límite"}</span>
            {ahora.vence && <span className={`ahora-norma ${claseVence}`}>{ahora.venceTexto}</span>}
          </div>
        ) : ahora.cita ? (
          <div>
            <span className="ahora-etiqueta">Cita</span>
            <span className="ahora-dato">{fecha(ahora.cita.fecha)}{ahora.cita.hora ? `, ${ahora.cita.hora}` : ""}</span>
            {ahora.venceTexto && <span className={`ahora-norma ${claseVence}`}>{ahora.venceTexto}</span>}
          </div>
        ) : ahora.desde ? (
          <div>
            <span className="ahora-etiqueta">Desde</span>
            <span className="ahora-dato">{fecha(ahora.desde)}</span>
          </div>
        ) : null}
        <div>
          <span className="ahora-etiqueta">{ahora.sinPasos ? "Plazo legal" : "Plazo"}</span>
          <span className="ahora-dato">{ahora.plazo}</span>
          {ahora.porVerificar && <span className="badge ambar">por verificar</span>}
          {!ahora.sinPasos && !ahora.cita && ahora.vence && (
            <span className={`ahora-norma ${claseVence}`}>Vence el {fecha(ahora.vence)} · {ahora.venceTexto}</span>
          )}
        </div>
      </div>
      {ahora.sinPasos && ahora.norma && <div className="ahora-norma">{ahora.norma}</div>}
      <div className="ahora-siguiente">Tu siguiente paso: {ahora.siguiente.charAt(0).toLowerCase() + ahora.siguiente.slice(1)}</div>
    </section>
  );
}
