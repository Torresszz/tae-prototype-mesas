// ============================================================
// CUMPLIMIENTOS - AMPAROS INDIRECTOS
// assets/js/modules/amparosIndirectos/cumplimientos.js
// ============================================================

import { getSession } from "../../auth.js";

import {
  escapeHTML,
  formatDateTime,
} from "../../utils.js";

import {
  KEYS,
  obtenerDetalleAmparo,
  actualizarRegistro,
  registrarMovimiento,
  mismoId,
} from "./store.js";

import {
  obtenerTipoPlazo,
} from "./catalogos.js";

import {
  obtenerResolucionActual,
  cumplimientoActivo,
  etiquetaEstadoCumplimiento,
  claseEstado,
} from "./estados.js";

import {
  obtenerTiempoRestante,
  confirmarFechaLimite,
} from "./plazos.js";

import {
  renderGestionCumplimiento,
  configurarGestionCumplimientos,
} from "./gestionCumplimientos.js";

const e = escapeHTML;

// ============================================================
// VALIDACIONES
// ============================================================

function exigirPermiso() {
  if (getSession()?.rol !== "amparos-indirectos") {
    throw new Error(
      "No tienes permiso para gestionar cumplimientos."
    );
  }
}

function permiteCumplimientos(detalle) {
  if (!detalle?.amparo) return false;

  const resolucion = obtenerResolucionActual(
    detalle.resoluciones
  );

  return (
    !detalle.amparo.archivadoEn &&
    resolucion?.resultado === "ampara-protege"
  );
}

function puedeEditar(detalle, cumplimiento) {
  return (
    permiteCumplimientos(detalle) &&
    ["pendiente", "en-preparacion"].includes(
      cumplimiento.estado
    )
  );
}

// ============================================================
// GUARDAR PREPARACIÓN DEL CUMPLIMIENTO
// ============================================================

export function guardarCumplimiento(
  amparoId,
  cumplimientoId,
  datos
) {
  exigirPermiso();

  const detalle = obtenerDetalleAmparo(amparoId);

  if (!detalle) {
    throw new Error("No se encontró el amparo.");
  }

  const cumplimiento = detalle.cumplimientos.find(
    item => mismoId(item.id, cumplimientoId)
  );

  if (!cumplimiento || !puedeEditar(detalle, cumplimiento)) {
    throw new Error(
      "El cumplimiento no está disponible para edición."
    );
  }

  const accionRealizada = String(
    datos.accionRealizada || ""
  ).trim();

  const observaciones = String(
    datos.observaciones || ""
  ).trim();

  if (!accionRealizada) {
    throw new Error(
      "Describe la acción realizada para atender el requerimiento."
    );
  }

  const respaldo = [
    KEYS.cumplimientos,
    KEYS.bitacora,
  ].map(clave => ({
    clave,
    valor: localStorage.getItem(clave),
  }));

  try {

    const actualizado = actualizarRegistro(
      "cumplimientos",
      cumplimiento.id,
      {
        accionRealizada,
        observaciones,
        estado: "en-preparacion",
      }
    );

    registrarMovimiento(
      amparoId,

      cumplimiento.estado === "pendiente"
        ? "Cumplimiento en preparación"
        : "Cumplimiento actualizado",

      `Requerimiento ${
        cumplimiento.oficioRequerimiento ||
        cumplimiento.id
      }`,

      {
        cumplimientoId: cumplimiento.id,
      }
    );

    return actualizado;

  } catch (error) {

    [...respaldo].reverse().forEach(({ clave, valor }) => {
      try {

        if (valor === null) {
          localStorage.removeItem(clave);
        } else {
          localStorage.setItem(clave, valor);
        }

      } catch (err) {
        console.error(err);
      }
    });

    throw error;
  }
}

// ============================================================
// COMPONENTES VISUALES
// ============================================================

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

// ============================================================
// ÚLTIMA LOCALIZACIÓN DEL REQUERIMIENTO
// ============================================================

function obtenerLocalizacion(detalle, cumplimiento) {

  return detalle.localizaciones
    .filter(item =>
      mismoId(
        item.cumplimientoId,
        cumplimiento.id
      )
    )
    .reverse()
    .sort((a, b) =>
      (Date.parse(b.fecha) || 0) -
      (Date.parse(a.fecha) || 0)
    )[0] || null;
}

// ============================================================
// RENDERIZAR PLAZOS
// ============================================================

function renderPlazo(plazo, detalle, cumplimiento) {

  const tipo = obtenerTipoPlazo(
    plazo.plazoClave
  );

  const tiempo = obtenerTiempoRestante(plazo);

  const permiteConfirmar =
    permiteCumplimientos(detalle) &&
    cumplimientoActivo(cumplimiento) &&
    !plazo.fechaLimite &&
    !["cumplido", "sin-efecto"].includes(plazo.estado);

  return `
    <div class="ai-cumplimiento-plazo">

      <div class="ai-detail-record-header">

        <h3>

          Plazo: ${e(
            tipo?.etiqueta || plazo.plazoClave
          )}

        </h3>

        ${estadoVisual(
          tiempo.estado,
          tiempo.texto
        )}

      </div>

      <div class="ai-detail-grid">

        ${campo(
          "Notificación",
          formatDateTime(plazo.fechaNotificacion)
        )}

        ${campo(
          "Vencimiento",
          plazo.fechaLimite
            ? formatDateTime(plazo.fechaLimite)
            : "Por confirmar"
        )}

        ${plazo.fechaCumplimiento
          ? campo(
              "Fecha de presentación",
              formatDateTime(plazo.fechaCumplimiento)
            )
          : ""}

      </div>

      ${permiteConfirmar ? `

        <form
          class="ai-local-form"
          data-ai-cumplimiento-form="plazo"
          data-plazo-id="${e(plazo.id)}"
          data-cumplimiento-id="${e(cumplimiento.id)}"
        >

          <div class="ai-local-notice">

            Confirma el vencimiento indicado
            por el juzgado.

          </div>

          <label class="ai-local-field">

            <span>
              Fecha y hora de vencimiento *
            </span>

            <input
              type="datetime-local"
              name="fechaLimite"
              required
            >

          </label>

          <p
            class="ai-informe-error"
            role="alert"
            hidden
          ></p>

          <div class="ai-local-actions">

            <button
              type="submit"
              class="mesas-secondary-btn"
            >

              <i class="fa-solid fa-clock"></i>

              Confirmar vencimiento

            </button>

          </div>

        </form>

      ` : ""}

    </div>
  `;
}

// ============================================================
// FORMULARIO DE PREPARACIÓN
// ============================================================

function renderFormulario(detalle, cumplimiento) {

  if (!puedeEditar(detalle, cumplimiento)) {
    return "";
  }

  return `
    <details class="ai-cumplimiento-details">

      <summary>

        <i class="fa-solid fa-pen-to-square"></i>

        ${cumplimiento.accionRealizada
          ? "Editar cumplimiento"
          : "Preparar cumplimiento"}

      </summary>

      <form
        class="ai-local-form"
        data-ai-cumplimiento-form="preparacion"
        data-cumplimiento-id="${e(cumplimiento.id)}"
      >

        <label class="ai-local-field">

          <span>Acción realizada *</span>

          <textarea
            name="accionRealizada"
            rows="4"
            required
            placeholder="Describe las acciones realizadas para cumplir lo ordenado..."
          >${e(
            cumplimiento.accionRealizada || ""
          )}</textarea>

        </label>

        <label class="ai-local-field">

          <span>Observaciones</span>

          <textarea
            name="observaciones"
            rows="3"
            placeholder="Información adicional del cumplimiento..."
          >${e(
            cumplimiento.observaciones || ""
          )}</textarea>

        </label>

        <p
          class="ai-informe-error"
          role="alert"
          hidden
        ></p>

        <div class="ai-local-actions">

          <button
            type="submit"
            class="mesas-primary-btn"
          >

            <i class="fa-solid fa-floppy-disk"></i>

            Guardar cumplimiento

          </button>

        </div>

      </form>

    </details>
  `;
}

// ============================================================
// TARJETA DE CUMPLIMIENTO
// ============================================================

function renderCumplimiento(
  cumplimiento,
  detalle,
  opciones = {}
) {

  const localizacion = obtenerLocalizacion(
    detalle,
    cumplimiento
  );

  const plazos = detalle.plazos.filter(
    item => mismoId(
      item.cumplimientoId,
      cumplimiento.id
    )
  );

  const seleccionado =
    opciones.cumplimientoId &&
    mismoId(
      opciones.cumplimientoId,
      cumplimiento.id
    );

  return `
    <article class="ai-detail-record ${
      seleccionado ? "ai-detail-selected" : ""
    }">

      <!-- ENCABEZADO -->

      <div class="ai-detail-record-header">

        <h3>

          Requerimiento
          ${e(cumplimiento.oficioRequerimiento || "")}

        </h3>

        ${estadoVisual(
          cumplimiento.estado,
          etiquetaEstadoCumplimiento(
            cumplimiento.estado
          )
        )}

      </div>

      <!-- INFORMACIÓN GENERAL -->

      <div class="ai-detail-grid">

        ${campo(
          "Fecha del requerimiento",
          formatDateTime(
            cumplimiento.fechaRequerimiento
          )
        )}

        ${campo(
          "Responsable",
          cumplimiento.responsable
        )}

        ${campo(
          "Acto por cumplir",
          cumplimiento.actoPorCumplir,
          true
        )}

        ${campo(
          "Localización",
          localizacion
            ? localizacion.localizado
              ? "Expediente localizado"
              : "No localizado"
            : "Pendiente de localizar"
        )}

        ${campo(
          "Ubicación",
          localizacion?.ubicacion
        )}

        ${campo(
          "Acción realizada",
          cumplimiento.accionRealizada,
          true
        )}

        ${campo(
          "Observaciones",
          cumplimiento.observaciones,
          true
        )}

        ${campo(
          "Presentación",
          formatDateTime(
            cumplimiento.fechaPresentacion
          )
        )}

        ${campo(
          "Resultado",
          cumplimiento.resultado
            ? etiquetaEstadoCumplimiento(
                cumplimiento.resultado
              )
            : "Pendiente"
        )}

      </div>

      <!-- PLAZOS DEL REQUERIMIENTO -->

      ${plazos.map(plazo =>

        renderPlazo(
          plazo,
          detalle,
          cumplimiento
        )

      ).join("")}

      ${!plazos.length ? `

        <div class="ai-local-notice warning">

          Este requerimiento no tiene
          un plazo registrado.

        </div>

      ` : ""}

      <!-- LOCALIZACIÓN -->

      ${
        permiteCumplimientos(detalle) &&
        cumplimientoActivo(cumplimiento)
          ? `

        <button
          type="button"
          class="mesas-secondary-btn"
          data-ai-localizar-cumplimiento="${e(cumplimiento.id)}"
        >

          <i class="fa-solid fa-location-dot"></i>

          ${localizacion?.localizado
            ? "Actualizar localización"
            : "Localizar expediente"}

        </button>

      ` : ""}

      <!-- PREPARACIÓN DEL CUMPLIMIENTO -->

      ${renderFormulario(
        detalle,
        cumplimiento
      )}

      <!-- DOCUMENTACIÓN, FIRMA, PRESENTACIÓN Y RESULTADO -->

      ${renderGestionCumplimiento(
        detalle,
        cumplimiento
      )}

    </article>
  `;
}

// ============================================================
// PANEL PRINCIPAL DE CUMPLIMIENTOS
// ============================================================

export function renderPanelCumplimientos(
  detalle,
  opciones = {}
) {

  const cumplimientos = [...detalle.cumplimientos]
    .sort((a, b) =>
      (Date.parse(b.fechaRequerimiento) || 0) -
      (Date.parse(a.fechaRequerimiento) || 0)
    );

  const activos = cumplimientos.filter(
    cumplimientoActivo
  ).length;

  const enVias = cumplimientos.filter(
    item => item.estado === "en-vias"
  ).length;

  const cumplidos = cumplimientos.filter(
    item => item.estado === "cumplido"
  ).length;

  const permite = permiteCumplimientos(detalle);

  return `
    <section class="ai-detail-section">

      <!-- ENCABEZADO -->

      <header class="ai-detail-section-header">

        <h2>Requerimientos de cumplimiento</h2>

        <p>

          Seguimiento de las obligaciones notificadas
          por el juzgado.

        </p>

      </header>

      <div class="ai-detail-section-body">

        <!-- INFORMACIÓN DE LA RESOLUCIÓN -->

        ${permite ? `

          <div class="ai-cumplimiento-toolbar">

            <div>

              <strong>

                <i class="fa-solid fa-scale-balanced"></i>

                Ampara y protege

              </strong>

              <small>

                Los requerimientos nuevos se reciben
                desde Oficialía de Partes.

              </small>

            </div>

            <button
              type="button"
              class="mesas-primary-btn"
              id="aiIrRecepcionCumplimiento"
            >

              <i class="fa-solid fa-inbox"></i>

              Ir a recepción

            </button>

          </div>

        ` : `

          <div class="ai-local-notice">

            ${detalle.amparo.archivadoEn

              ? "El amparo está archivado."

              : "Los cumplimientos se habilitan cuando la resolución es Ampara y protege."

            }

          </div>

        `}

        <!-- CONTADORES -->

        <div class="ai-cumplimiento-metricas">

          <div>

            <strong>${cumplimientos.length}</strong>

            <span>Requerimientos</span>

          </div>

          <div>

            <strong>${activos}</strong>

            <span>Activos</span>

          </div>

          <div>

            <strong>${enVias}</strong>

            <span>En vías</span>

          </div>

          <div>

            <strong>${cumplidos}</strong>

            <span>Cumplidos</span>

          </div>

        </div>

        <!-- LISTADO DE REQUERIMIENTOS -->

        ${cumplimientos.length ? `

          <div class="ai-cumplimiento-grid">

            ${cumplimientos.map(item =>

              renderCumplimiento(
                item,
                detalle,
                opciones
              )

            ).join("")}

          </div>

        ` : `

          <div class="ai-detail-empty">

            <i class="fa-solid fa-clipboard-check"></i>

            <strong>

              Sin requerimientos registrados

            </strong>

            <p>

              Los cumplimientos recibidos aparecerán aquí.

            </p>

          </div>

        `}

      </div>

    </section>
  `;
}

// ============================================================
// CONFIGURAR EVENTOS
// ============================================================

export function configurarCumplimientos(
  host,
  detalle,
  alGuardar,
  abrirLocalizacion,
  volverInicio
) {

  // ========================================================
  // GESTIÓN DE DOCUMENTOS, FIRMA Y PRESENTACIÓN
  // ========================================================

  configurarGestionCumplimientos(
    host,
    detalle,
    alGuardar
  );

  // ========================================================
  // REGRESAR A RECEPCIÓN
  // ========================================================

  const recepcion = host.querySelector(
    "#aiIrRecepcionCumplimiento"
  );

  if (recepcion) {

    recepcion.onclick = () => {

      volverInicio?.();

    };
  }

  // ========================================================
  // LOCALIZAR EXPEDIENTE
  // ========================================================

  host.querySelectorAll(
    "[data-ai-localizar-cumplimiento]"
  ).forEach(btn => {

    btn.onclick = () => {

      abrirLocalizacion?.(
        btn.dataset.aiLocalizarCumplimiento
      );

    };

  });

  // ========================================================
  // FORMULARIOS DE PREPARACIÓN Y PLAZOS
  // ========================================================

  host.querySelectorAll(
    "[data-ai-cumplimiento-form]"
  ).forEach(form => {

    form.onsubmit = event => {

      event.preventDefault();

      const error = form.querySelector(
        ".ai-informe-error"
      );

      const boton = form.querySelector(
        'button[type="submit"]'
      );

      const contenidoBoton = boton.innerHTML;

      error.hidden = true;

      const datos = Object.fromEntries(
        new FormData(form)
      );

      const cumplimientoId =
        form.dataset.cumplimientoId;

      boton.disabled = true;

      boton.textContent = "Guardando...";

      try {

        exigirPermiso();

        const actual = obtenerDetalleAmparo(
          detalle.amparo.id
        );

        if (!actual || !permiteCumplimientos(actual)) {

          throw new Error(
            "El amparo no permite gestionar cumplimientos."
          );

        }

        const cumplimiento = actual.cumplimientos.find(
          item => mismoId(
            item.id,
            cumplimientoId
          )
        );

        if (
          !cumplimiento ||
          !cumplimientoActivo(cumplimiento)
        ) {

          throw new Error(
            "El requerimiento no está disponible."
          );

        }

        // ==================================================
        // GUARDAR PREPARACIÓN
        // ==================================================

        if (
          form.dataset.aiCumplimientoForm === "preparacion"
        ) {

          guardarCumplimiento(
            detalle.amparo.id,
            cumplimientoId,
            datos
          );

        }

        // ==================================================
        // CONFIRMAR PLAZO
        // ==================================================

        else if (
          form.dataset.aiCumplimientoForm === "plazo"
        ) {

          const plazo = actual.plazos.find(
            item =>
              mismoId(
                item.id,
                form.dataset.plazoId
              ) &&
              mismoId(
                item.cumplimientoId,
                cumplimientoId
              )
          );

          if (
            !plazo ||
            plazo.fechaLimite ||
            ["cumplido", "sin-efecto"].includes(
              plazo.estado
            )
          ) {

            throw new Error(
              "El plazo no está disponible para confirmación."
            );

          }

          confirmarFechaLimite(
            plazo.id,
            datos.fechaLimite
          );

        }

      } catch (err) {

        error.textContent =
          err.message ||
          "No se pudo guardar la información.";

        error.hidden = false;

        return;

      } finally {

        boton.disabled = false;

        boton.innerHTML = contenidoBoton;

      }

      if (form.isConnected) {

        alGuardar?.(cumplimientoId);

      }

    };

  });
}