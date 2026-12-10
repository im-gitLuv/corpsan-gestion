"use client";

/**
 * Registro de facturación sobre ADM_FACTURAS: filtros por año, estatus y
 * cliente; totales por moneda de lo que se está viendo; el resumen por
 * estatus y año (la «deuda por año» de la relación) y la tabla paginada.
 * Cada factura se abre con «Ver» o se edita con el lápiz.
 */
import { useMemo, useState } from "react";
import AdmModule from "@/components/AdmModule";
import AdmImport from "@/components/AdmImport";
import { Dinero, formatoDinero, sumarMonedas, textoMoneda, type Montos } from "@/components/DineroMoneda";
import { Ic, Icons } from "@/components/icons";
import type { AdmApi } from "@/lib/adm-store";
import { ADM_ESTATUS_FACTURA, admCalcularFila, admPorCobrar, type AdmRow } from "@/lib/adm";

const TODO = "", SIN_ANULADAS = "SIN_ANULADAS";
/** Lo que el cliente tiene registrado o pendiente de registrar: la deuda del reporte PA. */
const EN_TRAMITE = ["CONTABILIZADA", "POR CONTABILIZAR"];
const anioDe = (f: AdmRow) => String(f.Fecha ?? "").slice(0, 4);
const anulada = (f: AdmRow) => String(f.Estatus ?? "").toUpperCase() === "ANULADA";
/** El registro se lee en el orden del talonario: número de factura descendente. */
const porFactura = (a: AdmRow, b: AdmRow) => (Number(String(b.Factura).replace(/\D/g, "")) || 0) - (Number(String(a.Factura).replace(/\D/g, "")) || 0);
export const TONO_ESTATUS: Record<string, string> = {
  PAGADA: "ok", CONTABILIZADA: "info", "POR CONTABILIZAR": "wa", "PENDIENTE ANNY": "wa", "FUERA DE REPORTE": "danger", "OTRA EMPRESA": "gr", ANULADA: "gr",
};
/** Cifra de un sub-total: en dólares y, si los hay, el bolívar a continuación. */
const cifra = (m: Montos) => (m.USD || m.Bs ? [m.USD ? formatoDinero.format(m.USD) : "", m.Bs ? `Bs ${formatoDinero.format(m.Bs)}` : ""].filter(Boolean).join(" + ") : "—");

export default function FacturasRegistro({ api }: { api: AdmApi }) {
  const [anio, setAnio] = useState<string>(TODO);
  const [estatus, setEstatus] = useState<string>(SIN_ANULADAS);
  const [cliente, setCliente] = useState(TODO);
  const [importar, setImportar] = useState(false);

  const facturas = useMemo(() => (api.datos.FACTURAS || []).map((f) => admCalcularFila("FACTURAS", f)), [api.datos.FACTURAS]);
  const anios = useMemo(() => [...new Set(facturas.map(anioDe).filter(Boolean))].sort().reverse(), [facturas]);
  const clientes = useMemo(() => [...new Set(facturas.map((f) => String(f.Cliente ?? "").trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "es")), [facturas]);
  const estatusVigentes = useMemo(() => ADM_ESTATUS_FACTURA.filter((e) => facturas.some((f) => String(f.Estatus) === e)), [facturas]);

  const filtro = useMemo(() => {
    const e = estatus;
    return (f: AdmRow) => (!anio || anioDe(f) === anio)
      && (e === TODO || (e === SIN_ANULADAS ? !anulada(f) : String(f.Estatus) === e))
      && (!cliente || String(f.Cliente ?? "").trim() === cliente);
  }, [anio, estatus, cliente]);
  const visibles = useMemo(() => facturas.filter(filtro), [facturas, filtro]);

  const kpi = useMemo(() => {
    const pendientes = visibles.filter(admPorCobrar);
    // «Este mes» sale de todo el registro, no del filtro: es lo cobrado en el mes actual.
    const mes = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Caracas" }).slice(0, 7);
    return {
      total: sumarMonedas(visibles, "Total"),
      cobrado: sumarMonedas(visibles, "MontoCobrado"),
      cobradoMes: sumarMonedas(facturas.filter((f) => String(f.FechaCobro ?? "").startsWith(mes)), "MontoCobrado"),
      porCobrar: sumarMonedas(pendientes, "Saldo"),
      porCobrarCantidad: pendientes.length,
      anuladas: visibles.filter(anulada).length,
    };
  }, [visibles, facturas]);

  // Sub-totales sin IVA de todo el registro, como la hoja «DEUDA POR AÑO» de la relación.
  const resumen = useMemo(() => {
    const porEstatus = (filas: AdmRow[]) => ({
      celdas: anios.map((a) => sumarMonedas(filas.filter((f) => anioDe(f) === a), "Base")),
      total: sumarMonedas(filas, "Base"),
      cantidad: filas.length,
    });
    return {
      filas: estatusVigentes.map((e) => ({ estatus: e, ...porEstatus(facturas.filter((f) => String(f.Estatus) === e)) })),
      tramite: porEstatus(facturas.filter((f) => EN_TRAMITE.includes(String(f.Estatus)))),
      todo: porEstatus(facturas),
    };
  }, [facturas, anios, estatusVigentes]);

  const celda = (key: string, f: AdmRow) => {
    if (key === "Factura") return <b>{String(f.Factura || "—")}</b>;
    if (key === "Estatus") return f.Estatus ? <span className={"pill " + (TONO_ESTATUS[String(f.Estatus)] || "gr")}>{String(f.Estatus)}</span> : undefined;
    if (key === "Concepto") {
      // El texto completo queda en el tooltip y en la ficha; la tabla no se ensancha por él.
      const t = String(f.Concepto ?? "");
      return t ? <span className="adm-trunca" title={t}>{t}</span> : undefined;
    }
    if (key === "Cobrada") {
      if (anulada(f)) return <span className="pill gr">Anulada</span>;
      return String(f.Cobrada ?? "NO").toUpperCase() === "SI" ? <span className="pill ok">Cobrada</span> : <span className="pill wa">Por cobrar</span>;
    }
    return undefined;
  };
  const elegir = (a: string, e: string) => { setAnio(a); setEstatus(e); };

  return (
    <>
      <AdmModule
        api={api}
        coleccion="FACTURAS"
        titulo="Registro de facturación"
        descripcion="Todas las facturas emitidas desde 2021: estatus según el reporte del cliente, montos, cobro y contabilización. Pulsa «Ver» para leer todos los datos de una factura."
        textoNuevo="+ Nueva factura"
        busqueda="Buscar por factura, cliente, concepto, control…"
        accionesEncabezado={<button className="btn sm ghost" onClick={() => setImportar(true)}><Ic d={Icons.download} /> Importar</button>}
        panelSuperior={
          <>
            <div className="adm-filtros" role="group" aria-label="Filtros del registro">
              <label>Año
                <select value={anio} onChange={(e) => setAnio(e.target.value)}>
                  <option value={TODO}>Todos los años</option>
                  {anios.map((a) => <option key={a} value={a}>{a}</option>)}
                </select>
              </label>
              <label>Estatus
                <select value={estatus} onChange={(e) => setEstatus(e.target.value)}>
                  <option value={SIN_ANULADAS}>Todas menos anuladas</option>
                  <option value={TODO}>Todas, incluidas anuladas</option>
                  {estatusVigentes.map((e) => <option key={e} value={e}>{e}</option>)}
                </select>
              </label>
              <label>Cliente
                <select value={cliente} onChange={(e) => setCliente(e.target.value)}>
                  <option value={TODO}>Todos los clientes</option>
                  {clientes.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <span className="adm-contador" aria-live="polite">{visibles.length} de {facturas.length}</span>
            </div>
            <div className="cards">
              <div className="card-kpi">
                <small>Facturas</small>
                <strong>{api.listo ? visibles.length : "—"}</strong>
                <small className="adm-detalle">{estatus === TODO && kpi.anuladas > 0 ? `${kpi.anuladas} anuladas · ` : ""}{kpi.porCobrarCantidad} por cobrar</small>
              </div>
              <div className="card-kpi"><small>Total facturado</small><Dinero montos={kpi.total} /></div>
              <div className="card-kpi"><small>Cobrado</small><Dinero montos={kpi.cobrado} /><small className="adm-detalle">Este mes: {textoMoneda(kpi.cobradoMes)}</small></div>
              <div className="card-kpi"><small>Por cobrar</small><Dinero montos={kpi.porCobrar} /></div>
            </div>
            <details className="adm-resumen">
              <summary>Resumen por estatus y año <span className="tiny">· sub-total sin IVA · pulsa una cifra para ver esas facturas</span></summary>
              <div className="tbl-wrap">
                <table className="tbl adm-resumen-tabla">
                  <thead>
                    <tr>
                      <th>Estatus</th>
                      {anios.map((a) => <th key={a} className="col-sec">{a}</th>)}
                      <th>Total</th><th>Facturas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {resumen.filas.map((f) => (
                      <tr key={f.estatus}>
                        <th scope="row"><span className={"pill " + (TONO_ESTATUS[f.estatus] || "gr")}>{f.estatus}</span></th>
                        {f.celdas.map((m, i) => (
                          <td key={anios[i]} className="col-sec">
                            {m.USD || m.Bs ? <button type="button" className="adm-texto-accion" onClick={() => elegir(anios[i], f.estatus)}>{cifra(m)}</button> : "—"}
                          </td>
                        ))}
                        <td><b>{cifra(f.total)}</b></td>
                        <td>{f.cantidad}</td>
                      </tr>
                    ))}
                    <tr className="adm-resumen-tramite">
                      <th scope="row">Deuda según reporte <span className="tiny">(contabilizadas + por contabilizar)</span></th>
                      {resumen.tramite.celdas.map((m, i) => <td key={anios[i]} className="col-sec">{cifra(m)}</td>)}
                      <td><b>{cifra(resumen.tramite.total)}</b></td>
                      <td>{resumen.tramite.cantidad}</td>
                    </tr>
                    <tr className="adm-resumen-total">
                      <th scope="row">Total facturado</th>
                      {resumen.todo.celdas.map((m, i) => <td key={anios[i]} className="col-sec">{cifra(m)}</td>)}
                      <td><b>{cifra(resumen.todo.total)}</b></td>
                      <td>{resumen.todo.cantidad}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <p className="tiny">Sub-total sin IVA de todo el registro, en la moneda de cada factura (dólares salvo indicación «Bs»). Las anuladas no tienen monto: solo suman al conteo.</p>
            </details>
          </>
        }
        filtro={filtro}
        claveFiltro={`${anio}|${estatus}|${cliente}`}
        ordenar={porFactura}
        filaClase={(f) => (anulada(f) ? "adm-anulada" : "")}
        ficha
        equivalencias={false}
        celda={celda}
      />
      {importar && <AdmImport api={api} coleccion="FACTURAS" onCerrar={() => setImportar(false)} />}
    </>
  );
}
