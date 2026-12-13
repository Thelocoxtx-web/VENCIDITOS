# Venciditos 4.0.3 — menú desplegable y letra más grande

Esta actualización conserva el rediseño limpio de Venciditos 4.0 y presenta la navegación en un menú lateral que se abre desde el botón de tres rayitas.

## Navegación

El menú lateral permite abrir:
- Conteo
- Catálogo
- Retiros
- Historial

El menú se abre desde la esquina superior izquierda y se desliza desde el costado. Se puede cerrar con la X, tocando fuera del panel o pulsando Escape. Si existe una cantidad pendiente sin confirmar, la aplicación conserva la protección para evitar abandonar el conteo accidentalmente.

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

## Publicar en GitHub Pages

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
4. Abre la página habitual de Venciditos y recárgala. Si sigue apareciendo la versión anterior, cierra la PWA por completo y vuelve a abrirla para que el service worker nuevo actualice el caché.

La actualización conserva el mismo origen y almacenamiento local del navegador; aun así, crea una copia de seguridad antes de publicar.


## Versión 4.0.3 — Tipografía más legible
Se aumentó moderadamente el tamaño de textos, etiquetas, botones, controles y elementos secundarios, con ajustes específicos para celulares. Se conserva la estructura y la funcionalidad de la versión 4.0.1.


### Corrección de etiqueta de versión
La etiqueta del pie de página y el nombre de la aplicación instalada muestran ahora 4.0.2. Se renovó la clave de caché del service worker y se deshabilitó la caché HTTP al comprobar actualizaciones del worker, para facilitar que el navegador adopte esta versión.


## Versión 4.0.3 — Menú lateral con tres rayitas

Se sustituyó el selector de secciones por un botón de menú tipo hamburguesa. Al pulsarlo, aparece un panel lateral desde la izquierda con accesos a Conteo, Catálogo, Retiros e Historial. El panel se puede cerrar con el botón X, tocando el fondo oscuro o presionando Escape. Se conserva la protección que evita abandonar un conteo pendiente sin confirmarlo.
