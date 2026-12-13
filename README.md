# Venciditos 2.2 — catálogo oficial precargado

Esta actualización incorpora el catálogo entregado por el almacén en `CODIGOS DE LAYS 1.xlsx`: **62 productos y 62 códigos internos únicos**, distribuidos en 12 marcas/familias.

## Qué se incorpora

- Catálogo oficial precargado en `catalog.json`.
- Búsqueda por código interno, marca, producto, gramaje y descripción original.
- Códigos guardados como texto.
- Diccionario de voz con equivalencias de marcas y comparación de nombres del catálogo.
- Se conservan la descripción original y la notación de empaque del Excel.
- Exportación Excel con código interno, marca, producto, gramaje, vencidos, rotos y total.
- Migración que agrega los 62 productos sin borrar los productos personalizados ni movimientos históricos del dispositivo.

## Importante sobre cajas y paquetes

El Excel original contiene dos columnas: `Codigos` y `Nombre producto:`. El gramaje está incluido en el texto del nombre; también aparecen notaciones como `210GX10X1`, `36GX6X10` y otras. El archivo no explica explícitamente qué representa cada multiplicador. Por seguridad, Venciditos conserva esa notación original, pero **no la convierte automáticamente en unidades por paquete o caja**. Las conversiones quedan en 1 y marcadas como no verificadas. El conteo individual (+1, +5, +10) sí está disponible. Para usar cajas/paquetes, editar el producto, ingresar factores confirmados físicamente y marcar la casilla de verificación.

## Cómo se actualiza sin perder datos

1. En cada celular, abre Venciditos 2.1 y descarga una copia de seguridad JSON desde `Resumen y Excel`. Guarda el archivo fuera de la app.
2. Descomprime este ZIP.
3. En el repositorio GitHub `VENCIDITOS`, entra en **Add file → Upload files**.
4. Sube los archivos de este ZIP directamente a la raíz del repositorio y confirma con **Commit changes**. Los archivos antiguos que ya no se usan pueden quedar en el repositorio, pero asegúrate de reemplazar `index.html` y `sw.js` y subir los nuevos `app-22.js`, `styles-22.css` y `catalog.json`.
5. Espera que GitHub Pages termine el despliegue. Abre la app con Internet y recárgala. El pie debe mostrar `Versión 2.2 · Catálogo oficial`.
6. No desinstales la app ni borres los datos del sitio. La primera apertura carga el catálogo y lo fusiona con los productos que ya existan en ese teléfono.
7. Comprueba que el apartado Productos muestre 62 productos oficiales y que los registros de prueba anteriores sigan en el historial.

## Cómo se integra el catálogo

- Los códigos se limpian de espacios externos invisibles, se guardan como texto y se validan sin duplicados.
- El gramaje se extrae del primer número seguido de G o GR en la descripción original.
- Se normalizan las marcas para una visualización consistente (por ejemplo, LAYS → Lay's; CHIZITO/CHIZITOS → Chizitos).
- Los nombres de variedad se separan del nombre de marca cuando están presentes. Si el Excel no especifica una variedad, se utiliza el nombre de la marca y se evita duplicarlo en pantalla.
- La descripción original permanece guardada para auditoría y búsqueda.
- Los productos existentes que coincidan con una ficha oficial se actualizan con su código sin cambiar el ID, por lo que sus movimientos anteriores conservan la relación histórica.
- Productos personalizados adicionales se mantienen.
- Si un código oficial entra en conflicto con otro producto ya registrado, no se sobrescribe; el conflicto se registra en consola para revisión.

## Diccionario y voz

El dictado sigue dependiendo de la función SpeechRecognition del navegador y puede necesitar Internet. Venciditos normaliza errores comunes de marcas, compara el nombre dictado con el catálogo y prepara el registro para que la persona lo revise. No registra automáticamente por voz. Si hay ambigüedad, solicita más detalle o el código.

Puedes añadir equivalencias desde `Productos → Diccionario de voz`, por ejemplo, cómo interpreta el micrófono una palabra y a qué marca o producto debe corregirse. Las equivalencias se guardan localmente en cada celular.

## Visibilidad del catálogo

El repositorio GitHub `VENCIDITOS` se configuró como público para publicar GitHub Pages sin mensualidad. Por tanto, si subes `catalog.json`, los 62 códigos internos y descripciones de producto también quedarán visibles públicamente. Si esos códigos son información confidencial del almacén, no publiques ese archivo: puedes usar el Excel de catálogo convertido e importarlo manualmente en cada celular para mantenerlo local.

## Datos y privacidad

Cada celular mantiene su propia base local. GitHub Pages solo publica los archivos de la aplicación y el catálogo estático; no recibe inventarios. No hay sincronización entre teléfonos en esta versión. Mantén copias JSON periódicas.
