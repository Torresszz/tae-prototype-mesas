// ============================================================
// PANEL "REGISTRALES" DE LA ASISTENTE
// assets/js/modules/asistente/registrales.js
// ============================================================

import { escapeHTML } from "../../utils.js";

import { showModal, closeForm } from "../../forms/formHelper.js";

import {
  listarRegistrales,
  contarEnRevision,
  observarRegistral,
  enviarRegistralAMagistrada,
  observacionPendiente,
  ESTADO_EN_ASISTENTE,
  ESTADO_OBSERVADO,
  ESTADOS_ASISTENTE,
  ETIQUETAS_ESTADO,
} from "./registralesStore.js";

import { abrirExpedientePorNombre } from "./expedienteRegistral.js";

import { soloFecha, fechaHora } from "./formato.js";

const e = escapeHTML;

const FILTROS = [
  {
    clave: "en-asistente",
    etiqueta: "En revisión",
    coincide: (s) => s === ESTADO_EN_ASISTENTE,
  },
  {
    clave: "observado",
    etiqueta: "Devueltos a mesa",
    coincide: (s) => s === ESTADO_OBSERVADO,
  },
  {
    clave: "magistrada",
    etiqueta: "Con la Magistrada",
    coincide: (s) => !ESTADOS_ASISTENTE.includes(s),
  },
  { clave: "todos", etiqueta: "Todos", coincide: () => true },
];

let filtroActivo = "en-asistente";

function render(host, ctx) {
  const todos = listarRegistrales();

  const filtro = FILTROS.find((f) => f.clave === filtroActivo) || FILTROS[0];

  const visibles = todos.filter((i) => filtro.coincide(i.seguimiento.estado));

  host.innerHTML = `
    <div class="asist-filtros">
      ${FILTROS.map((f) => {
        const total = todos.filter((i) =>
          f.coincide(i.seguimiento.estado),
        ).length;

        return `<button type="button" class="asist-filtro ${f.clave === filtroActivo ? "active" : ""}"
          data-filtro="${e(f.clave)}"><span>${e(f.etiqueta)}</span><strong>${total}</strong></button>`;
      }).join("")}
    </div>

    ${
      visibles.length
        ? `<div class="asist-tabla-wrap"><table class="asist-table">
            <thead><tr>
              <th>Expediente</th><th>Fecha</th><th>Sindicato</th>
              <th>Mesa de origen</th><th>Estado</th><th>Acciones</th>
            </tr></thead>
            <tbody>
              ${visibles
                .map(({ demanda, mesa, seguimiento }) => {
                  const estado = seguimiento.estado;

                  return `
                <tr>
                  <td><strong>${e(demanda.expediente || "—")}</strong></td>
                  <td>${e(soloFecha(demanda.fecha))}</td>
                  <td>${e(demanda.actor || "—")}</td>
                  <td>Mesa ${e(mesa)}</td>
                  <td><span class="asist-badge ${e(estado)}">${e(ETIQUETAS_ESTADO[estado] || estado)}</span></td>
                  <td>
                    <div class="asist-actions">
                      <button type="button" class="${estado === ESTADO_EN_ASISTENTE ? "mesas-primary-btn" : "mesas-secondary-btn"}"
                        data-reg="ver" data-id="${e(demanda.id)}">${estado === ESTADO_EN_ASISTENTE ? "Revisar" : "Ver"}</button>
                      <button type="button" class="mesas-secondary-btn" data-reg="exp" data-id="${e(demanda.id)}"
                        ${demanda.actor ? "" : "disabled"}>Expediente</button>
                    </div>
                  </td>
                </tr>`;
                })
                .join("")}
            </tbody></table></div>`
        : `<div class="asist-empty">
             <i class="fa-solid fa-people-group"></i>
             <strong>No hay registrales en esta vista</strong>
             <p>Los registrales que captura Oficialía llegan aquí para su revisión.</p>
           </div>`
    }`;

  host.onclick = (evento) => {
    const bFiltro = evento.target.closest("[data-filtro]");

    if (bFiltro) {
      filtroActivo = bFiltro.dataset.filtro;

      render(host, ctx);

      return;
    }

    const boton = evento.target.closest("[data-reg]");

    if (!boton) return;

    const item = listarRegistrales().find(
      (r) => String(r.demanda.id) === boton.dataset.id,
    );

    if (!item) return;

    if (boton.dataset.reg === "exp") {
      abrirExpedientePorNombre(item.demanda.actor, { alCerrar: ctx.refrescar });
    } else {
      abrirRevision(item, ctx);
    }
  };
}

function abrirRevision({ demanda, mesa, seguimiento }, ctx) {
  const revisable = seguimiento.estado === ESTADO_EN_ASISTENTE;

  const observaciones = seguimiento.observaciones || [];

  const historial = [...(seguimiento.historial || [])].reverse();

  const acuerdo = seguimiento.acuerdo;

  showModal(`
    <div class="mesas-modal-shell">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid fa-people-group"></i></div>
        <div class="mesas-modal-header-text">
          <h2>${revisable ? "Revisar registral" : "Registral"}</h2>
          <p>${e(demanda.expediente || "")} · ${e(demanda.actor || "")}</p>
        </div>
      </header>

      <div class="mesas-modal-body">
        <div class="mesas-modal-info">
          <div class="mesas-modal-info-item"><span>Sindicato</span><strong>${e(demanda.actor || "—")}</strong></div>
          <div class="mesas-modal-info-item"><span>Fecha de llegada</span><strong>${e(soloFecha(demanda.fecha))}</strong></div>
          <div class="mesas-modal-info-item"><span>Mesa de origen</span><strong>Mesa ${e(mesa)}</strong></div>
          <div class="mesas-modal-info-item"><span>Estado</span><strong>${e(ETIQUETAS_ESTADO[seguimiento.estado] || seguimiento.estado)}</strong></div>
        </div>

        ${demanda.observacionesFecha ? `<p>${e(demanda.observacionesFecha)}</p>` : ""}

        ${
          acuerdo
            ? `<p><strong>Acuerdo:</strong> ${e(acuerdo.titulo || "")}
                ${acuerdo.archivo?.dataUrl ? ` · <a href="${acuerdo.archivo.dataUrl}" download="${e(acuerdo.archivo.nombre || "acuerdo")}">Descargar</a>` : ""}</p>`
            : ""
        }

        ${
          observaciones.length
            ? `<h4 class="asist-subtitulo">Observaciones</h4>
               <ul class="asist-bitacora">${observaciones
                 .map(
                   (o) => `
                <li>
                  <strong>${e(o.texto)}</strong>
                  <small>${e(fechaHora(o.fecha))} · ${e(o.por || "")} · a la Mesa ${e(o.mesa)}</small>
                  ${
                    o.atendidaEn
                      ? `<span>Respuesta de la mesa: ${e(o.respuesta)}</span><small>${e(fechaHora(o.atendidaEn))} · ${e(o.atendidaPor || "")}</small>`
                      : `<small><b>Pendiente de atender por la mesa</b></small>`
                  }
                </li>`,
                 )
                 .join("")}</ul>`
            : ""
        }

        ${
          revisable
            ? `<label class="mesas-fase6-field">
                 <span>Observación <small>(obligatoria para devolver a la Mesa ${e(mesa)})</small></span>
                 <textarea id="asistObs" rows="4" maxlength="1500"
                   placeholder="Si el registral requiere correcciones, escríbelas aquí..."></textarea>
               </label>
               <p class="mesas-fase6-error" id="asistError" hidden></p>`
            : ""
        }

        <h4 class="asist-subtitulo">Historial</h4>
        ${
          historial.length
            ? `<ul class="asist-bitacora">${historial
                .map(
                  (h) =>
                    `<li><strong>${e(h.movimiento)}</strong><small>${e(fechaHora(h.fecha))} · ${e(h.usuario || "")}</small></li>`,
                )
                .join("")}</ul>`
            : `<p class="asist-vacio">Sin movimientos.</p>`
        }
      </div>

      <footer class="mesas-modal-footer">
        <button type="button" class="mesas-modal-cancel" id="asistCerrar">Cerrar</button>
        ${
          revisable
            ? `<button type="button" class="mesas-secondary-btn asist-btn-devolver" id="asistObservar">
                 <i class="fa-solid fa-rotate-left"></i> Observar y devolver a Mesa ${e(mesa)}
               </button>
               <button type="button" class="mesas-modal-confirm" id="asistEnviar">
                 <i class="fa-solid fa-paper-plane"></i> Enviar a la Magistrada
               </button>`
            : ""
        }
      </footer>
    </div>`);

  const $ = (id) => document.getElementById(id);

  const terminar = () => {
    closeForm();

    ctx.refrescar();
  };

  const mostrarError = (mensaje) => {
    $("asistError").textContent = mensaje;

    $("asistError").hidden = false;
  };

  $("asistCerrar").onclick = closeForm;

  if (!revisable) return;

  $("asistObservar").onclick = () => {
    try {
      observarRegistral(demanda.id, $("asistObs").value);

      terminar();
    } catch (error) {
      mostrarError(error.message);
    }
  };

  $("asistEnviar").onclick = () => {
    if (
      !window.confirm(
        "¿Enviar a la Magistrada sin observaciones? Ya no podrás devolverlo desde aquí.",
      )
    ) {
      return;
    }

    try {
      enviarRegistralAMagistrada(demanda.id);

      terminar();
    } catch (error) {
      mostrarError(error.message);
    }
  };
}

export const panelRegistrales = {
  render,
  contar: contarEnRevision,
};
