
// ============================================================
// DETALLE - PROYECTOS DE LAUDO
// ============================================================

import { escapeHTML } from "../../utils.js";

import { obtenerProyecto } from "./store.js";

import {
  PROYECTISTAS,
  UBICACIONES_PROYECTO,
  ORIGENES_PROYECTO,
  ESTADOS_REVISION,
  PESTANAS_PROYECTO,
  etiquetaCatalogo,
} from "./catalogos.js";

import {
  abrirEdicionProyecto,
} from "../../forms/proyectoForm.js";

import {
  renderRevisionProyecto,
  configurarRevisionProyecto,
} from "./revision.js";

import {
  renderEmisionProyecto,
  configurarEmisionProyecto,
} from "./emision.js";

import {
  renderAclaracionesProyecto,
  configurarAclaracionesProyecto,
} from "./aclaraciones.js";

import {
  renderBitacoraProyecto,
  configurarBitacoraProyecto,
} from "./bitacora.js";

const e = valor => escapeHTML(String(valor ?? ""));

// ============================================================
// UTILIDADES
// ============================================================

function fecha(v) {

  return v
    ? String(v)
        .slice(0, 10)
        .split("-")
        .reverse()
        .join("/")
    : "Pendiente";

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

      <div class="proyecto-detail-grid">

        ${contenido}

      </div>

    </section>
  `;

}

// ============================================================
// RENDER PRINCIPAL
// ============================================================

export function renderDetalleProyecto(
  id,
  opciones = {}
) {

  const host = document.getElementById(
    opciones.hostId || "proyectosInicio"
  );

  if (!host) return;

  const p = obtenerProyecto(id);

  if (!p) {

    alert("No se encontró el proyecto.");

    opciones.alVolver?.();

    return;

  }

  // OCULTAR ENCABEZADO PRINCIPAL

  const encabezado = host
    .closest(".proyecto-page")
    ?.querySelector(".proyecto-header");

  if (encabezado) {
    encabezado.hidden = true;
  }

  // PESTAÑA ACTIVA

  let activa = PESTANAS_PROYECTO.some(
    x => x.clave === opciones.pestana
  )
    ? opciones.pestana
    : "datos";

  // ========================================================
  // ESTRUCTURA DEL DETALLE
  // ========================================================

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

          ${e(
            opciones.etiquetaVolver || "Volver a Inicio"
          )}

        </button>

        <span>Proyectos / Detalle</span>

      </div>

      <!-- ENCABEZADO -->

      <section class="proyecto-detail-header">

        <div>

          <h1>

            Expediente ${e(p.expediente)}

          </h1>

          <p>

            ${e(p.actor)} contra ${e(p.demandado)}

          </p>

        </div>

        <span class="proyecto-status proyecto-status-${e(p.ubicacion)}">

          ${e(
            etiquetaCatalogo(
              UBICACIONES_PROYECTO,
              p.ubicacion
            )
          )}

        </span>

      </section>

      <!-- PESTAÑAS -->

      <div
        class="proyecto-tabs proyecto-detail-tabs"
        role="tablist"
      >

        ${PESTANAS_PROYECTO.map(x => `

          <button
            type="button"
            class="proyecto-tab"
            data-proyecto-detail-tab="${e(x.clave)}"
            role="tab"
            aria-selected="false"
          >

            ${e(x.etiqueta)}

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

  const contenido = host.querySelector(
    "#proyectoDetalleContenido"
  );

  // ========================================================
  // REFRESCAR DETALLE
  // ========================================================

  function refrescar(pestana) {

    if (!contenido.isConnected) return;

    renderDetalleProyecto(id, {

      ...opciones,

      pestana,

    });

  }

  // ========================================================
  // ACTUALIZAR PESTAÑA
  // ========================================================

  function actualizarPestana() {

    host.querySelectorAll(
      "[data-proyecto-detail-tab]"
    ).forEach(btn => {

      const seleccionado =
        btn.dataset.proyectoDetailTab === activa;

      btn.classList.toggle(
        "active",
        seleccionado
      );

      btn.setAttribute(
        "aria-selected",
        String(seleccionado)
      );

    });

    const actual = obtenerProyecto(id);

    if (!actual) return;

    contenido.innerHTML = renderContenido(
      activa,
      actual
    );

    // ======================================================
    // DATOS Y CALENDARIO
    // ======================================================

    if (activa === "datos") {

      const editar = contenido.querySelector(
        "#proyectoEditarDatos"
      );

      if (editar) {

        editar.onclick = event => {

          event.preventDefault();

          event.stopPropagation();

          try {

            abrirEdicionProyecto(
              id,
              () => refrescar("datos")
            );

          } catch (err) {

            console.error(
              "Error al abrir la edición:",
              err
            );

            alert(err.message);

          }

        };

      }

    // ======================================================
    // REVISIÓN
    // ======================================================

    } else if (activa === "revision") {

      configurarRevisionProyecto(

        contenido,

        actual,

        () => refrescar("revision")

      );

    // ======================================================
    // EMISIÓN Y ACTUARÍA
    // ======================================================

    } else if (activa === "emision") {

      configurarEmisionProyecto(

        contenido,

        actual,

        () => refrescar("emision")

      );

    // ======================================================
    // ACLARACIONES
    // ======================================================

    } else if (activa === "aclaraciones") {

      configurarAclaracionesProyecto(

        contenido,

        actual,

        () => refrescar("aclaraciones")

      );

    // ======================================================
    // BITÁCORA
    // ======================================================

    } else if (activa === "bitacora") {

      configurarBitacoraProyecto(

        contenido,

        actual

      );

    }

  }

  // ========================================================
  // BOTÓN VOLVER
  // ========================================================

  host.querySelector(
    "#proyectoVolverInicio"
  ).onclick = () => {

    if (encabezado) {
      encabezado.hidden = false;
    }

    if (opciones.alVolver) {

      opciones.alVolver();

    } else {

      document.querySelector(
        '.nav-item[data-page="proyectos"]'
      )?.click();

    }

  };

  // ========================================================
  // EVENTOS DE PESTAÑAS
  // ========================================================

  host.querySelectorAll(
    "[data-proyecto-detail-tab]"
  ).forEach(btn => {

    btn.onclick = () => {

      activa = btn.dataset.proyectoDetailTab;

      actualizarPestana();

    };

  });

  actualizarPestana();

  window.scrollTo(0, 0);

}

// ============================================================
// DISTRIBUCIÓN DE CONTENIDOS
// ============================================================

function renderContenido(pestana, p) {

  switch (pestana) {

    case "revision":

      return renderRevisionProyecto(p);

    case "emision":

      return renderEmisionProyecto(p);

    case "aclaraciones":

      return renderAclaracionesProyecto(p);

    case "bitacora":

      return renderBitacoraProyecto(p);

    default:

      return renderDatosGenerales(p);

  }

}

// ============================================================
// DATOS GENERALES
// ============================================================

function renderDatosGenerales(p) {

  return `

    ${seccion(

      "Datos generales",

      campo(
        "Proyectista",
        etiquetaCatalogo(
          PROYECTISTAS,
          p.proyectista
        )
      ) +

      campo(
        "Fecha de turno",
        fecha(p.fechaTurno)
      ) +

      campo(
        "Origen",
        etiquetaCatalogo(
          ORIGENES_PROYECTO,
          p.origen
        )
      ) +

      campo(
        "Ubicación",
        etiquetaCatalogo(
          UBICACIONES_PROYECTO,
          p.ubicacion
        )
      )

    )}

    ${renderCalendario(p)}

    <div class="proyecto-detail-actions">

      <button
        type="button"
        class="mesas-primary-btn"
        id="proyectoEditarDatos"
      >

        <i class="fa-solid fa-pen-to-square"></i>

        Editar datos y calendario

      </button>

    </div>

  `;

}

// ============================================================
// CALENDARIO
// ============================================================

function renderCalendario(p) {

  const c = p.calendario || {};

  const revision = etiquetaCatalogo(

    ESTADOS_REVISION,

    p.revision?.estado || "pendiente"

  );

  // ========================================================
  // ORIGEN: AGENDA
  // ========================================================

  if (p.origen === "agenda") {

    return seccion(

      "Calendario del proyecto",

      campo(
        "Fecha agendada",
        fecha(c.fechaAgendada)
      ) +

      campo(
        "Revisión de Presidencia",
        revision
      )

    );

  }

  // ========================================================
  // ORIGEN: AMPARO INDIRECTO
  // ========================================================

  return seccion(

    "Calendario del amparo",

    campo(
      "Admisión",
      fecha(c.fechaAdmision)
    ) +

    campo(
      "Ejecutoria",
      fecha(c.fechaEjecutoria)
    ) +

    campo(
      "Cumplimiento",
      c.fechaCumplimiento
        ? fecha(c.fechaCumplimiento)
        : "Pendiente de recibir"
    ) +

    campo(
      "Revisión de Presidencia",
      revision
    )

  );

}
