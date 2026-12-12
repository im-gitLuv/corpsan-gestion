import { ADM_LIBRO_COLUMNAS, admCalcularFila, admR4, type AdmCampo, type AdmRow, type TipoLibro } from "./adm";
import { construirXlsx, type Celda, type Hoja } from "./fin-excel";
import { EMPRESA, membreteDocumento } from "./membrete";
import type { PeriodoLibro } from "./libro-import";

export const esImporteLibro = (c: AdmCampo) => c.tipo === "numero" && !["Operacion", "Alicuota", "AlicuotaImportacion"].includes(c.key);
export const fechaLibroVisible = (s: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(s ?? "")) ? String(s).split("-").reverse().join("/") : String(s ?? "");
const col = (n: number) => { let s = ""; while (n) { n--; s = String.fromCharCode(65 + n % 26) + s; n = Math.floor(n / 26); } return s; };
export const gruposLibro = (tipo: TipoLibro) => {
  const grupos: Array<{ nombre: string; desde: number; cantidad: number }> = [];
  ADM_LIBRO_COLUMNAS[tipo].forEach((c, i) => {
    const nombre = c.grupo || "";
    const ultimo = grupos[grupos.length - 1];
    if (ultimo?.nombre === nombre) ultimo.cantidad++;
    else grupos.push({ nombre, desde: i, cantidad: 1 });
  });
  return grupos;
};

export function totalesLibro(tipo: TipoLibro, filas: AdmRow[]): AdmRow {
  return Object.fromEntries(ADM_LIBRO_COLUMNAS[tipo].filter(esImporteLibro).map((c) => [c.key, admR4(filas.reduce((n, f) => n + (Number(admCalcularFila(tipo, f)[c.key]) || 0), 0))]));
}

function periodoTexto(filas: AdmRow[], periodo?: PeriodoLibro) {
  const rangos = [...new Set(filas.map((f) => f.PeriodoDesde && f.PeriodoHasta ? `Del ${fechaLibroVisible(f.PeriodoDesde)} al ${fechaLibroVisible(f.PeriodoHasta)}` : ""))].filter(Boolean);
  if (periodo?.desde && periodo.hasta) return `Del ${fechaLibroVisible(periodo.desde)} al ${fechaLibroVisible(periodo.hasta)}`;
  return rangos.length === 1 ? rangos[0] : rangos.length ? `Períodos contables: ${rangos.join(" · ")}` : "Todos los períodos";
}

export function hojaLibro(tipo: TipoLibro, entradas: AdmRow[], periodo?: PeriodoLibro): Hoja {
  const columnas = ADM_LIBRO_COLUMNAS[tipo], ultimo = col(columnas.length);
  const grupos = Array<string>(columnas.length).fill("");
  const combinadas = [`A1:${ultimo}1`, `A2:${ultimo}2`, `A3:${ultimo}3`];
  gruposLibro(tipo).forEach((g) => {
    grupos[g.desde] = g.nombre;
    if (g.cantidad > 1) combinadas.push(`${col(g.desde + 1)}4:${col(g.desde + g.cantidad)}4`);
  });
  const filas: Celda[][] = [
    [{ v: `${EMPRESA.nombre} · ${EMPRESA.rif} · ${EMPRESA.direccion}`, s: 2 }],
    [{ v: tipo === "COMPRAS" ? "Libro de Compras" : "Libro de Ventas", s: 1 }],
    [{ v: periodoTexto(entradas, periodo), s: 2 }],
    grupos.map((v) => ({ v, s: 5 })), columnas.map((c) => ({ v: c.label, s: 6 })),
  ];
  entradas.forEach((entrada, i) => {
    const f = admCalcularFila(tipo, entrada);
    filas.push(columnas.map((c) => ({ v: c.tipo === "numero" && f[c.key] !== "" && f[c.key] != null ? Number(f[c.key]) : c.tipo === "fecha" ? fechaLibroVisible(f[c.key]) : String(f[c.key] ?? ""), s: esImporteLibro(c) ? (i % 2 ? 10 : 8) : (i % 2 ? 9 : 7) })));
  });
  if (entradas.length) {
    const totales = totalesLibro(tipo, entradas);
    filas.push(columnas.map((c, i) => ({ v: esImporteLibro(c) ? totales[c.key] : i === 3 ? "TOTALES" : "", s: esImporteLibro(c) ? 13 : 11 })));
  }
  return { nombre: tipo === "COMPRAS" ? "L COMPRAS" : "L VENTAS", filas, combinadas, congelar: 5, fiscal: true,
    anchos: columnas.map((c, i) => i === 3 ? 42 : c.tipo === "fecha" ? 13 : esImporteLibro(c) ? 19 : i === 0 ? 8 : 17),
    alturas: { 1: 30, 2: 27, 3: 32, 4: 22, 5: 66 } };
}

export function csvLibro(tipo: TipoLibro, filas: AdmRow[], periodo?: PeriodoLibro): string {
  const hoja = hojaLibro(tipo, filas, periodo);
  const celda = (v: Celda) => {
    const valor = typeof v === "object" ? v.v : v;
    let s = typeof valor === "number" ? String(valor).replace(".", ",") : String(valor);
    if (typeof valor !== "number" && /^[=+@\-]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  return "\uFEFF" + hoja.filas.map((f) => Array.from({ length: ADM_LIBRO_COLUMNAS[tipo].length }, (_, i) => celda(f[i] ?? "")).join(";")).join("\r\n");
}

export function descargarLibro(tipo: TipoLibro, filas: AdmRow[], formato: "xlsx" | "csv", periodo?: PeriodoLibro) {
  const contenido = formato === "xlsx" ? construirXlsx([hojaLibro(tipo, filas, periodo)]).slice().buffer as ArrayBuffer : csvLibro(tipo, filas, periodo);
  const blob = new Blob([contenido], { type: formato === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob), enlace = document.createElement("a");
  enlace.href = url; enlace.download = `CorpSan-Libro-${tipo.toLowerCase()}-${periodo?.desde || "periodos"}${filas.length ? "" : "-plantilla"}.${formato}`; enlace.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
export function htmlLibro(tipo: TipoLibro, filas: AdmRow[], periodo?: PeriodoLibro): string {
  const columnas = ADM_LIBRO_COLUMNAS[tipo], totales = totalesLibro(tipo, filas);
  const celda = (c: AdmCampo, f: AdmRow) => f[c.key] === "" || f[c.key] == null ? "" : c.tipo === "fecha" ? fechaLibroVisible(f[c.key]) : c.tipo === "numero" ? Number(f[c.key]).toLocaleString("es-VE", { minimumFractionDigits: esImporteLibro(c) ? 2 : 0, maximumFractionDigits: 4 }) : String(f[c.key]);
  const titulo = tipo === "COMPRAS" ? "Libro de Compras" : "Libro de Ventas";
  return membreteDocumento(titulo, `<h1>${titulo}</h1><p>${esc(periodoTexto(filas, periodo))} · Montos en bolívares · ${filas.length} operaciones</p>
    <table class="libro"><colgroup>${columnas.map((_, i) => `<col${i === 3 ? ' style="width:10%"' : ""}>`).join("")}</colgroup><thead>
    <tr>${gruposLibro(tipo).map((g) => `<th colspan="${g.cantidad}">${esc(g.nombre)}</th>`).join("")}</tr>
    <tr>${columnas.map((c) => `<th>${esc(c.label)}</th>`).join("")}</tr></thead><tbody>
    ${filas.map((entrada) => { const f = admCalcularFila(tipo, entrada); return `<tr>${columnas.map((c) => `<td${esImporteLibro(c) ? ' class="numero"' : ""}>${esc(celda(c, f))}</td>`).join("")}</tr>`; }).join("")}
    <tr class="totales">${columnas.map((c, i) => `<td>${esImporteLibro(c) ? esc(celda(c, totales)) : i === 3 ? "TOTALES" : ""}</td>`).join("")}</tr>
    </tbody></table>`, `
    @page{size:A3 landscape;margin:8mm} .hoja{padding:0}.mb-head{height:65px}.mb-marca{top:4px}.mb-logo{height:36px}
    h1{font-size:17px;margin:0 0 5px}p{font-size:9px}.libro{width:100%;border-collapse:collapse;table-layout:fixed;font-size:6.3px}
    .libro th,.libro td{border:0.4px solid #b9bdc3;padding:4px 2px;overflow-wrap:anywhere;vertical-align:top}
    .libro th{background:#efefef;font-size:6.5px;text-align:center}.libro thead tr:first-child th{background:#fff1bc}
    .libro .numero{text-align:right}.libro tr:nth-child(even){background:#f6f6f6}.libro .totales{font-weight:bold;background:#fff1bc}
    @media print{.hoja{padding:0}.mb-head,.mb-pie{position:relative}.libro thead{display:table-header-group}.libro tr{break-inside:avoid}}
  `, "a3-horizontal");
}

export function imprimirLibro(tipo: TipoLibro, filas: AdmRow[], periodo?: PeriodoLibro): boolean {
  const ventana = window.open("", "_blank");
  if (!ventana) return false;
  ventana.document.write(htmlLibro(tipo, filas, periodo).replace("</body>", '<script>window.onload=function(){window.print();}</script></body>'));
  ventana.document.close();
  return true;
}
