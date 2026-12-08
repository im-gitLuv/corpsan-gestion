"use client";
import { auditarFechasIngreso, fmtFechaRecibo, type Pago } from "@/lib/nomina";
export default function PayrollDatesAudit({pagos,personas}:{pagos:Pago[];personas:Record<string,any>[]}) {
  const rows=auditarFechasIngreso(pagos,personas);
  const matches=rows.filter(r=>r.estado==='Coincide').length;
  const differences=rows.filter(r=>r.estado==='Por corregir').length;
  const pending=rows.length-matches-differences;
  return <details className="panel"><summary style={{cursor:'pointer',fontWeight:700}}>Auditoría de fechas de ingreso · {rows.length} pagos</summary>
    <p role="status">{matches} coinciden · {differences} por corregir · {pending} pendientes de datos</p>
    <p className="tiny">Compara todos los pagos cargados con la fecha de ingreso registrada en Talento Humano, incluidos los históricos. Los importes se conservan.</p>
    <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Trabajador</th><th>Período</th><th>Fecha guardada</th><th>Fecha del recibo original</th><th>Fecha de ingreso vigente</th><th>Resultado</th></tr></thead>
    <tbody>{rows.map((r,i)=><tr key={r.id||i}><td>{r.nombre}</td><td>{r.periodo}</td><td>{fmtFechaRecibo(r.fechaRegistro)}</td><td>{fmtFechaRecibo(r.fechaRecibo)}</td><td>{fmtFechaRecibo(r.fechaIVSS)}</td><td>{r.estado}</td></tr>)}</tbody></table></div>
  </details>;
}
