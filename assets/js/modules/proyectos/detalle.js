
// ============================================================
// DETALLE - PROYECTOS DE LAUDO
// ============================================================

import { escapeHTML } from "../../utils.js";

import {
  obtenerProyecto,
} from "./store.js";

import {
  PROYECTISTAS,
  UBICACIONES_PROYECTO,
  ORIGENES_PROYECTO,
  ESTADOS_REVISION,
  PESTANAS_PROYECTO,
  etiquetaCatalogo,
} from "./catalogos.js";

const e = escapeHTML;

// ============================================================
// UTILIDADES
// ============================================================

function fecha(valor) {

  if (!valor) return "Pendiente";

  const partes = String(valor)
    .slice(0, 10)
    .split("-");

  if (partes.length !== 3) return "—";

  return `${partes[2]}/${partes[1]}/${partes[0]}`;

}

function campo(etiqueta, valor) {

  return `
    <div class="proyecto-detail-field">

      <span>${e(etiqueta)}</span>

      <strong>${e(valor || "Sin registrar")}</strong>

    </div>
  `;

}

function seccion(titulo, contenido) {

  return `
    <section class="proyecto-detail-section">

      <h2>${e(titulo)}</h2>

      ${contenido}

    </section>
  `;

}

// ============================================================
// RENDER PRINCIPAL
// ============================================================

export function renderDetalleProyecto(id, opciones = {}) {

  const host = document.getElementById(
    "proyectosInicio"
  );

  if (!host) return;

  const proyecto = obtenerProyecto(id);

  if (!proyecto) {

    alert("No se encontró el proyecto.");

    opciones.alVolver?.();

    return;

  }

  // Ocultar encabezado de Inicio.

  const encabezado = host
    .closest(".proyecto-page")
    ?.querySelector(".proyecto-header");

  if (encabezado) {
    encabezado.hidden = true;
  }

  let pestanaActiva = PESTANAS_PROYECTO.some(
    item => item.clave === opciones.pestana
  )
    ? opciones.pestana
    : "datos";

  host.innerHTML = `

    <div class="proyecto-detail">

      <!-- NAVEGACIÓN -->

      <div class="proyecto-detail-navigation">

        <button
          type="button"
          class="mesas-secondary-btn"
          id="proyectoVolverInicio"
        >

          <i class="fa-solid fa-arrow-left"></i>

          Volver a Inicio

        </button>

        <span>Proyectos / Detalle</span>

      </div>

      <!-- ENCABEZADO -->

      <section class="proyecto-detail-header">

        <div>

          <h1>
            Expediente ${e(proyecto.expediente)}
          </h1>

          <p>
            ${e(proyecto.actor)}
            contra
            ${e(proyecto.demandado)}
          </p>

        </div>

        <span class="proyecto-status proyecto-status-${
          e(proyecto.ubicacion)
        }">

          ${e(
            etiquetaCatalogo(
              UBICACIONES_PROYECTO,
              proyecto.ubicacion
            )
          )}

        </span>

      </section>

      <!-- PESTAÑAS -->

      <div
        class="proyecto-tabs proyecto-detail-tabs"
        role="tablist"
      >

        ${PESTANAS_PROYECTO.map(item => `

          <button
            type="button"
            class="proyecto-tab"
            data-proyecto-detail-tab="${e(item.clave)}"
            role="tab"
          >

            ${e(item.etiqueta)}

          </button>

        `).join("")}

      </div>

      <!-- CONTENIDO -->

      <div
        class="proyecto-detail-content"
        id="proyectoDetalleContenido"
        role="tabpanel"
      ></div>

    </div>

  `;

  // ========================================================
  // ACTUALIZAR PESTAÑA
  // ========================================================

  function actualizarPestana() {

    host.querySelectorAll(
      "[data-proyecto-detail-tab]"
    ).forEach(btn => {

      const activo =
        btn.dataset.proyectoDetailTab === pestanaActiva;

      btn.classList.toggle("active", activo);

      btn.setAttribute(
        "aria-selected",
        String(activo)
      );

    });

    const proyectoActual = obtenerProyecto(id);

    if (!proyectoActual) return;

    const contenido = host.querySelector(
      "#proyectoDetalleContenido"
    );

    contenido.innerHTML = renderContenido(
      pestanaActiva,
      proyectoActual
    );

  }

  // ========================================================
  // EVENTOS
  // ========================================================

  host.querySelector(
    "#proyectoVolverInicio"
  ).onclick = () => {

    if (encabezado) {
      encabezado.hidden = false;
    }

    opciones.alVolver?.();

  };

  host.querySelectorAll(
    "[data-proyecto-detail-tab]"
  ).forEach(btn => {

    btn.onclick = () => {

      pestanaActiva =
        btn.dataset.proyectoDetailTab;

      actualizarPestana();

    };

  });

  actualizarPestana();

  window.scrollTo(0, 0);

}

// ============================================================
// DISTRIBUCIÓN DEL CONTENIDO
// ============================================================

function renderContenido(pestana, proyecto) {

  switch (pestana) {

    case "datos":
      return renderDatosGenerales(proyecto);

    case "revision":
      return vistaTemporal(
        "Revisión del proyecto",
        "fa-scale-balanced"
      );

    case "emision":
      return vistaTemporal(
        "Emisión y Actuaría",
        "fa-file-signature"
      );

    case "aclaraciones":
      return vistaTemporal(
        "Aclaraciones del laudo",
        "fa-file-lines"
      );

    case "bitacora":
      return vistaTemporal(
        "Bitácora de movimientos",
        "fa-clock-rotate-left"
      );

    default:
      return renderDatosGenerales(proyecto);

  }

}

// ============================================================
// DATOS GENERALES
// ============================================================

function renderDatosGenerales(proyecto) {

  return `

    ${seccion(
      "Datos generales",
      `
        <div class="proyecto-detail-grid">

          ${campo(
            "Proyectista",
            etiquetaCatalogo(
              PROYECTISTAS,
              proyecto.proyectista
            )
          )}

          ${campo(
            "Fecha de turno",
            fecha(proyecto.fechaTurno)
          )}

          ${campo(
            "Origen",
            etiquetaCatalogo(
              ORIGENES_PROYECTO,
              proyecto.origen
            )
          )}

          ${campo(
            "Ubicación",
            etiquetaCatalogo(
              UBICACIONES_PROYECTO,
              proyecto.ubicacion
            )
          )}

        </div>
      `
    )}

    ${renderCalendario(proyecto)}

  `;

}

// ============================================================
// CALENDARIO
// ============================================================

function renderCalendario(proyecto) {

  const calendario = proyecto.calendario || {};

  const revision = etiquetaCatalogo(
    ESTADOS_REVISION,
    proyecto.revision?.estado || "pendiente"
  );

  if (proyecto.origen === "agenda") {

    return seccion(
      "Calendario del proyecto",
      `
        <div class="proyecto-detail-grid">

          ${campo(
            "Fecha agendada",
            fecha(calendario.fechaAgendada)
          )}

          ${campo(
            "Revisión de Presidencia",
            revision
          )}

        </div>
      `
    );

  }

  return seccion(
    "Calendario del amparo",
    `
      <div class="proyecto-detail-grid">

        ${campo(
          "Admisión",
          fecha(calendario.fechaAdmision)
        )}

        ${campo(
          "Ejecutoria",
          fecha(calendario.fechaEjecutoria)
        )}

        ${campo(
          "Cumplimiento",
          calendario.fechaCumplimiento
            ? fecha(calendario.fechaCumplimiento)
            : "Pendiente de recibir"
        )}

        ${campo(
          "Revisión de Presidencia",
          revision
        )}

      </div>
    `
  );

}

// ============================================================
// VISTAS TEMPORALES
// ============================================================

function vistaTemporal(titulo, icono) {

  return `
    <div class="proyecto-empty">

      <i class="fa-solid ${e(icono)}"></i>

      <strong>${e(titulo)}</strong>

      <p>
        Este apartado se habilitará durante
        las siguientes etapas.
      </p>

    </div>
  `;

}
