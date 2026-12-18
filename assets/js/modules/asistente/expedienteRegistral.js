// ============================================================
// EXPEDIENTE REGISTRAL (modal)
// assets/js/modules/asistente/expedienteRegistral.js
// ============================================================

import { escapeHTML } from "../../utils.js";

import { showModal, closeForm } from "../../forms/formHelper.js";

import { getSession } from "../../auth.js";

import {
  CATEGORIAS_DOCUMENTO,
  etiquetaCategoria,
  obtenerExpediente,
  asegurarExpediente,
  obtenerSindicato,
  agregarDocumentoExpediente,
  agregarRegistroHistorico,
  digitalizarRegistroHistorico,
} from "./store.js";

import { soloFecha, fechaHora, tamanoLegible } from "./formato.js";

const e = escapeHTML;

const opcionesCategoria = () =>
  CATEGORIAS_DOCUMENTO.map(
    (c) => `<option value="${e(c.clave)}">${e(c.etiqueta)}</option>`,
  ).join("");

export function abrirExpedientePorNombre(nombre, opciones = {}) {
  const expediente = asegurarExpediente(nombre);

  if (expediente) abrirExpedienteRegistral(expediente.id, opciones);
}

export function abrirExpedienteRegistral(id, { alCerrar = null } = {}) {
  const cerrar = () => {
    closeForm();

    alCerrar?.();
  };

  pintar(id, { tipo: "ver" }, cerrar);
}

// ------------------------------------------------------------
// VISTAS
// ------------------------------------------------------------

function vistaExpediente(expediente, sindicato, edita) {
  const documentos = [...(expediente.documentos || [])].reverse();

  const historicos = [...(expediente.registrosHistoricos || [])].reverse();

  const bitacora = [...(expediente.bitacora || [])].reverse();

  const estatus = !sindicato
    ? `<span class="asist-badge pendiente">Sin alta en el catálogo</span>`
    : sindicato.activo === false
      ? `<span class="asist-badge baja">Baja · ${e(sindicato.bajaMotivo || "")}</span>`
      : `<span class="asist-badge activo">Activo</span>`;

  return `
    <div class="mesas-modal-info">
      <div class="mesas-modal-info-item"><span>Sindicato</span><strong>${e(expediente.nombre)}</strong></div>
      <div class="mesas-modal-info-item"><span>No. de expediente</span><strong>${e(sindicato?.numeroExpediente || "—")}</strong></div>
      <div class="mesas-modal-info-item"><span>Estatus</span>${estatus}</div>
    </div>

    ${
      edita
        ? `<div class="asist-actions">
             <button type="button" class="mesas-primary-btn" id="expAddDoc"><i class="fa-solid fa-file-arrow-up"></i> Cargar documento</button>
             <button type="button" class="mesas-secondary-btn" id="expAddHist"><i class="fa-solid fa-box-archive"></i> Registro anterior (sin digitalizar)</button>
           </div>`
        : ""
    }

    <h4 class="asist-subtitulo">Documentos (${documentos.length})</h4>
    ${
      documentos.length
        ? `<ul class="asist-lista">${documentos
            .map(
              (d) => `
          <li>
            <div>
              <strong>${e(d.nombre)}</strong>
              <small>${e(etiquetaCategoria(d.categoria))}
                ${d.origen === "historico" ? ` · <b>Anterior</b>` : ""}
                ${d.fechaDocumento ? ` · ${e(soloFecha(d.fechaDocumento))}` : ""}
                · ${e(tamanoLegible(d.tamano))} · ${e(fechaHora(d.cargadoEn))} · ${e(d.cargadoPor || "")}
              </small>
              ${d.descripcion ? `<small>${e(d.descripcion)}</small>` : ""}
            </div>
            ${
              d.dataUrl
                ? `<a class="mesas-secondary-btn" href="${d.dataUrl}" download="${e(d.nombre)}"><i class="fa-solid fa-download"></i> Descargar</a>`
                : ""
            }
          </li>`,
            )
            .join("")}</ul>`
        : `<p class="asist-vacio">Sin documentos.</p>`
    }

    <h4 class="asist-subtitulo">Registros anteriores (${historicos.length})</h4>
    ${
      historicos.length
        ? `<ul class="asist-lista">${historicos
            .map(
              (r) => `
          <li>
            <div>
              <strong>${e(r.descripcion)}</strong>
              <small>${e(etiquetaCategoria(r.categoria))}
                ${r.fecha ? ` · ${e(soloFecha(r.fecha))}` : ""}
                ${r.referencia ? ` · Ref. ${e(r.referencia)}` : ""}
              </small>
            </div>
            ${
              r.pendienteDigitalizar
                ? `<span class="asist-badge pendiente">Pendiente de digitalizar</span>
                   ${edita ? `<button type="button" class="mesas-secondary-btn" data-digitalizar="${e(r.id)}">Adjuntar documento</button>` : ""}`
                : `<span class="asist-badge activo">Digitalizado</span>`
            }
          </li>`,
            )
            .join("")}</ul>`
        : `<p class="asist-vacio">Sin registros anteriores.</p>`
    }

    <h4 class="asist-subtitulo">Bitácora (${bitacora.length})</h4>
    ${
      bitacora.length
        ? `<ul class="asist-bitacora">${bitacora
            .map(
              (m) => `
          <li>
            <strong>${e(m.accion)}</strong>
            ${m.detalle ? `<span>${e(m.detalle)}</span>` : ""}
            <small>${e(fechaHora(m.fecha))} · ${e(m.usuario || "")}</small>
          </li>`,
            )
            .join("")}</ul>`
        : `<p class="asist-vacio">Sin movimientos.</p>`
    }`;
}

function formDocumento() {
  return `
    <div class="mesas-fase6-form">
      <label class="mesas-fase6-field"><span>Archivo (.pdf, .doc, .docx, .jpg, .png · máx. 10 MB)</span>
        <input id="expArchivo" type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"></label>
      <label class="mesas-fase6-field"><span>Tipo de documento</span>
        <select id="expCategoria">${opcionesCategoria()}</select></label>
      <label class="mesas-fase6-field"><span>Descripción</span>
        <input id="expDescripcion" type="text" maxlength="200"></label>
      <label class="mesas-fase6-field"><span>Fecha del documento (opcional)</span>
        <input id="expFechaDoc" type="date"></label>
      <label class="mesas-fase6-field">
        <span><input id="expHistorico" type="checkbox"> Es un documento anterior (ya existente, previo al sistema)</span></label>
      <p class="mesas-fase6-error" id="expError" hidden></p>
    </div>`;
}

function formHistorico() {
  return `
    <div class="mesas-fase6-form">
      <p class="asist-vacio">Captura un registro en papel que aún no se digitaliza. Podrás adjuntar el documento después.</p>
      <label class="mesas-fase6-field"><span>Descripción</span>
        <textarea id="expDescripcion" rows="3" maxlength="500"></textarea></label>
      <label class="mesas-fase6-field"><span>Tipo</span>
        <select id="expCategoria">${opcionesCategoria()}</select></label>
      <label class="mesas-fase6-field"><span>Fecha del registro (opcional)</span>
        <input id="expFechaDoc" type="date"></label>
      <label class="mesas-fase6-field"><span>Referencia (libro, folio, tomo…)</span>
        <input id="expReferencia" type="text" maxlength="120"></label>
      <p class="mesas-fase6-error" id="expError" hidden></p>
    </div>`;
}

function formDigitalizar() {
  return `
    <div class="mesas-fase6-form">
      <label class="mesas-fase6-field"><span>Documento digitalizado (.pdf, .doc, .docx, .jpg, .png)</span>
        <input id="expArchivo" type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"></label>
      <p class="mesas-fase6-error" id="expError" hidden></p>
    </div>`;
}

// ------------------------------------------------------------
// PINTAR
// ------------------------------------------------------------

function pintar(id, vista, cerrar) {
  const expediente = obtenerExpediente(id);

  if (!expediente) {
    cerrar();

    return;
  }

  const sindicato = expediente.sindicatoId
    ? obtenerSindicato(expediente.sindicatoId)
    : null;

  const edita = getSession()?.rol === "asistente";

  const volver = () => pintar(id, { tipo: "ver" }, cerrar);

  const titulos = {
    ver: "Expediente registral",
    documento: "Cargar documento",
    historico: "Registro anterior sin digitalizar",
    digitalizar: "Adjuntar documento al registro",
  };

  const cuerpo =
    vista.tipo === "documento"
      ? formDocumento()
      : vista.tipo === "historico"
        ? formHistorico()
        : vista.tipo === "digitalizar"
          ? formDigitalizar()
          : vistaExpediente(expediente, sindicato, edita);

  showModal(`
    <div class="mesas-modal-shell">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid fa-folder-open"></i></div>
        <div class="mesas-modal-header-text">
          <h2>${e(titulos[vista.tipo])}</h2>
          <p>${e(expediente.nombre)}</p>
        </div>
      </header>

      <div class="mesas-modal-body">${cuerpo}</div>

      <footer class="mesas-modal-footer">
        ${
          vista.tipo === "ver"
            ? `<button type="button" class="mesas-modal-cancel" id="expCerrar">Cerrar</button>`
            : `<button type="button" class="mesas-modal-cancel" id="expCancelar">Cancelar</button>
               <button type="button" class="mesas-modal-confirm" id="expGuardar">Guardar</button>`
        }
      </footer>
    </div>`);

  const $ = (idElemento) => document.getElementById(idElemento);

  const mostrarError = (mensaje) => {
    const caja = $("expError");

    if (!caja) return;

    caja.textContent = mensaje;

    caja.hidden = false;
  };

  if (vista.tipo === "ver") {
    $("expCerrar").onclick = cerrar;

    if ($("expAddDoc"))
      $("expAddDoc").onclick = () => pintar(id, { tipo: "documento" }, cerrar);

    if ($("expAddHist"))
      $("expAddHist").onclick = () => pintar(id, { tipo: "historico" }, cerrar);

    document.querySelectorAll("[data-digitalizar]").forEach((boton) => {
      boton.onclick = () =>
        pintar(
          id,
          { tipo: "digitalizar", registroId: boton.dataset.digitalizar },
          cerrar,
        );
    });

    return;
  }

  $("expCancelar").onclick = volver;

  $("expGuardar").onclick = async () => {
    try {
      if (vista.tipo === "documento") {
        await agregarDocumentoExpediente(id, {
          archivo: $("expArchivo").files?.[0],
          categoria: $("expCategoria").value,
          descripcion: $("expDescripcion").value,
          historico: $("expHistorico").checked,
          fechaDocumento: $("expFechaDoc").value,
        });
      } else if (vista.tipo === "historico") {
        agregarRegistroHistorico(id, {
          descripcion: $("expDescripcion").value,
          categoria: $("expCategoria").value,
          fecha: $("expFechaDoc").value,
          referencia: $("expReferencia").value,
        });
      } else {
        await digitalizarRegistroHistorico(
          id,
          vista.registroId,
          $("expArchivo").files?.[0],
        );
      }

      volver();
    } catch (error) {
      mostrarError(error.message || "No se pudo guardar.");
    }
  };
}
