// ============================================================
// APARTADOS DE PRESIDENCIA (MAGISTRADA)
// assets/js/modules/mesas/presidenciaSecciones.js
//
// - Registrales (antes "Intersindicales"): solicitudes de sindicatos
//   que Oficialía registra en Demandas con Órgano "Registral"
//   (consecutivo REG-001/AAAA). Trámite parecido a Demanda en mesa:
//   Por recibir → Por acordar → En firma → Acordada.
//   ⚠️ Interpretación del trámite; la "Admisión" de Intersindicales
//   seguía pendiente de definir por el equipo.
//   Llave: presidenciaRegistrales[idDemanda] = { estado, acuerdo,
//   historial, ... }
// - Proyectos e Incidentes: vacíos por ahora (pendiente de definir).
// - Amparos: directos e indirectos en una misma sección, divididos.
// ============================================================

import { getData, saveData } from "../../storage.js";
import { escapeHTML, getTipoAmparo } from "../../utils.js";
import { getSession } from "../../auth.js";
import { showModal, closeForm } from "../../forms/formHelper.js";
import { leerComoDataUrl } from "./documentosFirma.js";
import { coincideExpediente } from "./filtros.js";
import { registrarMovimientoExpediente } from "../asistente/store.js";
import { ESTADOS_ASISTENTE } from "../asistente/registralesStore.js";

const KEY_REGISTRALES = "presidenciaRegistrales";

const ESTADOS = {
  "por-recibir": "Por recibir",
  "por-acordar": "Por acordar",
  "en-firma": "En firma",
  acordada: "Acordada",
};

let filtroRegistral = "todas";
let divisionAmparos = "directo";

const lista = (clave) => {
  const datos = getData(clave, []);

  return Array.isArray(datos) ? datos : [];
};

function usuario() {
  const sesion = getSession();

  return sesion?.nombre || sesion?.email || "Presidencia";
}

function formatFecha(valor) {
  if (!valor) return "—";

  const [a, m, d] = String(valor).slice(0, 10).split("-");

  return d ? `${d}/${m}/${a}` : String(valor);
}

function encabezado(titulo, texto) {
  return `
    <div class="mesas-fase4-header">
      <div>
        <span class="mesas-mini-eyebrow">Presidencia</span>
        <h2>${escapeHTML(titulo)}</h2>
        <p>${escapeHTML(texto)}</p>
      </div>
    </div>`;
}

// ------------------------------------------------------------
// REGISTRALES
// ------------------------------------------------------------

function getSeguimiento() {
  const datos = getData(KEY_REGISTRALES, {});

  return datos && !Array.isArray(datos) ? datos : {};
}

export function getRegistrales() {
  const seguimiento = getSeguimiento();

  return lista("demandas")
    .filter((demanda) => demanda.organo === "Registral")
    .map((demanda) => ({
      demanda,
      seguimiento: seguimiento[demanda.id] || {
        estado: "en-asistente",
        historial: [],
      },
    }));
}

function guardarSeguimiento(id, cambios, movimiento) {
  const seguimiento = getSeguimiento();
  const actual = seguimiento[id] || { estado: "por-recibir", historial: [] };
  const ahora = new Date().toISOString();

  seguimiento[id] = {
    ...actual,
    ...cambios,
    historial: [
      ...(actual.historial || []),
      { fecha: ahora, movimiento, usuario: usuario() },
    ],
  };

  saveData(KEY_REGISTRALES, seguimiento);
  const demanda = lista("demandas").find((d) => d.id === id);
  registrarMovimientoExpediente(
    demanda?.actor,
    movimiento,
    demanda?.expediente || "",
    { registralId: id, folio: demanda?.expediente },
  );
}

export function renderRegistrales() {
  const vista = document.querySelector('[data-mesas-vista="intersindicales"]');

  if (!vista) return;

  const todos = getRegistrales().filter(
    (item) => !ESTADOS_ASISTENTE.includes(item.seguimiento.estado),
  );
  const visibles = todos
    .filter(
      (item) =>
        filtroRegistral === "todas" ||
        item.seguimiento.estado === filtroRegistral,
    )
    .filter((item) => coincideExpediente(item.demanda.expediente));

  const contador = (clave, texto, total) => `
    <button type="button" class="mesas-fase4-counter ${filtroRegistral === clave ? "active" : ""}"
      data-registral-filtro="${clave}">
      <span>${texto}</span><strong>${total}</strong>
    </button>`;

  vista.innerHTML = `
    <section class="mesas-fase6-section">
      ${encabezado(
        "Registrales",
        "Solicitudes de los sindicatos que registra Oficialía (Órgano Registral, consecutivo REG). Se reciben, se acuerdan y se firman aquí.",
      )}

      <div class="mesas-fase4-counters">
        ${contador("todas", "Todas", todos.length)}
        ${Object.entries(ESTADOS)
          .map(([clave, texto]) =>
            contador(
              clave,
              texto,
              todos.filter((i) => i.seguimiento.estado === clave).length,
            ),
          )
          .join("")}
      </div>

      <section class="mesas-secretaria-table-card">
        ${
          visibles.length
            ? `<div class="mesas-table-wrapper">
                <table class="mesas-fase6-table">
                  <thead>
                    <tr>
                      <th>Expediente</th>
                      <th>Fecha</th>
                      <th>Sindicato (actor)</th>
                      <th>Estado</th>
                      <th>Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${visibles.map(renderFilaRegistral).join("")}
                  </tbody>
                </table>
              </div>`
            : `<div class="mesas-empty-state">
                <div class="mesas-empty-icon"><i class="fa-solid fa-people-group"></i></div>
                <strong>No hay solicitudes registrales en esta vista</strong>
                <span>Oficialía las registra en Demandas eligiendo Órgano "Registral".</span>
              </div>`
        }
      </section>
    </section>`;

  vista.onclick = (event) => {
    const filtro = event.target.closest("[data-registral-filtro]");

    if (filtro) {
      filtroRegistral = filtro.dataset.registralFiltro;
      renderRegistrales();

      return;
    }

    const boton = event.target.closest("[data-registral-accion]");

    if (!boton) return;

    const id = boton.dataset.id;
    const accion = boton.dataset.registralAccion;

    if (accion === "recibir") {
      guardarSeguimiento(
        id,
        {
          estado: "por-acordar",
          recibidoEn: new Date().toISOString(),
          recibidoPor: usuario(),
        },
        "Recibida en Presidencia",
      );
      renderRegistrales();
    } else if (accion === "acordar") {
      abrirAcordarRegistral(id);
    } else if (accion === "firmar") {
      guardarSeguimiento(
        id,
        {
          estado: "acordada",
          firmadoEn: new Date().toISOString(),
          firmadoPor: usuario(),
        },
        "Acuerdo firmado por la Magistrada",
      );
      renderRegistrales();
    } else if (accion === "ver") {
      abrirDetalleRegistral(id);
    }
  };
}

function renderFilaRegistral({ demanda, seguimiento }) {
  const id = escapeHTML(demanda.id);
  const estado = seguimiento.estado || "por-recibir";

  const boton = {
    "por-recibir": `<button type="button" class="mesas-primary-btn" data-registral-accion="recibir" data-id="${id}">Recibir</button>`,
    "por-acordar": `<button type="button" class="mesas-primary-btn" data-registral-accion="acordar" data-id="${id}">Acordar</button>`,
    "en-firma": `
      <button type="button" class="mesas-secondary-btn" data-registral-accion="acordar" data-id="${id}">Editar acuerdo</button>
      <button type="button" class="mesas-primary-btn" data-registral-accion="firmar" data-id="${id}">Firmar</button>`,
    acordada: "",
  }[estado];

  return `
    <tr>
      <td><strong class="mesas-expediente-number">${escapeHTML(demanda.expediente || "—")}</strong></td>
      <td>${escapeHTML(formatFecha(demanda.fecha))}</td>
      <td>${escapeHTML(demanda.actor || "—")}</td>
      <td><span class="presidencia-estado ${estado}">${escapeHTML(ESTADOS[estado] || estado)}</span></td>
      <td>
        <div class="mesas-actions">
          <button type="button" class="mesas-secondary-btn" data-registral-accion="ver" data-id="${id}">Ver</button>
          ${boton || ""}
        </div>
      </td>
    </tr>`;
}

function abrirAcordarRegistral(id) {
  const item = getRegistrales().find((r) => r.demanda.id === id);

  if (!item) return;

  const acuerdo = item.seguimiento.acuerdo || {};

  showModal(`
    <div class="mesas-modal-shell">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid fa-file-signature"></i></div>
        <div class="mesas-modal-header-text">
          <h2>Acordar solicitud registral</h2>
          <p>${escapeHTML(item.demanda.expediente)} · ${escapeHTML(item.demanda.actor || "")}</p>
        </div>
      </header>
      <div class="mesas-modal-body">
        <div class="mesas-fase6-form">
          <label class="mesas-fase6-field">
            <span>Título del acuerdo</span>
            <input id="registralTitulo" type="text" value="${escapeHTML(acuerdo.titulo || "")}">
          </label>
          <label class="mesas-fase6-field">
            <span>Notas</span>
            <textarea id="registralNotas" rows="2">${escapeHTML(acuerdo.notas || "")}</textarea>
          </label>
          <label class="mesas-fase6-field">
            <span>Documento del acuerdo (.pdf, .doc, .docx)</span>
            <input id="registralArchivo" type="file" accept=".pdf,.doc,.docx">
            ${acuerdo.archivo?.nombre ? `<small>Actual: ${escapeHTML(acuerdo.archivo.nombre)}</small>` : ""}
          </label>
          <p class="mesas-fase6-error" id="registralError" hidden></p>
        </div>
      </div>
      <footer class="mesas-modal-footer">
        <button type="button" class="mesas-modal-cancel" id="registralCancelar">Cancelar</button>
        <button type="button" class="mesas-modal-confirm" id="registralGuardar">Guardar y dejar en firma</button>
      </footer>
    </div>`);

  document.getElementById("registralCancelar").onclick = closeForm;

  document.getElementById("registralGuardar").onclick = async () => {
    const titulo = document.getElementById("registralTitulo").value.trim();
    const archivo = document.getElementById("registralArchivo").files?.[0];
    const error = document.getElementById("registralError");

    if (!titulo) {
      error.textContent = "Escribe el título del acuerdo.";
      error.hidden = false;

      return;
    }

    if (!archivo && !acuerdo.archivo) {
      error.textContent = "Sube el documento del acuerdo.";
      error.hidden = false;

      return;
    }

    if (archivo && !/\.(pdf|docx?)$/i.test(archivo.name)) {
      error.textContent = "El documento debe ser .pdf, .doc o .docx.";
      error.hidden = false;

      return;
    }

    const nuevoArchivo = archivo
      ? {
          nombre: archivo.name,
          tipo: archivo.type,
          tamano: archivo.size,
          dataUrl: await leerComoDataUrl(archivo),
        }
      : acuerdo.archivo;

    guardarSeguimiento(
      id,
      {
        estado: "en-firma",
        acuerdo: {
          titulo,
          notas: document.getElementById("registralNotas").value.trim(),
          archivo: nuevoArchivo,
          guardadoEn: new Date().toISOString(),
        },
      },
      "Acuerdo cargado, en firma",
    );

    closeForm();
    renderRegistrales();
  };
}

function abrirDetalleRegistral(id) {
  const item = getRegistrales().find((r) => r.demanda.id === id);

  if (!item) return;

  const { demanda, seguimiento } = item;
  const archivo = seguimiento.acuerdo?.archivo;

  showModal(`
    <div class="mesas-modal-shell">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid fa-people-group"></i></div>
        <div class="mesas-modal-header-text">
          <h2>Solicitud registral</h2>
          <p>${escapeHTML(demanda.expediente)}</p>
        </div>
      </header>
      <div class="mesas-modal-body">
        <div class="mesas-modal-info">
          <div class="mesas-modal-info-item"><span>Sindicato (actor)</span><strong>${escapeHTML(demanda.actor || "—")}</strong></div>
          <div class="mesas-modal-info-item"><span>Fecha de llegada</span><strong>${escapeHTML(formatFecha(demanda.fecha))}</strong></div>
          <div class="mesas-modal-info-item"><span>Estado</span><strong>${escapeHTML(ESTADOS[seguimiento.estado] || "Por recibir")}</strong></div>
        </div>
        ${demanda.observacionesFecha ? `<p style="margin-top:12px;">${escapeHTML(demanda.observacionesFecha)}</p>` : ""}
        ${
          seguimiento.acuerdo
            ? `<p style="margin-top:12px;"><strong>Acuerdo:</strong> ${escapeHTML(seguimiento.acuerdo.titulo || "")}
                ${archivo?.dataUrl ? ` · <a href="${archivo.dataUrl}" download="${escapeHTML(archivo.nombre || "acuerdo")}">Descargar ${escapeHTML(archivo.nombre || "")}</a>` : ""}</p>`
            : ""
        }
        <h4 class="presidencia-subtitulo">Historial</h4>
        ${
          (seguimiento.historial || []).length
            ? `<ul>${seguimiento.historial
                .map(
                  (h) =>
                    `<li>${escapeHTML(formatFecha(h.fecha))} · ${escapeHTML(h.movimiento)} · ${escapeHTML(h.usuario || "")}</li>`,
                )
                .join("")}</ul>`
            : "<p>Sin movimientos.</p>"
        }
      </div>
      <footer class="mesas-modal-footer">
        <button type="button" class="mesas-modal-cancel" id="registralCerrar">Cerrar</button>
      </footer>
    </div>`);

  document.getElementById("registralCerrar").onclick = closeForm;
}

// ------------------------------------------------------------
// PROYECTOS E INCIDENTES (vacíos por ahora)
// ------------------------------------------------------------

function renderPendiente(id, titulo, icono) {
  const vista = document.querySelector(`[data-mesas-vista="${id}"]`);

  if (!vista) return;

  // PENDIENTE: contenido de la pestaña por definir con el equipo.
  vista.innerHTML = `
    <section class="mesas-fase6-section">
      ${encabezado(titulo, "Apartado de Presidencia.")}
      <section class="mesas-fase6-card">
        <div class="mesas-empty-state">
          <div class="mesas-empty-icon"><i class="fa-solid ${icono}"></i></div>
          <strong>Pendiente de definir</strong>
          <span>Este apartado se activará cuando se defina su contenido.</span>
        </div>
      </section>
    </section>`;
}

export function renderProyectos() {
  renderPendiente("proyectos", "Proyectos", "fa-diagram-project");
}

export function renderIncidentes() {
  renderPendiente("incidentes", "Incidentes", "fa-triangle-exclamation");
}

// ------------------------------------------------------------
// AMPAROS: DIRECTOS E INDIRECTOS (una sección, con división)
// ------------------------------------------------------------

export function renderAmparosPresidencia() {
  const vista = document.querySelector('[data-mesas-vista="amparos"]');

  if (!vista) return;

  const amparos = lista("amparos");
  const directos = amparos.filter((a) => getTipoAmparo(a) === "directo");
  const indirectos = amparos.filter((a) => getTipoAmparo(a) !== "directo");
  const visibles = divisionAmparos === "directo" ? directos : indirectos;

  vista.innerHTML = `
    <section class="mesas-fase6-section">
      ${encabezado("Amparos", "Amparos directos e indirectos registrados por Oficialía.")}

      <div class="mesas-fase4-counters" role="tablist">
        <button type="button" role="tab" class="mesas-fase4-counter ${divisionAmparos === "directo" ? "active" : ""}"
          data-amparos-division="directo">
          <span>Amparo directo</span><strong>${directos.length}</strong>
        </button>
        <button type="button" role="tab" class="mesas-fase4-counter ${divisionAmparos === "indirecto" ? "active" : ""}"
          data-amparos-division="indirecto">
          <span>Amparo indirecto</span><strong>${indirectos.length}</strong>
        </button>
      </div>

      <section class="mesas-secretaria-table-card">
        ${
          visibles.length
            ? `<div class="mesas-table-wrapper">
                <table class="mesas-fase6-table">
                  <thead>
                    <tr>
                      <th>Expediente</th>
                      <th>Fecha</th>
                      <th>Promovente</th>
                      <th>Juzgado / Tribunal</th>
                      <th>Oficio</th>
                      <th>Acto reclamado</th>
                      <th>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${visibles
                      .map(
                        (a) => `
                      <tr>
                        <td><strong class="mesas-expediente-number">${escapeHTML(a.expediente || "—")}</strong></td>
                        <td>${escapeHTML(formatFecha(a.dia || a.fecha || a.creadoEn))}</td>
                        <td>${escapeHTML(a.promovente || a.actor || "—")}</td>
                        <td>${escapeHTML(a.juzgadoOrigen || a.juzgado || "—")}</td>
                        <td>${escapeHTML(a.oficio || "—")}</td>
                        <td>${escapeHTML(a.actoReclamado || "—")}</td>
                        <td>${escapeHTML(a.estado || a.situacion || "—")}</td>
                      </tr>`,
                      )
                      .join("")}
                  </tbody>
                </table>
              </div>`
            : `<div class="mesas-empty-state">
                <div class="mesas-empty-icon"><i class="fa-solid fa-shield-halved"></i></div>
                <strong>No hay amparos ${divisionAmparos === "directo" ? "directos" : "indirectos"}</strong>
                <span>Oficialía los registra en Amparos.</span>
              </div>`
        }
      </section>
    </section>`;

  vista.querySelectorAll("[data-amparos-division]").forEach((boton) => {
    boton.onclick = () => {
      divisionAmparos = boton.dataset.amparosDivision;
      renderAmparosPresidencia();
    };
  });
}
