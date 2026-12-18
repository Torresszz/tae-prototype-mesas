// ============================================================
// INTERLOCUTORIAS (vista del usuario de Proyectos)
// assets/js/modules/proyectos/interlocutorias.js
// ============================================================

import { escapeHTML } from "../../utils.js";

import { showModal, closeForm } from "../../forms/formHelper.js";

import {
  TIPOS_INTERLOCUTORIA,
  CLASE_ETAPA,
  datosTipo,
  etiquetaTipo,
  etiquetaEtapa,
  listarInterlocutorias,
  obtenerInterlocutoria,
  crearInterlocutoria,
  editarInterlocutoria,
  enviarInterlocutoriaAAsistente,
} from "./interlocutoriasStore.js";

import { PROYECTISTAS, etiquetaCatalogo } from "./catalogos.js";

import { buscarProyecto, buscarExpedienteLaboral } from "./store.js";

import { soloFecha, fechaHora } from "../asistente/formato.js";

const e = escapeHTML;

const TIPOS_EVENTO = {
  alta: "Registrada",
  edicion: "Editada",
  envio: "Enviada a la Asistente",
  reenvio: "Reenviada a la Asistente",
  observacion: "Observada por la Asistente",
  aprobacion: "Enviada a la Magistrada",
};

let filtroTipo = "todas";

// ------------------------------------------------------------
// LISTA
// ------------------------------------------------------------

export function renderInterlocutorias() {
  const host = document.getElementById("proyectosInterlocutorias");

  if (!host) return;

  const todas = listarInterlocutorias();

  const visibles =
    filtroTipo === "todas" ? todas : todas.filter((i) => i.tipo === filtroTipo);

  host.innerHTML = `
    <div class="asist-filtros">
      <button type="button" class="asist-filtro ${filtroTipo === "todas" ? "active" : ""}" data-tipo="todas">
        <span>Todas</span><strong>${todas.length}</strong></button>
      ${TIPOS_INTERLOCUTORIA.map(
        (
          t,
        ) => `<button type="button" class="asist-filtro ${filtroTipo === t.clave ? "active" : ""}"
          data-tipo="${e(t.clave)}"><span>${e(t.plural)}</span>
          <strong>${todas.filter((i) => i.tipo === t.clave).length}</strong></button>`,
      ).join("")}
      <button type="button" class="mesas-primary-btn asist-filtros-accion" id="interNueva">
        <i class="fa-solid fa-plus"></i> Registrar
      </button>
    </div>

    ${
      visibles.length
        ? `<div class="asist-tabla-wrap"><table class="asist-table">
            <thead><tr>
              <th>Tipo</th><th>Expediente</th><th>Actor / Demandado</th>
              <th>Proyectista</th><th>Turno</th><th>Etapa</th><th>Acciones</th>
            </tr></thead>
            <tbody>
              ${visibles
                .map(
                  (i) => `
                <tr>
                  <td>${e(etiquetaTipo(i.tipo))}</td>
                  <td><strong>${e(i.expediente)}</strong></td>
                  <td>${e(i.actor)}<br><small>${e(i.demandado)}</small></td>
                  <td>${e(etiquetaCatalogo(PROYECTISTAS, i.proyectista))}</td>
                  <td>${e(soloFecha(i.fechaTurno))}</td>
                  <td><span class="asist-badge ${e(CLASE_ETAPA[i.etapa] || "")}">${e(etiquetaEtapa(i.etapa))}</span></td>
                  <td><button type="button" class="mesas-secondary-btn" data-inter="${e(i.id)}">Gestionar</button></td>
                </tr>`,
                )
                .join("")}
            </tbody></table></div>`
        : `<div class="asist-empty">
             <i class="fa-solid fa-gavel"></i>
             <strong>No hay registros en esta vista</strong>
             <p>Registra resoluciones, interlocutorias o incidencias de aniquilación de laudo para enviarlas a revisión.</p>
           </div>`
    }`;

  host.onclick = (evento) => {
    const bTipo = evento.target.closest("[data-tipo]");

    if (bTipo) {
      filtroTipo = bTipo.dataset.tipo;

      renderInterlocutorias();

      return;
    }

    if (evento.target.closest("#interNueva")) {
      abrirFormulario();

      return;
    }

    const boton = evento.target.closest("[data-inter]");

    if (boton) abrirDetalle(boton.dataset.inter);
  };
}

// ------------------------------------------------------------
// FORMULARIO (alta / edición)
// ------------------------------------------------------------

function abrirFormulario(registro = null) {
  const editando = !!registro;

  const tipoInicial =
    registro?.tipo || (filtroTipo !== "todas" ? filtroTipo : "resolucion");

  showModal(`
    <div class="mesas-modal-shell">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid fa-gavel"></i></div>
        <div class="mesas-modal-header-text">
          <h2>${editando ? "Editar registro" : "Registrar resolución o interlocutoria"}</h2>
          <p>${editando ? e(registro.expediente) : "Se enviará después a revisión de la Asistente."}</p>
        </div>
      </header>

      <div class="mesas-modal-body">
        <div class="mesas-fase6-form">
          <label class="mesas-fase6-field"><span>Tipo</span>
            <select id="interTipo" ${editando ? "disabled" : ""}>
              ${TIPOS_INTERLOCUTORIA.map(
                (t) =>
                  `<option value="${e(t.clave)}" ${t.clave === tipoInicial ? "selected" : ""}>${e(t.etiqueta)}</option>`,
              ).join("")}
            </select></label>
          <label class="mesas-fase6-field"><span>Número de expediente *</span>
            <input id="interExpediente" type="text" maxlength="40" placeholder="Ej. 135/2026"
              value="${e(registro?.expediente || "")}"></label>
          <label class="mesas-fase6-field"><span>Fecha de turno *</span>
            <input id="interFechaTurno" type="date" value="${e(registro?.fechaTurno || "")}"></label>
          <label class="mesas-fase6-field"><span>Actor *</span>
            <input id="interActor" type="text" maxlength="200" value="${e(registro?.actor || "")}"></label>
          <label class="mesas-fase6-field"><span>Demandado *</span>
            <input id="interDemandado" type="text" maxlength="200" value="${e(registro?.demandado || "")}"></label>
          <label class="mesas-fase6-field"><span>Proyectista *</span>
            <select id="interProyectista">
              <option value="">Selecciona…</option>
              ${PROYECTISTAS.map(
                (p) =>
                  `<option value="${e(p.clave)}" ${p.clave === registro?.proyectista ? "selected" : ""}>${e(p.etiqueta)}</option>`,
              ).join("")}
            </select></label>
          <label class="mesas-fase6-field" id="interCampoLaudo" hidden>
            <span>Fecha del laudo (opcional)</span>
            <input id="interFechaLaudo" type="date" value="${e(registro?.fechaLaudo || "")}"></label>
          <label class="mesas-fase6-field"><span id="interAsuntoEtiqueta">Asunto *</span>
            <textarea id="interAsunto" rows="3" maxlength="800">${e(registro?.asunto || "")}</textarea></label>
          <p class="mesas-fase6-error" id="interError" hidden></p>
        </div>
      </div>

      <footer class="mesas-modal-footer">
        <button type="button" class="mesas-modal-cancel" id="interCancelar">Cancelar</button>
        <button type="button" class="mesas-modal-confirm" id="interGuardar">${editando ? "Guardar cambios" : "Registrar"}</button>
      </footer>
    </div>`);

  const $ = (id) => document.getElementById(id);

  const ajustarTipo = () => {
    const tipo = $("interTipo").value;

    $("interAsuntoEtiqueta").textContent =
      `${datosTipo(tipo).etiquetaAsunto} *`;

    $("interCampoLaudo").hidden = tipo !== "aniquilacion";
  };

  $("interTipo").onchange = ajustarTipo;

  ajustarTipo();

  // Autollenado de actor y demandado si el expediente ya existe.
  $("interExpediente").onchange = () => {
    const valor = $("interExpediente").value.trim();

    if (!valor) return;

    const origen = buscarProyecto(valor) || buscarExpedienteLaboral(valor);

    if (!origen) return;

    if (!$("interActor").value && origen.actor)
      $("interActor").value = origen.actor;

    if (!$("interDemandado").value && origen.demandado) {
      $("interDemandado").value = origen.demandado;
    }
  };

  $("interCancelar").onclick = closeForm;

  $("interGuardar").onclick = () => {
    const datos = {
      tipo: $("interTipo").value,
      expediente: $("interExpediente").value,
      fechaTurno: $("interFechaTurno").value,
      actor: $("interActor").value,
      demandado: $("interDemandado").value,
      proyectista: $("interProyectista").value,
      fechaLaudo: $("interFechaLaudo").value,
      asunto: $("interAsunto").value,
    };

    try {
      if (editando) editarInterlocutoria(registro.id, datos);
      else crearInterlocutoria(datos);

      closeForm();

      renderInterlocutorias();
    } catch (error) {
      $("interError").textContent = error.message;

      $("interError").hidden = false;
    }
  };
}

// ------------------------------------------------------------
// DETALLE
// ------------------------------------------------------------

function abrirDetalle(id) {
  const registro = obtenerInterlocutoria(id);

  if (!registro) return;

  const tipo = datosTipo(registro.tipo);

  const editable = ["elaboracion", "correccion"].includes(registro.etapa);

  const devuelto = registro.etapa === "correccion";

  const historial = [...(registro.historial || [])].reverse();

  const dato = (titulo, valor) => `
    <div class="mesas-modal-info-item"><span>${e(titulo)}</span><strong>${e(valor || "—")}</strong></div>`;

  showModal(`
    <div class="mesas-modal-shell">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid ${e(tipo?.icono || "fa-gavel")}"></i></div>
        <div class="mesas-modal-header-text">
          <h2>${e(etiquetaTipo(registro.tipo))}</h2>
          <p>Expediente ${e(registro.expediente)} · ${e(registro.actor)} contra ${e(registro.demandado)}</p>
        </div>
      </header>

      <div class="mesas-modal-body">
        ${
          devuelto && registro.observaciones
            ? `<div class="proyecto-aviso-observacion">
                 <strong><i class="fa-solid fa-triangle-exclamation"></i> Observación de la Asistente</strong>
                 <p>${e(registro.observaciones)}</p>
                 <small>${e(fechaHora(registro.fechaRevision))}</small>
               </div>`
            : ""
        }

        <div class="mesas-modal-info">
          ${dato("Tipo", etiquetaTipo(registro.tipo))}
          ${dato("Expediente", registro.expediente)}
          ${dato("Actor", registro.actor)}
          ${dato("Demandado", registro.demandado)}
          ${dato("Proyectista", etiquetaCatalogo(PROYECTISTAS, registro.proyectista))}
          ${dato("Fecha de turno", soloFecha(registro.fechaTurno))}
          ${registro.tipo === "aniquilacion" ? dato("Fecha del laudo", registro.fechaLaudo ? soloFecha(registro.fechaLaudo) : "") : ""}
          ${dato("Etapa", etiquetaEtapa(registro.etapa))}
        </div>

        <h4 class="asist-subtitulo">${e(tipo?.etiquetaAsunto || "Asunto")}</h4>
        <p style="white-space:pre-wrap">${e(registro.asunto)}</p>

        <h4 class="asist-subtitulo">Historial</h4>
        <ul class="asist-bitacora">${historial
          .map(
            (h) => `
          <li>
            <strong>${e(TIPOS_EVENTO[h.tipo] || h.tipo)}</strong>
            ${h.texto ? `<span>${e(h.texto)}</span>` : ""}
            <small>${e(fechaHora(h.fecha))} · ${e(h.por || "")}</small>
          </li>`,
          )
          .join("")}</ul>

        <p class="mesas-fase6-error" id="interDetError" hidden></p>
      </div>

      <footer class="mesas-modal-footer">
        <button type="button" class="mesas-modal-cancel" id="interCerrar">Cerrar</button>
        ${editable ? `<button type="button" class="mesas-secondary-btn" id="interEditar">Editar</button>` : ""}
        ${
          editable
            ? `<button type="button" class="mesas-modal-confirm" id="interEnviar">
                 <i class="fa-solid fa-paper-plane"></i> ${devuelto ? "Reenviar a la Asistente" : "Enviar a revisión de la Asistente"}
               </button>`
            : ""
        }
      </footer>
    </div>`);

  const $ = (idElemento) => document.getElementById(idElemento);

  $("interCerrar").onclick = closeForm;

  if (!editable) return;

  $("interEditar").onclick = () => abrirFormulario(registro);

  $("interEnviar").onclick = () => {
    if (
      !window.confirm(
        devuelto
          ? "¿Reenviar a la Asistente con las correcciones?"
          : "¿Enviar a revisión de la Asistente?",
      )
    ) {
      return;
    }

    try {
      enviarInterlocutoriaAAsistente(registro.id);

      closeForm();

      renderInterlocutorias();
    } catch (error) {
      $("interDetError").textContent = error.message;

      $("interDetError").hidden = false;
    }
  };
}
