// ============================================================
// SUB-VISTA "RESOLUCIONES E INTERLOCUTORIAS" DE LA ASISTENTE
// assets/js/modules/asistente/interlocutorias.js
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
  observarInterlocutoria,
  enviarInterlocutoriaAMagistrada,
} from "../proyectos/interlocutoriasStore.js";

import { PROYECTISTAS, etiquetaCatalogo } from "../proyectos/catalogos.js";

import { soloFecha, fechaHora } from "./formato.js";

const e = escapeHTML;

const TIPOS_EVENTO = {
  alta: "Registrada",
  edicion: "Editada",
  envio: "Enviada a la Asistente",
  reenvio: "Reenviada a la Asistente",
  observacion: "Observada por la Asistente",
  aprobacion: "Enviada a la Magistrada",
};

const FILTROS_ETAPA = [
  {
    clave: "por-revisar",
    etiqueta: "Por revisar",
    coincide: (i) => i.etapa === "asistente",
  },
  {
    clave: "devueltas",
    etiqueta: "Devueltas a Proyectos",
    coincide: (i) => i.etapa === "correccion",
  },
  {
    clave: "magistrada",
    etiqueta: "Con la Magistrada",
    coincide: (i) => i.etapa === "magistrada",
  },
  { clave: "todas", etiqueta: "Todas", coincide: () => true },
];

let filtroEtapa = "por-revisar";

let filtroTipo = "todas";

export function contarInterlocutoriasPorRevisar() {
  return listarInterlocutorias().filter((i) => i.etapa === "asistente").length;
}

export function renderInterlocutoriasAsistente(host, ctx) {
  const todas = listarInterlocutorias();

  const etapa =
    FILTROS_ETAPA.find((f) => f.clave === filtroEtapa) || FILTROS_ETAPA[0];

  const visibles = todas
    .filter(etapa.coincide)
    .filter((i) => filtroTipo === "todas" || i.tipo === filtroTipo);

  host.innerHTML = `
    <div class="asist-filtros">
      ${FILTROS_ETAPA.map(
        (
          f,
        ) => `<button type="button" class="asist-filtro ${f.clave === filtroEtapa ? "active" : ""}"
          data-etapa="${e(f.clave)}"><span>${e(f.etiqueta)}</span><strong>${todas.filter(f.coincide).length}</strong></button>`,
      ).join("")}
    </div>

    <div class="asist-filtros">
      <button type="button" class="asist-subtab ${filtroTipo === "todas" ? "active" : ""}" data-tipo="todas">Todos los tipos</button>
      ${TIPOS_INTERLOCUTORIA.map(
        (
          t,
        ) => `<button type="button" class="asist-subtab ${filtroTipo === t.clave ? "active" : ""}"
          data-tipo="${e(t.clave)}"><i class="fa-solid ${e(t.icono)}"></i> ${e(t.plural)}</button>`,
      ).join("")}
    </div>

    ${
      visibles.length
        ? `<div class="asist-tabla-wrap"><table class="asist-table">
            <thead><tr>
              <th>Tipo</th><th>Expediente</th><th>Actor / Demandado</th>
              <th>Proyectista</th><th>Enviado</th><th>Etapa</th><th>Acciones</th>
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
                  <td>${e(i.enviadoAsistenteEn ? fechaHora(i.enviadoAsistenteEn) : "—")}</td>
                  <td><span class="asist-badge ${e(CLASE_ETAPA[i.etapa] || "")}">${e(etiquetaEtapa(i.etapa))}</span></td>
                  <td><button type="button" class="${i.etapa === "asistente" ? "mesas-primary-btn" : "mesas-secondary-btn"}"
                    data-inter="${e(i.id)}">${i.etapa === "asistente" ? "Revisar" : "Ver"}</button></td>
                </tr>`,
                )
                .join("")}
            </tbody></table></div>`
        : `<div class="asist-empty">
             <i class="fa-solid fa-gavel"></i>
             <strong>No hay registros en esta vista</strong>
             <p>Las resoluciones, interlocutorias e incidencias que Proyectos envíe a revisión aparecerán aquí.</p>
           </div>`
    }`;

  host.onclick = (evento) => {
    const bEtapa = evento.target.closest("[data-etapa]");

    const bTipo = evento.target.closest("[data-tipo]");

    if (bEtapa) {
      filtroEtapa = bEtapa.dataset.etapa;

      renderInterlocutoriasAsistente(host, ctx);

      return;
    }

    if (bTipo) {
      filtroTipo = bTipo.dataset.tipo;

      renderInterlocutoriasAsistente(host, ctx);

      return;
    }

    const boton = evento.target.closest("[data-inter]");

    if (boton) abrirRevision(boton.dataset.inter, ctx);
  };
}

function abrirRevision(id, ctx) {
  const registro = obtenerInterlocutoria(id);

  if (!registro) return;

  const revisable = registro.etapa === "asistente";

  const tipo = datosTipo(registro.tipo);

  const historial = [...(registro.historial || [])].reverse();

  const dato = (titulo, valor) => `
    <div class="mesas-modal-info-item"><span>${e(titulo)}</span><strong>${e(valor || "—")}</strong></div>`;

  showModal(`
    <div class="mesas-modal-shell">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid ${e(tipo?.icono || "fa-gavel")}"></i></div>
        <div class="mesas-modal-header-text">
          <h2>${revisable ? "Revisar" : "Ver"} · ${e(etiquetaTipo(registro.tipo))}</h2>
          <p>Expediente ${e(registro.expediente)} · ${e(registro.actor)} contra ${e(registro.demandado)}</p>
        </div>
      </header>

      <div class="mesas-modal-body">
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

        ${
          revisable
            ? `<label class="mesas-fase6-field">
                 <span>Observación <small>(obligatoria para devolver a Proyectos)</small></span>
                 <textarea id="asistInterObs" rows="4" maxlength="1500"
                   placeholder="Indica qué debe corregirse..."></textarea>
               </label>
               <p class="mesas-fase6-error" id="asistInterError" hidden></p>`
            : ""
        }
      </div>

      <footer class="mesas-modal-footer">
        <button type="button" class="mesas-modal-cancel" id="asistInterCerrar">Cerrar</button>
        ${
          revisable
            ? `<button type="button" class="mesas-secondary-btn asist-btn-devolver" id="asistInterObservar">
                 <i class="fa-solid fa-rotate-left"></i> Observar y devolver a Proyectos
               </button>
               <button type="button" class="mesas-modal-confirm" id="asistInterEnviar">
                 <i class="fa-solid fa-paper-plane"></i> Enviar a la Magistrada
               </button>`
            : ""
        }
      </footer>
    </div>`);

  const $ = (idElemento) => document.getElementById(idElemento);

  $("asistInterCerrar").onclick = closeForm;

  if (!revisable) return;

  const terminar = () => {
    closeForm();

    ctx.refrescar();
  };

  const mostrarError = (mensaje) => {
    $("asistInterError").textContent = mensaje;

    $("asistInterError").hidden = false;
  };

  $("asistInterObservar").onclick = () => {
    try {
      observarInterlocutoria(id, $("asistInterObs").value);

      terminar();
    } catch (error) {
      mostrarError(error.message);
    }
  };

  $("asistInterEnviar").onclick = () => {
    if (
      !window.confirm(
        "¿Enviar a la Magistrada sin observaciones? Ya no podrás devolverlo desde aquí.",
      )
    ) {
      return;
    }

    try {
      enviarInterlocutoriaAMagistrada(id);

      terminar();
    } catch (error) {
      mostrarError(error.message);
    }
  };
}
