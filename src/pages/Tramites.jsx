import React, { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { listTramites, createTramite, resumenTramite, nombreEjecutor, puede, hoyISO } from "../lib/store.js";
import { diasEntre } from "../lib/fechas.js";
import { agruparContratosPorEstado, avataresEjecutor } from "../lib/tablero.js";
import { colorEstadoContrato } from "../lib/estados.js";
import { GrupoTablero, Tablero, FilaTablero, EstadoCelda, Avatar } from "../components/tablero/index.js";
import EjecutorForm from "../components/EjecutorForm.jsx";

const fmt = (n) => new Intl.NumberFormat("es-PE", { style: "currency", currency: "PEN", maximumFractionDigits: 0 }).format(n || 0);
const fecha = (f) => (f ? new Date(`${f}T12:00:00`).toLocaleDateString("es-PE") : "—");

const inicial = {
  codigo: "", denominacion: "", entidad: "Municipalidad Distrital de San Jerónimo",
  ejecutor: { tipo: "empresa" }, tipo_objeto: "Obra", area: "Infraestructura", monto: "",
  fecha_suscripcion: "", fecha_inicio: "", fecha_fin: "", estado: "En ejecución",
};

const esConsorcio = (t) => t.ejecutor?.tipo === "consorcio";

const COLUMNAS = "minmax(0,2.6fr) 130px 120px minmax(120px,1.2fr) 110px 80px";
const ENCABEZADOS = ["Contrato", "Estado", "Ejecutor", "Expediente", "Fin", ""];

// El fin de ejecución se marca en rojo si venció y en ámbar si vence en 30 días o menos,
// salvo que el contrato ya esté recepcionado o liquidado.
const claseFin = (t) => {
  if (!t.fecha_fin || t.estado === "Recepcionado" || t.estado === "Liquidado") return "";
  const dias = diasEntre(hoyISO(), t.fecha_fin);
  if (dias < 0) return "texto-rojo";
  return dias <= 30 ? "texto-ambar" : "";
};

export default function Tramites() {
  const puedeCrear = puede("crear");
  const [tramites, setTramites] = useState(listTramites());
  const [buscar, setBuscar] = useState("");
  const [estado, setEstado] = useState("Todos");
  // "todos" | "empresa" | "consorcios" | "c:<nombre del consorcio>"
  const [ejecutorFiltro, setEjecutorFiltro] = useState("todos");
  // "estado" (por defecto) o "ninguno".
  const [agrupar, setAgrupar] = useState("estado");
  const [mostrarForm, setMostrarForm] = useState(false);
  const [form, setForm] = useState(inicial);
  const [error, setError] = useState("");
  const navigate = useNavigate();

  // Nombre visible del ejecutor de cada contrato, calculado una vez por lista.
  const nombres = useMemo(() => new Map(tramites.map((t) => [t.id, nombreEjecutor(t)])), [tramites]);
  const consorcios = useMemo(
    () => [...new Set(tramites.filter(esConsorcio).map((t) => nombres.get(t.id)))].sort((a, b) => a.localeCompare(b, "es")),
    [tramites, nombres]
  );

  const coincideEjecutor = (t) => {
    if (ejecutorFiltro === "todos") return true;
    if (ejecutorFiltro === "empresa") return !esConsorcio(t);
    if (ejecutorFiltro === "consorcios") return esConsorcio(t);
    return esConsorcio(t) && `c:${nombres.get(t.id)}` === ejecutorFiltro;
  };

  const filtrados = tramites.filter((t) => {
    const integrantes = (t.ejecutor?.integrantes || []).map((i) => i.razonSocial).join(" ");
    const texto = `${t.codigo} ${t.denominacion} ${t.entidad} ${nombres.get(t.id)} ${integrantes}`.toLowerCase();
    return texto.includes(buscar.toLowerCase()) && (estado === "Todos" || t.estado === estado) && coincideEjecutor(t);
  });

  const guardar = (e) => {
    e.preventDefault();
    if (!puedeCrear) return;
    if (!form.codigo.trim() || !form.denominacion.trim()) {
      setError("El código y la denominación son obligatorios.");
      return;
    }
    const t = createTramite(form);
    setTramites(listTramites());
    setMostrarForm(false);
    setForm(inicial);
    setError("");
    navigate(`/tramite/${t.id}`);
  };

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  // Una fila del tablero: tocarla abre el contrato. El enlace del código y el botón Abrir
  // detienen el clic para no navegar dos veces.
  const fila = (t, color) => {
    const r = resumenTramite(t.id);
    const { avatares, extra } = avataresEjecutor(t, nombres.get(t.id));
    const detenerClic = (e) => e.stopPropagation();
    return (
      <FilaTablero key={t.id} color={color} onAbrir={() => navigate(`/tramite/${t.id}`)}>
        <div className="tb-celda principal">
          <Link className="codigo-link" to={`/tramite/${t.id}`} onClick={detenerClic}>{t.codigo}</Link>
          <div className="celda-principal">{t.denominacion}</div>
          <div className="ref">{t.entidad} · {fmt(t.monto)}</div>
        </div>
        <div className="tb-celda centro">
          <EstadoCelda texto={t.estado || "Sin estado"} color={colorEstadoContrato(t.estado)} />
        </div>
        <div className="tb-celda centro fila-h">
          <div className="avatares">
            {avatares.map((a, i) => <Avatar key={i} texto={a.texto} titulo={a.titulo} />)}
            {extra > 0 && <span className="avatares-extra">+{extra}</span>}
          </div>
          <div className="ref solo-movil">{nombres.get(t.id)}</div>
        </div>
        <div className="tb-celda centro">
          <div className="avance-tabla">
            <div className="barra"><div className="barra-fill" style={{ width: `${r.pct}%` }} /></div>
            <span>{r.completados}/{r.total} · {r.pct}%</span>
          </div>
          <div className="ref">{r.docsCargados} archivo(s) · {r.requisitosPendientes} pendiente(s)</div>
        </div>
        <div className={`tb-celda centro ${claseFin(t)}`}>
          <span><span className="solo-movil">Fin </span>{fecha(t.fecha_fin)}</span>
        </div>
        <div className="tb-celda centro solo-pc">
          <Link className="btn mini" to={`/tramite/${t.id}`} onClick={detenerClic}>Abrir</Link>
        </div>
      </FilaTablero>
    );
  };

  const grupos = agrupar === "estado" ? agruparContratosPorEstado(filtrados) : [];

  return (
    <div>
      <div className="vista-encabezado">
        <div>
          <div className="eyebrow">Registro de expedientes</div>
          <h2>Contratos de ejecución</h2>
          <p>Cada contrato abre un expediente numerado con hitos, plazos y documentos.</p>
        </div>
        {puedeCrear && <button className="btn primario" onClick={() => setMostrarForm(true)}>+ Nuevo contrato</button>}
      </div>

      <div className="tarjeta">
        <div className="barra-filtros">
          <input placeholder="Buscar por código, denominación o ejecutor…" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
          <select value={estado} onChange={(e) => setEstado(e.target.value)}>
            <option>Todos</option>
            <option>En ejecución</option>
            <option>Suscrito</option>
            <option>Recepcionado</option>
            <option>Liquidado</option>
            <option>Paralizado</option>
          </select>
          <select value={ejecutorFiltro} onChange={(e) => setEjecutorFiltro(e.target.value)} aria-label="Filtrar por ejecutor">
            <option value="todos">Todos los ejecutores</option>
            <option value="empresa">Empresa propia</option>
            <option value="consorcios">Todos los consorcios</option>
            {consorcios.map((nombre) => <option key={nombre} value={`c:${nombre}`}>{nombre}</option>)}
          </select>
          <select value={agrupar} onChange={(e) => setAgrupar(e.target.value)} aria-label="Agrupar contratos">
            <option value="estado">Agrupar: Estado</option>
            <option value="ninguno">Sin agrupar</option>
          </select>
          <span className="contador">{filtrados.length} resultado(s)</span>
        </div>
      </div>

      {filtrados.length === 0 && (
        <div className="tarjeta"><div className="vacio">No se encontraron contratos.</div></div>
      )}

      {filtrados.length > 0 && agrupar === "estado" && grupos.map((g) => (
        <GrupoTablero key={g.estado} nombre={g.estado} color={g.color} resumen={`${g.contratos.length} contrato(s)`}>
          <Tablero columnas={COLUMNAS} encabezados={ENCABEZADOS}>
            {g.contratos.map((t) => fila(t, g.color))}
          </Tablero>
        </GrupoTablero>
      ))}

      {filtrados.length > 0 && agrupar !== "estado" && (
        <Tablero columnas={COLUMNAS} encabezados={ENCABEZADOS}>
          {filtrados.map((t) => fila(t, colorEstadoContrato(t.estado)))}
        </Tablero>
      )}

      {puedeCrear && mostrarForm && (
        <div className="modal-fondo" onClick={(e) => e.target === e.currentTarget && setMostrarForm(false)}>
          <form className="modal" onSubmit={guardar}>
            <div className="modal-cab">
              <div>
                <h3>Nuevo contrato</h3>
                <span className="ref">Al guardar se crea automáticamente el expediente completo: hitos por etapa, plazos y documentos requeridos.</span>
              </div>
              <button type="button" className="cerrar" onClick={() => setMostrarForm(false)}>×</button>
            </div>
            <div className="modal-cuerpo">
              {error && <div className="alerta">{error}</div>}
              <div className="grid-form">
                <label className="campo-grupo"><span className="campo">Código *</span><input value={form.codigo} onChange={set("codigo")} placeholder="OC-2026-003" /></label>
                <label className="campo-grupo"><span className="campo">Tipo de objeto</span>
                  <select value={form.tipo_objeto} onChange={set("tipo_objeto")}>
                    <option>Obra</option><option>Consultoría de obra</option><option>Servicio</option><option>Bien</option>
                  </select>
                </label>
                <label className="campo-grupo ancho-completo"><span className="campo">Denominación *</span><input value={form.denominacion} onChange={set("denominacion")} placeholder="Mejoramiento de…" /></label>
                <label className="campo-grupo"><span className="campo">Entidad</span><input value={form.entidad} onChange={set("entidad")} /></label>
                <label className="campo-grupo"><span className="campo">Área usuaria</span><input value={form.area} onChange={set("area")} /></label>
                <label className="campo-grupo"><span className="campo">Monto (S/)</span><input type="number" min="0" value={form.monto} onChange={set("monto")} /></label>
                <label className="campo-grupo"><span className="campo">Fecha de suscripción</span><input type="date" value={form.fecha_suscripcion} onChange={set("fecha_suscripcion")} /></label>
                <label className="campo-grupo"><span className="campo">Inicio</span><input type="date" value={form.fecha_inicio} onChange={set("fecha_inicio")} /></label>
                <label className="campo-grupo"><span className="campo">Fin</span><input type="date" value={form.fecha_fin} onChange={set("fecha_fin")} /></label>
                <EjecutorForm value={form.ejecutor} onChange={(ejecutor) => setForm({ ...form, ejecutor })} />
              </div>
            </div>
            <div className="modal-pie">
              <button type="button" className="btn" onClick={() => setMostrarForm(false)}>Cancelar</button>
              <button type="submit" className="btn primario">Crear contrato y expediente</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
