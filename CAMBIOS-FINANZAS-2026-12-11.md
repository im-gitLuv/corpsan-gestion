# Cambios en Finanzas y conciliaciones · 2026-12-11

Nuevas facilidades de carga y descarga de datos en el módulo de Finanzas:
carga por lotes, importación masiva de extractos bancarios en CSV y
exportación de conciliaciones a Excel.

## 1. Carga por lotes (10 a 20 movimientos de una vez)

- Nuevo botón **Carga por lotes** junto a «+ Nuevo movimiento» en la pestaña
  *Consultar movimientos*.
- Lista con casillas: una fila por movimiento (fecha, cuenta, tipo, monto,
  referencia, concepto, contraparte, método, categoría y conciliado).
  Empieza con 10 filas y crece sola al escribir en la última, hasta 20.
- Valores comunes (fecha, cuenta, tipo) y botón «Rellenar casillas vacías».
- La validación es en vivo y con las mismas reglas del registro individual:
  si una fila tiene errores, no se guarda nada. Las filas en blanco no
  estorban: solo viajan las que tienen datos.

## 2. Importación masiva por CSV (extractos de los bancos)

- Nuevo botón **Importar CSV bancario**.
- Se elige la cuenta bancaria del extracto y se carga el archivo CSV que
  arroja el banco (o se pegan las filas). El lector:
  - detecta el delimitador (`;`, `,` o tabulador) y el encabezado aunque
    venga precedido de líneas de cortesía del banco;
  - reconoce columnas de fecha, referencia, descripción, contraparte,
    débito/crédito o monto único (con signo o columna de tipo D/C), e
    ignora la columna de saldo;
  - normaliza fechas `dd/mm/yyyy` e importes `1.234,56`.
- Vista previa con lo leído, lo que se importará, duplicados y errores por
  línea. Método de pago y estado de conciliación comunes se aplican a todo
  el lote.
- **Idempotente**: las filas idénticas a movimientos ya registrados se
  omiten; importar el mismo archivo dos veces no duplica nada. Cada lote
  queda marcado con el banco y el nombre del archivo en la columna Fuente.

## 3. Descarga de conciliaciones en Excel (.xlsx)

- Nueva tarjeta **Descargar Excel de conciliaciones** en la pestaña
  *Conciliaciones · Saldos y reportes*.
- Filtra por **semana empresarial, mes o rango de fechas**, y por **una,
  varias o todas las cuentas bancarias** (chips por banco, como en los
  saldos anuales).
- Genera un libro .xlsx real, sin dependencias nuevas, con dos hojas:
  - **Resumen**: encabezado de la corporación, período, totales del
    período, resumen por banco y cuenta, subtotales por método de pago,
    gastos por categoría y desglose semana a semana.
  - **Movimientos**: detalle completo con semana, banco, método, categoría
    y conciliación, con panel de encabezado congelado e importes en formato
    monetario.
- El mes o la semana en curso se recortan a hoy (período parcial).

## Backend (Google Apps Script)

- Nueva acción `fin_batch`: valida el lote completo con las mismas reglas
  de `fin_save` (ahora compartidas en `finBatchPlan`), escribe todos los
  movimientos en una sola operación, deja una fila de bitácora por
  movimiento y recalcula los saldos de las cuentas afectadas. Congela la
  tasa BCV de cada movimiento como `fin_save`.
- El dominio compartido (`src/lib/business.ts` → `apps-script/Code.gs`)
  incorpora `finBatchPlan`, `montoImportado` y `conciliadoImportado`.
  Ejecutar `npm run sync:domain` ya regenerado.

## Archivos

| Archivo | Cambio |
| --- | --- |
| `src/lib/business.ts` | `finBatchPlan`, `montoImportado`, `conciliadoImportado` (dominio compartido) |
| `src/lib/fin-import.ts` | Nuevo: lector de extractos bancarios CSV |
| `src/lib/fin-excel.ts` | Nuevo: generador XLSX (zip + OpenXML sin dependencias) |
| `src/components/FinCargaLote.tsx` | Nuevo: diálogo de carga por lotes |
| `src/components/FinImportarCsv.tsx` | Nuevo: diálogo de importación CSV |
| `src/components/FinExportarExcel.tsx` | Nuevo: tarjeta de exportación a Excel |
| `src/app/dashboard/finanzas/page.tsx` | Botones, modales, `guardarLote` y tarjeta de exportación |
| `src/app/dashboard/finanzas/finanzas.css` | Estilos de lotes, importación y exportación |
| `apps-script/Code.gs` | Acción `fin_batch` + función `finBatch` + dominio sincronizado |
| `scripts/test-fin-carga.cjs` | Nuevo: validación, CSV, Excel, backend y UI |
| `package.json` | `test-fin-carga.cjs` en la cadena de `npm test` |

## Pruebas

`npm test` incluye `scripts/test-fin-carga.cjs` con 7 bloques PASS:
validación y deduplicación del plan de lote, formatos de extractos,
libro XLSX, backend `fin_batch` (escritura, bitácora, idempotencia,
todo-o-nada y sesión) y renderizado en seco de los tres componentes.

## Instalación del backend

Copiar el `apps-script/Code.gs` actualizado al proyecto de Apps Script y
crear un despliegue nuevo (o actualizar el existente) para que la app
disponga de la acción `fin_batch`. No hay que migrar hojas: la acción
usa las tablas de siempre.
