import React from "react";
import EstadoCelda from "./EstadoCelda.jsx";

// Vista Kanban de solo lectura: una columna por estado y una tarjeta por elemento.
// `columnas` es [{ estado, color, items }]; tocar una tarjeta llama a `onAbrir(item)`.
export default function Kanban({ columnas, renderTarjeta, onAbrir }) {
  return (
    <div className="kanban">
      {columnas.map((col) => (
        <section className={`kb-col gc-${col.color}`} key={col.estado}>
          <div className="kb-cab">
            <EstadoCelda texto={col.estado} color={col.color} compacta />
            <span className="kb-contador">{col.items.length}</span>
          </div>
          <div className="kb-lista">
            {col.items.length === 0 && <div className="kb-vacio">Sin hitos</div>}
            {col.items.map((item) => (
              <div
                key={item.id}
                className="kb-tarjeta"
                role="button"
                tabIndex={0}
                onClick={() => onAbrir(item)}
                onKeyDown={(e) => { if (e.key === "Enter") onAbrir(item); }}
              >
                {renderTarjeta(item)}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
