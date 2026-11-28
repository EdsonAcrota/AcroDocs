import React, { useState } from "react";
import { validarRegistro } from "../lib/pasosTabla.js";
import SubirArchivo from "./SubirArchivo.jsx";
import "./registro-minimo.css";

const fechaCorta = (iso) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("es-PE", { day: "2-digit", month: "short" }) : "—");

// Registro mínimo de lo que pasó en un trámite: N.º de registro o foto/archivo (basta uno) y la fecha,
// que es la de hoy salvo que se cambie. Opciones:
// - `conCita`: pide la fecha (y la hora, opcional) de la cita; entonces no exige N.º ni foto.
// - `exigirArchivo`: el archivo es obligatorio (el documento final).
// `onGuardar({ numero, archivo, fecha, fechaCita, horaCita })` hace el guardado; si lanza un error, su
// mensaje se muestra aquí. Al terminar bien, quien lo usa cierra el formulario.
export default function RegistroMinimo({
  titulo, ayuda, hoy, onGuardar, onCancelar, conCita = false, exigirArchivo = false,
  etiquetaNumero = "N.º de registro", etiquetaArchivo = "Foto o archivo del documento",
}) {
  const [numero, setNumero] = useState("");
  const [archivo, setArchivo] = useState(null);
  const [fecha, setFecha] = useState(hoy);
  const [fechaCita, setFechaCita] = useState("");
  const [horaCita, setHoraCita] = useState("");
  const [cambiandoFecha, setCambiandoFecha] = useState(false);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);

  const guardar = async (e) => {
    e.preventDefault();
    let mensaje = "";
    if (exigirArchivo && !archivo) mensaje = "Sube el documento.";
    else if (conCita && !fechaCita) mensaje = "Indica la fecha de la cita.";
    else mensaje = validarRegistro({ numero, archivo, fecha }, hoy, { exigirEvidencia: !conCita }).error;
    if (mensaje) {
      setError(mensaje);
      return;
    }
    setError("");
    setGuardando(true);
    try {
      await onGuardar({ numero: numero.trim(), archivo, fecha, fechaCita, horaCita });
    } catch (err) {
      setError(err?.message || "No se pudo guardar el registro.");
      setGuardando(false);
    }
  };

  return (
    <form className="registro-minimo" onSubmit={guardar}>
      {titulo && <h5>Registrar: {titulo}</h5>}
      {ayuda && <p className="registro-minimo-ayuda">{ayuda}</p>}
      <div className="registro-minimo-campos">
        {conCita && (
          <div className="campo-grupo registro-minimo-cita">
            <label className="campo" htmlFor="registro-fecha-cita">Fecha y hora de la cita</label>
            <div className="registro-minimo-fila">
              <input id="registro-fecha-cita" type="date" value={fechaCita} onChange={(e) => setFechaCita(e.target.value)} disabled={guardando} />
              <input type="time" aria-label="Hora de la cita" value={horaCita} onChange={(e) => setHoraCita(e.target.value)} disabled={guardando} />
            </div>
          </div>
        )}
        <label className="campo-grupo">
          <span className="campo">{etiquetaNumero}</span>
          <input value={numero} onChange={(e) => setNumero(e.target.value)} placeholder="Ej. 2026-004512" disabled={guardando} />
        </label>
        <div className="campo-grupo">
          <span className="campo">{etiquetaArchivo}</span>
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
        {!exigirArchivo && !conCita && <span className="ref">Basta con el número o con la foto; no hace falta llenar los dos.</span>}
      </div>
    </form>
  );
}
