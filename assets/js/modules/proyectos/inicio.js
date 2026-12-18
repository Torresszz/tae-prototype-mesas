// ============================================================
// INICIO - PROYECTOS DE LAUDO
// ============================================================
import { abrirFormularioProyecto } from "../../forms/proyectoForm.js";
import { escapeHTML } from "../../utils.js";
import { renderDetalleProyecto } from "./detalle.js";
import { listarProyectos, cargarProyectosDemo } from "./store.js";

import {
  PROYECTISTAS,
  UBICACIONES_PROYECTO,
  ORIGENES_PROYECTO,
  SENTIDOS_LAUDO,
  etiquetaCatalogo,
} from "./catalogos.js";

const e = escapeHTML;

// ============================================================
// ESTADO DE LA VISTA
// ============================================================

let proyectistaActual = "todas";

let filtros = {
  texto: "",
  ubicacion: "",
};

// ============================================================
// UTILIDADES
// ============================================================

function fecha(valor) {
  if (!valor) return "Pendiente";

  const partes = String(valor).slice(0, 10).split("-");

  if (partes.length !== 3) return "—";

  return `${partes[2]}/${partes[1]}/${partes[0]}`;
}

function normalizar(valor) {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

// ============================================================
// CONTADORES
// ============================================================

const CONTADORES = [
  {
    clave: "repisa",
    etiqueta: "En repisa",
  },
  { clave: "asistente", etiqueta: "Con la asistente" },
  { clave: "correccion", etiqueta: "Devueltos" },
  {
    clave: "magistrada",
    etiqueta: "Con la magistrada",
  },
  {
    clave: "mesa",
    etiqueta: "Mesa para acordar",
  },
  {
    clave: "requerimiento",
    etiqueta: "En requerimiento",
  },
  {
    clave: "actuaria",
    etiqueta: "En Actuaría",
  },
];

function renderContadores(proyectos) {
  return CONTADORES.map((item) => {
    const total = proyectos.filter(
      (proyecto) => proyecto.ubicacion === item.clave,
    ).length;

    return `
      <button
        type="button"
        class="proyecto-stat ${
          filtros.ubicacion === item.clave ? "proyecto-stat-active" : ""
        }"
        data-proyecto-ubicacion="${e(item.clave)}"
        aria-pressed="${filtros.ubicacion === item.clave}"
      >

        <strong>${total}</strong>

        <span>${e(item.etiqueta)}</span>

      </button>
    `;
  }).join("");
}

// ============================================================
// PESTAÑAS DE PROYECTISTAS
// ============================================================

function renderPestanas() {
  const pestanas = [
    {
      clave: "todas",
      etiqueta: "Todas",
    },
    ...PROYECTISTAS,
  ];

  return pestanas
    .map(
      (item) => `

    <button
      type="button"
      class="proyecto-tab ${proyectistaActual === item.clave ? "active" : ""}"
      data-proyecto-tab="${e(item.clave)}"
      role="tab"
      aria-selected="${proyectistaActual === item.clave}"
    >

      ${e(item.etiqueta)}

    </button>

  `,
    )
    .join("");
}

// ============================================================
// UBICACIÓN VISUAL
// ============================================================

function renderUbicacion(proyecto) {
  const etiquetas = {
    repisa: "Repisa",
    magistrada: "Magistrada",
    mesa: "Mesa para acordar",
    requerimiento: "Requerimiento",
    actuaria: "Actuaría",
    asistente: "En revisión con asistente",
    correccion: "Devuelto con observaciones",
  };

  return `
    <span class="proyecto-status proyecto-status-${e(proyecto.ubicacion)}">

      ${e(etiquetas[proyecto.ubicacion] || "Sin ubicación")}

    </span>
  `;
}

// ============================================================
// ORIGEN Y CALENDARIO
// ============================================================

function renderCalendario(proyecto) {
  const calendario = proyecto.calendario || {};

  const origen = etiquetaCatalogo(ORIGENES_PROYECTO, proyecto.origen);

  let descripcion = "";

  if (proyecto.origen === "agenda") {
    descripcion = `Fecha: ${fecha(calendario.fechaAgendada)}`;
  } else if (calendario.fechaCumplimiento) {
    descripcion = `Cumplimiento: ${fecha(calendario.fechaCumplimiento)}`;
  } else if (calendario.fechaEjecutoria) {
    descripcion = `Ejecutoria: ${fecha(calendario.fechaEjecutoria)}`;
  } else if (calendario.fechaAdmision) {
    descripcion = `Admisión: ${fecha(calendario.fechaAdmision)}`;
  } else {
    descripcion = "Pendiente de admisión";
  }

  return `
    <div class="proyecto-cell-stack">

      <strong>${e(origen)}</strong>

      <small>${e(descripcion)}</small>

    </div>
  `;
}

// ============================================================
// INFORMACIÓN DEL LAUDO
// ============================================================

function renderLaudo(proyecto) {
  const laudo = proyecto.laudo || {};

  if (!laudo.fechaEmision) {
    return `
      <span class="proyecto-status proyecto-status-pending">
        Sin emitir
      </span>
    `;
  }

  return `
    <div class="proyecto-cell-stack">

      <strong>
        ${e(etiquetaCatalogo(SENTIDOS_LAUDO, laudo.sentido))}
      </strong>

      <small>
        Emitido: ${e(fecha(laudo.fechaEmision))}
      </small>

    </div>
  `;
}

// ============================================================
// FILTRAR PROYECTOS
// ============================================================

function filtrarProyectista(proyectos) {
  if (proyectistaActual === "todas") {
    return proyectos;
  }

  return proyectos.filter(
    (proyecto) => proyecto.proyectista === proyectistaActual,
  );
}

function filtrarProyectos(proyectos) {
  const busqueda = normalizar(filtros.texto);

  return filtrarProyectista(proyectos)
    .filter((proyecto) => {
      const contenido = normalizar(
        [proyecto.expediente, proyecto.actor, proyecto.demandado].join(" "),
      );

      const coincideTexto = !busqueda || contenido.includes(busqueda);

      const coincideUbicacion =
        !filtros.ubicacion || proyecto.ubicacion === filtros.ubicacion;

      return coincideTexto && coincideUbicacion;
    })
    .sort((a, b) =>
      String(b.fechaTurno || "").localeCompare(String(a.fechaTurno || "")),
    );
}

// ============================================================
// FILAS DE LA TABLA
// ============================================================

function renderFilas(proyectos) {
  if (!proyectos.length) {
    return `
      <tr>
        <td colspan="7">

          <div class="proyecto-table-empty">

            <i class="fa-solid fa-folder-open"></i>

            <strong>No se encontraron expedientes</strong>

            <p>
              Registra un expediente o modifica los filtros.
            </p>

          </div>

        </td>
      </tr>
    `;
  }

  return proyectos
    .map(
      (proyecto) => `

    <tr>

      <td>

        <strong class="proyecto-expediente">
          ${e(proyecto.expediente)}
        </strong>

      </td>

      <td>

        <div class="proyecto-cell-stack">

          <strong>${e(proyecto.actor)}</strong>

          <small>${e(proyecto.demandado)}</small>

        </div>

      </td>

      <td>
        ${e(fecha(proyecto.fechaTurno))}
      </td>

      <td>
        ${renderCalendario(proyecto)}
      </td>

      <td>
        ${renderUbicacion(proyecto)}
      </td>

      <td>
        ${renderLaudo(proyecto)}
      </td>

      <td>

        <button
  type="button"
  class="mesas-secondary-btn proyecto-manage-btn"
  data-proyecto-gestionar="${e(proyecto.id)}"
>
  Gestionar
</button>

      </td>

    </tr>

  `,
    )
    .join("");
}

// ============================================================
// RENDER PRINCIPAL
// ============================================================

export function renderProyectosInicio() {
  const host = document.getElementById("proyectosInicio");

  if (!host) return;

  const encabezado = host
    .closest(".proyecto-page")
    ?.querySelector(".proyecto-header");

  if (encabezado) {
    encabezado.hidden = false;
  }

  host.innerHTML = `

    <!-- CONTADORES -->

    <div
      class="proyecto-stats"
      id="proyectoContadores"
    ></div>

    <!-- PESTAÑAS -->

    <div
      class="proyecto-tabs"
      id="proyectoTabs"
      role="tablist"
    >
      ${renderPestanas()}
    </div>

    <!-- TABLA PRINCIPAL -->

    <section class="proyecto-table-card">

      <div class="proyecto-toolbar">

        <div class="proyecto-search">

          <i class="fa-solid fa-magnifying-glass"></i>

          <input
            type="search"
            id="proyectoBuscar"
            placeholder="Buscar expediente, actor o demandado..."
            aria-label="Buscar expedientes"
            value="${e(filtros.texto)}"
          >

        </div>

        <select
          id="proyectoFiltroUbicacion"
          aria-label="Filtrar por ubicación"
        >

          <option value="">
            Todas las ubicaciones
          </option>

          ${UBICACIONES_PROYECTO.map(
            (item) => `

            <option
              value="${e(item.clave)}"
              ${filtros.ubicacion === item.clave ? "selected" : ""}
            >
              ${e(item.etiqueta)}
            </option>

          `,
          ).join("")}

        </select>

      </div>

      <div class="proyecto-table-scroll">

        <table class="proyecto-table">

          <thead>

            <tr>

              <th>Expediente</th>
              <th>Actor / Demandado</th>
              <th>Turnado</th>
              <th>Origen y calendario</th>
              <th>Ubicación</th>
              <th>Laudo</th>
              <th></th>

            </tr>

          </thead>

          <tbody id="proyectoTabla"></tbody>

        </table>

      </div>

      <footer class="proyecto-table-footer">

        <span id="proyectoConteo"></span>

        <button
          type="button"
          class="mesas-secondary-btn"
          id="proyectoCargarDemo"
        >

          <i class="fa-solid fa-database"></i>

          Cargar datos de prueba

        </button>

      </footer>

    </section>

  `;

  // ========================================================
  // ACTUALIZAR CONTENIDO
  // ========================================================

  function actualizar() {
    const proyectos = listarProyectos();

    const visibles = filtrarProyectos(proyectos);

    host.querySelector("#proyectoContadores").innerHTML = renderContadores(
      filtrarProyectista(proyectos),
    );

    host.querySelector("#proyectoTabs").innerHTML = renderPestanas();

    host.querySelector("#proyectoTabla").innerHTML = renderFilas(visibles);

    // ABRIR DETALLE DEL PROYECTO

    host.querySelectorAll("[data-proyecto-gestionar]").forEach((btn) => {
      btn.onclick = () => {
        renderDetalleProyecto(btn.dataset.proyectoGestionar, {
          alVolver: renderProyectosInicio,
        });
      };
    });

    host.querySelector("#proyectoConteo").textContent =
      `${visibles.length} expediente(s)`;

    host.querySelectorAll("[data-proyecto-tab]").forEach((btn) => {
      btn.onclick = () => {
        proyectistaActual = btn.dataset.proyectoTab;

        actualizar();
      };
    });

    host.querySelectorAll("[data-proyecto-ubicacion]").forEach((btn) => {
      btn.onclick = () => {
        const ubicacion = btn.dataset.proyectoUbicacion;

        filtros.ubicacion = filtros.ubicacion === ubicacion ? "" : ubicacion;

        host.querySelector("#proyectoFiltroUbicacion").value =
          filtros.ubicacion;

        actualizar();
      };
    });
  }

  // ========================================================
  // EVENTOS
  // ========================================================

  host.querySelector("#proyectoBuscar").oninput = (event) => {
    filtros.texto = event.target.value;

    actualizar();
  };

  host.querySelector("#proyectoFiltroUbicacion").onchange = (event) => {
    filtros.ubicacion = event.target.value;

    actualizar();
  };

  const botonDemo = host.querySelector("#proyectoCargarDemo");

  botonDemo.onclick = async () => {
    const confirmado = window.confirm(
      "¿Deseas cargar expedientes ficticios de prueba?",
    );

    if (!confirmado) return;

    botonDemo.disabled = true;

    try {
      const agregados = await cargarProyectosDemo();

      if (!host.isConnected) return;

      actualizar();

      alert(
        agregados
          ? `${agregados} expedientes agregados.`
          : "Los expedientes de prueba ya existen.",
      );
    } catch (error) {
      alert(error.message);
    } finally {
      botonDemo.disabled = false;
    }
  };

  // REGISTRAR EXPEDIENTE

  const botonRegistrar = document.getElementById("proyectoRegistrar");

  if (botonRegistrar) {
    botonRegistrar.disabled = false;

    botonRegistrar.onclick = () => {
      abrirFormularioProyecto(() => {
        if (!host.isConnected) return;

        proyectistaActual = "todas";

        filtros = {
          texto: "",
          ubicacion: "",
        };

        renderProyectosInicio();
      });
    };
  }

  actualizar();
}
