# Cierre de la ronda 08/12/2026

Estado de los diez puntos tratados, diagnóstico del bloqueo del sistema y forma de uso
de las cargas semanales y del cronograma de declaraciones. Pruebas reproducibles:
`npm test`. Compilación: `npm run build`. Para Apps Script se publica **solo Code.gs**
(nueva versión del Web App), conservando su URL.

## Puntos implementados

| # | Punto | Estado |
|---|---|---|
| 1 | Topes de Recibos de Pago por concepto | Hecho. `NOMINA_PROFILE_MAX` (backend) y `DISTRIBUCION_NOMINA` (frontend) según la columna PESO de la imagen 1: Sueldo 30 %, Orden y limpieza / Puntualidad / Movilidad 15 %. Las referencias por jerarquía se ampliaron a cinco niveles. |
| 2 | Anticipos leen la fecha de ingreso | Hecho. La fecha de ingreso de recibos y anticipos toma primero la **fecha IVSS** de Talento Humano y usa la fecha real solo como respaldo, tanto al listar (`pagosList`), al guardar (`pagosSave`) como al cerrar el mes (`cerrarMes`). También en las fórmulas de vinculo con la hoja PAGOS y en el modal de nómina. |
| 3 | Sistema congelado | Diagnóstico y mitigaciones más abajo: no es espacio ni volumen de datos, son recargas completas repetidas contra Apps Script. |
| 4 | Recibos eventuales + PDF | Hecho. Cada recibo tiene el botón de documento que abre el recibo imprimible (marca, RIF J-31290505-0, retención ISLR, firmas) listo para «Imprimir / Guardar como PDF» del navegador. |
| 5 | Importación masiva de facturas | Hecho el 10/12/2026, con la relación de facturas recibida. El registro guarda todos sus datos, editables; «Importar» lee un archivo CSV o columnas pegadas, no guarda nada si hay errores y no duplica lo ya registrado. Detalle y pasos de la carga: [REQUISITOS-2026-12-10.md](REQUISITOS-2026-12-10.md). |
| 6 | Cargar personal desde HR | Hecho. Botón «Cargar personal» en Recibos: elige un trabajador activo de Talento Humano y abre el formulario con nombre, cédula y datos precargados. |
| 7 | Datos de HR conectados con los demás módulos | Hecho. Talento Humano es la fuente única: nómina (recibos y anticipos), recibos eventuales y cierre de mes leen cédula, nombre, cargo, fecha IVSS, banco y cuenta desde el expediente; el libro de ventas usa clientes/proveedores, no personal. |
| 8 | Carga de pagos semanales | Respuesta más abajo. |
| 9 | Libro de compras y ventas | Hecho. Compras: registro uno por uno + importación en lote (CSV con `,` `;` o tabulador, o columnas pegadas de Excel) con normalización de números 1.234,56 / 1,234.56 y mapeo flexible de encabezados. Ventas: se arma desde el registro de facturación, con filtro por año, paginación y CSV (10/12/2026). |
| 10 | Carga de próximas declaraciones | Respuesta más abajo. |

## Diagnóstico del bloqueo (#3)

**No hay que comprar espacio.** El libro tiene 4.648 movimientos, ocho cuentas y una
docena de pestañas administrativas: unos pocos MB en Drive. El problema es de
**latencia y de número de viajes**, no de capacidad:

1. Cada pestaña que se abre dispara de 1 a 4 llamadas al Web App de Apps Script
   (personal, registros administrativos, bancos), y cada llamada abre el libro y lee
   pestañas completas: entre 2 y 10 segundos por llamada.
2. Al **volver a la pestaña del navegador** se recargaba todo sin límite de tiempo
   (`visibilitychange`). Alternar entre el sistema y otra ventana provocaba ráfagas
   de recargas; Apps Script encola ejecuciones simultáneas y la interfaz se queda
   esperando: eso es el «congelamiento».
3. El selector de bancos de los formularios administrativos pedía `fin_list`
   completo — los 4.648 movimientos + categorías + ajustes — solo para obtener los
   nombres de los bancos.

Mitigaciones aplicadas en esta ronda:

- Nueva acción `fin_bancos`: devuelve solo los nombres de `FIN_CUENTAS`, sin
  movimientos. El frontend la usa con respaldo automático a `fin_list` si el Web
  App publicado todavía no la tiene (por eso no hace falta reordenar el despliegue).
- `visibilitychange` ahora solo recarga si pasaron más de 60 segundos desde la
  última carga, en Talento Humano y en los registros administrativos. Los datos
  siguen sincronizándose al cambiar de pestaña interna o al guardar.

Recomendaciones restantes (sin costo): publicar la nueva versión de Code.gs (la
acción ligera reduce la carga de todas las pestañas administrativas), evitar abrir
el sistema en varias pestañas a la vez con el mismo usuario y mantener el plan
actual de Vercel: el cron de la tasa BCV ya quedó compatible con Hobby.

## Pagos semanales (#8)

Los anticipos de la semana se registran **dentro del recibo mensual de cada
trabajador**, no como documentos aparte: el recibo tiene los campos
Anticipo S1, S2, S3 y S4 (semanas sábado–viernes del calendario corporativo).
Si se informa al menos una semana, el total de anticipos es la suma de las cuatro;
si no, se usa el total único histórico. Al cerrar el mes, esas semanas se restan
de las deducciones y el neto cuadra solo. Para registrarlo: Nómina → mes → recibo
del trabajador → apartado de anticipos semanales.

Si el pago semanal se hizo a alguien **sin** recibo de nómina (trabajador eventual),
se registra como recibo eventual en Administración → Recibos, con su referencia
bancaria y voucher; ese flujo ya genera el PDF.

## Próximas declaraciones (#10)

Las declaraciones **no se cargan a mano en el tablero**: se registran una vez por
obligación en Administración → Compras, ventas y declaraciones → pestaña
Declaraciones, con impuesto, período (ej. 2026-11) y fecha límite. A partir de ahí
el sistema hace el resto: el tablero principal lista las pendientes ordenadas por
fecha, marca «Vence hoy», «Vence mañana» y «En N días» (alerta 5 días y 1 día antes),
y «Vencida» si la fecha pasó. Al declarar, se cambia el estatus a Declarada con
número de planilla, fecha y monto, y la alerta desaparece sola.

## Mantenimiento

Sin cambios estructurales respecto a la nota anterior: `src/lib/business.ts` sigue
siendo la fuente compartida y `npm run sync:domain` integra dominios al final de
`apps-script/Code.gs`. Las acciones nuevas de backend van en la sección de backend
(antes de `// BEGIN RF FEATURES`) para que la sincronización no las borre — así se
perdió y así se restauró la sección TASAS_BCV en esta ronda.
