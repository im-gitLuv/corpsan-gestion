"use client";

/**
 * Modal de expediente de Talento Humano.
 * Agrupa los 54 campos del sheet en secciones (Datos generales, Constancias,
 * Bancarios, Emergencia, Laborales, Remuneración y Validación de recibos).
 */
import { useEffect, useMemo, useState } from "react";
import { COLS, GROUPS, HIDDEN_KEYS, type ColDef } from "@/lib/columns";
import {
  PAGOS_DEFAULTS, distribucionDesde, equilibrarDistribucion, validarDistribucion,
} from "@/lib/nomina";
import PayrollDistribution, { usePayrollLimits } from "@/components/PayrollDistribution";
import NumberInput from "@/components/NumberInput";
import type { Empleado, HojaTH } from "@/lib/types";

interface Props {
  abierto: boolean;
  hoja: HojaTH;
  empleado: Empleado | null; // null = nuevo registro
  onGuardar: (data: Empleado) => Promise<void>;
  onCerrar: () => void;
}

const MONTH_KEYS = new Set(COLS.filter((c) => c.type === "month").map((c) => c.key));
const NUM_KEYS = new Set(COLS.filter((c) => c.type === "number").map((c) => c.key));

export default function RecordModal({ abierto, hoja, empleado, onGuardar, onCerrar }: Props) {
  const { limits, ready, error: limitsError } = usePayrollLimits();
  const [form, setForm] = useState<Record<string, any>>({});
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!abierto) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onCerrar(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [abierto, onCerrar]);

  useEffect(() => {
    if (!abierto) return;
    const init: Record<string, any> = {};
    COLS.forEach((c) => {
      const fallback = c.group === "distribucionNomina" ? PAGOS_DEFAULTS[c.key as keyof typeof PAGOS_DEFAULTS] : "";
      init[c.key] = empleado ? empleado[c.key] ?? fallback : fallback;
    });
    Object.assign(init, equilibrarDistribucion(distribucionDesde(empleado || {}), limits));
    if (empleado?.totalRemuneracion) init.sueldoMensual = empleado.totalRemuneracion;
    ["bonoAlimentacion", "ayudaUnica", "comisiones", "bonoVacacional", "otros"].forEach(k=>init[k]="");
    setForm(init);
    setError("");
  }, [abierto, empleado, limits]);

  const total = useMemo(() => {
    return Number(form.sueldoMensual) || 0;
  }, [form.sueldoMensual]);

  if (!abierto) return null;

  const set = (k: string, v: any) => setForm((f) => ({ ...f, [k]: v }));
  const toggleMes = (k: string) => set(k, form[k] === "X" ? "" : "X");

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!String(form.nombre ?? "").trim() || !String(form.cedula ?? "").trim()) {
      setError("Nombre y Apellido y Cédula son obligatorios");
      return;
    }
    const distribucionError = validarDistribucion(form, limits);
    if (distribucionError) {
      setError(distribucionError);
      return;
    }
    if (!ready) { setError(limitsError || "Cargando topes globales…"); return; }
    const data: Record<string, any> = {};
    COLS.forEach((c) => {
      if (c.key === "n" || c.key === "reciboAnio") return;
      let v = form[c.key] ?? "";
      if (NUM_KEYS.has(c.key)) v = v === "" ? "" : Number(v);
      if (c.key === "totalRemuneracion") v = total || "";
      data[c.key] = v;
    });
    setGuardando(true);
    try {
      await onGuardar(data as Empleado);
    } catch (err: any) {
      setError(err.message || "Error al guardar");
    } finally {
      setGuardando(false);
    }
  }

  const grupos = GROUPS.filter((g) => g.key !== "recibos" || true); // se muestran todos
  const aplica = (c: ColDef) => !(c.soloInactivos && hoja !== "inactivos");
  const camposDe = (g: string) => COLS.filter((c) => c.group === g && !HIDDEN_KEYS.has(c.key) && c.key !== "n" && aplica(c));

  return (
    <div className="overlay open" onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <form className="modal wide" onSubmit={enviar}>
        <button type="button" className="modal-close" aria-label="Cerrar" onClick={onCerrar}>×</button>
        <h3>{empleado ? "Editar expediente" : "Nuevo registro"} — {hoja === "activos" ? "Personal Activo" : "Inactivos"}</h3>

        {grupos.map((g) => (
          <div className="form-section" key={g.key}>
            <h4>{g.label}</h4>
            {g.key === "datos" && (
              <div className="grid2">
                <label>N° (automático)
                  <input value={empleado ? String(empleado.n ?? "") : "Se asigna al guardar"} disabled />
                </label>
                {camposDe(g.key).filter((c) => !c.full).map(renderCampo)}
                {camposDe(g.key).filter((c) => c.full).map(renderCampo)}
              </div>
            )}
            {g.key !== "datos" && g.key !== "recibos" && g.key !== "distribucionNomina" && (
              <>
                <div className="grid2">{camposDe(g.key).map(renderCampo)}</div>
              </>
            )}
            {g.key === "distribucionNomina" && <>
              {limitsError && <p role="alert">{limitsError}</p>}
              <PayrollDistribution value={form} limits={limits} amount={total} onChange={ready ? v=>setForm(f=>({...f,...v})) : undefined} />
            </>}
            {g.key === "recibos" && (
              <>
                <p className="tiny" style={{ marginTop: 0, marginBottom: 10 }}>
                  Marca los meses con recibo de pago validado (se escribe una <code>X</code> en el sheet).
                </p>
                <div className="checks">
                  {camposDe(g.key).map((c) => (
                    <button
                      type="button"
                      key={c.key}
                      className={"check" + (form[c.key] === "X" ? " on" : "")}
                      onClick={() => toggleMes(c.key)}
                    >
                      <input type="checkbox" checked={form[c.key] === "X"} readOnly />
                      {c.label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        ))}

        {error && <p style={{ color: "var(--danger)", fontWeight: 700, fontSize: 14 }}>{error}</p>}

        <div className="modal-actions">
          <button type="button" className="btn sm ghost" onClick={onCerrar}>Cancelar</button>
          <button type="submit" className="btn sm" disabled={guardando}>
            {guardando ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </form>
    </div>
  );

  function renderCampo(c: ColDef) {
    const v = form[c.key] ?? "";
    const cls = c.full ? "full" : "";
    if (c.readOnly || c.key === "totalRemuneracion") {
      const esCalc = c.key === "totalRemuneracion";
      return (
        <label key={c.key} className={cls}>{c.label} {esCalc ? "(calculado)" : "(automático)"}
          <input value={esCalc ? (total || "") : String(v)} disabled />
        </label>
      );
    }
    if (c.type === "select") {

      return (
        <label key={c.key} className={cls}>{c.label}
          <select value={String(v)} onChange={(e) => set(c.key, e.target.value)}>
            {(c.options || []).map((o) => <option key={o} value={o}>{o || "—"}</option>)}
          </select>
        </label>
      );
    }
    if (c.type === "siNo") {
      return (
        <label key={c.key} className={cls}>{c.label}
          <select value={String(v).toUpperCase()} onChange={(e) => set(c.key, e.target.value)}>
            {["", "SI", "NO", "NO APLICA"].map((o) => <option key={o} value={o}>{o || "—"}</option>)}
          </select>
        </label>
      );
    }
    if (c.type === "textarea") {
      return (
        <label key={c.key} className={cls}>{c.label}
          <textarea value={String(v)} onChange={(e) => set(c.key, e.target.value)} />
        </label>
      );
    }
    if (c.type === "number") {
      return (
        <label key={c.key} className={cls}>
          {c.label}{c.required ? " *" : ""}
          <NumberInput
            value={String(v)}
            required={c.required}
            onChange={(nv) => set(c.key, nv)}
          />
        </label>
      );
    }
    const type = c.type === "date" ? "date" : c.type === "email" ? "email" : "text";
    return (
      <label key={c.key} className={cls}>
        {c.label}{c.required ? " *" : ""}
        <input
          type={type}
          value={String(v)}
          required={c.required}
          onChange={(e) => set(c.key, e.target.value)}
        />
      </label>
    );
  }
}
