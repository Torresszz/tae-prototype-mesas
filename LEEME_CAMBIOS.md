# Cambio del 9 de diciembre de 2026 · Anexar expediente

Copia la carpeta `tae-prototype-mesas/` de este zip **encima** del proyecto, **después** de aplicar `cambios-9dic-v2.zip`. Son 9 archivos: 8 modificados y 1 nuevo. En `cambios.diff` está cada línea que cambió respecto a `cambios-9dic-v2.zip`.

## Oficialía › Registrar nueva demanda

- Al escribir el actor, si ese nombre ya tiene un expediente guardado, aparece un recuadro: **"El actor ya tiene un expediente"**, con el número y el actor de cada coincidencia.
  - El nombre se compara sin importar mayúsculas ni acentos. Si hay varios actores, basta con que uno coincida.
- La casilla **"Anexar expediente"** empieza desmarcada. **Solo si se marca**, el expediente nuevo se anexa. Si hay varias coincidencias, se elige a cuál anexarlo; se propone el más antiguo.
- El expediente nuevo **se crea igual**, con su propio número (por ejemplo EXP-2026-004), y queda con candado **"Anexado a: EXP-2026-001"**.
- No aplica a solicitudes Registral.

## Dónde se ve el candado

- **Oficialía:** en Demandas y en Expedientes (lista y detalle).
- **Mesas › Demanda:** la etiqueta "Anexado a: …". El expediente anexado solo tiene **Ver**; no se atiende ni se envía a firma, porque se trabaja en el expediente principal.
- **Mesas › Expedientes:** la etiqueta en la lista. En la carátula, el anexado muestra "Anexado a: …" y el principal muestra "Expedientes anexados: …".
- ⚠️ El expediente anexado va a la **misma mesa que el expediente principal**, aunque por su número le tocara otra.

## Archivos

- **Modificados:** `assets/js/forms/demandaForm.js`, `assets/js/modules/demandas.js`, `assets/js/modules/expedientes.js`, `assets/js/modules/mesas/mesaUtils.js`, `assets/js/modules/mesas/demanda.js`, `assets/js/modules/mesas/expedienteDetalle.js`, `assets/js/modules/mesas/expedientes.js`, `assets/css/demandas.css`.
- **Nuevo:** `assets/js/modules/anexos.js`.

## Pruebas

13 comprobaciones de este cambio, sin fallos. También se volvieron a pasar las de Oficialía, excusas, Expedientes, Listas y el flujo completo.
