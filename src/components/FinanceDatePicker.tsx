"use client";
import {useEffect,useId,useRef,useState} from 'react';
import {MonthPicker} from './MonthPicker';
import {finMes,inicioSemana,moverFecha} from '@/lib/finanzas';

export default function FinanceDatePicker({value,onChange,min,max,label}:{value:string;onChange:(value:string)=>void;min?:string;max?:string;label:string}){
 const [open,setOpen]=useState(false),[month,setMonth]=useState(value.slice(0,7)),root=useRef<HTMLDivElement>(null),button=useRef<HTMLButtonElement>(null),id=useId();
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false);};document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside);},[open]);
 const start=inicioSemana(month+'-01'),days=Array.from({length:42},(_,i)=>moverFecha(start,i));
 return <div className="fin-date-picker" ref={root} onKeyDown={e=>{if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();setOpen(false);button.current?.focus();}}} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setOpen(false);}}>
  <button type="button" className="fin-date-trigger" ref={button} aria-label={label+': '+value} aria-expanded={open} aria-haspopup="dialog" aria-controls={id} onClick={()=>{setMonth(value.slice(0,7));setOpen(!open);}}>{value.split('-').reverse().join('/')}<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18"/></svg></button>
  {open&&<div className="fin-date-popup" id={id} role="dialog" aria-label={'Elegir '+label.toLowerCase()}>
   <div className="fin-date-header"><button type="button" aria-label="Mes anterior" onClick={()=>setMonth(moverFecha(month+'-01',-1).slice(0,7))}>‹</button><MonthPicker value={month} onChange={setMonth}/><button type="button" aria-label="Mes siguiente" onClick={()=>setMonth(moverFecha(finMes(month),1).slice(0,7))}>›</button></div>
   <div className="fin-date-grid">{['S','D','L','M','M','J','V'].map((d,i)=><span key={i} aria-hidden="true">{d}</span>)}{days.map(day=><button type="button" key={day} aria-label={day} aria-pressed={day===value} className={day.slice(0,7)===month?'':'outside'} disabled={!!((min&&day<min)||(max&&day>max))} onClick={()=>{onChange(day);setOpen(false);button.current?.focus();}}>{Number(day.slice(8))}</button>)}</div>
  </div>}
 </div>;
}
