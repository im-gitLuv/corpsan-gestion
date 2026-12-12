"use client";
import { useMemo, useState } from "react";
import AdmModule from "./AdmModule";
import AdmImport from "./AdmImport";
import { useToast } from "./Toaster";
import { ADM_LIBRO_COLUMNAS, admCalcularFila, type AdmCampo, type AdmRow, type TipoLibro } from "@/lib/adm";
import type { AdmApi } from "@/lib/adm-store";
import { descargarLibro, esImporteLibro, fechaLibroVisible, gruposLibro, imprimirLibro, totalesLibro } from "@/lib/libro-export";
import type { PeriodoLibro } from "@/lib/libro-import";

export function LibroCabecera({ tipo, acciones = false }: { tipo: TipoLibro; acciones?: boolean }) {
  return <>
    <tr className="libro-grupos">{gruposLibro(tipo).map((g) => <th key={g.desde} colSpan={g.cantidad}>{g.nombre || "Documento"}</th>)}{acciones && <th rowSpan={2} className="col-acc">Acciones</th>}</tr>
    <tr>{ADM_LIBRO_COLUMNAS[tipo].map((c) => <th key={c.key}>{c.label}</th>)}</tr>
  </>;
}

export function LibroValor({ campo, fila }: { campo: AdmCampo; fila: AdmRow }) {
  const v = fila[campo.key];
  if (v === undefined || v === null || v === "") return <>—</>;
  if (campo.tipo === "fecha") return <>{fechaLibroVisible(v)}</>;
  if (campo.tipo === "numero") return <span className="libro-numero">{Number(v).toLocaleString("es-VE", { minimumFractionDigits: esImporteLibro(campo) ? 2 : 0, maximumFractionDigits: 4 })}</span>;
  return <>{String(v)}</>;
}

export default function LibroContable({ tipo, api, bancos }: { tipo: TipoLibro; api: AdmApi; bancos: string[] }) {
  const [mes, setMes] = useState(() => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Caracas" }).slice(0, 7));
  const [quincena, setQuincena] = useState("mes");
  const [importar, setImportar] = useState(false);
  const { toast } = useToast();
  const columnas = ADM_LIBRO_COLUMNAS[tipo];
  const periodo: PeriodoLibro = useMemo(() => {
    const ultimo = /^\d{4}-\d{2}$/.test(mes) ? new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5, 7)), 0)).toISOString().slice(0, 10) : "";
    return { desde: mes ? `${mes}-${quincena === "segunda" ? "16" : "01"}` : "", hasta: quincena === "primera" && mes ? `${mes}-15` : ultimo };
  }, [mes, quincena]);
  const filtro = (f: AdmRow) => {
    const desde = String(f.PeriodoDesde || (f.Fecha ? String(f.Fecha).slice(0, 7) + "-01" : ""));
    const hasta = String(f.PeriodoHasta || f.Fecha || "");
    return !!periodo.desde && desde >= periodo.desde && hasta <= periodo.hasta;
  };
  const delPeriodo = (api.datos[tipo] || []).filter(filtro).map((f) => admCalcularFila(tipo, f));
  const totales = totalesLibro(tipo, delPeriodo);
  const nombre = tipo === "COMPRAS" ? "compras" : "ventas";
  const exportar = (filas: AdmRow[], formato: "xlsx" | "csv" | "pdf") => {
    if (formato === "pdf") {
      if (!imprimirLibro(tipo, filas, periodo)) toast("Permite las ventanas emergentes para imprimir o guardar el PDF.", true);
    } else descargarLibro(tipo, filas, formato, periodo);
  };
  return <div className="libro-contable">
    <div className="adm-filtros libro-filtros">
      <label>Mes contable<input type="month" value={mes} onChange={(e) => setMes(e.target.value)} /></label>
      <label>Período<select value={quincena} onChange={(e) => setQuincena(e.target.value)}><option value="mes">Mes completo</option><option value="primera">Primera quincena</option><option value="segunda">Segunda quincena</option></select></label>
      <p className="tiny">Montos en bolívares · {columnas.length} columnas del formato de contaduría</p>
    </div>
    <AdmModule key={tipo} api={api} coleccion={tipo} titulo={`Libro de ${nombre}`} textoNuevo={tipo === "COMPRAS" ? "+ Nueva compra" : "+ Nueva venta"}
      descripcion="Importa el CSV del libro de contaduría. El período contable se conserva aunque la factura sea de otro mes. Desliza la tabla para consultar todas las columnas."
      busqueda="Buscar por razón social, RIF, factura o control…" bancos={bancos} columnas={columnas}
      cabeceraTabla={<LibroCabecera tipo={tipo} acciones />} equivalencias={false} ficha
      prefill={{ PeriodoDesde: periodo.desde, PeriodoHasta: periodo.hasta }}
      filtro={filtro} claveFiltro={`${tipo}|${mes}|${quincena}`}
      ordenar={(a, b) => Number(a.Operacion) - Number(b.Operacion) || String(a.Fecha).localeCompare(String(b.Fecha))}
      celda={(key, f) => <LibroValor campo={columnas.find((c) => c.key === key)!} fila={f} />}
      accionesEncabezado={<><button className="btn sm ghost" disabled={!api.listo} onClick={() => setImportar(true)}>Importar CSV</button>
        <button className="btn sm ghost" disabled={!periodo.desde} onClick={() => descargarLibro(tipo, [], "csv", periodo)}>Plantilla CSV</button></>}
      accionesTabla={(filas) => <div className="libro-exportar"><button className="btn sm ghost" disabled={!filas.length} onClick={() => exportar(filas, "csv")}>CSV</button><button className="btn sm ghost" disabled={!filas.length} onClick={() => exportar(filas, "xlsx")}>Excel</button><button className="btn sm ghost" disabled={!filas.length} onClick={() => exportar(filas, "pdf")}>PDF / Imprimir</button></div>}
      panelSuperior={<div className="cards">{[["Operaciones", delPeriodo.length], ["Base imponible", (totales.Base || 0) + (totales.BaseImportacion || 0)], ["Impuesto IVA", (totales.IVA || 0) + (totales.IVAImportacion || 0)], ["IVA retenido", totales.IVARetenido || 0]].map(([label, valor]) => <div className="card-kpi" key={String(label)}><small>{label}</small><strong>{Number(valor).toLocaleString("es-VE", { minimumFractionDigits: label === "Operaciones" ? 0 : 2, maximumFractionDigits: 4 })}</strong></div>)}</div>}
      pieTabla={(filas) => { const sumas = totalesLibro(tipo, filas); return <tr>{columnas.map((c, i) => <td key={c.key}>{esImporteLibro(c) ? <LibroValor campo={c} fila={sumas} /> : i === 3 ? `TOTALES (${filas.length})` : ""}</td>)}<td /></tr>; }}
    />
    <p className="tiny">Excel, CSV y PDF incluyen las operaciones de la búsqueda y del período seleccionado, con las mismas columnas de contaduría. El PDF se guarda desde el diálogo de impresión en A3 horizontal.</p>
    {importar && <AdmImport api={api} coleccion={tipo} periodo={periodo} onCerrar={() => setImportar(false)} onImportado={(p) => { if (p?.desde) { setMes(p.desde.slice(0, 7)); setQuincena(p.desde.endsWith("-16") ? "segunda" : p.hasta.endsWith("-15") ? "primera" : "mes"); } }} />}
  </div>;
}
