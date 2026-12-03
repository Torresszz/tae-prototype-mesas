// ============================================================
// DETALLE DEL AMPARO INDIRECTO
// assets/js/modules/amparosIndirectos/detalle.js
// ============================================================

import { escapeHTML, formatDateTime } from "../../utils.js";

import { obtenerDetalleAmparo, mismoId } from "./store.js";

import {
  renderPanelLocalizacion,
  configurarLocalizacion,
} from "./localizacion.js";


import {
  renderPanelInformes,
  configurarInformes,
} from "./informes.js";

import {
  ETAPAS_JUICIO,
  TIPOS_INFORME,
  RESULTADOS_RESOLUCION,
  etiquetaCatalogo,
  obtenerTipoPlazo,
} from "./catalogos.js";

import {
  determinarEstadoAmparo,
  etiquetaEstadoAmparo,
  etiquetaEstadoInforme,
  etiquetaEstadoCumplimiento,
  claseEstado,
} from "./estados.js";

import { obtenerTiempoRestante } from "./plazos.js";

const e = escapeHTML;

// ============================================================
// PESTAÑAS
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
// FUNCIONES VISUALES
// ============================================================

function campo(etiqueta, valor, completo = false) {
  return `
    <div class="ai-detail-field ${completo ? "ai-detail-field-full" : ""}">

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

function vacio(titulo, descripcion) {
  return `
    <div class="ai-detail-empty">

      <i class="fa-regular fa-folder-open"></i>

      <strong>${e(titulo)}</strong>

      <p>${e(descripcion)}</p>

    </div>
  `;
}

function seccion(titulo, descripcion, contenido) {
  return `
    <section class="ai-detail-section">

      <header class="ai-detail-section-header">

        <h2>${e(titulo)}</h2>

        <p>${e(descripcion)}</p>

      </header>

      <div class="ai-detail-section-body">

        ${contenido}

      </div>

    </section>
  `;
}

// ============================================================
// RENDER PRINCIPAL
// ============================================================

export function renderDetalleAmparo(amparoId, opciones = {}) {
  const host = document.getElementById("aiInicio");

  if (!host) return;

  const detalle = obtenerDetalleAmparo(amparoId);

  if (!detalle) {
    host.innerHTML = `
      ${vacio("Amparo no encontrado", "No se encontró el registro solicitado.")}

      <button
        type="button"
        class="mesas-secondary-btn"
        id="aiVolverDetalle"
      >
        Volver a Inicio
      </button>
    `;

    host.querySelector("#aiVolverDetalle").onclick = () =>
      opciones.alVolver?.();

    return;
  }

  const { amparo } = detalle;

  const estado = determinarEstadoAmparo(detalle);

  let pestanaActiva = PESTANAS.some((item) => item.clave === opciones.pestana)
    ? opciones.pestana
    : "datos";

  host.innerHTML = `
    <div class="ai-detail">

      <!-- NAVEGACIÓN -->

      <div class="ai-detail-navigation">

        <button
          type="button"
          class="mesas-secondary-btn"
          id="aiVolverDetalle"
        >
          <i class="fa-solid fa-arrow-left"></i>
          Volver a Inicio
        </button>

        <span>
          Amparos Indirectos / Detalle
        </span>

      </div>

      <!-- ENCABEZADO -->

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

        ${estadoVisual(estado, etiquetaEstadoAmparo(estado))}

        <div class="ai-detail-summary">

          ${campo("Expediente laboral", amparo.expedienteLaboral)}

          ${campo("Quejoso", amparo.quejoso)}

          ${campo("Responsable", amparo.responsable)}

          ${campo("Notificación", formatDateTime(amparo.fechaNotificacion))}

        </div>

      </section>

      <!-- PESTAÑAS -->

      <div class="ai-detail-tabs" role="tablist">

        ${PESTANAS.map(
          (item) => `
          <button
            type="button"
            role="tab"
            class="ai-detail-tab"
            data-ai-tab="${e(item.clave)}"
          >
            <i class="fa-solid ${e(item.icono)}"></i>

            ${e(item.etiqueta)}
          </button>
        `,
        ).join("")}

      </div>

      <!-- CONTENIDO -->

      <div
        id="aiDetalleContenido"
        class="ai-detail-content"
        role="tabpanel"
      ></div>

    </div>
  `;

      function actualizarPestana() {
    host.querySelectorAll("[data-ai-tab]").forEach((btn) => {
      const activo = btn.dataset.aiTab === pestanaActiva;

      btn.classList.toggle("active", activo);

      btn.setAttribute("aria-selected", String(activo));
    });

    const datosActuales = obtenerDetalleAmparo(amparoId);

    const contenido = host.querySelector("#aiDetalleContenido");

    contenido.innerHTML = renderContenido(
      pestanaActiva,
      datosActuales,
      opciones,
    );

    // LOCALIZACIÓN

    if (pestanaActiva === "localizacion") {
      configurarLocalizacion(
        contenido,
        datosActuales,
        (cumplimientoId) => {
          renderDetalleAmparo(amparoId, {
            ...opciones,
            pestana: "localizacion",
            cumplimientoId,
          });
        },
      );
    }

    // INFORMES

    if (pestanaActiva === "informes") {
      configurarInformes(
        contenido,
        datosActuales,
        () => {
          renderDetalleAmparo(amparoId, {
            ...opciones,
            pestana: "informes",
          });
        },
      );
    }
  }

  host.querySelector("#aiVolverDetalle").onclick = () =>
    opciones.alVolver?.();

  host.querySelectorAll("[data-ai-tab]").forEach((btn) => {
    btn.onclick = () => {
      pestanaActiva = btn.dataset.aiTab;

      actualizarPestana();
    };
  });

  actualizarPestana();

  window.scrollTo(0, 0);
}
// ============================================================
// DISTRIBUCIÓN DEL CONTENIDO
// ============================================================

function renderContenido(pestana, detalle, opciones) {
  switch (pestana) {
    case "datos":
      return renderDatosGenerales(detalle);

    case "localizacion":
      return renderPanelLocalizacion(detalle, opciones);

    case "informes":
  return renderPanelInformes(detalle, opciones);

    case "resolucion":
      return renderResolucion(detalle);

    case "cumplimientos":
      return renderCumplimientos(detalle, opciones);

    case "documentos":
      return renderDocumentos(detalle);

    case "bitacora":
      return renderBitacora(detalle);

    default:
      return renderDatosGenerales(detalle);
  }
}

// ============================================================
// DATOS GENERALES
// ============================================================

function renderDatosGenerales(detalle) {
  const { amparo, recepciones } = detalle;

  return `
    ${seccion(
      "Información general",
      "Datos de identificación del amparo.",
      `
        <div class="ai-detail-grid">

          ${campo("Número de amparo", amparo.numeroAmparo)}

          ${campo("Juzgado de Distrito", amparo.juzgado)}

          ${campo("Expediente laboral", amparo.expedienteLaboral)}

          ${campo("Quejoso", amparo.quejoso)}

          ${campo("Tercero interesado", amparo.terceroInteresado)}

          ${campo("Responsable", amparo.responsable)}

          ${campo(
            "Fecha de notificación",
            formatDateTime(amparo.fechaNotificacion),
          )}

          ${campo("Fecha de registro", formatDateTime(amparo.creadoEn))}

          ${campo("Acto reclamado", amparo.actoReclamado, true)}

          ${campo("Observaciones", amparo.observaciones, true)}

        </div>
      `,
    )}

    ${seccion(
      "Recepciones de Oficialía",
      "Historial de asuntos recibidos.",
      recepciones.length
        ? recepciones
            .map(
              (item) => `
          <article class="ai-detail-record">

            <h3>
              ${
                item.tipoAsunto === "amparo-nuevo"
                  ? "Amparo nuevo"
                  : "Requerimiento de cumplimiento"
              }
            </h3>

            <div class="ai-detail-grid">

              ${campo("Oficio", item.oficio)}

              ${campo("Recibido por", item.recibidoPor)}

              ${campo(
                "Recepción en Oficialía",
                formatDateTime(item.fechaRecepcionOficialia),
              )}

              ${campo("Recepción en Mesa", formatDateTime(item.recibidoEn))}

              ${campo("Observaciones", item.observaciones, true)}

            </div>

          </article>
        `,
            )
            .join("")
        : vacio("Sin recepciones", "Todavía no hay recepciones registradas."),
    )}
  `;
}

// ============================================================
// LOCALIZACIÓN DEL EXPEDIENTE
// ============================================================

function renderLocalizacion(detalle) {
  const { localizaciones, etapas } = detalle;

  return `
    ${seccion(
      "Localización del expediente laboral",
      "Registro de la ubicación y del acto reclamado.",
      localizaciones.length
        ? localizaciones
            .map(
              (item) => `
          <article class="ai-detail-record">

            <div class="ai-detail-grid">

              ${campo("Localizado", item.localizado ? "Sí" : "No")}

              ${campo("Ubicación", item.ubicacion)}

              ${campo("Fecha", formatDateTime(item.fecha))}

              ${campo("Registrado por", item.creadoPor)}

              ${campo("Observaciones", item.observaciones, true)}

            </div>

          </article>
        `,
            )
            .join("")
        : vacio(
            "Expediente por localizar",
            "Todavía no se ha registrado su ubicación.",
          ),
    )}

    ${seccion(
      "Etapa del juicio laboral",
      "Historial de las etapas registradas.",
      etapas.length
        ? etapas
            .map(
              (item) => `
          <article class="ai-detail-record">

            ${campo("Etapa", etiquetaCatalogo(ETAPAS_JUICIO, item.etapa))}

            ${campo("Fecha", formatDateTime(item.fecha))}

            ${campo("Observaciones", item.observaciones)}

          </article>
        `,
            )
            .join("")
        : vacio(
            "Sin etapa registrada",
            "La etapa se registrará al localizar el expediente.",
          ),
    )}
  `;
}

// ============================================================
// TARJETA DE PLAZO
// ============================================================

function renderPlazo(plazo, opciones = {}) {
  const tipo = obtenerTipoPlazo(plazo.plazoClave);

  const tiempo = obtenerTiempoRestante(plazo);

  const seleccionado = mismoId(plazo.id, opciones.plazoId);

  return `
    <article class="ai-detail-record ${
      seleccionado ? "ai-detail-selected" : ""
    }">

      <div class="ai-detail-record-header">

        <h3>
          ${e(tipo?.etiqueta || plazo.plazoClave)}
        </h3>

        ${estadoVisual(tiempo.estado, tiempo.texto)}

      </div>

      <div class="ai-detail-grid">

        ${campo("Notificación", formatDateTime(plazo.fechaNotificacion))}

        ${campo(
          "Vencimiento",
          plazo.fechaLimite
            ? formatDateTime(plazo.fechaLimite)
            : "Por confirmar",
        )}

      </div>

    </article>
  `;
}

// ============================================================
// INFORMES
// ============================================================

function renderInformes(detalle, opciones) {
  const { informes, plazos } = detalle;

  return TIPOS_INFORME.map((tipo) => {
    const relacionados = informes.filter((item) => item.tipo === tipo.clave);

    const plazosInforme = plazos.filter(
      (item) => item.tipoInforme === tipo.clave,
    );

    return seccion(
      tipo.etiqueta,
      "Documentación, presentación y control del plazo.",
      `
        ${plazosInforme.map((plazo) => renderPlazo(plazo, opciones)).join("")}

        ${
          relacionados.length
            ? relacionados
                .map(
                  (item) => `
              <article class="ai-detail-record">

                <div class="ai-detail-record-header">

                  <h3>${e(tipo.etiqueta)}</h3>

                  ${estadoVisual(
                    item.estado,
                    etiquetaEstadoInforme(item.estado),
                  )}

                </div>

                <div class="ai-detail-grid">

                  ${campo("Oficio", item.oficio)}

                  ${campo("Sentido", item.sentido)}

                  ${campo("Creado por", item.creadoPor)}

                  ${campo(
                    "Presentación",
                    formatDateTime(item.fechaPresentacion),
                  )}

                </div>

              </article>
            `,
                )
                .join("")
            : vacio(
                "Informe pendiente",
                "Todavía no se ha registrado este informe.",
              )
        }
      `,
    );
  }).join("");
}

// ============================================================
// RESOLUCIONES
// ============================================================

function renderResolucion(detalle) {
  return seccion(
    "Resoluciones del juzgado",
    "Resultados notificados por la autoridad de amparo.",
    detalle.resoluciones.length
      ? detalle.resoluciones
          .map(
            (item) => `
        <article class="ai-detail-record">

          <h3>
            ${e(etiquetaCatalogo(RESULTADOS_RESOLUCION, item.resultado))}
          </h3>

          <div class="ai-detail-grid">

            ${campo("Fecha", formatDateTime(item.fecha))}

            ${campo("Oficio", item.oficio)}

            ${campo("Observaciones", item.observaciones, true)}

          </div>

        </article>
      `,
          )
          .join("")
      : vacio(
          "Sin resolución registrada",
          "Todavía no se ha registrado el resultado del juzgado.",
        ),
  );
}

// ============================================================
// CUMPLIMIENTOS
// ============================================================

function renderCumplimientos(detalle, opciones) {
  const { cumplimientos, plazos } = detalle;

  return seccion(
    "Requerimientos de cumplimiento",
    "Cada requerimiento conserva su propio plazo e historial.",
    cumplimientos.length
      ? cumplimientos
          .map(
            (item) => `
        <article class="ai-detail-record ${
          mismoId(item.id, opciones.cumplimientoId) ? "ai-detail-selected" : ""
        }">

          <div class="ai-detail-record-header">

            <h3>
              ${e(item.oficioRequerimiento || "Requerimiento")}
            </h3>

            ${estadoVisual(
              item.estado,
              etiquetaEstadoCumplimiento(item.estado),
            )}

          </div>

          <div class="ai-detail-grid">

            ${campo(
              "Fecha del requerimiento",
              formatDateTime(item.fechaRequerimiento),
            )}

            ${campo("Responsable", item.responsable)}

            ${campo("Acto por cumplir", item.actoPorCumplir, true)}

            ${campo("Acción realizada", item.accionRealizada, true)}

          </div>

          ${plazos
            .filter((plazo) => mismoId(plazo.cumplimientoId, item.id))
            .map((plazo) => renderPlazo(plazo, opciones))
            .join("")}

        </article>
      `,
          )
          .join("")
      : vacio(
          "Sin requerimientos de cumplimiento",
          "Los requerimientos recibidos aparecerán en esta sección.",
        ),
  );
}

// ============================================================
// DOCUMENTOS
// ============================================================

function renderDocumentos(detalle) {
  return seccion(
    "Documentos del amparo",
    "Archivos relacionados con el expediente.",
    detalle.documentos.length
      ? detalle.documentos
          .map(
            (item) => `
        <article class="ai-detail-record">

          <h3>
            <i class="fa-regular fa-file"></i>
            ${e(item.nombre || "Documento")}
          </h3>

          <div class="ai-detail-grid">

            ${campo("Tipo", item.tipo)}

            ${campo("Registrado por", item.creadoPor)}

            ${campo("Fecha", formatDateTime(item.creadoEn))}

          </div>

        </article>
      `,
          )
          .join("")
      : vacio("Sin documentos", "Todavía no se han agregado archivos."),
  );
}

// ============================================================
// BITÁCORA
// ============================================================

function renderBitacora(detalle) {
  return seccion(
    "Bitácora de movimientos",
    "Historial de las acciones realizadas en el amparo.",
    detalle.bitacora.length
      ? `
        <div class="ai-timeline">

          ${detalle.bitacora
            .map(
              (item) => `
            <article class="ai-timeline-item">

              <div class="ai-timeline-icon">
                <i class="fa-solid fa-check"></i>
              </div>

              <div>

                <h3>${e(item.accion)}</h3>

                <p>${e(item.detalle)}</p>

                <small>
                  ${e(formatDateTime(item.fecha))}
                  · ${e(item.usuario)}
                </small>

              </div>

            </article>
          `,
            )
            .join("")}

        </div>
      `
      : vacio("Sin movimientos", "Todavía no hay movimientos registrados."),
  );
}
