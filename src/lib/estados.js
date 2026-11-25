// Estados y colores de los tableros. Los nombres de color son los mismos que usan
// las clases de las insignias (verde, ambar, rojo, azul, violeta, gris) y las de los grupos.

// Orden de los grupos del tablero de Contratos.
export const ESTADOS_CONTRATO = ["En ejecución", "Suscrito", "Paralizado", "Recepcionado", "Liquidado"];

// Estados de un hito. «En revisión» y «Observado» solo los ponen los pasos del trámite; a mano un
// hito sin pasos solo queda Pendiente o Completado. Los hitos antiguos marcados «No aplica» conservan
// ese estado, pero ya no se ofrece y no tiene columna en el Kanban.
export const ESTADOS_HITO = ["Pendiente", "En revisión", "Observado", "Completado"];
export const COLUMNAS_KANBAN = ESTADOS_HITO;

// Colores que rotan por posición entre las etapas del expediente y los avatares.
export const COLORES_GRUPO = ["violeta", "marca", "azul", "verde", "naranja", "rosa"];

const COLOR_HITO = { Completado: "verde", "En revisión": "ambar", Observado: "rojo" };
const COLOR_CONTRATO = { "En ejecución": "verde", Suscrito: "azul", Paralizado: "rojo", Recepcionado: "violeta" };

// Cualquier estado que no esté en el mapa se muestra en gris.
export const colorEstadoHito = (estado) => COLOR_HITO[estado] || "gris";
export const colorEstadoContrato = (estado) => COLOR_CONTRATO[estado] || "gris";

export const colorDeGrupo = (indice) => COLORES_GRUPO[indice % COLORES_GRUPO.length];
