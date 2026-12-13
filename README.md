# Venciditos 3.1.1 — versión simplificada sin Equipo

Esta actualización parte de Venciditos 3.1.0 y conserva el inventario local y sus funciones principales, pero elimina el apartado **Equipo** y la administración de responsables.

## Qué incluye

- Conteo de vencidos, rotos y ambos.
- Catálogo oficial de 62 productos.
- Búsqueda desplegable por código, marca, nombre y gramaje.
- Dictado por voz, comandos de voz/texto y diccionario de alias.
- Escáner de códigos compatible.
- Conteo continuo, movimientos, anulaciones recuperables y papelera.
- Retiros y control de saldo acumulado.
- Cierre y reapertura mensual.
- Historial y Excel general del mes.
- Copias de seguridad y restauración.

## Qué se quitó

- Pestaña Equipo.
- Registro, renombrado, activación y desactivación de trabajadores.
- Sugerencias de responsables registrados.
- Estadísticas y Excel individuales por trabajador.
- Hoja separada «Por responsable» en el Excel general.

El campo **Responsable del conteo** queda como texto libre: puedes escribir el nombre que corresponda sin crear usuarios ni claves. El nombre se conserva en los movimientos y en el Excel general.

## Almacenamiento

Venciditos sigue guardando la información localmente en el navegador de cada dispositivo (IndexedDB). No requiere cuentas, PIN, servidor ni sincronización entre teléfonos. Cada celular mantiene su propio inventario.

La estructura local heredada de responsables se conserva internamente para compatibilidad con datos y respaldos antiguos, pero ya no aparece ni se utiliza como módulo de administración. Los respaldos nuevos ya no exportan esa lista.

## Actualizar GitHub Pages

1. En cada celular que tenga información, abre **Historial** y descarga una copia de seguridad antes de actualizar.
2. Descomprime el ZIP.
3. En el repositorio de GitHub, sube a la raíz los archivos de este paquete y confirma los cambios:
   - `index.html`
   - `app-310.js`
   - `styles-310.css`
   - `sw.js`
   - `manifest.json`
   - `README.md`
4. Conserva también los archivos auxiliares que ya usa la aplicación:
   - `catalog.json`
   - `excel.js`
   - `icon.svg`
   - `icon-192.png`
   - `icon-512.png`
5. Espera a que GitHub Pages publique y vuelve a abrir la dirección habitual de Venciditos.
6. Si el celular sigue mostrando la versión anterior, cierra Venciditos por completo y vuelve a abrirlo. El caché de la PWA se renovará con esta versión.

No es necesario borrar los datos del navegador ni reinstalar la aplicación. No borres la base de datos local del navegador: ahí se conservan los conteos, productos, retiros e historiales existentes.

## Nota sobre los datos anteriores

Los registros históricos mantienen el nombre de responsable que ya tenían. La nueva versión no crea ni administra perfiles de trabajadores y no elimina movimientos existentes.
