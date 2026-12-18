// ============================================================
// AGENDA INTERNA Y AGENDA PERSONAL (PRESIDENCIA)
// assets/js/modules/mesas/agendaPresidencia.js
//
// La Magistrada maneja DOS agendas:
//
// - Agenda personal: reuniones, eventos y personas que serán
//   recibidas en Presidencia (tipo "visita", con el nombre de la
//   persona). Solo la ven y la editan los usuarios de Presidencia.
// - Agenda interna: reuniones y otros asuntos con el personal del
//   tribunal. La ven todos los usuarios de Mesas; solo la Magistrada
//   agenda eventos y puede dirigirlos a todos o a una mesa. A ella
//   (y solo a ella) se le suma la agenda de Proyectos: las fechas
//   de los proyectos de laudo (agendado, admisión y cumplimiento), en
//   modo solo consulta.
// - Actuaría ve la agenda interna (solo consulta: los eventos para
//   todos y los dirigidos a Actuaría) y tiene su propia agenda
//   personal ("personal-actuaria"), que solo ve y edita Actuaría.
//   PENDIENTE: el "auxiliar" de la Magistrada no existe como usuario
//   en el prototipo; cuando exista su rol, agregarlo en
//   puedeVerPersonal().
//
// Llave: "presidenciaAgenda" = [{ id, agenda: "interna"|"personal",
//   tipo: "reunion"|"evento"|"visita"|"asunto" (agendas de Presidencia),
//   persona (solo tipo "visita"),
//   fecha, hora, titulo, descripcion, para: "todos"|"1"|"2"|"3"|"actuaria",
//   (agenda también puede ser "personal-actuaria")
//   creadoPor, creadoEn }]
// ============================================================

import { getData, saveData } from "../../storage.js";
import { createId, escapeHTML, todayISO } from "../../utils.js";
import { getSession } from "../../auth.js";
import { showModal, closeForm } from "../../forms/formHelper.js";
import { listarProyectos } from "../proyectos/store.js";
import {
  PROYECTISTAS,
  UBICACIONES_PROYECTO,
  etiquetaCatalogo,
} from "../proyectos/catalogos.js";

const KEY = "presidenciaAgenda";

export const AGENDAS_PRESIDENCIA = [
  { clave: "interna", etiqueta: "Agenda interna" },
  { clave: "personal", etiqueta: "Agenda personal" },
];

// Etiquetas de todas las agendas, incluida la personal de Actuaría
// (que no se muestra en Mesas).
const ETIQUETAS_AGENDA = {
  interna: "Agenda interna",
  personal: "Agenda personal",
  "personal-actuaria": "Agenda personal",
};

// Tipos de evento de las agendas de Presidencia. La agenda personal
// de Actuaría ("personal-actuaria") no usa tipos.
const TIPOS_EVENTO = {
  personal: [
    { clave: "reunion", etiqueta: "Reunión", icono: "fa-users" },
    { clave: "evento", etiqueta: "Evento", icono: "fa-calendar-day" },
    { clave: "visita", etiqueta: "Persona a recibir", icono: "fa-door-open" },
  ],
  interna: [
    { clave: "reunion", etiqueta: "Reunión con personal", icono: "fa-users" },
    { clave: "asunto", etiqueta: "Otro asunto", icono: "fa-clipboard-list" },
  ],
};

// Solo en la agenda interna de la Magistrada: viene de Proyectos y no
// se edita aquí.
const TIPO_PROYECTO = {
  clave: "proyecto",
  etiqueta: "Agenda de Proyectos",
  icono: "fa-diagram-project",
};

const TIPO_PREDETERMINADO = { personal: "evento", interna: "reunion" };

function tiposDe(agenda) {
  return TIPOS_EVENTO[agenda] || [];
}

function tipoDe(evento, agenda) {
  if (evento.tipo === TIPO_PROYECTO.clave) return TIPO_PROYECTO;

  const tipos = tiposDe(agenda);

  return (
    tipos.find((t) => t.clave === evento.tipo) ||
    tipos.find((t) => t.clave === TIPO_PREDETERMINADO[agenda]) ||
    null
  );
}

const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

const PARA = [
  { clave: "todos", etiqueta: "Todos" },
  { clave: "1", etiqueta: "Mesa 1" },
  { clave: "2", etiqueta: "Mesa 2" },
  { clave: "3", etiqueta: "Mesa 3" },
  { clave: "actuaria", etiqueta: "Actuaría" },
];

const mesDe = new WeakMap();
const filtroDe = new WeakMap();

const esPresidencia = () => getSession()?.rol === "presidencia";
const esActuaria = () => getSession()?.rol === "actuaria";

export function puedeVerPersonal() {
  return esPresidencia();
}

function puedeEditar(agenda) {
  if (agenda === "personal-actuaria") return esActuaria();

  return esPresidencia() && (agenda === "interna" || agenda === "personal");
}

function getEventos() {
  const datos = getData(KEY, []);

  return Array.isArray(datos) ? datos : [];
}

// Agenda de Proyectos: fechas de los proyectos de laudo. Cada fecha
// es un evento: agendado (origen agenda), admisión y cumplimiento
// (origen amparo indirecto). Solo consulta, y solo para la Magistrada.
const FECHAS_PROYECTO = [
  { campo: "fechaAgendada", etiqueta: "Agendado" },
  { campo: "fechaAdmision", etiqueta: "Admisión" },
  { campo: "fechaCumplimiento", etiqueta: "Cumplimiento" },
];

function eventosDeProyectos() {
  if (!esPresidencia()) return [];

  let proyectos = [];

  try {
    proyectos = listarProyectos();
  } catch (error) {
    return [];
  }

  return proyectos.flatMap((proyecto) => {
    const calendario = proyecto?.calendario || {};
    const descripcion = [
      [proyecto.actor, proyecto.demandado].filter(Boolean).join(" vs. "),
      proyecto.proyectista
        ? `Proyectista: ${etiquetaCatalogo(PROYECTISTAS, proyecto.proyectista)}`
        : "",
      proyecto.ubicacion
        ? `Ubicación: ${etiquetaCatalogo(UBICACIONES_PROYECTO, proyecto.ubicacion)}`
        : "",
    ]
      .filter(Boolean)
      .join("\n");

    return FECHAS_PROYECTO.filter(({ campo }) => calendario[campo]).map(
      ({ campo, etiqueta }) => ({
        id: `proyecto:${proyecto.id}:${campo}`,
        agenda: "interna",
        tipo: TIPO_PROYECTO.clave,
        soloLectura: true,
        fecha: calendario[campo],
        hora: "",
        titulo: `Exp. ${proyecto.expediente || "—"} · ${etiqueta}`,
        descripcion,
        creadoPor: "Módulo de Proyectos",
      }),
    );
  });
}

export function eventosVisibles(agenda) {
  const sesion = getSession();

  const propios = getEventos().filter((evento) => {
    if (evento.agenda !== agenda) return false;

    if (agenda === "personal") return puedeVerPersonal();

    if (agenda === "personal-actuaria") return esActuaria();

    // Actuaría: eventos para todos o dirigidos a Actuaría.
    if (esActuaria()) return !evento.para || evento.para === "todos" || evento.para === "actuaria";

    // Interna: todos, o solo la mesa a la que va dirigida.
    if (!sesion?.mesa || evento.para === "todos" || !evento.para) return true;


    return String(evento.para) === String(sesion.mesa);
  });

  return agenda === "interna" ? [...propios, ...eventosDeProyectos()] : propios;
}

function pad(n) {
  return String(n).padStart(2, "0");
}

// ------------------------------------------------------------
// CALENDARIO
// ------------------------------------------------------------

// Textos de encabezado según la agenda y quién la mira.
function descripcionAgenda(agenda, editable) {
  if (agenda === "personal-actuaria") {
    return "Solo la ve Actuaría. Haz clic en un día para agendar.";
  }

  if (agenda === "personal") {
    return "Reuniones, eventos y personas que serán recibidas en Presidencia. Solo la ve Presidencia. Haz clic en un día para agendar.";
  }

  if (editable) {
    return "Reuniones y asuntos con el personal del tribunal; la ven los usuarios de Mesas y Actuaría (o solo el área elegida). Incluye las fechas de la agenda de Proyectos (solo consulta). Haz clic en un día para agendar.";
  }

  return esActuaria()
    ? "Solo consulta. La administra la Magistrada."
    : "Eventos que agenda la Magistrada para las mesas.";
}

// Texto corto que se ve dentro del recuadro del día.
function textoChip(evento, agenda) {
  const tipo = tipoDe(evento, agenda);

  if (tipo?.clave === "visita" && evento.persona) {
    return `${evento.persona} · ${evento.titulo}`;
  }

  return evento.titulo;
}

export function montarAgendaPresidencia(contenedor, agenda) {
  if (!contenedor) return;

  if (!mesDe.has(contenedor)) {
    const hoy = new Date();

    mesDe.set(contenedor, { anio: hoy.getFullYear(), mes: hoy.getMonth() });
  }

  const { anio, mes } = mesDe.get(contenedor);
  const todos = eventosVisibles(agenda);

  // Filtro por tipo (solo agendas de Presidencia).
  const tiposAgenda =
    agenda === "interna" && esPresidencia()
      ? [...tiposDe(agenda), TIPO_PROYECTO]
      : tiposDe(agenda);
  const filtro = tiposAgenda.some((t) => t.clave === filtroDe.get(contenedor))
    ? filtroDe.get(contenedor)
    : "";
  const eventos = filtro
    ? todos.filter((e) => tipoDe(e, agenda)?.clave === filtro)
    : todos;

  const editable = puedeEditar(agenda);
  const etiqueta = ETIQUETAS_AGENDA[agenda] || "Agenda";

  const primero = new Date(anio, mes, 1);
  const inicio = (primero.getDay() + 6) % 7; // lunes = 0
  const diasMes = new Date(anio, mes + 1, 0).getDate();
  const hoyISO = todayISO();

  const celdas = [];

  for (let i = 0; i < inicio; i += 1) celdas.push(`<div class="agenda-pres-dia vacio"></div>`);

  for (let d = 1; d <= diasMes; d += 1) {
    const fecha = `${anio}-${pad(mes + 1)}-${pad(d)}`;
    const delDia = eventos
      .filter((e) => e.fecha === fecha)
      .sort((a, b) => String(a.hora).localeCompare(String(b.hora)));

    celdas.push(`
      <div class="agenda-pres-dia ${fecha === hoyISO ? "hoy" : ""}" data-agenda-pres-dia="${fecha}">
        <span class="agenda-pres-num">${d}</span>
        ${delDia
          .map((e) => {
            const tipo = tipoDe(e, agenda);

            return `
          <button type="button" class="agenda-pres-evento ${agenda} ${tipo ? `tipo-${tipo.clave}` : ""}" data-agenda-pres-evento="${escapeHTML(e.id)}"
            title="${escapeHTML(`${tipo ? `${tipo.etiqueta}: ` : ""}${e.hora || ""} ${textoChip(e, agenda)}`)}">
            ${tipo ? `<i class="fa-solid ${tipo.icono}"></i>` : ""}
            ${e.hora ? `<b>${escapeHTML(e.hora)}</b>` : ""} ${escapeHTML(textoChip(e, agenda))}
          </button>`;
          })
          .join("")}
      </div>`);
  }

  const proximos = eventos
    .filter((e) => e.fecha >= hoyISO)
    .sort((a, b) => `${a.fecha}${a.hora}`.localeCompare(`${b.fecha}${b.hora}`))
    .slice(0, 8);

  const filtrosHTML = tiposAgenda.length
    ? `<div class="agenda-pres-filtros" role="group" aria-label="Filtrar por tipo">
        <button type="button" class="agenda-pres-chip ${filtro ? "" : "active"}" data-agenda-pres-filtro="">Todos</button>
        ${tiposAgenda
          .map(
            (t) => `
        <button type="button" class="agenda-pres-chip tipo-${t.clave} ${filtro === t.clave ? "active" : ""}" data-agenda-pres-filtro="${t.clave}">
          <i class="fa-solid ${t.icono}"></i> ${escapeHTML(t.etiqueta)}
        </button>`,
          )
          .join("")}
      </div>`
    : "";

  contenedor.innerHTML = `
    <section class="agenda-pres">
      <header class="agenda-pres-header">
        <div>
          <h3>${escapeHTML(etiqueta)}</h3>
          <p>${escapeHTML(descripcionAgenda(agenda, editable))}</p>
        </div>
        <div class="agenda-pres-nav">
          <button type="button" class="mesas-secondary-btn" data-agenda-pres-mes="-1" aria-label="Mes anterior">‹</button>
          <strong>${MESES[mes]} ${anio}</strong>
          <button type="button" class="mesas-secondary-btn" data-agenda-pres-mes="1" aria-label="Mes siguiente">›</button>
          ${
            editable
              ? `<button type="button" class="mesas-primary-btn" data-agenda-pres-nuevo>
                  <i class="fa-solid fa-plus"></i> Agendar evento
                </button>`
              : ""
          }
        </div>
      </header>

      ${filtrosHTML}

      <div class="agenda-pres-grid">
        ${DIAS.map((d) => `<div class="agenda-pres-cab">${d}</div>`).join("")}
        ${celdas.join("")}
      </div>

      <div class="agenda-pres-proximos">
        <h4>Próximos eventos</h4>
        ${
          proximos.length
            ? `<ul>${proximos
                .map((e) => {
                  const tipo = tipoDe(e, agenda);

                  return `
              <li>
                <span>${escapeHTML(formatFecha(e.fecha))}${e.hora ? ` · ${escapeHTML(e.hora)}` : ""}</span>
                ${tipo ? `<span class="agenda-pres-tag tipo-${tipo.clave}"><i class="fa-solid ${tipo.icono}"></i> ${escapeHTML(tipo.etiqueta)}</span>` : ""}
                <strong>${escapeHTML(e.titulo)}</strong>
                ${tipo?.clave === "visita" && e.persona ? `<em>${escapeHTML(e.persona)}</em>` : ""}
                ${agenda === "interna" && tipo?.clave !== "proyecto" ? `<em>${escapeHTML(etiquetaPara(e.para))}</em>` : ""}
              </li>`;
                })
                .join("")}</ul>`
            : `<p class="agenda-pres-vacio">Sin eventos próximos.</p>`
        }
      </div>
    </section>`;

  const refrescar = () => montarAgendaPresidencia(contenedor, agenda);

  contenedor.querySelectorAll("[data-agenda-pres-mes]").forEach((boton) => {
    boton.onclick = () => {
      const paso = Number(boton.dataset.agendaPresMes);
      const fecha = new Date(anio, mes + paso, 1);

      mesDe.set(contenedor, { anio: fecha.getFullYear(), mes: fecha.getMonth() });
      refrescar();
    };
  });

  contenedor.querySelectorAll("[data-agenda-pres-filtro]").forEach((boton) => {
    boton.onclick = () => {
      filtroDe.set(contenedor, boton.dataset.agendaPresFiltro);
      refrescar();
    };
  });

  contenedor.querySelector("[data-agenda-pres-nuevo]")?.addEventListener("click", () =>
    abrirFormulario(agenda, { fecha: hoyISO }, refrescar),
  );

  contenedor.querySelectorAll("[data-agenda-pres-dia]").forEach((celda) => {
    celda.onclick = (event) => {
      const boton = event.target.closest("[data-agenda-pres-evento]");

      if (boton) {
        const evento = todos.find((e) => e.id === boton.dataset.agendaPresEvento);

        if (evento) abrirFormulario(agenda, evento, refrescar);

        return;
      }

      if (editable) abrirFormulario(agenda, { fecha: celda.dataset.agendaPresDia }, refrescar);
    };
  });
}

function etiquetaPara(para) {
  return `Para: ${PARA.find((p) => p.clave === String(para || "todos"))?.etiqueta || "Todos"}`;
}

function formatFecha(fecha) {
  const [a, m, d] = String(fecha || "").split("-");

  return d ? `${d}/${m}/${a}` : fecha || "—";
}

// ------------------------------------------------------------
// FORMULARIO
// ------------------------------------------------------------

function abrirFormulario(agenda, evento, alTerminar) {
  const delProyecto = Boolean(evento.soloLectura);
  const editable = puedeEditar(agenda) && !delProyecto;
  const existente = Boolean(evento.id);
  const tipos = tiposDe(agenda);
  const tipoActual = tipoDe(evento, agenda)?.clave || "";

  showModal(`
    <div class="mesas-modal-shell">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid ${delProyecto ? TIPO_PROYECTO.icono : "fa-calendar-plus"}"></i></div>
        <div class="mesas-modal-header-text">
          <h2>${
            delProyecto
              ? "Agenda de Proyectos"
              : existente
                ? editable
                  ? "Editar evento"
                  : "Evento"
                : "Agendar evento"
          }</h2>
          <p>${escapeHTML(delProyecto ? "Solo consulta · se administra en el módulo de Proyectos" : ETIQUETAS_AGENDA[agenda] || "")}</p>
        </div>
      </header>
      <div class="mesas-modal-body">
        <div class="mesas-fase6-form">
          ${
            tipos.length && !delProyecto
              ? `<label class="mesas-fase6-field">
                  <span>Tipo</span>
                  <select id="agendaPresTipo" ${editable ? "" : "disabled"}>
                    ${tipos
                      .map(
                        (t) =>
                          `<option value="${t.clave}" ${tipoActual === t.clave ? "selected" : ""}>${escapeHTML(t.etiqueta)}</option>`,
                      )
                      .join("")}
                  </select>
                </label>`
              : ""
          }
          ${
            agenda === "personal" && !delProyecto
              ? `<label class="mesas-fase6-field" id="agendaPresPersonaCampo" ${tipoActual === "visita" ? "" : "hidden"}>
                  <span>Persona(s) a recibir</span>
                  <input id="agendaPresPersona" type="text" value="${escapeHTML(evento.persona || "")}" ${editable ? "" : "readonly"}>
                </label>`
              : ""
          }
          <label class="mesas-fase6-field">
            <span>Título</span>
            <input id="agendaPresTitulo" type="text" value="${escapeHTML(evento.titulo || "")}" ${editable ? "" : "readonly"}>
          </label>
          <label class="mesas-fase6-field">
            <span>Fecha</span>
            <input id="agendaPresFecha" type="date" value="${escapeHTML(evento.fecha || "")}" ${editable ? "" : "readonly"}>
          </label>
          <label class="mesas-fase6-field">
            <span>Hora</span>
            <input id="agendaPresHora" type="time" value="${escapeHTML(evento.hora || "")}" ${editable ? "" : "readonly"}>
          </label>
          ${
            agenda === "interna" && !delProyecto
              ? `<label class="mesas-fase6-field">
                  <span>Para</span>
                  <select id="agendaPresPara" ${editable ? "" : "disabled"}>
                    ${PARA.map(
                      (p) =>
                        `<option value="${p.clave}" ${String(evento.para || "todos") === p.clave ? "selected" : ""}>${p.etiqueta}</option>`,
                    ).join("")}
                  </select>
                </label>`
              : ""
          }
          <label class="mesas-fase6-field">
            <span>Descripción</span>
            <textarea id="agendaPresDescripcion" rows="3" ${editable ? "" : "readonly"}>${escapeHTML(evento.descripcion || "")}</textarea>
          </label>
          ${existente ? `<p class="mesas-fase6-help">${delProyecto ? "Origen" : "Agendado por"}: ${escapeHTML(evento.creadoPor || "—")}</p>` : ""}
          <p class="mesas-fase6-error" id="agendaPresError" hidden></p>
        </div>
      </div>
      <footer class="mesas-modal-footer">
        ${
          existente && editable
            ? `<button type="button" class="mesas-modal-cancel" id="agendaPresBorrar">Eliminar</button>`
            : ""
        }
        <button type="button" class="mesas-modal-cancel" id="agendaPresCerrar">${editable ? "Cancelar" : "Cerrar"}</button>
        ${
          editable
            ? `<button type="button" class="mesas-modal-confirm" id="agendaPresGuardar">
                <i class="fa-solid fa-floppy-disk"></i> Guardar
              </button>`
            : ""
        }
      </footer>
    </div>
  `);

  document.getElementById("agendaPresCerrar").onclick = closeForm;

  // El campo "Persona(s) a recibir" solo aplica al tipo "visita".
  document.getElementById("agendaPresTipo")?.addEventListener("change", (e) => {
    const campo = document.getElementById("agendaPresPersonaCampo");

    if (campo) campo.hidden = e.target.value !== "visita";
  });

  document.getElementById("agendaPresBorrar")?.addEventListener("click", () => {
    saveData(KEY, getEventos().filter((e) => e.id !== evento.id));
    closeForm();
    alTerminar();
  });

  document.getElementById("agendaPresGuardar")?.addEventListener("click", () => {
    const titulo = document.getElementById("agendaPresTitulo").value.trim();
    const fecha = document.getElementById("agendaPresFecha").value;
    const tipo = document.getElementById("agendaPresTipo")?.value || "";
    const persona = document.getElementById("agendaPresPersona")?.value.trim() || "";
    const error = document.getElementById("agendaPresError");

    if (!titulo || !fecha) {
      error.textContent = "Escribe el título y la fecha.";
      error.hidden = false;

      return;
    }

    if (tipo === "visita" && !persona) {
      error.textContent = "Escribe el nombre de la persona que será recibida.";
      error.hidden = false;

      return;
    }

    const sesion = getSession();
    const datos = {
      agenda,
      titulo,
      fecha,
      hora: document.getElementById("agendaPresHora").value,
      descripcion: document.getElementById("agendaPresDescripcion").value.trim(),
      para: document.getElementById("agendaPresPara")?.value || "todos",
    };

    if (tipos.length) {
      datos.tipo = tipo;
      datos.persona = tipo === "visita" ? persona : "";
    }

    const eventos = getEventos();

    if (existente) {
      const i = eventos.findIndex((e) => e.id === evento.id);

      if (i >= 0) eventos[i] = { ...eventos[i], ...datos };
    } else {
      eventos.push({
        id: createId(),
        ...datos,
        creadoPor: sesion?.nombre || sesion?.email || "Presidencia",
        creadoEn: new Date().toISOString(),
      });
    }

    saveData(KEY, eventos);
    closeForm();
    alTerminar();
  });
}
