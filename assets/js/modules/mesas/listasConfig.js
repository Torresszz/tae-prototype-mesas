// ============================================================
// CONFIGURACIÓN DE LAS LISTAS DE ACUERDOS (la edita el Administrador)
// assets/js/modules/mesas/listasConfig.js
//
// Por cada mesa (1, 2 y 3) el Administrador decide:
//   - qué DATOS se publican en el PDF (columnas y terceros);
//   - qué TIPOS de asunto entran a la lista.
// Por omisión todo está marcado (la lista sale como antes).
//
// localStorage "mesasListasConfig" = { "1": { campos: {...}, tipos: {...} }, ... }
//
// ⚠️ Un tipo desmarcado no se publica y tampoco se marca como listado:
// si después se vuelve a marcar, lo pendiente aparece en la siguiente lista.
// Cada lista guarda la configuración con la que se generó, para que el
// PDF ya publicado no cambie después.
// ============================================================

import { getData, saveData } from "../../storage.js";

const KEY_CONFIG = "mesasListasConfig";

export const MESAS_CON_LISTA = [1, 2, 3];

// Columnas del PDF (en orden) y datos adicionales.
export const CAMPOS_LISTA = [
  { clave: "expediente", etiqueta: "No. de expediente", columna: true },
  { clave: "actor", etiqueta: "Actor", columna: true },
  { clave: "demandado", etiqueta: "Demandado", columna: true },
  {
    clave: "terceros",
    etiqueta: "Terceros",
    ayuda: "Se publican dentro de la columna Demandado. Los marcados en Mesas con \"Se niega a llamamiento\" nunca salen.",
  },
  { clave: "acuerdo", etiqueta: "Acuerdo (extracto)", columna: true },
];

// Tipos de asunto (coinciden con "fuente" en listas.js).
export const TIPOS_LISTA = [
  { clave: "demanda", etiqueta: "Demandas (radicación)" },
  { clave: "seguimiento", etiqueta: "Acuerdos del expediente y audiencias" },
  { clave: "promocion", etiqueta: "Promociones" },
  { clave: "calificacion", etiqueta: "Calificaciones" },
  { clave: "exhorto", etiqueta: "Exhortos" },
];

function todoMarcado() {
  return {
    campos: Object.fromEntries(CAMPOS_LISTA.map((c) => [c.clave, true])),
    tipos: Object.fromEntries(TIPOS_LISTA.map((t) => [t.clave, true])),
  };
}

function leerTodo() {
  const datos = getData(KEY_CONFIG, {});

  return datos && typeof datos === "object" && !Array.isArray(datos) ? datos : {};
}

// Configuración efectiva de una mesa (lo no guardado = marcado).
export function configListas(mesa) {
  const base = todoMarcado();
  const guardada = leerTodo()[String(mesa)] || {};

  return {
    campos: { ...base.campos, ...(guardada.campos || {}) },
    tipos: { ...base.tipos, ...(guardada.tipos || {}) },
  };
}

export function guardarConfigListas(mesa, config) {
  const todo = leerTodo();

  todo[String(mesa)] = {
    campos: { ...config.campos },
    tipos: { ...config.tipos },
  };

  saveData(KEY_CONFIG, todo);
}

export function restablecerConfigListas(mesa) {
  const todo = leerTodo();

  delete todo[String(mesa)];
  saveData(KEY_CONFIG, todo);
}

// Columnas del PDF, en orden, según los campos marcados.
export function columnasDeConfig(config) {
  return CAMPOS_LISTA.filter((c) => c.columna && config.campos[c.clave] !== false).map(
    (c) => c.clave,
  );
}
