"use client";
import {Children,isValidElement,useEffect,useId,useLayoutEffect,useRef,useState,type ReactNode,type SelectHTMLAttributes} from 'react';
import {createPortal} from 'react-dom';
import {AccountOptions} from './BankAccounts';

type Choice={value:string;label:string;disabled:boolean;group?:string};
function choices(children:ReactNode,group?:string):Choice[]{
 return Children.toArray(children).flatMap(node=>{
  if(!isValidElement<{value?:string;children?:ReactNode;label?:string;disabled?:boolean;accounts?:Parameters<typeof AccountOptions>[0]['accounts']}>(node))return [];
  if(node.type===AccountOptions)return choices(AccountOptions({accounts:node.props.accounts||[]}),group);
  if(node.type==='option')return [{value:String(node.props.value??node.props.children??''),label:Children.toArray(node.props.children).join(''),disabled:!!node.props.disabled,group}];
  return choices(node.props.children,node.type==='optgroup'?node.props.label:group);
 });
}

/** Opciones dentro de la página: no depende de las ventanas nativas del navegador. */
export default function FinanceSelect({children,value,onChange,disabled,id:providedId,...props}:SelectHTMLAttributes<HTMLSelectElement>){
 const items=choices(children),selected=items.findIndex(o=>o.value===String(value??''));
 const [open,setOpen]=useState(false),[active,setActive]=useState(0),[label,setLabel]=useState(''),[position,setPosition]=useState({left:0,top:0,width:0,height:300});
 const trigger=useRef<HTMLButtonElement>(null),popup=useRef<HTMLDivElement>(null),search=useRef({text:'',at:0}),id=useId(),listId=id+'-options';
 useLayoutEffect(()=>{const parent=trigger.current?.closest('label');setLabel(parent?Array.from(parent.childNodes).filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim():'');},[]);
 function close(){setOpen(false);trigger.current?.focus();}
 function choose(index:number){const item=items[index];if(!item||item.disabled)return;onChange?.({target:{value:item.value},currentTarget:{value:item.value}} as React.ChangeEvent<HTMLSelectElement>);close();}
 function move(delta:number){let next=active;for(let i=0;i<items.length;i++){next=(next+delta+items.length)%items.length;if(!items[next].disabled){setActive(next);break;}}}
 useLayoutEffect(()=>{
  if(!open)return;
  const place=()=>{const r=trigger.current!.getBoundingClientRect(),space=window.innerHeight-r.bottom-12,height=Math.min(320,Math.max(space, r.top-12)),up=space<180&&r.top>space;setPosition({left:Math.max(8,Math.min(r.left,window.innerWidth-Math.min(r.width,window.innerWidth-16)-8)),top:up?Math.max(8,r.top-height-4):r.bottom+4,width:Math.min(r.width,window.innerWidth-16),height});};
  place();window.addEventListener('resize',place);window.addEventListener('scroll',place,true);
  return()=>{window.removeEventListener('resize',place);window.removeEventListener('scroll',place,true);};
 },[open]);
 useEffect(()=>{if(!open)return;const outside=(e:PointerEvent)=>{if(!trigger.current?.contains(e.target as Node)&&!popup.current?.contains(e.target as Node))setOpen(false);};document.addEventListener('pointerdown',outside);return()=>document.removeEventListener('pointerdown',outside);},[open]);
 useEffect(()=>{if(open)popup.current?.querySelector<HTMLElement>('[data-active=true]')?.scrollIntoView({block:'nearest'});},[active,open]);
 return <div className="fin-choice">
  <button type="button" id={providedId} ref={trigger} className="fin-choice-trigger" title={items[selected]?.label} role="combobox" aria-label={props['aria-label']||label} aria-expanded={open} aria-controls={listId} aria-haspopup="listbox" aria-activedescendant={open?id+'-'+active:undefined} disabled={disabled}
   onClick={()=>{setActive(Math.max(0,selected));setOpen(!open);}}
   onKeyDown={e=>{
    if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();close();return;}
    if(e.key==='Tab'){setOpen(false);return;}
    if(['ArrowDown','ArrowUp','Home','End','Enter',' '].includes(e.key)){
     e.preventDefault();if(!open){setOpen(true);setActive(Math.max(0,selected));return;}
     if(e.key==='ArrowDown'||e.key==='ArrowUp')move(e.key==='ArrowDown'?1:-1);
     else if(e.key==='Home')setActive(Math.max(0,items.findIndex(o=>!o.disabled)));
     else if(e.key==='End')setActive(items.findLastIndex(o=>!o.disabled));
     else choose(active);return;
    }
    if(e.key.length===1&&!e.ctrlKey&&!e.metaKey){e.preventDefault();const now=Date.now();search.current={text:(now-search.current.at<700?search.current.text:'')+e.key.toLocaleLowerCase(),at:now};const index=items.findIndex(o=>!o.disabled&&o.label.toLocaleLowerCase().startsWith(search.current.text));if(index>=0){setOpen(true);setActive(index);}}
   }}><span>{items[selected]?.label||'Seleccionar'}</span><svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m7 10 5 5 5-5"/></svg></button>
  {open&&createPortal(<div ref={popup} id={listId} role="listbox" aria-label={props['aria-label']||label} className="fin-choice-options" style={{position:'fixed',left:position.left,top:position.top,width:position.width,maxHeight:position.height}}>
   {items.map((item,index)=><div key={index}>{item.group!==items[index-1]?.group&&item.group&&<div className="fin-choice-group">{item.group}</div>}<div id={id+'-'+index} role="option" aria-selected={index===selected} aria-disabled={item.disabled||undefined} data-active={index===active} className="fin-choice-option" onPointerDown={e=>e.preventDefault()} onPointerMove={()=>setActive(index)} onClick={()=>choose(index)}>{item.label}</div></div>)}
   {!items.length&&<p>Sin opciones disponibles</p>}
  </div>,trigger.current?.closest('dialog')||document.body)}
 </div>;
}
