# Venciditos 2.0 — actualización de la aplicación local

Sin servidor de base de datos, sin cuenta de usuario ni sincronización entre teléfonos. Cada Android guarda sus propios datos en IndexedDB. La aplicación se sirve como PWA desde el mismo alojamiento estático HTTPS.

## Actualizar desde la versión 1

1. En cada teléfono, abrir Venciditos y descargar una **copia de seguridad JSON** desde Resumen y Excel. El Excel no es un respaldo restaurable.
2. Descomprimir el ZIP. Subir todos los archivos sueltos del ZIP a la raíz del **mismo repositorio GitHub VENCIDITOS**, mediante Code → Add file → Upload files → Commit changes. No crear una carpeta ni otro repositorio. Los archivos existentes se reemplazarán; excel.js es nuevo.
3. Comprobar que el despliegue de Pages en Actions termine correctamente. Abrir el mismo enlace de siempre. Cerrar y volver a abrir la app con Internet, y recargar si todavía muestra la versión anterior. El pie de página identifica la versión 2.0.
4. La base de datos conserva nombre, versión y estructura de la versión 1. No borrar datos de Chrome, no desinstalar la aplicación para actualizar, y no cambiar el dominio. Verificar que el catálogo y los registros anteriores permanezcan.

## Novedades

- Contadores directos +1, +5, +10 de **unidades individuales**, con la condición y producto seleccionados. Los botones 1, 5, 10 y 20 del formulario preparan la cantidad sin registrarla. Paquetes y cajas se convierten en unidades; el formulario muestra la conversión antes de guardar.
- Deshacer último registro del mes previa confirmación; los movimientos eliminados no se conservan como auditoría.
- Conteo por voz o texto: abrir el panel, pulsar Dictar conteo o escribir, revisar el producto, gramaje, cantidad, presentación y condición, y pulsar Registrar conteo. Un comando por vez, nombre completo tal como aparece en el catálogo. Ejemplos: `5 Lays clásicas de 39 gramos vencidas`, `dos paquetes de Lays clásicas de treinta y nueve gramos vencidas`. Los ejemplos son ficticios. El navegador puede enviar audio a su servicio de voz y requerir Internet; no se graba audio en Venciditos. Si falla, usar el teclado o el registro manual.
- Excel nativo .xlsx, hojas Resumen y Movimientos, encabezados, filtros, columnas ajustadas, totales y fórmulas. El detalle incluye identificadores de movimientos y dispositivo para facilitar una consolidación futura, no implementada aún.
- Importación de catálogo: Productos → Descargar plantilla .xlsx. Completar la primera hoja con Marca, Producto, Gramaje, Unidades por paquete y Paquetes por caja. Eliminar la fila de ejemplo. Se aceptan .xlsx y .csv UTF-8 con coma o punto y coma. Máximo 5000 filas de productos y 10 MB. Los duplicados y filas inválidas se omiten, con confirmación del usuario. Si no se conocen las conversiones se usa 1; contar solo por unidad hasta verificarlas. No se sobrescriben los productos existentes. No se importan inventarios con esta función.
- Prevención de duplicados por marca, producto y gramaje normalizados; no reconoce automáticamente sinónimos comerciales. Si un producto tiene movimientos, no se permite cambiar su identidad a otra presentación.
- Resumen de tarjetas sin desplazamiento lateral en móvil, y caché offline renovada. No hay dependencias externas para registro manual ni generación de Excel.

## Pruebas recomendadas

Usar un mes de prueba y catálogo ficticio. Registrar 5 unidades vencidas, 10 unidades vencidas y 2 paquetes vencidos de 10 unidades; después 8 unidades rotas y una caja rota de 50 unidades. Resultado: 35 vencidos, 58 rotos, 93 total. Comprobar el Excel, el botón Deshacer, el dictado real en Android, la importación de un Excel real y la apertura y registro manual en modo avión después de que se haya cargado la nueva versión. Hacer una copia de seguridad antes del inventario oficial.

## Verificación del desarrollo

Se verificó con Node.js la lógica de agregación, normalización de duplicados, interpretación de comandos escritos, CSV y generación de un .xlsx con 35/58/93 y fórmulas. Se validó la estructura ZIP/XML. No se pudo ejecutar una prueba de navegador completa en el entorno de desarrollo por una restricción de navegación; no se ha probado el micrófono real, la importación .xlsx en Android, la actualización del caché ni el uso offline en un celular real.
