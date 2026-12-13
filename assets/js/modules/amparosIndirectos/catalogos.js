// ============================================================
// CATÁLOGOS - AMPAROS INDIRECTOS
// assets/js/modules/amparosIndirectos/catalogos.js
// ============================================================

// ============================================================
// TIPOS DE ASUNTO
// ============================================================

export const TIPOS_ASUNTO = [
  { clave: "amparo-nuevo", etiqueta: "Amparo nuevo" },
  { clave: "cumplimiento", etiqueta: "Cumplimiento" },
];

// ============================================================
// ETAPAS DEL JUICIO LABORAL
// ============================================================

export const ETAPAS_JUICIO = [
  { clave: "radicacion", etiqueta: "Radicación" },
  { clave: "emplazamiento", etiqueta: "Emplazamiento" },
  { clave: "fecha-audiencia", etiqueta: "Fecha de audiencia" },
  { clave: "fecha-lejana", etiqueta: "Fecha lejana" },
  { clave: "calificacion", etiqueta: "Calificación" },
  { clave: "acordar-promocion", etiqueta: "Acordar promoción" },
  { clave: "laudo", etiqueta: "Laudo" },
  { clave: "incidente", etiqueta: "Incidente" },
  { clave: "ejecucion", etiqueta: "Ejecución" },
  { clave: "notificaciones", etiqueta: "Notificaciones" },
];

// ============================================================
// TIPOS DE INFORME
// ============================================================

export const TIPOS_INFORME = [
  { clave: "previo", etiqueta: "Informe previo" },
  { clave: "justificado", etiqueta: "Informe justificado" },
];

// ============================================================
// SENTIDO DEL INFORME
// ============================================================

export const SENTIDOS_INFORME = [
  { clave: "cierto", etiqueta: "Acto cierto" },
  { clave: "no-cierto", etiqueta: "Acto no cierto" },
  {
    clave: "parcialmente-cierto",
    etiqueta: "Acto parcialmente cierto",
  },
];

// ============================================================
// AUTORIDADES FIRMANTES
// ============================================================

export const AUTORIDADES_FIRMANTES = [
  {
    clave: "magistrada",
    etiqueta: "Magistrada",
  },
  {
    clave: "secretario-acuerdos",
    etiqueta: "Secretario de Acuerdos",
  },
  {
    clave: "secretario-mesa",
    etiqueta: "Secretario de Mesa",
  },
  {
    clave: "actuario",
    etiqueta: "Actuario",
  },
];

// ============================================================
// RESOLUCIONES DEL JUZGADO
// ============================================================

export const RESULTADOS_RESOLUCION = [
  { clave: "sobresee", etiqueta: "Sobresee" },
  { clave: "no-ampara", etiqueta: "No ampara" },
  { clave: "ampara-protege", etiqueta: "Ampara y protege" },
];

// ============================================================
// RESULTADOS DEL CUMPLIMIENTO
// ============================================================

export const RESULTADOS_CUMPLIMIENTO = [
  { clave: "cumplido", etiqueta: "Cumplido" },
  {
    clave: "en-vias",
    etiqueta: "En vías de cumplimiento",
  },
];

// ============================================================
// PLAZOS DE INFORMES
// ============================================================

export const PLAZOS_INFORMES = [
  {
    clave: "48h",
    etiqueta: "48 horas",
    tipo: "informe",
    informe: "previo",
    cantidad: 48,
    unidad: "horas",
  },
  {
    clave: "15d",
    etiqueta: "15 días",
    tipo: "informe",
    informe: "justificado",
    cantidad: 15,
    unidad: "dias",
  },
];

// ============================================================
// PLAZOS DE CUMPLIMIENTOS
// ============================================================

export const PLAZOS_CUMPLIMIENTOS = [
  {
    clave: "24h",
    etiqueta: "24 horas",
    tipo: "cumplimiento",
    cantidad: 24,
    unidad: "horas",
  },
  {
    clave: "3d",
    etiqueta: "3 días",
    tipo: "cumplimiento",
    cantidad: 3,
    unidad: "dias",
  },
  {
    clave: "10d",
    etiqueta: "10 días",
    tipo: "cumplimiento",
    cantidad: 10,
    unidad: "dias",
  },
];

export const TIPOS_PLAZO = [
  ...PLAZOS_INFORMES,
  ...PLAZOS_CUMPLIMIENTOS,
];

// ============================================================
// UBICACIONES DEL EXPEDIENTE
// Catálogo operativo propuesto.
// ============================================================

export const UBICACIONES_EXPEDIENTE = [
  "Secretaría",
  "Actuaría",
  "Proyectos",
  "Oficialía",
];

// ============================================================
// SECCIONES DOCUMENTALES
// ============================================================

export const ETAPAS_DOCUMENTALES = [
  { clave: "recepcion", etiqueta: "Recepción" },
  { clave: "informes", etiqueta: "Informes" },
  { clave: "resolucion", etiqueta: "Resolución" },
  { clave: "cumplimientos", etiqueta: "Cumplimientos" },
];

// ============================================================
// SOLICITUDES INTERNAS
// ============================================================

export const TIPOS_SOLICITUD = [
  { clave: "copias", etiqueta: "Solicitud de copias" },
  {
    clave: "informacion",
    etiqueta: "Solicitud de información",
  },
];

// ============================================================
// CONFIGURACIÓN INICIAL
// ============================================================

export const CONFIGURACION_INICIAL = {
  version: 1,

  // Pendiente de confirmar con el Tribunal:
  // "habiles" o "naturales".
  computoDias: null,

  diasInhabiles: [],

  // Configuración operativa de alertas.
  alertaHoras: 6,
  alertaDias: 2,

  maxDocumentoBytes: 2 * 1024 * 1024,

  extensionesPermitidas: [
    "pdf",
    "doc",
    "docx",
  ],
};

// ============================================================
// FUNCIONES AUXILIARES
// ============================================================

export function obtenerOpcion(catalogo, clave) {
  return catalogo.find(
    (item) => item.clave === clave
  ) || null;
}

export function etiquetaCatalogo(catalogo, clave) {
  return obtenerOpcion(
    catalogo,
    clave
  )?.etiqueta || clave || "—";
}

export function existeEnCatalogo(catalogo, clave) {
  return catalogo.some(
    (item) => item.clave === clave
  );
}

export function obtenerTipoPlazo(clave) {
  return obtenerOpcion(
    TIPOS_PLAZO,
    clave
  );
}