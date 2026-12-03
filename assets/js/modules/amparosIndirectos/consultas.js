// ============================================================
// INFORMES Y CUADERNILLO - AMPAROS INDIRECTOS
// ============================================================

import { getSession } from "../../auth.js";

import {
  escapeHTML,
  formatDateTime,
} from "../../utils.js";

import {
  listarAmparos,
  obtenerDetalleAmparo,
  mismoId,
} from "./store.js";

import {
  TIPOS_INFORME,
  SENTIDOS_INFORME,
  RESULTADOS_RESOLUCION,
  RESULTADOS_CUMPLIMIENTO,
  etiquetaCatalogo,
} from "./catalogos.js";

import {
  ESTADOS_AMPARO,
  determinarEstadoAmparo,
  etiquetaEstadoAmparo,
  etiquetaEstadoInforme,
  etiquetaEstadoCumplimiento,
  obtenerResolucionActual,
  claseEstado,
} from "./estados.js";

import {
  obtenerTiempoRestante,
} from "./plazos.js";

import {
  renderDetalleAmparo,
} from "./detalle.js";

import {
  visualizarDocumento,
  descargarDocumento,
} from "./documentos.js";

const e = escapeHTML;

// ============================================================
// UTILIDADES COMPARTIDAS
// ============================================================

function obtenerHost() {

  const host = document.getElementById("aiInicio");

  if (!host) return null;

  if (getSession()?.rol !== "amparos-indirectos") {

    host.textContent = "No tienes permiso para acceder.";

    return null;
  }

  return host;
}

function normalizar(valor) {

  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function fecha(valor) {

  return valor
    ? formatDateTime(valor)
    : "—";
}

function obtenerDetalles() {

  return listarAmparos()
    .map(item => obtenerDetalleAmparo(item.id))
    .filter(Boolean)
    .sort((a, b) =>
      String(b.amparo.fechaNotificacion || "")
        .localeCompare(
          String(a.amparo.fechaNotificacion || "")
        )
    );
}

function estadoVisual(clave, etiqueta) {

  return `
    <span class="ai-status ${e(claseEstado(clave))}">
      ${e(etiqueta)}
    </span>
  `;
}

function campo(etiqueta, valor) {

  return `
    <div class="ai-detail-field">

      <span>${e(etiqueta)}</span>

      <strong>${e(valor || "—")}</strong>

    </div>
  `;
}

function vacio(mensaje) {

  return `
    <div class="ai-detail-empty">

      <i class="fa-regular fa-folder-open"></i>

      <strong>${e(mensaje)}</strong>

    </div>
  `;
}

function seccion(titulo, contenido) {

  return `
    <section class="ai-detail-section">

      <header class="ai-detail-section-header">

        <h2>${e(titulo)}</h2>

      </header>

      <div class="ai-detail-section-body">

        ${contenido}

      </div>

    </section>
  `;
}

function coincideBusqueda(amparo, busqueda, extra = "") {

  return normalizar([

    amparo.numeroAmparo,

    amparo.expedienteLaboral,

    amparo.quejoso,

    amparo.juzgado,

    amparo.responsable,

    extra,

  ].join(" ")).includes(normalizar(busqueda));
}

function abrirDetalle(amparoId, pestana, alVolver) {

  renderDetalleAmparo(amparoId, {

    pestana,

    alVolver,

    textoVolver: "Volver a consulta",

    irRecepcion: () => {

      document.querySelector(
        '[data-page="mesas-amparos-indirectos"]'
      )?.click();

    },

  });
}

// ============================================================
// 1. CONSULTA GENERAL DE INFORMES
// ============================================================

function obtenerFilasInformes() {

  return obtenerDetalles().flatMap(detalle => {

    const { amparo, informes, plazos } = detalle;

    const concluido = Boolean(

      amparo.archivadoEn ||

      obtenerResolucionActual(detalle.resoluciones)

    );

    return TIPOS_INFORME.flatMap(tipo => {

      const registros = informes.filter(
        item => item.tipo === tipo.clave
      );

      const crearFila = informe => {

        const plazo = informe

          ? plazos.find(item =>
              mismoId(item.id, informe.plazoId)
            )

          : plazos.find(item =>
              item.tipoInforme === tipo.clave &&
              !["cumplido", "sin-efecto"]
                .includes(item.estado)
            );

        const estado = informe?.estado ||

          (
            concluido

              ? "sin-informe"

              : plazo

                ? "por-elaborar"

                : "sin-plazo"
          );

        return {

          amparo,

          informe,

          tipo,

          plazo,

          estado,

          concluido,

        };
      };

      return registros.length

        ? registros.map(crearFila)

        : [crearFila(null)];

    });

  });
}

function etiquetaInforme(estado) {

  const etiquetas = {

    "por-elaborar": "Por elaborar",

    "sin-informe": "Sin informe registrado",

    "sin-plazo": "Sin plazo disponible",

  };

  return etiquetas[estado] ||
    etiquetaEstadoInforme(estado);
}

function renderFilaInforme(fila) {

  const {
    amparo,
    informe,
    tipo,
    plazo,
    estado,
  } = fila;

  const tiempo = plazo

    ? obtenerTiempoRestante(plazo)

    : null;

  return `
    <tr>

      <td>

        <strong>${e(amparo.numeroAmparo)}</strong>

        <small>
          ${e(amparo.expedienteLaboral)}
        </small>

      </td>

      <td>

        ${e(amparo.quejoso)}

        <small>${e(amparo.juzgado)}</small>

      </td>

      <td>${e(tipo.etiqueta)}</td>

      <td>

        ${e(informe?.oficio || "—")}

        <small>

          ${informe

            ? e(etiquetaCatalogo(
                SENTIDOS_INFORME,
                informe.sentido
              ))

            : "Pendiente de registro"}

        </small>

      </td>

      <td>

        ${estadoVisual(
          estado,
          etiquetaInforme(estado)
        )}

      </td>

      <td>

        ${plazo

          ? e(fecha(plazo.fechaLimite))

          : "—"}

        ${tiempo ? `

          <small>

            ${estadoVisual(
              tiempo.estado,
              tiempo.texto
            )}

          </small>

        ` : ""}

      </td>

      <td>

        <button
          type="button"
          class="mesas-secondary-btn"
          data-ai-abrir-informes="${e(amparo.id)}"
        >

          <i class="fa-solid ${
            estado === "por-elaborar"
              ? "fa-file-pen"
              : "fa-eye"
          }"></i>

          ${estado === "por-elaborar"

            ? "Elaborar"

            : "Consultar"}

        </button>

      </td>

    </tr>
  `;
}

// ============================================================
// RENDER PRINCIPAL DE INFORMES
// ============================================================

export function renderConsultaInformes() {

  const host = obtenerHost();

  if (!host) return;

  const filas = obtenerFilasInformes();

  const metricas = [

    ["Por elaborar", "por-elaborar"],

    ["Borradores", "borrador"],

    ["En firma", "en-firma"],

    ["Firmados", "firmado"],

    ["Presentados", "presentado"],

  ];

  host.innerHTML = `
    <div class="ai-consulta">

      <div class="ai-consulta-metricas">

        ${metricas.map(([etiqueta, clave]) => `

          <button
            type="button"
            data-ai-filtro-informe="${e(clave)}"
          >

            <strong>

              ${filas.filter(
                item => item.estado === clave
              ).length}

            </strong>

            <span>${e(etiqueta)}</span>

          </button>

        `).join("")}

      </div>

      <section class="ai-detail-section">

        <header class="ai-detail-section-header">

          <h2>Registro general de informes</h2>

          <p>

            Consulta y gestiona los informes previos
            y justificados de todos los amparos.

          </p>

        </header>

        <div class="ai-detail-section-body">

          <div class="ai-consulta-filtros">

            <label class="ai-local-field">

              <span>Buscar</span>

              <input
                type="search"
                id="aiBuscarInforme"
                placeholder="Amparo, expediente, quejoso u oficio..."
              >

            </label>

            <label class="ai-local-field">

              <span>Tipo de informe</span>

              <select id="aiFiltroTipoInforme">

                <option value="">Todos</option>

                ${TIPOS_INFORME.map(item => `

                  <option value="${e(item.clave)}">

                    ${e(item.etiqueta)}

                  </option>

                `).join("")}

              </select>

            </label>

            <label class="ai-local-field">

              <span>Estado</span>

              <select id="aiFiltroEstadoInforme">

                <option value="">Todos</option>

                ${[
                  ...metricas,
                  ["Sin informe", "sin-informe"],
                  ["Sin plazo", "sin-plazo"],
                ].map(([etiqueta, clave]) => `

                  <option value="${e(clave)}">

                    ${e(etiqueta)}

                  </option>

                `).join("")}

              </select>

            </label>

            <button
              type="button"
              class="mesas-secondary-btn"
              id="aiLimpiarInformes"
            >

              <i class="fa-solid fa-filter-circle-xmark"></i>

              Limpiar

            </button>

          </div>

          <small id="aiConteoInformes"></small>

          <div class="ai-consulta-tabla">

            <table>

              <thead>

                <tr>

                  <th>Amparo / expediente</th>

                  <th>Quejoso / juzgado</th>

                  <th>Tipo</th>

                  <th>Oficio / sentido</th>

                  <th>Estado</th>

                  <th>Vencimiento</th>

                  <th>Acciones</th>

                </tr>

              </thead>

              <tbody id="aiTablaInformes"></tbody>

            </table>

          </div>

        </div>

      </section>

    </div>
  `;

  const buscar = host.querySelector(
    "#aiBuscarInforme"
  );

  const tipo = host.querySelector(
    "#aiFiltroTipoInforme"
  );

  const estado = host.querySelector(
    "#aiFiltroEstadoInforme"
  );

  const tabla = host.querySelector(
    "#aiTablaInformes"
  );

  function actualizarTabla() {

    const filtradas = filas.filter(item =>

      coincideBusqueda(
        item.amparo,
        buscar.value,
        item.informe?.oficio
      ) &&

      (!tipo.value ||
        item.tipo.clave === tipo.value) &&

      (!estado.value ||
        item.estado === estado.value)

    );

    host.querySelector(
      "#aiConteoInformes"
    ).textContent =
      `${filtradas.length} registros encontrados`;

    tabla.innerHTML = filtradas.length

      ? filtradas.map(renderFilaInforme).join("")

      : `<tr><td colspan="7">
           ${vacio("No se encontraron informes.")}
         </td></tr>`;

    tabla.querySelectorAll(
      "[data-ai-abrir-informes]"
    ).forEach(btn => {

      btn.onclick = () => {

        abrirDetalle(

          btn.dataset.aiAbrirInformes,

          "informes",

          renderConsultaInformes

        );
      };

    });
  }

  buscar.oninput = actualizarTabla;

  tipo.onchange = actualizarTabla;

  estado.onchange = actualizarTabla;

  host.querySelector(
    "#aiLimpiarInformes"
  ).onclick = () => {

    buscar.value = "";

    tipo.value = "";

    estado.value = "";

    actualizarTabla();

  };

  host.querySelectorAll(
    "[data-ai-filtro-informe]"
  ).forEach(btn => {

    btn.onclick = () => {

      estado.value =
        btn.dataset.aiFiltroInforme;

      actualizarTabla();

    };

  });

  actualizarTabla();
}

// ============================================================
// 2. CUADERNILLO - DOCUMENTOS
// ============================================================

function renderDocumento(documento) {

  const pdf = documento.extension === "pdf";

  return `
    <div class="ai-gestion-documento">

      <i class="fa-solid ${
        pdf ? "fa-file-pdf" : "fa-file-word"
      }"></i>

      <div>

        <strong>${e(documento.nombre)}</strong>

        <small>

          ${e(
            documento.version ||
            documento.tipo ||
            "Documento"
          )}

          · ${e(fecha(documento.creadoEn))}

          · ${(
            Number(documento.tamano || 0) / 1024
          ).toFixed(1)} KB

        </small>

      </div>

      ${pdf ? `

        <button
          type="button"
          class="mesas-secondary-btn"
          data-ai-cuad-documento="ver"
          data-documento-id="${e(documento.id)}"
        >

          <i class="fa-solid fa-eye"></i>

          Ver

        </button>

      ` : ""}

      <button
        type="button"
        class="mesas-secondary-btn"
        data-ai-cuad-documento="descargar"
        data-documento-id="${e(documento.id)}"
      >

        <i class="fa-solid fa-download"></i>

        Descargar

      </button>

    </div>
  `;
}

function renderDocumentos(detalle, etapa) {

  const documentos = detalle.documentos.filter(
    item => item.etapa === etapa
  );

  return documentos.length

    ? documentos.map(renderDocumento).join("")

    : `<small>Sin archivos adjuntos.</small>`;
}

// ============================================================
// RECEPCIONES DEL CUADERNILLO
// ============================================================

function renderRecepciones(detalle) {

  return detalle.recepciones.length

    ? detalle.recepciones.map(item => `

      <article class="ai-detail-record">

        <h3>

          ${item.tipoAsunto === "cumplimiento"

            ? "Requerimiento de cumplimiento"

            : "Recepción de amparo nuevo"}

        </h3>

        <div class="ai-detail-grid">

          ${campo("Oficio", item.oficio)}

          ${campo(
            "Notificación",
            fecha(item.fechaNotificacion)
          )}

          ${campo(
            "Recibido por",
            item.recibidoPor
          )}

          ${campo(
            "Fecha de recepción",
            fecha(item.recibidoEn)
          )}

        </div>

      </article>

    `).join("")

    : vacio("Sin recepciones registradas.");
}

// ============================================================
// INFORMES DEL CUADERNILLO
// ============================================================

function renderInformesCuadernillo(detalle) {

  const contenido = detalle.informes.length

    ? detalle.informes.map(item => `

      <article class="ai-detail-record">

        <div class="ai-detail-record-header">

          <h3>

            ${e(etiquetaCatalogo(
              TIPOS_INFORME,
              item.tipo
            ))}

          </h3>

          ${estadoVisual(
            item.estado,
            etiquetaEstadoInforme(item.estado)
          )}

        </div>

        <div class="ai-detail-grid">

          ${campo("Oficio", item.oficio)}

          ${campo(
            "Sentido",
            etiquetaCatalogo(
              SENTIDOS_INFORME,
              item.sentido
            )
          )}

          ${campo(
            "Presentación",
            fecha(item.fechaPresentacion)
          )}

          ${campo(
            "Firmado por",
            item.firmadoPor
          )}

        </div>

      </article>

    `).join("")

    : vacio("Sin informes registrados.");

  return contenido +
    renderDocumentos(detalle, "informes");
}

// ============================================================
// RESOLUCIONES DEL CUADERNILLO
// ============================================================

function renderResolucionesCuadernillo(detalle) {

  const contenido = detalle.resoluciones.length

    ? detalle.resoluciones.map(item => `

      <article class="ai-detail-record">

        <h3>

          ${e(etiquetaCatalogo(
            RESULTADOS_RESOLUCION,
            item.resultado
          ))}

        </h3>

        <div class="ai-detail-grid">

          ${campo("Oficio", item.oficio)}

          ${campo(
            "Notificación",
            fecha(item.fecha)
          )}

          ${campo(
            "Observaciones",
            item.observaciones
          )}

        </div>

      </article>

    `).join("")

    : vacio("Sin resolución registrada.");

  return contenido +
    renderDocumentos(detalle, "resolucion");
}

// ============================================================
// CUMPLIMIENTOS DEL CUADERNILLO
// ============================================================

function renderCumplimientosCuadernillo(detalle) {

  const contenido = detalle.cumplimientos.length

    ? detalle.cumplimientos.map(item => `

      <article class="ai-detail-record">

        <div class="ai-detail-record-header">

          <h3>

            ${e(item.oficioRequerimiento ||
              "Requerimiento")}

          </h3>

          ${estadoVisual(
            item.estado,
            etiquetaEstadoCumplimiento(item.estado)
          )}

        </div>

        <div class="ai-detail-grid">

          ${campo(
            "Requerimiento",
            fecha(item.fechaRequerimiento)
          )}

          ${campo("Plazo", item.plazoClave)}

          ${campo(
            "Acto por cumplir",
            item.actoPorCumplir
          )}

          ${campo(
            "Acción realizada",
            item.accionRealizada
          )}

          ${campo(
            "Presentación",
            fecha(item.fechaPresentacion)
          )}

          ${campo(
            "Resultado",
            item.resultado

              ? etiquetaCatalogo(
                  RESULTADOS_CUMPLIMIENTO,
                  item.resultado
                )

              : "Pendiente"
          )}

        </div>

      </article>

    `).join("")

    : vacio("Sin requerimientos registrados.");

  return contenido +
    renderDocumentos(detalle, "cumplimientos");
}

// ============================================================
// BITÁCORA DEL CUADERNILLO
// ============================================================

function renderBitacoraCuadernillo(detalle) {

  return detalle.bitacora.length

    ? detalle.bitacora.map(item => `

      <div class="ai-cuad-movimiento">

        <i class="fa-solid fa-clock-rotate-left"></i>

        <div>

          <strong>${e(item.accion)}</strong>

          <p>${e(item.detalle)}</p>

          <small>

            ${e(fecha(item.fecha))}

            · ${e(item.usuario || "Sistema")}

          </small>

        </div>

      </div>

    `).join("")

    : vacio("Sin movimientos registrados.");
}

// ============================================================
// DETALLE DEL CUADERNILLO
// ============================================================

function abrirCuadernillo(amparoId) {

  const host = obtenerHost();

  if (!host) return;

  const detalle = obtenerDetalleAmparo(amparoId);

  if (!detalle) {

    renderConsultaCuadernillo();

    return;
  }

  const { amparo } = detalle;

  const estado = determinarEstadoAmparo(detalle);

  host.innerHTML = `
    <div class="ai-consulta">

      <div class="ai-cuad-navegacion">

        <button
          type="button"
          class="mesas-secondary-btn"
          id="aiVolverCuadernillo"
        >

          <i class="fa-solid fa-arrow-left"></i>

          Volver a cuadernillos

        </button>

        <button
          type="button"
          class="mesas-secondary-btn"
          id="aiConsultarAmparoCompleto"
        >

          <i class="fa-solid fa-eye"></i>

          Consultar amparo

        </button>

      </div>

      <section class="ai-detail-header">

        <div>

          <span class="mesas-mini-eyebrow">
            Cuadernillo del amparo
          </span>

          <h2>Amparo ${e(amparo.numeroAmparo)}</h2>

          <p>${e(amparo.juzgado)}</p>

        </div>

        ${estadoVisual(
          estado,
          etiquetaEstadoAmparo(estado)
        )}

        <div class="ai-detail-summary">

          ${campo(
            "Expediente laboral",
            amparo.expedienteLaboral
          )}

          ${campo("Quejoso", amparo.quejoso)}

          ${campo(
            "Responsable",
            amparo.responsable
          )}

          ${campo(
            "Documentos",
            String(detalle.documentos.length)
          )}

        </div>

      </section>

      <div class="ai-cuad-grid">

        ${seccion(
          "1. Recepciones",
          renderRecepciones(detalle) +
          renderDocumentos(detalle, "recepcion")
        )}

        ${seccion(
          "2. Informes",
          renderInformesCuadernillo(detalle)
        )}

        ${seccion(
          "3. Resoluciones",
          renderResolucionesCuadernillo(detalle)
        )}

        ${seccion(
          "4. Cumplimientos",
          renderCumplimientosCuadernillo(detalle)
        )}

      </div>

      ${seccion(
        "5. Historial de movimientos",
        renderBitacoraCuadernillo(detalle)
      )}

    </div>
  `;

  host.querySelector(
    "#aiVolverCuadernillo"
  ).onclick = renderConsultaCuadernillo;

  host.querySelector(
    "#aiConsultarAmparoCompleto"
  ).onclick = () => {

    abrirDetalle(

      amparoId,

      "datos",

      () => abrirCuadernillo(amparoId)

    );
  };

  host.querySelectorAll(
    "[data-ai-cuad-documento]"
  ).forEach(btn => {

    btn.onclick = () => {

      try {

        const id = btn.dataset.documentoId;

        if (btn.dataset.aiCuadDocumento === "ver") {

          visualizarDocumento(amparoId, id);

        } else {

          descargarDocumento(amparoId, id);

        }

      } catch (error) {

        alert(error.message);

      }
    };

  });

  window.scrollTo(0, 0);
}

// ============================================================
// LISTADO GENERAL DE CUADERNILLOS
// ============================================================

export function renderConsultaCuadernillo() {

  const host = obtenerHost();

  if (!host) return;

  const detalles = obtenerDetalles();

  const documentos = detalles.reduce(

    (total, item) => total + item.documentos.length,

    0

  );

  const concluidos = detalles.filter(item =>

    ["sobreseido", "negado", "cumplido", "archivado"]

      .includes(determinarEstadoAmparo(item))

  ).length;

  host.innerHTML = `
    <div class="ai-consulta">

      <div class="ai-consulta-metricas">

        <div>

          <strong>${detalles.length}</strong>

          <span>Cuadernillos</span>

        </div>

        <div>

          <strong>${documentos}</strong>

          <span>Documentos</span>

        </div>

        <div>

          <strong>${concluidos}</strong>

          <span>Asuntos concluidos</span>

        </div>

      </div>

      <section class="ai-detail-section">

        <header class="ai-detail-section-header">

          <h2>Cuadernillos de amparos indirectos</h2>

          <p>

            Consulta la documentación y el historial
            de cada asunto.

          </p>

        </header>

        <div class="ai-detail-section-body">

          <div class="ai-consulta-filtros">

            <label class="ai-local-field">

              <span>Buscar</span>

              <input
                type="search"
                id="aiBuscarCuadernillo"
                placeholder="Amparo, expediente o quejoso..."
              >

            </label>

            <label class="ai-local-field">

              <span>Estado del amparo</span>

              <select id="aiFiltroCuadernillo">

                <option value="">Todos</option>

                ${ESTADOS_AMPARO.map(item => `

                  <option value="${e(item.clave)}">

                    ${e(item.etiqueta)}

                  </option>

                `).join("")}

              </select>

            </label>

            <button
              type="button"
              class="mesas-secondary-btn"
              id="aiLimpiarCuadernillos"
            >

              <i class="fa-solid fa-filter-circle-xmark"></i>

              Limpiar

            </button>

          </div>

          <small id="aiConteoCuadernillos"></small>

          <div class="ai-consulta-tabla">

            <table>

              <thead>

                <tr>

                  <th>Amparo</th>

                  <th>Expediente laboral</th>

                  <th>Quejoso / juzgado</th>

                  <th>Estado</th>

                  <th>Informes</th>

                  <th>Documentos</th>

                  <th>Cumplimientos</th>

                  <th>Acciones</th>

                </tr>

              </thead>

              <tbody id="aiTablaCuadernillos"></tbody>

            </table>

          </div>

        </div>

      </section>

    </div>
  `;

  const buscar = host.querySelector(
    "#aiBuscarCuadernillo"
  );

  const filtro = host.querySelector(
    "#aiFiltroCuadernillo"
  );

  const tabla = host.querySelector(
    "#aiTablaCuadernillos"
  );

  function actualizarTabla() {

    const registros = detalles.filter(detalle =>

      coincideBusqueda(
        detalle.amparo,
        buscar.value
      ) &&

      (
        !filtro.value ||

        determinarEstadoAmparo(detalle) ===
          filtro.value
      )

    );

    host.querySelector(
      "#aiConteoCuadernillos"
    ).textContent =
      `${registros.length} cuadernillos encontrados`;

    tabla.innerHTML = registros.length

      ? registros.map(detalle => {

        const { amparo } = detalle;

        const estado = determinarEstadoAmparo(
          detalle
        );

        return `
          <tr>

            <td>

              <strong>${e(amparo.numeroAmparo)}</strong>

            </td>

            <td>${e(amparo.expedienteLaboral)}</td>

            <td>

              ${e(amparo.quejoso)}

              <small>${e(amparo.juzgado)}</small>

            </td>

            <td>

              ${estadoVisual(
                estado,
                etiquetaEstadoAmparo(estado)
              )}

            </td>

            <td>${detalle.informes.length}</td>

            <td>${detalle.documentos.length}</td>

            <td>${detalle.cumplimientos.length}</td>

            <td>

              <button
                type="button"
                class="mesas-secondary-btn"
                data-ai-cuadernillo="${e(amparo.id)}"
              >

                <i class="fa-solid fa-folder-open"></i>

                Abrir

              </button>

            </td>

          </tr>
        `;

      }).join("")

      : `<tr><td colspan="8">
           ${vacio("No se encontraron cuadernillos.")}
         </td></tr>`;

    tabla.querySelectorAll(
      "[data-ai-cuadernillo]"
    ).forEach(btn => {

      btn.onclick = () => {

        abrirCuadernillo(
          btn.dataset.aiCuadernillo
        );

      };

    });
  }

  buscar.oninput = actualizarTabla;

  filtro.onchange = actualizarTabla;

  host.querySelector(
    "#aiLimpiarCuadernillos"
  ).onclick = () => {

    buscar.value = "";

    filtro.value = "";

    actualizarTabla();

  };

  actualizarTabla();
}