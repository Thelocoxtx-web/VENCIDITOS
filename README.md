# Venciditos — versión local para Android

Esta versión está pensada para que **cada celular lleve su propio inventario mensual** y genere su propio archivo Excel. No utiliza servidor, no requiere cuenta y no tiene mensualidades.

## Incluye

- Aplicación web instalable (PWA) para Android.
- Almacenamiento local en el navegador mediante IndexedDB.
- Un inventario mensual con contadores separados de vencidos y rotos.
- Catálogo editable: marca, producto, gramaje y conversión por paquete/caja.
- Acumulación automática en unidades individuales.
- Identificación del responsable de cada movimiento.
- Resumen por marca, producto y gramaje.
- Exportación Excel `.xls` con dos hojas: `Resumen` y `Movimientos`.
- Copia de seguridad y restauración en JSON.
- Caché para abrir la aplicación sin conexión después de haberla instalado/cargado correctamente.

## Limitación importante

Los datos quedan guardados **solamente en el celular y navegador donde se registran**. No se sincronizan ni se mezclan entre dispositivos en esta versión. Si dos trabajadores cuentan en dos celulares, cada uno obtiene su propio Excel. Más adelante se puede añadir una función para combinar los archivos o sincronizar los movimientos.

No borres los datos del sitio ni los datos de Chrome sin antes descargar una copia de seguridad. La exportación Excel es un informe; la copia JSON es la que permite restaurar los datos completos.

## Publicación gratuita para instalar en Android

Para instalar una PWA desde Chrome se necesita servirla por HTTPS. Una opción gratuita es GitHub Pages:

1. Crea una cuenta en GitHub.
2. Crea un repositorio público, por ejemplo `venciditos`.
3. Sube todos los archivos de esta carpeta a la raíz del repositorio.
4. En el repositorio entra a **Settings → Pages**.
5. En **Build and deployment**, selecciona **Deploy from a branch**.
6. Selecciona la rama `main` y la carpeta `/ (root)`, y guarda.
7. Espera a que GitHub Pages publique el sitio. Te mostrará una dirección HTTPS.
8. Abre esa dirección desde Chrome en Android.
9. En el menú de Chrome, elige **Instalar aplicación** o **Agregar a pantalla principal**.
10. Abre Venciditos desde el ícono y comienza a registrar.

GitHub Pages aloja los archivos de la aplicación; no recibe ni almacena los inventarios. Los datos de conteo permanecen localmente en cada teléfono.

## Uso inicial

1. Entra en **Productos** y agrega las marcas, nombres y gramajes reales.
2. Configura las unidades por paquete y paquetes por caja. Si no conoces la conversión, deja `1` y cuenta por unidad hasta verificarla.
3. En **Contar**, elige el mes, escribe el responsable y selecciona el producto.
4. Selecciona **Vencidos** o **Rotos**, cantidad y presentación.
5. Pulsa **Registrar conteo**. La aplicación acumula las cantidades automáticamente.
6. En **Resumen y Excel**, revisa los totales y descarga el informe.

## Recomendaciones antes del inventario oficial

- Haz una prueba con productos ficticios.
- Comprueba una conversión conocida, por ejemplo 2 paquetes × 10 unidades = 20 unidades.
- Descarga y abre el Excel para verificar las dos hojas.
- Descarga una copia JSON de respaldo.
- Prueba el modo avión después de haber abierto la app al menos una vez.
- No cuentes productos reales hasta que el almacén valide el catálogo y las conversiones.

## Privacidad y límites

No hay usuarios/contraseñas ni sincronización en esta versión: el responsable se escribe en cada celular. Cualquier persona que tenga acceso al teléfono y abra la aplicación podrá ver los datos de ese dispositivo. Protege el teléfono con el bloqueo de pantalla habitual.
