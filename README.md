# Venciditos 3.0.2 — Conteo continuo

Actualización de 3.0.1 (también compatible con 2.4 y 3.0). Mantiene los 62 productos y sus códigos, búsqueda desplegable con alias, comandos de voz y texto, escáner compatible, importación de catálogo, conversiones verificadas, inventarios mensuales y Excel. Aplicación PWA local: no requiere servidor de datos ni mensualidades. No sincroniza dispositivos.

## Actualización (GitHub Pages)
1. En cada teléfono, descarga una copia JSON desde Historial (o Resumen y Excel en versiones anteriores).
2. Cierra las demás pestañas y ventanas de Venciditos en cada dispositivo antes de actualizar: la base IndexedDB pasa de versión 1 a 2 y añade un almacén de retiros. No cambia el nombre de la base ni borra los registros anteriores.
3. Descomprime este paquete. Sube los 11 archivos directamente a la raíz del repositorio público VENCIDITOS, con Add file > Upload files > Commit changes. No es necesario eliminar los archivos anteriores.
4. Cuando GitHub Pages finalice, abre el enlace habitual con Internet. Recarga y vuelve a abrir si aún aparece una versión anterior; el nuevo service worker reemplazará su caché. En el pie verifica «Versión 3.0.2 · Conteo continuo».
5. No borres datos de Chrome ni desinstales la aplicación. Conserva el respaldo original. Las copias JSON de 3.0 incluyen retiros y cierres; no las restaures en versiones anteriores.

## Conteo
- Selecciona condición, busca y toca un producto. Se oculta el buscador para dejar visible el contador. Al confirmar y guardar correctamente, vuelve automáticamente al buscador vacío y enfocado, conservando el mes y la condición. Si el guardado falla, el borrador permanece. El teclado virtual depende de Android/Chrome. Puedes volver mediante Cambiar producto si no hay cantidades pendientes.
- Solo vencidos, solo rotos y ambos son categorías mutuamente excluyentes. Cuenta cada bolsa una sola vez. Los conteos anteriores de 2.4 mantienen su clasificación original; no se puede inferir si algún producto se contó dos veces.
- +1, +5, +10 y −1 preparan el conteo. Confirma para guardar. El borrador se guarda en este navegador si el almacenamiento está disponible y se recupera al reabrir. Cancelar descarta el borrador. Si hay una cantidad pendiente, confirma o cancela antes de cambiar de producto, mes, condición o pantalla.
- Cantidad manual, paquetes y cajas siguen disponibles. Las conversiones de catálogo deben verificarse físicamente. Puedes agregar una zona/saco y observación opcionales antes de confirmar.

## Retiros y saldo
- El saldo se calcula por producto y condición: conteos confirmados vigentes acumulados hasta el mes seleccionado menos retiros vigentes. El saldo pendiente de meses anteriores se arrastra automáticamente. El retiro no reduce el total histórico inventariado.
- **Importante:** los conteos de versiones anteriores se interpretan como ingresos aún no retirados si no existe una salida. Antes del uso oficial, reconcilia las cantidades con el stock físico. Anula las pruebas y registra las salidas reales que correspondan; no inventes salidas. En meses siguientes registra únicamente mermas nuevas, no las bolsas ya registradas que siguen pendientes.
- Elige producto y condición con saldo, cantidad y motivo/destino, y confirma. La zona es informativa, no un saldo independiente por saco.
- No se permiten retiros por encima del saldo ni anulaciones/correcciones que produzcan un saldo negativo por producto y condición en un mes.

## Movimientos en Conteo; papelera y cierre en Historial
- El detalle de movimientos del mes está ahora en Conteo, debajo de Productos recientes, abierto inicialmente y plegable. Se actualiza al confirmar registros. Marca uno o varios movimientos, un producto completo o todo el mes. Anula con motivo. Los registros no se destruyen: pasan a la papelera y pueden recuperarse con motivo. También se pueden anular y recuperar retiros. Se conserva auditoría de estas operaciones.
- Cerrar mes bloquea conteos, retiros, anulaciones y recuperación de ese mes. Reabrir exige responsable y motivo. Cierres y reaperturas quedan registrados. Es un control local, no autenticación: cualquier persona con acceso al dispositivo puede reabrir con motivo. Los cambios autorizados en meses anteriores pueden afectar saldos acumulados de meses posteriores.
- El Excel nativo XLSX contiene Resumen (solo vigentes), Movimientos (también anulados), Retiros, Saldo y Cierres. Los datos antiguos se conservan y las cantidades confirmadas no se mezclan entre teléfonos.

## Pruebas antes del inventario oficial
En un mes de prueba, registra 10 solo vencidos, 5 solo rotos y 3 ambos: total 18. Retira 4 solo vencidos: saldo 14, inventario 18. Cierra y verifica bloqueo; reabre con motivo. Prueba anular y recuperar. Exporta el Excel y verifica las cinco hojas. Comprueba modo avión, micrófono, cámara y recuperación de borrador en Android. El reconocimiento de voz puede necesitar Internet; el escáner depende de compatibilidad y de códigos de barras registrados. Crea una copia de seguridad después de cada inventario.

## Limitaciones de esta entrega
Probada la interfaz y lógica de operaciones en Chromium de pantalla móvil con almacenamiento simulado; las restricciones del entorno impidieron navegar a un servidor local y probar la migración real de IndexedDB y service worker. No se verificaron micrófono/cámara reales, actualización en Android ni funcionamiento offline completo. La consolidación de varios celulares queda pendiente. No es un sistema de control de acceso ni de auditoría resistente a manipulación por quien controla el teléfono.
