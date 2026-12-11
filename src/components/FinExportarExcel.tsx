"use client";

/**
 * Descarga de la conciliación en Excel (.xlsx): filtra por semana, mes o
 * rango de fechas y por una, varias o todas las cuentas bancarias. El
 * archivo trae una hoja Resumen (totales, bancos, métodos, categorías,
 * desglose semanal) y una hoja Movimientos con el detalle completo.
 */
import { useMemo, useState } from "react";
import FinanceDatePicker from "@/components/FinanceDatePicker";
import FinanceSelect from "@/components/FinanceSelect";
import { MonthPicker } from "@/components/MonthPicker";
import { accountKind, bankName, getBusinessWeek, getRangoSemana, businessWeekLabel, nextMonth } from "@/lib/business";
import { descargarExcelConciliacion, totalMovimientosExcel } from "@/lib/fin-excel";
import { type FinanzasData } from "@/lib/finanzas";

export default function FinExportarExcel({ data, usuario }: { data: FinanzasData; usuario: string }) {
  const today = useMemo(() => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Caracas" }), []);
  const [modo, setModo] = useState<"mes" | "semana" | "rango">("mes");
  const [mes, setMes] = useState(today.slice(0, 7));
  const [year, setYear] = useState(Number(getBusinessWeek(today).año));
  const [week, setWeek] = useState(getBusinessWeek(today).numeroSemana);
  const [desde, setDesde] = useState(String(data.control.FechaSaldoInicial));
  const [hasta, setHasta] = useState(today);
  const [seleccion, setSeleccion] = useState<string[]>(data.cuentas.map(c => c.Cuenta));
  const [error, setError] = useState("");

  const inicioControl = String(data.control.FechaSaldoInicial);
  const meses = useMemo(() => {
    const lista: string[] = [];
    for (let p = inicioControl.slice(0, 7); p <= today.slice(0, 7) && lista.length < 600; p = nextMonth(p)) lista.push(p);
    return lista.reverse();
  }, [inicioControl, today]);
  const semanas = useMemo(() => { const result: Array<{ numeroSemana: number; fechaInicio: string; fechaFin: string }> = []; for (let n = 1; n <= 53; n++) { try { result.push(getRangoSemana(year, n)); } catch { break; } } return result; }, [year]);

  const rango = useMemo(() => {
    // El período abierto se recorta a hoy: el mes o la semana en curso salen parciales, no fallan.
    const recortar = (hasta: string) => (hasta > today ? today : hasta);
    if (modo === "mes") return { desde: mes + "-01", hasta: recortar(new Date(Date.UTC(Number(mes.slice(0, 4)), Number(mes.slice(5)), 0, 12)).toISOString().slice(0, 10)) };
    if (modo === "semana") { try { const w = getRangoSemana(year, week); return { desde: w.fechaInicio, hasta: recortar(w.fechaFin) }; } catch { return { desde: "", hasta: "" }; } }
    return { desde, hasta };
  }, [modo, mes, year, week, desde, hasta, today]);

  const problemas = useMemo(() => {
    if (!data.cuentas.length) return "Registra primero al menos una cuenta bancaria.";
    if (!seleccion.length) return "Elige al menos una cuenta bancaria.";
    if (!rango.desde || !rango.hasta) return "Semana inexistente en ese año.";
    if (rango.desde > rango.hasta) return "El rango de fechas está invertido.";
    if (rango.desde < inicioControl) return `El período no puede empezar antes del inicio del control (${inicioControl}).`;
    if (rango.hasta > today) return "El período no puede llegar después de hoy.";
    return "";
  }, [data.cuentas.length, seleccion, rango, inicioControl, today]);

  const cantidad = useMemo(() => problemas ? 0 : totalMovimientosExcel(data, { cuentas: seleccion, desde: rango.desde, hasta: rango.hasta, modo, usuario }), [problemas, data, seleccion, rango, modo, usuario]);

  function toggle(id: string) {
    setSeleccion(prev => prev.includes(id) ? (prev.filter(x => x !== id).length ? prev.filter(x => x !== id) : prev) : [...prev, id]);
  }
  function descargar() {
    setError("");
    if (problemas) { setError(problemas); return; }
    try { descargarExcelConciliacion(data, { cuentas: seleccion, desde: rango.desde, hasta: rango.hasta, modo, usuario }); }
    catch (e) { setError((e as Error).message || "No se pudo generar el Excel."); }
  }

  return <section className="card fin-export"><h3>Descargar Excel de conciliaciones</h3>
    <p>Un libro .xlsx con hoja Resumen (totales, bancos, métodos de pago, categorías y semanas) y hoja Movimientos (detalle completo). Filtra por semana, mes o rango y por una, varias o todas las cuentas.</p>
    <div className="fin-report-actions fin-export-actions">
      <label>Período<FinanceSelect value={modo} onChange={e => setModo(e.target.value as "mes" | "semana" | "rango")}>
        <option value="mes">Mes</option><option value="semana">Semana empresarial · sábado a viernes</option><option value="rango">Rango de fechas</option>
      </FinanceSelect></label>
      {modo === "mes" && <label>Mes<MonthPicker value={mes} onChange={setMes} /></label>}
      {modo === "semana" && <><label>Año<input type="number" min="1900" max="9998" value={year} onChange={e => { setYear(Number(e.target.value)); setWeek(1); }} /></label>
        <label>Semana<FinanceSelect value={week} onChange={e => setWeek(Number(e.target.value))}>{semanas.map(w => <option key={w.numeroSemana} value={w.numeroSemana}>{businessWeekLabel(w.fechaInicio)}</option>)}</FinanceSelect></label></>}
      {modo === "rango" && <><label>Desde<FinanceDatePicker label="Desde" value={desde} max={hasta} onChange={setDesde} /></label><label>Hasta<FinanceDatePicker label="Hasta" value={hasta} min={desde} max={today} onChange={setHasta} /></label></>}
    </div>
    <div className="account-picker" aria-label="Cuentas incluidas en el Excel">
      <button type="button" className={"account-chip all" + (seleccion.length === data.cuentas.length ? " on" : "")} onClick={() => setSeleccion(data.cuentas.map(c => c.Cuenta))}>Todos los bancos ({data.cuentas.length})</button>
      {(['Personal', 'Jurídico'] as const).map(kind => <span key={kind} className="account-chip-group">
        {data.cuentas.filter(c => accountKind(c) === kind).map(c => <button key={c.Cuenta} type="button" className={"account-chip" + (seleccion.includes(c.Cuenta) ? " on" : "")} title={c.Numero ? `N° ${c.Numero}` : bankName(c)} onClick={() => toggle(c.Cuenta)}>{bankName(c)}</button>)}
      </span>)}
    </div>
    <div className="fin-export-foot">
      <span aria-live="polite">{problemas ? problemas : `${rango.desde} al ${rango.hasta} · ${seleccion.length} de ${data.cuentas.length} cuenta(s) · ${cantidad.toLocaleString("es-VE")} movimiento(s)`}</span>
      <button type="button" className="btn" disabled={!!problemas} onClick={descargar}>Descargar Excel (.xlsx)</button>
    </div>
    {error && <p role="alert" className="fin-notice">{error}</p>}
  </section>;
}
