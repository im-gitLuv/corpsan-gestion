"use client";

/**
 * Recibo de pago imprimible — réplica de la plantilla de CorpSan.
 * Se abre desde Nómina con ?periodo=YYYY-MM&cedula=XXX
 * Imprimir / Guardar como PDF desde el diálogo del navegador.
 */
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { apiPost, isConfigured } from "@/lib/api";
import { useData } from "@/lib/store";
import { useAuth } from "@/lib/auth";
import {
  calcNomina, anticipoSemanas, fmtBs, fmtPct, fmtCedula, fmtFechaRecibo, rangoPeriodo, mesNombre,
  fechaIngresoIVSS, type Pago,
} from "@/lib/nomina";

export default function ReciboPage() {
  return (
    <Suspense fallback={<p className="empty">Cargando recibo…</p>}>
      <Recibo />
    </Suspense>
  );
}

function Recibo() {
  const {user}=useAuth();
  const {activos,inactivos,conn}=useData();
  const router = useRouter();
  const params = useSearchParams();
  const periodo = params.get("periodo") || "";
  const cedula = params.get("cedula") || "";
  const [pago, setPago] = useState<Pago | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        if (!isConfigured()) {
          const demo = JSON.parse(localStorage.getItem("cs_demo_pagos") || "[]") as Pago[];
          const p = demo.find((x) => x.Periodo === periodo && String(x.Cedula) === String(cedula));
          if (p) return setPago(p);
          return setError("No se encontró el pago (modo demo)");
        }
        const r = await apiPost({ action: "pagos_list", periodo, token:user?.token });
        if (!r.ok) throw new Error(r.msg || "Error al cargar");
        const p = (r.data || []).find((x: Pago) => String(x.Cedula) === String(cedula));
        if (!p) throw new Error("No se encontró el pago de esa cédula en " + periodo);
        calcNomina(p);
        setPago(p);
      } catch (e: any) {
        setError(e.message || "Error al cargar el recibo");
      }
    })();
  }, [periodo, cedula, user?.token]);

  const trabajador=[...activos,...inactivos].find(p=>String(p.cedula).replace(/\D/g,"")===cedula.replace(/\D/g,""));
  const fechaIngreso=fechaIngresoIVSS(trabajador);

  if (error) return <p className="empty">{error}</p>;
  if (!pago || conn === "cargando") return <p className="empty">Cargando recibo…</p>;
  const faltantes = Array.isArray(pago.FaltantesTalentoHumano) ? pago.FaltantesTalentoHumano : [
    !pago.Banco && "banco", !pago.Cuenta && "número de cuenta",
  ].filter(Boolean);

  return (
    <div>
      <div className="no-print" style={{ display: "flex", gap: 10, marginBottom: 16 }}>
        <button className="btn sm" onClick={() => window.print()}>Imprimir / Guardar PDF</button>
        <button className="btn sm ghost" onClick={() => router.back()}>Volver a Nómina</button>
      </div>
      {faltantes.length > 0 && <p className="no-print" role="alert" style={{ color: "var(--danger)", fontWeight: 700 }}>
        Antes de imprimir, completa en Talento Humano: {faltantes.join(", ")}.
      </p>}
      {pago.Origen === "Historico Excel" && <p className="no-print tiny">Pago cargado al sistema. Referencia: {pago.Fuente}. Estado: {pago.Estado}. {pago.Observaciones}</p>}
      {!fechaIngreso && <p className="no-print" role="alert">Completa la fecha de ingreso del trabajador en Talento Humano antes de imprimir.</p>}
      <ReciboHoja pago={pago} fechaIngreso={fechaIngreso} />
    </div>
  );
}

/** Desglose semanal de anticipos para la columna de observaciones (código 205). */
function detalleSemanas(pago: Pago): string {
  const semanas = anticipoSemanas(pago);
  if (!semanas) return "";
  return semanas
    .map((monto, i) => (monto > 0 ? `S${i + 1}: ${fmtBs(monto)}` : ""))
    .filter(Boolean)
    .join(" · ");
}

function ReciboHoja({ pago, fechaIngreso }: { pago: Pago; fechaIngreso: string }) {
  const c = calcNomina(pago);
  const rango = rangoPeriodo(String(pago.Periodo));
  const desde = pago.InicioPeriodo ? fmtFechaRecibo(pago.InicioPeriodo) : rango[0];
  const hasta = pago.FinPeriodo ? fmtFechaRecibo(pago.FinPeriodo) : rango[1];
  const tasa = Number(pago.TasaBCV) || 0;
  let original: Record<string, any> | null = null;
  if (pago.Origen === "Historico Excel") {
    try { original = JSON.parse(String(pago.CalculoHistorico)); } catch { /* La referencia importada es opcional. */ }
  }
  const datos = pago;
  const distribucionV2 = Number(pago.DistribucionVersion) >= 2;
  const salarioIntegral = Number(pago.SalarioIntegralUSD) || 0;

  const filas = (lineas: { cod: string; nombre: string; base: string; usd: number; obs?: string }[]) =>
    lineas.map((l) => (
      <tr key={l.cod}>
        <td className="r-center">{l.cod}</td>
        <td>{l.nombre}</td>
        <td className="r-center">{l.base}</td>
        <td className="r-right">{l.usd ? fmtBs(l.usd * tasa) : "-"}</td>
        <td>{l.obs || ""}</td>
      </tr>
    ));

  // Cada bloque lleva su letra: el total a pagar se lee como A + B + C − D.
  const total = (letra: string, nombre: string, valorBs: number) => (
    <tr className="r-total">
      <td className="r-center"><b>{letra}</b></td><td colSpan={2}>{nombre}</td>
      <td className="r-right">{fmtBs(valorBs)}</td><td></td>
    </tr>
  );

  const deducciones = [
    { cod: "201", nombre: "Seguro Social Obligatorio (IVSS)", pct: pago.PctIVSS, bs: c.ivssBs, obs: "" },
    { cod: "202", nombre: "Régimen Prestacional Empleo (P. Forzoso)", pct: pago.PctParo, bs: c.paroBs, obs: "" },
    { cod: "203", nombre: "FAOV (Ahorro Vivienda)", pct: pago.PctFAOV, bs: c.faovBs, obs: "" },
    { cod: "204", nombre: "I.S.L.R. (Retención s/ Formulario ARI)", pct: pago.PctISLR, bs: c.islrBs, obs: "" },
    { cod: "205", nombre: "Anticipo / Préstamo", pct: 0, bs: c.anticiposBs, obs: detalleSemanas(pago) },
  ];

  return (
    <div className="recibo-sheet">
      {/* Encabezado */}
      <div className="rcb-head">
        <img src="/logo-santamaria.png" alt="" className="rcb-logo" />
        <div className="rcb-empresa">
          <b>CORPORACIÓN SANTAMARIA, C.A.</b>
          <span>RIF: J-31290505-0</span>
        </div>
      </div>

      <div className="rcb-titulo">
        <div><b>RECIBO DE PAGO MES</b></div>
        <div className="rcb-mes">{mesNombre(String(pago.Periodo)).toUpperCase()} {String(pago.Periodo).slice(0, 4)}</div>
        <div className="rcb-rango">
          <span>Período de pago</span>
          <b>{desde}</b>
          <span>al</span>
          <b>{hasta}</b>
        </div>
      </div>

      {/* Datos del trabajador */}
      <div className="rcb-seccion">DATOS DEL TRABAJADOR</div>
      <table className="rcb-datos">
        <tbody>
          <tr>
            <td>Apellido y Nombre:</td><td><b>{String(datos.Nombre || "").toUpperCase()}</b></td>
            <td>Cédula Identidad:</td><td><b>{fmtCedula(pago.Cedula)}</b></td>
          </tr>
          <tr>
            <td>Cargo:</td><td>{datos.Cargo}</td>
            <td>Fecha de Ingreso:</td><td>{fmtFechaRecibo(fechaIngreso)}</td>
          </tr>
          <tr>
            <td>Salario Mensual (Bs.):</td><td>{fmtBs(original?.salarioMensualBs ?? c.sueldo * tasa)}</td>
            <td>Lunes del Mes:</td><td>{c.lunes}</td>
          </tr>
          <tr>
            <td>Banco</td><td>{datos.Banco}</td>
            <td>Num. Cuenta:</td><td>{datos.Cuenta}</td>
          </tr>
        </tbody>
      </table>

      {/* Tabla principal */}
      <table className="rcb-tabla">
        <thead>
          <tr>
            <th>CODIGO</th><th>CONCEPTO (ASIGNACIONES)</th><th>BASE / UNIDAD</th><th>ASIGNACIÓN (Bs.)</th><th>OBSERVACIONES</th>
          </tr>
        </thead>
        <tbody>
          {/* La base/unidad es fija, como en el recibo de la empresa: los porcentajes quedan internos. */}
          {filas([
            { cod: "001", nombre: "Sueldo Básico", base: "Mensual", usd: c.sueldo, obs: `${c.dias} DIAS` },
            { cod: "002", nombre: "Prima por Disponibilidad", base: "Fijo Mensual", usd: c.disp },
            { cod: "003", nombre: "Prima por Responsabilidad", base: "Regular", usd: c.resp },
            { cod: "004", nombre: "Prima por Representación", base: "Fijo Mensual", usd: c.repr },
            { cod: "005", nombre: "Prima por Antigüedad Progresiva", base: "Regular", usd: c.antig },
          ])}
          {total("A", "TOTAL SALARIO NORMAL", c.totalA * tasa)}

          {filas(distribucionV2 ? [
            { cod: "101", nombre: "Bono por Orden y Limpieza", base: "Según Tabla", usd: salarioIntegral * (Number(pago.PctLimpieza) || 0) },
            { cod: "102", nombre: "Bono por Puntualidad", base: "Según Tabla", usd: salarioIntegral * (Number(pago.PctPuntual) || 0) },
            { cod: "103", nombre: "Bono por Movilidad (Transporte)", base: "Según Tabla", usd: salarioIntegral * (Number(pago.PctMovilidad) || 0) },
            { cod: "104", nombre: "Bono por Coordinación", base: "Según Tabla", usd: salarioIntegral * (Number(pago.PctCoordin) || 0) },
            ...(Number(pago.DistribucionVersion)>=3 ? [{cod:"105",nombre:"Bono por Productividad",base:"Según Tabla",usd:salarioIntegral*(Number(pago.PctProductiv)||0)}] : []),
          ] : [
            { cod: "101", nombre: "Bono por Orden y Limpieza", base: "Según Tabla", usd: Number(pago.BonoLimpieza) || 0 },
            { cod: "102", nombre: "Bono por Puntualidad", base: "Según Tabla", usd: Number(pago.BonoPuntual) || 0 },
            { cod: "103", nombre: "Bono por Movilidad (Transporte)", base: "Según Tabla", usd: Number(pago.BonoMovilidad) || 0 },
            { cod: "104", nombre: "Bono por Coordinación", base: "Según Tabla", usd: Number(pago.BonoCoordin) || 0 },
            { cod: "105", nombre: "Bono por Productividad", base: "Según Tabla", usd: Number(pago.BonoProductiv) || 0 },
          ])}
          {total("B", "TOTAL BONIFICACIONES", c.totalB * tasa)}

          {filas([
            { cod: "111", nombre: "Cestaticket Socialista (Ley)", base: "No Salarial", usd: c.cesta },
            { cod: "112", nombre: "Bonificación Especial Asistencial", base: "Clausula 105 LOTTT", usd: c.asistencial },
          ])}
          {filas([{cod:"113",nombre:"Comisiones",base:"Monto del pago",usd:Number(pago.ComisionesUSD)||0},{cod:"114",nombre:"Bono vacacional",base:"Monto del pago",usd:Number(pago.BonoVacacionalUSD)||0},{cod:"115",nombre:"Bonificación especial extraordinaria",base:"Monto del pago",usd:Number(pago.ExtraordinariaUSD)||0}])}
          {total("C", "TOTAL ASIGNACIONES NO SALARIALES", c.totalC * tasa)}

          {deducciones.map((d) => (
            <tr key={d.cod}>
              <td className="r-center">{d.cod}</td>
              <td>{d.nombre}</td>
              <td className="r-center">{fmtPct(d.pct)}</td>
              <td className="r-right">{fmtBs(d.bs)}</td>
              <td className="r-obs">{d.obs}</td>
            </tr>
          ))}
          {total("D", "TOTAL DEDUCCIONES", c.totalDeduccBs)}
        </tbody>
        <tfoot>
          <tr className="r-resumen">
            <td colSpan={2}>RESUMEN DE PAGO</td>
            <td>TOTAL A PAGAR (A + B + C − D)</td>
            <td className="r-right"><b>{fmtBs(c.netoBs)}</b></td>
            <td></td>
          </tr>
        </tfoot>
      </table>

      {/* Declaración */}
      <div className="rcb-seccion">DECLARACIÓN DEL TRABAJADOR:</div>
      <p className="rcb-declaracion">
        Recibí de CORPORACIÓN SANTAMARIA, C.A. la cantidad arriba indicada por concepto de remuneración de mis
        servicios por el período señalado. Declaro que se me han explicado los conceptos y estoy de acuerdo con los
        mismos. El monto pagado bajo el concepto de Cestaticket y Bonificación Especial tiene carácter NO remunerativo
        según el Art. 105 de la LOTTT.
      </p>

      <div className="rcb-firma">
        <span>Firma del Trabajador:&nbsp;____________________</span>
        <span>Huella:</span>
      </div>

      <div className="rcb-admin">
        <span>ADMINISTRACION</span>
        <span>FECHA:</span>
      </div>

      <p className="rcb-pie">Tasa BCV aplicada: {fmtBs(tasa)} Bs/USD (congelada al cierre de {mesNombre(String(pago.Periodo))})</p>
    </div>
  );
}
