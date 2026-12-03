// ============================================================
// GESTIÓN Y PRESENTACIÓN DE INFORMES
// ============================================================

import { getSession } from "../../auth.js";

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
  nombreUsuario,
} from "./store.js";

import {
  obtenerResolucionActual,
  validarTransicionInforme,
} from "./estados.js";

import { cumplirPlazo } from "./plazos.js";

import {
  visualizarDocumento,
  descargarDocumento,
} from "./documentos.js";

const e = escapeHTML;

const MAX_ARCHIVO = 2 * 1024 * 1024;

const FORMATOS = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

// ============================================================
// VALIDACIONES
// ============================================================

function exigirPermiso() {
  if (getSession()?.rol !== "amparos-indirectos") {
    throw new Error(
      "No tienes permiso para gestionar informes."
    );
  }
}

function permiteGestion(detalle) {
  return Boolean(
    detalle?.amparo &&
    !detalle.amparo.archivadoEn &&
    !obtenerResolucionActual(detalle.resoluciones)
  );
}

function obtenerContexto(amparoId, informeId) {

  exigirPermiso();

  const detalle = obtenerDetalleAmparo(amparoId);

  if (!permiteGestion(detalle)) {
    throw new Error(
      "El amparo no permite modificar sus informes."
    );
  }

  const informe = detalle.informes.find(
    item => mismoId(item.id, informeId)
  );

  if (!informe) {
    throw new Error("No se encontró el informe.");
  }

  return { detalle, informe };
}

function validarTransicion(informe, siguiente) {

  const validacion = validarTransicionInforme(
    informe.estado,
    siguiente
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

  if (
    Number.isNaN(fecha.getTime()) ||
    fecha.getTime() > Date.now()
  ) {
    throw new Error("La fecha indicada no es válida.");
  }

  // Los campos datetime-local trabajan con minutos.

  if (
    minimo &&
    Math.floor(fecha.getTime() / 60000) <
    Math.floor(Date.parse(minimo) / 60000)
  ) {
    throw new Error(
      "La fecha no puede ser anterior a la actuación correspondiente."
    );
  }

  return fecha.toISOString();
}

// ============================================================
// RESPALDO
// ============================================================

function ejecutarOperacion(operacion) {

  const respaldo = [
    KEYS.informes,
    KEYS.documentos,
    KEYS.plazos,
    KEYS.bitacora,
  ].map(clave => ({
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
      throw new Error(
        "No hay suficiente espacio de almacenamiento."
      );
    }

    throw error;
  }
}

// ============================================================
// LECTURA DE ARCHIVOS
// ============================================================

async function leerArchivo(archivo) {

  if (!(archivo instanceof File) || !archivo.size) {
    throw new Error("Selecciona un documento válido.");
  }

  const extension = archivo.name
    .split(".")
    .pop()
    .toLowerCase();

  if (!Object.hasOwn(FORMATOS, extension)) {
    throw new Error(
      "Solo se permiten archivos PDF, DOC y DOCX."
    );
  }

  if (archivo.size > MAX_ARCHIVO) {
    throw new Error(
      "El documento no puede superar los 2 MB."
    );
  }

  const dataUrl = await new Promise((resolve, reject) => {

    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);

    reader.onerror = () =>
      reject(new Error("No se pudo leer el documento."));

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

// ============================================================
// REGISTRAR DOCUMENTO FIRMADO
// ============================================================

export async function registrarInformeFirmado(
  amparoId,
  informeId,
  datos,
  archivo
) {

  exigirPermiso();

  const datosArchivo = await leerArchivo(archivo);

  const { detalle, informe } = obtenerContexto(
    amparoId,
    informeId
  );

  validarTransicion(informe, "firmado");

  const documentoEnviado = detalle.documentos.find(
    item =>
      mismoId(item.id, informe.documentoEnviadoId) &&
      mismoId(item.informeId, informe.id) &&
      item.dataUrl
  );

  if (!documentoEnviado) {
    throw new Error(
      "No se encontró el documento enviado a firma."
    );
  }

  const firmadoPor = String(
    datos.firmadoPor || ""
  ).trim();

  if (!firmadoPor) {
    throw new Error(
      "Indica quién firmó el documento."
    );
  }

  const fechaFirma = validarFecha(
    datos.fechaFirma,
    informe.enviadoFirmaEn
  );

  return ejecutarOperacion(() => {

    const documento = crearRegistro("documentos", {

      amparoId,
      informeId,

      cumplimientoId: null,

      etapa: "informes",

      tipo: "informe",

      tipoInforme: informe.tipo,

      version: "firmado",

      ...datosArchivo,

      reemplazaDocumentoId: documentoEnviado.id,
    });

    const actualizado = actualizarRegistro(
      "informes",
      informeId,
      {
        estado: "firmado",

        documentoId: documento.id,

        documentoFirmadoId: documento.id,

        fechaFirma,

        firmadoPor,

        origenFirma: "externa",
      }
    );

    registrarMovimiento(
      amparoId,

      "Recepción de informe firmado",

      `Informe ${informe.tipo} firmado externamente por ${firmadoPor}.`,

      {
        informeId,
        documentoId: documento.id,
      }
    );

    return actualizado;
  });
}

// ============================================================
// PRESENTAR INFORME ANTE EL JUZGADO
// ============================================================

export async function presentarInforme(
  amparoId,
  informeId,
  datos,
  archivoAcuse = null
) {

  exigirPermiso();

  // El acuse es opcional.

  const datosAcuse = archivoAcuse?.name
    ? await leerArchivo(archivoAcuse)
    : null;

  const { detalle, informe } = obtenerContexto(
    amparoId,
    informeId
  );

  validarTransicion(informe, "presentado");

  const firmado = detalle.documentos.find(
    item =>
      mismoId(item.id, informe.documentoFirmadoId) &&
      mismoId(item.id, informe.documentoId) &&
      mismoId(item.informeId, informe.id) &&
      item.dataUrl
  );

  if (!firmado) {
    throw new Error(
      "Falta registrar el informe firmado."
    );
  }

  const fechaPresentacion = validarFecha(
    datos.fechaPresentacion,
    informe.fechaFirma
  );

  const referencia = String(
    datos.referencia || ""
  ).trim();

  const plazo = detalle.plazos.find(
    item =>
      mismoId(item.id, informe.plazoId) &&
      item.tipo === "informe" &&
      item.tipoInforme === informe.tipo &&
      !["cumplido", "sin-efecto"].includes(item.estado)
  );

  if (!plazo) {
    throw new Error(
      "No se encontró el plazo activo de este informe."
    );
  }

  if (
    Date.parse(fechaPresentacion) <
    Date.parse(plazo.fechaNotificacion)
  ) {
    throw new Error(
      "La presentación no puede ser anterior a la notificación."
    );
  }

  return ejecutarOperacion(() => {

    let acuse = null;

    if (datosAcuse) {

      acuse = crearRegistro("documentos", {

        amparoId,
        informeId,

        cumplimientoId: null,

        etapa: "informes",

        tipo: "acuse",

        tipoInforme: informe.tipo,

        version: "acuse",

        ...datosAcuse,

        reemplazaDocumentoId: null,
      });
    }

    const actualizado = actualizarRegistro(
      "informes",
      informeId,
      {
        estado: "presentado",

        fechaPresentacion,

        referenciaPresentacion: referencia,

        presentadoPor: nombreUsuario(),

        acuseDocumentoId: acuse?.id || null,
      }
    );

    // Cerrar únicamente el plazo del informe presentado.

    cumplirPlazo(
      plazo.id,
      fechaPresentacion
    );

    registrarMovimiento(
      amparoId,

      "Informe presentado",

      `Informe ${informe.tipo}. ${
        referencia || "Presentación registrada ante el juzgado."
      }`,

      {
        informeId,
        plazoId: plazo.id,
        acuseDocumentoId: acuse?.id || null,
      }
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

function campoArchivo(
  etiqueta,
  obligatorio = true
) {
  return `
    <label class="ai-local-field">

      <span>
        ${e(etiqueta)}${obligatorio ? " *" : ""}
      </span>

      <input
        type="file"
        name="archivo"
        accept=".pdf,.doc,.docx"
        ${obligatorio ? "required" : ""}
      >

      <small>PDF, DOC o DOCX · Máximo 2 MB</small>

    </label>
  `;
}

function formulario(
  informe,
  accion,
  contenido,
  boton
) {
  return `
    <form
      class="ai-local-form ai-gestion-form"
      data-ai-gestion-informe="${e(accion)}"
      data-informe-id="${e(informe.id)}"
    >

      ${contenido}

      <p
        class="ai-informe-error"
        role="alert"
        hidden
      ></p>

      <div class="ai-local-actions">

        <button
          type="submit"
          class="mesas-primary-btn"
        >

          <i class="fa-solid fa-floppy-disk"></i>

          ${e(boton)}

        </button>

      </div>

    </form>
  `;
}

// ============================================================
// DOCUMENTO REGISTRADO
// ============================================================

function renderDocumento(documento, etiqueta) {

  if (!documento) return "";

  return `
    <div class="ai-gestion-documento">

      <i class="fa-solid ${
        documento.extension === "pdf"
          ? "fa-file-pdf"
          : "fa-file-word"
      }"></i>

      <div>

        <strong>${e(documento.nombre)}</strong>

        <small>${e(etiqueta)}</small>

      </div>

      ${documento.extension === "pdf" ? `

        <button
          type="button"
          class="mesas-secondary-btn"
          data-ai-informe-documento="ver"
          data-documento-id="${e(documento.id)}"
        >

          <i class="fa-solid fa-eye"></i>

          Ver

        </button>

      ` : ""}

      <button
        type="button"
        class="mesas-secondary-btn"
        data-ai-informe-documento="descargar"
        data-documento-id="${e(documento.id)}"
      >

        <i class="fa-solid fa-download"></i>

        Descargar

      </button>

    </div>
  `;
}

// ============================================================
// ACCIONES SEGÚN ESTADO DEL INFORME
// ============================================================

function renderAcciones(detalle, informe) {

  if (!permiteGestion(detalle)) {
    return "";
  }

  // RECIBIR DOCUMENTO FIRMADO

  if (informe.estado === "en-firma") {

    return `
      <details class="ai-cumplimiento-details">

        <summary>

          <i class="fa-solid fa-file-signature"></i>

          Registrar recepción de informe firmado

        </summary>

        ${formulario(
          informe,
          "firmado",
          `
            <div class="ai-local-notice">

              Registra un documento firmado
              externamente.

              Esta acción no genera una firma
              electrónica.

            </div>

            <label class="ai-local-field">

              <span>Firmado por *</span>

              <input
                type="text"
                name="firmadoPor"
                required
              >

            </label>

            ${campoFecha(
              "fechaFirma",
              "Fecha de firma"
            )}

            ${campoArchivo(
              "Documento firmado"
            )}
          `,
          "Registrar informe firmado"
        )}

      </details>
    `;
  }

  // PRESENTACIÓN ANTE EL JUZGADO

  if (informe.estado === "firmado") {

    return `
      <details class="ai-cumplimiento-details">

        <summary>

          <i class="fa-solid fa-paper-plane"></i>

          Registrar presentación

        </summary>

        ${formulario(
          informe,
          "presentar",
          `
            ${campoFecha(
              "fechaPresentacion",
              "Fecha de presentación ante el juzgado"
            )}

            <label class="ai-local-field">

              <span>Referencia o número de acuse</span>

              <input
                type="text"
                name="referencia"
                placeholder="Número de recepción..."
              >

            </label>

            ${campoArchivo(
              "Acuse de presentación (opcional)",
              false
            )}

            <div class="ai-local-notice">

              Al confirmar la presentación,
              se atenderá únicamente el plazo
              correspondiente a este informe.

            </div>
          `,
          "Confirmar presentación"
        )}

      </details>
    `;
  }

  return "";
}

// ============================================================
// PANEL DE GESTIÓN DEL INFORME
// ============================================================

export function renderGestionInforme(
  detalle,
  informe
) {

  if (informe.estado === "borrador") {
    return "";
  }

  const documento = detalle.documentos.find(
    item =>
      mismoId(item.id, informe.documentoId) &&
      mismoId(item.informeId, informe.id)
  );

  const acuse = detalle.documentos.find(
    item =>
      mismoId(item.id, informe.acuseDocumentoId) &&
      mismoId(item.informeId, informe.id)
  );

  return `
    <section class="ai-gestion-cumplimiento">

      <h3>Documentación y seguimiento</h3>

      ${renderDocumento(
        documento,
        informe.estado === "en-firma"
          ? "Documento enviado a firma"
          : documento?.version === "firmado"
            ? "Documento firmado"
            : "Documento del informe"
      )}

      ${informe.fechaFirma ? `

        <div class="ai-detail-grid">

          ${campo(
            "Fecha de firma",
            formatDateTime(informe.fechaFirma)
          )}

          ${campo(
            "Firmado por",
            informe.firmadoPor
          )}

        </div>

      ` : ""}

      ${informe.estado === "presentado" ? `

        <div class="ai-local-notice success">

          <strong>

            <i class="fa-solid fa-circle-check"></i>

            Informe presentado ante el juzgado

          </strong>

        </div>

        <div class="ai-detail-grid">

          ${campo(
            "Fecha de presentación",
            formatDateTime(informe.fechaPresentacion)
          )}

          ${campo(
            "Referencia de presentación",
            informe.referenciaPresentacion
          )}

        </div>

        ${renderDocumento(
          acuse,
          "Acuse de presentación"
        )}

      ` : ""}

      ${renderAcciones(detalle, informe)}

    </section>
  `;
}

// ============================================================
// CONFIGURAR EVENTOS
// ============================================================

export function configurarGestionInformes(
  host,
  detalle,
  alGuardar
) {

  // VISUALIZAR Y DESCARGAR

  host.querySelectorAll(
    "[data-ai-informe-documento]"
  ).forEach(btn => {

    btn.onclick = () => {

      try {

        const id = btn.dataset.documentoId;

        if (
          btn.dataset.aiInformeDocumento === "ver"
        ) {

          visualizarDocumento(
            detalle.amparo.id,
            id
          );

        } else {

          descargarDocumento(
            detalle.amparo.id,
            id
          );

        }

      } catch (error) {

        alert(error.message);

      }

    };

  });

  // FORMULARIOS

  host.querySelectorAll(
    "[data-ai-gestion-informe]"
  ).forEach(form => {

    form.onsubmit = async event => {

      event.preventDefault();

      const error = form.querySelector(
        ".ai-informe-error"
      );

      const boton = form.querySelector(
        'button[type="submit"]'
      );

      const contenidoBoton = boton.innerHTML;

      const datos = Object.fromEntries(
        new FormData(form)
      );

      const informeId = form.dataset.informeId;

      const accion = form.dataset.aiGestionInforme;

      error.hidden = true;

      const confirmado = window.confirm(

        accion === "firmado"

          ? "¿Confirmas que el documento fue firmado externamente?"

          : "¿Confirmas que el informe fue presentado ante el juzgado?"

      );

      if (!confirmado) return;

      boton.disabled = true;

      boton.textContent = "Guardando...";

      try {

        if (accion === "firmado") {

          await registrarInformeFirmado(
            detalle.amparo.id,
            informeId,
            datos,
            datos.archivo
          );

        } else if (accion === "presentar") {

          await presentarInforme(
            detalle.amparo.id,
            informeId,
            datos,
            datos.archivo
          );

        }

      } catch (err) {

        error.textContent =
          err.message ||
          "No se pudo guardar la información.";

        error.hidden = false;

        return;

      } finally {

        boton.disabled = false;

        boton.innerHTML = contenidoBoton;

      }

      if (form.isConnected) {

        alGuardar?.();

      }

    };

  });
}