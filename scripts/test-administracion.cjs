const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict'), ts = require('typescript');

// ── 1) Dominio puro (src/lib/adm.ts) ──────────────────────────────
const context = { exports: {}, require, Date, Intl, console, Object, Number, Math, JSON, String, RegExp, Array };
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/adm.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, context);
const a = context.exports;

// Validaciones de formulario
assert.equal(a.admValidar('COMPRAS', { Fecha: '2026-11-12', Proveedor: 'Inversiones XYZ', Base: 1000, Concepto: 'Compra de materiales' }), '');
assert.match(a.admValidar('COMPRAS', { Fecha: '2026-11-12', Base: 1000, Concepto: 'x' }), /Proveedor/);
assert.match(a.admValidar('COMPRAS', { Fecha: '12-11-2026', Proveedor: 'x', Base: 1, Concepto: 'x' }), /formato de fecha/);
assert.match(a.admValidar('COMPRAS', { Fecha: '2026-11-12', Proveedor: 'x', Base: 'inválido', Concepto: 'x' }), /número válido/);
assert.match(a.admValidar('COMPRAS', { Fecha: '2026-11-12', Proveedor: 'x', Base: 1, Concepto: 'x', Tipo: 'Otro raro' }), /no válido/);
assert.equal(a.admValidar('RECIBOS', { Fecha: '2026-11-12', Nombre: 'x', Cedula: '1', Tipo: 'Servicio', Concepto: 'x', Monto: 100, Referencia: '1' }), '');

// Cálculos derivados
assert.equal(a.admCalcularFila('COMPRAS', { Base: 1000, IVA: 160 }).Total, 1160);
assert.equal(a.admCalcularFila('FACTURAS', { Base: 1000, IVA: 160, MontoCobrado: 500 }).Saldo, 660);
assert.equal(a.admCalcularFila('RECIBOS', { Monto: 500, PctRetencion: 0.02 }).Retencion, 0);
assert.equal(a.admCalcularFila('RECIBOS', { Monto: 500, PctRetencion: 0.02 }).Neto, 500);
assert.equal(a.admCalcularFila('ORDENES', { Monto: 8000, Cobrado: 2500 }).PorCobrar, 5500);

// Alertas de declaraciones: 5 días antes y 1 día antes
const decl = a.admEstadoDeclaracion({ Estatus: 'Declarada' }, '2026-11-12');
assert.equal(decl.estado, 'Declarada'); assert.equal(decl.alerta, 'declarada'); assert.equal(decl.dias, null);
assert.equal(a.admEstadoDeclaracion({ FechaLimite: '2026-11-15' }, '2026-11-12').alerta, 'cinco');
assert.equal(a.admEstadoDeclaracion({ FechaLimite: '2026-11-13' }, '2026-11-12').alerta, 'manana');
assert.equal(a.admEstadoDeclaracion({ FechaLimite: '2026-11-12' }, '2026-11-12').alerta, 'hoy');
assert.equal(a.admEstadoDeclaracion({ FechaLimite: '2026-11-11' }, '2026-11-12').alerta, 'vencida');
assert.equal(a.admEstadoDeclaracion({ FechaLimite: '2026-11-18' }, '2026-11-12').alerta, 'ok');
assert.equal(a.admEstadoDeclaracion({}, '2026-11-12').alerta, 'sinfecha');

// Vigencia de pólizas y solvencias
assert.equal(a.admVigencia('2026-12-12', '2026-11-12'), 'Por vencer');
assert.equal(a.admVigencia('2027-10-01', '2026-11-12'), 'Vigente');
assert.equal(a.admVigencia('2026-11-05', '2026-11-12'), 'Vencida');
assert.equal(a.admVigencia('', '2026-11-12'), 'Sin fecha');

// Consecutivos: máximo global por prefijo y año
const filas = [
  { ID: 'CS-2026-I-AD-00002' }, { ID: 'CS-2026-E-OP-00007' }, { ID: 'CS-2025-I-AD-00999' }, { ID: 'OT-2026-00031' },
];
assert.equal(a.admConsecutivo(filas, 'ID', 'CS', 2026), 7);
assert.equal(a.admConsecutivo(filas, 'ID', 'CS', 2025), 999);
assert.equal(a.admConsecutivo(filas, 'ID', 'OT', 2026), 31);
assert.equal(a.admSiguiente('COMUNICACIONES', filas, '2026-11-12'), 'CS-2026-[I|E]-[OP|AD|DIR]-00008');
assert.equal(a.admSiguiente('ORDENES', filas, '2026-11-12'), 'OT-2026-0032');
// El consecutivo se reinicia cada año y sigue el año de la fecha del documento.
const recibos = [{ ID: 'REC-2026-0003' }, { ID: 'REC-2025-0040' }, { ID: 'REC-2024-0012' }];
assert.equal(a.admSiguienteEn('RECIBOS', recibos, '2026-12-10'), 'REC-2026-0004');
assert.equal(a.admSiguienteEn('RECIBOS', recibos, '2027-01-05'), 'REC-2027-0001');
assert.equal(a.admSiguienteEn('RECIBOS', recibos, '2025-06-01'), 'REC-2025-0041');
assert.equal(a.admSiguienteEn('COMUNICACIONES', filas, '2027-02-01'), 'CS-2027-[I|E]-[OP|AD|DIR]-00001');
// Las marcas internas del formulario (_clienteAuto, _MontoAuto…) no se guardan en la hoja.
const marca = a.admPreparar('COTIZACIONES', { Fecha: '2026-12-11', Cliente: 'Cliente Demo', Concepto: 'x', Moneda: 'USD', Monto: 10, _ClienteAuto: 'Cliente Demo', _MontoAuto: '10' }, [], '2026-12-11');
assert.equal(marca.error, '');
assert.equal('Cliente' in marca.fila, true);
// El guardado real escribe solo las claves del esquema (admValores en el backend):
// ninguna marca interna del formulario llega a la hoja.
const clavesEsquema = a.ADM_COLECCIONES.COTIZACIONES.campos.map((c) => c.key);
assert(clavesEsquema.includes('Cliente'));
assert.equal(clavesEsquema.some((k) => k.startsWith('_')), false);
// Sin registros previos el primero de cada año es 0001; guardar usa el año de su propia fecha.
assert.equal(a.admSiguienteEn('RECIBOS', [], '2027-03-03'), 'REC-2027-0001');
const guardado = a.admPreparar('RECIBOS', { Fecha: '2025-05-02', Nombre: 'X', Cedula: '1', RIF: '1', Tipo: 'Servicio', PctRetencion: 0.02, Concepto: 'x', Monto: 10, Referencia: 'r' }, recibos, '2026-12-10');
assert.equal(guardado.error, '');
assert.equal(guardado.fila.ID, 'REC-2025-0041');
assert.equal(a.admCodigoComunicacion(2026, 'E', 'DIR', 42, 5), 'CS-2026-E-DIR-00042');
assert.equal(a.admPad(7, 5), '00007');

// Preparación: códigos al crear, conservados al editar
const nueva = a.admPreparar('COMUNICACIONES', { Fecha: '2026-11-12', Direccion: 'I', Departamento: 'AD', Tipo: 'Carta', Asunto: 'Prueba' }, filas, '2026-11-12');
assert.equal(nueva.error, '');
assert.equal(nueva.fila.ID, 'CS-2026-I-AD-00008');
const editada = a.admPreparar('COMUNICACIONES', { ID: 'CS-2026-I-AD-00002', Fecha: '2026-11-12', Direccion: 'I', Departamento: 'AD', Tipo: 'Carta', Asunto: 'Cambio' }, filas, '2026-11-12');
assert.equal(editada.fila.ID, 'CS-2026-I-AD-00002');
assert.match(a.admPreparar('COMUNICACIONES', { Fecha: '2026-11-12', Asunto: 'x' }, [], '2026-11-12').error, /Dirección/);

// Resumen del panel
const resumen = a.admCalcularResumen({
  DECLARACIONES: [
    { ID: 'DC1', Impuesto: 'ISLR', Periodo: '2026-11', FechaLimite: '2026-11-15', Estatus: 'Programada' },
    { ID: 'DC2', Impuesto: 'IVA', Periodo: '2026-10', FechaLimite: '2026-10-20', Estatus: 'Declarada', FechaDeclarada: '2026-10-19' },
  ],
  POLIZAS: [
    { Tipo: 'Póliza', Numero: 'P1', Aseguradora: 'Seguros Caracas', Hasta: '2026-12-02' },
    { Tipo: 'Seguro', Numero: 'P2', Aseguradora: 'Otra', Hasta: '2027-09-01' },
  ],
  SOLVENCIAS: [{ Tipo: 'Alcaldía', Numero: 'SV1', Ente: 'Alcaldía de Maturín', Vencimiento: '2026-11-05' }],
  FACTURAS: [
    { ID: 'FX1', Base: 1000, IVA: 160, MontoCobrado: 1160, Cobrada: 'SI' },
    { ID: 'FX2', Base: 1000, IVA: 160, MontoCobrado: 0, Cobrada: 'NO' },
  ],
  COMUNICACIONES: [
    { ID: 'CS-2026-I-AD-00002', Fecha: '2026-02-01' }, { ID: 'CS-2026-E-DIR-00005', Fecha: '2026-03-01' },
    { ID: 'CS-2025-I-AD-00001', Fecha: '2025-03-01' },
  ],
  COTIZACIONES: [
    { ID: 'COT1', Fecha: '2026-01-10', Monto: 500, Estatus: 'Aprobada' },
    { ID: 'COT2', Fecha: '2026-02-10', Monto: 200, Estatus: 'Anulada' },
  ],
}, '2026-11-12');
assert.equal(resumen.declaraciones.length, 1);
assert.equal(resumen.declaraciones[0].estado, 'En 3 días');
assert.equal(resumen.vencimientos.length, 2); // por vencer + vencida; la vigente queda fuera
assert.equal(resumen.vencimientos[0].coleccion, 'Solvencias'); // la más próxima primero
// Una factura sin moneda indicada se cuenta en dólares; las cobradas quedan fuera.
assert.equal(resumen.facturas.porCobrarBs, 0);
assert.equal(resumen.facturas.porCobrarUsd, 1160);
assert.equal(resumen.facturas.cantidad, 1);
// Anuladas no cuentan como por cobrar y USD nunca se suma con Bs.
const resumenFacturas = a.admCalcularResumen({
  FACTURAS: [
    { ID: 'FX1', Base: 1000, IVA: 160, Cobrada: 'NO', Estatus: 'CONTABILIZADA', Moneda: 'USD' },
    { ID: 'FX2', Base: 500, IVA: 0, Cobrada: 'NO', Estatus: 'ANULADA' },
    { ID: 'FX3', Base: 200, IVA: 32, Cobrada: 'NO', Estatus: 'PAGADA' },
    { ID: 'FX4', Base: 50, IVA: 8, Cobrada: 'SI', MontoCobrado: 58 },
  ],
}, '2026-11-12');
assert.equal(resumenFacturas.facturas.porCobrarUsd, 1392); // la indicada en USD y la que no indica moneda
assert.equal(resumenFacturas.facturas.porCobrarBs, 0);
assert.equal(resumenFacturas.facturas.cantidad, 2);
// Con bolívares declarados, las dos monedas van por separado y nunca se suman.
const resumenMixto = a.admCalcularResumen({
  FACTURAS: [{ Base: 1000, IVA: 0, Cobrada: 'NO', Estatus: 'CONTABILIZADA', Moneda: 'Bs' }, { Base: 7, IVA: 0, Cobrada: 'NO', Estatus: 'PAGADA', Moneda: 'USD' }],
}, '2026-11-12');
assert.equal(resumenMixto.facturas.porCobrarUsd, 7);
assert.equal(resumenMixto.facturas.porCobrarBs, 1000);

// Importación en lote: códigos por año, duplicados por número de factura, todo o nada.
const existentes = [{ ID: 'FX-2021-0001', Factura: '0001000', Fecha: '2021-03-10', Cliente: 'Cliente Ejemplo, C.A.', Concepto: 'Transporte', Base: 1000, IVA: 160, Cobrada: 'NO' }];
const lote = a.admPrepararImportacion('FACTURAS', [
  { _linea: 2, Factura: '0001001', NControl: '00-0000101', Estatus: 'ANULADA', Moneda: 'USD', _anio: 2021 },
  { _linea: 3, Factura: '0001002', Fecha: '2021-03-16', Estatus: 'PAGADA', Moneda: 'USD', Cliente: 'Cliente Ejemplo, C.A.', Concepto: 'Flete de carga', Base: 1000.11, IVA: 160.0176, Cobrada: 'SI', MontoCobrado: 1160.1276, FechaCobro: '2023-06-20', Observaciones: 'MARZO' },
  { _linea: 4, Factura: '1000', Fecha: '2021-03-10', Estatus: 'PAGADA', Cliente: 'Cliente Ejemplo, C.A.', Concepto: 'x', Base: 5 }, // ya registrada (sin ceros)
  { _linea: 5, Factura: '0009001', Fecha: '2022-06-15', Estatus: 'CONTABILIZADA', Moneda: 'USD', Cliente: 'Cliente Ejemplo, C.A.', Concepto: 'TRANSPORTE', Base: 2000.2, IVA: '' },
], existentes, '2026-12-10');
assert.equal(lote.errores.length, 0);
assert.equal(lote.duplicadas.length, 1); assert.equal(lote.duplicadas[0].linea, 4); assert.equal(lote.duplicadas[0].id, 'FX-2021-0001');
assert.equal(lote.filas.length, 3);
// La repetida no se crea de nuevo: el registro anterior toma del archivo lo que no tenía.
assert.equal(lote.completadas.length, 1);
assert.equal(lote.completadas[0].ID, 'FX-2021-0001'); assert.equal(lote.completadas[0].Cliente, 'Cliente Ejemplo, C.A.');
assert.equal(lote.completadas[0].Estatus, 'PAGADA'); assert.equal(lote.completadas[0].Factura, '0001000');
// Un registro anterior a los campos actuales recibe estatus, moneda y datos que le faltan; lo escrito se conserva.
const anterior = { ID: 'FX-2026-0001', Factura: '0009005', Fecha: '2026-11-30', Cliente: 'Cliente anterior', Concepto: 'Servicio', Base: 1000, IVA: 160, Cobrada: 'NO', MontoCobrado: 0 };
const sobre = a.admPrepararImportacion('FACTURAS', [
  { _linea: 2, Factura: '9005', Estatus: 'PAGADA', Moneda: 'USD', NControl: '00-0000905', Direccion: 'Sector Ejemplo', Cobrada: 'SI', MontoCobrado: 1160, FechaCobro: '2026-12-05' },
  { _linea: 3, Factura: '0009005', Estatus: 'PAGADA', Moneda: 'USD' }, // repetida dentro del mismo archivo: se omite
  { _linea: 4, Factura: '0009006', Fecha: '2026-11-30', Estatus: 'ANULADA', Moneda: 'USD' },
], [anterior], '2026-12-10');
assert.equal(sobre.filas.length, 1); assert.equal(sobre.duplicadas.length, 2); assert.equal(sobre.completadas.length, 1);
const completada = sobre.completadas[0];
assert.equal(completada.ID, 'FX-2026-0001'); assert.equal(completada.Cliente, 'Cliente anterior');
assert.equal(completada.Estatus, 'PAGADA'); assert.equal(completada.Moneda, 'USD'); assert.equal(completada.NControl, '00-0000905'); assert.equal(completada.Direccion, 'Sector Ejemplo');
// Sin datos de cobro, el registro adopta el del archivo: PAGADA queda cobrada por su total.
assert.equal(completada.Cobrada, 'SI'); assert.equal(completada.MontoCobrado, 1160); assert.equal(completada.FechaCobro, '2026-12-05'); assert.equal(completada.Saldo, 0);
assert.equal(completada.Total, 1160); assert.ok(completada.Actualizado);
// Un registro que ya tiene su cobro lo conserva aunque el archivo diga otra cosa.
const cobradaAntes = { ...anterior, ID: 'FX-2026-0002', Factura: '0009007', Cobrada: 'SI', MontoCobrado: 500, FechaCobro: '2026-10-01', Estatus: 'CONTABILIZADA', Moneda: 'USD' };
assert.equal(a.admPrepararImportacion('FACTURAS', [{ Factura: '9007', Estatus: 'PENDIENTE ANNY', Cobrada: 'NO', MontoCobrado: 999 }], [cobradaAntes], '2026-12-10').completadas.length, 0);
// La anulada sin fecha usa el año indicado para su código y solo exige número y control.
assert.equal(lote.filas[0].ID, 'FX-2021-0002'); assert.equal(lote.filas[0]._anio, undefined); assert.equal(lote.filas[0]._linea, undefined);
assert.equal(lote.filas[0].Total, 0); assert.equal(lote.filas[0].Saldo, 0);
// Los importes conservan cuatro decimales (IVA del 16 % sobre céntimos).
assert.equal(lote.filas[1].ID, 'FX-2021-0003');
assert.equal(lote.filas[1].Total, 1160.1276); assert.equal(lote.filas[1].Saldo, 0); assert.equal(lote.filas[1].Observaciones, 'MARZO');
assert.equal(lote.filas[2].ID, 'FX-2022-0001'); assert.equal(lote.filas[2].Total, 2000.2); assert.equal(lote.filas[2].Saldo, 2000.2);
// Una fila inválida no se descarta en silencio: se reporta y las demás siguen preparadas.
const loteMalo = a.admPrepararImportacion('FACTURAS', [
  { _linea: 2, Factura: '0009002', Fecha: '2022-06-15', Estatus: 'PAGADO', Cliente: 'x', Concepto: 'x', Base: 1 },
  { _linea: 3, Factura: '0009003', Estatus: 'POR CONTABILIZAR', Cliente: 'x' },
], [], '2026-12-10');
assert.equal(loteMalo.filas.length, 0);
assert.equal(loteMalo.errores.map((e) => e.msg).join(' | '), 'Estatus: valor no válido | Fecha emisión es obligatorio');
assert.equal(loteMalo.errores.map((e) => e.linea).join(','), '2,3');
assert.equal(a.admPrepararImportacion('FACTURAS', [{ Factura: '0009004', Estatus: 'OTRA EMPRESA' }], [], '2026-12-10').filas.length, 1);
assert.equal(a.admClave(' 0001001 '), '1001'); assert.equal(a.admClave('00-0000101'), '00-0000101'); assert.equal(a.admClave('abc'), 'ABC');
assert.equal(resumen.comunicaciones.emitidas, 2);
assert.equal(resumen.comunicaciones.ultimo, 'CS-2026-E-DIR-00005');
assert.equal(resumen.cotizaciones.emitidas, 1);
assert.equal(resumen.cotizaciones.monto, 500);
console.log('ADM DOMINIO PASS: validaciones, cálculo derivado, alertas 5/1 día, vigencias, consecutivo global y resumen.');

// ── 2) Backend Apps Script con hojas simuladas ───────────────────
const backend = { Date, Math, JSON, console, Number, Object, Array, Map, Set, String, RegExp, Intl, Utilities: { formatDate: () => '2026-11-12', getUuid: () => 'uuid' }, CacheService: { getScriptCache: () => ({ get: () => null }) }, LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) } };
vm.createContext(backend);
vm.runInContext(fs.readFileSync('apps-script/Code.gs', 'utf8'), backend);
const tables = new Map();
function sheet(headers, name = '') {
  // Con encabezados se crea la pestaña con su fila 1 (como rfTable).
  const rows = headers && headers.length ? [[...headers]] : [];
  const s = {
    rows,
    appendRow: r => rows.push([...r]),
    setFrozenRows() {},
    getLastRow: () => rows.length,
    getLastColumn: () => Math.max(0, ...rows.map(r => r.reduce((n, v, j) => (v === '' || v === undefined) ? n : j + 1, 0))),
    getMaxRows: () => 1000,
    getMaxColumns: () => 40,
    getName: () => name,
    getDataRange: () => ({ getValues: () => rows.map(r => [...r]) }),
    getRange(row, col, n = 1, width = 1) {
      const range = {
        getValues: () => Array.from({ length: n }, (_, i) => Array.from({ length: width }, (_, j) => rows[row - 1 + i]?.[col - 1 + j] ?? '')),
        setValues: vs => { vs.forEach((v, i) => { rows[row - 1 + i] ||= []; v.forEach((x, j) => rows[row - 1 + i][col - 1 + j] = x); }); return range; },
        setNumberFormat: () => range,
        setValue: v => { rows[row - 1] ||= []; rows[row - 1][col - 1] = v; return range; },
        getValue: () => rows[row - 1]?.[col - 1] ?? '',
      };
      return range;
    },
    deleteRow(row) { rows.splice(row - 1, 1); return s; },
    insertRowsAfter() { return s; },
    insertColumnsAfter(after, n = 1) { rows.forEach(r => r.splice(after, 0, ...Array(n).fill(''))); return s; },
    insertColumnsBefore(at, n = 1) { rows.forEach(r => r.splice(at - 1, 0, ...Array(n).fill(''))); return s; },
  };
  return s;
}
const book = { getSheetByName: n => tables.get(n), insertSheet: n => { const s = sheet([], n); tables.set(n, s); return s; }, getSpreadsheetTimeZone: () => 'America/Caracas' };
backend.ss = () => book;
backend.SpreadsheetApp = { openById: () => book, flush() {} };
backend.finSesion = token => { if (token !== 'test') throw new Error('La sesión venció. Vuelve a iniciar sesión.'); return 'admin'; };
// rfToday() queda fijado en 2026-11-12: las alertas «en 3 días» son deterministas.

// Rechazo de sesión inválida sin tocar hojas
assert.throws(() => backend.admSave('bad', 'COMUNICACIONES', { Fecha: '2026-11-12', Direccion: 'I', Departamento: 'AD', Tipo: 'Carta', Asunto: 'x' }), /sesión/);
assert.equal(tables.size, 0);

// Guardar dos comunicaciones: el consecutivo es global (00001 → 00002) aunque cambie dirección/departamento
const c1 = backend.admSave('test', 'COMUNICACIONES', { Fecha: '2026-11-12', Direccion: 'I', Departamento: 'AD', Tipo: 'Carta', Asunto: 'Solicitud de materiales', Destinatario: 'Operaciones', Estado: 'En trámite' });
assert(c1.ok); assert.equal(c1.id, 'CS-2026-I-AD-00001');
const c2 = backend.admSave('test', 'COMUNICACIONES', { Fecha: '2026-11-12', Direccion: 'E', Departamento: 'DIR', Tipo: 'Oferta', Asunto: 'Segunda', Estado: 'Enviada' });
assert.equal(c2.id, 'CS-2026-E-DIR-00002');
assert.equal(backend.admRows('COMUNICACIONES').length, 2);

// Recibos eventuales: ignora cualquier retención antigua que envíe un cliente.
const r1 = backend.admSave('test', 'RECIBOS', { Fecha: '2026-11-12', Nombre: 'Reparaciones AC', Cedula: '9876543', Tipo: 'Servicio', Concepto: 'Mantenimiento de aires', Monto: 500, PctRetencion: 0.02, Banco: 'BNC', Referencia: 'TRF-889', Estado: 'Emitido' });
assert(r1.ok);
const filaRecibo = backend.admRows('RECIBOS')[0];
assert.equal(filaRecibo.Retencion, 0);
assert.equal(filaRecibo.PctRetencion, 0);
assert.equal(filaRecibo.Neto, 500);

// Validación del backend: rechaza sin escribir ninguna fila (la pestaña se crea con solo encabezado)
assert.equal(backend.admSave('test', 'DECLARACIONES', { Impuesto: 'ISLR', Periodo: '2026-11' }).ok, false);
assert.equal(backend.admRows('DECLARACIONES').length, 0);

// Declaración programada + resumen del panel
const d1 = backend.admSave('test', 'DECLARACIONES', { Impuesto: 'ISLR', Periodo: '2026-11', FechaLimite: '2026-11-15', Estatus: 'Programada', Monto: 0 });
assert(d1.ok);
const lista = backend.admList('COMUNICACIONES,RECIBOS,DECLARACIONES');
assert.equal(lista.siguiente.COMUNICACIONES, 'CS-2026-[I|E]-[OP|AD|DIR]-00003');
assert.equal(lista.siguiente.RECIBOS, 'REC-2026-0002');
const res = backend.admResumen();
assert.equal(res.declaraciones[0].estado, 'En 3 días');
assert.equal(res.declaraciones[0].alerta, 'cinco');

// Editar conserva el código; eliminar quita la fila y audita
const ed = backend.admSave('test', 'COMUNICACIONES', { ID: c1.id, Fecha: '2026-11-12', Direccion: 'I', Departamento: 'AD', Tipo: 'Carta', Asunto: 'Solicitud ampliada', Estado: 'Recibida' });
assert.equal(ed.id, c1.id);
assert.equal(backend.admRows('COMUNICACIONES').length, 2);
assert.equal(backend.admRows('COMUNICACIONES')[0].Asunto, 'Solicitud ampliada');
const del = backend.admDel('test', 'RECIBOS', r1.id);
assert(del.ok);
assert.equal(backend.admRows('RECIBOS').length, 0);
const bitacora = tables.get('ADM_BITACORA');
assert(bitacora.rows.length >= 5);
assert.equal(bitacora.rows[bitacora.rows.length - 1][3], 'ELIMINAR');
// Las cadenas peligrosas nunca se escriben como fórmulas
const peligro = backend.admSave('test', 'COMUNICACIONES', { Fecha: '2026-11-12', Direccion: 'I', Departamento: 'AD', Tipo: 'Carta', Asunto: '=SUM(A1:A2)', Estado: 'Enviada' });
const asuntoEscrito = backend.admRows('COMUNICACIONES').find(f => f.ID === peligro.id).Asunto;
assert.equal(asuntoEscrito, "'=SUM(A1:A2)");
console.log('ADM BACKEND PASS: adm_list/adm_save/adm_del/adm_resumen, consecutivo global, retención, auditoría y escape. Sin escrituras en Google.');

// ── 3) Pestaña ADM_FACTURAS creada con las columnas anteriores a la relación 2021-2026 ──
// Los campos nuevos se insertan vacíos en su sitio y los datos ya guardados no se pierden.
const ENCABEZADOS_VIEJOS = ['ID', 'Fecha', 'Factura', 'NControl', 'Cliente', 'RIF', 'OT', 'Concepto', 'Base', 'IVA', 'Total', 'RetencionISLR', 'Cobrada', 'MontoCobrado', 'FechaCobro', 'MetodoCobro', 'ReferenciaCobro', 'Saldo', 'Actualizado'];
const viejos = sheet(ENCABEZADOS_VIEJOS, 'ADM_FACTURAS');
viejos.appendRow(['FX-2026-0001', '2026-11-30', '0009005', '00-0000905', 'Cliente anterior', 'J-1', '', 'Servicio', 1000, 160, 1160, 0, 'NO', 0, '', '', '', 1160, '2026-11-30T12:00:00.000Z']);
tables.set('ADM_FACTURAS', viejos);
const leidas = backend.admRows('FACTURAS');
assert.equal(viejos.rows[0].length, 30);
assert.equal(leidas.length, 1);
assert.equal(leidas[0].Factura, '0009005'); assert.equal(leidas[0].Cliente, 'Cliente anterior');
assert.equal(leidas[0].Saldo, 1160); assert.equal(leidas[0].Concepto, 'Servicio'); assert.equal(leidas[0].Base, 1000);
assert.equal(leidas[0].Estatus, ''); assert.equal(leidas[0].Moneda, ''); assert.equal(leidas[0].Direccion, ''); assert.equal(leidas[0].Observaciones, '');
// Volver a leer una pestaña ya migrada no la toca.
assert.equal(backend.admRows('FACTURAS').length, 1); assert.equal(viejos.rows[0].length, 30);
// Una pestaña con encabezados distintos no se reescribe en silencio.
tables.set('ADM_COTIZACIONES', sheet(['ID', 'Fecha', 'Otra cosa'], 'ADM_COTIZACIONES'));
assert.throws(() => backend.admRows('COTIZACIONES'), /Encabezados incompatibles/);

// ── 4) Importación en lote: una escritura, duplicados omitidos, todo o nada ──
assert.throws(() => backend.admImport('bad', 'FACTURAS', []), /sesión/);
const loteCsv = [
  { _linea: 2, Factura: '0009006', Fecha: '2026-11-30', Estatus: 'POR CONTABILIZAR', Moneda: 'USD', Cliente: 'Cliente nuevo', RIF: 'J-2', Direccion: 'Sector Ejemplo', Concepto: 'Transporte', Base: 1500.5, IVA: 240.08, Observaciones: 'NOVIEMBRE' },
  { _linea: 3, Factura: '9005', Fecha: '2026-11-30', Estatus: 'PAGADA', Cliente: 'repetida', Concepto: 'repetida', Base: 1, IVA: 0, Cobrada: 'SI', MontoCobrado: 1 },
  { _linea: 4, Factura: '0009007', NControl: '00-0000907', Estatus: 'ANULADA', Moneda: 'USD' },
];
const imp = backend.admImport('test', 'FACTURAS', loteCsv, 'relacion.csv');
assert(imp.ok); assert.equal(imp.creadas, 2); assert.equal(imp.omitidas, 1); assert.equal(imp.completadas, 1);
const trasImportar = backend.admRows('FACTURAS');
assert.equal(trasImportar.length, 3);
assert.equal(trasImportar[0].Factura, '0009005'); // la fila anterior conserva su sitio
// …y se completa en esa misma fila con lo que trae el archivo, sin pisar lo escrito antes.
assert.equal(trasImportar[0].Cliente, 'Cliente anterior'); assert.equal(trasImportar[0].Base, 1000);
assert.equal(trasImportar[0].Estatus, 'PAGADA'); assert.equal(trasImportar[0].Cobrada, 'SI'); assert.equal(trasImportar[0].MontoCobrado, 1); assert.equal(trasImportar[0].Saldo, 1159);
assert.equal(viejos.rows[1][0], 'FX-2026-0001'); assert.equal(viejos.rows.length, 4); // encabezado + 3 facturas: no se duplica
assert.equal(trasImportar[1].ID, 'FX-2026-0002'); assert.equal(trasImportar[1].Factura, '0009006');
assert.equal(trasImportar[1].Total, 1740.58); assert.equal(trasImportar[1].Saldo, 1740.58); assert.equal(trasImportar[1].Observaciones, 'NOVIEMBRE');
// Los textos conservan sus ceros a la izquierda y las columnas sin datos quedan vacías, no «undefined».
assert.equal(viejos.rows[2][2], '0009006'); assert.equal(viejos.rows[2].includes(undefined), false);
assert.equal(trasImportar[2].ID, 'FX-2026-0003'); assert.equal(trasImportar[2].Estatus, 'ANULADA'); assert.equal(trasImportar[2].NControl, '00-0000907');
// Repetir la importación no duplica nada.
const repetida = backend.admImport('test', 'FACTURAS', loteCsv, 'relacion.csv');
assert(repetida.ok); assert.equal(repetida.creadas, 0); assert.equal(repetida.omitidas, 3);
assert.equal(backend.admRows('FACTURAS').length, 3);
// Con una fila inválida no se guarda ninguna.
const invalida = backend.admImport('test', 'FACTURAS', [
  { _linea: 2, Factura: '0009008', Fecha: '2026-11-30', Estatus: 'CONTABILIZADA', Cliente: 'Cliente nuevo', Concepto: 'Transporte', Base: 10, IVA: 1.6 },
  { _linea: 3, Factura: '0009009', Fecha: '30/11/2026', Estatus: 'CONTABILIZADA', Cliente: 'Cliente nuevo', Concepto: 'Transporte', Base: 10, IVA: 1.6 },
], 'relacion.csv');
assert.equal(invalida.ok, false); assert.equal(invalida.totalErrores, 1); assert.equal(invalida.errores[0].linea, 3);
assert.match(invalida.errores[0].msg, /Fecha emisión/);
assert.equal(backend.admRows('FACTURAS').length, 3);
const bitacoraImport = tables.get('ADM_BITACORA');
assert.equal(bitacoraImport.rows[bitacoraImport.rows.length - 1][3], 'IMPORTAR');
assert.equal(JSON.parse(bitacoraImport.rows[bitacoraImport.rows.length - 1][6]).ids.length, 2);
// La bitácora registra solo la importación que guardó datos: ni el intento fallido ni el lote repetido.
assert.equal(bitacoraImport.rows.filter(r => r[3] === 'IMPORTAR').length, 1);
console.log('ADM IMPORT PASS: migración de columnas sin perder datos, lote en una escritura, duplicados omitidos y completados en su fila, todo o nada y auditoría. Sin escrituras en Google.');
