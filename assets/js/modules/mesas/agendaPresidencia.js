// ============================================================
// AGENDA INTERNA Y AGENDA PERSONAL (PRESIDENCIA)
// assets/js/modules/mesas/agendaPresidencia.js
//
// - Agenda interna: la ven todos los usuarios de Mesas. Solo la
//   Magistrada agenda eventos; puede dirigirlos a todos o a una mesa.
// - Agenda personal: solo la ven y la editan los usuarios de
//   Presidencia (Magistrada).
// - Actuaría ve la agenda interna (solo consulta: los eventos para
//   todos y los dirigidos a Actuaría) y tiene su propia agenda
//   personal ("personal-actuaria"), que solo ve y edita Actuaría.
//   PENDIENTE: el "auxiliar" de la Magistrada no existe como usuario
//   en el prototipo; cuando exista su rol, agregarlo en
//   puedeVerPersonal().
//
// Llave: "presidenciaAgenda" = [{ id, agenda: "interna"|"personal",
//   fecha, hora, titulo, descripcion, para: "todos"|"1"|"2"|"3"|"actuaria",
//   (agenda también puede ser "personal-actuaria")
//   creadoPor, creadoEn }]
// ============================================================

import { getData, saveData } from "../../storage.js";
import { createId, escapeHTML, todayISO } from "../../utils.js";
import { getSession } from "../../auth.js";
import { showModal, closeForm } from "../../forms/formHelper.js";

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

export function eventosVisibles(agenda) {
  const sesion = getSession();

  return getEventos().filter((evento) => {
    if (evento.agenda !== agenda) return false;

    if (agenda === "personal") return puedeVerPersonal();

    if (agenda === "personal-actuaria") return esActuaria();

    // Actuaría: eventos para todos o dirigidos a Actuaría.
    if (esActuaria()) return !evento.para || evento.para === "todos" || evento.para === "actuaria";

    // Interna: todos, o solo la mesa a la que va dirigida.
    if (!sesion?.mesa || evento.para === "todos" || !evento.para) return true;


    return String(evento.para) === String(sesion.mesa);
  });
}

function pad(n) {
  return String(n).padStart(2, "0");
}

// ------------------------------------------------------------
// CALENDARIO
// ------------------------------------------------------------

export function montarAgendaPresidencia(contenedor, agenda) {
  if (!contenedor) return;

  if (!mesDe.has(contenedor)) {
    const hoy = new Date();

    mesDe.set(contenedor, { anio: hoy.getFullYear(), mes: hoy.getMonth() });
  }

  const { anio, mes } = mesDe.get(contenedor);
  const eventos = eventosVisibles(agenda);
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
          .map(
            (e) => `
          <button type="button" class="agenda-pres-evento ${agenda}" data-agenda-pres-evento="${escapeHTML(e.id)}"
            title="${escapeHTML(`${e.hora || ""} ${e.titulo}`)}">
            ${e.hora ? `<b>${escapeHTML(e.hora)}</b>` : ""} ${escapeHTML(e.titulo)}
          </button>`,
          )
          .join("")}
      </div>`);
  }

  const proximos = eventos
    .filter((e) => e.fecha >= hoyISO)
    .sort((a, b) => `${a.fecha}${a.hora}`.localeCompare(`${b.fecha}${b.hora}`))
    .slice(0, 8);

  contenedor.innerHTML = `
    <section class="agenda-pres">
      <header class="agenda-pres-header">
        <div>
          <h3>${escapeHTML(etiqueta)}</h3>
          <p>${
            agenda === "interna"
              ? editable
                ? "La ven todos los usuarios de Mesas y Actuaría (o solo el área elegida). Haz clic en un día para agendar."
                : esActuaria()
                  ? "Solo consulta. La administra la Magistrada."
                  : "Eventos que agenda la Magistrada para las mesas."
              : agenda === "personal-actuaria"
                ? "Solo la ve Actuaría. Haz clic en un día para agendar."
                : "Solo la ve Presidencia. Haz clic en un día para agendar."
          }</p>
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

      <div class="agenda-pres-grid">
        ${DIAS.map((d) => `<div class="agenda-pres-cab">${d}</div>`).join("")}
        ${celdas.join("")}
      </div>

      <div class="agenda-pres-proximos">
        <h4>Próximos eventos</h4>
        ${
          proximos.length
            ? `<ul>${proximos
                .map(
                  (e) => `
              <li>
                <span>${escapeHTML(formatFecha(e.fecha))}${e.hora ? ` · ${escapeHTML(e.hora)}` : ""}</span>
                <strong>${escapeHTML(e.titulo)}</strong>
                ${agenda === "interna" ? `<em>${escapeHTML(etiquetaPara(e.para))}</em>` : ""}
              </li>`,
                )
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

  contenedor.querySelector("[data-agenda-pres-nuevo]")?.addEventListener("click", () =>
    abrirFormulario(agenda, { fecha: hoyISO }, refrescar),
  );

  contenedor.querySelectorAll("[data-agenda-pres-dia]").forEach((celda) => {
    celda.onclick = (event) => {
      const boton = event.target.closest("[data-agenda-pres-evento]");

      if (boton) {
        const evento = getEventos().find((e) => e.id === boton.dataset.agendaPresEvento);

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
  const editable = puedeEditar(agenda);
  const existente = Boolean(evento.id);

  showModal(`
    <div class="mesas-modal-shell">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid fa-calendar-plus"></i></div>
        <div class="mesas-modal-header-text">
          <h2>${existente ? (editable ? "Editar evento" : "Evento") : "Agendar evento"}</h2>
          <p>${escapeHTML(ETIQUETAS_AGENDA[agenda] || "")}</p>
        </div>
      </header>
      <div class="mesas-modal-body">
        <div class="mesas-fase6-form">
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
            agenda === "interna"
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
          ${existente ? `<p class="mesas-fase6-help">Agendado por ${escapeHTML(evento.creadoPor || "—")}</p>` : ""}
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

  document.getElementById("agendaPresBorrar")?.addEventListener("click", () => {
    saveData(KEY, getEventos().filter((e) => e.id !== evento.id));
    closeForm();
    alTerminar();
  });

  document.getElementById("agendaPresGuardar")?.addEventListener("click", () => {
    const titulo = document.getElementById("agendaPresTitulo").value.trim();
    const fecha = document.getElementById("agendaPresFecha").value;
    const error = document.getElementById("agendaPresError");

    if (!titulo || !fecha) {
      error.textContent = "Escribe el título y la fecha.";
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
