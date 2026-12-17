
// ============================================================
// PRESIDENCIA - PROYECTOS DE LAUDO
// ============================================================

import { escapeHTML } from "../../utils.js";

import {
  listarProyectos,
} from "./store.js";

import {
  ORIGENES_PROYECTO,
  ESTADOS_REVISION,
  etiquetaCatalogo,
} from "./catalogos.js";

const e = valor => escapeHTML(String(valor ?? ""));

// ============================================================
// UTILIDADES
// ============================================================

function fecha(valor) {

  if (!valor) return "Pendiente";

  const partes = String(valor)
    .slice(0, 10)
    .split("-");

  return partes.length === 3
    ? `${partes[2]}/${partes[1]}/${partes[0]}`
    : "—";

}

function normalizar(valor) {

  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

}

function estadoRevision(proyecto) {

  return proyecto.revision?.estado === "revisado"
    ? "revisado"
    : "pendiente";

}

// ============================================================
// OBTENER PROYECTOS DE PRESIDENCIA
// ============================================================

export function listarProyectosPresidencia() {

  return listarProyectos().filter(proyecto =>

    proyecto.ubicacion === "magistrada" ||

    Boolean(proyecto.revision?.fechaEnvio) ||

    estadoRevision(proyecto) === "revisado"

  );

}

// ============================================================
// CALENDARIO
// ============================================================

function renderCalendario(proyecto) {

  const c = proyecto.calendario || {};

  // ORIGEN: AGENDA

  if (proyecto.origen === "agenda") {

    return `

      <div class="proyecto-cell-stack">

        <strong>Fecha agendada</strong>

        <small>
          ${e(fecha(c.fechaAgendada))}
        </small>

      </div>

    `;

  }

  // ORIGEN: AMPARO INDIRECTO

  return `

    <div class="proyecto-cell-stack">

      <small>
        Admisión: ${e(fecha(c.fechaAdmision))}
      </small>

      <small>
        Ejecutoria: ${e(fecha(c.fechaEjecutoria))}
      </small>

      <small>
        Cumplimiento: ${e(fecha(c.fechaCumplimiento))}
      </small>

    </div>

  `;

}

// ============================================================
// ESTADO DE REVISIÓN
// ============================================================

function renderEstado(proyecto) {

  const estado = estadoRevision(proyecto);

  const clase = estado === "revisado"
    ? "proyecto-status-actuaria"
    : "proyecto-status-pending";

  const regresado =
    estado === "pendiente" &&
    Boolean(proyecto.revision?.fechaRevision);

  return `

    <div class="proyecto-cell-stack">

      <span class="proyecto-status ${clase}">

        ${e(
          etiquetaCatalogo(
            ESTADOS_REVISION,
            estado
          )
        )}

      </span>

      ${
        regresado

          ? `
            <small>
              Regresado con observaciones
            </small>
          `

          : ""
      }

    </div>

  `;

}

// ============================================================
// RENDERIZAR FILAS
// ============================================================

function renderFilas(proyectos) {

  if (!proyectos.length) {

    return `

      <tr>

        <td colspan="6">

          <div class="proyecto-table-empty">

            <i class="fa-solid fa-folder-open"></i>

            <strong>
              No se encontraron proyectos
            </strong>

            <p>
              Los proyectos enviados a revisión
              aparecerán aquí.
            </p>

          </div>

        </td>

      </tr>

    `;

  }

  return proyectos.map(proyecto => `

    <tr>

      <!-- EXPEDIENTE -->

      <td>

        <strong class="proyecto-expediente">

          ${e(proyecto.expediente)}

        </strong>

      </td>

      <!-- ACTOR -->

      <td>

        ${e(proyecto.actor)}

      </td>

      <!-- DEMANDADO -->

      <td>

        ${e(proyecto.demandado)}

      </td>

      <!-- ORIGEN -->

      <td>

        ${e(
          etiquetaCatalogo(
            ORIGENES_PROYECTO,
            proyecto.origen
          )
        )}

      </td>

      <!-- CALENDARIO -->

      <td>

        ${renderCalendario(proyecto)}

      </td>

      <!-- ESTATUS -->

      <td>

        ${renderEstado(proyecto)}

      </td>

    </tr>

  `).join("");

}

// ============================================================
// RENDER PRINCIPAL
// ============================================================

export function renderProyectosPresidencia() {

  const host = document.getElementById(
    "proyectosPresidencia"
  );

  if (!host) return;

  host.innerHTML = `

    <section class="proyecto-table-card">

      <!-- BUSCADOR Y FILTROS -->

      <div class="proyecto-toolbar">

        <div class="proyecto-search">

          <i class="fa-solid fa-magnifying-glass"></i>

          <input
            type="search"
            id="proyectoPresidenciaBuscar"
            placeholder="Buscar expediente, actor o demandado..."
            aria-label="Buscar proyectos en Presidencia"
          >

        </div>

        <!-- FILTRO POR ORIGEN -->

        <select
          id="proyectoPresidenciaOrigen"
          aria-label="Filtrar por origen"
        >

          <option value="">
            Todos los orígenes
          </option>

          ${ORIGENES_PROYECTO.map(item => `

            <option value="${e(item.clave)}">

              ${e(item.etiqueta)}

            </option>

          `).join("")}

        </select>

        <!-- FILTRO POR ESTADO -->

        <select
          id="proyectoPresidenciaEstado"
          aria-label="Filtrar por estado"
        >

          <option value="">
            Todos los estados
          </option>

          ${ESTADOS_REVISION.map(item => `

            <option value="${e(item.clave)}">

              ${e(item.etiqueta)}

            </option>

          `).join("")}

        </select>

      </div>

      <!-- TABLA -->

      <div class="proyecto-table-scroll">

        <table class="proyecto-table">

          <thead>

            <tr>

              <th>Expediente</th>

              <th>Actor</th>

              <th>Demandado</th>

              <th>Laudo por</th>

              <th>Calendario</th>

              <th>Estatus</th>

            </tr>

          </thead>

          <tbody id="proyectoPresidenciaTabla"></tbody>

        </table>

      </div>

      <!-- PIE DE TABLA -->

      <footer class="proyecto-table-footer">

        <span
          id="proyectoPresidenciaConteo"
          aria-live="polite"
        ></span>

      </footer>

    </section>

  `;

  // ========================================================
  // ELEMENTOS
  // ========================================================

  const buscar = host.querySelector(
    "#proyectoPresidenciaBuscar"
  );

  const origen = host.querySelector(
    "#proyectoPresidenciaOrigen"
  );

  const estado = host.querySelector(
    "#proyectoPresidenciaEstado"
  );

  const tabla = host.querySelector(
    "#proyectoPresidenciaTabla"
  );

  const conteo = host.querySelector(
    "#proyectoPresidenciaConteo"
  );

  // ========================================================
  // ACTUALIZAR TABLA
  // ========================================================

  function actualizar() {

    const proyectos = listarProyectosPresidencia();

    const texto = normalizar(buscar.value);

    const visibles = proyectos.filter(proyecto => {

      const contenido = normalizar([

        proyecto.expediente,

        proyecto.actor,

        proyecto.demandado,

      ].join(" "));

      return (

        (!texto || contenido.includes(texto)) &&

        (!origen.value ||
          proyecto.origen === origen.value) &&

        (!estado.value ||
          estadoRevision(proyecto) === estado.value)

      );

    }).sort((a, b) =>

      String(
        b.revision?.fechaEnvio ||
        b.fechaTurno ||
        ""
      ).localeCompare(

        String(
          a.revision?.fechaEnvio ||
          a.fechaTurno ||
          ""
        )

      )

    );

    tabla.innerHTML = renderFilas(visibles);

    conteo.textContent =
      `Mostrando ${visibles.length} de ${proyectos.length} proyectos`;

  }

  // ========================================================
  // EVENTOS
  // ========================================================

  buscar.oninput = actualizar;

  origen.onchange = actualizar;

  estado.onchange = actualizar;

  actualizar();

}
