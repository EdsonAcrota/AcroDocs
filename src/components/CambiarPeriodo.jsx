import React, { useState } from "react";
import { cambiarPeriodo } from "../lib/store.js";
import { MESES_DEL_ANIO, nombreDePeriodo } from "../lib/catalogo.js";
import "./camino.css";

const pad = (n) => String(n).padStart(2, "0");

// Hoja «Cambiar N.º y mes» de un periodo agregado a mano (valorización, informe mensual, SCTR).
// Muestra cómo quedará el nombre y la fecha límite; nada se guarda hasta «Guardar».
export default function CambiarPeriodo({ item, onCerrar, onCambio }) {
  const [anioActual, mesActual] = String(item.periodo).split("-").map(Number);
  const [numero, setNumero] = useState(String(Number(String(item.codigo || "").split(".").pop()) || 1));
  const [mes, setMes] = useState(mesActual || 1);
  const [anio, setAnio] = useState(String(anioActual || new Date().getFullYear()));
  const [error, setError] = useState("");

  const periodo = `${anio}-${pad(mes)}`;
  const valido = /^\d+$/.test(numero) && Number(numero) >= 1 && /^\d{4}$/.test(anio);
  const vista = valido ? nombreDePeriodo(item.nombre, Number(numero), periodo) : "";

  const guardar = (e) => {
    e.preventDefault();
    try {
      cambiarPeriodo(item.id, { numero: Number(numero), periodo });
      onCambio?.();
      onCerrar();
    } catch (err) {
      setError(err?.message || "No se pudo cambiar.");
    }
  };

  return (
    <div className="modal-fondo encima" onClick={(e) => e.target === e.currentTarget && onCerrar()}>
      <form className="modal hoja-que-paso" role="dialog" aria-modal="true" aria-labelledby="cambiar-periodo-titulo" onSubmit={guardar}>
        <div className="modal-cab">
          <div>
            <h3 id="cambiar-periodo-titulo">Cambiar N.º y mes</h3>
            <div className="ref">{item.codigo} · {item.nombre}</div>
          </div>
          <button type="button" className="cerrar" aria-label="Cancelar" onClick={onCerrar}>×</button>
        </div>

        <div className="modal-cuerpo">
          <div className="periodo-campos">
            <label className="campo-grupo">
              <span className="campo">N.º</span>
              <input type="number" min="1" inputMode="numeric" value={numero} onChange={(e) => setNumero(e.target.value)} />
            </label>
            <label className="campo-grupo">
              <span className="campo">Mes</span>
              <select value={mes} onChange={(e) => setMes(Number(e.target.value))}>
                {MESES_DEL_ANIO.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
            </label>
            <label className="campo-grupo">
              <span className="campo">Año</span>
              <input type="number" min="2000" max="2100" inputMode="numeric" value={anio} onChange={(e) => setAnio(e.target.value)} />
            </label>
          </div>
          {vista && (
            <p className="periodo-vista">
              Quedará: <strong>{vista}</strong><br />
              Vence el {pad(item.diaLimite || 10)} de {MESES_DEL_ANIO[mes - 1]} de {anio}.
            </p>
          )}
          {error && <div className="alerta" role="alert">{error}</div>}
        </div>

        <div className="modal-pie">
          <span className="pie-espacio" />
          <button type="button" className="btn" onClick={onCerrar}>Cancelar</button>
          <button type="submit" className="btn primario" disabled={!valido}>Guardar</button>
        </div>
      </form>
    </div>
  );
}
