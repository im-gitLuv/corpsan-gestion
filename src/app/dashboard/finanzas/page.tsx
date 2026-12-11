"use client";
import { CurrencyValue } from "@/components/CurrencyTools";
import NumberInput from "@/components/NumberInput";
import {MonthPicker} from "@/components/MonthPicker";
import FinanceDatePicker from "@/components/FinanceDatePicker";
import FinanceSelect from "@/components/FinanceSelect";
import { useCallback, useEffect, useMemo, useState } from "react";
import { m, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { Ic, Icons } from "@/components/icons";
import { apiPost, isConfigured } from "@/lib/api";
import { FIN_DEMO, flujos, mesesFin, montoFin, saldoBase, redondearFin, finMes, semanasFin, inicioSemana, moverFecha, etiquetaSemana, fechaLegible, type FinanzasData, type Movimiento } from "@/lib/finanzas";
import ReportesFinancieros from "@/components/ReportesFinancieros";
import Link from 'next/link';
import {AccountOptions,BankBadge} from '@/components/BankAccounts';
import {withFinanceCategories,emptyFinance,isOwnTransfer,validateMovementCategory,finBatchPlan,type FinBatchEntrada} from '@/lib/business';
import SaldosFinancieros from "@/components/SaldosFinancieros";
import {PAYMENT_METHODS,paymentMethod,methodTotals,accountKind,bankName,incompleteMovement,accountBalance} from "@/lib/business";
import CalendarioFinanciero from "@/components/CalendarioFinanciero";
import FinanzasSkeleton from "@/components/FinanzasSkeleton";
import SlideTabs from "@/components/SlideTabs";
import Desplegable from "@/components/Desplegable";
import FinCargaLote from "@/components/FinCargaLote";
import FinImportarCsv from "@/components/FinImportarCsv";
import FinExportarExcel from "@/components/FinExportarExcel";
import {EMPTY_MOVEMENT_FILTERS,filterMovementDetail} from "@/lib/movement-detail";
import "./finanzas.css";

const blank = (): Movimiento => ({ ID:"", Fecha:new Date().toLocaleDateString("sv-SE",{timeZone:"America/Caracas"}), Cuenta:"", Tipo:"SALIDA", Monto:0, Referencia:"", Concepto:"", Contraparte:"", Metodo:"TRANSFERENCIA", Factura:"", Codigo:"", Conciliado:"Pendiente", Origen:"WebApp", Fuente:"Registro manual", Revision:"", TraspasoID:"", Actualizado:"" });
const nombreMes = (p:string) => new Date(p+"-02T12:00:00").toLocaleDateString("es-VE", {month:"long",year:"numeric"});
export default function Finanzas() {
  const { user, logout } = useAuth(); const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [data,setData] = useState<FinanzasData|null>(null), [error,setError] = useState(""), [loading,setLoading] = useState(true);
  const [desde,setDesde] = useState("2026-08-01"), [hasta,setHasta] = useState("2026-08-31");
  const [vista,setVista] = useState<"mes"|"semana"|"rango">("mes"), [mes,setMes] = useState("2026-08"), [semana,setSemana] = useState("2026-08-01");
  const [panel,setPanel] = useState<"consulta"|"gerencia">("consulta");
  const [cuenta,setCuenta] = useState(""), [titular,setTitular] = useState(""), [codigo,setCodigo] = useState(""), [tipo,setTipo] = useState(""), [q,setQ] = useState("");
  const [metodo,setMetodo]=useState("");
  const [pagina,setPagina] = useState(1), [orden,setOrden] = useState<"Fecha"|"Codigo">("Fecha");
  const [edit,setEdit] = useState<Movimiento|null>(null), [saving,setSaving] = useState(false), [formError,setFormError] = useState("");
  const [lote,setLote] = useState(false), [importar,setImportar] = useState(false);
  const configured = isConfigured();
  useEffect(()=>{if(new URLSearchParams(window.location.search).get("panel")==="gerencia")setPanel("gerencia");},[]);
  const cargar = useCallback(async () => {
    setLoading(true); setError("");
    try {
      if (!isConfigured()) { const raw=localStorage.getItem("cs_demo_finanzas"); const updated=raw?withFinanceCategories(JSON.parse(raw)):emptyFinance();setData(updated);localStorage.setItem('cs_demo_finanzas',JSON.stringify(updated)); }
      else {
        if(!user?.token) throw new Error("Vuelve a iniciar sesión para activar el acceso a Finanzas.");
        const r=await apiPost({action:"fin_list",token:user.token});
        if(!r.ok) throw new Error(r.msg||"No se pudo cargar Finanzas");
        setData({movimientos:r.movimientos,cuentas:r.cuentas,categorias:r.categorias,control:r.control,ajustes:r.ajustes||[]});
      }
    } catch(e) { setError((e as Error).message); } finally { setLoading(false); }
  },[user?.token]);
  useEffect(()=>{cargar();},[cargar]);
  useEffect(()=>{setPagina(1);},[desde,hasta,cuenta,titular,codigo,tipo,q,orden,metodo]);
  useEffect(()=>{const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape"&&edit)setEdit(null);};document.addEventListener("keydown",onKey);return()=>document.removeEventListener("keydown",onKey);},[edit]);
  const cuentas=useMemo(()=>data?.cuentas.filter(c=>(!cuenta||c.Cuenta===cuenta)&&(!titular||accountKind(c)===titular)).map(c=>c.Cuenta)||[],[data,cuenta,titular]);
  const base=useMemo(()=>data?.movimientos.filter(r=>cuentas.includes(r.Cuenta))||[],[data,cuentas]);
  const filtrados=useMemo(()=>data?filterMovementDetail(data,base,{...EMPTY_MOVEMENT_FILTERS,method:metodo,type:tipo,category:codigo==='pendiente'?'unclassified':codigo,query:q}):[],[data,base,tipo,codigo,q,metodo]);
  const rows=useMemo(()=>filtrados.filter(r=>r.Fecha>=desde&&r.Fecha<=hasta).sort((a,b)=>String(a[orden]).localeCompare(String(b[orden]))||a.ID.localeCompare(b.ID)),[filtrados,desde,hasta,orden]);
  const flow=flujos(rows), pendientes=rows.filter(r=>!r.Codigo).length;
  const inicial=data?saldoBase(data,cuentas):null;
  const acumulado=flujos(base.filter(r=>data&&r.Fecha>=String(data.control.FechaSaldoInicial)&&r.Fecha<=hasta));
  const balances=useMemo(()=>data?cuentas.map(c=>accountBalance(data,c,hasta)):[],[data,cuentas,hasta]);
  const saldo=balances.length&&!balances.some(b=>b===null)?redondearFin(balances.reduce<number>((s,b)=>s+(b||0),0)):null;
  const ultimo=base.filter(r=>r.Fecha<=hasta).reduce((d,r)=>r.Fecha>d?r.Fecha:d,"");
  const meses=useMemo(()=>data?mesesFin(data,cuentas,hasta):[],[data,cuentas,hasta]);
  const gastos=useMemo(()=>{
    const m=new Map<string,number>(); rows.filter(r=>r.Tipo==="SALIDA"&&!isOwnTransfer(r)).forEach(r=>m.set(r.Codigo||"pendiente",redondearFin((m.get(r.Codigo||"pendiente")||0)+Number(r.Monto))));
    return [...m].sort((a,b)=>b[1]-a[1]);
  },[rows]);
  const catNombre=(code:string)=>code==="pendiente"||!code?"Sin clasificar":data?.categorias.find(c=>c.Codigo===code)?.Nombre||code;
  const semanas=useMemo(()=>semanasFin(desde,hasta,rows),[desde,hasta,rows]);
  const opcionesSemana=useMemo(()=>mes?semanasFin(mes+"-01",finMes(mes)):[],[mes]);
  function elegirSemana(inicio:string) { setVista("semana");setSemana(inicio);if(inicio>finMes(mes)||moverFecha(inicio,6)<mes+"-01")setMes(moverFecha(inicio,3).slice(0,7));setDesde(inicio);setHasta(moverFecha(inicio,6)); }
  function elegirMes(p:string) { if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(p))return;setVista("mes");setMes(p);setSemana(inicioSemana(p+"-01"));setDesde(p+"-01");setHasta(finMes(p)); }
  function cambiarMes(p:string) { if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(p))return;if(vista==="semana"){elegirSemana(inicioSemana(p+"-01"));setMes(p);}else elegirMes(p); }
  const mesCalendario = vista==="rango" ? desde.slice(0,7) : mes;
  function navegarCalendario(delta:number) {
    if(vista==="semana") elegirSemana(moverFecha(desde,delta*7));
    else { const [y,m]=mesCalendario.split("-").map(Number);elegirMes(new Date(Date.UTC(y,m-1+delta,1,12)).toISOString().slice(0,7)); }
  }
  function elegirDia(fecha:string) {setVista("rango");setDesde(fecha);setHasta(fecha);setMes(fecha.slice(0,7));setSemana(inicioSemana(fecha));}
  function limpiarDetalle() { setCuenta("");setTitular("");setCodigo("");setTipo("");setQ("");setMetodo("");setOrden("Fecha");setPagina(1); }
  const paginas=Math.max(1,Math.ceil(rows.length/50)); const actual=Math.min(pagina,paginas);
  async function guardar(e:React.FormEvent) {
    e.preventDefault(); if(!edit||!data||saving)return;
    if(!(Number(edit.Monto)>=0.000001)){setFormError("Indica un monto válido mayor que cero (acepta punto o coma decimal).");return;}
    setSaving(true);setFormError("");
    try {
      if(configured) {
        let r=await apiPost({action:"fin_save",token:user?.token,data:edit});
        if(r.duplicado&&window.confirm(r.msg+" ¿Guardar de todos modos?")) r=await apiPost({action:"fin_save",token:user?.token,data:edit,permitirDuplicado:true});
        if(!r.ok) throw new Error(r.msg||"No se pudo guardar");
        await cargar();
      } else {
        const row={...edit,ID:edit.ID||"demo-"+crypto.randomUUID(),Actualizado:new Date().toISOString()};
        const updated={...data,movimientos:[...data.movimientos.filter(r=>r.ID!==row.ID),row]};
        setData(updated);localStorage.setItem("cs_demo_finanzas",JSON.stringify(updated));
      }
      setEdit(null);
    } catch(e) {setFormError((e as Error).message);} finally {setSaving(false);}
  }
  // Guardado de lotes e importaciones CSV: una sola llamada para muchas filas.
  async function guardarLote(entradas:FinBatchEntrada[],fuente:string):Promise<string>{
    if(!data)throw new Error("Sin datos financieros");
    if(configured){
      const r=await apiPost({action:"fin_batch",token:user?.token,filas:entradas,fuente});
      if(!r.ok)throw new Error(r.msg||"No se pudo guardar el lote");
      await cargar();
      return r.msg||`Lote guardado: ${r.creadas} movimiento(s) nuevo(s).`;
    }
    const plan=finBatchPlan(entradas,data.cuentas,data.categorias,data.movimientos,{inicioControl:String(data.control.FechaSaldoInicial),fuente,nuevoId:()=>"demo-"+crypto.randomUUID()});
    if(plan.errores.length)throw new Error("No se guardó nada: corrige las filas señaladas e intenta de nuevo.");
    if(!plan.filas.length)return "Todos los movimientos ya estaban registrados.";
    const updated={...data,movimientos:[...data.movimientos,...plan.filas]};
    setData(updated);localStorage.setItem("cs_demo_finanzas",JSON.stringify(updated));
    return `Lote guardado: ${plan.filas.length} movimiento(s) nuevo(s)${plan.duplicadas?` · ${plan.duplicadas} ya estaban.`:"."}`;
  }
  async function borrar(r:Movimiento) {
    if(!data||saving)return;
    const mitad=r.TraspasoID&&data.movimientos.some(x=>x.ID!==r.ID&&x.TraspasoID===r.TraspasoID);
    const aviso=mitad?"\n\nEste movimiento es una mitad de una transferencia propia: la otra mitad seguirá registrada.":"";
    if(!window.confirm(`¿Borrar definitivamente este movimiento?\n\n${fechaLegible(r.Fecha)} · ${r.Concepto||"Sin concepto"} · Bs ${montoFin(Number(r.Monto))}${aviso}\n\nLa acción queda registrada en la bitácora y no se puede deshacer.`))return;
    setSaving(true);setFormError("");
    try {
      if(configured) {
        const res=await apiPost({action:"fin_del",token:user?.token,id:r.ID});
        if(!res.ok) throw new Error(res.msg||"No se pudo borrar el movimiento");
        await cargar();
      } else {
        const updated={...data,movimientos:data.movimientos.filter(x=>x.ID!==r.ID)};
        setData(updated);localStorage.setItem("cs_demo_finanzas",JSON.stringify(updated));
      }
      if(edit&&edit.ID===r.ID)setEdit(null);
    } catch(e) {setFormError((e as Error).message);if(!(edit&&edit.ID===r.ID))window.alert((e as Error).message);} finally {setSaving(false);}
  }
  if(loading&&!data)return <FinanzasSkeleton/>;
  if(!data)return <div className="card"><h3>Acceso a Finanzas</h3><p role="alert">{error}</p><button className="btn" onClick={()=>{logout();router.push("/");}}>Volver a iniciar sesión</button><button className="btn ghost" onClick={cargar}>Reintentar</button></div>;
  const historico=false;
  function campo(k:keyof Movimiento,label:string,kind="text",required=false){
    if(kind==="number")return <label>{label}<NumberInput value={(edit?.[k] as string|number|undefined)??""} required={required} disabled={!!historico} onChange={v=>setEdit(edit?{...edit,[k]:v}:null)}/></label>;
    return <label>{label}<input type={kind} value={String(edit?.[k]??"")} required={required} disabled={!!historico} onChange={e=>setEdit(edit?{...edit,[k]:e.target.value}:null)}/></label>;
  }
  return <div className="finance" aria-busy={loading}>
    <div className="fin-heading"><div><p className="fin-kicker">Control financiero administrativo</p><h3>¿Cuánto salió y en qué se usó?</h3><p>Consulta por semana, mes o fechas · Importes en bolívares.</p></div><div className="fin-heading-actions"><button className="btn ghost" disabled={!data.cuentas.length} onClick={()=>setLote(true)}>Carga por lotes</button><button className="btn ghost" disabled={!data.cuentas.length} onClick={()=>setImportar(true)}>Importar CSV bancario</button><button className="btn" disabled={!data.cuentas.length} onClick={()=>{setFormError("");setEdit({...blank(),Cuenta:data.cuentas[0]?.Cuenta||""});}}>+ Nuevo movimiento</button></div></div>
    {!configured&&<p className="fin-notice">Demostración: estos movimientos son ficticios y se guardan solo en este navegador.</p>}
    {error&&<p role="alert" className="fin-notice">{error} <button onClick={cargar}>Reintentar</button></p>}
    {loading&&<div className="fin-refresh" role="status"><span className="fin-refresh-bar"/><span>Actualizando datos financieros…</span></div>}
    <div className="fin-control-row">
      <SlideTabs className="fin-tabs" ariaLabel="Sección financiera" value={panel} onChange={setPanel} items={([["consulta","Consultar movimientos"],["gerencia","Conciliaciones · Saldos y reportes"]] as const)} />
      <Link href="/dashboard/bancos" className="fin-link-action"><Ic d={Icons.wallet}/><span>{data.cuentas.length?"Administrar bancos y cuentas":"Registra tu primer banco para comenzar"}</span></Link>
    </div>
    {panel==="gerencia"?<m.div key="gerencia" className="fin-panel-content" initial={reduceMotion ? false : {opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:0.2,ease:"easeOut"}}><SaldosFinancieros onMovimientos={(account,period)=>{limpiarDetalle();setCuenta(account);elegirMes(period);setPanel('consulta');}} data={data} token={user?.token} usuario={user?.nombre||user?.usuario||"Administrador"} configured={configured} onData={setData}/><ReportesFinancieros data={data} token={user?.token} usuario={user?.nombre||user?.usuario||"Administrador"} configured={configured}/><FinExportarExcel data={data} usuario={user?.nombre||user?.usuario||"Administrador"}/></m.div>:<m.div key="consulta" className="fin-panel-content" initial={reduceMotion ? false : {opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:0.2,ease:"easeOut"}}>
    <section className="card fin-filters" aria-label="Filtros financieros">
      <div className="fin-period-choice"><span>1. Elige el período</span><SlideTabs className="fin-tabs" ariaLabel="Manera de ver el período" value={vista} onChange={(v)=>{if(v==='mes')elegirMes(mes);else if(v==='semana')elegirSemana(inicioSemana(desde));else setVista('rango');}} items={([['mes','Ver por mes'],['semana','Ver por semana'],['rango','Elegir fechas']] as const)} /></div>
      {vista!=="rango"&&<label>Mes<MonthPicker value={mes} onChange={cambiarMes}/></label>}
      {vista==="semana"&&<label>Semana empresarial · sábado a viernes<FinanceSelect value={semana} onChange={e=>elegirSemana(e.target.value)}>{opcionesSemana.map(s=><option key={s.inicio} value={s.inicio}>{etiquetaSemana(s.inicio)} · {s.inicio.slice(0,4)===s.fin.slice(0,4)?s.fin.slice(0,4):s.inicio.slice(0,4)+' / '+s.fin.slice(0,4)}</option>)}</FinanceSelect></label>}
      {vista==="rango"&&<><label>Desde<FinanceDatePicker label="Desde" value={desde} max={hasta} onChange={value=>{setDesde(value);setMes(value.slice(0,7));setSemana(inicioSemana(value));}}/></label><label>Hasta<FinanceDatePicker label="Hasta" value={hasta} min={desde} onChange={setHasta}/></label></>}
      <label>Cuenta<FinanceSelect value={cuenta} onChange={e=>setCuenta(e.target.value)}><option value="">Todas las cuentas</option><AccountOptions accounts={data.cuentas.filter(c=>!titular||accountKind(c)===titular)}/></FinanceSelect></label>
      <label>Titularidad<FinanceSelect value={titular} onChange={e=>{setTitular(e.target.value);setCuenta("");}}><option value="">Todas</option>{[...new Set(data.cuentas.map(accountKind))].map(t=><option key={t}>{t}</option>)}</FinanceSelect></label>
      <div className="fin-presets">{vista==="semana"&&<><button onClick={()=>elegirSemana(moverFecha(semana,-7))}>← Semana anterior</button><button onClick={()=>elegirSemana(moverFecha(semana,7))}>Semana siguiente →</button></>}<button onClick={()=>{setVista("rango");setDesde(String(data.control.FechaSaldoInicial));setHasta(String(data.control.CorteHistorico));}}>Todo el período registrado</button><button onClick={()=>elegirMes(String(data.control.CorteHistorico).slice(0,7))}>Último mes registrado</button><button onClick={limpiarDetalle}>Limpiar filtros</button><button onClick={cargar} disabled={loading}>{loading?"Actualizando…":"Actualizar datos"}</button></div>
    </section>
    <div className="fin-period-panel"><div className="fin-selection" aria-live="polite"><div><p className="fin-kicker">Estás consultando {desde===hasta?"los movimientos de un día":vista==="semana"?etiquetaSemana(desde):vista==="mes"?nombreMes(mes):"un período personalizado"}</p><h4>{fechaLegible(desde)} al {fechaLegible(hasta)}</h4><p>{cuenta?bankName(data.cuentas.find(c=>c.Cuenta===cuenta)):"Todas las cuentas"} · {titular||"Todas las titularidades"}{codigo?" · "+catNombre(codigo):""}{tipo?" · "+tipo:""}{q?' · Búsqueda: «'+q+'»':""}</p></div><span className="fin-tag">{rows.length.toLocaleString("es-VE")} movimientos</span></div>
    <CalendarioFinanciero mes={mesCalendario} desde={desde} hasta={hasta} semanal={vista==="semana"} movimientos={filtrados} onDia={elegirDia} onNavegar={navegarCalendario} onMes={()=>elegirMes(desde.slice(0,7))} onSemana={()=>elegirSemana(inicioSemana(desde))}/>
    </div>
    <div className="cards fin-kpis">
      <div className="card-kpi fin-spent"><small>Gastos de la selección</small><strong>Bs {<CurrencyValue amount={flow.salidas} currency="VES">{montoFin(flow.salidas)}</CurrencyValue>}</strong><p>En el período y con los filtros elegidos.</p></div>
      <div className="card-kpi"><small>Ingresos de la selección</small><strong>Bs {<CurrencyValue amount={flow.entradas} currency="VES">{montoFin(flow.entradas)}</CurrencyValue>}</strong><p>{desde} a {hasta}</p></div>
      <div className="card-kpi fin-balance"><small>{saldo===null?"Variación acumulada":"Saldo calculado"}</small><strong>Bs {<CurrencyValue amount={saldo??acumulado.variacion} currency="VES">{montoFin(saldo??acumulado.variacion)}</CurrencyValue>}</strong><p>Al {hasta} · {cuentas.length} cuenta(s)</p><p>Último registro: {ultimo||"Sin movimientos"}</p>{saldo===null&&<p>Saldo inicial por cuenta pendiente.</p>}</div>
      <div className="card-kpi"><small>Movimientos de la selección</small><strong>{rows.length.toLocaleString("es-VE")}</strong><p>{pendientes.toLocaleString("es-VE")} sin clasificar</p></div>
    </div>
    <p className="fin-note">Transferencias propias del período: recibidas Bs {<CurrencyValue amount={flow.transferenciasEntrada} currency="VES">{montoFin(flow.transferenciasEntrada)}</CurrencyValue>} · enviadas Bs {<CurrencyValue amount={flow.transferenciasSalida} currency="VES">{montoFin(flow.transferenciasSalida)}</CurrencyValue>}.</p><p className="fin-note">El saldo se calcula desde el inicio del control hasta la fecha «Hasta», para las cuentas elegidas. Categoría, tipo y búsqueda filtran el análisis y el detalle. Las clasificaciones 0001 y 0002 corresponden a transferencias propias: afectan el saldo bancario y se excluyen de ingresos y gastos.</p>
    {hasta>String(data.control.CorteHistorico)&&<p className="fin-notice">El período completo registrado llega hasta {String(data.control.CorteHistorico)}. Después de ese corte solo se incluyen los movimientos que se hayan registrado; el saldo no confirma que los meses posteriores estén completos.</p>}
    <section className="card fin-week-overview"><h3>Semana por semana</h3><p>Cuánto salió en cada semana de esta selección. Pulsa una para ver sus movimientos. Las semanas en los extremos se limitan a las fechas elegidas.</p><div className="fin-week-grid">{semanas.map(s=><button key={s.inicio} className="fin-week-card" onClick={()=>{setVista("rango");setDesde(s.desde);setHasta(s.hasta);}}><span>{etiquetaSemana(s.inicio)}</span><small>{fechaLegible(s.desde)} al {fechaLegible(s.hasta)}</small><strong>Bs {<CurrencyValue amount={s.salidas} currency="VES">{montoFin(s.salidas)}</CurrencyValue>}</strong><span>Salidas · {s.cantidad} movimientos</span><i style={{width:`${s.salidas/Math.max(1,...semanas.map(w=>w.salidas))*100}%`}}/></button>)}</div></section>
    <section className="card"><h3>Subtotales por método de pago</h3><div className="fin-scroll"><table><thead><tr><th>Método</th><th>Ingresos Bs</th><th>Egresos Bs</th></tr></thead><tbody>{(()=>{const t=Object.entries(methodTotals(rows));return t.length?t.map(([m,t])=><tr key={m}><td>{m}</td><td>{<CurrencyValue amount={t.entradas} currency="VES">{montoFin(t.entradas)}</CurrencyValue>}</td><td>{<CurrencyValue amount={t.salidas} currency="VES">{montoFin(t.salidas)}</CurrencyValue>}</td></tr>):<tr><td colSpan={3} className="fin-empty">Sin movimientos en esta selección.</td></tr>;})()}</tbody></table></div></section>
    <section className="card"><h3>2. Encuentra en qué se usó</h3><div className="fin-detail-filters"><label>Método de pago<FinanceSelect value={metodo} onChange={e=>setMetodo(e.target.value)}><option value="">Todos los métodos</option>{[...PAYMENT_METHODS,"Sin indicar"].map(m=><option key={m}>{m}</option>)}</FinanceSelect></label><label>Categoría<FinanceSelect value={codigo} onChange={e=>setCodigo(e.target.value)}><option value="">Todas las categorías</option><option value="pendiente">Sin clasificar</option>{data.categorias.map(c=><option key={c.Codigo} value={c.Codigo}>{c.Codigo} · {c.Nombre}</option>)}</FinanceSelect></label><label>Tipo<FinanceSelect value={tipo} onChange={e=>setTipo(e.target.value)}><option value="">Entradas y salidas</option><option value="ENTRADA">Solo entradas</option><option value="SALIDA">Solo salidas</option></FinanceSelect></label><label>Buscar<input type="search" placeholder="Concepto, referencia, código, contraparte…" value={q} onChange={e=>setQ(e.target.value)}/></label><label>Ordenar por<FinanceSelect value={orden} onChange={e=>setOrden(e.target.value as "Fecha"|"Codigo")}><option value="Fecha">Fecha</option><option value="Codigo">Código</option></FinanceSelect></label></div>
      <div className="fin-analysis"><h4>Salidas por categoría · Bs</h4>{gastos.length?gastos.map(([c,n])=><button key={c} className="fin-bar" onClick={()=>setCodigo(c)}><span>{c==="pendiente"?"":c+" · "}{catNombre(c)}</span><b>{<CurrencyValue amount={n} currency="VES">{montoFin(n)}</CurrencyValue>}</b><i style={{width:`${n/gastos[0][1]*100}%`}}/></button>):<p>Sin salidas en esta selección.</p>}{codigo&&<button onClick={()=>setCodigo("")}>Ver todas las categorías</button>}</div>
      <h3>3. Revisa los movimientos</h3><div className="fin-scroll"><table><thead><tr><th>Fecha / semana / cuenta</th><th>Concepto / referencia</th><th>Contraparte</th><th>Código / categoría</th><th>Tipo</th><th>Monto Bs</th><th>Revisión</th></tr></thead><tbody>{rows.slice((actual-1)*50,actual*50).map(r=><tr key={r.ID}><td><b>{fechaLegible(r.Fecha)}</b><small>{etiquetaSemana(r.Fecha)}</small><BankBadge account={data.cuentas.find(c=>c.Cuenta===r.Cuenta)}/>{incompleteMovement(r,data)&&<strong className="fin-notice">Datos incompletos: banco o tipo de cuenta</strong>}</td><td><b>{r.Concepto||"Sin concepto"}</b><small>Ref. {r.Referencia||"Sin referencia"}</small>{r.Factura&&<small>Factura: {r.Factura}</small>}</td><td>{r.Contraparte}<small>{paymentMethod(r.Metodo)}</small></td><td>{r.Codigo||"—"}<small>{catNombre(r.Codigo)}</small></td><td><span className={r.Tipo==="ENTRADA"?"fin-in":"fin-out"}>{r.Tipo}</span></td><td className="fin-number"><b>{<CurrencyValue amount={Number(r.Monto)} currency="VES">{montoFin(Number(r.Monto))}</CurrencyValue>}</b></td><td><button onClick={()=>{setFormError("");setEdit({...r,Codigo:String(r.Codigo||"")});}}>Editar movimiento</button><button className="fin-btn-delete" onClick={()=>borrar(r)} disabled={saving}>Borrar</button><small>{r.Conciliado}</small></td></tr>)}</tbody></table>{!rows.length&&<div className="fin-empty"><p>No hay movimientos para esta combinación de filtros.</p><button onClick={limpiarDetalle}>Limpiar filtros de cuenta y detalle</button></div>}</div>
      <div className="fin-pagination"><span>{rows.length} movimientos · página {actual} de {paginas}</span><button disabled={actual<=1} onClick={()=>setPagina(actual-1)}>Anterior</button><button disabled={actual>=paginas} onClick={()=>setPagina(actual+1)}>Siguiente</button></div>
    </section>
    <Desplegable className="fin-collapsible fin-months" id="saldos-mes-a-mes" summary="Ver continuidad de los saldos mes a mes"><p className="fin-note">Saldos de las cuentas elegidas, hasta la fecha final. Categoría, tipo y búsqueda no intervienen en esta tabla.</p><div className="fin-scroll"><table><thead><tr><th>Mes</th><th>Saldo inicial</th><th>Entradas</th><th>Salidas</th><th>Transferencias recibidas</th><th>Transferencias enviadas</th><th>Neto de ingresos y gastos</th><th>Saldo final</th></tr></thead><tbody>{meses.map(m=><tr key={m.periodo}><td><button onClick={()=>elegirMes(m.periodo)}>{nombreMes(m.periodo)}{m.periodo===hasta.slice(0,7)&&hasta<finMes(m.periodo)?" · parcial":""}</button></td><td>{m.inicial===null?"Pendiente":<CurrencyValue amount={m.inicial} currency="VES">{montoFin(m.inicial)}</CurrencyValue>}</td><td>{<CurrencyValue amount={m.entradas} currency="VES">{montoFin(m.entradas)}</CurrencyValue>}</td><td>{<CurrencyValue amount={m.salidas} currency="VES">{montoFin(m.salidas)}</CurrencyValue>}</td><td>{<CurrencyValue amount={m.transferenciasEntrada} currency="VES">{montoFin(m.transferenciasEntrada)}</CurrencyValue>}</td><td>{<CurrencyValue amount={m.transferenciasSalida} currency="VES">{montoFin(m.transferenciasSalida)}</CurrencyValue>}</td><td>{<CurrencyValue amount={m.variacion} currency="VES">{montoFin(m.variacion)}</CurrencyValue>}</td><td>{m.final===null?"Pendiente":<CurrencyValue amount={m.final} currency="VES">{montoFin(m.final)}</CurrencyValue>}</td></tr>)}</tbody></table></div></Desplegable>

    </m.div>}
    {edit&&<div className="overlay open" onMouseDown={(e)=>{if(e.target===e.currentTarget)setEdit(null);}}><form className="modal wide" onSubmit={guardar}><button type="button" className="modal-close" aria-label="Cerrar" onClick={()=>setEdit(null)}>×</button><h3>{edit.ID?"Revisar movimiento":"Nuevo movimiento"}</h3><div className="grid2">
      {campo("Fecha","Fecha","date",true)}<label>Cuenta<FinanceSelect disabled={!!historico} value={edit.Cuenta} onChange={e=>setEdit({...edit,Cuenta:e.target.value})}><AccountOptions accounts={data.cuentas}/></FinanceSelect></label>
      <label>Tipo<FinanceSelect disabled={!!historico} value={edit.Tipo} onChange={e=>setEdit({...edit,Tipo:e.target.value as Movimiento["Tipo"],Codigo:""})}><option>SALIDA</option><option>ENTRADA</option></FinanceSelect></label>{campo("Monto","Monto Bs","number",true)}{campo("Referencia","Referencia")}{campo("Concepto","Concepto","text",true)}{campo("Contraparte","Contraparte")}<label>Método de pago<FinanceSelect value={paymentMethod(edit.Metodo)} onChange={e=>setEdit({...edit,Metodo:e.target.value})}>{!PAYMENT_METHODS.includes(paymentMethod(edit.Metodo) as typeof PAYMENT_METHODS[number])&&<option>{paymentMethod(edit.Metodo)}</option>}{PAYMENT_METHODS.map(m=><option key={m}>{m}</option>)}</FinanceSelect></label>{campo("Factura","Factura")}
      <label>Categoría<FinanceSelect value={edit.Codigo} onChange={e=>setEdit({...edit,Codigo:e.target.value})}><option value="">Sin clasificar</option>{data.categorias.filter(c=>c.Tipo===edit.Tipo).map(c=><option key={c.Codigo} value={c.Codigo}>{c.Codigo} · {c.Nombre}</option>)}</FinanceSelect></label>
      <label>Conciliado<FinanceSelect value={edit.Conciliado} onChange={e=>setEdit({...edit,Conciliado:e.target.value})}>{historico&&!["Pendiente","Sí","No"].includes(edit.Conciliado)&&<option value={edit.Conciliado}>{edit.Conciliado||"Sin indicar"}</option>}<option>Pendiente</option><option>Sí</option><option>No</option></FinanceSelect></label><label>Nota de revisión<input value={edit.Revision} onChange={e=>setEdit({...edit,Revision:e.target.value})}/></label>
    </div>{formError&&<p role="alert" className="fin-notice">{formError}</p>}<div className="modal-actions">{edit.ID&&<button type="button" className="btn danger" disabled={saving} onClick={()=>borrar(edit)}>{saving?"Procesando…":"Borrar movimiento"}</button>}<button type="button" className="btn ghost" disabled={saving} onClick={()=>setEdit(null)}>Cancelar</button><button className="btn" disabled={saving}>{saving?"Guardando…":"Guardar movimiento"}</button></div></form></div>}
    {lote&&<FinCargaLote data={data} onGuardar={guardarLote} onCerrar={()=>setLote(false)} cuentaInicial={cuenta}/>}
    {importar&&<FinImportarCsv data={data} onGuardar={guardarLote} onCerrar={()=>setImportar(false)} cuentaInicial={cuenta}/>}
  </div>;
}
