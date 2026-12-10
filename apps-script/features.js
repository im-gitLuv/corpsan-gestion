// Saldos de instalación: se mantienen exclusivamente en el servidor.
const FIN_INITIAL_BALANCES_2026 = {
 'Jurídico|Banco de Venezuela':3496.42,'Jurídico|Banco Nacional de Crédito':42256.69,'Jurídico|Banco Mercantil':339.16,
 'Personal|Banco de Venezuela':20226,'Personal|Banplus':0.04,'Personal|Banco Nacional de Crédito':22701.11,'Personal|Banco Mercantil':696,'Personal|Banco Provincial':202.48
};
// Nuevos flujos. scripts/sync-domain.cjs los integra en Code.gs para una sola publicación.
function rfToday() { return Utilities.formatDate(new Date(),'America/Caracas','yyyy-MM-dd'); }
function rfTable(name,headers) { const book=ss(); let sheet=book.getSheetByName(name); if(!sheet){sheet=book.insertSheet(name);sheet.appendRow(headers);sheet.setFrozenRows(1);} else if(sheet.getRange(1,1,1,headers.length).getValues()[0].join('|')!==headers.join('|')) throw new Error('Encabezados incompatibles: '+name); return sheet; }
function rfLiteral(v) { return typeof v==='string' && /^[=+\-@]/.test(v) ? "'"+v : v; }
function thAudit(book,cedula,antes,despues,usuario,origen,hoja,fila) {
  let audit=book.getSheetByName('TH_BITACORA'); if(!audit){audit=book.insertSheet('TH_BITACORA');audit.appendRow(['Fecha','Usuario','Cedula','Anterior','Nuevo','Origen','Hoja','Fila']);}
  audit.appendRow([new Date().toISOString(),usuario,String(cedula),antes,despues,origen,hoja,fila].map(rfLiteral));
  thShadowSet(book,hoja,cedula,despues);
}
function thShadowSet(book,hoja,cedula,estado) {
  let shadow=book.getSheetByName('TH_ESTADOS'); if(!shadow){shadow=book.insertSheet('TH_ESTADOS');shadow.appendRow(['Hoja','Cedula','Estado']);}
  const values=shadow.getDataRange().getValues(); const idx=values.findIndex(function(r,i){return i>0&&r[0]===hoja&&String(r[1])===String(cedula);});
  if(idx<0) shadow.appendRow([hoja,String(cedula),estado]); else shadow.getRange(idx+1,3).setValue(estado);
}
function thCambiarEstado(token,hoja,cedula,anterior,nuevo) {
  const usuario=finSesion(token), lock=LockService.getScriptLock();lock.waitLock(30000);
  try {
    nuevo=normTxt(nuevo);if(['ACTIVO','INACTIVO'].indexOf(nuevo)<0)throw new Error('Estado inválido');
    const h=sh(hoja),est=estructura(h),fila=buscarFilaPorCedula(h,est,String(cedula));
    if(!fila)throw new Error('Empleado no encontrado. Sincroniza nuevamente.');
    if(est.idxEstado<0)throw new Error('La base requiere una columna ESTADO para conservar la fila y sus fórmulas.');
    const antes=normTxt(h.getRange(fila,est.idxEstado+1).getValue()||'ACTIVO');
    if(antes!==normTxt(anterior))throw new Error('El estado cambió desde otra sesión. Actualiza antes de continuar.');
    // En el piloto la base es unificada. No se mueve ni elimina ninguna fila.
    if(antes===nuevo)return {ok:true,estado:nuevo};
    h.getRange(fila,est.idxEstado+1).setValue(nuevo);thAudit(ss(),cedula,antes,nuevo,usuario,'webapp',h.getName(),fila);SpreadsheetApp.flush();
    return {ok:true,estado:nuevo};
  }finally{lock.releaseLock();}
}
// Instalar una sola vez desde Apps Script. Inicializa el estado anterior para pegados de varias celdas.
function prepararRF20261029() {
  const book=ss();
  [HOJA_ACTIVOS,HOJA_INACTIVOS].forEach(function(name){const h=book.getSheetByName(name);if(!h)return;const est=estructura(h);if(est.idxEstado<0)throw new Error('Falta ESTADO en '+name);if(h.getLastRow()<est.dataStart)return;h.getRange(est.dataStart,1,h.getLastRow()-est.dataStart+1,est.mapa.length).getValues().forEach(function(r){if(r[est.idxCedula])thShadowSet(book,name,String(r[est.idxCedula]),normTxt(r[est.idxEstado]||'ACTIVO'));});});
}
// Disparador simple del archivo vinculado: no amplía permisos ni crea credenciales.
function onEdit(e) { auditarEstadoSheet(e); }
function auditarEstadoSheet(e) {
  if(!e||!e.range)return;
  const h=e.range.getSheet(),name=h.getName();if([HOJA_ACTIVOS,HOJA_INACTIVOS].indexOf(name)<0)return;
  const est=estructura(h),col=est.idxEstado+1;if(col<1||e.range.getColumn()>col||e.range.getLastColumn()<col)return;
  const lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    const book=e.source,shadow=book.getSheetByName('TH_ESTADOS'),values=shadow?shadow.getDataRange().getValues():[];
    const usuario=e.user&&e.user.getEmail?e.user.getEmail():'';
    for(let fila=Math.max(est.dataStart,e.range.getRow());fila<=e.range.getLastRow();fila++){
      const cedula=String(h.getRange(fila,est.idxCedula+1).getValue()),nuevo=normTxt(h.getRange(fila,col).getValue()||'ACTIVO');if(!cedula)continue;
      const baseline=values.find(function(r){return r[0]===name&&String(r[1])===cedula;});
      const antes=e.range.getNumRows()===1&&e.range.getNumColumns()===1&&e.oldValue!==undefined?normTxt(e.oldValue||'ACTIVO'):baseline?String(baseline[2]):'No disponible';
      if(antes!==nuevo)thAudit(book,cedula,antes,nuevo,usuario||'No disponible (Google)', 'sheet',name,fila);
    }
  }finally{lock.releaseLock();}
}
const RF_BALANCE_HEADERS=['ID','Cuenta','Periodo','Valor','Oficial','Anterior','Fecha','Usuario','Motivo','RevisionAnterior'];
const RF_MONTH_HEADERS=['Cuenta','Periodo','SaldoInicial','Ingresos','Egresos','SaldoFinal','Oficial','Actualizado','Usuario'];
function finPersistirSaldos(account,data,usuario) {
  // Tabla nueva derivada de movimientos y ajustes. Las fuentes originales no se sobreescriben.
  const sheet=rfTable('FIN_SALDOS',RF_MONTH_HEADERS),current=finTabla('FIN_SALDOS').rows.filter(function(r){return r.Cuenta!==account;});
  const rows=accountMonths(data,account,rfToday()).map(function(m){return {Cuenta:account,Periodo:m.periodo,SaldoInicial:m.inicial===null?'':m.inicial,Ingresos:m.entradas,Egresos:m.salidas,SaldoFinal:m.final===null?'':m.final,Oficial:m.oficial===null?'':m.oficial,Actualizado:new Date().toISOString(),Usuario:usuario};});
  const previousRows=sheet.getLastRow()-1;
  const all=current.concat(rows).map(function(r){return RF_MONTH_HEADERS.map(function(h){return rfLiteral(r[h]===undefined?'':r[h]);});});
  if(all.length){if(all.length+1>sheet.getMaxRows())sheet.insertRowsAfter(sheet.getMaxRows(),all.length+1-sheet.getMaxRows());sheet.getRange(2,1,all.length,RF_MONTH_HEADERS.length).setValues(all);}
  if(previousRows>all.length)sheet.getRange(all.length+2,1,previousRows-all.length,RF_MONTH_HEADERS.length).clearContent();
  // Cada cuenta conserva el mismo inicio y el número de meses solo crece; no se borran registros fuente.
}
function finCorregirSaldo(token,b) {
  const usuario=finSesion(token),lock=LockService.getScriptLock();lock.waitLock(30000);
  try{
    const data=finList(),preview=balancePreview(data,b.cuenta,b.periodo,b.valor,b.oficial,rfToday(),String(b.motivo||''));
    if(!b.confirmar)return {ok:true,preview:preview};
    if(b.revision!==preview.revision||Number(b.meses)!==preview.afectados.length)throw new Error('Los datos cambiaron. Revisa una nueva vista previa antes de confirmar.');
    const sheet=rfTable('FIN_AJUSTES_SALDO',RF_BALANCE_HEADERS),edit=Object.assign({},preview.edit,{ID:'SAL-'+Utilities.getUuid(),Fecha:new Date().toISOString(),Usuario:usuario,Anterior:preview.anterior===null?'':preview.anterior,RevisionAnterior:preview.revision});
    sheet.getRange(sheet.getLastRow()+1,1,1,RF_BALANCE_HEADERS.length).setNumberFormat('@').setValues([RF_BALANCE_HEADERS.map(function(k){return rfLiteral(edit[k]);})]);
    const updated=finList();finPersistirSaldos(b.cuenta,updated,usuario);SpreadsheetApp.flush();
    return {ok:true,preview:preview,data:updated};
  }finally{lock.releaseLock();}
}
function finReporte(token,request) {
  const usuario=finSesion(token),lock=LockService.getScriptLock();lock.waitLock(30000);
  try {
    const data=reportData(finList(),request,rfToday());
    const copy={version:2,periodo:request.desde+'_'+request.hasta,creado:new Date().toISOString(),usuario:usuario,seleccion:request,data:data};
    // Una nueva revisión separada por tipo. Las copias antiguas de FIN_CIERRES permanecen intactas.
    const sheet=rfTable('FIN_REPORTES',['ID','Creado','Usuario','Tipo','Desde','Hasta','Parte','Partes','Contenido']),json=JSON.stringify(copy),chunks=[];
    for(let i=0;i<json.length;i+=30000)chunks.push(json.slice(i,i+30000));
    const id='REP-'+Utilities.getUuid(),rows=chunks.map(function(s,i){return [id,copy.creado,usuario,request.tipo,request.desde,request.hasta,i+1,chunks.length,JSON.stringify(s)];});
    const start=sheet.getLastRow()+1;if(start+rows.length-1>sheet.getMaxRows())sheet.insertRowsAfter(sheet.getMaxRows(),start+rows.length-1-sheet.getMaxRows());
    sheet.getRange(start,1,rows.length,9).setNumberFormat('@').setValues(rows);SpreadsheetApp.flush();return {ok:true,cierre:copy};
  }finally{lock.releaseLock();}
}

function finPrepare2026(usuario) {
 const lock=LockService.getScriptLock();lock.waitLock(30000);
 try {
  if(ss().getSheetByName('FIN_MIGRACION_20261106'))return;
  // También permite instalar Finanzas sin cargar archivos ni movimientos de ejemplo.
  rfTable('FIN_CONTROL',['Parametro','Valor']);rfTable('FIN_MOVIMIENTOS',FIN_HEADERS);
  rfTable('FIN_CATEGORIAS',['Codigo','Nombre','Tipo']);
  const accounts=rfTable('FIN_CUENTAS',['Cuenta','Banco','Titularidad','Moneda','SaldoInicial','FechaSaldoInicial']);
  const data=finList(), migrated=migrateFinance2026(data,FIN_INITIAL_BALANCES_2026), table=finTabla('FIN_CUENTAS');
  migrated.cuentas.forEach(function(c,i){accounts.getRange(i+2,1,1,table.headers.length).setValues([table.headers.map(function(k){return rfLiteral(c[k]===undefined?'':c[k]);})]);});
  const edits=rfTable('FIN_AJUSTES_SALDO',RF_BALANCE_HEADERS);
  migrated.ajustes.filter(function(a){return String(a.ID).indexOf('BASE2026-')===0;}).forEach(function(a){if(!finTabla('FIN_AJUSTES_SALDO').rows.some(function(old){return old.ID===a.ID;}))edits.appendRow(RF_BALANCE_HEADERS.map(function(k){return rfLiteral(a[k]===undefined?'':a[k]);}));});
  const control=finTabla('FIN_CONTROL');
  ['FechaSaldoInicial','SaldoInicialGlobal','CorteHistorico','Moneda'].forEach(function(k){let value=migrated.control[k];if(k==='CorteHistorico'&&!value)value='2026-01-01';if(k==='Moneda'&&!value)value='Bs';const i=control.rows.findIndex(function(r){return r.Parametro===k;});if(i<0)control.hoja.appendRow([k,value===undefined?'':value]);else control.hoja.getRange(i+2,2).setValue(value===undefined?'':value);});
  const updated=finList();updated.cuentas.forEach(function(c){finPersistirSaldos(c.Cuenta,updated,usuario);});
  rfTable('FIN_MIGRACION_20261106',['Version','Fecha']).appendRow([1,new Date().toISOString()]);
  SpreadsheetApp.flush();
 }finally{lock.releaseLock();}
}
// Números de cuenta reales por titularidad y banco (fuente: administración CorpSan).
// La migración los asigna una sola vez a los bancos ya registrados; luego se editan normal.
const FIN_NUMEROS_CUENTA = {
 'Personal|ACTIVO':'0171-0006-8060-0009-8132','Personal|BANPLUS':'0174-0152-1915-2412-3443',
 'Personal|BNC':'0191-0151-7021-0007-0233','Personal|MERCANTIL':'0105-0125-3511-2507-6437',
 'Personal|TESORO':'0163-0402-6140-2301-5436','Personal|VENEZUELA':'0102-0453-4100-0001-5558',
 'Jurídico|ACTIVO':'0171-0017-3660-0063-7611','Jurídico|BANPLUS':'0174-0152-1015-2412-5216',
 'Jurídico|BNC':'0191-0151-7121-0000-2764','Jurídico|MERCANTIL':'0105-0054-1810-5451-2701',
 'Jurídico|PROVINCIAL':'0108-0257-1501-0013-2530','Jurídico|TESORO':'0163-0402-6840-2301-5438',
 'Jurídico|VENEZUELA':'0102-0453-4100-0003-7633'
};
function finBancoClave(c){
 const n=normalizedText(c.Banco||c.Cuenta);
 if(/\bACTIVO\b/.test(n))return 'ACTIVO';
 if(/\bBANPLUS\b/.test(n))return 'BANPLUS';
 if(/\b(BNC|NACIONAL DE CREDITO)\b/.test(n))return 'BNC';
 if(/\b(MERC|MERCANTIL)\b/.test(n))return 'MERCANTIL';
 if(/\b(PROV|PROVINCIAL)\b/.test(n))return 'PROVINCIAL';
 if(/\bTESORO\b/.test(n))return 'TESORO';
 if(/\b(BDV|VENEZUELA)\b/.test(n))return 'VENEZUELA';
 return '';
}
// Migra una sola vez: agrega la columna Numero a FIN_CUENTAS y rellena la de los bancos existentes.
// Escanea la hoja cruda (como finCuentaRow) para tolerar filas vacías intermedias.
function finNumerosCuenta(usuario) {
 const lock=LockService.getScriptLock();lock.waitLock(30000);
 try {
  if(ss().getSheetByName('FIN_NUMEROS_20261112'))return;
  const t=finTabla('FIN_CUENTAS');
  let headers=t.headers;
  if(headers.indexOf('Numero')<0){headers=headers.concat(['Numero']);if(t.hoja.getMaxColumns()<headers.length)t.hoja.insertColumnsAfter(t.hoja.getMaxColumns(),headers.length-t.hoja.getMaxColumns());t.hoja.getRange(1,1,1,headers.length).setValues([headers]);}
  const col= headers.indexOf('Numero')+1,idxCuenta=headers.indexOf('Cuenta'),idxBanco=headers.indexOf('Banco'),idxTitular=headers.indexOf('Titularidad');
  if(t.hoja.getLastRow()>=2){
   const crudo=t.hoja.getRange(2,1,t.hoja.getLastRow()-1,headers.length).getValues();
   crudo.forEach(function(r,i){
    if(!String(r[idxCuenta]))return;
    if(String(r[col-1]||'').trim())return;
    const numero=FIN_NUMEROS_CUENTA[accountKind({Titularidad:r[idxTitular]})+'|'+finBancoClave({Banco:r[idxBanco],Cuenta:r[idxCuenta]})];
    if(numero)t.hoja.getRange(i+2,col).setNumberFormat('@').setValue(rfLiteral(numero));
   });
  }
  rfTable('FIN_NUMEROS_20261112',['Version','Fecha','Usuario']).appendRow([1,new Date().toISOString(),usuario||'']);
  SpreadsheetApp.flush();
 }finally{lock.releaseLock();}
}
function finCuentaSave(token,input,operacion) {
 const usuario=finSesion(token),lock=LockService.getScriptLock();lock.waitLock(30000);
 try {
  const t=finTabla('FIN_CUENTAS'),plan=bankSavePlan(input,t.rows,operacion),prior=plan.prior;
  const data=Object.assign({},plan.row,{Cuenta:prior?prior.Cuenta:'CTA-'+Utilities.getUuid()});
  let headers=t.headers;
  ['Numero','Logo'].forEach(function(columna){
   if(headers.indexOf(columna)<0){headers=headers.concat([columna]);if(t.hoja.getMaxColumns()<headers.length)t.hoja.insertColumnsAfter(t.hoja.getMaxColumns(),headers.length-t.hoja.getMaxColumns());t.hoja.getRange(1,1,1,headers.length).setValues([headers]);}
  });
  const idx=prior?finCuentaRow(t,prior.Cuenta):t.hoja.getLastRow()+1;
  t.hoja.getRange(idx,1,1,headers.length).setNumberFormat('@').setValues([headers.map(function(k){return rfLiteral(data[k]===undefined?'':data[k]);})]);
  // Cambiar el saldo base desde Bancos invalida el arrastre previo desde ese mes.
  if(prior&&(Number(prior.SaldoInicial)!==data.SaldoInicial||prior.FechaSaldoInicial!==data.FechaSaldoInicial)){
   const sheet=rfTable('FIN_AJUSTES_SALDO',RF_BALANCE_HEADERS),edit={ID:'SAL-'+Utilities.getUuid(),Cuenta:data.Cuenta,Periodo:data.FechaSaldoInicial.slice(0,7),Valor:data.SaldoInicial,Oficial:'',Anterior:prior.SaldoInicial,Fecha:new Date().toISOString(),Usuario:usuario,Motivo:'Saldo base actualizado en Bancos'};
   sheet.appendRow(RF_BALANCE_HEADERS.map(function(k){return rfLiteral(edit[k]===undefined?'':edit[k]);}));
  }
  finCuentaAudit(usuario,prior?'EDITAR':'CREAR',data.Cuenta,prior||null,data);finCuentaClearGlobal();
  finPersistirSaldos(data.Cuenta,finList(),usuario);SpreadsheetApp.flush();return {ok:true,operacion:prior?'editar':'crear',data:finList()};
 }finally{lock.releaseLock();}
}

// Usa la fila real de la hoja, incluso si existen filas vacías intermedias.
function finCuentaRow(table,account){
 if(table.hoja.getLastRow()<2)throw new Error('El banco ya no existe.');
 const column=table.headers.indexOf('Cuenta'),rows=table.hoja.getRange(2,1,table.hoja.getLastRow()-1,table.headers.length).getValues();
 const idx=rows.findIndex(function(r){return String(r[column])===String(account);});
 if(idx<0)throw new Error('El banco ya no existe. Actualiza la lista.');return idx+2;
}
function finCuentaAudit(usuario,accion,cuenta,antes,despues){
 rfTable('FIN_CUENTAS_BITACORA',['Fecha','Usuario','Accion','Cuenta','Antes','Despues']).appendRow([new Date().toISOString(),usuario,accion,cuenta,JSON.stringify(antes),JSON.stringify(despues)].map(rfLiteral));
}
function finCuentaClearGlobal(){
 const t=finTabla('FIN_CONTROL'),idx=t.hoja.getDataRange().getValues().findIndex(function(r,i){return i>0&&r[t.headers.indexOf('Parametro')]==='SaldoInicialGlobal';});
 if(idx>0)t.hoja.getRange(idx+1,t.headers.indexOf('Valor')+1).setValue('');
}
function finCuentaDelete(token,account){
 const usuario=finSesion(token),lock=LockService.getScriptLock();lock.waitLock(30000);
 try{
  account=String(account||'');const data=finList(),prior=bankForDeletion(data,account),t=finTabla('FIN_CUENTAS'),row=finCuentaRow(t,account);
  // Nunca se eliminan movimientos, ajustes de saldo ni copias de reportes.
  finCuentaAudit(usuario,'ELIMINAR',account,prior,null);
  t.hoja.deleteRow(row);
  if(ss().getSheetByName('FIN_SALDOS')){
   const balances=finTabla('FIN_SALDOS'),before=balances.hoja.getLastRow()-1,remaining=balances.rows.filter(function(r){return String(r.Cuenta)!==account;}),values=remaining.map(function(r){return balances.headers.map(function(k){return rfLiteral(r[k]===undefined?'':r[k]);});});
   if(values.length)balances.hoja.getRange(2,1,values.length,balances.headers.length).setValues(values);
   if(before>values.length)balances.hoja.getRange(values.length+2,1,before-values.length,balances.headers.length).clearContent();
  }
  finCuentaClearGlobal();SpreadsheetApp.flush();return {ok:true,data:finList()};
 }finally{lock.releaseLock();}
}


// ════════════════════════════════════════════════════════════════
// GESTIÓN ADMINISTRATIVA — libros, cotizaciones, órdenes, pólizas,
// solvencias, comunicaciones y requisiciones sobre pestañas ADM_*.
// Las colecciones y su validación/cálculo viven en el dominio
// compartido (src/lib/adm.ts) que sync-domain añade a Code.gs.
// ════════════════════════════════════════════════════════════════
function admDef(coleccion) {
 const def=ADM_COLECCIONES[coleccion];
 if(!def) throw new Error('Colección desconocida: '+coleccion);
 return def;
}
function admSheet(coleccion) {
 const def=admDef(coleccion),headers=def.campos.map(function(c){return c.key;}),h=ss().getSheetByName(def.hoja);
 // Columnas nuevas de una pestaña ya creada: se insertan vacías en su sitio, sin perder los datos anteriores.
 if(h)admAmpliarEncabezados(h,headers);
 return rfTable(def.hoja,headers);
}
function admAmpliarEncabezados(h,headers) {
 let ancho=h.getLastColumn();
 if(ancho<1)return;
 const actuales=h.getRange(1,1,1,ancho).getValues()[0].map(function(v){return String(v);});
 while(actuales.length&&!actuales[actuales.length-1])actuales.pop();
 if(actuales.length===headers.length&&actuales.every(function(v,i){return v===headers[i];}))return;
 // Los encabezados ya escritos deben conservar su orden relativo dentro de los nuevos.
 let j=0;
 actuales.forEach(function(v){while(j<headers.length&&headers[j]!==v)j++;j++;});
 if(j>headers.length)throw new Error('Encabezados incompatibles: '+h.getName());
 for(let i=0,j=0;i<headers.length;i++){
  if(j<actuales.length&&headers[i]===actuales[j]){j++;continue;}
  if(i===0)h.insertColumnsBefore(1,1);
  else if(i<ancho)h.insertColumnsAfter(i,1);
  else if(i+1>h.getMaxColumns())h.insertColumnsAfter(h.getMaxColumns(),1);
  if(i<ancho)ancho++;
  h.getRange(1,i+1).setValue(headers[i]);
 }
}
function admValores(headers,fila) {
 return headers.map(function(k){
  const v=fila[k]===undefined||fila[k]===null?'':fila[k];
  return rfLiteral(typeof v==='number'?v:String(v));
 });
}
function admValor(v) {
 if(v instanceof Date) return Utilities.formatDate(v, ss().getSpreadsheetTimeZone(), 'yyyy-MM-dd');
 if(v===true) return 'SI';
 if(v===false) return 'NO';
 return v===null||v===undefined?'':v;
}
function admRows(coleccion) {
 const def=admDef(coleccion),h=admSheet(coleccion);
 const headers=def.campos.map(function(c){return c.key;});
 const ultima=h.getLastRow(),out=[];
 if(ultima<2)return out;
 h.getRange(2,1,ultima-1,headers.length).getValues().forEach(function(r,i){
  if(!r.join(''))return;
  const o={_fila:2+i};
  headers.forEach(function(k,j){o[k]=admValor(r[j]);});
  out.push(o);
 });
 return out;
}
function admList(coleccionCsv) {
 const hoy=rfToday();
 const pedidas=String(coleccionCsv||'').split(',').map(function(s){return s.trim();}).filter(Boolean);
 const datos={},siguiente={};
 pedidas.forEach(function(c){
  const def=admDef(c); // falla claro si la colección no existe
  datos[c]=admRows(c);
  const sig=admSiguiente(c,datos[c],hoy);
  if(sig)siguiente[c]=sig;
 });
 return {ok:true,hoy:hoy,datos:datos,siguiente:siguiente};
}
function admSave(token,coleccion,datos) {
 const usuario=finSesion(token);
 const def=admDef(coleccion);
 const lock=LockService.getScriptLock();lock.waitLock(30000);
 try {
  const filas=admRows(coleccion);
  const preparada=admPreparar(coleccion,datos||{},filas,rfToday());
  if(preparada.error)return {ok:false,msg:preparada.error};
  const fila=preparada.fila;
  const existente=fila.ID?filas.find(function(f){return String(f.ID)===String(fila.ID);}):null;
  if(datos&&datos.ID&&!existente)throw new Error('El registro ya no existe. Actualiza la lista.');
  const h=admSheet(coleccion);
  const headers=def.campos.map(function(c){return c.key;});
  const target=existente?existente._fila:h.getLastRow()+1;
  if(target>h.getMaxRows())h.insertRowsAfter(h.getMaxRows(),target-h.getMaxRows());
  h.getRange(target,1,1,headers.length).setNumberFormat('@').setValues([admValores(headers,fila)]);
  admAudit(usuario,existente?'EDITAR':'CREAR',coleccion,String(fila.ID),existente||null,fila);
  SpreadsheetApp.flush();
  return {ok:true,msg:existente?'Registro actualizado':'Registro creado',id:String(fila.ID)};
 } finally { lock.releaseLock(); }
}
// Importación en lote: una sola escritura para todas las filas válidas. Si alguna
// falla no se guarda nada; lo ya registrado se omite en vez de duplicarse y solo se
// completa, en su misma fila, con los campos que le faltaban.
function admImport(token,coleccion,filas,fuente) {
 const usuario=finSesion(token);
 const def=admDef(coleccion);
 const lock=LockService.getScriptLock();lock.waitLock(30000);
 try {
  const res=admPrepararImportacion(coleccion,Array.isArray(filas)?filas:[],admRows(coleccion),rfToday());
  if(res.errores.length)return {ok:false,msg:'No se guardó nada: corrige las filas señaladas e importa de nuevo.',totalErrores:res.errores.length,errores:res.errores.slice(0,25)};
  const completadas=res.completadas||[];
  if(!res.filas.length&&!completadas.length)return {ok:true,creadas:0,omitidas:res.duplicadas.length,completadas:0,msg:'Todos los registros ya estaban guardados.'};
  const h=admSheet(coleccion),headers=def.campos.map(function(c){return c.key;});
  // Cada registro completado se reescribe en la fila donde está: se comprueba antes de tocar nada.
  completadas.forEach(function(fila){
   if(String(h.getRange(fila._fila,1,1,1).getValue())!==String(fila.ID))throw new Error('El registro '+fila.ID+' cambió de sitio. Actualiza la lista y vuelve a importar.');
  });
  completadas.forEach(function(fila){h.getRange(fila._fila,1,1,headers.length).setNumberFormat('@').setValues([admValores(headers,fila)]);});
  if(res.filas.length){
   const desde=h.getLastRow()+1,hasta=desde+res.filas.length-1;
   if(hasta>h.getMaxRows())h.insertRowsAfter(h.getMaxRows(),hasta-h.getMaxRows());
   h.getRange(desde,1,res.filas.length,headers.length).setNumberFormat('@').setValues(res.filas.map(function(fila){return admValores(headers,fila);}));
  }
  admAudit(usuario,'IMPORTAR',coleccion,(res.filas.length+completadas.length)+' registro(s)',null,{fuente:String(fuente||''),creadas:res.filas.length,omitidas:res.duplicadas.length,completadas:completadas.map(function(f){return f.ID;}),ids:res.filas.map(function(f){return f.ID;})});
  SpreadsheetApp.flush();
  return {ok:true,creadas:res.filas.length,omitidas:res.duplicadas.length,completadas:completadas.length,msg:'Importación guardada: '+res.filas.length+' registro(s) nuevo(s)'+(completadas.length?' y '+completadas.length+' completado(s).':'.')};
 } finally { lock.releaseLock(); }
}
function admDel(token,coleccion,id) {
 const usuario=finSesion(token);
 admDef(coleccion);
 const lock=LockService.getScriptLock();lock.waitLock(30000);
 try {
  const filas=admRows(coleccion);
  const fila=filas.find(function(f){return String(f.ID)===String(id);});
  if(!fila)return {ok:false,msg:'El registro ya no existe. Actualiza la lista.'};
  admSheet(coleccion).deleteRow(fila._fila);
  admAudit(usuario,'ELIMINAR',coleccion,String(id),fila,null);
  SpreadsheetApp.flush();
  return {ok:true,msg:'Registro eliminado'};
 } finally { lock.releaseLock(); }
}
function admAudit(usuario,accion,coleccion,id,antes,despues) {
 const sheet=rfTable('ADM_BITACORA',['Fecha','Usuario','Coleccion','Accion','ID','Antes','Despues']);
 sheet.appendRow([new Date().toISOString(),usuario,coleccion,accion,id,
  antes?JSON.stringify(antes):'',despues?JSON.stringify(despues):''].map(rfLiteral));
}
function admResumen() {
 const hoy=rfToday();
 const datos={
  DECLARACIONES:admRows('DECLARACIONES'),
  POLIZAS:admRows('POLIZAS'),
  SOLVENCIAS:admRows('SOLVENCIAS'),
  FACTURAS:admRows('FACTURAS'),
  COMUNICACIONES:admRows('COMUNICACIONES'),
  COTIZACIONES:admRows('COTIZACIONES')
 };
 return Object.assign({ok:true},admCalcularResumen(datos,hoy));
}
