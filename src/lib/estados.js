// Estados y colores de los tableros. Los nombres de color son los mismos que usan
// las clases de las insignias (verde, ambar, rojo, azul, violeta, gris) y las de los grupos.

// Orden de los grupos del tablero de Contratos.
export const ESTADOS_CONTRATO = ["En ejecución", "Suscrito", "Paralizado", "Recepcionado", "Liquidado"];

// Columnas de la vista Kanban del expediente. "No aplica" no tiene columna.
export const COLUMNAS_KANBAN = ["Pendiente", "En revisión", "Observado", "Completado"];

// Colores que rotan por posición entre las etapas del expediente y los avatares.
export const COLORES_GRUPO = ["violeta", "marca", "azul", "verde", "naranja", "rosa"];

const COLOR_HITO = { Completado: "verde", "En revisión": "ambar", Observado: "rojo" };
const COLOR_CONTRATO = { "En ejecución": "verde", Suscrito: "azul", Paralizado: "rojo", Recepcionado: "violeta" };

// Cualquier estado que no esté en el mapa se muestra en gris.
export const colorEstadoHito = (estado) => COLOR_HITO[estado] || "gris";
export const colorEstadoContrato = (estado) => COLOR_CONTRATO[estado] || "gris";

export const colorDeGrupo = (indice) => COLORES_GRUPO[indice % COLORES_GRUPO.length];
