"use client";

/**
 * Carga por lotes: de 10 a 20 movimientos en una sola pasada, en forma de
 * lista con casillas. La validación y la detección de duplicados son las
 * mismas del guardado individual (finBatchPlan), así que lo que se ve en
 * la vista previa es lo que se guarda.
 */
import { useMemo, useState } from "react";
import NumberInput from "@/components/NumberInput";
import { AccountOptions } from "@/components/BankAccounts";
import { PAYMENT_METHODS, finBatchPlan, type FinBatchEntrada } from "@/lib/business";
import { type FinanzasData } from "@/lib/finanzas";

const MIN_FILAS = 10, MAX_FILAS = 20, MAX_ERRORES = 12;

interface Fila extends Record<string, string> {
  key: string; Fecha: string; Cuenta: string; Tipo: "SALIDA" | "ENTRADA"; Monto: string;
  Referencia: string; Concepto: string; Contraparte: string; Metodo: string; Factura: string; Codigo: string; Conciliado: string;
}
const nuevaFila = (defectos: Partial<Fila>): Fila => ({
  key: crypto.randomUUID(), Fecha: "", Cuenta: "", Tipo: "SALIDA", Monto: "",
  Referencia: "", Concepto: "", Contraparte: "", Metodo: "Transferencia", Factura: "", Codigo: "", Conciliado: "Pendiente", ...defectos,
});
// Solo cuentan como «con datos» las filas donde el usuario escribió algo:
// la fecha y la cuenta vienen rellenas por defecto y no bastan por sí solas.
const conDatos = (f: Fila) => !!(f.Monto || f.Concepto || f.Referencia || f.Contraparte);

export default function FinCargaLote({
  data, onGuardar, onCerrar, cuentaInicial, fechaInicial,
}: {
  data: FinanzasData;
  /** Recibe las filas con datos y la fuente; devuelve el mensaje de resultado o lanza el error. */
  onGuardar: (entradas: FinBatchEntrada[], fuente: string) => Promise<string>;
  onCerrar: () => void;
  cuentaInicial?: string;
  fechaInicial?: string;
}) {
  const hoy = useMemo(() => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Caracas" }), []);
  const [filas, setFilas] = useState<Fila[]>(() => Array.from({ length: MIN_FILAS }, () => nuevaFila({
    Fecha: fechaInicial || hoy, Cuenta: cuentaInicial || data.cuentas[0]?.Cuenta || "",
  })));
  const [defaults, setDefaults] = useState({ Fecha: fechaInicial || hoy, Cuenta: cuentaInicial || data.cuentas[0]?.Cuenta || "", Tipo: "SALIDA" as Fila["Tipo"], Metodo: "Transferencia", Conciliado: "Pendiente" });
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");
  const [listo, setListo] = useState("");

  const entradas = useMemo(() => filas.filter(conDatos).map((f, i) => ({
    _linea: i + 1, Fecha: f.Fecha, Cuenta: f.Cuenta, Tipo: f.Tipo, Monto: f.Monto,
    Referencia: f.Referencia, Concepto: f.Concepto, Contraparte: f.Contraparte,
    Metodo: f.Metodo, Factura: f.Factura, Codigo: f.Codigo, Conciliado: f.Conciliado,
  })), [filas]);

  const plan = useMemo(() => finBatchPlan(entradas, data.cuentas, data.categorias, data.movimientos, {
    inicioControl: String(data.control.FechaSaldoInicial), fuente: "Carga por lotes", nuevoId: () => "previa",
  }), [entradas, data]);

  const erroresPorFila = useMemo(() => {
    const mapa = new Map<number, string[]>();
    plan.errores.forEach(e => mapa.set(e.linea, [...(mapa.get(e.linea) || []), e.msg]));
    return mapa;
  }, [plan.errores]);

  function actualizar(key: string, campo: keyof Fila, valor: string) {
    setFilas(prev => {
      const indice = prev.findIndex(f => f.key === key);
      if (indice < 0) return prev;
      const siguiente = [...prev];
      siguiente[indice] = { ...siguiente[indice], [campo]: valor } as Fila;
      // Al escribir en la última fila se abre una nueva, hasta el máximo.
      if (indice === prev.length - 1 && prev.length < MAX_FILAS && valor !== "") siguiente.push(nuevaFila(defaults));
      return siguiente;
    });
  }
  function quitar(key: string) { setFilas(prev => prev.length > 1 ? prev.filter(f => f.key !== key) : prev); }
  function rellenarVacias() {
    setFilas(prev => prev.map(f => ({
      ...f,
      Fecha: f.Fecha || defaults.Fecha, Cuenta: f.Cuenta || defaults.Cuenta,
      Tipo: (f.Tipo || defaults.Tipo) as Fila["Tipo"], Metodo: f.Metodo || defaults.Metodo,
      Conciliado: f.Conciliado || defaults.Conciliado,
    })));
  }

  async function guardar() {
    if (guardando || !entradas.length) return;
    if (plan.errores.length) { setError("Corrige las filas señaladas antes de guardar."); return; }
    const nuevas = plan.filas.length;
    if (!window.confirm(`¿Guardar ${nuevas} movimiento(s) nuevo(s) en un solo lote?${plan.duplicadas ? `\n\n${plan.duplicadas} fila(s) ya registrada(s) se omitirán.` : ""}\n\nLa acción queda registrada en la bitácora.`)) return;
    setGuardando(true); setError(""); setListo("");
    try {
      const mensaje = await onGuardar(entradas, "Carga por lotes");
      setListo(mensaje);
      setFilas(Array.from({ length: MIN_FILAS }, () => nuevaFila(defaults)));
      setTimeout(onCerrar, 1600);
    } catch (e) {
      setError((e as Error).message || "No se pudo guardar el lote.");
    } finally { setGuardando(false); }
  }

  const filasConDatos = entradas.length;
  return <div className="overlay open" onMouseDown={(e) => { if (e.target === e.currentTarget && !guardando) onCerrar(); }}>
    <div className="modal wide fin-batch" role="dialog" aria-modal="true" aria-label="Carga por lotes">
      <button type="button" className="modal-close" aria-label="Cerrar" onClick={onCerrar} disabled={guardando}>×</button>
      <h3>Carga por lotes · hasta {MAX_FILAS} movimientos de una vez</h3>
      <p className="fin-batch-intro">Llena una fila por movimiento con Tab para avanzar; la lista crece sola al escribir en la última fila. Todo se revisa antes de guardar: si una fila tiene errores, no se guarda nada.</p>
      <div className="fin-batch-defaults">
        <label>Fecha común<input type="date" value={defaults.Fecha} max={hoy} onChange={e => setDefaults(d => ({ ...d, Fecha: e.target.value }))} /></label>
        <label>Cuenta común<select value={defaults.Cuenta} onChange={e => setDefaults(d => ({ ...d, Cuenta: e.target.value }))}><option value="">Sin definir</option><AccountOptions accounts={data.cuentas} /></select></label>
        <label>Tipo común<select value={defaults.Tipo} onChange={e => setDefaults(d => ({ ...d, Tipo: e.target.value as Fila["Tipo"] }))}><option>SALIDA</option><option>ENTRADA</option></select></label>
        <button type="button" onClick={rellenarVacias}>Rellenar casillas vacías</button>
      </div>
      <div className="fin-scroll fin-batch-wrap">
        <table className="fin-batch-table">
          <thead><tr>
            <th>#</th><th>Fecha</th><th>Cuenta</th><th>Tipo</th><th>Monto Bs</th><th>Referencia</th>
            <th>Concepto</th><th>Contraparte</th><th>Método</th><th>N° Factura</th><th>Categoría</th><th>Conciliado</th><th></th>
          </tr></thead>
          <tbody>{filas.map((f, i) => {
            const errores = erroresPorFila.get(i + 1);
            return <tr key={f.key} className={errores ? "fin-batch-error" : ""}>
              <td className="fin-batch-num">{i + 1}</td>
              <td><input type="date" value={f.Fecha} max={hoy} onChange={e => actualizar(f.key, "Fecha", e.target.value)} /></td>
              <td><select value={f.Cuenta} onChange={e => actualizar(f.key, "Cuenta", e.target.value)}><option value="">Elegir…</option><AccountOptions accounts={data.cuentas} /></select></td>
              <td><select value={f.Tipo} onChange={e => actualizar(f.key, "Tipo", e.target.value)}><option>SALIDA</option><option>ENTRADA</option></select></td>
              <td><NumberInput value={f.Monto} onChange={v => actualizar(f.key, "Monto", v)} placeholder="0,00" /></td>
              <td><input type="text" value={f.Referencia} onChange={e => actualizar(f.key, "Referencia", e.target.value)} /></td>
              <td><input type="text" value={f.Concepto} onChange={e => actualizar(f.key, "Concepto", e.target.value)} /></td>
              <td><input type="text" value={f.Contraparte} onChange={e => actualizar(f.key, "Contraparte", e.target.value)} /></td>
              <td><select value={f.Metodo} onChange={e => actualizar(f.key, "Metodo", e.target.value)}><option value="">Sin indicar</option>{PAYMENT_METHODS.map(m => <option key={m}>{m}</option>)}</select></td>
              <td><input type="text" value={f.Factura} onChange={e => actualizar(f.key, "Factura", e.target.value)} /></td>
              <td><select value={f.Codigo} onChange={e => actualizar(f.key, "Codigo", e.target.value)}>
                <option value="">Sin clasificar</option>
                {data.categorias.filter(c => c.Tipo === f.Tipo).map(c => <option key={c.Codigo} value={c.Codigo}>{c.Codigo} · {c.Nombre}</option>)}
              </select></td>
              <td><select value={f.Conciliado} onChange={e => actualizar(f.key, "Conciliado", e.target.value)}><option>Pendiente</option><option>Sí</option><option>No</option></select></td>
              <td><button type="button" className="fin-batch-remove" aria-label={"Quitar fila " + (i + 1)} disabled={guardando || filas.length <= 1} onClick={() => quitar(f.key)}>×</button></td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      <div className="fin-batch-summary" aria-live="polite">
        <span>{filasConDatos} fila(s) con datos de {filas.length} · <b>{plan.filas.length} para guardar</b>{plan.duplicadas ? ` · ${plan.duplicadas} ya registrada(s) (se omiten)` : ""}{plan.errores.length ? ` · ${plan.errores.length} error(es)` : ""}</span>
        <button type="button" disabled={guardando || filas.length >= MAX_FILAS} onClick={() => setFilas(prev => [...prev, nuevaFila(defaults)])}>+ Añadir fila ({filas.length}/{MAX_FILAS})</button>
      </div>
      {plan.errores.length > 0 && <div className="fin-notice" role="alert">
        <p><b>No se guarda nada hasta corregir estas filas:</b></p>
        <ul className="fin-batch-errors">{plan.errores.slice(0, MAX_ERRORES).map((e, i) => <li key={i}>Fila {e.linea}: {e.msg}</li>)}</ul>
        {plan.errores.length > MAX_ERRORES && <p>… y {plan.errores.length - MAX_ERRORES} más.</p>}
      </div>}
      {error && <p role="alert" className="fin-notice">{error}</p>}
      {listo && <p role="status" className="fin-batch-ok">{listo}</p>}
      <div className="modal-actions">
        <button type="button" className="btn ghost" disabled={guardando} onClick={onCerrar}>Cancelar</button>
        <button type="button" className="btn" disabled={guardando || !filasConDatos || plan.errores.length > 0 || !plan.filas.length} onClick={() => void guardar()}>
          {guardando ? "Guardando…" : `Guardar ${plan.filas.length || ""} movimiento(s)`.replace("  ", " ")}
        </button>
      </div>
    </div>
  </div>;
}
