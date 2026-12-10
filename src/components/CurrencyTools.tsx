'use client';
/**
 * F3 v2 — Herramientas de cambio rediseñadas (identidad Corporación Santamaría):
 *  · Botón flotante tipo calculadora, grafito con acento amarillo y esquina cortada.
 *  · Panel que entra desde abajo (spring rápido); tarjeta de tasa independiente
 *    que entra desde la derecha hacia la esquina superior derecha.
 *  · Sin blur de fondo. Sin logo/título: los nombres viven en las pestañas
 *    "Cambio" y "Calculadora".
 *  · Convertidor de dos celdas unidas con banderas, editable en ambos sentidos,
 *    botón central ⇄ que invierte el orden (Bs arriba o abajo).
 *  · Calculadora de mano: historial en "persiana" que se despliega sobre el
 *    teclado; teclas con esquina cortada; acentos amarillos de la marca.
 *  · La advertencia de respaldo (bcv.today / CC BY 4.0) se resume en un punto
 *    amarillo de la tarjeta de tasa; al pulsarlo se despliega el texto completo.
 * Exporta CurrencyProvider, CurrencyValue y useCurrency (chip del topbar).
 */
import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {motion,AnimatePresence,useReducedMotion} from 'motion/react';
import {BCV_SOURCE,calculate,caracasDate,convertCurrency,parseAmount,selectRate,validRate,type BcvRate} from '@/lib/exchange';
import './currency-tools.css';
const RATE_KEY='cs_bcv_verified_v1',VIEW_KEY='cs_currency_equivalents',HIST_KEY='cs_calc_history_v1';
const Context=createContext<{rate:BcvRate|null;show:boolean;warning:string}>({rate:null,show:false,warning:''});
export function useCurrency(){return useContext(Context);}
const format=(n:number,digits=2)=>new Intl.NumberFormat('es-VE',{minimumFractionDigits:digits,maximumFractionDigits:8}).format(n);
const fmtInput=(n:number)=>new Intl.NumberFormat('es-VE',{maximumFractionDigits:8}).format(n);
const displayDate=(s:string)=>s.split('-').reverse().join('/');
interface CalcEntry{expr:string;result:number;at:string}

/* Iconos y banderas (Windows/Chrome no muestra emojis de bandera: SVG inline). */
const CalcIcon=()=>(<svg viewBox="0 0 24 24" width="27" height="27" aria-hidden="true" fill="none"><rect x="4.2" y="2.8" width="15.6" height="18.4" rx="2.6" stroke="currentColor" strokeWidth="1.7"/><rect x="7.1" y="5.5" width="9.8" height="4.3" rx="1" fill="#f6b40e"/><g fill="currentColor">{[[7.6,12.6],[10.8,12.6],[14,12.6],[17,12.6],[7.6,15.4],[10.8,15.4],[14,15.4],[17,15.4],[7.6,18.2],[10.8,18.2],[14,18.2]].map(([x,y],i)=><rect key={i} x={x-1.1} y={y-1.05} width="2.2" height="2.1" rx=".6"/>)}</g><rect x="15.9" y="17.1" width="2.3" height="3.3" rx=".7" fill="#f6b40e"/></svg>);
const SwapIcon=()=>(<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"><path d="M7 16.5V4.5"/><path d="M3.8 7.7 7 4.5l3.2 3.2"/><path d="M17 7.5v12"/><path d="M13.8 16.3l3.2 3.2 3.2-3.2"/></svg>);
const ChevronIcon=()=>(<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6"/></svg>);
const FlagVE=()=>(<svg className="cell-flag" viewBox="0 0 24 17" aria-hidden="true"><rect width="24" height="17" fill="#fcd116"/><rect y="5.67" width="24" height="5.66" fill="#003893"/><rect y="11.33" width="24" height="5.67" fill="#cf142b"/><g fill="#fff">{[6.5,9,11.5,14,17].map((x,i)=><circle key={i} cx={x} cy={4.7} r=".85"/>)}</g><rect width="24" height="17" fill="none" stroke="rgba(0,0,0,.22)"/></svg>);
const FlagUS=()=>(<svg className="cell-flag" viewBox="0 0 24 17" aria-hidden="true"><rect width="24" height="17" fill="#fff"/><g fill="#b22234">{[1,3,5,7,9,11].map(i=><rect key={i} y={i*17/13} width="24" height={17/13}/>)}</g><rect width="10.4" height={17*7/13} fill="#3c3b6e"/><rect width="24" height="17" fill="none" stroke="rgba(0,0,0,.22)"/></svg>);

export function CurrencyProvider({children}:{children:ReactNode}){
 const [rates,setRates]=useState<BcvRate[]>([]),[show,setShow]=useState(true),[warning,setWarning]=useState(''),[loading,setLoading]=useState(false),[open,setOpen]=useState(false),[today,setToday]=useState(caracasDate());
 const running=useRef(false);
 const refresh=useCallback(async()=>{if(running.current)return;running.current=true;setLoading(true);setToday(caracasDate());
  try{const response=await fetch('/api/bcv',{cache:'no-store',signal:AbortSignal.timeout(16000)}),data=await response.json();
   if(!Array.isArray(data.rates)||!data.rates.length)throw Error('No se pudo verificar la tasa BCV.');
   const received:BcvRate[]=data.rates.filter(validRate);if(!received.length)throw Error('No se pudo verificar la tasa BCV.');
   setRates(old=>{const next=[...old.filter(r=>!received.some(n=>n.valueDate===r.valueDate)),...received].sort((a,b)=>a.valueDate.localeCompare(b.valueDate)).slice(-40);try{localStorage.setItem(RATE_KEY,JSON.stringify(next));}catch{}return next;});setWarning(data.warning||'');
  }catch{setWarning('Actualización pendiente. La última tasa guardada conserva su fecha; no se confirma como una consulta nueva.');}
  finally{running.current=false;setLoading(false);}
 },[]);
 useEffect(()=>{try{const stored=JSON.parse(localStorage.getItem(RATE_KEY)||'[]');if(Array.isArray(stored))setRates(stored.filter(validRate));setShow(localStorage.getItem(VIEW_KEY)!=='false');}catch{}void refresh();const timer=setInterval(()=>void refresh(),300000);const focus=()=>void refresh();window.addEventListener('focus',focus);return()=>{clearInterval(timer);window.removeEventListener('focus',focus);};},[refresh]);
 const rate=selectRate(rates,today),future=rates.filter(r=>r.valueDate>today).sort((a,b)=>a.valueDate.localeCompare(b.valueDate))[0];
 const reduceMotion=useReducedMotion();
 return <Context.Provider value={{rate,show,warning}}>{children}
  <div className="currency-dock no-print">
   <motion.button className="currency-trigger" onClick={()=>setOpen(o=>!o)} aria-haspopup="dialog" aria-expanded={open} aria-label="Abrir cambio y calculadora" title="Cambio y calculadora"
    initial={reduceMotion?false:{opacity:0,scale:.7}} animate={{opacity:1,scale:1}} transition={{duration:.3,ease:'easeOut'}}
    whileHover={reduceMotion?undefined:{scale:1.07}} whileTap={reduceMotion?undefined:{scale:.93}}>
    <CalcIcon/>
   </motion.button>
  </div>
  {/* Portal por FUERA y AnimatePresence por DENTRO: patrón correcto para motion reciente. */}
  {createPortal(
   <AnimatePresence>
    {open&&<ToolsDialog key="tools" rate={rate} future={future} warning={warning} loading={loading} show={show} onShow={value=>{setShow(value);try{localStorage.setItem(VIEW_KEY,String(value));}catch{}}} onRefresh={refresh} onClose={()=>setOpen(false)}/>}
   </AnimatePresence>
  ,document.body)}
 </Context.Provider>;
}
/** Display-only equivalence. The persisted amount and historic FX rate remain untouched. */
const formatoEquivalencia=new Intl.NumberFormat('es-VE',{minimumFractionDigits:2,maximumFractionDigits:2});
export function CurrencyValue({amount,currency='VES',children,compact}:{amount:number|string|undefined|null;currency?:'VES'|'USD';children:ReactNode;compact?:boolean}){const {rate,show,warning}=useContext(Context),n=typeof amount==='number'?amount:Number(amount);if(!show||!rate||!Number.isFinite(n)||amount==null||amount==='')return <>{children}</>;let value:number;try{value=convertCurrency(n,currency,rate.rate);}catch{return <>{children}</>;}
 const nota=`Equivalencia de consulta: ${rate.rate} Bs/USD, vigencia ${displayDate(rate.valueDate)}. ${warning?'Actualización pendiente. ':''}No modifica el importe original.`,texto=`≈ ${currency==='VES'?'USD':'Bs'} ${formatoEquivalencia.format(value)} · ${displayDate(rate.valueDate)}${warning?' · pendiente':''}`;
 // `compact` (tablas densas): la equivalencia va en el tooltip y la fila conserva su altura.
 return compact?<span className="currency-value" title={`${texto} — ${nota}`}>{children}</span>:<span className="currency-value">{children}<small className="currency-equivalent" title={nota}>{texto}</small></span>;}

/** Tarjeta de tasa del día: elemento independiente en la esquina superior derecha. */
function RateCard({rate,future,warning,loading,onRefresh}:{rate:BcvRate|null;future?:BcvRate;warning:string;loading:boolean;onRefresh:()=>Promise<void>}){
 const reduceMotion=useReducedMotion();
 const [warnOpen,setWarnOpen]=useState(false);
 return <motion.aside className="rate-card no-print" aria-label="Tasa del día"
  initial={reduceMotion?false:{opacity:0,x:80}} animate={{opacity:1,x:0}} exit={reduceMotion?{opacity:0}:{opacity:0,x:80}}
  transition={{type:'spring',stiffness:330,damping:27,delay:.12}}>
  {warning&&<button className="rate-dot" aria-label="Ver detalle de la fuente" aria-expanded={warnOpen} onClick={()=>setWarnOpen(o=>!o)}/>}
  <AnimatePresence>{warnOpen&&warning&&<motion.p className="rate-warn" role="status" initial={{opacity:0,y:-6}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-6}} transition={{duration:.15}}>{warning}</motion.p>}</AnimatePresence>
  <small>DÓLAR OFICIAL BCV</small>
  <strong>{rate?`${format(Number(rate.rate))} Bs`:'Sin tasa verificada'}</strong>
  {rate&&<span className="rate-meta">Vigencia {displayDate(rate.valueDate)} · Consulta {new Date(rate.checkedAt).toLocaleString('es-VE',{timeZone:'America/Caracas',day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'})}</span>}
  {rate&&<span className="rate-fuente">{rate.source===BCV_SOURCE?'Fuente: bcv.org.ve (oficial)':'Fuente: bcv.today · respaldo (CC BY 4.0)'}</span>}
  {future&&<span className="rate-future">Publicada para {displayDate(future.valueDate)}: {format(Number(future.rate))} Bs</span>}
  <div className="rate-actions">
   <button disabled={loading} onClick={()=>void onRefresh()}>{loading?'Consultando…':'Actualizar'}</button>
   <a href={BCV_SOURCE} target="_blank" rel="noreferrer">BCV ↗</a>
  </div>
 </motion.aside>;
}

function ToolsDialog({rate,future,warning,loading,show,onShow,onRefresh,onClose}:{rate:BcvRate|null;future?:BcvRate;warning:string;loading:boolean;show:boolean;onShow:(v:boolean)=>void;onRefresh:()=>Promise<void>;onClose:()=>void}){
 const panel=useRef<HTMLDivElement>(null);
 const [tab,setTab]=useState<'cambio'|'calc'>('cambio');
 const reduceMotion=useReducedMotion();
 const rateNum=rate?Number(rate.rate):NaN;
 // Convertidor de dos celdas: arriba = moneda origen (from), abajo = destino.
 const [from,setFrom]=useState<'USD'|'VES'>('USD');
 const [topVal,setTopVal]=useState('1');
 const [botVal,setBotVal]=useState('');
 const [copied,setCopied]=useState(false);
 // Al llegar o cambiar la tasa, recalcula la celda inferior.
 useEffect(()=>{const n=parseAmount(topVal);if(n!==null&&Number.isFinite(rateNum)&&rateNum>0)setBotVal(fmtInput(from==='USD'?n*rateNum:n/rateNum));
  // eslint-disable-next-line react-hooks/exhaustive-deps
 },[rateNum]);
 function topChange(v:string){setTopVal(v);const n=parseAmount(v);setBotVal(n!==null&&Number.isFinite(rateNum)&&rateNum>0?fmtInput(from==='USD'?n*rateNum:n/rateNum):'');setCopied(false);}
 function botChange(v:string){setBotVal(v);const n=parseAmount(v);setTopVal(n!==null&&Number.isFinite(rateNum)&&rateNum>0?fmtInput(from==='VES'?n*rateNum:n/rateNum):'');setCopied(false);}
 function swap(){const nf:'USD'|'VES'=from==='USD'?'VES':'USD';setFrom(nf);const t=topVal;setTopVal(botVal||topVal);setBotVal(t);setCopied(false);}
 // Calculadora de mano.
 const [expression,setExpression]=useState(''),[answer,setAnswer]=useState<number|null>(null),[error,setError]=useState(''),[history,setHistory]=useState<CalcEntry[]>([]),[shutter,setShutter]=useState(false);
 useEffect(()=>{try{const stored=JSON.parse(localStorage.getItem(HIST_KEY)||'[]');if(Array.isArray(stored))setHistory(stored.filter((e:CalcEntry)=>e&&typeof e.expr==='string'&&Number.isFinite(Number(e.result))).slice(0,12));}catch{}},[]);
 useEffect(()=>{const previous=document.activeElement as HTMLElement|null;panel.current?.querySelector<HTMLButtonElement>('button')?.focus();const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();onClose();}if(e.key==='Tab'){const items=panel.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,a[href]');if(!items?.length)return;const first=items[0],last=items[items.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}};document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);previous?.focus();};},[onClose]);
 function persistHistory(entries:CalcEntry[]){setHistory(entries);try{localStorage.setItem(HIST_KEY,JSON.stringify(entries));}catch{}}
 function addHistory(expr:string,value:number){persistHistory([{expr,result:value,at:new Date().toISOString()},...history.filter(e=>e.expr!==expr)].slice(0,12));}
 function solve(){try{const value=calculate(expression);setAnswer(value);setError('');if(expression.trim())addHistory(expression.trim(),value);}catch(e){setAnswer(null);setError((e as Error).message);}}
 function pressKey(k:string){if(k==='C'){setExpression('');setAnswer(null);setError('');}else if(k==='⌫'){setExpression(v=>v.slice(0,-1));setAnswer(null);setError('');}else if(k==='='){solve();}else{setExpression(v=>v+(k==='−'?'-':k));setAnswer(null);setError('');}}
 const currencyTop=from,currencyBot: 'USD'|'VES'=from==='USD'?'VES':'USD';
 return <motion.div className="currency-backdrop no-print" initial={reduceMotion?false:{opacity:0}} animate={{opacity:1}} exit={reduceMotion?{opacity:0}:{opacity:0}} transition={{duration:0.16}} onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
  <motion.div className="currency-panel" role="dialog" aria-modal="true" aria-label="Cambio y calculadora" ref={panel}
   initial={reduceMotion?false:{opacity:0,y:100,scale:.96}} animate={{opacity:1,y:0,scale:1}} exit={reduceMotion?{opacity:0}:{opacity:0,y:80,scale:.97}}
   transition={{type:'spring',stiffness:440,damping:34}}>
   <div className="panel-top">
    <nav className="panel-tabs" aria-label="Herramienta">
     <button aria-pressed={tab==='cambio'} onClick={()=>setTab('cambio')}>Cambio</button>
     <button aria-pressed={tab==='calc'} onClick={()=>setTab('calc')}>Calculadora</button>
    </nav>
    <button className="panel-close" aria-label="Cerrar herramientas" onClick={onClose}>×</button>
   </div>
   {tab==='cambio'?<section className="conv">
    <div className="conv-box">
     <label className="conv-cell">
      <span className="conv-tag">{currencyTop==='USD'?<FlagUS/>:<FlagVE/>}<b>{currencyTop==='USD'?'USD':'Bs'}</b><small>{currencyTop==='USD'?'Dólares':'Bolívares'}</small></span>
      <input inputMode="decimal" value={topVal} onChange={e=>topChange(e.target.value)} placeholder="0" aria-label={`Importe en ${currencyTop==='USD'?'dólares':'bolívares'}`}/>
     </label>
     <motion.button className="conv-swap" onClick={swap} aria-label="Invertir conversión" title="Invertir conversión"
      whileTap={reduceMotion?undefined:{scale:.85,rotate:180}}>
      <SwapIcon/>
     </motion.button>
     <label className="conv-cell conv-cell-out">
      <span className="conv-tag">{currencyBot==='USD'?<FlagUS/>:<FlagVE/>}<b>{currencyBot==='USD'?'USD':'Bs'}</b><small>{currencyBot==='USD'?'Dólares':'Bolívares'}</small></span>
      <input inputMode="decimal" value={botVal} onChange={e=>botChange(e.target.value)} placeholder="0" aria-label={`Importe en ${currencyBot==='USD'?'dólares':'bolívares'}`}/>
     </label>
    </div>
    {rate&&<p className="conv-rate">Tipo de cambio: 1 USD = {format(Number(rate.rate))} Bs · vigente desde {displayDate(rate.valueDate)}</p>}
    <div className="conv-actions">
     <button disabled={!botVal||!parseAmount(botVal)} onClick={async()=>{try{await navigator.clipboard.writeText(botVal);setCopied(true);}catch{setCopied(false);}}}>{copied?'Copiado':'Copiar resultado'}</button>
     <label className="currency-check"><input type="checkbox" checked={show} onChange={e=>onShow(e.target.checked)}/>Equivalencias en los importes</label>
    </div>
    <p className="currency-help">Equivalencias de consulta a la tasa indicada. Los registros y sus tasas históricas se conservan.</p>
   </section>
   :<section className="calc">
    <div className="calc-display" aria-live="polite">
     <span className="calc-expr">{expression||'0'}</span>
     <strong className="calc-result">{answer===null?'—':format(answer,0)}</strong>
     {error&&<p role="alert" className="calc-error">{error}</p>}
    </div>
    <div className="calc-shutter-row">
     <button className="calc-shutter" aria-expanded={shutter} onClick={()=>setShutter(o=>!o)}>
      <span className="calc-grip" aria-hidden="true"/><small>Historial ({history.length})</small><span className="calc-chevron"><ChevronIcon/></span>
     </button>
     {history.length>0&&<button className="calc-clear" onClick={()=>persistHistory([])}>Borrar</button>}
    </div>
    <motion.div className="calc-history" initial={false} animate={{height:shutter?'auto':46}} transition={{duration:.26,ease:'easeOut'}} style={{overflow:'hidden'}}>
     {history.length===0?<p className="calc-empty">Sin operaciones todavía. Las que hagas aparecerán aquí.</p>:
      <ul>{history.map(h=><li key={h.at}><button onClick={()=>{setExpression(h.expr);setAnswer(null);setError('');}} title="Volver a usar esta operación"><b>{h.expr}</b><span>= {format(h.result,0)}</span></button></li>)}</ul>}
    </motion.div>
    <div className="calc-keys">
     {['7','8','9','÷','4','5','6','×','1','2','3','−','0',',','(',')','C','⌫','+','='].map(k=>{
      const cls=k==='='?'accent':k==='C'?'danger':(k==='÷'||k==='×'||k==='−'||k==='+'||k==='('||k===')'||k==='⌫')?'op':'';
      return <button key={k} className={cls} onClick={()=>pressKey(k)}>{k}</button>;})}
    </div>
   </section>}
  </motion.div>
  <RateCard rate={rate} future={future} warning={warning} loading={loading} onRefresh={onRefresh}/>
 </motion.div>;
}
