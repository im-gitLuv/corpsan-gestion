# Nómina: distribución individual y cargo laboral único

Cada trabajador define su distribución fija en Talento Humano. Las diez barras admiten de 0 a 100 % por concepto y redistribuyen las otras participaciones para conservar un total exacto de 100 %. Se eliminaron los topes globales y su consulta al backend, que bloqueaba las barras cuando devolvía «Acción no válida».

En el registro de pagos la distribución aparece como tarjetas de solo lectura. Sin un trabajador seleccionado se muestran atenuadas y sin porcentajes de ejemplo. Cestaticket y bonificación especial asistencial conservan sus barras editables como adicionales del pago; comisiones, vacaciones y extraordinaria se registran por monto.

Cargo se edita únicamente en Datos laborales. La tabla de trabajadores, la ficha imprimible y la nómina toman cargoLaboral. Cuando una ficha anterior solo tiene el cargo de Datos personales, ese valor se recupera en el campo laboral. La columna antigua se mantiene como espejo de compatibilidad, sin un segundo editor, para no alterar la estructura de la hoja.

Los pagos anteriores mantienen sus porcentajes y remuneración del momento del registro. Guardar un pago no cambia el perfil del trabajador.

## Activación

Actualizar apps-script/Code.gs en Google Apps Script y publicar una nueva versión de la implementación existente, conservando la URL /exec. El push del frontend no actualiza Apps Script. Es necesario actualizarlo para que el servidor acepte las participaciones individuales de 0 a 100 % y use el cargo laboral en las fórmulas de los recibos. Las propiedades antiguas de topes se ignoran.

## Comprobaciones

npm test verifica 500 movimientos de distribución, cada concepto al 100 %, total constante, paridad de importes entre frontend/backend, compatibilidad de pagos anteriores, tarjetas sin controles, barras habilitadas y prioridad/persistencia del cargo laboral.

## Fecha de ingreso exclusiva

Las fichas impresas muestran una sola «Fecha de ingreso», tomada exclusivamente de ingresoIVSS. La fecha real permanece en el expediente como referencia administrativa y no se utiliza como sustituto cuando falta la del IVSS. Los nuevos pagos y recibos impresos siguen el mismo criterio, incluidos los importados.

AuditIVSS.gs permite ejecutar auditarFechasIngresoIVSS (solo lectura), corregirFechasIngresoIVSS (corrige únicamente FechaIngreso y la fecha en datosTrabajador del snapshot), resumirFechasIngresoIVSS y generarInformeFechasIngresoIVSS. Se conservan los valores anteriores en PAGOS_AUDITORIA_FECHAS antes de modificar las fechas; los importes no se recalculan. Si falta el expediente, la fecha IVSS o el detalle histórico es inválido, el pago queda pendiente. La corrección es idempotente.

La auditoría visual en Nómina compara todos los pagos cargados con Talento Humano y muestra los pendientes de datos. El informe persistente se guarda en PAGOS_REVISION_FECHAS.
