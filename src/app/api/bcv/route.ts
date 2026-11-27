import { NextResponse } from 'next/server';
import { BCV_SOURCE, parseBcvHtml, selectRate, type BcvRate } from '@/lib/exchange';
export const runtime='nodejs';
export const dynamic='force-dynamic';
let history:BcvRate[]=[];
let lastAttempt=0;
let lastWarning='';
let pending:Promise<{rates:BcvRate[];warning:string}>|null=null;
async function refresh(){
 let warning='';
 try {
  const response=await fetch(BCV_SOURCE,{signal:AbortSignal.timeout(12000),cache:'no-store',headers:{Accept:'text/html','User-Agent':'CorpSan/1.0 (consulta tipo de cambio BCV)'}});
  if(!response.ok)throw new Error('BCV no disponible');
  const html=await response.text();if(html.length>2_000_000)throw new Error('Respuesta inesperada');
  const quote=parseBcvHtml(html);
  history=[...history.filter(r=>r.valueDate!==quote.valueDate),quote].sort((a,b)=>a.valueDate.localeCompare(b.valueDate)).slice(-40);
 }catch{warning='No se pudo verificar la publicación del BCV. Se conserva la última consulta disponible con su fecha.';}
 lastAttempt=Date.now();lastWarning=warning;return {rates:history,warning};
}
export async function GET(){
 if(!pending&&(Date.now()-lastAttempt>300000||lastAttempt===0))pending=refresh().finally(()=>{pending=null;});
 const result=await(pending??Promise.resolve({rates:history,warning:lastWarning}));
 return NextResponse.json({...result,active:selectRate(result.rates),source:BCV_SOURCE},{status:result.rates.length?200:503,headers:{'Cache-Control':'no-store'}});
}
