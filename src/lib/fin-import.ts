// ════════════════════════════════════════════════════════════════
// Importación masiva de extractos bancarios (CSV).
// Lee los archivos que arrojan los bancos (separados por «;», «,» o
// tabulador, con o sin líneas de cortesía antes del encabezado) y
// entrega una fila por movimiento: fecha, tipo, monto, referencia y
// descripción. La validación y deduplicación las aplica después
// finBatchPlan, con las mismas reglas en el navegador y en el backend.
// ════════════════════════════════════════════════════════════════
import { normalizarEncabezado, partirLinea, fechaImportada } from "./adm-import";
import type { FinBatchEntrada } from "./business";

/** Encabezado normalizado → campo interno. Sinónimos de los bancos venezolanos. */
const MAPA_EXTRACTO: Record<string, string> = {
  fecha: "Fecha", "fecha operacion": "Fecha", "fecha de operacion": "Fecha", "fecha movimiento": "Fecha",
  "fecha del movimiento": "Fecha", "fecha valor": "Fecha", "fecha de valor": "Fecha", "fecha transaccion": "Fecha",
  "fecha de transaccion": "Fecha", "fecha registro": "Fecha", dia: "Fecha", date: "Fecha",
  referencia: "Referencia", ref: "Referencia", "n referencia": "Referencia", "no referencia": "Referencia",
  "numero de referencia": "Referencia", "n de referencia": "Referencia", "n operacion": "Referencia",
  "no operacion": "Referencia", "numero de operacion": "Referencia", "n de operacion": "Referencia",
  comprobante: "Referencia", "n comprobante": "Referencia", "numero de comprobante": "Referencia",
  "n de comprobante": "Referencia", operacion: "Referencia", "no de operacion": "Referencia",
  "numero control": "Referencia", "n control": "Referencia", "no control": "Referencia", reference: "Referencia",
  descripcion: "Concepto", concepto: "Concepto", detalle: "Concepto", "detalle de operacion": "Concepto",
  "descripcion de la operacion": "Concepto", "descripcion operacion": "Concepto", glosa: "Concepto",
  observacion: "Concepto", observaciones: "Concepto", "concepto detalle": "Concepto", description: "Concepto",
  contraparte: "Contraparte", beneficiario: "Contraparte", "origen destino": "Contraparte",
  tercero: "Contraparte", cliente: "Contraparte", "razon social": "Contraparte",
  debito: "Debito", debitos: "Debito", "monto debitado": "Debito", "monto debito": "Debito", cargo: "Debito",
  "debito bs": "Debito", "debito bs s": "Debito", salida: "Debito", "monto salida": "Debito", retiro: "Debito",
  egreso: "Debito", "monto egreso": "Debito", debit: "Debito", "debit amount": "Debito", "monto retirado": "Debito",
  credito: "Credito", creditos: "Credito", "monto acreditado": "Credito", "monto credito": "Credito",
  abono: "Credito", "credito bs": "Credito", "credito bs s": "Credito", entrada: "Credito",
  "monto entrada": "Credito", deposito: "Credito", ingreso: "Credito", "monto ingreso": "Credito",
  credit: "Credito", "credit amount": "Credito", "monto depositado": "Credito",
  monto: "Monto", "monto bs": "Monto", "monto bs s": "Monto", importe: "Monto", "importe bs": "Monto",
  "monto de la operacion": "Monto", "monto operacion": "Monto", valor: "Monto", "valor bs": "Monto",
  cantidad: "Monto", "monto total": "Monto", amount: "Monto", "transaction amount": "Monto",
  tipo: "TipoMov", "tipo de operacion": "TipoMov", "tipo operacion": "TipoMov", naturaleza: "TipoMov",
  tipo_movimiento: "TipoMov", "tipo de movimiento": "TipoMov", signo: "TipoMov", "debito credito": "TipoMov",
  saldo: "Saldo", "saldo actual": "Saldo", "saldo disponible": "Saldo", "saldo en linea": "Saldo",
  "saldo final": "Saldo", "saldo del dia": "Saldo", balance: "Saldo",
};

/** Palabras que indican salida o entrada en una columna «Tipo de operación». */
const ES_SALIDA = /^(D|DEB|DEBITO|S|SAL|SALIDA|CARGO|RETIRO|EGRESO|DR|DB)$/;
const ES_ENTRADA = /^(C|CRE|CREDITO|H|HAB|ABONO|ENTRADA|DEPOSITO|INGRESO|CR)$/;
const MAX_LINEAS_ENCABEZADO = 15;

/** Como numeroImportado, pero conserva el signo: los débitos de un extracto pueden venir negativos. */
function numeroConSigno(s: string): number {
  let t = String(s ?? "").replace(/[^\d.,-]/g, "").trim();
  if (!t) return 0;
  const negativo = t.startsWith("-") || t.endsWith("-");
  t = t.replace(/-/g, "");
  const tieneComa = t.includes(","), tienePunto = t.includes(".");
  if (tieneComa && tienePunto) {
    if (t.lastIndexOf(",") > t.lastIndexOf(".")) t = t.replace(/\./g, "").replace(",", ".");
    else t = t.replace(/,/g, "");
  } else if (tieneComa) {
    const decimales = t.length - t.lastIndexOf(",") - 1;
    if (t.split(",").length === 2 && (decimales <= 2 || decimales > 3)) t = t.replace(",", ".");
    else t = t.replace(/,/g, "");
  }
  const n = Number(t);
  return Number.isFinite(n) ? (negativo ? -n : n) : 0;
}

export interface ExtractoParseado {
  /** Movimientos leídos, uno por fila con datos. `_linea` es su línea en el archivo. */
  filas: FinBatchEntrada[];
  /** Encabezados reconocidos, en el orden del archivo. */
  reconocidas: string[];
  /** Cantidad de filas con datos que quedaron sin monto (débito y crédito vacíos). */
  sinMonto: number;
  error: string;
}

function tipoDesdeTexto(v: string): "SALIDA" | "ENTRADA" | "" {
  const n = normalizarEncabezado(v).replace(/\s+/g, "").toUpperCase();
  if (!n) return "";
  if (ES_SALIDA.test(n)) return "SALIDA";
  if (ES_ENTRADA.test(n)) return "ENTRADA";
  if (n.startsWith("-")) return "SALIDA";
  if (n.startsWith("+")) return "ENTRADA";
  return "";
}

/**
 * Convierte el texto de un extracto bancario en movimientos listos para
 * finBatchPlan. La fila de encabezado puede venir precedida de líneas de
 * cortesía (título del banco, número de cuenta, saldo inicial…).
 */
export function parsearExtractoBancario(texto: string): ExtractoParseado {
  const vacio: ExtractoParseado = { filas: [], reconocidas: [], sinMonto: 0, error: "" };
  const lineas = String(texto ?? "").replace(/^\uFEFF/, "").replace(/\r/g, "").split("\n").filter(l => l.trim());
  if (!lineas.length) return { ...vacio, error: "Carga el archivo CSV del banco o pega los movimientos antes de importar." };
  const delimitadorDe = (linea: string) => {
    const tabs = linea.split("\t").length - 1, puntosComa = linea.split(";").length - 1, comas = linea.split(",").length - 1;
    return tabs > puntosComa && tabs > comas ? "\t" : puntosComa >= comas ? ";" : ",";
  };
  // La fila de encabezado es la primera (dentro de las 15 iniciales) donde se
  // reconocen la fecha y al menos otra columna del extracto.
  let filaEncabezado = -1, delimitador = ",", claves: string[] = [], reconocidas: string[] = [];
  const limite = Math.min(lineas.length, MAX_LINEAS_ENCABEZADO);
  for (let i = 0; i < limite; i++) {
    const delim = delimitadorDe(lineas[i]);
    const celdas = partirLinea(lineas[i], delim).map(normalizarEncabezado);
    const mapa: string[] = celdas.map(c => MAPA_EXTRACTO[c] || "");
    const conocidas = mapa.filter(k => k && k !== "Saldo").length;
    if (mapa.includes("Fecha") && conocidas >= 2) {
      filaEncabezado = i; delimitador = delim; claves = mapa;
      celdas.forEach((c, j) => { const k = mapa[j]; if (k && !reconocidas.includes(k)) reconocidas.push(k); });
      break;
    }
  }
  if (filaEncabezado < 0) return { ...vacio, error: "No se encontró el encabezado del extracto. Debe traer la fecha y el importe (monto, débito o crédito) en las primeras " + MAX_LINEAS_ENCABEZADO + " líneas." };
  if (!claves.includes("Monto") && !claves.includes("Debito") && !claves.includes("Credito"))
    return { ...vacio, error: "El encabezado se reconoció pero no trae ninguna columna de importe (Monto, Débito o Crédito). Revisa el archivo descargado del banco." };
  const filas: FinBatchEntrada[] = [];
  let sinMonto = 0;
  lineas.slice(filaEncabezado + 1).forEach((linea, i) => {
    const celdas = partirLinea(linea, delimitador);
    const fila: Record<string, string> = {};
    let tieneDatos = false;
    celdas.forEach((celda, j) => {
      const k = claves[j];
      if (!k || k === "Saldo") return;
      if (celda !== "") tieneDatos = true;
      fila[k] = celda;
    });
    if (!tieneDatos) return;
    const numeroLinea = filaEncabezado + 2 + i;
    const Fecha = fechaImportada(fila.Fecha || "");
    const debito = numeroConSigno(fila.Debito || ""), credito = numeroConSigno(fila.Credito || "");
    const montoUnico = fila.Monto !== undefined ? numeroConSigno(fila.Monto) : 0;
    let Tipo = "", Monto = 0;
    if (debito > 0 || credito > 0) {
      // Columnas separadas de débito y crédito: gana la que tenga importe.
      if (credito > 0) { Tipo = "ENTRADA"; Monto = credito; }
      else { Tipo = "SALIDA"; Monto = debito; }
    } else if (montoUnico !== 0) {
      // Un solo importe: el signo (o la columna de tipo) decide la dirección.
      if (montoUnico < 0) { Tipo = "SALIDA"; Monto = Math.abs(montoUnico); }
      else { Tipo = tipoDesdeTexto(fila.TipoMov || "") || "ENTRADA"; Monto = montoUnico; }
    } else if (debito < 0 || credito < 0) {
      Tipo = "SALIDA"; Monto = Math.abs(debito < 0 ? debito : credito);
    } else { sinMonto++; return; }
    filas.push({
      Fecha, Tipo, Monto, Cuenta: "",
      Referencia: fila.Referencia || "",
      Concepto: fila.Concepto || "",
      Contraparte: fila.Contraparte || "",
      Metodo: "",
      Codigo: "", Conciliado: "Pendiente",
      _linea: numeroLinea,
    });
  });
  if (!filas.length) return { ...vacio, reconocidas, sinMonto, error: sinMonto ? "Las filas del archivo no traen importes (ni débito, crédito ni monto)." : "No se reconoció ninguna fila con datos." };
  return { filas, reconocidas, sinMonto, error: "" };
}

/** Nombres de cada campo reconocido, para mostrarlos en la vista previa. */
export const NOMBRES_CAMPO_EXTRACTO: Record<string, string> = {
  Fecha: "Fecha", Referencia: "Referencia", Concepto: "Descripción", Contraparte: "Contraparte",
  Debito: "Débito", Credito: "Crédito", Monto: "Monto", TipoMov: "Tipo de operación", Saldo: "Saldo (se ignora)",
};
