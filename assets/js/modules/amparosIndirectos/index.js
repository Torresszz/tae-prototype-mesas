// ============================================================
// MÓDULO PRINCIPAL - AMPAROS INDIRECTOS
// ============================================================

import { renderInicio } from "./inicio.js";

import {
  renderDetalleAmparo,
} from "./detalle.js";

import { getSession } from "../../auth.js";

import {
  cargarDatosPruebaIndirectos,
} from "./demo.js";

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
// CARGAR DATOS DE DEMOSTRACIÓN
// ============================================================

function ejecutarDemo() {

  if (!puedeAccederAmparosIndirectos()) {
    return;
  }

  try {

    const resultado =
      cargarDatosPruebaIndirectos();

    console.table(resultado);

    actualizarAmparosIndirectos();

    alert(
      "Datos de prueba cargados correctamente.\n\n" +

      `Casos nuevos: ${resultado.casosCreados}\n` +

      `Casos existentes: ${resultado.casosOmitidos}\n` +

      `Nuevas recepciones pendientes: ` +
      `${resultado.nuevosPendientesRecepcion}`
    );

    return resultado;

  } catch (error) {

    console.error(error);

    alert(
      error.message ||
      "No se pudieron cargar los datos de prueba."
    );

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

  // Herramienta temporal para desarrollo.

  window.cargarDemoIndirectos =
    ejecutarDemo;
}