# Nómina: ficha maestra y distribución interactiva

Talento Humano es el único editor de los diez conceptos fijos. Las barras conservan el 100 % al redistribuir las participaciones y respetan los topes globales. Los topes se guardan en las propiedades del backend y se consultan desde ambos módulos. Para reducir un tope por debajo de una asignación existente, primero debe ajustarse el trabajador indicado.

Los nuevos pagos toman la remuneración base y la distribución de la ficha. Al guardar el pago no se modifica el perfil. Cada pago conserva una copia de sus porcentajes y remuneración para que cambios futuros del maestro no alteren recibos anteriores.

Cestaticket y bonificación especial asistencial se asignan en cada pago, como porcentajes adicionales de la remuneración base. Comisiones, bono vacacional y bonificación especial extraordinaria se registran como montos en USD. Se incluyen en netos, recibos y resumen por concepto.

La ficha conserva el total registrado como remuneración base al abrirla; los conceptos variables dejan de ser constantes del expediente. Las columnas físicas antiguas se conservan por compatibilidad. Al guardar la ficha, sus antiguos campos variables se limpian.

Los perfiles anteriores mantienen las demás participaciones y trasladan su antigua participación fija de cestaticket a productividad para conservar el 100 %. El tope inicial de productividad es 25 %, editable en los topes globales. Los pagos anteriores conservan sus fórmulas y valores originales.

## Activación del backend

Actualizar el contenido de apps-script/Code.gs en Google Apps Script y publicar una nueva versión de la implementación existente, conservando la URL /exec. El push del frontend no publica automáticamente Apps Script. Al acceder se agregan las columnas nuevas al final de NOMINA_PERFILES y PAGOS sin sustituir datos históricos. Hasta actualizar el backend, la interfaz informa del error y bloquea la edición del maestro y creación de pagos.

## Comprobaciones

npm test: incluye 500 movimientos de barras, validación de topes, migración de perfiles, importes adicionales, compatibilidad V2, paridad frontend/backend y protección del perfil al guardar pagos.
