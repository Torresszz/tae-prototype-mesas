// ============================================================
// ADMINISTRADOR · LISTAS
// assets/js/modules/adminListas.js
//
// El Administrador elige, por mesa, qué datos y qué tipos de asunto
// se publican en el PDF de la lista de acuerdos. Todo empieza
// marcado; al desmarcar se guarda al momento.
// La configuración se aplica a las listas que se generen DESPUÉS del
// cambio; las listas ya generadas no cambian.
// ============================================================

import { escapeHTML } from "../utils.js";
import {
  MESAS_CON_LISTA,
  CAMPOS_LISTA,
  TIPOS_LISTA,
  configListas,
  guardarConfigListas,
  restablecerConfigListas,
  columnasDeConfig,
} from "./mesas/listasConfig.js";

let mesaActiva = 1;
let aviso = "";

function casilla(grupo, item, marcado) {
  return `
    <label class="admin-listas-opcion">
      <input type="checkbox" data-grupo="${grupo}" data-clave="${escapeHTML(item.clave)}" ${marcado ? "checked" : ""}>
      <span>
        <strong>${escapeHTML(item.etiqueta)}</strong>
        ${item.ayuda ? `<small>${escapeHTML(item.ayuda)}</small>` : ""}
      </span>
    </label>`;
}

export function renderAdminListas() {
  const contenedor = document.getElementById("adminListasContenido");

  if (!contenedor) return;

  const config = configListas(mesaActiva);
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

      <div class="admin-listas-grid" id="adminListasForm">
        <section>
          <h3>Datos que se publican</h3>
          <p class="section-subtitle">Columnas del PDF de la Mesa ${mesaActiva}.</p>
          ${CAMPOS_LISTA.map((c) => casilla("campos", c, config.campos[c.clave] !== false)).join("")}
        </section>

        <section>
          <h3>Asuntos que entran a la lista</h3>
          <p class="section-subtitle">Lo desmarcado no se publica (queda pendiente por si se vuelve a marcar).</p>
          ${TIPOS_LISTA.map((t) => casilla("tipos", t, config.tipos[t.clave] !== false)).join("")}
        </section>
      </div>

      <div class="admin-listas-pie">
        <small>Los cambios se guardan al marcar o desmarcar y se aplican a las listas que se generen a partir de ahora.</small>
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
      restablecerConfigListas(mesaActiva);
      aviso = `Mesa ${mesaActiva}: se marcaron todas las opciones.`;
      renderAdminListas();
    }
  };

  contenedor.onchange = (event) => {
    const input = event.target.closest("input[data-grupo]");

    if (!input) return;

    const nueva = configListas(mesaActiva);

    nueva[input.dataset.grupo][input.dataset.clave] = input.checked;

    // Debe quedar al menos una columna y un tipo de asunto.
    const sinColumnas = !columnasDeConfig(nueva).length;
    const sinTipos = !Object.values(nueva.tipos).some(Boolean);

    if (sinColumnas || sinTipos) {
      input.checked = true;
      aviso = sinColumnas
        ? "La lista debe tener al menos una columna."
        : "La lista debe incluir al menos un tipo de asunto.";
      renderAdminListas();
      return;
    }

    guardarConfigListas(mesaActiva, nueva);
  };
}
