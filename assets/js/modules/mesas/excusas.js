// ============================================================
// EXCUSAS
// assets/js/modules/mesas/excusas.js
//
// Flujo:
//   1. La Mesa marca en Demanda "Se excusa el secretario de acuerdos
//      en turno" o "Se excusa la magistrada en turno" y lo envía a
//      firma. Desde ese momento el expediente queda con candado para
//      la persona excusada: no lo ve en sus apartados.
//   2. La Magistrada redirige el expediente a un usuario (que no sea
//      el excusado). Ese usuario es quien maneja el expediente desde
//      entonces; si es usuario de una mesa, el expediente pasa a esa
//      mesa.
//   3. La alerta "Expediente con excusa" y el nombre de quien se
//      queda con él aparecen siempre en el expediente.
//
// Se guarda en mesasExcusas[numero] = [ { ...excusa } ].
// La Magistrada puede redirigir a cualquier usuario que trabaje en el
// módulo de Mesas (Secretaría de Acuerdos o Presidencia), menos al
// excusado. Si se excusó la Magistrada, el usuario al que se redirige
// también firma los acuerdos de ese expediente.
// ============================================================

import { getData, saveData } from "../../storage.js";
import { escapeHTML } from "../../utils.js";
import { getSession, getUsuariosPublicos } from "../../auth.js";
import { showModal, closeForm } from "../../forms/formHelper.js";

export const KEY_EXCUSAS = "mesasExcusas";

export const TIPOS_EXCUSA = {
  secretario: "Se excusa el secretario de acuerdos en turno",
  magistrada: "Se excusa la magistrada en turno",
};

const mismoEmail = (a, b) =>
  Boolean(a && b) &&
  String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

// ------------------------------------------------------------
// LECTURA
// ------------------------------------------------------------

function getMapa() {
  const datos = getData(KEY_EXCUSAS, {});

  return datos && !Array.isArray(datos) ? datos : {};
}

export function excusasDe(numero) {
  const lista = getMapa()[String(numero || "").trim()];

  return Array.isArray(lista) ? lista : [];
}

export function tieneExcusa(numero) {
  return excusasDe(numero).length > 0;
}

// ¿El usuario actual está excusado de este expediente?
export function bloqueadoPorExcusa(numero, sesion = getSession()) {
  if (!sesion) return false;

  return excusasDe(numero).some((excusa) => {
    if (excusa.tipo === "secretario") {
      return mismoEmail(excusa.excusado?.email, sesion.email);
    }

    if (excusa.tipo === "magistrada") {
      return (
        sesion.rol === "presidencia" &&
        !mismoEmail(excusa.redirigidoA?.email, sesion.email)
      );
    }

    return false;
  });
}

// ¿El expediente se redirigió al usuario actual?
export function asignadoPorExcusa(numero, sesion = getSession()) {
  return excusasDe(numero).some(
    (excusa) =>
      excusa.estado === "redirigida" &&
      mismoEmail(excusa.redirigidoA?.email, sesion?.email),
  );
}

// Excusa de la Magistrada: quien la sustituye firma ese expediente.
export function firmaPorExcusa(numero, sesion = getSession()) {
  return excusasDe(numero).some(
    (excusa) =>
      excusa.tipo === "magistrada" &&
      excusa.estado === "redirigida" &&
      mismoEmail(excusa.redirigidoA?.email, sesion?.email),
  );
}

// ¿El usuario actual puede firmar los acuerdos de este expediente?
export function puedeFirmarExpediente(numero, sesion = getSession()) {
  if (numero && firmaPorExcusa(numero, sesion)) return true;

  return sesion?.rol === "presidencia" && !(numero && bloqueadoPorExcusa(numero, sesion));
}

// Mesa del usuario al que se redirigió (excusa del secretario).
export function mesaPorExcusa(numero) {
  const redirigida = [...excusasDe(numero)]
    .reverse()
    .find(
      (excusa) =>
        excusa.tipo === "secretario" &&
        excusa.estado === "redirigida" &&
        excusa.redirigidoA?.mesa,
    );

  return redirigida ? Number(redirigida.redirigidoA.mesa) : null;
}

export function excusasPorRedirigir() {
  return Object.entries(getMapa()).flatMap(([numero, lista]) =>
    (Array.isArray(lista) ? lista : [])
      .filter((excusa) => excusa.estado === "por-redirigir")
      .map((excusa) => ({ numero, ...excusa })),
  );
}

export function expedientesBloqueadosParaMi() {
  return Object.keys(getMapa()).filter((numero) => bloqueadoPorExcusa(numero));
}

// ------------------------------------------------------------
// TEXTOS / ALERTA PERMANENTE
// ------------------------------------------------------------

function formatFecha(valor) {
  if (!valor) return "";

  return new Date(valor).toLocaleDateString("es-MX", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function textoExcusa(excusa) {
  const quien =
    excusa.tipo === "magistrada"
      ? "Se excusó la magistrada en turno"
      : `Se excusó el secretario de acuerdos en turno (${excusa.excusado?.nombre || "—"})`;

  const destino =
    excusa.estado === "redirigida"
      ? `Conoce del expediente: ${excusa.redirigidoA?.nombre || "—"}${
          excusa.redirigidoA?.mesa &&
          !String(excusa.redirigidoA?.nombre || "").includes(`Mesa ${excusa.redirigidoA.mesa}`)
            ? ` · Mesa ${excusa.redirigidoA.mesa}`
            : ""
        }`
      : "Enviada a firma: pendiente de que la Magistrada la redirija";

  return `${quien} el ${formatFecha(excusa.marcadoEn)}. ${destino}.`;
}

export function renderAlertaExcusa(numero) {
  const lista = excusasDe(numero);

  if (!lista.length) return "";

  return `
    <div class="mesas-excusa-alerta" role="status">
      <i class="fa-solid fa-lock"></i>
      <div>
        <strong>Expediente con excusa</strong>
        ${lista.map((excusa) => `<p>${escapeHTML(textoExcusa(excusa))}</p>`).join("")}
      </div>
    </div>`;
}

export function renderEtiquetaExcusa(numero) {
  const lista = excusasDe(numero);

  if (!lista.length) return "";

  const pendiente = lista.some((excusa) => excusa.estado === "por-redirigir");

  return `
    <span
      class="mesas-excusa-tag ${pendiente ? "pendiente" : ""}"
      title="${escapeHTML(lista.map(textoExcusa).join(" "))}"
    >
      <i class="fa-solid fa-lock"></i>
      Excusa${pendiente ? " · por redirigir" : ""}
    </span>`;
}

// ------------------------------------------------------------
// MARCAR (Mesa)
// ------------------------------------------------------------

export function abrirMarcarExcusa(numero, alTerminar) {
  const yaTipos = new Set(excusasDe(numero).map((excusa) => excusa.tipo));

  showModal(`
    <div class="mesas-modal-shell">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid fa-lock"></i></div>
        <div class="mesas-modal-header-text">
          <h2>Excusarse</h2>
          <p>Expediente ${escapeHTML(numero)}</p>
        </div>
      </header>
      <div class="mesas-modal-body">
        <p class="mesas-excusa-ayuda">
          Al enviarla a firma, el expediente queda con candado para la persona
          excusada y la Magistrada lo redirige a otro usuario. La alerta y el
          nombre de quien se queda con el expediente aparecen siempre en él.
        </p>
        <div class="mesas-excusa-opciones">
          ${Object.entries(TIPOS_EXCUSA)
            .map(
              ([clave, texto]) => `
            <label class="mesas-excusa-opcion ${yaTipos.has(clave) ? "usada" : ""}">
              <input
                type="radio"
                name="excusaTipo"
                value="${clave}"
                ${yaTipos.has(clave) ? "disabled" : ""}
              >
              <span>${escapeHTML(texto)}${yaTipos.has(clave) ? " (ya registrada)" : ""}</span>
            </label>`,
            )
            .join("")}
        </div>
        <label class="mesas-form-group" style="margin-top:14px;display:block;">
          <span>Motivo (opcional)</span>
          <textarea id="excusaMotivo" rows="2" placeholder="Motivo de la excusa"></textarea>
        </label>
        <p class="mesas-form-error" id="excusaError" hidden></p>
        <div class="mesas-modal-actions">
          <button type="button" class="mesas-secondary-btn" id="excusaCancelar">Cancelar</button>
          <button type="button" class="mesas-primary-btn" id="excusaEnviar">
            <i class="fa-solid fa-paper-plane"></i>
            Enviar a firma
          </button>
        </div>
      </div>
    </div>
  `);

  document.getElementById("excusaCancelar").onclick = closeForm;

  document.getElementById("excusaEnviar").onclick = () => {
    const tipo = document.querySelector('input[name="excusaTipo"]:checked')?.value;
    const error = document.getElementById("excusaError");

    if (!tipo) {
      error.textContent = "Marca quién se excusa.";
      error.hidden = false;

      return;
    }

    marcarExcusa(numero, tipo, document.getElementById("excusaMotivo").value.trim());
    closeForm();
    alTerminar?.();
  };
}

export function marcarExcusa(numero, tipo, motivo = "") {
  const sesion = getSession();
  const mapa = getMapa();
  const clave = String(numero).trim();
  const lista = Array.isArray(mapa[clave]) ? mapa[clave] : [];

  lista.push({
    tipo,
    motivo,
    estado: "por-redirigir",
    marcadoEn: new Date().toISOString(),
    marcadoPor: sesion?.nombre || sesion?.email || "Mesa",
    excusado:
      tipo === "secretario"
        ? {
            email: sesion?.email || "",
            nombre: sesion?.nombre || sesion?.email || "Secretario de acuerdos",
            mesa: sesion?.mesa ?? null,
          }
        : { rol: "presidencia", nombre: "Magistrada en turno" },
  });

  mapa[clave] = lista;
  saveData(KEY_EXCUSAS, mapa);
}

// ------------------------------------------------------------
// REDIRIGIR (Magistrada)
// ------------------------------------------------------------

// Cualquier usuario del módulo de Mesas, menos el excusado.
// (Oficialía, Administrador y Amparos no entran a Mesas, así que no
// podrían abrir el expediente.)
const ROLES_CON_MESAS = ["mesa", "presidencia"];

function candidatos(excusa) {
  const sesion = getSession();

  return getUsuariosPublicos().filter((usuario) => {
    if (!ROLES_CON_MESAS.includes(usuario.rol)) return false;

    if (excusa.tipo === "secretario") {
      return !mismoEmail(usuario.email, excusa.excusado?.email);
    }

    // Excusa de la Magistrada: cualquiera menos la Magistrada en turno.
    return !mismoEmail(usuario.email, sesion?.email);
  });
}

export function abrirRedirigirExcusa(numero, indice, alTerminar) {
  const excusa = excusasDe(numero)[indice];

  if (!excusa) return;

  const usuarios = candidatos(excusa);

  showModal(`
    <div class="mesas-modal-shell">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid fa-user-check"></i></div>
        <div class="mesas-modal-header-text">
          <h2>Redirigir expediente</h2>
          <p>Expediente ${escapeHTML(numero)}</p>
        </div>
      </header>
      <div class="mesas-modal-body">
        <p class="mesas-excusa-ayuda">
          <strong>${escapeHTML(TIPOS_EXCUSA[excusa.tipo] || "")}</strong>${
            excusa.tipo === "secretario" ? ` (${escapeHTML(excusa.excusado?.nombre || "")})` : ""
          }.
          ${excusa.motivo ? `Motivo: ${escapeHTML(excusa.motivo)}.` : ""}
          Elige al usuario que manejará el expediente${
            excusa.tipo === "magistrada" ? " (también firmará sus acuerdos)" : ""
          }.
        </p>
        ${
          usuarios.length
            ? `<label class="mesas-form-group" style="display:block;">
                <span>Usuario</span>
                <select id="excusaUsuario">
                  <option value="">Selecciona un usuario</option>
                  ${usuarios
                    .map(
                      (u) =>
                        `<option value="${escapeHTML(u.email)}">${escapeHTML(u.nombre)} · ${escapeHTML(u.area || u.email)}</option>`,
                    )
                    .join("")}
                </select>
              </label>`
            : `<p class="mesas-form-error">
                No hay otro usuario para redirigir. El Administrador puede crearlo en Usuarios.
              </p>`
        }
        <p class="mesas-form-error" id="excusaRedirigirError" hidden></p>
        <div class="mesas-modal-actions">
          <button type="button" class="mesas-secondary-btn" id="excusaRedirigirCancelar">Cancelar</button>
          <button type="button" class="mesas-primary-btn" id="excusaRedirigirOk" ${usuarios.length ? "" : "disabled"}>
            Redirigir
          </button>
        </div>
      </div>
    </div>
  `);

  document.getElementById("excusaRedirigirCancelar").onclick = closeForm;

  document.getElementById("excusaRedirigirOk").onclick = () => {
    const email = document.getElementById("excusaUsuario")?.value;
    const usuario = usuarios.find((u) => mismoEmail(u.email, email));

    if (!usuario) {
      const error = document.getElementById("excusaRedirigirError");

      error.textContent = "Selecciona a quién se redirige el expediente.";
      error.hidden = false;

      return;
    }

    redirigirExcusa(numero, indice, usuario);
    closeForm();
    alTerminar?.();
  };
}

export function redirigirExcusa(numero, indice, usuario) {
  const sesion = getSession();
  const mapa = getMapa();
  const clave = String(numero).trim();
  const excusa = mapa[clave]?.[indice];

  if (!excusa) return;

  excusa.estado = "redirigida";
  excusa.redirigidoA = {
    email: usuario.email,
    nombre: usuario.nombre,
    rol: usuario.rol,
    mesa: usuario.mesa ?? null,
  };
  excusa.redirigidoEn = new Date().toISOString();
  excusa.redirigidoPor = sesion?.nombre || sesion?.email || "Magistrada";

  saveData(KEY_EXCUSAS, mapa);
}

// ------------------------------------------------------------
// TARJETA EN DEMANDA
// Magistrada: excusas por redirigir.
// Mesa: expedientes con candado para el usuario actual.
// ------------------------------------------------------------

export function renderTarjetaExcusas() {
  const sesion = getSession();

  if (sesion?.rol === "presidencia") {
    const pendientes = excusasPorRedirigir();

    if (!pendientes.length) return "";

    return `
      <section class="mesas-excusas-card">
        <header>
          <i class="fa-solid fa-lock"></i>
          <div>
            <strong>Excusas por redirigir (${pendientes.length})</strong>
            <span>Elige quién manejará cada expediente. No se muestra su contenido.</span>
          </div>
        </header>
        <ul>
          ${pendientes
            .map((excusa) => {
              const indice = excusasDe(excusa.numero).findIndex(
                (item) => item.marcadoEn === excusa.marcadoEn && item.tipo === excusa.tipo,
              );

              return `
              <li>
                <div>
                  <strong>${escapeHTML(excusa.numero)}</strong>
                  <span>${escapeHTML(TIPOS_EXCUSA[excusa.tipo] || "")}${
                    excusa.tipo === "secretario" ? ` · ${escapeHTML(excusa.excusado?.nombre || "")}` : ""
                  }</span>
                </div>
                <button
                  type="button"
                  class="mesas-primary-btn"
                  data-excusa-redirigir="${escapeHTML(excusa.numero)}"
                  data-excusa-indice="${indice}"
                >
                  Redirigir
                </button>
              </li>`;
            })
            .join("")}
        </ul>
      </section>`;
  }

  const bloqueados = expedientesBloqueadosParaMi();

  if (!bloqueados.length) return "";

  return `
    <section class="mesas-excusas-card bloqueados">
      <header>
        <i class="fa-solid fa-lock"></i>
        <div>
          <strong>Expedientes con excusa (${bloqueados.length})</strong>
          <span>Te excusaste de estos expedientes; su contenido no se muestra.</span>
        </div>
      </header>
      <ul>
        ${bloqueados
          .map(
            (numero) => `
          <li>
            <div>
              <strong>${escapeHTML(numero)}</strong>
              <span>${escapeHTML(excusasDe(numero).map(textoExcusa).join(" "))}</span>
            </div>
          </li>`,
          )
          .join("")}
      </ul>
    </section>`;
}

export function activarTarjetaExcusas(contenedor, alTerminar) {
  contenedor?.querySelectorAll("[data-excusa-redirigir]").forEach((boton) => {
    boton.onclick = () =>
      abrirRedirigirExcusa(
        boton.dataset.excusaRedirigir,
        Number(boton.dataset.excusaIndice),
        alTerminar,
      );
  });
}
