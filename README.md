# Venciditos 2.3 — búsqueda desplegable del catálogo oficial

Esta actualización conserva el catálogo oficial de 62 productos y agrega un buscador tipo autocompletar para el conteo.

## Novedad principal: lista desplegable

- Al escribir una marca (por ejemplo, `Lays`), aparece una lista desplegable con todos los productos que coinciden con esa marca.
- Al escribir parte del nombre, gramaje o código interno, la lista se filtra en tiempo real.
- Cada opción muestra nombre del producto, marca, gramaje y código interno.
- Los resultados se ordenan priorizando el código exacto y luego la marca coincidente.
- El usuario debe tocar una opción para seleccionarla; no se selecciona automáticamente un resultado único.
- Se puede navegar por la lista con las flechas del teclado y confirmar con Enter; Escape cierra la lista.
- Al iniciar una búsqueda nueva, se limpia la selección anterior para evitar contar accidentalmente el producto equivocado.

## Catálogo y datos

- Se conserva el catálogo oficial de 62 productos y sus códigos.
- La selección del desplegable actualiza el contador existente.
- Se mantienen los registros, historial y base IndexedDB local. No se modifica el nombre ni la versión de la base de datos.
- Cada celular mantiene su inventario independiente; no hay sincronización entre teléfonos.

## Actualización

1. En cada celular, descarga una copia de seguridad desde `Resumen y Excel`.
2. Descomprime el ZIP.
3. En GitHub, abre el repositorio `VENCIDITOS` y usa **Add file → Upload files**.
4. Sube los 11 archivos de este ZIP directamente a la raíz y confirma con **Commit changes**.
5. Espera que GitHub Pages termine el despliegue.
6. Abre Venciditos con Internet y recarga. El pie debe indicar `Versión 2.3 · Búsqueda desplegable`.
7. No desinstales la aplicación ni borres los datos del sitio.

## Prueba sugerida

En `Contar`, escribe `Lays`. Debe aparecer una lista con las 16 fichas Lay's disponibles en el catálogo, cada una con su variedad, gramaje y código. Toca una para cargarla en el contador. Después prueba una búsqueda por código interno.

## Archivos

- `index.html`
- `styles-23.css`
- `app-23.js`
- `excel.js`
- `catalog.json`
- `sw.js`
- `manifest.json`
- `icon.svg`, `icon-192.png`, `icon-512.png`
- `README.md`


## Actualización 2.3.2
Corrige la función de limpieza del comando de voz que faltaba y detenía el evento input. Lista en el flujo normal bajo el campo, desde la primera letra, con número de coincidencias y selección por toque. Conserva la misma base IndexedDB y el catálogo oficial. Subir los 11 archivos a la raíz del repositorio. No eliminar los datos del sitio.
