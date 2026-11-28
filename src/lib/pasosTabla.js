// Lógica pura de la tabla de pasos de un trámite y del registro mínimo (N.º de registro o
// foto, con la fecha de hoy). No lee el almacén de datos: recibe lo que necesita.
import { diasEntre } from "./fechas.js";
import { ROTULO_AREA_ENTIDAD } from "./catalogo.js";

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
// Con `exigirEvidencia: false` (una citación) basta la fecha.
export const validarRegistro = ({ numero, archivo, fecha }, hoy, { exigirEvidencia = true } = {}) => {
  if (exigirEvidencia && !String(numero ?? "").trim() && !archivo) return { ok: false, error: MENSAJES_REGISTRO.sinEvidencia };
  if (!fecha) return { ok: false, error: MENSAJES_REGISTRO.sinFecha };
  if (fecha > hoy) return { ok: false, error: MENSAJES_REGISTRO.fechaFutura };
  return { ok: true, error: "" };
};

// Guarda un registro: sube el archivo (si hay) y crea el movimiento. Si el movimiento falla se
// borra el archivo recién subido para no dejarlo huérfano; si el archivo falla no se registra nada.
// `deps` recibe guardarArchivo, eliminarArchivo y registrarMovimiento (de archivos.js y store.js).
// `extra` lleva campos propios del tipo (por ejemplo fechaCita y horaCita de una citación).
export const guardarRegistroMinimo = async (datos, deps) => {
  const { itemId, tramiteId, pasoClave, tipo, fecha, numero, archivo, extra = {} } = datos;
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
      ...extra,
    });
  } catch (error) {
    if (subido) await deps.eliminarArchivo(subido.archivoId).catch(() => {});
    throw error;
  }
};

// Sube el documento final y cierra el hito. Si el cierre falla, borra el archivo recién subido.
// `deps` recibe guardarArchivo, eliminarArchivo y cerrarConDocumentoFinal.
export const guardarDocumentoFinal = async ({ item, archivo, numero, fecha }, deps) => {
  if (!archivo) throw new Error("Sube el documento final.");
  const tipoDoc = item.docCumplimiento || "Documento final";
  const meta = await deps.guardarArchivo(archivo, { tramiteId: item.tramite_id, tareaId: item.id, tipoDoc, nombre: archivo.name, permiso: "subir" });
  try {
    return deps.cerrarConDocumentoFinal(item.id, meta, { numero: String(numero ?? "").trim(), fecha });
  } catch (error) {
    await deps.eliminarArchivo(meta.archivoId).catch(() => {});
    throw error;
  }
};

const ROTULO_RESPONSABLE = { contratista: "Contratista", supervision: "Supervisión", entidad: "Entidad" };

// "Contratista", "Supervisión", "Entidad" o "Entidad · <área>".
const quienDePaso = (paso) => {
  const base = ROTULO_RESPONSABLE[paso?.responsable] || "—";
  const area = paso?.responsable === "entidad" ? ROTULO_AREA_ENTIDAD[paso.area] : null;
  return area ? `${base} · ${area}` : base;
};

// Cuánto falta para una fecha límite: texto y nivel ("vencido", "pronto" con 5 días o menos, o "").
export const vencimiento = (fecha, hoy) => {
  if (!fecha) return { vence: "", venceTexto: "", nivelVence: "" };
  const dias = diasEntre(hoy, fecha);
  const venceTexto = dias < 0 ? `venció hace ${Math.abs(dias)} día(s)` : dias === 0 ? "hoy" : `en ${dias} día(s)`;
  return { vence: fecha, venceTexto, nivelVence: dias < 0 ? "vencido" : dias <= 5 ? "pronto" : "" };
};

// Un plazo en 0 en un paso que no es un asiento se marca "por verificar": la norma tiene uno
// que todavía no se cargó ni se confirmó.
const plazoDePaso = (paso) => {
  const dias = Number(paso.plazoDias) || 0;
  if (dias > 0) return { plazo: String(dias), porVerificar: !paso.verificado, dia: paso.habiles === false ? "calendario" : "hábiles" };
  if (paso.tipoRegistro === "asiento") return { plazo: "—", porVerificar: false, dia: "—" };
  return { plazo: "por verificar", porVerificar: true, dia: "—" };
};

// N.º de registro de un movimiento; en los antiguos, el asiento del cuaderno.
const registroDe = (movimiento) => {
  if (!movimiento) return "";
  const numero = String(movimiento.numeroDocumento ?? "").trim();
  if (numero) return numero;
  const asiento = String(movimiento.asientoCO ?? "").trim();
  return asiento ? `Asiento ${asiento}` : "";
};

// Filas de la tabla de pasos a partir del flujo ya calculado (calcularFlujo). Todos los textos y
// banderas salen de aquí; el componente solo dibuja. Con el hito observado agrega la fila
// «Subsanar observaciones» justo después del paso que observó.
export const filasDePasos = (flujo, movimientos = [], hoy, plazoLevantamiento = null) => {
  const pasos = flujo?.pasos || [];
  if (pasos.length === 0) return [];
  const filas = [];
  pasos.forEach((paso, i) => {
    const movimiento = paso.movimiento || null;
    const esActual = i === flujo.actual;
    const observa = Boolean(flujo.observado) && esActual;
    const puedeRegistrar = esActual && !flujo.observado;
    const abierto = paso.estado === "actual" || paso.estado === "pendiente";
    const notas = [paso.norma, paso.nota].map((t) => String(t ?? "").trim()).filter(Boolean);
    if (paso.alVencer === "silencio_positivo" && paso.estado !== "cumplido") notas.push("Si no responde: posible silencio positivo");
    filas.push({
      tipo: "paso",
      clave: paso.clave,
      pasoClave: paso.clave,
      marca: paso.estado,
      observado: observa,
      nombre: paso.nombre,
      desde: Number(paso.plazoDias) > 0 && paso.desde ? (pasos.find((q) => q.clave === paso.desde)?.nombre || "") : "",
      hecho: movimiento?.fecha || "",
      responsable: paso.responsable,
      quien: quienDePaso(paso),
      ...plazoDePaso(paso),
      ...vencimiento(abierto && !observa ? paso.fechaLimite : "", hoy),
      notas,
      registro: registroDe(movimiento),
      archivo: movimiento?.archivoId ? { id: movimiento.archivoId, nombre: movimiento.archivoNombre || "Archivo" } : null,
      movimientoId: movimiento?.id || "",
      citacion: paso.citacion || null,
      anulados: movimientos.filter((m) => m.pasoClave === paso.clave && m.anulado),
      // Observaciones y levantamientos vigentes de este paso, en orden de fecha: no cumplen el paso,
      // pero su N.º de registro y su adjunto no deben perderse de vista.
      observaciones: movimientos
        .filter((m) => m.pasoClave === paso.clave && !m.anulado && (m.tipo === "observado" || m.tipo === "levantado"))
        .sort((a, b) => String(a.fecha ?? "").localeCompare(String(b.fecha ?? ""))),
      puedeRegistrar,
      puedeObservar: puedeRegistrar && paso.responsable !== "contratista",
      puedeLevantar: false,
    });
    if (observa) {
      const dias = Number(plazoLevantamiento?.dias) || 0;
      filas.push({
        tipo: "subsanar",
        clave: `${paso.clave}__subsanar`,
        pasoClave: paso.clave,
        marca: "actual",
        observado: false,
        nombre: "Subsanar observaciones",
        desde: "",
        hecho: "",
        responsable: "contratista",
        quien: "Contratista",
        plazo: dias > 0 ? String(dias) : "—",
        porVerificar: false,
        dia: dias > 0 ? (plazoLevantamiento.habiles === false ? "calendario" : "hábiles") : "—",
        ...vencimiento(flujo.levantamientoLimite || "", hoy),
        notas: [],
        registro: "",
        archivo: null,
        movimientoId: "",
        anulados: [],
        observaciones: [],
        puedeRegistrar: false,
        puedeObservar: false,
        puedeLevantar: true,
      });
    }
  });
  return filas;
};

// Resumen de un trámite para la pestaña Trámites del contrato: dónde está, quién lo tiene y
// cuándo vence. Con el hito observado, quien lo tiene es el contratista (debe levantar).
export const resumenDeTramite = (item, flujo, hoy) => {
  const base = { id: item.id, codigo: item.codigo, nombre: item.nombre };
  const pasos = flujo?.pasos || [];
  if (pasos.length === 0) {
    return { ...base, estado: "Pendiente", aCargo: "—", pasoActual: "—", vence: "", venceTexto: "", nivelVence: "", hechos: 0, total: 0 };
  }
  const actual = flujo.actual >= 0 ? pasos[flujo.actual] : null;
  return {
    ...base,
    estado: flujo.estado,
    aCargo: actual ? quienDePaso(flujo.observado ? { responsable: "contratista" } : actual) : "—",
    pasoActual: actual ? actual.nombre : "—",
    ...vencimiento(flujo.fechaLimite || "", hoy),
    hechos: pasos.filter((p) => p.estado === "cumplido").length,
    total: pasos.length,
  };
};
