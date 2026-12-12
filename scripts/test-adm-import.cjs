const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict'), ts = require('typescript');

// ── Lector de importaciones en lote (src/lib/adm-import.ts) sobre el dominio ──
// Usa datos de ejemplo: la relación real de facturas no se versiona.
const contexto = { exports: {}, require, Date, Intl, console, Object, Number, Math, JSON, String, RegExp, Array, Map, Set };
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/adm.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, contexto);
const a = contexto.exports;
const ctxImport = { exports: {}, require: (n) => (n === './adm' ? a : n === './libro-import' ? require('./load-ts.cjs')('src/lib/libro-import.ts') : require(n)), Date, Intl, console, Object, Number, Math, JSON, String, RegExp, Array, Map, Set };
vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/adm-import.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, ctxImport);
const i = ctxImport.exports;
const HOY = '2026-12-10';
/** Texto de tabla a partir del encabezado y objetos «columna → valor»; las columnas sin valor van vacías. */
const tabla = (encabezado, filas, separador = ';', crlf = false) => {
  const celda = (v) => { const s = String(v ?? ''); return s.includes('"') || s.includes(separador) || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s; };
  return [encabezado.join(separador), ...filas.map((f) => encabezado.map((c) => celda(f[c])).join(separador))].join(crlf ? '\r\n' : '\n');
};
const sinTotal = (entradas) => entradas.map(({ Total, ...f }) => f);
const problemas = (parseado, preparacion) => [...parseado.errores, ...(preparacion ? preparacion.errores : [])]
  .sort((x, y) => x.linea - y.linea).map((x) => `${x.linea}:${x.msg}`).join(' | ');

// Números y fechas tal como los entrega Excel (coma o punto decimal, fecha larga o corta).
assert.equal(i.numeroImportado('160,0176'), 160.0176); // cuatro decimales: no son miles
assert.equal(i.numeroImportado('1,500'), 1500);        // tres dígitos exactos: miles
assert.equal(i.numeroImportado('1.234,56'), 1234.56);
assert.equal(i.numeroImportado('1,234.56'), 1234.56);
assert.equal(i.numeroImportado('1.234.567,89'), 1234567.89);
assert.equal(i.numeroImportado('123.4567'), 123.4567);
assert.equal(i.numeroImportado('1234.5000'), 1234.5);
assert.equal(i.numeroImportado('USD 12'), 12);
assert.equal(i.numeroImportado(''), 0);
assert.equal(i.fechaImportada('05/03/2021'), '2021-03-05');
assert.equal(i.fechaImportada('2021-03-05'), '2021-03-05');
assert.equal(i.fechaImportada('7-3-2022'), '2022-03-07');
assert.equal(i.fechaImportada('05/03/2021 0:00:00'), '2021-03-05');
assert.equal(i.fechaImportada(''), '');
assert.equal(i.fechaImportada('PAGADA'), 'PAGADA'); // una fecha ilegible se denuncia, no se inventa
assert.equal(i.normalizarEncabezado('Nº CONTROL'), 'no control');
assert.equal(i.normalizarEncabezado('N° de control'), 'no de control');
assert.equal(i.normalizarEncabezado('ESTATUS SEGÚN PA 15-DIC'), 'estatus segun pa 15 dic');

// ── Facturas: el archivo de carga del sistema (una columna por campo) ──
const SISTEMA = ['Factura N°', 'N° de control', 'Fecha emisión', 'Estatus', 'Moneda', 'Cliente', 'RIF', 'Domicilio fiscal', 'Concepto', 'Base imponible',
  'IVA', 'Monto total', 'Período desde', 'Período hasta', 'Lugar de ejecución', 'Placa', 'Fecha de cobro', 'Contabilizada por PDVSA',
  'Fecha nueva de contabilización', 'Observaciones', 'Comentario'];
const CAMPOS_SISTEMA = ['Factura', 'NControl', 'Fecha', 'Estatus', 'Moneda', 'Cliente', 'RIF', 'Direccion', 'Concepto', 'Base', 'IVA', 'Total',
  'PeriodoInicio', 'PeriodoFin', 'Lugar', 'Placa', 'FechaCobro', 'FechaContab', 'FechaContabNueva', 'Observaciones', 'Comentario'];
const p1 = i.parsearImportacion('FACTURAS', '\uFEFF' + tabla(SISTEMA, [
  { 'Factura N°': '0001001', 'N° de control': '00-0000101', Estatus: 'ANULADA', Moneda: 'USD' },
  { 'Factura N°': '0001002', 'N° de control': '00-0000102', 'Fecha emisión': '2021-03-05', Estatus: 'PAGADA', Moneda: 'USD',
    Cliente: 'Cliente Ejemplo, C.A.', RIF: 'J-00000000-0', 'Domicilio fiscal': 'Urbanización Ejemplo; Edif. Uno, Piso 1', Concepto: 'FLETE DE CARGA',
    'Base imponible': '1000.11', IVA: '160.0176', 'Monto total': '1160.1276', 'Período hasta': '2021-03-31', 'Lugar de ejecución': 'MATURIN',
    Placa: 'AB123CD', 'Fecha de cobro': '2023-06-20', 'Contabilizada por PDVSA': '2022-04-10', 'Fecha nueva de contabilización': '2024-09-30',
    Observaciones: 'MARZO', Comentario: 'REV' },
  { 'Factura N°': '0009001', 'N° de control': '00-0000901', 'Fecha emisión': '2022-06-30', Estatus: 'CONTABILIZADA', Moneda: 'USD',
    Cliente: 'Cliente Ejemplo, C.A.', RIF: 'J-00000000-0', 'Domicilio fiscal': 'Otra dirección', Concepto: 'TRANSPORTE',
    'Base imponible': '2000.2', IVA: '320.032', 'Monto total': '2320.232', Observaciones: 'REGISTRADA SEGÚN REPORTE DEL CLIENTE' },
  { 'Factura N°': '0009002', 'N° de control': '00-0000902', 'Fecha emisión': '2024-03-10', Estatus: 'PAGADA', Moneda: 'Bs',
    Cliente: 'Otro Cliente, C.A.', RIF: 'G-00000000-0', Concepto: 'SERVICIO DE GRÚA', 'Base imponible': '800', IVA: '128', 'Monto total': '928', 'Fecha de cobro': '2024-03-10' },
], ';', true) + '\r\n');
assert.equal(p1.error, ''); assert.equal(p1.errores.length, 0); assert.equal(p1.entradas.length, 4);
assert.equal([...p1.reconocidas].join(','), CAMPOS_SISTEMA.join(','));
const l1 = a.admPrepararImportacion('FACTURAS', sinTotal(p1.entradas), [], HOY);
assert.equal(l1.errores.length, 0); assert.equal(l1.filas.length, 4);
const [anulada, pagada, contabilizada, enBs] = l1.filas;
// Textos con sus ceros a la izquierda y caracteres reservados; fechas normalizadas.
assert.equal(anulada.Factura, '0001001'); assert.equal(anulada.NControl, '00-0000101'); assert.equal(anulada.Estatus, 'ANULADA');
assert.equal(anulada.Fecha, ''); assert.equal(anulada.Total, 0); assert.equal(anulada.Cobrada, 'NO');
assert.equal(pagada.Cliente, 'Cliente Ejemplo, C.A.'); assert.equal(pagada.Direccion, 'Urbanización Ejemplo; Edif. Uno, Piso 1');
assert.equal(pagada.Fecha, '2021-03-05'); assert.equal(pagada.PeriodoFin, '2021-03-31'); assert.equal(pagada.Placa, 'AB123CD');
assert.equal(pagada.FechaContab, '2022-04-10'); assert.equal(pagada.FechaContabNueva, '2024-09-30'); assert.equal(pagada.Comentario, 'REV');
// PAGADA queda cobrada por su total (con sus cuatro decimales, sin cola de redondeo) y con su fecha de cobro.
assert.equal(pagada.Cobrada, 'SI'); assert.equal(pagada.MontoCobrado, 1160.1276); assert.equal(pagada.Total, 1160.1276); assert.equal(pagada.Saldo, 0);
assert.equal(pagada.FechaCobro, '2023-06-20');
// Sin cobrar: el saldo es el total.
assert.equal(contabilizada.Cobrada, 'NO'); assert.equal(contabilizada.Total, 2320.232); assert.equal(contabilizada.Saldo, 2320.232);
assert.equal(enBs.Moneda, 'Bs'); assert.equal(enBs.Total, 928);
// Códigos por año de la fecha; la anulada sin fecha toma el año de la primera factura con fecha.
assert.equal(anulada.ID, 'FX-2021-0001'); assert.equal(pagada.ID, 'FX-2021-0002');
assert.equal(contabilizada.ID, 'FX-2022-0001'); assert.equal(enBs.ID, 'FX-2024-0001');
// Repetir el archivo no duplica nada.
const repetido = a.admPrepararImportacion('FACTURAS', sinTotal(p1.entradas), l1.filas, HOY);
assert.equal(repetido.filas.length, 0); assert.equal(repetido.duplicadas.length, 4);

// ── Facturas: una hoja guardada desde Excel en español ──
// Encabezados de la relación, fecha dd/mm/aaaa, coma decimal, columnas que no aplican y filas de trabajo al final.
const EXCEL = ['No', 'CLIENTE', 'RIF', 'DOMICILIO FISCAL', 'ESTATUS SEGÚN PA 15-DIC', 'NºFACT', 'Nº CONTROL', 'FECHA ENTREGA CLIENTE',
  'PRODUCTO O SERVICIO FACTURADO', 'PEDIDO', 'SUB-TOTAL (USD)', 'I.V.A.', 'MONTO TOTAL (USD)', 'LUGAR EJECUCION', 'OBSERVACIONES',
  'FACT CONTABILIZACIÓN PDVSA', 'FECHA NUEVA - FACT CONTABILIZACIÓN PDVSA ', 'OBSERVACIÓN / COMENTARIO', 'PLACA', 'DESDE', 'HASTA', 'FECHA PAGO', 'AÑO'];
const E = 'ESTATUS SEGÚN PA 15-DIC';
const p2 = i.parsearImportacion('FACTURAS', tabla(EXCEL, [
  { No: '1', [E]: 'ANULADA', NºFACT: '0001001', 'Nº CONTROL': '00-0000101' },
  { No: '2', CLIENTE: 'Cliente Ejemplo, C.A.', RIF: 'J-00000000-0', 'DOMICILIO FISCAL': 'Dirección', [E]: 'PAGADA', NºFACT: '0001002',
    'Nº CONTROL': '00-0000102', 'FECHA ENTREGA CLIENTE': '05/03/2021', 'PRODUCTO O SERVICIO FACTURADO': 'TRANSPORTE ', 'SUB-TOTAL (USD)': '1000,11',
    'I.V.A.': '160,0176', 'MONTO TOTAL (USD)': '1160,1276', 'LUGAR EJECUCION': 'MATURIN', OBSERVACIONES: 'MARZO',
    'FACT CONTABILIZACIÓN PDVSA': '10/04/2022', 'OBSERVACIÓN / COMENTARIO': 'REV', PLACA: 'AB123CD', DESDE: '01/03/2021', HASTA: '31/03/2021',
    'FECHA PAGO': '20/06/2023', AÑO: '2021' },
  { No: '3', CLIENTE: 'Cliente Ejemplo, C.A.', RIF: 'J-00000000-0', [E]: 'CONTABILIZADA', NºFACT: '0001003', 'Nº CONTROL': '00-0000103',
    'FECHA ENTREGA CLIENTE': '05/04/2021', 'PRODUCTO O SERVICIO FACTURADO': 'TRANSPORTE ', 'SUB-TOTAL (USD)': '2000,5', 'I.V.A.': '0', 'MONTO TOTAL (USD)': '2000,5',
    'FACT CONTABILIZACIÓN PDVSA': '30/09/2024', 'FECHA NUEVA - FACT CONTABILIZACIÓN PDVSA ': '31/10/2024', PLACA: 'AB123CD', DESDE: '01/04/2021', HASTA: '30/04/2021', AÑO: '2021' },
  { [E]: 'ANULADA', NºFACT: '0001004', 'Nº CONTROL': '00-0000104' },
  { NºFACT: 'RESUMEN DE EJEMPLO', 'FECHA ENTREGA CLIENTE': '12', 'PRODUCTO O SERVICIO FACTURADO': '345', 'SUB-TOTAL (USD)': 'SIN IVA' }, // fila de trabajo
  { NºFACT: '0009003', 'Nº CONTROL': '00-0000903' }, // solo número y control: falta la fecha
], ';', true));
assert.equal(p2.error, ''); assert.equal(p2.entradas.length, 6);
for (const c of ['Lugar', 'Direccion', 'Comentario', 'PeriodoInicio', 'PeriodoFin', 'FechaContab', 'FechaContabNueva']) assert.equal(p2.reconocidas.includes(c), true, c);
for (const c of ['ID', 'OT', 'Cobrada', 'MontoCobrado']) assert.equal(p2.reconocidas.includes(c), false, c);
const e2 = p2.entradas;
assert.equal(e2[0].Factura, '0001001'); assert.equal(e2[0].Estatus, 'ANULADA'); assert.equal(e2[0]._anio, 2021);
assert.equal(e2[1].Fecha, '2021-03-05'); assert.equal(e2[1].Base, 1000.11); assert.equal(e2[1].IVA, 160.0176); assert.equal(e2[1].Total, 1160.1276);
assert.equal(e2[1].Concepto, 'TRANSPORTE'); // sin el espacio final
assert.equal(e2[1].FechaCobro, '2023-06-20'); assert.equal(e2[1].FechaContab, '2022-04-10'); assert.equal(e2[1].Comentario, 'REV');
assert.equal(e2[1].PeriodoInicio, '2021-03-01'); assert.equal(e2[1].PeriodoFin, '2021-03-31'); assert.equal(e2[1].Placa, 'AB123CD');
assert.equal(e2[1].Cobrada, 'SI'); assert.equal(e2[1].MontoCobrado, 1160.1276);
assert.equal(e2[2].IVA, 0); assert.equal(e2[2].Lugar, ''); assert.equal(e2[2].FechaContab, '2024-09-30'); assert.equal(e2[2].FechaContabNueva, '2024-10-31');
assert.equal(e2[2].Cobrada, 'NO');
const l2 = a.admPrepararImportacion('FACTURAS', sinTotal(p2.entradas), [], HOY);
assert.equal(l2.filas.length, 4);
// Las filas inválidas se señalan con su línea, como en el diálogo; nada se descarta en silencio.
assert.equal(problemas(p2, l2), [
  '6:El número de factura debe ser numérico («RESUMEN DE EJEMPLO»)', '6:Fecha emisión: usa el formato de fecha del calendario', '7:Fecha emisión es obligatorio',
].join(' | '));
// Sin encabezado no se adivina el orden de las columnas.
assert.match(i.parsearImportacion('FACTURAS', '0001001;ANULADA').error, /primera línea debe traer el nombre de cada columna/);
assert.match(i.parsearImportacion('FACTURAS', '').error, /Carga un archivo CSV/);
assert.match(i.parsearImportacion('FACTURAS', SISTEMA.join(';')).error, /No se reconoció ninguna fila/);

// ── Columnas pegadas desde Excel (tabulador) y archivos con coma ──
const pegado = i.parsearImportacion('FACTURAS', tabla(['Factura N°', 'Estatus', 'Cliente', 'Concepto', 'Base imponible', 'Moneda'], [
  { 'Factura N°': '0003010', Estatus: 'CONTABILIZADA', Cliente: 'Cliente con; punto y coma', Concepto: 'Servicio', 'Base imponible': '12.345,67', Moneda: 'USD' },
], '\t'));
assert.equal(pegado.entradas.length, 1);
assert.equal(pegado.entradas[0].Base, 12345.67); assert.equal(pegado.entradas[0].Cliente, 'Cliente con; punto y coma');
const conComas = i.parsearImportacion('FACTURAS', 'Factura N°,Estatus,Cliente,Concepto,Base imponible\n0003011,PAGADA,"Uno, Dos",Servicio,1500');
assert.equal(conComas.entradas[0].Cliente, 'Uno, Dos'); assert.equal(conComas.entradas[0].Base, 1500);

// ── Valores no válidos: se señalan con su línea y no detienen el resto ──
const p3 = i.parsearImportacion('FACTURAS', tabla(SISTEMA, [
  { 'Factura N°': 'ABC-1', 'Fecha emisión': '2026-02-24', Cliente: 'Cliente', Concepto: 'Servicio', 'Base imponible': '1', Moneda: 'USD' },
  { 'Factura N°': '0003012', 'Fecha emisión': '2026-02-24', Cliente: 'Cliente', Concepto: 'Servicio', 'Base imponible': '1', Moneda: 'EUR' },
  { 'Factura N°': '0003013', 'Fecha emisión': '2026-02-24', Estatus: 'PAGADO', Cliente: 'Cliente', Concepto: 'Servicio', 'Base imponible': '1' },
  { 'Factura N°': '0003014', 'Fecha emisión': '2026-02-24', Estatus: 'PAGADA', Concepto: 'Servicio', 'Base imponible': '1' },
  { 'Factura N°': '0003015', 'Fecha emisión': '2026-02-24', Estatus: 'CONTABILIZADA', Cliente: 'Cliente', Concepto: 'Servicio', 'Base imponible': '100', IVA: '16', 'Monto total': '999' },
  { 'Factura N°': '0003016', 'Fecha emisión': '2026-02-24', Estatus: 'OTRA EMPRESA' },
  { 'Fecha emisión': '2026-02-24', Estatus: 'PAGADA', Cliente: 'Cliente', Concepto: 'Servicio', 'Base imponible': '1' },
]));
const l3 = a.admPrepararImportacion('FACTURAS', sinTotal(p3.entradas), [], HOY);
assert.equal(problemas(p3, l3), [
  '2:El número de factura debe ser numérico («ABC-1»)', '3:Moneda no válida: usa USD o Bs', '4:Estatus: valor no válido',
  '5:Cliente es obligatorio', '8:Factura N° es obligatorio',
].join(' | '));
// El total del archivo solo sirve para comprobar: se guarda el que calcula el sistema.
const f15 = l3.filas.find((f) => f.Factura === '0003015'), f16 = l3.filas.find((f) => f.Factura === '0003016');
assert.equal(f15.Total, 116); assert.equal(f15.Cobrada, 'NO'); assert.equal(f15.Saldo, 116);
assert.equal(f16.Estatus, 'OTRA EMPRESA'); assert.equal(f16.Total, 0);

// ── Compras: mismos encabezados y orden sin encabezado que el importador original ──
const compraCab = i.parsearImportacion('COMPRAS', 'Fecha;Proveedor;RIF;N° de control;Base;IVA;Concepto\n05/12/2026;Distribuidora XYZ;J-00000000-0;00-1;1.234,56;221,22;Papelería diciembre');
assert.equal(compraCab.error, ''); assert.equal(compraCab.entradas.length, 1);
assert.equal(compraCab.entradas[0].Fecha, '2026-12-05'); assert.equal(compraCab.entradas[0].Base, 1234.56); assert.equal(compraCab.entradas[0].IVA, 221.22);
assert.equal(compraCab.entradas[0].NControl, '00-1'); assert.equal(compraCab.entradas[0].Tipo, 'Compra'); assert.equal(compraCab.entradas[0].FormaPago, 'Transferencia');
// Sin encabezado vale el orden del libro de compras, y la primera línea también es un dato.
const compraSinCab = i.parsearImportacion('COMPRAS', tabla(['05/12/2026', 'Distribuidora XYZ', 'J-00000000-0', '', '', '', '1234.56', '221.22', '', '', '', 'Papelería diciembre'], [[]], '\t'));
assert.equal(compraSinCab.error, ''); assert.equal(compraSinCab.entradas.length, 1); assert.equal(compraSinCab.entradas[0].Concepto, 'Papelería diciembre'); assert.equal(compraSinCab.entradas[0].Base, 1234.56);
const l4 = a.admPrepararImportacion('COMPRAS', compraCab.entradas, [], HOY);
assert.equal(l4.errores.length, 0); assert.equal(l4.filas[0].ID, 'CP-2026-0001'); assert.equal(l4.filas[0].Total, 1455.78);
assert.equal(a.admPrepararImportacion('COMPRAS', compraCab.entradas, l4.filas, HOY).duplicadas.length, 1); // clave fiscal por período, RIF y documento
assert.match(i.parsearImportacion('DECLARACIONES', 'x').error, /no admite importación/);
assert.equal(i.textosImportacion('FACTURAS').que, 'factura');

console.log('ADM LECTURA PASS: archivo del sistema y hoja de Excel, tabulador y coma, fechas y decimales, cobro según estatus, año vecino, duplicados, errores por línea y paridad del libro de compras.');
