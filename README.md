# VENCIDITOS 4.1.1 — Conteo simplificado y limpieza del historial mensual

Esta versión conserva el conteo simplificado de la 4.1.0 e incorpora una herramienta para borrar todos los conteos y retiros del mes seleccionado.

## Nueva función: borrar historial del mes
- Está en **Historial → Borrar historial del mes**.
- Muestra cuántos conteos y retiros existen en el periodo seleccionado.
- Elimina los registros del mes seleccionado, incluidos los anulados.
- Conserva el catálogo, los demás meses y una nota de auditoría con el responsable, el motivo y la fecha de la limpieza.
- No permite borrar un mes cerrado: primero hay que reabrirlo desde Historial.
- Valida los saldos de meses posteriores para impedir que se eliminen conteos que aún respaldan retiros posteriores.
- Solicita un motivo y escribir `BORRAR AAAA-MM` para confirmar.
- Descarga una copia de seguridad antes de usar esta función.

## Flujo de conteo
1. Buscar y seleccionar un producto.
2. Elegir el tipo de merma: Vencido, Roto o Ambos.
3. Escribir la cantidad.
4. Confirmar el registro.
5. La aplicación vuelve al buscador para ingresar el siguiente producto.

## Qué se conserva
- Catálogo oficial de 62 productos.
- Conteo simplificado, búsqueda, escáner y dictado por voz.
- Retiros, Historial, papelera, exportación Excel y respaldo.
- Almacenamiento local existente; esta actualización no cambia el esquema de IndexedDB.

## Archivos
Sube los 12 archivos de este paquete a la raíz del repositorio y reemplaza los anteriores:
`index.html`, `styles-400.css`, `styles-310.css`, `app-310.js`, `excel.js`, `sw.js`, `manifest.json`, `catalog.json`, `icon.svg`, `icon-192.png`, `icon-512.png`, `README.md`.

## Antes de publicar
- No borres el almacenamiento del navegador ni los datos del sitio.
- Reemplaza los archivos y confirma con **Commit changes**.
- Espera a que GitHub Pages publique la versión.
- En celular, cierra y vuelve a abrir la página. Si sigue apareciendo la versión anterior, recarga el sitio; no borres los datos del sitio.

**Importante:** VENCIDITOS guarda la información localmente en cada dispositivo. La copia de seguridad es la forma de recuperar los datos si se borra el historial por error.
