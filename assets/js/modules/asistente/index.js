// ============================================================
// MÓDULO DE ASISTENTE DE MAGISTRADA
// assets/js/modules/asistente/index.js
//
// Cascarón con pestañas. Cada pestaña recibe su contenido de un
// módulo propio que se registra con registrarPanel():
//   registrarPanel("registrales", { render(host), contar() })
// Mientras no esté registrado, se muestra un marcador.
// ============================================================

import { getSession } from "../../auth.js";

import { escapeHTML } from "../../utils.js";

import { panelRegistrales } from "./registrales.js";

import { panelSindicatos } from "./nuevoSindicato.js";

import { panelProyectos } from "./proyectos.js";

import { cargarDatosDemoAsistente } from "./demo.js";

export const PESTANAS = [
  {
    clave: "registrales",
    etiqueta: "Registrales",
    icono: "fa-people-group",
    descripcion:
      "Revisa los registrales: observa y regresa a la mesa de origen, o envía a la Magistrada.",
  },
  {
    clave: "sindicatos",
    etiqueta: "Nuevo sindicato",
    icono: "fa-building-columns",
    descripcion:
      "Solicitudes de nuevos sindicatos, catálogo de sindicatos y su expediente registral.",
  },
  {
    clave: "proyectos",
    etiqueta: "Proyectos",
    icono: "fa-scale-balanced",
    descripcion:
      "Proyectos, resoluciones, interlocutorias e incidencias de aniquilación de laudo.",
  },
];

// clave -> { render(host), contar?() }
const paneles = {
  registrales: panelRegistrales,
  sindicatos: panelSindicatos,
  proyectos: panelProyectos,
};
let pestanaActiva = PESTANAS[0].clave;

// Mensaje tras cargar los datos de prueba: { tipo: "ok" | "error", texto }
let avisoDemo = null;

export function registrarPanel(clave, panel) {
  paneles[clave] = panel;
}

function contadorDe(clave) {
  try {
    const n = paneles[clave]?.contar?.();

    return Number.isFinite(n) ? n : null;
  } catch (error) {
    console.error(error);

    return null;
  }
}

function marcador(pestana) {
  return `
    <div class="asist-empty">
      <i class="fa-solid ${escapeHTML(pestana.icono)}"></i>
      <strong>${escapeHTML(pestana.etiqueta)}</strong>
      <p>${escapeHTML(pestana.descripcion)}</p>
      <small>Este apartado se activa en los siguientes pasos.</small>
    </div>`;
}

function pintarPanel() {
  const host = document.getElementById("asistentePanel");

  if (!host) return;

  const pestana = PESTANAS.find((p) => p.clave === pestanaActiva);

  const panel = paneles[pestanaActiva];

  if (!panel?.render) {
    host.innerHTML = marcador(pestana);

    return;
  }

  try {
    panel.render(host, { refrescar: renderAsistente });
  } catch (error) {
    console.error(error);

    host.innerHTML = `<p class="mesas-form-error">No se pudo cargar este apartado.</p>`;
  }
}

export function renderAsistente() {
  const host = document.getElementById("asistenteContenido");

  if (!host) return;

  if (getSession()?.rol !== "asistente") {
    host.innerHTML = `<p class="mesas-form-error">No tienes acceso a este módulo.</p>`;

    return;
  }

  const aviso = avisoDemo;

  avisoDemo = null;

  host.innerHTML = `
    <div class="asist-toolbar">
      <button type="button" class="mesas-secondary-btn" id="asistCargarDemo">
        <i class="fa-solid fa-flask"></i> Cargar datos de prueba
      </button>
      ${
        aviso
          ? `<span class="asist-demo-aviso ${aviso.tipo}" role="status">${escapeHTML(aviso.texto)}</span>`
          : ""
      }
    </div>

    <nav class="asist-tabs" role="tablist">
      ${PESTANAS.map((p) => {
        const n = contadorDe(p.clave);

        return `
        <button type="button" role="tab"
          class="asist-tab ${p.clave === pestanaActiva ? "active" : ""}"
          aria-selected="${p.clave === pestanaActiva}"
          data-asist-tab="${escapeHTML(p.clave)}">
          <i class="fa-solid ${escapeHTML(p.icono)}"></i>
          <span>${escapeHTML(p.etiqueta)}</span>
          ${n !== null ? `<b class="asist-tab-count">${n}</b>` : ""}
        </button>`;
      }).join("")}
    </nav>

    <div id="asistentePanel" class="asist-panel"></div>
  `;

  document.getElementById("asistCargarDemo").onclick = () => {
    try {
      const r = cargarDatosDemoAsistente();

      avisoDemo = {
        tipo: "ok",
        texto: r.total
          ? `Datos de prueba cargados: ${r.registrales} registrales, ${r.sindicatos} sindicatos, ${r.proyectos} proyectos y ${r.interlocutorias} interlocutorias.`
          : "Los datos de prueba ya estaban cargados.",
      };
    } catch (error) {
      console.error(error);

      avisoDemo = { tipo: "error", texto: error.message };
    }

    renderAsistente();
  };

  host.querySelectorAll("[data-asist-tab]").forEach((boton) => {
    boton.onclick = () => {
      pestanaActiva = boton.dataset.asistTab;

      renderAsistente();
    };
  });

  pintarPanel();
}

// Para que los paneles pidan refrescar todo (contadores incluidos).
export function refrescarAsistente() {
  renderAsistente();
}
