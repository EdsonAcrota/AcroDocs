// Capa de datos del demo. Persiste en localStorage para que la app funcione
// sin Supabase. Los archivos adjuntos se guardan en IndexedDB (src/lib/archivos.js).
// En producción esta capa se reemplaza por Supabase/PostgreSQL conservando los
// mismos campos y la misma estructura jerárquica del expediente.

import {
  crearTareas,
  crearTareaEventual as crearTareaEventualCatalogo,
  listarEventuales as listarEventualesCatalogo,
  listarHitosOpcionales as listarHitosOpcionalesCatalogo,
  catalogoSemilla,
  completarPlantilla,
  recorrerPlantillas,
  ubicarPlantillas,
  ubicarPorId,
  aplicarCambiosPlantilla,
  claveUnica,
  limpiarDocs,
  plantillaDesdeHitoPersonal,
  seccionPara,
  asignarCodigos,
  ambitoDe,
  tipoDeAmbito,
  AMBITOS,
  ROTULO_AREA_ENTIDAD,
} from "./catalogo.js";
import { eliminarArchivo } from "./archivos.js";
import { faltantes } from "./requisitos.js";
import { MODO_NUBE } from "./supabase.js";
import * as nube from "./nube.js";
import { calcularFlujo, instanciarPasos } from "./flujo.js";
import { cargosVisibles, TIPOS_DOCUMENTO } from "./cargos.js";
import { hoy, sumarDias, sumarHabiles, diasEntre, FERIADOS_2026 } from "./fechas.js";
import { tienePermiso, veContrato, PERMISOS, ROLES } from "./permisos.js";
import {
  migrarV6aV7, fundirCatalogo, fusionarNovedadesCatalogo, aplicarPerfeccionamientoBases,
  aplicarPrimerPeriodoManual, renombrarNotaEventuales,
  actualizarPerfeccionamientoItems, copiarUsuariosDemo, copiarMatrizInicial, empresaVacia,
} from "./migracion.js";

const KEY = "acrodocs_demo_v7";
// Claves de versiones anteriores que se migran al leer. Hoy solo v6; la lógica
// de transformación vive en migracion.js.
const KEYS_ANTERIORES = ["acrodocs_demo_v6"];
// Copia del texto crudo de v6, guardada antes de borrar la clave vieja
// (§5.8: respaldo previo a la migración). Configuración la ofrece para descargar.
const RESPALDO_V6 = "acrodocs_respaldo_v6";

// Estados normalizados del flujo interno (Buenas prácticas §3.3) y prioridades
// de bandeja. Se usan en los trámites y en sus movimientos.
export const ESTADOS_TRAMITE = [
  "Borrador", "Visado", "Por despacho", "Enviado", "Recibido", "En atención", "Atendido", "Archivado",
];
export const PRIORIDADES_TRAMITE = ["Normal", "Urgente", "Muy urgente"];

const uid = () =>
  (typeof crypto !== "undefined" && crypto.randomUUID)
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;

const normalizar = (texto) =>
  String(texto || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "");

const ordenarTareas = (tareas) =>
  [...tareas].sort((a, b) => String(a.codigo || "").localeCompare(String(b.codigo || ""), "es", { numeric: true }));

const marcar = (tareas, completados = [], revision = [], observados = []) => {
  for (const t of tareas) {
    if (completados.includes(t.codigo)) t.estado = "Completado";
    if (revision.includes(t.codigo)) t.estado = "En revisión";
    if (observados.includes(t.codigo)) t.estado = "Observado";
  }
  return tareas;
};

// La instalación nueva se arma con la forma v6 y se pasa por la misma
// migración que usan los datos existentes, para que ambas rutas den el mismo v7.
const seed = () => {
  const data = {
    version: 6,
    session: null,
    feriados: FERIADOS_2026,
    // El catálogo se copia de la semilla una sola vez: sus ids quedan fijos.
    catalogo: catalogoSemilla(),
    configFianzas: {},
    tramites: [
      {
        id: "t-001",
        codigo: "DEMO-OC-2026-001",
        denominacion: "Mejoramiento de la I.E. N° 579 – Quelcaya",
        entidad: "Municipalidad Distrital de San Jerónimo",
        contratista: "Consorcio Educativo Quelcaya",
        tipo_objeto: "Obra",
        area: "Infraestructura",
        monto: 1850000,
        fecha_inicio: "2026-06-01",
        fecha_fin: "2026-12-15",
        fecha_suscripcion: "2026-05-25",
        estado: "En ejecución",
        created_at: "2026-05-20",
      },
      {
        id: "t-002",
        codigo: "DEMO-CA-2026-002",
        denominacion: "Consultoría de obra para expediente técnico del mejoramiento vial",
        entidad: "Municipalidad Distrital de San Jerónimo",
        contratista: "Ingeniería y Proyectos del Sur S.A.C.",
        tipo_objeto: "Consultoría de obra",
        area: "Infraestructura",
        monto: 185000,
        fecha_inicio: "2026-08-03",
        fecha_fin: "2026-11-30",
        fecha_suscripcion: "2026-07-28",
        estado: "En ejecución",
        created_at: "2026-07-15",
      },
    ],
    items: [],
    ampliaciones: [],
  };

  const obra = marcar(
    crearTareas(data.tramites[0], data.catalogo, data.feriados),
    [
      "1.1.1", "1.1.2", "1.1.4", "1.1.5",
      "1.2.1", "1.2.2", "1.2.3", "1.2.5", "1.2.6", "1.2.7", "1.2.8", "1.2.9",
      "1.2.10.1", "1.2.11.1",
      "1.3.2.1", "1.3.2.2", "1.3.2.3", "1.3.2.4", "1.3.2.5",
      "1.3.3.1", "1.3.3.2", "1.3.3.3", "1.3.3.4", "1.3.3.5",
    ],
    ["1.3.2.6", "1.3.3.6"],
    []
  );
  const sinAdelanto = obra.find((t) => t.codigo === "1.1.3");
  if (sinAdelanto) sinAdelanto.estado = "No aplica";

  const consultoria = marcar(
    crearTareas(data.tramites[1], data.catalogo, data.feriados),
    [
      "2.1.1", "2.1.2", "2.1.3", "2.1.4", "2.1.5", "2.1.6", "2.1.7",
      "2.2.1", "2.2.2", "2.2.3", "2.2.4", "2.2.5", "2.2.6",
      "2.2.8.1", "2.2.8.2", "2.2.8.3",
      "2.3.1.1", "2.3.1.2",
      "2.3.2.1", "2.3.2.2", "2.3.2.3",
      "2.3.3.1", "2.3.3.2", "2.3.3.3",
    ],
    ["2.2.8.4", "2.3.1.3", "2.3.2.4", "2.3.3.4"],
    []
  );

  // Trámite eventual de ejemplo: cambio de personal clave en la obra.
  const cambio = crearTareaEventualCatalogo(
    data.tramites[0],
    "cambio_personal",
    obra,
    data.catalogo,
    data.feriados
  );
  if (cambio) {
    cambio.estado = "En revisión";
    cambio.responsable = "Residente de obra";
    cambio.observacion = "Propuesta de reemplazo del residente por motivos de salud. Sustento y CV del propuesto adjuntos al expediente.";
    obra.push(cambio);
  }

  data.configFianzas[data.tramites[0].id] = { periodo: "anual", tipos: ["fiel_cumplimiento"] };
  data.configFianzas[data.tramites[1].id] = { periodo: "anual", tipos: ["fiel_cumplimiento"] };
  data.items = ordenarTareas([...obra, ...consultoria]);
  return migrarV6aV7(data);
};

let memoria = null;
// En modo nube, copia (texto JSON) de lo que el usuario puede ver. Es la "caché en
// memoria": `read()` la devuelve y `write()` la reemplaza y envía los cambios a Supabase.
let estadoNube = null;

// Estado vacío para antes de ingresar en modo nube: no toca el almacenamiento local.
const datosSinSesion = () => ({
  version: 7, session: null, usuarios: [], permisosRoles: {}, tramites: [], items: [], movimientos: [],
  procedimientos: [], cargos: [], historial: [], configFianzas: {}, feriados: [], empresa: empresaVacia(),
});

// Completa y actualiza un estado v7 (listas que faltan, catálogo, novedades). Devuelve
// true si cambió algo que conviene guardar. Lo usan la lectura local y la carga de la nube.
const normalizarDatos = (data) => {
  if (!Array.isArray(data.feriados)) data.feriados = [...FERIADOS_2026];
  if (!data.configFianzas || typeof data.configFianzas !== "object") data.configFianzas = {};
  if (!Array.isArray(data.usuarios)) data.usuarios = copiarUsuariosDemo();
  if (!data.permisosRoles || typeof data.permisosRoles !== "object") data.permisosRoles = copiarMatrizInicial();
  if (!Array.isArray(data.historial)) data.historial = [];
  if (!data.empresa || typeof data.empresa !== "object") data.empresa = empresaVacia();
  if (!Array.isArray(data.movimientos)) data.movimientos = [];
  if (!Array.isArray(data.cargos)) data.cargos = [];
  if (!Array.isArray(data.procedimientos)) data.procedimientos = [];
  // Un v7 guardado antes del catálogo almacenado: se funde una vez y se
  // guarda enseguida, para que los ids del catálogo no cambien entre lecturas.
  let guardar = false;
  if (!data.catalogo || typeof data.catalogo !== "object") {
    data.catalogo = fundirCatalogo(data.plantillasDocs, data.catalogoHitos);
    delete data.plantillasDocs;
    delete data.catalogoHitos;
    guardar = true;
  }
  // Un catálogo guardado antes de que los hitos llevaran `codigo`: se les
  // da el código que ya tenían por regla, una sola vez.
  if (asignarCodigos(data.catalogo)) guardar = true;
  if (fusionarNovedadesCatalogo(data.catalogo)) guardar = true;
  if (aplicarPerfeccionamientoBases(data.catalogo)) guardar = true;
  if (aplicarPrimerPeriodoManual(data.catalogo)) guardar = true;
  if (actualizarPerfeccionamientoItems(data)) guardar = true;
  if (renombrarNotaEventuales(data)) guardar = true;
  return guardar;
};

const read = () => {
  if (estadoNube !== null) return JSON.parse(estadoNube);
  if (MODO_NUBE) return datosSinSesion();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const data = JSON.parse(raw);
      if (Number(data.version) >= 7) {
        if (normalizarDatos(data)) {
          try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* ignore */ }
        }
        return data;
      }
    }
    for (const key of KEYS_ANTERIORES) {
      const anterior = localStorage.getItem(key);
      if (anterior) {
        const data = migrarV6aV7(JSON.parse(anterior));
        // Si el respaldo no cabe, la migración sigue: no se bloquea el arranque.
        try { localStorage.setItem(RESPALDO_V6, anterior); } catch { /* sin espacio */ }
        localStorage.setItem(KEY, JSON.stringify(data));
        localStorage.removeItem(key);
        return data;
      }
    }
  } catch { /* almacenamiento no disponible */ }
  if (memoria) return memoria;
  const data = seed();
  memoria = data;
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* ignore */ }
  return data;
};

const write = (data) => {
  if (estadoNube !== null) {
    estadoNube = JSON.stringify(data);
    nube.guardar(data);
    return data;
  }
  memoria = data;
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* ignore */ }
  return data;
};

// ---------- Modo nube ----------
// Deja los datos cargados desde Supabase como estado de la app. El gerente guarda de
// inmediato lo que falte (catálogo inicial, novedades del catálogo); los demás usuarios
// lo usan en memoria sin escribirlo, porque la base no se lo permitiría.
const activarNube = (raw) => {
  normalizarDatos(raw);
  estadoNube = JSON.stringify(raw);
  if (usuarioActual(raw)?.rol === "gerente") nube.guardar(raw);
  else nube.adoptar(raw, ["config"]);
};

export const iniciarNube = (raw) => {
  activarNube(raw);
  return getSession();
};

// Vuelve a leer del servidor. Devuelve true si los datos cambiaron (la pantalla debe redibujarse).
export const recargarNube = async () => {
  const raw = await nube.cargar();
  if (!raw) return false;
  const actual = estadoNube === null ? null : JSON.parse(estadoNube);
  const copia = JSON.parse(JSON.stringify(raw));
  normalizarDatos(copia);
  if (actual && nube.mismoContenido(actual, copia)) return false;
  activarNube(raw);
  return true;
};

export const hayNube = () => estadoNube !== null;

// Tras ingresar (o restaurar la sesión guardada): carga los datos y devuelve la ficha de sesión.
export const entrarNube = async () => iniciarNube(await nube.cargar());

// Cierra la sesión de Supabase cuando la carga falló y todavía no hay datos en memoria.
export const abandonarNube = () => nube.cerrarSesion();

// ---------- Configuración ----------
export const getFeriados = () => [...(read().feriados || [])].sort();

export const agregarFeriado = (fecha) => {
  if (!fecha) return getFeriados();
  const data = read();
  data.feriados = [...new Set([...(data.feriados || []), fecha])].sort();
  write(data);
  return getFeriados();
};

export const eliminarFeriado = (fecha) => {
  const data = read();
  data.feriados = (data.feriados || []).filter((f) => f !== fecha);
  write(data);
  return getFeriados();
};

// ---------- Sesión y permisos ----------
// En los datos solo se guarda `session: { usuarioId }`. La ficha completa se
// resuelve contra `data.usuarios` en cada lectura, así un cambio de rol,
// asignaciones o estado activo se refleja de inmediato en la sesión abierta.
const usuarioActual = (data) => {
  const id = data.session?.usuarioId;
  if (!id) return null;
  const usuario = (data.usuarios || []).find((u) => u.id === id);
  return usuario && usuario.activo ? usuario : null;
};

const fichaDeSesion = (usuario) => ({
  usuarioId: usuario.id,
  nombre: usuario.nombre,
  email: usuario.email,
  rol: usuario.rol,
  contratos: [...(usuario.contratos || [])],
  cambiarClave: Boolean(usuario.cambiarClave),
});

const puedeEn = (data, permiso, tramiteId) =>
  tienePermiso(data.permisosRoles, usuarioActual(data), permiso, tramiteId);

const exigirEn = (data, permiso, tramiteId) => {
  if (!puedeEn(data, permiso, tramiteId)) throw new Error("No tienes permiso para esta acción.");
};

export const getSession = () => {
  const usuario = usuarioActual(read());
  return usuario ? fichaDeSesion(usuario) : null;
};

// ¿La sesión actual tiene el permiso? Con `tramiteId`, además debe ver ese contrato.
export const puede = (permiso, tramiteId) => puedeEn(read(), permiso, tramiteId);

// Igual que `puede`, pero lanza un error en vez de devolver false.
export const exigir = (permiso, tramiteId) => exigirEn(read(), permiso, tramiteId);

export const loginDemo = (email, password) => {
  const data = read();
  const correo = (email || "").trim().toLowerCase();
  const usuario = (data.usuarios || []).find((u) => String(u.email || "").toLowerCase() === correo);
  // Una cuenta sin contraseña guardada nunca entra, ni siquiera con un campo vacío.
  if (!usuario || String(usuario.password ?? "").trim() === "" || usuario.password !== password) {
    return { error: "Credenciales incorrectas. Revisa los usuarios de demostración." };
  }
  if (!usuario.activo) {
    return { error: "Este usuario está desactivado. Consulta con el gerente general." };
  }
  data.session = { usuarioId: usuario.id };
  write(data);
  return { session: fichaDeSesion(usuario) };
};

export const logout = () => {
  if (MODO_NUBE) {
    estadoNube = null;
    nube.cerrarSesion();
    return;
  }
  const data = read();
  data.session = null;
  write(data);
};

// ---------- Historial (auditoría) ----------
// Anota sobre `data` sin escribir: las funciones destructivas lo usan para que
// el cambio y su registro se guarden en una sola escritura.
const anotarHistorial = (data, { accion, objeto, objetoId, tramiteId, detalle }) => {
  const usuario = usuarioActual(data);
  const entrada = {
    id: uid(),
    fecha: new Date().toISOString(),
    usuario: usuario?.nombre || "Sistema",
    usuarioId: usuario?.id || null,
    accion,
    objeto,
    objetoId,
    detalle: detalle || "",
  };
  if (tramiteId !== undefined && tramiteId !== null) entrada.tramiteId = tramiteId;
  if (!Array.isArray(data.historial)) data.historial = [];
  data.historial.push(entrada);
  return entrada;
};

export const registrarHistorial = (entrada) => {
  const data = read();
  const registro = anotarHistorial(data, entrada);
  write(data);
  return registro;
};

// Del más reciente al más antiguo. `objeto` acepta un texto o una lista de textos.
// Solo muestra entradas de contratos que el usuario ve; sin sesión no hay nada.
export const listarHistorial = ({ tramiteId, objeto } = {}) => {
  const data = read();
  const usuario = usuarioActual(data);
  if (!usuario) return [];
  const objetos = objeto === undefined || objeto === null ? null : [].concat(objeto);
  return [...(data.historial || [])]
    .reverse()
    .filter((h) => tramiteId === undefined || tramiteId === null || h.tramiteId === tramiteId)
    .filter((h) => !objetos || objetos.includes(h.objeto))
    .filter((h) => h.tramiteId === undefined || h.tramiteId === null || veContrato(data.permisosRoles, usuario, h.tramiteId));
};

// ---------- Usuarios y matriz de permisos ----------
// Todo requiere `usuarios`. Cada cambio y su registro en el historial se guardan
// en una sola escritura (objeto "usuarios" para cuentas, "permisos" para la matriz).
const MSG_GERENTE_INTOCABLE = "La cuenta del gerente general no se puede modificar.";
const MSG_ULTIMO_GERENTE = "Debe haber al menos un gerente general activo.";
const MSG_SOLO_GERENTE_ASIGNA = "Solo un gerente general puede asignar el rol de gerente general.";

const CORREO_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const textoVacio = (texto) => String(texto ?? "").trim() === "";
const correoNormal = (texto) => String(texto ?? "").trim().toLowerCase();
const nombreDeRol = (clave) => ROLES.find((r) => r.clave === clave)?.nombre || clave;
const rolExiste = (clave) => ROLES.some((r) => r.clave === clave);

// La contraseña demo nunca sale de la capa de datos hacia la interfaz.
const usuarioPublico = (usuario) => {
  const { password: _omitida, ...resto } = usuario;
  return { ...resto, contratos: [...(resto.contratos || [])] };
};

// Solo ids de contratos que existen, sin repetir.
const contratosExistentes = (data, contratos) => {
  const ids = new Set(data.tramites.map((t) => t.id));
  return [...new Set((Array.isArray(contratos) ? contratos : []).filter((id) => ids.has(id)))];
};

const gerentesActivosSalvo = (data, id) =>
  data.usuarios.filter((u) => u.rol === "gerente" && u.activo && u.id !== id).length;

const mismosElementos = (a, b) => a.length === b.length && a.every((x) => b.includes(x));

export const listarUsuarios = () => {
  const data = read();
  exigirEn(data, "usuarios");
  return data.usuarios.map(usuarioPublico);
};

// Todos los contratos, para asignarlos a un usuario. No se filtra por visibilidad:
// quien administra usuarios debe poder asignar cualquiera, aunque él no los vea.
export const listarContratosAsignables = () => {
  const data = read();
  exigirEn(data, "usuarios");
  return data.tramites.map((t) => ({ id: t.id, codigo: t.codigo, denominacion: t.denominacion }));
};

export const crearUsuario = (datos = {}) => {
  const data = read();
  exigirEn(data, "usuarios");
  const nombre = String(datos.nombre ?? "").trim();
  const email = correoNormal(datos.email);
  if (!nombre) throw new Error("El nombre es obligatorio.");
  if (!CORREO_VALIDO.test(email)) throw new Error("Escribe un correo válido.");
  if (textoVacio(datos.password)) throw new Error("La contraseña es obligatoria.");
  if (!rolExiste(datos.rol)) throw new Error("Elige un rol válido.");
  if (datos.rol === "gerente" && usuarioActual(data)?.rol !== "gerente") throw new Error(MSG_SOLO_GERENTE_ASIGNA);
  if (data.usuarios.some((u) => correoNormal(u.email) === email)) throw new Error("Ya existe un usuario con ese correo.");

  const usuario = {
    id: uid(),
    nombre,
    email,
    password: String(datos.password),
    rol: datos.rol,
    contratos: contratosExistentes(data, datos.contratos),
    soloAsignados: Boolean(datos.soloAsignados),
    activo: true,
  };
  data.usuarios.push(usuario);
  anotarHistorial(data, {
    accion: "crear",
    objeto: "usuarios",
    objetoId: usuario.id,
    detalle: `${nombre} (${email}) — ${nombreDeRol(usuario.rol)}`,
  });
  write(data);
  return usuarioPublico(usuario);
};

// `cambios` admite nombre, email, password, rol, contratos, soloAsignados y activo. Un campo
// ausente no se toca; una contraseña presente no puede venir vacía.
export const actualizarUsuario = (id, cambios = {}) => {
  const data = read();
  exigirEn(data, "usuarios");
  const usuario = data.usuarios.find((u) => u.id === id);
  if (!usuario) throw new Error("El usuario no existe.");
  const editorEsGerente = usuarioActual(data)?.rol === "gerente";
  if (usuario.rol === "gerente" && !editorEsGerente) throw new Error(MSG_GERENTE_INTOCABLE);

  const siguiente = { ...usuario, contratos: [...(usuario.contratos || [])] };
  const notas = [];
  const trae = (campo) => cambios[campo] !== undefined;

  if (trae("nombre")) {
    const nombre = String(cambios.nombre).trim();
    if (!nombre) throw new Error("El nombre es obligatorio.");
    if (nombre !== usuario.nombre) notas.push(`nombre «${usuario.nombre}» → «${nombre}»`);
    siguiente.nombre = nombre;
  }
  if (trae("email")) {
    const email = correoNormal(cambios.email);
    if (!CORREO_VALIDO.test(email)) throw new Error("Escribe un correo válido.");
    if (data.usuarios.some((u) => u.id !== id && correoNormal(u.email) === email)) {
      throw new Error("Ya existe un usuario con ese correo.");
    }
    if (email !== correoNormal(usuario.email)) notas.push(`correo ${usuario.email} → ${email}`);
    siguiente.email = email;
  }
  if (trae("password")) {
    if (textoVacio(cambios.password)) throw new Error("La contraseña es obligatoria.");
    if (String(cambios.password) !== usuario.password) notas.push("contraseña cambiada");
    siguiente.password = String(cambios.password);
  }
  if (trae("rol")) {
    if (!rolExiste(cambios.rol)) throw new Error("Elige un rol válido.");
    if (cambios.rol === "gerente" && usuario.rol !== "gerente" && !editorEsGerente) throw new Error(MSG_SOLO_GERENTE_ASIGNA);
    if (cambios.rol !== usuario.rol) notas.push(`rol ${nombreDeRol(usuario.rol)} → ${nombreDeRol(cambios.rol)}`);
    siguiente.rol = cambios.rol;
  }
  if (trae("contratos")) {
    siguiente.contratos = contratosExistentes(data, cambios.contratos);
    if (!mismosElementos(siguiente.contratos, usuario.contratos || [])) {
      notas.push(`contratos asignados: ${siguiente.contratos.length}`);
    }
  }
  if (trae("soloAsignados")) {
    siguiente.soloAsignados = Boolean(cambios.soloAsignados);
    if (siguiente.soloAsignados !== Boolean(usuario.soloAsignados)) {
      notas.push(siguiente.soloAsignados ? "solo ve los contratos asignados" : "ve los contratos según su rol");
    }
  }
  if (trae("activo")) {
    siguiente.activo = Boolean(cambios.activo);
    if (siguiente.activo !== Boolean(usuario.activo)) notas.push(siguiente.activo ? "cuenta activada" : "cuenta desactivada");
  }

  // Siempre debe quedar al menos un gerente activo.
  const eraGerenteActivo = usuario.rol === "gerente" && usuario.activo;
  const seraGerenteActivo = siguiente.rol === "gerente" && siguiente.activo;
  if (eraGerenteActivo && !seraGerenteActivo && gerentesActivosSalvo(data, id) === 0) throw new Error(MSG_ULTIMO_GERENTE);

  if (notas.length === 0) return usuarioPublico(usuario);

  // El registro se arma antes de aplicar el cambio: si el usuario se desactiva a
  // sí mismo, la entrada igual queda a su nombre.
  anotarHistorial(data, {
    accion: "editar",
    objeto: "usuarios",
    objetoId: id,
    detalle: `${siguiente.nombre}: ${notas.join("; ")}`,
  });
  Object.assign(usuario, siguiente);
  write(data);
  return usuarioPublico(usuario);
};

const copiarMatriz = (matriz) =>
  Object.fromEntries(Object.entries(matriz || {}).map(([rol, lista]) => [rol, [...(Array.isArray(lista) ? lista : [])]]));

export const getPermisosRoles = () => {
  const data = read();
  exigirEn(data, "usuarios");
  return copiarMatriz(data.permisosRoles);
};

// Activa o quita un permiso a un rol. La fila del gerente no se toca.
export const setPermisoRol = (rol, permiso, activo) => {
  const data = read();
  exigirEn(data, "usuarios");
  if (rol === "gerente") throw new Error("Los permisos del gerente general no se pueden modificar.");
  if (!rolExiste(rol)) throw new Error("El rol no existe.");
  const definicion = PERMISOS.find((p) => p.clave === permiso);
  if (!definicion) throw new Error("El permiso no existe.");

  if (!data.permisosRoles || typeof data.permisosRoles !== "object") data.permisosRoles = {};
  const actuales = Array.isArray(data.permisosRoles[rol]) ? data.permisosRoles[rol] : [];
  const quiere = Boolean(activo);
  if (actuales.includes(permiso) === quiere) return copiarMatriz(data.permisosRoles);

  const conjunto = new Set(actuales);
  if (quiere) conjunto.add(permiso);
  else conjunto.delete(permiso);
  // Se guarda siempre en el orden del catálogo de permisos.
  data.permisosRoles[rol] = PERMISOS.map((p) => p.clave).filter((clave) => conjunto.has(clave));
  anotarHistorial(data, {
    accion: "editar",
    objeto: "permisos",
    objetoId: `${rol}:${permiso}`,
    detalle: `${nombreDeRol(rol)} — ${definicion.nombre}: ${quiere ? "permiso otorgado" : "permiso quitado"}`,
  });
  write(data);
  return copiarMatriz(data.permisosRoles);
};

// Texto crudo guardado al migrar desde v6, o null si no hubo migración.
export const getRespaldoV6 = () => {
  exigirEn(read(), "respaldo");
  try { return localStorage.getItem(RESPALDO_V6); } catch { return null; }
};

// ---------- Contratos / trámites ----------
export const listTramites = () => {
  const data = read();
  const usuario = usuarioActual(data);
  return data.tramites
    .filter((t) => veContrato(data.permisosRoles, usuario, t.id))
    .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""));
};

// Devuelve null si el contrato no existe o la sesión no lo puede ver.
export const getTramite = (id) => {
  const data = read();
  const tramite = data.tramites.find((t) => t.id === id);
  if (!tramite) return null;
  return veContrato(data.permisosRoles, usuarioActual(data), id) ? tramite : null;
};

// ---------- Ejecutor: empresa o consorcio (§5.3) ----------
// Cada contrato guarda `ejecutor`: { tipo: "empresa" } o { tipo: "consorcio",
// nombre, ruc, representante, integrantes: [{ razonSocial, ruc, participacion }] }.
// `participacion` es un porcentaje (0-100). Los datos de la empresa propia viven
// en `data.empresa` y se editan en Configuración.
const textoLimpio = (valor) => String(valor ?? "").trim();

const porcentaje = (valor) => {
  const numero = Number(valor);
  return Number.isFinite(numero) ? numero : 0;
};

const sinParticipacion = (valor) => valor === undefined || valor === null || String(valor).trim() === "";

// Deja el ejecutor con la forma exacta que se guarda: un tipo desconocido es la
// empresa, los textos van recortados, la participación es un número y se
// descartan las filas de integrantes totalmente vacías.
const normalizarEjecutor = (ejecutor) => {
  if (ejecutor?.tipo !== "consorcio") return { tipo: "empresa" };
  const integrantes = (Array.isArray(ejecutor.integrantes) ? ejecutor.integrantes : [])
    .filter((i) => textoLimpio(i?.razonSocial) || textoLimpio(i?.ruc) || !sinParticipacion(i?.participacion))
    .map((i) => ({
      razonSocial: textoLimpio(i.razonSocial),
      ruc: textoLimpio(i.ruc),
      participacion: porcentaje(i.participacion),
    }));
  return {
    tipo: "consorcio",
    nombre: textoLimpio(ejecutor.nombre),
    ruc: textoLimpio(ejecutor.ruc),
    representante: textoLimpio(ejecutor.representante),
    integrantes,
  };
};

// Avisos sobre el ejecutor. No bloquean nada: la interfaz los muestra y el
// contrato se guarda igual.
export const validarEjecutor = (ejecutor) => {
  if (ejecutor?.tipo !== "consorcio") return [];
  const integrantes = Array.isArray(ejecutor.integrantes) ? ejecutor.integrantes : [];
  if (integrantes.length === 0) return ["El consorcio no tiene integrantes."];
  // Se redondea a centésimas para que 33.3 + 33.3 + 33.4 cuente como 100 exacto.
  const suma = Math.round(integrantes.reduce((total, i) => total + porcentaje(i?.participacion), 0) * 100) / 100;
  return suma === 100 ? [] : [`Las participaciones suman ${suma} %; deben sumar 100 %.`];
};

export const getEmpresa = () => {
  const empresa = read().empresa || {};
  return { razonSocial: String(empresa.razonSocial ?? ""), ruc: String(empresa.ruc ?? "") };
};

const entreComillas = (texto) => (texto ? `«${texto}»` : "(vacío)");

// Reemplaza razón social y RUC de la empresa propia. Exige `usuarios`; el cambio
// y su registro en el historial se guardan en una sola escritura. Sin cambios
// reales no escribe nada.
export const guardarEmpresa = (datos = {}) => {
  const data = read();
  exigirEn(data, "usuarios");
  const anterior = {
    razonSocial: String(data.empresa?.razonSocial ?? ""),
    ruc: String(data.empresa?.ruc ?? ""),
  };
  const siguiente = { razonSocial: textoLimpio(datos?.razonSocial), ruc: textoLimpio(datos?.ruc) };
  const notas = [];
  if (siguiente.razonSocial !== anterior.razonSocial) {
    notas.push(`razón social ${entreComillas(anterior.razonSocial)} → ${entreComillas(siguiente.razonSocial)}`);
  }
  if (siguiente.ruc !== anterior.ruc) notas.push(`RUC ${entreComillas(anterior.ruc)} → ${entreComillas(siguiente.ruc)}`);
  if (notas.length === 0) return anterior;

  data.empresa = siguiente;
  anotarHistorial(data, {
    accion: "editar",
    objeto: "empresa",
    objetoId: "empresa",
    detalle: `Datos de la empresa: ${notas.join("; ")}`,
  });
  write(data);
  return { ...siguiente };
};

// Nombre con el que se muestra al ejecutor del contrato: la razón social de la
// empresa propia o el nombre del consorcio. El texto libre `contratista` de los
// contratos antiguos solo sirve de respaldo para un consorcio que quedó sin nombre.
export const nombreEjecutor = (tramite) => {
  if (tramite?.ejecutor?.tipo === "consorcio") {
    return textoLimpio(tramite.ejecutor.nombre) || textoLimpio(tramite.contratista) || "Consorcio sin nombre";
  }
  return textoLimpio(read().empresa?.razonSocial) || "Empresa propia";
};

export const createTramite = (form) => {
  const data = read();
  const t = {
    id: uid(),
    codigo: form.codigo?.trim() || `TR-${Date.now()}`,
    denominacion: form.denominacion?.trim() || "Sin denominación",
    entidad: form.entidad || "",
    ejecutor: normalizarEjecutor(form.ejecutor),
    tipo_objeto: form.tipo_objeto || "Obra",
    area: form.area || "Infraestructura",
    monto: Number(form.monto || 0),
    fecha_inicio: form.fecha_inicio || hoy(),
    fecha_fin: form.fecha_fin || "",
    fecha_suscripcion: form.fecha_suscripcion || form.fecha_inicio || hoy(),
    estado: form.estado || "En ejecución",
    created_at: hoy(),
  };
  data.tramites.push(t);
  data.items.push(...crearTareas(t, data.catalogo, data.feriados));
  data.configFianzas[t.id] = { periodo: "anual", tipos: ["fiel_cumplimiento"] };
  write(data);
  return t;
};

export const updateTramite = (id, cambios) => {
  const data = read();
  const aplicar = cambios?.ejecutor === undefined ? cambios : { ...cambios, ejecutor: normalizarEjecutor(cambios.ejecutor) };
  data.tramites = data.tramites.map((t) => (t.id === id ? { ...t, ...aplicar } : t));
  write(data);
  return data.tramites.find((t) => t.id === id) || null;
};

// Archivos (IndexedDB) de un documento: el vigente y, cuando existan, sus versiones.
// El borrado es "fire and forget": un fallo del almacén de archivos no frena la operación.
const borrarArchivosDeItems = (items) => {
  for (const item of items) {
    for (const doc of item?.documentos || []) {
      const ids = [doc?.archivoId, ...(doc?.versiones || []).map((v) => v?.archivoId)];
      for (const archivoId of ids) {
        if (archivoId) eliminarArchivo(archivoId).catch(() => {});
      }
    }
  }
};

// Elimina el contrato con sus hitos y los archivos de estos. Exige `eliminar`.
export const deleteTramite = (id) => {
  const data = read();
  exigirEn(data, "eliminar", id);
  const tramite = data.tramites.find((t) => t.id === id);
  if (!tramite) return false;
  borrarArchivosDeItems(data.items.filter((i) => i.tramite_id === id));
  data.tramites = data.tramites.filter((t) => t.id !== id);
  data.items = data.items.filter((i) => i.tramite_id !== id);
  data.movimientos = (data.movimientos || []).filter((m) => m.tramiteId !== id);
  for (const cargo of (data.cargos || []).filter((c) => c.tramiteId === id)) {
    if (cargo.archivoCargoId) eliminarArchivo(cargo.archivoCargoId).catch(() => {});
  }
  data.cargos = (data.cargos || []).filter((c) => c.tramiteId !== id);
  data.ampliaciones = (data.ampliaciones || []).filter((a) => a.tramite_id !== id);
  if (data.configFianzas) delete data.configFianzas[id];
  for (const usuario of data.usuarios || []) {
    if (Array.isArray(usuario.contratos)) usuario.contratos = usuario.contratos.filter((c) => c !== id);
  }
  anotarHistorial(data, {
    accion: "eliminar",
    objeto: "contrato",
    objetoId: id,
    tramiteId: id,
    detalle: `${tramite.codigo} — ${tramite.denominacion}`,
  });
  write(data);
  return true;
};

// ---------- Expediente: hitos y trámites ----------
export const listItems = (tramiteId) =>
  ordenarTareas(read().items.filter((i) => i.tramite_id === tramiteId));

export const listHitos = (tramiteId) =>
  listItems(tramiteId).filter((i) => i.tipo !== "tramite");

export const listTramitesInternos = (tramiteId, hitoId = null) =>
  listItems(tramiteId).filter(
    (i) => i.tipo === "tramite" && (!hitoId || i.hito_id === hitoId)
  );

export const getItem = (id) => read().items.find((i) => i.id === id) || null;

export const updateItem = (id, cambios) => {
  const data = read();
  const actual = data.items.find((i) => i.id === id);
  // En un hito con pasos el estado lo marcan los pasos: solo se puede dar por "No
  // aplica" o reabrir (§5.9 regla 5).
  if (actual?.pasos?.length && cambios && cambios.estado !== undefined && !["No aplica", "Pendiente"].includes(cambios.estado)) {
    throw new Error("El estado de este hito lo determinan sus pasos. Registra el movimiento del paso.");
  }
  data.items = data.items.map((i) => (i.id === id ? { ...i, ...cambios } : i));
  const item = data.items.find((i) => i.id === id) || null;
  if (item?.pasos?.length && cambios && (cambios.estado === "Pendiente" || cambios.pasos !== undefined)) sincronizarItemEn(data, item);
  // El trámite es el flujo completo hasta el cumplimiento del hito: al cerrar
  // el hito, sus trámites se archivan automáticamente (§4 del documento de buenas prácticas).
  archivarTramitesDe(data, item);
  write(data);
  return item;
};

export const addItem = (tramiteId, nombre, etapaNombre = "Hitos propios", extra = {}) => {
  const data = read();
  const etapaRef = data.items.find(
    (i) => i.tramite_id === tramiteId && i.etapaNombre === etapaNombre
  );
  const propias = data.items.filter((i) => i.tramite_id === tramiteId && i.tipo === "propio");
  const numeros = propias
    .map((i) => Number(String(i.codigo || "").split(".").pop()))
    .filter((n) => Number.isFinite(n));
  const count = (numeros.length ? Math.max(...numeros) : 0) + 1;
  const etapaCodigo = etapaRef?.etapaCodigo || "P";
  const item = {
    id: uid(),
    tramite_id: tramiteId,
    codigo: `P.${count}`,
    nombre,
    etapaCodigo,
    etapaNombre: etapaNombre || "Hitos propios",
    seccionCodigo: etapaRef ? `${etapaCodigo}.P` : "P",
    seccionNombre: "Hitos propios",
    tipo: "propio",
    plantilla: "",
    estado: "Pendiente",
    responsable: "",
    fecha: "",
    fecha_limite: "",
    observacion: "",
    docsRequeridos: extra.docsRequeridos || [],
    documentos: [],
    plazoDias: 0,
    plazoBase: "manual",
    plazoHabiles: true,
    norma: "",
    nota: "Hito agregado manualmente al expediente.",
    recurrente: false,
    periodo: "",
    ...extra,
  };
  data.items.push(item);
  write(data);
  return item;
};

export const removeItem = (id) => {
  const data = read();
  const item = data.items.find((i) => i.id === id);
  exigirEn(data, "borrar_hito", item?.tramite_id);
  if (!item) return;
  borrarArchivosDeItems([item]);
  data.items = data.items.filter((i) => i.id !== id);
  data.movimientos = (data.movimientos || []).filter((m) => m.itemId !== id);
  anotarHistorial(data, {
    accion: "eliminar",
    objeto: "hito",
    objetoId: id,
    tramiteId: item.tramite_id,
    detalle: `${item.codigo} — ${item.nombre}`,
  });
  write(data);
};

// ---------- Documentos de un hito ----------
// Todo archivo nuevo pasa por estas tres funciones: cada una exige su permiso
// sobre el contrato del hito y, cuando corresponde, deja el cambio y su registro
// en el historial en una sola escritura (§5.1 y §5.9 regla 7).
const ubicarDocumento = (data, itemId, docId) => {
  const item = data.items.find((i) => i.id === itemId);
  const doc = item ? (item.documentos || []).find((d) => d.id === docId) : null;
  return { item, doc };
};

// Agregar otro archivo a un documento que ya tiene uno también es "subir":
// el anterior queda intacto, así que nada se pierde.
export const agregarDocumento = (itemId, meta = {}) => {
  const data = read();
  const item = data.items.find((i) => i.id === itemId);
  exigirEn(data, "subir", item?.tramite_id);
  if (!item) throw new Error("El hito no existe.");
  const doc = { ...meta, id: meta.id || uid() };
  item.documentos = [...(item.documentos || []), doc];
  write(data);
  return doc;
};

// "Nueva versión" tal como la usa la interfaz: el archivo nuevo se agrega como un documento más del mismo
// tipo y el anterior queda intacto y a la vista (no se oculta ni se reemplaza). `versionDe` apunta al
// primer archivo de la serie y `version` es su número; sigue la numeración de las versiones antiguas.
// Exige `reemplazar`, igual que antes.
export const numeroDeVersion = (doc) => doc.version || (doc.versiones || []).length + 1;

// Número de la versión que sigue a `doc` dentro de su serie (la que lo trae como `versionDe` o él mismo).
export const siguienteVersion = (documentos = [], doc) => {
  const raiz = doc.versionDe || doc.id;
  const serie = documentos.filter((d) => d.id === raiz || d.versionDe === raiz);
  return Math.max(numeroDeVersion(doc), ...serie.map(numeroDeVersion)) + 1;
};

export const agregarVersionDocumento = (itemId, docId, meta = {}) => {
  const data = read();
  const item = data.items.find((i) => i.id === itemId);
  exigirEn(data, "reemplazar", item?.tramite_id);
  if (!item) throw new Error("El hito no existe.");
  const origen = (item.documentos || []).find((d) => d.id === docId);
  if (!origen) throw new Error("El documento no existe.");
  if (!meta.archivoId) throw new Error("Falta el archivo de la nueva versión.");

  const version = siguienteVersion(item.documentos, origen);
  const doc = { ...meta, id: meta.id || uid(), tipoDoc: origen.tipoDoc, versionDe: origen.versionDe || origen.id, version };
  item.documentos = [...item.documentos, doc];
  anotarHistorial(data, {
    accion: "reemplazar",
    objeto: "documento",
    objetoId: doc.id,
    tramiteId: item.tramite_id,
    detalle: `${item.codigo} — ${origen.tipoDoc || "Documento"}: nueva versión ${version} («${doc.nombre}»); se conserva «${origen.nombre}»`,
  });
  write(data);
  return doc;
};

// Versión antigua de la interfaz: el documento conserva su id y apunta al archivo nuevo; el archivo
// anterior pasa a `versiones` (sigue disponible para descargar). Ya no se usa desde la pantalla, pero
// los documentos guardados así se siguen mostrando.
export const reemplazarDocumento = (itemId, docId, meta = {}) => {
  const data = read();
  const item = data.items.find((i) => i.id === itemId);
  exigirEn(data, "reemplazar", item?.tramite_id);
  if (!item) throw new Error("El hito no existe.");
  const doc = (item.documentos || []).find((d) => d.id === docId);
  if (!doc) throw new Error("El documento no existe.");
  if (!meta.archivoId) throw new Error("Falta el archivo de la nueva versión.");

  const usuario = usuarioActual(data);
  const anterior = {
    archivoId: doc.archivoId,
    nombre: doc.nombre,
    tamano: doc.tamano,
    fecha: doc.fecha,
    reemplazadoPor: usuario?.nombre || "Sistema",
    reemplazadoEl: new Date().toISOString(),
  };
  doc.versiones = [...(doc.versiones || []), anterior];
  doc.archivoId = meta.archivoId;
  doc.nombre = meta.nombre;
  doc.tamano = meta.tamano;
  doc.fecha = meta.fecha;
  if (meta.mime !== undefined) doc.mime = meta.mime;
  anotarHistorial(data, {
    accion: "reemplazar",
    objeto: "documento",
    objetoId: doc.id,
    tramiteId: item.tramite_id,
    detalle: `${item.codigo} — ${doc.tipoDoc || "Documento"}: nueva versión ${doc.versiones.length + 1} («${doc.nombre}»); se conserva la anterior («${anterior.nombre}»)`,
  });
  write(data);
  return doc;
};

// Borra el documento, sus versiones y sus archivos de IndexedDB. Solo `borrar_doc`.
export const eliminarDocumento = (itemId, docId) => {
  const data = read();
  const { item, doc } = ubicarDocumento(data, itemId, docId);
  exigirEn(data, "borrar_doc", item?.tramite_id);
  if (!item || !doc) return false;
  borrarArchivosDeItems([{ documentos: [doc] }]);
  item.documentos = item.documentos.filter((d) => d.id !== docId);
  const versiones = (doc.versiones || []).length;
  const conVersiones = versiones === 0 ? "" : ` y ${versiones === 1 ? "1 versión anterior" : `${versiones} versiones anteriores`}`;
  anotarHistorial(data, {
    accion: "eliminar",
    objeto: "documento",
    objetoId: doc.id,
    tramiteId: item.tramite_id,
    detalle: `${item.codigo} — ${doc.tipoDoc || "Documento"}: «${doc.nombre}»${conVersiones}`,
  });
  write(data);
  return true;
};

// Marca un requisito del hito como «No corresponde» (o vuelve a exigirlo): cuenta como completado y deja de
// contar como pendiente. Exige el mismo permiso que marcar el estado del hito. Un requisito con archivos
// no se puede marcar: primero hay que eliminarlos.
export const marcarRequisitoNoCorresponde = (itemId, requisito, noCorresponde = true) => {
  const data = read();
  const item = data.items.find((i) => i.id === itemId);
  if (!item) throw new Error("El hito no existe.");
  exigirEn(data, "estado", item.tramite_id);
  if (!(item.docsRequeridos || []).includes(requisito)) throw new Error("Ese documento no está en la lista de requisitos del hito.");
  if (noCorresponde && (item.documentos || []).some((d) => d.tipoDoc === requisito)) {
    throw new Error("Este requisito ya tiene archivos. Elimínalos antes de marcarlo como «No corresponde».");
  }
  const actuales = item.docsNoCorresponde || [];
  if (actuales.includes(requisito) === Boolean(noCorresponde)) return clonar(item);
  item.docsNoCorresponde = noCorresponde ? [...actuales, requisito] : actuales.filter((r) => r !== requisito);
  anotarHistorial(data, {
    accion: "editar",
    objeto: "hito",
    objetoId: item.id,
    tramiteId: item.tramite_id,
    detalle: `${item.codigo} — ${requisito}: ${noCorresponde ? "marcado como «No corresponde» (cuenta como completado)" : "vuelve a exigirse"}`,
  });
  write(data);
  return clonar(item);
};

export const addTareaEventual = (tramiteId, clave, hitoId = null) => {
  const data = read();
  const tramite = data.tramites.find((t) => t.id === tramiteId);
  if (!tramite) return null;
  const existentes = data.items.filter((i) => i.tramite_id === tramiteId);
  const tarea = crearTareaEventualCatalogo(tramite, clave, existentes, data.catalogo, data.feriados);
  if (!tarea) return null;
  if (hitoId) {
    const hito = data.items.find((i) => i.id === hitoId && i.tramite_id === tramiteId);
    if (hito) {
      tarea.hito_id = hito.id;
      tarea.hito_codigo = hito.codigo;
      tarea.hito_nombre = hito.nombre;
    }
  }
  data.items.push(tarea);
  write(data);
  return tarea;
};

// ---------- Catálogo almacenado (§5.4) ----------
// `data.catalogo` es la única fuente de los hitos de los contratos nuevos (ver
// la forma en catalogo.js). Leerlo basta con tener sesión; todo cambio exige
// `catalogo` y queda en el historial (objeto "catalogo") en la misma escritura.
// Los cambios nunca tocan los hitos ya creados en contratos existentes.
const clonar = (valor) => JSON.parse(JSON.stringify(valor));

const MSG_CATALOGO_INVALIDO = "El catálogo no tiene la forma esperada.";
const MSG_CATALOGO_DUPLICADO = "El catálogo tiene hitos duplicados.";

const ETIQUETAS_CAMPO = {
  docs: "documentos requeridos",
  cumplimiento: "documento de cumplimiento",
  nombre: "nombre",
  plazoDias: "plazo",
  plazoBase: "base del plazo",
  plazoHabiles: "días hábiles o calendario",
  norma: "norma",
  nota: "nota",
  activo: "activo",
  ubicacion: "etapa",
  pasos: "pasos",
  plazoLevantamiento: "plazo para levantar observaciones",
};

const describirCampos = (campos) => [...new Set(campos)].map((c) => ETIQUETAS_CAMPO[c] || c).join(", ");

const anotarCatalogo = (data, accion, objetoId, detalle) =>
  anotarHistorial(data, { accion, objeto: "catalogo", objetoId, detalle });

// Cada plantilla tiene un id propio, y una clave que la identifica: la de un
// hito o sección recurrente es única en todo el catálogo; la de un trámite
// eventual o un hito opcional, única en su tipo de contrato (la misma clave
// puede estar en Obra y en Consultoría).
const validarSinDuplicados = (catalogo) => {
  const ids = new Set();
  const claves = new Set();
  recorrerPlantillas(catalogo, ({ tipo, ambito, plantilla }) => {
    const ambitoClave = tipo === "eventual" || tipo === "opcional" ? `${tipo}:${ambito}` : "hito";
    const clave = `${ambitoClave}|${plantilla.clave}`;
    if (ids.has(plantilla.id) || (plantilla.clave !== "" && claves.has(clave))) throw new Error(MSG_CATALOGO_DUPLICADO);
    ids.add(plantilla.id);
    claves.add(clave);
  });
};

// Deja el catálogo con la forma que se guarda: ids en etapas, secciones y
// plantillas (los existentes se conservan) y los valores por defecto de cada
// plantilla (activo, verificado:false, pasos:[], plazoLevantamiento:null).
const normalizarCatalogo = (entrada) => {
  if (!entrada || typeof entrada !== "object") throw new Error(MSG_CATALOGO_INVALIDO);
  const cat = clonar(entrada);
  for (const ambito of AMBITOS) {
    const arbol = cat[ambito];
    if (!arbol || typeof arbol !== "object" || !Array.isArray(arbol.etapas)) throw new Error(MSG_CATALOGO_INVALIDO);
    for (const etapa of arbol.etapas) {
      etapa.id = etapa.id || uid();
      etapa.secciones = Array.isArray(etapa.secciones) ? etapa.secciones : [];
      for (const seccion of etapa.secciones) {
        seccion.id = seccion.id || uid();
        if (seccion.recurrente) {
          seccion.plantilla = completarPlantilla({ clave: seccion.codigo, nombre: seccion.nombre, ...(seccion.plantilla || {}) });
        } else {
          seccion.hitos = (Array.isArray(seccion.hitos) ? seccion.hitos : []).map(completarPlantilla);
        }
      }
    }
  }
  for (const grupo of ["eventuales", "opcionales"]) {
    const origen = cat[grupo] && typeof cat[grupo] === "object" ? cat[grupo] : {};
    cat[grupo] = Object.fromEntries(AMBITOS.map((a) => [a, (Array.isArray(origen[a]) ? origen[a] : []).map(completarPlantilla)]));
  }
  asignarCodigos(cat);
  validarSinDuplicados(cat);
  return cat;
};

// Valida y deja con su forma un catálogo traído de un archivo (exportado desde otro
// dispositivo). No guarda nada: el editor lo carga como borrador.
export const prepararCatalogoImportado = (entrada) => normalizarCatalogo(entrada);

export const getCatalogo = () => {
  const data = read();
  if (!usuarioActual(data)) throw new Error("Inicia sesión para ver el catálogo.");
  return clonar(data.catalogo);
};

// Reemplaza el catálogo completo (lo usará el editor de la tarea 7).
export const guardarCatalogo = (catalogo, detalle) => {
  const data = read();
  exigirEn(data, "catalogo");
  data.catalogo = normalizarCatalogo(catalogo);
  anotarCatalogo(data, "editar", "catalogo", String(detalle || "").trim() || "Catálogo actualizado.");
  write(data);
  return clonar(data.catalogo);
};

// Inserta un hito de la semilla en su sección actual, antes del primer hito con
// un código mayor, para que vuelva a su lugar.
const reinsertarHito = (catalogo, original) => {
  const arbol = catalogo[original.ambito];
  const exacta = arbol.etapas.flatMap((e) => e.secciones || []).find((s) => s.codigo === original.seccion.codigo && !s.recurrente);
  const seccion = exacta || seccionPara(arbol, original.etapa.codigo, original.etapa.nombre).seccion;
  const comparar = (a, b) => String(a).localeCompare(String(b), "es", { numeric: true });
  const indice = seccion.hitos.findIndex((h) => /^\d+(\.\d+)+$/.test(h.clave) && comparar(h.clave, original.plantilla.clave) > 0);
  // Si el editor reordenó la sección, su código original puede estar ocupado: en
  // ese caso recibe el siguiente libre.
  if (seccion.hitos.some((h) => h.codigo === original.plantilla.codigo)) delete original.plantilla.codigo;
  if (indice === -1) seccion.hitos.push(original.plantilla);
  else seccion.hitos.splice(indice, 0, original.plantilla);
  asignarCodigos(catalogo);
};

const reinsertarSeccion = (arbol, original) => {
  let etapa = arbol.etapas.find((e) => e.codigo === original.etapa.codigo);
  if (!etapa) {
    etapa = { id: uid(), codigo: original.etapa.codigo, nombre: original.etapa.nombre, secciones: [] };
    arbol.etapas.push(etapa);
  }
  etapa.secciones.push(original.seccion);
};

// Cuántas plantillas del catálogo actual no están en la semilla (hitos,
// trámites eventuales y hitos opcionales agregados por el usuario).
const contarPropios = (actual, semilla) => {
  const claves = new Set();
  recorrerPlantillas(semilla, ({ tipo, ambito, plantilla }) => claves.add(`${tipo}|${ambito}|${plantilla.clave}`));
  let propios = 0;
  recorrerPlantillas(actual, ({ tipo, ambito, plantilla }) => {
    if (tipo !== "recurrente" && !claves.has(`${tipo}|${ambito}|${plantilla.clave}`)) propios += 1;
  });
  return propios;
};

// Sin `ruta`: vuelve a la semilla completa (los hitos propios se pierden).
// Con `ruta`: es la clave de una plantilla, la misma que usa `guardarPlantilla`
// (código del hito o de la sección recurrente, "eventual:<clave>" u
// "opcional:<clave>"). Restaura solo esa plantilla desde la semilla, con el id
// que ya tenía; si se había quitado, la devuelve a su sección. Una clave de
// eventual presente en los dos tipos de contrato se restaura en ambos.
export const restaurarCatalogo = (ruta) => {
  const data = read();
  exigirEn(data, "catalogo");
  if (ruta === undefined || ruta === null || ruta === "") {
    const semilla = catalogoSemilla();
    const propios = contarPropios(data.catalogo, semilla);
    data.catalogo = semilla;
    anotarCatalogo(data, "restaurar", "catalogo", `Se restauró el catálogo original completo.${propios ? ` Se quitaron ${propios} hito${propios === 1 ? "" : "s"} propio${propios === 1 ? "" : "s"}.` : ""}`);
    write(data);
    return clonar(data.catalogo);
  }
  const originales = ubicarPlantillas(catalogoSemilla(), ruta);
  if (originales.length === 0) throw new Error("Este hito no existe en el catálogo original.");
  for (const original of originales) {
    const actuales = ubicarPlantillas(data.catalogo, ruta)
      .filter((u) => u.tipo === original.tipo && u.ambito === original.ambito);
    if (actuales.length === 0) {
      if (original.tipo === "hito") reinsertarHito(data.catalogo, original);
      else if (original.tipo === "recurrente") reinsertarSeccion(data.catalogo[original.ambito], original);
      else data.catalogo[original.tipo === "eventual" ? "eventuales" : "opcionales"][original.ambito].push(original.plantilla);
      continue;
    }
    for (const u of actuales) {
      // Conserva el id y, en un hito, su código actual (el editor puede haber
      // renumerado la sección).
      const restaurada = { ...clonar(original.plantilla), id: u.plantilla.id };
      if (u.tipo === "hito" && u.plantilla.codigo) restaurada.codigo = u.plantilla.codigo;
      if (u.tipo === "recurrente") {
        u.seccion.recurrente = original.seccion.recurrente;
        u.seccion.diaLimite = original.seccion.diaLimite;
        u.seccion.soloPrimerPeriodo = original.seccion.soloPrimerPeriodo;
        u.seccion.plantilla = restaurada;
      } else {
        u.lista[u.lista.indexOf(u.plantilla)] = restaurada;
      }
    }
  }
  const { plantilla } = originales[0];
  anotarCatalogo(data, "restaurar", ruta, `Se restauró «${plantilla.nombre}» (${ruta}) del catálogo original.`);
  write(data);
  return clonar(data.catalogo);
};

// ---------- Plantillas: funciones anteriores, ahora sobre el catálogo ----------
const plantillaRecurrente = (data, clave) =>
  ubicarPlantillas(data.catalogo, clave).find((u) => u.tipo === "recurrente")?.plantilla || null;

export const getPlantilla = (clave) => {
  const [u] = ubicarPlantillas(read().catalogo, clave);
  return u ? clonar(u.plantilla) : null;
};

// Edita la plantilla de una clave desde un hito del expediente. En un hito fijo
// acepta docs, cumplimiento, nombre, plazo, norma y nota; en una sección
// recurrente solo docs, cumplimiento y norma; en eventuales y opcionales, docs
// y cumplimiento. Una clave sin plantilla en el catálogo devuelve null.
export const guardarPlantilla = (clave, plantilla) => {
  if (!clave) return null;
  const data = read();
  exigirEn(data, "catalogo");
  const ubicaciones = ubicarPlantillas(data.catalogo, clave);
  if (ubicaciones.length === 0) return null;
  const campos = ubicaciones.flatMap((u) => aplicarCambiosPlantilla(u, plantilla || {}));
  const principal = ubicaciones[0].plantilla;
  if (campos.length > 0) {
    anotarCatalogo(data, "editar", principal.id, `Plantilla «${principal.nombre}» (${clave}): cambió ${describirCampos(campos)}.`);
    write(data);
  }
  return clonar(principal);
};

// ---------- Del hito del contrato al catálogo ----------
const CAMPOS_DE_PASO = ["clave", "nombre", "responsable", "tipoRegistro", "plazoDias", "habiles", "desde", "alertas", "alVencer", "verificado"];

// Plantilla del catálogo, en el tipo de contrato del hito, a la que pertenece un
// hito del expediente; null si todavía no está en el catálogo.
const ubicarPlantillaDeItem = (catalogo, tramite, item) => {
  const ruta = item.tipo === "eventual" ? `eventual:${item.clave}` : item.tipo === "opcional" ? item.plantilla : item.clavePlantilla;
  return ubicarPlantillas(catalogo, ruta).find((u) => u.ambito === ambitoDe(tramite?.tipo_objeto)) || null;
};

// Lo que el hito del contrato dice hoy, con los nombres de la plantilla. Cada tipo de
// plantilla toma solo los campos que acepta (aplicarCambiosPlantilla). Los pasos van
// sin los datos propios del contrato (como la fecha límite fija del primero).
const valoresDeHito = (item) => ({
  docs: item.docsRequeridos || [],
  cumplimiento: item.docCumplimiento || "",
  nombre: item.nombre,
  plazoDias: item.plazoDias,
  plazoBase: item.plazoBase,
  plazoHabiles: item.plazoHabiles,
  norma: item.norma || "",
  nota: item.nota || "",
  pasos: (item.pasos || []).map((p) => Object.fromEntries(CAMPOS_DE_PASO.filter((k) => p[k] !== undefined).map((k) => [k, p[k]]))),
  plazoLevantamiento: item.plazoLevantamiento || null,
});

// Texto de los campos del catálogo ("documentos requeridos, nota…") para mostrarlos.
export const describirCamposCatalogo = (campos) => describirCampos(campos);

// Dónde está el hito del contrato en el catálogo: el tipo de su plantilla ("hito",
// "recurrente", "eventual" u "opcional") y los campos en que el catálogo difiere hoy del
// hito. No escribe nada. Devuelve null si el hito todavía no está en el catálogo.
export const estadoCatalogoDeHito = (itemId) => {
  const data = read();
  const item = itemEn(data, itemId);
  if (!veContrato(data.permisosRoles, usuarioActual(data), item.tramite_id)) return null;
  const tramite = data.tramites.find((t) => t.id === item.tramite_id);
  const ubicada = ubicarPlantillaDeItem(clonar(data.catalogo), tramite, item);
  if (!ubicada) return null;
  return { tipo: ubicada.tipo, clave: ubicada.plantilla.clave, campos: [...new Set(aplicarCambiosPlantilla(ubicada, valoresDeHito(item)))] };
};

// Qué cambiaría en el catálogo si se actualizara con este hito (lista de campos).
// Devuelve null si el hito todavía no está en el catálogo.
export const diferenciasConCatalogo = (itemId) => estadoCatalogoDeHito(itemId)?.campos ?? null;

// Copia el detalle actual del hito del contrato a su plantilla del catálogo. Solo lo
// usan los contratos que se creen después. Devuelve los campos que cambiaron.
export const actualizarCatalogoDesdeHito = (itemId) => {
  const data = read();
  const item = itemEn(data, itemId);
  exigirEn(data, "catalogo");
  const tramite = data.tramites.find((t) => t.id === item.tramite_id);
  const ubicada = ubicarPlantillaDeItem(data.catalogo, tramite, item);
  if (!ubicada) throw new Error("Este hito todavía no está en el catálogo: conviértelo primero.");
  const campos = [...new Set(aplicarCambiosPlantilla(ubicada, valoresDeHito(item)))];
  if (campos.length > 0) {
    anotarCatalogo(data, "editar", ubicada.plantilla.id, `Plantilla «${ubicada.plantilla.nombre}» actualizada desde ${item.codigo} de ${tramite.codigo}: cambió ${describirCampos(campos)}.`);
    write(data);
  }
  return campos;
};

// Agrega al catálogo un hito del contrato que aún no está en él, como hito eventual
// (`grupo` "eventual": se agrega cuando ocurre el hecho) o como hito opcional
// ("opcional": se agrega cuando se necesita), y lo vincula a esa plantilla. Los hitos
// que se generan en cada contrato nuevo se agregan con agregarCatalogoHito.
export const convertirEnCatalogoLista = (itemId, grupo, datos = {}) => {
  const data = read();
  const item = itemEn(data, itemId);
  exigirEn(data, "catalogo");
  if (grupo !== "eventual" && grupo !== "opcional") throw new Error("Elige si se agrega como hito eventual o como hito opcional.");
  const nombre = String(datos.nombre ?? item.nombre).trim();
  if (!nombre) throw new Error("Escribe el nombre.");
  const tramite = data.tramites.find((t) => t.id === item.tramite_id);
  const ambito = ambitoDe(tramite?.tipo_objeto);
  const lista = data.catalogo[grupo === "eventual" ? "eventuales" : "opcionales"][ambito];
  const docs = limpiarDocs(datos.docs ?? item.docsRequeridos);
  const dias = Math.max(0, Number(datos.dias ?? item.plazoDias) || 0);
  const primera = data.catalogo[ambito].etapas[0];
  const comun = {
    id: uid(),
    clave: claveUnica(nombre, lista.map((p) => p.clave)),
    nombre,
    docs,
    cumplimiento: docs.includes(datos.cumplimiento) ? datos.cumplimiento : "",
    plazoDias: dias,
    plazoHabiles: datos.habiles !== false,
    norma: String(datos.norma ?? item.norma ?? ""),
    pasos: valoresDeHito(item).pasos,
    plazoLevantamiento: item.plazoLevantamiento || null,
  };
  const plantilla = completarPlantilla(grupo === "eventual"
    ? {
      ...comun,
      plazoBase: "manual",
      nota: String(datos.nota ?? "Hito eventual agregado al expediente. No se crea automáticamente."),
      silencioPositivo: Boolean(datos.silencioPositivo),
      diasSilencio: datos.silencioPositivo ? dias : 0,
    }
    : {
      ...comun,
      plazoBase: datos.base || "inicio",
      nota: String(datos.nota ?? "Hito opcional agregado al expediente."),
      etapaCodigo: datos.etapaCodigo || primera?.codigo || "",
      etapaNombre: datos.etapaNombre || primera?.nombre || "",
    });
  lista.push(plantilla);
  // El hito del contrato queda vinculado a su plantilla y con los mismos valores.
  Object.assign(item, {
    nombre,
    docsRequeridos: [...plantilla.docs],
    docCumplimiento: plantilla.cumplimiento,
    plazoDias: plantilla.plazoDias,
    plazoBase: plantilla.plazoBase,
    plazoHabiles: plantilla.plazoHabiles,
    norma: plantilla.norma,
    nota: plantilla.nota,
    plantilla: `${grupo}:${plantilla.clave}`,
    clavePlantilla: `${grupo}:${plantilla.clave}`,
    origen: "catalogo",
  });
  anotarCatalogo(data, "agregar", plantilla.id, `${grupo === "eventual" ? "Hito eventual" : "Hito opcional"} «${nombre}» agregado al catálogo de ${tipoDeAmbito(ambito)} desde ${item.codigo} de ${tramite.codigo}.`);
  write(data);
  return clonar(plantilla);
};

// Vista con la forma del catálogo personalizado anterior (Configuración la usa).
const vistaHito = (u) => ({
  ...clonar(u.plantilla),
  tipoObjeto: tipoDeAmbito(u.ambito),
  etapaCodigo: u.etapa?.codigo || "",
  etapaNombre: u.etapa?.nombre || "",
  seccionCodigo: u.seccion?.codigo || "",
  dias: u.plantilla.plazoDias,
  base: u.plantilla.plazoBase,
  habiles: u.plantilla.plazoHabiles,
});

const conAlias = (p) => ({ ...clonar(p), dias: p.plazoDias, habiles: p.plazoHabiles, base: p.plazoBase });

// Hitos propios del catálogo (claves `cat_…`) de ambos tipos de contrato.
export const listarCatalogoHitos = () => {
  const salida = [];
  recorrerPlantillas(read().catalogo, (u) => {
    if (u.tipo === "hito" && String(u.plantilla.clave).startsWith("cat_")) salida.push(vistaHito(u));
  });
  return salida;
};

// `hito` usa los nombres anteriores: nombre, tipoObjeto, etapaCodigo,
// etapaNombre, docs, cumplimiento, dias, base, habiles, norma, nota, activo.
export const agregarCatalogoHito = (hito) => {
  const data = read();
  exigirEn(data, "catalogo");
  if (!String(hito?.nombre || "").trim()) return null;
  const ambito = ambitoDe(hito.tipoObjeto || "Obra");
  const arbol = data.catalogo[ambito];
  const plantilla = plantillaDesdeHitoPersonal({ ...hito, id: undefined, clave: undefined });
  const primera = arbol.etapas[0];
  const { etapa, seccion } = seccionPara(arbol, hito.etapaCodigo || primera?.codigo, hito.etapaNombre || primera?.nombre);
  seccion.hitos.push(plantilla);
  asignarCodigos(data.catalogo);
  anotarCatalogo(data, "agregar", plantilla.id, `Hito «${plantilla.nombre}» agregado al catálogo de ${tipoDeAmbito(ambito)} en ${etapa.codigo} ${etapa.nombre}.`);
  write(data);
  return vistaHito({ ambito, etapa, seccion, plantilla });
};

// Edita cualquier plantilla por id. Acepta los nombres anteriores (dias, base,
// habiles) y los nuevos (plazoDias, plazoBase, plazoHabiles). En un hito, un
// `tipoObjeto` o `etapaCodigo` distinto lo mueve al final de esa etapa.
export const actualizarCatalogoHito = (id, cambios = {}) => {
  const data = read();
  exigirEn(data, "catalogo");
  const u = ubicarPorId(data.catalogo, id);
  if (!u) return null;
  const c = { ...cambios };
  if (c.dias !== undefined && c.plazoDias === undefined) c.plazoDias = c.dias;
  if (c.base !== undefined && c.plazoBase === undefined) c.plazoBase = c.base;
  if (c.habiles !== undefined && c.plazoHabiles === undefined) c.plazoHabiles = c.habiles;
  const campos = aplicarCambiosPlantilla(u, c);
  if (c.activo !== undefined && Boolean(c.activo) !== (u.plantilla.activo !== false)) {
    u.plantilla.activo = Boolean(c.activo);
    campos.push("activo");
  }
  if (u.tipo === "hito" && (c.tipoObjeto !== undefined || c.etapaCodigo !== undefined)) {
    const ambitoDestino = c.tipoObjeto !== undefined ? ambitoDe(c.tipoObjeto) : u.ambito;
    const etapaDestino = c.etapaCodigo || u.etapa.codigo;
    if (ambitoDestino !== u.ambito || etapaDestino !== u.etapa.codigo) {
      u.lista.splice(u.lista.indexOf(u.plantilla), 1);
      // En la sección nueva recibe el siguiente código libre.
      delete u.plantilla.codigo;
      seccionPara(data.catalogo[ambitoDestino], etapaDestino, c.etapaNombre).seccion.hitos.push(u.plantilla);
      asignarCodigos(data.catalogo);
      campos.push("ubicacion");
    }
  }
  if (campos.length > 0) {
    anotarCatalogo(data, "editar", id, `Hito «${u.plantilla.nombre}»: cambió ${describirCampos(campos)}.`);
    write(data);
  }
  const final = ubicarPorId(data.catalogo, id);
  return final.tipo === "hito" ? vistaHito(final) : conAlias(final.plantilla);
};

export const actualizarCatalogoPorClave = (clave, cambios) => {
  const data = read();
  exigirEn(data, "catalogo");
  const [u] = ubicarPlantillas(data.catalogo, clave);
  return u ? actualizarCatalogoHito(u.plantilla.id, cambios) : null;
};

// Quita un hito, eventual u opcional del catálogo. Las secciones recurrentes no
// se quitan por aquí (se desactivan o se editan en el catálogo completo).
export const eliminarCatalogoHito = (id) => {
  const data = read();
  exigirEn(data, "catalogo");
  const u = ubicarPorId(data.catalogo, id);
  if (!u || !u.lista) return false;
  u.lista.splice(u.lista.indexOf(u.plantilla), 1);
  anotarCatalogo(data, "eliminar", id, `«${u.plantilla.nombre}» quitado del catálogo de ${tipoDeAmbito(u.ambito)}.`);
  write(data);
  return true;
};

// ---------- Trámites (procedimientos) ----------
// Un trámite NO es un hito: es el procedimiento que sigue el contratista para
// cumplir un hito. Guarda movimientos, cargos y documentos internos propios.
export const listProcedimientos = (tramiteId = null, hitoId = null) => {
  const data = read();
  const usuario = usuarioActual(data);
  return (data.procedimientos || [])
    .filter((p) => !tramiteId || p.tramiteId === tramiteId)
    .filter((p) => !hitoId || p.hitoId === hitoId)
    .filter((p) => veContrato(data.permisosRoles, usuario, p.tramiteId))
    .sort((a, b) => String(b.fechaInicio || "").localeCompare(String(a.fechaInicio || "")));
};

export const getProcedimiento = (id) => {
  const data = read();
  return (data.procedimientos || []).find((p) => p.id === id) || null;
};

export const crearProcedimiento = (datos = {}) => {
  const data = read();
  const tramiteId = datos.tramiteId || null;
  // Iniciar un trámite es parte del seguimiento: lo puede hacer quien registra movimientos (residente,
  // asistentes, finanzas, legal) o quien agrega hitos. La nube ya admite ambos permisos en `procedimientos`.
  if (!puedeEn(data, "registrar", tramiteId || undefined) && !puedeEn(data, "agregar", tramiteId || undefined)) {
    throw new Error("No tienes permiso para esta acción.");
  }
  const contrato = data.tramites.find((t) => t.id === tramiteId);
  if (!contrato) throw new Error("El contrato no existe.");
  const hito = data.items.find((i) => i.id === datos.hitoId && i.tramite_id === tramiteId);
  if (!hito) throw new Error("Selecciona el hito que debe cumplir el trámite.");
  const nombre = String(datos.nombre || "").trim() || `Trámite para ${hito.codigo} ${hito.nombre}`;
  const destino = ["entidad", "supervision", "interno"].includes(datos.destino) ? datos.destino : "entidad";
  const anio = (datos.fechaInicio || hoy()).slice(0, 4);
  const correlativo = (data.procedimientos || []).filter((p) => p.tramiteId === tramiteId).length + 1;
  const usuario = usuarioActual(data);
  const procedimiento = {
    id: uid(),
    numero: `TR-${anio}-${String(correlativo).padStart(4, "0")}`,
    tramiteId,
    hitoId: hito.id,
    hitoCodigo: hito.codigo,
    hitoNombre: hito.nombre,
    nombre,
    destino,
    dependenciaOrigen: "Contratista",
    dependenciaDestino: destino === "entidad" ? (contrato.entidad || "Entidad") : destino === "supervision" ? "Supervisión de obra" : "Interno",
    responsable: usuario?.nombre || "",
    prioridad: PRIORIDADES_TRAMITE.includes(datos.prioridad) ? datos.prioridad : "Normal",
    estado: ESTADOS_TRAMITE.includes(datos.estado) ? datos.estado : "Borrador",
    fechaInicio: datos.fechaInicio || hoy(),
    fechaObjetivo: hito.fecha_limite || "",
    descripcion: String(datos.descripcion || "").trim(),
    documentos: [],
    movimientos: [],
    creado: new Date().toISOString(),
  };
  if (!Array.isArray(data.procedimientos)) data.procedimientos = [];
  data.procedimientos.push(procedimiento);
  anotarHistorial(data, {
    accion: "crear", objeto: "tramite", objetoId: procedimiento.id, tramiteId,
    detalle: `Trámite «${nombre}» para el hito ${hito.codigo}.`,
  });
  write(data);
  return clonar(procedimiento);
};

export const actualizarProcedimiento = (id, cambios = {}) => {
  const data = read();
  const proc = (data.procedimientos || []).find((p) => p.id === id);
  if (!proc) throw new Error("El trámite no existe.");
  exigirEn(data, "registrar", proc.tramiteId);
  const permitidos = ["nombre", "destino", "estado", "prioridad", "descripcion", "fechaInicio", "fechaObjetivo"];
  for (const clave of permitidos) {
    if (cambios[clave] !== undefined) proc[clave] = cambios[clave];
  }
  anotarHistorial(data, {
    accion: "editar", objeto: "tramite", objetoId: id, tramiteId: proc.tramiteId,
    detalle: `Se actualizó el trámite «${proc.nombre}».`,
  });
  write(data);
  return clonar(proc);
};

export const eliminarProcedimiento = (id) => {
  const data = read();
  const proc = (data.procedimientos || []).find((p) => p.id === id);
  if (!proc) throw new Error("El trámite no existe.");
  exigirEn(data, "borrar_hito", proc.tramiteId);
  data.procedimientos = data.procedimientos.filter((p) => p.id !== id);
  for (const cargo of data.cargos || []) {
    if (cargo.procedimientoId === id) cargo.procedimientoId = null;
  }
  for (const doc of proc.documentos || []) {
    if (doc.archivoId) eliminarArchivo(doc.archivoId).catch(() => {});
  }
  anotarHistorial(data, {
    accion: "eliminar", objeto: "tramite", objetoId: id, tramiteId: proc.tramiteId,
    detalle: `Se eliminó el trámite «${proc.nombre}».`,
  });
  write(data);
  return true;
};

export const agregarMovimientoProcedimiento = (id, datos = {}) => {
  const data = read();
  const proc = (data.procedimientos || []).find((p) => p.id === id);
  if (!proc) throw new Error("El trámite no existe.");
  exigirEn(data, "registrar", proc.tramiteId);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(datos.fecha || ""))) throw new Error("Indica la fecha del movimiento.");
  const usuario = usuarioActual(data);
  const movimiento = {
    id: uid(),
    fecha: datos.fecha,
    hora: datos.hora || "",
    usuario: usuario?.nombre || "Sistema",
    accion: String(datos.tipo || "otro"),
    tipo: String(datos.tipo || "otro"),
    dependenciaOrigen: proc.dependenciaOrigen || "Contratista",
    dependenciaDestino: proc.dependenciaDestino || "Entidad",
    numeroDocumento: String(datos.numeroDocumento || "").trim(),
    numeroRegistro: String(datos.numeroRegistro || "").trim(),
    oficina: String(datos.oficina || "").trim(),
    tipoDocumento: String(datos.tipoDocumento || "carta"),
    nota: String(datos.nota || "").trim(),
    archivoId: datos.archivoId || null,
    archivoNombre: datos.archivoNombre || "",
    registrado: new Date().toISOString(),
  };
  if (!Array.isArray(proc.movimientos)) proc.movimientos = [];
  proc.movimientos.push(movimiento);
  if (datos.estado && ESTADOS_TRAMITE.includes(datos.estado)) proc.estado = datos.estado;
  anotarHistorial(data, {
    accion: "registrar", objeto: "tramite", objetoId: id, tramiteId: proc.tramiteId,
    detalle: `Movimiento «${movimiento.tipo}» en el trámite «${proc.nombre}».`,
  });
  write(data);
  return clonar(movimiento);
};

export const listarCargosProcedimiento = (id) => {
  const data = read();
  return (data.cargos || []).filter((c) => c.procedimientoId === id);
};

export const agregarDocumentoProcedimiento = (id, meta = {}) => {
  const data = read();
  const proc = (data.procedimientos || []).find((p) => p.id === id);
  if (!proc) throw new Error("El trámite no existe.");
  exigirEn(data, "subir", proc.tramiteId);
  if (!Array.isArray(proc.documentos)) proc.documentos = [];
  proc.documentos.push({ id: uid(), ...meta, fecha: meta.fecha || hoy() });
  anotarHistorial(data, {
    accion: "subir", objeto: "tramite", objetoId: id, tramiteId: proc.tramiteId,
    detalle: `Documento interno «${meta.nombre || "sin nombre"}» en el trámite «${proc.nombre}».`,
  });
  write(data);
  return clonar(proc.documentos[proc.documentos.length - 1]);
};

export const eliminarDocumentoProcedimiento = (id, docId) => {
  const data = read();
  const proc = (data.procedimientos || []).find((p) => p.id === id);
  if (!proc) throw new Error("El trámite no existe.");
  exigirEn(data, "borrar_doc", proc.tramiteId);
  const doc = (proc.documentos || []).find((d) => d.id === docId);
  if (!doc) return false;
  if (doc.archivoId) eliminarArchivo(doc.archivoId).catch(() => {});
  proc.documentos = proc.documentos.filter((d) => d.id !== docId);
  write(data);
  return true;
};

// Eventuales y opcionales activos, con los alias anteriores (dias, habiles, base).
export const listarEventuales = (tipo) => listarEventualesCatalogo(tipo, read().catalogo).map(conAlias);

export const listarHitosOpcionales = (tipo) => listarHitosOpcionalesCatalogo(tipo, read().catalogo).map(conAlias);

// ---------- Hitos opcionales ----------
export const addHitoOpcional = (tramiteId, clave) => {
  const data = read();
  const tramite = data.tramites.find((t) => t.id === tramiteId);
  if (!tramite) return null;
  const modelo = listarHitosOpcionalesCatalogo(tramite.tipo_objeto, data.catalogo).find((h) => h.clave === clave);
  if (!modelo) return null;
  const hermanos = data.items.filter(
    (i) => i.tramite_id === tramiteId && i.seccionCodigo === modelo.etapaCodigo
  );
  const numeros = hermanos
    .map((i) => Number(String(i.codigo || "").split(".").pop()))
    .filter((n) => Number.isFinite(n));
  const consecutivo = (numeros.length ? Math.max(...numeros) : 0) + 1;
  const fechaBase = tramite.fecha_suscripcion || tramite.fecha_inicio || hoy();
  const clavePlantilla = `opcional:${clave}`;
  return addItem(tramiteId, modelo.nombre, modelo.etapaNombre, {
    codigo: `${modelo.etapaCodigo}.${consecutivo}`,
    seccionCodigo: modelo.etapaCodigo,
    seccionNombre: modelo.etapaNombre,
    tipo: "opcional",
    plantilla: clavePlantilla,
    clavePlantilla,
    docsRequeridos: [...(modelo.docs || [])],
    docCumplimiento: modelo.cumplimiento || "",
    plazoDias: modelo.plazoDias || 0,
    plazoBase: modelo.plazoBase || "inicio",
    plazoHabiles: modelo.plazoHabiles !== false,
    fecha_limite: modelo.plazoDias
      ? (modelo.plazoHabiles !== false ? sumarHabiles(fechaBase, modelo.plazoDias, data.feriados) : sumarDias(fechaBase, modelo.plazoDias))
      : "",
    norma: modelo.norma || "",
    nota: modelo.nota || "Hito opcional agregado al expediente.",
  });
};

// ---------- Periodos mensuales agregados a mano (SCTR, valorizaciones) ----------
const MESES_LARGO = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const pad2 = (n) => String(n).padStart(2, "0");

// Agrega el periodo siguiente de una sección mensual que nace solo con el primero
// (ver PERIODOS_A_MANO): el mes posterior al último que ya tiene el contrato.
export const agregarPeriodo = (tramiteId, seccionCodigo) => {
  const data = read();
  const tramite = data.tramites.find((t) => t.id === tramiteId);
  if (!tramite) return null;
  const periodos = ordenarTareas(
    data.items.filter((i) => i.tramite_id === tramiteId && i.seccionCodigo === seccionCodigo)
  );
  if (periodos.length === 0) return null;
  const ultimo = periodos[periodos.length - 1];
  const [anio, mes] = String(ultimo.periodo || "2026-01").split("-").map(Number);
  const siguiente = new Date(anio || 2026, (mes || 1) - 1 + 1, 1);
  const periodo = `${siguiente.getFullYear()}-${pad2(siguiente.getMonth() + 1)}`;
  const baseNombre = String(ultimo.nombre).replace(/\s+\d+\s+—.*$/, "");
  const numeros = periodos
    .map((i) => Number(String(i.codigo || "").split(".").pop()))
    .filter((n) => Number.isFinite(n));
  const consecutivo = (numeros.length ? Math.max(...numeros) : 0) + 1;
  const diaLimite = ultimo.diaLimite || 10;
  const clave = ultimo.clavePlantilla || ultimo.seccionCodigo;
  const plantilla = plantillaRecurrente(data, clave);
  return addItem(tramiteId, `${baseNombre} ${pad2(consecutivo)} — ${MESES_LARGO[siguiente.getMonth()]} ${siguiente.getFullYear()}`, ultimo.etapaNombre, {
    codigo: `${ultimo.seccionCodigo}.${consecutivo}`,
    seccionCodigo: ultimo.seccionCodigo,
    seccionNombre: ultimo.seccionNombre,
    etapaOrden: ultimo.etapaOrden,
    seccionOrden: ultimo.seccionOrden,
    tipo: "recurrente",
    plantilla: clave,
    clavePlantilla: clave,
    docsRequeridos: [...(plantilla?.docs || ultimo.docsRequeridos || [])],
    docCumplimiento: plantilla?.cumplimiento || ultimo.docCumplimiento || "",
    plazoDias: 0,
    plazoBase: "manual",
    plazoHabiles: true,
    diaLimite,
    frecuencia: "mensual",
    periodo,
    fecha_limite: `${periodo}-${pad2(diaLimite)}`,
    norma: ultimo.norma || "",
    nota: "Mes agregado al expediente.",
  });
};

// El SCTR de un contrato nuevo (1.2.11 en obra, 2.2.8 en consultoría) es la sección
// mensual más antigua; se conserva por compatibilidad.
export const agregarMesSCTR = (tramiteId) => {
  const tramite = read().tramites.find((t) => t.id === tramiteId);
  if (!tramite) return null;
  return agregarPeriodo(tramiteId, ambitoDe(tramite.tipo_objeto) === "obra" ? "1.2.11" : "2.2.8");
};

// ---------- Cartas fianza ----------
const PERIODOS_FIANZA = {
  mensual: { meses: 1, etiqueta: "Mes" },
  trimestral: { meses: 3, etiqueta: "Trimestre" },
  semestral: { meses: 6, etiqueta: "Semestre" },
  anual: { meses: 12, etiqueta: "Año" },
};

export const getConfigFianzas = (tramiteId) => {
  const data = read();
  return data.configFianzas?.[tramiteId] || { periodo: "anual", tipos: ["fiel_cumplimiento"] };
};

export const guardarConfigFianzas = (tramiteId, config) => {
  const data = read();
  const tramite = data.tramites.find((t) => t.id === tramiteId);
  if (!tramite) return null;
  const seccionCodigo = tramite.tipo_objeto === "Obra" ? "1.2.10" : "2.2.7";
  const seccionNombre = "Renovaciones de carta fianza";
  const etapaRef = data.items.find((i) => i.tramite_id === tramiteId && i.seccionCodigo === seccionCodigo);
  const periodo = PERIODOS_FIANZA[config.periodo] ? config.periodo : "anual";
  const tipos = Array.isArray(config.tipos) && config.tipos.length ? config.tipos : ["fiel_cumplimiento"];
  const cfg = PERIODOS_FIANZA[periodo];

  const inicio = new Date(`${tramite.fecha_inicio || hoy()}T12:00:00`);
  const fin = new Date(`${tramite.fecha_fin || tramite.fecha_inicio || hoy()}T12:00:00`);
  const totalMeses = Math.max(1, (fin.getFullYear() - inicio.getFullYear()) * 12 + (fin.getMonth() - inicio.getMonth()) + 1);
  const cantidad = Math.max(1, Math.ceil(totalMeses / cfg.meses));

  const anteriores = data.items.filter((i) => i.tramite_id === tramiteId && i.seccionCodigo === seccionCodigo);
  const documentos = anteriores.map((i) => i.documentos || []);

  const restantes = data.items.filter((i) => !(i.tramite_id === tramiteId && i.seccionCodigo === seccionCodigo));
  const plantillaFianza = plantillaRecurrente(data, seccionCodigo);
  const plantillaDocs = plantillaFianza?.docs || [
    "Carta fianza renovada", "Instrucción al banco", "Comprobante de emisión", "Carta de la entidad",
  ];
  const cumplimiento = plantillaFianza?.cumplimiento || "Carta fianza renovada";
  const etiquetas = {
    fiel_cumplimiento: "de fiel cumplimiento",
    adelanto_directo: "por adelanto directo",
    adelanto_materiales: "por adelanto de materiales",
    por_avance: "por avance",
  };
  const nuevas = [];
  let n = 0;
  for (const tipo of tipos) {
    for (let i = 0; i < Math.min(cantidad, 12); i += 1) {
      const hasta = new Date(inicio);
      hasta.setMonth(inicio.getMonth() + (i + 1) * cfg.meses);
      const limite = hasta > fin ? new Date(fin) : hasta;
      const vence = sumarDias(limite.toISOString().slice(0, 10), -15);
      nuevas.push({
        id: uid(),
        tramite_id: tramiteId,
        codigo: `${seccionCodigo}.${n + 1}`,
        nombre: `Renovación de carta fianza ${etiquetas[tipo] || tipo} — ${cfg.etiqueta} ${i + 1}`,
        etapaCodigo: etapaRef?.etapaCodigo || seccionCodigo.split(".").slice(0, 2).join("."),
        etapaNombre: etapaRef?.etapaNombre || "Inicio y aseguramiento",
        etapaOrden: etapaRef?.etapaOrden,
        seccionOrden: etapaRef?.seccionOrden,
        seccionCodigo,
        seccionNombre,
        tipo: "recurrente",
        plantilla: seccionCodigo,
        clavePlantilla: seccionCodigo,
        tipoFianza: tipo,
        estado: "Pendiente",
        responsable: "",
        fecha: "",
        fecha_limite: vence,
        observacion: "",
        docsRequeridos: [...plantillaDocs],
        documentos: documentos[n] || [],
        docCumplimiento: cumplimiento,
        plazoDias: 15,
        plazoBase: "manual",
        plazoHabiles: false,
        norma: "Ley 32069 y su Reglamento",
        nota: "Renovación programada según el periodo configurado.",
        recurrente: true,
        periodo: `${cfg.etiqueta} ${i + 1}`,
        diaLimite: 15,
        frecuencia: periodo,
      });
      n += 1;
    }
  }
  // Los hitos que sobran con la nueva configuración se eliminan. Si alguno tiene
  // documentos, es una eliminación de hitos: exige `borrar_hito`, borra los
  // archivos (versiones incluidas) y queda en el historial en la misma escritura.
  const sobrantes = anteriores.slice(nuevas.length);
  const documentosSobrantes = sobrantes.reduce((n, i) => n + (i.documentos || []).length, 0);
  if (documentosSobrantes > 0) {
    exigirEn(data, "borrar_hito", tramiteId);
    borrarArchivosDeItems(sobrantes);
    anotarHistorial(data, {
      accion: "eliminar",
      objeto: "hito",
      objetoId: sobrantes.map((i) => i.id).join(","),
      tramiteId,
      detalle: `Renovaciones de carta fianza (${tramite.codigo}): se quitaron ${sobrantes.length} hito(s) — ${sobrantes.map((i) => i.codigo).join(", ")} — con ${documentosSobrantes} documento(s)`,
    });
  }
  data.items = ordenarTareas([...restantes, ...nuevas]);
  if (!data.configFianzas || typeof data.configFianzas !== "object") data.configFianzas = {};
  data.configFianzas[tramiteId] = { periodo, tipos };
  write(data);
  return { periodo, tipos };
};

// ---------- Reordenar hitos dentro de una sección ----------
export const moverItem = (tramiteId, id, direccion) => {
  const data = read();
  const item = data.items.find((i) => i.id === id && i.tramite_id === tramiteId);
  if (!item) return false;
  const hermanos = ordenarTareas(
    data.items.filter((i) => i.tramite_id === tramiteId && i.seccionCodigo === item.seccionCodigo)
  );
  const idx = hermanos.findIndex((i) => i.id === id);
  const otro = hermanos[idx + direccion];
  if (!otro) return false;
  const codigo = item.codigo;
  item.codigo = otro.codigo;
  otro.codigo = codigo;
  data.items = ordenarTareas(data.items);
  write(data);
  return true;
};

// ---------- Resúmenes para panel y listados ----------
export const resumenTramite = (tramiteId) => {
  const tareas = listItems(tramiteId);
  const aplicables = tareas.filter((t) => t.estado !== "No aplica");
  const total = aplicables.length;
  const completados = aplicables.filter((t) => t.estado === "Completado").length;
  const observados = aplicables.filter((t) => t.estado === "Observado").length;
  let docsRequeridos = 0;
  let docsCargados = 0;
  let requisitosPendientes = 0;
  for (const t of aplicables) {
    const reqs = t.docsRequeridos || [];
    const docs = t.documentos || [];
    docsRequeridos += reqs.length;
    docsCargados += docs.length;
    requisitosPendientes += faltantes(t).length;
  }
  return {
    total,
    completados,
    observados,
    pendientes: total - completados,
    pct: total ? Math.round((completados / total) * 100) : 0,
    docsRequeridos,
    docsCargados,
    requisitosPendientes,
  };
};

// Solo tareas de los contratos que la sesión puede ver: de aquí salen los KPI,
// las alertas del Panel y la descarga de todos los archivos.
export const listAllTareas = () => {
  const data = read();
  const usuario = usuarioActual(data);
  return data.tramites
    .filter((t) => veContrato(data.permisosRoles, usuario, t.id))
    .flatMap((t) =>
      data.items
        .filter((i) => i.tramite_id === t.id)
        .map((i) => ({ ...i, tramite_codigo: t.codigo, tramite_denominacion: t.denominacion }))
    );
};

export const tareasConPlazo = () =>
  listAllTareas()
    .filter((t) => t.fecha_limite && t.estado !== "Completado" && t.estado !== "No aplica")
    .sort((a, b) => a.fecha_limite.localeCompare(b.fecha_limite));

export const estadoPlazo = (tarea) => {
  if (!tarea?.fecha_limite) return "sin-plazo";
  const dias = diasEntre(hoy(), tarea.fecha_limite);
  if (dias < 0) return "vencido";
  if (dias <= 7) return "por-vencer";
  return "vigente";
};

// Respaldo completo en JSON. Exige `respaldo` y nunca incluye las contraseñas demo.
export const exportarDatos = () => {
  const data = read();
  exigirEn(data, "respaldo");
  const copia = { ...data, usuarios: (data.usuarios || []).map(usuarioPublico) };
  return JSON.stringify(copia, null, 2);
};

export const hoyISO = hoy;
export const sumarDiasCalendario = sumarDias;
export const etapasObra = ["Contrato y expediente", "Inicio y aseguramiento", "Ejecución de obra", "Recepción y liquidación"];
export const etapasConsultoria = ["Contrato y expediente", "Inicio y equipo", "Ejecución del servicio", "Entregables y valorizaciones", "Recepción y liquidación"];


// ---------- Seguimiento por pasos ----------
// Un hito con pasos (`item.pasos`) se sigue con movimientos: hechos con fecha y
// documento. El motor (flujo.js) calcula el paso actual, los plazos y el estado, y
// aquí se guardan en el hito (`estado`, `fecha_limite`) para que el Panel y los
// listados sigan funcionando igual.
export const TIPOS_MOVIMIENTO = ["asiento", "presentado", "observado", "levantado", "conformidad", "pronunciamiento", "notificado", "archivado", "otro"];

const flujoItemEn = (data, item) =>
  (item?.pasos?.length
    ? calcularFlujo(item, (data.movimientos || []).filter((m) => m.itemId === item.id), { feriados: data.feriados, hoy: hoy() })
    : null);

const itemEn = (data, itemId) => {
  const item = data.items.find((i) => i.id === itemId);
  if (!item) throw new Error("El hito no existe.");
  return item;
};

// Al cumplirse el hito se archivan sus trámites internos. Se llama tanto desde
// el cierre manual como desde la sincronización derivada de los movimientos.
function archivarTramitesDe(data, item) {
  if (item?.estado !== "Completado") return;
  for (const proc of data.procedimientos || []) {
    if (proc.hitoId === item.id && proc.estado !== "Archivado") {
      proc.estado = "Archivado";
      anotarHistorial(data, {
        accion: "archivar", objeto: "tramite", objetoId: proc.id, tramiteId: proc.tramiteId,
        detalle: `Trámite «${proc.nombre}» archivado al cumplirse el hito ${item.codigo}.`,
      });
    }
  }
}

// Escribe en el hito lo que dice el flujo. "No aplica" no se toca; un hito
// completado conserva su última fecha límite.
function sincronizarItemEn(data, item) {
  const flujo = flujoItemEn(data, item);
  if (!flujo || item.estado === "No aplica") return flujo;
  item.estado = flujo.estado;
  if (flujo.estado === "Completado") {
    if (!item.fecha) {
      const fechas = flujo.pasos.filter((p) => p.movimiento).map((p) => p.movimiento.fecha).sort();
      item.fecha = fechas[fechas.length - 1] || hoy();
    }
    archivarTramitesDe(data, item);
  } else {
    item.fecha_limite = flujo.fechaLimite;
  }
  return flujo;
}

// Crea el movimiento dentro de una escritura que ya está abierta: lo usan
// registrarMovimiento, registrarSilencio y la mesa de partes.
export const crearMovimientoEn = (data, item, datos) => {
  exigirEn(data, "registrar", item.tramite_id);
  if (!item.pasos?.length) throw new Error("Este hito no tiene seguimiento por pasos.");
  if (!item.pasos.some((p) => p.clave === datos.pasoClave)) throw new Error("El paso no existe en este hito.");
  if (!TIPOS_MOVIMIENTO.includes(datos.tipo)) throw new Error("El tipo de movimiento no es válido.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(datos.fecha || ""))) throw new Error("Indica la fecha del movimiento.");
  const usuario = usuarioActual(data);
  if (!Array.isArray(data.movimientos)) data.movimientos = [];
  const observaciones = data.movimientos.filter((m) => m.itemId === item.id && !m.anulado && m.tipo === "observado").length;
  const movimiento = {
    id: uid(),
    tramiteId: item.tramite_id,
    itemId: item.id,
    pasoClave: datos.pasoClave,
    ciclo: observaciones + (datos.tipo === "observado" ? 1 : 0),
    tipo: datos.tipo,
    fecha: datos.fecha,
    hora: datos.hora || "",
    numeroDocumento: String(datos.numeroDocumento || "").trim(),
    asientoCO: String(datos.asientoCO || "").trim(),
    cargoId: datos.cargoId || null,
    archivoId: datos.archivoId || null,
    archivoNombre: datos.archivoNombre || "",
    nota: String(datos.nota || "").trim(),
    usuario: usuario?.nombre || "Sistema",
    usuarioId: usuario?.id || null,
    registrado: new Date().toISOString(),
  };
  data.movimientos.push(movimiento);
  sincronizarItemEn(data, item);
  return movimiento;
};

export const registrarMovimiento = (itemId, datos = {}) => {
  const data = read();
  const movimiento = crearMovimientoEn(data, itemEn(data, itemId), datos);
  write(data);
  return clonar(movimiento);
};

// Marca el movimiento como anulado (nunca se borra), recalcula el hito y deja el
// historial. Lo usan anularMovimiento y la anulación o eliminación de un cargo.
const anularMovimientoEn = (data, movimiento, razon) => {
  const usuario = usuarioActual(data);
  movimiento.anulado = true;
  movimiento.anuladoPor = usuario?.nombre || "Sistema";
  movimiento.motivoAnulacion = razon;
  const item = data.items.find((i) => i.id === movimiento.itemId);
  if (item) sincronizarItemEn(data, item);
  anotarHistorial(data, {
    accion: "anular",
    objeto: "movimiento",
    objetoId: movimiento.id,
    tramiteId: movimiento.tramiteId,
    detalle: `${item ? `${item.codigo} — ${item.nombre}` : "Hito"}: se anuló «${movimiento.tipo}» del ${movimiento.fecha}. Motivo: ${razon}`,
  });
};

export const anularMovimiento = (id, motivo) => {
  const data = read();
  const movimiento = (data.movimientos || []).find((m) => m.id === id);
  if (!movimiento) throw new Error("El movimiento no existe.");
  exigirEn(data, "corregir", movimiento.tramiteId);
  if (movimiento.anulado) throw new Error("El movimiento ya está anulado.");
  const razon = String(motivo || "").trim();
  if (!razon) throw new Error("Indica el motivo de la anulación.");
  anularMovimientoEn(data, movimiento, razon);
  write(data);
  return clonar(movimiento);
};

export const listarMovimientos = (itemId) => {
  const data = read();
  const item = data.items.find((i) => i.id === itemId);
  if (!item || !veContrato(data.permisosRoles, usuarioActual(data), item.tramite_id)) return [];
  return clonar((data.movimientos || [])
    .filter((m) => m.itemId === itemId)
    .sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || String(a.registrado).localeCompare(String(b.registrado))));
};

export const flujoDeItem = (itemId) => {
  const data = read();
  const item = data.items.find((i) => i.id === itemId);
  if (!item || !veContrato(data.permisosRoles, usuarioActual(data), item.tramite_id)) return null;
  const flujo = flujoItemEn(data, item);
  return flujo ? clonar(flujo) : null;
};

// La plantilla del catálogo de un hito, si tiene pasos definidos.
const plantillaConPasosEn = (data, item) => {
  const tramite = data.tramites.find((t) => t.id === item.tramite_id);
  const ubicada = ubicarPlantillaDeItem(data.catalogo, tramite, item);
  return ubicada && (ubicada.plantilla.pasos || []).length ? ubicada : null;
};

// Para mostrar "Activar seguimiento por pasos" solo donde el catálogo lo permite.
export const pasosDisponibles = (itemId) => {
  const data = read();
  const item = data.items.find((i) => i.id === itemId);
  return Boolean(item && !item.pasos?.length && item.estado !== "Completado" && plantillaConPasosEn(data, item));
};

// Copia a un hito existente los pasos que su plantilla tiene hoy en el catálogo.
export const activarPasos = (itemId) => {
  const data = read();
  const item = itemEn(data, itemId);
  exigirEn(data, "estado", item.tramite_id);
  if (item.pasos?.length) throw new Error("Este hito ya tiene seguimiento por pasos.");
  if (item.estado === "Completado") throw new Error("Un hito completado no puede pasar a seguimiento por pasos.");
  const ubicada = plantillaConPasosEn(data, item);
  if (!ubicada) throw new Error("Este hito no tiene pasos definidos en el catálogo.");
  item.pasos = instanciarPasos(ubicada.plantilla.pasos, item.tipo === "eventual" ? "" : item.fecha_limite);
  item.plazoLevantamiento = ubicada.plantilla.plazoLevantamiento || null;
  sincronizarItemEn(data, item);
  anotarHistorial(data, {
    accion: "editar",
    objeto: "hito",
    objetoId: item.id,
    tramiteId: item.tramite_id,
    detalle: `Seguimiento por pasos activado en ${item.codigo} — ${item.nombre}.`,
  });
  write(data);
  return clonar(item);
};

// La entidad no se pronunció a tiempo y el usuario confirma el silencio positivo.
// Nada se aprueba solo: esta acción la ejecuta una persona (§5.9 regla 8).
export const registrarSilencio = (itemId) => {
  const data = read();
  const item = itemEn(data, itemId);
  exigirEn(data, "registrar", item.tramite_id);
  const flujo = flujoItemEn(data, item);
  if (!flujo?.silencioVencido) throw new Error("El plazo de la entidad todavía no vence.");
  const paso = flujo.pasos[flujo.actual];
  const movimiento = crearMovimientoEn(data, item, {
    pasoClave: paso.clave,
    tipo: "pronunciamiento",
    fecha: sumarDias(paso.fechaLimite, 1),
    nota: "Aprobado por silencio positivo",
  });
  write(data);
  return clonar(movimiento);
};

// ---------- Alertas del Panel (§5.6) ----------
// Se calculan al momento, solo para los roles con `alertas` y sobre los contratos
// que el usuario ve. Cuatro grupos:
//   te_toca            paso del contratista que vence pronto o ya venció
//   otra_parte         paso de la supervisión o la entidad vencido sin respuesta
//   sin_pasos          hitos con una sola fecha límite (comportamiento anterior)
//   plazo_sin_definir  pasos de la otra parte sin plazo (solo quien edita el catálogo)
const ORDEN_GRUPOS = ["te_toca", "otra_parte", "sin_pasos", "plazo_sin_definir"];
const NOMBRE_PARTE = { supervision: "Supervisión", entidad: "Entidad" };
const nombreParte = (paso) => {
  const base = NOMBRE_PARTE[paso.responsable] || "La otra parte";
  const area = paso.responsable === "entidad" ? ROTULO_AREA_ENTIDAD[paso.area] : null;
  return area ? `${base} · ${area}` : base;
};

const textoDias = (dias) => (dias === 0 ? "vence hoy" : dias > 0 ? `vence en ${dias} día(s)` : `venció hace ${Math.abs(dias)} día(s)`);
const fechaCorta = (iso) => {
  const [anio, mes, dia] = String(iso).split("-");
  return `${dia}/${mes}/${anio}`;
};

export const alertasPanel = (hoyIso = hoy()) => {
  const data = read();
  if (!puedeEn(data, "alertas")) return [];
  const usuario = usuarioActual(data);
  const veCatalogo = puedeEn(data, "catalogo");
  const tramites = new Map(data.tramites.map((t) => [t.id, t]));
  const alertas = [];
  let sinPlazoDefinir = 0;

  for (const item of data.items) {
    if (item.estado === "Completado" || item.estado === "No aplica") continue;
    const tramite = tramites.get(item.tramite_id);
    if (!tramite || !veContrato(data.permisosRoles, usuario, tramite.id)) continue;
    const prefijo = `${tramite.codigo} · ${item.codigo} ${item.nombre}`;
    const url = `/tramite/${tramite.id}?tarea=${item.id}`;

    if (!item.pasos?.length) {
      if (!item.fecha_limite) continue;
      const dias = diasEntre(hoyIso, item.fecha_limite);
      if (dias < 0) {
        const silencio = item.silencioPositivo ? "Posible silencio positivo: " : "";
        alertas.push({ grupo: "sin_pasos", nivel: "rojo", dias, url, texto: `${silencio}${prefijo}: plazo vencido hace ${Math.abs(dias)} día(s).` });
      } else if (dias <= 7) {
        alertas.push({ grupo: "sin_pasos", nivel: "ambar", dias, url, texto: `${prefijo}: ${textoDias(dias)}.` });
      }
      continue;
    }

    const flujo = calcularFlujo(item, (data.movimientos || []).filter((m) => m.itemId === item.id), { feriados: data.feriados, hoy: hoyIso });
    if (flujo.actual < 0) continue;
    const paso = flujo.pasos[flujo.actual];
    const limite = flujo.observado ? flujo.levantamientoLimite : paso.fechaLimite;
    const aCargoContratista = flujo.observado || paso.responsable === "contratista";

    if (!aCargoContratista && Number(paso.plazoDias) === 0) sinPlazoDefinir += 1;
    if (!limite) continue;
    const dias = diasEntre(hoyIso, limite);

    if (aCargoContratista) {
      const ventana = Math.max(0, ...(paso.alertas?.length ? paso.alertas : [5]));
      if (dias <= ventana) {
        const texto = flujo.observado ? `Levantar observaciones de «${paso.nombre}»` : paso.nombre;
        alertas.push({ grupo: "te_toca", nivel: dias < 0 ? "rojo" : "ambar", dias, url, texto: `${prefijo}: ${texto} ${textoDias(dias)}.` });
      }
    } else if (dias < 0) {
      const texto = flujo.silencioVencido
        ? `Posible aprobación por silencio: la entidad no se pronunció; plazo vencido el ${fechaCorta(limite)} (hace ${Math.abs(dias)} días).`
        : `${nombreParte(paso)} sin respuesta: ${paso.nombre} venció hace ${Math.abs(dias)} día(s).`;
      alertas.push({ grupo: "otra_parte", nivel: "rojo", dias, url, texto: `${prefijo}: ${texto}` });
    }
  }

  if (veCatalogo && sinPlazoDefinir > 0) {
    alertas.push({
      grupo: "plazo_sin_definir",
      nivel: "ambar",
      dias: 0,
      url: "/catalogo",
      texto: `${sinPlazoDefinir} paso(s) de la supervisión o la entidad no tienen plazo definido y no generan alerta. Defínelos en el catálogo.`,
    });
  }

  return alertas.sort((a, b) => ORDEN_GRUPOS.indexOf(a.grupo) - ORDEN_GRUPOS.indexOf(b.grupo) || a.dias - b.dias);
};

// ---------- Bandeja de tareas accionables del Panel ----------
// Cada hito con pasos aporta una única tarea: el paso actual. Sirve de bandeja
// para el usuario que tiene `registrar` y actúa sobre ese contrato.
export const tareasPanel = (hoyIso = hoy()) => {
  const data = read();
  const usuario = usuarioActual(data);
  if (!usuario || !puedeEn(data, "registrar")) return [];
  const tramites = new Map(data.tramites.map((t) => [t.id, t]));
  const tareas = [];
  for (const item of data.items) {
    if (item.estado === "Completado" || item.estado === "No aplica" || !item.pasos?.length) continue;
    const tramite = tramites.get(item.tramite_id);
    if (!tramite || !veContrato(data.permisosRoles, usuario, tramite.id)) continue;
    const flujo = calcularFlujo(item, (data.movimientos || []).filter((m) => m.itemId === item.id), { feriados: data.feriados, hoy: hoyIso });
    if (flujo.actual < 0) continue;
    const paso = flujo.pasos[flujo.actual];
    const limite = flujo.observado ? flujo.levantamientoLimite : paso.fechaLimite;
    const dias = limite ? diasEntre(hoyIso, limite) : null;
    tareas.push({
      tramiteId: tramite.id,
      tramiteCodigo: tramite.codigo,
      itemId: item.id,
      itemCodigo: item.codigo,
      itemNombre: item.nombre,
      prefijo: `${tramite.codigo} · ${item.codigo} ${item.nombre}`,
      pasoClave: paso.clave,
      pasoNombre: paso.nombre,
      responsable: paso.responsable,
      area: paso.responsable === "entidad" ? (paso.area || "") : "",
      responsableTexto: paso.responsable === "entidad"
        ? `Entidad · ${ROTULO_AREA_ENTIDAD[paso.area] || "sin área"}`
        : (paso.responsable === "supervision" ? "Supervisión" : "Contratista"),
      estado: flujo.estado,
      observado: flujo.observado,
      silencioVencido: flujo.silencioVencido,
      fechaLimite: limite || "",
      dias,
      url: `/tramite/${tramite.id}?tarea=${item.id}`,
    });
  }
  return tareas.sort((a, b) => {
    const da = a.dias === null ? 9999 : a.dias;
    const db = b.dias === null ? 9999 : b.dias;
    return da - db || a.prefijo.localeCompare(b.prefijo);
  });
};

// ---------- Mesa de partes (§5.7) ----------
// Cada cargo es el sello de recepción de un documento presentado. Va ligado a un
// contrato y, si corresponde, a un paso del trámite: en ese caso crea el movimiento
// «presentado» con la fecha de recepción y hace avanzar el flujo.
const fechaIso = (texto) => /^\d{4}-\d{2}-\d{2}$/.test(String(texto || ""));

export const registrarCargo = (datos = {}) => {
  const data = read();
  const tramiteId = datos.tramiteId || null;
  exigirEn(data, "registrar", tramiteId || undefined);
  if (!fechaIso(datos.fecha)) throw new Error("Indica la fecha de recepción.");
  const entidad = String(datos.entidad || "").trim();
  const numeroRegistro = String(datos.numeroRegistro || "").trim();
  const asunto = String(datos.asunto || "").trim();
  if (!entidad) throw new Error("Indica la entidad.");
  if (!numeroRegistro) throw new Error("Indica el número de registro del cargo.");
  if (!asunto) throw new Error("Indica el asunto.");
  const tipoDocumento = TIPOS_DOCUMENTO.includes(datos.tipoDocumento) ? datos.tipoDocumento : "carta";

  const tramite = tramiteId ? data.tramites.find((t) => t.id === tramiteId) : null;
  if (tramiteId && !tramite) throw new Error("El contrato no existe.");
  const procedimiento = datos.procedimientoId
    ? (data.procedimientos || []).find((p) => p.id === datos.procedimientoId)
    : null;
  if (datos.procedimientoId && (!procedimiento || procedimiento.tramiteId !== tramiteId)) {
    throw new Error("El trámite no pertenece al contrato elegido.");
  }
  const itemId = datos.itemId || procedimiento?.hitoId || null;
  const item = itemId ? data.items.find((i) => i.id === itemId) : null;
  if (itemId && (!item || item.tramite_id !== tramiteId)) throw new Error("El hito no pertenece al contrato elegido.");

  // Emisor: la empresa o el consorcio de un contrato.
  let emisor = "empresa";
  let emisorNombre = data.empresa?.razonSocial || "Empresa propia";
  if (datos.emisor && datos.emisor !== "empresa") {
    const contrato = data.tramites.find((t) => t.id === datos.emisor && t.ejecutor?.tipo === "consorcio");
    if (!contrato) throw new Error("El consorcio emisor no existe.");
    emisor = contrato.id;
    emisorNombre = contrato.ejecutor.nombre || "Consorcio";
  }

  const usuario = usuarioActual(data);
  const cargo = {
    id: uid(),
    fecha: datos.fecha,
    hora: datos.hora || "",
    entidad,
    oficina: String(datos.oficina || "").trim(),
    numeroRegistro,
    asunto,
    tipoDocumento,
    numeroDocumento: String(datos.numeroDocumento || "").trim(),
    emisor,
    emisorNombre,
    presentadoPor: String(datos.presentadoPor || "").trim(),
    tramiteId,
    procedimientoId: procedimiento?.id || null,
    itemId: item?.id || null,
    hitoCodigo: item ? item.codigo : "",
    pasoClave: datos.pasoClave || null,
    movimientoId: null,
    archivoCargoId: datos.archivoCargoId || null,
    archivoCargoNombre: datos.archivoCargoNombre || "",
    registradoPor: usuario?.id || null,
    registradoPorNombre: usuario?.nombre || "Sistema",
    registrado: new Date().toISOString(),
  };

  if (item && cargo.pasoClave) {
    const movimiento = crearMovimientoEn(data, item, {
      pasoClave: cargo.pasoClave,
      tipo: "presentado",
      fecha: cargo.fecha,
      hora: cargo.hora,
      numeroDocumento: cargo.numeroDocumento,
      cargoId: cargo.id,
      archivoId: cargo.archivoCargoId,
      archivoNombre: cargo.archivoCargoNombre,
      nota: `Cargo ${numeroRegistro} — ${entidad}`,
    });
    cargo.movimientoId = movimiento.id;
  }
  if (!Array.isArray(data.cargos)) data.cargos = [];
  data.cargos.push(cargo);
  write(data);
  return clonar(cargo);
};

const cargoEn = (data, id) => {
  const cargo = (data.cargos || []).find((c) => c.id === id);
  if (!cargo) throw new Error("El cargo no existe.");
  return cargo;
};

export const anularCargo = (id, motivo) => {
  const data = read();
  const cargo = cargoEn(data, id);
  exigirEn(data, "corregir", cargo.tramiteId || undefined);
  if (cargo.anulado) throw new Error("El cargo ya está anulado.");
  const razon = String(motivo || "").trim();
  if (!razon) throw new Error("Indica el motivo de la anulación.");
  const usuario = usuarioActual(data);
  cargo.anulado = true;
  cargo.anuladoPor = usuario?.nombre || "Sistema";
  cargo.motivoAnulacion = razon;
  const movimiento = cargo.movimientoId ? (data.movimientos || []).find((m) => m.id === cargo.movimientoId) : null;
  if (movimiento && !movimiento.anulado) anularMovimientoEn(data, movimiento, `Cargo anulado: ${razon}`);
  anotarHistorial(data, {
    accion: "anular",
    objeto: "cargo",
    objetoId: id,
    tramiteId: cargo.tramiteId || undefined,
    detalle: `Cargo ${cargo.numeroRegistro} (${cargo.entidad}, ${cargo.fecha}) anulado. Motivo: ${razon}`,
  });
  write(data);
  return clonar(cargo);
};

// Eliminación definitiva: requiere `borrar_doc`, borra el sello escaneado y deja
// el historial. El movimiento vinculado se anula, no se borra.
export const eliminarCargo = (id) => {
  const data = read();
  const cargo = cargoEn(data, id);
  exigirEn(data, "borrar_doc", cargo.tramiteId || undefined);
  const movimiento = cargo.movimientoId ? (data.movimientos || []).find((m) => m.id === cargo.movimientoId) : null;
  if (movimiento && !movimiento.anulado) anularMovimientoEn(data, movimiento, "Cargo eliminado");
  data.cargos = data.cargos.filter((c) => c.id !== id);
  anotarHistorial(data, {
    accion: "eliminar",
    objeto: "cargo",
    objetoId: id,
    tramiteId: cargo.tramiteId || undefined,
    detalle: `Cargo ${cargo.numeroRegistro} (${cargo.entidad}, ${cargo.fecha}) eliminado.`,
  });
  write(data);
  if (cargo.archivoCargoId) eliminarArchivo(cargo.archivoCargoId).catch(() => {});
  return true;
};

// Filtros: desde y hasta (fecha de recepción), tramiteId, entidad (parte del
// nombre), emisor ("empresa" o id de un contrato en consorcio) y texto libre.
export const listarCargos = (filtros = {}) => {
  const data = read();
  const usuario = usuarioActual(data);
  const buscar = String(filtros.texto || "").trim().toLowerCase();
  const entidad = String(filtros.entidad || "").trim().toLowerCase();
  const lista = cargosVisibles(data.cargos || [], usuario, data.permisosRoles)
    .filter((c) => (!filtros.desde || c.fecha >= filtros.desde)
      && (!filtros.hasta || c.fecha <= filtros.hasta)
      && (!filtros.tramiteId || c.tramiteId === filtros.tramiteId)
      && (!filtros.emisor || c.emisor === filtros.emisor)
      && (!entidad || c.entidad.toLowerCase().includes(entidad))
      && (!buscar || [c.asunto, c.numeroRegistro, c.numeroDocumento, c.oficina, c.presentadoPor, c.entidad, c.hitoCodigo]
        .some((v) => String(v || "").toLowerCase().includes(buscar))));
  return clonar(lista.sort((a, b) =>
    b.fecha.localeCompare(a.fecha) || String(b.hora).localeCompare(String(a.hora)) || String(b.registrado).localeCompare(String(a.registrado))));
};
