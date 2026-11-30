import { getData, saveData } from "../storage.js";

import {
  amparosDirectos,
  actualizarSeg,
  logSeg,
  numeroAmparoDirecto,
} from "./amparosDirectos/datos.js";

import {
  escapeHTML,
  escapeJS,
  formatDate,
  createId,
  destinoOficioTexto,
} from "../utils.js";

let oficios = [];

// =====================================================
// INICIALIZACIÓN
// =====================================================

export function initOficios() {
  oficios = getData("oficios", []);

  // Registrar en window para eventos inline
  window.renderOficios = renderOficios;
  window.openOficioForm = openOficioForm;
  window.viewOficio = viewOficio;
  window.onEstadoOficioChange = onEstadoOficioChange;
}

// =====================================================
// RENDER TABLA DE OFICIOS
// =====================================================

export function renderOficios() {
  oficios = getData("oficios", []);

  // Pintar el apartado de asignación de Amparo Directo
  renderAsignacionAmparoDirecto();

  const table = document.getElementById("oficiosTable");

  if (!table) return;

  if (oficios.length === 0) {
    table.innerHTML = `
            <tr>
                <td colspan="9">No existen oficios registrados.</td>
            </tr>
        `;
    return;
  }

  table.innerHTML = oficios
    .map((item) => {
      const esRecibido = item.estado === "Recibido";

      return `
            <tr>
                <td>${escapeHTML(item.numeroOficio || item.numero || "-")}</td>
                <td>
                    ${escapeHTML(item.expediente || "-")}
                    ${item.expedienteAmparo ? `<br><small style="color:#788c9e;">Amparo ${escapeHTML(item.expedienteAmparo)}</small>` : ""}
                </td>
                <td>${formatDate(item.fecha)}</td>
                <td>${escapeHTML(item.procedencia || item.remitente || "-")}</td>
                <td>${escapeHTML(item.asunto || "-")}</td>
                <td>${escapeHTML(destinoOficioTexto(item) || "Sin destino")}</td>
                <td>
                    <!-- Badge estático (no editable desde la tabla) -->
                    <span class="status-badge ${esRecibido ? "status-recibido" : "status-pendiente"}">
                        ${escapeHTML(item.estado || "Pendiente")}
                    </span>
                </td>
                <td>
                    <span class="user-badge">
                        ${esRecibido ? escapeHTML(item.recibidoPor || "—") : '<em style="color:#888;">—</em>'}
                    </span>
                </td>
                <td>
                    <button class="table-action" onclick="viewOficio('${escapeJS(item.id)}')">
                        Ver
                    </button>
                </td>
            </tr>
            `;
    })
    .join("");
}

// =====================================================
// ASIGNACIÓN DE NÚMERO DE AMPARO DIRECTO
// OFICIALÍA DE PARTES
// =====================================================

function renderAsignacionAmparoDirecto() {
  const host = document.getElementById("oficiosAsignacionAmparoDirecto");

  if (!host) return;

  const pendientes = amparosDirectos()
    .filter(
      ({ seg }) => seg.etapa === "resolucion" && !numeroAmparoDirecto(seg),
    )
    .sort((a, b) =>
      String(a.amparo.expediente || "").localeCompare(
        String(b.amparo.expediente || ""),
        "es",
        { numeric: true },
      ),
    );

  host.innerHTML = `
        <div class="oficios-asignacion-ad-body">

            <div class="oficios-asignacion-ad-form">

                <div class="field">
                    <label for="oficioAsignarAmparoSelect">
                        Amparo / Expediente
                    </label>

                    <select id="oficioAsignarAmparoSelect">
                        <option value="">
                            Selecciona un amparo pendiente
                        </option>

                        ${pendientes
                          .map(
                            ({ amparo, seg }) => `
                            <option value="${escapeHTML(amparo.id)}">
                                ${escapeHTML(amparo.expediente || "Sin expediente")}
                                · ${escapeHTML(
                                  seg.partes?.quejosos?.[0]?.nombre ||
                                    amparo.promovente ||
                                    "Sin quejoso",
                                )}
                            </option>
                        `,
                          )
                          .join("")}
                    </select>
                </div>

                <div class="field">
                    <label for="oficioAsignarNumeroAD">
                        No. de Amparo Directo
                    </label>

                    <input
                        type="text"
                        id="oficioAsignarNumeroAD"
                        placeholder="Ej. 125/2026"
                        autocomplete="off"
                    >
                </div>

                <button
                    type="button"
                    class="primary-btn"
                    id="oficioAsignarGuardarAD"
                    ${pendientes.length ? "" : "disabled"}
                >
                    <i class="fa-solid fa-link"></i>
                    Asignar número
                </button>

            </div>

            <p
                class="oficios-asignacion-ad-error"
                id="oficioAsignarErrorAD"
                hidden
            ></p>

            ${
              pendientes.length
                ? `
                        <div class="oficios-asignacion-ad-pendientes">
                            <strong>
                                ${pendientes.length}
                                amparo(s) pendiente(s) de asignar número
                            </strong>
                        </div>
                    `
                : `
                        <div class="oficios-asignacion-ad-vacio">
                            <i class="fa-solid fa-circle-check"></i>
                            <strong>
                                Todos los amparos enviados al TCC tienen número asignado.
                            </strong>
                        </div>
                    `
            }

        </div>
    `;

  const select = host.querySelector("#oficioAsignarAmparoSelect");
  const input = host.querySelector("#oficioAsignarNumeroAD");
  const btn = host.querySelector("#oficioAsignarGuardarAD");
  const error = host.querySelector("#oficioAsignarErrorAD");

  if (!select || !input || !btn || !error) return;

  const mostrarError = (mensaje) => {
    error.textContent = mensaje;
    error.hidden = !mensaje;
  };

  btn.onclick = () => {
    const amparoId = select.value;
    const numero = input.value.trim();

    if (!amparoId) {
      mostrarError("Selecciona el amparo al que asignarás el número.");
      select.focus();
      return;
    }

    if (!numero) {
      mostrarError("Captura el número de Amparo Directo.");
      input.focus();
      return;
    }

    // Verificar que el amparo exista y siga sin número.
    const registro = amparosDirectos().find(
      ({ amparo }) => String(amparo.id) === String(amparoId),
    );

    if (!registro) {
      mostrarError("No se encontró el amparo seleccionado.");
      return;
    }

    if (numeroAmparoDirecto(registro.seg)) {
      mostrarError(
        "Este amparo ya tiene un número de Amparo Directo asignado.",
      );
      return;
    }

    // Validar que el número no esté repetido en otro amparo directo.
    const repetido = amparosDirectos().some(
      ({ amparo, seg }) =>
        String(amparo.id) !== String(amparoId) &&
        numeroAmparoDirecto(seg).trim().toLowerCase() === numero.toLowerCase(),
    );

    if (repetido) {
      mostrarError(
        "Este número de Amparo Directo ya está asignado a otro expediente.",
      );
      input.focus();
      return;
    }

    const ok = actualizarSeg(amparoId, (seg) => {
      // Conserva los datos previos de Envíos del TCC,
      // pero asigna el número sin categorizar el resultado.
      seg.envioTcc = {
        ...(seg.envioTcc || {}),
        numeroAD: numero,
        numeroAsignadoEn: new Date().toISOString(),
        numeroAsignadoPor: "Oficialía de Partes",
      };

      logSeg(
        seg,
        `Oficialía de Partes asignó el No. de Amparo Directo ${numero}`,
      );
    });

    if (!ok) {
      mostrarError("No se pudo actualizar el seguimiento del amparo.");
      return;
    }

    renderAsignacionAmparoDirecto();
    renderOficios();

    alert(`Se asignó el No. de Amparo Directo ${numero} correctamente.`);
  };
}

// =====================================================
// MANEJO DE ESTADO EN EL FORMULARIO
// =====================================================

export function onEstadoOficioChange(selectElement) {
  const contenedor = document.getElementById("recibidoInfoContainer");
  if (!contenedor) return;

  if (selectElement.value === "Recibido") {
    const valorActual =
      document.getElementById("recibidoPorOficio")?.value || "";
    contenedor.innerHTML = `
      <label for="recibidoPorOficio" style="display:block;margin-bottom:6px;font-weight:600;">Recibido por</label>
      <input
        id="recibidoPorOficio"
        type="text"
        required
        value="${escapeHTML(valorActual)}"
        placeholder="Escribe el nombre de quien recibe"
        autocomplete="off"
      >
    `;
    contenedor.style.display = "block";
  } else {
    contenedor.innerHTML = "";
    contenedor.style.display = "none";
  }
}

// =====================================================
// FORMULARIO CREAR OFICIO
// =====================================================

export function openOficioForm() {
  const modal = document.getElementById("modalContent");
  if (!modal) return;

  modal.innerHTML = `
        <div class="form-header">
            <span>Oficios</span>
            <h2>Nuevo Oficio</h2>
        </div>

        <div class="form-body">
            <form id="oficioForm">
                <div class="form-grid">
                    <div class="field">
                        <label>No. Oficio</label>
                        <input id="numeroOficio" required placeholder="Ej. OF-2026/102">
                    </div>

                    <div class="field">
                        <label>Expediente</label>
                        <input id="expedienteOficio" required placeholder="Ej. 124/2026">
                    </div>

                    <div class="field">
                        <label>Fecha</label>
                        <input type="date" id="fechaOficio" required>
                    </div>

                    <div class="field">
                        <label>Procedencia</label>
                        <input id="procedenciaOficio" placeholder="Ej. Juzgado Primero">
                    </div>

                    <div class="field">
                        <label>Asunto</label>
                        <input id="asuntoOficio" placeholder="Descripción breve del asunto">
                    </div>

                    <div class="field">
                        <label>Estado</label>
                        <select id="estadoOficio" onchange="onEstadoOficioChange(this)">
                            <option value="Pendiente">Pendiente</option>
                            <option value="Recibido">Recibido</option>
                        </select>
                    </div>

                    <!-- Cuadro dinámico que muestra quien recibe -->
                    <div id="recibidoInfoContainer" class="field full" style="display: none;"></div>
                </div>

                <div class="form-actions">
                    <button type="button" class="secondary-btn" onclick="closeModal()">Cancelar</button>
                    <button type="submit" class="primary-btn">Guardar oficio</button>
                </div>
            </form>
        </div>
    `;

  document.getElementById("modal").classList.add("show");

  document.getElementById("oficioForm").addEventListener("submit", saveOficio);
}

// =====================================================
// GUARDAR OFICIO
// =====================================================

function saveOficio(event) {
  event.preventDefault();

  const estado = document.getElementById("estadoOficio")?.value || "Pendiente";
  const esRecibido = estado === "Recibido";
  const recibidoPor =
    document.getElementById("recibidoPorOficio")?.value.trim() || "";

  if (esRecibido && !recibidoPor) {
    document.getElementById("recibidoPorOficio")?.focus();
    return;
  }

  const nuevoOficio = {
    id: createId(),
    numeroOficio: document.getElementById("numeroOficio")?.value.trim() || "",
    expediente: document.getElementById("expedienteOficio")?.value.trim() || "",
    fecha: document.getElementById("fechaOficio")?.value || "",
    procedencia:
      document.getElementById("procedenciaOficio")?.value.trim() || "",
    asunto: document.getElementById("asuntoOficio")?.value.trim() || "",
    estado: estado,
    recibidoPor: esRecibido ? recibidoPor : "",
    fechaRecepcion: esRecibido ? new Date().toISOString() : null,
    creadoEn: new Date().toISOString(),
  };

  const listaOficios = getData("oficios", []);
  listaOficios.unshift(nuevoOficio);

  saveData("oficios", listaOficios);

  renderOficios();
  closeModal();
}

// =====================================================
// DETALLE DEL OFICIO (Función Ver)
// =====================================================

export function viewOficio(id) {
  oficios = getData("oficios", []);
  const oficio = oficios.find((item) => item.id === id);

  if (!oficio) return;

  const modal = document.getElementById("modalContent");
  if (!modal) return;

  const esRecibido = oficio.estado === "Recibido";

  modal.innerHTML = `
        <div class="form-header">
            <span>Detalle de Oficio</span>
            <h2>${escapeHTML(oficio.numeroOficio || oficio.numero || "Sin Número")}</h2>
        </div>

        <div class="form-body">
            <div class="detail-grid">
                <div class="detail-item">
                    <span>Expediente</span>
                    <strong>${escapeHTML(oficio.expediente || "-")}</strong>
                </div>

                <div class="detail-item">
                    <span>Fecha</span>
                    <strong>${formatDate(oficio.fecha)}</strong>
                </div>

                <div class="detail-item">
                    <span>Procedencia</span>
                    <strong>${escapeHTML(oficio.procedencia || oficio.remitente || "-")}</strong>
                </div>

                <div class="detail-item">
                    <span>Asunto</span>
                    <strong>${escapeHTML(oficio.asunto || "-")}</strong>
                </div>

                <div class="detail-item">
                    <span>Estado</span>
                    <strong>
                        <span class="status-badge ${esRecibido ? "status-recibido" : "status-pendiente"}">
                            ${escapeHTML(oficio.estado || "Pendiente")}
                        </span>
                    </strong>
                </div>

                ${
                  esRecibido
                    ? `
                <div class="detail-item full">
                    <span>Recibido por</span>
                    <strong>${escapeHTML(oficio.recibidoPor || "—")}</strong>
                </div>
                `
                    : ""
                }
            </div>

            <div class="form-actions" style="margin-top: 20px;">
                <button type="button" class="secondary-btn" onclick="closeModal()">Cerrar</button>
            </div>
        </div>
    `;

  document.getElementById("modal").classList.add("show");
}
