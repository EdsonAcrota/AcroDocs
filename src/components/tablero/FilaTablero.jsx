import React from "react";

// Fila de un tablero con el borde izquierdo del color del grupo. Sus hijos son celdas
// <div className="tb-celda">; la primera lleva además "principal". Con `onAbrir` la fila entera
// se toca (o se abre con Enter). En celular la fila se muestra como tarjeta.
export default function FilaTablero({ color = "gris", onAbrir, className = "", children }) {
  const clases = ["tb-fila", `gc-${color}`, onAbrir ? "tocable" : "", className].filter(Boolean).join(" ");
  if (!onAbrir) return <div className={clases}>{children}</div>;
  return (
    <div
      className={clases}
      role="button"
      tabIndex={0}
      onClick={() => onAbrir()}
      onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) onAbrir(); }}
    >
      {children}
    </div>
  );
}
