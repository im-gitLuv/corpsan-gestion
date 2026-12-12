# Libros de compras y ventas · 11/12/2026

Los libros de Administración usan el orden, los nombres y los grupos de columnas de los archivos de contaduría: 32 columnas en compras y 29 en ventas. La tabla permite desplazamiento horizontal, búsqueda y edición. El período contable se guarda por separado de la fecha de la factura: una factura de abril puede pertenecer al libro de agosto.

## Importar

1. Abre Compras, ventas y declaraciones y selecciona el libro.
2. Guarda la hoja correspondiente del Excel como CSV, o copia las celdas con sus encabezados y pégalas en Importar CSV. Conserva todas las columnas, incluidas las vacías y las que repiten nombres bajo IMPORTACIONES e INTERNAS.
3. Incluye la línea «Del dd/mm/aaaa al dd/mm/aaaa» del libro, o selecciona ambas fechas del período en el diálogo.
4. Revisa la vista previa y los errores por línea. La importación se bloquea por completo si alguna fila tiene errores. No se inventan fechas ni números de documento.
5. Guarda. Los documentos ya existentes se omiten; si un documento existente tiene un importe diferente, se pide revisar su registro. Se conservan los ceros iniciales de facturas y controles, los importes del original y hasta cuatro decimales.

Se admiten CSV separados por punto y coma, coma o tabulador, texto multilínea entre comillas, UTF-8 y Windows-1252. El membrete, los encabezados agrupados, las filas de relleno y los totales del archivo no se guardan como operaciones.

## Exportar

CSV, Excel (.xlsx) y PDF / Imprimir incluyen todas las operaciones que coinciden con la búsqueda y el período, aunque estén en otras páginas de la tabla. Conservan los grupos, las columnas y los totales. Excel congela los encabezados y configura el área ancha para impresión. PDF abre el diálogo de impresión en A3 horizontal.

## Otros cambios

- Los recibos eventuales pagan el monto íntegro: no muestran ni descuentan retenciones en formularios, tablas, resumen o impresión.
- Las órdenes ya no muestran Anticipos; Por cobrar se calcula como Monto menos Cobrado. Las cotizaciones conservan su formulario sin anticipos.
- Las columnas históricas se conservan internamente para mantener los datos existentes. La nueva colección de ventas contables es independiente del Registro de facturación.

## Verificación de fuentes

Se revisaron 42 hojas de 21 archivos, con 649 operaciones. Los importes de las filas válidas se conciliaron por columna después de importar y volver a exportar. La prueba no escribe en Google ni modifica los Excel originales.

Se detectaron dos incidencias en los originales:

| Archivo | Hoja | Operación | Campo | Incidencia |
| --- | --- | --- | --- | --- |
| LIBRO DE COMPRAS Y VENTAS 2DA QUINC ABR 2026.xls | L COMPRAS | 1 | Fecha Aplicación Retención | Contiene `16/0416/04`; requiere confirmar la fecha correcta. |
| LIBRO DE COMPRAS Y VENTAS 2DA QUINC AGO 2026.xls | XL VENTAS | 1 | Documento fiscal | No tiene número de factura, nota, reporte Z o planilla. |

## Validación y publicación

Validaciones: `npm test`, `node scripts/sync-domain.cjs --check`, `npx tsc --noEmit` y `npm run build`. La revisión opcional de las hojas originales se ejecuta con `node scripts/test-libros.cjs <ruta-al-json-de-fuentes>`; los datos contables no se incluyen en el repositorio.

Publica primero `apps-script/Code.gs` como una nueva versión de la implementación existente, conservando su URL, y después la interfaz. La apertura de los libros añade las columnas que faltan sin desplazar los datos previos.
