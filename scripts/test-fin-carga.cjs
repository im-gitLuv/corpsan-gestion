const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
const modules={};function load(name){if(modules[name])return modules[name];const context={exports:{},require:n=>load(n.replace('./','')),Date,Intl,console,setTimeout,TextEncoder};vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/'+name+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,context);return modules[name]=context.exports;}
const b=load('business'),imp=load('fin-import'),xl=load('fin-excel');
const account=(Cuenta,Banco,Titularidad,SaldoInicial=0)=>({Cuenta,Banco,Titularidad,Numero:'0102-0000-0000-0000-0000',SaldoInicial,FechaSaldoInicial:'2026-01-01',Moneda:'Bs'});
const move=(ID,Cuenta,Tipo,Monto,Codigo='',Fecha='2026-01-10')=>({ID,Cuenta,Tipo,Monto,Codigo,Fecha,Concepto:'Compra / cobro',Referencia:'000123',Metodo:'TRANSFERENCIA',Conciliado:'Pendiente',Origen:'Excel',Fuente:'ARCHIVO PRIVADO',Revision:'',Factura:'',Contraparte:'',TraspasoID:'',Actualizado:''});
const data=b.withFinanceCategories({cuentas:[account('BDV JUR','BDV','Jurídica',1000)],movimientos:[move('in','BDV JUR','ENTRADA',500)],categorias:[{Codigo:'2200',Nombre:'Oficina',Tipo:'SALIDA'}],ajustes:[],control:{FechaSaldoInicial:'2026-01-01',CorteHistorico:'2026-08-31',SaldoInicialGlobal:1000}});
const opciones={inicioControl:'2026-01-01',fuente:'Carga por lotes',nuevoId:()=> 'FIN-1'};
// ── finBatchPlan: validación, normalización y deduplicación ──
const plan=b.finBatchPlan([
  {Fecha:'2026-02-10',Cuenta:'BDV JUR',Tipo:'salida',Monto:'1.234,56',Concepto:'Papelería',Metodo:'TRANSFERENCIA',Conciliado:'SI',Codigo:'2200',Referencia:'ref-1'},
  {Fecha:'2026-02-11',Cuenta:'BDV JUR',Tipo:'ENTRADA',Monto:100,Concepto:'Cobro cliente',Conciliado:''},
  {Fecha:'2026-02-11',Cuenta:'BDV JUR',Tipo:'ENTRADA',Monto:100,Concepto:'Cobro repetido en el mismo lote',Conciliado:''},
  {Fecha:'2026-01-10',Cuenta:'BDV JUR',Tipo:'ENTRADA',Monto:500,Concepto:'Idéntico a uno ya registrado',Referencia:'000123',Conciliado:''},
  {Fecha:'',Cuenta:'',Monto:'',Concepto:''},
],data.cuentas,data.categorias,data.movimientos,opciones);
assert.equal(plan.errores.length,0);
assert.equal(plan.filas.length,2);
assert.equal(plan.duplicadas,2);
assert.equal(plan.filas[0].Monto,1234.56);
assert.equal(plan.filas[0].Metodo,'Transferencia');
assert.equal(plan.filas[0].Conciliado,'Sí');
assert.equal(plan.filas[0].Fuente,'Carga por lotes');
assert.equal(plan.filas[0].Origen,'WebApp');
assert.equal(plan.filas[1].Conciliado,'Pendiente');
// Errores por fila: fecha, anterior al control, cuenta, tipo, monto, concepto y conciliado.
const malo=b.finBatchPlan([
  {Fecha:'31/02/2026',Cuenta:'BDV JUR',Tipo:'SALIDA',Monto:10,Concepto:'x'},
  {Fecha:'2025-12-31',Cuenta:'BDV JUR',Tipo:'SALIDA',Monto:10,Concepto:'x'},
  {Fecha:'2026-02-10',Cuenta:'NO EXISTE',Tipo:'SALIDA',Monto:10,Concepto:'x'},
  {Fecha:'2026-02-10',Cuenta:'BDV JUR',Tipo:'AJUSTE',Monto:10,Concepto:'x'},
  {Fecha:'2026-02-10',Cuenta:'BDV JUR',Tipo:'SALIDA',Monto:0,Concepto:'x'},
  {Fecha:'2026-02-10',Cuenta:'BDV JUR',Tipo:'SALIDA',Monto:10},
  {Fecha:'2026-02-10',Cuenta:'BDV JUR',Tipo:'SALIDA',Monto:10,Concepto:'x',Conciliado:'QUIZÁS'},
  {Fecha:'2026-02-10',Cuenta:'BDV JUR',Tipo:'SALIDA',Monto:10,Concepto:'x',Codigo:'3200-I'},
  {Fecha:'2026-02-10',Cuenta:'BDV JUR',Tipo:'ENTRADA',Monto:10,Concepto:'x',Codigo:'0002'},
],data.cuentas,data.categorias,data.movimientos,opciones);
assert.equal(malo.filas.length,0);
assert.equal(malo.errores.length,9);
assert.deepEqual(Array.from(malo.errores.map(e=>e.linea)),[1,2,3,4,5,6,7,8,9]);
assert(malo.errores[7].msg.includes('código 3200-I no corresponde'));
// La categoría 0001 solo acepta ENTRADA y 0002 solo SALIDA, igual que el registro individual.
assert.equal(b.finBatchPlan([{Fecha:'2026-02-10',Cuenta:'BDV JUR',Tipo:'ENTRADA',Monto:10,Concepto:'x',Codigo:'0001'}],data.cuentas,data.categorias,data.movimientos,opciones).filas.length,1);
assert(b.finBatchPlan([{Fecha:'2026-02-10',Cuenta:'BDV JUR',Tipo:'SALIDA',Monto:10,Concepto:'x',Codigo:'0001'}],data.cuentas,data.categorias,data.movimientos,opciones).errores.length>0);
assert.equal(b.conciliadoImportado('pend'), 'Pendiente');assert.equal(b.conciliadoImportado('NO'),'No');assert.throws(()=>b.conciliadoImportado('tal vez'));
console.log('PASS Carga por lotes: validación, normalización y deduplicación con las reglas de finSave.');

// ── parsearExtractoBancario: formatos de los bancos ──
const bdv='Banco de Venezuela, C.A. Banco Universal\nEstado de cuenta 0102-0453-4100-0003-7633\n'+
  'Fecha;Referencia;Descripción;Débito;Crédito;Saldo\n'+
  '05/11/2026;000123456;PAGO MOVIL RECIBIDO DE JUAN PEREZ;;1.500,00;15.500,00\n'+
  '06/11/2026;000123460;TRANSFERENCIA A TERCEROS BANCO ACTIVO;300,00;;15.200,00\n'+
  '07/11/2026;000123470;DEBITO MENSUAL COMISION;;45,50;15.154,50\n';
const bdvParseado=imp.parsearExtractoBancario(bdv);
assert.equal(bdvParseado.error,'');
assert.equal(bdvParseado.filas.length,3);
assert.deepEqual({...bdvParseado.filas[0]},{_linea:4,Fecha:'2026-11-05',Cuenta:'',Tipo:'ENTRADA',Monto:1500,Referencia:'000123456',Concepto:'PAGO MOVIL RECIBIDO DE JUAN PEREZ',Contraparte:'',Metodo:'',Codigo:'',Conciliado:'Pendiente'});
assert.equal(bdvParseado.filas[1].Tipo,'SALIDA');assert.equal(bdvParseado.filas[1].Monto,300);
assert.equal(bdvParseado.filas[2].Monto,45.5);
assert(bdvParseado.reconocidas.includes('Saldo'),'la columna de saldo se reconoce para ignorarla');
// Extracto con un solo importe con signo (formato tabulado en inglés) y columna de tipo D/C.
const unico='Date\tReference\tDescription\tAmount\n2026-11-05\t998\tINCOMING TRANSFER\t100\n2026-11-06\t999\tSERVICE FEE\t-45.5\n';
const unicoParseado=imp.parsearExtractoBancario(unico);
assert.equal(unicoParseado.error,'');
assert.equal(unicoParseado.filas[0].Tipo,'ENTRADA');assert.equal(unicoParseado.filas[1].Tipo,'SALIDA');assert.equal(unicoParseado.filas[1].Monto,45.5);
const conTipo='Fecha,Referencia,Monto,Tipo de operación\n10/02/2026,A,200,D\n10/02/2026,B,50,C\n';
const conTipoParseado=imp.parsearExtractoBancario(conTipo);
assert.equal(conTipoParseado.filas[0].Tipo,'SALIDA');assert.equal(conTipoParseado.filas[1].Tipo,'ENTRADA');
// Filas sin importe (columna Monto vacía) se cuentan y se ignoran; sin encabezado no hay nada que hacer.
const sinMontos='Fecha;Referencia;Descripción;Monto\n05/11/2026;1;SIN DATO;\n';
const sinMontosParseado=imp.parsearExtractoBancario(sinMontos);
assert.equal(sinMontosParseado.filas.length,0);assert.equal(sinMontosParseado.sinMonto,1);assert(sinMontosParseado.error.includes('importes'));
assert(imp.parsearExtractoBancario('Fecha;Referencia;Descripción;Saldo\n05/11/2026;1;SIN DATO;10,00\n').error.includes('columna de importe'));
assert(imp.parsearExtractoBancario('Banco de Venezuela\n0102-0453\nsin encabezado alguno').error.includes('encabezado'));
// Lo leído pasa limpio por finBatchPlan y los duplicados del extracto se omiten al reimportar.
const paraImportar=bdvParseado.filas.map(f=>({...f,Cuenta:'BDV JUR',Metodo:'Transferencia'}));
const primerLote=b.finBatchPlan(paraImportar,data.cuentas,data.categorias,data.movimientos,opciones);
assert.equal(primerLote.filas.length,3);assert.equal(primerLote.duplicadas,0);
const reimportado=b.finBatchPlan(paraImportar,data.cuentas,data.categorias,[...data.movimientos,...primerLote.filas],opciones);
assert.equal(reimportado.filas.length,0);assert.equal(reimportado.duplicadas,3,'reimportar el mismo archivo no duplica');
console.log('PASS Importación CSV: encabezados con cortesía, débito/crédito, importe con signo, columna de tipo y reimportación idempotente.');

// ── fin-excel: libro XLSX real con Resumen y Movimientos ──
const bytes=xl.construirXlsx(xl.hojasConciliacion(data,{cuentas:[],desde:'2026-01-01',hasta:'2026-01-31',modo:'mes',usuario:'prueba'}));
assert.equal(bytes[0],0x50);assert.equal(bytes[1],0x4b);
const texto=Buffer.from(bytes).toString('utf8');
assert(texto.includes('[Content_Types].xml')&&texto.includes('xl/worksheets/sheet1.xml')&&texto.includes('xl/styles.xml'));
assert(texto.includes('CorpSan · Corporación Santamaría, C.A.'));
assert(texto.includes('Resumen')&&texto.includes('Movimientos'));
assert(texto.includes('Compra / cobro'));
assert(texto.includes('<pane ySplit="1"'));
assert(texto.includes('<v>500</v>'),'los importes viajan como números');
assert(!/<t>[^<]*[&](?!amp;|lt;|gt;|quot;|apos;)/.test(texto),'los textos van escapados');
// Una selección por una sola cuenta excluye los movimientos de las demás.
const data2={...data,cuentas:[data.cuentas[0],account('BNC JUR','BNC','Jurídica',100)],movimientos:[...data.movimientos,move('otro','BNC JUR','SALIDA',99)]};
assert.equal(xl.totalMovimientosExcel(data2,{cuentas:['BDV JUR'],desde:'2026-01-01',hasta:'2026-01-31',modo:'mes',usuario:'x'}),1);
assert.equal(xl.totalMovimientosExcel(data2,{cuentas:[],desde:'2026-01-01',hasta:'2026-01-31',modo:'mes',usuario:'x'}),2);
console.log('PASS Excel de conciliaciones: libro OpenXML válido, hojas Resumen y Movimientos, filtro por cuentas.');

// ── Backend: finBatch escribe en lote, bitácora y es idempotente ──
const tables=new Map();function sheet(headers){const rows=[headers];return {rows,deleteRow:n=>rows.splice(n-1,1),appendRow:r=>rows.push([...r]),setFrozenRows(){},setFontWeight(){return this},insertColumnsAfter:(index,total)=>{for(const r of rows)for(let i=0;i<total;i++)r.splice(index,0,'');},getLastRow:()=>rows.length,getMaxRows:()=>1000,getMaxColumns:()=>Math.max(...rows.map(r=>r.length),1),getDataRange:()=>({getValues:()=>rows.map(r=>[...r])}),getRange:(row,col,n=1,width=1)=>{const range={getValues:()=>Array.from({length:n},(_,i)=>Array.from({length:width},(_,j)=>rows[row-1+i]?.[col-1+j]??'')),setValues:vs=>{vs.forEach((v,i)=>{rows[row-1+i]||=[];v.forEach((x,j)=>rows[row-1+i][col-1+j]=x);});return range;},clearContent:()=>{for(let i=0;i<n;i++)for(let j=0;j<width;j++)if(rows[row-1+i])rows[row-1+i][col-1+j]="";return range;},setNumberFormat:()=>range,setFontWeight:()=>range,setValue:v=>{rows[row-1]||=[];rows[row-1][col-1]=v;}};return range;}};}
let id=0;const book={getSheetByName:n=>tables.get(n),insertSheet:n=>{const s=sheet([]);s.rows.length=0;tables.set(n,s);return s;}};
const backend={Date,Math,JSON,console,Number,Object,Array,Map,Set,Utilities:{formatDate:()=> '2026-11-06',getUuid:()=>String(++id)},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},SpreadsheetApp:{openById:()=>book,flush(){}}};
vm.createContext(backend);vm.runInNewContext(fs.readFileSync('apps-script/Code.gs','utf8'),backend);backend.ss=()=>book;backend.finSesion=t=>{if(t!=='test')throw Error('Sesión inválida');return 'admin';};
const seed=(name,headers,rows)=>{const s=sheet(headers);for(const r of rows)s.appendRow(headers.map(k=>r[k]??''));tables.set(name,s);};
const FIN_HEADERS=vm.runInNewContext('FIN_HEADERS',backend);
seed('FIN_CUENTAS',['Cuenta','Banco','Titularidad','Moneda','SaldoInicial','FechaSaldoInicial'],data.cuentas.map(c=>({...c,SaldoInicial:1000})));
seed('FIN_CONTROL',['Parametro','Valor'],Object.entries(data.control).map(([Parametro,Valor])=>({Parametro,Valor})));
seed('FIN_CATEGORIAS',['Codigo','Nombre','Tipo'],[{Codigo:'2200',Nombre:'Oficina',Tipo:'SALIDA'}]);
seed('FIN_MOVIMIENTOS',FIN_HEADERS,[]);
// Tasa BCV vigente para congelar en los movimientos creados por lote (F4).
seed('TASAS_BCV',['fecha_vigencia','tasa','fuente','consultado_en','estado','usuario'],[{fecha_vigencia:'2026-01-01',tasa:'36.6',fuente:'bcv.org.ve',consultado_en:'2026-01-01T08:00:00Z',estado:'verificada',usuario:'bcv'}]);
backend.ok=value=>value;
const dispatch=(action,extra={})=>backend.doPost({postData:{contents:JSON.stringify({action,token:'test',...extra})}});
const lote=dispatch('fin_batch',{filas:paraImportar,fuente:'Importación CSV · Banco de Venezuela · extracto.csv'});
assert(lote.ok);assert.equal(lote.creadas,3);
assert.equal(backend.finList().movimientos.length,3);
assert(backend.finList().movimientos.every(r=>r.Fuente==='Importación CSV · Banco de Venezuela · extracto.csv'));
assert(backend.finList().movimientos.every(r=>r.ID.startsWith('FIN-')));
assert(backend.finList().movimientos.every(r=>String(r.TasaUSD)==='36.6'&&r.FechaTasa==='2026-01-01'),'la tasa BCV se congela igual que en fin_save');
assert.equal(backend.finTabla('FIN_BITACORA').rows.length,3,'una fila de bitácora por movimiento');
assert(backend.finTabla('FIN_BITACORA').rows.every(r=>r.Accion==='CREAR'));
assert(backend.finTabla('FIN_SALDOS').rows.some(r=>r.Cuenta==='BDV JUR'&&r.Periodo==='2026-11'),'se recalculan los saldos del mes importado');
const deNuevo=dispatch('fin_batch',{filas:paraImportar,fuente:'Importación CSV · Banco de Venezuela · extracto.csv'});
assert(deNuevo.ok);assert.equal(deNuevo.creadas,0);assert.equal(deNuevo.omitidas,3);
assert.equal(backend.finList().movimientos.length,3);
const conError=dispatch('fin_batch',{filas:[{Fecha:'2026-11-05',Cuenta:'BDV JUR',Tipo:'SALIDA',Monto:5,Concepto:'Válida'},{Fecha:'2025-01-01',Cuenta:'BDV JUR',Tipo:'SALIDA',Monto:5,Concepto:'Anterior al control'}],fuente:'Lote con error'});
assert(!conError.ok);assert(conError.msg.includes('No se guardó nada'));
assert.equal(backend.finList().movimientos.length,3,'con errores no se escribe ninguna fila');
const sinSesion=dispatch('fin_batch',{filas:paraImportar,token:'otro'});
assert(!sinSesion.ok&&String(sinSesion.msg).includes('Sesión'),'la sesión se exige igual que en fin_save');
console.log('PASS Backend fin_batch: escritura en lote, bitácora por movimiento, idempotencia y nada con errores.');

// ── UI: renderizado en seco de los tres componentes nuevos ──
const ReactMod=require('react'),runtime=require('react/jsx-runtime');
let uiState=[],uiCursor=0;
const hooks={...ReactMod,useState(initial){const i=uiCursor++;if(!(i in uiState))uiState[i]=typeof initial==='function'?initial():initial;return[uiState[i],v=>uiState[i]=typeof v==='function'?v(uiState[i]):v];},useMemo(fn){return fn();},useRef(){const i=uiCursor++;if(!(i in uiState))uiState[i]={current:null};return uiState[i];},useEffect(){},useLayoutEffect(){}};
const opcionCuentas=({accounts})=>runtime.jsx('optgroup',{label:'Cuentas',children:accounts.map(a=>runtime.jsx('option',{value:a.Cuenta,children:a.Banco},a.Cuenta))});
const SelectMock=({children,value,onChange})=>runtime.jsx('select',{value,onChange,children});
const MonthMock=({value,onChange})=>runtime.jsx('select',{'data-testid':'mes',value,onChange:e=>onChange(e.target.value)});
const DateMock=({value,onChange})=>runtime.jsx('input',{type:'date',value,onChange});
const NumberMock=({value,onChange})=>runtime.jsx('input',{'data-testid':'monto',value,onChange});
function cargarComponente(ruta){
  const mod={exports:{}};
  const contexto={exports:mod.exports,module:mod,console,Date,Intl,crypto:{randomUUID:()=>'ui-'+Math.random().toString(36).slice(2)},window:{confirm:()=>true},
    require:n=>{
      if(n==='react')return hooks;
      if(n==='react/jsx-runtime')return runtime;
      if(n==='@/components/NumberInput')return{default:NumberMock};
      if(n==='@/components/BankAccounts')return{AccountOptions:opcionCuentas};
      if(n==='@/components/FinanceSelect')return{default:SelectMock};
      if(n==='@/components/FinanceDatePicker')return{default:DateMock};
      if(n==='@/components/MonthPicker')return{MonthPicker:MonthMock};
      if(n==='@/lib/business')return b;
      if(n==='@/lib/finanzas')return load('finanzas');
      if(n==='@/lib/fin-import')return imp;
      if(n==='@/lib/fin-excel')return xl;
      throw Error('Dependencia no simulada: '+n);
    }};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(ruta,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020}}).outputText,contexto);
  return mod.exports.default;
}
function nodos(node,p,out=[]){
  if(!node||typeof node!=='object')return out;
  if(Array.isArray(node)){node.forEach(n=>nodos(n,p,out));return out;}
  // Los componentes simulados se ejecutan al recorrerlos (renderizado en seco).
  if(typeof node.type==='function'&&node.props){nodos(node.type(node.props),p,out);return out;}
  if(p(node))out.push(node);
  nodos(node.props?.children,p,out);
  return out;
}
const textos=node=>{
  let out='';
  const walk=n=>{
    if(!n)return;
    if(typeof n==='string'){out+=n+' ';return;}
    if(typeof n==='number'){out+=n+' ';return;}
    if(typeof n!=='object')return;
    if(Array.isArray(n)){n.forEach(walk);return;}
    if(typeof n.type==='function'&&n.props){walk(n.type(n.props));return;}
    walk(n.props?.children);
  };
  walk(node);
  return out.replace(/\s+/g,' ').trim();
};
const dataUI=b.withFinanceCategories({cuentas:[account('BDV JUR','BDV','Jurídica',1000),account('BNC PER','BNC','Personal',500)],movimientos:[],categorias:[{Codigo:'2200',Nombre:'Oficina',Tipo:'SALIDA'}],ajustes:[],control:{FechaSaldoInicial:'2026-01-01',CorteHistorico:'2026-11-30',SaldoInicialGlobal:1500}});
const guardados=[];
const guardarMock=(entradas,fuente)=>{const plan=b.finBatchPlan(entradas,dataUI.cuentas,dataUI.categorias,dataUI.movimientos,{inicioControl:'2026-01-01',fuente,nuevoId:()=>'FIN-ui'});guardados.push({entradas,fuente,plan});return Promise.resolve('Lote guardado: '+plan.filas.length+' movimiento(s) nuevo(s).');};

// Carga por lotes: arranca con 10 filas y crece al escribir en la última.
const CargaLote=cargarComponente('src/components/FinCargaLote.tsx');
const renderLote=()=>{uiCursor=0;return CargaLote({data:dataUI,onGuardar:guardarMock,onCerrar:()=>{},cuentaInicial:'BDV JUR'});};
uiState=[];let vistaLote=renderLote();
assert.equal(nodos(vistaLote,n=>n.props?.className==='fin-batch-table').length,1);
assert.equal(nodos(vistaLote,n=>n.props?.['data-testid']==='monto').length,10,'arranca con 10 filas');
assert(textos(vistaLote).includes('Carga por lotes'));
const conceptos=nodos(vistaLote,n=>n.props?.type==='text'&&n.props?.value==='');
conceptos.at(-1).props.onChange({target:{value:'Papelería'}});
vistaLote=renderLote();
assert.equal(nodos(vistaLote,n=>n.props?.['data-testid']==='monto').length,11,'la lista crece sola al escribir en la última fila');
// Vista nueva: una fila con datos incompletos queda señalada y no deja guardar nada.
uiState=[];vistaLote=renderLote();
nodos(vistaLote,n=>n.props?.['data-testid']==='monto')[0].props.onChange('200');
vistaLote=renderLote();
assert(textos(vistaLote).includes('Falta el concepto'),'los errores se ven antes de guardar');
let guardarBtn=nodos(vistaLote,n=>typeof n.props?.children==='string'&&String(n.props.children).includes('Guardar')).at(-1);
assert.equal(guardarBtn.props.disabled,true,'con errores el botón queda inhabilitado');
// Completar la fila (fecha, cuenta y método ya vienen por defecto) habilita el guardado.
const textosSueltos=nodos(vistaLote,n=>n.props?.type==='text'&&n.props?.value==='');
textosSueltos[1].props.onChange({target:{value:'Papelería de oficina'}}); // 0=Referencia · 1=Concepto · 2=Contraparte
vistaLote=renderLote();
guardarBtn=nodos(vistaLote,n=>typeof n.props?.children==='string'&&String(n.props.children).includes('Guardar')).at(-1);
assert(!guardarBtn.props.disabled,'la fila completa habilita el guardado');
guardarBtn.props.onClick();
assert.equal(guardados.length,1);
assert.equal(guardados[0].plan.filas.length,1,'solo viaja la fila con datos');
assert.equal(guardados[0].plan.filas[0].Monto,200);
assert.equal(guardados[0].fuente,'Carga por lotes');
console.log('PASS UI Carga por lotes: 10 filas iniciales, crecimiento automático, errores en vivo y guardado de filas con datos.');

// Importar CSV: la lectura del extracto alimenta la vista previa y el resumen.
const ImportarCsv=cargarComponente('src/components/FinImportarCsv.tsx');
const renderImportar=()=>{uiCursor=0;return ImportarCsv({data:dataUI,onGuardar:guardarMock,onCerrar:()=>{},cuentaInicial:'BDV JUR'});};
uiState=[];let vistaImportar=renderImportar();
nodos(vistaImportar,n=>n.props?.rows===7).at(-1).props.onChange({target:{value:bdv}});
vistaImportar=renderImportar();
assert(textos(vistaImportar).includes('3 movimiento(s) leído(s)'),'el resumen muestra lo leído');
assert(textos(vistaImportar).includes('3 para importar'));
assert(textos(vistaImportar).includes('Banco de Venezuela'),'indica la cuenta de destino');
assert(textos(vistaImportar).includes('PAGO MOVIL RECIBIDO DE JUAN PEREZ'));
nodos(vistaImportar,n=>typeof n.props?.children==='string'&&String(n.props.children).includes('Importar 3')).at(-1).props.onClick();
assert.equal(guardados.at(-1).entradas.length,3);
assert.equal(guardados.at(-1).fuente,'Importación CSV · Banco de Venezuela');
assert(guardados.at(-1).entradas.every(f=>f.Cuenta==='BDV JUR'&&f.Metodo==='Transferencia'&&f.Conciliado==='Pendiente'));
console.log('PASS UI Importar CSV: vista previa, resumen, destino por banco y valores comunes aplicados.');

// Exportar Excel: selección de cuentas y contador de movimientos del período.
const Exportar=cargarComponente('src/components/FinExportarExcel.tsx');
const dataExport={...dataUI,movimientos:[move('a','BDV JUR','SALIDA',100,'','2026-02-03'),move('b','BNC PER','ENTRADA',50,'','2026-02-05'),move('c','BDV JUR','SALIDA',10,'','2026-03-09')]};
const renderExportar=()=>{uiCursor=0;return Exportar({data:dataExport,usuario:'prueba'});};
uiState=[];let vistaExportar=renderExportar();
// Elegir el mes de febrero (el período por defecto es el mes en curso).
nodos(vistaExportar,n=>n.props?.['data-testid']==='mes')[0].props.onChange({target:{value:'2026-02'}});
vistaExportar=renderExportar();
assert(textos(vistaExportar).includes('2 de 2 cuenta(s) · 2 movimiento(s)'),'todas las cuentas por defecto incluyen sus movimientos de febrero');
const chips=nodos(vistaExportar,n=>typeof n.props?.className==='string'&&n.props.className.split(' ').includes('account-chip'));
chips.find(c=>textos(c).includes('Banco Nacional')).props.onClick();
vistaExportar=renderExportar();
assert(textos(vistaExportar).includes('1 de 2 cuenta(s) · 1 movimiento(s)'),'el contador sigue a la selección de cuentas');
const descargar=nodos(vistaExportar,n=>typeof n.props?.children==='string'&&String(n.props.children).includes('Descargar Excel')).at(-1);
assert(!descargar.props.disabled);
console.log('PASS UI Exportar Excel: chips de cuentas, contador por selección y descarga habilitada.');
