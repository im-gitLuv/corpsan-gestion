"use client";

/**
 * Almacén de Gestión Administrativa: hook de datos por colección,
 * modo demo con localStorage y utilidades de exportación.
 * Con backend: usa las acciones adm_* de Apps Script (con token de sesión).
 */
import { useRef, useCallback, useEffect, useMemo, useState } from "react";
import { apiPost, getUrl } from "./api";
import { useAuth } from "./auth";
import {
  ADM_COLECCIONES, ADM_ETIQUETAS, admCalcularFila, admCalcularResumen, admPreparar, admPrepararImportacion, admSiguiente,
  type AdmResumen, type AdmRow,
} from "./adm";
import { bankName } from "./business";
import type { CuentaFin } from "./finanzas";

/** Espera mínima entre recargas automáticas al volver a la pestaña (ms). */
const INTERVALO_RECARGA_MS = 60000;

const LS_ADM = (coleccion: string) => `cs_demo_adm_${coleccion}`;

export type AdmConn = "demo" | "ok" | "cargando";

export interface AdmResultadoImportacion {
  ok: boolean;
  creadas: number;
  omitidas: number;
  /** Registros que ya estaban y recibieron los campos que les faltaban. */
  completadas: number;
  msg?: string;
}

export interface AdmApi {
  datos: Record<string, AdmRow[]>;
  siguiente: Record<string, string>;
  conn: AdmConn;
  error: string;
  listo: boolean;
  recargar: () => Promise<void>;
  guardar: (coleccion: string, fila: AdmRow) => Promise<AdmRow>;
  eliminar: (coleccion: string, id: string) => Promise<void>;
  /** Guarda un lote en una sola escritura; lo ya registrado se omite y con errores no se guarda nada. */
  importar: (coleccion: string, filas: AdmRow[], fuente: string) => Promise<AdmResultadoImportacion>;
}

function leerDemo(coleccion: string): AdmRow[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LS_ADM(coleccion));
    if (raw) return JSON.parse(raw);
  } catch { /* sin datos locales */ }
  return [];
}

function guardarDemo(coleccion: string, filas: AdmRow[]) {
  localStorage.setItem(LS_ADM(coleccion), JSON.stringify(filas));
}

/** Hook de datos para las colecciones indicadas (una sola llamada adm_list). */
export function useAdm(colecciones: string[]): AdmApi {
  const { user } = useAuth();
  const [datos, setDatos] = useState<Record<string, AdmRow[]>>({});
  const [siguiente, setSiguiente] = useState<Record<string, string>>({});
  const [conn, setConn] = useState<AdmConn>("cargando");
  const [error, setError] = useState("");
  const [listo, setListo] = useState(false);
  const clave = colecciones.join(",");
  const ultimaCarga = useRef(0);

  const recargar = useCallback(async () => {
    setConn("cargando"); setError("");
    ultimaCarga.current = Date.now();
    const pedidas = clave.split(",").filter(Boolean);
    const hoy = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Caracas" });
    const locales = () => {
      const nuevas: Record<string, AdmRow[]> = {};
      const sigs: Record<string, string> = {};
      pedidas.forEach((c) => {
        nuevas[c] = leerDemo(c);
        const sig = admSiguiente(c, nuevas[c], hoy);
        if (sig) sigs[c] = sig;
      });
      setDatos(nuevas); setSiguiente(sigs); setConn("demo");
    };
    if (!getUrl()) { locales(); setListo(true); return; }
    try {
      if (!user?.token) throw new Error("Inicia sesión de nuevo para consultar los registros.");
      const r = await apiPost({ action: "adm_list", coleccion: clave, token: user.token });
      if (!r.ok) throw new Error(r.msg || "No se pudieron cargar los registros.");
      setDatos(r.datos || {});
      setSiguiente(r.siguiente || {});
      setConn("ok");
      setError("");
    } catch (e) {
      setError((e as Error).message);
      locales(); // no bloquear la interfaz, como el resto del sistema
    } finally {
      setListo(true);
    }
  }, [clave, user?.token]);

  useEffect(() => { void recargar(); }, [recargar]);
  // Al volver a la pestaña se recarga solo si la última carga tiene más de un minuto:
  // cada recarga son llamadas a Apps Script (2-10 s) y sin límite el sistema parece congelarse.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible" && Date.now() - ultimaCarga.current > INTERVALO_RECARGA_MS) void recargar();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [recargar]);

  const guardar = useCallback(async (coleccion: string, fila: AdmRow): Promise<AdmRow> => {
    const actuales = datos[coleccion] || leerDemo(coleccion);
    if (getUrl()) {
      const r = await apiPost({ action: "adm_save", coleccion, data: fila, token: user?.token });
      if (!r.ok) throw new Error(r.msg || "No se pudo guardar");
      await recargar();
      return { ...fila, ID: r.id };
    }
    const hoy = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Caracas" });
    const preparada = admPreparar(coleccion, fila, actuales, hoy);
    if (preparada.error) throw new Error(preparada.error);
    const idx = preparada.fila.ID ? actuales.findIndex((f) => String(f.ID) === String(preparada.fila.ID)) : -1;
    const nuevas = idx >= 0 ? actuales.map((f, i) => (i === idx ? preparada.fila : f)) : [...actuales, preparada.fila];
    guardarDemo(coleccion, nuevas);
    setDatos((prev) => ({ ...prev, [coleccion]: nuevas }));
    const sig = admSiguiente(coleccion, nuevas, hoy);
    setSiguiente((prev) => ({ ...prev, [coleccion]: sig || "" }));
    return preparada.fila;
  }, [datos, recargar, user?.token]);

  const eliminar = useCallback(async (coleccion: string, id: string) => {
    if (getUrl()) {
      const r = await apiPost({ action: "adm_del", coleccion, id, token: user?.token });
      if (!r.ok) throw new Error(r.msg || "No se pudo eliminar");
      await recargar();
      return;
    }
    const nuevas = (datos[coleccion] || leerDemo(coleccion)).filter((f) => String(f.ID) !== String(id));
    guardarDemo(coleccion, nuevas);
    setDatos((prev) => ({ ...prev, [coleccion]: nuevas }));
  }, [datos, recargar, user?.token]);

  const importar = useCallback(async (coleccion: string, filas: AdmRow[], fuente: string): Promise<AdmResultadoImportacion> => {
    if (getUrl()) {
      if (!user?.token) throw new Error("Inicia sesión de nuevo para importar.");
      const r = await apiPost({ action: "adm_import", coleccion, filas, fuente, token: user.token });
      if (!r.ok) {
        throw new Error(r.msg === "Acción no válida"
          ? "El backend todavía no reconoce la importación en lote. Publica la nueva versión de apps-script/Code.gs en Apps Script y vuelve a intentarlo."
          : r.msg || "No se pudo importar");
      }
      if (r.creadas || r.completadas) await recargar();
      return { ok: true, creadas: Number(r.creadas) || 0, omitidas: Number(r.omitidas) || 0, completadas: Number(r.completadas) || 0, msg: r.msg };
    }
    const actuales = datos[coleccion] || leerDemo(coleccion);
    const hoy = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Caracas" });
    const res = admPrepararImportacion(coleccion, filas, actuales, hoy);
    if (res.errores.length) throw new Error(`No se guardó nada. Línea ${res.errores[0].linea}: ${res.errores[0].msg}`);
    // Como en la hoja, cada fila trae todas las columnas (vacías si no vienen en el archivo).
    const columnas = (ADM_COLECCIONES[coleccion]?.campos || []).map((c) => c.key);
    const conColumnas = (f: AdmRow): AdmRow => Object.fromEntries(columnas.map((k) => [k, f[k] ?? ""]));
    const completas = new Map(res.completadas.map((f) => [String(f.ID), conColumnas(f)]));
    if (res.filas.length || completas.size) {
      const nuevas = actuales.map((f) => completas.get(String(f.ID)) || f).concat(res.filas.map(conColumnas));
      guardarDemo(coleccion, nuevas);
      setDatos((prev) => ({ ...prev, [coleccion]: nuevas }));
    }
    return { ok: true, creadas: res.filas.length, omitidas: res.duplicadas.length, completadas: completas.size };
  }, [datos, recargar, user?.token]);

  return { datos, siguiente, conn, error, listo, recargar, guardar, eliminar, importar };
}

/** Resumen administrativo para el panel: mismo cálculo en demo y conectado. */
export function useAdmResumen(api: AdmApi): AdmResumen | null {
  const hoy = useMemo(() => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Caracas" }), []);
  return useMemo(() => {
    if (!api.listo) return null;
    return admCalcularResumen(api.datos, hoy);
  }, [api.datos, api.listo, hoy]);
}

/** Cuentas reales de CorpSan para sugerencias de banco (FIN_CUENTAS). */
export function useBancos(): { opciones: string[]; cargando: boolean } {
  const { user } = useAuth();
  const [opciones, setOpciones] = useState<string[]>([]);
  const [cargando, setCargando] = useState(true);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      let nombres: string[] = [];
      if (!getUrl()) {
        // Demo: usa las cuentas guardadas localmente si existen.
        const raw = localStorage.getItem("cs_demo_finanzas");
        const data = raw ? JSON.parse(raw) : null;
        nombres = [...new Set<string>((data?.cuentas || []).map((c: CuentaFin) => bankName(c)).filter((n: string) => n && n !== "Banco pendiente"))];
      } else if (user?.token) {
        // Ligero: solo nombres de bancos (fin_bancos). Si el Web App publicado
        // todavía no tiene la acción, cae a fin_list y memoriza el resultado.
        const r = await apiPost({ action: "fin_bancos", token: user.token });
        if (r.ok && Array.isArray(r.bancos)) {
          nombres = r.bancos;
        } else {
          const full = await apiPost({ action: "fin_list", token: user.token });
          if (full.ok) {
            nombres = [...new Set<string>((full.cuentas || []).map((c: CuentaFin) => bankName(c)).filter((n: string) => n && n !== "Banco pendiente"))];
          }
        }
      }
      setOpciones(nombres);
    } catch { setOpciones([]); }
    finally { setCargando(false); }
  }, [user?.token]);

  useEffect(() => { void cargar(); }, [cargar]);
  return { opciones, cargando };
}

/** Descarga CSV de libros y registros (misma convención de escape que Finanzas). */
export function admCsv(nombre: string, filas: AdmRow[], columnas: Array<{ key: string; label: string }>) {
  const celda = (v: unknown) => {
    const s = String(v ?? "");
    return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : /^[=+\-@]/.test(s) ? `'${s}` : s;
  };
  const lineas = [
    columnas.map((c) => celda(c.label)).join(";"),
    ...filas.map((f) => columnas.map((c) => celda(f[c.key])).join(";")),
  ];
  const blob = new Blob(["\uFEFF" + lineas.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = nombre; a.click();
  URL.revokeObjectURL(url);
}

/** Etiqueta legible (I → Interna, OP → Operaciones…). */
export function admEtiqueta(key: string, valor: unknown): string {
  const v = String(valor ?? "");
  return key === "Direccion" || key === "Departamento" ? (ADM_ETIQUETAS[v] || v) : v;
}

export type { AdmRow, AdmResumen };
export { ADM_COLECCIONES, admCalcularFila, admCalcularResumen };
