> La bitácora financiera con cifras reales se conserva únicamente en el equipo local y se excluye de Git.

# CorpSan — Sistema de Gestión Administrativa

Actualización del 10/12/2026: registro de facturación con todos los datos de la relación histórica y carga en lote desde un archivo CSV (o columnas pegadas de Excel); lo ya registrado no se duplica y recibe los campos que le faltaban. Libro de ventas con filtro por año y paginación. Cómo publicarlo y cargar la relación: [REQUISITOS-2026-12-10.md](REQUISITOS-2026-12-10.md). Pruebas: `npm test`.

Actualización del 12/11/2026: módulo de Gestión Administrativa — libros de compras y ventas, declaraciones con alertas (5 días y 1 día antes), recibos eventuales con retención de ISLR, proveedores y clientes, cotizaciones, órdenes de trabajo y cuentas por cobrar, facturación, pagos semanales, pólizas y solvencias con vigencia, comunicaciones con consecutivo único anual (CS-2026-I-AD-00001) y requisiciones con fichas imprimibles. Criterios y pruebas: `node scripts/test-administracion.cjs`.

Actualización del 29/10/2026: estados bidireccionales auditados, saldos editables por cuenta, métodos de pago normalizados, reportes separados por titularidad y semanas empresariales de sábado a viernes. Criterios y pruebas: [REQUISITOS-2026-10-29.md](REQUISITOS-2026-10-29.md).

Sistema de gestión administrativa de **Corporación Santamaría, C.A.** (RIF J-31290505-0, Maturín, Estado Monagas), desarrollado como proyecto de pasantías. Fase preliminar: módulo de **Talento Humano** con acceso por rol de **Administrador**, sincronizado con la base de datos **BD TALENTO HUMANO** en Google Sheets mediante **Google Apps Script**.

## Arquitectura

```
Navegador → Next.js (Vercel) → Google Apps Script (backend) → Google Sheets (BD TALENTO HUMANO)
```

- **Frontend:** Next.js 15 + React 19 + TypeScript (sin librerías externas de UI; CSS propio portado del template `index.html`).
- **Backend:** Google Apps Script desplegado como Aplicación Web. La hoja de cálculo es la base de datos; no hay servidores ni bases de datos externas.
- **Alojamiento:** Vercel (plan gratuito), compartido por link.

## Estructura del proyecto

```
WebApp/
├── apps-script/Code.gs        ← Backend para pegar en Extensiones → Apps Script
├── public/                    ← Logos CorpSan
├── src/
│   ├── app/
│   │   ├── page.tsx           ← Landing corporativa + login
│   │   ├── globals.css        ← Identidad visual CorpSan (amarillo #FDB913 / Barlow)
│   │   └── dashboard/
│   │       ├── layout.tsx     ← Shell del panel (sidebar, topbar, guardia de sesión)
│   │       ├── page.tsx       ← Resumen (KPIs, nómina, declaraciones y vencimientos)
│   │       ├── talento-humano/← CRUD del personal (activos / inactivos)
│   │       ├── nomina/        ← Nómina y pagos con recibo imprimible
│   │       ├── finanzas/      ← Movimientos, conciliaciones y reportes
│   │       ├── bancos/        ← Cuentas bancarias por titularidad
│   │       ├── administracion/← Compras y ventas, comercial, recibos y facturas, cumplimiento, comunicaciones
│   │       └── configuracion/ ← Conexión con Apps Script
│   ├── components/            ← RecordModal, AdmModule (tablas administrativas), toasts, iconos
│   └── lib/                   ← api, auth, store, columns, adm (dominio administrativo), demo
├── package.json
└── .env.example
```

## Desarrollo local

Requiere Node.js 18.18+ (probado con Node 26).

```bash
cd WebApp
npm install
npm run dev          # http://localhost:3000
```

Desarrollo guarda sus archivos generados en `.next-dev`; compilación y producción usan `.next`. Mantén un solo servidor en el puerto 3000. Detén el anterior con Ctrl+C antes de arrancar otro. Después de cambiar entre desarrollo y producción, recarga el navegador con Ctrl+F5 para renovar los archivos de la página.

Sin backend configurado, la app corre en **modo demo** con datos ficticios (login: `admin` / `admin123`).

## PASO A PASO — Qué debes hacer tú

### Paso 1 · Probar la app en local (5 min)

1. Abre una terminal en la carpeta `WebApp` y ejecuta `npm install` (solo la primera vez) y luego `npm run dev`.
2. Abre `http://localhost:3000` en el navegador.
3. Inicia sesión con `admin` / `admin123`. Verás el panel en **modo demo local** (datos ficticios).
4. Entra a **Talento Humano**, prueba crear, editar y eliminar registros. Nada toca tu hoja real.

### Paso 2 · Instalar el backend en tu hoja de Google (10 min)

1. Abre la hoja **BD TALENTO HUMANO**: <https://docs.google.com/spreadsheets/d/1TQof8laewXba6mSnXEvKda_45npHcTlEwHWdqptaIos/edit>
2. Menú **Extensiones → Apps Script**.
3. Borra el contenido del editor, pega el contenido completo de `apps-script/Code.gs` y guarda (Ctrl+S).
4. Ejecuta una vez la función `prepararCodigoInicial` desde el editor. Copia el código de instalación del registro de ejecución y consérvalo de forma privada. No lo agregues al repositorio.
5. Click en **Implementar → Nueva implementación**.
   - Tipo: **Aplicación web**
   - Descripción: `CorpSan Gestión v1`
   - Ejecutar como: **yo** (tu cuenta)
   - Quién tiene acceso: **cualquier usuario** ← necesario para que la web funcione sin login de Google
6. Autoriza los permisos del script en tu cuenta de Google.
7. Copia la **URL de la aplicación web** (termina en `/exec`).

En una implementación existente, usa **Gestionar implementaciones → editar → Nueva versión** para conservar la URL. Publica el backend antes de actualizar la interfaz web, pues el acceso nuevo requiere sus rutas de autenticación.

### Primer administrador y cuentas siguientes

1. En la portada, pulsa **Iniciar sesión → Crear cuenta**. La primera cuenta solicita el código de instalación y se activa como **Administrador**.
2. Las cuentas creadas después se guardan en la pestaña `USUARIOS` como **Pendiente**. Solo un administrador puede activarlas desde **Configuración → Usuarios y acceso**. Todas las cuentas activadas tienen acceso completo por ahora.
3. `USUARIOS` guarda usuario, nombre, rol, estado, sal y verificador; nunca la contraseña legible. El navegador deriva una clave con PBKDF2-HMAC-SHA256 (600.000 iteraciones) y Apps Script almacena un HMAC adicional con un secreto de Propiedades del script.
4. **Cambiar mi contraseña** está en Configuración y cierra la sesión al guardarla.

### Recuperación, dispositivos de confianza y Google Authenticator

- Cada cuenta nueva registra un correo y lo confirma con un código de ocho dígitos enviado por Apps Script. El administrador solo puede activar cuentas con correo verificado. Las cuentas antiguas pueden vincularlo desde **Configuración → Correo de recuperación** mientras conservan una sesión activa; la confirmación cierra las sesiones anteriores.
- **Olvidé mi contraseña** envía un código temporal al correo verificado. Si Google Authenticator está activado, también exige su código de seis dígitos o uno de respaldo. La recuperación invalida las sesiones anteriores. Apps Script necesita permiso para enviar correo y está sujeto a la cuota de MailApp.
- **Mantener sesión** es opcional y dura siete días en ese navegador. El token se guarda en el almacenamiento local del navegador; úsalo solo en dispositivos personales de confianza. Cerrar sesión revoca ese token. Las sesiones normales siguen durando seis horas.
- Google Authenticator se activa en **Configuración → Usuarios y acceso** con una clave manual. La app muestra ocho códigos de respaldo una sola vez. Guárdalos fuera del dispositivo. Activar o desactivar el segundo factor cierra las sesiones existentes.
- Si el primer administrador perdió la contraseña **antes de vincular un correo** y su sesión ya venció, el propietario del Apps Script debe establecer `RECOVERY_USER` (usuario exacto) y `RECOVERY_EMAIL` (correo propio) en **Configuración del proyecto → Propiedades del script**, y ejecutar manualmente `prepararRecuperacionDeCuenta`. La función solo sirve para una cuenta existente sin correo, envía un código de verificación y elimina ambas propiedades. Después se usa **Verificar correo** y **Olvidé mi contraseña** en la web. Nunca pongas correo, contraseña ni códigos en el repositorio.
- Para actualizar una implementación existente, copia el nuevo `apps-script/Code.gs` en el editor y guarda. Ejecuta `autorizarCorreos` una vez como propietario y acepta el permiso de envío; esta función solo consulta la cuota, no envía mensajes. Publica una **versión nueva de la misma implementación**. Publica el backend antes que el frontend.

### Paso 3 · Conectar la app con tu hoja (2 min)

1. Con `npm run dev` corriendo, inicia sesión y ve a **Configuración**.
2. Pega la URL `/exec` y pulsa **Probar conexión**.
3. Debe aparecer **● Conectado a Google Sheets** y el módulo Talento Humano cargará tu personal real (solo lectura de estructura: 54 columnas).
4. Prueba crear/editar/eliminar y verifica que los cambios aparecen en el sheet. **Importante:** guarda primero una copia de respaldo (Archivo → Descargar → .xlsx).

> La URL se guarda en el navegador (localStorage). El botón **Desconectar** vuelve al modo demo.

### Paso 4 · Subir a GitHub y desplegar en Vercel (15 min)

1. **GitHub:** crea un repositorio **privado** (la app es interna de la empresa) y súbelo:

   ```bash
   cd WebApp
   git init
   git add .
   git commit -m "CorpSan Gestión Administrativa v0.1"
   git branch -M main
   git remote add origin https://github.com/im-gitLuv/corpsan-gestion.git
   git push -u origin main
   ```

   (No subas `.env.local` ni datos reales; el `.gitignore` ya lo cubre.)

2. **Vercel:** entra a <https://vercel.com> con tu cuenta de GitHub → **Add New → Project** → importa el repositorio `corpsan-gestion`.
   - Framework: **Next.js**. Directorio raíz: **`./`** (el repositorio contiene directamente la webapp).
   - Compilación: `npm run build`. Instalación: `npm ci`. Directorio de salida: predeterminado de Next.js.
   - Rama de producción: `main`. Conserva activadas las implementaciones de vista previa para revisar cambios en otras ramas.
3. En **Environment Variables**, agrega:
   - `NEXT_PUBLIC_APPS_SCRIPT_URL` = la URL `/exec` del Paso 2.
4. Click en **Deploy**. En un minuto tendrás el link público (`https://corpsan-gestion.vercel.app`) para compartir con la administradora.
5. Aunque la variable esté definida, cada quien puede pegar su propia URL desde **Configuración** (tiene prioridad local); útil si cambias la implementación del backend.

### Paso 5 · Buenas prácticas antes del uso real

- **Respaldo:** descarga el sheet como .xlsx antes de cada sesión de edición masiva.
- **Cuentas:** suspende las que ya no necesiten acceso y usa contraseñas únicas de al menos 12 caracteres.
- **Datos sensibles:** la base contiene cédulas, cuentas bancarias y salarios. Comparte el link de Vercel solo con personal autorizado y evita capturas de pantalla.
- **Edición simultánea:** si alguien edita el sheet directamente mientras la app está abierta, la app detecta el cambio de filas (verificación por cédula) y te pide recargar en vez de sobrescribir.

## Estructura del sheet que espera el backend

Pestañas **BD PERSONAL ACTIVO** e **INACTIVOS**:

- Fila 7 = grupos (DATOS GENERALES, CONSTANCIA FISICA…), fila 8 = subencabezados (FISCO/DIGITAL), datos desde la **fila 9**.
- 54 columnas en este orden (constantes `KEYS` en `Code.gs` y `COLS` en `src/lib/columns.ts`):

  N°, NOMBRE Y APELLIDO, CEDULA, RIF, SEXO, FECHA NACIM., CARGO, TELEFONO, DIRECCIÓN, CORREO · 6 documentos × (FISCO, DIGITAL) · BANCO, N° CUENTA · contacto de emergencia (2) · CARGO, SUPERVISOR, JORNADA, TIPO NOMINA, INGRESO REAL, INGRESO IVSS · salario, sueldo, bono, ayuda, total, comisiones, bono vacacional, otros, comentarios · año · 12 meses de validación de recibos.

Si algún día cambias la estructura del sheet, ajusta **en el mismo orden** `KEYS` (Code.gs) y `COLS` (columns.ts).

## Roadmap de módulos (según hoja de requerimientos de la pasantía)

- ✅ Talento Humano (activos/inactivos, CRUD, expediente completo)
- ✅ Login por rol — fase preliminar: solo Administrador
- ⬜ Roles RRHH / Tesorería / Supervisor (permisos por acción)
- ✅ Nómina y pagos (recibos, anticipos semanales, cierre de mes, recibo imprimible)
- ⬜ Inventario y equipos (propios/alquilados, soportes)
- ✅ Proveedores, facturas y conciliaciones (registro de facturación con carga en lote, libros de compras y ventas, conciliaciones en Finanzas)
- ⬜ Reportes gerenciales y exportación (avance: reportes de Finanzas y CSV del libro de ventas)

## Notas de seguridad

- Las operaciones privadas de Apps Script requieren un token de sesión temporal. La ruta pública de registro no da acceso directo después de crear cuentas nuevas; requiere aprobación.
- El Web App de Apps Script permite llegar al formulario desde Internet, pero las rutas de datos validan la sesión. Restringe quién puede editar la hoja y el proyecto de Apps Script; quienes tienen acceso directo a ellos están fuera del control de roles de la webapp.


## Finanzas: actualización 06/11/2026

- Clasificaciones 0001 (entrada) y 0002 (salida) para transferencias entre bancos propios. Se excluyen de ingresos, gastos y subtotales, conservando su efecto sobre los saldos.
- Bancos y cuentas: catálogo editable separado por Personal y Jurídico, nombre completo, logo opcional y saldo base. Las referencias internas de las cuentas permanecen estables.
- La primera consulta autenticada con el backend actualizado aplica una única vez los ocho saldos oficiales de enero de 2026 y recalcula FIN_SALDOS hasta el mes actual. El marcador FIN_MIGRACION_20261106 evita reponer los valores sobre cambios posteriores. Los saldos específicos solo están incluidos en el código del servidor.
- Saldos y reportes permiten consultar movimientos y gastos por categoría. HTML/CSV omiten procedencia de cargas y nombres internos antiguos. Los registros financieros anteriores se editan con las mismas validaciones y bitácora que los nuevos.
- Una base financiera nueva se inicializa sin bancos ni movimientos de ejemplo: permite comenzar registrando bancos en la aplicación. No se borran los datos existentes para crear una instalación vacía.

Publicación: ejecutar `npm run sync:domain`, actualizar la implementación existente de Apps Script con `apps-script/Code.gs` y publicar después la interfaz. No publicar solo la interfaz: requiere la nueva acción `fin_cuenta`. Las copias de reportes ya emitidas conservan su versión; se debe generar un nuevo reporte para obtener los totales corregidos.

Validación: `npm test`, `node scripts/sync-domain.cjs --check`, `npx tsc --noEmit` y `npm run build`. Las pruebas de migración, transferencias, bancos e instalación vacía usan hojas simuladas y no escriben datos en Google.

## Finanzas: base semanal 25/11/2026

La semana 1 contiene el 1 de enero y va de sábado a viernes. En 2026 abarca del 27/12/2025 al 02/01/2026; la semana 2 empieza el 03/01/2026. La semana 1 de 2027 empieza el 26/12/2026. Se recalculan etiquetas y selecciones desde las fechas reales, incluidos movimientos históricos.

Los meses, saldos y cierres conservan fechas civiles. El reporte de la primera semana recorta sus importes al inicio del control, 01/01/2026: los días de diciembre de 2025 no se suman a enero. El selector usa el año empresarial de la semana actual.

Publicación: actualizar y publicar la implementación existente de Apps Script con apps-script/Code.gs, además de la interfaz. Ambos comparten la lógica generada por npm run sync:domain.

## Registro de facturación y carga en lote 10/12/2026

El registro de facturación guarda todos los datos de la relación histórica de facturas, agrupados en apartados (factura, servicio, montos, cobro y contabilidad PDVSA), y cada campo sigue editable. «Importar» lee un archivo CSV o columnas pegadas de Excel: si una fila tiene errores no se guarda nada, lo ya registrado no se duplica y recibe los campos que le faltaban, y cada carga queda en la bitácora. El registro tiene filtros por año, estatus y cliente, totales por moneda, resumen por estatus y año, búsqueda y paginación.

Detalles, formato del archivo y pasos de la carga: [REQUISITOS-2026-12-10.md](REQUISITOS-2026-12-10.md). Publicación: primero el backend (`Code.gs`, nueva versión de la misma implementación) y después la interfaz; la primera apertura de una pestaña `ADM_FACTURAS` anterior añade las columnas nuevas sin tocar los datos guardados.

## Códigos por año y membrete único de los imprimibles 10/12/2026

Los códigos de las colecciones con consecutivo (`REC-2026-0001`, compras, cotizaciones, órdenes, requisiciones, comunicaciones…) se reinician cada año: el número es único dentro de su año. En el formulario «Nuevo», la vista previa del código sigue el año de la **Fecha** del documento; al guardar se asigna el definitivo con ese mismo año, así que solo existe un `0001` por año.

Todos los documentos imprimibles llevan un mismo membrete, inspirado en el modelo de carta de la empresa: banda gris superior con ondas amarilla y plateada y el logotipo, y pie de página con teléfono, correos y dirección. La información de cada documento no cambia. Lo usan el recibo de nómina, el recibo eventual, la ficha de Talento Humano, la ficha de requisición y la conciliación bancaria (vista, PDF y descarga HTML).

Para un imprimible nuevo:

- Página que se imprime desde la app: pon `<Membrete lineas={["RIF: J-31290505-0"]} />` al inicio de la hoja (`div.recibo-sheet`) y `<MembretePie />` al final (`@/components/Membrete`).
- Documento armado como HTML: usa `membreteDocumento(titulo, cuerpo, estilos, "letter" | "a4-horizontal", lineas)` de `@/lib/membrete`; incluye logo, estilos y pie, y funciona guardado en disco.
- Si cambia el logotipo (`public/logo-santamaria.png`), ejecuta `node scripts/build-logo-data.cjs` para renovar la copia embebida.

Publicación: solo interfaz (el cambio de `Code.gs` es de sincronización, sin cambios de comportamiento; puede publicarse en la próxima ocasión).

## Vinculación del módulo comercial 11/12/2026

En **Cotizaciones y Órdenes** la información se enlaza sola, sin volver a escribir nombres:

- **Cliente desde el directorio:** en cotizaciones y órdenes, el campo Cliente autocompleta con los contactos de la pestaña «Proveedores y clientes» (tipo Cliente o Ambos). Al coincidir, rellena la **persona de contacto** automáticamente. Si escribes un contacto distinto a mano, el sistema no lo pisa. Coincide por nombre (ignorando mayúsculas y «C.A.») o por RIF exacto.
- **Orden desde la cotización:** en «Cotización vinculada» se elige una cotización existente (muestra cliente, monto y estatus; las anuladas/rechazadas no se ofrecen) y la orden hereda **Cliente, Concepto, Partidas y Monto** de ella. Cada campo heredado conserva lo que ya se haya escrito a mano.

Para otros módulos con cliente/proveedor: añade `directorio={proveedores}` al `AdmModule` (y `vinculos={cotizaciones}` para heredar de otra colección).

## Vinculación del módulo comercial 11/12/2026

En **Cotizaciones y Órdenes** la información se enlaza sola, sin volver a escribir nombres:

- **Cliente desde el directorio:** en cotizaciones y órdenes, el campo Cliente autocompleta con los contactos de la pestaña «Proveedores y clientes» (tipo Cliente o Ambos). Al coincidir, rellena la **persona de contacto** automáticamente. Si escribes un contacto distinto a mano, el sistema no lo pisa. Coincide por nombre (ignorando mayúsculas y «C.A.») o por RIF exacto.
- **Orden desde la cotización:** en «Cotización vinculada» se elige una cotización existente (muestra cliente, monto y estatus; las anuladas/rechazadas no se ofrecen) y la orden hereda **Cliente, Concepto, Partidas y Monto** de ella. Cada campo heredado conserva lo que ya se haya escrito a mano.

Para otros módulos con cliente/proveedor: añade `directorio={proveedores}` al `AdmModule` (y `vinculos={cotizaciones}` para heredar de otra colección).

## Impresión a ras del borde 11/12/2026

Los imprimibles se imprimen con **márgenes de página en cero** (`@page margin:0`): el navegador ya no tiene espacio para poner su título, la URL o la fecha en los bordes. La banda del membrete queda fija arriba y el pie abajo, **a ras del borde y repetidos en cada hoja**; el contenido conserva su margen interior propio (12 mm).

Comprobado con PDF reales generados por el navegador: el recibo de nómina cabe **entero en una hoja** en carta, A4 y oficio; fichas y conciliación conservan su paginación; ninguna hoja lleva anotaciones del navegador.

Al imprimir desde el navegador, desactiva «Encabezados y pies de página» en el diálogo (con margen 0 normalmente no aparece nada de todos modos) y elige el tamaño de papel que tengas: el diseño se adapta.
