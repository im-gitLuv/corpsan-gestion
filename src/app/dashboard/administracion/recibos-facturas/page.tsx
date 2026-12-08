"use client";
import { CurrencyValue } from "@/components/CurrencyTools";

/**
 * Recibos y Facturación.
 *  · Recibos eventuales: trabajos sin factura, con retención de ISLR
 *    (2 % servicios · 1 % honorarios), referencia bancaria y voucher.
 *  · Facturación: control de facturas emitidas, cobradas y pendientes.
 *  · Pagos semanales: anticipos S1–S4 del mes tomados de la nómina
 *    (pestaña PAGOS) junto con los recibos eventuales del mes.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { m, useReducedMotion } from "motion/react";
import SlideTabs from "@/components/SlideTabs";
import AdmModule from "@/components/AdmModule";
import { useAdm, useBancos } from "@/lib/adm-store";
import { ADM_PORTALES, ADM_RETENCION_RECIBO, admCalcularFila, admDinero, type AdmRow } from "@/lib/adm";
import { apiPost, getUrl } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useData } from "@/lib/store";
import type { Empleado } from "@/lib/types";
import { totalAnticipos, type Pago } from "@/lib/nomina";
import { Ic, Icons } from "@/components/icons";
import "../administracion.css";

type Pestana = "recibos" | "facturas" | "semanales";
const hoyCaracas = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Caracas" });
const numero = (v: unknown) => Number(v ?? 0) || 0;
const MES_ACTUAL = () => hoyCaracas().slice(0, 7);
const nombreMes = (p: string) => new Date(`${p}-02T12:00:00Z`).toLocaleDateString("es-VE", { month: "long", year: "numeric", timeZone: "UTC" });

const LEER_DEMO_PAGOS = (): Pago[] => {
  try { return JSON.parse(localStorage.getItem("cs_demo_pagos") || "[]"); } catch { return []; }
};

const fechaLarga = (v: unknown) => {
  const s = String(v ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s || "—";
  return new Date(`${s}T12:00:00Z`).toLocaleDateString("es-VE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
};

/**
 * Recibo de pago imprimible (PDF): abre una ventana lista para
 * «Imprimir / Guardar como PDF» del navegador, igual que el recibo de nómina.
 */
function imprimirRecibo(r: AdmRow) {
  const calc = admCalcularFila("RECIBOS", r);
  const esc = (s: unknown) => String(s ?? "").replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[ch] as string));
  const filaHtml = (k: string, v: unknown) => `<tr><th>${esc(k)}</th><td>${esc(v) || "—"}</td></tr>`;
  const dinero = (v: unknown) => `Bs ${admDinero(v)}`;
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Recibo ${esc(r.ID)}</title><style>
  * { box-sizing: border-box; }
  body { font-family: Arial, Helvetica, sans-serif; margin: 32px; color: #1c1c1e; }
  .marca { display: flex; justify-content: space-between; align-items: center; border-bottom: 4px solid #FDB913; padding-bottom: 12px; }
  .marca h1 { margin: 0; font-size: 20px; letter-spacing: 1px; }
  .marca small { color: #6d6d72; }
  h2 { margin: 26px 0 6px; font-size: 16px; }
  table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  th, td { border: 1px solid #d9d9de; padding: 8px 10px; text-align: left; font-size: 13px; }
  th { background: #f5f5f7; width: 220px; }
  .totales td { font-weight: 700; }
  .pie { margin-top: 28px; font-size: 11px; color: #6d6d72; }
  .firmas { display: flex; gap: 60px; margin-top: 56px; }
  .firmas div { flex: 1; border-top: 1px solid #1c1c1e; text-align: center; padding-top: 6px; font-size: 12px; }
  @media print { body { margin: 14mm; } }
  </style></head><body>
  <div class="marca"><h1>CORPOSAN · Corporación Santamaría, C.A.</h1><small>RIF J-31290505-0 · Maturín, Edo. Monagas</small></div>
  <h2>Recibo de pago ${esc(r.ID)}</h2>
  <table>
    ${filaHtml("Fecha", fechaLarga(r.Fecha))}
    ${filaHtml("Recibido de", r.Nombre)}
    ${filaHtml("Cédula", r.Cedula)}
    ${filaHtml("RIF", r.RIF)}
    ${filaHtml("Tipo", r.Tipo)}
    ${filaHtml("Concepto", r.Concepto)}
  </table>
  <h2>Detalles del pago</h2>
  <table class="totales">
    ${filaHtml("Monto bruto", dinero(calc.Monto))}
    ${filaHtml("Retención ISLR (" + Number(Number(calc.PctRetencion || 0) * 100).toLocaleString("es-VE") + " %)", dinero(calc.Retencion))}
    ${filaHtml("Neto pagado", dinero(calc.Neto))}
    ${filaHtml("Banco", r.Banco)}
    ${filaHtml("Referencia", r.Referencia)}
    ${filaHtml("Voucher", r.Voucher)}
    ${filaHtml("Estado", r.Estado)}
  </table>
  ${r.Observaciones ? `<h2>Observaciones</h2><p style="font-size:13px">${esc(r.Observaciones)}</p>` : ""}
  <div class="firmas"><div>Paga · Corporación Santamaría, C.A.</div><div>Recibe conforme · ${esc(r.Nombre)}</div></div>
  <p class="pie">Documento generado por CorpSan Gestión el ${fechaLarga(new Date().toISOString().slice(0, 10))}. Usa «Imprimir / Guardar como PDF» del navegador para archivarlo.</p>
  <script>window.onload = function () { window.print(); };</script>
  </body></html>`;
  const w = window.open("", "_blank");
  if (!w) { window.alert("El navegador bloqueó la ventana del recibo. Permite las ventanas emergentes para generar el PDF."); return; }
  w.document.write(html);
  w.document.close();
}

export default function RecibosFacturasPage() {
  const [pestana, setPestana] = useState<Pestana>("recibos");
  const reduceMotion = useReducedMotion();
  const api = useAdm(["RECIBOS", "FACTURAS"]);
  const { opciones: bancos } = useBancos();
  const { user } = useAuth();
  const { conn, activos } = useData();
  // «Cargar personal»: elige un trabajador de Talento Humano y abre el recibo con sus datos.
  const [selector, setSelector] = useState(false);
  const [senal, setSenal] = useState<{ n: number; fila: AdmRow | null }>({ n: 0, fila: null });
  const hoy = hoyCaracas();

  const recibos = api.datos.RECIBOS || [];
  const facturas = useMemo(() => (api.datos.FACTURAS || []).map((f) => admCalcularFila("FACTURAS", f)), [api.datos.FACTURAS]);

  const kpiRecibos = useMemo(() => {
    const validos = recibos.filter((r) => String(r.Estado ?? "") !== "Anulado");
    return {
      monto: validos.reduce((s, r) => s + numero(r.Monto), 0),
      retencion: validos.reduce((s, r) => s + numero(admCalcularFila("RECIBOS", r).Retencion), 0),
      neto: validos.reduce((s, r) => s + numero(admCalcularFila("RECIBOS", r).Neto), 0),
      cantidad: validos.length,
    };
  }, [recibos]);

  const kpiFacturas = useMemo(() => {
    const mes = MES_ACTUAL();
    const cobradoMes = facturas.filter((f) => String(f.FechaCobro ?? "").startsWith(mes)).reduce((s, f) => s + numero(f.MontoCobrado), 0);
    return {
      total: facturas.reduce((s, f) => s + numero(f.Total), 0),
      cobrado: facturas.reduce((s, f) => s + numero(f.MontoCobrado), 0),
      porCobrar: facturas.filter((f) => String(f.Cobrada ?? "NO").toUpperCase() !== "SI").reduce((s, f) => s + numero(f.Saldo), 0),
      cobradoMes,
    };
  }, [facturas]);

  return (
    <div className="adm-page">
      <div className="adm-intro">
        <h3>Recibos y facturación</h3>
        <p>Recibos de trabajos eventuales con retención de ISLR, control de facturas emitidas y resumen de los pagos semanales.</p>
      </div>
      {api.error && <p className="adm-notice error" role="alert">{api.error} <button className="adm-texto-accion" onClick={() => void api.recargar()}>Reintentar</button></p>}

      <SlideTabs
        className="tabs"
        ariaLabel="Sección de recibos y facturación"
        value={pestana}
        onChange={setPestana}
        items={([
          ["recibos", "Recibos eventuales"],
          ["facturas", "Registro de facturación"],
          ["semanales", "Pagos semanales"],
        ] as const)}
      />

      <m.div key={pestana} initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
        {pestana === "recibos" && (
          <AdmModule
            api={api}
            coleccion="RECIBOS"
            titulo="Recibos de trabajos eventuales"
            descripcion="Personas que no emiten factura: el recibo registra la retención de ISLR (2 % servicio · 1 % honorarios), la referencia bancaria y el voucher. Usa el icono de documento para generar el PDF."
            textoNuevo="+ Nuevo recibo"
            busqueda="Buscar por nombre, cédula, concepto…"
            bancos={bancos}
            senalAbrir={senal.n}
            prefill={senal.fila}
            accionesEncabezado={
              <button
                className="btn sm ghost"
                title="Cargar un trabajador desde Talento Humano"
                onClick={() => setSelector(true)}
              ><Ic d={Icons.users} /> Cargar personal</button>
            }
            accionesExtra={(f) => (
              <>
                <button
                  className="mini"
                  title="Generar PDF del recibo (imprimir / guardar)"
                  onClick={() => imprimirRecibo(f)}
                ><Ic d={Icons.doc} /></button>
                <a
                  className="mini" title="Consultar RIF en el SENIAT"
                  href={ADM_PORTALES[1].url}
                  target="_blank" rel="noopener noreferrer"
                ><Ic d={Icons.search} /></a>
              </>
            )}
            panelSuperior={
              <>
                <div className="cards">
                  <div className="card-kpi"><small>Recibos emitidos</small><strong>{kpiRecibos.cantidad}</strong></div>
                  <div className="card-kpi"><small>Monto total</small><strong>{<CurrencyValue amount={kpiRecibos.monto} currency="VES">{admDinero(kpiRecibos.monto)}</CurrencyValue>}</strong></div>
                  <div className="card-kpi"><small>Retenciones ISLR</small><strong>{<CurrencyValue amount={kpiRecibos.retencion} currency="VES">{admDinero(kpiRecibos.retencion)}</CurrencyValue>}</strong></div>
                  <div className="card-kpi"><small>Neto pagado</small><strong>{<CurrencyValue amount={kpiRecibos.neto} currency="VES">{admDinero(kpiRecibos.neto)}</CurrencyValue>}</strong></div>
                </div>
                <div className="adm-alertas">
                  <h5>Consulta de RIF · SENIAT</h5>
                  <p className="tiny" style={{ margin: 0 }}>
                    Si la persona no trae su RIF, se consulta con la cédula en el portal del SENIAT y el dato queda registrado en el recibo.
                  </p>
                  <div className="adm-links">
                    {ADM_PORTALES.slice(1).map((p) => (
                      <a key={p.url} href={p.url} target="_blank" rel="noopener noreferrer"><Ic d={Icons.wallet} />{p.nombre}</a>
                    ))}
                  </div>
                </div>
              </>
            }
          />
        )}

        {pestana === "facturas" && (
          <AdmModule
            api={api}
            coleccion="FACTURAS"
            titulo="Registro de facturación"
            descripcion="Todas las facturas emitidas: cuáles se cobraron, cuáles están pendientes, montos y años."
            textoNuevo="+ Nueva factura"
            busqueda="Buscar por cliente, factura, OT…"
            panelSuperior={
              <div className="cards">
                <div className="card-kpi"><small>Total facturado</small><strong>{<CurrencyValue amount={kpiFacturas.total} currency="VES">{admDinero(kpiFacturas.total)}</CurrencyValue>}</strong></div>
                <div className="card-kpi"><small>Cobrado</small><strong>{<CurrencyValue amount={kpiFacturas.cobrado} currency="VES">{admDinero(kpiFacturas.cobrado)}</CurrencyValue>}</strong></div>
                <div className="card-kpi"><small>Por cobrar</small><strong>{<CurrencyValue amount={kpiFacturas.porCobrar} currency="VES">{admDinero(kpiFacturas.porCobrar)}</CurrencyValue>}</strong></div>
                <div className="card-kpi"><small>Cobrado este mes</small><strong>{<CurrencyValue amount={kpiFacturas.cobradoMes} currency="VES">{admDinero(kpiFacturas.cobradoMes)}</CurrencyValue>}</strong></div>
              </div>
            }
          />
        )}

        {pestana === "semanales" && <PagosSemanales api={api} user={user} conn={conn} />}
      </m.div>

      {selector && (
        <SelectorPersonal
          activos={activos}
          onCerrar={() => setSelector(false)}
          onElegir={(emp) => {
            setSelector(false);
            setSenal({
              n: senal.n + 1,
              fila: {
                Nombre: emp.nombre || "",
                Cedula: String(emp.cedula ?? ""),
                Tipo: "Servicio",
                PctRetencion: ADM_RETENCION_RECIBO.Servicio,
              },
            });
          }}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────
// Cargar personal: lista del personal activo de Talento Humano
// para precargar nombre y cédula en un recibo nuevo.
// ─────────────────────────────────────────────
function SelectorPersonal({ activos, onCerrar, onElegir }: {
  activos: Empleado[];
  onCerrar: () => void;
  onElegir: (emp: Empleado) => void;
}) {
  const [q, setQ] = useState("");
  const filtrados = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return activos;
    return activos.filter((a) =>
      String(a.nombre ?? "").toLowerCase().includes(s) || String(a.cedula ?? "").includes(s)
    );
  }, [activos, q]);
  return (
    <div className="overlay open" onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className="modal">
        <button type="button" className="modal-close" aria-label="Cerrar" onClick={onCerrar}>×</button>
        <h3>Cargar personal de Talento Humano</h3>
        <p className="tiny" style={{ color: "#6d6d72" }}>
          Elige un trabajador activo y el formulario del recibo se abre con su nombre y cédula ya cargados.
        </p>
        <div className="toolbar">
          <div className="search">
            <Ic d={Icons.search} />
            <input placeholder="Buscar por nombre o cédula…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
          </div>
          <span className="adm-contador">{filtrados.length} de {activos.length}</span>
        </div>
        <div className="tbl-wrap" style={{ maxHeight: 380 }}>
          <table className="tbl">
            <thead><tr><th>Trabajador</th><th>Cédula</th><th></th></tr></thead>
            <tbody>
              {filtrados.length === 0 && <tr><td colSpan={3} className="empty">Sin coincidencias</td></tr>}
              {filtrados.map((a) => (
                <tr key={String(a.cedula)}>
                  <td><b>{a.nombre || "—"}</b></td>
                  <td>{String(a.cedula ?? "")}</td>
                  <td className="col-acc"><button className="btn sm" onClick={() => onElegir(a)}>Usar</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// Pagos semanales: alimentado por la pestaña PAGOS existente
// (anticipos S1–S4 de la nómina) + recibos eventuales del mes.
// ─────────────────────────────────────────────
function PagosSemanales({ api, user, conn }: { api: ReturnType<typeof useAdm>; user: ReturnType<typeof useAuth>["user"]; conn: ReturnType<typeof useData>["conn"] }) {
  const [pagos, setPagos] = useState<Pago[] | null>(null);
  const [error, setError] = useState("");
  const [periodo, setPeriodo] = useState(MES_ACTUAL());

  const cargar = useCallback(async () => {
    setError("");
    if (!getUrl()) { setPagos(LEER_DEMO_PAGOS()); return; }
    try {
      const r = await apiPost({ action: "pagos_list", token: user?.token });
      if (!r.ok) throw new Error(r.msg || "No se pudo cargar la nómina");
      setPagos(r.data || []);
    } catch (e) {
      setError((e as Error).message);
      setPagos(LEER_DEMO_PAGOS());
    }
  }, [user?.token]);

  useEffect(() => { void cargar(); }, [cargar]);

  const meses = useMemo(() => {
    const base = new Set<string>([MES_ACTUAL()]);
    (pagos || []).forEach((p) => { if (p.Periodo) base.add(String(p.Periodo)); });
    return [...base].sort().reverse();
  }, [pagos]);

  const delMes = useMemo(() => (pagos || []).filter((p) => String(p.Periodo) === periodo), [pagos, periodo]);
  const recibosDelMes = useMemo(() => (api.datos.RECIBOS || []).filter((r) => String(r.Fecha ?? "").startsWith(periodo) && String(r.Estado ?? "") !== "Anulado"), [api.datos.RECIBOS, periodo]);

  const totales = useMemo(() => {
    const s1 = delMes.reduce((s, p) => s + numero(p.AnticipoS1), 0);
    const s2 = delMes.reduce((s, p) => s + numero(p.AnticipoS2), 0);
    const s3 = delMes.reduce((s, p) => s + numero(p.AnticipoS3), 0);
    const s4 = delMes.reduce((s, p) => s + numero(p.AnticipoS4), 0);
    return { s1, s2, s3, s4, total: s1 + s2 + s3 + s4 };
  }, [delMes]);

  const netoRecibos = recibosDelMes.reduce((s, r) => s + numero(admCalcularFila("RECIBOS", r).Neto), 0);

  return (
    <section className="adm-modulo">
      <div className="adm-encabezado">
        <div>
          <h4>Registro de pagos semanales</h4>
          <p>Anticipos S1–S4 registrados en la nómina del mes, junto con los recibos eventuales. Los totales salen de la pestaña PAGOS: nada se duplica.</p>
        </div>
        <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 13, fontWeight: 700, color: "#6d6d72" }}>
          Mes
          <select value={periodo} onChange={(e) => setPeriodo(e.target.value)}>
            {meses.map((p) => <option key={p} value={p}>{nombreMes(p)}</option>)}
          </select>
        </label>
      </div>

      {error && <p className="adm-notice error" role="alert">{error} <button className="adm-texto-accion" onClick={() => void cargar()}>Reintentar</button></p>}

      <div className="cards">
        <div className="card-kpi"><small>Anticipo semana 1</small><strong>{<CurrencyValue amount={totales.s1} currency="VES">{admDinero(totales.s1)}</CurrencyValue>}</strong></div>
        <div className="card-kpi"><small>Anticipo semana 2</small><strong>{<CurrencyValue amount={totales.s2} currency="VES">{admDinero(totales.s2)}</CurrencyValue>}</strong></div>
        <div className="card-kpi"><small>Anticipo semana 3</small><strong>{<CurrencyValue amount={totales.s3} currency="VES">{admDinero(totales.s3)}</CurrencyValue>}</strong></div>
        <div className="card-kpi"><small>Anticipo semana 4</small><strong>{<CurrencyValue amount={totales.s4} currency="VES">{admDinero(totales.s4)}</CurrencyValue>}</strong></div>
      </div>

      <div className="tbl-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>Trabajador</th><th>Cédula</th><th className="col-sec">Banco</th><th className="col-sec">Cuenta</th>
              <th>Semana 1</th><th>Semana 2</th><th>Semana 3</th><th>Semana 4</th><th>Total anticipos</th>
            </tr>
          </thead>
          <tbody>
            {pagos === null && <tr><td colSpan={9} className="empty">Cargando…</td></tr>}
            {pagos !== null && delMes.length === 0 && <tr><td colSpan={9} className="empty">Sin pagos registrados en {nombreMes(periodo)}. Usa «Cerrar mes» en Nómina para generarlos.</td></tr>}
            {delMes.map((p) => {
              const total = totalAnticipos(p);
              return (
                <tr key={String(p.ID)}>
                  <td><b>{p.Nombre || p.Cedula}</b></td>
                  <td>{p.Cedula || "—"}</td>
                  <td className="col-sec">{p.Banco || "—"}</td>
                  <td className="col-sec">{p.Cuenta || "—"}</td>
                  <td>{<CurrencyValue amount={p.AnticipoS1} currency="VES">{admDinero(p.AnticipoS1)}</CurrencyValue>}</td>
                  <td>{<CurrencyValue amount={p.AnticipoS2} currency="VES">{admDinero(p.AnticipoS2)}</CurrencyValue>}</td>
                  <td>{<CurrencyValue amount={p.AnticipoS3} currency="VES">{admDinero(p.AnticipoS3)}</CurrencyValue>}</td>
                  <td>{<CurrencyValue amount={p.AnticipoS4} currency="VES">{admDinero(p.AnticipoS4)}</CurrencyValue>}</td>
                  <td><b>{<CurrencyValue amount={total} currency="VES">{admDinero(total)}</CurrencyValue>}</b></td>
                </tr>
              );
            })}
            {delMes.length > 0 && (
              <tr style={{ background: "#FFFBEF" }}>
                <td colSpan={4}><b>Total del mes</b></td>
                <td><b>{<CurrencyValue amount={totales.s1} currency="VES">{admDinero(totales.s1)}</CurrencyValue>}</b></td>
                <td><b>{<CurrencyValue amount={totales.s2} currency="VES">{admDinero(totales.s2)}</CurrencyValue>}</b></td>
                <td><b>{<CurrencyValue amount={totales.s3} currency="VES">{admDinero(totales.s3)}</CurrencyValue>}</b></td>
                <td><b>{<CurrencyValue amount={totales.s4} currency="VES">{admDinero(totales.s4)}</CurrencyValue>}</b></td>
                <td><b>{<CurrencyValue amount={totales.total} currency="VES">{admDinero(totales.total)}</CurrencyValue>}</b></td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="adm-alertas" style={{ marginTop: 14 }}>
        <h5>Recibos eventuales de {nombreMes(periodo)} <b>({recibosDelMes.length})</b></h5>
        {recibosDelMes.length === 0 && <p className="empty" style={{ padding: "10px 0" }}>Sin recibos eventuales en el mes.</p>}
        <div className="adm-alerta-lista">
          {recibosDelMes.map((r) => {
            const calc = admCalcularFila("RECIBOS", r);
            return (
              <div key={String(r.ID)} className="adm-alerta-fila ok">
                <span><b>{r.Nombre} · {r.Concepto}</b><small>Referencia: {r.Referencia || "—"} · {r.Banco || "—"}</small></span>
                <span className="pill wa">Retención {<CurrencyValue amount={calc.Retencion} currency="VES">{admDinero(calc.Retencion)}</CurrencyValue>}</span>
                <small>Neto {<CurrencyValue amount={calc.Neto} currency="VES">{admDinero(calc.Neto)}</CurrencyValue>}</small>
              </div>
            );
          })}
        </div>
        <p className="tiny" style={{ marginTop: 10 }}>Neto de recibos del mes: <b>{<CurrencyValue amount={netoRecibos} currency="VES">{admDinero(netoRecibos)}</CurrencyValue>}</b> · desembolso semanal total: <b>{<CurrencyValue amount={totales.total} currency="VES">{admDinero(totales.total)}</CurrencyValue>}</b>{conn === "demo" ? " (datos locales)" : ""}.</p>
      </div>
    </section>
  );
}
