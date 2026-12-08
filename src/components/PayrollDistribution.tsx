"use client";
import { useEffect, useRef, useState } from "react";
import { DISTRIBUCION_NOMINA, equilibrarDistribucion, fmtBs, fmtPct, porcentajeDesdeTexto, totalDistribucion } from "@/lib/nomina";
import "./payroll-distribution.css";

const colors = ["#ee8b24", "#9252db", "#159eca", "#da4c9c", "#20a87d"];
const percentageText = (value: number) => String(Math.round(value * 10000) / 100);

export function PercentageBar({ label, value, amount, onChange, color = colors[0], highPrecision = true }: {
  label: string; value: number; amount?: number; onChange?: (v: number) => void; color?: string; highPrecision?: boolean;
}) {
  const [text, setText] = useState(() => percentageText(value));
  const focused = useRef(false);
  useEffect(() => { if (!focused.current) setText(percentageText(value)); }, [value, highPrecision]);

  function editPercentage(next: string) {
    const parsed = porcentajeDesdeTexto(next, highPrecision);
    if (parsed === null) { setText(next); return; }
    // Conserva el separador mientras se escribe un decimal; enteros y valores fuera de rango se normalizan.
    const number = Number(next.replace(',', '.'));
    setText(!highPrecision || number < 0 || number > 100 ? percentageText(parsed) : next);
    onChange?.(parsed);
  }

  return <div className="payroll-bar">
    <div className="payroll-bar-heading">
      <span className="payroll-bar-title">{label}</span>
      <div className="payroll-bar-values">
        {onChange ? <label className="payroll-percent-editor">
          <input aria-label={`${label}: porcentaje`} type="text" inputMode={highPrecision ? "decimal" : "numeric"} autoComplete="off" spellCheck={false}
            value={text} onFocus={() => { focused.current = true; }}
            onBlur={() => { focused.current = false; setText(percentageText(value)); }}
            onChange={e => { if (/^-?[0-9]*[.,]?[0-9]*$/.test(e.target.value)) editPercentage(e.target.value); }}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} />
          <span>%</span>
        </label> : <b>{fmtPct(value)}</b>}
        {amount !== undefined && <small>{fmtBs(amount)} USD</small>}
      </div>
    </div>
    <div className="payroll-bar-track" style={{ background: `linear-gradient(to right, ${color} 0%, ${color} ${value * 100}%, #e9eaf1 ${value * 100}%, #e9eaf1 100%)` }}>
      <input aria-label={label} aria-valuetext={fmtPct(value)} type="range" min="0" max="100" step={highPrecision ? "0.01" : "1"} value={value * 100} disabled={!onChange}
        onChange={e => { const next = porcentajeDesdeTexto(e.target.value, highPrecision); if (next !== null) { setText(percentageText(next)); onChange?.(next); } }} />
    </div>
    <span className="payroll-bar-scale"><span>0 %</span><span>100 %</span></span>
  </div>;
}

export default function PayrollDistribution({ value, amount, onChange }: {
  value: Record<string, any>; amount?: number; onChange: (v: Record<string, number>) => void;
}) {
  const [highPrecision, setHighPrecision] = useState(true);
  function togglePrecision() {
    const next = !highPrecision;
    setHighPrecision(next);
    if (!next) onChange(equilibrarDistribucion(value, undefined, false));
  }
  return <div className="payroll-distribution">
    <div className="payroll-distribution-heading">
      <h4>Distribución de nómina por trabajador</h4>
      <button type="button" role="switch" aria-checked={highPrecision} aria-label="Alta precisión" className={`payroll-precision${highPrecision ? " is-on" : ""}`} onClick={togglePrecision}>
        <span className="payroll-switch-track"><span /></span>
        <span>Alta precisión <small>{highPrecision ? "Activada" : "Desactivada"}</small></span>
      </button>
    </div>
    <div className="payroll-stacked" aria-label="Distribución total">
      {DISTRIBUCION_NOMINA.map((f, i) => <span key={f.key} title={`${f.label}: ${fmtPct(value[f.key])}`} style={{ width: `${Number(value[f.key] || 0) * 100}%`, background: colors[i % colors.length] }} />)}
    </div>
    <p className="tiny">Total distribuido: <b>{fmtPct(totalDistribucion(value))}</b> · {highPrecision ? "Precisión de 0,01 %." : "Solo porcentajes enteros."} Mueve las barras o escribe el porcentaje; las demás participaciones se ajustan para conservar el 100 %.</p>
    <div className="payroll-bars">{DISTRIBUCION_NOMINA.map((f, i) => <PercentageBar key={f.key} label={f.label} value={Number(value[f.key]) || 0} amount={amount === undefined ? undefined : amount * (Number(value[f.key]) || 0)} color={colors[i % colors.length]} highPrecision={highPrecision} onChange={v => onChange(equilibrarDistribucion(value, { key: f.key, valor: v }, highPrecision))} />)}</div>
  </div>;
}

export function PayrollDistributionCards({ value, selected, amount }: {
  value: Record<string, any>; selected: boolean; amount: number;
}) {
  return <div className={`payroll-summary${selected ? "" : " is-empty"}`} aria-label={selected ? "Porcentajes asignados al trabajador" : "Selecciona un trabajador para consultar sus porcentajes"}>
    {!selected && <p className="tiny">Selecciona un trabajador para ver su distribución.</p>}
    <div className="payroll-summary-grid">{DISTRIBUCION_NOMINA.map(f => <div className="payroll-summary-card" key={f.key}>
      <span>{f.label}</span><strong>{selected ? fmtPct(value[f.key]) : "—"}</strong>
      {selected && <small>{fmtBs(amount * (Number(value[f.key]) || 0))} USD</small>}
    </div>)}</div>
  </div>;
}
