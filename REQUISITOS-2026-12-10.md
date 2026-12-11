# Registro de facturación y carga en lote · 10/12/2026

La relación histórica de facturas (2021–2026) entra al sistema de una sola vez, con un
archivo, y queda editable registro por registro. Estado: **función implementada y probada
en local**; la carga en el sistema real requiere dos pasos manuales (publicar el backend e
importar el archivo), descritos abajo. Pruebas reproducibles: `npm test`.

## Qué cambió

1. **Registro de facturación con todos los datos de la relación.** Cada factura guarda, en
   apartados: Factura (fecha de emisión, número, control, estatus, cliente, RIF, domicilio
   fiscal, OT), Servicio (concepto, período, lugar, placa), Montos (moneda, base, IVA, total,
   retención ISLR), Cobro (cobrada, monto, fecha, método, referencia, saldo) y Contabilidad
   PDVSA (fecha contabilizada, fecha nueva, observaciones, comentario). El botón «Ver» abre
   la ficha completa y el lápiz edita cualquier campo.
2. **Importación en lote** (`adm_import`): un archivo CSV o columnas pegadas de Excel. Todo
   se revisa antes de guardar; si una fila tiene errores no se escribe nada y cada error se
   señala con su línea. Lo ya registrado no se duplica: se omite y recibe, en su misma fila,
   los campos que le faltaban (lo escrito antes se conserva). Cada importación queda en
   `ADM_BITACORA`.
3. **Columnas nuevas sin perder datos.** Al abrir una pestaña `ADM_FACTURAS` creada con las
   columnas anteriores, los campos nuevos se insertan vacíos en su sitio. Si los encabezados
   no coinciden con ningún esquema conocido, el backend se detiene en vez de reescribir.
4. **Navegación del registro:** filtros por año, estatus y cliente; tarjetas de facturas,
   total facturado, cobrado y por cobrar; resumen por estatus y año (la «deuda por año» de
   la relación, con la fila *contabilizadas + por contabilizar*); búsqueda; 50 filas por
   página; las anuladas se muestran atenuadas.
5. **Libro de ventas** se arma desde el registro: sin anuladas, con filtro por año,
   paginación, estatus y exportación CSV.
6. **Libro de compras** usa el mismo diálogo de importación que antes (mismos encabezados y
   mismo orden de columnas sin encabezado).

## Reglas de datos

- **Dos monedas, nunca sumadas.** Cada factura lleva su moneda (USD o Bs). Las tarjetas y
  el panel muestran los totales de cada una por separado. Una factura sin moneda indicada se
  cuenta en dólares, como la relación histórica; una compra sin moneda, en bolívares.
- **Cuatro decimales.** El IVA del 16 % sobre céntimos trae cuatro decimales y se conservan
  en base, IVA, total y saldo.
- **Estatus.** POR CONTABILIZAR, CONTABILIZADA, PAGADA, PENDIENTE ANNY, FUERA DE REPORTE,
  OTRA EMPRESA y ANULADA. ANULADA y OTRA EMPRESA solo exigen número de factura; el resto
  exige fecha, cliente, concepto y base. Al elegir PAGADA, la factura queda cobrada por su
  total mientras no se indique otro monto.
- **Total y saldo los calcula el sistema** (base + IVA; total − cobrado). El total del
  archivo solo sirve para comprobar: si no coincide, el diálogo lo avisa.

## Cómo se carga la relación

1. **Publicar el backend primero.** En la hoja: Extensiones → Apps Script → reemplazar el
   contenido por `apps-script/Code.gs` → guardar → Implementar → Gestionar implementaciones
   → editar la existente → **Nueva versión** (la URL `/exec` no cambia).
2. Entrar al sistema → **Recibos y Facturación → Registro de facturación → Importar** →
   «Elegir archivo CSV» (o pegar las columnas). El diálogo dice cuántas reconoció, cuántas
   son nuevas, cuántas ya estaban y cuántas con error.
3. Pulsar «Importar». Repetir el archivo no duplica nada.
4. Comprobar el conteo, las tarjetas y el resumen por estatus y año contra la relación.

Formato del archivo: la primera línea trae el nombre de cada columna (se aceptan los
títulos de la relación y los del sistema: Factura N°, N° de control, Fecha emisión, Estatus,
Moneda, Cliente, RIF, Domicilio fiscal, Concepto, Base imponible, IVA, Monto total, Período
desde, Período hasta, Lugar de ejecución, Placa, Fecha de cobro, Contabilizada por PDVSA,
Fecha nueva de contabilización, Observaciones, Comentario). Separador `;`, `,` o tabulador;
fechas `dd/mm/aaaa` o `aaaa-mm-dd`; números con coma o punto decimal.

Lo que no se guarda porque se deduce de otros datos: la columna «Año» (sale de la fecha) y el
contador de fila. Las columnas sin encabezado y las filas de trabajo al final de la hoja se
ignoran.

## Publicación y validación

Publicar el backend antes que la interfaz. Si la interfaz nueva habla con un backend sin
actualizar, la importación avisa que falta publicar `Code.gs`; el resto del módulo sigue
funcionando con las columnas que ese backend conoce.

```bash
npm test                                 # incluye scripts/test-adm-import.cjs
node scripts/sync-domain.cjs --check
npx tsc --noEmit
npm run build
```

Las pruebas usan datos de ejemplo y hojas simuladas: no escriben en Google.

## Pendientes

- Ejecutar la carga en el sistema real (pasos anteriores) y cotejar el resultado.
- Antes de importar, conviene descargar una copia de la hoja (Archivo → Descargar → .xlsx).

## Segunda sesión del 10/12/2026 — códigos por año y membrete único

**Código del recibo eventual (y de toda colección con consecutivo).** La vista previa del formulario reacciona al año de la fecha elegida (`REC-2027-0001` para una fecha de 2027). El número es único por año y se reinicia con cada año nuevo; el guardado ya asignaba el año de la fecha del documento. Vale para recibos, compras, proveedores, cotizaciones, órdenes, facturas, declaraciones, pólizas, solidaridad, comunicaciones y requisiciones.

**Membrete de los imprimibles.** Un solo lenguaje visual inspirado en `AUTORIZACION ENTREGA DOCUMENTOS MODELO MEMBRETE.docx` (no es una copia): banda gris con ondas amarilla y plateada, logotipo, y pie con teléfono, correos y dirección. Se quitó el rótulo «CORPOSAN» del recibo eventual. La información de los documentos no cambia; solo se añade el pie con los datos de contacto tomados del propio modelo.

Criterios comprobados:

| Criterio | Evidencia |
|---|---|
| La vista previa cambia con el año de la fecha | En demo: 2027 → `REC-2027-0001`, 2025 → `REC-2025-0001`, 2024 → `REC-2024-0001` |
| El número es único y reinicia por año al guardar | En demo: `REC-2026-0001`, `REC-2027-0001`, `REC-2027-0002`; pruebas en `scripts/test-administracion.cjs` (`admSiguienteEn` y `admPreparar` con fecha de otro año) |
| Un mismo membrete en todos los imprimibles | Revisión visual en modo demo de los seis: recibo de nómina, recibo eventual, ficha de Talento Humano, ficha de requisición y conciliación (vista/PDF y HTML) |
| La información de los documentos no cambia | Mismos campos, totales, textos y firmas que antes; pruebas existentes sin cambios |

Límites: la vista de impresión se comprobó simulando las reglas de impresión en pantalla, no con una hoja impresa. El recibo de nómina y la ficha de Talento Humano siguen ocupando dos hojas, como antes (el membrete es un poco más alto que el encabezado anterior).

Publicación: solo interfaz. No se requiere publicar el backend.

## Tercera sesión — impresión a ras del borde (11/12/2026)

**Problema reportado por el pasante:** al guardar en PDF, los documentos no respetaban carta/oficio, salían rotos y en los bordes aparecían el título, el enlace y la fecha que añade el navegador.

**Causa:** la página tenía márgenes de impresión; el navegador usa ese espacio para sus anotaciones. Además el recibo de nómina desbordaba una hoja carta.

**Solución y evidencia (PDF reales generados por Edge en modo automático):**

| Criterio | Evidencia |
|---|---|
| Sin anotaciones del navegador | `@page margin:0` en todos los imprimibles; medición de píxeles: ninguna hoja con texto de navegador |
| Membrete a ras del borde | Banda superior y pie cubren el 100 % del ancho del papel (verificado con píxel-muestreo en todas las páginas impresas) |
| Tamaños de papel | Recibo de nómina: 1 página exacta en carta (216×279), A4 (210×297) y oficio (216×330); ficha TH: 2; requisición: 1; conciliación A4 horizontal: 4, todas con banda y pie completos |
| Pie repetido en cada hoja | La ficha TH (2 páginas) y la conciliación (4 páginas) llevan banda arriba y pie abajo en todas sus hojas |

El recibo se compactó (tipografía y espaciado de tablas) para caber entero en carta. Los documentos no cambian su información.

**Cómo se probó:** copias estáticas autenticadas de cada imprimible impresas con Edge `--headless --print-to-pdf --no-pdf-header-footer` en carta, A4 y oficio, y verificadas con render PNG + muestreo de píxeles (bordes 0 px blancos arriba/abajo). Nota: la verificación inyectó una sesión de demo en las copias; el sistema real no se tocó.

Publicación: solo interfaz.

## Cuarta sesión — vinculación del módulo comercial (11/12/2026)

**Pedido del pasante:** que los clientes y proveedores registrados en el directorio se reutilicen en cotizaciones (cliente y contacto) y que las órdenes de trabajo nazcan de una cotización sin volver a escribir los datos.

**Comportamiento implementado y probado en demo:**

| Criterio | Evidencia |
|---|---|
| El cliente autocompleta con el directorio | Al escribir «Cliente Demo» se sugiere «Cliente Demo Vinculación, C.A.» con su RIF y contacto |
| El contacto se rellena solo | Cliente elegido → Contacto quedó «Juan Prueba» sin escribirlo |
| Un contacto escrito a mano no se pisa | Escribí «Otra Persona» a mano y el sistema lo conservó |
| La orden hereda de la cotización | Al escribir `COT-2026-0001` en «Cotización vinculada», Cliente, Concepto y Monto se rellenaron solos |
| Sin registros duplicados | El guardado sigue siendo el mismo: no se crean contactos nuevos al cotizar |
| La coincidencia no depende de mayúsculas ni de «C.A.» | «cliente demo vinculacion ca» coincide con el contacto |

El aspecto de los campos enlazados es el de un buscador: lupa tenue dentro de la casilla («Buscar cliente del directorio…», «Buscar cotización (COT-…)…»), visible aunque el directorio esté vacío, para que se entienda que al escribir aparecen las coincidencias registradas.

Límites: la coincidencia es textual (nombre limpio o RIF exacto); si registran al mismo cliente con dos razones sociales distintas, son dos contactos. Las sugerencias salen al escribir (datalist nativo del navegador).

Publicación: solo interfaz; `Code.gs` no cambia.
