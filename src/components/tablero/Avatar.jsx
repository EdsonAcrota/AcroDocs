import React from "react";
import { iniciales, colorAvatar } from "../../lib/tablero.js";

// Círculo con las iniciales de un nombre; el texto completo queda en `title`.
// Si el texto no da iniciales no dibuja nada.
export default function Avatar({ texto, titulo }) {
  const letras = iniciales(texto);
  if (!letras) return null;
  return <span className={`avatar-t av-${colorAvatar(texto)}`} title={titulo ?? texto}>{letras}</span>;
}
