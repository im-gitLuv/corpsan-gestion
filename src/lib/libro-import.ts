import { ADM_LIBRO_COLUMNAS, type AdmRow, type TipoLibro } from "./adm";

const normal = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
  .replace(/[°º]/g, "o").replace(/[^a-z0-9]/g, "");

/** CSV con campos entre comillas, saltos de línea y número de línea original. */
export function leerCsvLibro(texto: string, separador: string): Array<{ celdas: string[]; linea: number }> {
  const filas: Array<{ celdas: string[]; linea: number }> = [];
  let celdas: string[] = [], valor = "", comillas = false, linea = 1, inicio = 1;
  const guardar = () => {
    celdas.push(valor.trim()); valor = "";
    if (celdas.some((c) => c !== "")) filas.push({ celdas, linea: inicio });
    celdas = []; inicio = linea + 1;
  };
  for (let i = 0; i < texto.length; i++) {
    const ch = texto[i];
    if (ch === '"') {
      if (comillas && texto[i + 1] === '"') { valor += '"'; i++; }
      else comillas = !comillas;
    } else if (ch === separador && !comillas) { celdas.push(valor.trim()); valor = ""; }
    else if (ch === "\n") { if (comillas) valor += "\n"; else guardar(); linea++; }
    else if (ch !== "\r") valor += ch;
  }
  if (comillas) throw new Error(`Comillas sin cerrar desde la línea ${inicio}.`);
  guardar();
  return filas;
}

export function fechaLibro(s: unknown): string {
  const t = String(s ?? "").trim().split(/[ T]/)[0];
  if (!t) return "";
  const m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2}|\d{4})$/.exec(t);
  const iso = m ? `${m[3].length === 2 ? (Number(m[3]) < 70 ? "20" : "19") + m[3] : m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : t;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isFinite(Date.parse(iso)) || new Date(iso).toISOString().slice(0, 10) !== iso) throw new Error(`Fecha no válida: «${t}»`);
  return iso;
}

export function numeroLibro(s: string): number | "" {
  let t = s.trim();
  if (!t) return "";
  if (/^[-–—]$/.test(t)) return 0;
  const parentesis = /^\(.*\)$/.test(t);
  if (parentesis) t = t.slice(1, -1);
  t = t.replace(/^(Bs\.?|VES|USD|\$)\s*/i, "").replace(/%$/, "").replace(/[\s\u00a0]/g, "");
  if (!/^-?\d+(?:[.,]\d+)*$/.test(t)) throw new Error(`Importe no válido: «${s}»`);
  if (t.includes(",") && t.includes(".")) {
    t = t.lastIndexOf(",") > t.lastIndexOf(".") ? t.replace(/\./g, "").replace(",", ".") : t.replace(/,/g, "");
  } else if (t.includes(",")) t = t.replace(",", ".");
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  const n = Number(t) * (parentesis ? -1 : 1);
  if (!Number.isFinite(n)) throw new Error(`Importe no válido: «${s}»`);
  return n;
}

export interface PeriodoLibro { desde: string; hasta: string }

export function parsearLibro(coleccion: TipoLibro, texto: string, periodo?: PeriodoLibro) {
  const columnas = ADM_LIBRO_COLUMNAS[coleccion];
  const salida = { entradas: [] as AdmRow[], reconocidas: [] as string[], errores: [] as Array<{ linea: number; msg: string }>, error: "" };
  const etiquetas = new Set(columnas.map((c) => normal(c.label)));
  const puntuacion = (celdas: string[]) => celdas.filter((v) => etiquetas.has(normal(v))).length;
  try {
    const opciones = [";", "\t", ","].map((sep) => {
      const filas = leerCsvLibro(texto.replace(/^\uFEFF/, ""), sep);
      const puntos = filas.slice(0, 40).map((r) => puntuacion(r.celdas));
      return { filas, max: Math.max(0, ...puntos) };
    }).sort((a, b) => b.max - a.max);
    const filas = opciones[0].filas;
    const cabecera = filas.findIndex((r) => puntuacion(r.celdas) >= 10 && r.celdas.some((c) => normal(c) === "fecha"));
    if (cabecera < 0) return { ...salida, error: `No se encontró el encabezado del libro de ${coleccion === "COMPRAS" ? "compras" : "ventas"}. Usa el CSV de contaduría o descarga la plantilla.` };
    const titulo = filas.slice(0, cabecera).flatMap((r) => r.celdas).join(" ");
    const rango = /del\s+(\d{1,2}[/\-]\d{1,2}[/\-]\d{2,4})\s+al\s+(\d{1,2}[/\-]\d{1,2}[/\-]\d{2,4})/i.exec(titulo);
    const desde = fechaLibro(rango?.[1] || periodo?.desde);
    const hasta = fechaLibro(rango?.[2] || periodo?.hasta);
    if (!desde || !hasta || desde > hasta) return { ...salida, error: "Selecciona el período contable del libro o incluye la línea «Del dd/mm/aaaa al dd/mm/aaaa» del Excel original." };
    const usados = new Set<string>();
    const claves = filas[cabecera].celdas.map((v) => {
      const campo = columnas.find((c) => !usados.has(c.key) && (normal(c.label) === normal(v) || normal(c.key) === normal(v)));
      if (campo) usados.add(campo.key);
      return campo;
    });
    const faltantes = columnas.filter((c) => !usados.has(c.key));
    if (faltantes.length) return { ...salida, error: `Faltan columnas del formato de contaduría: ${faltantes.map((c) => c.grupo ? c.label + " (" + c.grupo + ")" : c.label).join(", ")}. Conserva también las columnas vacías y los encabezados repetidos.` };
    salida.reconocidas = columnas.map((c) => c.key);
    for (const r of filas.slice(cabecera + 1)) {
      const nombres = r.celdas.map(normal);
      if (nombres.some((v) => v === "totales" || v.startsWith("resumendecreditos"))) break;
      if (puntuacion(r.celdas) > 10 || r.celdas.every((c) => !c)) continue;
      const fila: AdmRow = { _linea: r.linea, PeriodoDesde: desde, PeriodoHasta: hasta };
      claves.forEach((c, i) => {
        if (!c) return;
        const v = r.celdas[i] ?? "";
        try { fila[c.key] = c.tipo === "fecha" ? fechaLibro(v) : c.tipo === "numero" ? numeroLibro(v) : v; }
        catch (e) { salida.errores.push({ linea: r.linea, msg: `${c.label}${c.grupo ? " (" + c.grupo + ")" : ""}: ${(e as Error).message}` }); }
      });
      // Los modelos traen filas de relleno con fórmulas en cero, sin operación.
      if (!["Fecha", "RIF", "Proveedor", "Cliente", "Factura", "NControl", "NotaDebito", "NotaCredito", "ReporteZ", "PlanillaImportacion", "PlanillaExportacion"]
        .some((k) => String(fila[k] ?? "").trim()) && columnas.filter((c) => c.tipo === "numero" && !["Operacion", "Alicuota", "AlicuotaImportacion"].includes(c.key)).every((c) => !Number(fila[c.key]))) continue;
      if (!String(fila.RIF || "").trim()) salida.errores.push({ linea: r.linea, msg: "N° R.I.F. es obligatorio." });
      if (!["Factura", "NotaDebito", "NotaCredito", "ReporteZ", "PlanillaImportacion", "PlanillaExportacion"].some((k) => String(fila[k] ?? "").trim())) salida.errores.push({ linea: r.linea, msg: "Falta el número de factura, nota o documento fiscal." });
      if (fila.Total === "" || fila.Total === undefined) salida.errores.push({ linea: r.linea, msg: "Falta el total del documento; indica 0 si corresponde." });
      salida.entradas.push(fila);
    }
    if (!salida.entradas.length) salida.error = "El libro no contiene operaciones para importar.";
  } catch (e) { salida.error = (e as Error).message; }
  return salida;
}
