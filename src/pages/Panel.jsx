import React from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  listTramites, listItems, resumenTramite, alertasPanel, tareasPanel, hoyISO, puede, nombreEjecutor, getSession,
} from "../lib/store.js";
import { diasEntre, saludoPorHora } from "../lib/fechas.js";
import { usePlegado } from "../components/Plegable.jsx";
import { GrupoTablero, Tablero, FilaTablero, EstadoCelda } from "../components/tablero/index.js";

const COLUMNAS_PANEL = "minmax(0,1fr) 110px 80px";

// Plazo de una tarea del Panel como celda de estado.
const plazoTarea = (t) => {
  if (t.dias === null || t.dias === undefined) return { texto: "Sin plazo", color: "gris" };
  if (t.dias < 0) return { texto: "Vencida", color: "rojo" };
  if (t.dias === 0) return { texto: "Vence hoy", color: "ambar" };
  return { texto: `En ${t.dias} día(s)`, color: "ambar" };
};

// Grupo de alertas del Panel: se contrae y recuerda cómo lo dejaste (una vez por categoría).
function GrupoAlertas({ grupo, titulo, color, lista, navigate }) {
  const [abierto, alternar] = usePlegado(true, `panel-alertas-${grupo}`);
  const detenerClic = (e) => e.stopPropagation();
  return (
    <GrupoTablero nombre={titulo} color={color} resumen={`${lista.length}`} plegado={!abierto} onAlternar={alternar}>
      <Tablero columnas={COLUMNAS_PANEL}>
        {lista.slice(0, 6).map((a, i) => {
          const colorFila = a.nivel === "rojo" ? "rojo" : "ambar";
          return (
            <FilaTablero key={i} color={colorFila} onAbrir={() => navigate(a.url)}>
              <div className="tb-celda principal">{a.texto}</div>
              <div className="tb-celda centro">
                <EstadoCelda texto={a.nivel === "rojo" ? "Urgente" : "Atención"} color={colorFila} />
              </div>
              <div className="tb-celda centro solo-pc"><Link className="btn mini" to={a.url} onClick={detenerClic}>Abrir</Link></div>
            </FilaTablero>
          );
        })}
      </Tablero>
      {lista.length > 6 && <div className="ref">Hay {lista.length - 6} más en esta categoría.</div>}
    </GrupoTablero>
  );
}


const fmt = (n) => new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN", maximumFractionDigits: 0 }).format(n || 0);
const fecha = (f) => (f ? new Date(`${f}T12:00:00`).toLocaleDateString("es-PE", { day: "2-digit", month: "short", year: "numeric" }) : "—");

export default function Panel() {
  const navigate = useNavigate();
  const detenerClic = (e) => e.stopPropagation();
  // Las alertas de vencimiento son para los roles con `alertas`, y solo sobre los
  // contratos que el usuario ve (listTramites y tareasConPlazo ya filtran).
  const verAlertas = puede("alertas");
  const tramites = listTramites();
  const resumenes = new Map(tramites.map((t) => [t.id, resumenTramite(t.id)]));
  const pendientes = [...resumenes.values()].reduce((n, r) => n + r.pendientes, 0);
  const docsPendientes = [...resumenes.values()].reduce((n, r) => n + r.requisitosPendientes, 0);
  const eventuales = tramites.reduce(
    (n, t) => n + listItems(t.id).filter((i) => i.tipo === "eventual" && i.estado !== "Completado").length,
    0
  );

  // Las alertas ya vienen calculadas, agrupadas y ordenadas por el store (§5.6).
  const alertas = verAlertas ? alertasPanel() : [];
  const tareas = verAlertas ? tareasPanel() : [];
  for (const t of verAlertas ? tramites : []) {
    const dias = t.fecha_fin ? diasEntre(hoyISO(), t.fecha_fin) : null;
    if (dias !== null && dias >= 0 && dias <= 30) {
      alertas.push({ grupo: "contrato", nivel: "ambar", texto: `Ejecución de ${t.codigo} termina en ${dias} día(s).`, url: `/tramite/${t.id}` });
    }
  }
  const GRUPOS = [
    ["te_toca", "Te toca", "violeta"],
    ["otra_parte", "Plazo vencido de la otra parte", "rojo"],
    ["sin_pasos", "Otros hitos", "azul"],
    ["plazo_sin_definir", "Plazos por definir", "gris"],
    ["contrato", "Contratos por terminar", "naranja"],
  ];

  // La tarjeta de alertas se contrae y se expande (y recuerda cómo la dejaste).
  const [alertasAbiertas, alternarAlertas] = usePlegado(true, "panel-alertas");

  const recientes = tramites.slice(0, 5);
  const primerNombre = (getSession()?.nombre || "").trim().split(/\s+/)[0];
  const saludo = `${saludoPorHora(new Date().getHours())}${primerNombre ? `, ${primerNombre}` : ""}`;

  return (
    <div>
      <div className="vista-encabezado">
        <div>
          <div className="eyebrow">Seguimiento documentario bajo Ley 32069</div>
          <h2>{saludo}</h2>
          <p>Esto es lo que necesita tu atención hoy.</p>
        </div>
        <Link to="/tramites" className="btn primario">Abrir contratos</Link>
      </div>

      <div className="kpis">
        <div className="kpi azul"><div className="kpi-ico azul" aria-hidden="true">CT</div><div><div className="valor">{tramites.length}</div><div className="rotulo">Contratos registrados</div></div></div>
        <div className="kpi violeta"><div className="kpi-ico violeta" aria-hidden="true">HI</div><div><div className="valor">{pendientes}</div><div className="rotulo">Hitos pendientes</div></div></div>
        <div className="kpi ambar"><div className="kpi-ico ambar" aria-hidden="true">RQ</div><div><div className="valor">{docsPendientes}</div><div className="rotulo">Requisitos sin archivo</div></div></div>
        {verAlertas && (
          <div className="kpi rojo"><div className="kpi-ico rojo" aria-hidden="true">AL</div><div><div className="valor">{alertas.length}</div><div className="rotulo">Alertas de plazo</div></div></div>
        )}
      </div>

      <div className="grid-2">
        {verAlertas && (
        <div className="tarjeta">
          <div className="tarjeta-cab">
            <h3>Tareas por hacer</h3>
            {tareas.length > 0 && <span className="badge violeta">{tareas.length}</span>}
          </div>
          <div className="cuerpo">
            {tareas.length === 0 && <div className="vacio">No hay pasos pendientes a tu cargo.</div>}
            {tareas.length > 0 && (
              <Tablero columnas={COLUMNAS_PANEL}>
                {tareas.slice(0, 8).map((t) => {
                  const plazo = plazoTarea(t);
                  return (
                    <FilaTablero key={t.itemId} color={t.dias !== null && t.dias < 0 ? "rojo" : "ambar"} onAbrir={() => navigate(t.url)}>
                      <div className="tb-celda principal">
                        <strong>{t.pasoNombre}</strong>
                        <div className="ref">{t.prefijo} · {t.responsableTexto}{t.fechaLimite ? ` · vence ${fecha(t.fechaLimite)}` : ""}</div>
                        {t.observado && <div className="ref">Observación pendiente de levantamiento.</div>}
                        {t.silencioVencido && <div className="ref">Posible aprobación por silencio positivo.</div>}
                      </div>
                      <div className="tb-celda centro"><EstadoCelda texto={plazo.texto} color={plazo.color} /></div>
                      <div className="tb-celda centro solo-pc"><Link className="btn mini" to={t.url} onClick={detenerClic}>Abrir</Link></div>
                    </FilaTablero>
                  );
                })}
              </Tablero>
            )}
            {tareas.length > 8 && <div className="ref">Hay {tareas.length - 8} tareas más.</div>}
          </div>
        </div>
        )}
        {verAlertas && (
        <div className="tarjeta">
          <button type="button" className="tarjeta-cab tarjeta-toggle" aria-expanded={alertasAbiertas} onClick={alternarAlertas}>
            <h3>Alertas y vencimientos</h3>
            <span className="tarjeta-cab-lado">
              {eventuales > 0 && <span className="badge violeta">{eventuales} hito(s) eventual(es)</span>}
              <span className={`badge ${alertas.length ? "rojo" : "verde"}`}>{alertas.length === 0 ? "Sin alertas" : `${alertas.length} alerta(s)`}</span>
            </span>
            <span className="plegable-flecha" aria-hidden="true" />
          </button>
          <div className="cuerpo" hidden={!alertasAbiertas}>
            {alertas.length === 0 && <div className="vacio">No hay plazos próximos ni vencidos.</div>}
            {GRUPOS.map(([grupo, titulo, colorGrupo]) => {
              const lista = alertas.filter((a) => a.grupo === grupo);
              if (lista.length === 0) return null;
              return (
                <GrupoAlertas key={grupo} grupo={grupo} titulo={titulo} color={colorGrupo} lista={lista} navigate={navigate} />
              );
            })}
          </div>
        </div>
        )}

        <div className="tarjeta">
          <div className="tarjeta-cab"><h3>Ficha de contratos</h3></div>
          <div className="cuerpo">
            {recientes.length === 0 && <div className="vacio">No hay contratos registrados.</div>}
            {recientes.map((t) => (
              <Link to={`/tramite/${t.id}`} key={t.id} className="fila-tramite">
                <div className="fila-principal">
                  <div className="codigo">{t.codigo}</div>
                  <strong>{t.denominacion}</strong>
                  <div className="ref">{t.entidad} · {nombreEjecutor(t)}</div>
                </div>
                <div className="fila-lado">
                  <span className="badge azul">{t.tipo_objeto}</span>
                  <span className="monto">{fmt(t.monto)}</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>

      <div className="tarjeta">
        <div className="tarjeta-cab"><h3>Avance de expedientes</h3></div>
        <div className="cuerpo">
          {tramites.map((t) => {
            const r = resumenes.get(t.id) || { total: 0, completados: 0, pct: 0, requisitosPendientes: 0 };
            const dias = t.fecha_fin ? diasEntre(hoyISO(), t.fecha_fin) : null;
            return (
              <div key={t.id} className="progreso-fila">
                <div className="progreso-datos">
                  <Link to={`/tramite/${t.id}`}><strong>{t.codigo}</strong></Link>
                  <span className="ref">{t.denominacion}</span>
                  {dias === null
                    ? <span className="badge gris">Sin fecha de fin</span>
                    : <span className={`badge ${dias < 0 ? "rojo" : dias <= 30 ? "ambar" : "verde"}`}>
                        {dias < 0 ? "Plazo vencido" : `Vence en ${dias} días`}
                      </span>}
                  {r.requisitosPendientes > 0 && <span className="badge ambar">{r.requisitosPendientes} docs. pendientes</span>}
                </div>
                <div className="barra"><div className="barra-fill" style={{ width: `${r.pct}%` }} /></div>
                <div className="progreso-pie"><span>{r.completados}/{r.total} hitos</span><span>{r.pct}%</span></div>
              </div>
            );
          })}
          {tramites.length === 0 && <div className="vacio">No hay contratos registrados.</div>}
        </div>
      </div>
    </div>
  );
}
