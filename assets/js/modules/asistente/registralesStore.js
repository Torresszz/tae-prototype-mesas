// ============================================================
// REGISTRALES: LÓGICA DE LA ASISTENTE
// assets/js/modules/asistente/registralesStore.js
//
// Comparte la llave "presidenciaRegistrales" con Presidencia.
//   en-asistente -> la Asistente lo revisa
//   observado    -> devuelto a la mesa de origen con observación
//   por-recibir  -> enviado a la Magistrada (sigue su trámite)
// Todo movimiento se asienta también en el expediente registral.
// ============================================================

import { getData, saveData } from "../../storage.js";

import { getSession } from "../../auth.js";

import { createId } from "../../utils.js";

import { mesaDeExpediente } from "../mesas/mesaUtils.js";

import { registrarMovimientoExpediente, texto, ahoraISO } from "./store.js";

export const KEY_REGISTRALES = "presidenciaRegistrales";

export const ESTADO_EN_ASISTENTE = "en-asistente";

export const ESTADO_OBSERVADO = "observado";

export const ESTADOS_ASISTENTE = [ESTADO_EN_ASISTENTE, ESTADO_OBSERVADO];

export const ETIQUETAS_ESTADO = {
  "en-asistente": "En revisión de la Asistente",
  observado: "Devuelto a la mesa",
  "por-recibir": "Con la Magistrada · por recibir",
  "por-acordar": "Con la Magistrada · por acordar",
  "en-firma": "Con la Magistrada · en firma",
  acordada: "Acordada",
};

function sesion() {
  return getSession() || {};
}

function usuario() {
  const s = sesion();

  return s.nombre || s.email || "Usuario";
}

function seguimientos() {
  const datos = getData(KEY_REGISTRALES, {});

  return datos && !Array.isArray(datos) ? datos : {};
}

function demandas() {
  const datos = getData("demandas", []);

  return Array.isArray(datos) ? datos : [];
}

// Mesa de origen con la regla existente (impares/pares/OJC-2021-).
export function mesaDeRegistral(demanda) {
  return mesaDeExpediente({
    numero: demanda.expediente,
    organo: demanda.organo,
    fecha: demanda.fecha,
    creadoEn: demanda.creadoEn,
  });
}

export function listarRegistrales() {
  const todos = seguimientos();

  return demandas()
    .filter(
      (demanda) =>
        demanda.organo === "Registral" &&
        demanda.tipoRegistral !== "nuevo-sindicato",
    )
    .map((demanda) => ({
      demanda,
      mesa: mesaDeRegistral(demanda),
      seguimiento: {
        estado: ESTADO_EN_ASISTENTE,
        historial: [],
        observaciones: [],
        ...(todos[demanda.id] || {}),
      },
    }));
}

export function obtenerRegistral(id) {
  return (
    listarRegistrales().find((r) => String(r.demanda.id) === String(id)) || null
  );
}

export function observacionPendiente(seguimiento) {
  return (
    [...(seguimiento?.observaciones || [])]
      .reverse()
      .find((o) => !o.atendidaEn) || null
  );
}

export function contarEnRevision() {
  return listarRegistrales().filter(
    (r) => r.seguimiento.estado === ESTADO_EN_ASISTENTE,
  ).length;
}

function escribir(item, cambios, accion, detalle = "") {
  const todos = seguimientos();

  const id = item.demanda.id;

  const actual = todos[id] || item.seguimiento;

  todos[id] = {
    ...actual,
    ...cambios,
    historial: [
      ...(actual.historial || []),
      { fecha: ahoraISO(), movimiento: accion, usuario: usuario() },
    ],
  };

  saveData(KEY_REGISTRALES, todos);

  registrarMovimientoExpediente(
    item.demanda.actor,
    accion,
    `${item.demanda.expediente || ""}${detalle ? ` · ${detalle}` : ""}`,
    { registralId: id, folio: item.demanda.expediente },
  );
}

function exigirAsistente() {
  if (sesion().rol !== "asistente") {
    throw new Error("Solo la Asistente puede realizar esta acción.");
  }
}

function enRevision(id) {
  const item = obtenerRegistral(id);

  if (!item || item.seguimiento.estado !== ESTADO_EN_ASISTENTE) {
    throw new Error("El registral ya no está en revisión de la Asistente.");
  }

  return item;
}

// OBSERVAR: regresa a la mesa de origen.
export function observarRegistral(id, observacion) {
  exigirAsistente();

  const item = enRevision(id);

  const textoObs = texto(observacion);

  if (!textoObs) throw new Error("Escribe la observación.");

  const nueva = {
    id: createId(),
    fecha: ahoraISO(),
    por: usuario(),
    mesa: item.mesa,
    texto: textoObs,
    atendidaEn: null,
    atendidaPor: null,
    respuesta: "",
  };

  escribir(
    item,
    {
      estado: ESTADO_OBSERVADO,
      mesaOrigen: item.mesa,
      observaciones: [...(item.seguimiento.observaciones || []), nueva],
    },
    `Observado y devuelto a la Mesa ${item.mesa}`,
    `Observación: ${textoObs}`,
  );
}

// SIN OBSERVACIONES: pasa a la siguiente fase (Magistrada).
export function enviarRegistralAMagistrada(id) {
  exigirAsistente();

  const item = enRevision(id);

  escribir(
    item,
    {
      estado: "por-recibir",
      revisadoAsistenteEn: ahoraISO(),
      revisadoAsistentePor: usuario(),
    },
    "Revisado por la Asistente y enviado a la Magistrada",
  );
}

// MESA: atiende la observación y regresa el registral a la Asistente.
export function atenderObservacionRegistral(id, respuesta) {
  const s = sesion();

  if (s.rol !== "mesa") {
    throw new Error("Solo la mesa de origen puede atender la observación.");
  }

  const item = obtenerRegistral(id);

  if (!item || item.seguimiento.estado !== ESTADO_OBSERVADO) {
    throw new Error("Este registral ya no tiene observaciones pendientes.");
  }

  if (s.mesa && Number(s.mesa) !== Number(item.mesa)) {
    throw new Error("Este registral corresponde a otra mesa.");
  }

  const textoResp = texto(respuesta);

  if (!textoResp) throw new Error("Escribe cómo se atendió la observación.");

  const observaciones = (item.seguimiento.observaciones || []).map(
    (o, i, todas) =>
      i === todas.length - 1
        ? {
            ...o,
            atendidaEn: ahoraISO(),
            atendidaPor: usuario(),
            respuesta: textoResp,
          }
        : o,
  );

  escribir(
    item,
    { estado: ESTADO_EN_ASISTENTE, observaciones },
    `Observación atendida por la Mesa ${item.mesa}; regresa a la Asistente`,
    `Respuesta: ${textoResp}`,
  );
}
