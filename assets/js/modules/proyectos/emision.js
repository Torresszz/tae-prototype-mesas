
// ============================================================
// EMISIÓN Y ACTUARÍA - PROYECTOS DE LAUDO
// ============================================================

import { escapeHTML } from "../../utils.js";

import {
  showModal,
  closeForm,
} from "../../forms/formHelper.js";

import {
  obtenerProyecto,
  actualizarProyecto,
} from "./store.js";

import {
  SENTIDOS_LAUDO,
  existeEnCatalogo,
  etiquetaCatalogo,
} from "./catalogos.js";

const e = valor => escapeHTML(String(valor ?? ""));

// ============================================================
// UTILIDADES
// ============================================================

function hoy() {
  const d = new Date();

  return `${d.getFullYear()}-${String(
    d.getMonth() + 1
  ).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
}

function fecha(valor) {
  return valor
    ? String(valor).slice(0, 10).split("-").reverse().join("/")
    : "Sin registrar";
}

function validarFecha(valor, etiqueta, minimo = null) {

  const f = String(valor || "");
  const d = new Date(`${f}T00:00:00Z`);

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(f) ||
    Number.isNaN(d.getTime()) ||
    d.toISOString().slice(0, 10) !== f
  ) {
    throw new Error(`Captura una ${etiqueta} válida.`);
  }

  if (minimo && f < String(minimo).slice(0, 10)) {
    throw new Error(
      `La ${etiqueta} no puede ser anterior a la etapa previa.`
    );
  }

  if (f > hoy()) {
    throw new Error(
      `La ${etiqueta} no puede ser futura.`
    );
  }

  return f;
}

function exigirProyecto(id) {

  const proyecto = obtenerProyecto(id);

  if (!proyecto) {
    throw new Error("No se encontró el proyecto.");
  }

  if (proyecto.revision?.estado !== "revisado") {
    throw new Error(
      "Primero debes registrar la aprobación del proyecto."
    );
  }

  return proyecto;
}

// ============================================================
// REGISTRAR EMISIÓN DEL LAUDO
// ============================================================

export function registrarEmisionProyecto(id, datos = {}) {

  const proyecto = exigirProyecto(id);

  if (proyecto.laudo?.fechaEmision) {
    throw new Error("El laudo ya fue emitido.");
  }

  if (!existeEnCatalogo(SENTIDOS_LAUDO, datos.sentido)) {
    throw new Error(
      "Selecciona un sentido de laudo válido."
    );
  }

  const fechaEmision = validarFecha(
    datos.fechaEmision,
    "fecha de emisión"
  );

  return actualizarProyecto(
    id,
    {
      laudo: {
        fechaEmision,
        sentido: datos.sentido,
      },
    },

    "Laudo emitido",

    `Emisión: ${fecha(fechaEmision)}. Sentido: ${
      etiquetaCatalogo(SENTIDOS_LAUDO, datos.sentido)
    }.`
  );

}

// ============================================================
// REMITIR LAUDO A ACTUARÍA
// ============================================================

export function remitirProyectoActuaria(id, datos = {}) {

  const proyecto = exigirProyecto(id);
  const laudo = proyecto.laudo || {};

  if (!laudo.fechaEmision) {
    throw new Error(
      "Primero registra la emisión del laudo."
    );
  }

  if (laudo.fechaRemisionActuaria) {
    throw new Error(
      "La remisión ya fue registrada."
    );
  }

  const fechaRemisionActuaria = validarFecha(
    datos.fechaRemisionActuaria,
    "fecha de remisión",
    laudo.fechaEmision
  );

  return actualizarProyecto(
    id,
    {
      ubicacion: "actuaria",

      laudo: {
        fechaRemisionActuaria,
      },
    },

    "Laudo remitido a Actuaría",

    `Fecha de remisión: ${fecha(fechaRemisionActuaria)}.`
  );

}

// ============================================================
// REGISTRAR FIRMEZA
// ============================================================

export function registrarFirmezaProyecto(id, datos = {}) {

  const proyecto = exigirProyecto(id);
  const laudo = proyecto.laudo || {};

  if (!laudo.fechaEmision || !laudo.fechaRemisionActuaria) {
    throw new Error(
      "Primero registra la emisión y la remisión a Actuaría."
    );
  }

  if (laudo.firme === true) {
    throw new Error(
      "El laudo ya está registrado como firme."
    );
  }

  if (!["si", "no"].includes(datos.firme)) {
    throw new Error(
      "Selecciona si el laudo quedó firme."
    );
  }

  const firme = datos.firme === "si";

  const fechaFirmeza = firme
    ? validarFecha(
        datos.fechaFirmeza,
        "fecha de firmeza",
        laudo.fechaRemisionActuaria
      )
    : null;

  if (!firme && laudo.firme === false) {
    throw new Error(
      "El laudo ya está registrado como no firme."
    );
  }

  return actualizarProyecto(
    id,
    {
      laudo: {
        firme,
        fechaFirmeza,
      },
    },

    "Firmeza del laudo registrada",

    firme
      ? `Laudo firme desde ${fecha(fechaFirmeza)}.`
      : "Se registró que el laudo no ha quedado firme."
  );

}

// ============================================================
// COMPONENTES VISUALES
// ============================================================

function campo(etiqueta, valor) {

  return `
    <div class="proyecto-detail-field">

      <span>${e(etiqueta)}</span>

      <strong>${e(valor)}</strong>

    </div>
  `;

}

function seccion(titulo, contenido, accion = "") {

  return `
    <section class="proyecto-detail-section">

      <h2>${e(titulo)}</h2>

      <div class="proyecto-detail-grid">

        ${contenido}

      </div>

    </section>

    ${accion}
  `;

}

function boton(id, texto, icono) {

  return `
    <div class="proyecto-detail-actions">

      <button
        type="button"
        class="mesas-primary-btn"
        id="${id}"
      >

        <i class="fa-solid ${icono}"></i>

        ${e(texto)}

      </button>

    </div>
  `;

}

// ============================================================
// VISTA DE EMISIÓN Y ACTUARÍA
// ============================================================

export function renderEmisionProyecto(proyecto) {

  const laudo = proyecto.laudo || {};

  const aprobado =
    proyecto.revision?.estado === "revisado";

  const emitido =
    Boolean(laudo.fechaEmision);

  const remitido =
    Boolean(laudo.fechaRemisionActuaria);

  const firmeza =
    laudo.firme === true
      ? "Firme"
      : laudo.firme === false
        ? "No firme"
        : "Pendiente de determinar";

  return `

    ${
      !aprobado
        ? `
          <section class="proyecto-detail-section">

            <h2>Emisión pendiente de aprobación</h2>

            <p class="proyecto-revision-muted">

              Primero se debe aprobar el proyecto
              en la pestaña Revisión.

            </p>

          </section>
        `
        : ""
    }

    ${seccion(
      "Emisión del laudo",

      campo(
        "Estado",
        emitido ? "Emitido" : "Sin emitir"
      ) +

      campo(
        "Fecha de emisión",
        fecha(laudo.fechaEmision)
      ) +

      campo(
        "Sentido del laudo",
        etiquetaCatalogo(
          SENTIDOS_LAUDO,
          laudo.sentido
        )
      ),

      aprobado && !emitido
        ? boton(
            "proyectoRegistrarEmision",
            "Registrar emisión",
            "fa-file-signature"
          )
        : ""
    )}

    ${seccion(
      "Remisión a Actuaría",

      campo(
        "Estado",
        remitido
          ? "Remitido"
          : "Pendiente de remisión"
      ) +

      campo(
        "Fecha de remisión",
        fecha(laudo.fechaRemisionActuaria)
      ),

      aprobado && emitido && !remitido
        ? boton(
            "proyectoRegistrarRemision",
            "Turnar a Actuaría",
            "fa-paper-plane"
          )
        : ""
    )}

    ${seccion(
      "Firmeza del laudo",

      campo("Estado", firmeza) +

      campo(
        "Fecha de firmeza",
        fecha(laudo.fechaFirmeza)
      ),

      aprobado &&
      emitido &&
      remitido &&
      laudo.firme !== true

        ? boton(
            "proyectoRegistrarFirmeza",
            "Registrar firmeza",
            "fa-check"
          )

        : ""
    )}

  `;

}

// ============================================================
// CAMPO DE FECHA
// ============================================================

function campoFecha(
  nombre,
  etiqueta,
  minimo = null,
  obligatorio = true
) {

  return `
    <label class="proyecto-field">

      <span>
        ${e(etiqueta)} ${obligatorio ? "*" : ""}
      </span>

      <input
        type="date"
        name="${nombre}"
        value="${hoy()}"
        max="${hoy()}"
        ${
          minimo
            ? `min="${e(String(minimo).slice(0, 10))}"`
            : ""
        }
        ${obligatorio ? "required" : ""}
      >

    </label>
  `;

}

// ============================================================
// MODAL GLOBAL
// ============================================================

function abrirModalEtapa(
  proyecto,
  titulo,
  descripcion,
  campos,
  textoBoton,
  guardar,
  alActualizar,
  preparar = null
) {

  showModal(`

    <div class="proyecto-form-shell">

      <header class="proyecto-form-header">

        <h2>${e(titulo)}</h2>

        <p>
          Expediente ${e(proyecto.expediente)}
        </p>

      </header>

      <form id="proyectoEmisionForm">

        <section class="proyecto-form-section">

          <h3>${e(titulo)}</h3>

          <p>${e(descripcion)}</p>

          <div class="proyecto-form-grid">

            ${campos}

          </div>

        </section>

        <p
          class="proyecto-form-error"
          id="proyectoEmisionError"
          role="alert"
          hidden
        ></p>

        <footer class="proyecto-form-footer">

          <button
            type="button"
            class="mesas-modal-cancel"
            id="proyectoCancelarEmision"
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

      </form>

    </div>

  `);

  const form = document.getElementById(
    "proyectoEmisionForm"
  );

  if (!form) {
    throw new Error(
      "No se encontró el formulario en el modal global."
    );
  }

  const error = form.querySelector(
    "#proyectoEmisionError"
  );

  form.querySelector(
    "#proyectoCancelarEmision"
  ).onclick = () => closeForm();

  preparar?.(form);

  form.onsubmit = event => {

    event.preventDefault();

    error.hidden = true;

    try {

      guardar(
        proyecto.id,
        Object.fromEntries(new FormData(form))
      );

    } catch (err) {

      error.textContent =
        err.message || "No se pudieron guardar los datos.";

      error.hidden = false;

      return;

    }

    closeForm();

    alActualizar?.();

  };

}

// ============================================================
// CONFIGURAR EVENTOS
// ============================================================

export function configurarEmisionProyecto(
  host,
  proyecto,
  alActualizar
) {

  if (!host || !proyecto) return;

  function conectar(id, abrir) {

    const btn = host.querySelector(`#${id}`);

    if (!btn) return;

    btn.onclick = event => {

      event.preventDefault();
      event.stopPropagation();

      try {

        const actual = exigirProyecto(proyecto.id);

        abrir(actual);

      } catch (err) {

        console.error("[Proyectos]", err);

        alert(err.message);

      }

    };

  }

  // ========================================================
  // REGISTRAR EMISIÓN
  // ========================================================

  conectar("proyectoRegistrarEmision", actual => {

    abrirModalEtapa(

      actual,

      "Registrar emisión",

      "Registra la fecha y el sentido del laudo una vez emitido e impreso.",

      campoFecha(
        "fechaEmision",
        "Fecha de emisión"
      ) +

      `
        <label class="proyecto-field">

          <span>Sentido del laudo *</span>

          <select name="sentido" required>

            <option value="">Selecciona...</option>

            ${SENTIDOS_LAUDO.map(item => `

              <option value="${e(item.clave)}">

                ${e(item.etiqueta)}

              </option>

            `).join("")}

          </select>

        </label>
      `,

      "Guardar emisión",

      registrarEmisionProyecto,

      alActualizar

    );

  });

  // ========================================================
  // TURNAR A ACTUARÍA
  // ========================================================

  conectar("proyectoRegistrarRemision", actual => {

    abrirModalEtapa(

      actual,

      "Turnar a Actuaría",

      "Confirma la fecha en la que se remitió el laudo a Actuaría.",

      campoFecha(
        "fechaRemisionActuaria",
        "Fecha de remisión",
        actual.laudo.fechaEmision
      ),

      "Registrar remisión",

      remitirProyectoActuaria,

      alActualizar

    );

  });

  // ========================================================
  // REGISTRAR FIRMEZA
  // ========================================================

  conectar("proyectoRegistrarFirmeza", actual => {

    abrirModalEtapa(

      actual,

      "Registrar firmeza",

      "Indica si el laudo quedó firme. Si aún no es firme, puedes actualizarlo posteriormente.",

      `
        <label class="proyecto-field">

          <span>¿El laudo quedó firme? *</span>

          <select name="firme" required>

            <option value="">Selecciona...</option>

            <option value="si">Sí, firme</option>

            <option value="no">No firme</option>

          </select>

        </label>

        <div id="proyectoCampoFirmeza" hidden>

          ${campoFecha(
            "fechaFirmeza",
            "Fecha de firmeza",
            actual.laudo.fechaRemisionActuaria
          )}

        </div>
      `,

      "Guardar firmeza",

      registrarFirmezaProyecto,

      alActualizar,

      form => {

        const select = form.elements.namedItem("firme");

        const input = form.elements.namedItem(
          "fechaFirmeza"
        );

        const contenedor = form.querySelector(
          "#proyectoCampoFirmeza"
        );

        const actualizar = () => {

          const visible = select.value === "si";

          contenedor.hidden = !visible;

          input.disabled = !visible;

          input.required = visible;

        };

        select.onchange = actualizar;

        actualizar();

      }

    );

  });

}
