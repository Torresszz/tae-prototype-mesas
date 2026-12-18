// ============================================================
// FIRMA DE AMPAROS DIRECTOS (Mesa de Amparos -> Presidencia)
// assets/js/modules/amparosDirectos/firma.js
//
// Flujo:
//   1. Amparos Directos envía a firma (radicación o nuevo laudo).
//   2. La Magistrada abre el amparo con todos sus datos y:
//        · AUTORIZA  -> estado "firmado" (regresa con firma)
//        · RECHAZA   -> estado "rechazado" + observación
//                       (regresa SIN firma; se corrige y se reenvía)
//   3. Lo firmado queda pendiente de lista (ver listas.js).
//
//   seg.firmas = [{
//     id, origen: "radicacion" | "laudo" | null,
//     documentoId, archivo, estadoProcesal, fojas,
//     estado: "en-firma" | "firmado" | "rechazado",
//     enviadoEn, enviadoPor,
//     firmadoEn?, firmadoPor?,
//     rechazadoEn?, rechazadoPor?, observacion?,
//     listaId?, listaNumero?
//   }]
// ============================================================

import { createId, escapeHTML } from "../../utils.js";

import { showModal, closeForm } from "../../forms/formHelper.js";

import { canSign } from "../../auth.js";

import {
  abrirEnvioFirma,
  abrirVistaPreviaDocumento,
  sembrarDocumentoDemo,
} from "../mesas/documentosFirma.js";

import {
  amparosDirectos,
  obtenerAmparo,
  actualizarSeg,
  logSeg,
  nombreUsuario,
  quejosoDe,
  formatFecha,
  actorDemandadoDe,
  identificadorAmparo,
} from "./datos.js";

export const ESTADO_EN_FIRMA = "en-firma";
export const ESTADO_FIRMADO = "firmado";
export const ESTADO_RECHAZADO = "rechazado";

export const ORIGEN_RADICACION = "radicacion";
export const ORIGEN_LAUDO = "laudo";

export function firmasDe(seg) {
  return Array.isArray(seg?.firmas) ? seg.firmas : [];
}

export function etiquetaOrigen(firma) {
  if (firma?.origen === ORIGEN_LAUDO) return "Nuevo laudo";

  if (firma?.origen === ORIGEN_RADICACION) return "Radicación";

  return "Documento";
}

function etiquetaEstado(firma) {
  if (firma.listaNumero) return `Listado - lista #${firma.listaNumero}`;

  if (firma.estado === ESTADO_FIRMADO) return "Firmado";

  if (firma.estado === ESTADO_RECHAZADO) return "Rechazado";

  return "En firma";
}

function claseEstado(firma) {
  if (firma.estado === ESTADO_FIRMADO) return "mamp-ok";

  if (firma.estado === ESTADO_RECHAZADO) return "mamp-warn";

  return "acuerdo";
}

// Estado de firma del LAUDO vigente de Ampara y Protege:
// null | "en-firma" | "firmado" | "rechazado".
// Se liga al documento: si se reemplaza el laudo, hay que volver a firmarlo.
export function estadoFirmaLaudo(seg) {
  const documentoId = seg?.amparaProtege?.laudo?.documentoId;

  if (!documentoId) return null;

  const envio = firmasDe(seg)
    .filter((f) => f.origen === ORIGEN_LAUDO && f.documentoId === documentoId)
    .pop();

  return envio ? envio.estado : null;
}

// Si hay un envío EN REVISIÓN con el documento anterior, lo apunta al nuevo
// y marca el cambio para avisar a la Magistrada.
export function registrarCambioArchivo(
  seg,
  { anteriorId, nuevoId, anteriorArchivo, nuevoArchivo },
) {
  const firma = firmasDe(seg).find(
    (f) => f.estado === ESTADO_EN_FIRMA && f.documentoId === anteriorId,
  );

  if (!firma) return false;

  firma.documentoId = nuevoId;
  firma.archivo = nuevoArchivo;
  firma.cambioArchivo = {
    de: anteriorArchivo || "",
    a: nuevoArchivo,
    en: new Date().toISOString(),
    por: nombreUsuario(),
  };

  logSeg(
    seg,
    `La Mesa cambió el archivo enviado a revisión: «${anteriorArchivo || "—"}» por «${nuevoArchivo}»`,
  );

  return true;
}

export function htmlAvisoCambioArchivo(cambio, quien = "La Mesa") {
  if (!cambio) return "";

  return `<p class="mampd-firma-obs">
    <i class="fa-solid fa-bell"></i>
    <strong>${escapeHTML(quien)} cambió el archivo</strong>
    (${escapeHTML(formatFecha(cambio.en))} · ${escapeHTML(cambio.por || "—")}):
    «${escapeHTML(cambio.de || "—")}» → «${escapeHTML(cambio.a || "—")}».
  </p>`;
}

// ------------------------------------------------------------
// CAJA DENTRO DEL MODAL DEL AMPARO (lado de la Mesa de Amparos)
// ------------------------------------------------------------
export function htmlCajaFirma(seg, { final = false } = {}) {
  const firmas = firmasDe(seg);

  const pendiente = firmas.some((f) => f.estado === ESTADO_EN_FIRMA);

  const rechazada = firmas.at(-1)?.estado === ESTADO_RECHAZADO;

  return `
    <section class="mampd-firma-box">
      <header>
        <strong><i class="fa-solid fa-file-signature"></i> Firma de Presidencia</strong>
        ${
          final
            ? ""
            : `<button type="button" class="mesas-secondary-btn" data-mamp-act="firma-enviar"
                 ${pendiente ? "disabled" : ""}
                 title="${pendiente ? "Ya hay un documento esperando la firma de la Magistrada" : "Enviar documento a firma"}">
                 <i class="fa-solid fa-paper-plane"></i> ${rechazada ? "Reenviar a firma" : "Enviar a firma"}
               </button>`
        }
      </header>

      ${
        firmas.length
          ? `<ul class="mampd-firma-list">
              ${firmas
                .map(
                  (f) => `
                <li>
                  <span class="mesas-stage-badge ${claseEstado(f)}">${escapeHTML(etiquetaEstado(f))}</span>
                  <div>
                    <strong>${escapeHTML(etiquetaOrigen(f))} · ${escapeHTML(f.estadoProcesal || "—")}</strong>
                    <small>
                      ${escapeHTML(f.archivo || "Documento")} · ${escapeHTML(String(f.fojas ?? "—"))} fojas ·
                      enviado ${escapeHTML(formatFecha(f.enviadoEn))}
                      ${f.firmadoEn ? ` · firmado ${escapeHTML(formatFecha(f.firmadoEn))}` : ""}
                      ${f.rechazadoEn ? ` · rechazado ${escapeHTML(formatFecha(f.rechazadoEn))}` : ""}
                    </small>
                    ${
                      f.estado === ESTADO_RECHAZADO && f.observacion
                        ? `<p class="mampd-firma-obs"><strong>Observación de la Magistrada:</strong> ${escapeHTML(f.observacion)}</p>`
                        : ""
                    }
                  </div>
                  <button type="button" class="mesas-secondary-btn" data-mamp-act="firma-ver" data-docid="${escapeHTML(f.documentoId)}">
                    <i class="fa-regular fa-eye"></i> Ver documento
                  </button>
                </li>`,
                )
                .join("")}
            </ul>`
          : `<p class="mamp-note">Aún no se ha enviado ningún documento a firma de la Magistrada.</p>`
      }
    </section>`;
}

export function verDocumentoFirma(documentoId) {
  abrirVistaPreviaDocumento({ documentoId, concepto: "" });
}

// ------------------------------------------------------------
// ENVIAR A FIRMA
// ------------------------------------------------------------
// `documento` (opcional) = { documentoId, archivo }.
// `origen`: ORIGEN_RADICACION | ORIGEN_LAUDO (para identificar qué se firma).
export function enviarAFirma(
  id,
  { alTerminar, documento = null, origen = null } = {},
) {
  const datos = obtenerAmparo(id);

  if (!datos) return;

  abrirEnvioFirma({
    modo: "amparo",
    referencia: `Amparo directo ${datos.amparo.id} · Expediente ${datos.amparo.expediente || "—"}`,
    acuerdo: documento?.documentoId
      ? { documentoId: documento.documentoId, archivo: documento.archivo }
      : null,
    aplicar: (envio) => {
      const guardado = actualizarSeg(id, (seg) => {
        seg.firmas = firmasDe(seg);

        const yaRevisado =
          documento?.documentoId &&
          firmasDe(seg).some((f) => f.documentoId === documento.documentoId);

        const cambioArchivo =
          yaRevisado && envio.documentoId !== documento.documentoId
            ? {
                de: documento.archivo || "",
                a: envio.archivo,
                en: new Date().toISOString(),
                por: nombreUsuario(),
              }
            : null;

        seg.firmas.push({
          id: createId(),
          origen,
          documentoId: envio.documentoId,
          archivo: envio.archivo,
          estadoProcesal: envio.estadoProcesal,
          fojas: Number(envio.fojas),
          estado: ESTADO_EN_FIRMA,
          enviadoEn: new Date().toISOString(),
          enviadoPor: nombreUsuario(),
          ...(cambioArchivo ? { cambioArchivo } : {}),
        });

        // Si en el modal se cambió el archivo, el origen apunta al nuevo.
        if (
          documento?.documentoId &&
          envio.documentoId !== documento.documentoId
        ) {
          if (seg.radicacion?.documentoId === documento.documentoId) {
            seg.radicacion.documentoId = envio.documentoId;
            seg.radicacion.archivo = envio.archivo;
          }

          if (seg.amparaProtege?.laudo?.documentoId === documento.documentoId) {
            seg.amparaProtege.laudo.documentoId = envio.documentoId;
            seg.amparaProtege.laudo.archivo = envio.archivo;
          }
        }

        logSeg(
          seg,
          `Enviado a firma de la Magistrada (${etiquetaOrigen({ origen })}): «${envio.estadoProcesal}» (${envio.fojas} fojas, ${envio.archivo})`,
        );
      });

      return guardado
        ? { ok: true }
        : { ok: false, error: "No se encontró el seguimiento del amparo." };
    },
    alTerminar,
  });
}

// ------------------------------------------------------------
// LADO DE LA MAGISTRADA (página de Mesas)
// ------------------------------------------------------------

export function amparosPorFirmar() {
  return amparosDirectos()
    .flatMap(({ amparo, seg }) =>
      firmasDe(seg)
        .filter((firma) => firma.estado === ESTADO_EN_FIRMA)
        .map((firma) => ({ amparo, seg, firma })),
    )
    .sort((a, b) =>
      String(a.firma.enviadoEn).localeCompare(String(b.firma.enviadoEn)),
    );
}

// Tarjeta de la barra lateral de Mesas (#mesasAmparosFirma).
export function renderAmparosPorFirmar() {
  const host = document.getElementById("mesasAmparosFirma");

  if (!host) return;

  if (!canSign()) {
    host.innerHTML = "";

    return;
  }

  const pendientes = amparosPorFirmar();
  const cambiados = pendientes.filter((p) => p.firma.cambioArchivo).length;

  host.innerHTML = `
    <section class="mesas-recepcion-card">
      <div class="mesas-recepcion-card-header">
        <div>
          <span class="mesas-mini-eyebrow">Amparos Directos</span>
          <h2>Amparos por firmar</h2>
        </div>
        <span class="mesas-recepcion-counter">${pendientes.length}</span>
      </div>

      <div class="mesas-recepcion-card-body">
        <p>
          ${
            pendientes.length
              ? `${pendientes.length} ${pendientes.length === 1 ? "documento espera" : "documentos esperan"} tu revisión.`
              : "No hay documentos de amparos pendientes de firma."
          }
        </p>

        ${cambiados ? `<p class="mampd-firma-obs"><i class="fa-solid fa-bell"></i> ${cambiados} con archivo modificado por la Mesa.</p>` : ""}

        <button type="button" class="mesas-secondary-btn mesas-recepcion-open-btn"
          id="mesasVerAmparosPorFirmar" ${pendientes.length ? "" : "disabled"}>
          <i class="fa-solid fa-file-signature"></i>
          Ver amparos
        </button>
      </div>
    </section>
  `;

  const boton = document.getElementById("mesasVerAmparosPorFirmar");

  if (boton && pendientes.length) boton.onclick = abrirModalAmparosPorFirmar;
}

// Lista de pendientes
export function abrirModalAmparosPorFirmar() {
  const pendientes = amparosPorFirmar();

  showModal(`
    <div class="mesas-modal-shell mesas-recepcion-modal">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid fa-file-signature"></i></div>
        <div class="mesas-modal-header-text">
          <h2>Amparos directos por firmar</h2>
          <p>Revisa cada amparo y autorízalo o recházalo con una observación.</p>
        </div>
      </header>

      <div class="mesas-modal-body">
        ${
          pendientes.length
            ? `<div class="mesas-recepcion-list">${pendientes
                .map(
                  ({ amparo, seg, firma }) => `
            <article class="mesas-recepcion-item">
              <div class="mesas-recepcion-item-main">
                <div class="mesas-recepcion-item-top">
                  <strong>Amparo ${escapeHTML(identificadorAmparo(amparo, seg))} · Expediente ${escapeHTML(amparo.expediente || "—")}</strong>
                  <span class="mesas-stage-badge acuerdo">${escapeHTML(etiquetaOrigen(firma))}</span>
                  ${firma.cambioArchivo ? `<span class="mesas-stage-badge mamp-warn"><i class="fa-solid fa-bell"></i> Archivo modificado</span>` : ""}
                </div>
                <div class="mesas-recepcion-item-grid">
                  <div><span>Quejoso</span><strong>${escapeHTML(quejosoDe(amparo, seg))}</strong></div>
                  <div><span>Estado procesal</span><strong>${escapeHTML(firma.estadoProcesal || "—")}</strong></div>
                  <div><span>Fojas</span><strong>${escapeHTML(String(firma.fojas ?? "—"))}</strong></div>
                  <div><span>Enviado</span><strong>${escapeHTML(formatFecha(firma.enviadoEn))} · ${escapeHTML(firma.enviadoPor || "—")}</strong></div>
                </div>
              </div>
              <div class="mesas-actions">
                <button type="button" class="mesas-primary-btn" data-revisar-amparo="${escapeHTML(amparo.id)}" data-firma-id="${escapeHTML(firma.id)}">
                  <i class="fa-solid fa-magnifying-glass"></i> Revisar
                </button>
              </div>
            </article>`,
                )
                .join("")}</div>`
            : `<p>No hay documentos de amparos pendientes de firma.</p>`
        }
      </div>

      <footer class="mesas-modal-footer">
        <button type="button" class="mesas-modal-cancel" id="mesasCerrarAmparosPorFirmar">Cerrar</button>
      </footer>
    </div>
  `);

  document
    .getElementById("mesasCerrarAmparosPorFirmar")
    ?.addEventListener("click", closeForm);

  document.querySelectorAll("[data-revisar-amparo]").forEach((boton) => {
    boton.addEventListener("click", () =>
      abrirRevisionAmparo(boton.dataset.revisarAmparo, boton.dataset.firmaId),
    );
  });
}

// Revisión completa de un amparo: datos + documento + autorizar/rechazar
export function abrirRevisionAmparo(amparoId, firmaId) {
  if (!canSign()) return;

  const datos = obtenerAmparo(amparoId);

  const firma = firmasDe(datos?.seg).find((f) => f.id === firmaId);

  if (!datos || !firma || firma.estado !== ESTADO_EN_FIRMA) {
    abrirModalAmparosPorFirmar();

    return;
  }

  const { amparo, seg } = datos;

  const { actor, demandado } = actorDemandadoDe(amparo);

  const quejosos =
    (seg.partes?.quejosos || [])
      .map((q) => q.nombre)
      .filter(Boolean)
      .join(", ") || quejosoDe(amparo, seg);

  const campos = [
    ["Amparo directo", identificadorAmparo(amparo, seg)],
    ["Expediente", amparo.expediente],
    ["Documento a firmar", etiquetaOrigen(firma)],
    ["Estado procesal", firma.estadoProcesal],
    ["Fojas", String(firma.fojas ?? "—")],
    ["Quejoso(s)", quejosos],
    ["Actor", actor],
    ["Demandado", demandado],
    [
      "Juzgado / oficio",
      [amparo.juzgado, amparo.oficio].filter(Boolean).join(" · "),
    ],
    ["Acto reclamado", amparo.actoReclamado],
    ["Radicación", seg.radicacion?.tipoEtiqueta || seg.radicacion?.tipo],
    ["Enviado", `${formatFecha(firma.enviadoEn)} · ${firma.enviadoPor || "—"}`],
  ];

  const previas = firmasDe(seg).filter(
    (f) => f.id !== firma.id && f.estado === ESTADO_RECHAZADO,
  );

  const historial = (seg.historial || [])
    .slice(-8)
    .reverse()
    .map(
      (e) => `
        <li>
          <strong>${escapeHTML(formatFecha(e.fecha))} · ${escapeHTML(e.por || "")}</strong>
          ${escapeHTML(e.movimiento)}
        </li>`,
    )
    .join("");

  showModal(`
    <div class="mesas-modal-shell" id="mampRevision">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid fa-file-signature"></i></div>
        <div class="mesas-modal-header-text">
          <h2>Revisar · ${escapeHTML(etiquetaOrigen(firma))}</h2>
          <p>Amparo ${escapeHTML(identificadorAmparo(amparo, seg))} · Expediente ${escapeHTML(amparo.expediente || "—")}</p>
        </div>
      </header>

      <div class="mesas-modal-body">
        ${htmlAvisoCambioArchivo(firma.cambioArchivo, "La Mesa de Amparos Directos")}
        <div class="mesas-modal-info">
          ${campos
            .map(
              ([titulo, valor]) => `
            <div class="mesas-modal-info-item">
              <span>${escapeHTML(titulo)}</span>
              <strong>${escapeHTML(valor || "—")}</strong>
            </div>`,
            )
            .join("")}
        </div>

        <section class="mampd-firma-box">
          <header>
            <strong><i class="fa-regular fa-file-lines"></i> ${escapeHTML(firma.archivo || "Documento")}</strong>
            <button type="button" class="mesas-secondary-btn" id="mampRevVer">
              <i class="fa-regular fa-eye"></i> Ver documento
            </button>
          </header>
        </section>

        ${
          previas.length
            ? `<section class="mampd-firma-box">
                <header><strong>Rechazos anteriores</strong></header>
                <ul class="mampd-firma-list">
                  ${previas
                    .map(
                      (f) => `
                    <li>
                      <span class="mesas-stage-badge mamp-warn">${escapeHTML(formatFecha(f.rechazadoEn))}</span>
                      <div>
                        <strong>${escapeHTML(etiquetaOrigen(f))} · ${escapeHTML(f.estadoProcesal || "—")}</strong>
                        <p class="mampd-firma-obs">${escapeHTML(f.observacion || "—")}</p>
                      </div>
                    </li>`,
                    )
                    .join("")}
                </ul>
              </section>`
            : ""
        }

        <label class="mesas-agenda-field full mampd-obs-field">
          <span><i class="fa-regular fa-comment-dots"></i> Observación <small>(obligatoria para rechazar)</small></span>
          <textarea id="mampRevObs" rows="4" maxlength="1500"
            placeholder="Indica qué debe corregirse para que se repita el proceso..."></textarea>
        </label>

        <p class="mesas-form-error" id="mampRevError" hidden></p>

        <ul class="mesas-history">${historial}</ul>
      </div>

      <footer class="mesas-modal-footer">
        <button type="button" class="mesas-modal-cancel" id="mampRevVolver">Volver</button>
        <button type="button" class="mesas-secondary-btn mampd-btn-rechazar" id="mampRevRechazar">
          <i class="fa-solid fa-rotate-left"></i> Rechazar
        </button>
        <button type="button" class="mesas-modal-confirm" id="mampRevAutorizar">
          <i class="fa-solid fa-file-signature"></i> Autorizar
        </button>
      </footer>
    </div>
  `);

  const $ = (id) => document.getElementById(id);

  $("mampRevVolver").onclick = abrirModalAmparosPorFirmar;

  $("mampRevVer").onclick = () => verDocumentoFirma(firma.documentoId);

  $("mampRevAutorizar").onclick = () => {
    autorizarAmparo(amparoId, firmaId);

    terminarRevision();
  };

  $("mampRevRechazar").onclick = () => {
    const observacion = $("mampRevObs").value.trim();

    if (!observacion) {
      $("mampRevError").textContent =
        "Escribe la observación para poder rechazar.";

      $("mampRevError").hidden = false;

      $("mampRevObs").focus();

      return;
    }

    rechazarAmparo(amparoId, firmaId, observacion);

    terminarRevision();
  };
}

function terminarRevision() {
  renderAmparosPorFirmar();

  if (amparosPorFirmar().length) {
    abrirModalAmparosPorFirmar();
  } else {
    closeForm();
  }
}

// Autoriza = firma: regresa al módulo de Amparos Directos CON firma.
export function autorizarAmparo(amparoId, firmaId) {
  if (!canSign()) return false;

  return actualizarSeg(amparoId, (seg) => {
    const firma = firmasDe(seg).find((f) => f.id === firmaId);

    if (!firma || firma.estado !== ESTADO_EN_FIRMA) return;

    firma.estado = ESTADO_FIRMADO;
    firma.firmadoEn = new Date().toISOString();
    firma.firmadoPor = nombreUsuario();

    logSeg(
      seg,
      `${etiquetaOrigen(firma)} autorizado y firmado por la Magistrada: «${firma.estadoProcesal}»`,
    );
  });
}

// Compatibilidad con el nombre anterior
export const firmarAmparo = autorizarAmparo;

// Rechaza: regresa SIN firma, con observación, para repetir el proceso.
export function rechazarAmparo(amparoId, firmaId, observacion) {
  if (!canSign()) return false;

  const texto = String(observacion || "").trim();

  if (!texto) return false;

  return actualizarSeg(amparoId, (seg) => {
    const firma = firmasDe(seg).find((f) => f.id === firmaId);

    if (!firma || firma.estado !== ESTADO_EN_FIRMA) return;

    firma.estado = ESTADO_RECHAZADO;
    firma.observacion = texto;
    firma.rechazadoEn = new Date().toISOString();
    firma.rechazadoPor = nombreUsuario();

    logSeg(
      seg,
      `${etiquetaOrigen(firma)} rechazado por la Magistrada: «${firma.estadoProcesal}». Observación: ${texto}`,
    );
  });
}

// ------------------------------------------------------------
// DEMOSTRACIÓN
// ------------------------------------------------------------
export function sembrarFirmaDemo(
  seg,
  amparoId,
  { estado, estadoProcesal, fojas, origen = null },
) {
  seg.firmas = firmasDe(seg);

  const idFirma = `demo-firma-${amparoId}-${seg.firmas.length + 1}`;

  if (seg.firmas.some((f) => f.id === idFirma)) return;

  const acuerdo = sembrarDocumentoDemo("demanda", `demo-doc-${idFirma}`, {
    nombreBase: `Documento_${amparoId}`,
    concepto: estadoProcesal,
  });

  const ahora = new Date();

  seg.firmas.push({
    id: idFirma,
    origen,
    documentoId: acuerdo?.documentoId || "",
    archivo: acuerdo?.archivo || "",
    estadoProcesal,
    fojas,
    estado,
    enviadoEn: new Date(ahora.getTime() - 3600000).toISOString(),
    enviadoPor: "Amparos Directos",
    ...(estado === ESTADO_FIRMADO
      ? { firmadoEn: ahora.toISOString(), firmadoPor: "Magistrada" }
      : {}),
  });
}
