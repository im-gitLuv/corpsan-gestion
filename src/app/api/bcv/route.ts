import { NextResponse } from 'next/server';
import { BACKUP_SOURCE, BCV_SOURCE, parseBcvHtml, parseBcvTodayJson, selectRate, validRate, type BcvRate } from '@/lib/exchange';
export const runtime='nodejs';
export const dynamic='force-dynamic';

/**
 * F1 — Persistencia de la tasa BCV en la pestaña TASAS_BCV (Google Sheets).
 *
 * Flujo de cada actualización:
 *  1. Fuente primaria: HTML oficial del BCV (parser verificado).
 *  2. Si el BCV no responde → respaldo bcv.today (CC BY 4.0, se cita la fuente).
 *  3. La tasa obtenida se persiste vía Apps Script (action=tasa_put, protegido
 *     por TASA_PUT_KEY) que escribe SOLO si hay fecha nueva o tasa corregida.
 *  4. El historial se recarga desde TASAS_BCV, de modo que un arranque frío de
 *     Vercel (memoria vacía) recupera todo el histórico guardado.
 *
 * Variables de entorno (Vercel → Project Settings → Environment Variables):
 *  APPS_SCRIPT_URL  → URL /exec del Web App (la misma que usa el navegador).
 *  TASA_PUT_KEY     → clave secreta, idéntica a la propiedad del script.
 * Si no están configuradas, el endpoint sigue funcionando en memoria (como antes).
 */
const BACKEND_URL = process.env.APPS_SCRIPT_URL || '';
const TASA_KEY = process.env.TASA_PUT_KEY || '';
const MAX_HISTORY = 40;

let history:BcvRate[]=[];
let lastAttempt=0;
let lastWarning='';
let pending:Promise<{rates:BcvRate[];warning:string}>|null=null;

async function fetchBcvPrimary():Promise<BcvRate>{
 const response=await fetch(BCV_SOURCE,{signal:AbortSignal.timeout(12000),cache:'no-store',headers:{Accept:'text/html','User-Agent':'CorpSan/1.0 (consulta tipo de cambio BCV)'}});
 if(!response.ok)throw new Error('BCV no disponible');
 const html=await response.text();
 if(html.length>2_000_000)throw new Error('Respuesta inesperada');
 return parseBcvHtml(html);
}

async function fetchBcvBackup():Promise<BcvRate>{
 const response=await fetch('https://bcv.today/api/v1/rate.json',{signal:AbortSignal.timeout(10000),cache:'no-store',headers:{Accept:'application/json','User-Agent':'CorpSan/1.0 (respaldo tasa BCV; datos bcv.today bajo CC BY 4.0)'}});
 if(!response.ok)throw new Error('Respaldo bcv.today no disponible');
 return parseBcvTodayJson(await response.json());
}

/** Persiste la tasa (si hay) y devuelve el historial guardado en TASAS_BCV; null si no hay backend. */
async function backendTasas(quote:BcvRate|null):Promise<BcvRate[]|null>{
 if(!BACKEND_URL||!TASA_KEY)return null;
 try{
  if(quote){
   const oficial=quote.source===BCV_SOURCE;
   const putResponse=await fetch(BACKEND_URL,{method:'POST',redirect:'follow',signal:AbortSignal.timeout(15000),headers:{'Content-Type':'application/json'},body:JSON.stringify({
    action:'tasa_put',clave:TASA_KEY,tasa:quote.rate,fecha_vigencia:quote.valueDate,
    fuente:oficial?'bcv.org.ve':'bcv.today',consultado_en:quote.checkedAt,
    estado:oficial?'verificada':'respaldo',usuario:'cron-vercel'})});
   try{
    const put=await putResponse.json() as {ok?:boolean;msg?:string};
    if(!put?.ok)console.warn('[api/bcv] tasa_put rechazado:',put?.msg||'respuesta sin ok');
   }catch{/* respuesta no JSON: se registra en la siguiente lectura */}
  }
  const response=await fetch(BACKEND_URL,{method:'POST',redirect:'follow',cache:'no-store',signal:AbortSignal.timeout(15000),headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'tasa_list'})});
  const data=await response.json() as {ok?:boolean;tasas?:Array<{tasa:unknown;fecha_vigencia:unknown;fuente:unknown;consultado_en:unknown}>};
  if(!data?.ok||!Array.isArray(data.tasas))return null;
  return data.tasas.map(t=>({rate:String(t.tasa),valueDate:String(t.fecha_vigencia),checkedAt:String(t.consultado_en||''),source:t.fuente==='bcv.today'?BACKUP_SOURCE:BCV_SOURCE})).filter(validRate);
 }catch{return null;}
}

/** Conserva una entrada por fecha: gana la oficial; a igualdad, la consulta más reciente. */
function mergeRates(base:BcvRate[],quote:BcvRate):BcvRate[]{
 const restantes=base.filter(r=>r.valueDate!==quote.valueDate);
 const anterior=base.find(r=>r.valueDate===quote.valueDate);
 const gana=anterior&&anterior.source===BCV_SOURCE&&quote.source!==BCV_SOURCE?anterior:
  (!anterior||Date.parse(quote.checkedAt)>=Date.parse(anterior.checkedAt)||quote.source===BCV_SOURCE)?quote:anterior;
 return [...restantes,gana].sort((a,b)=>a.valueDate.localeCompare(b.valueDate)).slice(-MAX_HISTORY);
}

async function refresh(){
 let warning='';
 let quote:BcvRate|null=null;
 try{quote=await fetchBcvPrimary();}
 catch{
  try{quote=await fetchBcvBackup();warning='BCV no disponible: se usó el respaldo bcv.today (CC BY 4.0). La tasa queda marcada como respaldo hasta la próxima verificación oficial.';}
  catch{warning='No se pudo verificar la publicación del BCV. Se conserva la última consulta disponible con su fecha.';}
 }
 // Persistencia + recuperación del histórico desde Sheets (sobrevive arranques fríos).
 const stored=await backendTasas(quote);
 const base=stored&&stored.length?stored:history;
 if(quote)history=mergeRates(base,quote);
 else if(stored&&stored.length)history=stored.slice(-MAX_HISTORY);
 lastAttempt=Date.now();lastWarning=warning;
 return {rates:history,warning};
}

export async function GET(){
 if(!pending&&(Date.now()-lastAttempt>300000||lastAttempt===0))pending=refresh().finally(()=>{pending=null;});
 const result=await(pending??Promise.resolve({rates:history,warning:lastWarning}));
 const active=selectRate(result.rates);
 return NextResponse.json({
  ...result,
  active,
  source:BCV_SOURCE,
  backup:BACKUP_SOURCE,
  verificada:!!active&&active.source===BCV_SOURCE,
  persistencia:Boolean(BACKEND_URL&&TASA_KEY)
 },{status:result.rates.length?200:503,headers:{'Cache-Control':'no-store'}});
} 