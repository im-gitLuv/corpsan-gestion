// ════════════════════════════════════════════════════════════════
// Exportación a Excel (.xlsx) de las conciliaciones financieras.
// Genera un libro OpenXML real sin dependencias externas: un ZIP
// con entradas sin compresión y las hojas Resumen y Movimientos.
// ════════════════════════════════════════════════════════════════
import { accountKind, accountBalance, periodBalance, bankName, businessWeekLabel, expenseCategories, methodTotals, paymentMethod, roundMoney } from "./business";
import { flujos, semanasFin, type FinanzasData } from "./finanzas";

// ── Empaquetado ZIP (entradas sin compresión) ────────────────────────────────
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? (0xEDB88320 ^ (c >>> 1)) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
function crc32(bytes: Uint8Array): number {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function zip(entradas: Array<{ nombre: string; data: Uint8Array }>): Uint8Array {
  const encoder = new TextEncoder();
  const ahora = new Date();
  const hora = ((ahora.getHours() << 11) | (ahora.getMinutes() << 5) | (ahora.getSeconds() >> 1)) & 0xFFFF;
  const fecha = (((ahora.getFullYear() - 1980) & 0x7F) << 9) | ((ahora.getMonth() + 1) << 5) | ahora.getDate();
  const trozos: Uint8Array[] = [], central: Uint8Array[] = [];
  let offset = 0;
  for (const e of entradas) {
    const nombre = encoder.encode(e.nombre), crc = crc32(e.data), size = e.data.length;
    const local = new Uint8Array(30 + nombre.length), lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true); lv.setUint16(8, 0, true);
    lv.setUint16(10, hora, true); lv.setUint16(12, fecha, true);
    lv.setUint32(14, crc, true); lv.setUint32(18, size, true); lv.setUint32(22, size, true);
    lv.setUint16(26, nombre.length, true); lv.setUint16(28, 0, true);
    local.set(nombre, 30);
    trozos.push(local, e.data);
    const cd = new Uint8Array(46 + nombre.length), cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true);
    cv.setUint16(12, hora, true); cv.setUint16(14, fecha, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, size, true); cv.setUint32(24, size, true);
    cv.setUint16(28, nombre.length, true); cv.setUint32(42, offset, true);
    cd.set(nombre, 46);
    central.push(cd);
    offset += local.length + size;
  }
  const centralSize = central.reduce((s, c) => s + c.length, 0);
  const eocd = new Uint8Array(22), ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entradas.length, true); ev.setUint16(10, entradas.length, true);
  ev.setUint32(12, centralSize, true); ev.setUint32(16, offset, true);
  const out = new Uint8Array(offset + centralSize + 22);
  let pos = 0;
  for (const trozo of [...trozos, ...central, eocd]) { out.set(trozo, pos); pos += trozo.length; }
  return out;
}

// ── Hoja de cálculo ──────────────────────────────────────────────────────────
const xml = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" }[c]!));
const colName = (n: number) => { let s = ""; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };

/** Estilos (índices de cellXfs): 0 normal · 1 título · 2 subtítulo · 3 etiqueta · 4 valor
 *  · 5 sección · 6 encabezado de tabla · 7 texto · 8 monto · 9 texto banda · 10 monto banda
 *  · 11 texto negrita · 12 monto negrita · 13 monto total (relleno amarillo). */
const STYLE_TITLE = 1, STYLE_SUBTITLE = 2, STYLE_LABEL = 3, STYLE_VALUE = 4, STYLE_SECTION = 5,
  STYLE_HEADER = 6, STYLE_TEXT = 7, STYLE_MONEY = 8, STYLE_TEXT_BAND = 9, STYLE_MONEY_BAND = 10,
  STYLE_TEXT_BOLD = 11, STYLE_MONEY_BOLD = 12, STYLE_TOTAL = 13;

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="#,##0.00"/></numFmts>
<fonts count="5">
<font><sz val="11"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><name val="Calibri"/></font>
<font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
<font><b/><sz val="18"/><color rgb="FF2B3038"/><name val="Calibri"/></font>
<font><b/><sz val="13"/><color rgb="FF2B3038"/><name val="Calibri"/></font>
</fonts>
<fills count="5">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFFDB913"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF2B3038"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF4F7FB"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="2">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color rgb="FFC9D3E0"/></left><right style="thin"><color rgb="FFC9D3E0"/></right><top style="thin"><color rgb="FFC9D3E0"/></top><bottom style="thin"><color rgb="FFC9D3E0"/></bottom><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="14">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="4" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1"/>
<xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1" applyBorder="1"/>
<xf numFmtId="164" fontId="0" fillId="4" borderId="1" xfId="0" applyNumberFormat="1" applyFill="1" applyBorder="1"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>
<xf numFmtId="164" fontId="1" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1"/>
<xf numFmtId="164" fontId="1" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

export type Celda = string | number | { v: string | number; s: number };
export interface Hoja {
  nombre: string;
  filas: Celda[][];
  /** Anchos de columna en caracteres (índice 0 = columna A). */
  anchos?: number[];
  /** Rango de celdas combinadas, p. ej. "A1:J1". */
  combinadas?: string[];
  /** Filas congeladas desde arriba (1 = solo el encabezado). */
  congelar?: number;
  alturas?: Record<number, number>;
  /** Configuración de los libros fiscales anchos. */
  fiscal?: boolean;
}

function hojaXML(hoja: Hoja): string {
  const filas = hoja.filas.map((fila, r) => {
    const celdas = fila.map((c, i) => {
      const ref = colName(i + 1) + (r + 1);
      const valor = typeof c === "object" && c !== null ? c : { v: c, s: STYLE_TEXT };
      if (typeof valor.v === "number" && Number.isFinite(valor.v))
        return `<c r="${ref}" s="${valor.s}"><v>${valor.v}</v></c>`;
      const texto = String(valor.v ?? "");
      if (texto === "") return "";
      return `<c r="${ref}" s="${valor.s}" t="inlineStr"><is><t xml:space="preserve">${xml(texto)}</t></is></c>`;
    }).join("");
    const altura = hoja.alturas?.[r + 1];
    return `<row r="${r + 1}"${altura ? ` ht="${altura}" customHeight="1"` : ""}>${celdas}</row>`;
  }).join("");
  const maxCol = Math.max(1, ...hoja.filas.map(f => f.length));
  const cols = hoja.anchos?.length
    ? `<cols>${hoja.anchos.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>` : "";
  const vista = hoja.congelar
    ? `<sheetViews><sheetView workbookViewId="0"><pane ySplit="${hoja.congelar}" topLeftCell="A${hoja.congelar + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
    : `<sheetViews><sheetView workbookViewId="0"/></sheetViews>`;
  const combinadas = hoja.combinadas?.length
    ? `<mergeCells count="${hoja.combinadas.length}">${hoja.combinadas.map(r => `<mergeCell ref="${r}"/>`).join("")}</mergeCells>` : "";
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${hoja.fiscal ? '<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>' : ""}<dimension ref="A1:${colName(maxCol)}${Math.max(1, hoja.filas.length)}"/>${vista}<sheetFormatPr defaultRowHeight="15"/>${cols}<sheetData>${filas}</sheetData>${combinadas}${hoja.fiscal ? '<printOptions horizontalCentered="1"/><pageMargins left="0.25" right="0.25" top="0.4" bottom="0.4" header="0.15" footer="0.15"/><pageSetup paperSize="8" orientation="landscape" fitToWidth="1" fitToHeight="0"/>' : ""}</worksheet>`;
}

/** Ensambla el libro XLSX a partir de hojas ya construidas. */
export function construirXlsx(hojas: Hoja[]): Uint8Array {
  const encoder = new TextEncoder();
  const nombres = hojas.map((h, i) => ({ nombre: h.nombre, ref: `xl/worksheets/sheet${i + 1}.xml` }));
  const tipos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${nombres.map(n => `<Override PartName="/${n.ref}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`;
  const relsRaiz = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${hojas.map((h, i) => `<sheet name="${xml(h.nombre)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets><definedNames>${hojas.map((h, i) => h.fiscal ? `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${xml(h.nombre.replace(/'/g, "''"))}'!$1:$5</definedName>` : "").join("")}</definedNames></workbook>`;
  const relsWorkbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${hojas.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${hojas.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
  return zip([
    { nombre: "[Content_Types].xml", data: encoder.encode(tipos) },
    { nombre: "_rels/.rels", data: encoder.encode(relsRaiz) },
    { nombre: "xl/workbook.xml", data: encoder.encode(workbook) },
    { nombre: "xl/_rels/workbook.xml.rels", data: encoder.encode(relsWorkbook) },
    { nombre: "xl/styles.xml", data: encoder.encode(STYLES_XML) },
    ...hojas.map((h, i) => ({ nombre: `xl/worksheets/sheet${i + 1}.xml`, data: encoder.encode(hojaXML(h)) })),
  ]);
}

// ── Documento de conciliación ────────────────────────────────────────────────
export interface SeleccionExcel {
  /** Cuentas incluidas. Vacío = todas. */
  cuentas: string[];
  desde: string;
  hasta: string;
  modo: "semana" | "mes" | "rango";
  usuario: string;
}
const dinero = (n: number | null) => (n === null ? "Pendiente" : n);

/** Construye las hojas Resumen y Movimientos de una conciliación. */
export function hojasConciliacion(data: FinanzasData, seleccion: SeleccionExcel): Hoja[] {
  const cuentas = seleccion.cuentas.length ? data.cuentas.filter(c => seleccion.cuentas.includes(c.Cuenta)) : data.cuentas;
  const ids = cuentas.map(c => c.Cuenta);
  const movimientos = data.movimientos
    .filter(r => ids.includes(r.Cuenta) && r.Fecha >= seleccion.desde && r.Fecha <= seleccion.hasta)
    .sort((a, b) => a.Fecha.localeCompare(b.Fecha) || a.ID.localeCompare(b.ID));
  const flujo = flujos(movimientos);
  const inicialTotal = cuentas.length && cuentas.every(c => periodBalance(data, c.Cuenta, seleccion.desde) !== null)
    ? roundMoney(cuentas.reduce((s, c) => s + Number(periodBalance(data, c.Cuenta, seleccion.desde)), 0)) : null;
  const finalTotal = cuentas.length && cuentas.every(c => accountBalance(data, c.Cuenta, seleccion.hasta) !== null)
    ? roundMoney(cuentas.reduce((s, c) => s + Number(accountBalance(data, c.Cuenta, seleccion.hasta)), 0)) : null;
  const etiquetaModo = seleccion.modo === "semana" ? "Semana empresarial · " + businessWeekLabel(seleccion.desde)
    : seleccion.modo === "mes" ? "Mes cerrado" : "Rango de fechas";

  // ── Hoja Resumen ──
  const resumen: Celda[][] = [];
  const anchoResumen = 10;
  resumen.push([{ v: "CorpSan · Corporación Santamaría, C.A.", s: STYLE_TITLE }]);
  resumen.push([{ v: "Conciliación bancaria · " + etiquetaModo, s: STYLE_SUBTITLE }]);
  resumen.push([]);
  resumen.push([{ v: "Período", s: STYLE_LABEL }, { v: `${seleccion.desde} al ${seleccion.hasta}`, s: STYLE_VALUE }]);
  resumen.push([{ v: "Cuentas incluidas", s: STYLE_LABEL }, { v: cuentas.length === data.cuentas.length ? `Todas (${cuentas.length})` : cuentas.map(c => `${bankName(c)} · ${accountKind(c)}`).join(" · "), s: STYLE_VALUE }]);
  resumen.push([{ v: "Generado", s: STYLE_LABEL }, { v: new Date().toLocaleString("es-VE", { timeZone: "America/Caracas" }) + " · " + seleccion.usuario, s: STYLE_VALUE }]);
  resumen.push([{ v: "Moneda", s: STYLE_LABEL }, { v: "Bolívares (Bs)", s: STYLE_VALUE }]);
  resumen.push([]);
  resumen.push([{ v: "Totales del período", s: STYLE_SECTION }]);
  resumen.push([{ v: "Concepto", s: STYLE_HEADER }, { v: "Monto Bs", s: STYLE_HEADER }]);
  const totales: Array<[string, number | null]> = [
    ["Saldo inicial del período", inicialTotal],
    ["Ingresos", flujo.entradas],
    ["Egresos", flujo.salidas],
    ["Neto de ingresos y egresos", flujo.variacion],
    ["Transferencias propias recibidas", flujo.transferenciasEntrada],
    ["Transferencias propias enviadas", flujo.transferenciasSalida],
    ["Variación bancaria (con transferencias)", flujo.variacionBancaria],
    ["Saldo final del período", finalTotal],
  ];
  totales.forEach(([label, monto], i) => resumen.push([{ v: label, s: i === totales.length - 1 ? STYLE_TEXT_BOLD : STYLE_TEXT }, { v: dinero(monto), s: i === totales.length - 1 ? STYLE_TOTAL : monto === null ? STYLE_TEXT : STYLE_MONEY }]));
  resumen.push([]);
  resumen.push([{ v: "Resumen por banco y cuenta", s: STYLE_SECTION }]);
  resumen.push(["Banco", "Tipo de cuenta", "N° de cuenta", "Saldo inicial", "Ingresos", "Egresos", "Transf. recibidas", "Transf. enviadas", "Ajustes del período", "Saldo final"].map(h => ({ v: h, s: STYLE_HEADER })));
  cuentas.forEach(c => {
    const movs = movimientos.filter(r => r.Cuenta === c.Cuenta), f = flujos(movs);
    const inicial = periodBalance(data, c.Cuenta, seleccion.desde), final = accountBalance(data, c.Cuenta, seleccion.hasta);
    const ajuste = inicial === null || final === null ? 0 : roundMoney(final - inicial - movs.reduce((s, r) => s + (r.Tipo === "ENTRADA" ? Number(r.Monto) : -Number(r.Monto)), 0));
    resumen.push([bankName(c), accountKind(c), String(c.Numero || ""),
      { v: dinero(inicial), s: inicial === null ? STYLE_TEXT : STYLE_MONEY },
      { v: f.entradas, s: STYLE_MONEY }, { v: f.salidas, s: STYLE_MONEY },
      { v: f.transferenciasEntrada, s: STYLE_MONEY }, { v: f.transferenciasSalida, s: STYLE_MONEY },
      { v: ajuste, s: STYLE_MONEY }, { v: dinero(final), s: final === null ? STYLE_TEXT : STYLE_MONEY }]);
  });
  resumen.push([{ v: "TOTAL (" + cuentas.length + " cuenta" + (cuentas.length === 1 ? "" : "s") + ")", s: STYLE_TEXT_BOLD },
    { v: "", s: STYLE_TEXT }, { v: "", s: STYLE_TEXT },
    { v: dinero(inicialTotal), s: inicialTotal === null ? STYLE_TEXT_BOLD : STYLE_TOTAL },
    { v: flujo.entradas, s: STYLE_TOTAL }, { v: flujo.salidas, s: STYLE_TOTAL },
    { v: flujo.transferenciasEntrada, s: STYLE_TOTAL }, { v: flujo.transferenciasSalida, s: STYLE_TOTAL },
    { v: "", s: STYLE_TEXT }, { v: dinero(finalTotal), s: finalTotal === null ? STYLE_TEXT_BOLD : STYLE_TOTAL }]);
  resumen.push([]);
  resumen.push([{ v: "Subtotales por método de pago", s: STYLE_SECTION }]);
  resumen.push([{ v: "Método", s: STYLE_HEADER }, { v: "Ingresos Bs", s: STYLE_HEADER }, { v: "Egresos Bs", s: STYLE_HEADER }]);
  const metodos = Object.entries(methodTotals(movimientos));
  if (metodos.length) metodos.forEach(([m, t]) => resumen.push([m, { v: t.entradas, s: STYLE_MONEY }, { v: t.salidas, s: STYLE_MONEY }]));
  else resumen.push([{ v: "Sin movimientos en este período.", s: STYLE_TEXT }, "", ""]);
  resumen.push([]);
  resumen.push([{ v: "Gastos por categoría", s: STYLE_SECTION }]);
  resumen.push([{ v: "Código", s: STYLE_HEADER }, { v: "Categoría", s: STYLE_HEADER }, { v: "Total Bs", s: STYLE_HEADER }]);
  const gastos = expenseCategories(data, movimientos);
  if (gastos.length) gastos.forEach(g => resumen.push([g.codigo || "Sin código", g.nombre, { v: g.monto, s: STYLE_MONEY }]));
  else resumen.push([{ v: "Sin salidas en este período.", s: STYLE_TEXT }, "", ""]);
  // Desglose semanal: solo cuando el período abarca más de una semana.
  const semanas = semanasFin(seleccion.desde, seleccion.hasta, movimientos);
  if (semanas.length > 1) {
    resumen.push([]);
    resumen.push([{ v: "Desglose semana a semana", s: STYLE_SECTION }]);
    resumen.push(["Semana", "Desde", "Hasta", "Ingresos Bs", "Egresos Bs", "Movimientos"].map(h => ({ v: h, s: STYLE_HEADER })));
    semanas.forEach(s => resumen.push([businessWeekLabel(s.inicio), s.desde, s.hasta, { v: s.entradas, s: STYLE_MONEY }, { v: s.salidas, s: STYLE_MONEY }, s.cantidad]));
  }
  const hojaResumen: Hoja = {
    nombre: "Resumen",
    filas: resumen,
    anchos: [34, 30, 22, 16, 15, 15, 17, 17, 16, 16],
    combinadas: [`A1:${colName(anchoResumen)}1`, `A2:${colName(anchoResumen)}2`],
  };

  // ── Hoja Movimientos ──
  const detalle: Celda[][] = [];
  detalle.push(["Fecha", "Semana", "Banco", "Tipo de cuenta", "Método", "Tipo", "Monto Bs", "Referencia", "Concepto", "Contraparte", "Categoría", "Conciliado"].map(h => ({ v: h, s: STYLE_HEADER })));
  movimientos.forEach((r, i) => {
    const c = cuentas.find(x => x.Cuenta === r.Cuenta);
    const banda = i % 2 ? STYLE_TEXT_BAND : STYLE_TEXT;
    const bandaMonto = i % 2 ? STYLE_MONEY_BAND : STYLE_MONEY;
    detalle.push([
      { v: r.Fecha, s: banda }, { v: businessWeekLabel(r.Fecha), s: banda },
      { v: bankName(c), s: banda }, { v: accountKind(c), s: banda },
      { v: paymentMethod(r.Metodo), s: banda },
      { v: r.Tipo, s: banda }, { v: Number(r.Monto), s: bandaMonto },
      { v: r.Referencia || "", s: banda }, { v: r.Concepto || "", s: banda },
      { v: r.Contraparte || "", s: banda },
      { v: r.Codigo ? `${r.Codigo} · ${data.categorias.find(k => k.Codigo === r.Codigo)?.Nombre || "Sin clasificar"}` : "Sin clasificar", s: banda },
      { v: r.Conciliado, s: banda },
    ]);
  });
  if (!movimientos.length) detalle.push([{ v: "Sin movimientos para esta selección.", s: STYLE_TEXT }, "", "", "", "", "", "", "", "", "", "", ""]);
  detalle.push([{ v: "TOTAL (" + movimientos.length + " movimientos)", s: STYLE_TEXT_BOLD }, "", "", "", "", "",
    { v: flujo.variacionBancaria, s: STYLE_TOTAL }, "", "", "", "", ""]);
  const hojaMovimientos: Hoja = {
    nombre: "Movimientos",
    filas: detalle,
    anchos: [12, 24, 22, 14, 18, 10, 15, 16, 42, 26, 30, 12],
    congelar: 1,
  };
  return [hojaResumen, hojaMovimientos];
}

/** Genera y descarga el Excel de conciliación con el nombre del período y las cuentas. */
export function descargarExcelConciliacion(data: FinanzasData, seleccion: SeleccionExcel): string {
  const bytes = construirXlsx(hojasConciliacion(data, seleccion));
  const cuentas = seleccion.cuentas.length ? data.cuentas.filter(c => seleccion.cuentas.includes(c.Cuenta)) : data.cuentas;
  const etiqueta = cuentas.length === 1 ? bankName(cuentas[0]).normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").toLowerCase()
    : cuentas.length === data.cuentas.length ? "todas-las-cuentas" : "cuentas-seleccionadas";
  const nombre = `CorpSan-Conciliacion-${etiqueta}-${seleccion.desde}_${seleccion.hasta}.xlsx`;
  const blob = new Blob([bytes.slice().buffer as ArrayBuffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return nombre;
}

/** Solo para pruebas y vista previa: total de movimientos que incluiría el Excel. */
export function totalMovimientosExcel(data: FinanzasData, seleccion: SeleccionExcel): number {
  const ids = seleccion.cuentas.length ? seleccion.cuentas : data.cuentas.map(c => c.Cuenta);
  return data.movimientos.filter(r => ids.includes(r.Cuenta) && r.Fecha >= seleccion.desde && r.Fecha <= seleccion.hasta).length;
}
