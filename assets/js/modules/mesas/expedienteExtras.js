// ============================================================
// EXPEDIENTE (CARPETA): AMPAROS, EXHORTOS INTERNOS, CALIFICACIÓN
// Y TIPO DE NOTIFICACIÓN
// assets/js/modules/mesas/expedienteExtras.js
//
// Pestañas de solo consulta dentro de la carpeta del expediente:
//   - Amparos: directos e indirectos registrados con ese expediente.
//   - Exhortos internos: los que Oficialía registró como "interno"
//     y vinculó a este expediente (y los exhortos con ese número).
//   - Calificación: estado en el apartado Calificación y el estatus
//     que la Mesa capturó al atender la demanda.
//
// Tipo de notificación (Acciones del listado de Expedientes):
// "Requiere notificación personal" o "Notificación por lista".
// Se guarda en mesasTipoNotificacion[numero].
// ⚠️ Interpretación: sin elegir se considera "Notificación por lista".
// ============================================================

import { getData, saveData } from "../../storage.js";
import { escapeHTML, getTipoAmparo } from "../../utils.js";
import { getSession } from "../../auth.js";
import { renderEstadoBadge } from "./flujoEstados.js";

const KEY_TIPO_NOTIFICACION = "mesasTipoNotificacion";

export const TIPOS_NOTIFICACION = [
  { clave: "lista", etiqueta: "Notificación por lista" },
  { clave: "personal", etiqueta: "Requiere notificación personal" },
];

const mismo = (a, b) =>
  String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();

const lista = (clave) => {
  const datos = getData(clave, []);

  return Array.isArray(datos) ? datos : [];
};

function formatFecha(valor) {
  if (!valor) return "—";

  const [anio, mes, dia] = String(valor).slice(0, 10).split("-");

  return dia ? `${dia}/${mes}/${anio}` : String(valor);
}

function vacio(mensaje) {
  return `
    <div class="expediente-extra-vacio">
      <i class="fa-regular fa-folder-open"></i>
      <span>${escapeHTML(mensaje)}</span>
    </div>`;
}

function encabezado(titulo, texto) {
  return `
    <header class="expediente-panel-header">
      <div>
        <h3>${escapeHTML(titulo)}</h3>
        <p>${escapeHTML(texto)}</p>
      </div>
    </header>`;
}

// ------------------------------------------------------------
// AMPAROS
// ------------------------------------------------------------

export function getAmparosExpediente(numero) {
  return lista("amparos").filter((amparo) => mismo(amparo.expediente, numero));
}

function tablaAmparos(amparos) {
  if (!amparos.length) {
    return vacio("Sin amparos registrados.");
  }

  return `
    <div class="expediente-promociones-table-wrapper">
      <table class="expediente-promociones-table">
        <thead>
          <tr>
            <th>Fecha</th>
            <th>Promovente</th>
            <th>Juzgado / Tribunal</th>
            <th>Oficio</th>
            <th>Acto reclamado</th>
            <th>Estado</th>
          </tr>
        </thead>
        <tbody>
          ${amparos
            .map(
              (a) => `
            <tr>
              <td>${escapeHTML(formatFecha(a.dia || a.fecha || a.creadoEn))}</td>
              <td>${escapeHTML(a.promovente || a.actor || "—")}</td>
              <td>${escapeHTML(a.juzgadoOrigen || a.juzgado || "—")}</td>
              <td>${escapeHTML(a.oficio || "—")}</td>
              <td>${escapeHTML(a.actoReclamado || "—")}</td>
              <td>${escapeHTML(a.estado || a.situacion || "—")}</td>
            </tr>`,
            )
            .join("")}
        </tbody>
      </table>
    </div>`;
}

export function renderExpedienteAmparos(expediente) {
  const amparos = getAmparosExpediente(expediente.numero);
  const directos = amparos.filter((a) => getTipoAmparo(a) === "directo");
  const indirectos = amparos.filter((a) => getTipoAmparo(a) !== "directo");

  return `
    <div class="expediente-tab-panel">
      ${encabezado(
        "Amparos",
        "Amparos directos e indirectos promovidos en este expediente.",
      )}
      <h4 class="expediente-extra-subtitulo">
        Amparo directo <span>${directos.length}</span>
      </h4>
      ${tablaAmparos(directos)}
      <h4 class="expediente-extra-subtitulo">
        Amparo indirecto <span>${indirectos.length}</span>
      </h4>
      ${tablaAmparos(indirectos)}
    </div>`;
}

// ------------------------------------------------------------
// EXHORTOS INTERNOS
// ------------------------------------------------------------

export function getExhortosExpediente(numero) {
  return lista("exhortos").filter(
    (exhorto) =>
      mismo(exhorto.expedienteVinculado, numero) ||
      mismo(exhorto.expediente, numero),
  );
}

export function renderExpedienteExhortos(expediente) {
  const exhortos = getExhortosExpediente(expediente.numero);

  const cuerpo = exhortos.length
    ? `
    <div class="expediente-promociones-table-wrapper">
      <table class="expediente-promociones-table">
        <thead>
          <tr>
            <th>Exhorto</th>
            <th>Fecha</th>
            <th>Tipo</th>
            <th>Autoridad</th>
            <th>Requerimiento</th>
            <th>Estado</th>
          </tr>
        </thead>
        <tbody>
          ${exhortos
            .map(
              (e) => `
            <tr>
              <td><strong>${escapeHTML(e.numero || "—")}</strong></td>
              <td>${escapeHTML(formatFecha(e.fecha || e.creadoEn))}</td>
              <td>${e.interno ? "Interno" : "Externo"}</td>
              <td>${escapeHTML(e.autoridad || "—")}</td>
              <td>${escapeHTML(e.requerimiento || "—")}</td>
              <td>${escapeHTML(e.estado || "—")}</td>
            </tr>`,
            )
            .join("")}
        </tbody>
      </table>
    </div>`
    : vacio(
        "Sin exhortos vinculados. Oficialía los vincula al registrar un exhorto interno con este número de expediente.",
      );

  return `
    <div class="expediente-tab-panel">
      ${encabezado(
        "Exhortos internos",
        "Exhortos vinculados a este expediente.",
      )}
      ${cuerpo}
    </div>`;
}

// ------------------------------------------------------------
// CALIFICACIÓN
// ------------------------------------------------------------

const ESTATUS = {
  radicar: "Radicar",
  prevenir: "Prevenir",
  rechazar: "Incompetencia",
  otro: "Otro",
};

export function estatusDeExpediente(numero) {
  const demandas = getData("mesasDemandas", {});
  const registro = demandas && !Array.isArray(demandas) ? demandas[numero] : null;
  const resultado = registro?.calificacion?.resultado;

  return resultado ? ESTATUS[resultado] || resultado : "";
}

export function renderExpedienteCalificacion(expediente) {
  const calificacion = lista("mesasCalificaciones").find((item) =>
    mismo(item.expediente, expediente.numero),
  );

  const demandas = getData("mesasDemandas", {});
  const registro =
    demandas && !Array.isArray(demandas) ? demandas[expediente.numero] : null;
  const capturada = registro?.calificacion || null;

  const tarjetaCalificacion = calificacion
    ? `
      <div class="expediente-extra-grid">
        <div class="expediente-resumen-card">
          <span>Estado en Calificación</span>
          <div>${renderEstadoBadge(calificacion.estado)}</div>
        </div>
        <div class="expediente-resumen-card">
          <span>Notas</span>
          <p>${escapeHTML(calificacion.notas || "—")}</p>
        </div>
        <div class="expediente-resumen-card">
          <span>Concluida</span>
          <p>${calificacion.concluidaEn ? escapeHTML(formatFecha(calificacion.concluidaEn)) : "No"}</p>
        </div>
      </div>`
    : vacio(
        "Este expediente aún no entra a Calificación (entra al desahogarse la audiencia Trifásica).",
      );

  const tarjetaEstatus = capturada
    ? `
      <div class="expediente-extra-grid">
        <div class="expediente-resumen-card">
          <span>Estatus</span>
          <strong>${escapeHTML(ESTATUS[capturada.resultado] || capturada.resultado || "—")}</strong>
        </div>
        <div class="expediente-resumen-card">
          <span>Capturado</span>
          <p>${escapeHTML(formatFecha(capturada.fecha))} · ${escapeHTML(capturada.usuario || "—")}</p>
        </div>
        <div class="expediente-resumen-card">
          <span>Notas</span>
          <p>${escapeHTML(capturada.notas || "—")}</p>
        </div>
      </div>`
    : vacio("Sin estatus capturado al atender la demanda.");

  return `
    <div class="expediente-tab-panel">
      ${encabezado(
        "Calificación",
        "Seguimiento de la calificación del expediente.",
      )}
      <h4 class="expediente-extra-subtitulo">Apartado Calificación</h4>
      ${tarjetaCalificacion}
      <h4 class="expediente-extra-subtitulo">Estatus de la demanda (Atender / Calificar)</h4>
      ${tarjetaEstatus}
    </div>`;
}

// ------------------------------------------------------------
// TIPO DE NOTIFICACIÓN
// ------------------------------------------------------------

export function tipoNotificacion(numero) {
  const mapa = getData(KEY_TIPO_NOTIFICACION, {});

  return (mapa && mapa[numero]?.tipo) || "lista";
}

export function etiquetaTipoNotificacion(numero) {
  const clave = tipoNotificacion(numero);

  return TIPOS_NOTIFICACION.find((t) => t.clave === clave)?.etiqueta || "";
}

export function guardarTipoNotificacion(numero, tipo) {
  const mapa = getData(KEY_TIPO_NOTIFICACION, {});
  const datos = mapa && !Array.isArray(mapa) ? mapa : {};
  const sesion = getSession();

  datos[numero] = {
    tipo,
    actualizadoEn: new Date().toISOString(),
    actualizadoPor: sesion?.nombre || sesion?.email || "Mesa",
  };

  saveData(KEY_TIPO_NOTIFICACION, datos);
}

export function renderSelectorNotificacion(numero) {
  const actual = tipoNotificacion(numero);

  return `
    <select
      class="expedientes-notificacion-select ${actual === "personal" ? "personal" : ""}"
      data-expediente-notificacion="${escapeHTML(numero)}"
      title="Tipo de notificación"
      aria-label="Tipo de notificación del expediente ${escapeHTML(numero)}"
    >
      ${TIPOS_NOTIFICACION.map(
        (t) =>
          `<option value="${t.clave}" ${t.clave === actual ? "selected" : ""}>${escapeHTML(t.etiqueta)}</option>`,
      ).join("")}
    </select>`;
}
