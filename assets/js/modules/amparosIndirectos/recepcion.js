// ============================================================
// RECEPCIÓN - AMPAROS INDIRECTOS
// assets/js/modules/amparosIndirectos/recepcion.js
// ============================================================

import { getSession } from "../../auth.js";

import { getData } from "../../storage.js";

import {
  KEYS,
  listarAmparos,
  obtenerAmparo,
  listarOficialiaIndirectos,
  obtenerOficialia,
  normalizarOficialia,
  obtenerRecepcionOrigen,
  obtenerDetalleAmparo,
  buscarAmparo,
  listarOficiosOrigen,
  crearRegistro,
  registrarMovimiento,
  ahoraISO,
  nombreUsuario,
} from "./store.js";

import {
  TIPOS_ASUNTO,
  PLAZOS_CUMPLIMIENTOS,
  existeEnCatalogo,
} from "./catalogos.js";

import {
  validarNuevoCumplimiento,
  ESTADO_INICIAL_CUMPLIMIENTO,
} from "./estados.js";

import {
  crearPlazo,
  crearPlazosAmparoNuevo,
} from "./plazos.js";

// ============================================================
// UTILIDADES
// ============================================================

function texto(valor) {
  return String(valor ?? "").trim();
}

function normalizar(valor) {
  return texto(valor).toUpperCase();
}

function exigirPermisoRecepcion() {
  const session = getSession();

  if (session?.rol !== "amparos-indirectos") {
    throw new Error(
      "No tienes permiso para recibir amparos indirectos."
    );
  }
}

// ============================================================
// VALIDAR FECHA DE NOTIFICACIÓN
// ============================================================

function validarFechaNotificacion(valor) {
  if (
    typeof valor !== "string" ||
    !valor.includes("T")
  ) {
    throw new Error(
      "Captura la fecha y hora de notificación."
    );
  }

  const fecha = new Date(valor);

  if (Number.isNaN(fecha.getTime())) {
    throw new Error(
      "La fecha de notificación no es válida."
    );
  }

  if (fecha.getTime() > Date.now()) {
    throw new Error(
      "La notificación no puede tener una fecha futura."
    );
  }

  return fecha.toISOString();
}

// ============================================================
// PROTEGER OPERACIONES DE RECEPCIÓN
//
// Una recepción puede guardar varios registros.
// Si ocurre un error, intenta restaurar los datos anteriores.
// Solo interviene en las claves del nuevo módulo.
// ============================================================

function ejecutarRecepcion(operacion) {
  const claves = [
    KEYS.amparos,
    KEYS.recepciones,
    KEYS.cumplimientos,
    KEYS.plazos,
    KEYS.bitacora,
  ];

  const respaldo = claves.map(clave => ({
    clave,
    valor: localStorage.getItem(clave),
  }));

  try {
    return operacion();
  } catch (error) {
    respaldo.forEach(({ clave, valor }) => {
      try {
        if (valor === null) {
          localStorage.removeItem(clave);
        } else {
          localStorage.setItem(clave, valor);
        }
      } catch (errorRestauracion) {
        console.error(
          "Error restaurando recepción:",
          errorRestauracion
        );
      }
    });

    throw error;
  }
}

// ============================================================
// ASUNTOS PENDIENTES DE RECEPCIÓN
// ============================================================

export function listarPendientesRecepcion() {
  const seguimientoAnterior = getData(
    "mesasAmparosSeguimiento",
    {}
  );

  return listarOficialiaIndirectos()

    .filter(amparo =>
      !obtenerRecepcionOrigen(amparo.id)
    )

    .map(amparo => ({
      ...normalizarOficialia(amparo),

      seguimientoAnterior: Boolean(
        seguimientoAnterior[String(amparo.id)]
          ?.recibidoMesaIndirectos
      ),
    }))

    .sort((a, b) =>
      String(
        a.fechaRecepcionOficialia || ""
      ).localeCompare(
        String(b.fechaRecepcionOficialia || "")
      )
    );
}

export function contarPendientesRecepcion() {
  return listarPendientesRecepcion().length;
}

// ============================================================
// AMPAROS DISPONIBLES PARA CUMPLIMIENTOS
// ============================================================

export function listarAmparosParaCumplimiento() {
  return listarAmparos()

    .filter(amparo => {
      const detalle = obtenerDetalleAmparo(
        amparo.id
      );

      return validarNuevoCumplimiento(
        detalle
      ).ok;
    })

    .sort((a, b) =>
      String(a.numeroAmparo || "").localeCompare(
        String(b.numeroAmparo || ""),
        "es",
        { numeric: true }
      )
    );
}

// ============================================================
// VALIDAR ASUNTO DE OFICIALÍA
// ============================================================

function validarOrigen(origenId) {
  const origen = obtenerOficialia(origenId);

  if (!origen) {
    throw new Error(
      "No se encontró el asunto en Oficialía de Partes."
    );
  }

  if (obtenerRecepcionOrigen(origenId)) {
    throw new Error(
      "Este asunto ya fue recibido anteriormente."
    );
  }

  return normalizarOficialia(origen);
}

// ============================================================
// REGISTRAR RECEPCIÓN
// ============================================================

function registrarRecepcion({
  amparoId,
  origen,
  tipoAsunto,
  fechaNotificacion,
  cumplimientoId = null,
  observaciones = "",
}) {
  const oficios = listarOficiosOrigen(
    origen.origenId
  );

  return crearRegistro("recepciones", {
    amparoId,

    origenId: origen.origenId,

    tipoAsunto,

    cumplimientoId,

    oficio: origen.oficio,

    oficiosIds: oficios.map(
      oficio => oficio.id
    ),

    fechaRecepcionOficialia:
      origen.fechaRecepcionOficialia,

    fechaNotificacion,

    recibidoEn: ahoraISO(),

    recibidoPor: nombreUsuario(),

    observaciones: texto(observaciones),

    datosOrigen: {
      ...origen,
    },
  });
}

// ============================================================
// RECIBIR AMPARO NUEVO
// ============================================================

function recibirAmparoNuevo(
  origen,
  datos,
  fechaNotificacion
) {
  const numeroAmparo = texto(
    datos.numeroAmparo ||
    origen.numeroAmparo
  );

  const juzgado = texto(
    datos.juzgado ||
    origen.juzgado
  );

  const expedienteLaboral = texto(
    datos.expedienteLaboral ||
    origen.expedienteLaboral
  );

  const quejoso = texto(
    datos.quejoso ||
    origen.quejoso
  );

  const actoReclamado = texto(
    datos.actoReclamado ||
    origen.actoReclamado
  );

  if (!numeroAmparo) {
    throw new Error(
      "Captura el número del amparo."
    );
  }

  if (!juzgado) {
    throw new Error(
      "Selecciona el Juzgado de Distrito."
    );
  }

  if (!expedienteLaboral) {
    throw new Error(
      "Captura el expediente laboral."
    );
  }

  if (!quejoso) {
    throw new Error(
      "Captura el nombre del quejoso."
    );
  }

  if (!actoReclamado) {
    throw new Error(
      "Captura el acto reclamado."
    );
  }

  // El número y el juzgado identifican el asunto.
  // El expediente laboral por sí solo no es suficiente.

  const existente = buscarAmparo(
    numeroAmparo,
    juzgado
  );

  if (existente) {
    throw new Error(
      "Ya existe un amparo con ese número y juzgado. " +
      "Si se trata de un requerimiento, selecciona Cumplimiento."
    );
  }

  // ========================================================
  // CREAR AMPARO PRINCIPAL
  // ========================================================

  const amparo = crearRegistro("amparos", {
    origenId: origen.origenId,

    tipo: "indirecto",

    numeroAmparo,

    juzgado,

    expedienteLaboral,

    quejoso,

    terceroInteresado: texto(
      datos.terceroInteresado
    ),

    actoReclamado,

    fechaNotificacion,

    responsable:
      texto(datos.responsable) ||
      nombreUsuario(),

    observaciones: texto(
      datos.observaciones
    ),

    archivadoEn: null,

    archivadoPor: null,

    motivoArchivo: null,

    demoKey: origen.demoKey || null,
  });

  // ========================================================
  // REGISTRAR RECEPCIÓN
  // ========================================================

  const recepcion = registrarRecepcion({
    amparoId: amparo.id,

    origen,

    tipoAsunto: "amparo-nuevo",

    fechaNotificacion,

    observaciones: datos.observaciones,
  });

  // ========================================================
  // GENERAR LOS DOS PLAZOS
  // ========================================================

  const plazos = crearPlazosAmparoNuevo(
    amparo.id,
    fechaNotificacion
  );

  // ========================================================
  // BITÁCORA
  // ========================================================

  registrarMovimiento(
    amparo.id,

    "Amparo recibido",

    "Amparo nuevo recibido desde Oficialía de Partes.",

    {
      recepcionId: recepcion.id,
      origenId: origen.origenId,
    }
  );

  registrarMovimiento(
    amparo.id,

    "Plazos generados",

    "Informe previo: 48 horas. " +
    "Informe justificado: 15 días.",

    {
      previoId: plazos.previo.id,
      justificadoId: plazos.justificado.id,
    }
  );

  return {
    ok: true,

    tipoAsunto: "amparo-nuevo",

    amparo,

    recepcion,

    plazos,
  };
}

// ============================================================
// RECIBIR REQUERIMIENTO DE CUMPLIMIENTO
// ============================================================

function recibirCumplimiento(
  origen,
  datos,
  fechaNotificacion
) {
  const amparo = obtenerAmparo(
    datos.amparoId
  );

  if (!amparo) {
    throw new Error(
      "Selecciona el amparo al que pertenece el requerimiento."
    );
  }

  const detalle = obtenerDetalleAmparo(
    amparo.id
  );

  const validacion = validarNuevoCumplimiento(
    detalle
  );

  if (!validacion.ok) {
    throw new Error(validacion.error);
  }

  // Evitar vincular el requerimiento
  // con un número de amparo diferente.

  if (
    origen.numeroAmparo &&
    normalizar(origen.numeroAmparo) !==
      normalizar(amparo.numeroAmparo)
  ) {
    throw new Error(
      "El número de amparo no coincide con el asunto de Oficialía."
    );
  }

  if (
    origen.juzgado &&
    normalizar(origen.juzgado) !==
      normalizar(amparo.juzgado)
  ) {
    throw new Error(
      "El juzgado no coincide con el amparo seleccionado."
    );
  }

  if (
    !existeEnCatalogo(
      PLAZOS_CUMPLIMIENTOS,
      datos.plazoClave
    )
  ) {
    throw new Error(
      "Selecciona un plazo de 24 horas, 3 días o 10 días."
    );
  }

  const actoPorCumplir = texto(
    datos.actoPorCumplir
  );

  if (!actoPorCumplir) {
    throw new Error(
      "Describe el acto que se debe cumplir."
    );
  }

  // ========================================================
  // CREAR REQUERIMIENTO INDEPENDIENTE
  // ========================================================

  const cumplimiento = crearRegistro(
    "cumplimientos",
    {
      amparoId: amparo.id,

      origenId: origen.origenId,

      oficioRequerimiento: origen.oficio,

      fechaRequerimiento: fechaNotificacion,

      plazoClave: datos.plazoClave,

      actoPorCumplir,

      responsable:
        texto(datos.responsable) ||
        nombreUsuario(),

      estado: ESTADO_INICIAL_CUMPLIMIENTO,

      accionRealizada: "",

      resultado: null,

      documentoId: null,

      fechaPresentacion: null,

      fechaResultado: null,

      observaciones: texto(
        datos.observaciones
      ),
    }
  );

  // ========================================================
  // REGISTRAR RECEPCIÓN
  // ========================================================

  const recepcion = registrarRecepcion({
    amparoId: amparo.id,

    origen,

    tipoAsunto: "cumplimiento",

    fechaNotificacion,

    cumplimientoId: cumplimiento.id,

    observaciones: datos.observaciones,
  });

  // ========================================================
  // CREAR PLAZO DEL REQUERIMIENTO
  // ========================================================

  const plazo = crearPlazo({
    amparoId: amparo.id,

    cumplimientoId: cumplimiento.id,

    plazoClave: datos.plazoClave,

    fechaNotificacion,

    fechaLimiteManual:
      datos.fechaLimiteManual || null,
  });

  // ========================================================
  // BITÁCORA
  // ========================================================

  registrarMovimiento(
    amparo.id,

    "Nuevo requerimiento recibido",

    `Cumplimiento con plazo ${datos.plazoClave}. ` +
    actoPorCumplir,

    {
      cumplimientoId: cumplimiento.id,
      recepcionId: recepcion.id,
      plazoId: plazo.id,
    }
  );

  return {
    ok: true,

    tipoAsunto: "cumplimiento",

    amparo,

    recepcion,

    cumplimiento,

    plazo,
  };
}

// ============================================================
// FUNCIÓN PRINCIPAL DE RECEPCIÓN
// ============================================================

export function recibirAsunto(datos = {}) {
  exigirPermisoRecepcion();

  if (
    !existeEnCatalogo(
      TIPOS_ASUNTO,
      datos.tipoAsunto
    )
  ) {
    throw new Error(
      "Selecciona el tipo de asunto."
    );
  }

  const origen = validarOrigen(
    datos.origenId
  );

  const fechaNotificacion =
    validarFechaNotificacion(
      datos.fechaNotificacion
    );

  return ejecutarRecepcion(() => {
    if (datos.tipoAsunto === "amparo-nuevo") {
      return recibirAmparoNuevo(
        origen,
        datos,
        fechaNotificacion
      );
    }

    return recibirCumplimiento(
      origen,
      datos,
      fechaNotificacion
    );
  });
}