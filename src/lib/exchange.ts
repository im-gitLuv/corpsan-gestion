export interface BcvRate { rate: string; valueDate: string; checkedAt: string; source: string }
/** Fuente primaria: publicación oficial del BCV. */
export const BCV_SOURCE = 'https://www.bcv.org.ve/';
/** Fuente de respaldo (solo si el BCV no responde). Datos bajo CC BY 4.0 — se cita la fuente. */
export const BACKUP_SOURCE = 'https://bcv.today/';
/** Únicas fuentes aceptadas para una tasa verificada. */
export const RATE_SOURCES: readonly string[] = [BCV_SOURCE, BACKUP_SOURCE];
export function caracasDate(now = new Date()): string { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas', year:'numeric',month:'2-digit',day:'2-digit' }).format(now); }
export function validRate(value: unknown): value is BcvRate {
 const r=value as BcvRate;
 const date=r?.valueDate?new Date(r.valueDate+'T12:00:00Z'):null;
 return !!r && RATE_SOURCES.includes(r.source) && /^\d+(?:\.\d+)?$/.test(r.rate) && Number.isFinite(Number(r.rate)) && Number(r.rate)>0 && /^\d{4}-\d{2}-\d{2}$/.test(r.valueDate) && !!date && Number.isFinite(date.getTime()) && date.toISOString().slice(0,10)===r.valueDate && Number.isFinite(Date.parse(r.checkedAt));
}
/** true si la tasa proviene de la publicación oficial del BCV (no del respaldo). */
export function isVerified(r: BcvRate|null|undefined): boolean { return !!r && r.source===BCV_SOURCE; }
export function selectRate(rates: BcvRate[], today=caracasDate()): BcvRate|null { return rates.filter(r=>validRate(r)&&r.valueDate<=today).sort((a,b)=>b.valueDate.localeCompare(a.valueDate)||b.checkedAt.localeCompare(a.checkedAt))[0]??null; }
/** Preserve the decimal string published by BCV, including all its digits. */
export function parseBcvHtml(html:string, checkedAt=new Date().toISOString()): BcvRate {
 const section=html.match(/id\s*=\s*["']dolar["'][\s\S]*?<strong[^>]*>([\s\S]*?)<\/strong>/i);
 const raw=section?.[1].replace(/<[^>]*>/g,'').replace(/&nbsp;|&#160;|\s/g,'');
 const dateTag=html.match(/<[^>]*class\s*=\s*["'][^"']*date-display-single[^"']*["'][^>]*>/i)?.[0];
 const valueDate=dateTag?.match(/(?:content|datetime)\s*=\s*["'](\d{4}-\d{2}-\d{2})/i)?.[1];
 if(!raw || !/^\d{1,3}(?:\.\d{3})*,\d+$|^\d+,\d+$/.test(raw) || !valueDate) throw new Error('El BCV no devolvió una tasa USD con fecha de vigencia verificable.');
 const result={rate:raw.replace(/\./g,'').replace(',','.'),valueDate,checkedAt,source:BCV_SOURCE};
 if(!validRate(result))throw new Error('La tasa o la fecha publicada no es válida.');
 return result;
}
/**
 * Respaldo (bcv.today, CC BY 4.0): JSON plano con USD y effective_date.
 * La tasa se conserva como texto exacto; la fecha puede estar publicada
 * por adelantado (el BCV anuncia la tasa antes de que entre en vigencia).
 */
export function parseBcvTodayJson(json:unknown, checkedAt=new Date().toISOString()): BcvRate {
 const data=json as {USD?:unknown; effective_date?:unknown} | null;
 const rate=data?.USD==null?'':String(data.USD).trim().replace(',','.');
 const valueDate=data?.effective_date==null?'':String(data.effective_date).trim();
 if(!/^\d+(\.\d+)?$/.test(rate)||Number(rate)<=0||!valueDate) throw new Error('El respaldo bcv.today no devolvió una tasa USD con fecha de vigencia.');
 const result={rate,valueDate,checkedAt,source:BACKUP_SOURCE};
 if(!validRate(result))throw new Error('La tasa del respaldo bcv.today no es válida.');
 return result;
}
export function convertCurrency(value:number, from:'VES'|'USD', rate:string):number { const n=Number(rate);if(!Number.isFinite(value)||!Number.isFinite(n)||n<=0)throw new Error('Importe o tasa inválidos');const result=from==='USD'?value*n:value/n;if(!Number.isFinite(result))throw new Error('El resultado excede el rango permitido');return result; }
export function parseAmount(raw:string):number|null {
 let s=raw.trim().replace(/\s/g,''); if(!s)return null;
 if(s.includes(',')&&s.includes('.')) { if(!/^[+-]?\d{1,3}(?:\.\d{3})*,\d+$/.test(s))return null;s=s.replace(/\./g,'').replace(',','.'); }
 else s=s.replace(',','.');
 if(!/^[+-]?\d+(?:\.\d*)?$/.test(s))return null;
 const n=Number(s);return Number.isFinite(n)?n:null;
}
/** A small arithmetic parser; never evaluates JavaScript. */
export function calculate(expression:string):number {
 const input=expression.replace(/\s/g,'').replace(/,/g,'.').replace(/×/g,'*').replace(/÷/g,'/');
 if(!input || input.length>200 || /[^\d.+\-*/()]/.test(input))throw new Error('Escribe una operación válida');
 let i=0,depth=0;
 function atom():number { if(++depth>30)throw new Error('Demasiados paréntesis');let n:number;
  if(input[i]==='+'||input[i]==='-'){const sign=input[i++];n=(sign==='-'?-1:1)*atom();}
  else if(input[i]==='('){i++;n=sum();if(input[i++]!==')')throw new Error('Falta cerrar un paréntesis');}
  else {const m=input.slice(i).match(/^(?:\d+(?:\.\d*)?|\.\d+)/);if(!m)throw new Error('Operación incompleta');i+=m[0].length;n=Number(m[0]);}depth--;return n; }
 function product():number {let n=atom();while(input[i]==='*'||input[i]==='/'){const op=input[i++],v=atom();if(op==='/'&&v===0)throw new Error('No se puede dividir entre cero');n=op==='*'?n*v:n/v;}return n;}
 function sum():number{let n=product();while(input[i]==='+'||input[i]==='-'){const op=input[i++],v=product();n=op==='+'?n+v:n-v;}return n;}
 const result=sum();if(i!==input.length||!Number.isFinite(result))throw new Error('Resultado inválido');return result;
}
