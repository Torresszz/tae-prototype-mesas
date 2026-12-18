// ============================================================
// SOLICITUDES DE NUEVO SINDICATO
// assets/js/modules/asistente/solicitudesStore.js
//
// Acuerdo -> comisión de personal -> actuaciones -> registro.
// Los archivos viven en el expediente registral del sindicato;
// aquí solo se guarda su documentoId. Todo se asienta en la
// bitácora del expediente.
// ============================================================

import { getData, saveData } from "../../storage.js";

import { getSession } from "../../auth.js";

import { createId } from "../../utils.js";

import {
  asegurarExpediente,
  agregarDocumentoExpediente,
  registrarMovimientoExpediente,
  crearSindicato,
  texto,
  ahoraISO,
} from "./store.js";

const KEY_SOLICITUDES = "solicitudesSindicato";

export const TIPO_NUEVO_SINDICATO = "nuevo-sindicato";

export const TIPOS_ACTUACION = [
  { clave: "notificacion", etiqueta: "Notificación al sindicato" },
  { clave: "requerimiento", etiqueta: "Requerimiento de documentos" },
  { clave: "verificacion", etiqueta: "Verificación de asamblea constitutiva" },
  { clave: "diligencia", etiqueta: "Diligencia / inspección" },
  { clave: "constancia", etiqueta: "Constancia" },
  { clave: "otra", etiqueta: "Otra actuación" },
];

export const ETAPAS = {
  acuerdo: "Falta acuerdo",
  comision: "Falta comisionar personal",
  actuaciones: "Falta elaborar actuaciones",
  listo: "Listo para registrar",
  concluida: "Sindicato registrado",
};

const FALTA = {
  acuerdo: "cargar el acuerdo",
  comision: "comisionar personal",
  actuaciones: "elaborar al menos una actuación",
};

export function etiquetaActuacion(clave) {
  return (
    TIPOS_ACTUACION.find((t) => t.clave === clave)?.etiqueta || clave || "—"
  );
}

function usuario() {
  const s = getSession() || {};

  return s.nombre || s.email || "Usuario";
}

function exigirAsistente() {
  if (getSession()?.rol !== "asistente") {
    throw new Error("Solo la Asistente puede realizar esta acción.");
  }
}

function mapa() {
  const datos = getData(KEY_SOLICITUDES, {});

  return datos && !Array.isArray(datos) ? datos : {};
}

function demandas() {
  const datos = getData("demandas", []);

  return Array.isArray(datos) ? datos : [];
}

const vacia = (demandaId) => ({
  demandaId,
  estado: "abierta",
  acuerdo: null,
  comision: [],
  actuaciones: [],
  sindicatoId: null,
});

// ------------------------------------------------------------
// CONSULTAS
// ------------------------------------------------------------

export function listarSolicitudes() {
  const guardadas = mapa();

  return demandas()
    .filter(
      (d) =>
        d.organo === "Registral" && d.tipoRegistral === TIPO_NUEVO_SINDICATO,
    )
    .map((demanda) => ({
      demanda,
      solicitud: { ...vacia(demanda.id), ...(guardadas[demanda.id] || {}) },
    }));
}

export function obtenerSolicitud(id) {
  return (
    listarSolicitudes().find((s) => String(s.demanda.id) === String(id)) || null
  );
}

export function etapaSolicitud(solicitud) {
  if (solicitud.estado === "concluida") return "concluida";

  if (!solicitud.acuerdo) return "acuerdo";

  if (!solicitud.comision.length) return "comision";

  if (!solicitud.actuaciones.length) return "actuaciones";

  return "listo";
}

export function contarAbiertas() {
  return listarSolicitudes().filter((s) => s.solicitud.estado !== "concluida")
    .length;
}

// ------------------------------------------------------------
// INTERNOS
// ------------------------------------------------------------

function guardar(id, solicitud) {
  const todas = mapa();

  todas[id] = solicitud;

  saveData(KEY_SOLICITUDES, todas);
}

function preparar(id) {
  exigirAsistente();

  const item = obtenerSolicitud(id);

  if (!item) throw new Error("No se encontró la solicitud.");

  if (item.solicitud.estado === "concluida") {
    throw new Error("La solicitud ya está concluida.");
  }

  return item;
}

function asentar(demanda, accion, detalle = "") {
  registrarMovimientoExpediente(
    demanda.actor,
    accion,
    `${demanda.expediente || ""}${detalle ? ` · ${detalle}` : ""}`,
    { registralId: demanda.id, folio: demanda.expediente },
  );
}

// ------------------------------------------------------------
// 1. ACUERDO
// ------------------------------------------------------------

export async function cargarAcuerdo(
  id,
  { titulo, notas = "", archivo = null } = {},
) {
  const { demanda, solicitud } = preparar(id);

  const nombre = texto(titulo);

  if (!nombre) throw new Error("Escribe el título del acuerdo.");

  if (!archivo && !solicitud.acuerdo) {
    throw new Error("Sube el documento del acuerdo.");
  }

  let documento = null;

  if (archivo) {
    const expediente = asegurarExpediente(demanda.actor);

    documento = await agregarDocumentoExpediente(expediente.id, {
      archivo,
      categoria: "acuerdo",
      descripcion: nombre,
      registralId: id,
    });
  }

  const acuerdo = {
    titulo: nombre,
    notas: texto(notas),
    documentoId: documento?.id || solicitud.acuerdo.documentoId,
    archivo: documento?.nombre || solicitud.acuerdo.archivo,
    fecha: ahoraISO(),
    por: usuario(),
  };

  guardar(id, { ...solicitud, acuerdo });

  asentar(
    demanda,
    solicitud.acuerdo
      ? "Acuerdo de nuevo sindicato actualizado"
      : "Acuerdo de nuevo sindicato elaborado",
    nombre,
  );

  return acuerdo;
}

// ------------------------------------------------------------
// 2. COMISIÓN DE PERSONAL
// ------------------------------------------------------------

export function comisionarPersonal(id, { nombre, encargo = "" } = {}) {
  const { demanda, solicitud } = preparar(id);

  const persona = texto(nombre);

  if (!persona) throw new Error("Escribe el nombre de la persona comisionada.");

  const comision = {
    id: createId(),
    nombre: persona,
    encargo: texto(encargo),
    fecha: ahoraISO(),
    por: usuario(),
  };

  guardar(id, { ...solicitud, comision: [...solicitud.comision, comision] });

  asentar(
    demanda,
    "Personal comisionado",
    `${persona}${comision.encargo ? ` · ${comision.encargo}` : ""}`,
  );

  return comision;
}

export function quitarComision(id, comisionId) {
  const { demanda, solicitud } = preparar(id);

  const quitada = solicitud.comision.find(
    (c) => String(c.id) === String(comisionId),
  );

  if (!quitada) return;

  guardar(id, {
    ...solicitud,
    comision: solicitud.comision.filter(
      (c) => String(c.id) !== String(comisionId),
    ),
  });

  asentar(demanda, "Comisión retirada", quitada.nombre);
}

// ------------------------------------------------------------
// 3. ACTUACIONES
// ------------------------------------------------------------

export async function agregarActuacion(
  id,
  { tipo = "otra", descripcion = "", fecha = "", archivo = null } = {},
) {
  const { demanda, solicitud } = preparar(id);

  const detalle = texto(descripcion);

  if (!detalle) throw new Error("Describe la actuación.");

  let documento = null;

  if (archivo) {
    const expediente = asegurarExpediente(demanda.actor);

    documento = await agregarDocumentoExpediente(expediente.id, {
      archivo,
      categoria: "actuacion",
      descripcion: `${etiquetaActuacion(tipo)}: ${detalle}`,
      fechaDocumento: fecha,
      registralId: id,
    });
  }

  const actuacion = {
    id: createId(),
    tipo,
    descripcion: detalle,
    fecha: texto(fecha) || ahoraISO().slice(0, 10),
    documentoId: documento?.id || null,
    archivo: documento?.nombre || "",
    por: usuario(),
  };

  guardar(id, {
    ...solicitud,
    actuaciones: [...solicitud.actuaciones, actuacion],
  });

  asentar(demanda, `Actuación: ${etiquetaActuacion(tipo)}`, detalle);

  return actuacion;
}

// ------------------------------------------------------------
// 4. CONCLUIR = REGISTRAR EL SINDICATO
// ------------------------------------------------------------

export function concluirSolicitud(id, { numeroExpediente = "" } = {}) {
  const { demanda, solicitud } = preparar(id);

  const etapa = etapaSolicitud(solicitud);

  if (etapa !== "listo") {
    throw new Error(`Aún falta ${FALTA[etapa]}.`);
  }

  const sindicato = crearSindicato({
    nombre: demanda.actor,
    numeroExpediente,
    origen: "solicitud",
    observaciones: `Solicitud ${demanda.expediente}`,
  });

  guardar(id, {
    ...solicitud,
    estado: "concluida",
    sindicatoId: sindicato.id,
    concluidaEn: ahoraISO(),
    concluidaPor: usuario(),
  });

  asentar(demanda, "Solicitud concluida: sindicato registrado");

  return sindicato;
}
