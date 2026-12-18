// ============================================================
// PRESIDENCIA: INFORMES POR FIRMAR (Amparos Indirectos)
// assets/js/modules/amparosIndirectos/firmaPresidencia.js
// ============================================================

import { canSign } from "../../auth.js";

import { escapeHTML, formatDateTime } from "../../utils.js";

import { showModal, closeForm } from "../../forms/formHelper.js";

import { obtenerDetalleAmparo, mismoId } from "./store.js";

import {
  informesPorFirmar,
  autorizarInforme,
  rechazarInforme,
} from "./firma.js";

import {
  TIPOS_INFORME,
  SENTIDOS_INFORME,
  AUTORIDADES_FIRMANTES,
  etiquetaCatalogo,
} from "./catalogos.js";

import { etiquetaEstadoInforme } from "./estados.js";

import { visualizarDocumento } from "./documentos.js";

const e = escapeHTML;

function avisoCambio(cambio) {
  if (!cambio) return "";

  return `<p class="mampd-firma-obs">
    <i class="fa-solid fa-bell"></i>
    <strong>Amparos Indirectos cambió el archivo</strong>
    (${e(formatDateTime(cambio.en))} · ${e(cambio.por || "—")}):
    «${e(cambio.de || "—")}» → «${e(cambio.a || "—")}».
  </p>`;
}

// ------------------------------------------------------------
// TARJETA EN LA PÁGINA DE MESAS (#mesasInformesFirma)
// ------------------------------------------------------------
export function renderInformesPorFirmar() {
  const host = document.getElementById("mesasInformesFirma");

  if (!host) return;

  if (!canSign()) {
    host.innerHTML = "";

    return;
  }

  let pendientes = [];

  try {
    pendientes = informesPorFirmar();
  } catch (err) {
    console.error(err);
  }

  host.innerHTML = `
    <section class="mesas-recepcion-card">
      <div class="mesas-recepcion-card-header">
        <div>
          <span class="mesas-mini-eyebrow">Amparos Indirectos</span>
          <h2>Informes por firmar</h2>
        </div>
        <span class="mesas-recepcion-counter">${pendientes.length}</span>
      </div>

      <div class="mesas-recepcion-card-body">
        <p>
          ${
            pendientes.length
              ? `${pendientes.length} ${pendientes.length === 1 ? "informe espera" : "informes esperan"} tu revisión.`
              : "No hay informes pendientes de firma."
          }
        </p>

        ${pendientes.some((i) => i.cambioArchivo) ? `<p class="mampd-firma-obs"><i class="fa-solid fa-bell"></i> ${pendientes.filter((i) => i.cambioArchivo).length} con archivo modificado por la Mesa.</p>` : ""}

        <button type="button" class="mesas-secondary-btn mesas-recepcion-open-btn"
          id="mesasVerInformesPorFirmar" ${pendientes.length ? "" : "disabled"}>
          <i class="fa-solid fa-file-signature"></i>
          Ver informes
        </button>
      </div>
    </section>
  `;

  const boton = document.getElementById("mesasVerInformesPorFirmar");

  if (boton && pendientes.length) boton.onclick = abrirListaInformes;
}

// ------------------------------------------------------------
// LISTA
// ------------------------------------------------------------
function abrirListaInformes() {
  const pendientes = informesPorFirmar();

  showModal(`
    <div class="mesas-modal-shell mesas-recepcion-modal">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid fa-file-signature"></i></div>
        <div class="mesas-modal-header-text">
          <h2>Informes por firmar</h2>
          <p>Informes previos y justificados enviados por Amparos Indirectos.</p>
        </div>
      </header>

      <div class="mesas-modal-body">
        ${
          pendientes.length
            ? `<div class="mesas-recepcion-list">${pendientes
                .map((informe) => {
                  const amparo =
                    obtenerDetalleAmparo(informe.amparoId)?.amparo || {};

                  return `
            <article class="mesas-recepcion-item">
              <div class="mesas-recepcion-item-main">
                <div class="mesas-recepcion-item-top">
                  <strong>Amparo ${e(amparo.numeroAmparo || "—")} · ${e(etiquetaCatalogo(TIPOS_INFORME, informe.tipo))}</strong>
                </div>
                <div class="mesas-recepcion-item-grid">
                  <div><span>Juzgado</span><strong>${e(amparo.juzgado || "—")}</strong></div>
                  <div><span>Expediente laboral</span><strong>${e(amparo.expedienteLaboral || "—")}</strong></div>
                  <div><span>Sentido</span><strong>${e(etiquetaCatalogo(SENTIDOS_INFORME, informe.sentido))}</strong></div>
                  <div><span>Enviado</span><strong>${e(formatDateTime(informe.enviadoFirmaEn))} · ${e(informe.enviadoFirmaPor || "—")}</strong></div>
                </div>
                ${avisoCambio(informe.cambioArchivo)}
              </div>
              <div class="mesas-actions">
                <button type="button" class="mesas-primary-btn"
                  data-revisar-informe="${e(informe.id)}" data-amparo-id="${e(informe.amparoId)}">
                  <i class="fa-solid fa-magnifying-glass"></i> Revisar
                </button>
              </div>
            </article>`;
                })
                .join("")}</div>`
            : "<p>No hay informes pendientes de firma.</p>"
        }
      </div>

      <footer class="mesas-modal-footer">
        <button type="button" class="mesas-modal-cancel" id="mesasCerrarInformes">Cerrar</button>
      </footer>
    </div>
  `);

  document
    .getElementById("mesasCerrarInformes")
    ?.addEventListener("click", closeForm);

  document.querySelectorAll("[data-revisar-informe]").forEach((boton) => {
    boton.addEventListener("click", () =>
      abrirRevisionInforme(
        boton.dataset.amparoId,
        boton.dataset.revisarInforme,
      ),
    );
  });
}

// ------------------------------------------------------------
// REVISIÓN DE UN INFORME
// ------------------------------------------------------------
function campo(titulo, valor) {
  return `
    <div class="mesas-modal-info-item">
      <span>${e(titulo)}</span>
      <strong>${e(valor || "—")}</strong>
    </div>`;
}

function bloqueTexto(titulo, valor) {
  return `
    <div class="mesas-agenda-field full">
      <span>${e(titulo)}</span>
      <p style="white-space:pre-wrap;margin:4px 0 0">${e(valor || "—")}</p>
    </div>`;
}

function abrirRevisionInforme(amparoId, informeId) {
  if (!canSign()) return;

  const detalle = obtenerDetalleAmparo(amparoId);

  const informe = detalle?.informes.find((i) => mismoId(i.id, informeId));

  if (!detalle || !informe || informe.estado !== "en-firma") {
    abrirListaInformes();

    return;
  }

  const { amparo } = detalle;

  const plazo = detalle.plazos.find((p) => mismoId(p.id, informe.plazoId));

  const firmantes = (informe.firmantesRequeridos || [])
    .map((c) => etiquetaCatalogo(AUTORIDADES_FIRMANTES, c))
    .join(", ");

  // Los demás informes del amparo (previo <-> justificado)
  const otros = detalle.informes.filter((i) => !mismoId(i.id, informe.id));

  showModal(`
    <div class="mesas-modal-shell" id="mampInfRevision">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid fa-file-signature"></i></div>
        <div class="mesas-modal-header-text">
          <h2>Revisar ${e(etiquetaCatalogo(TIPOS_INFORME, informe.tipo))}</h2>
          <p>Amparo ${e(amparo.numeroAmparo || "—")} · ${e(amparo.juzgado || "—")}</p>
        </div>
      </header>

      <div class="mesas-modal-body">

      ${avisoCambio(informe.cambioArchivo)}

        <div class="mesas-modal-info">
          ${campo("Amparo", amparo.numeroAmparo)}
          ${campo("Juzgado", amparo.juzgado)}
          ${campo("Expediente laboral", amparo.expedienteLaboral)}
          ${campo("Quejoso", amparo.quejoso)}
          ${campo("Acto reclamado", amparo.actoReclamado)}
          ${campo("Oficio del juzgado", amparo.oficio)}
          ${campo("Fecha límite del informe", plazo?.fechaLimite ? formatDateTime(plazo.fechaLimite) : "")}
        </div>

        <div class="mesas-modal-info">
          ${campo("Tipo de informe", etiquetaCatalogo(TIPOS_INFORME, informe.tipo))}
          ${campo("Oficio", informe.oficio)}
          ${campo("Sentido", etiquetaCatalogo(SENTIDOS_INFORME, informe.sentido))}
          ${campo("Firmantes requeridos", firmantes)}
          ${campo("Elaborado por", informe.creadoPor)}
          ${campo("Enviado", `${formatDateTime(informe.enviadoFirmaEn)} · ${informe.enviadoFirmaPor || "—"}`)}
        </div>

        ${bloqueTexto("Contenido y fundamentos", informe.fundamentos)}
        ${bloqueTexto("Anexos", informe.anexos)}
        ${bloqueTexto("Observaciones del informe", informe.observaciones)}

        <section class="mampd-firma-box">
          <header>
            <strong><i class="fa-regular fa-file-lines"></i> Documento a firmar</strong>
            <button type="button" class="mesas-secondary-btn" id="mampInfVer">
              <i class="fa-regular fa-eye"></i> Ver documento
            </button>
          </header>
        </section>

        ${
          otros.length
            ? `<section class="mampd-firma-box">
                <header><strong>Otros informes de este amparo</strong></header>
                <ul class="mampd-firma-list">
                  ${otros
                    .map(
                      (o) => `
                    <li>
                      <span class="mesas-stage-badge">${e(etiquetaEstadoInforme(o.estado))}</span>
                      <div>
                        <strong>${e(etiquetaCatalogo(TIPOS_INFORME, o.tipo))}</strong>
                        <small>Oficio ${e(o.oficio || "—")} · ${e(etiquetaCatalogo(SENTIDOS_INFORME, o.sentido))}</small>
                      </div>
                      ${
                        o.documentoId
                          ? `<button type="button" class="mesas-secondary-btn" data-otro-doc="${e(o.documentoId)}">
                               <i class="fa-regular fa-eye"></i> Ver
                             </button>`
                          : ""
                      }
                    </li>`,
                    )
                    .join("")}
                </ul>
              </section>`
            : ""
        }

        ${
          (informe.rechazos || []).length
            ? `<section class="mampd-firma-box">
                <header><strong>Rechazos anteriores</strong></header>
                <ul class="mampd-firma-list">
                  ${informe.rechazos
                    .map(
                      (r) => `
                    <li>
                      <span class="mesas-stage-badge mamp-warn">${e(formatDateTime(r.fecha))}</span>
                      <div><p class="mampd-firma-obs">${e(r.observacion)}</p></div>
                    </li>`,
                    )
                    .join("")}
                </ul>
              </section>`
            : ""
        }

        <label class="mesas-agenda-field full mampd-obs-field">
          <span><i class="fa-regular fa-comment-dots"></i> Observación <small>(obligatoria para rechazar)</small></span>
          <textarea id="mampInfObs" rows="4" maxlength="1500"
            placeholder="Indica qué debe corregirse; el informe volverá a Amparos Indirectos como borrador..."></textarea>
        </label>

        <p class="mesas-form-error" id="mampInfError" hidden></p>
      </div>

      <footer class="mesas-modal-footer">
        <button type="button" class="mesas-modal-cancel" id="mampInfVolver">Volver</button>
        <button type="button" class="mesas-secondary-btn mampd-btn-rechazar" id="mampInfRechazar">
          <i class="fa-solid fa-rotate-left"></i> Rechazar
        </button>
        <button type="button" class="mesas-modal-confirm" id="mampInfAutorizar">
          <i class="fa-solid fa-file-signature"></i> Autorizar
        </button>
      </footer>
    </div>
  `);

  const $ = (id) => document.getElementById(id);

  const mostrarError = (texto) => {
    $("mampInfError").textContent = texto;

    $("mampInfError").hidden = false;
  };

  $("mampInfVolver").onclick = abrirListaInformes;

  $("mampInfVer").onclick = () => {
    try {
      visualizarDocumento(amparoId, informe.documentoEnviadoId);
    } catch (err) {
      mostrarError(err.message);
    }
  };

  document.querySelectorAll("[data-otro-doc]").forEach((boton) => {
    boton.onclick = () => {
      try {
        visualizarDocumento(amparoId, boton.dataset.otroDoc);
      } catch (err) {
        mostrarError(err.message);
      }
    };
  });

  $("mampInfAutorizar").onclick = () => {
    try {
      autorizarInforme(amparoId, informe.id);

      terminar();
    } catch (err) {
      mostrarError(err.message);
    }
  };

  $("mampInfRechazar").onclick = () => {
    const observacion = $("mampInfObs").value.trim();

    if (!observacion) {
      mostrarError("Escribe la observación para poder rechazar.");

      $("mampInfObs").focus();

      return;
    }

    try {
      rechazarInforme(amparoId, informe.id, observacion);

      terminar();
    } catch (err) {
      mostrarError(err.message);
    }
  };
}

function terminar() {
  renderInformesPorFirmar();

  if (informesPorFirmar().length) {
    abrirListaInformes();
  } else {
    closeForm();
  }
}
