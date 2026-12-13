// ============================================================
// GESTIÓN DE CUMPLIMIENTOS - AMPAROS INDIRECTOS
// ============================================================

import { getSession } from "../../auth.js";

import { escapeHTML, formatDateTime } from "../../utils.js";

import {
  KEYS,
  obtenerDetalleAmparo,
  crearRegistro,
  actualizarRegistro,
  registrarMovimiento,
  mismoId,
  ahoraISO,
  nombreUsuario,
} from "./store.js";

import {
  RESULTADOS_CUMPLIMIENTO,
  existeEnCatalogo,
  etiquetaCatalogo,
} from "./catalogos.js";

import {
  obtenerResolucionActual,
  validarTransicionCumplimiento,
  expedienteLocalizado,
} from "./estados.js";

import { cumplirPlazo } from "./plazos.js";

import {
  renderConsultaPlantillasCumplimientos,
} from "./plantillasIndirectos.js";

import { visualizarDocumento, descargarDocumento } from "./documentos.js";

const e = escapeHTML;

const MAX_ARCHIVO = 2 * 1024 * 1024;

const FORMATOS = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

// ============================================================
// UTILIDADES Y VALIDACIONES
// ============================================================

function texto(valor) {
  return String(valor ?? "").trim();
}

function exigirPermiso() {
  if (getSession()?.rol !== "amparos-indirectos") {
    throw new Error("No tienes permiso para realizar esta acción.");
  }
}

function permiteGestion(detalle) {
  return Boolean(
    detalle &&
    !detalle.amparo.archivadoEn &&
    obtenerResolucionActual(detalle.resoluciones)?.resultado ===
      "ampara-protege",
  );
}

function obtenerContexto(amparoId, cumplimientoId) {
  exigirPermiso();

  const detalle = obtenerDetalleAmparo(amparoId);

  if (!permiteGestion(detalle)) {
    throw new Error("El amparo no permite gestionar cumplimientos.");
  }

  const cumplimiento = detalle.cumplimientos.find((item) =>
    mismoId(item.id, cumplimientoId),
  );

  if (!cumplimiento) {
    throw new Error("No se encontró el requerimiento.");
  }

  return { detalle, cumplimiento };
}

function validarTransicion(cumplimiento, siguiente) {
  const validacion = validarTransicionCumplimiento(
    cumplimiento.estado,
    siguiente,
  );

  if (!validacion.ok) {
    throw new Error(validacion.error);
  }
}

function validarFecha(valor, minimo = null) {
  if (!valor) {
    throw new Error("Captura la fecha y hora.");
  }

  const fecha = new Date(valor);

  if (Number.isNaN(fecha.getTime()) || fecha.getTime() > Date.now()) {
    throw new Error("La fecha indicada no es válida.");
  }

  if (minimo && fecha < new Date(minimo)) {
    throw new Error(
      "La fecha no puede ser anterior a la actuación correspondiente.",
    );
  }

  return fecha.toISOString();
}

// ============================================================
// RESPALDO DE OPERACIONES
// ============================================================

function ejecutarOperacion(operacion) {
  const respaldo = [
    KEYS.cumplimientos,
    KEYS.documentos,
    KEYS.plazos,
    KEYS.bitacora,
  ].map((clave) => ({
    clave,
    valor: localStorage.getItem(clave),
  }));

  try {
    return operacion();
  } catch (error) {
    [...respaldo].reverse().forEach(({ clave, valor }) => {
      try {
        if (valor === null) {
          localStorage.removeItem(clave);
        } else {
          localStorage.setItem(clave, valor);
        }
      } catch (err) {
        console.error(err);
      }
    });

    if (error.name === "QuotaExceededError") {
      throw new Error("No hay suficiente espacio para guardar el documento.");
    }

    throw error;
  }
}

// ============================================================
// LEER DOCUMENTO
// ============================================================

async function leerArchivo(archivo) {
  if (!(archivo instanceof File) || !archivo.size) {
    throw new Error("Selecciona un documento válido.");
  }

  const extension = archivo.name.split(".").pop().toLowerCase();

  if (!Object.hasOwn(FORMATOS, extension)) {
    throw new Error("Solo se permiten archivos PDF, DOC y DOCX.");
  }

  if (archivo.size > MAX_ARCHIVO) {
    throw new Error("El documento no puede superar los 2 MB.");
  }

  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);

    reader.onerror = () => reject(new Error("No se pudo leer el documento."));

    reader.readAsDataURL(archivo);
  });

  return {
    nombre: archivo.name,
    extension,
    mimeType: FORMATOS[extension],
    tamano: archivo.size,
    dataUrl,
  };
}

function obtenerDocumentoActual(detalle, cumplimiento) {
  return (
    detalle.documentos.find(
      (item) =>
        mismoId(item.id, cumplimiento.documentoId) &&
        mismoId(item.cumplimientoId, cumplimiento.id) &&
        item.dataUrl,
    ) || null
  );
}

// ============================================================
// ADJUNTAR DOCUMENTO DE CUMPLIMIENTO
// ============================================================

export async function adjuntarDocumentoCumplimiento(
  amparoId,
  cumplimientoId,
  archivo,
) {
  exigirPermiso();

  const datosArchivo = await leerArchivo(archivo);

  const { cumplimiento } = obtenerContexto(amparoId, cumplimientoId);

  if (cumplimiento.estado !== "en-preparacion") {
    throw new Error("Primero debes preparar el cumplimiento.");
  }

  if (!texto(cumplimiento.accionRealizada)) {
    throw new Error("Registra la acción realizada.");
  }

  return ejecutarOperacion(() => {
    const documento = crearRegistro("documentos", {
      amparoId,
      cumplimientoId,

      informeId: null,

      etapa: "cumplimientos",

      tipo: "cumplimiento",

      version: "borrador",

      ...datosArchivo,

      reemplazaDocumentoId: cumplimiento.documentoId || null,
    });

    actualizarRegistro("cumplimientos", cumplimientoId, {
      documentoId: documento.id,
    });

    registrarMovimiento(
      amparoId,
      cumplimiento.documentoId
        ? "Documento de cumplimiento sustituido"
        : "Documento de cumplimiento adjuntado",
      documento.nombre,
      {
        cumplimientoId,
        documentoId: documento.id,
      },
    );

    return documento;
  });
}

// ============================================================
// ENVIAR CUMPLIMIENTO A FIRMA
// ============================================================

export function enviarCumplimientoAFirma(amparoId, cumplimientoId) {
  const { detalle, cumplimiento } = obtenerContexto(amparoId, cumplimientoId);

  validarTransicion(cumplimiento, "en-firma");

  if (!texto(cumplimiento.accionRealizada)) {
    throw new Error("Registra la acción realizada.");
  }

  if (!expedienteLocalizado(detalle.localizaciones, cumplimientoId)) {
    throw new Error(
      "Primero debes localizar el expediente de este requerimiento.",
    );
  }

  const documento = obtenerDocumentoActual(detalle, cumplimiento);

  if (!documento) {
    throw new Error("Adjunta el documento de cumplimiento.");
  }

  return ejecutarOperacion(() => {
    const actualizado = actualizarRegistro("cumplimientos", cumplimientoId, {
      estado: "en-firma",

      documentoEnviadoId: documento.id,

      enviadoFirmaEn: ahoraISO(),

      enviadoFirmaPor: nombreUsuario(),
    });

    registrarMovimiento(
      amparoId,
      "Cumplimiento enviado a firma",
      "Solicitud de firma registrada en el prototipo.",
      {
        cumplimientoId,
        documentoId: documento.id,
      },
    );

    return actualizado;
  });
}

// ============================================================
// REGISTRAR RECEPCIÓN DEL DOCUMENTO FIRMADO
// Integración externa temporal.
// ============================================================

export async function registrarCumplimientoFirmado(
  amparoId,
  cumplimientoId,
  datos,
  archivo,
) {
  exigirPermiso();

  const datosArchivo = await leerArchivo(archivo);

  const { detalle, cumplimiento } = obtenerContexto(amparoId, cumplimientoId);

  validarTransicion(cumplimiento, "firmado");

  const documentoEnviado = detalle.documentos.find(
    (item) =>
      mismoId(item.id, cumplimiento.documentoEnviadoId) &&
      mismoId(item.cumplimientoId, cumplimientoId) &&
      item.dataUrl,
  );

  if (!documentoEnviado) {
    throw new Error("No se encontró el documento enviado a firma.");
  }

  const firmadoPor = texto(datos.firmadoPor);

  if (!firmadoPor) {
    throw new Error("Indica quién firmó el documento.");
  }

  const fechaFirma = validarFecha(
    datos.fechaFirma,
    cumplimiento.fechaRequerimiento,
  );

  return ejecutarOperacion(() => {
    const documento = crearRegistro("documentos", {
      amparoId,
      cumplimientoId,

      informeId: null,

      etapa: "cumplimientos",

      tipo: "cumplimiento",

      version: "firmado",

      ...datosArchivo,

      reemplazaDocumentoId: cumplimiento.documentoId,
    });

    const actualizado = actualizarRegistro("cumplimientos", cumplimientoId, {
      estado: "firmado",

      documentoId: documento.id,

      documentoFirmadoId: documento.id,

      fechaFirma,

      firmadoPor,

      origenFirma: "externa",
    });

    registrarMovimiento(
      amparoId,
      "Recepción de cumplimiento firmado",
      `Documento firmado externamente por ${firmadoPor}.`,
      {
        cumplimientoId,
        documentoId: documento.id,
      },
    );

    return actualizado;
  });
}

// ============================================================
// REGISTRAR PRESENTACIÓN ANTE EL JUZGADO
// ============================================================

export function presentarCumplimiento(amparoId, cumplimientoId, datos) {
  const { detalle, cumplimiento } = obtenerContexto(amparoId, cumplimientoId);

  validarTransicion(cumplimiento, "presentado");

  const documento = obtenerDocumentoActual(detalle, cumplimiento);

  if (!documento || !mismoId(documento.id, cumplimiento.documentoFirmadoId)) {
    throw new Error("Falta el documento firmado.");
  }

  const fechaPresentacion = validarFecha(
    datos.fechaPresentacion,
    cumplimiento.fechaFirma,
  );

  const referencia = texto(datos.referencia);

  const plazo = detalle.plazos.find(
    (item) =>
      mismoId(item.cumplimientoId, cumplimientoId) &&
      item.tipo === "cumplimiento" &&
      !["cumplido", "sin-efecto"].includes(item.estado),
  );

  if (!plazo) {
    throw new Error("No se encontró el plazo activo del requerimiento.");
  }

  return ejecutarOperacion(() => {
    const actualizado = actualizarRegistro("cumplimientos", cumplimientoId, {
      estado: "presentado",

      fechaPresentacion,

      referenciaPresentacion: referencia,

      presentadoPor: nombreUsuario(),
    });

    // Cerrar únicamente el plazo de este requerimiento.

    cumplirPlazo(plazo.id, fechaPresentacion);

    registrarMovimiento(
      amparoId,
      "Cumplimiento presentado",
      referencia || "Presentación ante el juzgado registrada.",
      {
        cumplimientoId,
        plazoId: plazo.id,
      },
    );

    return actualizado;
  });
}

// ============================================================
// REGISTRAR RESULTADO DEL JUZGADO
// ============================================================

export function registrarResultadoCumplimiento(
  amparoId,
  cumplimientoId,
  datos,
) {
  const { cumplimiento } = obtenerContexto(amparoId, cumplimientoId);

  const resultado = texto(datos.resultado);

  if (!existeEnCatalogo(RESULTADOS_CUMPLIMIENTO, resultado)) {
    throw new Error("Selecciona un resultado válido.");
  }

  validarTransicion(cumplimiento, resultado);

  const fechaResultado = validarFecha(
    datos.fechaResultado,
    cumplimiento.fechaPresentacion,
  );

  const oficioResultado = texto(datos.oficioResultado);

  const observacionesResultado = texto(datos.observaciones);

  return ejecutarOperacion(() => {
    const actualizado = actualizarRegistro("cumplimientos", cumplimientoId, {
      estado: resultado,

      resultado,

      fechaResultado,

      oficioResultado,

      observacionesResultado,
    });

    registrarMovimiento(
      amparoId,
      "Resultado de cumplimiento registrado",
      etiquetaCatalogo(RESULTADOS_CUMPLIMIENTO, resultado),
      {
        cumplimientoId,
        resultado,
      },
    );

    return actualizado;
  });
}
// ============================================================
// COMPONENTES VISUALES
// ============================================================

function campo(etiqueta, valor) {
  return `
    <div class="ai-detail-field">
      <span>${e(etiqueta)}</span>
      <strong>${e(valor || "—")}</strong>
    </div>
  `;
}

function formulario(cumplimiento, accion, contenido, boton) {
  return `
    <form
      class="ai-local-form ai-gestion-form"
      data-ai-gestion-form="${e(accion)}"
      data-cumplimiento-id="${e(cumplimiento.id)}"
    >

      ${contenido}

      <p class="ai-informe-error" role="alert" hidden></p>

      <div class="ai-local-actions">

        <button type="submit" class="mesas-primary-btn">
          <i class="fa-solid fa-floppy-disk"></i>
          ${e(boton)}
        </button>

      </div>

    </form>
  `;
}

function campoArchivo() {
  return `
    <label class="ai-local-field">

      <span>Documento PDF, DOC o DOCX *</span>

      <input
        type="file"
        name="archivo"
        accept=".pdf,.doc,.docx"
        required
      >

      <small>Máximo 2 MB.</small>

    </label>
  `;
}

function campoFecha(nombre, etiqueta) {
  return `
    <label class="ai-local-field">

      <span>${e(etiqueta)} *</span>

      <input
        type="datetime-local"
        name="${e(nombre)}"
        required
      >

    </label>
  `;
}

function campoTexto(nombre, etiqueta, obligatorio = false) {
  return `
    <label class="ai-local-field">

      <span>
        ${e(etiqueta)}${obligatorio ? " *" : ""}
      </span>

      <input
        type="text"
        name="${e(nombre)}"
        ${obligatorio ? "required" : ""}
      >

    </label>
  `;
}

// ============================================================
// MOSTRAR DOCUMENTO ACTUAL
// ============================================================

function renderDocumento(detalle, cumplimiento) {
  const documento = obtenerDocumentoActual(detalle, cumplimiento);

  if (!documento) {
    return `
      <div class="ai-local-notice">
        No hay documento adjuntado.
      </div>
    `;
  }

  return `
    <div class="ai-gestion-documento">

      <i class="fa-solid ${
        documento.extension === "pdf" ? "fa-file-pdf" : "fa-file-word"
      }"></i>

      <div>

        <strong>${e(documento.nombre)}</strong>

        <small>
          ${
            documento.version === "firmado"
              ? "Documento firmado"
              : "Documento de cumplimiento"
          }
        </small>

      </div>

      ${
        documento.extension === "pdf"
          ? `
        <button
          type="button"
          class="mesas-secondary-btn"
          data-ai-gestion-documento="ver"
          data-documento-id="${e(documento.id)}"
        >
          <i class="fa-solid fa-eye"></i>
          Ver
        </button>
      `
          : ""
      }

      <button
        type="button"
        class="mesas-secondary-btn"
        data-ai-gestion-documento="descargar"
        data-documento-id="${e(documento.id)}"
      >
        <i class="fa-solid fa-download"></i>
        Descargar
      </button>

    </div>
  `;
}

// ============================================================
// ACCIONES SEGÚN EL ESTADO
// ============================================================

function renderAcciones(detalle, cumplimiento) {
  if (!permiteGestion(detalle)) {
    return "";
  }

  const estado = cumplimiento.estado;

  const documento = obtenerDocumentoActual(detalle, cumplimiento);

  // PENDIENTE DE PREPARACIÓN

  if (estado === "pendiente") {
    return `
      <div class="ai-local-notice">
        Guarda la preparación del cumplimiento
        para continuar con su documentación.
      </div>
    `;
  }

  // ADJUNTAR Y ENVIAR A FIRMA

  if (estado === "en-preparacion") {
    const localizado = expedienteLocalizado(
      detalle.localizaciones,
      cumplimiento.id,
    );

    const puedeEnviar = Boolean(
      documento && localizado && texto(cumplimiento.accionRealizada),
    );

    return `
      <details class="ai-cumplimiento-details">

        <summary>
          <i class="fa-solid fa-paperclip"></i>
          ${documento ? "Sustituir documento" : "Adjuntar documento"}
        </summary>

        ${formulario(
          cumplimiento,
          "adjuntar",
          campoArchivo(),
          "Guardar documento",
        )}

      </details>

      <button
        type="button"
        class="mesas-primary-btn"
        data-ai-enviar-cumplimiento="${e(cumplimiento.id)}"
        ${puedeEnviar ? "" : "disabled"}
      >

        <i class="fa-solid fa-paper-plane"></i>

        Enviar a firma

      </button>

      ${
        !puedeEnviar
          ? `
        <small class="ai-gestion-ayuda">
          Debes localizar el expediente, registrar
          la acción realizada y adjuntar el documento.
        </small>
      `
          : ""
      }
    `;
  }

  // ESPERANDO DOCUMENTO FIRMADO

  if (estado === "en-firma") {
    return `
      <div class="ai-local-notice warning">

        <strong>Pendiente de firma</strong>

        <p>
          La integración con Presidencia todavía no
          está habilitada.
        </p>

      </div>

      <details class="ai-cumplimiento-details">

        <summary>
          <i class="fa-solid fa-file-signature"></i>
          Registrar recepción de documento firmado
        </summary>

        ${formulario(
          cumplimiento,
          "firmado",
          `
            <div class="ai-local-notice">
              Registra únicamente un documento que
              ya haya sido firmado externamente.
              Esta acción no genera una firma.
            </div>

            ${campoTexto("firmadoPor", "Firmado por", true)}

            ${campoFecha("fechaFirma", "Fecha de firma")}

            ${campoArchivo()}
          `,
          "Registrar documento firmado",
        )}

      </details>
    `;
  }

  // DOCUMENTO FIRMADO

  if (estado === "firmado") {
    return `
      <div class="ai-local-notice success">
        Documento firmado registrado.
      </div>

      <details class="ai-cumplimiento-details">

        <summary>
          <i class="fa-solid fa-paper-plane"></i>
          Registrar presentación ante el juzgado
        </summary>

        ${formulario(
          cumplimiento,
          "presentar",
          `
            ${campoFecha("fechaPresentacion", "Fecha de presentación")}

            ${campoTexto("referencia", "Referencia o número de acuse")}

            <div class="ai-local-notice">
              Al registrar la presentación se
              cerrará el plazo de este requerimiento.
            </div>
          `,
          "Confirmar presentación",
        )}

      </details>
    `;
  }

  // ESPERANDO RESPUESTA DEL JUZGADO

  if (estado === "presentado") {
    return `
      <div class="ai-local-notice success">

        Cumplimiento presentado.

        Pendiente de resolución del juzgado.

      </div>

      <details class="ai-cumplimiento-details">

        <summary>
          <i class="fa-solid fa-scale-balanced"></i>
          Registrar resultado del juzgado
        </summary>

        ${formulario(
          cumplimiento,
          "resultado",
          `
            <label class="ai-local-field">

              <span>Resultado *</span>

              <select name="resultado" required>

                <option value="">
                  Selecciona...
                </option>

                ${RESULTADOS_CUMPLIMIENTO.map(
                  (item) => `
                  <option value="${e(item.clave)}">
                    ${e(item.etiqueta)}
                  </option>
                `,
                ).join("")}

              </select>

            </label>

            ${campoFecha("fechaResultado", "Fecha de notificación")}

            ${campoTexto("oficioResultado", "Número de oficio")}

            <label class="ai-local-field">

              <span>Observaciones</span>

              <textarea
                name="observaciones"
                rows="3"
              ></textarea>

            </label>
          `,
          "Registrar resultado",
        )}

      </details>
    `;
  }

  // EN VÍAS DE CUMPLIMIENTO

  if (estado === "en-vias") {
    return `
      <div class="ai-local-notice warning">

        <strong>En vías de cumplimiento</strong>

        <p>
          Este requerimiento conserva su historial.
          Los requerimientos posteriores deberán
          recibirse desde Oficialía.
        </p>

      </div>
    `;
  }

  // CUMPLIDO

  if (estado === "cumplido") {
    return `
      <div class="ai-local-notice success">

        <strong>
          <i class="fa-solid fa-circle-check"></i>
          Cumplimiento concluido
        </strong>

        <p>
          El juzgado determinó que se atendió
          el requerimiento.
        </p>

      </div>
    `;
  }

  return "";
}
// ============================================================
// APARTADO DE PLANTILLAS
// ============================================================

function renderApartadoPlantillas(detalle, cumplimiento) {
  if (!permiteGestion(detalle)) {
    return "";
  }

  if (!["pendiente", "en-preparacion"].includes(cumplimiento.estado)) {
    return "";
  }

  return `
    <details
      class="ai-cumplimiento-details"
      data-ai-plantillas-cumplimiento
      name="ai-plantillas-cumplimiento"
    >

      <summary>
        <i class="fa-solid fa-folder-open"></i>
        Plantillas de cumplimiento
      </summary>

      <div data-ai-plantillas-slot></div>

    </details>
  `;
}
// ============================================================
// PANEL DE GESTIÓN
// ============================================================

export function renderGestionCumplimiento(detalle, cumplimiento) {
  return `
    <section class="ai-gestion-cumplimiento">

      <h3>
        Documentación y seguimiento
      </h3>

      ${renderDocumento(detalle, cumplimiento)}

      ${
        cumplimiento.fechaFirma ||
        cumplimiento.fechaPresentacion ||
        cumplimiento.fechaResultado
          ? `

        <div class="ai-detail-grid">

          ${
            cumplimiento.fechaFirma
              ? campo("Fecha de firma", formatDateTime(cumplimiento.fechaFirma))
              : ""
          }

          ${
            cumplimiento.firmadoPor
              ? campo("Firmado por", cumplimiento.firmadoPor)
              : ""
          }

          ${
            cumplimiento.fechaPresentacion
              ? campo(
                  "Fecha de presentación",
                  formatDateTime(cumplimiento.fechaPresentacion),
                )
              : ""
          }

          ${
            cumplimiento.referenciaPresentacion
              ? campo(
                  "Referencia de presentación",
                  cumplimiento.referenciaPresentacion,
                )
              : ""
          }

          ${
            cumplimiento.fechaResultado
              ? campo(
                  "Fecha del resultado",
                  formatDateTime(cumplimiento.fechaResultado),
                )
              : ""
          }

          ${
            cumplimiento.oficioResultado
              ? campo("Oficio del resultado", cumplimiento.oficioResultado)
              : ""
          }

          ${
            cumplimiento.observacionesResultado
              ? campo(
                  "Observaciones del resultado",
                  cumplimiento.observacionesResultado,
                )
              : ""
          }

        </div>

      `
          : ""
      }

      ${renderApartadoPlantillas(detalle, cumplimiento)}

${renderAcciones(detalle, cumplimiento)}

</section>
  `;
}

// ============================================================
// CONFIGURAR EVENTOS
// ============================================================

export function configurarGestionCumplimientos(host, detalle, alGuardar) {
  // VISUALIZAR Y DESCARGAR

      // ==========================================================
  // CONSULTAR PLANTILLAS DE CUMPLIMIENTO
  // ==========================================================

  host.querySelectorAll(
    "[data-ai-plantillas-cumplimiento]"
  ).forEach(apartado => {

    const cargarPlantillas = () => {

      const contenedor = apartado.querySelector(
        "[data-ai-plantillas-slot]"
      );

      renderConsultaPlantillasCumplimientos(
        contenedor
      );

    };

    apartado.ontoggle = () => {

      if (apartado.open) {
        cargarPlantillas();
      }

    };

    if (apartado.open) {
      cargarPlantillas();
    }

  });

  // ENVIAR A FIRMA

  host.querySelectorAll("[data-ai-enviar-cumplimiento]").forEach((btn) => {
    btn.onclick = () => {
      const confirmado = window.confirm(
        "¿Deseas registrar el envío a firma?\n\n" +
          "El documento quedará bloqueado para edición.",
      );

      if (!confirmado) return;

      const id = btn.dataset.aiEnviarCumplimiento;

      try {
        enviarCumplimientoAFirma(detalle.amparo.id, id);
      } catch (error) {
        alert(error.message);

        return;
      }

      alGuardar?.(id);
    };
  });

  // FORMULARIOS

  host.querySelectorAll("[data-ai-gestion-form]").forEach((form) => {
    form.onsubmit = async (event) => {
      event.preventDefault();

      const error = form.querySelector(".ai-informe-error");

      const boton = form.querySelector('button[type="submit"]');

      const contenidoBoton = boton.innerHTML;

      const datos = Object.fromEntries(new FormData(form));

      const id = form.dataset.cumplimientoId;

      const accion = form.dataset.aiGestionForm;

      error.hidden = true;

      if (
        ["firmado", "presentar", "resultado"].includes(accion) &&
        !window.confirm(
          "¿Confirmas que los datos corresponden " +
            "a la actuación o documento recibido?",
        )
      ) {
        return;
      }

      boton.disabled = true;

      boton.textContent = "Guardando...";

      try {
        switch (accion) {
          case "adjuntar":
            await adjuntarDocumentoCumplimiento(
              detalle.amparo.id,
              id,
              datos.archivo,
            );

            break;

          case "firmado":
            await registrarCumplimientoFirmado(
              detalle.amparo.id,
              id,
              datos,
              datos.archivo,
            );

            break;

          case "presentar":
            presentarCumplimiento(detalle.amparo.id, id, datos);

            break;

          case "resultado":
            registrarResultadoCumplimiento(detalle.amparo.id, id, datos);

            break;
        }
      } catch (err) {
        error.textContent = err.message || "No se pudo guardar la información.";

        error.hidden = false;

        return;
      } finally {
        boton.disabled = false;

        boton.innerHTML = contenidoBoton;
      }

      if (form.isConnected) {
        alGuardar?.(id);
      }
    };
  });
}
