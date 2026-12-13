# Venciditos 4.0 — rediseño visual

Venciditos 4.0 renueva la interfaz para que el conteo sea más claro, ordenado y cómodo en computadoras, tablets y celulares. Esta actualización es principalmente visual: conserva la lógica de inventario y el almacenamiento local de la versión 3.1.1.

## Qué cambia

- Interfaz más limpia, con fondo claro, tarjetas blancas y verde como color principal.
- Encabezado y navegación más ordenados.
- Resumen de vencidos, rotos, ambos y total con mejor jerarquía visual.
- Formulario de conteo más claro y controles táctiles más cómodos.
- Buscador, sugerencias, escáner y dictado con estilos unificados.
- Catálogo, retiros e historial con tarjetas y tablas más legibles.
- Diseño adaptable a celulares, tablets y pantallas grandes.
- Mejoras de accesibilidad: estados de foco visibles, contraste y respeto por movimiento reducido.

## Funciones que se conservan

- Conteo de vencidos, rotos y ambos.
- Catálogo oficial de 62 productos.
- Búsqueda por código, marca, nombre y gramaje.
- Dictado por voz, comandos de voz/texto y diccionario de alias.
- Escáner de códigos compatible.
- Conteo continuo, movimientos, anulaciones recuperables y papelera.
- Retiros y control de saldo acumulado.
- Cierre y reapertura mensual.
- Historial y Excel general del mes.
- Copias de seguridad y restauración.

## Sin apartado Equipo ni base de datos en la nube

- No incluye pestaña Equipo ni administración de trabajadores.
- El responsable del conteo sigue siendo un campo de texto libre.
- No requiere cuentas, PIN, servidor ni sincronización entre teléfonos.
- Los datos siguen guardándose localmente en el navegador de cada dispositivo (IndexedDB).

## Archivos que debes subir a GitHub Pages

Descomprime el ZIP y sube estos archivos a la raíz del repositorio, reemplazando los que tengan el mismo nombre:

- `index.html`
- `styles-400.css`
- `styles-310.css`
- `app-310.js`
- `excel.js`
- `sw.js`
- `manifest.json`
- `catalog.json`
- `icon.svg`
- `icon-192.png`
- `icon-512.png`
- `README.md`

Después confirma con **Commit changes** y espera a que GitHub Pages publique la actualización.

## Antes de actualizar

1. En cada dispositivo que tenga información, abre **Historial** y crea una copia de seguridad.
2. No borres los datos del navegador ni el almacenamiento del sitio.
3. Sube los archivos del paquete a la raíz del repositorio.
4. Abre la página habitual de Venciditos y recárgala. Si sigue apareciendo el diseño anterior, cierra la PWA por completo y vuelve a abrirla para que el service worker nuevo actualice el caché.

La actualización conserva el mismo origen y la misma base local del navegador; no debería borrar los registros existentes. Aun así, haz una copia de seguridad antes de actualizar.
