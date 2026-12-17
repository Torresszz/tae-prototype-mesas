
// ============================================================
// ACLARACIONES - PROYECTOS DE LAUDO
// ============================================================

import { escapeHTML, createId } from "../../utils.js";

import {
  showModal,
  closeForm,
} from "../../forms/formHelper.js";

import {
  listarProyectos,
  obtenerProyecto,
  actualizarProyecto,
} from "./store.js";

import {
  SENTIDOS_ACLARACION,
  etiquetaCatalogo,
  existeEnCatalogo,
} from "./catalogos.js";

const e = valor => escapeHTML(String(valor ?? ""));

const lista = p =>
  Array.isArray(p.aclaraciones) ? p.aclaraciones : [];

// ============================================================
// UTILIDADES
// ============================================================

function hoy() {
  const d = new Date();

  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}

function fecha(v) {
  return v
    ? String(v).slice(0, 10).split("-").reverse().join("/")
    : "Pendiente";
}

function validarFecha(v, minimo) {

  const d = new Date(`${v}T00:00:00Z`);

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(v || "") ||
    Number.isNaN(d.getTime()) ||
    d.toISOString().slice(0, 10) !== v
  ) {
    throw new Error("Captura una fecha válida.");
  }

  if (
    v > hoy() ||
    (minimo && v < String(minimo).slice(0, 10))
  ) {
    throw new Error(
      "La fecha no puede ser futura ni anterior a la etapa previa."
    );
  }

  return v;
}

function exigirProyecto(id) {

  const p = obtenerProyecto(id);

  if (!p) {
    throw new Error("No se encontró el proyecto.");
  }

  if (!p.laudo?.fechaEmision) {
    throw new Error(
      "Primero registra la emisión del laudo."
    );
  }

  return p;
}

function exigirAclaracion(p, id) {

  const a = lista(p).find(
    x => String(x.id) === String(id)
  );

  if (!a) {
    throw new Error("No se encontró la aclaración.");
  }

  return a;
}

function guardarCambio(
  p,
  a,
  cambios,
  accion,
  detalle
) {

  return actualizarProyecto(
    p.id,
    {
      aclaraciones: lista(p).map(x =>
        String(x.id) === String(a.id)
          ? { ...x, ...cambios }
          : x
      ),
    },
    accion,
    detalle
  );

}

// ============================================================
// REGISTRAR ACLARACIÓN
// ============================================================

export function registrarAclaracion(id, datos = {}) {

  const p = exigirProyecto(id);

  const fechaSolicitud = validarFecha(
    datos.fechaSolicitud,
    p.laudo.fechaEmision
  );

  const a = {
    id: createId(),
    fechaSolicitud,
    sentido: null,
    fechaAcuerdo: null,
    fechaRemisionActuaria: null,
  };

  return actualizarProyecto(
    id,
    {
      aclaraciones: [...lista(p), a],
    },
    "Aclaración recibida",
    `Solicitud recibida el ${fecha(fechaSolicitud)}. Referencia: ${a.id}.`
  );

}

// ============================================================
// RESOLVER ACLARACIÓN Y REGISTRAR ACUERDO
// ============================================================

export function resolverAclaracion(
  id,
  aclaracionId,
  datos = {}
) {

  const p = exigirProyecto(id);

  const a = exigirAclaracion(p, aclaracionId);

  if (a.fechaAcuerdo || a.fechaRemisionActuaria) {

    throw new Error(
      "La aclaración ya fue resuelta."
    );

  }

  if (!existeEnCatalogo(
    SENTIDOS_ACLARACION,
    datos.sentido
  )) {

    throw new Error(
      "Selecciona un sentido válido."
    );

  }

  const fechaAcuerdo = validarFecha(
    datos.fechaAcuerdo,
    a.fechaSolicitud
  );

  return guardarCambio(
    p,
    a,
    {
      sentido: datos.sentido,
      fechaAcuerdo,
    },
    "Acuerdo de aclaración emitido",
    `Solicitud ${fecha(a.fechaSolicitud)} (${a.id}). ${
      etiquetaCatalogo(
        SENTIDOS_ACLARACION,
        datos.sentido
      )
    }. Acuerdo: ${fecha(fechaAcuerdo)}.`
  );

}

// ============================================================
// REMITIR ACUERDO A ACTUARÍA
// ============================================================

export function remitirAclaracion(
  id,
  aclaracionId,
  datos = {}
) {

  const p = exigirProyecto(id);

  const a = exigirAclaracion(p, aclaracionId);

  if (
    !a.fechaAcuerdo ||
    !existeEnCatalogo(
      SENTIDOS_ACLARACION,
      a.sentido
    )
  ) {

    throw new Error(
      "Primero registra el acuerdo."
    );

  }

  if (a.fechaRemisionActuaria) {

    throw new Error(
      "El acuerdo ya fue remitido."
    );

  }

  const fechaRemisionActuaria = validarFecha(
    datos.fechaRemisionActuaria,
    a.fechaAcuerdo
  );

  return guardarCambio(
    p,
    a,
    {
      fechaRemisionActuaria,
    },
    "Acuerdo de aclaración remitido a Actuaría",
    `Solicitud ${fecha(a.fechaSolicitud)} (${a.id}). Remisión: ${fecha(fechaRemisionActuaria)}.`
  );

}

// ============================================================
// ESTADOS Y COMPONENTES VISUALES
// ============================================================

function estado(a) {

  return a.fechaRemisionActuaria
    ? "remitida"
    : a.fechaAcuerdo
      ? "resuelta"
      : "pendiente";

}

function estadoHTML(a) {

  const s = estado(a);

  const etiqueta =
    s === "remitida"
      ? "Remitida"
      : s === "resuelta"
        ? "Acuerdo emitido"
        : "Pendiente de resolver";

  return `
    <span class="proyecto-status ${
      s === "remitida"
        ? "proyecto-status-actuaria"
        : "proyecto-status-pending"
    }">
      ${e(etiqueta)}
    </span>
  `;

}

function sentido(a) {

  return a.sentido
    ? etiquetaCatalogo(
        SENTIDOS_ACLARACION,
        a.sentido
      )
    : "Pendiente";

}

function campo(etiqueta, valor) {

  return `
    <div class="proyecto-detail-field">

      <span>${e(etiqueta)}</span>

      <strong>${e(valor)}</strong>

    </div>
  `;

}

function boton(accion, etiqueta, id = "") {

  return `
    <button
      type="button"
      class="mesas-primary-btn"
      data-aclaracion-accion="${e(accion)}"
      data-aclaracion-id="${e(id)}"
    >
      ${e(etiqueta)}
    </button>
  `;

}

// ============================================================
// PESTAÑA ACLARACIONES DEL EXPEDIENTE
// ============================================================

export function renderAclaracionesProyecto(p) {

  const registros = lista(p);

  return `

    <section class="proyecto-detail-section">

      <h2>Aclaraciones del laudo</h2>

      <p class="proyecto-revision-muted">

        Fecha de emisión del laudo original:

        ${e(fecha(p.laudo?.fechaEmision))}

      </p>

    </section>

    ${
      !p.laudo?.fechaEmision

        ? `
          <div class="proyecto-empty">

            <strong>Laudo sin emitir</strong>

            <p>
              Primero registra la emisión del laudo.
            </p>

          </div>
        `

        : `
          <div class="proyecto-detail-actions">

            ${boton(
              "registrar",
              "Registrar aclaración"
            )}

          </div>

          ${
            !registros.length

              ? `
                <div class="proyecto-empty">

                  <i class="fa-solid fa-folder-open"></i>

                  <strong>
                    Sin aclaraciones registradas
                  </strong>

                </div>
              `

              : ""
          }
        `
    }

    ${[...registros].reverse().map(a => `

      <section class="proyecto-detail-section">

        <div class="proyecto-revision-header">

          <h2>
            Aclaración del ${e(fecha(a.fechaSolicitud))}
          </h2>

          ${estadoHTML(a)}

        </div>

        <div class="proyecto-detail-grid">

          ${campo(
            "Fecha de solicitud",
            fecha(a.fechaSolicitud)
          )}

          ${campo(
            "Emisión del acuerdo",
            fecha(a.fechaAcuerdo)
          )}

          ${campo(
            "Sentido",
            sentido(a)
          )}

          ${campo(
            "Remisión a Actuaría",
            fecha(a.fechaRemisionActuaria)
          )}

        </div>

        <div class="proyecto-detail-actions">

          ${
            !p.laudo?.fechaEmision ||
            a.fechaRemisionActuaria

              ? ""

              : a.fechaAcuerdo

                ? boton(
                    "remitir",
                    "Remitir a Actuaría",
                    a.id
                  )

                : boton(
                    "resolver",
                    "Registrar acuerdo",
                    a.id
                  )
          }

        </div>

      </section>

    `).join("")}

  `;

}

// ============================================================
// CAMPOS DEL FORMULARIO
// ============================================================

function campoFecha(nombre, etiqueta, minimo) {

  return `
    <label class="proyecto-field">

      <span>${e(etiqueta)} *</span>

      <input
        type="date"
        name="${e(nombre)}"
        value="${hoy()}"
        max="${hoy()}"
        ${
          minimo
            ? `min="${e(String(minimo).slice(0, 10))}"`
            : ""
        }
        required
      >

    </label>
  `;

}

// ============================================================
// MODAL DE ACLARACIONES
// ============================================================

function abrirModal(
  p,
  titulo,
  campos,
  guardar,
  alActualizar
) {

  showModal(`

    <div class="proyecto-form-shell">

      <header class="proyecto-form-header">

        <h2>${e(titulo)}</h2>

        <p>Expediente ${e(p.expediente)}</p>

      </header>

      <form id="proyectoAclaracionForm">

        <section class="proyecto-form-section">

          <div class="proyecto-form-grid">

            ${campos}

          </div>

        </section>

        <p
          class="proyecto-form-error"
          id="proyectoAclaracionError"
          role="alert"
          hidden
        ></p>

        <footer class="proyecto-form-footer">

          <button
            type="button"
            class="mesas-modal-cancel"
            id="proyectoCancelarAclaracion"
          >
            Cancelar
          </button>

          <button
            type="submit"
            class="mesas-primary-btn"
          >
            Guardar
          </button>

        </footer>

      </form>

    </div>

  `);

  const form = document.getElementById(
    "proyectoAclaracionForm"
  );

  if (!form) {

    throw new Error(
      "No se encontró el formulario de aclaración."
    );

  }

  const error = form.querySelector(
    "#proyectoAclaracionError"
  );

  form.querySelector(
    "#proyectoCancelarAclaracion"
  ).onclick = () => closeForm();

  form.onsubmit = event => {

    event.preventDefault();

    error.hidden = true;

    try {

      guardar(
        Object.fromEntries(new FormData(form))
      );

    } catch (err) {

      error.textContent = err.message;

      error.hidden = false;

      return;

    }

    closeForm();

    alActualizar?.();

  };

}

// ============================================================
// EVENTOS DE LA PESTAÑA ACLARACIONES
// ============================================================

export function configurarAclaracionesProyecto(
  host,
  proyecto,
  alActualizar
) {

  host.querySelectorAll(
    "[data-aclaracion-accion]"
  ).forEach(btn => {

    btn.onclick = event => {

      event.preventDefault();

      event.stopPropagation();

      try {

        const p = exigirProyecto(proyecto.id);

        const accion = btn.dataset.aclaracionAccion;

        // REGISTRAR SOLICITUD

        if (accion === "registrar") {

          abrirModal(
            p,

            "Registrar aclaración",

            campoFecha(
              "fechaSolicitud",
              "Fecha de recepción",
              p.laudo.fechaEmision
            ),

            d => registrarAclaracion(p.id, d),

            alActualizar
          );

          return;

        }

        const a = exigirAclaracion(
          p,
          btn.dataset.aclaracionId
        );

        // REGISTRAR ACUERDO

        if (accion === "resolver") {

          abrirModal(
            p,

            "Registrar acuerdo",

            campoFecha(
              "fechaAcuerdo",
              "Fecha de emisión del acuerdo",
              a.fechaSolicitud
            ) +

            `
              <label class="proyecto-field">

                <span>Sentido *</span>

                <select name="sentido" required>

                  <option value="">
                    Selecciona...
                  </option>

                  ${SENTIDOS_ACLARACION.map(x => `

                    <option value="${e(x.clave)}">

                      ${e(x.etiqueta)}

                    </option>

                  `).join("")}

                </select>

              </label>
            `,

            d => resolverAclaracion(
              p.id,
              a.id,
              d
            ),

            alActualizar
          );

        // REMITIR A ACTUARÍA

        } else if (accion === "remitir") {

          abrirModal(
            p,

            "Remitir acuerdo a Actuaría",

            campoFecha(
              "fechaRemisionActuaria",
              "Fecha de remisión",
              a.fechaAcuerdo
            ),

            d => remitirAclaracion(
              p.id,
              a.id,
              d
            ),

            alActualizar
          );

        }

      } catch (err) {

        console.error("[Aclaraciones]", err);

        alert(err.message);

      }

    };

  });

}

// ============================================================
// LISTADO GENERAL DE ACLARACIONES
// ============================================================

function normalizar(v) {

  return String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

}

export function listarAclaraciones() {

  return listarProyectos().flatMap(p =>

    lista(p).map(a => ({
      proyecto: p,
      aclaracion: a,
    }))

  );

}

// ============================================================
// PANTALLA GENERAL - MENÚ LATERAL
// ============================================================

export function renderProyectosAclaraciones(
  alGestionar
) {

  const host = document.getElementById(
    "proyectosAclaraciones"
  );

  if (!host) return;

  const encabezado = host
    .closest(".proyecto-page")
    ?.querySelector(".proyecto-header");

  if (encabezado) {
    encabezado.hidden = false;
  }

  host.innerHTML = `

    <section class="proyecto-table-card">

      <div class="proyecto-toolbar">

        <div class="proyecto-search">

          <i class="fa-solid fa-magnifying-glass"></i>

          <input
            type="search"
            id="proyectoAclaracionBuscar"
            placeholder="Buscar expediente, actor o demandado..."
            aria-label="Buscar aclaraciones"
          >

        </div>

        <select
          id="proyectoAclaracionSentido"
          aria-label="Filtrar sentido"
        >

          <option value="">
            Todos los sentidos
          </option>

          <option value="pendiente">
            Pendiente
          </option>

          ${SENTIDOS_ACLARACION.map(x => `

            <option value="${e(x.clave)}">

              ${e(x.etiqueta)}

            </option>

          `).join("")}

        </select>

        <select
          id="proyectoAclaracionEstado"
          aria-label="Filtrar estado"
        >

          <option value="">
            Todos los estados
          </option>

          <option value="pendiente">
            Pendiente de resolver
          </option>

          <option value="resuelta">
            Acuerdo emitido
          </option>

          <option value="remitida">
            Remitida
          </option>

        </select>

      </div>

      <div class="proyecto-table-scroll">

        <table class="proyecto-table">

          <thead>

            <tr>

              <th>Expediente</th>

              <th>Actor</th>

              <th>Demandado</th>

              <th>Fecha de solicitud</th>

              <th>Emisión del acuerdo</th>

              <th>Sentido</th>

              <th>Remisión a Actuaría</th>

              <th>Estatus</th>

              <th>Acciones</th>

            </tr>

          </thead>

          <tbody id="proyectoAclaracionTabla"></tbody>

        </table>

      </div>

      <footer class="proyecto-table-footer">

        <span
          id="proyectoAclaracionConteo"
          aria-live="polite"
        ></span>

      </footer>

    </section>

  `;

  const buscar = host.querySelector(
    "#proyectoAclaracionBuscar"
  );

  const filtroSentido = host.querySelector(
    "#proyectoAclaracionSentido"
  );

  const filtroEstado = host.querySelector(
    "#proyectoAclaracionEstado"
  );

  const tabla = host.querySelector(
    "#proyectoAclaracionTabla"
  );

  const conteo = host.querySelector(
    "#proyectoAclaracionConteo"
  );

  // ========================================================
  // ACTUALIZAR TABLA
  // ========================================================

  function actualizar() {

    const todas = listarAclaraciones();

    const visibles = todas.filter(
      ({ proyecto: p, aclaracion: a }) =>

        normalizar([
          p.expediente,
          p.actor,
          p.demandado,
        ].join(" ")).includes(
          normalizar(buscar.value)
        ) &&

        (
          !filtroSentido.value ||
          (a.sentido || "pendiente") === filtroSentido.value
        ) &&

        (
          !filtroEstado.value ||
          estado(a) === filtroEstado.value
        )

    ).sort((a, b) =>

      String(
        b.aclaracion.fechaSolicitud || ""
      ).localeCompare(
        String(a.aclaracion.fechaSolicitud || "")
      )

    );

    tabla.innerHTML = visibles.length

      ? visibles.map(
          ({ proyecto: p, aclaracion: a }) => `

            <tr>

              <td>

                <strong class="proyecto-expediente">

                  ${e(p.expediente)}

                </strong>

              </td>

              <td>${e(p.actor)}</td>

              <td>${e(p.demandado)}</td>

              <td>${e(fecha(a.fechaSolicitud))}</td>

              <td>${e(fecha(a.fechaAcuerdo))}</td>

              <td>${e(sentido(a))}</td>

              <td>${e(fecha(a.fechaRemisionActuaria))}</td>

              <td>${estadoHTML(a)}</td>

              <td>

                <button
                  type="button"
                  class="proyecto-manage-btn"
                  data-gestionar-aclaracion="${e(p.id)}"
                >
                  Gestionar
                </button>

              </td>

            </tr>

          `
        ).join("")

      : `

        <tr>

          <td colspan="9">

            <div class="proyecto-table-empty">

              <strong>
                No se encontraron aclaraciones
              </strong>

              <p>
                Registra una aclaración desde el detalle
                de un expediente con laudo emitido.
              </p>

            </div>

          </td>

        </tr>

      `;

    conteo.textContent =
      `Mostrando ${visibles.length} de ${todas.length} aclaraciones`;

    tabla.querySelectorAll(
      "[data-gestionar-aclaracion]"
    ).forEach(btn => {

      btn.onclick = () => {

        alGestionar?.(
          btn.dataset.gestionarAclaracion
        );

      };

    });

  }

  buscar.oninput = actualizar;

  filtroSentido.onchange = actualizar;

  filtroEstado.onchange = actualizar;

  actualizar();

}
