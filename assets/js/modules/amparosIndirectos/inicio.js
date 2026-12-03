// ============================================================
// INICIO - AMPAROS INDIRECTOS
// assets/js/modules/amparosIndirectos/inicio.js
// ============================================================

import {
  escapeHTML,
  normalizeText,
  formatDateTime,
  JUZGADOS_DISTRITO,
} from "../../utils.js";

import {
  showModal,
  closeForm,
} from "../../forms/formHelper.js";

import {
  listarAmparos,
  listarCumplimientos,
  listarPlazos,
  obtenerAmparo,
  obtenerDetalleAmparo,
  mismoId,
} from "./store.js";

import {
  PLAZOS_INFORMES,
  PLAZOS_CUMPLIMIENTOS,
  etiquetaCatalogo,
  obtenerTipoPlazo,
} from "./catalogos.js";

import {
  ESTADOS_AMPARO,
  ESTADOS_CUMPLIMIENTO,
  determinarEstadoAmparo,
  etiquetaEstadoAmparo,
  etiquetaEstadoCumplimiento,
  claseEstado,
  cumplimientoActivo,
} from "./estados.js";

import {
  obtenerConteosPlazos,
  obtenerAlertasPlazos,
  obtenerTiempoRestante,
  listarPlazosActivos,
} from "./plazos.js";

import {
  listarPendientesRecepcion,
  listarAmparosParaCumplimiento,
  recibirAsunto,
} from "./recepcion.js";

// ============================================================
// ESTADO DE LA VISTA
// ============================================================

const filtros = {
  asunto: "amparos",
  estado: "todos",
  situacion: "",
  busqueda: "",
  plazo: "",
};

const e = escapeHTML;

// ============================================================
// RENDER PRINCIPAL
// ============================================================

export function renderInicio({
  abrirDetalle = null,
  irCuadernillo = null,
} = {}) {
  const host = document.getElementById("aiInicio");

  if (!host) return;

  const pendientes = listarPendientesRecepcion();
  const conteos = obtenerConteosPlazos();

  host.innerHTML = `
    <div class="mesas-secretaria-layout ai-inicio-layout">

      <main class="mesas-secretaria-main">

        <!-- RECEPCIÓN -->
        <section class="mesas-secretaria-table-card mamp-home-top">

          <div class="mamp-home-reception">

            <div>
              <span class="mesas-mini-eyebrow">
                Oficialía de Partes
              </span>

              <h2>Asuntos por recibir</h2>

              <p>
                ${pendientes.length}
                asuntos pendientes de recepción.
              </p>
            </div>

            <button
              type="button"
              class="mesas-primary-btn"
              id="aiRecibirBtn"
            >
              <i class="fa-solid fa-inbox"></i>
              Recibir (${pendientes.length})
            </button>

          </div>

          <!-- PLAZOS DE INFORMES -->
          <div class="mamp-deadline-section">

            <div class="mamp-deadline-title">
              <span>Plazos de informes</span>
            </div>

            <div class="ai-deadline-grid ai-deadline-informes">
              ${PLAZOS_INFORMES.map(plazo =>
                renderTarjetaPlazo(plazo, conteos)
              ).join("")}
            </div>

          </div>

          <!-- PLAZOS DE CUMPLIMIENTOS -->
          <div class="mamp-deadline-section">

            <div class="mamp-deadline-title">
              <span>Plazos de cumplimientos</span>
            </div>

            <div class="ai-deadline-grid ai-deadline-cumplimientos">
              ${PLAZOS_CUMPLIMIENTOS.map(plazo =>
                renderTarjetaPlazo(plazo, conteos)
              ).join("")}
            </div>

          </div>

        </section>

        <!-- ASUNTOS RECIBIDOS -->
        <section class="mesas-secretaria-table-card mamp-received-card">

          <div class="mamp-section-header">
            <span class="mesas-mini-eyebrow">
              Seguimiento
            </span>

            <h2>Asuntos recibidos</h2>

            <p>
              Consulta los amparos y sus requerimientos
              de cumplimiento.
            </p>
          </div>

          <!-- TIPO DE ASUNTO -->
          <div class="ai-asunto-tabs">

            <button
              type="button"
              data-ai-asunto="amparos"
              class="ai-asunto-tab"
            >
              <i class="fa-solid fa-shield-halved"></i>
              Amparos nuevos
              <strong id="aiTotalAmparos">0</strong>
            </button>

            <button
              type="button"
              data-ai-asunto="cumplimientos"
              class="ai-asunto-tab"
            >
              <i class="fa-solid fa-clipboard-check"></i>
              Cumplimientos
              <strong id="aiTotalCumplimientos">0</strong>
            </button>

          </div>

          <!-- ESTADOS -->
          <div class="mesas-status-tabs" id="aiEstadoTabs">

            <button
              type="button"
              class="mesas-status-tab"
              data-ai-estado="todos"
            >
              <span>Todos</span>
              <strong id="aiCountTodos">0</strong>
            </button>

            <button
              type="button"
              class="mesas-status-tab"
              data-ai-estado="activos"
            >
              <span>En trámite</span>
              <strong id="aiCountActivos">0</strong>
            </button>

            <button
              type="button"
              class="mesas-status-tab"
              data-ai-estado="concluidos"
            >
              <span>Concluidos</span>
              <strong id="aiCountConcluidos">0</strong>
            </button>

          </div>

          <!-- FILTROS -->
          <div class="mesas-secretaria-toolbar">

            <div class="mesas-search">
              <i class="fa-solid fa-magnifying-glass"></i>

              <input
                type="search"
                id="aiSearch"
                placeholder="Buscar amparo, expediente o quejoso..."
                autocomplete="off"
                value="${e(filtros.busqueda)}"
              >
            </div>

            <select id="aiSituacionFilter"></select>

          </div>

          <div id="aiFiltroPlazo"></div>

          <!-- TABLA -->
          <div class="mesas-table-wrapper">

            <table class="mesas-secretaria-table ai-table">

              <thead id="aiTableHead"></thead>

              <tbody id="aiTableBody"></tbody>

            </table>

          </div>

          <div
            class="mesas-empty-state"
            id="aiEmpty"
            hidden
          >
            <div class="mesas-empty-icon">
              <i class="fa-solid fa-folder-open"></i>
            </div>

            <strong>No hay asuntos para mostrar</strong>

            <span>
              Recibe asuntos de Oficialía o modifica los filtros.
            </span>
          </div>

        </section>

        <!-- ACCESO A CUADERNILLO -->
        <section class="mesas-secretaria-table-card mamp-cuadernillo-shortcut">

          <div>
            <span class="mesas-mini-eyebrow">
              Expediente digital
            </span>

            <h2>Cuadernillo</h2>

            <p>
              Consulta los documentos e historial
              de cada amparo indirecto.
            </p>
          </div>

          <button
            type="button"
            class="mesas-primary-btn"
            id="aiGoCuadernillo"
            ${typeof irCuadernillo !== "function" ? "disabled" : ""}
          >
            <i class="fa-solid fa-folder-open"></i>
            Ir a Cuadernillo
          </button>

        </section>

      </main>

      <!-- ALERTAS -->
      <aside class="mesas-secretaria-sidebar">

        <section class="mesas-alert-card">

          <div class="mesas-alert-card-header">

            <div>
              <span class="mesas-mini-eyebrow">
                Vencimientos
              </span>

              <h2>Alertas</h2>
            </div>

            <span
              class="mesas-alert-counter"
              id="aiAlertCount"
            >
              0
            </span>

          </div>

          <div
            class="mesas-alert-list"
            id="aiAlerts"
          ></div>

        </section>

      </aside>

    </div>
  `;

  renderFiltroSituacion(host);
  renderTabla(host, abrirDetalle);
  renderAlertas(host, abrirDetalle);

  configurarEventos(host, {
    abrirDetalle,
    irCuadernillo,
  });
}

// ============================================================
// TARJETAS DE PLAZOS
// ============================================================

function renderTarjetaPlazo(plazo, conteos) {
  const concepto = plazo.tipo === "informe"
    ? plazo.informe === "previo"
      ? "Informe previo"
      : "Informe justificado"
    : "Cumplimiento";

  return `
    <button
      type="button"
      class="mamp-deadline-card ai-deadline-card"
      data-ai-plazo="${e(plazo.clave)}"
      aria-pressed="${filtros.plazo === plazo.clave}"
    >
      <strong>${e(plazo.etiqueta)}</strong>

      <span>${e(concepto)}</span>

      <small>
        ${conteos[plazo.clave] || 0}
      </small>
    </button>
  `;
}

// ============================================================
// REGISTROS DE AMPAROS
// ============================================================

function registrosAmparos() {
  return listarAmparos()
    .map(amparo => {
      const detalle = obtenerDetalleAmparo(amparo.id);

      return {
        id: amparo.id,

        amparo,

        estado: determinarEstadoAmparo(detalle),

        concluido: Boolean(amparo.archivadoEn),

        plazos: detalle?.plazos || [],

        fecha: amparo.fechaNotificacion || amparo.creadoEn,
      };
    });
}

// ============================================================
// REGISTROS DE CUMPLIMIENTOS
// ============================================================

function registrosCumplimientos() {
  return listarCumplimientos()
    .map(cumplimiento => {
      const amparo = obtenerAmparo(cumplimiento.amparoId);

      return {
        id: cumplimiento.id,

        amparo,

        cumplimiento,

        estado: cumplimiento.estado,

        concluido: !cumplimientoActivo(cumplimiento),

        fecha: cumplimiento.fechaRequerimiento,

        plazos: listarPlazos(cumplimiento.amparoId)
          .filter(plazo =>
            mismoId(
              plazo.cumplimientoId,
              cumplimiento.id
            )
          ),
      };
    })
    .filter(registro => registro.amparo);
}

// ============================================================
// FILTRO DE SITUACIÓN
// ============================================================

function renderFiltroSituacion(host) {
  const select = host.querySelector("#aiSituacionFilter");

  if (!select) return;

  const catalogo = filtros.asunto === "amparos"
    ? ESTADOS_AMPARO
    : ESTADOS_CUMPLIMIENTO;

  select.innerHTML = `
    <option value="">
      Todas las situaciones
    </option>

    ${catalogo.map(item => `
      <option value="${e(item.clave)}">
        ${e(item.etiqueta)}
      </option>
    `).join("")}
  `;

  select.value = filtros.situacion;

  if (select.value !== filtros.situacion) {
    filtros.situacion = "";
    select.value = "";
  }
}

// ============================================================
// APLICAR FILTROS
// ============================================================

function filtrarRegistros(registros) {
  const busqueda = normalizeText(filtros.busqueda);

  return registros
    .filter(registro => {

      if (
        filtros.estado === "activos" &&
        registro.concluido
      ) {
        return false;
      }

      if (
        filtros.estado === "concluidos" &&
        !registro.concluido
      ) {
        return false;
      }

      if (
        filtros.situacion &&
        registro.estado !== filtros.situacion
      ) {
        return false;
      }

      if (filtros.plazo) {
        const coincide = registro.plazos.some(plazo =>
          plazo.plazoClave === filtros.plazo &&
          !["cumplido", "sin-efecto"].includes(plazo.estado)
        );

        if (!coincide) return false;
      }

      if (busqueda) {
        const amparo = registro.amparo;

        const texto = normalizeText([
          amparo.numeroAmparo,
          amparo.expedienteLaboral,
          amparo.quejoso,
          amparo.juzgado,
          amparo.actoReclamado,
          registro.cumplimiento?.oficioRequerimiento,
          registro.cumplimiento?.actoPorCumplir,
        ].join(" "));

        if (!texto.includes(busqueda)) {
          return false;
        }
      }

      return true;
    })
    .sort((a, b) =>
      (Date.parse(b.fecha) || 0) -
      (Date.parse(a.fecha) || 0)
    );
}

// ============================================================
// CONTADORES
// ============================================================

function setText(host, id, valor) {
  const elemento = host.querySelector(`#${id}`);

  if (elemento) {
    elemento.textContent = valor;
  }
}

function renderContadores(host, registros) {
  const concluidos = registros.filter(
    registro => registro.concluido
  ).length;

  setText(host, "aiCountTodos", registros.length);

  setText(
    host,
    "aiCountActivos",
    registros.length - concluidos
  );

  setText(host, "aiCountConcluidos", concluidos);

  setText(
    host,
    "aiTotalAmparos",
    listarAmparos().length
  );

  setText(
    host,
    "aiTotalCumplimientos",
    listarCumplimientos().length
  );

  host.querySelectorAll("[data-ai-asunto]").forEach(btn => {
    const activo =
      btn.dataset.aiAsunto === filtros.asunto;

    btn.classList.toggle("active", activo);
    btn.setAttribute("aria-pressed", String(activo));
  });

  host.querySelectorAll("[data-ai-estado]").forEach(btn => {
    btn.classList.toggle(
      "active",
      btn.dataset.aiEstado === filtros.estado
    );
  });

  host.querySelectorAll("[data-ai-plazo]").forEach(btn => {
    const activo =
      btn.dataset.aiPlazo === filtros.plazo;

    btn.classList.toggle("active", activo);
    btn.setAttribute("aria-pressed", String(activo));
  });
}

// ============================================================
// FILTRO DE PLAZO ACTIVO
// ============================================================

function renderFiltroPlazo(host) {
  const contenedor = host.querySelector("#aiFiltroPlazo");

  if (!filtros.plazo) {
    contenedor.innerHTML = "";
    return;
  }

  const plazo = obtenerTipoPlazo(filtros.plazo);

  contenedor.innerHTML = `
    <div class="ai-filter-chip">
      <span>
        Plazos pendientes de ${e(plazo?.etiqueta)}
      </span>

      <button
        type="button"
        data-ai-action="limpiar-plazo"
        aria-label="Quitar filtro de plazo"
      >
        <i class="fa-solid fa-xmark"></i>
      </button>
    </div>
  `;
}

// ============================================================
// RENDER TABLA
// ============================================================

function renderTabla(host, abrirDetalle) {
  const esAmparo = filtros.asunto === "amparos";

  const registros = esAmparo
    ? registrosAmparos()
    : registrosCumplimientos();

  renderContadores(host, registros);
  renderFiltroPlazo(host);

  const visibles = filtrarRegistros(registros);

  const head = host.querySelector("#aiTableHead");
  const body = host.querySelector("#aiTableBody");
  const empty = host.querySelector("#aiEmpty");

  head.innerHTML = esAmparo
    ? `
      <tr>
        <th>Amparo</th>
        <th>Expediente laboral</th>
        <th>Quejoso / Juzgado</th>
        <th>Situación</th>
        <th>Plazos</th>
        <th>Acciones</th>
      </tr>
    `
    : `
      <tr>
        <th>Amparo</th>
        <th>Expediente laboral</th>
        <th>Requerimiento</th>
        <th>Situación</th>
        <th>Plazo</th>
        <th>Acciones</th>
      </tr>
    `;

  body.innerHTML = visibles
    .map(registro =>
      esAmparo
        ? renderFilaAmparo(registro, abrirDetalle)
        : renderFilaCumplimiento(registro, abrirDetalle)
    )
    .join("");

  empty.hidden = visibles.length > 0;
}

// ============================================================
// ESTADOS VISUALES
// ============================================================

function renderEstado(estado, etiqueta) {
  return `
    <span class="ai-status ${e(claseEstado(estado))}">
      ${e(etiqueta)}
    </span>
  `;
}

// ============================================================
// MOSTRAR PLAZOS
// ============================================================

function renderPlazos(plazos = []) {
  if (!plazos.length) {
    return '<span class="ai-muted">Sin plazo registrado</span>';
  }

  return `
    <div class="ai-plazos-list">

      ${plazos.map(plazo => {
        const tipo = obtenerTipoPlazo(plazo.plazoClave);

        const tiempo = obtenerTiempoRestante(plazo);

        const concepto = plazo.tipoInforme === "previo"
          ? "Previo"
          : plazo.tipoInforme === "justificado"
            ? "Justificado"
            : "Cumplimiento";

        return `
          <div class="ai-plazo-item">

            <strong>
              ${e(concepto)} · ${e(tipo?.etiqueta || plazo.plazoClave)}
            </strong>

            ${renderEstado(tiempo.estado, tiempo.texto)}

            <small>
              ${
                plazo.fechaLimite
                  ? e(formatDateTime(plazo.fechaLimite))
                  : "Fecha límite por confirmar"
              }
            </small>

          </div>
        `;
      }).join("")}

    </div>
  `;
}

// ============================================================
// FILA DE AMPARO
// ============================================================

function renderFilaAmparo(registro, abrirDetalle) {
  const { amparo, estado, plazos } = registro;

  const plazosInformes = plazos.filter(
    plazo => plazo.tipo === "informe"
  );

  return `
    <tr>

      <td>
        <strong class="mesas-expediente-number">
          ${e(amparo.numeroAmparo || "Sin número")}
        </strong>
      </td>

      <td>
        ${e(amparo.expedienteLaboral || "—")}
      </td>

      <td>
        <div class="ai-cell-stack">
          <strong>${e(amparo.quejoso || "—")}</strong>
          <small>${e(amparo.juzgado || "—")}</small>
        </div>
      </td>

      <td>
        ${renderEstado(estado, etiquetaEstadoAmparo(estado))}
      </td>

      <td>
        ${renderPlazos(plazosInformes)}
      </td>

      <td>
        <button
          type="button"
          class="mesas-secondary-btn"
          data-ai-action="detalle"
          data-amparo-id="${e(amparo.id)}"
          ${typeof abrirDetalle !== "function" ? "disabled" : ""}
        >
          <i class="fa-solid fa-folder-open"></i>
          ${registro.concluido ? "Consultar" : "Gestionar"}
        </button>
      </td>

    </tr>
  `;
}

// ============================================================
// FILA DE CUMPLIMIENTO
// ============================================================

function renderFilaCumplimiento(registro, abrirDetalle) {
  const {
    amparo,
    cumplimiento,
    estado,
    plazos,
  } = registro;

  return `
    <tr>

      <td>
        <strong class="mesas-expediente-number">
          ${e(amparo.numeroAmparo)}
        </strong>
      </td>

      <td>${e(amparo.expedienteLaboral)}</td>

      <td>
        <div class="ai-cell-stack">

          <strong>
            ${e(cumplimiento.oficioRequerimiento || "Sin oficio")}
          </strong>

          <span>
            ${e(cumplimiento.actoPorCumplir || "—")}
          </span>

          <small>
            ${e(formatDateTime(cumplimiento.fechaRequerimiento))}
          </small>

        </div>
      </td>

      <td>
        ${renderEstado(
          estado,
          etiquetaEstadoCumplimiento(estado)
        )}
      </td>

      <td>
        ${renderPlazos(plazos)}
      </td>

      <td>
        <button
          type="button"
          class="mesas-secondary-btn"
          data-ai-action="detalle-cumplimiento"
          data-amparo-id="${e(amparo.id)}"
          data-cumplimiento-id="${e(cumplimiento.id)}"
          ${typeof abrirDetalle !== "function" ? "disabled" : ""}
        >
          <i class="fa-solid fa-folder-open"></i>
          ${registro.concluido ? "Consultar" : "Gestionar"}
        </button>
      </td>

    </tr>
  `;
}

// ============================================================
// ALERTAS
// ============================================================

function renderAlertas(host, abrirDetalle) {
  const contenedor = host.querySelector("#aiAlerts");

  const alertas = obtenerAlertasPlazos();

  setText(host, "aiAlertCount", alertas.length);

  if (!alertas.length) {
    contenedor.innerHTML = `
      <div class="mesas-no-alerts">
        <i class="fa-regular fa-bell"></i>
        <span>Sin alertas pendientes.</span>
      </div>
    `;

    return;
  }

  contenedor.innerHTML = alertas.map(alerta => {
    const amparo = alerta.amparo;

    const concepto = alerta.tipoInforme === "previo"
      ? "Informe previo"
      : alerta.tipoInforme === "justificado"
        ? "Informe justificado"
        : "Cumplimiento";

    const clase = alerta.estadoActual === "vencido"
      ? "danger"
      : alerta.estadoActual === "por-vencer"
        ? "warn"
        : "blue";

    return `
      <button
        type="button"
        class="mesas-alert-item ai-alert-item ${clase}"
        data-ai-action="alerta"
        data-amparo-id="${e(alerta.amparoId)}"
        data-cumplimiento-id="${e(alerta.cumplimientoId || "")}"
        data-plazo-id="${e(alerta.id)}"
        data-pestana="${alerta.tipo === "informe" ? "informes" : "cumplimientos"}"
        ${typeof abrirDetalle !== "function" ? "disabled" : ""}
      >

        <div class="mesas-alert-icon">
          <i class="fa-solid fa-clock"></i>
        </div>

        <div class="mesas-alert-body">

          <strong>
            Amparo ${e(amparo?.numeroAmparo || "—")}
          </strong>

          <span>
            ${e(concepto)} · ${e(alerta.plazoClave)}
          </span>

          <small>${e(alerta.textoRestante)}</small>

        </div>

        <i class="fa-solid fa-chevron-right"></i>

      </button>
    `;
  }).join("");
}

// ============================================================
// EVENTOS DE LA PANTALLA
// ============================================================

function configurarEventos(
  host,
  { abrirDetalle, irCuadernillo }
) {
  host.querySelector("#aiSearch").oninput = event => {
    filtros.busqueda = event.target.value;
    renderTabla(host, abrirDetalle);
  };

  host.querySelector("#aiSituacionFilter").onchange = event => {
    filtros.situacion = event.target.value;
    renderTabla(host, abrirDetalle);
  };

  host.querySelector("#aiRecibirBtn").onclick = () => {
    abrirBandejaRecepcion(() => {
      renderInicio({ abrirDetalle, irCuadernillo });
    });
  };

  host.querySelector("#aiGoCuadernillo").onclick = () => {
    irCuadernillo?.();
  };

  host.onclick = event => {
    const btn = event.target.closest("button");

    if (!btn || btn.disabled) return;

    // Cambiar tipo de listado.

    if (btn.dataset.aiAsunto) {
      filtros.asunto = btn.dataset.aiAsunto;
      filtros.estado = "todos";
      filtros.situacion = "";
      filtros.plazo = "";

      renderFiltroSituacion(host);
      renderTabla(host, abrirDetalle);
      return;
    }

    // Filtrar estado.

    if (btn.dataset.aiEstado) {
      filtros.estado = btn.dataset.aiEstado;
      renderTabla(host, abrirDetalle);
      return;
    }

    // Filtrar por tarjeta de plazo.

    if (btn.dataset.aiPlazo) {
      const clave = btn.dataset.aiPlazo;

      const plazo = obtenerTipoPlazo(clave);

      filtros.plazo =
        filtros.plazo === clave ? "" : clave;

      filtros.asunto =
        plazo?.tipo === "informe"
          ? "amparos"
          : "cumplimientos";

      filtros.estado = "todos";
      filtros.situacion = "";

      renderFiltroSituacion(host);
      renderTabla(host, abrirDetalle);
      return;
    }

    switch (btn.dataset.aiAction) {

      case "limpiar-plazo":
        filtros.plazo = "";
        renderTabla(host, abrirDetalle);
        break;

      case "detalle":
        abrirDetalle?.(btn.dataset.amparoId, {
          pestana: "datos",
        });
        break;

      case "detalle-cumplimiento":
        abrirDetalle?.(btn.dataset.amparoId, {
          pestana: "cumplimientos",
          cumplimientoId: btn.dataset.cumplimientoId,
        });
        break;

      case "alerta":
        abrirDetalle?.(btn.dataset.amparoId, {
          pestana: btn.dataset.pestana,
          cumplimientoId:
            btn.dataset.cumplimientoId || null,
          plazoId: btn.dataset.plazoId,
        });
        break;
    }
  };
}

// ============================================================
// BANDEJA DE RECEPCIÓN
// ============================================================

function abrirBandejaRecepcion(alRecibir) {
  const pendientes = listarPendientesRecepcion();

  showModal(`
    <div
      class="mesas-modal-shell mamp-receive-modal"
      id="aiRecepcionModal"
    >

      <header class="mesas-modal-header">

        <div>
          <span class="mesas-mini-eyebrow">
            Oficialía de Partes
          </span>

          <h2>Asuntos por recibir</h2>

          <p>
            Selecciona un asunto para clasificarlo
            como amparo nuevo o cumplimiento.
          </p>
        </div>

      </header>

      <div class="mesas-modal-body">

        ${
          pendientes.length
            ? pendientes.map(renderPendienteRecepcion).join("")
            : `
              <div class="mesas-empty-state">
                <strong>No hay asuntos pendientes.</strong>
              </div>
            `
        }

      </div>

      <footer class="mesas-modal-footer">
        <button
          type="button"
          class="mesas-modal-cancel"
          id="aiCerrarRecepcion"
        >
          Cerrar
        </button>
      </footer>

    </div>
  `);

  const modal = document.getElementById("aiRecepcionModal");

  modal.querySelector("#aiCerrarRecepcion").onclick = closeForm;

  modal.querySelectorAll("[data-ai-recibir]").forEach(btn => {
    btn.onclick = () => {
      const origen = pendientes.find(item =>
        mismoId(item.origenId, btn.dataset.aiRecibir)
      );

      if (origen) {
        abrirFormularioRecepcion(origen, alRecibir);
      }
    };
  });
}

// ============================================================
// TARJETA DE ASUNTO PENDIENTE
// ============================================================

function renderPendienteRecepcion(origen) {
  return `
    <article class="mamp-receive-item">

      <div class="mamp-receive-main">

        <div>
          <span class="mamp-receive-label">Amparo</span>
          <strong>
            ${e(origen.numeroAmparo || "Sin número")}
          </strong>
        </div>

        <div>
          <span class="mamp-receive-label">Expediente</span>
          <strong>${e(origen.expedienteLaboral || "—")}</strong>
        </div>

        <div>
          <span class="mamp-receive-label">Quejoso</span>
          <strong>${e(origen.quejoso || "—")}</strong>
        </div>

        <div>
          <span class="mamp-receive-label">Juzgado</span>
          <strong>${e(origen.juzgado || "—")}</strong>
        </div>

        <div class="ai-field-full">
          <span class="mamp-receive-label">Acto reclamado</span>
          <strong>${e(origen.actoReclamado || "—")}</strong>
        </div>

        ${
          origen.seguimientoAnterior
            ? `
              <div class="ai-field-full ai-notice">
                Este asunto tiene seguimiento en el módulo anterior.
                Revisa su historial antes de incorporarlo.
              </div>
            `
            : ""
        }

      </div>

      <div class="mamp-receive-footer">

        <div class="ai-cell-stack">
          <span>
            Oficio: ${e(origen.oficio || "Sin oficio")}
          </span>

          <small>
            Recepción en Oficialía:
            ${e(formatDateTime(origen.fechaRecepcionOficialia))}
          </small>
        </div>

        <button
          type="button"
          class="mesas-primary-btn"
          data-ai-recibir="${e(origen.origenId)}"
        >
          <i class="fa-solid fa-inbox"></i>
          Recibir
        </button>

      </div>

    </article>
  `;
}

// ============================================================
// FORMULARIO DE RECEPCIÓN
// ============================================================

function abrirFormularioRecepcion(origen, alRecibir) {
  const amparos = listarAmparosParaCumplimiento();

  showModal(`
    <div class="mesas-modal-shell mamp-receive-modal">

      <header class="mesas-modal-header">

        <div>
          <span class="mesas-mini-eyebrow">
            Mesa de Amparos Indirectos
          </span>

          <h2>Recibir asunto</h2>

          <p>
            Expediente laboral:
            ${e(origen.expedienteLaboral || "—")}
            · Oficio: ${e(origen.oficio || "—")}
          </p>
        </div>

      </header>

      <form id="aiRecepcionForm" class="ai-recepcion-form">

        <div class="mesas-modal-body">

          <!-- CLASIFICACIÓN -->
          <div class="ai-form-grid">

            <label class="ai-field">
              <span>Tipo de asunto *</span>

              <select id="aiTipoAsunto" required>
                <option value="">Selecciona...</option>
                <option value="amparo-nuevo">Amparo nuevo</option>
                <option value="cumplimiento">Cumplimiento</option>
              </select>
            </label>

            <label class="ai-field">
              <span>Fecha y hora de notificación *</span>

              <input
                type="datetime-local"
                id="aiFechaNotificacion"
                required
              >

              <small>
                Captura la fecha real de notificación del juzgado.
              </small>
            </label>

          </div>

          <!-- AMPARO NUEVO -->
          <fieldset
            id="aiCamposNuevo"
            class="ai-form-section"
            hidden
            disabled
          >

            <legend>Datos del amparo nuevo</legend>

            <div class="ai-form-grid">

              <label class="ai-field">
                <span>Número de amparo *</span>

                <input
                  id="aiNumeroAmparo"
                  type="text"
                  value="${e(origen.numeroAmparo)}"
                  required
                >
              </label>

              <label class="ai-field">
                <span>Juzgado de Distrito *</span>

                <input
                  id="aiJuzgado"
                  type="text"
                  list="aiJuzgados"
                  value="${e(origen.juzgado)}"
                  required
                >

                <datalist id="aiJuzgados">
                  ${JUZGADOS_DISTRITO.map(juzgado => `
                    <option value="${e(juzgado)}"></option>
                  `).join("")}
                </datalist>
              </label>

              <label class="ai-field">
                <span>Expediente laboral *</span>

                <input
                  id="aiExpedienteLaboral"
                  type="text"
                  value="${e(origen.expedienteLaboral)}"
                  required
                >
              </label>

              <label class="ai-field">
                <span>Quejoso *</span>

                <input
                  id="aiQuejoso"
                  type="text"
                  value="${e(origen.quejoso)}"
                  required
                >
              </label>

              <label class="ai-field ai-field-full">
                <span>Tercero interesado</span>

                <input
                  id="aiTerceroInteresado"
                  type="text"
                >
              </label>

              <label class="ai-field ai-field-full">
                <span>Acto reclamado *</span>

                <textarea
                  id="aiActoReclamado"
                  rows="3"
                  required
                >${e(origen.actoReclamado)}</textarea>
              </label>

            </div>

            <div class="ai-notice">
              Se generarán automáticamente los plazos
              del informe previo (48 horas) y del
              informe justificado (15 días).
            </div>

          </fieldset>

          <!-- CUMPLIMIENTO -->
          <fieldset
            id="aiCamposCumplimiento"
            class="ai-form-section"
            hidden
            disabled
          >

            <legend>Requerimiento de cumplimiento</legend>

            <div class="ai-form-grid">

              <label class="ai-field ai-field-full">
                <span>Amparo relacionado *</span>

                <select id="aiAmparoRelacionado" required>

                  <option value="">Selecciona un amparo...</option>

                  ${amparos.map(amparo => `
                    <option value="${e(amparo.id)}">
                      ${e(amparo.numeroAmparo)}
                      · ${e(amparo.juzgado)}
                      · Exp. ${e(amparo.expedienteLaboral)}
                    </option>
                  `).join("")}

                </select>
              </label>

              ${
                !amparos.length
                  ? `
                    <div class="ai-notice ai-field-full">
                      No hay amparos disponibles para recibir
                      requerimientos. Primero debe registrarse
                      la resolución de Ampara y protege.
                    </div>
                  `
                  : ""
              }

              <label class="ai-field">
                <span>Plazo otorgado *</span>

                <select id="aiPlazoCumplimiento" required>
                  <option value="">Selecciona...</option>

                  ${PLAZOS_CUMPLIMIENTOS.map(plazo => `
                    <option value="${e(plazo.clave)}">
                      ${e(plazo.etiqueta)}
                    </option>
                  `).join("")}
                </select>
              </label>

              <label class="ai-field">
                <span>Fecha límite indicada por el juzgado</span>

                <input
                  type="datetime-local"
                  id="aiFechaLimiteManual"
                >
              </label>

              <label class="ai-field ai-field-full">
                <span>Acto por cumplir *</span>

                <textarea
                  id="aiActoPorCumplir"
                  rows="3"
                  required
                >${e(origen.actoReclamado)}</textarea>
              </label>

            </div>

          </fieldset>

          <!-- OBSERVACIONES -->
          <label class="ai-field">

            <span>Observaciones de recepción</span>

            <textarea
              id="aiObservaciones"
              rows="3"
              placeholder="Información adicional..."
            ></textarea>

          </label>

          <p
            class="mesas-form-error"
            id="aiRecepcionError"
            role="alert"
            hidden
          ></p>

        </div>

        <footer class="mesas-modal-footer">

          <button
            type="button"
            class="mesas-modal-cancel"
            id="aiVolverRecepcion"
          >
            Volver
          </button>

          <button
            type="submit"
            class="mesas-modal-confirm"
          >
            <i class="fa-solid fa-check"></i>
            Confirmar recepción
          </button>

        </footer>

      </form>

    </div>
  `);

  configurarFormularioRecepcion(origen, alRecibir);
}

// ============================================================
// EVENTOS DEL FORMULARIO DE RECEPCIÓN
// ============================================================

function configurarFormularioRecepcion(origen, alRecibir) {
  const form = document.getElementById("aiRecepcionForm");

  const campo = id => form.querySelector(`#${id}`);

  const valor = id => campo(id)?.value.trim() || "";

  const tipo = campo("aiTipoAsunto");

  const camposNuevo = campo("aiCamposNuevo");

  const camposCumplimiento =
    campo("aiCamposCumplimiento");

  const error = campo("aiRecepcionError");

  tipo.onchange = () => {
    const nuevo = tipo.value === "amparo-nuevo";

    const cumplimiento =
      tipo.value === "cumplimiento";

    camposNuevo.hidden = !nuevo;
    camposNuevo.disabled = !nuevo;

    camposCumplimiento.hidden = !cumplimiento;
    camposCumplimiento.disabled = !cumplimiento;

    error.hidden = true;
  };

  campo("aiVolverRecepcion").onclick = () => {
    abrirBandejaRecepcion(alRecibir);
  };

  form.onsubmit = event => {
    event.preventDefault();

    error.hidden = true;

    const datos = {
      origenId: origen.origenId,

      tipoAsunto: tipo.value,

      fechaNotificacion:
        valor("aiFechaNotificacion"),

      observaciones:
        valor("aiObservaciones"),
    };

    if (tipo.value === "amparo-nuevo") {
      Object.assign(datos, {
        numeroAmparo: valor("aiNumeroAmparo"),
        juzgado: valor("aiJuzgado"),
        expedienteLaboral: valor("aiExpedienteLaboral"),
        quejoso: valor("aiQuejoso"),
        terceroInteresado: valor("aiTerceroInteresado"),
        actoReclamado: valor("aiActoReclamado"),
      });
    }

    if (tipo.value === "cumplimiento") {
      Object.assign(datos, {
        amparoId: valor("aiAmparoRelacionado"),
        plazoClave: valor("aiPlazoCumplimiento"),
        fechaLimiteManual: valor("aiFechaLimiteManual"),
        actoPorCumplir: valor("aiActoPorCumplir"),
      });
    }

    try {
      recibirAsunto(datos);
    } catch (err) {
      error.textContent =
        err.message || "No se pudo recibir el asunto.";

      error.hidden = false;
      return;
    }

    closeForm();

    alRecibir?.();
  };
}