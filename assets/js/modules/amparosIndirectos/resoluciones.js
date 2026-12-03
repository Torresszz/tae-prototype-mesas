// ============================================================
// RESOLUCIONES - AMPAROS INDIRECTOS
// ============================================================

import { getSession } from "../../auth.js";

import {
  escapeHTML,
  formatDateTime,
} from "../../utils.js";

import {
  KEYS,
  obtenerDetalleAmparo,
  crearRegistro,
  registrarMovimiento,
} from "./store.js";

import {
  RESULTADOS_RESOLUCION,
  existeEnCatalogo,
  etiquetaCatalogo,
} from "./catalogos.js";

import {
  obtenerResolucionActual,
} from "./estados.js";

const e = escapeHTML;

// ============================================================
// REGISTRAR RESOLUCIÓN
// ============================================================

export function registrarResolucion(amparoId, datos) {

  if (getSession()?.rol !== "amparos-indirectos") {
    throw new Error(
      "No tienes permiso para registrar resoluciones."
    );
  }

  const detalle = obtenerDetalleAmparo(amparoId);

  if (!detalle) {
    throw new Error("No se encontró el amparo.");
  }

  if (detalle.amparo.archivadoEn) {
    throw new Error("El amparo se encuentra archivado.");
  }

  if (obtenerResolucionActual(detalle.resoluciones)) {
    throw new Error(
      "Este amparo ya tiene una resolución registrada."
    );
  }

  const resultado = String(datos.resultado || "").trim();

  const oficio = String(datos.oficio || "").trim();

  const observaciones = String(
    datos.observaciones || ""
  ).trim();

  if (!existeEnCatalogo(
    RESULTADOS_RESOLUCION,
    resultado
  )) {
    throw new Error("Selecciona el resultado de la resolución.");
  }

  if (!datos.fecha) {
    throw new Error("Captura la fecha de notificación.");
  }

  const fecha = new Date(datos.fecha);

  if (Number.isNaN(fecha.getTime())) {
    throw new Error("La fecha no es válida.");
  }

  if (fecha.getTime() > Date.now()) {
    throw new Error(
      "La fecha de notificación no puede ser futura."
    );
  }

  // Respaldar las colecciones modificadas.

  const claves = [
    KEYS.resoluciones,
    KEYS.bitacora,
  ];

  if (claves.some(clave => !clave)) {
    throw new Error(
      "Falta configurar el almacenamiento de resoluciones."
    );
  }

  const respaldo = claves.map(clave => ({
    clave,
    valor: localStorage.getItem(clave),
  }));

  try {

    const resolucion = crearRegistro("resoluciones", {
      amparoId: detalle.amparo.id,

      resultado,

      fecha: fecha.toISOString(),

      oficio,

      observaciones,

      documentoId: null,
    });

    registrarMovimiento(
      amparoId,

      "Resolución registrada",

      etiquetaCatalogo(
        RESULTADOS_RESOLUCION,
        resultado
      ),

      {
        resolucionId: resolucion.id,
        resultado,
      }
    );

    return resolucion;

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

// ============================================================
// FORMULARIO DE RESOLUCIÓN
// ============================================================

function renderFormulario(detalle) {

  if (detalle.amparo.archivadoEn) {
    return `
      <div class="ai-local-notice">
        El amparo está archivado.
      </div>
    `;
  }

  if (obtenerResolucionActual(detalle.resoluciones)) {
    return `
      <div class="ai-local-notice success">

        <strong>
          <i class="fa-solid fa-circle-check"></i>
          Resolución registrada
        </strong>

        Continúa con el seguimiento correspondiente
        al resultado notificado por el juzgado.

      </div>
    `;
  }

  return `
    <form id="aiResolucionForm" class="ai-local-form">

      <div class="ai-local-notice">

        Registra únicamente el resultado notificado
        por el Juzgado de Distrito.

      </div>

      <div class="ai-local-grid">

        <label class="ai-local-field ai-local-full">

          <span>Resultado de la resolución *</span>

          <select name="resultado" required>

            <option value="">
              Selecciona el resultado...
            </option>

            ${RESULTADOS_RESOLUCION.map(item => `
              <option value="${e(item.clave)}">
                ${e(item.etiqueta)}
              </option>
            `).join("")}

          </select>

        </label>

        <label class="ai-local-field">

          <span>Fecha y hora de notificación *</span>

          <input
            type="datetime-local"
            name="fecha"
            required
          >

        </label>

        <label class="ai-local-field">

          <span>Número de oficio</span>

          <input
            type="text"
            name="oficio"
            placeholder="Ej. 451/2026"
          >

        </label>

        <label class="ai-local-field ai-local-full">

          <span>Observaciones</span>

          <textarea
            name="observaciones"
            rows="3"
            placeholder="Describe lo notificado por el juzgado..."
          ></textarea>

        </label>

      </div>

      <p
        id="aiResolucionError"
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
          Registrar resolución
        </button>

      </div>

    </form>
  `;
}

// ============================================================
// RESOLUCIONES REGISTRADAS
// ============================================================

function renderHistorial(detalle) {

  const resoluciones = [...detalle.resoluciones].sort(
    (a, b) =>
      (Date.parse(b.fecha) || 0) -
      (Date.parse(a.fecha) || 0)
  );

  if (!resoluciones.length) {
    return `
      <div class="ai-detail-empty">

        <i class="fa-solid fa-scale-balanced"></i>

        <strong>Sin resolución registrada</strong>

        <p>
          El resultado del juzgado aparecerá aquí.
        </p>

      </div>
    `;
  }

  return resoluciones.map(item => `

    <article class="ai-detail-record">

      <div class="ai-detail-record-header">

        <h3>
          ${e(etiquetaCatalogo(
            RESULTADOS_RESOLUCION,
            item.resultado
          ))}
        </h3>

        <span class="ai-status success">
          Registrada
        </span>

      </div>

      <div class="ai-detail-grid">

        ${campo(
          "Fecha de notificación",
          formatDateTime(item.fecha)
        )}

        ${campo("Número de oficio", item.oficio)}

        ${campo("Registrado por", item.creadoPor)}

        ${campo(
          "Fecha de registro",
          formatDateTime(item.creadoEn)
        )}

        ${campo(
          "Observaciones",
          item.observaciones,
          true
        )}

      </div>

    </article>

  `).join("");
}

// ============================================================
// PANEL PRINCIPAL
// ============================================================

export function renderPanelResoluciones(detalle) {

  return `
    <div class="ai-resolucion-layout">

      <section class="ai-detail-section">

        <header class="ai-detail-section-header">

          <h2>Registrar resolución</h2>

          <p>
            Resultado notificado por el juzgado.
          </p>

        </header>

        <div class="ai-detail-section-body">

          ${renderFormulario(detalle)}

        </div>

      </section>

      <section class="ai-detail-section">

        <header class="ai-detail-section-header">

          <h2>Resoluciones registradas</h2>

          <p>
            Consulta el resultado y sus datos.
          </p>

        </header>

        <div class="ai-detail-section-body">

          ${renderHistorial(detalle)}

        </div>

      </section>

    </div>
  `;
}

// ============================================================
// EVENTOS
// ============================================================

export function configurarResoluciones(
  host,
  detalle,
  alGuardar
) {

  const form = host.querySelector("#aiResolucionForm");

  if (!form) return;

  const error = form.querySelector("#aiResolucionError");

  form.onsubmit = event => {

    event.preventDefault();

    error.hidden = true;

    const datos = Object.fromEntries(
      new FormData(form)
    );

    const confirmado = window.confirm(
      "¿Deseas registrar esta resolución?\n\n" +
      "Verifica que el resultado coincida con lo " +
      "notificado por el juzgado."
    );

    if (!confirmado) return;

    try {

      registrarResolucion(
        detalle.amparo.id,
        datos
      );

    } catch (err) {

      error.textContent =
        err.message || "No se pudo registrar la resolución.";

      error.hidden = false;

      return;
    }

    alGuardar?.();
  };
}