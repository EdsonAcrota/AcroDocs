import React from "react";

// Píldora de estado en color pleno. `color` es uno de: verde, ambar, rojo, azul, violeta, gris.
// Sin `compacta` ocupa el ancho de su celda; con `compacta` es una etiqueta en línea.
export default function EstadoCelda({ texto, color = "gris", compacta = false }) {
  return <span className={`estado-celda ${color}${compacta ? " compacta" : ""}`}>{texto}</span>;
}
