import React, { useState } from "react";
import {
  flujoDeItem, listarMovimientos, registrarMovimiento, anularMovimiento, activarPasos,
  registrarSilencio, pasosDisponibles, hoyISO,
} from "../lib/store.js";
import { filasDePasos, tipoMovimientoDePaso, guardarRegistroMinimo } from "../lib/pasosTabla.js";
import { guardarArchivo, eliminarArchivo, descargarArchivo } from "../lib/archivos.js";
import { Tablero, FilaTablero } from "./tablero/index.js";
import RegistroMinimo from "./RegistroMinimo.jsx";
import Plegable from "./Plegable.jsx";
import "./tabla-pasos.css";

const COLUMNAS = "minmax(0,2.2fr) 92px 76px 66px 92px minmax(0,1.5fr) 92px 88px";
const ENCABEZADOS = ["Paso", "Quién", "Plazo", "Día", "Vence", "Nota", "N.º de registro", "Adjunto"];
const MARCA = { cumplido: "✔", actual: "●", pendiente: "○", sin_respuesta: "⊘" };
const COLOR_FILA = { cumplido: "verde", actual: "marca", pendiente: "gris", sin_respuesta: "rojo" };

const fecha = (f) => (f ? new Date(`${f}T12:00:00`).toLocaleDateString("es-PE", { day: "2-digit", month: "short", year: "numeric" }) : "—");
const registroTexto = (m) => m.numeroDocumento || (m.asientoCO ? `Asiento ${m.asientoCO}` : "sin número");

// Seguimiento por pasos de un hito como tabla: cada paso con su responsable, plazo, vencimiento,
// base legal y el registro mínimo (N.º de registro o foto). Los cálculos salen de filasDePasos; cada
// botón sigue su permiso. Reemplaza a la línea de tiempo anterior.
export default function TablaPasos({ item, permiso, onCambio }) {
  const [error, setError] = useState("");
  const [formulario, setFormulario] = useState(null);
  const hoy = hoyISO();

  const intentar = (accion) => {
    try {
      accion();
      setError("");
      onCambio?.();
    } catch (e) {
      setError(e?.message || "No se pudo completar la acción.");
    }
  };

  const flujo = flujoDeItem(item.id);

  // Hito sin pasos: solo se ofrece activarlos cuando el catálogo los define.
  if (!flujo) {
    if (!permiso.estado || !pasosDisponibles(item.id)) return null;
    return (
      <Plegable titulo="Seguimiento por pasos" resumen="No activado" abierto recordar="hito-pasos">
        <p className="plegable-sub">Este trámite se puede seguir paso a paso: contratista, supervisión y entidad (infraestructura, planta, legal y gerencia), cada uno con su plazo.</p>
        <div className="chips" style={{ marginBottom: 8 }}>
          <button type="button" className="btn mini" onClick={() => intentar(() => activarPasos(item.id))}>Activar seguimiento por pasos</button>
        </div>
        {error && <div className="alerta" style={{ marginTop: 8 }}>{error}</div>}
      </Plegable>
    );
  }

  const movimientos = listarMovimientos(item.id);
  const filas = filasDePasos(flujo, movimientos, hoy, item.plazoLevantamiento);
  const filaActual = filas.find((f) => f.puedeRegistrar || f.puedeLevantar) || null;
  const filaObservada = filas.find((f) => f.observado) || null;
  const hechos = flujo.pasos.filter((p) => p.estado === "cumplido").length;
  const pasoActual = flujo.actual >= 0 ? flujo.pasos[flujo.actual] : null;
  // Lo que se ve con la sección contraída.
  const resumen = flujo.estado === "Completado"
    ? "Todos los pasos completados"
    : `A cargo de: ${filaActual?.quien || "—"} · ${hechos} de ${flujo.pasos.length} pasos${flujo.ciclo > 0 ? ` · Observación ${flujo.ciclo}` : ""}`;

  const abrir = (fila, accion) => setFormulario({
    clave: fila.clave,
    pasoClave: fila.pasoClave,
    accion,
    titulo: accion === "observar" ? `Observado · ${fila.nombre}` : fila.nombre,
  });

  const guardar = async ({ numero, archivo, fecha: fechaRegistro }) => {
    const paso = flujo.pasos.find((p) => p.clave === formulario.pasoClave);
    await guardarRegistroMinimo(
      {
        itemId: item.id,
        tramiteId: item.tramite_id,
        pasoClave: formulario.pasoClave,
        tipo: tipoMovimientoDePaso(paso, formulario.accion),
        fecha: fechaRegistro,
        numero,
        archivo,
      },
      { guardarArchivo, eliminarArchivo, registrarMovimiento },
    );
    setFormulario(null);
    setError("");
    onCambio?.();
  };

  const anular = (fila) => {
    const motivo = window.prompt(`Motivo para anular el registro de «${fila.nombre}»:`);
    if (motivo === null) return;
    intentar(() => anularMovimiento(fila.movimientoId, motivo));
  };

  const confirmarSilencio = () => {
    if (!window.confirm("¿Registrar que la entidad aprobó por silencio positivo? Quedará anotado en el trámite con la fecha del día siguiente al vencimiento.")) return;
    intentar(() => registrarSilencio(item.id));
  };

  const descargar = (archivo) => descargarArchivo(archivo.id, archivo.nombre).catch((e) => setError(e.message));

  return (
    <Plegable titulo="Pasos del trámite" resumen={resumen} abierto recordar="hito-pasos" className="pasos-tramite">
      <div className="pasos-cab">
        <div className="chips">
          <span className="badge azul">
            {flujo.estado === "Completado" ? "Todos los pasos completados" : `A cargo de: ${filaActual?.quien || "—"}`}
          </span>
          {filaActual?.vence && (
            <span className={`badge ${filaActual.nivelVence === "vencido" ? "rojo" : filaActual.nivelVence === "pronto" ? "ambar" : "gris"}`}>
              Vence {filaActual.venceTexto}
            </span>
          )}
          <span className="badge gris">{hechos} de {flujo.pasos.length} pasos</span>
          {flujo.ciclo > 0 && <span className="badge ambar">Observación {flujo.ciclo}</span>}
        </div>
      </div>

      {error && <div className="alerta" role="alert">{error}</div>}

      {flujo.silencioVencido && pasoActual && (
        <div className="alerta">
          Posible aprobación por silencio: la entidad no se pronunció; el plazo venció el {fecha(pasoActual.fechaLimite)}.
          {permiso.registrar && <> <button type="button" className="btn mini" onClick={confirmarSilencio}>Registrar aprobación por silencio</button></>}
        </div>
      )}
      {flujo.observado && (
        <div className="nota-info">
          Observado por {filaObservada?.quien || "la otra parte"}.
          {flujo.levantamientoLimite ? ` Plazo para levantar: ${fecha(flujo.levantamientoLimite)}.` : ""}
        </div>
      )}

      <Tablero columnas={COLUMNAS} encabezados={ENCABEZADOS}>
        {filas.map((f) => (
          <React.Fragment key={f.clave}>
            <FilaTablero
              color={f.observado ? "rojo" : COLOR_FILA[f.marca] || "gris"}
              className={f.puedeRegistrar || f.puedeLevantar ? "paso-actual" : ""}
            >
              <div className="tb-celda principal">
                <div className="paso-nombre">
                  <span className={`marca-paso ${f.marca}`} aria-hidden="true">{MARCA[f.marca]}</span>
                  <strong>{f.nombre}</strong>
                  {f.observado && <span className="badge rojo">Observado</span>}
                </div>
                {f.hecho ? <div className="ref">Hecho el {fecha(f.hecho)}</div> : f.desde ? <div className="ref">Desde: {f.desde}</div> : null}
              </div>
              <div className="tb-celda centro"><span className={`quien ${f.responsable}`}>{f.quien}</span></div>
              <div className={`tb-celda centro${f.plazo === "—" ? " solo-pc" : ""}`} data-etiqueta="Plazo">
                {f.plazo !== "por verificar" && <strong>{f.plazo}</strong>}
                {f.porVerificar && <span className="badge ambar">por verificar</span>}
              </div>
              <div className={`tb-celda centro${f.dia === "—" ? " solo-pc" : ""}`}>{f.dia}</div>
              <div className={`tb-celda centro ${f.nivelVence === "vencido" ? "texto-rojo" : f.nivelVence === "pronto" ? "texto-ambar" : ""}${f.vence ? "" : " solo-pc"}`} data-etiqueta="Vence">
                {f.vence ? (<><span>{fecha(f.vence)}</span><small className="ref">{f.venceTexto}</small></>) : <span className="ref">—</span>}
              </div>
              <div className={`tb-celda${f.notas.length === 0 ? " solo-pc" : ""}`}>
                {f.notas.length > 0 ? f.notas.map((t, i) => <span key={i} className="ref">{t}</span>) : <span className="ref">—</span>}
              </div>
              {permiso.registrar && f.puedeRegistrar && (
                <div className="tb-celda fila-h acciones-paso" style={{ gridColumn: "span 2" }}>
                  <button type="button" className="btn mini primario" onClick={() => abrir(f, null)}>Registrar</button>
                  {f.puedeObservar && <button type="button" className="btn mini" onClick={() => abrir(f, "observar")}>Observado</button>}
                </div>
              )}
              {permiso.registrar && f.puedeLevantar && (
                <div className="tb-celda fila-h acciones-paso" style={{ gridColumn: "span 2" }}>
                  <button type="button" className="btn mini primario" onClick={() => abrir(f, "levantar")}>Levantar observaciones</button>
                </div>
              )}
              {!(permiso.registrar && (f.puedeRegistrar || f.puedeLevantar)) && (
                <>
                  <div className={`tb-celda centro fila-h${!f.registro && !(permiso.corregir && f.movimientoId) ? " solo-pc" : ""}`} data-etiqueta="N.º">
                    <strong>{f.registro || "—"}</strong>
                    {permiso.corregir && f.movimientoId && (
                      <button type="button" className="btn-icono peligro" title="Anular registro" onClick={() => anular(f)}>×</button>
                    )}
                  </div>
                  <div className={`tb-celda centro${f.archivo ? "" : " solo-pc"}`}>
                    {f.archivo
                      ? <button type="button" className="btn mini btn-adjunto" title={f.archivo.nombre} onClick={() => descargar(f.archivo)}>{f.archivo.nombre}</button>
                      : <span className="ref">—</span>}
                  </div>
                </>
              )}
              {f.observaciones.length > 0 && (
                <div className="tb-celda pasos-incidencias" style={{ gridColumn: "1 / -1" }}>
                  {f.observaciones.map((m) => (
                    <span key={m.id}>
                      {m.tipo === "observado" ? "Observado" : "Observaciones levantadas"} · {fecha(m.fecha)} · {registroTexto(m)}
                      {m.archivoId && (
                        <> · <button type="button" className="enlace-adjunto" onClick={() => descargar({ id: m.archivoId, nombre: m.archivoNombre })}>ver adjunto</button></>
                      )}
                    </span>
                  ))}
                </div>
              )}
              {f.anulados.length > 0 && (
                <div className="tb-celda pasos-anulados" style={{ gridColumn: "1 / -1" }}>
                  {f.anulados.map((m) => (
                    <span key={m.id} className="anulado">Anulado: {registroTexto(m)} · {fecha(m.fecha)} — {m.motivoAnulacion}</span>
                  ))}
                </div>
              )}
            </FilaTablero>
            {formulario?.clave === f.clave && (
              <RegistroMinimo titulo={formulario.titulo} hoy={hoy} onGuardar={guardar} onCancelar={() => setFormulario(null)} />
            )}
          </React.Fragment>
        ))}
      </Tablero>
    </Plegable>
  );
}
