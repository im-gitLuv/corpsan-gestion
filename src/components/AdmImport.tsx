"use client";

/**
 * Importación en lote de una colección administrativa: archivo CSV, texto
 * pegado o columnas copiadas de Excel. Todo se revisa antes de guardar y,
 * si una sola fila tiene errores, no se escribe nada.
 */
import { useMemo, useRef, useState } from "react";
import { Ic, Icons } from "@/components/icons";
import { useToast } from "@/components/Toaster";
import { admCelda } from "@/components/AdmModule";
import { ADM_COLECCIONES, ADM_LIBRO_COLUMNAS, admEsLibro, admPrepararImportacion, type AdmRow } from "@/lib/adm";
import { parsearImportacion, textosImportacion } from "@/lib/adm-import";
import type { AdmApi } from "@/lib/adm-store";
import type { PeriodoLibro } from "@/lib/libro-import";
import { gruposLibro } from "@/lib/libro-export";

const MAX_ERRORES = 15, VISTA_PREVIA = 5;

export default function AdmImport({ api, coleccion, onCerrar, periodo, onImportado }: { api: AdmApi; coleccion: string; onCerrar: () => void; periodo?: PeriodoLibro; onImportado?: (periodo?: PeriodoLibro) => void }) {
  const def = ADM_COLECCIONES[coleccion];
  const textos = textosImportacion(coleccion);
  const { toast } = useToast();
  const [texto, setTexto] = useState("");
  const [archivo, setArchivo] = useState("");
  const [importando, setImportando] = useState(false);
  const [error, setError] = useState("");
  const entrada = useRef<HTMLInputElement>(null);
  const hoy = useMemo(() => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Caracas" }), []);
  const libro = admEsLibro(coleccion);
  const [desde, setDesde] = useState(periodo?.desde || hoy.slice(0, 7) + "-01");
  const [hasta, setHasta] = useState(periodo?.hasta || hoy);

  const analisis = useMemo(() => {
    const parseado = parsearImportacion(coleccion, texto, { desde, hasta });
    // El total solo viaja para comprobar los importes: el sistema lo calcula.
    const entradas = parseado.entradas.map((f) => { if (coleccion !== "FACTURAS") return f; const { Total, ...resto } = f; return resto as AdmRow; });
    const noCuadran = coleccion === "FACTURAS"
      ? parseado.entradas
        .filter((f) => Number(f.Total) > 0 && Math.abs(Number(f.Total) - (Number(f.Base) || 0) - (Number(f.IVA) || 0)) > 0.005)
        .map((f) => Number(f._linea))
      : [];
    const preparacion = parseado.error ? null : admPrepararImportacion(coleccion, entradas, api.datos[coleccion] || [], hoy);
    const errores = [...parseado.errores, ...(preparacion?.errores || [])].sort((a, b) => a.linea - b.linea);
    return { entradas, reconocidas: parseado.reconocidas, noCuadran, errores, error: parseado.error, omitidas: preparacion?.duplicadas.length || 0, completadas: preparacion?.completadas.length || 0 };
  }, [coleccion, texto, api.datos, hoy, desde, hasta]);
  // Una misma fila puede tener más de un error: se cuenta una vez.
  const filasConError = new Set(analisis.errores.map((e) => e.linea)).size;
  const nuevas = analisis.entradas.length - analisis.omitidas - filasConError;
  // Registros ya guardados a los que el archivo aporta datos que les faltaban.
  const porCompletar = analisis.completadas;
  const que = textos?.que || "registro";
  const plural = (n: number) => (n === 1 ? que : `${que}s`);
  const columnas = admEsLibro(coleccion) ? ADM_LIBRO_COLUMNAS[coleccion] : def.campos.filter((c) => c.tabla && !c.oculto).slice(0, 6);

  async function leerArchivo(file: File) {
    const buffer = await file.arrayBuffer();
    let contenido = new TextDecoder("utf-8").decode(buffer);
    // El «CSV» clásico de Excel viene en Windows-1252: si la lectura UTF-8 rompe caracteres, se relee.
    if (contenido.includes("\uFFFD")) {
      try { contenido = new TextDecoder("windows-1252").decode(buffer); } catch { /* se conserva la lectura UTF-8 */ }
    }
    setArchivo(file.name);
    setTexto(contenido.replace(/^\uFEFF/, ""));
  }

  async function importar() {
    setError("");
    setImportando(true);
    try {
      const r = await api.importar(coleccion, analisis.entradas, archivo);
      if (!r.creadas && !r.completadas) { setError(r.msg || "No había nada nuevo que guardar."); return; }
      const partes = [
        r.creadas ? `${r.creadas} ${plural(r.creadas)} nueva${r.creadas === 1 ? "" : "s"}` : "",
        r.completadas ? `${r.completadas} completada${r.completadas === 1 ? "" : "s"} con los datos del archivo` : "",
      ].filter(Boolean);
      toast(`Importación guardada: ${partes.join(" · ")}${r.omitidas ? ` · ${r.omitidas} ya estaban` : ""}.`, false);
      const primera = analisis.entradas[0];
      onImportado?.(primera?.PeriodoDesde ? { desde: String(primera.PeriodoDesde), hasta: String(primera.PeriodoHasta) } : undefined);
      onCerrar();
    } catch (e) {
      setError((e as Error).message || "No se pudo importar");
    } finally {
      setImportando(false);
    }
  }

  return (
    <div className="overlay open" onMouseDown={(e) => { if (e.target === e.currentTarget && !importando) onCerrar(); }}>
      <div className="modal wide" role="dialog" aria-label={`Importar · ${def.nombre}`}>
        <button type="button" className="modal-close" aria-label="Cerrar" onClick={onCerrar} disabled={importando}>×</button>
        <h3>Importar · {def.nombre}</h3>
        <p className="tiny" style={{ color: "#6d6d72" }}>{textos?.descripcion}</p>
        {libro && <div className="adm-filtros">
          <label>Período contable desde<input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} disabled={importando} /></label>
          <label>Hasta<input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} disabled={importando} /></label>
          <p className="tiny">Si el CSV incluye «Del… al…», se usará el período del archivo. Conserva todas las columnas, aunque estén vacías.</p>
        </div>}
        <div className="adm-import-archivo">
          <input
            ref={entrada}
            type="file"
            accept=".csv,.txt"
            hidden
            data-testid="importar-archivo"
            onChange={(e) => { const f = e.target.files?.[0]; if (f) void leerArchivo(f).catch(() => setError("No se pudo leer el archivo CSV.")); e.target.value = ""; }}
          />
          <button type="button" className="btn sm ghost" disabled={importando} onClick={() => entrada.current?.click()}>
            <Ic d={Icons.download} /> Elegir archivo CSV
          </button>
          <span className="tiny">{archivo || "También puedes pegar los datos en el cuadro."}</span>
        </div>
        <textarea
          rows={9}
          style={{ width: "100%", fontFamily: "monospace", fontSize: 12 }}
          placeholder={libro ? columnas.map((c) => c.label).join(";") : "Factura N°;N° de control;Fecha emisión;Estatus;Moneda;Cliente;Concepto;Base imponible;IVA\n0001001;00-0000101;05/03/2021;CONTABILIZADA;USD;Cliente de ejemplo, C.A.;Servicio de transporte;1000,00;160,00"}
          value={texto}
          onChange={(e) => { setTexto(e.target.value); setArchivo(""); }}
          disabled={importando}
        />
        {!texto && <p className="tiny">{libro ? "Puedes incluir el membrete, los grupos y la fila de totales del Excel; se importan únicamente las operaciones." : "La primera línea debe traer el nombre de cada columna; las que no se reconozcan se ignoran."}</p>}
        {texto && analisis.error && <p className="adm-notice error" role="alert">{analisis.error}</p>}
        {texto && !analisis.error && (
          <>
            <p className="tiny">
              Se reconocieron <b>{analisis.entradas.length}</b> {plural(analisis.entradas.length)}:{" "}
              <b>{Math.max(0, nuevas)}</b> nuevas · {analisis.omitidas} ya registradas · {filasConError} con error.
              {porCompletar > 0 && <> De las ya registradas, <b>{porCompletar}</b> {porCompletar === 1 ? "recibe" : "reciben"} los datos que les faltaban; lo escrito antes se conserva.</>}
            </p>
            <p className="tiny">
              Columnas leídas: {analisis.reconocidas.map((k) => def.campos.find((c) => c.key === k)?.label || k).join(", ")}.
            </p>
            {libro && analisis.entradas[0] && <p className="adm-notice">Período del libro: <b>{String(analisis.entradas[0].PeriodoDesde)} al {String(analisis.entradas[0].PeriodoHasta)}</b>. Las fechas de factura se conservan.</p>}
          </>
        )}
        {analisis.noCuadran.length > 0 && (
          <p className="adm-notice" role="status">
            El monto total no coincide con base + IVA en {analisis.noCuadran.length} {plural(analisis.noCuadran.length)} (líneas {analisis.noCuadran.slice(0, 12).join(", ")}
            {analisis.noCuadran.length > 12 ? "…" : ""}). Se guarda el total que calcula el sistema.
          </p>
        )}
        {analisis.errores.length > 0 && (
          <div className="adm-notice error" role="alert">
            <p style={{ margin: "0 0 6px" }}><b>No se guarda nada hasta corregir estas filas:</b></p>
            <ul className="adm-errores">
              {analisis.errores.slice(0, MAX_ERRORES).map((e, i) => <li key={`${e.linea}-${i}`}>Línea {e.linea}: {e.msg}</li>)}
            </ul>
            {analisis.errores.length > MAX_ERRORES && <p style={{ margin: "6px 0 0" }}>… y {analisis.errores.length - MAX_ERRORES} más.</p>}
          </div>
        )}
        {texto && !analisis.error && analisis.entradas.length > 0 && (
          <div className="tbl-wrap adm-import-vista">
            <table className="tbl">
              <thead>{admEsLibro(coleccion) && <tr>{gruposLibro(coleccion).map((g) => <th key={g.desde} colSpan={g.cantidad}>{g.nombre || "Documento"}</th>)}</tr>}<tr>{columnas.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
              <tbody>
                {analisis.entradas.slice(0, VISTA_PREVIA).map((f) => (
                  <tr key={String(f._linea)}>{columnas.map((c) => <td key={c.key}>{libro ? c.tipo === "numero" && typeof f[c.key] === "number" ? Number(f[c.key]).toLocaleString("es-VE", { maximumFractionDigits: 4 }) : String(f[c.key] ?? "—") : admCelda(c, f, true)}</td>)}</tr>
                ))}
              </tbody>
            </table>
            <p className="tiny" style={{ padding: "8px 14px" }}>Primeras {Math.min(VISTA_PREVIA, analisis.entradas.length)} de {analisis.entradas.length}.</p>
          </div>
        )}
        {error && <p className="adm-form-error" role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn sm ghost" onClick={onCerrar} disabled={importando}>Cancelar</button>
          <button
            type="button"
            className="btn sm"
            disabled={importando || !!analisis.error || (nuevas <= 0 && !porCompletar) || analisis.errores.length > 0}
            onClick={() => void importar()}
          >{importando ? "Importando…" : analisis.errores.length ? "Corrige los errores" : nuevas > 0 ? `Importar ${nuevas}` : porCompletar ? `Completar ${porCompletar}` : "Importar"}</button>
        </div>
      </div>
    </div>
  );
}
