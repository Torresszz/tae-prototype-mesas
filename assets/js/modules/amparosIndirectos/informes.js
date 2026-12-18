// ============================================================
// INFORMES - AMPAROS INDIRECTOS
// assets/js/modules/amparosIndirectos/informes.js
// ============================================================

import { getSession } from "../../auth.js";

import { escapeHTML, formatDateTime } from "../../utils.js";

import { showModal, closeForm } from "../../forms/formHelper.js";

import {
  KEYS,
  obtenerDetalleAmparo,
  crearRegistro,
  actualizarRegistro,
  registrarMovimiento,
  mismoId,
} from "./store.js";

import {
  renderGestionInforme,
  configurarGestionInformes,
} from "./gestionInformes.js";

import { validarEnvioFirma, enviarInformeAFirma } from "./firma.js";

import {
  TIPOS_INFORME,
  SENTIDOS_INFORME,
  AUTORIDADES_FIRMANTES,
  existeEnCatalogo,
  etiquetaCatalogo,
  obtenerTipoPlazo,
} from "./catalogos.js";

import {
  validarNuevoInforme,
  obtenerResolucionActual,
  etiquetaEstadoInforme,
  claseEstado,
  expedienteLocalizado,
} from "./estados.js";

import { obtenerTiempoRestante, confirmarFechaLimite } from "./plazos.js";

const e = escapeHTML;

// ============================================================
// UTILIDADES
// ============================================================

function texto(valor) {
  return String(valor ?? "").trim();
}

function exigirPermiso() {
  if (getSession()?.rol !== "amparos-indirectos") {
    throw new Error("No tienes permiso para gestionar informes.");
  }
}

function puedeEditar(detalle) {
  return (
    !detalle.amparo.archivadoEn &&
    !obtenerResolucionActual(detalle.resoluciones)
  );
}

// ============================================================
// GUARDAR BORRADOR
// ============================================================

export function guardarBorradorInforme(amparoId, datos = {}) {
  exigirPermiso();

  const detalle = obtenerDetalleAmparo(amparoId);

  if (!detalle) {
    throw new Error("No se encontró el amparo.");
  }

  if (!puedeEditar(detalle)) {
    throw new Error("Este amparo ya no permite elaborar informes.");
  }

  const tipo = texto(datos.tipo);

  if (!existeEnCatalogo(TIPOS_INFORME, tipo)) {
    throw new Error("Tipo de informe incorrecto.");
  }

  const sentido = texto(datos.sentido);

  if (!existeEnCatalogo(SENTIDOS_INFORME, sentido)) {
    throw new Error("Selecciona el sentido del informe.");
  }

  const fundamentos = texto(datos.fundamentos);

  if (!fundamentos) {
    throw new Error("Captura el contenido o fundamentos del informe.");
  }

  // Buscar el plazo correspondiente al informe.

  const plazo = detalle.plazos.find(
    (item) =>
      item.tipoInforme === tipo &&
      !["cumplido", "sin-efecto"].includes(item.estado),
  );

  if (!plazo) {
    throw new Error("No existe un plazo activo para este informe.");
  }

  const anterior = datos.informeId
    ? detalle.informes.find((item) => mismoId(item.id, datos.informeId))
    : null;

  if (datos.informeId) {
    if (
      !anterior ||
      anterior.estado !== "borrador" ||
      anterior.tipo !== tipo ||
      !mismoId(anterior.plazoId, plazo.id)
    ) {
      throw new Error("El informe no está disponible para edición.");
    }
  } else {
    const validacion = validarNuevoInforme(detalle, tipo);

    if (!validacion.ok) {
      throw new Error(validacion.error);
    }
  }

  const firmantesRequeridos = [
    ...new Set(
      Array.isArray(datos.firmantesRequeridos)
        ? datos.firmantesRequeridos
        : anterior?.firmantesRequeridos || [],
    ),
  ];

  if (
    firmantesRequeridos.some(
      (clave) => !existeEnCatalogo(AUTORIDADES_FIRMANTES, clave),
    )
  ) {
    throw new Error("Se seleccionó una autoridad firmante inválida.");
  }

  const campos = {
    sentido,

    oficio: texto(datos.oficio),

    fundamentos,

    anexos: texto(datos.anexos),

    observaciones: texto(datos.observaciones),

    firmantesRequeridos,
  };

  // Respaldo de las colecciones modificadas.

  const respaldo = [KEYS.informes, KEYS.bitacora].map((clave) => ({
    clave,
    valor: localStorage.getItem(clave),
  }));

  try {
    let informe;

    if (anterior) {
      informe = actualizarRegistro("informes", anterior.id, campos);
    } else {
      informe = crearRegistro("informes", {
        amparoId,

        plazoId: plazo.id,

        tipo,

        ...campos,

        estado: "borrador",

        documentoId: null,

        enviadoFirmaEn: null,

        enviadoFirmaPor: null,

        fechaFirma: null,

        firmadoPor: null,

        fechaPresentacion: null,

        acuseDocumentoId: null,
      });
    }

    registrarMovimiento(
      amparoId,

      anterior ? "Informe actualizado" : "Informe elaborado",

      `${etiquetaCatalogo(TIPOS_INFORME, tipo)} · ${etiquetaCatalogo(
        SENTIDOS_INFORME,
        sentido,
      )}`,

      {
        informeId: informe.id,
        plazoId: plazo.id,
      },
    );

    return informe;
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

function estadoVisual(clave, etiqueta) {
  return `
    <span class="ai-status ${e(claseEstado(clave))}">
      ${e(etiqueta)}
    </span>
  `;
}

// ============================================================
// RENDERIZAR PLAZO
// ============================================================

function renderPlazo(plazo, detalle, opciones) {
  const tipo = obtenerTipoPlazo(plazo.plazoClave);

  const tiempo = obtenerTiempoRestante(plazo);

  const permiteConfirmar =
    puedeEditar(detalle) &&
    !plazo.fechaLimite &&
    plazo.estado !== "cumplido" &&
    plazo.estado !== "sin-efecto";

  return `
    <article class="ai-detail-record ${
      mismoId(plazo.id, opciones.plazoId) ? "ai-detail-selected" : ""
    }">

      <div class="ai-detail-record-header">

        <h3>
          Plazo: ${e(tipo?.etiqueta || plazo.plazoClave)}
        </h3>

        ${estadoVisual(tiempo.estado, tiempo.texto)}

      </div>

      <div class="ai-detail-grid">

        ${campo(
          "Fecha de notificación",
          formatDateTime(plazo.fechaNotificacion),
        )}

        ${campo(
          "Fecha límite",
          plazo.fechaLimite
            ? formatDateTime(plazo.fechaLimite)
            : "Por confirmar",
        )}

      </div>

      ${
        permiteConfirmar
          ? `
            <form
              class="ai-local-form"
              data-ai-form="plazo"
              data-plazo-id="${e(plazo.id)}"
            >

              <div class="ai-local-notice">
                Confirma el vencimiento indicado por el
                juzgado mientras se validan las reglas
                de cómputo de días.
              </div>

              <label class="ai-local-field">

                <span>Fecha y hora de vencimiento *</span>

                <input
                  type="datetime-local"
                  name="fechaLimite"
                  required
                >

              </label>

              <p class="ai-informe-error" role="alert" hidden></p>

              <div class="ai-local-actions">

                <button
                  type="submit"
                  class="mesas-secondary-btn"
                >
                  Confirmar vencimiento
                </button>

              </div>

            </form>
          `
          : ""
      }

    </article>
  `;
}

// ============================================================
// FORMULARIO DE INFORME
// ============================================================

function renderFormularioInforme(detalle, tipo, informe = null) {
  const { amparo } = detalle;

  return `
    <form
      class="ai-local-form ai-informe-form"
      data-ai-form="informe"
      data-tipo="${e(tipo.clave)}"
      data-informe-id="${e(informe?.id || "")}"
    >

      <div class="ai-local-notice">

        <strong>Datos del amparo</strong>

        <div class="ai-detail-grid">

          ${campo("Amparo", amparo.numeroAmparo)}

          ${campo("Expediente laboral", amparo.expedienteLaboral)}

          ${campo("Quejoso", amparo.quejoso)}

          ${campo("Juzgado", amparo.juzgado)}

          ${campo("Acto reclamado", amparo.actoReclamado)}

        </div>

      </div>

      ${
        !expedienteLocalizado(detalle.localizaciones)
          ? `
            <div class="ai-local-notice warning">
              El expediente todavía no está localizado.
              Puedes preparar un borrador mientras se
              completa su localización.
            </div>
          `
          : ""
      }

      <div class="ai-local-grid">

        <label class="ai-local-field">

          <span>Tipo de informe</span>

          <input
            value="${e(tipo.etiqueta)}"
            readonly
          >

        </label>

        <label class="ai-local-field">

          <span>Número de oficio</span>

          <input
            type="text"
            name="oficio"
            value="${e(informe?.oficio || "")}"
            placeholder="Número de oficio"
          >

        </label>

        <label class="ai-local-field ai-local-full">

          <span>Sentido del informe *</span>

          <select name="sentido" required>

            <option value="">Selecciona...</option>

            ${SENTIDOS_INFORME.map(
              (item) => `
              <option
                value="${e(item.clave)}"
                ${informe?.sentido === item.clave ? "selected" : ""}
              >
                ${e(item.etiqueta)}
              </option>
            `,
            ).join("")}

          </select>

        </label>

        <div class="ai-local-field ai-local-full">

  <span>Autoridades firmantes</span>

  <div class="ai-firmantes-grid">

    ${AUTORIDADES_FIRMANTES.map(
      (item) => `
      <label class="ai-firmante-option">

        <input
          type="checkbox"
          name="firmantes"
          value="${e(item.clave)}"
          ${informe?.firmantesRequeridos?.includes(item.clave) ? "checked" : ""}
        >

        <span>${e(item.etiqueta)}</span>

      </label>
    `,
    ).join("")}

  </div>

  <small>
    Selecciona las autoridades que deberán firmar el informe.
  </small>

</div>

<label class="ai-local-field ai-local-full">
  <span>Contenido y fundamentos *</span>

          <textarea
            name="fundamentos"
            rows="7"
            required
            placeholder="Redacta el contenido del informe..."
          >${e(informe?.fundamentos || "")}</textarea>

        </label>

        <label class="ai-local-field ai-local-full">

          <span>Descripción de anexos</span>

          <textarea
            name="anexos"
            rows="3"
            placeholder="Describe los documentos que acompañarán al informe..."
          >${e(informe?.anexos || "")}</textarea>

        </label>

        <label class="ai-local-field ai-local-full">

          <span>Observaciones</span>

          <textarea
            name="observaciones"
            rows="3"
          >${e(informe?.observaciones || "")}</textarea>

        </label>

      </div>

      <p class="ai-informe-error" role="alert" hidden></p>

      <div class="ai-local-actions">

        <button
          type="submit"
          class="mesas-primary-btn"
        >
          <i class="fa-solid fa-floppy-disk"></i>

          ${informe ? "Guardar cambios" : "Guardar borrador"}

        </button>

      </div>

    </form>
  `;
}

// ============================================================
// CONSULTAR INFORME GUARDADO
// ============================================================

function renderRegistroInforme(informe, detalle, tipo) {
  const editable = informe.estado === "borrador" && puedeEditar(detalle);

  const validacionFirma = validarEnvioFirma(detalle, informe);

  const enFirma = informe.estado === "en-firma";

  return `
    <article class="ai-detail-record">

      <div class="ai-detail-record-header">

        <h3>${e(tipo.etiqueta)}</h3>

        ${estadoVisual(informe.estado, etiquetaEstadoInforme(informe.estado))}

      </div>

            ${
              informe.estado === "borrador" && informe.rechazoObservacion
                ? `<div class="ai-local-notice">
               <strong>Rechazado por la Magistrada</strong>
               (${e(formatDateTime(informe.rechazadoEn))}):<br>
               ${e(informe.rechazoObservacion)}
             </div>`
                : ""
            }

      <div class="ai-detail-grid">

        ${campo("Oficio", informe.oficio)}

        ${campo("Sentido", etiquetaCatalogo(SENTIDOS_INFORME, informe.sentido))}

        ${campo("Elaborado por", informe.creadoPor)}

        ${campo("Fecha de elaboración", formatDateTime(informe.creadoEn))}

        ${campo(
          "Documento",
          informe.documentoId
            ? "Documento registrado"
            : "Pendiente de adjuntar",
        )}

        ${campo("Presentación", formatDateTime(informe.fechaPresentacion))}

      </div>

      <div class="ai-informe-record-actions">

        <button
          type="button"
          class="mesas-secondary-btn ai-informe-open-btn"
          data-ai-abrir-informe="${e(tipo.clave)}"
          data-informe-id="${e(informe.id)}"
        >

          <i class="fa-solid ${editable ? "fa-pen-to-square" : "fa-eye"}"></i>

          ${editable ? "Editar informe" : "Consultar informe"}

        </button>

        ${
          editable
            ? `

          <button
            type="button"
            class="mesas-secondary-btn ai-informe-open-btn"
            data-ai-adjuntar-informe="${e(informe.id)}"
          >

            <i class="fa-solid fa-paperclip"></i>

            ${
              informe.documentoId ? "Sustituir documento" : "Adjuntar documento"
            }

          </button>

          <button
            type="button"
            class="mesas-primary-btn ai-informe-send-btn"
            data-ai-enviar-firma="${e(informe.id)}"
            ${!validacionFirma.ok ? "disabled" : ""}
          >

            <i class="fa-solid fa-paper-plane"></i>

            Enviar a firma de Presidencia

          </button>

          ${
            !validacionFirma.ok
              ? `

            <small class="ai-firma-ayuda">

              ${e(validacionFirma.error)}

            </small>

          `
              : ""
          }

        `
            : ""
        }

        ${
          enFirma
            ? `

          <div class="ai-firma-notice">

            <i class="fa-solid fa-clock"></i>

            <div>

              <strong>

                Pendiente de firma

              </strong>

              <span>

                Enviado:
                ${e(formatDateTime(informe.enviadoFirmaEn))}

              </span>

              <small>

                El informe permanecerá bloqueado
                mientras se encuentra en firma.

              </small>

            </div>

          </div>

        `
            : ""
        }

      </div>

      <!-- FIRMA Y PRESENTACIÓN DEL INFORME -->

      ${renderGestionInforme(detalle, informe)}

    </article>
  `;
}
// ============================================================
// PANEL POR TIPO DE INFORME
// ============================================================

function renderTipoInforme(detalle, tipo, opciones) {
  const informes = detalle.informes.filter((item) => item.tipo === tipo.clave);

  const plazos = detalle.plazos.filter(
    (item) => item.tipoInforme === tipo.clave,
  );

  const tienePlazo = plazos.some(
    (item) => !["cumplido", "sin-efecto"].includes(item.estado),
  );

  const puedeCrear = tienePlazo && validarNuevoInforme(detalle, tipo.clave).ok;

  return `
    <section class="ai-detail-section">

      <header class="ai-detail-section-header">

        <h2>${e(tipo.etiqueta)}</h2>

        <p>
          Elaboración, documentación, firma y presentación.
        </p>

      </header>

      <div class="ai-detail-section-body">

        ${plazos.map((plazo) => renderPlazo(plazo, detalle, opciones)).join("")}

        ${informes
          .map((informe) => renderRegistroInforme(informe, detalle, tipo))
          .join("")}

        ${
          puedeCrear
            ? `
  <button
    type="button"
    class="mesas-primary-btn ai-informe-open-btn"
    data-ai-abrir-informe="${e(tipo.clave)}"
  >
    <i class="fa-solid fa-file-pen"></i>
    Elaborar ${e(tipo.etiqueta.toLowerCase())}
  </button>
`
            : !informes.length
              ? `
                <div class="ai-detail-empty">

                  <i class="fa-regular fa-file-lines"></i>

                  <strong>Sin informe registrado</strong>

                  <p>
                    No hay un plazo activo disponible
                    para elaborar este informe.
                  </p>

                </div>
              `
              : ""
        }

      </div>

    </section>
  `;
}

// ============================================================
// RENDER PRINCIPAL
// ============================================================

export function renderPanelInformes(detalle, opciones = {}) {
  return `
    <div class="ai-informes-layout">

      ${TIPOS_INFORME.map((tipo) =>
        renderTipoInforme(detalle, tipo, opciones),
      ).join("")}

    </div>
  `;
}
// ============================================================
// MODAL DE ELABORACIÓN, EDICIÓN Y CONSULTA
// ============================================================

function abrirModalInforme(amparoId, tipoClave, informeId, alGuardar) {
  exigirPermiso();

  const detalle = obtenerDetalleAmparo(amparoId);

  if (!detalle) return;

  const tipo = TIPOS_INFORME.find((item) => item.clave === tipoClave);

  if (!tipo) return;

  const informe = informeId
    ? detalle.informes.find(
        (item) => mismoId(item.id, informeId) && item.tipo === tipoClave,
      )
    : null;

  if (informeId && !informe) return;

  // Validar la creación de un informe nuevo.

  if (!informe) {
    const validacion = validarNuevoInforme(detalle, tipoClave);

    if (!validacion.ok) {
      alert(validacion.error);
      return;
    }

    const plazoActivo = detalle.plazos.some(
      (plazo) =>
        plazo.tipoInforme === tipoClave &&
        !["cumplido", "sin-efecto"].includes(plazo.estado),
    );

    if (!plazoActivo) {
      alert("No existe un plazo activo para este informe.");
      return;
    }
  }

  const editable = informe
    ? informe.estado === "borrador" && puedeEditar(detalle)
    : true;

  const titulo = !informe
    ? `Elaborar ${tipo.etiqueta.toLowerCase()}`
    : editable
      ? `Editar ${tipo.etiqueta.toLowerCase()}`
      : `Consultar ${tipo.etiqueta.toLowerCase()}`;

  showModal(`

    <div
      id="aiInformeModal"
      class="ai-informe-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="aiInformeModalTitle"
    >

      <!-- ENCABEZADO -->

      <header class="ai-informe-modal-header">

        <div class="ai-informe-modal-icon">
          <i class="fa-solid fa-file-pen"></i>
        </div>

        <div class="ai-informe-modal-heading">

          <span>
            Mesa de Amparos Indirectos
          </span>

          <h2 id="aiInformeModalTitle">
            ${e(titulo)}
          </h2>

          <p>
            Amparo ${e(detalle.amparo.numeroAmparo)}
            · Expediente
            ${e(detalle.amparo.expedienteLaboral)}
          </p>

        </div>

        <button
          type="button"
          id="aiCerrarInformeModal"
          class="ai-informe-modal-close"
          aria-label="Cerrar"
        >
          <i class="fa-solid fa-xmark"></i>
        </button>

      </header>

      <!-- CONTENIDO CON SCROLL -->

      <div class="ai-informe-modal-body">

        ${
          editable
            ? renderFormularioInforme(detalle, tipo, informe)
            : `
              <div class="ai-informe-consulta">

                <div class="ai-local-notice">

                  <strong>Información del informe</strong>

                  <div class="ai-detail-grid">

                    ${campo("Tipo de informe", tipo.etiqueta)}

                    ${campo("Estado", etiquetaEstadoInforme(informe.estado))}

                    ${campo("Oficio", informe.oficio)}

                    ${campo(
                      "Sentido",
                      etiquetaCatalogo(SENTIDOS_INFORME, informe.sentido),
                    )}

                  </div>

                </div>

                <div class="ai-informe-consulta-field">

                  ${campo("Contenido y fundamentos", informe.fundamentos)}

                </div>

                <div class="ai-informe-consulta-field">

                  ${campo("Anexos", informe.anexos)}

                </div>

                <div class="ai-informe-consulta-field">

                  ${campo("Observaciones", informe.observaciones)}

                </div>

              </div>
            `
        }

      </div>

      <!-- BOTONES FIJOS -->

      <footer class="ai-informe-modal-footer">

        <button
          type="button"
          class="mesas-modal-cancel"
          id="aiCancelarInformeModal"
        >
          ${editable ? "Cancelar" : "Cerrar"}
        </button>

      </footer>

    </div>

  `);

  const modal = document.getElementById("aiInformeModal");

  if (!modal) return;

  modal.querySelector("#aiCerrarInformeModal").onclick = closeForm;

  modal.querySelector("#aiCancelarInformeModal").onclick = closeForm;

  if (editable) {
    const form = modal.querySelector('[data-ai-form="informe"]');

    form.id = "aiInformeModalForm";

    // Reutilizar el botón de guardado existente
    // y trasladarlo al footer fijo del modal.

    const acciones = form.querySelector(".ai-local-actions");

    const guardar = acciones.querySelector('button[type="submit"]');

    guardar.setAttribute("form", form.id);

    modal.querySelector(".ai-informe-modal-footer").appendChild(guardar);

    acciones.remove();

    // Reutilizar la lógica de guardado existente.

    configurarInformes(
      modal,
      detalle,

      () => {
        closeForm();

        alGuardar?.();
      },
    );
  }
}
// ============================================================
// CONFIGURAR EVENTOS
// ============================================================

export function configurarInformes(
  host,
  detalle,
  alGuardar,
  abrirDocumentos = null,
) {
  configurarGestionInformes(host, detalle, alGuardar);

  // ADJUNTAR DOCUMENTO

  host.querySelectorAll("[data-ai-adjuntar-informe]").forEach((btn) => {
    btn.onclick = () => {
      abrirDocumentos?.(btn.dataset.aiAdjuntarInforme);
    };
  });
  // Abrir modal de elaboración, edición o consulta.

  host.querySelectorAll("[data-ai-abrir-informe]").forEach((btn) => {
    btn.onclick = () => {
      abrirModalInforme(
        detalle.amparo.id,

        btn.dataset.aiAbrirInforme,

        btn.dataset.informeId || null,

        alGuardar,
      );
    };
  });

  // Formularios de informes y vencimientos.

  host.querySelectorAll("[data-ai-form]").forEach((form) => {
    form.onsubmit = (event) => {
      event.preventDefault();

      const error = form.querySelector(".ai-informe-error");

      error.hidden = true;

      const formData = new FormData(form);

      const datos = Object.fromEntries(formData);

      datos.firmantesRequeridos = formData.getAll("firmantes");

      try {
        exigirPermiso();

        if (form.dataset.aiForm === "informe") {
          guardarBorradorInforme(detalle.amparo.id, {
            ...datos,

            tipo: form.dataset.tipo,

            informeId: form.dataset.informeId || null,
          });
        } else if (form.dataset.aiForm === "plazo") {
          const actual = obtenerDetalleAmparo(detalle.amparo.id);

          if (!actual || !puedeEditar(actual)) {
            throw new Error("No puedes modificar los plazos de este amparo.");
          }

          const plazo = actual.plazos.find(
            (item) =>
              mismoId(item.id, form.dataset.plazoId) && item.tipo === "informe",
          );

          if (!plazo) {
            throw new Error("No se encontró el plazo.");
          }

          confirmarFechaLimite(plazo.id, datos.fechaLimite);
        }
      } catch (err) {
        error.textContent = err.message || "No se pudo guardar la información.";

        error.hidden = false;

        return;
      }

      alGuardar?.();
    };
  });
}
