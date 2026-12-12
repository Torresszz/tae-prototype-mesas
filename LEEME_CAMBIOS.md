# Cambios 11 dic — Módulo de Actuaría

Se aplican encima de los paquetes del 9 de diciembre (`cambios-9dic-v2` y `cambios-9dic-anexo`).
Copia la carpeta `tae-prototype-mesas` sobre tu proyecto y acepta reemplazar.

## Archivos nuevos

| Archivo | Qué es |
|---|---|
| `pages/actuaria.html` | Página del módulo |
| `assets/js/modules/actuaria.js` | Lógica completa del flujo de Actuaría |
| `assets/css/actuaria.css` | Estilos propios (reutiliza los de Mesas) |

## Archivos modificados

| Archivo | Cambio |
|---|---|
| `assets/js/auth.js` | Usuario `actuaria@example` / `123` (rol `actuaria`); solo puede entrar a Actuaría; Oficialía no la ve. El usuario se agrega una sola vez a la lista de usuarios que ya tengas guardada. |
| `assets/js/app.js` | Actuaría como rol con un solo módulo (oculta el resto del menú). |
| `assets/js/router.js` | Ruta `actuaria`. |
| `components/sidebar.html` | Opción "Actuaría" en el menú. |
| `assets/js/modules/admin.js` | Rol "Actuaría" en Administrador › Usuarios. |
| `index.html` | Enlace a `actuaria.css`. |

`cambios.diff` contiene las diferencias exactas.

## Cómo funciona (los 5 pasos del flujo)

1. **Por recibir.** Aparecen solos, agrupados en listados por área de procedencia:
   - **Secretaría de Acuerdos:** todo lo que una mesa pasó a Actuaría (expedientes, autos de radicación, promociones, calificaciones y exhortos).
   - **Amparos Directos:** los amparos enviados a Actuaría.
   - Se marcan los expedientes verificados y con "Recibir listado" queda la **constancia de recepción** (`ACT-R-0001/2026`).
2. **Control interno.** Pestaña con todas las constancias de recepción y de entrega, con folio, fecha, área, expedientes y usuario.
3. **Por distribuir.** Se asigna a actuarios de **pares, nones o amparos**. Se sugiere el grupo por el número del expediente o por venir de Amparos. El nombre del actuario es opcional.
4. **Notificaciones y diligencias.** Tipos: personal, emplazamiento, por lista, por estrados u otra.
   - Para personal y emplazamiento se capturan:
     - domicilio;
     - si coincide con el de autos;
     - elementos que lo acreditan.
   - Resultados posibles:
     - cédula y copia entregadas (con quién recibe);
     - ausencia con instructivo fijado;
     - negativa;
     - inmueble cerrado;
     - publicada.
   - Las circunstancias quedan asentadas.
5. **Devolución.** A Archivo, Mesa de Acuerdos, Proyectos o Amparos, con **constancia de entrega** (`ACT-E-0001/2026`).
   - Si el asunto viene de una mesa, "Archivo" lo pasa a Archivo y "Mesa de Acuerdos" lo regresa a la mesa. Es lo mismo que hacen los botones de la mesa.

Cada expediente guarda su historial y se puede consultar con "Ver".

## Datos que guarda (localStorage)

- `actuariaExpedientes`: expedientes recibidos, asignación, diligencias, devolución e historial.
- `actuariaConstancias`: constancias de recepción y de entrega.

No se modifican los datos de Mesas ni de Amparos, salvo el cambio de estado al devolver a Archivo o a Mesa de Acuerdos.
