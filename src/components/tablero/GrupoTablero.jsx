import React, { useState } from "react";

// Grupo plegable de un tablero: encabezado (flecha, nombre en el color del grupo, resumen,
// barra de avance opcional) y el contenido debajo. Sin `plegado` guarda su propio estado;
// con `plegado` es controlado desde fuera y `onAlternar` lo cambia.
export default function GrupoTablero({
  nombre, codigo, color = "gris", resumen, extra, porcentaje, plegado, onAlternar, children,
}) {
  const [plegadoPropio, setPlegadoPropio] = useState(false);
  const controlado = plegado !== undefined;
  const cerrado = controlado ? plegado : plegadoPropio;
  const alternar = () => (controlado ? onAlternar?.() : setPlegadoPropio((v) => !v));

  return (
    <section className={`grupo-tb gc-${color}`}>
      <div className="grupo-tb-cab">
        <button type="button" className="grupo-tb-toggle" onClick={alternar} aria-expanded={!cerrado}>
          <span className="grupo-tb-flecha" aria-hidden="true">{cerrado ? "▸" : "▾"}</span>
          {codigo && <span className="grupo-tb-codigo">{codigo}</span>}
          <span className="grupo-tb-nombre">{nombre}</span>
        </button>
        {resumen && <span className="grupo-tb-resumen">{resumen}</span>}
        {extra}
        {porcentaje !== undefined && (
          <span className="grupo-tb-avance">
            <span className="grupo-tb-barra"><span style={{ width: `${porcentaje}%` }} /></span>
            <strong>{porcentaje}%</strong>
          </span>
        )}
      </div>
      {!cerrado && <div className="grupo-tb-cuerpo">{children}</div>}
    </section>
  );
}
