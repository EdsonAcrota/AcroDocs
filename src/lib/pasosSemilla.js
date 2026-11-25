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

const AMPLIACION = [
  paso("inicio_causal", "Asiento de inicio de la causal", "contratista", "asiento"),
  paso("fin_causal", "Asiento de fin de la causal", "contratista", "asiento"),
  // 10 días hábiles desde el fin de la causal: dato del usuario.
  paso("solicitud", "Presentar la solicitud de ampliación", "contratista", "presentacion", { dias: 10, desde: "fin_causal", verificado: true }),
  paso("informe_supervision", "Informe de la supervisión", "supervision", "respuesta", { desde: "solicitud" }),
  paso("pronunciamiento_entidad", "Pronunciamiento de la entidad", "entidad", "respuesta", { desde: "informe_supervision", alVencer: "silencio_positivo" }),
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
};

// Workflow documental común, derivado de Laserfiche: inicio → solicitud →
// conformidad → pronunciamiento → notificación → archivo. Las observaciones y su
// levantamiento no son pasos: son movimientos sobre el paso que observó, con
// `plazoLevantamiento` y retorno automático a ese paso (§5.9).
export const generarPasosWorkflow = (opciones = {}) => {
  const diasOpinion = (opciones.diasOpinion ?? opciones.diasRevision) || 0;
  const diasResolucion = (opciones.diasResolucion ?? opciones.diasPronunciamiento) || 0;
  const plazoDias = opciones.plazoDias || 0;
  const habiles = opciones.plazoHabiles !== false;
  const verificado = Boolean(opciones.verificado);
  return [
    paso("inicio", "Asiento de inicio (hito o causal)", "contratista", "asiento"),
    paso("solicitud", "Presentar solicitud y documento requerido", "contratista", "presentacion", {
      dias: plazoDias,
      habiles,
      desde: "inicio",
      verificado,
    }),
    paso("opinion_supervisor", "Opinión del supervisor de obra", "supervision", "respuesta", {
      dias: diasOpinion,
      desde: "solicitud",
    }),
    paso("opinion_infraestructura", "Opinión de Infraestructura", "entidad", "respuesta", {
      area: "opinion_infraestructura",
      dias: diasOpinion,
      desde: "opinion_supervisor",
    }),
    paso("opinion_planta", "Opinión de Supervisión de Planta", "entidad", "respuesta", {
      area: "supervision_planta",
      dias: diasOpinion,
      desde: "opinion_infraestructura",
    }),
    paso("opinion_legal", "Opinión de Asesoría Legal", "entidad", "respuesta", {
      area: "asesoria_legal",
      dias: diasOpinion,
      desde: "opinion_planta",
    }),
    paso("resolucion", "Emisión de resolución de la entidad", "entidad", "respuesta", {
      area: "gerencia_municipal",
      dias: diasResolucion,
      desde: "opinion_legal",
      alVencer: "silencio_positivo",
    }),
    paso("notificacion", "Notificación al contratista", "entidad", "otro", {
      area: "gerencia_municipal",
      desde: "resolucion",
    }),
    paso("archivar", "Archivar y dar por cumplido el hito", "supervision", "otro", {
      desde: "notificacion",
    }),
  ];
};

// Copia profunda de los pasos semilla de una plantilla, o [] si no tiene.
export const pasosSemillaDe = (clave) => JSON.parse(JSON.stringify(PASOS_SEMILLA[clave] || []));
