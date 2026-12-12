"use client";
import { CurrencyValue } from "@/components/CurrencyTools";

/**
 * Módulo genérico de Gestión Administrativa: tabla + búsqueda + modal de
 * edición a partir del esquema de la colección (src/lib/adm.ts).
 * Lo reutilizan compras, recibos, cotizaciones, órdenes, facturas,
 * proveedores, declaraciones, pólizas, solvencias, comunicaciones y
 * requisiciones.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Ic, Icons } from "@/components/icons";
import Paginacion, { usePaginacion } from "@/components/Paginacion";
import { useToast } from "@/components/Toaster";
import { ADM_COLECCIONES, ADM_LIBRO_COLUMNAS, admEsLibro, admCalcularFila, admDinero, admImporte, admMoneda, admR4, admSiguienteEn, type AdmCampo, type AdmRow } from "@/lib/adm";
import { admEtiqueta, type AdmApi } from "@/lib/adm-store";
import NumberInput from "@/components/NumberInput";

export interface AdmColumnaExtra {
  key: string;
  label: string;
  render: (fila: AdmRow) => ReactNode;
}

interface Props {
  api: AdmApi;
  coleccion: string;
  titulo: string;
  descripcion?: string;
  textoNuevo?: string;
  busqueda?: string;
  bancos?: string[];
  /** Filas del directorio de contactos (PROVEEDORES): autocompleta Cliente y su persona de contacto. */
  directorio?: AdmRow[];
  /** Cotizaciones disponibles para vincular una orden y heredar sus datos. */
  vinculos?: AdmRow[];
  columnasExtra?: AdmColumnaExtra[];
  celda?: (key: string, fila: AdmRow) => ReactNode | undefined;
  accionesExtra?: (fila: AdmRow) => ReactNode;
  panelSuperior?: ReactNode;
  /** Botones adicionales junto a «+ Nuevo» (p. ej. cargar personal, importar CSV). */
  accionesEncabezado?: ReactNode;
  /** Señal externa para abrir el formulario nuevo (contador que cambia). */
  senalAbrir?: number;
  /** Valores iniciales para el próximo registro nuevo (p. ej. datos del personal de TH). */
  prefill?: AdmRow | null;
  /** Filtro aplicado antes de la búsqueda (año, estatus… lo define la página). */
  filtro?: (fila: AdmRow) => boolean;
  /** Identifica al filtro vigente: al cambiar, la tabla vuelve a su primera página. */
  claveFiltro?: string;
  /** Orden propio de la colección; por defecto, el campo `orden` del esquema, descendente. */
  ordenar?: (a: AdmRow, b: AdmRow) => number;
  /** Clase adicional de cada fila (p. ej. atenuar las anuladas). */
  filaClase?: (fila: AdmRow) => string;
  /** Botón «Ver» con todos los campos del registro. */
  ficha?: boolean;
  /** Equivalencia en bolívares bajo cada importe de la tabla; en registros largos va solo en el tooltip. */
  equivalencias?: boolean;
  columnas?: AdmCampo[];
  cabeceraTabla?: ReactNode;
  accionesTabla?: (filas: AdmRow[]) => ReactNode;
  pieTabla?: (filas: AdmRow[]) => ReactNode;
}

export default function AdmModule({
  api, coleccion, titulo, descripcion, textoNuevo, busqueda, bancos, directorio, vinculos,
  columnasExtra = [], celda, accionesExtra, panelSuperior, accionesEncabezado, senalAbrir, prefill,
  filtro, claveFiltro, ordenar, filaClase, ficha, equivalencias = true, columnas, cabeceraTabla, accionesTabla, pieTabla,
}: Props) {
  const def = ADM_COLECCIONES[coleccion];
  const { toast } = useToast();
  const [q, setQ] = useState("");
  const [modal, setModal] = useState<{ abierto: boolean; fila: AdmRow | null }>({ abierto: false, fila: null });
  const [ver, setVer] = useState<AdmRow | null>(null);
  const [guardando, setGuardando] = useState(false);

  // Un módulo externo (p. ej. «Cargar personal» de Talento Humano) puede pedir abrir el formulario.
  useEffect(() => {
    if (senalAbrir) setModal({ abierto: true, fila: null });
  }, [senalAbrir]);

  const filas = useMemo(() => {
    const base = (api.datos[coleccion] || []).map((f) => admCalcularFila(coleccion, f));
    if (ordenar) base.sort(ordenar);
    else {
      const orden = def.orden || "Fecha";
      base.sort((a, b) => String(b[orden] ?? b.ID ?? "").localeCompare(String(a[orden] ?? a.ID ?? "")));
    }
    return base;
  }, [api.datos, coleccion, def, ordenar]);

  const filtradas = useMemo(() => {
    const s = q.trim().toLowerCase();
    // La búsqueda no considera la fila de la hoja ni la fecha de actualización.
    return filas.filter((f) => (!filtro || filtro(f)) && (!s || Object.entries(f).some(([k, v]) =>
      !k.startsWith("_") && k !== "Actualizado" && String(v ?? "").toLowerCase().includes(s))));
  }, [filas, q, filtro]);
  const pager = usePaginacion(filtradas, `${claveFiltro || ""}|${q.trim().toLowerCase()}`);

  const visibles = columnas || def.campos.filter((c) => c.tabla && !c.oculto);
  const totalCeldas = visibles.length + columnasExtra.length + 1;

  async function enviar(data: AdmRow, existente: AdmRow | null) {
    setGuardando(true);
    try {
      await api.guardar(coleccion, data);
      toast(existente ? "Registro actualizado" : "Registro creado");
      setModal({ abierto: false, fila: null });
    } catch (e) {
      throw e;
    } finally {
      setGuardando(false);
    }
  }

  function pedirEliminar(f: AdmRow) {
    const etiqueta = visibles[0]?.key || "ID";
    const nombre = String(f[etiqueta] ?? f.ID ?? "");
    if (!window.confirm(`¿Eliminar el registro «${nombre}»?\n\nLa fila se borra de la hoja ${def.hoja} y no se puede deshacer.`)) return;
    api.eliminar(coleccion, String(f.ID))
      .then(() => toast("Registro eliminado"))
      .catch((e) => toast((e as Error).message || "Error al eliminar", true));
  }

  return (
    <section className="adm-modulo" aria-busy={!api.listo}>
      <div className="adm-encabezado">
        <div>
          <h4>{titulo}</h4>
          {descripcion && <p>{descripcion}</p>}
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
          {accionesEncabezado}
          <button className="btn sm" onClick={() => setModal({ abierto: true, fila: null })} disabled={!api.listo}>
            {textoNuevo || "+ Nuevo registro"}
          </button>
        </div>
      </div>

      {panelSuperior}

      <div className="toolbar">
        <div className="search">
          <Ic d={Icons.search} />
          <input placeholder={busqueda || "Buscar…"} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <span className="adm-contador" aria-live="polite">{filtradas.length} de {filas.length}</span>
        {accionesTabla?.(filtradas)}
      </div>

      <div className="tbl-wrap">
        <table className="tbl">
          <thead>
            {cabeceraTabla || <tr>
              {visibles.map((c) => <th key={c.key} className={c.secundaria ? "col-sec" : undefined}>{c.label}</th>)}
              {columnasExtra.map((c) => <th key={c.key}>{c.label}</th>)}
              <th className="col-acc"></th>
            </tr>}
          </thead>
          <tbody>
            {!api.listo && <tr><td colSpan={totalCeldas} className="empty">Cargando…</td></tr>}
            {api.listo && filtradas.length === 0 && (
              <tr><td colSpan={totalCeldas} className="empty">Sin registros para mostrar</td></tr>
            )}
            {api.listo && pager.visibles.map((f) => (
              <tr key={String(f.ID ?? f._fila ?? Math.random())} className={filaClase?.(f)}>
                {visibles.map((c) => <td key={c.key} className={c.secundaria ? "col-sec" : undefined}>{(celda ? celda(c.key, f) : undefined) ?? admCelda(c, f, !equivalencias)}</td>)}
                {columnasExtra.map((c) => <td key={c.key}>{c.render(f)}</td>)}
                <td className="col-acc">
                  <div className="acc">
                    {accionesExtra && accionesExtra(f)}
                    {ficha && <button className="mini" title="Ver todos los datos" onClick={() => setVer(f)}><Ic d={Icons.eye} /></button>}
                    <button className="mini" title="Editar" onClick={() => setModal({ abierto: true, fila: f })}><Ic d={Icons.edit} /></button>
                    <button className="mini danger" title="Eliminar" onClick={() => pedirEliminar(f)}><Ic d={Icons.trash} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
          {pieTabla && <tfoot>{pieTabla(filtradas)}</tfoot>}
        </table>
      </div>
      <Paginacion pagina={pager.pagina} paginas={pager.paginas} total={filtradas.length} onIr={pager.ir} />

      <AdmForm
        abierto={modal.abierto}
        coleccion={coleccion}
        fila={modal.fila}
        prefill={modal.fila ? null : prefill}
        filas={api.datos[coleccion] || []}
        bancos={bancos}
        directorio={directorio}
        vinculos={vinculos}
        guardando={guardando}
        onCerrar={() => setModal({ abierto: false, fila: null })}
        onEnviar={(data) => enviar(data, modal.fila)}
      />
      {ver && (
        <AdmFicha
          coleccion={coleccion}
          fila={ver}
          onCerrar={() => setVer(null)}
          onEditar={() => { setModal({ abierto: true, fila: ver }); setVer(null); }}
        />
      )}
    </section>
  );
}

const ES_DINERO = ["Monto", "Total", "Base", "Prima", "Saldo", "Neto", "Retencion", "PorCobrar", "MontoCobrado", "Anticipos", "Cobrado", "MontoAsegurado", "MontoDeclarado"];
const esFecha = (v: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? ""));
const fechaLarga = (v: unknown) => new Date(`${String(v)}T12:00:00Z`).toLocaleDateString("es-VE", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const esDinero = (c: AdmCampo) => ES_DINERO.includes(c.key) || c.key === "IVA";
/** Dos decimales, salvo el IVA y los importes que se guardan con cuatro. */
const textoDinero = (c: AdmCampo, n: number) => (c.decimales || c.key === "IVA" ? admImporte(n) : admDinero(n));
/** Moneda del importe para su equivalencia: una factura sin moneda indicada está en dólares. */
const monedaImporte = (c: AdmCampo, f: AdmRow): "USD" | "VES" => (admMoneda(f, c.decimales ? "FACTURAS" : undefined) === "USD" ? "USD" : "VES");

/** Contenido de una celda según el tipo del campo; la página puede sustituirlo con `celda`.
 *  `compacto` deja la equivalencia en bolívares como tooltip, sin una segunda línea por celda. */
export function admCelda(c: AdmCampo, f: AdmRow, compacto = false): ReactNode {
  const v = f[c.key];
  if (c.key === "PctRetencion") {
    const n = Number(v);
    return n ? `${(n * 100).toLocaleString("es-VE", { maximumFractionDigits: 2 })}%` : "—";
  }
  if (c.key === "Direccion" || c.key === "Departamento") return admEtiqueta(c.key, v) || "—";
  if (c.tipo === "numero") {
    const n = Number(v);
    if (!Number.isFinite(n) || n === 0) return "—";
    return esDinero(c) ? <CurrencyValue amount={n} currency={monedaImporte(c, f)} compact={compacto}>{textoDinero(c, n)}</CurrencyValue> : String(n);
  }
  const s = String(v ?? "");
  return s || "—";
}

/** Campos consecutivos agrupados por su sección: `[título, campos]`. */
function agrupar(campos: AdmCampo[]): Array<[string, AdmCampo[]]> {
  const grupos: Array<[string, AdmCampo[]]> = [];
  campos.forEach((c) => {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo[0] === (c.seccion || "")) ultimo[1].push(c);
    else grupos.push([c.seccion || "", [c]]);
  });
  return grupos;
}

// ─────────────────────────────────────────────
// Ficha de solo lectura: todos los campos del registro, agrupados como el formulario.
// ─────────────────────────────────────────────
function AdmFicha({ coleccion, fila, onCerrar, onEditar }: {
  coleccion: string; fila: AdmRow; onCerrar: () => void; onEditar: () => void;
}) {
  const def = ADM_COLECCIONES[coleccion];
  // El título de la ficha es el primer campo visible que no sea una fecha.
  const titulo = def.campos.find((c) => !c.oculto && !c.autogenerado && c.tabla && c.tipo !== "fecha")?.key
    || def.campos.find((c) => !c.oculto && c.tabla)?.key || "ID";
  const valor = (c: AdmCampo) => {
    const v = fila[c.key];
    if (esFecha(v)) return fechaLarga(v);
    if (c.tipo === "numero") {
      const n = Number(v);
      if (!Number.isFinite(n) || n === 0) return "—";
      return esDinero(c) ? `${monedaImporte(c, fila) === "USD" ? "USD" : "Bs"} ${textoDinero(c, n)}` : String(n);
    }
    return String(v ?? "") || "—";
  };
  return (
    <div className="overlay open" onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className="modal wide" role="dialog" aria-label={`Ficha de ${def.nombre}`}>
        <button type="button" className="modal-close" aria-label="Cerrar" onClick={onCerrar}>×</button>
        <h3>{def.nombre} · <b>{String(fila[titulo] ?? fila.ID ?? "")}</b></h3>
        {agrupar(def.campos.filter((c) => !c.oculto)).map(([nombre, campos]) => (
          <div className="form-section adm-ficha" key={nombre || "general"}>
            {nombre && <h4>{nombre}</h4>}
            <dl className="grid2">
              {campos.filter((c) => c.key !== titulo).map((c) => (
                <div key={c.key} className={c.full || c.tipo === "textarea" ? "full" : undefined}>
                  <dt>{c.label}</dt>
                  <dd>{valor(c)}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
        <div className="modal-actions">
          <button type="button" className="btn sm ghost" onClick={onCerrar}>Cerrar</button>
          <button type="button" className="btn sm" onClick={onEditar}>Editar</button>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────
// El cliente coincide con un contacto del directorio por nombre (insensible a mayúsculas
// y a «C.A.», «C.A», «CA»…) o por RIF exacto.
function coincidenciaContacto(nombre: string, p: AdmRow): boolean {
  const limpiar = (s: string) => s.trim().toUpperCase().replace(/(C\.?A\.?|S\.?R\.?L\.?)/g, "").replace(/\s+/g, " ").trim();
  const n = limpiar(nombre);
  return Boolean(n) && (limpiar(String(p.Nombre ?? "")) === n || (n.startsWith("J-") && String(p.RIF ?? "") === nombre.trim().toUpperCase()));
}

// Formulario modal dirigido por el mismo esquema
// ─────────────────────────────────────────────
function AdmForm({
  abierto, coleccion, fila, prefill, filas, bancos, directorio, vinculos, guardando, onCerrar, onEnviar,
}: {
  abierto: boolean;
  coleccion: string;
  fila: AdmRow | null;
  prefill?: AdmRow | null;
  filas: AdmRow[];
  bancos?: string[];
  directorio?: AdmRow[];
  vinculos?: AdmRow[];
  guardando: boolean;
  onCerrar: () => void;
  onEnviar: (data: AdmRow) => Promise<void>;
}) {
  const def = ADM_COLECCIONES[coleccion];
  const [form, setForm] = useState<AdmRow>({});
  const [error, setError] = useState("");

  useEffect(() => {
    if (!abierto) return;
    const fuente = fila || prefill || null;
    const init: AdmRow = {};
    def.campos.forEach((c) => { init[c.key] = fuente ? (fuente[c.key] ?? "") : ""; });
    // Selects sin opción vacía: el estado nace en la primera opción (la que muestra el navegador).
    def.campos.forEach((c) => {
      if (!fuente && c.tipo === "select" && c.opciones && !c.opciones.includes("") && !init[c.key]) init[c.key] = c.opciones[0];
    });
    if (!fila && coleccion === "RECIBOS") { init.Tipo ||= "Servicio"; init.Estado ||= "Emitido"; }
    if (!fila && coleccion === "COMPRAS") { init.Tipo = "Compra"; init.Documento = "Factura"; init.FormaPago = "Transferencia"; }
    if (!fila && coleccion === "COTIZACIONES") { init.Moneda = "USD"; init.Estatus = "En elaboración"; }
    if (!fila && coleccion === "FACTURAS") { init.Cobrada = "NO"; init.Estatus = "POR CONTABILIZAR"; init.Moneda = "USD"; }
    if (!fila && coleccion === "ORDENES") { init.Estatus = "Programada"; }
    if (!fila && coleccion === "COMUNICACIONES") { init.Direccion = "I"; init.Departamento = "AD"; init.Estado = "En trámite"; }
    if (!fila && coleccion === "REQUISICIONES") { init.Modelo = "Genérica"; init.Estatus = "Pendiente"; init.Prioridad = "Normal"; init.Departamento = "AD"; }
    if (!fila && coleccion === "DECLARACIONES") { init.Estatus = "Programada"; }
    if (!fila && coleccion === "POLIZAS") { init.Tipo = "Póliza"; }
    setForm(init);
    setError("");
  }, [abierto, fila, prefill, def, coleccion]);

  if (!abierto) return null;

  const set = (k: string, v: unknown) => {
    setForm((f) => {
      const next = { ...f, [k]: v } as AdmRow;
      // En una factura, «Cobrada» sigue al estatus: PAGADA se cobra por su total. Mientras el
      // monto no se escriba a mano, sigue a base + IVA aunque se escriban después del estatus.
      if (coleccion === "FACTURAS") {
        if (k === "Estatus") next.Cobrada = v === "PAGADA" ? "SI" : "NO";
        const auto = k === "Estatus" ? v === "PAGADA" && !Number(f.MontoCobrado) : k === "MontoCobrado" ? false : Boolean(f._cobroAuto);
        next._cobroAuto = auto;
        if (auto && ["Estatus", "Base", "IVA"].includes(k)) {
          const total = admR4((Number(next.Base) || 0) + (Number(next.IVA) || 0));
          next.MontoCobrado = total ? String(total) : "";
        }
      }
      return next;
    });
  };

  const campos = admEsLibro(coleccion) ? [
    ...def.campos.filter((c) => ["PeriodoDesde", "PeriodoHasta"].includes(c.key)),
    ...ADM_LIBRO_COLUMNAS[coleccion].map((c) => ({ ...c, requerido: def.campos.find((f) => f.key === c.key)?.requerido })),
    ...def.campos.filter((c) => !c.oculto && !["PeriodoDesde", "PeriodoHasta"].includes(c.key) && !ADM_LIBRO_COLUMNAS[coleccion].some((f) => f.key === c.key)).map((c) => ({ ...c, seccion: "Datos adicionales" })),
  ] : def.campos.filter((c) => !c.oculto);

  return (
    <div className="overlay open" onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <form className="modal wide" onSubmit={(e) => { e.preventDefault(); enviarForm(); }}>
        <button type="button" className="modal-close" aria-label="Cerrar" onClick={onCerrar}>×</button>
        <h3>{fila ? "Editar" : "Nuevo"} · {def.nombre}</h3>
        {agrupar(campos).map(([nombre, grupo]) => (
          <div className="form-section" key={nombre || "general"}>
            {nombre && <h4>{nombre}</h4>}
            <div className="grid2">
              {grupo.map((c) => renderCampo(c))}
            </div>
          </div>
        ))}
        {error && <p className="adm-form-error" role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn sm ghost" onClick={onCerrar}>Cancelar</button>
          <button type="submit" className="btn sm" disabled={guardando}>{guardando ? "Guardando…" : "Guardar"}</button>
        </div>
      </form>
    </div>
  );

  function renderCampo(c: AdmCampo) {
    const v = form[c.key] ?? "";
    const cls = c.full ? "full" : "";
    const ayuda = c.ayuda ? <small className="adm-ayuda">{c.ayuda}</small> : null;

    if (c.autogenerado) {
      return (
        <label key={c.key} className={cls}>{c.label} (automático)
          <input value={valorAutogenerado(c.key)} disabled />
          {ayuda}
        </label>
      );
    }
    if (c.tipo === "select") {
      return (
        <label key={c.key} className={cls}>{c.label}{c.requerido ? " *" : ""}
          <select value={String(v)} onChange={(e) => set(c.key, e.target.value)}>
            {(c.opciones || []).map((o) => <option key={o} value={o}>{o || "—"}</option>)}
          </select>
          {ayuda}
        </label>
      );
    }
    if (c.tipo === "textarea") {
      return (
        <label key={c.key} className={cls}>{c.label}{c.requerido ? " *" : ""}
          <textarea rows={3} value={String(v)} onChange={(e) => set(c.key, e.target.value)} />
          {ayuda}
        </label>
      );
    }
    if (c.key === "Cliente" && (coleccion === "COTIZACIONES" || coleccion === "ORDENES")) {
      const contacto = (directorio ?? []).find((p) => coincidenciaContacto(String(v), p));
      // El contacto se rellena solo si el cliente lo trae del directorio y el campo está vacío
      // o corresponde al contacto anterior (no pisa un contacto escrito a mano para otro cliente).
      const contactoActual = String(form.Contacto ?? "");
      if (contacto && (!contactoActual || contactoActual === String(form._contactoAuto ?? ""))) {
        const nuevo = String(contacto.Contacto ?? "");
        if (nuevo && contactoActual !== nuevo) { form.Contacto = nuevo; form._contactoAuto = nuevo; }
      }
      return (
        <label key={c.key} className={cls}>{c.label}{c.requerido ? " *" : ""}
          <input className="input-vinculo" type="search" value={String(v)} list="adm-directorio" onChange={(e) => set(c.key, e.target.value)} placeholder={coleccion === "COTIZACIONES" ? "Buscar cliente del directorio…" : "Buscar cliente (directorio o cotización)…"} />
          <datalist id="adm-directorio">
            {(directorio ?? []).map((p) => <option key={String(p.ID ?? p.Nombre)} value={String(p.Nombre ?? "")}>{[String(p.RIF ?? ""), String(p.Contacto ?? "")].filter(Boolean).join(" · ")}</option>)}
          </datalist>
          {ayuda}
        </label>
      );
    }
    if (c.key === "Cotizacion" && coleccion === "ORDENES") {
      const elegida = (vinculos ?? []).find((q) => String(q.ID ?? "") === String(v).trim());
      // Hereda de la cotización: cliente, concepto y partidas/monto si el campo aún no tiene datos propios.
      if (elegida) {
        const heredar = (k: string) => {
          const actual = String(form[k] ?? "");
          const de = String(elegida[k] ?? "");
          if (de && (!actual || actual === String(form["_" + k + "Auto"] ?? ""))) { form[k] = de; form["_" + k + "Auto"] = de; }
        };
        heredar("Cliente"); heredar("Concepto"); heredar("Partidas"); heredar("Monto");
      }
      return (
        <label key={c.key} className={cls}>{c.label}
          <input className="input-vinculo" type="search" value={String(v)} list="adm-cotizaciones" onChange={(e) => set(c.key, e.target.value)} placeholder="Buscar cotización (COT-…)…" />
          <datalist id="adm-cotizaciones">
            {(vinculos ?? []).map((q) => <option key={String(q.ID)} value={String(q.ID)}>{[String(q.Cliente ?? ""), q.Moneda ? String(q.Moneda) + " " + admDinero(q.Monto) : "", String(q.Estatus ?? "")].filter(Boolean).join(" · ")}</option>)}
          </datalist>
          {ayuda}
        </label>
      );
    }
    if (c.key === "Banco" && bancos && bancos.length) {
      return (
        <label key={c.key} className={cls}>{c.label}
          <input value={String(v)} list="adm-bancos" onChange={(e) => set(c.key, e.target.value)} placeholder="Banco de la cuenta" />
          <datalist id="adm-bancos">{bancos.map((b) => <option key={b} value={b} />)}</datalist>
          {ayuda}
        </label>
      );
    }
    if (c.tipo === "numero") {
      return (
        <label key={c.key} className={cls}>{c.label}{c.requerido ? " *" : ""}
          <NumberInput
            value={String(v)}
            onChange={(nv) => set(c.key, nv)}
          />
          {ayuda}
        </label>
      );
    }
    const tipo = c.tipo === "fecha" ? "date" : c.tipo === "url" ? "url" : "text";
    return (
      <label key={c.key} className={cls}>{c.label}{c.requerido ? " *" : ""}
        <input
          type={tipo}
          value={String(v)}
          onChange={(e) => set(c.key, e.target.value)}
        />
        {ayuda}
      </label>
    );
  }

  function valorAutogenerado(key: string): string {
    if (key === "ID") {
      if (fila) return String(fila.ID ?? "");
      // El consecutivo se reinicia cada año: la vista previa sigue el año de la fecha del documento.
      const previo = admSiguienteEn(coleccion, filas, String(form.Fecha ?? "") || new Date().toISOString());
      if (coleccion === "COMUNICACIONES") {
        const num = previo.split("-").pop() || "00000";
        return `CS-${previo.split("-")[1] || ""}-${form.Direccion || "I"}-${form.Departamento || "AD"}-${num}`;
      }
      return previo || "Se asigna al guardar";
    }
    // Totales y netos en vivo mientras se escribe el formulario.
    const numero = (k: string) => Number(form[k] === "" || form[k] === undefined ? 0 : form[k]) || 0;
    if (coleccion === "COMPRAS" && key === "Total") return admDinero(numero("Base") + numero("IVA"));
    if (coleccion === "FACTURAS" && key === "Total") return admImporte(admR4(numero("Base") + numero("IVA")));
    if (coleccion === "FACTURAS" && key === "Saldo") return admImporte(admR4(numero("Base") + numero("IVA") - numero("MontoCobrado")));
    if (coleccion === "RECIBOS" && key === "Neto") return admDinero(numero("Monto"));
    if (coleccion === "ORDENES" && key === "PorCobrar") return admDinero(numero("Monto") - numero("Cobrado"));
    return "—";
  }

  async function enviarForm() {
    setError("");
    try {
      const datos: AdmRow = {};
      def.campos.forEach((c) => { if (!c.oculto) datos[c.key] = form[c.key] ?? ""; });
      // Las marcas internas (_*Auto) solo viven mientras se edita: nunca salen del formulario.
      Object.keys(datos).forEach((k) => { if (k.startsWith("_")) delete datos[k]; });
      if (fila) datos.ID = fila.ID; // conservar el código ya asignado
      await onEnviar(datos);
    } catch (e) {
      setError((e as Error).message || "No se pudo guardar");
    }
  }
}
