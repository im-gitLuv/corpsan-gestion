// Mantenimiento desde el editor. No agrega endpoints ni cambia el acceso de la app.
// El plan contiene las fuentes y cada valor anterior/nuevo; nunca se guarda en Git.
function csImportFinance2026_(plan, apply) {
 const lock=LockService.getScriptLock();lock.waitLock(30000);
 try {
  if(plan.version!==1)throw new Error('Versión de importación no válida');
  const book=SpreadsheetApp.openById(SPREADSHEET_ID),sheet=book.getSheetByName('FIN_MOVIMIENTOS');
  const headers=sheet.getRange(1,1,1,plan.headers.length).getValues()[0];
  if(headers.join('|')!==plan.headers.join('|'))throw new Error('Encabezados modificados: no se escribió ningún movimiento.');
  function literal(v){return typeof v==='string'&&/^[=+\-@]/.test(v)?"'"+v:v;}
  function canonical(v,h){if(v instanceof Date)return Utilities.formatDate(v,'America/Caracas','yyyy-MM-dd');if(h==='Monto')return String(Number(v));return String(v==null?'':v).trim();}
  function same(a,b){return headers.every(function(h){return canonical(a[h],h)===canonical(b[h],h);});}
  function read(){const values=sheet.getDataRange().getValues(),map={};values.slice(1).forEach(function(v,i){if(v[0]==='')return;const r={};headers.forEach(function(h,j){r[h]=v[j];});if(map[r.ID])throw new Error('ID duplicado en la hoja: '+r.ID);map[r.ID]={row:i+2,data:r};});return map;}
  let current=read();const allowed={};plan.changes.forEach(function(c){const r=current[c.after.ID];allowed[c.after.ID]=true;if(c.before){if(!r||(!same(r.data,c.before)&&!same(r.data,c.after)))throw new Error('Los datos cambiaron desde el respaldo: '+c.after.ID+'. No se escribió ningún movimiento.');}else if(r&&!same(r.data,c.after))throw new Error('ID nuevo ocupado: '+c.after.ID);});
  Object.keys(current).forEach(function(id){if(!allowed[id])throw new Error('Hay un movimiento no contemplado: '+id+'. Actualiza el plan.');});
  const summary={before:Object.keys(current).length,planned:plan.afterCount,new:plan.changes.filter(function(c){return !c.before;}).length,updates:plan.changes.filter(function(c){return !!c.before;}).length,duplicatesHeld:plan.duplicates.length};
  console.log('PLAN VALIDADO '+JSON.stringify(summary));if(!apply)return summary;
  const tag='FIN_RESP_20261125';
  if(!book.getSheetByName(tag))sheet.copyTo(book).setName(tag);
  ['FIN_CATEGORIAS','FIN_CONTROL','FIN_SALDOS'].forEach(function(name){const old=book.getSheetByName(name),backup=name+'_RESP_20261125';if(old&&!book.getSheetByName(backup))old.copyTo(book).setName(backup);});
  const user=Session.getEffectiveUser().getEmail()||'Importación autorizada',now=new Date().toISOString();
  function table(name,hs){let sh=book.getSheetByName(name);if(!sh){sh=book.insertSheet(name);sh.getRange(1,1,1,hs.length).setValues([hs]);}if(sh.getRange(1,1,1,hs.length).getValues()[0].join('|')!==hs.join('|'))throw new Error('Tabla incompatible: '+name);return sh;}
  function append(sh,values){if(!values.length)return;const row=sh.getLastRow()+1;if(row+values.length-1>sh.getMaxRows())sh.insertRowsAfter(sh.getMaxRows(),row+values.length-1-sh.getMaxRows());sh.getRange(row,1,values.length,values[0].length).setNumberFormat('@').setValues(values.map(function(r){return r.map(literal);}));}
  const audit=table('FIN_BITACORA',['Fecha','Usuario','Accion','ID','Antes','Despues']);
  const progress=table('FIN_IMPORT_20261125',['Periodo','Fecha','Usuario','Estado','Nuevos','Actualizados','FuenteEntradas','FuenteSalidas','DiferenciaEntradas','DiferenciaSalidas','DiferenciaCierre','Nota']);
  const cats=book.getSheetByName('FIN_CATEGORIAS'),catHeaders=cats.getRange(1,1,1,3).getValues()[0];
  if(catHeaders.join('|')!=='Codigo|Nombre|Tipo')throw new Error('Catálogo incompatible');
  const catRows=plan.categories.map(function(c){return [c.Codigo,c.Nombre,c.Tipo];});
  if(catRows.length+1>cats.getMaxRows())cats.insertRowsAfter(cats.getMaxRows(),catRows.length+1-cats.getMaxRows());cats.getRange(2,1,catRows.length,3).setNumberFormat('@').setValues(catRows);
  for(let month=1;month<=11;month++){
   const period='2026-'+('0'+month).slice(-2),items=plan.changes.filter(function(c){return c.period===period;});
   current=read();const writes=[],logs=[];let next=sheet.getLastRow()+1,created=0,updated=0;
   items.forEach(function(c){const old=current[c.after.ID];if(old&&same(old.data,c.after))return;const values=headers.map(function(h){return h==='Monto'?Number(c.after[h]):literal(c.after[h]||'');});writes.push({row:old?old.row:next++,values:values});logs.push([now,user,'IMPORTAR_OFICIAL_20261125',c.after.ID,JSON.stringify(c.before),JSON.stringify(c.after)]);if(old)updated++;else created++;});
   if(next-1>sheet.getMaxRows())sheet.insertRowsAfter(sheet.getMaxRows(),next-1-sheet.getMaxRows());
   writes.sort(function(a,b){return a.row-b.row;});
   for(let i=0;i<writes.length;){let end=i+1;while(end<writes.length&&writes[end].row===writes[end-1].row+1)end++;sheet.getRange(writes[i].row,1,end-i,headers.length).setNumberFormat('@').setValues(writes.slice(i,end).map(function(w){return w.values;}));i=end;}
   SpreadsheetApp.flush();current=read();items.forEach(function(c){if(!current[c.after.ID]||!same(current[c.after.ID].data,c.after))throw new Error('Verificación posterior falló en '+period+': '+c.after.ID);});
   append(audit,logs);
   const expected=plan.monthly.find(function(m){return m.period===period;});
   const status=month===11?'ABIERTO':Number(expected.inDifference)===0&&Number(expected.outDifference)===0&&Number(expected.closingDifference)===0?'DETALLE COTEJADO':'NO CUADRA';
   append(progress,[[period,now,user,status,created,updated,expected.sourceIn,expected.sourceOut,expected.inDifference,expected.outDifference,expected.closingDifference,'Cotejo del detalle; certificación final pendiente de totales declarados e incidencias.']]);
   console.log(period+' LEÍDO Y VERIFICADO: '+created+' nuevos, '+updated+' actualizados. '+status);
  }
  const control=book.getSheetByName('FIN_CONTROL'),controlValues=control.getDataRange().getValues();
  const sourceRow=controlValues.findIndex(function(r){return r[0]==='Fuente';});if(sourceRow>=0)control.getRange(sourceRow+1,2).setValue(plan.controlAfter.Fuente);
  const final=read();if(Object.keys(final).length!==plan.afterCount)throw new Error('Conteo final distinto al plan');
  const data=finList();data.cuentas.forEach(function(c){finPersistirSaldos(c.Cuenta,data,user);});
  SpreadsheetApp.flush();console.log('CARGA TERMINADA: '+Object.keys(final).length+' movimientos. Hay incidencias pendientes; no se certifica el cierre ni se amplía el corte histórico.');
  return {ok:true,count:Object.keys(final).length,certified:false};
 }finally{lock.releaseLock();}
}
