// ════════════════════════════════════════════════════════════════
// Importación en lote de colecciones administrativas.
// Lee un CSV (, ; o tabulador), columnas pegadas desde Excel o un
// archivo .csv y entrega filas con los tipos del esquema. La validación
// y los códigos las aplica después admPrepararImportacion, con las
// mismas reglas en el navegador y en el backend.
// ════════════════════════════════════════════════════════════════
import { ADM_COLECCIONES, ADM_ESTATUS_FACTURA, admR4, type AdmRow } from "./adm";
import { parsearLibro, type PeriodoLibro } from "./libro-import";

interface EsquemaImportacion {
  descripcion: string;
  /** Cómo se llama cada fila: «factura», «compra». */
  que: string;
  /** Encabezado normalizado → clave del campo. */
  mapa: Record<string, string>;
  /** Encabezados que cambian de fecha o versión: se reconocen por cómo empiezan. */
  prefijos?: Array<[string, string]>;
  /** Orden de las columnas cuando el archivo no trae encabezado. */
  sinEncabezado?: string[];
  porDefecto?: AdmRow;
}

/** Minúsculas, sin tildes ni símbolos: «Nº CONTROL» y «N° de control» dan «no control». */
export function normalizarEncabezado(celda: string): string {
  return String(celda ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[°ºª]/g, "o").replace(/[^a-z0-9]+/g, " ").trim();
}

const mapaNormalizado = (mapa: Record<string, string>) => Object.fromEntries(
  Object.entries(mapa).map(([k, v]) => [normalizarEncabezado(k), v]),
);

const MAPA_COMPRAS: Record<string, string> = {
  fecha: "Fecha", proveedor: "Proveedor", rif: "RIF", tipo: "Tipo", documento: "Documento",
  "n de control": "NControl", "n control": "NControl", "n° de control": "NControl", "n° control": "NControl",
  "no de control": "NControl", "n control.": "NControl",
  base: "Base", "base imponible": "Base", iva: "IVA", "iva %": "IVA",
  total: "Total", "retencion islr": "RetencionISLR", retencion: "RetencionISLR",
  "n comprobante": "NComprobante", "n° comprobante": "NComprobante",
  "forma de pago": "FormaPago", "forma pago": "FormaPago", banco: "Banco", concepto: "Concepto",
};

/** Encabezados de la relación de facturación y de las columnas del propio sistema. */
const MAPA_FACTURAS: Record<string, string> = {
  "fecha emision": "Fecha", fecha: "Fecha", "fecha entrega cliente": "Fecha", "fecha entrega": "Fecha", "fecha factura": "Fecha",
  "factura no": "Factura", factura: "Factura", nofact: "Factura", "no factura": "Factura", "n factura": "Factura", "numero factura": "Factura",
  "no de control": "NControl", "no control": "NControl", "n control": "NControl", "numero de control": "NControl", control: "NControl",
  estatus: "Estatus",
  cliente: "Cliente",
  rif: "RIF",
  "domicilio fiscal": "Direccion", direccion: "Direccion", "direccion fiscal": "Direccion",
  ot: "OT", "ot vinculada": "OT",
  concepto: "Concepto", "producto o servicio facturado": "Concepto", "producto o servicio": "Concepto",
  producto: "Concepto", servicio: "Concepto", descripcion: "Concepto",
  "periodo desde": "PeriodoInicio", desde: "PeriodoInicio",
  "periodo hasta": "PeriodoFin", hasta: "PeriodoFin",
  "lugar ejecucion": "Lugar", "lugar de ejecucion": "Lugar", lugar: "Lugar",
  placa: "Placa",
  moneda: "Moneda",
  base: "Base", "base imponible": "Base", "sub total": "Base", "sub total usd": "Base", subtotal: "Base", "subtotal usd": "Base",
  iva: "IVA", "i v a": "IVA", "i v a usd": "IVA",
  total: "Total", "monto total": "Total", "monto total usd": "Total",
  "retencion islr": "RetencionISLR", "retencion islr aplicada": "RetencionISLR",
  cobrada: "Cobrada",
  "monto cobrado": "MontoCobrado",
  "fecha cobro": "FechaCobro", "fecha de cobro": "FechaCobro", "fecha pago": "FechaCobro",
  "metodo cobro": "MetodoCobro", "metodo de cobro": "MetodoCobro",
  "referencia cobro": "ReferenciaCobro", "referencia del cobro": "ReferenciaCobro",
  "fact contabilizacion pdvsa": "FechaContab", "contabilizacion pdvsa": "FechaContab", "contabilizada por pdvsa": "FechaContab",
  "fecha nueva de contabilizacion": "FechaContabNueva", "fecha nueva fact contabilizacion pdvsa": "FechaContabNueva",
  "fecha nueva contabilizacion pdvsa": "FechaContabNueva",
  observaciones: "Observaciones",
  comentario: "Comentario", "observacion comentario": "Comentario",
};

const ESQUEMAS: Record<string, EsquemaImportacion> = {
  VENTAS: {
    descripcion: "Carga el CSV del libro de ventas de contaduría. Conserva sus 29 columnas, incluidos los encabezados repetidos.",
    que: "venta", mapa: {},
  },
  COMPRAS: {
    descripcion: "Pega aquí las columnas copiadas de Excel (una compra por fila) o carga un CSV.",
    que: "compra",
    mapa: MAPA_COMPRAS,
    sinEncabezado: ["Fecha", "Proveedor", "RIF", "Tipo", "Documento", "NControl", "Base", "IVA", "RetencionISLR", "FormaPago", "Banco", "Concepto"],
    porDefecto: { Tipo: "Compra", Documento: "Factura", FormaPago: "Transferencia" },
  },
  FACTURAS: {
    descripcion: "Carga el archivo CSV de la relación de facturas o pega aquí las columnas copiadas de Excel (una factura por fila).",
    que: "factura",
    mapa: MAPA_FACTURAS,
    prefijos: [["estatus segun", "Estatus"], ["fecha nueva", "FechaContabNueva"], ["contabilizacion pdvsa", "FechaContab"], ["sub total", "Base"], ["subtotal", "Base"], ["monto total", "Total"], ["i v a", "IVA"]],
  },
};

/** Textos del diálogo de importación de cada colección. */
export function textosImportacion(coleccion: string): { descripcion: string; que: string } | null {
  const e = ESQUEMAS[coleccion];
  return e ? { descripcion: e.descripcion, que: e.que } : null;
}

export function partirLinea(linea: string, delimitador: string): string[] {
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

/** Normaliza un número copiado de Excel: 1.234,56 → 1234.56 · 1,234.56 → 1234.56. */
export function numeroImportado(s: string): number {
  let t = String(s ?? "").replace(/[^\d.,-]/g, "").trim();
  if (!t) return 0;
  const tieneComa = t.includes(","), tienePunto = t.includes(".");
  if (tieneComa && tienePunto) {
    if (t.lastIndexOf(",") > t.lastIndexOf(".")) t = t.replace(/\./g, "").replace(",", ".");
    else t = t.replace(/,/g, "");
  } else if (tieneComa) {
    // Con una sola coma: uno o dos decimales son coma decimal; tres dígitos exactos son
    // miles («1,500»); más de tres no puede ser un grupo de miles, así que también es decimal
    // (el IVA del 16 % trae cuatro: «1071,0656»).
    const decimales = t.length - t.lastIndexOf(",") - 1;
    if (t.split(",").length === 2 && (decimales <= 2 || decimales > 3)) t = t.replace(",", ".");
    else t = t.replace(/,/g, "");
  }
  const n = Number(t);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

/** Normaliza una fecha: dd/mm/yyyy o dd-mm-yyyy → yyyy-mm-dd; yyyy-mm-dd queda igual. */
export function fechaImportada(s: string): string {
  // Excel puede pegar la hora junto a la fecha («16/11/2021 0:00:00»): se descarta.
  const t = String(s ?? "").trim().split(/[ T]/)[0];
  let m = t.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  m = t.match(/^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/);
  if (m) return `${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`;
  return t;
}

function monedaImportada(s: string): string {
  const t = String(s ?? "").replace(/[^a-z]/gi, "").toLowerCase();
  if (!t) return "";
  if (["usd", "dolar", "dolares"].includes(t)) return "USD";
  if (["bs", "bolivar", "bolivares", "ves"].includes(t)) return "Bs";
  return "!";
}

const anioDe = (f: AdmRow) => Number(String(f.Fecha ?? "").slice(0, 4)) || 0;

/**
 * Deja cada factura como la guarda el sistema: textos recortados, estatus y
 * moneda en mayúsculas, y el cobro deducido del estatus (PAGADA = cobrada
 * por su total). Las que no traen fecha toman el año de la fila vecina del
 * talonario solo para su código interno.
 */
function normalizarFacturas(entradas: AdmRow[]): Array<{ linea: number; msg: string }> {
  const errores: Array<{ linea: number; msg: string }> = [];
  entradas.forEach((fila) => {
    const linea = Number(fila._linea);
    fila.Factura = String(fila.Factura ?? "").trim();
    if (fila.Factura && !/^\d+$/.test(fila.Factura)) errores.push({ linea, msg: `El número de factura debe ser numérico («${fila.Factura}»)` });
    fila.NControl = String(fila.NControl ?? "").trim();
    fila.Estatus = String(fila.Estatus ?? "").trim().toUpperCase();
    fila.Moneda = monedaImportada(fila.Moneda);
    if (fila.Moneda === "!") { errores.push({ linea, msg: "Moneda no válida: usa USD o Bs" }); fila.Moneda = ""; }
    if (fila.Base !== "" && fila.IVA === "") fila.IVA = 0;
    // Sin indicar lo contrario, el cobro sigue al estatus: PAGADA es cobrada por su total.
    if (!fila.Cobrada) fila.Cobrada = fila.Estatus === "PAGADA" ? "SI" : "NO";
    if (fila.Cobrada === "SI" && fila.Estatus === "PAGADA" && !fila.MontoCobrado) {
      fila.MontoCobrado = admR4(numeroImportado(String(fila.Base ?? "")) + numeroImportado(String(fila.IVA ?? "")));
    }
  });
  let anio = 0;
  // Las anteriores a la primera factura con fecha toman el año de esa primera.
  const primerAnio = anioDe(entradas.find(anioDe) || {});
  entradas.forEach((fila) => {
    if (anioDe(fila)) anio = anioDe(fila);
    else if (anio || primerAnio) fila._anio = anio || primerAnio;
  });
  return errores;
}

export interface ImportacionParseada {
  /** Filas con los tipos del esquema; `_linea` es su línea en el texto de origen. */
  entradas: AdmRow[];
  /** Encabezados reconocidos, en el orden del archivo. */
  reconocidas: string[];
  errores: Array<{ linea: number; msg: string }>;
  error: string;
}

export function parsearImportacion(coleccion: string, texto: string, periodo?: PeriodoLibro): ImportacionParseada {
  if (coleccion === "VENTAS" || (coleccion === "COMPRAS" && /nombre\s+o\s+raz[oó]n|tipo\s+de\s+proveedor|total\s+compras\s+con\s+iva/i.test(texto))) {
    return parsearLibro(coleccion as "COMPRAS" | "VENTAS", texto, periodo);
  }
  const def = ADM_COLECCIONES[coleccion], esquema = ESQUEMAS[coleccion];
  const vacio: ImportacionParseada = { entradas: [], reconocidas: [], errores: [], error: "" };
  if (!def || !esquema) return { ...vacio, error: "Esta colección no admite importación." };
  const lineas = String(texto ?? "").replace(/^\uFEFF/, "").replace(/\r/g, "").split("\n").filter((l) => l.trim());
  if (!lineas.length) return { ...vacio, error: "Carga un archivo CSV o pega los datos antes de importar." };
  const delimitador = lineas[0].includes("\t") ? "\t" : lineas[0].split(";").length > lineas[0].split(",").length ? ";" : ",";
  const mapa = mapaNormalizado(esquema.mapa);
  const campoDe = (celda: string) => mapa[celda] || (esquema.prefijos || []).find(([p]) => celda.startsWith(p))?.[1] || "";
  const primera = partirLinea(lineas[0], delimitador).map(normalizarEncabezado);
  // La primera línea es un encabezado cuando alguna de sus celdas nombra una columna conocida.
  const esEncabezado = primera.some((c) => campoDe(c) !== "");
  const claves: string[] = [];
  const reconocidas: string[] = [];
  if (esEncabezado) {
    primera.forEach((c) => { const k = campoDe(c); claves.push(k); if (k && !reconocidas.includes(k)) reconocidas.push(k); });
  } else if (esquema.sinEncabezado) {
    claves.push(...esquema.sinEncabezado);
    reconocidas.push(...esquema.sinEncabezado);
  } else {
    return { ...vacio, error: "La primera línea debe traer el nombre de cada columna (Factura N°, Fecha emisión, Cliente…)." };
  }
  const tipos: Record<string, string> = {};
  def.campos.forEach((c) => { tipos[c.key] = c.tipo; });
  const entradas: AdmRow[] = [];
  lineas.slice(esEncabezado ? 1 : 0).forEach((linea, i) => {
    const fila: AdmRow = { ...esquema.porDefecto, _linea: i + (esEncabezado ? 2 : 1) };
    let tieneDatos = false;
    partirLinea(linea, delimitador).forEach((celda, j) => {
      const k = claves[j];
      if (!k) return;
      if (celda !== "") tieneDatos = true;
      if (tipos[k] === "fecha") fila[k] = fechaImportada(celda);
      else if (tipos[k] === "numero") fila[k] = celda === "" ? "" : numeroImportado(celda);
      else fila[k] = celda;
    });
    if (tieneDatos) entradas.push(fila);
  });
  const errores = coleccion === "FACTURAS" ? normalizarFacturas(entradas) : [];
  return { entradas, reconocidas, errores, error: entradas.length ? "" : "No se reconoció ninguna fila con datos." };
}
