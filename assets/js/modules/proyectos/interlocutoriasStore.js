// ============================================================
// RESOLUCIONES, INTERLOCUTORIAS E INCIDENCIA DE ANIQUILACIÓN
// assets/js/modules/proyectos/interlocutoriasStore.js
//
// Una sola colección (proyectosInterlocutorias) con "tipo".
// Ciclo (igual al de un proyecto de laudo):
//   elaboracion --enviar--> asistente --observar--> correccion
//                                    --aprobar --> magistrada
//   correccion  --reenviar--> asistente
// ============================================================

import { getData, saveData } from "../../storage.js";

import { getSession } from "../../auth.js";

import { createId } from "../../utils.js";

import { PROYECTISTAS, existeEnCatalogo } from "./catalogos.js";

const KEY_INTERLOCUTORIAS = "proyectosInterlocutorias";

export const TIPOS_INTERLOCUTORIA = [
  {
    clave: "resolucion",
    etiqueta: "Resolución",
    plural: "Resoluciones",
    icono: "fa-file-signature",
    etiquetaAsunto: "Asunto de la resolución",
  },
  {
    clave: "interlocutoria",
    etiqueta: "Interlocutoria",
    plural: "Interlocutorias",
    icono: "fa-gavel",
    etiquetaAsunto: "Incidente que se resuelve",
  },
  {
    clave: "aniquilacion",
    etiqueta: "Incidencia de aniquilación de laudo",
    plural: "Incidencias de aniquilación",
    icono: "fa-ban",
    etiquetaAsunto: "Motivo de la incidencia",
  },
];

export const ETAPAS_INTERLOCUTORIA = [
  { clave: "elaboracion", etiqueta: "En elaboración (Proyectos)" },
  { clave: "asistente", etiqueta: "Asistente para revisar" },
  { clave: "correccion", etiqueta: "Devuelto con observaciones" },
  { clave: "magistrada", etiqueta: "Magistrada para revisar" },
];

export const CLASE_ETAPA = {
  asistente: "en-asistente",
  correccion: "observado",
  magistrada: "por-recibir",
};

export function datosTipo(clave) {
  return TIPOS_INTERLOCUTORIA.find((t) => t.clave === clave) || null;
}

export function etiquetaTipo(clave) {
  return datosTipo(clave)?.etiqueta || clave || "—";
}

export function etiquetaEtapa(clave) {
  return (
    ETAPAS_INTERLOCUTORIA.find((e) => e.clave === clave)?.etiqueta ||
    clave ||
    "—"
  );
}

// ------------------------------------------------------------
// UTILIDADES
// ------------------------------------------------------------

const texto = (valor) => String(valor ?? "").trim();

const ahoraISO = () => new Date().toISOString();

const mismoId = (a, b) => String(a) === String(b);

function usuario() {
  const s = getSession() || {};

  return s.nombre || s.email || "Usuario";
}

function exigirRol(roles) {
  if (!roles.includes(getSession()?.rol)) {
    throw new Error("No tienes permiso para realizar esta acción.");
  }
}

function evento(tipo, contenido = "") {
  return {
    id: createId(),
    fecha: ahoraISO(),
    por: usuario(),
    tipo,
    texto: contenido,
  };
}

// ------------------------------------------------------------
// CONSULTAS
// ------------------------------------------------------------

export function listarInterlocutorias() {
  const datos = getData(KEY_INTERLOCUTORIAS, []);

  return Array.isArray(datos) ? datos : [];
}

export function obtenerInterlocutoria(id) {
  return listarInterlocutorias().find((i) => mismoId(i.id, id)) || null;
}

// ------------------------------------------------------------
// VALIDACIÓN
// ------------------------------------------------------------

function validar(datos) {
  const tipo = datos.tipo;

  if (!datosTipo(tipo)) throw new Error("Selecciona el tipo.");

  const expediente = texto(datos.expediente).toUpperCase();

  if (!expediente) throw new Error("Captura el número de expediente.");

  if (!texto(datos.actor) || !texto(datos.demandado)) {
    throw new Error("Captura el actor y el demandado.");
  }

  if (!existeEnCatalogo(PROYECTISTAS, datos.proyectista)) {
    throw new Error("Selecciona una proyectista.");
  }

  if (!texto(datos.fechaTurno)) throw new Error("Captura la fecha de turno.");

  if (!texto(datos.asunto)) {
    throw new Error(
      `Captura: ${datosTipo(tipo).etiquetaAsunto.toLowerCase()}.`,
    );
  }

  return {
    tipo,
    expediente,
    actor: texto(datos.actor),
    demandado: texto(datos.demandado),
    proyectista: datos.proyectista,
    fechaTurno: datos.fechaTurno,
    asunto: texto(datos.asunto),
    fechaLaudo: tipo === "aniquilacion" ? texto(datos.fechaLaudo) : "",
  };
}

// ------------------------------------------------------------
// MOVIMIENTOS
// ------------------------------------------------------------

function cambiar(id, roles, aplicar) {
  exigirRol(roles);

  const todas = listarInterlocutorias();

  const indice = todas.findIndex((i) => mismoId(i.id, id));

  if (indice === -1) throw new Error("No se encontró el registro.");

  const actual = todas[indice];

  const { cambios, evento: nuevoEvento } = aplicar(actual);

  todas[indice] = {
    ...actual,
    ...cambios,
    historial: [...(actual.historial || []), nuevoEvento],
    actualizadoEn: ahoraISO(),
    actualizadoPor: usuario(),
  };

  saveData(KEY_INTERLOCUTORIAS, todas);

  return todas[indice];
}

// PROYECTOS: registrar
export function crearInterlocutoria(datos = {}) {
  exigirRol(["proyectos"]);

  const limpio = validar(datos);

  const registro = {
    id: createId(),
    ...limpio,
    etapa: "elaboracion",
    observaciones: "",
    historial: [
      evento("alta", `${etiquetaTipo(limpio.tipo)} registrada en Proyectos.`),
    ],
    creadoEn: ahoraISO(),
    creadoPor: usuario(),
    actualizadoEn: null,
    actualizadoPor: null,
  };

  saveData(KEY_INTERLOCUTORIAS, [registro, ...listarInterlocutorias()]);

  return registro;
}

// PROYECTOS: editar (solo en elaboración o devuelto)
export function editarInterlocutoria(id, datos = {}) {
  return cambiar(id, ["proyectos"], (actual) => {
    if (!["elaboracion", "correccion"].includes(actual.etapa)) {
      throw new Error("Solo se puede editar mientras está con Proyectos.");
    }

    return {
      cambios: validar({ ...datos, tipo: actual.tipo }),
      evento: evento("edicion", "Datos actualizados."),
    };
  });
}

// PROYECTOS -> ASISTENTE (también reenvío tras observaciones)
export function enviarInterlocutoriaAAsistente(id) {
  return cambiar(id, ["proyectos"], (actual) => {
    if (!["elaboracion", "correccion"].includes(actual.etapa)) {
      throw new Error("El registro no puede enviarse desde su etapa actual.");
    }

    const reenvio = actual.etapa === "correccion";

    return {
      cambios: { etapa: "asistente", enviadoAsistenteEn: ahoraISO() },
      evento: evento(reenvio ? "reenvio" : "envio"),
    };
  });
}

// ASISTENTE -> PROYECTOS (con observaciones)
export function observarInterlocutoria(id, observacion) {
  const contenido = texto(observacion);

  return cambiar(id, ["asistente"], (actual) => {
    if (actual.etapa !== "asistente") {
      throw new Error("El registro ya no está en revisión de la Asistente.");
    }

    if (!contenido) throw new Error("Escribe la observación.");

    return {
      cambios: {
        etapa: "correccion",
        observaciones: contenido,
        fechaRevision: ahoraISO(),
      },
      evento: evento("observacion", contenido),
    };
  });
}

// ASISTENTE -> MAGISTRADA (sin observaciones)
export function enviarInterlocutoriaAMagistrada(id) {
  return cambiar(id, ["asistente"], (actual) => {
    if (actual.etapa !== "asistente") {
      throw new Error("El registro ya no está en revisión de la Asistente.");
    }

    const ahora = ahoraISO();

    return {
      cambios: {
        etapa: "magistrada",
        observaciones: "",
        revisadoAsistenteEn: ahora,
        revisadoAsistentePor: usuario(),
        enviadoMagistradaEn: ahora,
      },
      evento: evento("aprobacion"),
    };
  });
}
