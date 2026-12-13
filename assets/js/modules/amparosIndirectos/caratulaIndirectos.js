// ============================================================
// CARÁTULA - AMPAROS INDIRECTOS
// ============================================================

import { getSession } from "../../auth.js";

import { escapeHTML, formatDateTime } from "../../utils.js";

import { showModal, closeForm } from "../../forms/formHelper.js";

import { obtenerDetalleAmparo, buscarExpedienteLaboral } from "./store.js";

import { determinarEstadoAmparo, etiquetaEstadoAmparo } from "./estados.js";

const e = escapeHTML;

// ============================================================
// FUNCIONES AUXILIARES
// ============================================================

function valor(dato) {
  return String(dato ?? "").trim() || "Sin registrar";
}

function fecha(dato) {
  return dato ? formatDateTime(dato) : "Sin registrar";
}

function campo(etiqueta, dato, completo = false) {
  return `
    <div class="ai-caratula-campo ${completo ? "ai-caratula-campo-full" : ""}">

      <span>${e(etiqueta)}</span>

      <strong>${e(valor(dato))}</strong>

    </div>
  `;
}

// ============================================================
// RECUPERAR INFORMACIÓN DEL AMPARO
// ============================================================

function obtenerDatosCaratula(amparoId) {
  const detalle = obtenerDetalleAmparo(amparoId);

  if (!detalle) {
    throw new Error("No se encontró el amparo.");
  }

  const { amparo } = detalle;

  const expediente = buscarExpedienteLaboral(amparo.expedienteLaboral);

  const recepcion = detalle.recepciones.find(
    (item) => item.tipoAsunto === "amparo-nuevo",
  );

  const localizacion = [...detalle.localizaciones].sort((a, b) =>
    String(b.fecha || "").localeCompare(String(a.fecha || "")),
  )[0];

  const estado = etiquetaEstadoAmparo(determinarEstadoAmparo(detalle));

  return {
    numeroAmparo: amparo.numeroAmparo,

    expedienteLaboral: amparo.expedienteLaboral,

    juzgado: amparo.juzgado,

    quejoso: amparo.quejoso,

    terceroInteresado: amparo.terceroInteresado,

    actor: expediente?.actor,

    demandado: expediente?.demandado,

    oficio: recepcion?.oficio,

    actoReclamado: amparo.actoReclamado,

    responsable: amparo.responsable,

    fechaNotificacion: fecha(amparo.fechaNotificacion),

    fechaRecepcion: fecha(recepcion?.recibidoEn),

    fechaRegistro: fecha(amparo.creadoEn),

    ubicacion: localizacion
      ? localizacion.localizado
        ? localizacion.ubicacion
        : "Expediente no localizado"
      : expediente?.ubicacion,

    estado,

    observaciones: amparo.observaciones,
  };
}

// ============================================================
// GENERAR DOCUMENTO
// ============================================================

function renderCaratula(datos) {
  return `

    <article
      class="ai-caratula-documento"
      id="aiCaratulaDocumento"
    >

      <!-- ENCABEZADO INSTITUCIONAL -->

      <header class="ai-caratula-institucional">

        <i class="fa-solid fa-scale-balanced"></i>

        <h2>
          Tribunal de Arbitraje y Escalafón
        </h2>

        <p>
          Secretaría de Acuerdos
        </p>

        <p>
          Mesa de Amparos Indirectos
        </p>

      </header>


      <!-- IDENTIFICACIÓN -->

      <div class="ai-caratula-titulo">

        <h3>AMPARO INDIRECTO</h3>

        <strong>
          ${e(valor(datos.numeroAmparo))}
        </strong>

      </div>


      <!-- DATOS DEL AMPARO -->

      <div class="ai-caratula-grid">

        ${campo("Expediente laboral", datos.expedienteLaboral)}

        ${campo("Número de oficio", datos.oficio)}

        ${campo("Juzgado de Distrito", datos.juzgado, true)}

        ${campo("Quejoso", datos.quejoso, true)}

        ${campo("Tercero interesado", datos.terceroInteresado, true)}

        ${campo("Actor", datos.actor, true)}

        ${campo("Demandado", datos.demandado, true)}

        ${campo("Acto reclamado", datos.actoReclamado, true)}

        ${campo("Fecha de notificación", datos.fechaNotificacion)}

        ${campo("Recepción en Mesa", datos.fechaRecepcion)}

        ${campo("Fecha de registro", datos.fechaRegistro)}

        ${campo("Responsable", datos.responsable)}

        ${campo("Ubicación del expediente", datos.ubicacion)}

        ${campo("Estado actual", datos.estado)}

        ${campo("Observaciones", datos.observaciones, true)}

      </div>


      <!-- PIE DEL DOCUMENTO -->

      <footer class="ai-caratula-documento-footer">

        Tribunal de Arbitraje y Escalafón

      </footer>

    </article>
  `;
}

// ============================================================
// IMPRIMIR CARÁTULA
// ============================================================

function imprimirCaratula() {
  const documento = document.getElementById("aiCaratulaDocumento");

  if (!documento) {
    alert("No se encontró la carátula.");
    return;
  }

  document.getElementById("aiCaratulaPrintFrame")?.remove();

  const iframe = document.createElement("iframe");

  iframe.id = "aiCaratulaPrintFrame";

  iframe.style.cssText = `
    position: fixed;
    left: -10000px;
    top: 0;
    width: 816px;
    height: 1056px;
    border: 0;
  `;

  const css = new URL("assets/css/caratulaIndirectos.css", document.baseURI)
    .href;

  iframe.onload = async () => {
    const ventana = iframe.contentWindow;

    if (!ventana) return;

    await ventana.document.fonts.ready;

    ventana.addEventListener("afterprint", () => iframe.remove(), {
      once: true,
    });

    ventana.focus();

    ventana.print();
  };

  iframe.srcdoc = `
    <!DOCTYPE html>

    <html lang="es">

      <head>

        <meta charset="UTF-8">

        <title>Carátula de Amparo Indirecto</title>

        <link rel="stylesheet" href="${e(css)}">

        <style>

          @page {
            size: letter portrait;
            margin: 18mm;
          }

          html, body {
            margin: 0;
            padding: 0;
            background: white;
          }

          .ai-caratula-documento {
            width: 100%;
            max-width: none;
            min-height: 0;
            padding: 0;
            margin: 0;
            box-shadow: none;
            border: none;
          }

          .ai-caratula-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }

          .ai-caratula-campo {
            break-inside: avoid;
          }

          .ai-caratula-institucional > i {
            display: none;
          }

          * {
            print-color-adjust: exact;
            -webkit-print-color-adjust: exact;
          }

        </style>

      </head>

      <body>

        ${documento.outerHTML}

      </body>

    </html>
  `;

  document.body.appendChild(iframe);
}

// ============================================================
// DESCARGAR CARÁTULA EN PDF
// ============================================================

async function descargarCaratula(numeroAmparo) {

  const documento = document.getElementById(
    "aiCaratulaDocumento"
  );

  const boton = document.getElementById(
    "aiDescargarCaratula"
  );

  if (!documento) {
    alert("No se encontró la carátula.");
    return;
  }

  if (typeof window.html2pdf !== "function") {
    alert("No se pudo cargar la librería PDF.");
    return;
  }

  const nombre = String(numeroAmparo || "Sin-numero")
    .replace(/[\\/:*?"<>|]/g, "-");

  const textoAnterior = boton.innerHTML;

  boton.disabled = true;

  boton.innerHTML = `
    <i class="fa-solid fa-spinner fa-spin"></i>
    Generando PDF...
  `;

  try {

    await document.fonts.ready;

    const copia = documento.cloneNode(true);

    copia.style.width = "215.9mm";
    copia.style.maxWidth = "none";
    copia.style.minHeight = "0";
    copia.style.boxShadow = "none";
    copia.style.margin = "0";
    copia.style.padding = "14mm";

    copia.querySelector(
      ".ai-caratula-grid"
    ).style.gridTemplateColumns =
      "repeat(2, minmax(0, 1fr))";

    await window.html2pdf()

      .set({

        margin: 0,

        filename:
          `Caratula_Amparo_${nombre}.pdf`,

        image: {
          type: "jpeg",
          quality: 0.98
        },

        html2canvas: {
          scale: 2,
          useCORS: true,
          backgroundColor: "#ffffff"
        },

        jsPDF: {
          unit: "mm",
          format: "letter",
          orientation: "portrait"
        },

        pagebreak: {
          mode: ["css", "legacy"],
          avoid: [".ai-caratula-campo"]
        }

      })

      .from(copia)

      .save();

  } catch (error) {

    console.error(error);

    alert("No se pudo generar el PDF.");

  } finally {

    boton.disabled = false;

    boton.innerHTML = textoAnterior;

  }

}


// ============================================================
// ABRIR MODAL DE VISTA PREVIA
// ============================================================

export function abrirCaratulaIndirectos(amparoId) {
  if (getSession()?.rol !== "amparos-indirectos") {
    alert("No tienes permiso para generar esta carátula.");

    return;
  }

  let datos;

  try {
    datos = obtenerDatosCaratula(amparoId);
  } catch (error) {
    alert(error.message);

    return;
  }

  showModal(`

    <div
      class="mesas-modal-shell ai-caratula-modal"
      id="aiCaratulaModal"
    >

      <!-- ENCABEZADO DEL MODAL -->

      <header class="mesas-modal-header">

        <div class="mesas-modal-step">

          <i class="fa-solid fa-file-lines"></i>

        </div>

        <div class="mesas-modal-header-text">

          <h2>
            Vista previa de carátula
          </h2>

          <p>
            Amparo indirecto
            ${e(valor(datos.numeroAmparo))}
          </p>

        </div>

      </header>


      <!-- VISTA PREVIA -->

      <div class="ai-caratula-preview">

        ${renderCaratula(datos)}

      </div>


      <!-- ACCIONES -->

      <footer class="mesas-modal-footer">

        <button
          type="button"
          class="mesas-modal-cancel"
          id="aiCerrarCaratula"
        >
          Cerrar
        </button>

        <button
  type="button"
  class="mesas-secondary-btn"
  id="aiImprimirCaratula"
>

          <i class="fa-solid fa-print"></i>

          Imprimir

        </button>

        <button
          type="button"
          class="mesas-primary-btn"
          id="aiDescargarCaratula"
          
        >

          <i class="fa-solid fa-download"></i>

          Descargar PDF

        </button>

      </footer>

    </div>
  `);

  const modal = document.getElementById("aiCaratulaModal");

  if (!modal) return;

  modal.querySelector(
  "#aiCerrarCaratula"
).onclick = closeForm;

modal.querySelector(
  "#aiImprimirCaratula"
).onclick = imprimirCaratula;

modal.querySelector(
  "#aiDescargarCaratula"
).onclick = () => {

  descargarCaratula(datos.numeroAmparo);

};

}