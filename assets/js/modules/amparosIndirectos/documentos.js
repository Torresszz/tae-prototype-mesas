// ============================================================
// DOCUMENTOS - AMPAROS INDIRECTOS
// assets/js/modules/amparosIndirectos/documentos.js
// ============================================================

import { getSession } from "../../auth.js";

import { getData, saveData } from "../../storage.js";

import {
  escapeHTML,
  formatDateTime,
} from "../../utils.js";

import {
  KEYS,
  obtenerDetalleAmparo,
  crearRegistro,
  actualizarRegistro,
  registrarMovimiento,
  mismoId,
} from "./store.js";

import {
  TIPOS_INFORME,
  etiquetaCatalogo,
} from "./catalogos.js";

import {
  obtenerResolucionActual,
} from "./estados.js";

const e = escapeHTML;

const MAX_ARCHIVO = 2 * 1024 * 1024;

const FORMATOS = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

// ============================================================
// UTILIDADES
// ============================================================

function exigirPermiso() {
  if (getSession()?.rol !== "amparos-indirectos") {
    throw new Error(
      "No tienes permiso para gestionar documentos."
    );
  }
}

function extension(nombre) {
  return String(nombre || "")
    .split(".")
    .pop()
    .toLowerCase();
}

function tamanoArchivo(bytes) {
  return bytes >= 1024 * 1024
    ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
    : `${(bytes / 1024).toFixed(1)} KB`;
}

function leerArchivo(archivo) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);

    reader.onerror = () =>
      reject(new Error("No se pudo leer el archivo."));

    reader.readAsDataURL(archivo);
  });
}

function puedeAdjuntar(detalle, informe) {
  return Boolean(
    detalle &&
    informe &&
    informe.estado === "borrador" &&
    !detalle.amparo.archivadoEn &&
    !obtenerResolucionActual(detalle.resoluciones)
  );
}

// ============================================================
// RESPALDO DE ALMACENAMIENTO
// ============================================================

function crearRespaldo() {
  const claves = [
    KEYS.documentos,
    KEYS.informes,
    KEYS.bitacora,
  ];

  if (claves.some(clave => !clave)) {
    throw new Error(
      "Falta configurar el almacenamiento de documentos."
    );
  }

  return claves.map(clave => ({
    clave,
    valor: localStorage.getItem(clave),
  }));
}

function restaurarRespaldo(respaldo) {
  [...respaldo].reverse().forEach(({ clave, valor }) => {
    try {
      if (valor === null) {
        localStorage.removeItem(clave);
      } else {
        localStorage.setItem(clave, valor);
      }
    } catch (error) {
      console.error(
        "Error restaurando almacenamiento:",
        error
      );
    }
  });
}

// ============================================================
// ADJUNTAR DOCUMENTO
// ============================================================

export async function adjuntarDocumentoInforme(
  amparoId,
  informeId,
  archivo
) {
  exigirPermiso();

  if (!(archivo instanceof File) || !archivo.size) {
    throw new Error("Selecciona un archivo válido.");
  }

  const ext = extension(archivo.name);

  if (!Object.hasOwn(FORMATOS, ext)) {
    throw new Error(
      "Solo se permiten archivos PDF, DOC y DOCX."
    );
  }

  if (archivo.size > MAX_ARCHIVO) {
    throw new Error(
      "El archivo no puede superar los 2 MB."
    );
  }

  const dataUrl = await leerArchivo(archivo);

  exigirPermiso();

  const detalle = obtenerDetalleAmparo(amparoId);

  const informe = detalle?.informes.find(
    item => mismoId(item.id, informeId)
  );

  if (!puedeAdjuntar(detalle, informe)) {
    throw new Error(
      "El informe no está disponible para edición."
    );
  }

  const anteriorId = informe.documentoId || null;

  const respaldo = crearRespaldo();

  try {

    const documento = crearRegistro("documentos", {
      amparoId: detalle.amparo.id,
      informeId: informe.id,
      cumplimientoId: null,

      etapa: "informes",
      tipo: "informe",
      tipoInforme: informe.tipo,

      nombre: archivo.name,
      extension: ext,
      mimeType: FORMATOS[ext],
      tamano: archivo.size,
      dataUrl,

      reemplazaDocumentoId: anteriorId,
    });

    actualizarRegistro("informes", informe.id, {
      documentoId: documento.id,
    });

    registrarMovimiento(
      amparoId,

      anteriorId
        ? "Documento del informe sustituido"
        : "Documento del informe adjuntado",

      `${etiquetaCatalogo(
        TIPOS_INFORME,
        informe.tipo
      )}: ${archivo.name}`,

      {
        documentoId: documento.id,
        informeId: informe.id,
        documentoAnteriorId: anteriorId,
      }
    );

    return documento;

  } catch (error) {

    restaurarRespaldo(respaldo);

    if (error.name === "QuotaExceededError") {
      throw new Error(
        "No hay suficiente espacio de almacenamiento. " +
        "Elimina algún documento anterior o utiliza un archivo más pequeño."
      );
    }

    throw error;
  }
}

// ============================================================
// VISUALIZAR Y DESCARGAR DOCUMENTOS
// ============================================================

function abrirArchivo(
  amparoId,
  documentoId,
  visualizar = false
) {
  exigirPermiso();

  const detalle = obtenerDetalleAmparo(amparoId);

  const documento = detalle?.documentos.find(
    item => mismoId(item.id, documentoId)
  );

  if (!documento?.dataUrl) {
    throw new Error(
      "El documento no está disponible."
    );
  }

  const ext = extension(documento.nombre);

  if (!Object.hasOwn(FORMATOS, ext)) {
    throw new Error("Formato no permitido.");
  }

  if (!/^data:[^,]*;base64,/i.test(documento.dataUrl)) {
    throw new Error(
      "El contenido del archivo no es válido."
    );
  }

  const base64 = documento.dataUrl.split(",")[1];

  const bytes = Uint8Array.from(
    atob(base64),
    caracter => caracter.charCodeAt(0)
  );

  const blob = new Blob([bytes], {
    type: FORMATOS[ext],
  });

  const url = URL.createObjectURL(blob);

  const enlace = document.createElement("a");

  enlace.href = url;

  if (visualizar && ext === "pdf") {

    enlace.target = "_blank";
    enlace.rel = "noopener noreferrer";

  } else {

    enlace.download = documento.nombre;

  }

  document.body.appendChild(enlace);

  enlace.click();

  enlace.remove();

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 60000);
}

export function descargarDocumento(
  amparoId,
  documentoId
) {
  abrirArchivo(amparoId, documentoId);
}

export function visualizarDocumento(
  amparoId,
  documentoId
) {
  abrirArchivo(amparoId, documentoId, true);
}

// ============================================================
// VALIDAR ELIMINACIÓN
// ============================================================

function puedeEliminarDocumento(detalle, documento) {

  if (!detalle || !documento) {
    return false;
  }

  const informe = detalle.informes.find(
    item => mismoId(item.id, documento.informeId)
  );

  if (!puedeAdjuntar(detalle, informe)) {
    return false;
  }

  // Proteger documentos utilizados en firmas o acuses.

  return !detalle.informes.some(item =>
    (
      item.documentoEnviadoId &&
      mismoId(item.documentoEnviadoId, documento.id)
    ) ||
    (
      item.acuseDocumentoId &&
      mismoId(item.acuseDocumentoId, documento.id)
    )
  );
}

// ============================================================
// ELIMINAR DOCUMENTO
// ============================================================

export function eliminarDocumento(
  amparoId,
  documentoId
) {
  exigirPermiso();

  const detalle = obtenerDetalleAmparo(amparoId);

  const documento = detalle?.documentos.find(
    item => mismoId(item.id, documentoId)
  );

  if (!documento) {
    throw new Error("No se encontró el documento.");
  }

  if (!puedeEliminarDocumento(detalle, documento)) {
    throw new Error(
      "Este documento no puede eliminarse porque el informe está protegido."
    );
  }

  const informe = detalle.informes.find(
    item => mismoId(item.id, documento.informeId)
  );

  const esVigente = Boolean(
    informe.documentoId &&
    mismoId(informe.documentoId, documento.id)
  );

  const respaldo = crearRespaldo();

  try {

    const documentos = getData(
      KEYS.documentos,
      []
    );

    if (!Array.isArray(documentos)) {
      throw new Error(
        "Formato de almacenamiento incorrecto."
      );
    }

    // Eliminar únicamente el documento seleccionado.

    const restantes = documentos.filter(
      item => !mismoId(item.id, documentoId)
    );

    saveData(KEYS.documentos, restantes);

    // Desvincular el documento si era el vigente.

    if (esVigente) {

      actualizarRegistro("informes", informe.id, {
        documentoId: null,
      });

    }

    registrarMovimiento(
      amparoId,

      "Documento eliminado",

      `${documento.nombre} · ${
        esVigente
          ? "Documento vigente"
          : "Versión anterior"
      }`,

      {
        documentoId,
        informeId: informe.id,
      }
    );

    return true;

  } catch (error) {

    restaurarRespaldo(respaldo);

    throw error;

  }
}
// ============================================================
// FORMULARIO DE CARGA
// ============================================================

function renderFormulario(detalle, opciones = {}) {

  const informes = detalle.informes.filter(
    informe => puedeAdjuntar(detalle, informe)
  );

  if (!informes.length) {
    return `
      <div class="ai-local-notice">

        No hay informes en borrador disponibles
        para adjuntar documentos.

      </div>
    `;
  }

  return `
    <form id="aiDocumentoForm" class="ai-local-form">

      <label class="ai-local-field">

        <span>Informe relacionado *</span>

        <select id="aiDocumentoInforme" required>

          <option value="">
            Selecciona un informe...
          </option>

          ${informes.map(informe => `
            <option
              value="${e(informe.id)}"
              ${
                opciones.informeId &&
                mismoId(informe.id, opciones.informeId)
                  ? "selected"
                  : ""
              }
            >

              ${e(etiquetaCatalogo(
                TIPOS_INFORME,
                informe.tipo
              ))}

              ${informe.documentoId
                ? " · Sustituir documento"
                : " · Sin documento"}

            </option>
          `).join("")}

        </select>

      </label>

      <label class="ai-document-upload">

        <i class="fa-solid fa-cloud-arrow-up"></i>

        <strong>Seleccionar documento</strong>

        <span>
          PDF, DOC o DOCX · Máximo 2 MB
        </span>

        <input
          type="file"
          id="aiDocumentoArchivo"
          accept=".pdf,.doc,.docx"
          required
        >

      </label>

      <div
        id="aiDocumentoSeleccionado"
        class="ai-local-notice"
        hidden
      ></div>

      <p
        id="aiDocumentoError"
        class="ai-informe-error"
        role="alert"
        hidden
      ></p>

      <div class="ai-local-actions">

        <button
          type="submit"
          class="mesas-primary-btn"
        >

          <i class="fa-solid fa-paperclip"></i>

          Adjuntar documento

        </button>

      </div>

    </form>
  `;
}

// ============================================================
// TARJETA DE DOCUMENTO
// ============================================================

function renderDocumento(documento, detalle) {

  const informe = detalle.informes.find(
    item => mismoId(item.id, documento.informeId)
  );

  const cumplimiento = detalle.cumplimientos.find(
    item => mismoId(item.id, documento.cumplimientoId)
  );

  const vigente = Boolean(
    (
      informe?.documentoId &&
      mismoId(informe.documentoId, documento.id)
    ) ||
    (
      cumplimiento?.documentoId &&
      mismoId(cumplimiento.documentoId, documento.id)
    )
  );

  const esAcuse = documento.tipo === "acuse";

  const pdf = extension(documento.nombre) === "pdf";

  const tipoDocumento = cumplimiento

    ? "Cumplimiento"

    : etiquetaCatalogo(
        TIPOS_INFORME,
        informe?.tipo || documento.tipoInforme
      );

  const etiquetaVersion = esAcuse

    ? "Acuse de presentación"

    : vigente && documento.version === "firmado"

      ? "Documento firmado"

      : vigente

        ? "Documento vigente"

        : "Versión anterior";

  return `
    <article class="ai-document-card">

      <div class="ai-document-icon ${pdf ? "pdf" : "word"}">

        <i class="fa-solid ${
          pdf ? "fa-file-pdf" : "fa-file-word"
        }"></i>

      </div>

      <div class="ai-document-info">

        <strong>${e(documento.nombre)}</strong>

        <span>

          ${e(tipoDocumento)}

          · ${e(tamanoArchivo(documento.tamano || 0))}

        </span>

        <small>

          ${e(formatDateTime(documento.creadoEn))}

          · ${e(documento.creadoPor || "—")}

        </small>

        ${informe || cumplimiento ? `

          <span class="ai-status ${
            vigente || esAcuse
              ? "success"
              : "normal"
          }">

            ${e(etiquetaVersion)}

          </span>

        ` : ""}

      </div>

      <div class="ai-document-actions">

        ${pdf ? `

          <button
            type="button"
            class="mesas-secondary-btn"
            data-ai-documento="ver"
            data-documento-id="${e(documento.id)}"
          >

            <i class="fa-solid fa-eye"></i>

            Ver

          </button>

        ` : ""}

        <button
          type="button"
          class="mesas-secondary-btn"
          data-ai-documento="descargar"
          data-documento-id="${e(documento.id)}"
        >

          <i class="fa-solid fa-download"></i>

          Descargar

        </button>

        ${puedeEliminarDocumento(detalle, documento) ? `

          <button
            type="button"
            class="ai-document-delete-btn"
            data-ai-documento="eliminar"
            data-documento-id="${e(documento.id)}"
          >

            <i class="fa-solid fa-trash-can"></i>

            Eliminar

          </button>

        ` : ""}

      </div>

    </article>
  `;
}
// ============================================================
// PANEL PRINCIPAL DE DOCUMENTOS
// ============================================================

export function renderPanelDocumentos(
  detalle,
  opciones = {}
) {

  const documentos = [...detalle.documentos].sort(
    (a, b) =>
      (Date.parse(b.creadoEn) || 0) -
      (Date.parse(a.creadoEn) || 0)
  );

  return `
    <div class="ai-document-layout">

      <!-- FORMULARIO DE CARGA -->

      <section class="ai-detail-section">

        <header class="ai-detail-section-header">

          <h2>Adjuntar documento</h2>

          <p>
            Vincula un archivo con su informe.
          </p>

        </header>

        <div class="ai-detail-section-body">

          ${renderFormulario(detalle, opciones)}

        </div>

      </section>

      <!-- DOCUMENTOS REGISTRADOS -->

      <section class="ai-detail-section">

        <header class="ai-detail-section-header">

          <h2>
            Documentos registrados (${documentos.length})
          </h2>

          <p>
            Consulta los archivos y sus versiones anteriores.
          </p>

        </header>

        <div class="ai-detail-section-body">

          ${
            documentos.length

              ? documentos.map(documento =>
                  renderDocumento(documento, detalle)
                ).join("")

              : `
                <div class="ai-detail-empty">

                  <i class="fa-regular fa-folder-open"></i>

                  <strong>
                    Sin documentos registrados
                  </strong>

                  <p>
                    Los archivos adjuntados aparecerán aquí.
                  </p>

                </div>
              `
          }

        </div>

      </section>

    </div>
  `;
}

// ============================================================
// CONFIGURAR EVENTOS
// ============================================================

export function configurarDocumentos(
  host,
  detalle,
  alGuardar
) {

  const form = host.querySelector("#aiDocumentoForm");

  // ======================================================
  // FORMULARIO PARA ADJUNTAR DOCUMENTO
  // ======================================================

  if (form) {

    const archivo = form.querySelector(
      "#aiDocumentoArchivo"
    );

    const informe = form.querySelector(
      "#aiDocumentoInforme"
    );

    const seleccionado = form.querySelector(
      "#aiDocumentoSeleccionado"
    );

    const error = form.querySelector(
      "#aiDocumentoError"
    );

    const boton = form.querySelector(
      'button[type="submit"]'
    );

    // Mostrar información del archivo seleccionado.

    archivo.onchange = () => {

      const file = archivo.files[0];

      seleccionado.hidden = !file;

      seleccionado.textContent = file
        ? `${file.name} · ${tamanoArchivo(file.size)}`
        : "";

      error.hidden = true;

    };

    // Guardar documento.

    form.onsubmit = async event => {

      event.preventDefault();

      error.hidden = true;

      const informeId = informe.value;

      boton.disabled = true;

      boton.textContent = "Guardando...";

      try {

        await adjuntarDocumentoInforme(
          detalle.amparo.id,
          informeId,
          archivo.files[0]
        );

      } catch (err) {

        error.textContent =
          err.message || "No se pudo guardar el documento.";

        error.hidden = false;

        return;

      } finally {

        boton.disabled = false;

        boton.innerHTML = `
          <i class="fa-solid fa-paperclip"></i>
          Adjuntar documento
        `;

      }

      if (form.isConnected) {

        alGuardar?.(informeId);

      }

    };

  }

  // ======================================================
  // ACCIONES DE DOCUMENTOS REGISTRADOS
  // ======================================================

  host.querySelectorAll(
    "[data-ai-documento]"
  ).forEach(btn => {

    btn.onclick = () => {

      const accion = btn.dataset.aiDocumento;

      const documentoId = btn.dataset.documentoId;

      try {

        switch (accion) {

          // VISUALIZAR

          case "ver":

            visualizarDocumento(
              detalle.amparo.id,
              documentoId
            );

            break;

          // DESCARGAR

          case "descargar":

            descargarDocumento(
              detalle.amparo.id,
              documentoId
            );

            break;

          // ELIMINAR

          case "eliminar": {

            const actual = obtenerDetalleAmparo(
              detalle.amparo.id
            );

            const documento = actual?.documentos.find(
              item => mismoId(item.id, documentoId)
            );

            if (!documento) {
              throw new Error(
                "Documento no encontrado."
              );
            }

            if (!puedeEliminarDocumento(actual, documento)) {
              throw new Error(
                "Este documento está protegido y no puede eliminarse."
              );
            }

            const confirmado = window.confirm(
              `¿Deseas eliminar el documento "${documento.nombre}"?\n\n` +
              "Esta acción liberará espacio de almacenamiento " +
              "y no se podrá deshacer."
            );

            if (!confirmado) return;

            eliminarDocumento(
              detalle.amparo.id,
              documentoId
            );

            alGuardar?.(documento.informeId);

            break;

          }

        }

      } catch (error) {

        alert(
          error.message ||
          "No se pudo realizar la acción."
        );

      }

    };

  });
}