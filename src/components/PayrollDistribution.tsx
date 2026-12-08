"use client";
import { useEffect, useState } from "react";
import { apiPost, isConfigured } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { DISTRIBUCION_NOMINA, LIMITES_NOMINA, equilibrarDistribucion, fmtBs, fmtPct } from "@/lib/nomina";
import "./payroll-distribution.css";

export function usePayrollLimits() {
  const { user } = useAuth();
  const [limits, setLimits] = useState(LIMITES_NOMINA);
  const [revision, setRevision] = useState(0);
  useEffect(()=>{const update=()=>setRevision(v=>v+1);window.addEventListener("payroll-limits",update);return ()=>window.removeEventListener("payroll-limits",update);},[]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setReady(false);
    if (!isConfigured()) {
      try { setLimits(JSON.parse(localStorage.getItem("cs_nomina_limites") || "null") || LIMITES_NOMINA); setReady(true); }
      catch { setLimits(LIMITES_NOMINA); setReady(true); }
      return;
    }
    apiPost({ action: "nomina_limites_get", token: user?.token }).then(r => {
      if (!r.ok || !r.limites) throw new Error(r.msg || "Actualiza el backend para cargar los topes de nómina.");
      if (active) { setLimits(r.limites); setReady(true); setError(""); }
    }).catch(e => { if(active) setError(e.message); });
    return () => { active = false; };
  }, [user?.token, revision]);
  return { limits, ready, error, async save(next: Record<string, number>) {
    if (DISTRIBUCION_NOMINA.some(f=>!Number.isFinite(next[f.key]) || next[f.key]<0 || next[f.key]>1)) throw new Error("Cada tope debe estar entre 0 y 100 %.");
    equilibrarDistribucion({}, next);
    if (isConfigured()) {
      const r = await apiPost({ action: "nomina_limites_save", token: user?.token, limites: next });
      if (!r.ok) throw new Error(r.msg);
    } else localStorage.setItem("cs_nomina_limites", JSON.stringify(next));
    setLimits(next);
    window.dispatchEvent(new Event("payroll-limits"));
  }};
}

const colors = ["#ee8b24", "#9252db", "#159eca", "#da4c9c", "#20a87d"];
export function PercentageBar({ label, value, max = 1, amount, onChange, color = colors[0] }: { label: string; value: number; max?: number; amount?: number; onChange?: (v:number)=>void; color?: string }) {
  return <label className="payroll-bar">
    <span className="payroll-bar-heading"><span>{label}</span><b>{fmtPct(value)}{amount !== undefined && <small> · {fmtBs(amount)} USD</small>}</b></span>
    <span className="payroll-bar-track" style={{background: `linear-gradient(to right, ${color} 0%, ${color} ${value*100}%, #e9eaf1 ${value*100}%, #e9eaf1 100%)`}}>
      <span className="payroll-bar-limit" style={{left:`${max*100}%`}} />
      <input aria-label={label} type="range" min="0" max="100" step="0.01" value={value*100} disabled={!onChange} onChange={e=>onChange?.(Math.min(max, Number(e.target.value)/100))} />
    </span>
    <span className="payroll-bar-scale"><span>0 %</span><span>Tope {fmtPct(max)}</span><span>100 %</span></span>
  </label>;
}

export default function PayrollDistribution({ value, limits, amount, onChange }: { value: Record<string, any>; limits: Record<string,number>; amount?:number; onChange?: (v:Record<string,number>)=>void }) {
  return <div className="payroll-distribution">
    <div className="payroll-stacked" aria-label="Distribución total">
      {DISTRIBUCION_NOMINA.map((f,i)=><span key={f.key} title={`${f.label}: ${fmtPct(value[f.key])}`} style={{width:`${Number(value[f.key]||0)*100}%`,background:colors[i%colors.length]}} />)}
    </div>
    <p className="tiny">Distribución fija: <b>100 %</b>{onChange && " · Al mover una barra, las demás se ajustan dentro de sus topes."}</p>
    <div className="payroll-bars">{DISTRIBUCION_NOMINA.map((f,i)=><PercentageBar key={f.key} label={f.label} value={Number(value[f.key])||0} max={limits[f.key]} amount={amount === undefined ? undefined : amount*(Number(value[f.key])||0)} color={colors[i%colors.length]} onChange={onChange ? v=>onChange(equilibrarDistribucion(value,limits,{key:f.key,valor:v})) : undefined} />)}</div>
  </div>;
}

export function PayrollLimitsEditor() {
  const { limits, ready, error, save } = usePayrollLimits();
  const [draft,setDraft] = useState(limits);
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  useEffect(()=>setDraft(limits),[limits]);
  return <details className="panel payroll-limits"><summary>Topes globales de distribución de nómina</summary>
    <p className="tiny">Máximo asignable por concepto. Los topes deben permitir distribuir al menos 100 %. Si un trabajador supera un nuevo tope, ajusta primero su ficha.</p>
    {error && <p role="alert">{error}</p>}
    <div className="grid2">{DISTRIBUCION_NOMINA.map(f=><label key={f.key}>{f.label} (%)<input type="number" min="0" max="100" step="0.01" value={Math.round((draft[f.key]||0)*10000)/100} onChange={e=>setDraft({...draft,[f.key]:Number(e.target.value)/100})} /></label>)}</div>
    <p role="status">{message}</p><button type="button" className="btn sm" disabled={!ready||busy} onClick={async()=>{setBusy(true);try { await save(draft);setMessage("Topes globales guardados."); } catch(e:any){setMessage(e.message);} finally {setBusy(false);} }}>Guardar topes</button>
  </details>;
}
