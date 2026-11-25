// Lógica pura de la tabla de pasos de un trámite y del registro mínimo (N.º de registro o
// foto, con la fecha de hoy). No lee el almacén de datos: recibe lo que necesita.

export const MENSAJES_REGISTRO = {
  sinEvidencia: "Anota el número de registro o sube la foto del documento.",
  sinFecha: "Indica la fecha del registro.",
  fechaFutura: "La fecha del registro no puede ser futura.",
};

// El tipo de movimiento ya no se elige: sale del paso (y del botón con que se registra).
// `accion` es "observar" o "levantar" cuando se usa Observado o Levantar observaciones.
export const tipoMovimientoDePaso = (paso, accion = null) => {
  if (accion === "observar") return "observado";
  if (accion === "levantar") return "levantado";
  if (paso.clave === "notificacion") return "notificado";
  if (paso.clave === "archivar") return "archivado";
  if (paso.tipoRegistro === "otro") return "otro";
  if (paso.responsable === "contratista") return paso.tipoRegistro === "asiento" ? "asiento" : "presentado";
  if (paso.responsable === "supervision") return "conformidad";
  if (paso.responsable === "entidad") return "pronunciamiento";
  return "otro";
};

// Basta el número de registro o el archivo; la fecha es obligatoria y no puede ser futura.
// Las fechas son cadenas ISO (YYYY-MM-DD), así que se comparan como texto.
export const validarRegistro = ({ numero, archivo, fecha }, hoy) => {
  if (!String(numero ?? "").trim() && !archivo) return { ok: false, error: MENSAJES_REGISTRO.sinEvidencia };
  if (!fecha) return { ok: false, error: MENSAJES_REGISTRO.sinFecha };
  if (fecha > hoy) return { ok: false, error: MENSAJES_REGISTRO.fechaFutura };
  return { ok: true, error: "" };
};

// Guarda un registro: sube el archivo (si hay) y crea el movimiento. Si el movimiento falla se
// borra el archivo recién subido para no dejarlo huérfano; si el archivo falla no se registra nada.
// `deps` recibe guardarArchivo, eliminarArchivo y registrarMovimiento (de archivos.js y store.js).
export const guardarRegistroMinimo = async (datos, deps) => {
  const { itemId, tramiteId, pasoClave, tipo, fecha, numero, archivo } = datos;
  const subido = archivo
    ? await deps.guardarArchivo(archivo, { tramiteId, tareaId: itemId, tipoDoc: "Movimiento", nombre: archivo.name, permiso: "registrar" })
    : null;
  try {
    return deps.registrarMovimiento(itemId, {
      pasoClave,
      tipo,
      fecha,
      numeroDocumento: String(numero ?? "").trim(),
      archivoId: subido?.archivoId,
      archivoNombre: subido?.nombre,
    });
  } catch (error) {
    if (subido) await deps.eliminarArchivo(subido.archivoId).catch(() => {});
    throw error;
  }
};
