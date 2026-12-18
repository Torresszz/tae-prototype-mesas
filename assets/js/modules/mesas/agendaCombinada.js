// ============================================================
// AGENDAS: AUXILIAR Y TITULAR
// assets/js/modules/mesas/agendaCombinada.js
//
// Dos agendas, y cada una engloba los tres tipos de evento
// (promociones, calificaciones y exhortos con fecha):
//   - Agenda Auxiliar
//   - Agenda Titular
// La agenda de Audiencias vive en el apartado Audiencia.
// Cada evento guarda su agenda en el campo `agenda`.
//
// PRESIDENCIA (Magistrada): maneja solo dos agendas, la Personal y
// la Interna (esta última incluye la agenda de Proyectos). No ve las
// agendas Auxiliar / Titular de las mesas.
// ============================================================

import { montarAgendaEn } from "./agenda.js";
import { getSession } from "../../auth.js";
import { AGENDAS, TIPOS_AGENDA_PROMOCIONES } from "./catalogos.js";
import {
  AGENDAS_PRESIDENCIA,
  montarAgendaPresidencia,
  puedeVerPersonal,
} from "./agendaPresidencia.js";

// Agenda interna (todos) y personal (Presidencia), además de las de
// Promociones / Calificaciones / Exhortos.
function agendasExtra() {
  return AGENDAS_PRESIDENCIA.filter(
    (agenda) => agenda.clave !== "personal" || puedeVerPersonal(),
  );
}

const esPresidencia = () => getSession()?.rol === "presidencia";

// Agendas de Promociones / Calificaciones / Exhortos: no aplican a
// Presidencia.
function agendasMesa() {
  return esPresidencia() ? [] : AGENDAS;
}

// Todas las pestañas que ve el usuario. Presidencia: Personal e Interna.
function agendasVisibles() {
  if (esPresidencia()) {
    return ["personal", "interna"]
      .map((clave) => AGENDAS_PRESIDENCIA.find((a) => a.clave === clave))
      .filter(Boolean);
  }

  return [...AGENDAS, ...agendasExtra()];
}

let agendaActiva = "auxiliar";

export function renderAgendaCombinada() {
  const vista = document.querySelector('[data-mesas-vista="agenda"]');

  if (!vista) return;

  if (!agendasVisibles().some((a) => a.clave === agendaActiva)) {
    agendaActiva = agendasVisibles()[0]?.clave || "auxiliar";
  }

  vista.innerHTML = `
    <section class="mesas-fase4-section">
      <div class="mesas-fase4-header">
        <div>
          <span class="mesas-mini-eyebrow">Agenda</span>
          <h2>${
            esPresidencia()
              ? "Agendas de Presidencia"
              : "Agendas de Promociones / Calificaciones / Exhortos"
          }</h2>
          <p>
            ${
              esPresidencia()
                ? "La agenda personal es solo tuya. La agenda interna es para el personal del tribunal e incluye la agenda de Proyectos."
                : "Cada agenda reúne promociones, calificaciones y exhortos con fecha señalada. Las audiencias están en el apartado Audiencia."
            }
          </p>
        </div>
      </div>

      <div class="mesas-fase4-counters" role="tablist">
        ${agendasVisibles().map(
          (agenda) => `
          <button type="button" role="tab"
            class="mesas-fase4-counter ${agendaActiva === agenda.clave ? "active" : ""}"
            data-agenda-tab="${agenda.clave}">
            <span>${agenda.etiqueta}</span>
          </button>`,
        ).join("")}
      </div>

      ${agendasVisibles().map(
        (agenda) => `
        <div data-agenda-panel="${agenda.clave}" ${agendaActiva === agenda.clave ? "" : "hidden"}></div>`,
      ).join("")}
    </section>
  `;

  agendasMesa().forEach((agenda) => {
    montarAgendaEn(vista.querySelector(`[data-agenda-panel="${agenda.clave}"]`), {
      tipos: TIPOS_AGENDA_PROMOCIONES,
      tipoInicial: "promocion",
      filtroInicial: "ambas",
      titulo: agenda.etiqueta,
      agenda: agenda.clave,
    });
  });

  agendasExtra().forEach((agenda) => {
    montarAgendaPresidencia(
      vista.querySelector(`[data-agenda-panel="${agenda.clave}"]`),
      agenda.clave,
    );
  });

  vista.querySelectorAll("[data-agenda-tab]").forEach((boton) => {
    boton.onclick = () => {
      agendaActiva = boton.dataset.agendaTab;

      vista.querySelectorAll("[data-agenda-tab]").forEach((otro) => {
        otro.classList.toggle("active", otro === boton);
      });

      vista.querySelectorAll("[data-agenda-panel]").forEach((panel) => {
        panel.hidden = panel.dataset.agendaPanel !== agendaActiva;
      });
    };
  });
}
