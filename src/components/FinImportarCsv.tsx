"use client";

/**
 * Importación masiva de movimientos desde el CSV que arroja el banco.
 * Se elige la cuenta bancaria de destino, se carga el archivo (o se pegan
 * las columnas), se revisa la lectura y se guarda todo en un lote. Las
 * filas ya registradas se omiten: importar el mismo archivo dos veces no
 * duplica movimientos.
 */
import { useMemo, useRef, useState } from "react";
import { AccountOptions } from "@/components/BankAccounts";
import { bankName, finBatchPlan, type FinBatchEntrada } from "@/lib/business";
import { parsearExtractoBancario, NOMBRES_CAMPO_EXTRACTO } from "@/lib/fin-import";
import { montoFin, type FinanzasData } from "@/lib/finanzas";

const VISTA_PREVIA = 8, MAX_ERRORES = 12;

export default function FinImportarCsv({
  data, onGuardar, onCerrar, cuentaInicial,
}: {
  data: FinanzasData;
  onGuardar: (entradas: FinBatchEntrada[], fuente: string) => Promise<string>;
  onCerrar: () => void;
  cuentaInicial?: string;
}) {
  const [cuenta, setCuenta] = useState(cuentaInicial || data.cuentas[0]?.Cuenta || "");
  const [texto, setTexto] = useState("");
  const [archivo, setArchivo] = useState("");
  const [metodo, setMetodo] = useState("Transferencia");
  const [conciliado, setConciliado] = useState("Pendiente");
  const [importando, setImportando] = useState(false);
  const [error, setError] = useState("");
  const [listo, setListo] = useState("");
  const entrada = useRef<HTMLInputElement>(null);
  const cuentaFin = data.cuentas.find(c => c.Cuenta === cuenta);

  const analisis = useMemo(() => {
    const parseado = parsearExtractoBancario(texto);
    // La cuenta y los valores comunes elegidos se aplican a cada fila del extracto.
    const entradas = parseado.filas.map(f => ({ ...f, Cuenta: cuenta, Metodo: metodo, Conciliado: conciliado }));
    const plan = parseado.error ? null : finBatchPlan(entradas, data.cuentas, data.categorias, data.movimientos, {
      inicioControl: String(data.control.FechaSaldoInicial), fuente: "Importación CSV", nuevoId: () => "previa",
    });
    return { parseado, entradas, plan, error: parseado.error };
  }, [texto, cuenta, metodo, conciliado, data]);

  const filasConError = new Set(analisis.plan?.errores.map(e => e.linea) || []).size;
  const nuevas = analisis.plan ? analisis.plan.filas.length : 0;
  const duplicadas = analisis.plan?.duplicadas || 0;

  async function leerArchivo(file: File) {
    const buffer = await file.arrayBuffer();
    let contenido = new TextDecoder("utf-8").decode(buffer);
    // El «CSV» clásico de Excel viene en Windows-1252: si la lectura UTF-8 rompe caracteres, se relee.
    if (contenido.includes("\uFFFD")) {
      try { contenido = new TextDecoder("windows-1252").decode(buffer); } catch { /* se conserva la lectura UTF-8 */ }
    }
    setArchivo(file.name);
    setTexto(contenido.replace(/^\uFEFF/, ""));
  }

  async function importar() {
    if (importando || !nuevas) return;
    if (analisis.plan?.errores.length) { setError("Corrige las filas señaladas antes de importar."); return; }
    const fuente = `Importación CSV · ${bankName(cuentaFin)}${archivo ? " · " + archivo : ""}`;
    if (!window.confirm(`¿Importar ${nuevas} movimiento(s) a ${bankName(cuentaFin)}?${duplicadas ? `\n\n${duplicadas} fila(s) ya registrada(s) se omitirán.` : ""}\n\nLa acción queda registrada en la bitácora.`)) return;
    setImportando(true); setError(""); setListo("");
    try {
      const mensaje = await onGuardar(analisis.entradas, fuente);
      setListo(mensaje);
      setTexto(""); setArchivo("");
      setTimeout(onCerrar, 1600);
    } catch (e) {
      setError((e as Error).message || "No se pudo importar el archivo.");
    } finally { setImportando(false); }
  }

  return <div className="overlay open" onMouseDown={(e) => { if (e.target === e.currentTarget && !importando) onCerrar(); }}>
    <div className="modal wide fin-batch" role="dialog" aria-modal="true" aria-label="Importar extracto bancario">
      <button type="button" className="modal-close" aria-label="Cerrar" onClick={onCerrar} disabled={importando}>×</button>
      <h3>Importar extracto bancario · carga masiva por CSV</h3>
      <p className="fin-batch-intro">Descarga el estado de cuenta de tu banco en CSV y cárgalo aquí: el sistema lee la columnas de fecha, referencia, descripción y débito/crédito o monto. Cada importación queda marcada con el banco y el nombre del archivo.</p>
      <div className="fin-batch-defaults fin-import-defaults">
        <label>Cuenta bancaria del extracto
          <select value={cuenta} onChange={e => { setCuenta(e.target.value); }}><AccountOptions accounts={data.cuentas} /></select>
        </label>
        <label>Método de pago común
          <select value={metodo} onChange={e => setMetodo(e.target.value)}>
            <option value="">Sin indicar</option>
            <option>Transferencia</option><option>Pago Móvil</option><option>Tarjeta de Débito</option>
            <option>Biopago</option><option>Efectivo</option><option>Cheque</option><option>Otro</option>
          </select>
        </label>
        <label>Conciliado común
          <select value={conciliado} onChange={e => setConciliado(e.target.value)}>
            <option>Pendiente</option><option>Sí</option><option>No</option>
          </select>
        </label>
        <div className="fin-import-archivo">
          <input ref={entrada} type="file" accept=".csv,.txt" hidden data-testid="extracto-archivo" onChange={e => { const f = e.target.files?.[0]; if (f) void leerArchivo(f); e.target.value = ""; }} />
          <button type="button" className="btn ghost sm" disabled={importando} onClick={() => entrada.current?.click()}>Elegir archivo CSV del banco</button>
          <span>{archivo || "También puedes pegar las filas en el cuadro."}</span>
        </div>
      </div>
      <textarea
        rows={7}
        className="fin-import-texto"
        placeholder={"Banco de Venezuela, C.A.\n0102-0453-4100-0003-7633\nFecha;Referencia;Descripción;Débito;Crédito;Saldo\n05/11/2026;000123456;PAGO MOVIL RECIBIDO;;1.500,00;15.500,00\n06/11/2026;000123460;TRANSFERENCIA A TERCEROS;300,00;;15.200,00"}
        value={texto}
        onChange={e => { setTexto(e.target.value); setArchivo(""); }}
        disabled={importando}
      />
      {texto && analisis.error && <p className="fin-notice" role="alert">{analisis.error}</p>}
      {texto && !analisis.error && <>
        <p className="fin-import-summary" aria-live="polite">
          <b>{analisis.entradas.length}</b> movimiento(s) leído(s): <b>{nuevas}</b> para importar{duplicadas ? ` · ${duplicadas} ya registrado(s) (se omiten)` : ""}{filasConError ? ` · ${filasConError} con error` : ""}.
          {analisis.parseado.sinMonto > 0 && ` · ${analisis.parseado.sinMonto} fila(s) sin importe se ignoraron.`}
          {cuentaFin && <> Se cargarán en <b>{bankName(cuentaFin)}</b>.</>}
        </p>
        <p className="tiny fin-import-cols">Columnas leídas: {[...new Set(analisis.parseado.reconocidas)].map(k => NOMBRES_CAMPO_EXTRACTO[k] || k).join(", ")}.</p>
        <div className="fin-scroll fin-batch-wrap">
          <table className="fin-batch-table fin-import-preview">
            <thead><tr><th>Línea</th><th>Fecha</th><th>Tipo</th><th>Monto Bs</th><th>Referencia</th><th>Descripción</th><th>Contraparte</th></tr></thead>
            <tbody>{analisis.entradas.slice(0, VISTA_PREVIA).map(f => <tr key={f._linea}>
              <td className="fin-batch-num">{f._linea}</td>
              <td>{f.Fecha}</td>
              <td><span className={f.Tipo === "ENTRADA" ? "fin-in" : "fin-out"}>{f.Tipo}</span></td>
              <td className="fin-number">{montoFin(Number(f.Monto))}</td>
              <td>{f.Referencia || "—"}</td>
              <td>{f.Concepto || "Sin descripción"}</td>
              <td>{f.Contraparte || "—"}</td>
            </tr>)}</tbody>
          </table>
          {analisis.entradas.length > VISTA_PREVIA && <p className="tiny fin-import-more">Primeras {VISTA_PREVIA} de {analisis.entradas.length}.</p>}
        </div>
        {analisis.plan?.errores.length ? <div className="fin-notice" role="alert">
          <p><b>No se guarda nada hasta corregir estas filas:</b></p>
          <ul className="fin-batch-errors">{analisis.plan.errores.slice(0, MAX_ERRORES).map((e, i) => <li key={i}>Línea {e.linea}: {e.msg}</li>)}</ul>
          {analisis.plan.errores.length > MAX_ERRORES && <p>… y {analisis.plan.errores.length - MAX_ERRORES} más.</p>}
        </div> : null}
      </>}
      {error && <p role="alert" className="fin-notice">{error}</p>}
      {listo && <p role="status" className="fin-batch-ok">{listo}</p>}
      <div className="modal-actions">
        <button type="button" className="btn ghost" disabled={importando} onClick={onCerrar}>Cancelar</button>
        <button type="button" className="btn" disabled={importando || !!analisis.error || !analisis.entradas.length || nuevas <= 0 || !!(analisis.plan?.errores.length)} onClick={() => void importar()}>
          {importando ? "Importando…" : nuevas > 0 ? `Importar ${nuevas} movimiento(s)` : "Importar"}
        </button>
      </div>
    </div>
  </div>;
}
