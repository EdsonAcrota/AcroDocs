import React, { useState } from "react";
import { flujoDeItem, listarMovimientos, registrarMovimiento, cerrarConDocumentoFinal, hoyISO } from "../lib/store.js";
import { filasDePasos, tipoMovimientoDePaso, guardarRegistroMinimo, guardarDocumentoFinal } from "../lib/pasosTabla.js";
import { nombreDocumentoFinal } from "../lib/camino.js";
import { guardarArchivo, eliminarArchivo } from "../lib/archivos.js";
import RegistroMinimo from "./RegistroMinimo.jsx";
import "./camino.css";

// Lo que se puede registrar ahora en el trámite de un hito, según el paso en que va y los permisos.
const opcionesDe = (item, flujo, filaActual, permiso) => {
  const opciones = [];
  if (flujo && filaActual && permiso.registrar) {
    if (filaActual.puedeLevantar) {
      opciones.push({
        clave: "levantado", titulo: "Subsanamos las observaciones", detalle: "Vuelve a quien observó",
        ayuda: "Registra la carta o el documento con que subsanaste: su número o su foto.",
      });
    } else if (filaActual.responsable === "contratista") {
      opciones.push({
        clave: "avanza", titulo: "Lo presentamos o lo anotamos", detalle: filaActual.nombre,
        ayuda: `Registra «${filaActual.nombre}»: el N.º de registro del cargo o del asiento, o su foto.`,
      });
    } else {
      opciones.push({
        clave: "avanza", titulo: "Respondieron o dieron conformidad", detalle: `${filaActual.nombre} · pasa al siguiente paso`,
        ayuda: `Registra la respuesta (${filaActual.quien}): el N.º del documento o su foto.`,
      });
      if (filaActual.puedeObservar) {
        opciones.push({
          clave: "observado", titulo: "Nos observaron", detalle: "Se abre el plazo para subsanar",
          ayuda: "Adjunta el documento de la observación. Te toca subsanar y corre tu plazo.",
        });
      }
    }
    opciones.push({
      clave: "citado", titulo: "Nos citaron", detalle: "Para firmar o para una reunión",
      ayuda: "Anota la fecha y la hora de la cita. Si llegó por carta, agrega su número o su foto.",
    });
  }
  if (item.estado !== "Completado" && permiso.subir && (flujo ? permiso.registrar : permiso.estado)) {
    opciones.push({
      clave: "final", titulo: "Llegó la respuesta final", detalle: `Subes ${nombreDocumentoFinal(item)} y el hito queda Completado`,
      ayuda: `Sube ${nombreDocumentoFinal(item)}. Queda en los documentos del hito y el hito pasa a Completado.`,
    });
  }
  return opciones;
};

// Hoja «¿Qué pasó?»: se elige lo que ocurrió y se registra con lo mínimo (N.º o foto, fecha de hoy).
// `opcionInicial` ("avanza", "observado", "levantado", "citado" o "final") la abre ya elegida.
export default function QuePaso({ item, permiso, opcionInicial, onCerrar, onCambio }) {
  const hoy = hoyISO();
  const flujo = flujoDeItem(item.id);
  const filas = flujo ? filasDePasos(flujo, listarMovimientos(item.id), hoy, item.plazoLevantamiento) : [];
  const filaActual = filas.find((f) => f.puedeRegistrar || f.puedeLevantar) || null;
  const opciones = opcionesDe(item, flujo, filaActual, permiso);
  const [elegida, setElegida] = useState(
    opciones.some((o) => o.clave === opcionInicial) ? opcionInicial : opciones[0]?.clave || null
  );
  const opcion = opciones.find((o) => o.clave === elegida) || null;

  const guardar = async ({ numero, archivo, fecha, fechaCita, horaCita }) => {
    if (opcion.clave === "final") {
      await guardarDocumentoFinal({ item, archivo, numero, fecha }, { guardarArchivo, eliminarArchivo, cerrarConDocumentoFinal });
    } else {
      const paso = flujo.pasos.find((p) => p.clave === filaActual.pasoClave);
      const accion = opcion.clave === "observado" ? "observar" : opcion.clave === "levantado" ? "levantar" : null;
      await guardarRegistroMinimo(
        {
          itemId: item.id,
          tramiteId: item.tramite_id,
          pasoClave: filaActual.pasoClave,
          tipo: opcion.clave === "citado" ? "citado" : tipoMovimientoDePaso(paso, accion),
          fecha,
          numero,
          archivo,
          extra: opcion.clave === "citado" ? { fechaCita, horaCita } : {},
        },
        { guardarArchivo, eliminarArchivo, registrarMovimiento },
      );
    }
    onCambio?.();
    onCerrar();
  };

  return (
    <div className="modal-fondo encima" onClick={(e) => e.target === e.currentTarget && onCerrar()}>
      <div className="modal hoja-que-paso" role="dialog" aria-modal="true" aria-labelledby="que-paso-titulo">
        <div className="modal-cab">
          <div>
            <h3 id="que-paso-titulo">¿Qué pasó?</h3>
            <div className="ref">{item.codigo} · {item.nombre}{filaActual ? ` · ahora: ${filaActual.nombre}` : ""}</div>
          </div>
          <button type="button" className="cerrar" aria-label="Cerrar" onClick={onCerrar}>×</button>
        </div>
        <div className="modal-cuerpo">
          {opciones.length === 0 ? (
            <div className="vacio">No hay nada que registrar en este hito con tu rol.</div>
          ) : (
            <>
              <div className="que-paso-opciones">
                {opciones.map((o) => (
                  <button key={o.clave} type="button" className="que-paso-opcion" aria-pressed={o.clave === elegida} onClick={() => setElegida(o.clave)}>
                    <span className="que-paso-radio" aria-hidden="true" />
                    <span className="que-paso-texto"><strong>{o.titulo}</strong><span>{o.detalle}</span></span>
                  </button>
                ))}
              </div>
              {opcion && (
                <RegistroMinimo
                  key={opcion.clave}
                  ayuda={opcion.ayuda}
                  hoy={hoy}
                  conCita={opcion.clave === "citado"}
                  exigirArchivo={opcion.clave === "final"}
                  etiquetaNumero={opcion.clave === "final" ? "N.º del documento (si tiene)" : "N.º del documento o del cargo"}
                  etiquetaArchivo={opcion.clave === "final" ? "Documento final" : "Foto o archivo del documento"}
                  onGuardar={guardar}
                  onCancelar={onCerrar}
                />
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
