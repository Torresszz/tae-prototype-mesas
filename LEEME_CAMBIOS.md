# Cambios 17 dic — Actuaría

Se aplican encima del proyecto actualizado del 17 de diciembre (con el módulo de Proyectos).
Copia la carpeta `tae-prototype-mesas` sobre tu proyecto y acepta reemplazar.

## Archivos modificados

| Archivo | Cambio |
|---|---|
| `assets/js/modules/actuaria.js` | Todo lo de la lista de abajo. |
| `assets/css/actuaria.css` | Estilos de alertas, directorio, devolución múltiple y tablas. |

No hay archivos nuevos ni cambios en otros módulos. `cambios.diff` contiene las diferencias exactas.

## Qué cambió

1. **Actuario por mesa.** Las opciones de asignación son:
   - Actuario de Mesa 1
   - Actuario de Mesa 2
   - Actuario de Amparos Directos
   - Actuario de Amparos Indirectos

   Lo que envía Mesa 3 se sugiere a Mesa 1 si el número es impar y a Mesa 2 si es par. Los registros que ya estaban asignados a "pares", "nones" o "amparos" se muestran como Mesa 2, Mesa 1 y Amparos Directos.
2. **Número de lista en lugar de folio.** Cada listado recibido y cada devolución llevan un número de lista consecutivo de Actuaría por año:
   - lista de recepción 1/2026, 2/2026…
   - lista de devolución 1/2026, 2/2026…

   Las constancias anteriores conservan su folio.
3. **Ubicación del expediente.** Al recibir un listado se captura el anaquel de cada expediente; es obligatorio para los que se marcan como verificados. La ubicación y el extracto del acuerdo se ven en las tablas. La ubicación se puede cambiar desde "Ver".
4. **Control interno.** Muestra un renglón por expediente de cada lista, con estas columnas: número de lista, tipo, fecha, área, expediente, actor, demandado, ubicación, fojas, observaciones y usuario.
5. **Directorio de abogados.**
   - Nueva pestaña con el abogado del actor y el del demandado de cada expediente: nombre, domicilio para oír notificaciones y teléfono.
   - Los autos de radicación que llegan a Actuaría muestran la etiqueta "Registrar abogados" hasta que se capturan.
   - Al registrar una diligencia se muestran los abogados del expediente.
6. **Pestaña Registral.**
   - Lista los expedientes registrales (Órgano Registral de Oficialía).
   - En cada uno se puede agregar una diligencia registral de cotejo o de inspección, con fecha, hora, lugar, persona que atiende, documentos cotejados u objeto de la inspección, y resultado.
7. **Devolución de varios expedientes a la vez.**
   - En "Notificaciones y diligencias" se seleccionan los expedientes y se usa "Devolver seleccionados".
   - Se elige el área y, por cada expediente, se capturan las fojas y las observaciones (para qué se devuelve).
   - La lista de devolución queda en el control interno; no se imprime.
   - En "Devueltos" se agregaron las columnas demandado, fojas y observaciones.
8. **Alertas.**
   - El botón "Catálogo de alertas" permite a Actuaría agregar o quitar alertas; el catálogo inicia vacío.
   - Desde "Ver" se asignan alertas al expediente. Quedan como estatus, en rojo, en todas las tablas hasta que se marcan como atendidas, y conservan su historial.
9. **Proyectos como procedencia.** Los laudos y los acuerdos de aclaración que Proyectos remite a Actuaría aparecen en "Por recibir".

## Datos nuevos (localStorage)

- `actuariaDirectorio`: abogados por número de expediente.
- `actuariaAlertas`: alertas por número de expediente.
- `actuariaCatalogoAlertas`: catálogo de alertas.
- `actuariaRegistrales`: diligencias registrales por expediente registral.
