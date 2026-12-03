// ============================================================
// FIRMA DE INFORMES - AMPAROS INDIRECTOS
// ============================================================

import { getSession } from "../../auth.js";

import {
  KEYS,
  obtenerDetalleAmparo,
  actualizarRegistro,
  registrarMovimiento,
  mismoId,
  ahoraISO,
} from "./store.js";

import {
  TIPOS_INFORME,
  etiquetaCatalogo,
} from "./catalogos.js";

import {
  obtenerResolucionActual,
} from "./estados.js";

// ============================================================
// VALIDAR ENVÍO A FIRMA
// ============================================================

export function validarEnvioFirma(detalle, informe) {
  if (!detalle || !informe) {
    return {
      ok: false,
      error: "No se encontró el informe.",
    };
  }

  if (detalle.amparo.archivadoEn) {
    return {
      ok: false,
      error: "El amparo está archivado.",
    };
  }

  if (obtenerResolucionActual(detalle.resoluciones)) {
    return {
      ok: false,
      error: "El amparo ya tiene una resolución registrada.",
    };
  }

  if (informe.estado !== "borrador") {
    return {
      ok: false,
      error: "El informe no está disponible para envío.",
    };
  }

  if (!informe.fundamentos?.trim() || !informe.sentido) {
    return {
      ok: false,
      error: "Completa la información del informe.",
    };
  }

  const documento = detalle.documentos.find(
    item =>
      mismoId(item.id, informe.documentoId) &&
      mismoId(item.informeId, informe.id)
  );

  if (!documento || !documento.dataUrl) {
    return {
      ok: false,
      error: "Primero debes adjuntar el documento del informe.",
    };
  }

  return {
    ok: true,
    documento,
  };
}

// ============================================================
// ENVIAR INFORME A PRESIDENCIA
// ============================================================

export function enviarInformeAFirma(amparoId, informeId) {
  const session = getSession();

  if (session?.rol !== "amparos-indirectos") {
    throw new Error(
      "No tienes permiso para enviar informes a firma."
    );
  }

  const detalle = obtenerDetalleAmparo(amparoId);

  const informe = detalle?.informes.find(
    item => mismoId(item.id, informeId)
  );

  const validacion = validarEnvioFirma(
    detalle,
    informe
  );

  if (!validacion.ok) {
    throw new Error(validacion.error);
  }

  const fecha = ahoraISO();

  const usuario =
    session.nombre || "Amparos Indirectos";

  const respaldo = [
    KEYS.informes,
    KEYS.bitacora,
  ].map(clave => ({
    clave,
    valor: localStorage.getItem(clave),
  }));

  try {
    const actualizado = actualizarRegistro(
      "informes",
      informe.id,
      {
        estado: "en-firma",

        enviadoFirmaEn: fecha,

        enviadoFirmaPor: usuario,

        documentoEnviadoId: validacion.documento.id,

        fechaFirma: null,

        firmadoPor: null,
      }
    );

    registrarMovimiento(
      amparoId,

      "Informe enviado a firma",

      `${etiquetaCatalogo(
        TIPOS_INFORME,
        informe.tipo
      )} enviado a Presidencia.`,

      {
        informeId: informe.id,

        documentoId: validacion.documento.id,
      }
    );

    return actualizado;

  } catch (error) {
    respaldo.forEach(({ clave, valor }) => {
      try {
        if (valor === null) {
          localStorage.removeItem(clave);
        } else {
          localStorage.setItem(clave, valor);
        }
      } catch (errorRestauracion) {
        console.error(errorRestauracion);
      }
    });

    throw error;
  }
}