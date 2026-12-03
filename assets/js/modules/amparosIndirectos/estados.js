// ============================================================
// ESTADOS Y REGLAS - AMPAROS INDIRECTOS
// assets/js/modules/amparosIndirectos/estados.js
// ============================================================

// ============================================================
// ESTADOS DEL AMPARO
// ============================================================

export const ESTADOS_AMPARO = [
  { clave: "por-recibir", etiqueta: "Por recibir" },
  {
    clave: "localizando-expediente",
    etiqueta: "Localizando expediente",
  },
  {
    clave: "informe-previo-pendiente",
    etiqueta: "Informe previo pendiente",
  },
  {
    clave: "informe-justificado-pendiente",
    etiqueta: "Informe justificado pendiente",
  },
  {
    clave: "informe-rendido",
    etiqueta: "Informes rendidos",
  },
  { clave: "sobreseido", etiqueta: "Sobreseído" },
  { clave: "negado", etiqueta: "Negado" },
  { clave: "amparado", etiqueta: "Amparado" },
  {
    clave: "en-cumplimiento",
    etiqueta: "En cumplimiento",
  },
  {
    clave: "en-vias-cumplimiento",
    etiqueta: "En vías de cumplimiento",
  },
  { clave: "cumplido", etiqueta: "Cumplido" },
  { clave: "archivado", etiqueta: "Archivado" },
];

export const ESTADO_INICIAL_AMPARO =
  "por-recibir";

// ============================================================
// ESTADOS DE LOS INFORMES
// ============================================================

export const ESTADOS_INFORME = [
  { clave: "borrador", etiqueta: "Borrador" },
  { clave: "en-firma", etiqueta: "En firma" },
  { clave: "firmado", etiqueta: "Firmado" },
  { clave: "presentado", etiqueta: "Presentado" },
];

export const ESTADO_INICIAL_INFORME =
  "borrador";

// ============================================================
// ESTADOS DE LOS CUMPLIMIENTOS
// ============================================================

export const ESTADOS_CUMPLIMIENTO = [
  { clave: "pendiente", etiqueta: "Pendiente" },
  {
    clave: "en-preparacion",
    etiqueta: "En preparación",
  },
  { clave: "en-firma", etiqueta: "En firma" },
  { clave: "firmado", etiqueta: "Firmado" },
  { clave: "presentado", etiqueta: "Presentado" },
  {
    clave: "en-vias",
    etiqueta: "En vías de cumplimiento",
  },
  { clave: "cumplido", etiqueta: "Cumplido" },
];

export const ESTADO_INICIAL_CUMPLIMIENTO =
  "pendiente";

// ============================================================
// ESTADOS DE LOS PLAZOS
// ============================================================

export const ESTADOS_PLAZO = [
  {
    clave: "por-confirmar",
    etiqueta: "Vencimiento por confirmar",
  },
  { clave: "pendiente", etiqueta: "Pendiente" },
  { clave: "por-vencer", etiqueta: "Por vencer" },
  { clave: "vencido", etiqueta: "Vencido" },
  { clave: "cumplido", etiqueta: "Cumplido" },
  {
    clave: "sin-efecto",
    etiqueta: "Sin efecto",
  },
];

// ============================================================
// ESTADOS DE SOLICITUDES INTERNAS
// ============================================================

export const ESTADOS_SOLICITUD = [
  { clave: "pendiente", etiqueta: "Pendiente" },
  { clave: "enviada", etiqueta: "Enviada" },
  { clave: "atendida", etiqueta: "Atendida" },
  { clave: "cancelada", etiqueta: "Cancelada" },
];

// ============================================================
// ETIQUETAS
// ============================================================

function etiqueta(catalogo, clave) {
  return (
    catalogo.find(
      item => item.clave === clave
    )?.etiqueta ||
    clave ||
    "—"
  );
}

export function etiquetaEstadoAmparo(clave) {
  return etiqueta(ESTADOS_AMPARO, clave);
}

export function etiquetaEstadoInforme(clave) {
  return etiqueta(ESTADOS_INFORME, clave);
}

export function etiquetaEstadoCumplimiento(clave) {
  return etiqueta(ESTADOS_CUMPLIMIENTO, clave);
}

export function etiquetaEstadoPlazo(clave) {
  return etiqueta(ESTADOS_PLAZO, clave);
}

export function etiquetaEstadoSolicitud(clave) {
  return etiqueta(ESTADOS_SOLICITUD, clave);
}

// ============================================================
// TRANSICIONES DE INFORMES
// ============================================================

const TRANSICIONES_INFORME = {
  borrador: ["en-firma"],

  "en-firma": ["firmado", "borrador"],

  firmado: ["presentado"],

  presentado: [],
};

export function validarTransicionInforme(
  actual,
  siguiente
) {
  const permitidas =
    TRANSICIONES_INFORME[actual] || [];

  if (!permitidas.includes(siguiente)) {
    return {
      ok: false,
      error:
        `No se puede cambiar el informe de ` +
        `${etiquetaEstadoInforme(actual)} a ` +
        `${etiquetaEstadoInforme(siguiente)}.`,
    };
  }

  return { ok: true };
}

// ============================================================
// TRANSICIONES DE CUMPLIMIENTOS
// ============================================================

const TRANSICIONES_CUMPLIMIENTO = {
  pendiente: ["en-preparacion"],

  "en-preparacion": ["en-firma"],

  "en-firma": [
    "firmado",
    "en-preparacion",
  ],

  firmado: ["presentado"],

  presentado: ["en-vias", "cumplido"],

  // Si queda en vías, se espera un nuevo
  // requerimiento en lugar de reutilizar el anterior.

  "en-vias": [],

  cumplido: [],
};

export function validarTransicionCumplimiento(
  actual,
  siguiente,
  { requiereFirma = true } = {}
) {
  const permitidas = [
    ...(TRANSICIONES_CUMPLIMIENTO[actual] || []),
  ];

  // Configurable según las indicaciones del Tribunal.
  // Por defecto se requiere firma.

  if (
    actual === "en-preparacion" &&
    requiereFirma === false
  ) {
    permitidas.push("presentado");
  }

  if (!permitidas.includes(siguiente)) {
    return {
      ok: false,
      error:
        `No se puede cambiar el cumplimiento de ` +
        `${etiquetaEstadoCumplimiento(actual)} a ` +
        `${etiquetaEstadoCumplimiento(siguiente)}.`,
    };
  }

  return { ok: true };
}

// ============================================================
// OBTENER REGISTRO MÁS RECIENTE
// ============================================================

function obtenerUltimo(registros = [], campo = "fecha") {
  return (
    [...registros]
      .sort((a, b) => {
        const fechaA = String(
          a[campo] || a.creadoEn || ""
        );

        const fechaB = String(
          b[campo] || b.creadoEn || ""
        );

        return (
          fechaB.localeCompare(fechaA) ||
          String(b.creadoEn || "").localeCompare(
            String(a.creadoEn || "")
          )
        );
      })[0] || null
  );
}

export function obtenerResolucionActual(
  resoluciones = []
) {
  return obtenerUltimo(
    resoluciones,
    "fecha"
  );
}

export function obtenerUltimoCumplimiento(
  cumplimientos = []
) {
  return obtenerUltimo(
    cumplimientos,
    "fechaRequerimiento"
  );
}

// ============================================================
// VALIDAR SI EL EXPEDIENTE ESTÁ LOCALIZADO
// ============================================================

export function expedienteLocalizado(
  localizaciones = [],
  cumplimientoId = null
) {
  const registros = localizaciones.filter(
    item =>
      cumplimientoId === null
        ? !item.cumplimientoId
        : String(item.cumplimientoId) ===
          String(cumplimientoId)
  );

  const ultima = obtenerUltimo(
    registros,
    "fecha"
  );

  return ultima?.localizado === true;
}

// ============================================================
// INFORMES PRESENTADOS
// ============================================================

export function informePresentado(
  informes = [],
  tipo
) {
  return informes.some(
    informe =>
      informe.tipo === tipo &&
      informe.estado === "presentado"
  );
}

export function obtenerInformesPendientes(
  informes = []
) {
  const pendientes = [];

  if (!informePresentado(informes, "previo")) {
    pendientes.push("previo");
  }

  if (!informePresentado(informes, "justificado")) {
    pendientes.push("justificado");
  }

  return pendientes;
}

// ============================================================
// CUMPLIMIENTOS ACTIVOS
// ============================================================

export function cumplimientoActivo(cumplimiento) {
  return ![
    "cumplido",
    "en-vias",
  ].includes(cumplimiento.estado);
}

export function obtenerCumplimientosActivos(
  cumplimientos = []
) {
  return cumplimientos.filter(
    cumplimientoActivo
  );
}

// ============================================================
// DETERMINAR ESTADO GENERAL DEL AMPARO
// ============================================================

export function determinarEstadoAmparo(detalle) {
  if (!detalle?.amparo) {
    return ESTADO_INICIAL_AMPARO;
  }

  const {
    amparo,
    recepciones = [],
    localizaciones = [],
    informes = [],
    resoluciones = [],
    cumplimientos = [],
  } = detalle;

  // Un amparo archivado conserva su estado.

  if (amparo.archivadoEn) {
    return "archivado";
  }

  // Todavía no ha sido recibido en la Mesa.

  if (!recepciones.length) {
    return "por-recibir";
  }

  const resolucion =
    obtenerResolucionActual(resoluciones);

  // ========================================================
  // RESULTADOS DEL JUZGADO
  // ========================================================

  if (resolucion?.resultado === "sobresee") {
    return "sobreseido";
  }

  if (resolucion?.resultado === "no-ampara") {
    return "negado";
  }

  // ========================================================
  // CAMINO DE CUMPLIMIENTOS
  // ========================================================

  if (resolucion?.resultado === "ampara-protege") {

    if (!cumplimientos.length) {
      return "amparado";
    }

    const activos =
      obtenerCumplimientosActivos(
        cumplimientos
      );

    if (activos.length) {
      return "en-cumplimiento";
    }

    const ultimo =
      obtenerUltimoCumplimiento(
        cumplimientos
      );

    if (ultimo?.estado === "cumplido") {
      return "cumplido";
    }

    if (ultimo?.estado === "en-vias") {
      return "en-vias-cumplimiento";
    }

    return "en-cumplimiento";
  }

  // ========================================================
  // CAMINO DE AMPAROS NUEVOS
  // ========================================================

  if (!expedienteLocalizado(localizaciones)) {
    return "localizando-expediente";
  }

  const pendientes =
    obtenerInformesPendientes(informes);

  if (pendientes.includes("previo")) {
    return "informe-previo-pendiente";
  }

  if (pendientes.includes("justificado")) {
    return "informe-justificado-pendiente";
  }

  return "informe-rendido";
}

// ============================================================
// VALIDAR CREACIÓN DE NUEVOS INFORMES
// ============================================================

export function validarNuevoInforme(
  detalle,
  tipo
) {
  if (!detalle?.amparo) {
    return {
      ok: false,
      error: "No se encontró el amparo.",
    };
  }

  if (!["previo", "justificado"].includes(tipo)) {
    return {
      ok: false,
      error: "Tipo de informe incorrecto.",
    };
  }

  if (!detalle.recepciones?.length) {
    return {
      ok: false,
      error: "Primero debes recibir el amparo.",
    };
  }

  if (detalle.amparo.archivadoEn) {
    return {
      ok: false,
      error: "El amparo se encuentra archivado.",
    };
  }

  if (obtenerResolucionActual(detalle.resoluciones)) {
    return {
      ok: false,
      error: "El amparo ya cuenta con resolución.",
    };
  }

  const pendiente = (detalle.informes || []).some(
    informe =>
      informe.tipo === tipo &&
      informe.estado !== "presentado"
  );

  if (pendiente) {
    return {
      ok: false,
      error:
        "Ya existe un informe de este tipo " +
        "pendiente de atención.",
    };
  }

  return { ok: true };
}

// ============================================================
// VALIDAR NUEVOS REQUERIMIENTOS
// ============================================================

export function validarNuevoCumplimiento(detalle) {
  if (!detalle?.amparo) {
    return {
      ok: false,
      error: "No se encontró el amparo.",
    };
  }

  if (detalle.amparo.archivadoEn) {
    return {
      ok: false,
      error:
        "No se pueden agregar requerimientos " +
        "a un amparo archivado.",
    };
  }

  const resolucion =
    obtenerResolucionActual(
      detalle.resoluciones
    );

  if (resolucion?.resultado !== "ampara-protege") {
    return {
      ok: false,
      error:
        "Se debe registrar primero la resolución " +
        "de Ampara y protege.",
    };
  }

  return { ok: true };
}

// ============================================================
// VALIDAR ARCHIVO
// ============================================================

export function validarArchivoAmparo(detalle) {
  if (!detalle?.amparo) {
    return {
      ok: false,
      error: "No se encontró el amparo.",
    };
  }

  if (detalle.amparo.archivadoEn) {
    return {
      ok: false,
      error: "El amparo ya está archivado.",
    };
  }

  const estado =
    determinarEstadoAmparo(detalle);

  const activos =
    obtenerCumplimientosActivos(
      detalle.cumplimientos || []
    );

  if (activos.length) {
    return {
      ok: false,
      error:
        "Existen requerimientos de cumplimiento " +
        "pendientes de atención.",
    };
  }

  const estadosPermitidos = [
    "sobreseido",
    "negado",
    "cumplido",
  ];

  if (!estadosPermitidos.includes(estado)) {
    return {
      ok: false,
      error:
        "El amparo no cumple las condiciones " +
        "necesarias para ser archivado.",
    };
  }

  return { ok: true };
}

// ============================================================
// AMPAROS CONCLUIDOS
// ============================================================

export function amparoConcluido(amparo) {
  return Boolean(amparo?.archivadoEn);
}

// ============================================================
// CLASES VISUALES
// ============================================================

export function claseEstado(clave) {
  const exitosos = [
    "firmado",
    "presentado",
    "informe-rendido",
    "cumplido",
    "archivado",
    "atendida",
  ];

  const advertencias = [
    "en-firma",
    "pendiente",
    "por-confirmar",
    "por-vencer",
    "localizando-expediente",
    "informe-previo-pendiente",
    "informe-justificado-pendiente",
    "en-vias",
    "en-vias-cumplimiento",
  ];

  const negativos = [
    "vencido",
    "negado",
  ];

  if (exitosos.includes(clave)) {
    return "success";
  }

  if (advertencias.includes(clave)) {
    return "warning";
  }

  if (negativos.includes(clave)) {
    return "danger";
  }

  return "normal";
}