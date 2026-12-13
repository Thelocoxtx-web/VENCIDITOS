# Venciditos 2.4 — confirmación de conteo y eliminación múltiple

## Conteo
- Selecciona un producto por nombre, gramaje o código, como antes.
- Los botones +1, +5, +10 y −1 preparan una cantidad pendiente. Los totales de inventario y el Excel solo incluyen cantidades confirmadas.
- Cantidad manual y conversiones verificadas de paquetes/cajas también preparan el conteo. El botón único Confirmar guarda el movimiento. Cancelar descarta la cantidad pendiente.
- Antes de cambiar de producto, mes, condición o pantalla, confirma o cancela. El contador muestra la cantidad pendiente y el acumulado confirmado. No se permite un acumulado negativo. Los borradores no confirmados no se conservan al cerrar la aplicación; el navegador puede mostrar un aviso al salir.
- Voz, texto y escáner conservan su función. Un comando de voz prepara una cantidad que debe confirmarse. El reconocimiento y la cámara dependen de la compatibilidad del teléfono.

## Detalle de movimientos
- Muestra todos los movimientos del mes, agrupados por producto (ya no solo los últimos 15).
- Marca movimientos individuales, productos completos o todos los movimientos del mes. Pulsa Eliminar seleccionados y confirma. La eliminación es atómica y recalcula totales. Si dejaría un saldo negativo, incluye las correcciones correspondientes.
- No elimina productos del catálogo ni registros de otros meses. No se puede deshacer una eliminación en bloque; conserva una copia JSON antes de borrar.

## Instalación / actualización
1. Descarga una copia JSON desde Resumen y Excel en cada celular.
2. Descomprime el ZIP y sube los 11 archivos directamente a la raíz de tu repositorio VENCIDITOS mediante Add file > Upload files > Commit changes.
3. Cuando GitHub Pages complete el despliegue, abre el mismo enlace con Internet y recarga. Comprueba el pie: Versión 2.4 · Confirmación de conteo.
4. No borres datos de Chrome ni desinstales. Se conserva la base IndexedDB, catálogo oficial y movimientos anteriores. Cada teléfono mantiene su inventario independiente.

## Prueba sugerida
Busca Lays; selecciona una ficha; pulsa +5 y +1. Comprueba que el total confirmado no cambie hasta pulsar Confirmar. Agrega otro producto y prueba eliminar ambos desde Detalle de movimientos. Usa un mes de prueba antes del inventario oficial.
