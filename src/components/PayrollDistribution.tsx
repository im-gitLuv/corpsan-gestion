"use client";
import { DISTRIBUCION_NOMINA, equilibrarDistribucion, fmtBs, fmtPct, totalDistribucion } from "@/lib/nomina";
import "./payroll-distribution.css";

const colors = ["#ee8b24", "#9252db", "#159eca", "#da4c9c", "#20a87d"];

export function PercentageBar({ label, value, amount, onChange, color = colors[0] }: {
  label: string; value: number; amount?: number; onChange?: (v: number) => void; color?: string;
}) {
  return <label className="payroll-bar">
    <span className="payroll-bar-heading"><span>{label}</span><b>{fmtPct(value)}{amount !== undefined && <small> · {fmtBs(amount)} USD</small>}</b></span>
    <span className="payroll-bar-track" style={{ background: `linear-gradient(to right, ${color} 0%, ${color} ${value * 100}%, #e9eaf1 ${value * 100}%, #e9eaf1 100%)` }}>
      <input aria-label={label} aria-valuetext={fmtPct(value)} type="range" min="0" max="100" step="0.01" value={value * 100} disabled={!onChange} onChange={e => onChange?.(Number(e.target.value) / 100)} />
    </span>
    <span className="payroll-bar-scale"><span>0 %</span><span>100 %</span></span>
  </label>;
}

export default function PayrollDistribution({ value, amount, onChange }: {
  value: Record<string, any>; amount?: number; onChange: (v: Record<string, number>) => void;
}) {
  return <div className="payroll-distribution">
    <div className="payroll-stacked" aria-label="Distribución total">
      {DISTRIBUCION_NOMINA.map((f, i) => <span key={f.key} title={`${f.label}: ${fmtPct(value[f.key])}`} style={{ width: `${Number(value[f.key] || 0) * 100}%`, background: colors[i % colors.length] }} />)}
    </div>
    <p className="tiny">Total distribuido: <b>{fmtPct(totalDistribucion(value))}</b> · Cada concepto admite de 0 a 100 %. Al mover una barra, las demás se ajustan para conservar el total.</p>
    <div className="payroll-bars">{DISTRIBUCION_NOMINA.map((f, i) => <PercentageBar key={f.key} label={f.label} value={Number(value[f.key]) || 0} amount={amount === undefined ? undefined : amount * (Number(value[f.key]) || 0)} color={colors[i % colors.length]} onChange={v => onChange(equilibrarDistribucion(value, { key: f.key, valor: v }))} />)}</div>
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
