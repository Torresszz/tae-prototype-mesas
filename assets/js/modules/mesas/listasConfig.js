// ============================================================
// LISTAS DE ACUERDOS: QUÉ ACUERDOS SE PUBLICAN (lo decide el Administrador)
// assets/js/modules/mesas/listasConfig.js
//
// El Administrador ve, por mesa, los acuerdos firmados que van a
// salir en la siguiente lista y desmarca los que NO deben publicarse.
// Todo empieza marcado. El formato del PDF (columnas) no cambia.
//
// localStorage "mesasListasExcluidos" = {
//   "<fuente>:<clave>:<firmadoEn>": { mesa, expediente, excluidoEn, excluidoPor }
// }
// La llave incluye la fecha de firma: si el mismo expediente tiene
// después otro acuerdo, ese nuevo acuerdo sí se publica.
//
// ⚠️ Un acuerdo desmarcado no se publica y tampoco se da por listado:
// si el Administrador lo vuelve a marcar, sale en la siguiente lista.
// ============================================================

import { getData, saveData } from "../../storage.js";
import { getSession } from "../../auth.js";

const KEY_EXCLUIDOS = "mesasListasExcluidos";

export const MESAS_CON_LISTA = [1, 2, 3];

// Columnas del PDF, en orden (siempre todas).
export const COLUMNAS_LISTA = ["expediente", "actor", "demandado", "acuerdo"];

export const ETIQUETAS_FUENTE = {
  demanda: "Demanda (radicación)",
  seguimiento: "Acuerdo del expediente / audiencia",
  promocion: "Promoción",
  calificacion: "Calificación",
  exhorto: "Exhorto",
};

export function claveAcuerdo(pendiente) {
  return `${pendiente.fuente}:${pendiente.clave}:${pendiente.firmadoEn || ""}`;
}

function leer() {
  const datos = getData(KEY_EXCLUIDOS, {});

  return datos && typeof datos === "object" && !Array.isArray(datos) ? datos : {};
}

export function acuerdoExcluido(pendiente) {
  return Boolean(leer()[claveAcuerdo(pendiente)]);
}

export function marcarPublicacion(pendiente, mesa, publicar) {
  const datos = leer();
  const clave = claveAcuerdo(pendiente);

  if (publicar) {
    delete datos[clave];
  } else {
    const sesion = getSession();

    datos[clave] = {
      mesa: Number(mesa),
      expediente: pendiente.expediente,
      excluidoEn: new Date().toISOString(),
      excluidoPor: sesion?.nombre || sesion?.email || "Administrador",
    };
  }

  saveData(KEY_EXCLUIDOS, datos);
}

export function publicarTodos(mesa) {
  const datos = leer();

  Object.keys(datos).forEach((clave) => {
    if (Number(datos[clave]?.mesa) === Number(mesa)) delete datos[clave];
  });

  saveData(KEY_EXCLUIDOS, datos);
}
