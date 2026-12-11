# Venciditos 2.1 — conteo rápido local

Aplicación PWA gratuita, sin servidor de datos ni cuenta de usuario. Cada Android conserva su propio inventario mensual. Mantiene el nombre y la versión de la base IndexedDB de las versiones 1 y 2.0.

## Actualizar sin perder datos

1. En cada celular, abre la versión actual y descarga una copia de seguridad JSON en **Resumen y Excel**. Guárdala fuera de la aplicación; el Excel no sirve como respaldo restaurable.
2. Descomprime el ZIP y sube los diez archivos a la raíz del mismo repositorio GitHub VENCIDITOS: Code → Add file → Upload files → Commit changes. No subas la carpeta ZIP ni los respaldos o datos del almacén. `app-21.js` y `styles-21.css` son nuevos; puedes dejar los antiguos `app.js` y `styles.css` en el repositorio.
3. Comprueba que el despliegue de Pages termine correctamente en Actions. Abre el mismo enlace con Internet. Cierra y vuelve a abrir la app; si aún aparece 2.0, vuelve a recargar. En PC puedes usar Ctrl+Shift+R. La versión aparece al pie de la página.
4. No desinstales la app, no borres los datos del sitio ni cambies de dominio. Verifica el catálogo y los totales del mes anterior antes de empezar a contar. La nueva versión mantiene el almacenamiento anterior. Los respaldos con correcciones negativas requieren 2.1 o posterior.

## Conteo

- En la cabecera desplegable, selecciona el mes y escribe el responsable. Elige Vencidos o Rotos; la condición se conserva hasta que la cambies.
- Busca por código interno, código de barras, marca, producto o gramaje. Una coincidencia única se selecciona automáticamente; si hay varias, elige el producto.
- `+1`, `+5`, `+10` guardan unidades individuales directamente. `−1` guarda una corrección de una unidad, sin permitir un total negativo. El indicador de guardado informa si todavía hay operaciones pendientes: no cierres la app mientras está guardando. Las pulsaciones rápidas se procesan en orden. Si el equipo es compatible, una vibración breve confirma el guardado.
- Los productos que ya contaste en el mes se muestran debajo, en orden de primera aparición para evitar que cambien de posición al pulsar. El `+1` de cada fila suma a ese producto y a la condición seleccionada. Toca el nombre para abrir su contador principal.
- Despliega Cantidad manual, paquetes y cajas para registrar cantidades grandes o convertir presentaciones. Verifica los factores de conversión reales antes de usar paquetes o cajas. El valor provisional 1 no representa necesariamente la conversión real.
- Deshacer último registro y Detalle de movimientos permiten corregir errores. Los movimientos eliminados no se conservan como auditoría; la corrección −1 sí queda en el detalle y Excel.

## Catálogo y voz

- Los códigos internos y de barras son opcionales, se guardan como texto y no se permiten duplicados entre productos. Puedes añadir códigos a los productos existentes. Un código interno ya asignado a un producto con movimientos no puede cambiarse en esta versión, para conservar la identidad histórica.
- Puedes editar el catálogo, importar .xlsx o .csv y descargar una plantilla con las nuevas columnas. Escribe códigos como texto en Excel para conservar ceros a la izquierda. Importar omite duplicados; no actualiza productos existentes. Para completar los códigos de un producto existente, edítalo. No se ha precargado el catálogo oficial porque aún no está disponible.
- Diccionario local editable en Productos. Incluye equivalencias como likes, liques, leis y leys → lays; chitos → cheetos; cheestres → cheese tris. Las equivalencias son provisionales y se pueden ampliar. No se aplica coincidencia difusa que pueda escoger otro producto por error.
- Ejemplos de comandos: `cinco likes clásicas de 39 gramos vencidas`, `código 00125, quince vencidos`, `código cero cero uno dos cinco, tres rotos`, `dos paquetes de Lays clásicas de 39 gramos`. Se valida un producto y una cantidad a la vez. Si no dices vencidos o rotos, se utiliza la condición seleccionada. Revisa la propuesta y pulsa Registrar cantidad: el dictado nunca guarda automáticamente. Los ejemplos son ficticios.
- La voz depende de SpeechRecognition del navegador y puede requerir Internet y permiso de micrófono. El navegador podría usar un servicio externo de transcripción. Si no funciona, escribe el comando o usa el dictado del teclado Android.
- Escanear utiliza la cámara y BarcodeDetector cuando está disponible. Si el navegador no admite esta API, utiliza la búsqueda manual por código. Solo identifica un producto con coincidencia exacta; no incrementa el contador automáticamente. No se ha probado con cámara real.

## Reportes y respaldo

El Excel .xlsx conserva las hojas Resumen y Movimientos, incluye código interno, fórmulas, totales y correcciones. Los movimientos previos sin código recuperan el código del producto cuando se lo asignas. Cada celular mantiene datos independientes. Sigue disponible la copia y restauración JSON. No existe sincronización ni consolidación automática entre teléfonos. Guarda un respaldo regularmente.

## Verificación de esta entrega

Se validó sintaxis JavaScript, búsqueda exacta por código, equivalencias, comandos escritos, procesamiento en cola mediante una base simulada, correcciones, bloqueo de saldos negativos y generación de un Excel leído con openpyxl (24 vencidos, 5 rotos, total 29; código 00125 conserva ceros). La prueba de navegación local con Chromium fue bloqueada por el entorno. Falta probar en Android: persistencia real IndexedDB, actualización desde 2.0, modo avión, importación de catálogo, micrófono, cámara y comodidad visual. Recomendación: utiliza un mes de prueba antes del inventario oficial.
