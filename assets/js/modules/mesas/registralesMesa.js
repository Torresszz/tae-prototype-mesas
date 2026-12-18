// ============================================================
// REGISTRALES OBSERVADOS (usuario de Mesa)
// assets/js/modules/mesas/registralesMesa.js
//
// Muestra los registrales de la mesa del usuario que la Asistente
// devolvió con observaciones, para atenderlos y regresarlos.
// ============================================================

import { escapeHTML } from "../../utils.js";

import { showModal, closeForm } from "../../forms/formHelper.js";

import { mesaUsuarioActual } from "./mesaUtils.js";

import {
  listarRegistrales,
  atenderObservacionRegistral,
  observacionPendiente,
  ESTADO_OBSERVADO,
  ETIQUETAS_ESTADO,
} from "../asistente/registralesStore.js";

import {
  asegurarExpediente,
  agregarDocumentoExpediente,
} from "../asistente/store.js";

import { soloFecha, fechaHora } from "../asistente/formato.js";

const e = escapeHTML;

function delaMesa() {
  const mesa = mesaUsuarioActual();

  return listarRegistrales().filter(
    (item) =>
      (item.seguimiento.observaciones || []).length > 0 &&
      (!mesa || Number(item.mesa) === Number(mesa)),
  );
}

export function renderRegistralesMesa() {
  const vista = document.querySelector('[data-mesas-vista="registrales-mesa"]');

  if (!vista) return;

  const items = delaMesa();

  const pendientes = items.filter(
    (i) => i.seguimiento.estado === ESTADO_OBSERVADO,
  ).length;

  vista.innerHTML = `
    <section class="mesas-fase6-section">
      <div class="mesas-fase4-header">
        <div>
          <span class="mesas-mini-eyebrow">Secretaría de Acuerdos</span>
          <h2>Registrales observados</h2>
          <p>Registrales que la Asistente de la Magistrada devolvió con observaciones.
             Pendientes por atender: <strong>${pendientes}</strong>.</p>
        </div>
      </div>

      <section class="mesas-secretaria-table-card">
        ${
          items.length
            ? `<div class="mesas-table-wrapper">
                <table class="mesas-fase6-table">
                  <thead><tr>
                    <th>Expediente</th><th>Sindicato</th><th>Observación</th><th>Estado</th><th>Acciones</th>
                  </tr></thead>
                  <tbody>
                    ${items
                      .map(({ demanda, seguimiento }) => {
                        const ultima = [
                          ...(seguimiento.observaciones || []),
                        ].pop();

                        return `
                      <tr>
                        <td><strong class="mesas-expediente-number">${e(demanda.expediente || "—")}</strong></td>
                        <td>${e(demanda.actor || "—")}</td>
                        <td>${e(ultima?.texto || "—")}<br><small>${e(fechaHora(ultima?.fecha))}</small></td>
                        <td>${e(ETIQUETAS_ESTADO[seguimiento.estado] || seguimiento.estado)}</td>
                        <td>${
                          seguimiento.estado === ESTADO_OBSERVADO
                            ? `<button type="button" class="mesas-primary-btn" data-atender="${e(demanda.id)}">Atender</button>`
                            : "—"
                        }</td>
                      </tr>`;
                      })
                      .join("")}
                  </tbody>
                </table>
              </div>`
            : `<div class="mesas-empty-state">
                <div class="mesas-empty-icon"><i class="fa-solid fa-people-group"></i></div>
                <strong>No hay registrales observados</strong>
                <span>Aquí aparecerán los que la Asistente devuelva a tu mesa.</span>
              </div>`
        }
      </section>
    </section>`;

  vista.onclick = (evento) => {
    const boton = evento.target.closest("[data-atender]");

    if (!boton) return;

    const item = items.find(
      (i) => String(i.demanda.id) === boton.dataset.atender,
    );

    if (item) abrirAtender(item);
  };
}

function abrirAtender({ demanda, seguimiento }) {
  const observacion = observacionPendiente(seguimiento);

  showModal(`
    <div class="mesas-modal-shell">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid fa-comment-dots"></i></div>
        <div class="mesas-modal-header-text">
          <h2>Atender observación</h2>
          <p>${e(demanda.expediente)} · ${e(demanda.actor || "")}</p>
        </div>
      </header>

      <div class="mesas-modal-body">
        <p><strong>Observación de la Asistente</strong> (${e(soloFecha(observacion?.fecha))}):</p>
        <p style="white-space:pre-wrap">${e(observacion?.texto || "—")}</p>

        <div class="mesas-fase6-form">
          <label class="mesas-fase6-field"><span>Cómo se atendió</span>
            <textarea id="regRespuesta" rows="4" maxlength="1500"></textarea></label>
          <label class="mesas-fase6-field"><span>Documento corregido (opcional)</span>
            <input id="regArchivo" type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"></label>
          <p class="mesas-fase6-error" id="regError" hidden></p>
        </div>
      </div>

      <footer class="mesas-modal-footer">
        <button type="button" class="mesas-modal-cancel" id="regCancelar">Cancelar</button>
        <button type="button" class="mesas-modal-confirm" id="regEnviar">Regresar a la Asistente</button>
      </footer>
    </div>`);

  const $ = (id) => document.getElementById(id);

  $("regCancelar").onclick = closeForm;

  $("regEnviar").onclick = async () => {
    try {
      const archivo = $("regArchivo").files?.[0];

      if (archivo) {
        const expediente = asegurarExpediente(demanda.actor);

        await agregarDocumentoExpediente(expediente.id, {
          archivo,
          categoria: "solicitud",
          descripcion: `Corrección de ${demanda.expediente}`,
          registralId: demanda.id,
        });
      }

      atenderObservacionRegistral(demanda.id, $("regRespuesta").value);

      closeForm();

      renderRegistralesMesa();
    } catch (error) {
      $("regError").textContent = error.message;

      $("regError").hidden = false;
    }
  };
}
