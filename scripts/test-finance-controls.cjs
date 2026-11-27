const fs=require('fs'),vm=require('vm'),ts=require('typescript'),assert=require('node:assert/strict'),React=require('react'),runtime=require('react/jsx-runtime');
let state=[],cursor=0,changed=[];
const hooks={...React,useState(initial){const i=cursor++;if(!(i in state))state[i]=typeof initial==='function'?initial():initial;return[state[i],v=>state[i]=typeof v==='function'?v(state[i]):v];},useRef:()=>({current:null}),useId:()=> 'control-test',useEffect(){},useLayoutEffect(){}};
const options=({accounts})=>runtime.jsx('optgroup',{label:'Cuentas',children:accounts.map(a=>runtime.jsx('option',{value:a.Cuenta,children:a.Banco},a.Cuenta))});
function load(file){const mod={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020}}).outputText,{exports:mod.exports,module:mod,document:{body:{}},console,require:n=>{
 if(n==='react')return hooks;if(n==='react/jsx-runtime')return runtime;
 if(n==='react-dom')return{createPortal:children=>children};
 if(n==='./BankAccounts')return{AccountOptions:options};
 if(n==='./MonthPicker')return{MonthPicker:'MonthPicker'};
 if(n==='@/lib/finanzas')return{finMes:p=>new Date(Date.UTC(Number(p.slice(0,4)),Number(p.slice(5)),0,12)).toISOString().slice(0,10),moverFecha:(v,n)=>shift(v,n),inicioSemana:v=>shift(v,-((new Date(v+'T12:00:00Z').getUTCDay()+1)%7))};
 throw Error(n);
 }});return mod.exports.default;}
function shift(value,n){const d=new Date(value+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);}
function nodes(node,p,out=[]){if(!node||typeof node!=='object')return out;if(Array.isArray(node)){node.forEach(n=>nodes(n,p,out));return out;}if(p(node))out.push(node);nodes(node.props?.children,p,out);return out;}
const Select=load('src/components/FinanceSelect.tsx');
const props={value:'b',onChange:e=>changed.push(e.target.value),'aria-label':'Cuenta',children:[runtime.jsx('option',{value:'',children:'Todas'}),runtime.jsx(options,{accounts:[{Cuenta:'a',Banco:'Banco A'},{Cuenta:'b',Banco:'Banco B'}]}),runtime.jsx('option',{value:'off',disabled:true,children:'Inhabilitada'})]};
const render=()=>{cursor=0;return Select(props);};
let tree=render(),trigger=()=>nodes(render(),n=>n.props.role==='combobox')[0];
assert.equal(trigger().props['aria-expanded'],false);trigger().props.onClick();
assert.equal(trigger().props['aria-expanded'],true);
let list=nodes(render(),n=>n.props.role==='option');assert.equal(list.length,4);assert.equal(list[2].props['aria-selected'],true);
list[1].props.onClick();assert.deepEqual(changed,['a']);assert.equal(trigger().props['aria-expanded'],false);
trigger().props.onClick();list=nodes(render(),n=>n.props.role==='option');list[3].props.onClick();assert.deepEqual(changed,['a']);
const key=key=>trigger().props.onKeyDown({key,preventDefault(){},stopPropagation(){}});
key('Home');key('Enter');assert.deepEqual(changed,['a','']);assert.equal(trigger().props['aria-expanded'],false);
key('ArrowDown');key('End');key('Enter');assert.deepEqual(changed,['a','','b']);
trigger().props.onClick();key('Escape');assert.equal(trigger().props['aria-expanded'],false);
trigger().props.onClick();key('Tab');assert.equal(trigger().props['aria-expanded'],false);
const DatePicker=load('src/components/FinanceDatePicker.tsx');state=[];cursor=0;
const dateProps={value:'2026-01-01',min:'2026-01-01',max:'2026-01-02',label:'Desde',onChange:v=>changed.push(v)};
const dateRender=()=>{cursor=0;return DatePicker(dateProps);};
nodes(dateRender(),n=>n.props.className==='fin-date-trigger')[0].props.onClick();
tree=dateRender();assert.equal(nodes(tree,n=>n.props.role==='dialog').length,1);
assert.equal(nodes(tree,n=>n.props['aria-label']==='2025-12-31')[0].props.disabled,true);
assert.equal(nodes(tree,n=>n.props['aria-label']==='2026-01-03')[0].props.disabled,true);
nodes(tree,n=>n.props['aria-label']==='2026-01-02')[0].props.onClick();assert.equal(changed.at(-1),'2026-01-02');
assert.equal(nodes(dateRender(),n=>n.props.role==='dialog').length,0);
console.log('PASS controles HTML: apertura, cuentas agrupadas, elección por clic, opciones deshabilitadas, teclado, Escape/Tab y calendario con límites sin ventanas nativas.');
