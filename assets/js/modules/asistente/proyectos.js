// ============================================================
// PANEL "PROYECTOS" DE LA ASISTENTE
// assets/js/modules/asistente/proyectos.js
//
// Sub-vistas:
//   · Proyectos de laudo   (este paso)
//   · Resoluciones e interlocutorias (Paso 6)
// ============================================================

import { escapeHTML } from "../../utils.js";

import { showModal, closeForm } from "../../forms/formHelper.js";

import {
  renderInterlocutoriasAsistente,
  contarInterlocutoriasPorRevisar,
} from "./interlocutorias.js";

import {
  listarProyectos,
  obtenerProyecto,
  observarProyecto,
  enviarProyectoAMagistrada,
} from "../proyectos/store.js";

import {
  PROYECTISTAS,
  ORIGENES_PROYECTO,
  UBICACIONES_PROYECTO,
  ESTADOS_REVISION,
  etiquetaCatalogo,
} from "../proyectos/catalogos.js";

import { soloFecha, fechaHora } from "./formato.js";

const e = escapeHTML;

const TIPOS_EVENTO = {
  envio: "Enviado a la Asistente",
  reenvio: "Reenviado a la Asistente",
  observacion: "Observado por la Asistente",
  aprobacion: "Enviado a la Magistrada",
};

const CLASE_UBICACION = {
  asistente: "en-asistente",
  correccion: "observado",
  magistrada: "por-recibir",
};

const FILTROS = [
  {
    clave: "por-revisar",
    etiqueta: "Por revisar",
    coincide: (p) => p.ubicacion === "asistente",
  },
  {
    clave: "devueltos",
    etiqueta: "Devueltos a Proyectos",
    coincide: (p) => p.ubicacion === "correccion",
  },
  {
    clave: "magistrada",
    etiqueta: "Con la Magistrada",
    coincide: (p) => p.ubicacion === "magistrada",
  },
  { clave: "todos", etiqueta: "Todos", coincide: () => true },
];

let filtroActivo = "por-revisar";

let subvista = "laudos";

// Las sub-vistas se completan en el Paso 6.
const SUBVISTAS = [
  {
    clave: "laudos",
    etiqueta: "Proyectos de laudo",
    icono: "fa-scale-balanced",
  },
  {
    clave: "interlocutorias",
    etiqueta: "Resoluciones e interlocutorias",
    icono: "fa-gavel",
  },
];

const renderSubvistas = {
  laudos: renderLaudos,
  interlocutorias: renderInterlocutoriasAsistente,
};

// ------------------------------------------------------------
// PANEL
// ------------------------------------------------------------

function render(host, ctx) {
  host.innerHTML = `
    <div class="asist-subtabs">
      ${SUBVISTAS.map(
        (
          s,
        ) => `<button type="button" class="asist-subtab ${s.clave === subvista ? "active" : ""}"
          data-subvista="${e(s.clave)}"><i class="fa-solid ${e(s.icono)}"></i> ${e(s.etiqueta)}</button>`,
      ).join("")}
    </div>
    <div id="asistProyectosCuerpo"></div>`;

  host.querySelectorAll("[data-subvista]").forEach((boton) => {
    boton.onclick = () => {
      subvista = boton.dataset.subvista;

      render(host, ctx);
    };
  });

  renderSubvistas[subvista](host.querySelector("#asistProyectosCuerpo"), ctx);
}

// ------------------------------------------------------------
// PROYECTOS DE LAUDO
// ------------------------------------------------------------

function renderLaudos(host, ctx) {
  const todos = listarProyectos();

  const filtro = FILTROS.find((f) => f.clave === filtroActivo) || FILTROS[0];

  const visibles = todos.filter(filtro.coincide);

  host.innerHTML = `
    <div class="asist-filtros">
      ${FILTROS.map((f) => {
        const total = todos.filter(f.coincide).length;

        return `<button type="button" class="asist-filtro ${f.clave === filtroActivo ? "active" : ""}"
          data-filtro="${e(f.clave)}"><span>${e(f.etiqueta)}</span><strong>${total}</strong></button>`;
      }).join("")}
    </div>

    ${
      visibles.length
        ? `<div class="asist-tabla-wrap"><table class="asist-table">
            <thead><tr>
              <th>Expediente</th><th>Actor / Demandado</th><th>Proyectista</th>
              <th>Origen</th><th>Enviado</th><th>Ubicación</th><th>Acciones</th>
            </tr></thead>
            <tbody>
              ${visibles
                .map(
                  (p) => `
                <tr>
                  <td><strong>${e(p.expediente)}</strong></td>
                  <td>${e(p.actor)}<br><small>${e(p.demandado)}</small></td>
                  <td>${e(etiquetaCatalogo(PROYECTISTAS, p.proyectista))}</td>
                  <td>${e(etiquetaCatalogo(ORIGENES_PROYECTO, p.origen))}</td>
                  <td>${e(p.revision?.enviadoAsistenteEn ? fechaHora(p.revision.enviadoAsistenteEn) : "—")}</td>
                  <td><span class="asist-badge ${e(CLASE_UBICACION[p.ubicacion] || "")}">${e(etiquetaCatalogo(UBICACIONES_PROYECTO, p.ubicacion))}</span></td>
                  <td><button type="button" class="${p.ubicacion === "asistente" ? "mesas-primary-btn" : "mesas-secondary-btn"}"
                    data-proy="${e(p.id)}">${p.ubicacion === "asistente" ? "Revisar" : "Ver"}</button></td>
                </tr>`,
                )
                .join("")}
            </tbody></table></div>`
        : `<div class="asist-empty">
             <i class="fa-solid fa-scale-balanced"></i>
             <strong>No hay proyectos en esta vista</strong>
             <p>Los proyectos que Proyectos envíe a revisión aparecerán aquí.</p>
           </div>`
    }`;

  host.onclick = (evento) => {
    const bFiltro = evento.target.closest("[data-filtro]");

    if (bFiltro) {
      filtroActivo = bFiltro.dataset.filtro;

      renderLaudos(host, ctx);

      return;
    }

    const boton = evento.target.closest("[data-proy]");

    if (boton) abrirRevision(boton.dataset.proy, ctx);
  };
}

function abrirRevision(id, ctx) {
  const proyecto = obtenerProyecto(id);

  if (!proyecto) return;

  const revisable =
    proyecto.ubicacion === "asistente" &&
    proyecto.revision?.estado === "en-asistente";

  const calendario = proyecto.calendario || {};

  const historial = [...(proyecto.revision?.historial || [])].reverse();

  const bitacora = [...(proyecto.bitacora || [])].reverse().slice(0, 8);

  const dato = (titulo, valor) => `
    <div class="mesas-modal-info-item"><span>${e(titulo)}</span><strong>${e(valor || "—")}</strong></div>`;

  showModal(`
    <div class="mesas-modal-shell">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid fa-scale-balanced"></i></div>
        <div class="mesas-modal-header-text">
          <h2>${revisable ? "Revisar proyecto" : "Proyecto"}</h2>
          <p>Expediente ${e(proyecto.expediente)} · ${e(proyecto.actor)} contra ${e(proyecto.demandado)}</p>
        </div>
      </header>

      <div class="mesas-modal-body">
        <div class="mesas-modal-info">
          ${dato("Expediente", proyecto.expediente)}
          ${dato("Actor", proyecto.actor)}
          ${dato("Demandado", proyecto.demandado)}
          ${dato("Proyectista", etiquetaCatalogo(PROYECTISTAS, proyecto.proyectista))}
          ${dato("Fecha de turno", soloFecha(proyecto.fechaTurno))}
          ${dato("Origen", etiquetaCatalogo(ORIGENES_PROYECTO, proyecto.origen))}
          ${
            proyecto.origen === "agenda"
              ? dato("Fecha agendada", soloFecha(calendario.fechaAgendada))
              : `${dato("Admisión", soloFecha(calendario.fechaAdmision))}
                 ${dato("Ejecutoria", soloFecha(calendario.fechaEjecutoria))}
                 ${dato("Cumplimiento", calendario.fechaCumplimiento ? soloFecha(calendario.fechaCumplimiento) : "Pendiente de recibir")}`
          }
          ${dato("Ubicación", etiquetaCatalogo(UBICACIONES_PROYECTO, proyecto.ubicacion))}
          ${dato("Estado de revisión", etiquetaCatalogo(ESTADOS_REVISION, proyecto.revision?.estado || "pendiente"))}
        </div>

        <h4 class="asist-subtitulo">Historial de revisión</h4>
        ${
          historial.length
            ? `<ul class="asist-bitacora">${historial
                .map(
                  (h) => `
              <li>
                <strong>${e(TIPOS_EVENTO[h.tipo] || h.tipo)}</strong>
                ${h.texto ? `<span>${e(h.texto)}</span>` : ""}
                <small>${e(fechaHora(h.fecha))} · ${e(h.por || "")}</small>
              </li>`,
                )
                .join("")}</ul>`
            : `<p class="asist-vacio">Sin movimientos de revisión.</p>`
        }

        ${
          revisable
            ? `<label class="mesas-fase6-field">
                 <span>Observación <small>(obligatoria para devolver a Proyectos)</small></span>
                 <textarea id="asistProyObs" rows="4" maxlength="1500"
                   placeholder="Indica qué debe corregirse en el proyecto..."></textarea>
               </label>
               <p class="mesas-fase6-error" id="asistProyError" hidden></p>`
            : ""
        }

        <h4 class="asist-subtitulo">Últimos movimientos del expediente</h4>
        ${
          bitacora.length
            ? `<ul class="asist-bitacora">${bitacora
                .map(
                  (m) => `
              <li>
                <strong>${e(m.accion)}</strong>
                ${m.detalle ? `<span>${e(m.detalle)}</span>` : ""}
                <small>${e(fechaHora(m.fecha))} · ${e(m.usuario || "")}</small>
              </li>`,
                )
                .join("")}</ul>`
            : `<p class="asist-vacio">Sin movimientos.</p>`
        }
      </div>

      <footer class="mesas-modal-footer">
        <button type="button" class="mesas-modal-cancel" id="asistProyCerrar">Cerrar</button>
        ${
          revisable
            ? `<button type="button" class="mesas-secondary-btn asist-btn-devolver" id="asistProyObservar">
                 <i class="fa-solid fa-rotate-left"></i> Observar y devolver a Proyectos
               </button>
               <button type="button" class="mesas-modal-confirm" id="asistProyEnviar">
                 <i class="fa-solid fa-paper-plane"></i> Enviar a la Magistrada
               </button>`
            : ""
        }
      </footer>
    </div>`);

  const $ = (idElemento) => document.getElementById(idElemento);

  $("asistProyCerrar").onclick = closeForm;

  if (!revisable) return;

  const terminar = () => {
    closeForm();

    ctx.refrescar();
  };

  const mostrarError = (mensaje) => {
    $("asistProyError").textContent = mensaje;

    $("asistProyError").hidden = false;
  };

  $("asistProyObservar").onclick = () => {
    try {
      observarProyecto(id, $("asistProyObs").value);

      terminar();
    } catch (error) {
      mostrarError(error.message);
    }
  };

  $("asistProyEnviar").onclick = () => {
    if (
      !window.confirm(
        "¿Enviar a la Magistrada sin observaciones? Ya no podrás devolverlo desde aquí.",
      )
    ) {
      return;
    }

    try {
      enviarProyectoAMagistrada(id);

      terminar();
    } catch (error) {
      mostrarError(error.message);
    }
  };
}

export const panelProyectos = {
  render,
  contar: () =>
    listarProyectos().filter((p) => p.ubicacion === "asistente").length +
    contarInterlocutoriasPorRevisar(),
};
