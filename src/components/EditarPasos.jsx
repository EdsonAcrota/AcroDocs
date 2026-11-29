import React, { useState } from "react";
import { editarPasosHito, listarMovimientos, estadoCatalogoDeHito } from "../lib/store.js";
import "./camino.css";

const QUIEN = [
  ["contratista", "Contratista"],
  ["supervision", "Supervisión"],
  ["entidad", "Entidad"],
];

// Hoja «Editar pasos» del trámite de un hito del contrato: cambiar el nombre, quién lo tiene y el plazo de
// cada paso, agregar, quitar y ordenar. Nada se guarda hasta «Guardar»; «Cancelar» deja todo como estaba.
// Un paso con registros vigentes no se quita (primero se anulan sus registros).
export default function EditarPasos({ item, permiso, onCerrar, onCambio }) {
  const conRegistro = new Set(listarMovimientos(item.id).filter((m) => !m.anulado).map((m) => m.pasoClave));
  const [pasos, setPasos] = useState(() => (item.pasos || []).map((p) => ({ ...p, _id: p.clave })));
  const [enCatalogo, setEnCatalogo] = useState(false);
  const [error, setError] = useState("");
  const catalogo = permiso.catalogo ? estadoCatalogoDeHito(item.id) : null;

  const poner = (i, campo, valor) => setPasos((a) => a.map((p, k) => (k === i ? { ...p, [campo]: valor } : p)));
  const mover = (i, dir) => setPasos((a) => {
    const j = i + dir;
    if (j < 0 || j >= a.length) return a;
    const lista = [...a];
    [lista[i], lista[j]] = [lista[j], lista[i]];
    return lista;
  });
  const quitar = (i) => setPasos((a) => a.filter((_, k) => k !== i));
  const agregar = () => setPasos((a) => [
    ...a,
    { _id: `nuevo-${Date.now()}`, nombre: "", responsable: "contratista", plazoDias: 0, habiles: true },
  ]);

  const guardar = (e) => {
    e.preventDefault();
    try {
      editarPasosHito(item.id, pasos.map(({ _id, ...p }) => p), { guardarEnCatalogo: enCatalogo });
      onCambio?.();
      onCerrar();
    } catch (err) {
      setError(err?.message || "No se pudieron guardar los pasos.");
    }
  };

  return (
    <div className="modal-fondo encima" onClick={(e) => e.target === e.currentTarget && onCerrar()}>
      <form className="modal hoja-que-paso hoja-editar-pasos" role="dialog" aria-modal="true" aria-labelledby="editar-pasos-titulo" onSubmit={guardar}>
        <div className="modal-cab">
          <div>
            <h3 id="editar-pasos-titulo">Editar pasos</h3>
            <div className="ref">{item.codigo} · {item.nombre}</div>
          </div>
          <button type="button" className="cerrar" aria-label="Cancelar" onClick={onCerrar}>×</button>
        </div>

        <div className="modal-cuerpo">
          <p className="plegable-sub">
            Los cambios valen para este contrato. Deja el plazo vacío si el paso no tiene uno fijo.
          </p>
          {pasos.length === 0 && <div className="vacio">Sin pasos: el hito queda con una sola fecha límite.</div>}

          <ol className="editar-pasos">
            {pasos.map((p, i) => {
              const registrado = conRegistro.has(p.clave);
              return (
                <li key={p._id} className="editar-paso">
                  <div className="editar-paso-cab">
                    <span className="editar-paso-num" aria-hidden="true">{i + 1}</span>
                    <input
                      value={p.nombre}
                      onChange={(e) => poner(i, "nombre", e.target.value)}
                      placeholder="Nombre del paso, ej. Presentar la carta"
                      aria-label={`Nombre del paso ${i + 1}`}
                      autoFocus={!p.clave && i === pasos.length - 1}
                    />
                  </div>
                  <div className="editar-paso-fila">
                    <select value={p.responsable} onChange={(e) => poner(i, "responsable", e.target.value)} aria-label={`Quién tiene el paso ${i + 1}`}>
                      {QUIEN.map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
                    </select>
                    <input
                      type="number" min="0" inputMode="numeric" placeholder="Plazo"
                      value={Number(p.plazoDias) > 0 ? p.plazoDias : ""}
                      onChange={(e) => poner(i, "plazoDias", e.target.value)}
                      aria-label={`Plazo en días del paso ${i + 1}`}
                    />
                    <select value={p.habiles === false ? "calendario" : "habiles"} onChange={(e) => poner(i, "habiles", e.target.value === "habiles")} aria-label={`Tipo de días del paso ${i + 1}`}>
                      <option value="habiles">días hábiles</option>
                      <option value="calendario">días calendario</option>
                    </select>
                  </div>
                  <div className="editar-paso-acciones">
                    {registrado && <span className="ref">Tiene registros: para quitarlo, anúlalos primero.</span>}
                    <button type="button" className="btn-icono" title="Subir" aria-label={`Subir el paso ${i + 1}`} disabled={i === 0} onClick={() => mover(i, -1)}>↑</button>
                    <button type="button" className="btn-icono" title="Bajar" aria-label={`Bajar el paso ${i + 1}`} disabled={i === pasos.length - 1} onClick={() => mover(i, 1)}>↓</button>
                    <button type="button" className="btn-icono peligro" title="Quitar paso" aria-label={`Quitar el paso ${i + 1}`} disabled={registrado} onClick={() => quitar(i)}>×</button>
                  </div>
                </li>
              );
            })}
          </ol>

          <button type="button" className="btn mini" onClick={agregar}>+ Agregar paso</button>

          {catalogo && (
            <label className="opcion-plantilla editar-pasos-catalogo">
              <input type="checkbox" checked={enCatalogo} onChange={(e) => setEnCatalogo(e.target.checked)} />
              Guardar también en el catálogo, para futuras obras
            </label>
          )}
          {error && <div className="alerta" role="alert">{error}</div>}
        </div>

        <div className="modal-pie">
          <span className="pie-espacio" />
          <button type="button" className="btn" onClick={onCerrar}>Cancelar</button>
          <button type="submit" className="btn primario">Guardar</button>
        </div>
      </form>
    </div>
  );
}
