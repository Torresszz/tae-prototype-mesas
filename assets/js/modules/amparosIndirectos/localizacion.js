// ============================================================
// LOCALIZACIÓN Y ETAPAS DEL JUICIO LABORAL
// assets/js/modules/amparosIndirectos/localizacion.js
// ============================================================

import { getSession } from "../../auth.js";

import { escapeHTML, formatDateTime, formatDate } from "../../utils.js";

import {
  KEYS,
  obtenerDetalleAmparo,
  buscarExpedienteLaboral,
  crearRegistro,
  registrarMovimiento,
  ahoraISO,
  mismoId,
} from "./store.js";

import {
  ETAPAS_JUICIO,
  UBICACIONES_EXPEDIENTE,
  existeEnCatalogo,
  etiquetaCatalogo,
} from "./catalogos.js";

import { cumplimientoActivo } from "./estados.js";

const e = escapeHTML;

// ============================================================
// LOCALIZACIÓN AUTOMÁTICA DEL EXPEDIENTE
// ============================================================

export function obtenerUbicacionAutomatica(numeroExpediente) {
  const expediente = buscarExpedienteLaboral(numeroExpediente);

  if (!expediente) return null;

  const ubicacion = String(expediente.ubicacion || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

  if (
    ubicacion === "secretaria" ||
    ubicacion === "secretaria de acuerdos" ||
    /^mesa\s+\d+$/.test(ubicacion)
  ) {
    return "Secretaría";
  }

  if (ubicacion === "actuaria") {
    return "Actuaría";
  }

  if (ubicacion === "proyectos") {
    return "Proyectos";
  }

  if (ubicacion === "oficialia" || ubicacion === "oficialia de partes") {
    return "Oficialía";
  }

  return null;
}
// ============================================================
// UTILIDADES
// ============================================================

function texto(valor) {
  return String(valor ?? "").trim();
}

function ordenarHistorial(registros) {
  return [...registros]
    .reverse()
    .sort((a, b) => (Date.parse(b.fecha) || 0) - (Date.parse(a.fecha) || 0));
}

// ============================================================
// REGISTRAR LOCALIZACIÓN Y ETAPA
// ============================================================

export function registrarLocalizacion(amparoId, datos) {
  if (getSession()?.rol !== "amparos-indirectos") {
    throw new Error("No tienes permiso para registrar localizaciones.");
  }

  const detalle = obtenerDetalleAmparo(amparoId);

  if (!detalle) {
    throw new Error("No se encontró el amparo.");
  }

  if (detalle.amparo.archivadoEn) {
    throw new Error("El amparo se encuentra archivado.");
  }

  const { amparo, cumplimientos } = detalle;

  const cumplimientoId = datos.cumplimientoId || null;

  let cumplimiento = null;

  if (cumplimientoId) {
    cumplimiento = cumplimientos.find((item) =>
      mismoId(item.id, cumplimientoId),
    );

    if (!cumplimiento || !cumplimientoActivo(cumplimiento)) {
      throw new Error("El requerimiento no está disponible para su gestión.");
    }
  }

  if (typeof datos.localizado !== "boolean") {
    throw new Error("Indica si el expediente fue localizado.");
  }

  const localizado = datos.localizado;

  const ubicacion = texto(datos.ubicacion);
  const etapa = texto(datos.etapa);
  const observaciones = texto(datos.observaciones);
  const fechaAudiencia = texto(datos.fechaAudiencia);

  if (localizado && !ubicacion) {
    throw new Error("Debes indicar la ubicación del expediente.");
  }

  if (localizado && !existeEnCatalogo(ETAPAS_JUICIO, etapa)) {
    throw new Error("Selecciona la etapa del juicio laboral.");
  }

  if (!localizado && !observaciones) {
    throw new Error(
      "Indica el motivo por el que no se localizó el expediente.",
    );
  }

  const acto = texto(datos.acto);

  if (!acto) {
    throw new Error("Debes identificar el acto reclamado o por cumplir.");
  }

  const fecha = ahoraISO();

  // Respaldo de las colecciones que se modificarán.

  const respaldo = [KEYS.localizaciones, KEYS.etapas, KEYS.bitacora].map(
    (clave) => ({
      clave,
      valor: localStorage.getItem(clave),
    }),
  );

  try {
    // Registro independiente de localización.

    const localizacion = crearRegistro("localizaciones", {
      amparoId,
      cumplimientoId,

      expedienteLaboral: amparo.expedienteLaboral,

      localizado,

      ubicacion: localizado ? ubicacion : "",

      acto,

      fecha,

      observaciones,
    });

    // Movimiento de bitácora.

    registrarMovimiento(
      amparoId,

      localizado ? "Expediente localizado" : "Expediente no localizado",

      localizado ? `Ubicación: ${ubicacion}. Acto: ${acto}` : observaciones,

      {
        localizacionId: localizacion.id,
        cumplimientoId,
      },
    );

    // Registrar la etapa únicamente si fue localizado.

    let etapaRegistrada = null;

    if (localizado) {
      etapaRegistrada = crearRegistro("etapas", {
        amparoId,

        cumplimientoId,

        localizacionId: localizacion.id,

        etapa,

        fecha,

        fechaAudiencia: ["fecha-audiencia", "fecha-lejana"].includes(etapa)
          ? fechaAudiencia || null
          : null,

        observaciones,
      });

      registrarMovimiento(
        amparoId,

        "Etapa del juicio registrada",

        etiquetaCatalogo(ETAPAS_JUICIO, etapa),

        {
          etapaId: etapaRegistrada.id,
          cumplimientoId,
        },
      );
    }

    return {
      localizacion,
      etapa: etapaRegistrada,
    };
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
// COMPONENTES VISUALES
// ============================================================

function campo(etiqueta, valor) {
  return `
    <div class="ai-detail-field">
      <span>${e(etiqueta)}</span>
      <strong>${e(valor || "—")}</strong>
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

function etiquetaContexto(item, detalle) {
  if (!item.cumplimientoId) {
    return "Amparo original";
  }

  const cumplimiento = detalle.cumplimientos.find((registro) =>
    mismoId(registro.id, item.cumplimientoId),
  );

  return cumplimiento?.oficioRequerimiento
    ? `Cumplimiento · ${cumplimiento.oficioRequerimiento}`
    : "Requerimiento de cumplimiento";
}

// ============================================================
// CONSULTAR EXPEDIENTE LABORAL
// ============================================================

function renderReferenciaExpediente(amparo) {
  const expediente = buscarExpedienteLaboral(amparo.expedienteLaboral);

  if (!expediente) {
    return `
      <div class="ai-local-notice warning">
        El expediente no se encontró en el registro digital.
        Puedes registrar su localización manualmente.
      </div>
    `;
  }

  return `
    <div class="ai-local-notice success">

      <strong>
        <i class="fa-solid fa-circle-check"></i>
        Expediente encontrado en el registro digital
      </strong>

      <div class="ai-detail-grid">

        ${campo("Actor", expediente.actor)}

        ${campo("Demandado", expediente.demandado)}

        ${campo("Estado", expediente.estado)}

        ${campo("Ubicación registrada", expediente.ubicacion)}

${campo(
  "Área detectada automáticamente",
  obtenerUbicacionAutomatica(amparo.expedienteLaboral) || "Por confirmar",
)}

      </div>

      <small>
        Verifica la ubicación real antes de confirmar.
      </small>

    </div>
  `;
}

// ============================================================
// FORMULARIO
// ============================================================

function renderFormulario(detalle, opciones = {}) {
  const { amparo, cumplimientos } = detalle;

  if (amparo.archivadoEn) {
    return `
      <div class="ai-local-notice">
        El amparo está archivado. Solo puedes consultar
        su historial.
      </div>
    `;
  }

  const activos = cumplimientos.filter(cumplimientoActivo);

  const seleccionado = activos.find((item) =>
    mismoId(item.id, opciones.cumplimientoId),
  );

  return `
    ${renderReferenciaExpediente(amparo)}

    <form id="aiLocalizacionForm" class="ai-local-form">

      <div class="ai-local-grid">

        <label class="ai-local-field ai-local-full">

          <span>Asunto que se está atendiendo</span>

          <select id="aiLocalContexto">

            <option value="">
              Amparo original
            </option>

            ${activos
              .map(
                (item) => `
              <option
                value="${e(item.id)}"
                ${mismoId(item.id, seleccionado?.id) ? "selected" : ""}
              >
                Cumplimiento ·
                ${e(item.oficioRequerimiento || item.id)}
              </option>
            `,
              )
              .join("")}

          </select>

        </label>

        <label class="ai-local-field">

          <span>Expediente laboral</span>

          <input
            type="text"
            value="${e(amparo.expedienteLaboral)}"
            readonly
          >

        </label>

        <label class="ai-local-field">

          <span>¿Se localizó el expediente? *</span>

          <select id="aiLocalEncontrado" required>

            <option value="">Selecciona...</option>
            <option value="si">Sí, localizado</option>
            <option value="no">No localizado</option>

          </select>

        </label>

        <label class="ai-local-field ai-local-full">

          <span id="aiLocalActoLabel">
            ${seleccionado ? "Acto por cumplir" : "Acto reclamado"}
          </span>

          <textarea
            id="aiLocalActo"
            rows="3"
            required
          >${e(
            seleccionado ? seleccionado.actoPorCumplir : amparo.actoReclamado,
          )}</textarea>

        </label>

      </div>

      <fieldset
        id="aiLocalCamposEncontrado"
        class="ai-local-fieldset"
        hidden
        disabled
      >

        <legend>Ubicación y etapa del juicio</legend>

        <div class="ai-local-grid">

          <label class="ai-local-field">

            <span>Ubicación del expediente *</span>

            <select id="aiLocalUbicacion" required>

              <option value="">Selecciona...</option>

              ${UBICACIONES_EXPEDIENTE.map(
                (item) => `
                <option value="${e(item)}">
                  ${e(item)}
                </option>
              `,
              ).join("")}

            </select>

          </label>

          <label
            class="ai-local-field"
            id="aiLocalOtraWrapper"
            hidden
          >

            <span>Especificar ubicación *</span>

            <input
              type="text"
              id="aiLocalOtraUbicacion"
              disabled
            >

          </label>

          <label class="ai-local-field">

            <span>Etapa del juicio laboral *</span>

            <select id="aiLocalEtapa" required>

              <option value="">Selecciona...</option>

              ${ETAPAS_JUICIO.map(
                (item) => `
                <option value="${e(item.clave)}">
                  ${e(item.etiqueta)}
                </option>
              `,
              ).join("")}

            </select>

          </label>

          <label
            class="ai-local-field"
            id="aiLocalAudienciaWrapper"
            hidden
          >

            <span>Fecha de audiencia</span>

            <input
              type="date"
              id="aiLocalAudiencia"
              disabled
            >

          </label>

        </div>

      </fieldset>

      <label class="ai-local-field">

        <span>Observaciones</span>

        <textarea
          id="aiLocalObservaciones"
          rows="3"
          placeholder="Describe la situación del expediente..."
        ></textarea>

      </label>

      <p id="aiLocalError" role="alert" hidden></p>

      <div class="ai-local-actions">

        <button
          type="submit"
          class="mesas-primary-btn"
        >
          <i class="fa-solid fa-floppy-disk"></i>
          Guardar localización
        </button>

      </div>

    </form>
  `;
}

// ============================================================
// HISTORIAL DE LOCALIZACIONES
// ============================================================

function renderHistorialLocalizaciones(detalle) {
  const registros = ordenarHistorial(detalle.localizaciones);

  if (!registros.length) {
    return `
      <div class="ai-detail-empty">
        <i class="fa-solid fa-location-dot"></i>
        <strong>Expediente por localizar</strong>
        <p>No hay localizaciones registradas.</p>
      </div>
    `;
  }

  return registros
    .map(
      (item) => `
    <article class="ai-detail-record">

      <div class="ai-detail-record-header">

        <h3>${e(etiquetaContexto(item, detalle))}</h3>

        <span class="ai-status ${item.localizado ? "success" : "warning"}">
          ${item.localizado ? "Localizado" : "No localizado"}
        </span>

      </div>

      <div class="ai-detail-grid">

        ${campo("Ubicación", item.ubicacion)}

        ${campo("Fecha", formatDateTime(item.fecha))}

        ${campo("Registrado por", item.creadoPor)}

        ${campo("Acto identificado", item.acto)}

        ${campo("Observaciones", item.observaciones)}

      </div>

    </article>
  `,
    )
    .join("");
}

// ============================================================
// HISTORIAL DE ETAPAS
// ============================================================

function renderHistorialEtapas(detalle) {
  const registros = ordenarHistorial(detalle.etapas);

  if (!registros.length) {
    return `
      <div class="ai-detail-empty">

        <i class="fa-solid fa-list-check"></i>

        <strong>Sin etapas registradas</strong>

        <p>
          Las etapas aparecerán al confirmar
          la localización del expediente.
        </p>

      </div>
    `;
  }

  return registros
    .map(
      (item) => `
    <article class="ai-detail-record">

      <div class="ai-detail-record-header">

        <h3>
          ${e(etiquetaCatalogo(ETAPAS_JUICIO, item.etapa))}
        </h3>

        <span class="ai-status normal">
          ${e(etiquetaContexto(item, detalle))}
        </span>

      </div>

      <div class="ai-detail-grid">

        ${campo("Fecha de registro", formatDateTime(item.fecha))}

        ${campo("Registrado por", item.creadoPor)}

        ${
          item.fechaAudiencia
            ? campo("Fecha de audiencia", formatDate(item.fechaAudiencia))
            : ""
        }

        ${campo("Observaciones", item.observaciones)}

      </div>

    </article>
  `,
    )
    .join("");
}

// ============================================================
// RENDER PRINCIPAL
// ============================================================

export function renderPanelLocalizacion(detalle, opciones = {}) {
  return `
    ${seccion(
      "Localización del expediente laboral",
      "Identifica el expediente, su ubicación y la etapa del juicio.",
      renderFormulario(detalle, opciones),
    )}

    ${seccion(
      "Historial de localizaciones",
      "Consulta las búsquedas realizadas.",
      renderHistorialLocalizaciones(detalle),
    )}

    ${seccion(
      "Historial de etapas del juicio",
      "Seguimiento de las etapas registradas.",
      renderHistorialEtapas(detalle),
    )}
  `;
}

// ============================================================
// EVENTOS
// ============================================================

export function configurarLocalizacion(host, detalle, alGuardar) {
  const form = host.querySelector("#aiLocalizacionForm");

  if (!form) return;

  const campo = (id) => form.querySelector(`#${id}`);

  const valor = (id) => campo(id)?.value.trim() || "";

  const encontrados = campo("aiLocalEncontrado");

  const contexto = campo("aiLocalContexto");

  const camposEncontrado = campo("aiLocalCamposEncontrado");

  const ubicacion = campo("aiLocalUbicacion");

  const etapa = campo("aiLocalEtapa");

  const observaciones = campo("aiLocalObservaciones");

  const error = campo("aiLocalError");

  // Cambiar entre amparo original y cumplimiento.

  contexto.onchange = () => {
    const cumplimiento = detalle.cumplimientos.find((item) =>
      mismoId(item.id, contexto.value),
    );

    campo("aiLocalActoLabel").textContent = cumplimiento
      ? "Acto por cumplir"
      : "Acto reclamado";

    campo("aiLocalActo").value = cumplimiento
      ? cumplimiento.actoPorCumplir || ""
      : detalle.amparo.actoReclamado || "";

    encontrados.value = "";
    ubicacion.value = "";
    etapa.value = "";

    campo("aiLocalOtraUbicacion").value = "";
    campo("aiLocalAudiencia").value = "";

    observaciones.value = "";
    error.hidden = true;

    encontrados.onchange();
  };

  // Mostrar los campos únicamente si fue localizado.

  encontrados.onchange = () => {
    const localizado = encontrados.value === "si";

    camposEncontrado.hidden = !localizado;
    camposEncontrado.disabled = !localizado;

    observaciones.required = encontrados.value === "no";

    // Recuperar automáticamente el área del expediente.

    if (localizado) {
      const area = obtenerUbicacionAutomatica(detalle.amparo.expedienteLaboral);

      ubicacion.value = area || "";
    } else {
      ubicacion.value = "";
    }

    ubicacion.onchange();
    etapa.onchange();
  };

  // Mostrar otra ubicación.

  ubicacion.onchange = () => {
    const mostrar =
      encontrados.value === "si" && ubicacion.value === "Otra ubicación";

    campo("aiLocalOtraWrapper").hidden = !mostrar;

    const input = campo("aiLocalOtraUbicacion");

    input.disabled = !mostrar;
    input.required = mostrar;
  };

  // Mostrar fecha de audiencia.

  etapa.onchange = () => {
    const mostrar =
      encontrados.value === "si" &&
      ["fecha-audiencia", "fecha-lejana"].includes(etapa.value);

    campo("aiLocalAudienciaWrapper").hidden = !mostrar;

    campo("aiLocalAudiencia").disabled = !mostrar;
  };

  // Guardar información.

  form.onsubmit = (event) => {
    event.preventDefault();

    error.hidden = true;

    if (!["si", "no"].includes(encontrados.value)) {
      error.textContent = "Indica si se localizó el expediente.";
      error.hidden = false;
      return;
    }

    try {
      registrarLocalizacion(detalle.amparo.id, {
        cumplimientoId: contexto.value || null,

        localizado: encontrados.value === "si",

        ubicacion:
          ubicacion.value === "Otra ubicación"
            ? valor("aiLocalOtraUbicacion")
            : ubicacion.value,

        etapa: etapa.value,

        acto: valor("aiLocalActo"),

        fechaAudiencia: valor("aiLocalAudiencia"),

        observaciones: valor("aiLocalObservaciones"),
      });
    } catch (err) {
      error.textContent = err.message || "No se pudo guardar la localización.";

      error.hidden = false;

      return;
    }

    alGuardar?.(contexto.value || null);
  };

  encontrados.onchange();
}
