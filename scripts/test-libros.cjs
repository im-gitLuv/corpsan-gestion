const assert = require('node:assert/strict'), fs = require('node:fs');
const load = require('./load-ts.cjs');
const a = load('src/lib/adm.ts'), i = load('src/lib/adm-import.ts'), l = load('src/lib/libro-import.ts'), e = load('src/lib/libro-export.ts');
const { construirXlsx } = load('src/lib/fin-excel.ts');
const periodo = { desde: '2026-11-01', hasta: '2026-11-30' };
const csv = (rows, sep = ';') => rows.map(r => r.map(v => '"' + String(v ?? '').replace(/"/g, '""') + '"').join(sep)).join('\r\n');
const plantilla = (tipo, fila, sep = ';') => csv([
  ['CORPORACION SANTAMARIA C.A.'], ['Libro de '+tipo], ['Del 01/11/2026 al 30/11/2026'],
  [], a.ADM_LIBRO_COLUMNAS[tipo].map(c => c.label), a.ADM_LIBRO_COLUMNAS[tipo].map(c => fila[c.key] ?? ''),
  ['', '', '', 'TOTALES'], ['Resumen de Créditos y Débitos'],
], sep);
for (const [tipo, cantidad] of [['COMPRAS',32],['VENTAS',29]]) {
  assert.equal(a.ADM_LIBRO_COLUMNAS[tipo].length, cantidad);
  const fila = { Fecha: '09/07/26', RIF: 'J000000001', Proveedor: 'Proveedor; con "comillas"\ny varias líneas', Cliente: 'Cliente; con "comillas"\ny varias líneas',
    Factura: '000002626', NControl: '000002126', TipoTransaccion: '01 Registro', Operacion: 1 };
  a.ADM_LIBRO_COLUMNAS[tipo].filter(c => c.tipo === 'numero' && c.key !== 'Operacion').forEach((c, n) => { fila[c.key] = c.key.startsWith('Alicuota') ? 16 : (101 + n) + ',25'; });
  for (const sep of [';',',','\t']) {
    const parsed = i.parsearImportacion(tipo, '\uFEFF'+plantilla(tipo,fila,sep), { desde:'2026-12-01',hasta:'2026-12-31' });
    assert.equal(parsed.error,''); assert.deepEqual(parsed.errores,[]); assert.equal(parsed.entradas.length,1);
    const f = parsed.entradas[0];
    assert.equal(f.Fecha,'2026-07-09'); assert.equal(f.PeriodoDesde,'2026-11-01'); assert.equal(f.PeriodoHasta,'2026-11-30');
    assert.equal(f.Factura,'000002626'); assert.equal(f.NControl,'000002126'); assert.equal(f.BaseImportacion, l.numeroLibro(fila.BaseImportacion));
    assert.equal(f.Base,l.numeroLibro(fila.Base)); assert.notEqual(f.Base,f.BaseImportacion);
    const guardado = a.admPrepararImportacion(tipo,[f],[],'2026-12-11');
    assert.deepEqual(guardado.errores,[]); assert.equal(guardado.filas.length,1);
    assert.equal(guardado.filas[0].Total,l.numeroLibro(fila.Total));
    assert.equal(a.admPrepararImportacion(tipo,[f],guardado.filas,'2026-12-11').duplicadas.length,1);
    const conflicto = a.admPrepararImportacion(tipo,[{...f,Total:f.Total+1}],guardado.filas,'2026-12-11');
    assert.equal(conflicto.errores.length,1); assert.equal(conflicto.filas.length,0);
    assert.equal(a.admPrepararImportacion(tipo,[{...f,RIF:'J000000002'}],guardado.filas,'2026-12-11').filas.length,1);
    const vuelta = i.parsearImportacion(tipo,e.csvLibro(tipo,guardado.filas,periodo));
    assert.equal(vuelta.error,''); assert.deepEqual(vuelta.errores,[]);
    for (const c of a.ADM_LIBRO_COLUMNAS[tipo]) assert.equal(vuelta.entradas[0][c.key],f[c.key],c.key);
    const hoja = e.hojaLibro(tipo,guardado.filas,periodo);
    assert.deepEqual(hoja.filas[4].map(c=>c.v),a.ADM_LIBRO_COLUMNAS[tipo].map(c=>c.label));
    assert.equal(hoja.filas[5][a.ADM_LIBRO_COLUMNAS[tipo].findIndex(c=>c.key==='Factura')].v,'000002626');
    assert.ok(construirXlsx([hoja]).length>1000);
    const html = e.htmlLibro(tipo,guardado.filas,periodo);
    assert.ok(html.includes('size:A3 landscape')); assert.ok(html.includes('IMPORTACIONES')); assert.ok(html.includes('INTERNAS'));
    assert.ok(html.includes('&quot;comillas&quot;')); assert.ok(!html.includes('<td>undefined</td>'));
  }
  const mal = i.parsearImportacion(tipo,plantilla(tipo,{...fila,Base:'ERROR DE EXCEL'}));
  assert.ok(mal.errores.some(x=>x.msg.includes('Importe no válido')));
  assert.ok(i.parsearImportacion(tipo,plantilla(tipo,fila).replace('N° Op','Sin columna')).error.includes('Faltan columnas'));
  const credito = i.parsearImportacion(tipo,plantilla(tipo,{...fila,Total:'(116,00)',Base:'-100,00',IVA:'-16,00'}));
  assert.equal(credito.entradas[0].Total,-116);
  assert.equal(a.admValidar(tipo,credito.entradas[0]),'');
}
assert.throws(()=>l.fechaLibro('31/02/26'),/Fecha no válida/);
assert.equal(l.numeroLibro('1.234.567,89'),1234567.89);
assert.equal(l.numeroLibro('0,00'),0); assert.equal(l.numeroLibro(''), '');
assert.throws(()=>l.numeroLibro('#VALUE!'),/Importe no válido/);
assert.throws(()=>l.leerCsvLibro('"sin cerrar',';'),/Comillas sin cerrar/);
const creditoValido = { Fecha:'2026-11-12',Nombre:'Persona de prueba',Cedula:'1',Tipo:'Servicio',Concepto:'Pago eventual',Monto:500,Referencia:'1',PctRetencion:0.25 };
assert.equal(a.admPreparar('RECIBOS',creditoValido,[],'2026-12-11').fila.Neto,500);
assert.equal(a.ADM_COLECCIONES.RECIBOS.campos.filter(c=>!c.oculto).some(c=>['PctRetencion','Retencion'].includes(c.key)),false);
assert.equal(a.ADM_COLECCIONES.ORDENES.campos.filter(c=>!c.oculto).some(c=>c.key==='Anticipos'),false);
assert.equal(a.admCalcularFila('ORDENES',{Monto:8000,Cobrado:2500,Anticipos:1000}).PorCobrar,5500);
if (process.argv[2]) {
  const fuentes = JSON.parse(fs.readFileSync(process.argv[2],'utf8').replace(/^\uFEFF/,''));
  let operaciones=0, incidencias=0;
  for (const fuente of fuentes) {
    const tipo = fuente.sheet.includes('COMPRAS') ? 'COMPRAS' : 'VENTAS';
    const parsed = i.parsearImportacion(tipo,csv(fuente.rows));
    const cantidad = fuente.rows.slice(5).filter(r=>/^\d+$/.test(String(r[0]??'').trim())).length;
    assert.equal(parsed.entradas.length,cantidad,fuente.file+' '+tipo+' cantidad');
    if (!cantidad) continue;
    assert.equal(parsed.error,'',fuente.file+' '+tipo);
    const lineasInvalidas = new Set(parsed.errores.map(x=>x.linea));
    if(parsed.errores.length) { incidencias+=parsed.errores.length; console.log('INCIDENCIA EN ORIGINAL:',fuente.file,tipo,JSON.stringify(parsed.errores)); }
    const validas = parsed.entradas.filter(f=>!lineasInvalidas.has(f._linea));
    const prep = a.admPrepararImportacion(tipo,validas,[],'2026-12-11');
    assert.deepEqual(prep.errores,[],fuente.file+' '+tipo+' validación');
    const retorno = i.parsearImportacion(tipo,e.csvLibro(tipo,prep.filas,{desde:parsed.entradas[0].PeriodoDesde,hasta:parsed.entradas[0].PeriodoHasta}));
    assert.deepEqual(retorno.errores,[]); assert.equal(retorno.entradas.length,prep.filas.length);
    for(const c of a.ADM_LIBRO_COLUMNAS[tipo].filter(e.esImporteLibro)) {
      const antes=validas.reduce((s,f)=>s+(Number(f[c.key])||0),0),despues=retorno.entradas.reduce((s,f)=>s+(Number(f[c.key])||0),0);
      assert.ok(Math.abs(antes-despues)<0.0001,fuente.file+' '+tipo+' '+c.key+' conciliación');
    }
    operaciones+=cantidad;
  }
  console.log(`FUENTES: ${fuentes.length} hojas, ${operaciones} operaciones revisadas; ${incidencias} incidencias originales detectadas. Importes válidos conciliados por columna.`);
}
console.log('LIBROS PASS: 32/29 columnas; grupos repetidos, comillas, multilínea, separadores, fechas, períodos, ceros, créditos, duplicados, conflictos y exportaciones.');
