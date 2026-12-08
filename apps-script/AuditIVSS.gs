/** Corrección de fechas exclusivamente: nunca llama a pagosSave ni recalcula importes. */
function csFechaIVSS(value) {
  const raw=String(valor(value)||'').slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(raw))return '';
  const date=new Date(raw+'T12:00:00Z');
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===raw?raw:'';
}
function csAuditoriaFechasIVSS(aplicar) {
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  try {
    const book=ss(),h=book.getSheetByName('PAGOS');
    if(!h)throw new Error('No existe la hoja PAGOS');
    const values=h.getDataRange().getValues(),headers=values[0]||[];
    const idx={};['ID','Periodo','Cedula','Nombre','FechaIngreso','CalculoHistorico','Origen'].forEach(function(k){idx[k]=headers.indexOf(k);if(idx[k]<0||headers.lastIndexOf(k)!==idx[k])throw new Error('Encabezado faltante o duplicado: '+k);});
    const personas={};listar('activos').data.concat(listar('inactivos').data).forEach(function(p){const k=String(p.cedula||'').replace(/\D/g,'');if(personas[k])throw new Error('Cédula duplicada en Talento Humano: '+k);personas[k]=p;});
    const rows=[],plan=[];
    for(let i=1;i<values.length;i++) {
      const row=values[i];if(!row.join(''))continue;
      const cedula=String(row[idx.Cedula]||'').replace(/\D/g,''),persona=personas[cedula];
      const fechaIVSS=persona?csFechaIVSS(persona.ingresoIVSS):'';
      const anterior=String(valor(row[idx.FechaIngreso])||'').slice(0,10);
      let fechaRecibo=anterior,snapshot=null,error='';
      const raw=row[idx.CalculoHistorico];
      if(raw){try {snapshot=JSON.parse(String(raw));if(!snapshot||typeof snapshot!=='object'||Array.isArray(snapshot))throw new Error('Detalle inválido');if(snapshot.datosTrabajador)fechaRecibo=String(snapshot.datosTrabajador.FechaIngreso||'').slice(0,10);}catch(e){error='Detalle histórico inválido';}}
      else if(row[idx.Origen]==='Historico Excel')error='Falta detalle histórico';
      const estado=!persona?'Sin expediente':!fechaIVSS?'Falta fecha de ingreso':error||(anterior===fechaIVSS&&fechaRecibo===fechaIVSS?'Coincide':'Por corregir');
      const item={fila:i+1,id:String(row[idx.ID]),periodo:String(row[idx.Periodo]),cedula:cedula,nombre:persona&&persona.nombre||String(row[idx.Nombre]),fechaAnterior:anterior,fechaReciboAnterior:fechaRecibo,fechaIVSS:fechaIVSS,estado:estado};
      rows.push(item);
      if(estado!=='Por corregir')continue;
      if(snapshot){if(!snapshot.datosTrabajador)snapshot.datosTrabajador={};snapshot.datosTrabajador.FechaIngreso=fechaIVSS;}
      plan.push({item:item,raw:raw,newRaw:snapshot?JSON.stringify(snapshot):raw});
    }
    let corrected=0;
    if(aplicar&&plan.length) {
      let log=book.getSheetByName('PAGOS_AUDITORIA_FECHAS');
      if(!log){log=book.insertSheet('PAGOS_AUDITORIA_FECHAS');log.appendRow(['Momento','ID','Periodo','Cedula','Nombre','FechaAnterior','FechaReciboAnterior','FechaIVSS','CalculoHistoricoOriginal','FormulaFechaAnterior']);log.setFrozenRows(1);}
      plan.forEach(function(p){
        const item=p.item,cell=h.getRange(item.fila,idx.FechaIngreso+1);
        log.appendRow([new Date(),item.id,item.periodo,item.cedula,item.nombre,item.fechaAnterior,item.fechaReciboAnterior,item.fechaIVSS,p.raw,cell.getFormula()]);
        cell.setValue(item.fechaIVSS).setNumberFormat('yyyy-mm-dd');
        if(p.newRaw!==p.raw)h.getRange(item.fila,idx.CalculoHistorico+1).setValue(p.newRaw);
        item.estado='Corregido';corrected++;
      });
      SpreadsheetApp.flush();
    }
    const result={revisados:rows.length,coinciden:rows.filter(function(r){return r.estado==='Coincide';}).length,discrepancias:plan.length,corregidos:corrected,pendientes:rows.filter(function(r){return ['Coincide','Por corregir','Corregido'].indexOf(r.estado)<0;}).length,periodos:Array.from(new Set(rows.map(function(r){return r.periodo;}))).sort(),detalle:rows};
    console.log(JSON.stringify(result));return result;
  } finally {lock.releaseLock();}
}
function auditarFechasIngresoIVSS(){return csAuditoriaFechasIVSS(false);}
function corregirFechasIngresoIVSS(){return csAuditoriaFechasIVSS(true);}
function resumirFechasIngresoIVSS(){
  const result=csAuditoriaFechasIVSS(false),personas={};
  result.detalle.forEach(function(d){if(!personas[d.cedula])personas[d.cedula]={nombre:d.nombre,cedula:d.cedula,fechaIVSS:d.fechaIVSS,pagos:0,pendientes:0};personas[d.cedula].pagos++;if(d.estado!=='Coincide'&&d.estado!=='Por corregir')personas[d.cedula].pendientes++;});
  const resumen={revisados:result.revisados,coinciden:result.coinciden,discrepancias:result.discrepancias,pendientes:result.pendientes,trabajadores:Object.keys(personas).map(function(k){return personas[k];})};console.log(JSON.stringify(resumen));return resumen;
}
function generarInformeFechasIngresoIVSS(){
  const result=csAuditoriaFechasIVSS(false),book=ss();let h=book.getSheetByName('PAGOS_REVISION_FECHAS');
  if(!h){h=book.insertSheet('PAGOS_REVISION_FECHAS');h.appendRow(['Revision','ID','Periodo','Cedula','Nombre','FechaGuardada','FechaRecibo','FechaIVSS','Resultado']);h.setFrozenRows(1);}
  const now=new Date(),rows=result.detalle.map(function(d){return [now,d.id,d.periodo,d.cedula,d.nombre,d.fechaAnterior,d.fechaReciboAnterior,d.fechaIVSS,d.estado];});
  if(rows.length)h.getRange(h.getLastRow()+1,1,rows.length,9).setValues(rows);
  const resumen={hoja:'PAGOS_REVISION_FECHAS',revisados:result.revisados,coinciden:result.coinciden,discrepancias:result.discrepancias,pendientes:result.pendientes,url:book.getUrl()+'#gid='+h.getSheetId()};console.log(JSON.stringify(resumen));return resumen;
}
