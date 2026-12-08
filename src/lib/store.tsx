"use client";

/**
 * Store de datos del dashboard: carga las hojas de Talento Humano
 * (activos / inactivos) desde Apps Script o desde el modo demo local,
 * y expone las operaciones CRUD comunes.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { apiPost, getUrl } from "./api";
import { DEMO_ACTIVOS, DEMO_INACTIVOS } from "./demo";
import type { Empleado, HojaTH } from "./types";
import { useAuth } from './auth';

type ConnState = "demo" | "ok" | "cargando";

interface DataCtx {
  activos: Empleado[];
  inactivos: Empleado[];
  conn: ConnState;
  error: string;
  recargar: () => Promise<void>;
  crear: (hoja: HojaTH, data: Empleado) => Promise<void>;
  actualizar: (hoja: HojaTH, emp: Empleado, data: Empleado) => Promise<void>;
  eliminar: (hoja: HojaTH, emp: Empleado) => Promise<void>;
  cambiarEstado: (hoja: HojaTH, emp: Empleado) => Promise<void>;
  resetDemo: () => void;
}

const Ctx = createContext<DataCtx | null>(null);

const cargoLaboralUnico = (p: Empleado): Empleado => ({ ...p, cargoLaboral: p.cargoLaboral || p.cargo || "" });

const LS_DEMO = (h: HojaTH) => `cs_demo_${h}`;

/** Espera mínima entre recargas automáticas al volver a la pestaña (ms). */
const INTERVALO_RECARGA_MS = 60000;

function leerDemo(h: HojaTH): Empleado[] {
  try {
    const raw = localStorage.getItem(LS_DEMO(h));
    if (raw) return JSON.parse(raw).map(cargoLaboralUnico);
  } catch { /* usar semilla */ }
  return (h === "activos" ? [...DEMO_ACTIVOS] : [...DEMO_INACTIVOS]).map(cargoLaboralUnico);
}

function guardarDemo(h: HojaTH, rows: Empleado[]) {
  localStorage.setItem(LS_DEMO(h), JSON.stringify(rows));
}

export function DataProvider({ children }: { children: ReactNode }) {
  const {user}=useAuth();
  const [activos, setActivos] = useState<Empleado[]>([]);
  const [inactivos, setInactivos] = useState<Empleado[]>([]);
  const [conn, setConn] = useState<ConnState>("cargando");
  const [error, setError] = useState("");
  const ultimaCarga = useRef(0);

  const recargar = useCallback(async () => {
    ultimaCarga.current = Date.now();
    if (!getUrl()) {
      setActivos(leerDemo("activos"));
      setInactivos(leerDemo("inactivos"));
      setConn("demo");
      setError("");
      return;
    }
    setConn("cargando");
    try {
      const [a, i] = await Promise.all([
        apiPost({ action: "list", hoja: "activos", token: user?.token }),
        apiPost({ action: "list", hoja: "inactivos", token: user?.token }),
      ]);
      if (!a.ok) throw new Error(a.msg || "respuesta inválida del backend");
      setActivos((a.data || []).map(cargoLaboralUnico));
      setInactivos((i.ok ? i.data || [] : []).map(cargoLaboralUnico));
      setConn("ok");
      setError("");
    } catch (e: any) {
      // ante fallo, caer a demo para no bloquear la interfaz
      setActivos(leerDemo("activos"));
      setInactivos(leerDemo("inactivos"));
      setConn("demo");
      setError(e.message || "Error de conexión con Google Sheets");
    }
  }, [user?.token]);

  useEffect(() => { recargar(); }, [recargar]);

  // recargar al volver a la pestaña (por si editaron el sheet directamente),
  // pero solo si la última carga tiene más de un minuto: recargar cuesta una
  // llamada a Apps Script por cada hoja y sin límite el sistema parece congelarse.
  useEffect(() => {
    const onVis = () => { if (document.visibilityState === "visible" && getUrl() && Date.now() - ultimaCarga.current > INTERVALO_RECARGA_MS) recargar(); };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [recargar]);

  const crear = useCallback(async (hoja: HojaTH, data: Empleado) => {
    if (getUrl()) {
      const r = await apiPost({ action: "create", hoja, data, token:user?.token });
      if (!r.ok) throw new Error(r.msg || "Error al crear");
    } else {
      const rows = leerDemo(hoja);
      const maxN = rows.reduce((m, r) => Math.max(m, Number(r.n) || 0), 0);
      rows.push({
        ...data,
        estado: data.estado || (hoja === "activos" ? "ACTIVO" : "INACTIVO"),
        n: maxN + 1,
        _fila: 9 + rows.length,
      });
      guardarDemo(hoja, rows);
    }
    await recargar();
  }, [recargar,user?.token]);

  const actualizar = useCallback(async (hoja: HojaTH, emp: Empleado, data: Empleado) => {
    if (getUrl()) {
      const r = await apiPost({
        action: "update", hoja:emp._hoja||hoja, token:user?.token,
        fila: emp._fila,
        check: String(emp.cedula ?? ""),
        data,
      });
      if (!r.ok) throw new Error(r.msg || "Error al actualizar");
    } else {
      const rows = leerDemo(hoja);
      const idx = rows.findIndex((r) => r._fila === emp._fila);
      if (idx >= 0) rows[idx] = { ...rows[idx], ...data };
      guardarDemo(hoja, rows);
    }
    await recargar();
  }, [recargar,user?.token]);

  const cambiarEstado = useCallback(async (hoja:HojaTH,emp:Empleado) => {
    const anterior=String(emp.estado|| (hoja==='inactivos'?'INACTIVO':'ACTIVO')).toUpperCase(),estado=anterior==='INACTIVO'?'ACTIVO':'INACTIVO';
    if(getUrl()) {
      const r=await apiPost({action:'th_estado',token:user?.token,hoja:emp._hoja||hoja,check:String(emp.cedula),anterior,estado});
      if(!r.ok)throw new Error(r.msg||'No se pudo cambiar el estado');
    } else {
      const next=estado==='ACTIVO'?'activos':'inactivos';
      const source=leerDemo(hoja).filter(r=>String(r.cedula)!==String(emp.cedula)),target=leerDemo(next).filter(r=>String(r.cedula)!==String(emp.cedula));
      target.push({...emp,estado});guardarDemo(hoja,source);guardarDemo(next,target);
      const history=JSON.parse(localStorage.getItem('cs_demo_th_audit')||'[]');history.push({fecha:new Date().toISOString(),usuario:user?.usuario||'Demo',cedula:emp.cedula,anterior,nuevo:estado,origen:'webapp'});localStorage.setItem('cs_demo_th_audit',JSON.stringify(history));
    }
    const changed={...emp,estado};
    setActivos(prev=>estado==='ACTIVO'?[...prev.filter(r=>String(r.cedula)!==String(emp.cedula)),changed]:prev.filter(r=>String(r.cedula)!==String(emp.cedula)));
    setInactivos(prev=>estado==='INACTIVO'?[...prev.filter(r=>String(r.cedula)!==String(emp.cedula)),changed]:prev.filter(r=>String(r.cedula)!==String(emp.cedula)));
  },[user?.token,user?.usuario]);

  const eliminar = useCallback(async (hoja: HojaTH, emp: Empleado) => {
    if (getUrl()) {
      const r = await apiPost({
        action: "del", hoja, token:user?.token,
        fila: emp._fila,
        check: String(emp.cedula ?? ""),
      });
      if (!r.ok) throw new Error(r.msg || "Error al eliminar");
    } else {
      const rows = leerDemo(hoja).filter((r) => r._fila !== emp._fila);
      guardarDemo(hoja, rows);
    }
    await recargar();
  }, [recargar,user?.token]);

  const resetDemo = useCallback(() => {
    (["activos", "inactivos"] as HojaTH[]).forEach((h) => localStorage.removeItem(LS_DEMO(h)));
    setActivos([...DEMO_ACTIVOS]);
    setInactivos([...DEMO_INACTIVOS]);
  }, []);

  return (
    <Ctx.Provider value={{ activos, inactivos, conn, error, recargar, crear, actualizar, eliminar, cambiarEstado, resetDemo }}>
      {children}
    </Ctx.Provider>
  );
}

export function useData(): DataCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useData fuera de DataProvider");
  return c;
}
