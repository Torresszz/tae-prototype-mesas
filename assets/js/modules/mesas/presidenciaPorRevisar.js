// ============================================================
// PRESIDENCIA: LO QUE LA ASISTENTE ENVÍA A LA MAGISTRADA
// assets/js/modules/mesas/presidenciaPorRevisar.js
//
// Tres tarjetas en la página de Mesas (#mesasPorRevisar), solo para
// la Magistrada. Cada una cuenta lo que la Asistente ya revisó "sin
// observaciones" y pasó a ella:
//
//   · Registrales por revisar        estado "por-recibir"
//       (presidenciaRegistrales; se trabajan en la sección Registrales)
//   · Proyectos por revisar          ubicacion "magistrada"
//       (proyectos)
//   · Interlocutorias por revisar    etapa "magistrada"
//       (proyectosInterlocutorias: resoluciones, interlocutorias e
//        incidencias de aniquilación de laudo)
//
// Es de CONSULTA: el seguimiento posterior de un proyecto o de una
// interlocutoria lo registra Proyectos, y el de un registral se hace
// en la sección Registrales (botón "Ir a Registrales").
// ============================================================

import { canSign } from "../../auth.js";

import { escapeHTML } from "../../utils.js";

import { showModal, closeForm } from "../../forms/formHelper.js";

import { listarRegistrales } from "../asistente/registralesStore.js";

import { listarProyectos } from "../proyectos/store.js";

import {
  listarInterlocutorias,
  datosTipo,
  etiquetaTipo,
} from "../proyectos/interlocutoriasStore.js";

import {
  PROYECTISTAS,
  ORIGENES_PROYECTO,
  etiquetaCatalogo,
} from "../proyectos/catalogos.js";

const e = escapeHTML;

const SECCION_REGISTRALES = "intersindicales";

const EVENTOS = {
  alta: "Registrado en Proyectos",
  edicion: "Datos actualizados",
  envio: "Enviado a la Asistente",
  reenvio: "Reenviado a la Asistente",
  observacion: "Observado por la Asistente",
  aprobacion: "Enviado a la Magistrada",
};

// ------------------------------------------------------------
// DATOS
// ------------------------------------------------------------
const porFecha = (campo) => (a, b) =>
  String(campo(a) || "").localeCompare(String(campo(b) || ""));

export function registralesPorRevisar() {
  try {
    return listarRegistrales()
      .filter((r) => r.seguimiento.estado === "por-recibir")
      .sort(porFecha((r) => r.seguimiento.revisadoAsistenteEn));
  } catch (error) {
    console.error(error);

    return [];
  }
}

export function proyectosPorRevisar() {
  try {
    return listarProyectos()
      .filter((p) => p.ubicacion === "magistrada")
      .sort(porFecha((p) => p.revision?.fechaEnvio));
  } catch (error) {
    console.error(error);

    return [];
  }
}

export function interlocutoriasPorRevisar() {
  try {
    return listarInterlocutorias()
      .filter((i) => i.etapa === "magistrada")
      .sort(porFecha((i) => i.enviadoMagistradaEn));
  } catch (error) {
    console.error(error);

    return [];
  }
}

// ------------------------------------------------------------
// FORMATO
// ------------------------------------------------------------
function fecha(valor) {
  if (!valor) return "—";

  const [a, m, d] = String(valor).slice(0, 10).split("-");

  return d ? `${d}/${m}/${a}` : String(valor);
}

const dato = (etiqueta, valor) =>
  `<div><span>${e(etiqueta)}</span><strong>${e(valor || "—")}</strong></div>`;

function bitacora(historial) {
  const eventos = Array.isArray(historial) ? historial : [];

  if (!eventos.length) return "";

  return `
    <details class="pr-bitacora">
      <summary>Bitácora de revisión (${eventos.length})</summary>
      <ul>
        ${eventos
          .slice()
          .reverse()
          .map(
            (ev) => `
          <li>
            <strong>${e(EVENTOS[ev.tipo] || ev.tipo || "Movimiento")}</strong>
            <small>${e(fecha(ev.fecha))} · ${e(ev.por || "—")}</small>
            ${ev.texto ? `<p>${e(ev.texto)}</p>` : ""}
          </li>`,
          )
          .join("")}
      </ul>
    </details>`;
}

const vecesObservado = (historial) =>
  (Array.isArray(historial) ? historial : []).filter(
    (ev) => ev.tipo === "observacion",
  ).length;

// ------------------------------------------------------------
// TARJETAS (#mesasPorRevisar)
// ------------------------------------------------------------
function tarjeta({ id, eyebrow, titulo, total, singular, plural, vacio }) {
  return `
    <section class="mesas-recepcion-card">
      <div class="mesas-recepcion-card-header">
        <div>
          <span class="mesas-mini-eyebrow">${e(eyebrow)}</span>
          <h2>${e(titulo)}</h2>
        </div>
        <span class="mesas-recepcion-counter">${total}</span>
      </div>

      <div class="mesas-recepcion-card-body">
        <p>${
          total
            ? `${total} ${total === 1 ? singular : plural}`
            : e(vacio)
        }</p>

        <button type="button" class="mesas-secondary-btn mesas-recepcion-open-btn"
          id="${id}" ${total ? "" : "disabled"}>
          <i class="fa-solid fa-file-circle-check"></i>
          Ver detalle
        </button>
      </div>
    </section>`;
}

export function renderPorRevisar() {
  const host = document.getElementById("mesasPorRevisar");

  if (!host) return;

  // Solo la Magistrada.
  if (!canSign()) {
    host.innerHTML = "";

    return;
  }

  const registrales = registralesPorRevisar();

  const proyectos = proyectosPorRevisar();

  const interlocutorias = interlocutoriasPorRevisar();

  host.innerHTML = [
    tarjeta({
      id: "mesasVerRegistralesRevisar",
      eyebrow: "Asistente de Magistrada",
      titulo: "Registrales por revisar",
      total: registrales.length,
      singular: "registral revisado por la Asistente, por recibir.",
      plural: "registrales revisados por la Asistente, por recibir.",
      vacio: "No hay registrales enviados por la Asistente.",
    }),
    tarjeta({
      id: "mesasVerProyectosRevisar",
      eyebrow: "Asistente de Magistrada",
      titulo: "Proyectos por revisar",
      total: proyectos.length,
      singular: "proyecto de laudo espera tu revisión.",
      plural: "proyectos de laudo esperan tu revisión.",
      vacio: "No hay proyectos enviados por la Asistente.",
    }),
    tarjeta({
      id: "mesasVerInterlocutoriasRevisar",
      eyebrow: "Asistente de Magistrada",
      titulo: "Interlocutorias por revisar",
      total: interlocutorias.length,
      singular: "resolución o interlocutoria espera tu revisión.",
      plural: "resoluciones o interlocutorias esperan tu revisión.",
      vacio: "No hay resoluciones ni interlocutorias enviadas.",
    }),
  ].join("");

  const enlazar = (id, total, abrir) => {
    const boton = document.getElementById(id);

    if (boton && total) boton.onclick = abrir;
  };

  enlazar("mesasVerRegistralesRevisar", registrales.length, abrirRegistrales);

  enlazar("mesasVerProyectosRevisar", proyectos.length, abrirProyectos);

  enlazar(
    "mesasVerInterlocutoriasRevisar",
    interlocutorias.length,
    abrirInterlocutorias,
  );
}

// ------------------------------------------------------------
// MODAL GENÉRICO DE LISTA
// ------------------------------------------------------------
function abrirLista({ titulo, subtitulo, icono, items, pie = "" }) {
  showModal(`
    <div class="mesas-modal-shell mesas-recepcion-modal">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid ${icono}"></i></div>
        <div class="mesas-modal-header-text">
          <h2>${e(titulo)}</h2>
          <p>${e(subtitulo)}</p>
        </div>
      </header>

      <div class="mesas-modal-body">
        <div class="mesas-recepcion-list">${items.join("")}</div>
      </div>

      <footer class="mesas-modal-footer">
        <button type="button" class="mesas-modal-cancel" id="prCerrar">Cerrar</button>
        ${pie}
      </footer>
    </div>
  `);

  document.getElementById("prCerrar").onclick = closeForm;
}

function item(titulo, datos, extra = "") {
  return `
    <article class="mesas-recepcion-item pr-item">
      <div class="mesas-recepcion-item-main">
        <div class="mesas-recepcion-item-top"><strong>${titulo}</strong></div>
        <div class="mesas-recepcion-item-grid">${datos.join("")}</div>
        ${extra}
      </div>
    </article>`;
}

// ------------------------------------------------------------
// REGISTRALES
// ------------------------------------------------------------
function abrirRegistrales() {
  const lista = registralesPorRevisar();

  abrirLista({
    titulo: "Registrales por revisar",
    subtitulo: "Revisados por la Asistente sin observaciones.",
    icono: "fa-people-group",
    items: lista.map(({ demanda, mesa, seguimiento }) =>
      item(
        `${e(demanda.expediente || "—")} · ${e(demanda.actor || "—")}`,
        [
          dato("Mesa de origen", `Mesa ${mesa}`),
          dato("Fecha de la solicitud", fecha(demanda.fecha)),
          dato(
            "Revisado por",
            `${seguimiento.revisadoAsistentePor || "—"} · ${fecha(seguimiento.revisadoAsistenteEn)}`,
          ),
          dato(
            "Observaciones atendidas",
            String(
              (seguimiento.observaciones || []).filter((o) => o.atendidaEn)
                .length,
            ),
          ),
        ],
      ),
    ),
    pie: `
      <button type="button" class="mesas-modal-confirm" id="prIrRegistrales">
        <i class="fa-solid fa-arrow-right"></i> Ir a Registrales
      </button>`,
  });

  document.getElementById("prIrRegistrales").onclick = () => {
    closeForm();

    // Misma acción que pulsar la sección en la barra lateral.
    document
      .querySelector(`[data-mesas-seccion="${SECCION_REGISTRALES}"]`)
      ?.click();
  };
}

// ------------------------------------------------------------
// PROYECTOS
// ------------------------------------------------------------
function abrirProyectos() {
  const lista = proyectosPorRevisar();

  abrirLista({
    titulo: "Proyectos por revisar",
    subtitulo: "Proyectos de laudo revisados por la Asistente.",
    icono: "fa-scale-balanced",
    items: lista.map((p) =>
      item(
        `Exp. ${e(p.expediente || "—")} · ${e(p.actor || "—")} vs. ${e(p.demandado || "—")}`,
        [
          dato("Proyectista", etiquetaCatalogo(PROYECTISTAS, p.proyectista)),
          dato("Origen", etiquetaCatalogo(ORIGENES_PROYECTO, p.origen)),
          dato("Turnado", fecha(p.fechaTurno)),
          dato(
            "Revisado por la Asistente",
            `${p.revision?.revisadoAsistentePor || "—"} · ${fecha(p.revision?.revisadoAsistenteEn)}`,
          ),
          dato(
            "Veces observado",
            String(vecesObservado(p.revision?.historial)),
          ),
        ],
        bitacora(p.revision?.historial),
      ),
    ),
  });
}

// ------------------------------------------------------------
// INTERLOCUTORIAS
// ------------------------------------------------------------
function abrirInterlocutorias() {
  const lista = interlocutoriasPorRevisar();

  abrirLista({
    titulo: "Interlocutorias por revisar",
    subtitulo:
      "Resoluciones, interlocutorias e incidencias de aniquilación de laudo.",
    icono: "fa-gavel",
    items: lista.map((i) =>
      item(
        `${e(etiquetaTipo(i.tipo))} · Exp. ${e(i.expediente || "—")}`,
        [
          dato("Actor", i.actor),
          dato("Demandado", i.demandado),
          dato("Proyectista", etiquetaCatalogo(PROYECTISTAS, i.proyectista)),
          dato("Turnado", fecha(i.fechaTurno)),
          ...(i.tipo === "aniquilacion"
            ? [dato("Fecha del laudo", fecha(i.fechaLaudo))]
            : []),
          dato(datosTipo(i.tipo)?.etiquetaAsunto || "Asunto", i.asunto),
          dato(
            "Revisado por la Asistente",
            `${i.revisadoAsistentePor || "—"} · ${fecha(i.revisadoAsistenteEn)}`,
          ),
          dato("Veces observado", String(vecesObservado(i.historial))),
        ],
        bitacora(i.historial),
      ),
    ),
  });
}
