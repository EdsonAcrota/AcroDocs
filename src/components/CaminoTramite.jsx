import React, { useState } from "react";
import {
  flujoDeItem, listarMovimientos, anularMovimiento, activarPasos, registrarSilencio, pasosDisponibles, hoyISO,
} from "../lib/store.js";
import { filasDePasos } from "../lib/pasosTabla.js";
import { resumenCamino, nombreDocumentoFinal } from "../lib/camino.js";
import { estadoRequisito } from "../lib/requisitos.js";
import { abrirVisor } from "../lib/visor.js";
import Plegable from "./Plegable.jsx";
import "./camino.css";

const fecha = (f) => (f ? new Date(`${f}T12:00:00`).toLocaleDateString("es-PE", { day: "2-digit", month: "short", year: "numeric" }) : "—");
const registroTexto = (m) => m.numeroDocumento || (m.asientoCO ? `Asiento ${m.asientoCO}` : "sin número");
const MAX_CHIPS = 6;

const Check = () => (
  <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5L20 7" /></svg>
);
const Bandera = () => (
  <svg aria-hidden="true" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 21V4h11l-2 4 2 4H5" /></svg>
);

// Marca del riel según cómo va el tramo.
const Marca = ({ estado }) => {
  const contenido = estado === "hecho" ? <Check /> : estado === "final" ? <Bandera /> : estado === "falta" ? "!" : estado === "saltado" ? "–" : null;
  return <span className={`camino-marca ${estado}`} aria-hidden="true">{contenido}</span>;
};

const Nodo = ({ estado, marca = estado, ultimo = false, children }) => (
  <li className={`camino-nodo ${estado}`}>
    <div className="camino-riel">
      <Marca estado={marca} />
      {!ultimo && <span className="camino-linea" />}
    </div>
    <div className="camino-cuerpo">{children}</div>
  </li>
);

const ESTADO_FILA = { cumplido: "hecho", actual: "actual", pendiente: "pendiente", sin_respuesta: "saltado" };
const ETIQUETA_EVENTO = { observado: "Observó", levantado: "Subsanaste" };

// «Camino del trámite» de un hito: reunir los documentos → los pasos con sus registros, observaciones y
// citaciones → subir el documento final. Contraído deja la barra de avance y el paso actual. Los botones
// abren la hoja «¿Qué pasó?» con `onRegistrar(opcion)`; `onVerDocumentos` lleva a la lista de documentos y
// `onEditarPasos` abre la hoja para agregar, quitar u ordenar los pasos. Los adjuntos se abren en el visor.
export default function CaminoTramite({ item, permiso, onCambio, onRegistrar, onVerDocumentos, onEditarPasos }) {
  const [error, setError] = useState("");
  const hoy = hoyISO();
  const flujo = flujoDeItem(item.id);
  const movimientos = flujo ? listarMovimientos(item.id) : [];
  const filas = flujo ? filasDePasos(flujo, movimientos, hoy, item.plazoLevantamiento) : [];
  const resumen = resumenCamino(item, flujo);
  const completado = item.estado === "Completado";

  const intentar = (accion) => {
    try {
      accion();
      setError("");
      onCambio?.();
    } catch (e) {
      setError(e?.message || "No se pudo completar la acción.");
    }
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
  const ver = (id, nombre) => abrirVisor({ id, nombre });

  const requisitos = item.docsRequeridos || [];
  const estados = requisitos.map((req) => ({ req, estado: estadoRequisito(item, req) }));
  const listos = estados.filter((r) => r.estado !== "pendiente").length;
  const docsCompletos = listos === requisitos.length;
  const puedeActivar = !flujo && !completado && permiso.estado && pasosDisponibles(item.id);
  // El documento que cerró el hito: el último del tipo «documento que completa el hito».
  const tipoFinal = item.docCumplimiento || "Documento final";
  const docFinal = [...(item.documentos || [])].reverse().find((d) => d.tipoDoc === tipoFinal) || null;

  const cerrado = (
    <>
      <div className="camino-barra" aria-hidden="true">
        {resumen.segmentos.map((s, i) => <span key={i} className={s} />)}
      </div>
      <div className="camino-resumen">
        {completado ? "Trámite completado." : (
          <>
            {resumen.hechos} de {resumen.total} hechos · ahora: <strong>{resumen.ahora}</strong>
            {resumen.faltan.length > 0 && <><br />Falta: {resumen.faltan.join(", ")}</>}
          </>
        )}
      </div>
    </>
  );

  return (
    <Plegable titulo="Camino del trámite" resumen={`${resumen.hechos} de ${resumen.total}`} abierto recordar="hito-camino" cerrado={cerrado}>
      {error && <div className="alerta" role="alert">{error}</div>}
      {flujo?.silencioVencido && (
        <div className="alerta">
          Posible aprobación por silencio: la entidad no se pronunció y el plazo venció el {fecha(flujo.pasos[flujo.actual]?.fechaLimite)}.
          {permiso.registrar && <> <button type="button" className="btn mini" onClick={confirmarSilencio}>Registrar aprobación por silencio</button></>}
        </div>
      )}

      <ol className="camino">
        <Nodo estado={docsCompletos ? "hecho" : "falta"}>
          <div className="camino-titulo">Reunir los documentos</div>
          <div className="camino-meta">
            Contratista · {requisitos.length ? `${listos} de ${requisitos.length} listos` : "sin documentos pedidos"}
          </div>
          {requisitos.length > 0 && (
            <div className="camino-chips">
              {estados.slice(0, MAX_CHIPS).map(({ req, estado }) => (
                <span key={req} className={`camino-chip ${estado.replace("_", "-")}`}>
                  {estado === "cargado" ? "✓ " : ""}{req}{estado === "no_corresponde" ? " · no corresponde" : ""}
                </span>
              ))}
              {requisitos.length > MAX_CHIPS && (
                <button type="button" className="camino-chip enlace" onClick={onVerDocumentos}>+ {requisitos.length - MAX_CHIPS} más</button>
              )}
            </div>
          )}
          <div className="camino-registro">
            <button type="button" className="enlace" onClick={onVerDocumentos}>Ver documentos</button>
          </div>
        </Nodo>

        {puedeActivar && (
          <Nodo estado="pendiente">
            <div className="camino-titulo">Seguimiento por pasos</div>
            <div className="camino-meta">El catálogo define los pasos de este trámite: contratista, supervisión y entidad, cada uno con su plazo.</div>
            <div className="camino-acciones">
              <button type="button" className="btn mini" onClick={() => intentar(() => activarPasos(item.id))}>Activar seguimiento por pasos</button>
            </div>
          </Nodo>
        )}

        {filas.map((f) => {
          const esActual = f.puedeRegistrar || f.puedeLevantar;
          // Un hito completado sin registrar todos sus pasos: los que faltan quedan «sin registro».
          const sinRegistro = f.marca === "sin_respuesta" || (completado && !f.hecho);
          const estado = completado && !f.hecho ? "saltado" : ESTADO_FILA[f.marca] || "pendiente";
          const contenido = (
            <>
              <div className="camino-titulo">
                {f.nombre}
                {f.observado && <span className="badge rojo">Observado</span>}
              </div>
              <div className="camino-meta">
                {f.quien}
                {f.hecho ? ` · ${fecha(f.hecho)}` : f.desde ? ` · desde: ${f.desde}` : ""}
                {sinRegistro ? " · sin registro" : ""}
              </div>
              {!f.hecho && !completado && (f.plazo !== "—" || f.vence) && (
                <div className="camino-meta">
                  {f.plazo !== "—" && f.plazo !== "por verificar" && <>Plazo: {f.plazo} {f.dia}</>}
                  {f.porVerificar && <> <span className="badge ambar">plazo por verificar</span></>}
                  {f.vence && (
                    <> · <span className={f.nivelVence === "vencido" ? "texto-rojo" : f.nivelVence === "pronto" ? "texto-ambar" : ""}>
                      {f.citacion ? "Cita" : "Vence"} el {fecha(f.vence)}{f.citacion?.horaCita ? `, ${f.citacion.horaCita}` : ""} ({f.venceTexto})
                    </span></>
                  )}
                </div>
              )}
              {f.notas.length > 0 && <div className="camino-meta">{f.notas.join(" · ")}</div>}
              {(f.registro || f.archivo) && (
                <div className="camino-registro">
                  {f.registro && <span>N.º <span className="codigo-registro">{f.registro}</span></span>}
                  {f.archivo && <button type="button" className="enlace" onClick={() => ver(f.archivo.id, f.archivo.nombre)}>ver adjunto</button>}
                  {permiso.corregir && f.movimientoId && (
                    <button type="button" className="btn-icono peligro" title="Anular registro" aria-label={`Anular el registro de ${f.nombre}`} onClick={() => anular(f)}>×</button>
                  )}
                </div>
              )}
              {(f.observaciones.length > 0 || f.citacion) && (
                <div className="camino-eventos">
                  {f.observaciones.map((m) => (
                    <div key={m.id} className="camino-evento">
                      <span className={`camino-punto ${m.tipo}`} aria-hidden="true" />
                      <span>
                        <strong>{ETIQUETA_EVENTO[m.tipo] || m.tipo}</strong> · {fecha(m.fecha)} · {registroTexto(m)}
                        {m.archivoId && <> · <button type="button" className="enlace" onClick={() => ver(m.archivoId, m.archivoNombre)}>ver</button></>}
                      </span>
                    </div>
                  ))}
                  {f.citacion && (
                    <div className="camino-evento">
                      <span className="camino-punto citado" aria-hidden="true" />
                      <span>
                        <strong>Citó</strong> para el {fecha(f.citacion.fechaCita)}{f.citacion.horaCita ? `, ${f.citacion.horaCita}` : ""}
                        {f.citacion.numeroDocumento ? ` · ${f.citacion.numeroDocumento}` : ""}
                        {f.citacion.archivoId && <> · <button type="button" className="enlace" onClick={() => ver(f.citacion.archivoId, f.citacion.archivoNombre)}>ver</button></>}
                      </span>
                    </div>
                  )}
                </div>
              )}
              {f.anulados.map((m) => (
                <div key={m.id} className="camino-anulado">Anulado: {registroTexto(m)} · {fecha(m.fecha)} — {m.motivoAnulacion}</div>
              ))}
              {esActual && permiso.registrar && !completado && (
                <div className="camino-acciones">
                  {f.puedeLevantar ? (
                    <button type="button" className="btn mini primario" onClick={() => onRegistrar("levantado")}>Ya subsanamos</button>
                  ) : f.responsable === "contratista" ? (
                    <button type="button" className="btn mini primario" onClick={() => onRegistrar("avanza")}>Registrar</button>
                  ) : (
                    <>
                      <button type="button" className="btn mini primario" onClick={() => onRegistrar("avanza")}>Ya respondió</button>
                      {f.puedeObservar && <button type="button" className="btn mini" onClick={() => onRegistrar("observado")}>Observó</button>}
                    </>
                  )}
                  <button type="button" className="btn mini" onClick={() => onRegistrar("citado")}>Nos citaron</button>
                </div>
              )}
            </>
          );
          return (
            <Nodo key={f.clave} estado={estado} marca={f.observado ? "observado" : estado}>
              {esActual && !completado ? <div className="camino-actual">{contenido}</div> : contenido}
            </Nodo>
          );
        })}

        <Nodo estado={completado ? "hecho" : "pendiente"} marca={completado ? "hecho" : "final"} ultimo>
          <div className="camino-final">
            <div className="camino-titulo">
              {completado ? `Completado${item.fecha ? ` el ${fecha(item.fecha)}` : ""}` : `Subir ${nombreDocumentoFinal(item)}`}
            </div>
            <div className="camino-meta">
              {completado ? (docFinal ? "Con el documento final:" : "El trámite terminó.") : "Con eso el hito queda Completado."}
            </div>
            {completado && docFinal && (
              <div className="camino-registro">
                <span>{docFinal.nombre}</span>
                {permiso.descargar && <button type="button" className="enlace" onClick={() => ver(docFinal.archivoId, docFinal.nombre)}>ver</button>}
              </div>
            )}
            {!completado && permiso.subir && (flujo ? permiso.registrar : permiso.estado) && (
              <div className="camino-acciones">
                <button type="button" className="btn mini" onClick={() => onRegistrar("final")}>Llegó la respuesta final</button>
              </div>
            )}
          </div>
        </Nodo>
      </ol>
      {!completado && permiso.agregar && onEditarPasos && (
        <div className="camino-acciones camino-editar">
          <button type="button" className="btn mini" onClick={onEditarPasos}>{flujo ? "Editar pasos" : "Agregar pasos"}</button>
        </div>
      )}
    </Plegable>
  );
}
