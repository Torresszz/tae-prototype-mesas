
// ============================================================
// FORMULARIO DE REGISTRO - PROYECTOS DE LAUDO
// ============================================================

import { showModal, closeForm } from "./formHelper.js";

import { escapeHTML } from "../utils.js";

import {
  PROYECTISTAS,
  ORIGENES_PROYECTO,
  UBICACIONES_PROYECTO,
} from "../modules/proyectos/catalogos.js";

import {
  crearProyecto,
  buscarProyecto,
  buscarExpedienteLaboral,
} from "../modules/proyectos/store.js";

const e = escapeHTML;

// ============================================================
// GENERAR OPCIONES
// ============================================================

function opciones(catalogo, seleccionado = "") {

  return catalogo.map(item => `

    <option
      value="${e(item.clave)}"
      ${item.clave === seleccionado ? "selected" : ""}
    >
      ${e(item.etiqueta)}
    </option>

  `).join("");

}

// ============================================================
// ABRIR FORMULARIO
// ============================================================

export function abrirFormularioProyecto(alGuardar = null) {

  showModal(`

    <div class="proyecto-form-shell">

      <header class="proyecto-form-header">

        <h2>Registrar expediente</h2>

        <p>
          Turno de un expediente recibido de Actuaría.
        </p>

      </header>

      <form id="proyectoRegistroForm">

        <!-- IDENTIFICACIÓN -->

        <section class="proyecto-form-section">

          <h3>1. Identificación</h3>

          <p>
            Actor y demandado se completan si el expediente
            ya existe.
          </p>

          <div class="proyecto-form-grid">

            <label class="proyecto-field">

              <span>Número de expediente *</span>

              <input
                type="text"
                name="expediente"
                id="proyectoNumeroExpediente"
                placeholder="Ej. 135/2026"
                autocomplete="off"
                required
              >

            </label>

            <label class="proyecto-field">

              <span>Fecha de turno *</span>

              <input
                type="date"
                name="fechaTurno"
                required
              >

            </label>

            <div
              class="proyecto-reference proyecto-full"
              id="proyectoReferencia"
              hidden
            ></div>

            <label class="proyecto-field">

              <span>Actor *</span>

              <input
                type="text"
                name="actor"
                placeholder="Nombre del actor"
                required
              >

            </label>

            <label class="proyecto-field">

              <span>Demandado *</span>

              <input
                type="text"
                name="demandado"
                placeholder="Nombre del demandado"
                required
              >

            </label>

          </div>

        </section>

        <!-- ASIGNACIÓN Y ORIGEN -->

        <section class="proyecto-form-section">

          <h3>2. Asignación y origen</h3>

          <p>
            Quién lo proyecta y por qué vía llegó.
          </p>

          <div class="proyecto-form-grid">

            <label class="proyecto-field">

              <span>Proyectista *</span>

              <select name="proyectista" required>

                <option value="">Selecciona...</option>

                ${opciones(PROYECTISTAS)}

              </select>

            </label>

            <label class="proyecto-field">

              <span>Origen *</span>

              <select name="origen" required>

                ${opciones(
                  ORIGENES_PROYECTO,
                  "agenda"
                )}

              </select>

            </label>

            <label
              class="proyecto-field"
              id="proyectoCampoAgenda"
            >

              <span>Fecha agendada *</span>

              <input
                type="date"
                name="fechaAgendada"
                required
              >

            </label>

            <label class="proyecto-field">

              <span>Ubicación *</span>

              <select name="ubicacion" required>

                ${opciones(
                  UBICACIONES_PROYECTO,
                  "repisa"
                )}

              </select>

            </label>

          </div>

        </section>

        <!-- MENSAJES DE ERROR -->

        <p
          class="proyecto-form-error"
          id="proyectoRegistroError"
          role="alert"
          hidden
        ></p>

        <!-- ACCIONES -->

        <footer class="proyecto-form-footer">

          <button
            type="button"
            class="mesas-modal-cancel"
            id="proyectoCancelarRegistro"
          >
            Cancelar
          </button>

          <button
            type="submit"
            class="mesas-primary-btn"
          >
            Registrar
          </button>

        </footer>

      </form>

    </div>

  `);

  configurarFormulario(alGuardar);

}

// ============================================================
// CONFIGURAR FORMULARIO
// ============================================================

function configurarFormulario(alGuardar) {

  const form = document.getElementById(
    "proyectoRegistroForm"
  );

  if (!form) return;

  const numero = form.elements.expediente;
  const actor = form.elements.actor;
  const demandado = form.elements.demandado;
  const origen = form.elements.origen;
  const fechaAgenda = form.elements.fechaAgendada;

  const referencia = form.querySelector(
    "#proyectoReferencia"
  );

  const campoAgenda = form.querySelector(
    "#proyectoCampoAgenda"
  );

  const error = form.querySelector(
    "#proyectoRegistroError"
  );

  // Identificar los campos modificados manualmente.

  const manual = {
    actor: false,
    demandado: false,
  };

  actor.oninput = () => {
    manual.actor = true;
  };

  demandado.oninput = () => {
    manual.demandado = true;
  };

  // ========================================================
  // AUTOLLENADO DEL EXPEDIENTE
  // ========================================================

  function consultarExpediente() {

    const valor = numero.value.trim();

    referencia.hidden = true;

    // Limpiar únicamente los datos automáticos anteriores.

    if (!manual.actor) {
      actor.value = "";
    }

    if (!manual.demandado) {
      demandado.value = "";
    }

    if (!valor) return;

    const registrado = buscarProyecto(valor);

    if (registrado) {

      referencia.textContent =
        "Este expediente ya está registrado en Proyectos.";

      referencia.className =
        "proyecto-reference proyecto-full proyecto-reference-warning";

      referencia.hidden = false;

      return;

    }

    const expediente = buscarExpedienteLaboral(valor);

    if (!expediente) {

      referencia.textContent =
        "Expediente no encontrado. Puedes capturar los datos manualmente.";

      referencia.className =
        "proyecto-reference proyecto-full";

      referencia.hidden = false;

      return;

    }

    // No sobrescribir los campos capturados manualmente.

    if (!manual.actor) {
      actor.value = expediente.actor || "";
    }

    if (!manual.demandado) {
      demandado.value = expediente.demandado || "";
    }

    referencia.textContent =
      "Expediente encontrado en el registro digital.";

    referencia.className =
      "proyecto-reference proyecto-full proyecto-reference-success";

    referencia.hidden = false;

  }

  numero.oninput = consultarExpediente;

  // ========================================================
  // MOSTRAR FECHA SEGÚN EL ORIGEN
  // ========================================================

  function actualizarOrigen() {

    const esAgenda = origen.value === "agenda";

    campoAgenda.hidden = !esAgenda;

    fechaAgenda.required = esAgenda;
    fechaAgenda.disabled = !esAgenda;

  }

  origen.onchange = actualizarOrigen;

  actualizarOrigen();

  // ========================================================
  // CANCELAR
  // ========================================================

  form.querySelector(
    "#proyectoCancelarRegistro"
  ).onclick = () => closeForm();

  // ========================================================
  // GUARDAR
  // ========================================================

  form.onsubmit = event => {

    event.preventDefault();

    error.hidden = true;

    try {

      const datos = Object.fromEntries(
        new FormData(form)
      );

      const proyecto = crearProyecto(datos);

      closeForm();

      alGuardar?.(proyecto);

    } catch (err) {

      error.textContent =
        err.message || "No se pudo registrar el expediente.";

      error.hidden = false;

    }

  };

}
