"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { m, useReducedMotion } from "motion/react";
import SlideTabs from "@/components/SlideTabs";
import AdmModule, { type AdmColumnaExtra } from "@/components/AdmModule";
import LibroContable from "@/components/LibroContable";
import { useAdm, useBancos } from "@/lib/adm-store";
import { admEstadoDeclaracion } from "@/lib/adm";
import "../administracion.css";

type Pestana = "compras" | "ventas" | "declaraciones";
export default function ComprasVentasPage() {
  const [pestana, setPestana] = useState<Pestana>("compras");
  const reduceMotion = useReducedMotion();
  const api = useAdm(["COMPRAS", "VENTAS", "DECLARACIONES"]);
  const { opciones: bancos } = useBancos();
  const hoy = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Caracas" });
  const proximas = useMemo(() => (api.datos.DECLARACIONES || [])
    .map((fila) => ({ fila, situacion: admEstadoDeclaracion(fila, hoy) }))
    .filter((x) => x.situacion.alerta !== "declarada")
    .sort((a, b) => String(a.fila.FechaLimite ?? "").localeCompare(String(b.fila.FechaLimite ?? ""))), [api.datos.DECLARACIONES, hoy]);
  const columnasSituacion: AdmColumnaExtra[] = [{ key: "situacion", label: "Situación", render: (f) => {
    const s = admEstadoDeclaracion(f, hoy);
    return <span className={"pill " + (s.alerta === "vencida" ? "danger" : s.alerta === "declarada" ? "ok" : s.alerta === "ok" ? "gr" : "wa")}>{s.estado}</span>;
  } }];
  return <div className="adm-page">
    <div className="adm-intro"><h3>Compras, ventas y declaraciones</h3>
      <p>Libros con el formato de contaduría · importación de CSV por período · exportación a Excel y PDF.</p></div>
    {api.error && <p className="adm-notice error" role="alert">{api.error} <button className="adm-texto-accion" onClick={() => void api.recargar()}>Reintentar</button></p>}
    <SlideTabs className="tabs" ariaLabel="Sección administrativa" value={pestana} onChange={setPestana}
      items={([["compras", "Libro de compras"], ["ventas", "Libro de ventas"], ["declaraciones", "Declaraciones"]] as const)} />
    <m.div key={pestana} initial={reduceMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
      {pestana === "compras" && <LibroContable tipo="COMPRAS" api={api} bancos={bancos} />}
      {pestana === "ventas" && <><LibroContable tipo="VENTAS" api={api} bancos={bancos} />
        <p className="tiny">El libro de ventas conserva lo reportado por contaduría. Las facturas emitidas y sus cobros se consultan en <Link className="adm-texto-accion" href="/dashboard/administracion/recibos-facturas">Registro de facturación ↗</Link>.</p></>}
      {pestana === "declaraciones" && <AdmModule api={api} coleccion="DECLARACIONES" titulo="Programación de declaraciones"
        descripcion="Fechas límite por impuesto y período. El resumen general avisa 5 días y 1 día antes de cada vencimiento."
        textoNuevo="+ Nueva declaración" busqueda="Buscar por impuesto, período…" columnasExtra={columnasSituacion}
        panelSuperior={<div className="adm-alertas"><h5>Próximas declaraciones <b>({proximas.length})</b></h5>
          {!proximas.length && <p className="empty">No hay declaraciones pendientes. Todo al día.</p>}
          <div className="adm-alerta-lista">{proximas.map(({ fila, situacion }) => <div key={String(fila.ID)} className={"adm-alerta-fila " + (situacion.alerta === "vencida" ? "vencida" : situacion.alerta === "ok" ? "ok" : "proxima")}>
            <span><b>{fila.Impuesto} · {fila.Periodo}</b><small>Fecha límite: {fila.FechaLimite}</small></span>
            <span className={"pill " + (situacion.alerta === "vencida" ? "danger" : "wa")}>{situacion.estado}</span>
            <small>{situacion.dias === null ? "" : situacion.dias < 0 ? `${Math.abs(situacion.dias)} día(s) de retraso` : `faltan ${situacion.dias} día(s)`}</small>
          </div>)}</div>
          <p className="tiny" style={{ marginTop: 10 }}>Las alertas también aparecen en el <Link className="adm-texto-accion" href="/dashboard">resumen general ↗</Link>.</p>
        </div>} />}
    </m.div>
  </div>;
}
