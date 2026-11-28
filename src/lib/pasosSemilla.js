// Secuencias de pasos iniciales de los trámites (§5.5). Son una semilla: el dueño
// las ajusta desde el catálogo. Todo plazo de la supervisión o la entidad queda en
// 0 y "por verificar" hasta que se confirme contra la norma; un plazo en 0 no
// genera alertas de vencimiento. Se identifican por la clave de la plantilla.

// Áreas de la entidad que pueden figurar como responsables de un paso. Se mantienen
// como subárea de `responsable: "entidad"` para no alterar quién tiene la pelota:
// el motor solo distingue contratista / supervisión / entidad.
export const AREAS_ENTIDAD = [
  "opinion_infraestructura",
  "supervision_planta",
  "asesoria_legal",
  "gerencia_municipal",
];
export const ALERTAS_WORKFLOW = [5, 3, 1];

const paso = (clave, nombre, responsable, tipoRegistro, opciones = {}) => ({
  clave,
  nombre,
  responsable,
  area: opciones.area || "",
  tipoRegistro,
  plazoDias: opciones.dias || 0,
  habiles: opciones.habiles !== false,
  desde: opciones.desde || null,
  alertas: [...ALERTAS_WORKFLOW],
  alVencer: opciones.alVencer || "aviso",
  verificado: Boolean(opciones.verificado),
  norma: opciones.norma || "",
  nota: opciones.nota || "",
});

// Camino que describió Edson: reunidos los asientos, calendarios e informes, la solicitud va al
// supervisor; él la deriva a la entidad, donde opinan la oficina de supervisión, infraestructura y
// asesoría legal, y la gerencia emite la resolución. Con la resolución se cumple el hito.
const AMPLIACION = [
  paso("inicio_causal", "Asiento de inicio de la causal", "contratista", "asiento"),
  paso("fin_causal", "Asiento de fin de la causal", "contratista", "asiento"),
  // 10 días hábiles desde el fin de la causal: dato del usuario.
  paso("solicitud", "Presentar la solicitud de ampliación", "contratista", "presentacion", { dias: 10, desde: "fin_causal", verificado: true }),
  paso("informe_supervision", "Informe de la supervisión", "supervision", "respuesta", { desde: "solicitud" }),
  paso("opinion_supervision", "Opinión de la oficina de supervisión", "entidad", "respuesta", { area: "supervision_planta", desde: "informe_supervision" }),
  paso("opinion_infraestructura", "Opinión de infraestructura", "entidad", "respuesta", { area: "opinion_infraestructura", desde: "opinion_supervision" }),
  paso("opinion_legal", "Opinión de asesoría legal", "entidad", "respuesta", { area: "asesoria_legal", desde: "opinion_infraestructura" }),
  paso("pronunciamiento_entidad", "Resolución de la gerencia", "entidad", "respuesta", { area: "gerencia_municipal", desde: "opinion_legal", alVencer: "silencio_positivo" }),
];

// Perfeccionamiento del contrato (obra y consultoría): el contratista presenta los requisitos; la
// entidad los revisa y puede observarlos o citar a firma; con el contrato firmado se cumple el hito.
// El primer paso vence en la fecha límite del hito (8 días hábiles desde el consentimiento).
const PERFECCIONAMIENTO = [
  paso("presentacion", "Presentar los requisitos a la entidad", "contratista", "presentacion"),
  paso("revision_entidad", "La entidad revisa los requisitos", "entidad", "respuesta", { desde: "presentacion" }),
  paso("firma", "Firmar el contrato", "contratista", "otro", {
    desde: "revision_entidad",
    nota: "Cuando la entidad cite a firma, regístralo con «Nos citaron».",
  }),
];

const PROGRAMA_EJECUCION = [
  paso("presentacion", "Presentar el programa al supervisor", "contratista", "presentacion"),
  paso("revision_supervision", "El supervisor revisa y aprueba", "supervision", "respuesta", { desde: "presentacion" }),
];

// La liquidación se cumple con la resolución de liquidación de la entidad (dato de Edson).
const LIQUIDACION = [
  paso("presentacion", "Presentar la liquidación a la entidad", "contratista", "presentacion"),
  paso("pronunciamiento_entidad", "La entidad emite la resolución de liquidación", "entidad", "respuesta", { desde: "presentacion" }),
];

// Constancia de prestación (obra y consultoría), después de la liquidación: el contratista la
// solicita y la entidad la emite (dato de Edson). Plazo de la entidad por verificar.
const CONSTANCIA_PRESTACION = [
  paso("solicitud", "Solicitar la constancia a la entidad", "contratista", "presentacion"),
  paso("emision_entidad", "La entidad emite la constancia", "entidad", "respuesta", { desde: "solicitud" }),
];

// Recepción de obra: un solo hito. Si el comité encuentra observaciones, se registran como
// «Observado» en su paso; al subsanar, el comité vuelve a verificar.
const RECEPCION_OBRA = [
  paso("culminacion", "Anotar en el cuaderno la culminación de la obra", "contratista", "asiento"),
  paso("verificacion_supervision", "El supervisor verifica e informa a la entidad", "supervision", "respuesta", { desde: "culminacion" }),
  paso("designacion_comite", "La entidad designa el comité de recepción", "entidad", "respuesta", { desde: "verificacion_supervision" }),
  paso("verificacion_comite", "El comité verifica la obra", "entidad", "respuesta", { desde: "designacion_comite" }),
  paso("acta", "Firmar el acta de recepción", "contratista", "otro", { desde: "verificacion_comite" }),
];

const RECEPCION_SERVICIO = [
  paso("solicitud", "Solicitar la recepción del servicio", "contratista", "presentacion"),
  paso("conformidad", "El área usuaria da su conformidad", "entidad", "respuesta", { desde: "solicitud" }),
  paso("acta", "Firmar el acta de recepción", "contratista", "otro", { desde: "conformidad" }),
];

// Entregables de una consultoría: se presentan y la entidad los revisa (puede observarlos). Se
// cumplen con la conformidad del entregable (dato de Edson).
const ENTREGABLE = [
  paso("presentacion", "Presentar el entregable", "contratista", "presentacion"),
  paso("revision_entidad", "La entidad revisa y da la conformidad", "entidad", "respuesta", { desde: "presentacion" }),
];

const ADICIONAL = [
  paso("asiento_necesidad", "Asiento de la necesidad del adicional", "contratista", "asiento"),
  paso("expediente", "Presentar el expediente del adicional", "contratista", "presentacion", { dias: 15, desde: "asiento_necesidad", verificado: true }),
  paso("pronunciamiento_supervision", "Pronunciamiento de la supervisión", "supervision", "respuesta", { dias: 5, desde: "expediente", verificado: true }),
  paso("resolucion_entidad", "Resolución de la entidad", "entidad", "respuesta", { dias: 12, desde: "pronunciamiento_supervision", verificado: true }),
];

const CAMBIO_PERSONAL = [
  paso("solicitud", "Presentar la solicitud de cambio", "contratista", "presentacion"),
  // El plazo de 10 días hábiles ya estaba en el catálogo: se conserva, por verificar.
  paso("pronunciamiento_entidad", "Pronunciamiento de la entidad", "entidad", "respuesta", { dias: 10, alVencer: "silencio_positivo" }),
];

const VALORIZACION = [
  paso("presentacion", "Presentar a la supervisión", "contratista", "presentacion"),
  paso("conformidad_supervision", "Conformidad de la supervisión", "supervision", "respuesta"),
  paso("aprobacion_entidad", "Aprobación y pago de la entidad", "entidad", "respuesta"),
];

const INFORME_MENSUAL = [
  paso("presentacion", "Presentar el informe", "contratista", "presentacion"),
  paso("conformidad", "Conformidad", "supervision", "respuesta"),
];

// Art. 190 del Reglamento: el supervisor remite en 5 días, el proyectista opina
// en 10 días si corresponde y la entidad absuelve en 5 días. La falta de
// respuesta no aprueba la consulta: solo permite sustentar ampliación de plazo.
const CONSULTA_INCIDENCIAS = [
  paso("anotacion", "Anotar la consulta en el cuaderno de incidencias", "contratista", "asiento", { verificado: true }),
  paso("opinion_supervision", "Opinión y remisión del supervisor", "supervision", "respuesta", { dias: 5, desde: "anotacion", verificado: true }),
  paso("opinion_proyectista", "Opinión del proyectista (si corresponde)", "entidad", "respuesta", { dias: 10, desde: "opinion_supervision", verificado: true }),
  paso("absolucion_entidad", "Absolución de la entidad", "entidad", "respuesta", { dias: 5, desde: "opinion_proyectista", verificado: true, alVencer: "aviso" }),
];

const MAYORES_METRADOS = [
  paso("anotacion", "Anotar los mayores metrados", "contratista", "asiento"),
  paso("autorizacion_supervision", "Autorización del supervisor", "supervision", "respuesta"),
  paso("aprobacion_pago", "Aprobación de pago de la entidad", "entidad", "respuesta"),
];

const SUSPENSION_PLAZO = [
  paso("anotacion", "Anotar la suspensión", "contratista", "asiento"),
  paso("acuerdo", "Acuerdo de suspensión", "entidad", "respuesta"),
  paso("reinicio", "Reinicio y programa actualizado", "contratista", "presentacion"),
];

const INTENSIFICACION = [
  paso("sustento", "Sustento del área usuaria", "entidad", "otro"),
  paso("acuerdo", "Acuerdo de intensificación", "contratista", "presentacion"),
  paso("resolucion", "Resolución de aprobación", "entidad", "respuesta"),
];

export const PASOS_SEMILLA = {
  ampliacion: AMPLIACION,
  adicional: ADICIONAL,
  cambio_personal: CAMBIO_PERSONAL,
  consulta_incidencias: CONSULTA_INCIDENCIAS,
  mayores_metrados: MAYORES_METRADOS,
  suspension_plazo: SUSPENSION_PLAZO,
  intensificacion: INTENSIFICACION,
  "1.3.2": VALORIZACION,
  "2.3.2": VALORIZACION,
  "1.3.3": INFORME_MENSUAL,
  "2.3.3": INFORME_MENSUAL,
  "1.1.1": PERFECCIONAMIENTO,
  "2.1.1": PERFECCIONAMIENTO,
  "1.2.3": PROGRAMA_EJECUCION,
  "1.5.7": LIQUIDACION,
  "2.6.4": LIQUIDACION,
  "1.5.7.1": CONSTANCIA_PRESTACION,
  "2.6.4.1": CONSTANCIA_PRESTACION,
  "2.3.1.1": ENTREGABLE,
  "2.3.1.2": ENTREGABLE,
  "2.3.1.3": ENTREGABLE,
  "2.4.1": ENTREGABLE,
  "1.5.1": RECEPCION_OBRA,
  "2.6.1": RECEPCION_SERVICIO,
};

// Plantillas que reciben su camino en el primer lote (2026-11-27). Los catálogos ya guardados lo
// reciben una sola vez y solo donde la plantilla todavía no tiene pasos (ver migracion.js).
export const CLAVES_LOTE_CAMINOS_1 = ["1.1.1", "2.1.1", "1.2.3", "1.5.7", "2.6.4", "2.3.1.1", "2.3.1.2", "2.3.1.3", "2.4.1"];

// Copia profunda de los pasos semilla de una plantilla, o [] si no tiene.
export const pasosSemillaDe = (clave) => JSON.parse(JSON.stringify(PASOS_SEMILLA[clave] || []));
