// ============================================================
// DETALLE DEL AMPARO INDIRECTO
// assets/js/modules/amparosIndirectos/detalle.js
// ============================================================

import { getSession } from "../../auth.js";

import {
  escapeHTML,
  formatDateTime,
} from "../../utils.js";

import {
  obtenerDetalleAmparo,
} from "./store.js";

import {
  abrirCaratulaIndirectos,
} from "./caratulaIndirectos.js";

import {
  determinarEstadoAmparo,
  etiquetaEstadoAmparo,
  claseEstado,
} from "./estados.js";

import {
  renderPanelLocalizacion,
  configurarLocalizacion,
} from "./localizacion.js";

import {
  renderPanelInformes,
  configurarInformes,
} from "./informes.js";

import {
  renderPanelResoluciones,
  configurarResoluciones,
} from "./resoluciones.js";

import {
  renderPanelCumplimientos,
  configurarCumplimientos,
} from "./cumplimientos.js";

import {
  renderPanelDocumentos,
  configurarDocumentos,
} from "./documentos.js";

const e = escapeHTML;

// ============================================================
// PESTAÑAS DEL DETALLE
// ============================================================

const PESTANAS = [
  {
    clave: "datos",
    etiqueta: "Datos generales",
    icono: "fa-id-card",
  },
  {
    clave: "localizacion",
    etiqueta: "Localización",
    icono: "fa-location-dot",
  },
  {
    clave: "informes",
    etiqueta: "Informes",
    icono: "fa-file-lines",
  },
  {
    clave: "resolucion",
    etiqueta: "Resolución",
    icono: "fa-scale-balanced",
  },
  {
    clave: "cumplimientos",
    etiqueta: "Cumplimientos",
    icono: "fa-clipboard-check",
  },
  {
    clave: "documentos",
    etiqueta: "Documentos",
    icono: "fa-folder-open",
  },
  {
    clave: "bitacora",
    etiqueta: "Bitácora",
    icono: "fa-clock-rotate-left",
  },
];

// ============================================================
// FUNCIONES AUXILIARES
// ============================================================

function fecha(valor) {
  return valor
    ? formatDateTime(valor)
    : "—";
}

function campo(etiqueta, valor, completo = false) {
  return `
    <div class="ai-detail-field ${
      completo ? "ai-detail-field-full" : ""
    }">

      <span>${e(etiqueta)}</span>

      <strong>${e(valor || "—")}</strong>

    </div>
  `;
}

function estadoVisual(clave, etiqueta) {
  return `
    <span class="ai-status ${e(claseEstado(clave))}">

      ${e(etiqueta)}

    </span>
  `;
}

function vacio(titulo, descripcion = "") {
  return `
    <div class="ai-detail-empty">

      <i class="fa-regular fa-folder-open"></i>

      <strong>${e(titulo)}</strong>

      ${descripcion
        ? `<p>${e(descripcion)}</p>`
        : ""}

    </div>
  `;
}

function seccion(titulo, descripcion, contenido) {
  return `
    <section class="ai-detail-section">

      <header class="ai-detail-section-header">

        <h2>${e(titulo)}</h2>

        ${descripcion
          ? `<p>${e(descripcion)}</p>`
          : ""}

      </header>

      <div class="ai-detail-section-body">

        ${contenido}

      </div>

    </section>
  `;
}

// ============================================================
// NAVEGACIÓN
// ============================================================

function volver(opciones = {}) {

  if (typeof opciones.alVolver === "function") {

    opciones.alVolver();

    return;
  }

  document.querySelector(
    '[data-page="mesas-amparos-indirectos"]'
  )?.click();
}

function irRecepcion(opciones = {}) {

  if (typeof opciones.irRecepcion === "function") {

    opciones.irRecepcion();

    return;
  }

  volver(opciones);
}

// ============================================================
// RENDER PRINCIPAL DEL DETALLE
// ============================================================

export function renderDetalleAmparo(
  amparoId,
  opciones = {}
) {

  const host = document.getElementById("aiInicio");

  if (!host) return;

  // VALIDAR ACCESO

  if (getSession()?.rol !== "amparos-indirectos") {

    host.textContent =
      "No tienes permiso para acceder a este módulo.";

    return;
  }

  // OBTENER INFORMACIÓN DEL AMPARO

  const detalle = obtenerDetalleAmparo(amparoId);

  const textoVolver =
    opciones.textoVolver || "Volver a Inicio";

  if (!detalle) {

    host.innerHTML = `

      ${vacio(
        "Amparo no encontrado",
        "No se encontró el registro solicitado."
      )}

      <button
        type="button"
        class="mesas-secondary-btn"
        id="aiVolverDetalle"
      >

        <i class="fa-solid fa-arrow-left"></i>

        ${e(textoVolver)}

      </button>
    `;

    host.querySelector(
      "#aiVolverDetalle"
    ).onclick = () => volver(opciones);

    return;
  }

  const { amparo } = detalle;

  const estado = determinarEstadoAmparo(detalle);

  // DETERMINAR PESTAÑA INICIAL

  let pestanaActiva = PESTANAS.some(
    item => item.clave === opciones.pestana
  )
    ? opciones.pestana
    : "datos";

  // ========================================================
  // ESTRUCTURA GENERAL DEL DETALLE
  // ========================================================

  host.innerHTML = `

    <div class="ai-detail">

      <!-- NAVEGACIÓN SUPERIOR -->

      <div class="ai-detail-navigation">

        <button
          type="button"
          class="mesas-secondary-btn"
          id="aiVolverDetalle"
        >

          <i class="fa-solid fa-arrow-left"></i>

          ${e(textoVolver)}

        </button>

        <span>

          Amparos Indirectos / Detalle

        </span>

      </div>

      <!-- ENCABEZADO DEL AMPARO -->

      <section class="ai-detail-header">

        <div>

          <span class="mesas-mini-eyebrow">

            Seguimiento del amparo

          </span>

          <h2>

            Amparo ${e(amparo.numeroAmparo)}

          </h2>

          <p>

            ${e(amparo.juzgado)}

          </p>

        </div>

        <div class="ai-detail-header-actions">

  ${estadoVisual(estado, etiquetaEstadoAmparo(estado))}

  <button
    type="button"
    class="mesas-primary-btn"
    id="aiGenerarCaratula"
  >
    <i class="fa-solid fa-file-lines"></i>
    Generar carátula
  </button>

</div>

<div class="ai-detail-summary">

          ${campo(
            "Expediente laboral",
            amparo.expedienteLaboral
          )}

          ${campo(
            "Quejoso",
            amparo.quejoso
          )}

          ${campo(
            "Responsable",
            amparo.responsable
          )}

          ${campo(
            "Notificación",
            fecha(amparo.fechaNotificacion)
          )}

        </div>

      </section>

      <!-- PESTAÑAS -->

      <div
        class="ai-detail-tabs"
        role="tablist"
        aria-label="Apartados del amparo"
      >

        ${PESTANAS.map(item => `

          <button
            type="button"
            role="tab"
            class="ai-detail-tab"
            data-ai-tab="${e(item.clave)}"
            id="aiTab-${e(item.clave)}"
            aria-controls="aiDetalleContenido"
            aria-selected="false"
          >

            <i class="fa-solid ${e(item.icono)}"></i>

            ${e(item.etiqueta)}

          </button>

        `).join("")}

      </div>

      <!-- CONTENIDO DE LA PESTAÑA -->

      <div
        id="aiDetalleContenido"
        class="ai-detail-content"
        role="tabpanel"
      ></div>

    </div>
  `;

  // ========================================================
  // VOLVER A RENDERIZAR EL DETALLE
  // ========================================================

  function recargarDetalle(pestana, cambios = {}) {

    renderDetalleAmparo(amparoId, {

      ...opciones,

      ...cambios,

      pestana,

    });

  }

  // ========================================================
  // ACTUALIZAR PESTAÑA ACTIVA
  // ========================================================

  function actualizarPestana() {

    // ACTUALIZAR BOTONES DE NAVEGACIÓN

    host.querySelectorAll(
      "[data-ai-tab]"
    ).forEach(btn => {

      const activo =
        btn.dataset.aiTab === pestanaActiva;

      btn.classList.toggle(
        "active",
        activo
      );

      btn.setAttribute(
        "aria-selected",
        String(activo)
      );

    });

    // CONSULTAR DATOS ACTUALIZADOS

    const datosActuales =
      obtenerDetalleAmparo(amparoId);

    const contenido = host.querySelector(
      "#aiDetalleContenido"
    );

    if (!contenido) return;

    if (!datosActuales) {

      contenido.innerHTML = vacio(

        "Amparo no encontrado",

        "El registro ya no está disponible."

      );

      return;
    }

    contenido.setAttribute(
      "aria-labelledby",
      `aiTab-${pestanaActiva}`
    );

    // RENDERIZAR CONTENIDO

    contenido.innerHTML = renderContenido(

      pestanaActiva,

      datosActuales,

      opciones

    );

    // ======================================================
    // LOCALIZACIÓN
    // ======================================================

    if (pestanaActiva === "localizacion") {

      configurarLocalizacion(

        contenido,

        datosActuales,

        (cumplimientoId) => {

          recargarDetalle(

            "localizacion",

            { cumplimientoId }

          );

        }

      );

    }

    // ======================================================
    // INFORMES
    // ======================================================

    if (pestanaActiva === "informes") {

      configurarInformes(

        contenido,

        datosActuales,

        // ACTUALIZAR INFORMES

        () => {

          recargarDetalle("informes");

        },

        // ABRIR DOCUMENTOS DEL INFORME

        (informeId) => {

          recargarDetalle(

            "documentos",

            { informeId }

          );

        }

      );

    }

    // ======================================================
    // RESOLUCIONES
    // ======================================================

    if (pestanaActiva === "resolucion") {

      configurarResoluciones(

        contenido,

        datosActuales,

        () => {

          recargarDetalle("resolucion");

        }

      );

    }

    // ======================================================
    // CUMPLIMIENTOS
    // ======================================================

    if (pestanaActiva === "cumplimientos") {

      configurarCumplimientos(

        contenido,

        datosActuales,

        // ACTUALIZAR CUMPLIMIENTO

        (cumplimientoId) => {

          recargarDetalle(

            "cumplimientos",

            { cumplimientoId }

          );

        },

        // LOCALIZAR EXPEDIENTE DEL REQUERIMIENTO

        (cumplimientoId) => {

          recargarDetalle(

            "localizacion",

            { cumplimientoId }

          );

        },

        // REGRESAR A RECEPCIÓN

        () => irRecepcion(opciones)

      );

    }

    // ======================================================
    // DOCUMENTOS
    // ======================================================

    if (pestanaActiva === "documentos") {

      configurarDocumentos(

        contenido,

        datosActuales,

        (informeId) => {

          recargarDetalle(

            "documentos",

            {
              informeId:
                informeId ?? opciones.informeId
            }

          );

        }

      );

    }

  }

  // ========================================================
  // EVENTO DEL BOTÓN VOLVER
  // ========================================================

 host.querySelector("#aiVolverDetalle").onclick = () =>
  opciones.alVolver?.();

const botonCaratula = host.querySelector(
  "#aiGenerarCaratula"
);

if (botonCaratula) {

  botonCaratula.onclick = () => {

    abrirCaratulaIndirectos(amparoId);

  };

}

  // ========================================================
  // EVENTOS DE LAS PESTAÑAS
  // ========================================================

  host.querySelectorAll(
    "[data-ai-tab]"
  ).forEach(btn => {

    btn.onclick = () => {

      pestanaActiva = btn.dataset.aiTab;

      actualizarPestana();

    };

  });

  // RENDERIZAR PESTAÑA INICIAL

  actualizarPestana();

  window.scrollTo(0, 0);
}

// ============================================================
// DISTRIBUCIÓN DEL CONTENIDO
// ============================================================

function renderContenido(
  pestana,
  detalle,
  opciones = {}
) {

  switch (pestana) {

    // DATOS GENERALES

    case "datos":

      return renderDatosGenerales(
        detalle
      );

    // LOCALIZACIÓN

    case "localizacion":

      return renderPanelLocalizacion(

        detalle,

        opciones

      );

    // INFORMES

    case "informes":

      return renderPanelInformes(

        detalle,

        opciones

      );

    // RESOLUCIONES

    case "resolucion":

      return renderPanelResoluciones(

        detalle

      );

    // CUMPLIMIENTOS

    case "cumplimientos":

      return renderPanelCumplimientos(

        detalle,

        opciones

      );

    // DOCUMENTOS

    case "documentos":

      return renderPanelDocumentos(

        detalle,

        opciones

      );

    // BITÁCORA

    case "bitacora":

      return renderBitacora(
        detalle
      );

    // PREDETERMINADO

    default:

      return renderDatosGenerales(
        detalle
      );

  }
}

// ============================================================
// DATOS GENERALES DEL AMPARO
// ============================================================

function renderDatosGenerales(detalle) {

  const { amparo, recepciones } = detalle;

  return `

    ${seccion(

      "Información general",

      "Datos de identificación del amparo.",

      `

        <div class="ai-detail-grid">

          ${campo(
            "Número de amparo",
            amparo.numeroAmparo
          )}

          ${campo(
            "Juzgado de Distrito",
            amparo.juzgado
          )}

          ${campo(
            "Expediente laboral",
            amparo.expedienteLaboral
          )}

          ${campo(
            "Quejoso",
            amparo.quejoso
          )}

          ${campo(
            "Tercero interesado",
            amparo.terceroInteresado
          )}

          ${campo(
            "Responsable",
            amparo.responsable
          )}

          ${campo(
            "Fecha de notificación",
            fecha(amparo.fechaNotificacion)
          )}

          ${campo(
            "Fecha de registro",
            fecha(amparo.creadoEn)
          )}

          ${campo(
            "Acto reclamado",
            amparo.actoReclamado,
            true
          )}

          ${campo(
            "Observaciones",
            amparo.observaciones,
            true
          )}

        </div>

      `

    )}

    ${seccion(

      "Recepciones de Oficialía",

      "Historial de asuntos recibidos.",

      recepciones.length

        ? [...recepciones]
            .sort((a, b) =>

              String(b.recibidoEn || "")
                .localeCompare(
                  String(a.recibidoEn || "")
                )

            )
            .map(renderRecepcion)
            .join("")

        : vacio(

            "Sin recepciones",

            "Todavía no hay recepciones registradas."

          )

    )}

  `;

}

// ============================================================
// TARJETA DE RECEPCIÓN
// ============================================================

function renderRecepcion(item) {

  const esCumplimiento =
    item.tipoAsunto === "cumplimiento";

  return `

    <article class="ai-detail-record">

      <div class="ai-detail-record-header">

        <h3>

          <i class="fa-solid ${
            esCumplimiento
              ? "fa-clipboard-check"
              : "fa-inbox"
          }"></i>

          ${esCumplimiento

            ? "Requerimiento de cumplimiento"

            : "Amparo nuevo"

          }

        </h3>

        <span class="ai-status success">

          Recibido

        </span>

      </div>

      <div class="ai-detail-grid">

        ${campo(
          "Oficio",
          item.oficio
        )}

        ${campo(
          "Recibido por",
          item.recibidoPor
        )}

        ${campo(
          "Recepción en Oficialía",
          fecha(item.fechaRecepcionOficialia)
        )}

        ${campo(
          "Recepción en Mesa",
          fecha(item.recibidoEn)
        )}

        ${campo(
          "Fecha de notificación",
          fecha(item.fechaNotificacion)
        )}

        ${campo(
          "Observaciones",
          item.observaciones,
          true
        )}

      </div>

    </article>

  `;

}

// ============================================================
// BITÁCORA DE MOVIMIENTOS
// ============================================================

function renderBitacora(detalle) {

  const movimientos = [...detalle.bitacora]
    .sort((a, b) =>

      String(b.fecha || "")
        .localeCompare(
          String(a.fecha || "")
        )

    );

  return seccion(

    "Bitácora de movimientos",

    "Historial de las acciones realizadas en el amparo.",

    movimientos.length

      ? `

        <div class="ai-timeline">

          ${movimientos.map(item => `

            <article class="ai-timeline-item">

              <div class="ai-timeline-icon">

                <i class="fa-solid fa-check"></i>

              </div>

              <div>

                <h3>

                  ${e(item.accion || "Movimiento")}

                </h3>

                <p>

                  ${e(item.detalle || "")}

                </p>

                <small>

                  ${e(fecha(item.fecha))}

                  · ${e(item.usuario || "Sistema")}

                </small>

              </div>

            </article>

          `).join("")}

        </div>

      `

      : vacio(

          "Sin movimientos",

          "Todavía no hay movimientos registrados."

        )

  );

}