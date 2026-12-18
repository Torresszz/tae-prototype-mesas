// ============================================================
// FIRMA DE INFORMES - AMPAROS INDIRECTOS
// ============================================================

import { getSession, canSign } from "../../auth.js";

import {
  KEYS,
  obtenerDetalleAmparo,
  actualizarRegistro,
  crearRegistro,
  listarInformes,
  registrarMovimiento,
  mismoId,
  ahoraISO,
} from "./store.js";

import { TIPOS_INFORME, etiquetaCatalogo } from "./catalogos.js";

import { obtenerResolucionActual } from "./estados.js";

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
    (item) =>
      mismoId(item.id, informe.documentoId) &&
      mismoId(item.informeId, informe.id),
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
    throw new Error("No tienes permiso para enviar informes a firma.");
  }

  const detalle = obtenerDetalleAmparo(amparoId);

  const informe = detalle?.informes.find((item) => mismoId(item.id, informeId));

  const validacion = validarEnvioFirma(detalle, informe);

  if (!validacion.ok) {
    throw new Error(validacion.error);
  }

  const fecha = ahoraISO();

  const usuario = session.nombre || "Amparos Indirectos";

  const respaldo = [KEYS.informes, KEYS.bitacora].map((clave) => ({
    clave,
    valor: localStorage.getItem(clave),
  }));

  const ultimoRechazo = (informe.rechazos || []).at(-1);

  const cambioArchivo =
    ultimoRechazo?.documentoId &&
    !mismoId(ultimoRechazo.documentoId, validacion.documento.id)
      ? {
          de:
            detalle.documentos.find((d) =>
              mismoId(d.id, ultimoRechazo.documentoId),
            )?.nombre || "",
          a: validacion.documento.nombre,
          en: fecha,
          por: usuario,
        }
      : null;

  try {
    const actualizado = actualizarRegistro("informes", informe.id, {
      estado: "en-firma",
      enviadoFirmaEn: fecha,
      enviadoFirmaPor: usuario,
      documentoEnviadoId: validacion.documento.id,
      fechaFirma: null,
      firmadoPor: null,
      rechazoObservacion: null,
      cambioArchivo,
      vistoBueno: false,
      vistoBuenoEn: null,
      vistoBuenoPor: null,
      rechazoObservacion: null,
    });

    registrarMovimiento(
      amparoId,

      "Informe enviado a firma",

      `${etiquetaCatalogo(TIPOS_INFORME, informe.tipo)} enviado a Presidencia.`,

      {
        informeId: informe.id,

        documentoId: validacion.documento.id,
      },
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

// ============================================================
// LADO DE LA MAGISTRADA: AUTORIZAR O RECHAZAR INFORMES
// ============================================================

export function informesPorFirmar() {
  return listarInformes()
    .filter((informe) => informe.estado === "en-firma")
    .sort((a, b) =>
      String(a.enviadoFirmaEn).localeCompare(String(b.enviadoFirmaEn)),
    );
}

function exigirMagistrada() {
  if (!canSign()) {
    throw new Error("Solo la Magistrada puede autorizar o rechazar informes.");
  }
}

function respaldar(claves) {
  return claves.map((clave) => ({ clave, valor: localStorage.getItem(clave) }));
}

function restaurar(respaldo) {
  respaldo.forEach(({ clave, valor }) => {
    try {
      if (valor === null) localStorage.removeItem(clave);
      else localStorage.setItem(clave, valor);
    } catch (err) {
      console.error(err);
    }
  });
}

function contexto(amparoId, informeId) {
  const detalle = obtenerDetalleAmparo(amparoId);

  const informe = detalle?.informes.find((i) => mismoId(i.id, informeId));

  if (!detalle || !informe || informe.estado !== "en-firma") {
    throw new Error("El informe ya no está en firma.");
  }

  return { detalle, informe };
}

// AUTORIZAR: queda firmado (regresa a Indirectos listo para presentarse).
export function autorizarInforme(amparoId, informeId) {
  exigirMagistrada();

  const { detalle, informe } = contexto(amparoId, informeId);

  const enviado = detalle.documentos.find(
    (d) => mismoId(d.id, informe.documentoEnviadoId) && d.dataUrl,
  );

  if (!enviado) {
    throw new Error("No se encontró el documento enviado a firma.");
  }

  const fecha = ahoraISO();

  const usuario = getSession()?.nombre || "Magistrada";

  const respaldo = respaldar([KEYS.informes, KEYS.documentos, KEYS.bitacora]);

  try {
    // Misma mecánica que "registrar informe firmado": nueva versión "firmado".
    const firmado = crearRegistro("documentos", {
      amparoId,
      informeId: informe.id,
      cumplimientoId: null,
      etapa: "informes",
      tipo: "informe",
      tipoInforme: informe.tipo,
      version: "firmado",
      nombre: enviado.nombre,
      extension: enviado.extension,
      mimeType: enviado.mimeType,
      tamano: enviado.tamano,
      dataUrl: enviado.dataUrl,
      reemplazaDocumentoId: enviado.id,
    });

    const actualizado = actualizarRegistro("informes", informe.id, {
      estado: "firmado",
      documentoId: firmado.id,
      documentoFirmadoId: firmado.id,
      fechaFirma: fecha,
      firmadoPor: usuario,
      origenFirma: "presidencia",
    });

    registrarMovimiento(
      amparoId,
      "Informe autorizado y firmado",
      `Informe ${informe.tipo} autorizado por ${usuario}.`,
      { informeId: informe.id, documentoId: firmado.id },
    );

    return actualizado;
  } catch (error) {
    restaurar(respaldo);

    throw error;
  }
}

// RECHAZAR: regresa a "borrador" (etapa anterior) con observación.
export function rechazarInforme(amparoId, informeId, observacion) {
  exigirMagistrada();

  const texto = String(observacion || "").trim();

  if (!texto) {
    throw new Error("Escribe la observación del rechazo.");
  }

  const { informe } = contexto(amparoId, informeId);

  const fecha = ahoraISO();

  const usuario = getSession()?.nombre || "Magistrada";

  const respaldo = respaldar([KEYS.informes, KEYS.bitacora]);

  try {
    const actualizado = actualizarRegistro("informes", informe.id, {
      estado: "borrador",

      rechazoObservacion: texto,
      rechazadoEn: fecha,
      rechazadoPor: usuario,

      rechazos: [
        ...(informe.rechazos || []),
        {
          fecha,
          por: usuario,
          observacion: texto,
          documentoId: informe.documentoEnviadoId || null,
        },
      ],

      enviadoFirmaEn: null,
      enviadoFirmaPor: null,
    });

    registrarMovimiento(
      amparoId,
      "Informe rechazado",
      `Informe ${informe.tipo} rechazado por ${usuario}. Observación: ${texto}`,
      { informeId: informe.id },
    );

    return actualizado;
  } catch (error) {
    restaurar(respaldo);

    throw error;
  }
}
