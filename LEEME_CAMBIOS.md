# Cambios del 4 de diciembre de 2026

Copia la carpeta `tae-prototype-mesas/` de este zip **encima** del proyecto. Trae 20 archivos: 16 modificados y 4 nuevos. Antes hay que haber aplicado `cambios-3dic.zip`, porque este zip parte de esa versión. En `cambios.diff` está cada línea que cambió.

## Oficialía · Registrar nueva demanda
- **Órgano** (en la sección 1, Identificación): TAE, OJC u OCL. TAE viene seleccionado. Se guarda en la demanda y en el expediente.
  - ⚠️ Un expediente con Órgano **OJC** va a la **Mesa 3**, igual que los números OJC-xxx (`mesaUtils.js`). TAE y OCL siguen la regla de impares y pares. Si OCL debe ir a otra mesa, hay que definirlo.
- **Varios nombres en persona física** (actor y demandado): al escribir un nombre aparece **"+ Agregar otro actor"** o **"+ Agregar otro demandado"**. Cada clic agrega un recuadro, y cada recuadro extra tiene su botón para quitarlo.
  - Se guardan por separado (`actores` / `demandados`) y también juntos con coma en `actor` / `demandado`, para que el resto del sistema siga funcionando igual.
- **Antigüedad** en Acto demandado: se agregó al catálogo base y también a los catálogos ya guardados en el navegador, antes de "Otros". Se agrega una sola vez: si el Administrador la borra, no vuelve a aparecer.

## Mesas
- **Atender / Calificar**: "Rechazar" ahora dice **"Incompetencia"**. Internamente se sigue guardando como `rechazar`, así que los registros anteriores no se afectan.
- **Terceros**: en Demanda, cada expediente con terceros tiene el botón **"Terceros (N)"**. Ahí se marca **"Se niega a llamamiento"**, y la fila indica cuántos se niegan.
  - Un tercero con esa etiqueta **no sale en las listas**.
  - La etiqueta se guarda en `mesasDemandas[expediente].tercerosNegados`.
- **Por recibir** ahora muestra los terceros que capturó Oficialía. Antes decía "—".
- **Listas**: los terceros se publican dentro de la columna DEMANDADO como "TERCERO(S): …".

## Administrador · Listas (nuevo)
- Nuevo apartado **Listas** en el menú y en el Panel. Tiene una pestaña por mesa (Mesa 1, 2 y 3) y casillas que empiezan **todas marcadas**:
  - **Datos que se publican:** No. de expediente, Actor, Demandado, Terceros y Acuerdo.
  - **Asuntos que entran a la lista:** Demandas, Acuerdos del expediente y audiencias, Promociones, Calificaciones y Exhortos.
- Se guarda al marcar o desmarcar. "Marcar todo" restablece la mesa. No se puede dejar sin columnas ni sin asuntos.
- Aplica a las listas que se generen **después** del cambio. Cada lista guarda sus columnas, así que una lista ya publicada no cambia.
- ⚠️ Un asunto desmarcado no se publica, pero tampoco se da por listado: si se vuelve a marcar, sale en la siguiente lista.

## Archivos nuevos
`assets/js/modules/mesas/listasConfig.js`, `assets/js/modules/mesas/terceros.js`, `assets/js/modules/adminListas.js`, `pages/admin-listas.html`.

## Pruebas
- Esta ronda: 25 comprobaciones sin fallos.
- Demanda de punta a punta (52), promoción + calificación (28), agendas (10) y vista previa (18): sin fallos.
- Las demás pruebas anteriores siguen igual. Lo único que falla en ellas son textos que esperaban la regla vieja de mesas y el menú del Administrador, que ahora tiene "Listas".
