import React, { useState } from "react";
import { validarRegistro } from "../lib/pasosTabla.js";
import SubirArchivo from "./SubirArchivo.jsx";
import "./tabla-pasos.css";

const fechaCorta = (iso) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("es-PE", { day: "2-digit", month: "short" }) : "—");

// Registro mínimo de un paso: N.º de registro o foto/archivo (basta uno) y la fecha, que es la de hoy
// salvo que se cambie. `onGuardar({ numero, archivo, fecha })` hace el guardado; si lanza un error,
// su mensaje se muestra aquí. Al terminar bien, quien lo usa cierra el formulario.
export default function RegistroMinimo({ titulo, hoy, onGuardar, onCancelar }) {
  const [numero, setNumero] = useState("");
  const [archivo, setArchivo] = useState(null);
  const [fecha, setFecha] = useState(hoy);
  const [cambiandoFecha, setCambiandoFecha] = useState(false);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  const guardar = async (e) => {
    e.preventDefault();
    const { ok, error: mensaje } = validarRegistro({ numero, archivo, fecha }, hoy);
    if (!ok) {
      setError(mensaje);
      return;
    }
    setError("");
    setGuardando(true);
    try {
      await onGuardar({ numero: numero.trim(), archivo, fecha });
    } catch (err) {
      setError(err?.message || "No se pudo guardar el registro.");
      setGuardando(false);
    }
  };

  return (
    <form className="registro-minimo" onSubmit={guardar}>
      <h5>Registrar: {titulo}</h5>
      <div className="registro-minimo-campos">
        <label className="campo-grupo">
          <span className="campo">N.º de registro (mesa de partes)</span>
          <input value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="Ej. 2026-004512" disabled={guardando} />
        </label>
        <div className="campo-grupo">
          <span className="campo">Foto o archivo del documento</span>
          <SubirArchivo etiqueta="Subir archivo" ocupado={guardando} onChange={(e) => setArchivo(e.target.files?.[0] || null)} />
          {archivo && <span className="ref">Archivo elegido: {archivo.name}</span>}
        </div>
        <div className="campo-grupo">
          <span className="campo">Fecha del registro</span>
          {cambiandoFecha ? (
            <input type="date" value={fecha} max={hoy} onChange={(e) => setFecha(e.target.value)} disabled={guardando} />
          ) : (
            <div>
              <strong>{fecha === hoy ? "Hoy, " : ""}{fechaCorta(fecha)}</strong>{" "}
              <button type="button" className="enlace" onClick={() => setCambiandoFecha(true)}>cambiar</button>
            </div>
          )}
        </div>
      </div>
      {error && <div className="alerta" role="alert">{error}</div>}
      <div className="registro-minimo-pie">
        <button type="submit" className="btn primario" disabled={guardando}>{guardando ? "Guardando…" : "Guardar"}</button>
        <button type="button" className="btn" onClick={onCancelar} disabled={guardando}>Cancelar</button>
        <span className="ref">Basta con el número o con la foto; no hace falta llenar los dos.</span>
      </div>
    </form>
  );
}
