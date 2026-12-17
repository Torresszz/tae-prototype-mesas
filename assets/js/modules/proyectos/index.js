
// ============================================================
// MÓDULO DE PROYECTOS DE LAUDO
// ============================================================

import {
  renderProyectosInicio,
} from "./inicio.js";

import {
  renderProyectosPresidencia,
} from "./presidencia.js";

import {
  renderProyectosAclaraciones,
} from "./aclaraciones.js";

import {
  renderDetalleProyecto,
} from "./detalle.js";

// ============================================================
// LISTADO Y NAVEGACIÓN DE ACLARACIONES
// ============================================================

function abrirListadoAclaraciones() {

  renderProyectosAclaraciones(id => {

    renderDetalleProyecto(id, {

      hostId: "proyectosAclaraciones",

      pestana: "aclaraciones",

      etiquetaVolver: "Volver a Aclaraciones",

      alVolver: abrirListadoAclaraciones,

    });

  });

}

// ============================================================
// INICIALIZAR MÓDULO
// ============================================================

export function initProyectos() {

  // INICIO

  if (document.getElementById("proyectosInicio")) {

    renderProyectosInicio();

  }

  // PRESIDENCIA

  if (document.getElementById("proyectosPresidencia")) {

    renderProyectosPresidencia();

  }

  // ACLARACIONES

  if (document.getElementById("proyectosAclaraciones")) {

    abrirListadoAclaraciones();

  }

}
