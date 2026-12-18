// =====================================================
// ROUTER
// Sistema Tribunal
// =====================================================

import { renderExpedientes } from "./modules/expedientes.js";
import { initProyectos } from "./modules/proyectos/index.js";
import { renderDemandas } from "./modules/demandas.js";
import { initAmparosPage } from "./modules/amparos.js";
import { renderExhortos } from "./modules/exhortos.js";
import { renderPromociones } from "./modules/promociones.js";
import { renderOficios } from "./modules/oficios.js";
import { renderRegistral } from "./modules/registral.js";
import { initHistorico } from "./modules/historico.js";
import { renderAsistente } from "./modules/asistente/index.js";

import { renderCatalogos, initCatalogos } from "./modules/catalogos.js";

import { renderAdminDashboard, renderUsuarios } from "./modules/admin.js";

import { renderPerfil } from "./modules/perfil.js";
import { renderAdminListas } from "./modules/adminListas.js";
import { renderMesas } from "./modules/mesas.js";
import { renderActuaria, renderAgendaActuaria } from "./modules/actuaria.js";

// =====================================================
// AMPAROS DIRECTOS
// =====================================================

import { renderMesasAmparos } from "./modules/mesasAmparos.js";

// =====================================================
// AMPAROS INDIRECTOS
// =====================================================

import {
  renderAmparosIndirectosInicio,
  initAmparosIndirectos,
} from "./modules/amparosIndirectos/index.js";

import { renderConsultaInformes } from "./modules/amparosIndirectos/consultas.js";

import { renderCuadernilloIndirectos } from "./modules/amparosIndirectos/cuadernillo.js";

import { renderPlantillasIndirectos } from "./modules/amparosIndirectos/plantillasIndirectos.js";

// =====================================================
// RUTAS
// =====================================================

const routes = {
  dashboard: "components/dashboard.html",

  expedientes: "pages/expedientes.html",

  demandas: "pages/demandas.html",

  amparos: "pages/amparos.html",

  exhortos: "pages/exhortos.html",

  promociones: "pages/promociones.html",

  registral: "pages/registral.html",

  oficios: "pages/oficios.html",

  historico: "pages/historico.html",

  catalogos: "pages/catalogos.html",

  // SECRETARÍA DE ACUERDOS

  mesas: "pages/mesas.html",

  // AMPAROS DIRECTOS

  "mesas-amparos-directos": "pages/mesas-amparos-directos.html",

  // AMPAROS INDIRECTOS

  "mesas-amparos-indirectos": "pages/mesas-amparos-indirectos.html",

  "mesas-amparos-indirectos-informes":
    "pages/mesas-amparos-indirectos-informes.html",

  "mesas-amparos-indirectos-cuadernillo":
    "pages/mesas-amparos-indirectos-cuadernillo.html",

  "mesas-amparos-indirectos-plantillas":
    "pages/mesas-amparos-indirectos-plantillas.html",

  // PROYECTOS DE LAUDO

  proyectos: "pages/proyectos.html",

  "proyectos-presidencia": "pages/proyectos-presidencia.html",

  "proyectos-aclaraciones": "pages/proyectos-aclaraciones.html",

  "proyectos-interlocutorias": "pages/proyectos-interlocutorias.html",

  // ACTUARÍA
  actuaria: "pages/actuaria.html",
  "actuaria-agenda-interna": "pages/actuaria-agenda-interna.html",
  "actuaria-agenda-personal": "pages/actuaria-agenda-personal.html",

  asistente: "pages/asistente.html",
  // ADMINISTRACIÓN

  admin: "pages/admin.html",

  usuarios: "pages/usuarios.html",
  "admin-listas": "pages/admin-listas.html",

  // PERFIL

  perfil: "pages/perfil.html",
};

// =====================================================
// NAVEGAR
// =====================================================

export async function navigate(page) {
  const container = document.getElementById("content-container");

  if (!container) {
    console.error("No existe el elemento #content-container");

    return;
  }

  const file = routes[page];

  if (!file) {
    console.error("Ruta no encontrada:", page);

    return;
  }

  try {
    // ================================================
    // CARGAR HTML
    // ================================================

    const response = await fetch(file);

    if (!response.ok) {
      throw new Error(`Error HTTP ${response.status} al cargar ${file}`);
    }

    const html = await response.text();

    container.innerHTML = html;

    // ================================================
    // ACTIVAR PÁGINA
    // ================================================

    const pageElement = container.querySelector(".page");

    if (pageElement) {
      pageElement.classList.add("active");
    }

    // ================================================
    // MENÚ ACTIVO
    // ================================================

    setActiveMenu(page);

    // ================================================
    // INICIALIZAR PÁGINA
    // ================================================

    initializePage(page);

    // ================================================
    // SCROLL ARRIBA
    // ================================================

    window.scrollTo(0, 0);
  } catch (error) {
    console.error("Error al cargar la página:", error);

    container.innerHTML = `

      <div class="page active">

        <div class="page-heading">

          <span class="eyebrow">
            ERROR
          </span>

          <h1>
            No se pudo cargar la página
          </h1>

          <p>
            Ocurrió un problema al cargar la página solicitada.
          </p>

        </div>

      </div>

    `;
  }
}

// =====================================================
// INICIALIZAR PÁGINA
// =====================================================

function initializePage(page) {
  switch (page) {
    // ================================================
    // DASHBOARD
    // ================================================

    case "dashboard":
      if (window.initDashboardPage) {
        window.initDashboardPage();
      }

      break;

    // ================================================
    // EXPEDIENTES
    // ================================================

    case "expedientes":
      renderExpedientes();

      break;

    // ================================================
    // DEMANDAS
    // ================================================

    case "demandas":
      renderDemandas();

      break;

    // ================================================
    // AMPAROS DE OFICIALÍA
    // ================================================

    case "amparos":
      initAmparosPage();

      break;

    // ================================================
    // EXHORTOS
    // ================================================

    case "exhortos":
      renderExhortos();

      break;

    // ================================================
    // PROMOCIONES
    // ================================================

    case "promociones":
      renderPromociones();

      break;

    // ================================================
    // REGISTRAL
    // ================================================

    case "registral":
      renderRegistral();

      break;

    // ================================================
    // OFICIOS
    // ================================================

    case "oficios":
      renderOficios();

      break;

    // ================================================
    // HISTÓRICO
    // ================================================

    case "historico":
      initHistorico();

      break;

    // ================================================
    // CATÁLOGOS
    // ================================================

    case "catalogos":
      renderCatalogos();

      break;

    // ================================================
    // ADMINISTRACIÓN
    // ================================================

    case "admin":
      renderAdminDashboard();

      initCatalogos().then(renderAdminDashboard);

      break;

    case "usuarios":
      renderUsuarios();

      break;

    case "admin-listas":
      renderAdminListas();

      break;

    // ================================================
    // PERFIL
    // ================================================

    case "perfil":
      renderPerfil();

      break;

    // ================================================
    // SECRETARÍA DE ACUERDOS
    // ================================================

    case "mesas":
      renderMesas();

      break;

    // ================================================
    // AMPAROS DIRECTOS
    // ================================================

    case "mesas-amparos-directos":
      renderMesasAmparos();

      break;

    // =====================================================
    // PROYECTOS DE LAUDO
    // =====================================================

    case "proyectos":
    case "proyectos-presidencia":
    case "proyectos-aclaraciones":
    case "proyectos-interlocutorias":
      initProyectos();

      break;

    // =====================================================
    // ACTUARÍA
    // =====================================================

    case "actuaria":
      renderActuaria();

      break;

    case "asistente":
      renderAsistente();

      break;

    case "actuaria-agenda-interna":
      renderAgendaActuaria("interna");

      break;

    case "actuaria-agenda-personal":
      renderAgendaActuaria("personal-actuaria");

      break;

    // ================================================
    // AMPAROS INDIRECTOS - INICIO
    // ================================================

    case "mesas-amparos-indirectos":
      initAmparosIndirectos();

      renderAmparosIndirectosInicio();

      break;

    // ================================================
    // AMPAROS INDIRECTOS - INFORMES
    // ================================================

    case "mesas-amparos-indirectos-informes":
      initAmparosIndirectos();

      renderConsultaInformes();

      break;

    // ================================================
    // AMPAROS INDIRECTOS - CUADERNILLO
    // ================================================

    case "mesas-amparos-indirectos-cuadernillo":
      initAmparosIndirectos();

      renderCuadernilloIndirectos();

      break;

    // ================================================
    // AMPAROS INDIRECTOS - PLANTILLAS
    // ================================================

    case "mesas-amparos-indirectos-plantillas":
      initAmparosIndirectos();

      renderPlantillasIndirectos(document.getElementById("aiPlantillas"));

      break;

    default:
  }
}

// =====================================================
// MENÚ ACTIVO
// =====================================================

function setActiveMenu(page) {
  document.querySelectorAll(".nav-item[data-page]").forEach((item) => {
    item.classList.toggle(
      "active",

      item.dataset.page === page,
    );
  });

  // ================================================
  // APARTADOS DE MESAS
  // ================================================

  if (page !== "mesas") {
    document.querySelectorAll(".mesas-sidebar-item.active").forEach((item) => {
      item.classList.remove("active");

      item.removeAttribute("aria-current");
    });
  }

  // ================================================
  // APARTADOS DE AMPAROS DIRECTOS
  // ================================================

  if (page !== "mesas-amparos-directos") {
    document.querySelectorAll(".mampd-sidebar-item.active").forEach((item) => {
      item.classList.remove("active");

      item.removeAttribute("aria-current");
    });
  }
}

// =====================================================
// INICIALIZAR ROUTER
// =====================================================

export function initRouter() {
  document.addEventListener(
    "click",

    (event) => {
      const link = event.target.closest(".nav-item[data-page]");

      if (!link) return;

      event.preventDefault();

      const page = link.dataset.page;

      navigate(page);
    },
  );
}
