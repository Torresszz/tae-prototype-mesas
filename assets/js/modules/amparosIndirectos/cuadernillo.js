// ============================================================
// CUADERNILLO - AMPAROS INDIRECTOS
// ============================================================

import { getSession } from "../../auth.js";
import { escapeHTML, formatDateTime } from "../../utils.js";

import { showModal, closeForm } from "../../forms/formHelper.js";

import {
  KEYS,
  listarAmparos,
  obtenerDetalleAmparo,
  crearRegistro,
  actualizarRegistro,
  registrarMovimiento,
  mismoId,
} from "./store.js";

import {
  determinarEstadoAmparo,
  etiquetaEstadoAmparo,
  etiquetaEstadoInforme,
  etiquetaEstadoCumplimiento,
  obtenerResolucionActual,
  claseEstado,
} from "./estados.js";

import { visualizarDocumento, descargarDocumento } from "./documentos.js";

import { renderDetalleAmparo } from "./detalle.js";

const e = escapeHTML;

const MAX_ARCHIVO = 2 * 1024 * 1024;

const FORMATOS = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

// ============================================================
// SECCIONES GENERALES
// ============================================================

const SECCIONES_BASE = [
  {
    clave: "oficio-notificacion",
    titulo: "Oficio de notificación del amparo",
    etapa: "recepcion",
  },
  {
    clave: "acto-reclamado",
    titulo: "Copia del acto reclamado",
    etapa: "cuadernillo",
  },
  {
    clave: "constancias",
    titulo: "Constancias y actuaciones del expediente laboral",
    etapa: "cuadernillo",
  },
  {
    clave: "notificaciones",
    titulo: "Notificaciones",
    etapa: "cuadernillo",
    opcional: true,
  },
];

// ============================================================
// FUNCIONES GENERALES
// ============================================================

function tienePermiso() {
  return getSession()?.rol === "amparos-indirectos";
}

function exigirPermiso() {
  if (!tienePermiso()) {
    throw new Error("No tienes permiso para gestionar cuadernillos.");
  }
}

function normalizar(valor) {
  return String(valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function fecha(valor) {
  return valor ? formatDateTime(valor) : "—";
}

function buscarDocumento(detalle, documentoId) {
  return (
    detalle.documentos.find(
      (item) => mismoId(item.id, documentoId) && item.dataUrl,
    ) || null
  );
}

function ultimoDocumento(detalle, clave) {
  return (
    detalle.documentos
      .filter((item) => item.cuadernilloSeccion === clave && item.dataUrl)
      .sort((a, b) =>
        String(b.creadoEn || "").localeCompare(String(a.creadoEn || "")),
      )[0] || null
  );
}

function estadoVisual(clave, etiqueta) {
  return `
    <span class="ai-status ${e(claseEstado(clave))}">
      ${e(etiqueta)}
    </span>
  `;
}

// ============================================================
// CONSTRUIR SECCIONES DEL CUADERNILLO
// ============================================================

export function obtenerSeccionesCuadernillo(detalle) {
  const secciones = SECCIONES_BASE.map((item) => ({
    ...item,

    documento: ultimoDocumento(detalle, item.clave),

    puedeSubir: true,
  }));

  // ========================================================
  // INFORMES VINCULADOS AUTOMÁTICAMENTE
  // ========================================================

  for (const tipo of ["previo", "justificado"]) {
    const informe = detalle.informes
      .filter((item) => item.tipo === tipo)
      .sort((a, b) =>
        String(b.creadoEn || "").localeCompare(String(a.creadoEn || "")),
      )[0];

    secciones.push({
      clave: `informe-${tipo}`,

      titulo: tipo === "previo" ? "Informe previo" : "Informe justificado",

      opcional: tipo === "previo",

      documento: buscarDocumento(detalle, informe?.documentoId),

      acuse: buscarDocumento(detalle, informe?.acuseDocumentoId),

      descripcion: informe
        ? etiquetaEstadoInforme(informe.estado)
        : "Informe pendiente de elaboración",

      puedeSubir: false,

      pestana: "informes",

      textoAccion: "Gestionar informe",
    });
  }

  // ========================================================
  // RESOLUCIÓN DEL JUZGADO
  // ========================================================

  const resolucion = obtenerResolucionActual(detalle.resoluciones);

  secciones.push({
    clave: "resolucion",

    titulo: "Resolución del juzgado",

    etapa: "resolucion",

    resolucionId: resolucion?.id || null,

    documento:
      buscarDocumento(detalle, resolucion?.documentoId) ||
      ultimoDocumento(detalle, "resolucion"),

    descripcion: resolucion
      ? `Oficio: ${resolucion.oficio || "Sin número"}`
      : "Pendiente de registrar resolución",

    puedeSubir: Boolean(resolucion),

    pestana: "resolucion",

    textoAccion: "Registrar resolución",
  });

  // ========================================================
  // REQUERIMIENTOS DE CUMPLIMIENTO
  // ========================================================

  const cumplimientos = [...detalle.cumplimientos].sort((a, b) =>
    String(a.fechaRequerimiento || "").localeCompare(
      String(b.fechaRequerimiento || ""),
    ),
  );

  cumplimientos.forEach((cumplimiento, index) => {
    const prefijo = `cumplimiento-${cumplimiento.id}`;

    const numero = index + 1;

    // OFICIO DEL REQUERIMIENTO

    secciones.push({
      clave: `${prefijo}-oficio`,

      titulo: `Requerimiento ${numero} · Oficio`,

      etapa: "cumplimientos",

      cumplimientoId: cumplimiento.id,

      documento: ultimoDocumento(detalle, `${prefijo}-oficio`),

      descripcion:
        cumplimiento.oficioRequerimiento || "Oficio del requerimiento",

      puedeSubir: true,
    });

    // DOCUMENTO DE CUMPLIMIENTO

    secciones.push({
      clave: `${prefijo}-documento`,

      titulo: `Requerimiento ${numero} · Cumplimiento`,

      cumplimientoId: cumplimiento.id,

      documento: buscarDocumento(detalle, cumplimiento.documentoId),

      acuse: buscarDocumento(detalle, cumplimiento.acuseDocumentoId),

      descripcion: etiquetaEstadoCumplimiento(cumplimiento.estado),

      puedeSubir: false,

      pestana: "cumplimientos",

      textoAccion: "Gestionar cumplimiento",
    });

    // RESULTADO DEL JUZGADO

    secciones.push({
      clave: `${prefijo}-resultado`,

      titulo: `Requerimiento ${numero} · Resultado del juzgado`,

      etapa: "cumplimientos",

      cumplimientoId: cumplimiento.id,

      documento: ultimoDocumento(detalle, `${prefijo}-resultado`),

      descripcion: cumplimiento.resultado
        ? etiquetaEstadoCumplimiento(cumplimiento.resultado)
        : "Pendiente de resultado",

      puedeSubir: ["cumplido", "en-vias"].includes(cumplimiento.resultado),

      pestana: "cumplimientos",

      textoAccion: "Registrar resultado",
    });
  });

  return secciones;
}

// ============================================================
// CALCULAR PROGRESO DOCUMENTAL
// ============================================================

export function progresoCuadernillo(detalle) {
  const secciones = obtenerSeccionesCuadernillo(detalle);

  const obligatorias = secciones.filter((item) => !item.opcional);

  const cargados = obligatorias.filter((item) =>
    Boolean(item.documento?.dataUrl),
  ).length;

  const total = obligatorias.length;

  return {
    cargados,
    total,
    porcentaje: total ? Math.round((cargados / total) * 100) : 0,
    completo: total > 0 && cargados === total,
  };
}

// ============================================================
// GUARDAR DOCUMENTOS DEL CUADERNILLO
// ============================================================

async function adjuntarDocumento(amparoId, claveSeccion, archivo) {
  exigirPermiso();

  if (!(archivo instanceof File) || !archivo.size) {
    throw new Error("Selecciona un archivo válido.");
  }

  const extension = archivo.name.split(".").pop().toLowerCase();

  if (!Object.hasOwn(FORMATOS, extension)) {
    throw new Error("Solo se permiten PDF, DOC y DOCX.");
  }

  if (archivo.size > MAX_ARCHIVO) {
    throw new Error("El documento no puede superar los 2 MB.");
  }

  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => resolve(reader.result);

    reader.onerror = () => reject(new Error("No se pudo leer el archivo."));

    reader.readAsDataURL(archivo);
  });

  // Verificar los datos después de leer el archivo.

  exigirPermiso();

  const detalle = obtenerDetalleAmparo(amparoId);

  if (!detalle || detalle.amparo.archivadoEn) {
    throw new Error("El cuadernillo no está disponible para edición.");
  }

  const seccion = obtenerSeccionesCuadernillo(detalle).find(
    (item) => item.clave === claveSeccion,
  );

  if (!seccion || !seccion.puedeSubir) {
    throw new Error(
      "Esta sección no permite adjuntar documentos directamente.",
    );
  }

  const respaldo = [KEYS.documentos, KEYS.resoluciones, KEYS.bitacora].map(
    (clave) => ({
      clave,
      valor: localStorage.getItem(clave),
    }),
  );

  try {
    const documento = crearRegistro("documentos", {
      amparoId,

      informeId: null,

      cumplimientoId: seccion.cumplimientoId || null,

      resolucionId: seccion.resolucionId || null,

      etapa: seccion.etapa || "cuadernillo",

      tipo: "cuadernillo",

      cuadernilloSeccion: claveSeccion,

      nombre: archivo.name,

      extension,

      mimeType: FORMATOS[extension],

      tamano: archivo.size,

      dataUrl,

      reemplazaDocumentoId: seccion.documento?.id || null,
    });

    // Vincular el documento con la resolución registrada.

    if (seccion.resolucionId) {
      actualizarRegistro("resoluciones", seccion.resolucionId, {
        documentoId: documento.id,
      });
    }

    registrarMovimiento(
      amparoId,

      seccion.documento
        ? "Documento de cuadernillo sustituido"
        : "Documento de cuadernillo adjuntado",

      `${seccion.titulo}: ${archivo.name}`,

      {
        documentoId: documento.id,
        cuadernilloSeccion: claveSeccion,
      },
    );

    return documento;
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
        "No hay espacio suficiente. Utiliza documentos más pequeños.",
      );
    }

    throw error;
  }
}

// ============================================================
// COMPONENTES VISUALES
// ============================================================

function barraProgreso(progreso) {
  return `
    <div class="ai-cuad-progreso">

      <strong>
        ${progreso.cargados}/${progreso.total}
      </strong>

      <div class="ai-cuad-barra">

        <div
          style="width:${progreso.porcentaje}%"
          class="${progreso.completo ? "completa" : ""}"
        ></div>

      </div>

    </div>
  `;
}

function botonesDocumento(documento) {
  if (!documento) return "";

  return `

    ${
      documento.extension === "pdf"
        ? `

      <button
        type="button"
        class="mesas-secondary-btn"
        data-cuad-documento="ver"
        data-documento-id="${e(documento.id)}"
        title="Visualizar documento"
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
      data-cuad-documento="descargar"
      data-documento-id="${e(documento.id)}"
      title="Descargar documento"
    >

      <i class="fa-solid fa-download"></i>

    </button>
  `;
}

// ============================================================
// RENDERIZAR SECCIÓN DOCUMENTAL
// ============================================================


function renderSeccion(seccion, index, editable) {
  const documento = seccion.documento;

  return `
    <article class="ai-cuad-item ${documento ? "documentado" : ""}">

      <div class="ai-cuad-check ${documento ? "completo" : ""}">

        <i class="fa-solid ${documento ? "fa-check" : "fa-minus"}"></i>

      </div>

      <div class="ai-cuad-item-info">

        <strong class="ai-cuad-item-titulo">

          ${index + 1}. ${e(seccion.titulo)}

          ${
            seccion.opcional
              ? `
                <span class="ai-cuad-opcional">
                  Opcional
                </span>
              `
              : ""
          }

        </strong>

        ${
          documento
            ? `

              <span class="ai-cuad-nombre">

                <i class="fa-regular fa-file"></i>

                ${e(documento.nombre)}

                · ${(Number(documento.tamano || 0) / 1024).toFixed(1)} KB

              </span>

              <small>
                ${e(fecha(documento.creadoEn))}
              </small>

            `
            : `

              <small>
                ${
                  seccion.opcional
                    ? "Documento no obligatorio."
                    : "Sin documento registrado."
                }
              </small>

            `
        }

        ${
          seccion.descripcion
            ? `

              <small>
                ${e(seccion.descripcion)}
              </small>

            `
            : ""
        }

      </div>

      <div class="ai-cuad-item-acciones">

        ${botonesDocumento(documento)}

        ${
          seccion.acuse
            ? `

              <button
                type="button"
                class="mesas-secondary-btn"
                data-cuad-documento="descargar"
                data-documento-id="${e(seccion.acuse.id)}"
              >

                <i class="fa-solid fa-file-arrow-down"></i>

                Acuse

              </button>

            `
            : ""
        }

        ${
          editable && seccion.puedeSubir
            ? `

              <input
                type="file"
                accept=".pdf,.doc,.docx"
                data-cuad-archivo="${e(seccion.clave)}"
                hidden
              >

              <button
                type="button"
                class="mesas-secondary-btn"
                data-cuad-subir="${e(seccion.clave)}"
              >

                <i class="fa-solid fa-paperclip"></i>

                ${documento ? "Sustituir" : "Subir documento"}

              </button>

            `
            : ""
        }

        ${
          seccion.pestana && (!seccion.puedeSubir || !editable)
            ? `

              <button
                type="button"
                class="mesas-secondary-btn"
                data-cuad-gestionar="${e(seccion.pestana)}"
                data-cumplimiento-id="${e(seccion.cumplimientoId || "")}"
              >

                <i class="fa-solid fa-arrow-up-right-from-square"></i>

                ${editable ? e(seccion.textoAccion || "Gestionar") : "Consultar"}

              </button>

            `
            : ""
        }

      </div>

    </article>
  `;
}


// ============================================================
// ABRIR MODAL DEL CUADERNILLO
// ============================================================

export function abrirCuadernilloIndirecto(amparoId, alActualizar = null) {
  exigirPermiso();

  const detalle = obtenerDetalleAmparo(amparoId);

  if (!detalle) {
    alert("No se encontró el amparo.");
    return;
  }

  const { amparo } = detalle;

  const secciones = obtenerSeccionesCuadernillo(detalle);

  const progreso = progresoCuadernillo(detalle);

  const editable = !amparo.archivadoEn;

  showModal(`

    <div
      class="mesas-modal-shell"
      id="aiCuadernilloModal"
    >

      <!-- ENCABEZADO -->

      <header class="mesas-modal-header">

        <div class="mesas-modal-step">

          <i class="fa-solid fa-folder-open"></i>

        </div>

        <div class="mesas-modal-header-text">

          <h2>
            Cuadernillo · Amparo ${e(amparo.numeroAmparo)}
          </h2>

          <p>

            Expediente ${e(amparo.expedienteLaboral)}

            · ${e(amparo.quejoso)}

          </p>

        </div>

      </header>

      <!-- CONTENIDO -->

      <div class="ai-cuad-modal-body">

        <div class="ai-cuad-aviso">

          ${
            editable
              ? "Adjunta documentos PDF, DOC o DOCX de hasta 2 MB. Los informes y cumplimientos existentes se vinculan automáticamente."
              : "Este cuadernillo se encuentra disponible únicamente para consulta."
          }

        </div>

        <div class="ai-cuad-resumen">

          <strong>

            ${progreso.cargados} de ${progreso.total}

            secciones documentadas

          </strong>

          ${barraProgreso(progreso)}

        </div>

        <p
          class="ai-cuad-error"
          id="aiCuadError"
          role="alert"
          hidden
        ></p>

        <div class="ai-cuad-lista">

          ${secciones
            .map((item, index) => renderSeccion(item, index, editable))
            .join("")}

        </div>

        ${
          !detalle.cumplimientos.length
            ? `

          <div class="ai-cuad-aviso secundario">

            Los apartados de cumplimiento aparecerán

            cuando se reciba un requerimiento relacionado.

          </div>

        `
            : ""
        }

      </div>
        <!-- OBSERVACIONES DEL CUADERNILLO -->

        <section class="ai-cuad-observaciones">

          <h3>
            <i class="fa-solid fa-clipboard"></i>
            Observaciones
          </h3>

          <p>
            Información adicional relacionada con
            la integración del cuadernillo.
          </p>

          <textarea
            id="aiCuadObservaciones"
            placeholder="Escribe las observaciones del cuadernillo..."
            rows="5"
            ${editable ? "" : "readonly"}
          >${e(amparo.observacionesCuadernillo || "")}</textarea>

          ${editable ? `

            <div class="ai-cuad-observaciones-acciones">

              <button
                type="button"
                class="mesas-primary-btn"
                id="aiGuardarObservaciones"
              >
                <i class="fa-solid fa-floppy-disk"></i>
                Guardar observaciones
              </button>

            </div>

          ` : ""}

          <small id="aiCuadObservacionesMensaje"></small>

        </section>

      </div>

      <!-- PIE DEL MODAL -->

      <footer class="mesas-modal-footer">

      <footer class="mesas-modal-footer">

        <span class="ai-cuad-estado-footer">

          ${
            progreso.completo
              ? "Documentación cargada"
              : "Cuadernillo incompleto"
          }

        </span>

        <button
  type="button"
  class="mesas-modal-cancel"
  id="aiCerrarCuadernillo"
>
  Cerrar
</button>

      </footer>

    </div>
  `);

  const modal = document.getElementById("aiCuadernilloModal");

  if (!modal) return;

  
const botonCerrar = modal.querySelector(
  "#aiCerrarCuadernillo"
);

if (botonCerrar) {
  botonCerrar.onclick = (event) => {
    event.preventDefault();
    event.stopPropagation();

    closeForm();
  };
}

// ========================================================
// GUARDAR OBSERVACIONES DEL CUADERNILLO
// ========================================================

const botonObservaciones = modal.querySelector(
  "#aiGuardarObservaciones"
);

const campoObservaciones = modal.querySelector(
  "#aiCuadObservaciones"
);

const mensajeObservaciones = modal.querySelector(
  "#aiCuadObservacionesMensaje"
);

if (botonObservaciones && campoObservaciones) {

  botonObservaciones.onclick = () => {

    try {

      exigirPermiso();

      const detalleActual = obtenerDetalleAmparo(amparoId);

      if (!detalleActual || detalleActual.amparo.archivadoEn) {
        throw new Error(
          "El cuadernillo no está disponible para edición."
        );
      }

      const observaciones = campoObservaciones.value.trim();

      actualizarRegistro("amparos", amparoId, {
        observacionesCuadernillo: observaciones,
      });

      mensajeObservaciones.textContent =
        "Observaciones guardadas correctamente.";

      mensajeObservaciones.className =
        "ai-cuad-observaciones-mensaje success";

    } catch (err) {

      mensajeObservaciones.textContent = err.message;

      mensajeObservaciones.className =
        "ai-cuad-observaciones-mensaje error";

    }

  };

}

const error = modal.querySelector("#aiCuadError");


  // ========================================================
  // VISUALIZAR Y DESCARGAR
  // ========================================================

  modal.querySelectorAll("[data-cuad-documento]").forEach((btn) => {
    btn.onclick = () => {
      try {
        if (btn.dataset.cuadDocumento === "ver") {
          visualizarDocumento(amparoId, btn.dataset.documentoId);
        } else {
          descargarDocumento(amparoId, btn.dataset.documentoId);
        }
      } catch (err) {
        alert(err.message);
      }
    };
  });

  // ========================================================
  // SUBIR DOCUMENTOS
  // ========================================================

  modal.querySelectorAll("[data-cuad-subir]").forEach((btn) => {
    btn.onclick = () => {
      const clave = btn.dataset.cuadSubir;

      const input = [...modal.querySelectorAll("[data-cuad-archivo]")].find(
        (item) => item.dataset.cuadArchivo === clave,
      );

      input?.click();
    };
  });

  modal.querySelectorAll("[data-cuad-archivo]").forEach((input) => {
    input.onchange = async () => {
      const archivo = input.files?.[0];

      if (!archivo) return;

      error.hidden = true;

      const clave = input.dataset.cuadArchivo;

      const boton = [...modal.querySelectorAll("[data-cuad-subir]")].find(
        (item) => item.dataset.cuadSubir === clave,
      );

      const textoAnterior = boton?.innerHTML;

      if (boton) {
        boton.disabled = true;
        boton.textContent = "Guardando...";
      }

      try {
        await adjuntarDocumento(amparoId, clave, archivo);

        alActualizar?.();

        // Actualizar el modal sin regresar al listado.

        if (modal.isConnected) {
          abrirCuadernilloIndirecto(amparoId, alActualizar);
        }
      } catch (err) {
        error.textContent = err.message;

        error.hidden = false;
      } finally {
        if (boton) {
          boton.disabled = false;
          boton.innerHTML = textoAnterior;
        }

        input.value = "";
      }
    };
  });

  // ========================================================
  // ABRIR INFORMES, RESOLUCIÓN O CUMPLIMIENTOS
  // ========================================================

  modal.querySelectorAll("[data-cuad-gestionar]").forEach((btn) => {
    btn.onclick = () => {
      closeForm();

      renderDetalleAmparo(amparoId, {
        pestana: btn.dataset.cuadGestionar,

        cumplimientoId: btn.dataset.cumplimientoId || null,

        textoVolver: "Volver al cuadernillo",

        alVolver: () => {
          renderCuadernilloIndirectos();

          abrirCuadernilloIndirecto(amparoId, renderCuadernilloIndirectos);
        },

        irRecepcion: () => {
          document
            .querySelector('[data-page="mesas-amparos-indirectos"]')
            ?.click();
        },
      });
    };
  });
}

// ============================================================
// LISTADO GENERAL DE CUADERNILLOS
// ============================================================

export function renderCuadernilloIndirectos() {
  const host = document.getElementById("aiInicio");

  if (!host) return;

  if (!tienePermiso()) {
    host.textContent = "No tienes permiso para acceder.";

    return;
  }

  host.innerHTML = `

    <div class="ai-cuad-pagina">

      <div class="ai-cuad-encabezado">

        <span class="mesas-mini-eyebrow">

          Cuadernillos

        </span>

        <h2>
          Cuadernillos de amparos indirectos
        </h2>

        <p>

          Cada cuadernillo se integra con la documentación

          del amparo y sus requerimientos.

          <span id="aiCuadConteo"></span>

        </p>

      </div>

      <!-- BÚSQUEDA Y FILTROS -->

      <div class="ai-cuad-filtros">

        <div class="ai-cuad-busqueda">

          <i class="fa-solid fa-magnifying-glass"></i>

          <input
            type="search"
            id="aiCuadBuscar"
            placeholder="Buscar amparo, expediente o quejoso..."
          >

        </div>

        <select id="aiCuadFiltro">

          <option value="">
            Todos los cuadernillos
          </option>

          <option value="completo">
            Documentación cargada
          </option>

          <option value="incompleto">
            Incompletos
          </option>

        </select>

      </div>

      <!-- TABLA -->

      <div class="ai-consulta-tabla">

        <table class="ai-cuad-tabla">

          <thead>

            <tr>

              <th>Amparo</th>

              <th>Expediente</th>

              <th>Quejoso</th>

              <th>Etapa</th>

              <th>Documentos</th>

              <th>Estado documental</th>

              <th>Acciones</th>

            </tr>

          </thead>

          <tbody id="aiCuadTabla"></tbody>

        </table>

      </div>

    </div>
  `;

  const buscar = host.querySelector("#aiCuadBuscar");

  const filtro = host.querySelector("#aiCuadFiltro");

  const tabla = host.querySelector("#aiCuadTabla");

  function actualizarTabla() {
    const registros = listarAmparos()
      .map((item) => obtenerDetalleAmparo(item.id))
      .filter(Boolean)
      .map((detalle) => ({
        detalle,

        progreso: progresoCuadernillo(detalle),
      }));

    const completos = registros.filter((item) => item.progreso.completo).length;

    host.querySelector("#aiCuadConteo").textContent =
      `${completos} de ${registros.length} completos.`;

    const texto = normalizar(buscar.value);

    const visibles = registros.filter((item) => {
      const { amparo } = item.detalle;

      const coincide = normalizar(
        [
          amparo.numeroAmparo,

          amparo.expedienteLaboral,

          amparo.quejoso,

          amparo.juzgado,
        ].join(" "),
      ).includes(texto);

      const estado = item.progreso.completo ? "completo" : "incompleto";

      return coincide && (!filtro.value || filtro.value === estado);
    });

    tabla.innerHTML = visibles.length
      ? visibles
          .map(({ detalle, progreso }) => {
            const { amparo } = detalle;

            const estado = determinarEstadoAmparo(detalle);

            return `

          <tr>

            <td>

              <strong>${e(amparo.numeroAmparo)}</strong>

            </td>

            <td>${e(amparo.expedienteLaboral)}</td>

            <td>${e(amparo.quejoso)}</td>

            <td>

              ${estadoVisual(estado, etiquetaEstadoAmparo(estado))}

            </td>

            <td>

              ${barraProgreso(progreso)}

            </td>

            <td>

              <span class="ai-status ${
                progreso.completo ? "success" : "normal"
              }">

                ${progreso.completo
  ? "Documentación obligatoria completa"
  : "Documentación obligatoria pendiente"}

              </span>

            </td>

            <td>

              <button
                type="button"
                class="mesas-primary-btn"
                data-ai-abrir-cuad="${e(amparo.id)}"
              >

                <i class="fa-solid fa-folder-open"></i>

                Abrir cuadernillo

              </button>

            </td>

          </tr>
        `;
          })
          .join("")
      : `

        <tr>

          <td colspan="7">

            <div class="ai-detail-empty">

              <i class="fa-regular fa-folder-open"></i>

              <strong>
                No se encontraron cuadernillos.
              </strong>

            </div>

          </td>

        </tr>

      `;

    tabla.querySelectorAll("[data-ai-abrir-cuad]").forEach((btn) => {
      btn.onclick = () => {
        abrirCuadernilloIndirecto(
          btn.dataset.aiAbrirCuad,

          actualizarTabla,
        );
      };
    });
  }

  buscar.oninput = actualizarTabla;

  filtro.onchange = actualizarTabla;

  actualizarTabla();
}
