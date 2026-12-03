// ============================================================
// PLAZOS - AMPAROS INDIRECTOS
// assets/js/modules/amparosIndirectos/plazos.js
// ============================================================

import {
  obtenerTipoPlazo,
} from "./catalogos.js";

import {
  obtener,
  listarPlazos,
  crearRegistro,
  actualizarRegistro,
  obtenerConfiguracion,
  registrarMovimiento,
  ahoraISO,
  mismoId,
} from "./store.js";

const MS_HORA = 60 * 60 * 1000;
const MS_DIA = 24 * MS_HORA;

// ============================================================
// FUNCIONES DE FECHAS
// ============================================================

function convertirFecha(valor) {
  if (!valor) return null;

  const fecha = new Date(valor);

  return Number.isNaN(fecha.getTime())
    ? null
    : fecha;
}

function fechaLocalISO(fecha) {
  const anio = fecha.getFullYear();

  const mes = String(
    fecha.getMonth() + 1
  ).padStart(2, "0");

  const dia = String(
    fecha.getDate()
  ).padStart(2, "0");

  return `${anio}-${mes}-${dia}`;
}

function exigirFechaHora(valor, campo) {
  if (
    typeof valor !== "string" ||
    !valor.includes("T") ||
    !convertirFecha(valor)
  ) {
    throw new Error(
      `La fecha y hora de ${campo} no son válidas.`
    );
  }

  return convertirFecha(valor);
}

// ============================================================
// DÍAS HÁBILES
// ============================================================

export function esDiaHabil(
  fecha,
  configuracion = obtenerConfiguracion()
) {
  const dia = convertirFecha(fecha);

  if (!dia) return false;

  const semana = dia.getDay();

  // Sábado y domingo.

  if (semana === 0 || semana === 6) {
    return false;
  }

  const fechaISO = fechaLocalISO(dia);

  const inhabiles =
    configuracion.diasInhabiles || [];

  return !inhabiles.includes(fechaISO);
}

// ============================================================
// SUMAR HORAS
// ============================================================

export function sumarHoras(fecha, cantidad) {
  const inicio = convertirFecha(fecha);

  if (!inicio) return null;

  if (!Number.isFinite(cantidad) || cantidad < 0) {
    return null;
  }

  return new Date(
    inicio.getTime() + cantidad * MS_HORA
  );
}

// ============================================================
// SUMAR DÍAS NATURALES
// ============================================================

export function sumarDiasNaturales(
  fecha,
  cantidad
) {
  const inicio = convertirFecha(fecha);

  if (!inicio) return null;

  if (!Number.isInteger(cantidad) || cantidad < 0) {
    return null;
  }

  const resultado = new Date(inicio);

  resultado.setDate(
    resultado.getDate() + cantidad
  );

  return resultado;
}

// ============================================================
// SUMAR DÍAS HÁBILES
// ============================================================

export function sumarDiasHabiles(
  fecha,
  cantidad,
  configuracion = obtenerConfiguracion()
) {
  const inicio = convertirFecha(fecha);

  if (!inicio) return null;

  if (!Number.isInteger(cantidad) || cantidad < 0) {
    return null;
  }

  const resultado = new Date(inicio);

  let diasContados = 0;

  while (diasContados < cantidad) {
    resultado.setDate(
      resultado.getDate() + 1
    );

    if (esDiaHabil(resultado, configuracion)) {
      diasContados++;
    }
  }

  return resultado;
}

// ============================================================
// CALCULAR FECHA LÍMITE
// ============================================================

export function calcularFechaLimite(
  fechaNotificacion,
  plazoClave,
  configuracion = obtenerConfiguracion()
) {
  const inicio =
    convertirFecha(fechaNotificacion);

  const tipo =
    obtenerTipoPlazo(plazoClave);

  if (!inicio || !tipo) {
    return null;
  }

  let limite = null;

  // Plazos expresados en horas.

  if (tipo.unidad === "horas") {
    limite = sumarHoras(
      inicio,
      tipo.cantidad
    );
  }

  // Plazos expresados en días.

  if (tipo.unidad === "dias") {
    if (configuracion.computoDias === "habiles") {
      limite = sumarDiasHabiles(
        inicio,
        tipo.cantidad,
        configuracion
      );
    }

    if (configuracion.computoDias === "naturales") {
      limite = sumarDiasNaturales(
        inicio,
        tipo.cantidad
      );
    }
  }

  // Si todavía no se ha definido el cómputo
  // de días, no inventar una fecha límite.

  return limite
    ? limite.toISOString()
    : null;
}

// ============================================================
// CREAR PLAZO INDIVIDUAL
// ============================================================

export function crearPlazo({
  amparoId,
  plazoClave,
  fechaNotificacion,
  cumplimientoId = null,
  fechaLimiteManual = null,
}) {
  const tipo =
    obtenerTipoPlazo(plazoClave);

  if (!tipo) {
    throw new Error(
      "El tipo de plazo no es válido."
    );
  }

  if (!obtener("amparos", amparoId)) {
    throw new Error(
      "No se encontró el amparo."
    );
  }

  const inicio = exigirFechaHora(
    fechaNotificacion,
    "notificación"
  );

  // Validar la relación del requerimiento.

  if (tipo.tipo === "cumplimiento") {
    const cumplimiento = obtener(
      "cumplimientos",
      cumplimientoId
    );

    if (
      !cumplimiento ||
      !mismoId(cumplimiento.amparoId, amparoId)
    ) {
      throw new Error(
        "El plazo debe pertenecer a un cumplimiento válido."
      );
    }
  }

  if (
    tipo.tipo === "informe" &&
    cumplimientoId
  ) {
    throw new Error(
      "Un plazo de informe no pertenece a un cumplimiento."
    );
  }

  // Evitar plazos duplicados.

  const existente = listarPlazos(amparoId).find(
    plazo =>
      plazo.estado !== "sin-efecto" &&
      (
        tipo.tipo === "informe"
          ? plazo.plazoClave === plazoClave
          : mismoId(
              plazo.cumplimientoId,
              cumplimientoId
            )
      )
  );

  if (existente) {
    throw new Error(
      "Ya existe un plazo para este asunto."
    );
  }

  const configuracion =
    obtenerConfiguracion();

  let fechaLimite = null;

  let origenVencimiento =
    "pendiente-confirmacion";

  if (fechaLimiteManual) {
    const limite = exigirFechaHora(
      fechaLimiteManual,
      "vencimiento"
    );

    if (limite.getTime() < inicio.getTime()) {
      throw new Error(
        "El vencimiento no puede ser anterior a la notificación."
      );
    }

    fechaLimite = limite.toISOString();

    origenVencimiento = "manual";
  } else {
    fechaLimite = calcularFechaLimite(
      inicio,
      plazoClave,
      configuracion
    );

    if (fechaLimite) {
      origenVencimiento = "calculado";
    }
  }

  return crearRegistro("plazos", {
    amparoId,

    cumplimientoId,

    plazoClave,

    tipo: tipo.tipo,

    tipoInforme: tipo.informe || null,

    cantidad: tipo.cantidad,

    unidad: tipo.unidad,

    fechaNotificacion: inicio.toISOString(),

    fechaLimite,

    origenVencimiento,

    computoDias:
      tipo.unidad === "dias"
        ? configuracion.computoDias
        : null,

    estado:
      fechaLimite
        ? "pendiente"
        : "por-confirmar",

    fechaCumplimiento: null,

    cumplidoEnTiempo: null,

    motivoCancelacion: null,
  });
}

// ============================================================
// CREAR LOS DOS PLAZOS DE UN AMPARO NUEVO
// ============================================================

export function crearPlazosAmparoNuevo(
  amparoId,
  fechaNotificacion
) {
  const existentes =
    listarPlazos(amparoId);

  const previo = existentes.find(
    plazo =>
      plazo.plazoClave === "48h" &&
      plazo.estado !== "sin-efecto"
  ) || crearPlazo({
    amparoId,
    plazoClave: "48h",
    fechaNotificacion,
  });

  const justificado = existentes.find(
    plazo =>
      plazo.plazoClave === "15d" &&
      plazo.estado !== "sin-efecto"
  ) || crearPlazo({
    amparoId,
    plazoClave: "15d",
    fechaNotificacion,
  });

  return {
    previo,
    justificado,
  };
}

// ============================================================
// CONFIRMAR FECHA LÍMITE MANUALMENTE
// ============================================================

export function confirmarFechaLimite(
  plazoId,
  fechaLimite
) {
  const plazo = obtener(
    "plazos",
    plazoId
  );

  if (!plazo) {
    throw new Error(
      "No se encontró el plazo."
    );
  }

  if (
    ["cumplido", "sin-efecto"].includes(plazo.estado)
  ) {
    throw new Error(
      "No se puede modificar un plazo cerrado."
    );
  }

  const limite = exigirFechaHora(
    fechaLimite,
    "vencimiento"
  );

  const inicio = convertirFecha(
    plazo.fechaNotificacion
  );

  if (!inicio || limite < inicio) {
    throw new Error(
      "La fecha límite no puede ser anterior a la notificación."
    );
  }

  const actualizado = actualizarRegistro(
    "plazos",
    plazoId,
    {
      fechaLimite: limite.toISOString(),
      origenVencimiento: "manual",
      estado: "pendiente",
    }
  );

  registrarMovimiento(
    plazo.amparoId,
    "Fecha límite confirmada",
    `${plazo.plazoClave}: ${limite.toLocaleString("es-MX")}`,
    { plazoId }
  );

  return actualizado;
}

// ============================================================
// CALCULAR ESTADO ACTUAL DEL PLAZO
// ============================================================

export function obtenerEstadoPlazo(
  plazo,
  referencia = new Date()
) {
  if (!plazo) {
    return "por-confirmar";
  }

  if (plazo.estado === "cumplido") {
    return "cumplido";
  }

  if (plazo.estado === "sin-efecto") {
    return "sin-efecto";
  }

  const limite = convertirFecha(
    plazo.fechaLimite
  );

  const ahora = convertirFecha(referencia);

  if (!limite || !ahora) {
    return "por-confirmar";
  }

  const restante =
    limite.getTime() - ahora.getTime();

  if (restante <= 0) {
    return "vencido";
  }

  const configuracion =
    obtenerConfiguracion();

  const margen =
    plazo.unidad === "horas"
      ? configuracion.alertaHoras * MS_HORA
      : configuracion.alertaDias * MS_DIA;

  if (restante <= margen) {
    return "por-vencer";
  }

  return "pendiente";
}

// ============================================================
// FORMATEAR DURACIÓN
// ============================================================

function formatearDuracion(milisegundos) {
  const minutos = Math.max(
    0,
    Math.ceil(
      Math.abs(milisegundos) / 60000
    )
  );

  const dias =
    Math.floor(minutos / 1440);

  const horas =
    Math.floor((minutos % 1440) / 60);

  const resto = minutos % 60;

  const partes = [];

  if (dias) partes.push(`${dias} d`);

  if (horas) partes.push(`${horas} h`);

  if (resto) partes.push(`${resto} min`);

  return partes.join(" ") || "0 min";
}

// ============================================================
// TIEMPO RESTANTE
// ============================================================

export function obtenerTiempoRestante(
  plazo,
  referencia = new Date()
) {
  const estado = obtenerEstadoPlazo(
    plazo,
    referencia
  );

  if (estado === "cumplido") {
    const texto =
      plazo.cumplidoEnTiempo === true
        ? "Presentado en tiempo"
        : plazo.cumplidoEnTiempo === false
          ? "Presentado fuera de plazo"
          : "Presentado · puntualidad por confirmar";

    return {
      estado,
      texto,
      restanteMs: null,
    };
  }

  if (estado === "sin-efecto") {
    return {
      estado,
      texto: "Sin efecto",
      restanteMs: null,
    };
  }

  if (estado === "por-confirmar") {
    return {
      estado,
      texto: "Vencimiento por confirmar",
      restanteMs: null,
    };
  }

  const limite = convertirFecha(
    plazo.fechaLimite
  );

  const ahora = convertirFecha(referencia);

  const restanteMs =
    limite.getTime() - ahora.getTime();

  const duracion =
    formatearDuracion(restanteMs);

  return {
    estado,

    restanteMs,

    texto:
      restanteMs === 0
        ? "Vence ahora"
        : restanteMs < 0
          ? `Vencido hace ${duracion}`
          : `${duracion} restantes`,
  };
}

// ============================================================
// MARCAR PLAZO COMO ATENDIDO
// Se utiliza al registrar la presentación ante el juzgado.
// ============================================================

export function cumplirPlazo(
  plazoId,
  fechaCumplimiento = ahoraISO()
) {
  const plazo = obtener(
    "plazos",
    plazoId
  );

  if (!plazo) {
    throw new Error(
      "No se encontró el plazo."
    );
  }

  if (
    ["cumplido", "sin-efecto"].includes(plazo.estado)
  ) {
    throw new Error(
      "El plazo ya se encuentra cerrado."
    );
  }

  const fecha = exigirFechaHora(
    fechaCumplimiento,
    "presentación"
  );

  const inicio = convertirFecha(
    plazo.fechaNotificacion
  );

  if (!inicio || fecha < inicio || fecha > new Date()) {
    throw new Error(
      "La fecha de presentación no es válida."
    );
  }

  const limite = convertirFecha(
    plazo.fechaLimite
  );

  const cumplidoEnTiempo = limite
    ? fecha.getTime() <= limite.getTime()
    : null;

  const actualizado = actualizarRegistro(
    "plazos",
    plazoId,
    {
      estado: "cumplido",

      fechaCumplimiento:
        fecha.toISOString(),

      cumplidoEnTiempo,
    }
  );

  registrarMovimiento(
    plazo.amparoId,

    "Plazo atendido",

    cumplidoEnTiempo === true
      ? `${plazo.plazoClave}: presentado en tiempo`
      : cumplidoEnTiempo === false
        ? `${plazo.plazoClave}: presentado fuera de plazo`
        : `${plazo.plazoClave}: puntualidad por confirmar`,

    { plazoId }
  );

  return actualizado;
}

// ============================================================
// DEJAR PLAZO SIN EFECTO
// ============================================================

export function cancelarPlazo(plazoId, motivo) {
  const plazo = obtener(
    "plazos",
    plazoId
  );

  if (!plazo) {
    throw new Error(
      "No se encontró el plazo."
    );
  }

  if (
    ["cumplido", "sin-efecto"].includes(plazo.estado)
  ) {
    throw new Error(
      "El plazo ya se encuentra cerrado."
    );
  }

  if (!String(motivo || "").trim()) {
    throw new Error(
      "Debes indicar el motivo."
    );
  }

  const actualizado = actualizarRegistro(
    "plazos",
    plazoId,
    {
      estado: "sin-efecto",

      motivoCancelacion:
        motivo.trim(),

      canceladoEn: ahoraISO(),
    }
  );

  registrarMovimiento(
    plazo.amparoId,
    "Plazo sin efecto",
    motivo.trim(),
    { plazoId }
  );

  return actualizado;
}

// ============================================================
// PLAZOS ACTIVOS
// ============================================================

export function listarPlazosActivos(
  amparoId = null
) {
  return listarPlazos(amparoId).filter(
    plazo =>
      !["cumplido", "sin-efecto"].includes(
        plazo.estado
      )
  );
}

// ============================================================
// CONTADORES PARA LAS TARJETAS DE INICIO
// ============================================================

export function obtenerConteosPlazos() {
  const conteos = {
    "48h": 0,
    "15d": 0,
    "24h": 0,
    "3d": 0,
    "10d": 0,
  };

  listarPlazosActivos().forEach(plazo => {
    if (
      Object.hasOwn(
        conteos,
        plazo.plazoClave
      )
    ) {
      conteos[plazo.plazoClave]++;
    }
  });

  return conteos;
}

// ============================================================
// OBTENER ALERTAS
// ============================================================

export function obtenerAlertasPlazos() {
  const prioridad = {
    vencido: 0,
    "por-vencer": 1,
    "por-confirmar": 2,
  };

  const referencia = new Date();

  return listarPlazosActivos()
    .map(plazo => {
      const tiempo = obtenerTiempoRestante(
        plazo,
        referencia
      );

      const amparo = obtener(
        "amparos",
        plazo.amparoId
      );

      return {
        ...plazo,

        amparo,

        estadoActual: tiempo.estado,

        textoRestante: tiempo.texto,

        restanteMs: tiempo.restanteMs,
      };
    })
    .filter(alerta =>
      [
        "vencido",
        "por-vencer",
        "por-confirmar",
      ].includes(alerta.estadoActual)
    )
    .sort((a, b) => {
      const diferencia =
        prioridad[a.estadoActual] -
        prioridad[b.estadoActual];

      return diferencia ||
        (a.restanteMs ?? Infinity) -
        (b.restanteMs ?? Infinity);
    });
}