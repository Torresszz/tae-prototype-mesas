// ============================================================
// CATÁLOGOS - PROYECTOS DE LAUDO
// ============================================================

// PROYECTISTAS

export const PROYECTISTAS = [
  { clave: "proyectista-1", etiqueta: "Proyectista 1" },
  { clave: "proyectista-2", etiqueta: "Proyectista 2" },
];

// UBICACIONES

export const UBICACIONES_PROYECTO = [
  { clave: "repisa", etiqueta: "Repisa" },
  { clave: "asistente", etiqueta: "Asistente para revisar", soloFlujo: true },
  {
    clave: "correccion",
    etiqueta: "Devuelto con observaciones",
    soloFlujo: true,
  },
  { clave: "magistrada", etiqueta: "Magistrada para revisar" },
  { clave: "mesa", etiqueta: "Mesa para acordar promoción" },
  { clave: "requerimiento", etiqueta: "Pendiente (requerimiento)" },
  { clave: "actuaria", etiqueta: "Actuaría" },
];

// ORIGEN DEL PROYECTO

export const ORIGENES_PROYECTO = [
  { clave: "agenda", etiqueta: "Agenda" },
  {
    clave: "amparo-indirecto",
    etiqueta: "Amparo indirecto",
  },
];

// SENTIDOS DEL LAUDO

export const SENTIDOS_LAUDO = [
  { clave: "absolutorio", etiqueta: "Absolutorio" },
  { clave: "condenatorio", etiqueta: "Condenatorio" },
  { clave: "caducidad", etiqueta: "Caducidad" },
];

// ESTADOS DE REVISIÓN

export const ESTADOS_REVISION = [
  { clave: "pendiente", etiqueta: "Pendiente" },
  { clave: "en-asistente", etiqueta: "En revisión de la Asistente" },
  { clave: "observado", etiqueta: "Devuelto con observaciones" },
  { clave: "revisado", etiqueta: "Revisado" },
];

// RESOLUCIONES DE ACLARACIONES

export const SENTIDOS_ACLARACION = [
  { clave: "procedente", etiqueta: "Procedente" },
  { clave: "improcedente", etiqueta: "Improcedente" },
];

// PESTAÑAS DEL DETALLE

export const PESTANAS_PROYECTO = [
  { clave: "datos", etiqueta: "Datos y calendario" },
  { clave: "revision", etiqueta: "Revisión" },
  { clave: "emision", etiqueta: "Emisión y actuaría" },
  { clave: "aclaraciones", etiqueta: "Aclaraciones" },
  { clave: "bitacora", etiqueta: "Bitácora" },
];

// ============================================================
// FUNCIONES AUXILIARES
// ============================================================

export function obtenerOpcion(catalogo, clave) {
  return catalogo.find((item) => item.clave === clave) || null;
}

export function etiquetaCatalogo(catalogo, clave) {
  return obtenerOpcion(catalogo, clave)?.etiqueta || clave || "—";
}

export function existeEnCatalogo(catalogo, clave) {
  return catalogo.some((item) => item.clave === clave);
}
