import React from "react";

// Contenedor de filas. `columnas` es el valor de grid-template-columns (se pasa como --cols);
// `encabezados` es opcional: sin él no se dibuja la fila de títulos.
export default function Tablero({ columnas, encabezados, children }) {
  return (
    <div className="tb" style={{ "--cols": columnas }}>
      {encabezados && (
        <div className="tb-cab">
          {encabezados.map((titulo, i) => (
            <div key={i} className={i === 0 ? "tb-celda principal" : "tb-celda centro"}>{titulo}</div>
          ))}
        </div>
      )}
      {children}
    </div>
  );
}
