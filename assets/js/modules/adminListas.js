// ============================================================
// ADMINISTRADOR · LISTAS
// assets/js/modules/adminListas.js
//
// Por mesa, el Administrador ve los acuerdos firmados que saldrán en
// la siguiente lista y elige cuáles se publican y cuáles no.
// Todo empieza marcado; al desmarcar se guarda al momento.
// El formato del PDF (columnas) no cambia.
// ============================================================

import { escapeHTML } from "../utils.js";
import { acuerdosPendientes } from "./mesas/listas.js";
import {
  MESAS_CON_LISTA,
  ETIQUETAS_FUENTE,
  acuerdoExcluido,
  claveAcuerdo,
  marcarPublicacion,
  publicarTodos,
} from "./mesas/listasConfig.js";

let mesaActiva = 1;
let aviso = "";

function formatoFecha(valor) {
  if (!valor) return "—";

  const fecha = new Date(valor);

  return Number.isNaN(fecha.getTime())
    ? String(valor)
    : fecha.toLocaleDateString("es-MX", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export function renderAdminListas() {
  const contenedor = document.getElementById("adminListasContenido");

  if (!contenedor) return;

  const acuerdos = acuerdosPendientes(mesaActiva, { incluirExcluidos: true });
  const publicados = acuerdos.filter((a) => !acuerdoExcluido(a)).length;
  const mensaje = aviso;

  aviso = "";

  contenedor.innerHTML = `
    <div class="catalog-card">
      <div class="admin-listas-tabs" role="tablist">
        ${MESAS_CON_LISTA.map(
          (mesa) => `
          <button type="button" role="tab" class="admin-listas-tab ${mesa === mesaActiva ? "active" : ""}"
            data-listas-mesa="${mesa}" aria-selected="${mesa === mesaActiva}">
            Mesa ${mesa}
          </button>`,
        ).join("")}
      </div>

      ${mensaje ? `<p class="admin-aviso" id="adminListasAviso">${escapeHTML(mensaje)}</p>` : ""}

      <p class="section-subtitle">
        Acuerdos firmados de la Mesa ${mesaActiva} que saldrán en su siguiente lista.
        Desmarca los que no deben publicarse.
        <strong>${publicados} de ${acuerdos.length}</strong> se publicarán.
      </p>

      ${
        acuerdos.length
          ? `<div class="table-container">
              <table class="admin-listas-tabla">
                <thead>
                  <tr>
                    <th>Publicar</th>
                    <th>Expediente</th>
                    <th>Tipo</th>
                    <th>Actor</th>
                    <th>Acuerdo</th>
                    <th>Firmado</th>
                  </tr>
                </thead>
                <tbody>
                  ${acuerdos
                    .map((a, i) => {
                      const publicar = !acuerdoExcluido(a);

                      return `
                    <tr class="${publicar ? "" : "admin-listas-excluido"}">
                      <td>
                        <input type="checkbox" data-acuerdo-indice="${i}"
                          data-acuerdo-clave="${escapeHTML(claveAcuerdo(a))}"
                          aria-label="Publicar acuerdo de ${escapeHTML(a.expediente)}"
                          ${publicar ? "checked" : ""}>
                      </td>
                      <td><strong>${escapeHTML(a.expediente)}</strong></td>
                      <td>${escapeHTML(ETIQUETAS_FUENTE[a.fuente] || a.fuente)}</td>
                      <td>${escapeHTML(a.actor)}</td>
                      <td>${escapeHTML(a.acuerdo)}</td>
                      <td>${escapeHTML(formatoFecha(a.firmadoEn))}</td>
                    </tr>`;
                    })
                    .join("")}
                </tbody>
              </table>
            </div>`
          : `<p class="admin-listas-vacio">
              No hay acuerdos firmados pendientes de publicar en la Mesa ${mesaActiva}.
            </p>`
      }

      <div class="admin-listas-pie">
        <small>
          Se guarda al marcar o desmarcar. Un acuerdo desmarcado no sale en la lista;
          si lo vuelves a marcar, sale en la siguiente.
        </small>
        <button type="button" class="secondary-btn" data-listas-restablecer>Marcar todo</button>
      </div>
    </div>
  `;

  contenedor.onclick = (event) => {
    const tab = event.target.closest("[data-listas-mesa]");

    if (tab) {
      mesaActiva = Number(tab.dataset.listasMesa);
      renderAdminListas();
      return;
    }

    if (event.target.closest("[data-listas-restablecer]")) {
      publicarTodos(mesaActiva);
      aviso = `Mesa ${mesaActiva}: se publicarán todos los acuerdos.`;
      renderAdminListas();
    }
  };

  contenedor.onchange = (event) => {
    const input = event.target.closest("input[data-acuerdo-indice]");

    if (!input) return;

    const acuerdo = acuerdos[Number(input.dataset.acuerdoIndice)];

    if (!acuerdo) return;

    marcarPublicacion(acuerdo, mesaActiva, input.checked);
    renderAdminListas();
  };
}
