// Migración de datos entre versiones del almacenamiento. Funciones puras: no
// tocan localStorage ni modifican su entrada. El store solo las invoca.

import { MATRIZ_INICIAL } from "./permisos.js";
import { FERIADOS_2026, sumarDias, sumarHabiles } from "./fechas.js";
import {
  catalogoSemilla, recorrerPlantillas, ubicarPlantillas, aplicarCambiosPlantilla,
  plantillaDesdeHitoPersonal, seccionPara, ambitoDe, AMBITOS, PERIODOS_A_MANO, asignarCodigos,
} from "./catalogo.js";
import { pasosSemillaDe, CLAVES_LOTE_CAMINOS_1 } from "./pasosSemilla.js";

const demo = (x, rol, nombre, contratos = []) => ({
  id: `u-${x}`,
  nombre,
  email: `${x}@acrodocs.local`,
  password: `${x}123`,
  rol,
  contratos,
  activo: true,
});

// Un usuario por rol. El prefijo del correo no siempre coincide con la clave del
// rol (tecnico -> asis_tec, administrativo -> asis_adm). El residente nace
// asignado al contrato demo t-001. Es una constante de referencia: quien la use
// debe copiarla (ver `copiarUsuariosDemo`).
export const USUARIOS_DEMO = [
  demo("gerente", "gerente", "Gerente General"),
  demo("socio", "socio", "Socio"),
  demo("jefe", "jefe", "Jefe de Proyectos"),
  demo("residente", "residente", "Residente de Obra", ["t-001"]),
  demo("tecnico", "asis_tec", "Asistente Técnico"),
  demo("administrativo", "asis_adm", "Asistente Administrativo"),
  demo("finanzas", "finanzas", "Contabilidad y Finanzas"),
  demo("legal", "legal", "Asesor Legal"),
  demo("consulta", "consulta", "Consulta"),
];

export const copiarUsuariosDemo = () => USUARIOS_DEMO.map((u) => ({ ...u, contratos: [...u.contratos] }));

// Cada rol recibe su propio arreglo: MATRIZ_INICIAL es una constante mutable.
export const copiarMatrizInicial = () =>
  Object.fromEntries(Object.entries(MATRIZ_INICIAL).map(([rol, permisos]) => [rol, [...permisos]]));

const clonar = (valor) => JSON.parse(JSON.stringify(valor));

// Datos de la empresa propia (§5.3). Fábrica compartida con el store: cada
// llamada devuelve un objeto nuevo, para que nadie mute un valor por defecto.
export const empresaVacia = () => ({ razonSocial: "", ruc: "" });

// §5.3: el contratista que empieza con "Consorcio" pasa a ser un ejecutor
// consorcio (ese texto es su nombre); el resto queda como la empresa propia.
const ejecutorDesde = (contratista) => {
  const texto = String(contratista || "").trim();
  if (/^consorcio\b/i.test(texto)) {
    return { tipo: "consorcio", nombre: texto, ruc: "", representante: "", integrantes: [] };
  }
  return { tipo: "empresa" };
};

// §5.4: plantillasDocs y catalogoHitos se funden en un solo catálogo.
// - plantillasDocs[clave] se aplica sobre la plantilla de la misma clave (código
//   del hito, código de la sección recurrente, "eventual:<clave>" u
//   "opcional:<clave>"). Una clave sin plantilla se descarta.
// - Cada catalogoHitos[i] se inserta al final de la sección `etapaCodigo` del
//   árbol de su tipo (ver `seccionPara`), con sus overrides de plantillasDocs.
// Los ids se generan aquí una sola vez; quien guarda el resultado los conserva.
export const fundirCatalogo = (plantillasDocs, catalogoHitos) => {
  const catalogo = catalogoSemilla();
  const overrides = plantillasDocs && typeof plantillasDocs === "object" ? plantillasDocs : {};
  for (const [clave, cambios] of Object.entries(overrides)) {
    if (!cambios || typeof cambios !== "object" || clave.startsWith("cat_")) continue;
    for (const ubicacion of ubicarPlantillas(catalogo, clave)) aplicarCambiosPlantilla(ubicacion, cambios);
  }
  for (const hito of Array.isArray(catalogoHitos) ? catalogoHitos : []) {
    if (!hito || !String(hito.nombre || "").trim()) continue;
    const plantilla = plantillaDesdeHitoPersonal(hito);
    const cambios = overrides[plantilla.clave];
    if (cambios && typeof cambios === "object") {
      aplicarCambiosPlantilla({ tipo: "hito", plantilla }, { docs: cambios.docs, cumplimiento: cambios.cumplimiento });
    }
    const { seccion } = seccionPara(catalogo[ambitoDe(hito.tipoObjeto)], hito.etapaCodigo, hito.etapaNombre);
    seccion.hitos.push(plantilla);
  }
  return catalogo;
};

// Agrega plantillas nuevas de la semilla sin tocar las que el usuario editó.
// Se usa al leer un v7 guardado, para que las mejoras del catálogo (por ejemplo
// nuevos trámites eventuales) aparezcan en instalaciones existentes.
export const fusionarNovedadesCatalogo = (catalogo) => {
  if (!catalogo || typeof catalogo !== "object") return false;
  const semilla = catalogoSemilla();
  const existentes = new Set();
  recorrerPlantillas(catalogo, (u) => existentes.add(`${u.tipo}|${u.ambito}|${u.plantilla.clave}`));

  // Solo se incorporan los trámites eventuales nuevos. No se reinsertan hitos
  // fijos ni opcionales que el usuario pudo quitar deliberadamente del catálogo.
  const NUEVOS = ["consulta_incidencias", "mayores_metrados", "intensificacion", "suspension_plazo"];
  let cambio = false;
  recorrerPlantillas(semilla, (u) => {
    const clave = u.plantilla.clave;
    if (u.tipo !== "eventual" || !NUEVOS.includes(clave)) return;
    if (!clave || existentes.has(`${u.tipo}|${u.ambito}|${clave}`)) return;
    const copia = JSON.parse(JSON.stringify(u.plantilla));
    if (u.tipo === "hito" || u.tipo === "recurrente") {
      const etapa = (catalogo[u.ambito]?.etapas || []).find((e) => e.codigo === u.etapa?.codigo);
      const seccion = (etapa?.secciones || []).find((s) => s.codigo === u.seccion?.codigo);
      if (!seccion) return;
      if (u.tipo === "recurrente") seccion.plantilla = copia;
      else {
        if (!Array.isArray(seccion.hitos)) seccion.hitos = [];
        seccion.hitos.push(copia);
      }
    } else {
      const lista = u.tipo === "eventual" ? "eventuales" : "opcionales";
      if (!catalogo[lista]?.[u.ambito]) return;
      catalogo[lista][u.ambito].push(copia);
    }
    existentes.add(`${u.tipo}|${u.ambito}|${clave}`);
    cambio = true;
  });
  return cambio;
};

// Actualiza el perfeccionamiento con los requisitos de las bases integradas
// (art. 88 del Reglamento). Solo actúa si la plantilla conserva exactamente la
// lista anterior: si el usuario ya la editó, se respeta su versión.
const PERFECCIONAMIENTO_ANTERIOR = {
  "1.1.1": [
    "Contrato suscrito",
    "Vigencia de poder del representante legal",
    "DNI del representante legal",
    "RUC de la empresa contratista",
    "Presupuesto de obra",
    "Declaración jurada de no impedimento",
    "Relación de maquinarias y equipos",
  ],
  "2.1.1": [
    "Contrato suscrito",
    "DNI del representante legal",
    "Presupuesto del servicio",
    "CV del equipo profesional",
    "Declaración jurada de no impedimento",
  ],
};

export const aplicarPerfeccionamientoBases = (catalogo) => {
  const semilla = catalogoSemilla();
  const buscar = (arbol, clave) => {
    let encontrada = null;
    recorrerPlantillas(arbol, (u) => {
      if (u.tipo === "hito" && u.plantilla.clave === clave) encontrada = u.plantilla;
    });
    return encontrada;
  };
  let cambio = false;
  for (const clave of Object.keys(PERFECCIONAMIENTO_ANTERIOR)) {
    const destino = buscar(catalogo, clave);
    const origen = buscar(semilla, clave);
    const anterior = PERFECCIONAMIENTO_ANTERIOR[clave];
    if (!destino || !origen) continue;
    if (JSON.stringify(destino.docs) === JSON.stringify(anterior)) {
      Object.assign(destino, { ...origen, id: destino.id });
      cambio = true;
    } else if (destino.verificado !== true && JSON.stringify(destino.docs) === JSON.stringify(origen.docs)) {
      destino.verificado = true;
      cambio = true;
    }
  }
  return cambio;
};

// Caminos de la norma, primer lote (2026-11-27). Se aplica una sola vez a un catálogo guardado y deja
// la marca en `lotesCaminos`, así un camino que el usuario quite después no vuelve:
// - las plantillas del lote que todavía no tienen pasos reciben su camino;
// - la ampliación de plazo recibe el camino completo solo si conserva el anterior tal cual;
// - la ampliación y el adicional reciben su documento final si no tenían uno y está en su lista.
export const LOTE_CAMINOS_1 = "caminos-2026-11-27";
const AMPLIACION_ANTERIOR = [
  ["inicio_causal", "Asiento de inicio de la causal"],
  ["fin_causal", "Asiento de fin de la causal"],
  ["solicitud", "Presentar la solicitud de ampliación"],
  ["informe_supervision", "Informe de la supervisión"],
  ["pronunciamiento_entidad", "Pronunciamiento de la entidad"],
];
const DOCUMENTO_FINAL_EVENTUAL = { ampliacion: "Resolución de ampliación", adicional: "Resolución de aprobación" };

export const aplicarCaminosLote1 = (catalogo) => {
  if (!catalogo || typeof catalogo !== "object") return false;
  const aplicados = Array.isArray(catalogo.lotesCaminos) ? catalogo.lotesCaminos : [];
  if (aplicados.includes(LOTE_CAMINOS_1)) return false;
  recorrerPlantillas(catalogo, ({ tipo, plantilla }) => {
    const pasos = Array.isArray(plantilla.pasos) ? plantilla.pasos : [];
    if (tipo === "eventual") {
      const final = DOCUMENTO_FINAL_EVENTUAL[plantilla.clave];
      if (final && !plantilla.cumplimiento && (plantilla.docs || []).includes(final)) plantilla.cumplimiento = final;
      const comoAntes = JSON.stringify(pasos.map((p) => [p.clave, p.nombre])) === JSON.stringify(AMPLIACION_ANTERIOR);
      if (plantilla.clave === "ampliacion" && comoAntes) plantilla.pasos = pasosSemillaDe("ampliacion");
      return;
    }
    if (CLAVES_LOTE_CAMINOS_1.includes(plantilla.clave) && pasos.length === 0) plantilla.pasos = pasosSemillaDe(plantilla.clave);
  });
  catalogo.lotesCaminos = [...aplicados, LOTE_CAMINOS_1];
  return true;
};

// La recepción pasa a ser un solo hito con su camino (2026-11-27). En un catálogo guardado se unen
// los tres hitos de recepción de cada ámbito solo si siguen como venían (nombre y documentos): el
// primero recibe el nombre, los documentos, el documento final y el camino; los otros dos se quitan.
// Si alguno fue editado, ese ámbito se deja como está. Los contratos ya creados no cambian.
export const LOTE_RECEPCION = "recepcion-2026-11-27";
const RECEPCION_ANTERIOR = {
  obra: [
    ["1.5.1", "Solicitud de recepción de obra", ["Solicitud de recepción", "Informe final del residente", "Cargo de presentación"]],
    ["1.5.2", "Informe de supervisión para recepción", ["Informe de supervisión", "Protocolos de pruebas"]],
    ["1.5.3", "Acta de recepción de obra", ["Acta de recepción", "Observaciones levantadas"]],
  ],
  consultoria: [
    ["2.6.1", "Solicitud de recepción del servicio", ["Solicitud de recepción", "Informe final", "Cargo de presentación"]],
    ["2.6.2", "Informe de conformidad del área usuaria", ["Informe de conformidad", "Aprobación del área usuaria"]],
    ["2.6.3", "Acta de recepción del servicio", ["Acta de recepción", "Observaciones levantadas"]],
  ],
};

export const unirRecepcion = (catalogo) => {
  if (!catalogo || typeof catalogo !== "object") return false;
  const aplicados = Array.isArray(catalogo.lotesCaminos) ? catalogo.lotesCaminos : [];
  if (aplicados.includes(LOTE_RECEPCION)) return false;
  const semilla = catalogoSemilla();
  for (const [ambito, anteriores] of Object.entries(RECEPCION_ANTERIOR)) {
    const secciones = (catalogo[ambito]?.etapas || []).flatMap((e) => e.secciones || []).filter((s) => !s.recurrente);
    const ubicar = (clave) => {
      for (const seccion of secciones) {
        const hito = (seccion.hitos || []).find((h) => h.clave === clave);
        if (hito) return { seccion, hito };
      }
      return null;
    };
    const encontrados = anteriores.map(([clave]) => ubicar(clave));
    const comoAntes = encontrados.every((u, i) => u
      && u.hito.nombre === anteriores[i][1]
      && JSON.stringify(u.hito.docs) === JSON.stringify(anteriores[i][2])
      && !(u.hito.pasos || []).length);
    if (!comoAntes) continue;
    let nuevo = null;
    recorrerPlantillas(semilla, (u) => { if (u.tipo === "hito" && u.ambito === ambito && u.plantilla.clave === anteriores[0][0]) nuevo = u.plantilla; });
    if (!nuevo) continue;
    const [primero, ...resto] = encontrados;
    Object.assign(primero.hito, {
      nombre: nuevo.nombre, docs: [...nuevo.docs], cumplimiento: nuevo.cumplimiento, pasos: pasosSemillaDe(nuevo.clave),
    });
    for (const { seccion, hito } of resto) seccion.hitos = seccion.hitos.filter((h) => h !== hito);
  }
  catalogo.lotesCaminos = [...aplicados, LOTE_RECEPCION];
  return true;
};

// La liquidación se cumple con la «Resolución de liquidación» (2026-11-28). En un catálogo guardado,
// una sola vez y solo donde siga como venía: el documento «Aprobación de la liquidación» pasa a ser
// «Resolución de liquidación», que queda como documento final si no había uno, y el último paso del
// camino del primer lote toma su nombre nuevo.
export const LOTE_LIQUIDACION = "liquidacion-2026-11-28";
const DOC_LIQUIDACION_ANTERIOR = "Aprobación de la liquidación";
const DOC_LIQUIDACION = "Resolución de liquidación";
const PASO_LIQUIDACION = { clave: "pronunciamiento_entidad", anterior: "La entidad se pronuncia", nuevo: "La entidad emite la resolución de liquidación" };

export const ajustarLiquidacion = (catalogo) => {
  if (!catalogo || typeof catalogo !== "object") return false;
  const aplicados = Array.isArray(catalogo.lotesCaminos) ? catalogo.lotesCaminos : [];
  if (aplicados.includes(LOTE_LIQUIDACION)) return false;
  recorrerPlantillas(catalogo, ({ tipo, plantilla }) => {
    if (tipo !== "hito" || !["1.5.7", "2.6.4"].includes(plantilla.clave)) return;
    const docs = Array.isArray(plantilla.docs) ? plantilla.docs : [];
    if (docs.includes(DOC_LIQUIDACION_ANTERIOR) && !docs.includes(DOC_LIQUIDACION)) {
      plantilla.docs = docs.map((d) => (d === DOC_LIQUIDACION_ANTERIOR ? DOC_LIQUIDACION : d));
    }
    if (!plantilla.cumplimiento && plantilla.docs.includes(DOC_LIQUIDACION)) plantilla.cumplimiento = DOC_LIQUIDACION;
    for (const paso of plantilla.pasos || []) {
      if (paso.clave === PASO_LIQUIDACION.clave && paso.nombre === PASO_LIQUIDACION.anterior) paso.nombre = PASO_LIQUIDACION.nuevo;
    }
  });
  catalogo.lotesCaminos = [...aplicados, LOTE_LIQUIDACION];
  return true;
};

// Los entregables de consultoría se cumplen con la «Conformidad del entregable» (2026-11-28, dato
// de Edson). En un catálogo guardado, una sola vez: si el entregable no tiene documento final y su
// lista sigue como venía, se le agrega la conformidad y queda como documento final (si ya la tenía
// en la lista, solo se marca); el último paso del camino toma su nombre nuevo si conserva el anterior.
export const LOTE_ENTREGABLES = "entregables-2026-11-28";
const DOC_CONFORMIDAD = "Conformidad del entregable";
const ENTREGABLES_ANTERIOR = {
  "2.3.1.1": ["Informe de diagnóstico", "Aprobación del supervisor"],
  "2.3.1.2": ["Estudios básicos", "Memoria de cálculo"],
  "2.3.1.3": ["Diseño preliminar", "Planos preliminares"],
  "2.4.1": ["Expediente técnico final", "Memoria descriptiva y de cálculo", "Planos definitivos", "Presupuesto y análisis de precios", "Especificaciones técnicas"],
};
const PASO_ENTREGABLE = { clave: "revision_entidad", anterior: "La entidad revisa el entregable", nuevo: "La entidad revisa y da la conformidad" };

export const entregablesConConformidad = (catalogo) => {
  if (!catalogo || typeof catalogo !== "object") return false;
  const aplicados = Array.isArray(catalogo.lotesCaminos) ? catalogo.lotesCaminos : [];
  if (aplicados.includes(LOTE_ENTREGABLES)) return false;
  recorrerPlantillas(catalogo, ({ tipo, ambito, plantilla }) => {
    const anterior = ENTREGABLES_ANTERIOR[plantilla.clave];
    if (tipo !== "hito" || ambito !== "consultoria" || !anterior) return;
    const docs = Array.isArray(plantilla.docs) ? plantilla.docs : [];
    if (!plantilla.cumplimiento) {
      if (docs.includes(DOC_CONFORMIDAD)) plantilla.cumplimiento = DOC_CONFORMIDAD;
      else if (JSON.stringify(docs) === JSON.stringify(anterior)) {
        plantilla.docs = [...docs, DOC_CONFORMIDAD];
        plantilla.cumplimiento = DOC_CONFORMIDAD;
      }
    }
    for (const paso of plantilla.pasos || []) {
      if (paso.clave === PASO_ENTREGABLE.clave && paso.nombre === PASO_ENTREGABLE.anterior) paso.nombre = PASO_ENTREGABLE.nuevo;
    }
  });
  catalogo.lotesCaminos = [...aplicados, LOTE_ENTREGABLES];
  return true;
};

// Hito nuevo «Constancia de prestación» después de la liquidación (2026-11-28, dato de Edson). En un
// catálogo guardado se inserta una sola vez en la sección de la liquidación, justo después de ella (o
// antes del archivo, o al final). Su código es el de la liquidación más «.1», para que en los contratos,
// que se ordenan por código, quede entre la liquidación y el archivo aunque la sección se haya
// renumerado. Si el usuario lo quita después, no vuelve. Los contratos ya creados no cambian.
export const LOTE_CONSTANCIA = "constancia-2026-11-28";
const CONSTANCIA = {
  obra: { clave: "1.5.7.1", seccion: "1.5", liquidacion: "1.5.7", archivo: "1.5.8" },
  consultoria: { clave: "2.6.4.1", seccion: "2.6", liquidacion: "2.6.4", archivo: "2.6.5" },
};

export const agregarConstancia = (catalogo) => {
  if (!catalogo || typeof catalogo !== "object") return false;
  const aplicados = Array.isArray(catalogo.lotesCaminos) ? catalogo.lotesCaminos : [];
  if (aplicados.includes(LOTE_CONSTANCIA)) return false;
  const semilla = catalogoSemilla();
  for (const [ambito, ref] of Object.entries(CONSTANCIA)) {
    let existe = false;
    recorrerPlantillas(catalogo, (u) => { if (u.tipo === "hito" && u.ambito === ambito && u.plantilla.clave === ref.clave) existe = true; });
    if (existe) continue;
    let nuevo = null;
    recorrerPlantillas(semilla, (u) => { if (u.tipo === "hito" && u.ambito === ambito && u.plantilla.clave === ref.clave) nuevo = u.plantilla; });
    const secciones = (catalogo[ambito]?.etapas || []).flatMap((e) => e.secciones || []).filter((s) => !s.recurrente);
    const seccion = secciones.find((s) => (s.hitos || []).some((h) => h.clave === ref.liquidacion))
      || secciones.find((s) => s.codigo === ref.seccion);
    if (!nuevo || !seccion) continue;
    const hitos = seccion.hitos || [];
    const liquidacion = hitos.findIndex((h) => h.clave === ref.liquidacion);
    const archivo = hitos.findIndex((h) => h.clave === ref.archivo);
    const indice = liquidacion !== -1 ? liquidacion + 1 : (archivo !== -1 ? archivo : hitos.length);
    const anterior = hitos[indice - 1];
    const codigo = anterior?.codigo ? `${anterior.codigo}.1` : "";
    const copia = { ...nuevo };
    if (codigo && !hitos.some((h) => h.codigo === codigo)) copia.codigo = codigo;
    else delete copia.codigo;
    seccion.hitos = [...hitos.slice(0, indice), copia, ...hitos.slice(indice)];
  }
  asignarCodigos(catalogo);
  catalogo.lotesCaminos = [...aplicados, LOTE_CONSTANCIA];
  return true;
};

// La nota por defecto de los hitos eventuales decía "Trámite eventual"; "trámite" ya es
// otra cosa en la app. Se cambia solo si sigue siendo el texto original, tanto en el
// catálogo como en los hitos ya creados en los contratos.
const NOTA_EVENTUAL_ANTERIOR = "Trámite eventual agregado al expediente. No se crea automáticamente.";
const NOTA_EVENTUAL = "Hito eventual agregado al expediente. No se crea automáticamente.";

export const renombrarNotaEventuales = (data) => {
  let cambio = false;
  const cambiar = (objeto) => {
    if (objeto?.nota === NOTA_EVENTUAL_ANTERIOR) {
      objeto.nota = NOTA_EVENTUAL;
      cambio = true;
    }
  };
  for (const ambito of AMBITOS) (data?.catalogo?.eventuales?.[ambito] || []).forEach(cambiar);
  (data?.items || []).forEach(cambiar);
  return cambio;
};

// Las valorizaciones y los informes mensuales se agregan de a uno, conforme avanza la
// obra o la consultoría (ver PERIODOS_A_MANO). Un catálogo guardado antes de ese cambio
// los generaba todos de golpe al crear el contrato: se marca para que genere solo el
// primero. No toca los contratos ya creados.
export const aplicarPrimerPeriodoManual = (catalogo) => {
  let cambio = false;
  for (const ambito of ["obra", "consultoria"]) {
    for (const etapa of catalogo?.[ambito]?.etapas || []) {
      for (const seccion of etapa.secciones || []) {
        const aMano = Object.hasOwn(PERIODOS_A_MANO, seccion.codigo);
        if (aMano && seccion.recurrente === "mensual" && seccion.soloPrimerPeriodo !== true) {
          seccion.soloPrimerPeriodo = true;
          cambio = true;
        }
      }
    }
  }
  return cambio;
};

// Lleva el nuevo contenido de perfeccionamiento a los hitos ya generados en los
// contratos existentes, sin tocar sus archivos, estados ni fechas de seguimiento.
// Solo actualiza los hitos que todavía conservan la lista anterior.
export const actualizarPerfeccionamientoItems = (data) => {
  if (!data || !Array.isArray(data.items)) return false;
  const semilla = catalogoSemilla();
  const buscar = (clave) => {
    let encontrada = null;
    recorrerPlantillas(semilla, (u) => {
      if (u.tipo === "hito" && u.plantilla.clave === clave) encontrada = u.plantilla;
    });
    return encontrada;
  };
  const feriados = Array.isArray(data.feriados) && data.feriados.length ? data.feriados : FERIADOS_2026;
  let cambio = false;
  for (const item of data.items) {
    const anterior = PERFECCIONAMIENTO_ANTERIOR[item.codigo];
    if (!anterior || JSON.stringify(item.docsRequeridos) !== JSON.stringify(anterior)) continue;
    const plantilla = buscar(item.codigo);
    if (!plantilla) continue;
    item.docsRequeridos = [...plantilla.docs];
    item.docCumplimiento = plantilla.cumplimiento || item.docCumplimiento;
    item.plazoDias = plantilla.plazoDias;
    item.plazoBase = plantilla.plazoBase;
    item.plazoHabiles = plantilla.plazoHabiles !== false;
    item.norma = plantilla.norma || item.norma;
    item.nota = plantilla.nota || item.nota;
    const contrato = (data.tramites || []).find((t) => t.id === item.tramite_id);
    if (contrato && item.plazoDias) {
      const base = item.plazoBase === "suscripcion"
        ? (contrato.fecha_suscripcion || contrato.created_at || contrato.fecha_inicio)
        : (contrato.fecha_inicio || contrato.created_at);
      if (base) {
        item.fecha_limite = item.plazoHabiles
          ? sumarHabiles(base, item.plazoDias, feriados)
          : sumarDias(base, item.plazoDias);
      }
    }
    cambio = true;
  }
  return cambio;
};

// v6 -> v7. Conserva todos los contratos, hitos y documentos. La sesión se
// reinicia: las sesiones antiguas no tienen `usuarioId` y hay que volver a
// entrar con un usuario de la lista nueva. Un `catalogo` que ya venga en la
// entrada (la instalación nueva lo arma antes de generar los hitos demo) se
// conserva; si no, se funde desde plantillasDocs y catalogoHitos.
export const migrarV6aV7 = (v6) => {
  const origen = clonar(v6 || {});
  const tramites = Array.isArray(origen.tramites) ? origen.tramites : [];
  const items = Array.isArray(origen.items) ? origen.items : [];
  const { plantillasDocs, catalogoHitos, catalogo, ...resto } = origen;

  return {
    ...resto,
    catalogo: catalogo && typeof catalogo === "object" ? catalogo : fundirCatalogo(plantillasDocs, catalogoHitos),
    version: 7,
    session: null,
    feriados: Array.isArray(origen.feriados) && origen.feriados.length ? origen.feriados : [...FERIADOS_2026],
    tramites: tramites.map((t) => ({ ...t, ejecutor: t.ejecutor || ejecutorDesde(t.contratista) })),
    items: items.map((i) => ({ ...i, pasos: Array.isArray(i.pasos) ? i.pasos : [] })),
    usuarios: copiarUsuariosDemo(),
    permisosRoles: copiarMatrizInicial(),
    historial: [],
    empresa: empresaVacia(),
    movimientos: [],
    cargos: [],
  };
};
