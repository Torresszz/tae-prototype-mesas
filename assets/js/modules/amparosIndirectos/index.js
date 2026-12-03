// ============================================================
// MÓDULO PRINCIPAL - AMPAROS INDIRECTOS
// ============================================================

import { renderInicio } from "./inicio.js";

import {
  renderDetalleAmparo,
} from "./detalle.js";

import { getSession } from "../../auth.js";

// ============================================================
// VALIDAR ACCESO
// ============================================================

export function puedeAccederAmparosIndirectos() {
  const session = getSession();

  return session?.rol === "amparos-indirectos";
}

// ============================================================
// RENDERIZAR INICIO
// ============================================================

export function renderAmparosIndirectosInicio() {
  const host = document.getElementById("aiInicio");

  if (!host) return;

  if (!puedeAccederAmparosIndirectos()) {
    host.textContent =
      "No tienes permiso para acceder a este módulo.";

    return;
  }

  renderInicio({
    abrirDetalle: abrirDetalleAmparo,
  });
}

// ============================================================
// ABRIR DETALLE
// ============================================================

export function abrirDetalleAmparo(
  amparoId,
  opciones = {}
) {
  if (!puedeAccederAmparosIndirectos()) {
    return;
  }

  renderDetalleAmparo(amparoId, {
    ...opciones,

    alVolver: renderAmparosIndirectosInicio,
  });
}

// ============================================================
// ACTUALIZAR PANTALLA
// ============================================================

export function actualizarAmparosIndirectos() {
  if (document.getElementById("aiInicio")) {
    renderAmparosIndirectosInicio();
  }
}

// ============================================================
// INICIALIZACIÓN
// ============================================================

export function initAmparosIndirectos() {
  window.renderAmparosIndirectosInicio =
    renderAmparosIndirectosInicio;

  window.actualizarAmparosIndirectos =
    actualizarAmparosIndirectos;

  window.abrirDetalleAmparoIndirecto =
    abrirDetalleAmparo;
}