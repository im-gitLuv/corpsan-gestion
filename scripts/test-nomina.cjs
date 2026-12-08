const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const ts = require("typescript");

const context = { exports: {}, require, Date, Intl, console, Object, Number, Math, JSON };
vm.runInNewContext(ts.transpileModule(fs.readFileSync("src/lib/nomina.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, context);

const n = context.exports;
assert.equal(n.totalDistribucion(n.PAGOS_DEFAULTS), 1);
assert.equal(n.validarDistribucion(n.PAGOS_DEFAULTS), "");
assert.match(n.validarDistribucion({ ...n.PAGOS_DEFAULTS, PctDisp: 1.01 }), /0 % y 100%/);
assert.match(n.validarDistribucion({ ...n.PAGOS_DEFAULTS, PctRepr: 0.01 }), /101/);

const pago = {
  ...n.PAGOS_DEFAULTS,
  Periodo: "2026-10", Cedula: "123", TasaBCV: 1, SalarioIntegralUSD: 690,
  PctIVSS: 0, PctParo: 0, PctFAOV: 0, PctISLR: 0,
};
const calc = n.calcNomina(pago);
assert(Math.abs(calc.totalA + calc.totalB + calc.totalC - 690)<0.000001);
assert(Math.abs(calc.netoUsd-690)<0.000001);

const legacy = n.calcNomina({
  Periodo: "2026-09", Cedula: "123", TasaBCV: 1, SalarioIntegralUSD: 100,
  PctSueldo: 0.2, PctDisp: 0, PctResp: 0, PctRepr: 0, PctAntig: 0,
  BonoLimpieza: 5, BonoPuntual: 2, BonoMovilidad: 5, BonoCoordin: 15, BonoProductiv: 3,
  PctCestaticket: 0, PctIVSS: 0, PctParo: 0, PctFAOV: 0, PctISLR: 0,
});
assert.equal(legacy.totalB, 30);

// Anticipos por semana: cuatro celdas que suman el total; compatibilidad con el total único histórico.
assert.equal(n.anticipoSemanas(pago), null, "sin semanas informadas usa el total único");
assert.equal(n.totalAnticipos({ ...pago, AnticiposBs: 1000 }), 1000, "total único histórico");
const semanas = n.anticipoSemanas({ ...pago, AnticipoS1: 100, AnticipoS3: 50 });
assert.equal(semanas && semanas.join(","), "100,0,50,0", "semanas vacías cuentan como 0");
assert.equal(n.totalAnticipos({ ...pago, AnticiposBs: 999, AnticipoS1: 100, AnticipoS2: 20, AnticipoS4: 5 }), 125, "las semanas sustituyen al total único");
const conSemanas = n.calcNomina({ ...pago, Periodo: "2026-10", AnticipoS1: 100, AnticipoS2: 100, AnticipoS3: 100, AnticipoS4: 100 });
assert.equal(conSemanas.anticiposBs, 400);
assert.equal(conSemanas.netoBs, 690 - 400, "el neto descuenta la suma semanal");
const semanalVacio = n.calcNomina({ ...pago, AnticipoS1: 0, AnticipoS2: 0, AnticipoS3: 0, AnticipoS4: 0 });
assert.equal(semanalVacio.anticiposBs, 0, "semanas en cero equivalen a sin anticipos");

console.log("NÓMINA PASS: porcentajes 0–100 %, suma 100 %, cálculo sobre Talento Humano, anticipos semanales y compatibilidad histórica.");

// Barras: cada movimiento mantiene la suma exacta y todos los topes.
let distribution=n.distribucionDesde(n.PAGOS_DEFAULTS);
for(let i=0;i<500;i++) {
 const field=n.DISTRIBUCION_NOMINA[i%n.DISTRIBUCION_NOMINA.length];
 distribution=n.equilibrarDistribucion(distribution,{key:field.key,valor:(i*17%101)/100});
 assert.equal(n.validarDistribucion(distribution),'');
 assert.equal(n.totalDistribucion(distribution),1);
}
const more={...pago,PctCestaticket:0.2,PctAsistencial:0.1,ComisionesUSD:50,BonoVacacionalUSD:25,ExtraordinariaUSD:10};
assert(Math.abs(n.calcNomina(more).netoUsd-(690*1.3+85))<0.000001);
const v2={...pago,DistribucionVersion:2,PctProductiv:undefined,PctCestaticket:0.2};
assert(Math.abs(n.calcNomina(v2).netoUsd-690)<0.000001,'v2 conserva su esquema');
console.log('BARRAS PASS: 500 movimientos, porcentajes individuales, 100 %, adicionales y compatibilidad V2.');

// Backend en memoria: migración de columnas, topes compartidos y porcentajes protegidos.
const props=new Map(), tables=new Map();
function sheet(name){const rows=[];const h={rows,getName:()=>name,getLastRow:()=>rows.length,setFrozenRows(){},appendRow:r=>rows.push([...r]),getRange(row,col,height=1,width=1){const range={getValues:()=>Array.from({length:height},(_,i)=>Array.from({length:width},(_,j)=>rows[row-1+i]?.[col-1+j]??'')),getValue:()=>rows[row-1]?.[col-1]??'',setValues:values=>{values.forEach((r,i)=>{rows[row-1+i]||=[];r.forEach((v,j)=>rows[row-1+i][col-1+j]=v);});return range;},setValue:v=>{rows[row-1]||=[];rows[row-1][col-1]=v;return range;},setNumberFormat:()=>range};return range;}};return h;}
const book={getSheetByName:name=>tables.get(name),insertSheet:name=>{const h=sheet(name);tables.set(name,h);return h;}};
const back={console,Date,Math,JSON,Number,Object,Array,Map,Set,SpreadsheetApp:{openById:()=>book},PropertiesService:{getScriptProperties:()=>({getProperty:k=>props.get(k)||null,setProperty:(k,v)=>props.set(k,v)})},LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})}};
vm.createContext(back);vm.runInContext(fs.readFileSync('apps-script/Code.gs','utf8'),back);
back.ss=()=>book;
const listarReal=back.listar;
const legacyProfiles=book.insertSheet('NOMINA_PERFILES');
legacyProfiles.rows.push(['Cedula','PctSueldo','PctDisp','PctResp','PctRepr','PctAntig','PctCestaticket','PctLimpieza','PctPuntual','PctMovilidad','PctCoordin','Actualizado']);
legacyProfiles.rows.push(['123',.2,.1,.15,0,.08,.2,.05,.02,.05,.15,'original-date']);
assert.equal(back.nominaPerfilMap()['123'].PctProductiv,.2);
assert.equal(legacyProfiles.rows[1][11],'original-date');
assert.equal(n.validarDistribucion(back.nominaPerfilMap()['123']),'');
back.nominaPerfilSave(n.distribucionDesde(pago),'123');
assert.equal(legacyProfiles.rows[1][6],0,'cestaticket no es un concepto fijo');
assert.equal(legacyProfiles.rows[1][12],.2);
const headers=vm.runInContext('PAGOS_HEADERS',back);
back.pagosSh=()=>{let h=tables.get('PAGOS');if(!h){h=book.insertSheet('PAGOS');h.rows.push([...headers]);}return h;};
back.pagosList=()=>({ok:true,data:back.pagosSh().rows.slice(1).map(row=>Object.fromEntries(headers.map((k,i)=>[k,row[i]])))});
const employee={cedula:'123',nombre:'Persona',totalRemuneracion:690,...n.distribucionDesde(pago)};
back.listar=hoja=>({ok:true,data:hoja==='activos'?[employee]:[]});
const th=sheet('BD PERSONAL ACTIVO');back.sh=()=>th;
back.estructura=()=>({mapa:['cedula','nombre','cargoLaboral','ingresoReal','banco','nCuenta','ingresoIVSS'],idxCedula:0});
const forged={...more,PctSueldo:.29,Nombre:'No autorizado'};
assert(back.pagosSave(forged,false,true).ok);
const saved=back.pagosList().data[0];
assert.equal(saved.PctSueldo,.2,'el servidor toma la distribución de TH');
assert.equal(saved.PctProductiv,.2);
assert.equal(saved.NetoUSD,n.r2(n.calcNomina(more).netoUsd),'paridad de cálculo frontend/backend');
const profileBefore=JSON.stringify(back.nominaPerfilMap());
assert(back.pagosSave({...saved,PctSueldo:.3,PctProductiv:.1}).ok);
const after=back.pagosList().data[0];
assert.equal(after.PctSueldo,.2,'el pago conserva el snapshot de sus porcentajes');
assert.equal(JSON.stringify(back.nominaPerfilMap()),profileBefore,'guardar un pago no modifica TH');

// Los importados de meses ya cerrados son registros editables de la aplicación.
const imported={...saved,Periodo:'2026-01',ID:'IMPORTADO-1',Origen:'Historico Excel',
  DistribucionVersion:2,CalculoHistorico:JSON.stringify({...calc,netoUsd:9999}),Fuente:'Carga inicial',
  PctAsistencial:'',AsistencialUSD:69};
back.pagosSh().rows.push(headers.map(k=>imported[k]??''));
const unchanged=JSON.stringify(back.pagosSh().rows);
const draft=n.prepararPagoEditable(imported);
assert.equal(JSON.stringify(back.pagosSh().rows),unchanged,'abrir el editor no modifica datos');
assert.equal(draft.PctAsistencial,.1,'el importe asistencial anterior sigue disponible');
assert.notEqual(n.calcNomina(draft).netoUsd,9999,'el cálculo importado no impone el resultado al editor');
const correction={...draft,SalarioIntegralUSD:800,PctCestaticket:.12,PctAsistencial:.08,
  ComisionesUSD:30,BonoVacacionalUSD:15,ExtraordinariaUSD:10,AnticipoS1:5,AnticipoS2:10,Observaciones:'Corregido'};
assert(back.pagosSave(correction).ok);
let reloaded=back.pagosList().data.find(p=>p.ID===imported.ID);
assert.equal(back.pagosList().data.length,2,'se actualiza la misma fila, sin duplicados');
assert.equal(reloaded.Origen,'WebApp');
assert.equal(reloaded.SalarioIntegralUSD,800);
assert.equal(reloaded.Observaciones,'Corregido');
assert.equal(reloaded.NetoUSD,n.r2(n.calcNomina(correction).netoUsd),'vista previa y dato guardado coinciden');
assert.equal(n.r2(n.calcNomina(reloaded).netoUsd),reloaded.NetoUSD,'reabrir e imprimir usan el cálculo corregido');
assert.equal(reloaded.Fuente,'Carga inicial','la procedencia es solo una referencia');
assert(back.pagosSave({...reloaded,Origen:'Historico Excel',CalculoHistorico:'sin detalle',ExtraordinariaUSD:25}).ok,'ni la marca ni el JSON original bloquean el guardado');
reloaded=back.pagosList().data.find(p=>p.ID===imported.ID);
assert(back.pagosSave({...reloaded,ActualizarDistribucion:true,PctSueldo:1}).ok);
reloaded=back.pagosList().data.find(p=>p.ID===imported.ID);
assert.equal(reloaded.DistribucionVersion,3);
assert.equal(reloaded.PctSueldo,employee.PctSueldo,'actualizar porcentajes consulta TH, sin aceptar valores ajenos');
assert.equal(reloaded.PctCestaticket,.12,'los adicionales editados permanecen');
assert.equal(JSON.stringify(back.nominaPerfilMap()),profileBefore,'editar recibos no cambia la ficha de TH');
assert.equal(n.calcNomina({...pago,Origen:'Historico Excel',CalculoHistorico:'incompleto'}).netoUsd,calc.netoUsd,'sin JSON importado se usan los campos del sistema');
console.log('EDICIÓN PASS: importados y meses cerrados, misma fila, adicionales, recálculo, reapertura y procedencia opcional.');
console.log('BACKEND NÓMINA PASS: migración no destructiva, porcentajes flexibles, bloqueo de perfiles desde pagos y paridad de importes.');

for(const field of n.DISTRIBUCION_NOMINA){
 const all=n.equilibrarDistribucion(n.PAGOS_DEFAULTS,{key:field.key,valor:1});
 assert.equal(all[field.key],1);
 assert.equal(n.totalDistribucion(all),1);
 assert.equal(n.validarDistribucion(all),'');
 back.validarPerfilNomina(all);
}
props.set('NOMINA_LIMITES',JSON.stringify({PctSueldo:0.01}));
back.validarPerfilNomina(n.equilibrarDistribucion(n.PAGOS_DEFAULTS,{key:'PctSueldo',valor:1}));
console.log('FLEXIBILIDAD PASS: cada concepto llega a 100 % y las propiedades de topes antiguas no intervienen.');

// Representación real de los componentes: tarjetas sin controles y barras habilitadas.
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const ui = { exports: {}, require: name => name === '@/lib/nomina' ? n : name.endsWith('.css') ? {} : require(name) };
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/PayrollDistribution.tsx','utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText,ui);
const emptyCards=renderToStaticMarkup(React.createElement(ui.exports.PayrollDistributionCards,{value:n.PAGOS_DEFAULTS,selected:false,amount:0}));
assert(emptyCards.includes('is-empty'));
assert(!emptyCards.includes('<input'));
assert(!emptyCards.includes('20%'));
const cards=renderToStaticMarkup(React.createElement(ui.exports.PayrollDistributionCards,{value:n.PAGOS_DEFAULTS,selected:true,amount:100}));
assert(cards.includes('20%'));
assert(!cards.includes('<input'));
let changed;
const direct = { exports: {}, require: name => name === '@/lib/nomina' ? n : name.endsWith('.css') ? {} : name === 'react' ? {useState:v=>[typeof v==='function'?v():v,()=>{}],useRef:v=>({current:v}),useEffect:()=>{}} : require(name) };
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/components/PayrollDistribution.tsx','utf8'), {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX}}).outputText,direct);
const bar=direct.exports.PercentageBar({label:'Sueldo',value:.2,onChange:v=>changed=v});
bar.props.children[1].props.children.props.onChange({target:{value:'85'}});
assert.equal(changed,.85);
const bars=renderToStaticMarkup(React.createElement(ui.exports.default,{value:n.PAGOS_DEFAULTS,onChange:()=>{}}));
assert.equal((bars.match(/type="range"/g)||[]).length,10);
assert(!bars.includes('disabled'));
assert(!bars.includes('Tope'));

back.listarFisica=()=>({data:[{cedula:'old',cargo:'DIRECTOR',cargoLaboral:'',estado:'ACTIVO'},{cedula:'new',cargo:'ANTERIOR',cargoLaboral:'LABORAL',estado:'ACTIVO'}]});
const personnel=listarReal('activos').data;
assert.equal(personnel[0].cargoLaboral,'DIRECTOR','rescata el cargo anterior cuando no hay registro laboral');
assert.equal(personnel[1].cargoLaboral,'LABORAL','el campo laboral prevalece');
const staff=sheet('PERSONAL');staff.rows.push(['Cedula','Cargo anterior','Cargo laboral'],['345','Anterior','Laboral']);
back.sh=()=>staff;
back.estructura=()=>({mapa:['cedula','cargo','cargoLaboral'],idxCedula:0,idxEstado:-1,idxN:-1,dataStart:2});
back.SpreadsheetApp.flush=()=>{};
assert(back.actualizar('activos',2,'345',{cargoLaboral:'ACTUALIZADO',cargo:'IGNORAR'}).ok);
assert.equal(staff.rows[1][2],'ACTUALIZADO');
assert.equal(staff.rows[1][1],'ACTUALIZADO','la columna anterior es solo un espejo');
console.log('UI Y CARGO PASS: tarjetas sin selectores, estado vacío opaco, barras habilitadas y cargo laboral único.');

// Modo entero: tanto la barra seleccionada como todas las redistribuidas quedan enteras.
let integerDistribution=n.equilibrarDistribucion(distribution,undefined,false);
for(let i=0;i<500;i++) {
 const field=n.DISTRIBUCION_NOMINA[i%n.DISTRIBUCION_NOMINA.length];
 integerDistribution=n.equilibrarDistribucion(integerDistribution,{key:field.key,valor:(i*31%10001)/10000},false);
 assert.equal(n.validarDistribucion(integerDistribution),'');
 assert.equal(n.totalDistribucion(integerDistribution),1);
 for(const v of Object.values(integerDistribution)) assert(Math.abs(v*100-Math.round(v*100))<1e-8);
}
assert.equal(n.equilibrarDistribucion(n.PAGOS_DEFAULTS,{key:'PctSueldo',valor:.2378},true).PctSueldo,.2378);
assert.equal(n.equilibrarDistribucion(n.PAGOS_DEFAULTS,{key:'PctSueldo',valor:.2378},false).PctSueldo,.24);
assert.equal(n.porcentajeDesdeTexto('23,78',true),.2378);
assert.equal(n.porcentajeDesdeTexto('23.78',false),.24);
assert.equal(n.porcentajeDesdeTexto('200',true),1);
assert.equal(n.porcentajeDesdeTexto('-2',true),0);
assert.equal(n.porcentajeDesdeTexto('',true),null);
assert.equal(n.porcentajeDesdeTexto('abc',true),null);
const manual=bar.props.children[0].props.children[1].props.children[0].props.children[0];
manual.props.onChange({target:{value:'37,25'}});
assert.equal(changed,.3725);
const wholeBar=direct.exports.PercentageBar({label:'Sueldo',value:.2,highPrecision:false,onChange:v=>changed=v});
assert.equal(wholeBar.props.children[1].props.children.props.step,'1');
wholeBar.props.children[0].props.children[1].props.children[0].props.children[0].props.onChange({target:{value:'37,25'}});
assert.equal(changed,.37);
let rounded;
const editor=direct.exports.default({value:distribution,onChange:v=>rounded=v});
editor.props.children[0].props.children[1].props.onClick();
assert.equal(n.totalDistribucion(rounded),1);
Object.values(rounded).forEach(v=>assert(Math.abs(v*100-Math.round(v*100))<1e-8));
assert(bars.includes('role="switch"'));
assert(bars.includes('aria-checked="true"'));
assert.equal((bars.match(/inputMode="decimal"/g)||[]).length,10);
console.log('PRECISIÓN PASS: 500 movimientos enteros, decimales, interruptor, escritura directa y total 100 %.');
