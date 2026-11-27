const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
const account=(Cuenta,Titularidad)=>({Cuenta,Titularidad,Banco:Cuenta,SaldoInicial:100,FechaSaldoInicial:'2026-01-01',Moneda:'Bs'});
const move=(ID,Fecha,Cuenta,Tipo,Codigo,Metodo)=>({ID,Fecha,Cuenta,Tipo,Codigo,Metodo,Monto:10,Concepto:'Reparación',Contraparte:'José',Referencia:ID,Factura:'F1',Conciliado:'Pendiente'});
const data={cuentas:[account('P','Personal'),account('J','Jurídico')],movimientos:[move('one','2026-08-01','P','SALIDA','1000','PM'),move('two','2026-08-04','J','ENTRADA','2000','Transferencia'),move('three','2026-09-01','J','SALIDA','','Efectivo')],categorias:[{Codigo:'1000',Nombre:'Mantenimiento',Tipo:'SALIDA'},{Codigo:'2000',Nombre:'Venta',Tipo:'ENTRADA'}],ajustes:[],control:{FechaSaldoInicial:'2026-01-01',CorteHistorico:'2026-09-30',SaldoInicialGlobal:200}};
let state=[],index=0;
const hooks={useState(initial){const i=index++;if(!(i in state))state[i]=typeof initial==='function'?initial():initial;return[state[i],v=>{state[i]=typeof v==='function'?v(state[i]):v;}];},useMemo:f=>f(),useCallback:f=>f,useEffect(){},useLayoutEffect(){},useRef:v=>({current:v}),useId:()=> 'audit'};
const jsx=(type,props)=>({type,props:props||{}}),modules={};
function load(file){if(modules[file])return modules[file].exports;const mod={exports:{}};modules[file]=mod;
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020}}).outputText;
 vm.runInNewContext(code,{exports:mod.exports,module:mod,console,Date,Intl,URLSearchParams,require:n=>{
  if(n==='react')return hooks;if(n==='react/jsx-runtime')return{jsx,jsxs:jsx,Fragment:'fragment'};
  if(n==='motion/react')return{m:{div:'div'},useReducedMotion:()=>true};
  if(n==='next/navigation')return{useRouter:()=>({push(){}})};
  if(n==='next/link')return{default:'a'};
  if(n==='@/lib/auth')return{useAuth:()=>({user:{token:'test'},logout(){}})};
  if(n==='@/lib/api')return{isConfigured:()=>false};
  if(n.endsWith('.css'))return{};
  if(n==='@/components/SlideTabs')return{default:'SlideTabs'};
  if(n.startsWith('@/components/'))return new Proxy({},{get:(_,key)=>String(key)});
  const base=n.startsWith('@/')?'src/'+n.slice(2):path.join(path.dirname(file),n);return load(fs.existsSync(base+'.ts')?base+'.ts':base+'.tsx');
 }});return mod.exports;
}
const Page=load('src/app/dashboard/finanzas/page.tsx').default;
function render(){index=0;return Page();}
render();state[0]=data;state[2]=false;
function nodes(node,filter,result=[]){if(!node||typeof node!=='object')return result;if(Array.isArray(node)){node.forEach(n=>nodes(n,filter,result));return result;}if(filter(node))result.push(node);nodes(node.props?.children,filter,result);return result;}
function field(name){const label=nodes(render(),n=>n.type==='label'&&Array.isArray(n.props.children)&&n.props.children[0]===name)[0];assert(label,'field '+name);return label.props.children[1];}
const change=(name,value)=>{field(name).props.onChange(['Mes','Desde','Hasta'].includes(name)?value:{target:{value}});assert.equal(field(name).props.value,value);};
const tabs=()=>nodes(render(),n=>n.type==='SlideTabs'&&n.props.ariaLabel==='Manera de ver el período')[0];
change('Cuenta','P');change('Titularidad','Jurídico');assert.equal(field('Cuenta').props.value,'');
change('Método de pago','Transferencia');change('Categoría','2000');change('Tipo','ENTRADA');change('Buscar','jose');change('Ordenar por','Codigo');
const clear=nodes(render(),n=>n.type==='button'&&n.props.children==='Limpiar filtros')[0];clear.props.onClick();
for(const name of ['Cuenta','Titularidad','Método de pago','Categoría','Tipo','Buscar'])assert.equal(field(name).props.value,'');
assert.equal(field('Ordenar por').props.value,'Fecha');
assert.equal(typeof field('Mes').props.onChange,'function');assert(!field('Mes').props.readOnly);
change('Mes','2026-09');tabs().props.onChange('semana');assert.equal(tabs().props.value,'semana');
change('Semana empresarial · sábado a viernes','2026-09-05');
change('Mes','2026-01');assert.equal(field('Semana empresarial · sábado a viernes').props.value,'2025-12-27');
tabs().props.onChange('rango');change('Desde','2026-02-01');change('Hasta','2026-02-28');
tabs().props.onChange('mes');assert.equal(field('Mes').props.value,'2026-02');
change('Mes','2026-02');assert.equal(field('Mes').props.value,'2026-02');
console.log('PASS filtros de Finanzas: eventos de cuenta/titularidad/método/categoría/tipo/búsqueda/orden, limpieza, mes editable, cambio de vista, semana 1 y fechas sincronizadas.');
