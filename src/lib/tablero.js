// Funciones puras de los tableros (agrupar, repartir en columnas, avatares) y la
// preferencia de vista del expediente. No dependen de React ni del almacén de datos.
import {
  ESTADOS_CONTRATO, COLUMNAS_KANBAN, COLORES_GRUPO, colorEstadoHito, colorEstadoContrato,
} from "./estados.js";

const SIN_ESTADO = "Sin estado";

// Grupos del tablero de Contratos: primero los estados conocidos en su orden fijo,
// después los desconocidos (y el vacío, como "Sin estado") en orden de aparición.
// Los grupos vacíos no salen y cada grupo conserva el orden de entrada.
export function agruparContratosPorEstado(tramites) {
  const porEstado = new Map();
  for (const t of tramites || []) {
    const estado = t.estado || SIN_ESTADO;
    if (!porEstado.has(estado)) porEstado.set(estado, []);
    porEstado.get(estado).push(t);
  }
  const conocidos = ESTADOS_CONTRATO.filter((e) => porEstado.has(e));
  const otros = [...porEstado.keys()].filter((e) => !ESTADOS_CONTRATO.includes(e));
  return [...conocidos, ...otros].map((estado) => ({
    estado,
    color: colorEstadoContrato(estado),
    contratos: porEstado.get(estado),
  }));
}

// Columnas del Kanban: una por estado, aunque estén vacías. Los hitos con un estado
// sin columna (por ejemplo "No aplica") se omiten. Dentro de cada columna van por
// plazo ascendente, los que no tienen plazo al final y, a igualdad, por código.
export function repartirEnColumnas(items, columnas = COLUMNAS_KANBAN) {
  const porCodigo = (a, b) => String(a.codigo ?? "").localeCompare(String(b.codigo ?? ""), "es", { numeric: true });
  const porPlazo = (a, b) => {
    if (a.fecha_limite && b.fecha_limite && a.fecha_limite !== b.fecha_limite) {
      return a.fecha_limite < b.fecha_limite ? -1 : 1;
    }
    if (a.fecha_limite && !b.fecha_limite) return -1;
    if (!a.fecha_limite && b.fecha_limite) return 1;
    return porCodigo(a, b);
  };
  return columnas.map((estado) => ({
    estado,
    color: colorEstadoHito(estado),
    items: (items || []).filter((i) => i.estado === estado).sort(porPlazo),
  }));
}

// "Luis Pérez" -> "LP"; "residente" -> "R"; vacío o no texto -> "".
export function iniciales(texto) {
  if (typeof texto !== "string") return "";
  return texto.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("");
}

// El mismo texto siempre da el mismo color de la paleta.
export function colorAvatar(texto) {
  const suma = [...String(texto ?? "")].reduce((n, ch) => n + ch.charCodeAt(0), 0);
  return COLORES_GRUPO[suma % COLORES_GRUPO.length];
}

// Avatares del ejecutor de un contrato: uno para la empresa; para un consorcio, uno por
// integrante (máximo 3, y `extra` cuenta los demás); sin integrantes, uno con el nombre.
export function avataresEjecutor(tramite, nombre) {
  const integrantes = tramite?.ejecutor?.tipo === "consorcio"
    ? (tramite.ejecutor.integrantes || []).filter((i) => i.razonSocial)
    : [];
  if (integrantes.length === 0) return { avatares: [{ texto: nombre, titulo: nombre }], extra: 0 };
  return {
    avatares: integrantes.slice(0, 3).map((i) => ({ texto: i.razonSocial, titulo: i.razonSocial })),
    extra: Math.max(0, integrantes.length - 3),
  };
}

// Vista elegida en el expediente, recordada en este navegador. Si localStorage falla
// (modo privado, datos bloqueados) o el valor no es válido, se usa la tabla.
const CLAVE_VISTA = "acrodocs_vista_expediente";

export function leerVista() {
  try {
    return localStorage.getItem(CLAVE_VISTA) === "kanban" ? "kanban" : "tabla";
  } catch {
    return "tabla";
  }
}

export function guardarVista(vista) {
  try {
    localStorage.setItem(CLAVE_VISTA, vista === "kanban" ? "kanban" : "tabla");
  } catch { /* sin almacenamiento: la vista no se recuerda */ }
}
