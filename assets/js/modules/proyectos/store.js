// ============================================================
// ALMACENAMIENTO - PROYECTOS DE LAUDO
// ============================================================

import { getData, saveData } from "../../storage.js";

import { createId } from "../../utils.js";
import { getSession } from "../../auth.js";

import {
  PROYECTISTAS,
  UBICACIONES_PROYECTO,
  ORIGENES_PROYECTO,
  existeEnCatalogo,
} from "./catalogos.js";

// ============================================================
// CONFIGURACIÓN
// ============================================================

const KEY_PROYECTOS = "proyectos";
const KEY_EXPEDIENTES = "expedientes";

// ============================================================
// UTILIDADES
// ============================================================

function texto(valor) {
  return String(valor ?? "").trim();
}

function normalizar(valor) {
  return texto(valor).toUpperCase();
}

function mismoId(a, b) {
  return String(a) === String(b);
}

export function ahoraISO() {
  return new Date().toISOString();
}

function nombreUsuario() {
  return getSession()?.nombre || "Usuario";
}

function exigirPermiso(roles = ["proyectos"]) {
  if (!roles.includes(getSession()?.rol)) {
    throw new Error(
      "No tienes permiso para realizar esta acción en Proyectos.",
    );
  }
}

// ============================================================
// CONSULTAR PROYECTOS
// ============================================================

export function listarProyectos() {
  const proyectos = getData(KEY_PROYECTOS, []);

  return Array.isArray(proyectos) ? proyectos : [];
}

export function obtenerProyecto(id) {
  return listarProyectos().find((item) => mismoId(item.id, id)) || null;
}

export function buscarProyecto(expediente) {
  const referencia = normalizar(expediente);

  if (!referencia) return null;

  return (
    listarProyectos().find(
      (item) => normalizar(item.expediente) === referencia,
    ) || null
  );
}

// ============================================================
// CONSULTAR EXPEDIENTES EXISTENTES
// ============================================================

export function buscarExpedienteLaboral(numero) {
  const referencia = normalizar(numero);

  if (!referencia) return null;

  const expedientes = getData(KEY_EXPEDIENTES, []);

  return (
    expedientes.find(
      (item) => normalizar(item.numero || item.expediente) === referencia,
    ) || null
  );
}

// ============================================================
// BITÁCORA
// ============================================================

function crearMovimiento(accion, detalle) {
  return {
    id: createId(),
    fecha: ahoraISO(),
    usuario: nombreUsuario(),
    accion,
    detalle,
  };
}

// ============================================================
// REGISTRAR PROYECTO
// ============================================================

export function crearProyecto(datos = {}) {
  exigirPermiso();

  const expediente = normalizar(datos.expediente);

  if (!expediente) {
    throw new Error("Captura el número de expediente.");
  }

  if (buscarProyecto(expediente)) {
    throw new Error("El expediente ya está registrado en Proyectos.");
  }

  if (!texto(datos.actor) || !texto(datos.demandado)) {
    throw new Error("Captura el actor y el demandado.");
  }

  if (!texto(datos.fechaTurno)) {
    throw new Error("Captura la fecha de turno.");
  }

  if (!existeEnCatalogo(PROYECTISTAS, datos.proyectista)) {
    throw new Error("Selecciona una proyectista.");
  }

  if (!existeEnCatalogo(ORIGENES_PROYECTO, datos.origen)) {
    throw new Error("Selecciona el origen del proyecto.");
  }

  if (!existeEnCatalogo(UBICACIONES_PROYECTO, datos.ubicacion)) {
    throw new Error("Selecciona la ubicación del expediente.");
  }

  if (datos.origen === "agenda" && !texto(datos.fechaAgendada)) {
    throw new Error("Captura la fecha agendada.");
  }

  const referencia = buscarExpedienteLaboral(expediente);

  const proyecto = {
    id: createId(),

    expedienteId: referencia?.id || null,
    expediente,

    actor: texto(datos.actor),
    demandado: texto(datos.demandado),

    proyectista: datos.proyectista,
    fechaTurno: datos.fechaTurno,

    origen: datos.origen,
    ubicacion: datos.ubicacion,

    calendario: {
      fechaAgendada: datos.origen === "agenda" ? datos.fechaAgendada : null,

      fechaAdmision: null,
      fechaEjecutoria: null,
      fechaCumplimiento: null,
    },

    revision: {
      estado: "pendiente",
      fechaEnvio: null,
      fechaRevision: null,
      observaciones: "",
    },

    laudo: {
      fechaEmision: null,
      sentido: null,
      fechaRemisionActuaria: null,
      firme: null,
      fechaFirmeza: null,
    },

    aclaraciones: [],

    bitacora: [
      crearMovimiento(
        "Expediente registrado",
        `Se registró el expediente ${expediente} en Proyectos.`,
      ),
    ],

    creadoEn: ahoraISO(),
    creadoPor: nombreUsuario(),

    actualizadoEn: null,
    actualizadoPor: null,
  };

  const proyectos = listarProyectos();

  proyectos.unshift(proyecto);

  saveData(KEY_PROYECTOS, proyectos);

  return proyecto;
}

// ============================================================
// ACTUALIZAR PROYECTO
// ============================================================

export function actualizarProyecto(
  id,
  cambios,
  accion,
  detalle,
  permisos = ["proyectos"],
) {
  exigirPermiso(permisos);

  if (!texto(accion) || !texto(detalle)) {
    throw new Error("El movimiento debe incluir una acción y un detalle.");
  }

  const proyectos = listarProyectos();

  const index = proyectos.findIndex((item) => mismoId(item.id, id));

  if (index === -1) {
    throw new Error("No se encontró el proyecto.");
  }

  const anterior = proyectos[index];

  const actualizado = {
    ...anterior,
    ...cambios,

    id: anterior.id,
    expediente: anterior.expediente,
    expedienteId: anterior.expedienteId,

    calendario: {
      ...anterior.calendario,
      ...cambios.calendario,
    },

    revision: {
      ...anterior.revision,
      ...cambios.revision,
    },

    laudo: {
      ...anterior.laudo,
      ...cambios.laudo,
    },

    actualizadoEn: ahoraISO(),
    actualizadoPor: nombreUsuario(),

    bitacora: [...(anterior.bitacora || []), crearMovimiento(accion, detalle)],
  };

  proyectos[index] = actualizado;

  saveData(KEY_PROYECTOS, proyectos);

  return actualizado;
}

// ============================================================
// CARGAR DATOS DE PRUEBA
// ============================================================

export async function cargarProyectosDemo() {
  exigirPermiso();

  const respuesta = await fetch("./assets/data/proyectos-ejemplo.json");

  if (!respuesta.ok) {
    throw new Error("No se pudieron cargar los proyectos de ejemplo.");
  }

  const ejemplos = await respuesta.json();

  if (!Array.isArray(ejemplos)) {
    throw new Error("Los datos de prueba no son válidos.");
  }

  exigirPermiso();

  const proyectos = listarProyectos();

  let agregados = 0;

  ejemplos.forEach((item) => {
    const existe = proyectos.some(
      (proyecto) =>
        mismoId(proyecto.id, item.id) ||
        normalizar(proyecto.expediente) === normalizar(item.expediente),
    );

    if (existe) return;

    proyectos.push({
      ...item,

      demo: true,

      bitacora: [
        ...(item.bitacora || []),
        crearMovimiento(
          "Registro de prueba",
          "Expediente ficticio cargado para demostración.",
        ),
      ],
    });

    agregados++;
  });

  if (agregados > 0) {
    saveData(KEY_PROYECTOS, proyectos);
  }

  return agregados;
}

// ============================================================
// REVISIÓN DE LA ASISTENTE
//   Proyectos --enviar--> Asistente --observar--> Proyectos (corrección)
//                                   --aprobar --> Magistrada
// ============================================================

const UBICACIONES_NO_ENVIABLES = ["asistente", "magistrada", "actuaria"];

function historialRevision(proyecto) {
  return Array.isArray(proyecto?.revision?.historial)
    ? proyecto.revision.historial
    : [];
}

function eventoRevision(tipo, contenido = "") {
  return {
    id: createId(),
    fecha: ahoraISO(),
    por: nombreUsuario(),
    tipo,
    texto: contenido,
  };
}

function proyectoEnAsistente(id) {
  const proyecto = obtenerProyecto(id);

  if (!proyecto) {
    throw new Error("No se encontró el proyecto.");
  }

  if (
    proyecto.ubicacion !== "asistente" ||
    proyecto.revision?.estado !== "en-asistente"
  ) {
    throw new Error("El proyecto ya no está en revisión de la Asistente.");
  }

  return proyecto;
}

// PROYECTOS -> ASISTENTE (también reenvío tras observaciones)
export function enviarProyectoAAsistente(id) {
  exigirPermiso(["proyectos"]);

  const proyecto = obtenerProyecto(id);

  if (!proyecto) {
    throw new Error("No se encontró el proyecto.");
  }

  if (UBICACIONES_NO_ENVIABLES.includes(proyecto.ubicacion)) {
    throw new Error(
      "El proyecto no puede enviarse a la Asistente desde su ubicación actual.",
    );
  }

  const reenvio = proyecto.revision?.estado === "observado";

  return actualizarProyecto(
    id,
    {
      ubicacion: "asistente",
      revision: {
        estado: "en-asistente",
        enviadoAsistenteEn: ahoraISO(),
        historial: [
          ...historialRevision(proyecto),
          eventoRevision(reenvio ? "reenvio" : "envio"),
        ],
      },
    },
    reenvio
      ? "Proyecto reenviado a la Asistente"
      : "Proyecto enviado a la Asistente",
    reenvio
      ? "Se atendieron las observaciones y regresa a revisión."
      : "Se envía a revisión de la Asistente de la Magistrada.",
    ["proyectos"],
  );
}

// ASISTENTE -> PROYECTOS (con observaciones)
export function observarProyecto(id, observacion) {
  exigirPermiso(["asistente"]);

  const proyecto = proyectoEnAsistente(id);

  const contenido = texto(observacion);

  if (!contenido) {
    throw new Error("Escribe la observación.");
  }

  return actualizarProyecto(
    id,
    {
      ubicacion: "correccion",
      revision: {
        estado: "observado",
        observaciones: contenido,
        fechaRevision: ahoraISO(),
        historial: [
          ...historialRevision(proyecto),
          eventoRevision("observacion", contenido),
        ],
      },
    },
    "Proyecto observado por la Asistente",
    `Observación: ${contenido}`,
    ["asistente"],
  );
}

// ASISTENTE -> MAGISTRADA (sin observaciones)
export function enviarProyectoAMagistrada(id) {
  exigirPermiso(["asistente"]);

  const proyecto = proyectoEnAsistente(id);

  const ahora = ahoraISO();

  return actualizarProyecto(
    id,
    {
      ubicacion: "magistrada",
      revision: {
        estado: "pendiente",
        fechaEnvio: ahora,
        observaciones: "",
        revisadoAsistenteEn: ahora,
        revisadoAsistentePor: nombreUsuario(),
        historial: [
          ...historialRevision(proyecto),
          eventoRevision("aprobacion"),
        ],
      },
    },
    "Proyecto enviado a la Magistrada",
    "Revisado por la Asistente sin observaciones.",
    ["asistente"],
  );
}
