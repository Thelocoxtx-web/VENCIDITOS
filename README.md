# Venciditos 3.1.0 — Equipo local y reportes por responsable

Actualización de Venciditos 3.0.2. Mantiene el catálogo oficial de 62 productos, búsqueda desplegable, alias de voz, comandos de voz/texto, escáner compatible, conversiones verificadas, conteo continuo, movimientos en Conteo, anulaciones recuperables, retiros, saldo acumulado, cierre mensual y Excel nativo.

## Novedades de 3.1.0
- Se incorpora un registro local de responsables en IndexedDB.
- El campo Responsable del conteo ofrece sugerencias de los responsables activos.
- Si se escribe un nombre nuevo y se confirma un conteo o retiro, se registra automáticamente en el equipo local.
- Nuevo apartado Equipo: alta, renombrado y desactivación/activación de responsables. No se borran los historiales al desactivar.
- Resumen mensual por responsable: vencidos, rotos, ambos, total, número de conteos, productos distintos y retiros.
- Excel general añade una hoja Por responsable.
- Cada responsable puede descargar un Excel individual con resumen, movimientos y retiros.
- Las copias de seguridad incluyen el equipo local. La restauración de respaldos 3.0.2 o anteriores reconstruye la lista a partir de los nombres guardados en los movimientos y retiros.
- IndexedDB pasa de versión 2 a 3 añadiendo el almacén `staff`. No se borran productos, inventarios, movimientos, retiros ni configuraciones existentes.

## Importante: funcionamiento independiente
Esta versión sigue siendo local-first: cada celular conserva sus propios productos, responsables, inventarios y Excel. No hay sincronización entre teléfonos ni supervisión remota. La lista Equipo pertenece únicamente al dispositivo actual. No se incorporó el PIN de Merma porque un PIN almacenado solamente en el navegador no ofrece autenticación robusta ni permite administrar trabajadores desde otros teléfonos. La gestión centralizada requiere un backend y conexión; queda para una fase separada si se decide priorizarla.

## Actualización en GitHub Pages
1. En cada celular, crea una copia de seguridad JSON desde Historial.
2. Cierra las demás pestañas y ventanas de Venciditos en cada dispositivo antes de actualizar.
3. Descomprime el ZIP y sube los archivos directamente a la raíz del repositorio con Add file > Upload files > Commit changes. No hace falta borrar los archivos antiguos.
4. Espera a que GitHub Pages publique la versión y abre el enlace habitual con Internet.
5. Recarga la página. Si queda una versión antigua en caché, cierra y vuelve a abrir Venciditos. En el pie debe aparecer «Versión 3.1.0 · Equipo local».
6. No borres los datos de Chrome ni desinstales la aplicación. Conserva el respaldo.

## Cómo usar Equipo
- Agrega los nombres habituales desde la pestaña Equipo, o escríbelos en Responsable del conteo: se guardarán automáticamente cuando se confirme un registro.
- En el selector de responsable aparecen los perfiles activos de este celular.
- Desactivar un responsable evita seleccionarlo desde el equipo, pero conserva sus registros históricos.
- Renombrar un responsable no altera el nombre histórico que quedó guardado en los movimientos anteriores.
- Desde Equipo puedes descargar un Excel individual del mes seleccionado.
- El Excel general incorpora la hoja Por responsable.

## Pruebas recomendadas en Android
1. Actualiza con un respaldo disponible.
2. Abre Equipo y registra dos responsables.
3. En Conteo, selecciona el primero y confirma un producto; cambia al segundo y confirma otro.
4. Revisa que Equipo muestre totales separados y que el Excel general incluya Por responsable.
5. Descarga el Excel individual de cada uno.
6. Crea un respaldo, restaura una copia de prueba en otro navegador/dispositivo y comprueba que la lista de responsables se recupere.
7. Verifica nuevamente modo avión, micrófono, cámara, guardado de borrador y exportación XLSX.

## Límites conocidos
- Los responsables no se comparten automáticamente entre celulares.
- No hay PIN, roles ni control de acceso remoto. La pestaña Equipo es una herramienta de organización local, no un sistema de seguridad.
- Los inventarios de distintos teléfonos siguen siendo independientes; no sumes sus Excel sin revisar que los periodos y los movimientos no se solapen.
- Micrófono y cámara dependen de permisos y compatibilidad del navegador; el reconocimiento de voz puede requerir Internet.
- Las conversiones de paquete/caja solo deben usarse si fueron verificadas físicamente.
