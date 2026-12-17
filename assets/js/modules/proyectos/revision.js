
// ============================================================
// REVISIÓN - PROYECTOS DE LAUDO
// assets/js/modules/proyectos/revision.js
// ============================================================

import { escapeHTML } from "../../utils.js";

import {
  obtenerProyecto,
  actualizarProyecto,
  ahoraISO,
} from "./store.js";

import {
  ESTADOS_REVISION,
  etiquetaCatalogo,
} from "./catalogos.js";

import {
  abrirObservacionesRevision,
} from "../../forms/proyectoForm.js";

const e = escapeHTML;

// ============================================================
// UTILIDADES
// ============================================================

function fecha(valor) {

  if (!valor) return "Sin registrar";

  const partes = String(valor)
    .slice(0, 10)
    .split("-");

  return partes.length === 3
    ? `${partes[2]}/${partes[1]}/${partes[0]}`
    : "—";

}

function campo(etiqueta, valor) {

  return `
    <div class="proyecto-detail-field">

      <span>${e(etiqueta)}</span>

      <strong>${e(valor || "Sin registrar")}</strong>

    </div>
  `;

}

// ============================================================
// VERIFICAR ESTADO DE REVISIÓN
// ============================================================

function estaEnRevision(proyecto) {

  const revision = proyecto.revision || {};

  return (
    revision.estado !== "revisado" &&
    Boolean(revision.fechaEnvio) &&
    !revision.fechaRevision &&
    proyecto.ubicacion === "magistrada"
  );

}

// ============================================================
// VALIDAR PROYECTO
// ============================================================

function validarProyecto(id) {

  const proyecto = obtenerProyecto(id);

  if (!proyecto) {

    throw new Error(
      "No se encontró el proyecto."
    );

  }

  if (proyecto.laudo?.fechaEmision) {

    throw new Error(
      "El laudo ya fue emitido."
    );

  }

  if (proyecto.revision?.estado === "revisado") {

    throw new Error(
      "El proyecto ya fue aprobado."
    );

  }

  return proyecto;

}

// ============================================================
// ENVIAR A REVISIÓN
// ============================================================

export function enviarProyectoRevision(id) {

  const proyecto = validarProyecto(id);

  if (estaEnRevision(proyecto)) {

    throw new Error(
      "El proyecto ya está en revisión."
    );

  }

  return actualizarProyecto(

    id,

    {
      ubicacion: "magistrada",

      revision: {
        estado: "pendiente",
        fechaEnvio: ahoraISO(),
        fechaRevision: null,
      },
    },

    "Proyecto enviado a revisión",

    "Se turnó el proyecto de laudo a la Magistrada para su revisión."

  );

}

// ============================================================
// APROBAR PROYECTO
// ============================================================

export function aprobarProyecto(id) {

  const proyecto = validarProyecto(id);

  if (!estaEnRevision(proyecto)) {

    throw new Error(
      "Primero debes enviar el proyecto a revisión."
    );

  }

  return actualizarProyecto(

    id,

    {
      ubicacion: "repisa",

      revision: {
        estado: "revisado",
        fechaRevision: ahoraISO(),
      },
    },

    "Proyecto aprobado",

    "Se registró la aprobación del proyecto de laudo. Queda habilitada su emisión."

  );

}

// ============================================================
// REGRESAR PROYECTO CON OBSERVACIONES
// ============================================================

export function regresarProyecto(id, observaciones) {

  const proyecto = validarProyecto(id);

  const comentario = String(
    observaciones || ""
  ).trim();

  if (!estaEnRevision(proyecto)) {

    throw new Error(
      "El proyecto no se encuentra en revisión."
    );

  }

  if (!comentario) {

    throw new Error(
      "Captura las observaciones de la revisión."
    );

  }

  return actualizarProyecto(

    id,

    {
      ubicacion: "repisa",

      revision: {
        estado: "pendiente",
        fechaRevision: ahoraISO(),
        observaciones: comentario,
      },
    },

    "Proyecto regresado con observaciones",

    comentario

  );

}

// ============================================================
// RENDERIZAR PANEL DE REVISIÓN
// ============================================================

export function renderRevisionProyecto(proyecto) {

  const revision = proyecto.revision || {};

  const revisado =
    revision.estado === "revisado";

  const enRevision =
    estaEnRevision(proyecto);

  const emitido =
    Boolean(proyecto.laudo?.fechaEmision);

  const estado = etiquetaCatalogo(
    ESTADOS_REVISION,
    revision.estado || "pendiente"
  );

  return `

    <!-- INFORMACIÓN DE REVISIÓN -->

    <section class="proyecto-detail-section">

      <div class="proyecto-revision-header">

        <div>

          <h2>Revisión de Presidencia</h2>

          <p>
            Seguimiento de la revisión y aprobación
            del proyecto de laudo.
          </p>

        </div>

        <span class="proyecto-status ${
          revisado
            ? "proyecto-status-actuaria"
            : "proyecto-status-pending"
        }">

          ${e(estado)}

        </span>

      </div>

      <div class="proyecto-detail-grid">

        ${campo(
          "Fecha de envío",
          fecha(revision.fechaEnvio)
        )}

        ${campo(
          "Fecha de revisión",
          fecha(revision.fechaRevision)
        )}

        ${campo(
          "Autoridad revisora",
          "Magistrada"
        )}

        ${campo(
          "Situación actual",

          emitido
            ? "Laudo emitido"
            : revisado
              ? "Proyecto aprobado"
              : enRevision
                ? "En espera de revisión"
                : revision.fechaRevision
                  ? "Regresado con observaciones"
                  : "Pendiente de envío"
        )}

      </div>

    </section>

    <!-- OBSERVACIONES -->

    <section class="proyecto-detail-section">

      <h2>Observaciones de revisión</h2>

      ${
        revision.observaciones

          ? `

            <div class="proyecto-revision-observaciones">

              ${e(revision.observaciones)}

            </div>

          `

          : `

            <p class="proyecto-revision-muted">

              No existen observaciones registradas.

            </p>

          `
      }

    </section>

    <!-- ESTADO Y ACCIONES -->

    ${
      revisado

        ? `

          <div class="proyecto-revision-notice">

            <i class="fa-solid fa-circle-check"></i>

            Proyecto aprobado.

            ${
              emitido
                ? "El laudo ya fue emitido."
                : "Se puede continuar con la emisión del laudo."
            }

          </div>

        `

        : emitido

          ? ""

          : `

            <div class="proyecto-detail-actions">

              ${
                enRevision

                  ? `

                    <button
                      type="button"
                      class="mesas-secondary-btn"
                      id="proyectoRegresarRevision"
                    >

                      Regresar con observaciones

                    </button>

                    <button
                      type="button"
                      class="mesas-primary-btn"
                      id="proyectoAprobarRevision"
                    >

                      <i class="fa-solid fa-check"></i>

                      Aprobar proyecto

                    </button>

                  `

                  : `

                    <button
                      type="button"
                      class="mesas-primary-btn"
                      id="proyectoEnviarRevision"
                    >

                      <i class="fa-solid fa-paper-plane"></i>

                      ${
                        revision.fechaRevision
                          ? "Volver a enviar a la Magistrada"
                          : "Enviar a la Magistrada"
                      }

                    </button>

                  `
              }

            </div>

          `
    }

  `;

}

// ============================================================
// CONFIGURAR EVENTOS DE REVISIÓN
// ============================================================

export function configurarRevisionProyecto(
  host,
  proyecto,
  alActualizar
) {

  if (!host || !proyecto) return;

  const enviar = host.querySelector(
    "#proyectoEnviarRevision"
  );

  const aprobar = host.querySelector(
    "#proyectoAprobarRevision"
  );

  const regresar = host.querySelector(
    "#proyectoRegresarRevision"
  );

  // ========================================================
  // ENVIAR A REVISIÓN
  // ========================================================

  if (enviar) {

    enviar.onclick = () => {

      const confirmado = window.confirm(
        "¿Enviar el proyecto a revisión de la Magistrada?"
      );

      if (!confirmado) return;

      try {

        enviarProyectoRevision(proyecto.id);

      } catch (error) {

        alert(error.message);

        return;

      }

      alActualizar?.();

    };

  }

  // ========================================================
  // APROBAR PROYECTO
  // ========================================================

  if (aprobar) {

    aprobar.onclick = () => {

      const confirmado = window.confirm(
        "¿Confirmas la aprobación del proyecto de laudo?"
      );

      if (!confirmado) return;

      try {

        aprobarProyecto(proyecto.id);

      } catch (error) {

        alert(error.message);

        return;

      }

      alActualizar?.();

    };

  }

  // ========================================================
  // REGRESAR CON OBSERVACIONES
  // ========================================================

  if (regresar) {

    regresar.onclick = () => {

      abrirObservacionesRevision(

        proyecto,

        observaciones => {

          regresarProyecto(
            proyecto.id,
            observaciones
          );

        },

        alActualizar

      );

    };

  }

}
