// ============================================================
// PANEL "NUEVO SINDICATO" DE LA ASISTENTE
// assets/js/modules/asistente/nuevoSindicato.js
//
// Dos vistas: Solicitudes (trámite de alta) y Catálogo de
// sindicatos (alta manual, baja lógica, reactivar, expediente).
// ============================================================

import { escapeHTML } from "../../utils.js";

import { showModal, closeForm } from "../../forms/formHelper.js";

import { getUsuarios } from "../../auth.js";

import {
  listarSolicitudes,
  obtenerSolicitud,
  etapaSolicitud,
  contarAbiertas,
  cargarAcuerdo,
  comisionarPersonal,
  quitarComision,
  agregarActuacion,
  concluirSolicitud,
  etiquetaActuacion,
  TIPOS_ACTUACION,
  ETAPAS,
} from "./solicitudesStore.js";

import {
  listarSindicatos,
  crearSindicato,
  darDeBajaSindicato,
  reactivarSindicato,
  obtenerSindicato,
} from "./store.js";

import { abrirExpedientePorNombre } from "./expedienteRegistral.js";

import { soloFecha } from "./formato.js";

const e = escapeHTML;

let vista = "solicitudes";

let filtroSolicitudes = "abiertas";

let filtroCatalogo = "activos";

// ------------------------------------------------------------
// PANEL
// ------------------------------------------------------------

function render(host, ctx) {
  host.innerHTML = `
    <div class="asist-subtabs">
      <button type="button" class="asist-subtab ${vista === "solicitudes" ? "active" : ""}" data-vista="solicitudes">
        <i class="fa-solid fa-file-circle-plus"></i> Solicitudes de nuevo sindicato
      </button>
      <button type="button" class="asist-subtab ${vista === "catalogo" ? "active" : ""}" data-vista="catalogo">
        <i class="fa-solid fa-building-columns"></i> Catálogo de sindicatos
      </button>
    </div>
    <div id="asistSindicatosCuerpo"></div>`;

  host.querySelectorAll("[data-vista]").forEach((boton) => {
    boton.onclick = () => {
      vista = boton.dataset.vista;

      render(host, ctx);
    };
  });

  const cuerpo = host.querySelector("#asistSindicatosCuerpo");

  if (vista === "solicitudes") renderSolicitudes(cuerpo, ctx);
  else renderCatalogo(cuerpo, ctx);
}

// ------------------------------------------------------------
// SOLICITUDES
// ------------------------------------------------------------

const FILTROS_SOL = [
  {
    clave: "abiertas",
    etiqueta: "En trámite",
    coincide: (s) => s.estado !== "concluida",
  },
  {
    clave: "concluidas",
    etiqueta: "Concluidas",
    coincide: (s) => s.estado === "concluida",
  },
  { clave: "todas", etiqueta: "Todas", coincide: () => true },
];

function renderSolicitudes(host, ctx) {
  const todas = listarSolicitudes();

  const filtro =
    FILTROS_SOL.find((f) => f.clave === filtroSolicitudes) || FILTROS_SOL[0];

  const visibles = todas.filter((i) => filtro.coincide(i.solicitud));

  host.innerHTML = `
    <div class="asist-filtros">
      ${FILTROS_SOL.map((f) => {
        const total = todas.filter((i) => f.coincide(i.solicitud)).length;

        return `<button type="button" class="asist-filtro ${f.clave === filtroSolicitudes ? "active" : ""}"
          data-filtro="${e(f.clave)}"><span>${e(f.etiqueta)}</span><strong>${total}</strong></button>`;
      }).join("")}
    </div>

    ${
      visibles.length
        ? `<div class="asist-tabla-wrap"><table class="asist-table">
            <thead><tr>
              <th>Folio</th><th>Fecha</th><th>Sindicato solicitante</th><th>Etapa</th><th>Acciones</th>
            </tr></thead>
            <tbody>
              ${visibles
                .map(({ demanda, solicitud }) => {
                  const etapa = etapaSolicitud(solicitud);

                  return `
                <tr>
                  <td><strong>${e(demanda.expediente || "—")}</strong></td>
                  <td>${e(soloFecha(demanda.fecha))}</td>
                  <td>${e(demanda.actor || "—")}</td>
                  <td><span class="asist-badge etapa-${e(etapa)}">${e(ETAPAS[etapa])}</span></td>
                  <td><div class="asist-actions">
                    <button type="button" class="${etapa === "concluida" ? "mesas-secondary-btn" : "mesas-primary-btn"}"
                      data-sol="tramite" data-id="${e(demanda.id)}">${etapa === "concluida" ? "Ver trámite" : "Tramitar"}</button>
                    <button type="button" class="mesas-secondary-btn" data-sol="exp" data-id="${e(demanda.id)}"
                      ${demanda.actor ? "" : "disabled"}>Expediente</button>
                  </div></td>
                </tr>`;
                })
                .join("")}
            </tbody></table></div>`
        : `<div class="asist-empty">
             <i class="fa-solid fa-file-circle-plus"></i>
             <strong>No hay solicitudes en esta vista</strong>
             <p>Oficialía las registra en Demandas con Órgano "Registral" y tipo "Solicitud de registro de un nuevo sindicato".</p>
           </div>`
    }`;

  host.onclick = (evento) => {
    const bFiltro = evento.target.closest("[data-filtro]");

    if (bFiltro) {
      filtroSolicitudes = bFiltro.dataset.filtro;

      renderSolicitudes(host, ctx);

      return;
    }

    const boton = evento.target.closest("[data-sol]");

    if (!boton) return;

    const item = obtenerSolicitud(boton.dataset.id);

    if (!item) return;

    if (boton.dataset.sol === "exp") {
      abrirExpedientePorNombre(item.demanda.actor, { alCerrar: ctx.refrescar });
    } else {
      abrirTramite(item.demanda.id, ctx);
    }
  };
}

// ------------------------------------------------------------
// TRÁMITE (acuerdo -> comisión -> actuaciones -> registro)
// ------------------------------------------------------------

function nombresPersonal() {
  try {
    return [
      ...new Set(
        getUsuarios()
          .map((u) => u.nombre)
          .filter(Boolean),
      ),
    ];
  } catch (error) {
    return [];
  }
}

function paso(numero, titulo, hecho, contenido) {
  return `
    <section class="asist-paso ${hecho ? "hecho" : ""}">
      <header class="asist-paso-head">
        <span class="asist-paso-num">${hecho ? '<i class="fa-solid fa-check"></i>' : numero}</span>
        <strong>${e(titulo)}</strong>
      </header>
      <div class="asist-paso-body">${contenido}</div>
    </section>`;
}

function abrirTramite(demandaId, ctx) {
  const item = obtenerSolicitud(demandaId);

  if (!item) return;

  const { demanda, solicitud } = item;

  const etapa = etapaSolicitud(solicitud);

  const cerrada = solicitud.estado === "concluida";

  const sindicato = cerrada ? obtenerSindicato(solicitud.sindicatoId) : null;

  // 1. Acuerdo
  const acuerdo = solicitud.acuerdo;

  const htmlAcuerdo = `
    ${
      acuerdo
        ? `<p><strong>${e(acuerdo.titulo)}</strong><br>
             <small>${e(acuerdo.archivo || "")} · ${e(soloFecha(acuerdo.fecha))} · ${e(acuerdo.por || "")}</small>
             ${acuerdo.notas ? `<br><small>${e(acuerdo.notas)}</small>` : ""}</p>`
        : `<p class="asist-vacio">Aún no se carga el acuerdo.</p>`
    }
    ${
      cerrada
        ? ""
        : `<div class="mesas-fase6-form">
             <label class="mesas-fase6-field"><span>Título del acuerdo</span>
               <input id="stTitulo" type="text" maxlength="200" value="${e(acuerdo?.titulo || "")}"></label>
             <label class="mesas-fase6-field"><span>Notas</span>
               <input id="stNotas" type="text" maxlength="300" value="${e(acuerdo?.notas || "")}"></label>
             <label class="mesas-fase6-field"><span>Documento del acuerdo (.pdf, .doc, .docx)</span>
               <input id="stAcuerdoArchivo" type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"></label>
             <p class="mesas-fase6-error" id="stErrAcuerdo" hidden></p>
             <button type="button" class="mesas-secondary-btn" id="stGuardarAcuerdo">
               ${acuerdo ? "Actualizar acuerdo" : "Guardar acuerdo"}</button>
           </div>`
    }`;

  // 2. Comisión
  const htmlComision = `
    ${
      solicitud.comision.length
        ? `<ul class="asist-lista">${solicitud.comision
            .map(
              (c) => `
          <li><div><strong>${e(c.nombre)}</strong>
            <small>${e(c.encargo || "Sin encargo especificado")} · ${e(soloFecha(c.fecha))}</small></div>
            ${cerrada ? "" : `<button type="button" class="mesas-secondary-btn" data-quitar="${e(c.id)}">Retirar</button>`}
          </li>`,
            )
            .join("")}</ul>`
        : `<p class="asist-vacio">Sin personal comisionado.</p>`
    }
    ${
      cerrada
        ? ""
        : `<div class="mesas-fase6-form">
             <label class="mesas-fase6-field"><span>Persona comisionada</span>
               <input id="stPersona" type="text" list="stPersonal" maxlength="120">
               <datalist id="stPersonal">${nombresPersonal()
                 .map((n) => `<option value="${e(n)}">`)
                 .join("")}</datalist></label>
             <label class="mesas-fase6-field"><span>Encargo</span>
               <input id="stEncargo" type="text" maxlength="200" placeholder="Ej. Verificar la asamblea constitutiva"></label>
             <p class="mesas-fase6-error" id="stErrComision" hidden></p>
             <button type="button" class="mesas-secondary-btn" id="stComisionar">Comisionar</button>
           </div>`
    }`;

  // 3. Actuaciones
  const htmlActuaciones = `
    ${
      solicitud.actuaciones.length
        ? `<ul class="asist-lista">${solicitud.actuaciones
            .map(
              (a) => `
          <li><div><strong>${e(etiquetaActuacion(a.tipo))}</strong>
            <small>${e(a.descripcion)} · ${e(soloFecha(a.fecha))}${a.archivo ? ` · ${e(a.archivo)}` : ""}</small></div></li>`,
            )
            .join("")}</ul>`
        : `<p class="asist-vacio">Sin actuaciones.</p>`
    }
    ${
      cerrada
        ? ""
        : `<div class="mesas-fase6-form">
             <label class="mesas-fase6-field"><span>Tipo de actuación</span>
               <select id="stTipoAct">${TIPOS_ACTUACION.map((t) => `<option value="${e(t.clave)}">${e(t.etiqueta)}</option>`).join("")}</select></label>
             <label class="mesas-fase6-field"><span>Descripción</span>
               <textarea id="stDescAct" rows="2" maxlength="500"></textarea></label>
             <label class="mesas-fase6-field"><span>Fecha</span>
               <input id="stFechaAct" type="date"></label>
             <label class="mesas-fase6-field"><span>Archivo (opcional)</span>
               <input id="stArchivoAct" type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"></label>
             <p class="mesas-fase6-error" id="stErrAct" hidden></p>
             <button type="button" class="mesas-secondary-btn" id="stAgregarAct">Agregar actuación</button>
           </div>`
    }`;

  // 4. Registro
  const htmlRegistro = cerrada
    ? `<p>Sindicato registrado el ${e(soloFecha(solicitud.concluidaEn))} por ${e(solicitud.concluidaPor || "")}.
         ${sindicato?.numeroExpediente ? `<br>No. de expediente: <strong>${e(sindicato.numeroExpediente)}</strong>` : ""}</p>`
    : etapa === "listo"
      ? `<div class="mesas-fase6-form">
           <label class="mesas-fase6-field"><span>No. de expediente del sindicato (opcional)</span>
             <input id="stNumExp" type="text" maxlength="60"></label>
           <p class="mesas-fase6-error" id="stErrConcluir" hidden></p>
           <button type="button" class="mesas-primary-btn" id="stConcluir">
             <i class="fa-solid fa-circle-check"></i> Concluir y registrar sindicato</button>
         </div>`
      : `<p class="asist-vacio">${e(ETAPAS[etapa])}. Completa los pasos anteriores para registrar el sindicato.</p>`;

  showModal(`
    <div class="mesas-modal-shell">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid fa-building-columns"></i></div>
        <div class="mesas-modal-header-text">
          <h2>Solicitud de nuevo sindicato</h2>
          <p>${e(demanda.expediente || "")} · ${e(demanda.actor || "")}</p>
        </div>
      </header>

      <div class="mesas-modal-body">
        ${demanda.observacionesFecha ? `<p><small>${e(demanda.observacionesFecha)}</small></p>` : ""}
        ${paso(1, "Acuerdo", !!acuerdo, htmlAcuerdo)}
        ${paso(2, "Comisión de personal", solicitud.comision.length > 0, htmlComision)}
        ${paso(3, "Actuaciones", solicitud.actuaciones.length > 0, htmlActuaciones)}
        ${paso(4, "Registro del sindicato", cerrada, htmlRegistro)}
      </div>

      <footer class="mesas-modal-footer">
        <button type="button" class="mesas-modal-cancel" id="stCerrar">Cerrar</button>
      </footer>
    </div>`);

  const $ = (id) => document.getElementById(id);

  const reabrir = () => abrirTramite(demandaId, ctx);

  const ejecutar = async (idError, accion) => {
    try {
      await accion();

      reabrir();
    } catch (error) {
      const caja = $(idError);

      if (caja) {
        caja.textContent = error.message || "No se pudo completar la acción.";

        caja.hidden = false;
      }
    }
  };

  $("stCerrar").onclick = () => {
    closeForm();

    ctx.refrescar();
  };

  if (cerrada) return;

  $("stGuardarAcuerdo").onclick = () =>
    ejecutar("stErrAcuerdo", () =>
      cargarAcuerdo(demandaId, {
        titulo: $("stTitulo").value,
        notas: $("stNotas").value,
        archivo: $("stAcuerdoArchivo").files?.[0] || null,
      }),
    );

  $("stComisionar").onclick = () =>
    ejecutar("stErrComision", () =>
      comisionarPersonal(demandaId, {
        nombre: $("stPersona").value,
        encargo: $("stEncargo").value,
      }),
    );

  document.querySelectorAll("[data-quitar]").forEach((boton) => {
    boton.onclick = () =>
      ejecutar("stErrComision", () =>
        quitarComision(demandaId, boton.dataset.quitar),
      );
  });

  $("stAgregarAct").onclick = () =>
    ejecutar("stErrAct", () =>
      agregarActuacion(demandaId, {
        tipo: $("stTipoAct").value,
        descripcion: $("stDescAct").value,
        fecha: $("stFechaAct").value,
        archivo: $("stArchivoAct").files?.[0] || null,
      }),
    );

  if ($("stConcluir")) {
    $("stConcluir").onclick = () => {
      if (
        !window.confirm(
          "Se dará de alta el sindicato en el catálogo y la solicitud quedará concluida. ¿Continuar?",
        )
      ) {
        return;
      }

      ejecutar("stErrConcluir", () =>
        concluirSolicitud(demandaId, { numeroExpediente: $("stNumExp").value }),
      );
    };
  }
}

// ------------------------------------------------------------
// CATÁLOGO DE SINDICATOS
// ------------------------------------------------------------

const FILTROS_CAT = [
  { clave: "activos", etiqueta: "Activos" },
  { clave: "bajas", etiqueta: "Dados de baja" },
  { clave: "todos", etiqueta: "Todos" },
];

function renderCatalogo(host, ctx) {
  const todos = listarSindicatos();

  const visibles = listarSindicatos({ estatus: filtroCatalogo });

  const cuenta = (clave) => listarSindicatos({ estatus: clave }).length;

  const esBajas = filtroCatalogo === "bajas";

  host.innerHTML = `
    <div class="asist-filtros">
      ${FILTROS_CAT.map(
        (
          f,
        ) => `<button type="button" class="asist-filtro ${f.clave === filtroCatalogo ? "active" : ""}"
          data-filtro="${e(f.clave)}"><span>${e(f.etiqueta)}</span><strong>${cuenta(f.clave)}</strong></button>`,
      ).join("")}
      <button type="button" class="mesas-primary-btn asist-filtros-accion" id="asistNuevoSindicato">
        <i class="fa-solid fa-plus"></i> Agregar sindicato
      </button>
    </div>

    ${
      visibles.length
        ? `<div class="asist-tabla-wrap"><table class="asist-table">
            <thead><tr>
              <th>Sindicato</th><th>No. expediente</th><th>Origen</th><th>Alta</th>
              ${esBajas || filtroCatalogo === "todos" ? "<th>Baja</th><th>Motivo</th>" : ""}
              <th>Estatus</th><th>Acciones</th>
            </tr></thead>
            <tbody>
              ${visibles
                .map((s) => {
                  const activo = s.activo !== false;

                  return `
                <tr>
                  <td><strong>${e(s.nombre)}</strong></td>
                  <td>${e(s.numeroExpediente || "—")}</td>
                  <td>${e({ manual: "Alta manual", historico: "Registro anterior", solicitud: "Solicitud" }[s.origen] || s.origen || "—")}</td>
                  <td>${e(soloFecha(s.altaEn))}</td>
                  ${
                    esBajas || filtroCatalogo === "todos"
                      ? `<td>${activo ? "—" : e(soloFecha(s.bajaEn))}</td><td>${activo ? "—" : e(s.bajaMotivo || "—")}</td>`
                      : ""
                  }
                  <td><span class="asist-badge ${activo ? "activo" : "baja"}">${activo ? "Activo" : "Baja"}</span></td>
                  <td><div class="asist-actions">
                    <button type="button" class="mesas-secondary-btn" data-cat="exp" data-id="${e(s.id)}">Expediente</button>
                    <button type="button" class="mesas-secondary-btn ${activo ? "asist-btn-devolver" : ""}"
                      data-cat="${activo ? "baja" : "reactivar"}" data-id="${e(s.id)}">
                      ${activo ? "Dar de baja" : "Reactivar"}</button>
                  </div></td>
                </tr>`;
                })
                .join("")}
            </tbody></table></div>`
        : `<div class="asist-empty">
             <i class="fa-solid fa-building-columns"></i>
             <strong>${todos.length ? "No hay sindicatos en esta vista" : "El catálogo está vacío"}</strong>
             <p>Agrega sindicatos manualmente, o regístralos al concluir una solicitud de nuevo sindicato.</p>
           </div>`
    }`;

  document.getElementById("asistNuevoSindicato").onclick = () =>
    abrirAltaSindicato(ctx);

  host.onclick = (evento) => {
    const bFiltro = evento.target.closest("[data-filtro]");

    if (bFiltro) {
      filtroCatalogo = bFiltro.dataset.filtro;

      renderCatalogo(host, ctx);

      return;
    }

    const boton = evento.target.closest("[data-cat]");

    if (!boton) return;

    const sindicato = obtenerSindicato(boton.dataset.id);

    if (!sindicato) return;

    if (boton.dataset.cat === "exp") {
      abrirExpedientePorNombre(sindicato.nombre, { alCerrar: ctx.refrescar });
    } else {
      abrirCambioEstatus(sindicato, boton.dataset.cat === "baja", ctx);
    }
  };
}

function abrirAltaSindicato(ctx) {
  showModal(`
    <div class="mesas-modal-shell">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid fa-plus"></i></div>
        <div class="mesas-modal-header-text">
          <h2>Agregar sindicato</h2>
          <p>Alta manual en el catálogo y su expediente registral.</p>
        </div>
      </header>

      <div class="mesas-modal-body">
        <div class="mesas-fase6-form">
          <label class="mesas-fase6-field"><span>Nombre del sindicato</span>
            <input id="catNombre" type="text" maxlength="200"></label>
          <label class="mesas-fase6-field"><span>No. de expediente (opcional)</span>
            <input id="catNumExp" type="text" maxlength="60"></label>
          <label class="mesas-fase6-field"><span>Origen</span>
            <select id="catOrigen">
              <option value="manual">Alta nueva</option>
              <option value="historico">Sindicato ya registrado anteriormente (aún sin digitalizar)</option>
            </select></label>
          <label class="mesas-fase6-field"><span>Observaciones</span>
            <textarea id="catObs" rows="2" maxlength="500"></textarea></label>
          <p class="mesas-fase6-error" id="catError" hidden></p>
        </div>
      </div>

      <footer class="mesas-modal-footer">
        <button type="button" class="mesas-modal-cancel" id="catCancelar">Cancelar</button>
        <button type="button" class="mesas-modal-confirm" id="catGuardar">Agregar</button>
      </footer>
    </div>`);

  const $ = (id) => document.getElementById(id);

  $("catCancelar").onclick = closeForm;

  $("catGuardar").onclick = () => {
    try {
      crearSindicato({
        nombre: $("catNombre").value,
        numeroExpediente: $("catNumExp").value,
        origen: $("catOrigen").value,
        observaciones: $("catObs").value,
      });

      closeForm();

      ctx.refrescar();
    } catch (error) {
      $("catError").textContent = error.message;

      $("catError").hidden = false;
    }
  };
}

function abrirCambioEstatus(sindicato, esBaja, ctx) {
  showModal(`
    <div class="mesas-modal-shell">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid ${esBaja ? "fa-ban" : "fa-rotate-left"}"></i></div>
        <div class="mesas-modal-header-text">
          <h2>${esBaja ? "Dar de baja sindicato" : "Reactivar sindicato"}</h2>
          <p>${e(sindicato.nombre)}</p>
        </div>
      </header>

      <div class="mesas-modal-body">
        <p>${
          esBaja
            ? "La baja es lógica: el sindicato y su expediente se conservan y queda registrado el motivo."
            : "El sindicato volverá a estar activo en el catálogo."
        }</p>
        <div class="mesas-fase6-form">
          <label class="mesas-fase6-field"><span>Motivo</span>
            <textarea id="catMotivo" rows="3" maxlength="500"></textarea></label>
          <p class="mesas-fase6-error" id="catError" hidden></p>
        </div>
      </div>

      <footer class="mesas-modal-footer">
        <button type="button" class="mesas-modal-cancel" id="catCancelar">Cancelar</button>
        <button type="button" class="mesas-modal-confirm" id="catConfirmar">${esBaja ? "Dar de baja" : "Reactivar"}</button>
      </footer>
    </div>`);

  const $ = (id) => document.getElementById(id);

  $("catCancelar").onclick = closeForm;

  $("catConfirmar").onclick = () => {
    try {
      const motivo = $("catMotivo").value;

      if (esBaja) darDeBajaSindicato(sindicato.id, motivo);
      else reactivarSindicato(sindicato.id, motivo);

      closeForm();

      ctx.refrescar();
    } catch (error) {
      $("catError").textContent = error.message;

      $("catError").hidden = false;
    }
  };
}

export const panelSindicatos = {
  render,
  contar: contarAbiertas,
};
