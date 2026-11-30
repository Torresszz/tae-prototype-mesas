// =====================================================
// AVISOS DE OFICIOS NUEVOS EN ENVÍOS DEL TCC
// =====================================================

import { getData, saveData } from "../../storage.js";
import { createId } from "../../utils.js";

const KEY_AVISOS = "amparosDirectosEnviosTccAvisos";

function avisosActuales() {
  const datos = getData(KEY_AVISOS, []);
  return Array.isArray(datos) ? datos : [];
}

/**
 * Genera una notificación cuando Oficialía registra
 * un oficio vinculado a un amparo directo que ya fue
 * enviado al TCC.
 */
export function registrarAvisoOficioTcc(oficio) {
  if (!oficio?.amparoId) return;

  const seguimiento = getData("mesasAmparosSeguimiento", {});
  const seg = seguimiento[String(oficio.amparoId)];

  // Solo aplica a amparos directos enviados al TCC.
  if (!seg || seg.tipo !== "directo" || seg.etapa !== "resolucion") {
    return;
  }

  const avisos = avisosActuales();

  // Evitar avisos duplicados para el mismo oficio.
  if (avisos.some((a) => String(a.oficioId) === String(oficio.id))) {
    return;
  }

  avisos.unshift({
    id: createId(),
    oficioId: oficio.id,
    amparoId: oficio.amparoId,
    expediente: oficio.expediente || "",
    numeroOficio: oficio.numero || "Sin número",
    fecha: oficio.fecha || "",
    creadoEn: new Date().toISOString(),
    leida: false,
  });

  saveData(KEY_AVISOS, avisos);
}

/**
 * Notificaciones pendientes de leer.
 */
export function avisosPendientesEnviosTcc() {
  return avisosActuales().filter((a) => !a.leida);
}

/**
 * El aviso se elimina al marcarlo como leído.
 */
export function eliminarAvisoOficioTcc(id) {
  const avisos = avisosActuales().filter((a) => String(a.id) !== String(id));

  saveData(KEY_AVISOS, avisos);
}
