
// ============================================================
// FORMULARIOS - PROYECTOS DE LAUDO
// ============================================================

import { showModal, closeForm } from "./formHelper.js";
import { escapeHTML } from "../utils.js";

import {
  PROYECTISTAS,
  ORIGENES_PROYECTO,
  UBICACIONES_PROYECTO,
  etiquetaCatalogo,
  existeEnCatalogo,
} from "../modules/proyectos/catalogos.js";

import {
  crearProyecto,
  buscarProyecto,
  buscarExpedienteLaboral,
  obtenerProyecto,
  actualizarProyecto,
} from "../modules/proyectos/store.js";

const e = valor => escapeHTML(String(valor ?? ""));

// ============================================================
// UTILIDADES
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

function texto(valor) {
  return String(valor ?? "").trim();
}

function fechaInput(valor) {
  return String(valor || "").slice(0, 10);
}

function mostrarError(elemento, error) {

  elemento.textContent =
    error?.message || "Ocurrió un error.";

  elemento.hidden = false;

  console.error("[Proyectos]", error);

}

function obtenerFormulario(id) {

  const form = document.getElementById(id);

  if (!form) {
    throw new Error(
      `No se encontró el formulario ${id} dentro del modal.`
    );
  }

  return form;

}

// ============================================================
// COMPONENTES DEL FORMULARIO
// ============================================================

function campoInput(
  etiqueta,
  nombre,
  valor = "",
  tipo = "text",
  obligatorio = false,
  placeholder = ""
) {

  return `
    <label class="proyecto-field">

      <span>
        ${e(etiqueta)} ${obligatorio ? "*" : ""}
      </span>

      <input
        type="${e(tipo)}"
        name="${e(nombre)}"
        value="${e(valor)}"
        placeholder="${e(placeholder)}"
        ${obligatorio ? "required" : ""}
      >

    </label>
  `;

}

function campoSelect(
  etiqueta,
  nombre,
  catalogo,
  seleccionado = ""
) {

  return `
    <label class="proyecto-field">

      <span>${e(etiqueta)} *</span>

      <select name="${e(nombre)}" required>

        <option value="">Selecciona...</option>

        ${opciones(catalogo, seleccionado)}

      </select>

    </label>
  `;

}

function accionesFormulario(textoBoton) {

  return `
    <footer class="proyecto-form-footer">

      <button
        type="button"
        class="mesas-modal-cancel"
        data-proyecto-cancelar
      >
        Cancelar
      </button>

      <button
        type="submit"
        class="mesas-primary-btn"
      >
        ${e(textoBoton)}
      </button>

    </footer>
  `;

}

function configurarCancelar(form) {

  form.querySelector(
    "[data-proyecto-cancelar]"
  )?.addEventListener("click", event => {

    event.preventDefault();

    closeForm();

  });

}

// ============================================================
// REGISTRAR EXPEDIENTE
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

        <section class="proyecto-form-section">

          <h3>1. Identificación</h3>

          <p>
            Actor y demandado se completan si el
            expediente ya existe.
          </p>

          <div class="proyecto-form-grid">

            ${campoInput(
              "Número de expediente",
              "expediente",
              "",
              "text",
              true,
              "Ej. 135/2026"
            )}

            ${campoInput(
              "Fecha de turno",
              "fechaTurno",
              "",
              "date",
              true
            )}

            <div
              class="proyecto-reference proyecto-full"
              id="proyectoReferencia"
              hidden
            ></div>

            ${campoInput(
              "Actor",
              "actor",
              "",
              "text",
              true,
              "Nombre del actor"
            )}

            ${campoInput(
              "Demandado",
              "demandado",
              "",
              "text",
              true,
              "Nombre del demandado"
            )}

          </div>

        </section>

        <section class="proyecto-form-section">

          <h3>2. Asignación y origen</h3>

          <p>
            Quién lo proyecta y por qué vía llegó.
          </p>

          <div class="proyecto-form-grid">

            ${campoSelect(
              "Proyectista",
              "proyectista",
              PROYECTISTAS
            )}

            ${campoSelect(
              "Origen",
              "origen",
              ORIGENES_PROYECTO,
              "agenda"
            )}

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

            ${campoSelect(
              "Ubicación",
              "ubicacion",
              UBICACIONES_PROYECTO,
              "repisa"
            )}

          </div>

        </section>

        <p
          class="proyecto-form-error"
          id="proyectoRegistroError"
          role="alert"
          hidden
        ></p>

        ${accionesFormulario("Registrar")}

      </form>

    </div>

  `);

  const form = obtenerFormulario(
    "proyectoRegistroForm"
  );

  const numero = form.elements.namedItem("expediente");
  const actor = form.elements.namedItem("actor");
  const demandado = form.elements.namedItem("demandado");
  const origen = form.elements.namedItem("origen");
  const fechaAgenda = form.elements.namedItem("fechaAgendada");

  const referencia = form.querySelector(
    "#proyectoReferencia"
  );

  const campoAgenda = form.querySelector(
    "#proyectoCampoAgenda"
  );

  const error = form.querySelector(
    "#proyectoRegistroError"
  );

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

  // AUTOLLENADO

  function consultarExpediente() {

    const valor = texto(numero.value);

    referencia.hidden = true;

    if (!manual.actor) {
      actor.value = "";
    }

    if (!manual.demandado) {
      demandado.value = "";
    }

    if (!valor) return;

    if (buscarProyecto(valor)) {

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

  numero.addEventListener(
    "input",
    consultarExpediente
  );

  // ORIGEN

  function actualizarOrigen() {

    const esAgenda = origen.value === "agenda";

    campoAgenda.hidden = !esAgenda;

    fechaAgenda.required = esAgenda;
    fechaAgenda.disabled = !esAgenda;

  }

  origen.addEventListener(
    "change",
    actualizarOrigen
  );

  actualizarOrigen();

  configurarCancelar(form);

  // GUARDAR

  form.onsubmit = event => {

    event.preventDefault();

    error.hidden = true;

    let proyecto;

    try {

      const datos = Object.fromEntries(
        new FormData(form)
      );

      proyecto = crearProyecto(datos);

    } catch (err) {

      mostrarError(error, err);

      return;

    }

    closeForm();

    alGuardar?.(proyecto);

  };

}

// ============================================================
// EDITAR DATOS Y CALENDARIO
// ============================================================

export function abrirEdicionProyecto(id, alGuardar = null) {

  const proyecto = obtenerProyecto(id);

  if (!proyecto) {

    alert("No se encontró el proyecto.");

    return;

  }

  const calendario = proyecto.calendario || {};

  const esAgenda = proyecto.origen === "agenda";

  showModal(`

    <div class="proyecto-form-shell">

      <header class="proyecto-form-header">

        <h2>Editar datos y calendario</h2>

        <p>
          Expediente ${e(proyecto.expediente)}
        </p>

      </header>

      <form id="proyectoEdicionForm">

        <!-- DATOS GENERALES -->

        <section class="proyecto-form-section">

          <h3>1. Datos generales</h3>

          <p>
            Actualiza la información y ubicación
            del expediente.
          </p>

          <div class="proyecto-form-grid">

            ${campoInput(
              "Actor",
              "actor",
              proyecto.actor,
              "text",
              true
            )}

            ${campoInput(
              "Demandado",
              "demandado",
              proyecto.demandado,
              "text",
              true
            )}

            ${campoSelect(
              "Proyectista",
              "proyectista",
              PROYECTISTAS,
              proyecto.proyectista
            )}

            ${campoInput(
              "Fecha de turno",
              "fechaTurno",
              fechaInput(proyecto.fechaTurno),
              "date",
              true
            )}

            <label class="proyecto-field">

              <span>Origen</span>

              <input
                type="text"
                value="${e(
                  etiquetaCatalogo(
                    ORIGENES_PROYECTO,
                    proyecto.origen
                  )
                )}"
                readonly
              >

            </label>

            ${campoSelect(
              "Ubicación",
              "ubicacion",
              UBICACIONES_PROYECTO,
              proyecto.ubicacion
            )}

          </div>

        </section>

        <!-- CALENDARIO -->

        <section class="proyecto-form-section">

          <h3>2. Calendario</h3>

          <p>
            Registra las fechas conforme se reciban.
          </p>

          <div class="proyecto-form-grid">

            ${esAgenda

              ? campoInput(
                  "Fecha agendada",
                  "fechaAgendada",
                  fechaInput(calendario.fechaAgendada),
                  "date",
                  true
                )

              : `

                ${campoInput(
                  "Fecha de admisión",
                  "fechaAdmision",
                  fechaInput(calendario.fechaAdmision),
                  "date"
                )}

                ${campoInput(
                  "Fecha de ejecutoria",
                  "fechaEjecutoria",
                  fechaInput(calendario.fechaEjecutoria),
                  "date"
                )}

                ${campoInput(
                  "Fecha de cumplimiento",
                  "fechaCumplimiento",
                  fechaInput(calendario.fechaCumplimiento),
                  "date"
                )}

              `

            }

          </div>

        </section>

        <p
          class="proyecto-form-error"
          id="proyectoEdicionError"
          role="alert"
          hidden
        ></p>

        ${accionesFormulario("Guardar cambios")}

      </form>

    </div>

  `);

  // CONFIGURAR FORMULARIO DE EDICIÓN

  const form = obtenerFormulario(
    "proyectoEdicionForm"
  );

  const error = form.querySelector(
    "#proyectoEdicionError"
  );

  configurarCancelar(form);

  // GUARDAR CAMBIOS

  form.onsubmit = event => {

    event.preventDefault();

    error.hidden = true;

    let actualizado;

    try {

      const datos = Object.fromEntries(
        new FormData(form)
      );

      const actual = obtenerProyecto(id);

      if (!actual) {
        throw new Error(
          "No se encontró el proyecto."
        );
      }

      if (!texto(datos.actor) || !texto(datos.demandado)) {
        throw new Error(
          "Captura el actor y el demandado."
        );
      }

      if (!texto(datos.fechaTurno)) {
        throw new Error(
          "Captura la fecha de turno."
        );
      }

      if (!existeEnCatalogo(
        PROYECTISTAS,
        datos.proyectista
      )) {
        throw new Error(
          "Selecciona una proyectista válida."
        );
      }

      if (!existeEnCatalogo(
        UBICACIONES_PROYECTO,
        datos.ubicacion
      )) {
        throw new Error(
          "Selecciona una ubicación válida."
        );
      }

      if (esAgenda && !texto(datos.fechaAgendada)) {
        throw new Error(
          "Captura la fecha agendada."
        );
      }

      const cambios = {

        actor: texto(datos.actor),

        demandado: texto(datos.demandado),

        proyectista: datos.proyectista,

        fechaTurno: datos.fechaTurno,

        ubicacion: datos.ubicacion,

        calendario: esAgenda
          ? {
              fechaAgendada: datos.fechaAgendada,
            }
          : {
              fechaAdmision:
                datos.fechaAdmision || null,

              fechaEjecutoria:
                datos.fechaEjecutoria || null,

              fechaCumplimiento:
                datos.fechaCumplimiento || null,
            },

      };

      // REGISTRAR CAMBIOS EN BITÁCORA

      const movimientos = [];

      function comparar(etiqueta, anterior, nuevo) {

        if (texto(anterior) !== texto(nuevo)) {

          movimientos.push(
            `${etiqueta}: ${
              anterior || "Sin registrar"
            } → ${
              nuevo || "Sin registrar"
            }`
          );

        }

      }

      comparar(
        "Actor",
        actual.actor,
        cambios.actor
      );

      comparar(
        "Demandado",
        actual.demandado,
        cambios.demandado
      );

      comparar(
        "Fecha de turno",
        actual.fechaTurno,
        cambios.fechaTurno
      );

      comparar(
        "Proyectista",
        etiquetaCatalogo(
          PROYECTISTAS,
          actual.proyectista
        ),
        etiquetaCatalogo(
          PROYECTISTAS,
          cambios.proyectista
        )
      );

      comparar(
        "Ubicación",
        etiquetaCatalogo(
          UBICACIONES_PROYECTO,
          actual.ubicacion
        ),
        etiquetaCatalogo(
          UBICACIONES_PROYECTO,
          cambios.ubicacion
        )
      );

      const etiquetasFechas = {

        fechaAgendada: "Fecha agendada",

        fechaAdmision: "Fecha de admisión",

        fechaEjecutoria: "Fecha de ejecutoria",

        fechaCumplimiento: "Fecha de cumplimiento",

      };

      Object.entries(cambios.calendario).forEach(
        ([clave, valor]) => {

          comparar(
            etiquetasFechas[clave],
            actual.calendario?.[clave],
            valor
          );

        }
      );

      if (!movimientos.length) {

        closeForm();

        return;

      }

      actualizado = actualizarProyecto(
        id,
        cambios,
        "Datos y calendario actualizados",
        movimientos.join(" | ")
      );

    } catch (err) {

      mostrarError(error, err);

      return;

    }

    closeForm();

    alGuardar?.(actualizado);

  };

}

// ============================================================
// REGRESAR PROYECTO CON OBSERVACIONES
// ============================================================

export function abrirObservacionesRevision(
  proyecto,
  alGuardar,
  alActualizar
) {

  showModal(`

    <div class="proyecto-form-shell">

      <header class="proyecto-form-header">

        <h2>Regresar proyecto</h2>

        <p>
          Expediente ${e(proyecto.expediente)}
        </p>

      </header>

      <form id="proyectoObservacionesForm">

        <section class="proyecto-form-section">

          <h3>Observaciones de la Magistrada</h3>

          <p>
            Indica las correcciones que deberá
            realizar la proyectista.
          </p>

          <label class="proyecto-field">

            <span>Observaciones *</span>

            <textarea
              name="observaciones"
              rows="6"
              placeholder="Escribe las observaciones del proyecto..."
              required
            ></textarea>

          </label>

        </section>

        <p
          class="proyecto-form-error"
          id="proyectoObservacionesError"
          role="alert"
          hidden
        ></p>

        ${accionesFormulario("Regresar proyecto")}

      </form>

    </div>

  `);

  const form = obtenerFormulario(
    "proyectoObservacionesForm"
  );

  const error = form.querySelector(
    "#proyectoObservacionesError"
  );

  configurarCancelar(form);

  form.onsubmit = event => {

    event.preventDefault();

    error.hidden = true;

    try {

      const observaciones = texto(
        form.elements.namedItem("observaciones").value
      );

      if (!observaciones) {

        throw new Error(
          "Debes capturar las observaciones."
        );

      }

      alGuardar(observaciones);

    } catch (err) {

      mostrarError(error, err);

      return;

    }

    closeForm();

    alActualizar?.();

  };

}
