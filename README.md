# Venciditos 4.0.5 — Inicio limpio

Esta versión abre directamente en **Inicio / Inventario mensual**. Al entrar no se muestra el formulario «Nuevo conteo».

## Navegación
El menú de tres rayitas permite entrar a:
- Inicio
- Conteo
- Catálogo
- Retiros
- Historial
- Mes y responsable

La configuración «Mes y responsable» ya no ocupa espacio en la pantalla inicial; se abre desde el menú.

## Actualización
Reemplaza en GitHub Pages los archivos del sitio con los incluidos en este paquete. Sube todos los archivos juntos para que `index.html`, `app-310.js`, los estilos y `sw.js` queden sincronizados. La caché del service worker fue renovada para forzar la adopción de la nueva versión en los dispositivos.


## Cambio 4.0.5
- Se retiró «Mes y responsable» del menú lateral.
- Se agregó un botón junto al título «Inventario mensual» para abrir esa configuración.
- Se actualizó la caché del service worker para que los celulares reciban la versión nueva.
