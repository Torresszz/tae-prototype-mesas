// ============================================================
// PLANTILLAS DE AMPAROS INDIRECTOS
// ============================================================

import { getSession } from "../../auth.js";

import { escapeHTML } from "../../utils.js";

import {
  montarPlantillasEn,
} from "../mesas/plantillas.js";

import {
  crearAlmacenPlantillas,
} from "../mesas/plantillasStore.js";

// ============================================================
// ALMACÉN INDEPENDIENTE
// ============================================================

export const almacenPlantillasIndirectos =
  crearAlmacenPlantillas("amparosIndirectosPlantillas");

// ============================================================
// CATEGORÍAS
// ============================================================

export const CATEGORIAS_PLANTILLAS_INDIRECTOS = [
  {
    clave: "cumplimientos",
    etiqueta: "Cumplimientos",
  },
];

// ============================================================
// SUBCATEGORÍAS
// ============================================================

export const SUBCATEGORIAS_CUMPLIMIENTOS = [
  {
    clave: "cumplimiento-total",
    etiqueta: "Cumplimiento total",
  },
  {
    clave: "en-vias",
    etiqueta:
      "En vías de cumplimiento (solicitud de prórroga)",
  },
  {
    clave: "cumplimiento-parcial",
    etiqueta: "Cumplimiento parcial",
  },
  {
    clave: "desahogo-requerimiento",
    etiqueta:
      "Desahogo de requerimiento / aclaración",
  },
  {
    clave: "imposibilidad-cumplimiento",
    etiqueta: "Imposibilidad de cumplimiento",
  },
];

// ============================================================
// PERMISOS
// ============================================================

export function puedeGestionarPlantillasIndirectos() {
  return getSession()?.rol === "amparos-indirectos";
}

// ============================================================
// CATÁLOGOS
// ============================================================

export function etiquetaCategoriaIndirectos(clave) {

  return (
    CATEGORIAS_PLANTILLAS_INDIRECTOS.find(
      item => item.clave === clave
    )?.etiqueta || clave
  );

}

export function subcategoriasPlantillaIndirectos(categoria) {

  return categoria === "cumplimientos"
    ? SUBCATEGORIAS_CUMPLIMIENTOS
    : [];

}

export function etiquetaSubcategoriaIndirectos(clave) {

  return (
    SUBCATEGORIAS_CUMPLIMIENTOS.find(
      item => item.clave === clave
    )?.etiqueta || clave || "Sin clasificar"
  );

}

// ============================================================
// CONTEXTO DE ADMINISTRACIÓN
// ============================================================

const contexto = {

  categorias: CATEGORIAS_PLANTILLAS_INDIRECTOS,

  etiquetaCategoria: etiquetaCategoriaIndirectos,

  store: almacenPlantillasIndirectos,

  puedeGestionar: puedeGestionarPlantillasIndirectos,

  filtrosGlobales: false,

  textoUso:
    "Archivos .docx y .pdf de uso de la Mesa de Amparos Indirectos.",

  textoSoloGestores:
    "Solo Amparos Indirectos puede administrar sus plantillas.",

  textoBorrar:
    "Dejará de estar disponible en Amparos Indirectos.",

  categoriaFiltro: "",

  subcategoriaFiltro: "",

  subcategoriaObligatoria: true,

  subcategoriasDe: subcategoriasPlantillaIndirectos,

  etiquetaSubcategoria: (...args) =>
    etiquetaSubcategoriaIndirectos(
      args[args.length - 1]
    ),

};

// ============================================================
// VISTA PRINCIPAL DE ADMINISTRACIÓN
// ============================================================

export function renderPlantillasIndirectos(
  host = document.getElementById("aiPlantillas")
) {

  if (!host || !puedeGestionarPlantillasIndirectos()) {
    return;
  }

  montarPlantillasEn(host, {
    categoria: "",
    contexto,
  });

}

// ============================================================
// DESCARGAR PLANTILLA
// ============================================================

async function descargarPlantilla(id) {

  if (!puedeGestionarPlantillasIndirectos()) return;

  const plantilla =
    almacenPlantillasIndirectos.obtener(id);

  if (
    !plantilla?.dataUrl ||
    plantilla.categoria !== "cumplimientos"
  ) {
    throw new Error("No se encontró la plantilla.");
  }

  if (
    !["pdf", "docx"].includes(plantilla.tipoArchivo) ||
    !/^data:[^,]*;base64,/i.test(plantilla.dataUrl)
  ) {
    throw new Error("El archivo no es válido.");
  }

  const respuesta = await fetch(plantilla.dataUrl);

  const archivo = await respuesta.blob();

  const url = URL.createObjectURL(archivo);

  const enlace = document.createElement("a");

  enlace.href = url;
  enlace.download = plantilla.nombreArchivo;

  document.body.appendChild(enlace);

  enlace.click();
  enlace.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);

}

// ============================================================
// CONSULTA DE PLANTILLAS DESDE CUMPLIMIENTOS
// ============================================================

export function renderConsultaPlantillasCumplimientos(host) {

  if (!host || !puedeGestionarPlantillasIndirectos()) {
    return;
  }

  const e = escapeHTML;

  host.innerHTML = `
    <div class="ai-local-form">

      <label class="ai-local-field">

        <span>Tipo de plantilla</span>

        <select data-ai-filtro-plantillas>

          <option value="">
            Todas las subcategorías
          </option>

          ${SUBCATEGORIAS_CUMPLIMIENTOS.map(item => `
            <option value="${e(item.clave)}">
              ${e(item.etiqueta)}
            </option>
          `).join("")}

        </select>

      </label>

      <div data-ai-lista-plantillas></div>

    </div>
  `;

  const filtro = host.querySelector(
    "[data-ai-filtro-plantillas]"
  );

  const lista = host.querySelector(
    "[data-ai-lista-plantillas]"
  );

  function renderLista() {

    const plantillas =
      almacenPlantillasIndirectos.listar({
        categoria: "cumplimientos",
        subcategoria: filtro.value,
      });

    lista.innerHTML = plantillas.length
      ? plantillas.map(item => `

        <div class="ai-gestion-documento">

          <i class="fa-solid ${
            item.tipoArchivo === "pdf"
              ? "fa-file-pdf"
              : "fa-file-word"
          }"></i>

          <div>

            <strong>${e(item.nombre)}</strong>

            <small>
              ${e(
                etiquetaSubcategoriaIndirectos(
                  item.subcategoria
                )
              )}
            </small>

            <small>
              ${e(item.nombreArchivo)}
            </small>

          </div>

          <button
            type="button"
            class="mesas-secondary-btn"
            data-ai-descargar-plantilla="${e(item.id)}"
          >
            <i class="fa-solid fa-download"></i>
            Descargar
          </button>

        </div>

      `).join("")
      : `
        <div class="ai-local-notice">
          No hay plantillas disponibles en esta
          subcategoría.
        </div>
      `;

    lista.querySelectorAll(
      "[data-ai-descargar-plantilla]"
    ).forEach(boton => {

      boton.onclick = async () => {

        try {

          await descargarPlantilla(
            boton.dataset.aiDescargarPlantilla
          );

        } catch (error) {

          alert(error.message);

        }

      };

    });

  }

  filtro.onchange = renderLista;

  renderLista();

}