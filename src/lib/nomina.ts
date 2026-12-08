/**
 * Nómina y Pagos — cálculo compartido (espejo exacto de calcNomina en Code.gs)
 * Fórmulas de la plantilla de recibos de CorpSan. Los pagos históricos conservan
 * su esquema original; los nuevos distribuyen el 100 % del total de Talento Humano.
 */

export interface Pago {
  ID?: string;
  Periodo: string;
  Cedula: string;
  Nombre?: string;
  Cargo?: string;
  FechaIngreso?: string;
  Banco?: string;
  Cuenta?: string;
  Estado?: string;
  TasaBCV: number | string;
  SalarioIntegralUSD: number | string;
  PctSueldo?: number | string;
  PctDisp?: number | string;
  PctResp?: number | string;
  PctRepr?: number | string;
  PctAntig?: number | string;
  DistribucionVersion?: number | string;
  PctLimpieza?: number | string;
  PctPuntual?: number | string;
  PctMovilidad?: number | string;
  PctCoordin?: number | string;
  PctProductiv?: number | string;
  PctAsistencial?: number | string;
  ComisionesUSD?: number | string;
  BonoVacacionalUSD?: number | string;
  ExtraordinariaUSD?: number | string;
  BonoLimpieza?: number | string;
  BonoPuntual?: number | string;
  BonoMovilidad?: number | string;
  BonoCoordin?: number | string;
  BonoProductiv?: number | string;
  PctCestaticket?: number | string;
  AsistencialUSD?: number | string;
  PctIVSS?: number | string;
  PctParo?: number | string;
  PctFAOV?: number | string;
  PctISLR?: number | string;
  AnticiposBs?: number | string;
  /** Anticipos por semana del mes (Bs). Si alguna semana está informada, el total es su suma. */
  AnticipoS1?: number | string;
  AnticipoS2?: number | string;
  AnticipoS3?: number | string;
  AnticipoS4?: number | string;
  [k: string]: any;
}

export const PAGOS_DEFAULTS = {
  // Plantilla inicial editable individualmente: cada concepto admite 0–100 %.
  PctSueldo: 0.2, PctDisp: 0.1, PctResp: 0.15, PctRepr: 0, PctAntig: 0.08,
  DistribucionVersion: 3, PctProductiv: 0.2,
  PctLimpieza: 0.05, PctPuntual: 0.02, PctMovilidad: 0.05, PctCoordin: 0.15,
  BonoLimpieza: 0, BonoPuntual: 0, BonoMovilidad: 0, BonoCoordin: 0, BonoProductiv: 0,
  PctCestaticket: 0, PctAsistencial: 0, AsistencialUSD: 0, ComisionesUSD: 0, BonoVacacionalUSD: 0, ExtraordinariaUSD: 0,
  PctIVSS: 0.04, PctParo: 0.005, PctFAOV: 0.01, PctISLR: 0.1232, AnticiposBs: 0,
};

export const DISTRIBUCION_NOMINA = [
  // Conceptos fijos; su participación se decide en cada expediente.
  { key: "PctSueldo", label: "Sueldo básico" },
  { key: "PctDisp", label: "Prima por disponibilidad" },
  { key: "PctResp", label: "Prima por responsabilidad" },
  { key: "PctRepr", label: "Prima por representación" },
  { key: "PctAntig", label: "Prima por antigüedad" },
  { key: "PctLimpieza", label: "Bonificación por orden y limpieza" },
  { key: "PctPuntual", label: "Bonificación por puntualidad" },
  { key: "PctMovilidad", label: "Bonificación por movilidad (transporte)" },
  { key: "PctCoordin", label: "Bonificación por coordinación" },
  { key: "PctProductiv", label: "Bonificación por productividad" },
] as const;

export type DistribucionKey = typeof DISTRIBUCION_NOMINA[number]["key"];

export function distribucionDesde(source: Record<string, any>): Record<DistribucionKey, number> {
  return Object.fromEntries(DISTRIBUCION_NOMINA.map(({ key }) => [key, Number(source[key] ?? (key === "PctProductiv" ? source.PctCestaticket ?? PAGOS_DEFAULTS[key] : PAGOS_DEFAULTS[key]))])) as Record<DistribucionKey, number>;
}

export function totalDistribucion(source: Record<string, any>): number {
  return Math.round(DISTRIBUCION_NOMINA.reduce((total, { key }) => total + (Number(source[key]) || 0), 0) * 1000000) / 1000000;
}

export function validarDistribucion(source: Record<string, any>): string {
  for (const field of DISTRIBUCION_NOMINA) {
    const value = Number(source[field.key]);
    if (!Number.isFinite(value) || value < 0 || value > 1 + 0.000001) {
      return `${field.label} debe estar entre 0 % y ${fmtPct(1)}`;
    }
  }
  const total = totalDistribucion(source);
  return Math.abs(total - 1) <= 0.000001 ? "" : `La distribución debe sumar 100 %. Actualmente suma ${fmtPct(total)}.`;
}

export const r2 = (v: number) => Math.round(v * 100) / 100;

export const SEMANAS_ANTICIPO = ["AnticipoS1", "AnticipoS2", "AnticipoS3", "AnticipoS4"] as const;

/** Semanas de anticipo informadas en el pago; null si el pago usa el total único histórico. */
export function anticipoSemanas(p: Pago): number[] | null {
  const crudo = SEMANAS_ANTICIPO.map((k) => p[k]);
  if (!crudo.some((v) => v !== undefined && v !== null && String(v).trim() !== "")) return null;
  return crudo.map((v) => (v === undefined || v === null || String(v).trim() === "" ? 0 : Number(v) || 0));
}

/** Total de anticipos: suma de las semanas cuando existen, o el campo histórico único. */
export function totalAnticipos(p: Pago): number {
  const semanas = anticipoSemanas(p);
  if (semanas) return r2(semanas.reduce((s, v) => s + v, 0));
  return Number(p.AnticiposBs) || 0;
}

export function diasYlunes(periodo: string): { dias: number; lunes: number } {
  const y = Number(String(periodo).slice(0, 4));
  const m = Number(String(periodo).slice(5, 7));
  if (!y || !m) return { dias: 0, lunes: 0 };
  const dias = new Date(y, m, 0).getDate();
  let lunes = 0;
  for (let d = 1; d <= dias; d++) if (new Date(y, m - 1, d).getDay() === 1) lunes++;
  return { dias, lunes };
}

export interface CalcNomina {
  dias: number; lunes: number;
  sueldo: number; disp: number; resp: number; repr: number; antig: number;
  totalA: number; totalB: number;
  cesta: number; asistencial: number; totalC: number;
  ivssBs: number; paroBs: number; faovBs: number; islrBs: number; anticiposBs: number;
  totalDeduccBs: number;
  totalAsignacionesBs: number; netoBs: number; netoUsd: number;
}

export function calcNomina(p: Pago): CalcNomina {
  if (p.Origen === "Historico Excel") {
    // El detalle importado conserva los importes hasta editar, pero es opcional.
    const keys: (keyof CalcNomina)[] = ["dias", "lunes", "sueldo", "disp", "resp", "repr", "antig", "totalA", "totalB", "cesta", "asistencial", "totalC", "ivssBs", "paroBs", "faovBs", "islrBs", "anticiposBs", "totalDeduccBs", "totalAsignacionesBs", "netoBs", "netoUsd"];
    try {
      const snapshot = JSON.parse(String(p.CalculoHistorico));
      if (snapshot && keys.every(k => typeof snapshot[k] === "number" && Number.isFinite(snapshot[k]))) return snapshot;
    } catch { /* Sin detalle de importación, se calcula desde los campos del pago. */ }
  }
  const n = (v: any, def = 0) => { const x = Number(v); return isNaN(x) ? def : x; };
  const { dias, lunes } = diasYlunes(String(p.Periodo));
  const tasa = n(p.TasaBCV);
  const si = n(p.SalarioIntegralUSD);

  const sueldo = si * n(p.PctSueldo, PAGOS_DEFAULTS.PctSueldo);
  const disp = si * n(p.PctDisp, PAGOS_DEFAULTS.PctDisp);
  const resp = si * n(p.PctResp, PAGOS_DEFAULTS.PctResp);
  const repr = si * n(p.PctRepr, PAGOS_DEFAULTS.PctRepr);
  const antig = si * n(p.PctAntig, PAGOS_DEFAULTS.PctAntig);
  const totalA = sueldo + disp + resp + repr + antig;

  const distribucionV2 = Number(p.DistribucionVersion) >= 2;
  const limpieza = distribucionV2 ? si * n(p.PctLimpieza) : n(p.BonoLimpieza);
  const puntual = distribucionV2 ? si * n(p.PctPuntual) : n(p.BonoPuntual);
  const movilidad = distribucionV2 ? si * n(p.PctMovilidad) : n(p.BonoMovilidad);
  const coordin = distribucionV2 ? si * n(p.PctCoordin) : n(p.BonoCoordin);
  const totalB = limpieza + puntual + movilidad + coordin + (Number(p.DistribucionVersion) >= 3 ? si * n(p.PctProductiv) : distribucionV2 ? 0 : n(p.BonoProductiv));

  const cesta = si * n(p.PctCestaticket, PAGOS_DEFAULTS.PctCestaticket);
  const asistencial = p.PctAsistencial !== undefined && p.PctAsistencial !== null && p.PctAsistencial !== "" ? si * n(p.PctAsistencial) : n(p.AsistencialUSD);
  const totalC = cesta + asistencial + n(p.ComisionesUSD) + n(p.BonoVacacionalUSD) + n(p.ExtraordinariaUSD);

  const sueldoBs = sueldo * tasa;
  const ivssBs = (sueldoBs * 12 / 52) * n(p.PctIVSS, PAGOS_DEFAULTS.PctIVSS) * lunes;
  const paroBs = sueldoBs * n(p.PctParo, PAGOS_DEFAULTS.PctParo);
  const faovBs = sueldoBs * n(p.PctFAOV, PAGOS_DEFAULTS.PctFAOV);
  const islrBs = sueldoBs * n(p.PctISLR, PAGOS_DEFAULTS.PctISLR);
  const anticiposBs = totalAnticipos(p);
  const totalDeduccBs = ivssBs + paroBs + faovBs + islrBs + anticiposBs;

  const totalAsignacionesBs = (totalA + totalB + totalC) * tasa;
  const netoBs = totalAsignacionesBs - totalDeduccBs;

  return {
    dias, lunes, sueldo, disp, resp, repr, antig, totalA, totalB,
    cesta, asistencial, totalC,
    ivssBs, paroBs, faovBs, islrBs, anticiposBs, totalDeduccBs,
    totalAsignacionesBs, netoBs, netoUsd: tasa ? netoBs / tasa : 0,
  };
}

/** 1.287.883,80 (formato es-VE) */
export function fmtBs(v: number): string {
  return new Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v || 0);
}

/** % legible: 0.04 → "4%" */
export function fmtPct(v: any): string {
  const n = Number(v);
  if (!n) return "0%";
  const pct = n * 100;
  return (Number.isInteger(pct) ? String(pct) : pct.toFixed(2).replace(/0$/, "")) + "%";
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export function mesNombre(periodo: string): string {
  const m = Number(String(periodo).slice(5, 7));
  return MESES[m - 1] || "";
}
export function mesCorto(periodo: string): string {
  const m = Number(String(periodo).slice(5, 7));
  return MESES_CORTOS[m - 1] || "";
}
export function anioDe(periodo: string): string {
  return String(periodo).slice(0, 4);
}
/** "1-ago-26 al 31-ago-26" */
export function rangoPeriodo(periodo: string): [string, string] {
  const { dias } = diasYlunes(periodo);
  const y2 = String(periodo).slice(2, 4);
  return [`1-${mesCorto(periodo)}-${y2}`, `${dias}-${mesCorto(periodo)}-${y2}`];
}

/** Fecha de ingreso "2003-05-10" → "10-may-05" (estilo del recibo) */
export function fmtFechaRecibo(v: any): string {
  const s = String(v ?? "");
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (!m) return s || "—";
  return `${Number(m[3])}-${MESES_CORTOS[Number(m[2]) - 1]}-${m[1].slice(2)}`;
}

/** Cédula numérica → "V- 15.631.387" (presentación en el recibo) */
export function fmtCedula(v: any): string {
  const s = String(v ?? "").replace(/[^0-9]/g, "");
  if (!s) return "—";
  return "V- " + s.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Redistribuye en centésimas o puntos enteros y mantiene un total exacto de 100 %. */
export function equilibrarDistribucion(source: Record<string, any>, cambio?: { key: string; valor: number }, altaPrecision = true): Record<string, number> {
  const keys = DISTRIBUCION_NOMINA.map(f => f.key);
  const unidades = altaPrecision ? 10000 : 100;
  const caps = keys.map(() => unidades);
  const values = keys.map((k,i) => Math.max(0, Math.min(caps[i], Math.round((Number(source[k]) || 0)*unidades))));
  const selected = cambio ? keys.indexOf(cambio.key as DistribucionKey) : -1;
  if (selected >= 0 && cambio) {
    const min = Math.max(0, unidades - caps.reduce((sum,c,i)=>sum+(i===selected?0:c),0));
    values[selected] = Math.max(min, Math.min(caps[selected], Math.round(cambio.valor * unidades)));
  }
  let delta = unidades - values.reduce((a,b)=>a+b,0);
  while (delta) {
    const eligible = keys.map((_,i)=>i).filter(i=>i!==selected && (delta>0 ? values[i]<caps[i] : values[i]>0));
    if (!eligible.length) throw new Error("No hay capacidad para completar el 100 %.");
    const part = Math.max(1, Math.floor(Math.abs(delta)/eligible.length));
    for (const i of eligible) {
      const amount = Math.min(Math.abs(delta),part,delta>0?caps[i]-values[i]:values[i]);
      values[i] += delta>0?amount:-amount; delta += delta>0?-amount:amount;
      if (!delta) break;
    }
  }
  return Object.fromEntries(keys.map((k,i)=>[k,values[i]/unidades]));
}

/** Admite coma o punto decimal y convierte un porcentaje visible a su fracción. */
export function porcentajeDesdeTexto(texto: string, altaPrecision = true): number | null {
  const textoLimpio = texto.trim().replace(',', '.');
  if (!/^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(textoLimpio)) return null;
  const numero = Number(textoLimpio);
  if (!Number.isFinite(numero)) return null;
  const escala = altaPrecision ? 100 : 1;
  return Math.round(Math.max(0, Math.min(100, numero)) * escala) / escala / 100;
}

/** La fecha laboral visible procede exclusivamente del registro IVSS del expediente. */
export function fechaIngresoIVSS(persona?: Record<string, any>): string {
  const raw = String(persona?.ingresoIVSS ?? '').slice(0,10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return '';
  const date = new Date(raw+'T12:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10)===raw ? raw : '';
}
export function auditarFechasIngreso(pagos: Pago[], personas: Record<string, any>[]) {
  const key = (v: any) => String(v ?? '').replace(/\D/g,'');
  const map = new Map(personas.map(p=>[key(p.cedula),p]));
  return pagos.map(p=>{
    const persona=map.get(key(p.Cedula));
    const fechaIVSS=fechaIngresoIVSS(persona);
    let fechaRecibo=String(p.FechaIngreso||'').slice(0,10), error='';
    if(p.Origen==='Historico Excel') {
      try { fechaRecibo=String(JSON.parse(String(p.CalculoHistorico)).datosTrabajador?.FechaIngreso||'').slice(0,10); }
      catch { error='Detalle histórico inválido'; }
    }
    const fechaRegistro=String(p.FechaIngreso||'').slice(0,10);
    return {id:p.ID,periodo:p.Periodo,cedula:p.Cedula,nombre:persona?.nombre||p.Nombre||p.Cedula,fechaRegistro,fechaRecibo,fechaIVSS,
      estado: !persona?'Sin expediente':!fechaIVSS?'Falta fecha de ingreso':error||(fechaRegistro===fechaIVSS&&fechaRecibo===fechaIVSS?'Coincide':'Por corregir')};
  });
}

/** Abre un pago como registro editable, sin requerir el archivo ni el cálculo importado. */
export function prepararPagoEditable(p: Pago): Pago {
  const base = Number(p.SalarioIntegralUSD) || 0;
  const asistencial = p.PctAsistencial !== undefined && p.PctAsistencial !== null && p.PctAsistencial !== '' ? Number(p.PctAsistencial) : base > 0 ? (Number(p.AsistencialUSD)||0)/base : 0;
  return {...p, Periodo:String(p.Periodo).slice(0,7), Origen:'WebApp', PctAsistencial:asistencial,
    ComisionesUSD:p.ComisionesUSD||0, BonoVacacionalUSD:p.BonoVacacionalUSD||0, ExtraordinariaUSD:p.ExtraordinariaUSD||0};
}
