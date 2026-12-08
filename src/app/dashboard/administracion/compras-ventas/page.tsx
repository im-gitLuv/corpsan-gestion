"use client";
import { CurrencyValue } from "@/components/CurrencyTools";

/**
 * Compras, Ventas y Declaraciones.
 *  · Libro de compras: registro de compras y gastos con retenciones ISLR.
 *  · Libro de ventas: derivado del registro de facturación (ADM_FACTURAS),
 *    listo para exportar a CSV — sin duplicar datos.
 *  · Declaraciones: cronograma con alertas 5 días y 1 día antes del vencimiento.
 */
import { useMemo, useState } from "react";
import Link from "next/link";
import { m, useReducedMotion } from "motion/react";
import SlideTabs from "@/components/SlideTabs";
import AdmModule, { type AdmColumnaExtra } from "@/components/AdmModule";
import { useAdm, useBancos, admCsv } from "@/lib/adm-store";
import { admCalcularFila, admDinero, admEstadoDeclaracion, type AdmRow } from "@/lib/adm";
import { Ic, Icons } from "@/components/icons";
import { useToast } from "@/components/Toaster";
import "../administracion.css";

type Pestana = "compras" | "ventas" | "declaraciones";

const hoyCaracas = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Caracas" });
const numero = (v: unknown) => Number(v ?? 0) || 0;

export default function ComprasVentasPage() {
  const [pestana, setPestana] = useState<Pestana>("compras");
  const [importar, setImportar] = useState(false);
  const reduceMotion = useReducedMotion();
  const api = useAdm(["COMPRAS", "FACTURAS", "DECLARACIONES"]);
  const { opciones: bancos } = useBancos();
  const hoy = hoyCaracas();

  const compras = api.datos.COMPRAS || [];
  const facturas = useMemo(() => (api.datos.FACTURAS || []).map((f) => admCalcularFila("FACTURAS", f)), [api.datos.FACTURAS]);
  const declaraciones = api.datos.DECLARACIONES || [];

  const kpiCompras = useMemo(() => {
    const base = compras.reduce((s, f) => s + numero(f.Base), 0);
    const iva = compras.reduce((s, f) => s + numero(f.IVA), 0);
    const ret = compras.reduce((s, f) => s + numero(f.RetencionISLR), 0);
    return { base, iva, ret, total: base + iva };
  }, [compras]);

  const libroVentas = useMemo(() => facturas.slice().sort((a, b) => String(b.Fecha ?? "").localeCompare(String(a.Fecha ?? ""))), [facturas]);
  const kpiVentas = useMemo(() => {
    const base = libroVentas.reduce((s, f) => s + numero(f.Base), 0);
    const iva = libroVentas.reduce((s, f) => s + numero(f.IVA), 0);
    const ret = libroVentas.reduce((s, f) => s + numero(f.RetencionISLR), 0);
    const porCobrar = libroVentas.filter((f) => String(f.Cobrada ?? "NO").toUpperCase() !== "SI").reduce((s, f) => s + numero(f.Saldo), 0);
    return { base, iva, ret, porCobrar, total: base + iva };
  }, [libroVentas]);

  const proximas = useMemo(() => declaraciones
    .map((f) => ({ fila: f, situacion: admEstadoDeclaracion(f, hoy) }))
    .filter((x) => x.situacion.alerta !== "declarada")
    .sort((a, b) => String(a.fila.FechaLimite ?? "").localeCompare(String(b.fila.FechaLimite ?? ""))), [declaraciones, hoy]);

  const columnasSituacion: AdmColumnaExtra[] = [{
    key: "situacion",
    label: "Situación",
    render: (f) => {
      const s = admEstadoDeclaracion(f, hoy);
      const tono = s.alerta === "vencida" ? "danger" : s.alerta === "declarada" ? "ok" : s.alerta === "ok" ? "gr" : s.alerta === "cinco" ? "wa" : "wa";
      return <span className={"pill " + tono}>{s.estado}</span>;
    },
  }];

  return (
    <div className="adm-page">
      <div className="adm-intro">
        <h3>Compras, ventas y declaraciones</h3>
        <p>Libros contables que se alimentan del registro diario y del control de facturación · alertas de declaraciones 5 días y 1 día antes.</p>
      </div>
      {api.error && <p className="adm-notice error" role="alert">{api.error} <button className="adm-texto-accion" onClick={() => void api.recargar()}>Reintentar</button></p>}

      <SlideTabs
        className="tabs"
        ariaLabel="Sección administrativa"
        value={pestana}
        onChange={setPestana}
        items={([["compras", "Libro de compras"], ["ventas", "Libro de ventas"], ["declaraciones", "Declaraciones"]] as const)}
      />

      <m.div key={pestana} initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
        {pestana === "compras" && (
          <>
            <AdmModule
              api={api}
              coleccion="COMPRAS"
              titulo="Libro de compras"
              descripcion="Compras y gastos con su retención de ISLR practicada. El total se calcula con base + IVA. Además de cargarlas una por una, importa en lote un CSV o pega columnas desde Excel."
              textoNuevo="+ Nueva compra"
              busqueda="Buscar por proveedor, RIF, concepto…"
              bancos={bancos}
              accionesEncabezado={<button className="btn sm ghost" onClick={() => setImportar(true)}><Ic d={Icons.download} /> Importar</button>}
              panelSuperior={
                <div className="cards">
                  <div className="card-kpi"><small>Base registrada</small><strong>{<CurrencyValue amount={kpiCompras.base} currency="VES">{admDinero(kpiCompras.base)}</CurrencyValue>}</strong></div>
                  <div className="card-kpi"><small>IVA</small><strong>{<CurrencyValue amount={kpiCompras.iva} currency="VES">{admDinero(kpiCompras.iva)}</CurrencyValue>}</strong></div>
                  <div className="card-kpi"><small>Retenciones ISLR</small><strong>{<CurrencyValue amount={kpiCompras.ret} currency="VES">{admDinero(kpiCompras.ret)}</CurrencyValue>}</strong></div>
                  <div className="card-kpi"><small>Total del libro</small><strong>{<CurrencyValue amount={kpiCompras.total} currency="VES">{admDinero(kpiCompras.total)}</CurrencyValue>}</strong></div>
                </div>
              }
            />
            {importar && <ImportarCompras api={api} onCerrar={() => setImportar(false)} />}
          </>
        )}

        {pestana === "ventas" && (
          <section className="adm-modulo">
            <div className="adm-encabezado">
              <div>
                <h4>Libro de ventas</h4>
                <p>Se genera desde el registro de facturación: cada factura aporta su base, IVA y retención. <Link className="adm-texto-accion" href="/dashboard/administracion/recibos-facturas">Abrir facturación ↗</Link></p>
              </div>
              <button
                className="btn sm"
                disabled={!libroVentas.length}
                onClick={() => admCsv("libro-ventas.csv", libroVentas, [
                  { key: "Fecha", label: "Fecha" }, { key: "Cliente", label: "Cliente" }, { key: "RIF", label: "RIF" },
                  { key: "Factura", label: "Factura" }, { key: "NControl", label: "N° control" },
                  { key: "Base", label: "Base" }, { key: "IVA", label: "IVA" }, { key: "Total", label: "Total" },
                  { key: "RetencionISLR", label: "Retención ISLR" }, { key: "Cobrada", label: "Cobrada" },
                  { key: "FechaCobro", label: "Fecha de cobro" }, { key: "MontoCobrado", label: "Monto cobrado" },
                  { key: "Concepto", label: "Concepto" },
                ])}
              >Exportar CSV</button>
            </div>

            <div className="cards">
              <div className="card-kpi"><small>Base facturada</small><strong>{<CurrencyValue amount={kpiVentas.base} currency="VES">{admDinero(kpiVentas.base)}</CurrencyValue>}</strong></div>
              <div className="card-kpi"><small>IVA</small><strong>{<CurrencyValue amount={kpiVentas.iva} currency="VES">{admDinero(kpiVentas.iva)}</CurrencyValue>}</strong></div>
              <div className="card-kpi"><small>Retención ISLR aplicada</small><strong>{<CurrencyValue amount={kpiVentas.ret} currency="VES">{admDinero(kpiVentas.ret)}</CurrencyValue>}</strong></div>
              <div className="card-kpi"><small>Por cobrar</small><strong>{<CurrencyValue amount={kpiVentas.porCobrar} currency="VES">{admDinero(kpiVentas.porCobrar)}</CurrencyValue>}</strong></div>
            </div>

            <div className="tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>Fecha</th><th>Cliente</th><th>RIF</th><th>Factura</th><th>Base</th><th>IVA</th><th>Total</th><th>Retención ISLR</th><th>Cobrada</th><th className="col-sec">Fecha cobro</th><th className="col-sec">Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  {!api.listo && <tr><td colSpan={11} className="empty">Cargando…</td></tr>}
                  {api.listo && libroVentas.length === 0 && <tr><td colSpan={11} className="empty">Aún no hay facturas registradas. El libro se arma solo con el registro de facturación.</td></tr>}
                  {libroVentas.map((f) => (
                    <tr key={String(f.ID)}>
                      <td>{f.Fecha || "—"}</td>
                      <td><b>{f.Cliente || "—"}</b></td>
                      <td>{f.RIF || "—"}</td>
                      <td>{f.Factura || "—"}</td>
                      <td>{<CurrencyValue amount={f.Base} currency="VES">{admDinero(f.Base)}</CurrencyValue>}</td>
                      <td>{<CurrencyValue amount={f.IVA} currency="VES">{admDinero(f.IVA)}</CurrencyValue>}</td>
                      <td>{<CurrencyValue amount={f.Total} currency="VES">{admDinero(f.Total)}</CurrencyValue>}</td>
                      <td>{<CurrencyValue amount={f.RetencionISLR} currency="VES">{admDinero(f.RetencionISLR)}</CurrencyValue>}</td>
                      <td><span className={"pill " + (String(f.Cobrada ?? "NO").toUpperCase() === "SI" ? "ok" : "gr")}>{String(f.Cobrada ?? "NO").toUpperCase() === "SI" ? "Cobrada" : "Por cobrar"}</span></td>
                      <td className="col-sec">{f.FechaCobro || "—"}</td>
                      <td className="col-sec">{<CurrencyValue amount={f.Saldo} currency="VES">{admDinero(f.Saldo)}</CurrencyValue>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="tiny">Los montos del libro provienen de ADM_FACTURAS; si una factura cambia, el libro se recalcula al abrirlo. El CSV usa «;» y se abre directo en Excel.</p>
          </section>
        )}

        {pestana === "declaraciones" && (
          <AdmModule
            api={api}
            coleccion="DECLARACIONES"
            titulo="Programación de declaraciones"
            descripcion="Fechas límite por impuesto y período. El resumen general avisa 5 días y 1 día antes de cada vencimiento."
            textoNuevo="+ Nueva declaración"
            busqueda="Buscar por impuesto, período…"
            columnasExtra={columnasSituacion}
            panelSuperior={
              <div className="adm-alertas">
                <h5>Próximas declaraciones <b>({proximas.length})</b></h5>
                {proximas.length === 0 && <p className="empty" style={{ padding: "10px 0" }}>No hay declaraciones pendientes. Todo al día.</p>}
                <div className="adm-alerta-lista">
                  {proximas.map(({ fila, situacion }) => (
                    <div key={String(fila.ID)} className={"adm-alerta-fila " + (situacion.alerta === "vencida" ? "vencida" : situacion.alerta === "declarada" ? "ok" : situacion.alerta === "cinco" ? "proxima" : "urgente")}>
                      <span><b>{fila.Impuesto} · {fila.Periodo}</b><small>Fecha límite: {fila.FechaLimite}</small></span>
                      <span className={"pill " + (situacion.alerta === "vencida" ? "danger" : situacion.alerta === "declarada" ? "ok" : "wa")}>{situacion.estado}</span>
                      <small>{situacion.dias === null ? "" : situacion.dias < 0 ? `${Math.abs(situacion.dias)} día(s) de retraso` : `faltan ${situacion.dias} día(s)`}</small>
                    </div>
                  ))}
                </div>
                <p className="tiny" style={{ marginTop: 10 }}>La alerta también aparece en el <Link className="adm-texto-accion" href="/dashboard">resumen general ↗</Link> junto a las pólizas por vencer.</p>
              </div>
            }
          />
        )}
      </m.div>

      <p className="tiny"><Ic d={Icons.doc} /> Los libros y el cronograma se guardan en las pestañas ADM_COMPRAS, ADM_FACTURAS y ADM_DECLARACIONES del mismo libro de Google Sheets.</p>
    </div>
  );
}

// ─────────────────────────────────────────────
// Importación en lote del libro de compras:
// CSV (, ; o tabulador) o columnas pegadas desde Excel.
// ─────────────────────────────────────────────

const MAPA_COMPRAS: Record<string, string> = {
  fecha: "Fecha", proveedor: "Proveedor", rif: "RIF", tipo: "Tipo", documento: "Documento",
  "n de control": "NControl", "n control": "NControl", "n° de control": "NControl", "n° control": "NControl",
  "no de control": "NControl", "n control.": "NControl",
  base: "Base", "base imponible": "Base", iva: "IVA", "iva %": "IVA",
  total: "Total", "retencion islr": "RetencionISLR", retencion: "RetencionISLR",
  "n comprobante": "NComprobante", "n° comprobante": "NComprobante",
  "forma de pago": "FormaPago", "forma pago": "FormaPago", banco: "Banco", concepto: "Concepto",
};

/** Normaliza un número copiado de Excel: 1.234,56 → 1234.56 · 1,234.56 → 1234.56. */
function numeroImportado(s: string): number {
  let t = String(s ?? "").replace(/[^\d.,-]/g, "").trim();
  if (!t) return 0;
  const tieneComa = t.includes(","), tienePunto = t.includes(".");
  if (tieneComa && tienePunto) {
    if (t.lastIndexOf(",") > t.lastIndexOf(".")) t = t.replace(/\./g, "").replace(",", ".");
    else t = t.replace(/,/g, "");
  } else if (tieneComa) {
    const partes = t.split(",");
    if (partes.length === 2 && partes[1].length <= 2) t = t.replace(",", ".");
    else t = t.replace(/,/g, "");
  }
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/** Normaliza una fecha: dd/mm/yyyy o dd-mm-yyyy → yyyy-mm-dd; yyyy-mm-dd queda igual. */
function fechaImportada(s: string): string {
  const t = String(s ?? "").trim();
  let m = t.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  m = t.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  return t;
}

function partirLinea(linea: string, delimitador: string): string[] {
  const celdas: string[] = [];
  let actual = "", entreComillas = false;
  for (let i = 0; i < linea.length; i++) {
    const ch = linea[i];
    if (ch === '"') { if (entreComillas && linea[i + 1] === '"') { actual += '"'; i++; } else entreComillas = !entreComillas; }
    else if (ch === delimitador && !entreComillas) { celdas.push(actual); actual = ""; }
    else actual += ch;
  }
  celdas.push(actual);
  return celdas.map((c) => c.trim());
}

function parsearCompras(texto: string): { filas: AdmRow[]; error: string } {
  const lineas = texto.replace(/\r/g, "").split("\n").filter((l) => l.trim());
  if (!lineas.length) return { filas: [], error: "Pega los datos o carga un CSV antes de importar." };
  const delimitador = lineas[0].includes("\t") ? "\t" : lineas[0].split(";").length > lineas[0].split(",").length ? ";" : ",";
  const primera = partirLinea(lineas[0], delimitador).map((c) => c.toLowerCase().replace(/\s+/g, " "));
  const esEncabezado = primera.some((c) => c === "fecha" || c.includes("proveedor"));
  const claves: string[] = [];
  let desde = 0;
  if (esEncabezado) {
    primera.forEach((c) => claves.push(MAPA_COMPRAS[c] || ""));
    desde = 1;
  } else {
    // Sin encabezado: orden esperado del libro de compras.
    claves.push("Fecha", "Proveedor", "RIF", "Tipo", "Documento", "NControl", "Base", "IVA", "RetencionISLR", "FormaPago", "Banco", "Concepto");
  }
  const filas: AdmRow[] = [];
  const sinFecha: string[] = [];
  for (let i = desde; i < lineas.length; i++) {
    const celdas = partirLinea(lineas[i], delimitador);
    const fila: AdmRow = { Tipo: "Compra", Documento: "Factura", FormaPago: "Transferencia" };
    celdas.forEach((celda, j) => {
      const k = claves[j];
      if (!k) return;
      if (k === "Fecha") fila.Fecha = fechaImportada(celda);
      else if (["Base", "IVA", "RetencionISLR"].includes(k)) fila[k] = numeroImportado(celda);
      else fila[k] = celda;
    });
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(fila.Fecha ?? ""))) sinFecha.push(`línea ${i + 1}`);
    if (String(fila.Proveedor ?? "").trim() || numeroImportado(String(fila.Base ?? ""))) filas.push(fila);
  }
  if (!filas.length) return { filas: [], error: "No se reconoció ninguna fila con proveedor o base imponible." };
  return { filas, error: sinFecha.length ? `Filas con fecha ilegible (se revisarán al guardar): ${sinFecha.join(", ")}` : "" };
}

function ImportarCompras({ api, onCerrar }: { api: ReturnType<typeof useAdm>; onCerrar: () => void }) {
  const { toast } = useToast();
  const [texto, setTexto] = useState("");
  const [importando, setImportando] = useState(false);
  const [error, setError] = useState("");
  const analisis = useMemo(() => parsearCompras(texto), [texto]);

  async function importar() {
    setError("");
    setImportando(true);
    let ok = 0, fallo = 0;
    try {
      for (const fila of analisis.filas) {
        try {
          await api.guardar("COMPRAS", fila);
          ok++;
        } catch {
          fallo++;
        }
      }
      toast(`Importación: ${ok} compra(s) guardada(s)${fallo ? ` · ${fallo} con error` : ""}`, fallo > 0);
      if (ok) onCerrar();
    } finally {
      setImportando(false);
    }
  }

  return (
    <div className="overlay open" onMouseDown={(e) => { if (e.target === e.currentTarget && !importando) onCerrar(); }}>
      <div className="modal wide">
        <button type="button" className="modal-close" aria-label="Cerrar" onClick={onCerrar} disabled={importando}>×</button>
        <h3>Importar libro de compras</h3>
        <p className="tiny" style={{ color: "#6d6d72" }}>
          Pega aquí las columnas copiadas de Excel (una compra por fila) o el contenido de un CSV.
          Con encabezado se reconocen: Fecha, Proveedor, RIF, Tipo, Documento, N° de control, Base, IVA,
          Retención ISLR, Forma de pago, Banco y Concepto. Sin encabezado se asume ese mismo orden.
        </p>
        <textarea
          rows={10}
          style={{ width: "100%", fontFamily: "monospace", fontSize: 12 }}
          placeholder={"Fecha\tProveedor\tRIF\tBase\tIVA\tConcepto\n05/12/2026\tDistribuidora XYZ\tJ-00000000-0\t1.234,56\t221,22\tPapelería diciembre"}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          disabled={importando}
        />
        {analisis.error && <p className="adm-notice error" role="alert">{analisis.error}</p>}
        <p className="tiny">
          {analisis.filas.length
            ? <>Se reconocieron <b>{analisis.filas.length}</b> fila(s). Cada una se guarda en ADM_COMPRAS con su N° consecutivo.</>
            : "Esperando datos…"}
        </p>
        {error && <p className="adm-form-error" role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn sm ghost" onClick={onCerrar} disabled={importando}>Cancelar</button>
          <button
            type="button" className="btn sm"
            disabled={importando || !analisis.filas.length}
            onClick={() => void importar()}
          >{importando ? "Importando…" : `Importar ${analisis.filas.length || ""}`}</button>
        </div>
      </div>
    </div>
  );
}
