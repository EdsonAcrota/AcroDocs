import React, { useEffect, useRef, useState } from "react";

// Botón que despliega una lista de acciones. Se cierra al elegir una opción, al tocar fuera o con Esc.
// `opciones` es [{ texto, onClick }].
export default function MenuAcciones({ etiqueta, opciones }) {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef(null);

  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (e) => { if (caja.current && !caja.current.contains(e.target)) setAbierto(false); };
    const tecla = (e) => { if (e.key === "Escape") setAbierto(false); };
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("mousedown", fuera);
      document.removeEventListener("keydown", tecla);
    };
  }, [abierto]);

  return (
    <div className="menu-acciones" ref={caja}>
      <button
        type="button"
        className="btn mini primario"
        aria-haspopup="menu"
        aria-expanded={abierto}
        onClick={() => setAbierto((v) => !v)}
      >
        {etiqueta} ▾
      </button>
      {abierto && (
        <div className="menu-acciones-lista" role="menu">
          {opciones.map((opcion) => (
            <button
              key={opcion.texto}
              type="button"
              role="menuitem"
              className="menu-acciones-item"
              onClick={() => { setAbierto(false); opcion.onClick(); }}
            >
              {opcion.texto}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
