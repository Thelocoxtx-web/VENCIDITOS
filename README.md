# VENCIDITOS 4.1.0 — Conteo simplificado

Esta versión reorganiza la pantalla de Conteo para reducir opciones visibles y hacer más directo el registro.

## Flujo principal
1. Buscar y seleccionar un producto.
2. Elegir el tipo de merma: Vencido, Roto o Ambos.
3. Escribir la cantidad.
4. Confirmar el registro.
5. La aplicación vuelve al buscador para ingresar el siguiente producto.

## Qué se simplificó
- La pantalla inicial de Conteo muestra primero el buscador.
- Dictado por voz y escáner están dentro de «Otras formas de buscar».
- El tipo de merma y la cantidad aparecen después de seleccionar un producto.
- Paquetes, cajas, cantidades rápidas, zona y observaciones quedan dentro de «Más opciones».
- Productos recientes, detalle de movimientos y deshacer quedan plegados.
- Se mantienen Catálogo, Retiros, Historial, exportaciones y demás funciones existentes.

## Archivos
Sube los 12 archivos de este paquete a la raíz del repositorio y reemplaza los anteriores:
`index.html`, `styles-400.css`, `styles-310.css`, `app-310.js`, `excel.js`, `sw.js`, `manifest.json`, `catalog.json`, `icon.svg`, `icon-192.png`, `icon-512.png`, `README.md`.

## Antes de publicar
- Descarga una copia de seguridad del inventario desde la aplicación.
- No elimines el almacenamiento del navegador ni los datos del sitio.
- Reemplaza los archivos y confirma con **Commit changes**.
- Espera a que GitHub Pages publique la versión.
- En celular, cierra y vuelve a abrir la página. Si sigue apareciendo la versión anterior, recarga el sitio o borra únicamente la caché del sitio; no borres sus datos.

Los registros locales existentes se conservan porque esta actualización no cambia la base de almacenamiento ni la estructura de los movimientos.
