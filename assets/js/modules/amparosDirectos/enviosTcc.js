// ENVÍOS DEL TCC
// Oficios de Oficialía con procedencia TCC → se muestra su amparo designado.
// Aquí solo se categoriza (negado / concedido) y se asigna el No. de Amparo Directo.
// Guarda: seg.envioTcc = { resultado, numeroAD, oficioId, oficioNumero, categorizadoEn, categorizadoPor }

import { getData } from "../../storage.js";
import { escapeHTML } from "../../utils.js";
import { showModal, closeForm } from "../../forms/formHelper.js";
import {
  amparosDirectos,
  obtenerAmparo,
  actualizarSeg,
  logSeg,
  nombreUsuario,
  quejosoDe,
  formatFecha,
  identificadorAmparo,
  numeroAmparoDirecto,
} from "./datos.js";

import { obtenerArchivoOficio } from "../../storageFiles.js";

import {
  avisosPendientesEnviosTcc,
  eliminarAvisoOficioTcc,
} from "./avisosEnviosTcc.js";

let aviso = null;

export function esOficioDelTcc(oficio) {
  return /colegiado|tcc/i.test(String(oficio?.procedencia || ""));
}

// [{ amparo, seg, oficio }]: un renglón por amparo (con su oficio TCC más reciente).
// Primero los pendientes de categorizar.
export function registrosEnviosTcc() {
  const oficios = getData("oficios", []);

  return amparosDirectos()
    .filter(({ seg }) => seg.etapa === "resolucion")
    .map(({ amparo, seg }) => {
      const oficiosAmparo = (Array.isArray(oficios) ? oficios : [])
        .filter((o) => String(o.amparoId) === String(amparo.id))
        .sort((a, b) =>
          String(b.fecha || b.creadoEn || "").localeCompare(
            String(a.fecha || a.creadoEn || ""),
          ),
        );

      // Oficio de procedencia TCC para la categorización,
      // si existe. El amparo aparece aunque aún no tenga oficio.
      const oficioTcc = oficiosAmparo.find((o) => esOficioDelTcc(o)) || null;

      return {
        amparo,
        seg,
        oficio: oficioTcc,
        oficios: oficiosAmparo,
      };
    })
    .sort(
      (a, b) =>
        Number(Boolean(a.seg.envioTcc?.resultado)) -
        Number(Boolean(b.seg.envioTcc?.resultado)),
    );
}

export function renderEnviosTcc(host, deps = {}) {
  if (!host) return;

  const refrescar = () =>
    deps.alCambiar ? deps.alCambiar() : renderEnviosTcc(host, deps);

  const filas = registrosEnviosTcc();
  const avisos = avisosPendientesEnviosTcc();
  const pendientes = filas.filter((f) => !f.seg.envioTcc?.resultado).length;
  const mensaje = aviso;
  aviso = null;

  host.innerHTML = `
    <section class="mesas-fase4-section">
      <div class="mesas-fase4-header">
        <div>
          <span class="mesas-mini-eyebrow">Oficialía de Partes</span>
          <h2>Envíos del TCC</h2>
          <p>
            ${pendientes} amparos por categorizar.
          </p>
        </div>
      </div>

      ${mensaje ? `<p class="${mensaje.tipo === "ok" ? "mesas-fase6-notice" : "mesas-fase6-error"}">${escapeHTML(mensaje.texto)}</p>` : ""}

      ${
        avisos.length
          ? `
              <section class="mampd-envios-avisos">
                <h3>
                  <i class="fa-solid fa-bell"></i>
                  Oficios nuevos (${avisos.length})
                </h3>

                ${avisos
                  .map(
                    (a) => `
                  <article class="mampd-envio-aviso">
                    <div class="mampd-envio-aviso-info">
                      <strong>Oficio ${escapeHTML(a.numeroOficio || "Sin número")}</strong>
                      <span>Expediente ${escapeHTML(a.expediente || "—")}</span>
                      <small>Recibido: ${escapeHTML(formatFecha(a.fecha))}</small>
                    </div>

                    <button
                      type="button"
                      class="mesas-secondary-btn"
                      data-aviso-leido="${escapeHTML(a.id)}"
                    >
                      <i class="fa-solid fa-check"></i>
                      Marcar como leído
                    </button>
                  </article>
                `,
                  )
                  .join("")}
              </section>
            `
          : ""
      }
      
      <section class="mesas-secretaria-table-card">
        ${
          filas.length
            ? `
        <div class="mesas-table-wrapper">
          <table class="mesas-secretaria-table">
            <thead>
              <tr>
                <th>Oficio TCC</th>
                <th>Amparo</th>
                <th>Expediente</th>
                <th>Quejoso</th>
                <th>Resultado</th>
                <th>Oficios</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>${filas.map(htmlFila).join("")}</tbody>
          </table>
        </div>`
            : `
        <div class="mesas-empty-state">
          <div class="mesas-empty-icon"><i class="fa-solid fa-inbox"></i></div>
            <strong>No hay amparos enviados al TCC</strong>
        </div>`
        }
      </section>
    </section>
  `;

  host.onclick = (evento) => {
    const botonAviso = evento.target.closest("[data-aviso-leido]");

    if (botonAviso) {
      eliminarAvisoOficioTcc(botonAviso.dataset.avisoLeido);
      refrescar();
      return;
    }

    const boton = evento.target.closest("[data-envio-accion]");
    if (!boton || boton.disabled) return;

    const fila = filas.find(
      (f) => String(f.amparo.id) === boton.dataset.amparoId,
    );

    if (!fila) return;

    if (boton.dataset.envioAccion === "oficios") {
      abrirOficiosAmparo(fila);
      return;
    }

    abrirCategorizar(fila, boton.dataset.envioAccion, refrescar);
  };
}

function htmlFila({ amparo, seg, oficio, oficios = [] }) {
  const id = escapeHTML(amparo.id);
  const resultado = seg.envioTcc?.resultado || "";
  const archivado = seg.etapa === "archivo";

  const bloqueo = archivado
    ? 'disabled title="El amparo ya está en Archivo"'
    : "";

  return `
    <tr>
      <td>
        <strong>${escapeHTML(oficio?.numero || "—")}</strong>
        <small class="mampd-pend-sub">
          ${escapeHTML(oficio ? formatFecha(oficio.fecha) : "Enviado al TCC")}
        </small>
      </td>

      <td>
        <strong>Amparo ${escapeHTML(identificadorAmparo(amparo, seg))}</strong>
        <small class="mampd-pend-sub">
          Registro ${id}
        </small>
      </td>

      <td>${escapeHTML(amparo.expediente || "—")}</td>

      <td>${escapeHTML(quejosoDe(amparo, seg))}</td>

      <td>
        ${
          resultado
            ? `<span class="mesas-stage-badge ${
                resultado === "negado" ? "mamp-warn" : "mamp-ok"
              }">
                ${resultado === "negado" ? "Amparo negado" : "Amparo concedido"}
              </span>`
            : `<span class="mesas-stage-badge">Por categorizar</span>`
        }
      </td>

      <td>
        <button
          type="button"
          class="mesas-secondary-btn"
          data-envio-accion="oficios"
          data-amparo-id="${id}"
        >
          <i class="fa-solid fa-folder-open"></i>
          Ver oficios (${oficios.length})
        </button>
      </td>

      <td>
        <div class="mesas-actions">
          <button
            type="button"
            class="mesas-secondary-btn"
            data-envio-accion="negado"
            data-amparo-id="${id}"
            ${bloqueo}
          >
            <i class="fa-solid fa-ban"></i>
            Amparo negado
          </button>

          <button
            type="button"
            class="mesas-primary-btn"
            data-envio-accion="concedido"
            data-amparo-id="${id}"
            ${bloqueo}
          >
            <i class="fa-solid fa-check"></i>
            Amparo concedido
          </button>
        </div>
      </td>
    </tr>
  `;
}

function abrirCategorizar({ amparo, seg, oficio }, resultado, refrescar) {
  const id = amparo.id;

  const etiqueta =
    resultado === "negado" ? "Amparo negado" : "Amparo concedido";

  const previo = seg.envioTcc?.resultado;

  if (
    previo &&
    previo !== resultado &&
    !window.confirm(
      `Este amparo ya estaba como «${previo}». ¿Cambiarlo a «${resultado}»?`,
    )
  ) {
    return;
  }

  showModal(`
    <div class="mesas-modal-shell" id="mampdEnvioModal">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step">
          <i class="fa-solid fa-gavel"></i>
        </div>

        <div class="mesas-modal-header-text">
          <h2>
            ${etiqueta} · ${escapeHTML(identificadorAmparo(amparo, seg))}
          </h2>

          <p>
            Oficio ${escapeHTML(oficio?.numero || "—")}
            · Expediente ${escapeHTML(amparo.expediente || "—")}
          </p>
        </div>
      </header>

      <div class="mesas-modal-body">
        <p>
          Confirma el resultado comunicado por el Tribunal Colegiado.
        </p>

        <p>
          <strong>No. de Amparo Directo:</strong>
          ${escapeHTML(numeroAmparoDirecto(seg) || "Pendiente de asignación por Oficialía")}
        </p>

        ${
          !numeroAmparoDirecto(seg)
            ? `
              <p class="mamp-note">
                El número de Amparo Directo será asignado por Oficialía de Partes.
                Puedes categorizar el amparo sin que el número esté asignado todavía.
              </p>
            `
            : ""
        }

        <p class="mesas-form-error" id="mampdEnvioError" hidden></p>
      </div>

      <footer class="mesas-modal-footer">
        <button
          type="button"
          class="mesas-modal-cancel"
          id="mampdEnvioCancelar"
        >
          Cancelar
        </button>

        <button
          type="button"
          class="mesas-primary-btn"
          id="mampdEnvioGuardar"
        >
          Confirmar resultado
        </button>
      </footer>
    </div>
  `);

  const modal = document.getElementById("mampdEnvioModal");

  const error = modal.querySelector("#mampdEnvioError");

  const mostrarError = (texto) => {
    error.textContent = texto;
    error.hidden = !texto;
  };

  const guardar = () => {
    const ok = actualizarSeg(id, (s) => {
      // Conservar el número y demás información que pudo
      // haber asignado Oficialía de Partes previamente.
      s.envioTcc = {
        ...(s.envioTcc || {}),
        resultado,
        oficioId: oficio?.id || s.envioTcc?.oficioId || null,
        oficioNumero: oficio?.numero || s.envioTcc?.oficioNumero || "",
        categorizadoEn: new Date().toISOString(),
        categorizadoPor: nombreUsuario(),
      };

      if (resultado === "negado") {
        s.niega = {
          notas: "",
          ...(s.niega || {}),
        };
      }

      if (resultado === "concedido") {
        s.amparaProtege = {
          notas: "",
          ...(s.amparaProtege || {}),
        };

        // Terminó la reposición: vuelve a Ampara y Protege
        // listo para un nuevo efecto.
        if (s.amparaProtege.enReposicion) {
          s.amparaProtege.enReposicion = false;
          s.amparaProtege.fase = "";
          s.amparaProtege.efecto = "";

          logSeg(
            s,
            "Reposición concluida: el amparo regresa a Ampara y Protege",
          );
        }
      }

      logSeg(
        s,
        `Envío del TCC: ${etiqueta}. ${
          numeroAmparoDirecto(s)
            ? `No. de Amparo Directo ${numeroAmparoDirecto(s)}`
            : "Pendiente de asignación de No. de Amparo Directo por Oficialía"
        }`,
      );
    });

    if (!ok) {
      mostrarError("No se pudo actualizar el seguimiento del amparo.");
      return;
    }

    closeForm();

    aviso = {
      tipo: "ok",
      texto: `${etiqueta}: resultado categorizado.`,
    };

    refrescar();
  };

  modal.querySelector("#mampdEnvioGuardar").onclick = guardar;
  modal.querySelector("#mampdEnvioCancelar").onclick = closeForm;
}

// Oficios ligados a un amparo, del más reciente al más antiguo.
export function oficiosDeAmparo(amparoId) {
  const oficios = getData("oficios", []);

  return (Array.isArray(oficios) ? oficios : [])
    .filter((o) => String(o.amparoId) === String(amparoId))
    .sort((a, b) =>
      String(b.fecha || b.creadoEn || "").localeCompare(
        String(a.fecha || a.creadoEn || ""),
      ),
    );
}

// Abre el detalle de oficios desde cualquier tabla (p. ej. Ampara y Protege).
export function abrirOficiosDeAmparo(amparoId) {
  const datos = obtenerAmparo(amparoId);
  if (!datos) return;

  abrirOficiosAmparo({
    amparo: datos.amparo,
    seg: datos.seg,
    oficios: oficiosDeAmparo(amparoId),
  });
}

// Detalle de oficios del amparo: misma estructura que el detalle de
// "Expedientes" (encabezado, secciones, lista con iconos e histórico).
function abrirOficiosAmparo(ctx) {
  const { amparo, seg, oficios = [] } = ctx;
  const documentosHTML = oficios
    .map(
      (oficio) => `
        <div
          class="expediente-doc-item${tieneDocumento(oficio) ? " mampd-oficio-clicable" : ""}"
          ${tieneDocumento(oficio) ? `data-oficio-ver="${escapeHTML(oficio.id)}" role="button" tabindex="0" title="Ver documento"` : ""}
        >
          <div class="expediente-history-icon">
            <i class="fa-solid fa-file-lines"></i>
          </div>
          <div class="expediente-doc-content">
            <div class="expediente-history-heading">
              <strong>Oficio ${escapeHTML(oficio.numero || "sin número")}</strong>
              <span class="expediente-doc-type">${
                esOficioDelTcc(oficio) ? "TCC" : "Oficio"
              }</span>
            </div>
            <p>${escapeHTML(
              [
                oficio.procedencia && `Procedencia: ${oficio.procedencia}`,
                oficio.asunto,
              ]
                .filter(Boolean)
                .join(" · ") || "—",
            )}</p>
            <small>
              ${escapeHTML(formatOficioFechaHora(oficio.creadoEn || oficio.fecha))}${
                oficio.estado ? ` · ${escapeHTML(oficio.estado)}` : ""
              }
            </small>
            ${
              tieneDocumento(oficio)
                ? `<span class="mampd-oficio-ver">
                    <i class="fa-solid fa-eye"></i> Ver documento
                    · ${escapeHTML(nombreDocumento(oficio))}
                  </span>`
                : `<small>Sin documento escaneado adjunto.</small>`
            }
          </div>
        </div>
      `,
    )
    .join("");

  const movimientos = oficios
    .map((oficio) => ({
      fecha: oficio.creadoEn || oficio.fecha || "",
      titulo: `Oficio ${oficio.numero || "registrado"}`,
      detalle:
        oficio.asunto ||
        `Oficio vinculado al amparo · ${oficio.estado || "Registrado"}`,
      icono: "fa-file-lines",
    }))
    .concat(
      seg?.envioTcc?.categorizadoEn
        ? [
            {
              fecha: seg.envioTcc.categorizadoEn,
              titulo: "Amparo categorizado",
              detalle:
                seg.envioTcc.resultado === "negado"
                  ? "Amparo negado."
                  : "Amparo concedido.",
              icono: "fa-pen-to-square",
            },
          ]
        : [],
    )
    .sort((a, b) => tiempoOficio(b.fecha) - tiempoOficio(a.fecha));

  const historicoHTML = movimientos
    .map(
      (m) => `
        <div class="expediente-history-item">
          <div class="expediente-history-icon">
            <i class="fa-solid ${m.icono}"></i>
          </div>
          <div class="expediente-history-content">
            <div class="expediente-history-heading">
              <strong>${escapeHTML(m.titulo)}</strong>
              <span>${escapeHTML(formatOficioFechaHora(m.fecha))}</span>
            </div>
            <p>${escapeHTML(m.detalle || "—")}</p>
          </div>
        </div>
      `,
    )
    .join("");

  const campo = (label, valor) => `
    <div class="expediente-detail-field">
      <span>${escapeHTML(label)}</span>
      <strong>${escapeHTML(valor || "—")}</strong>
    </div>`;

  showModal(`
    <div class="expediente-detail-shell" id="mampdOficiosModal">
      <header class="expediente-detail-header">
        <span class="expediente-detail-eyebrow">OFICIOS</span>
        <h2>Oficios del amparo · Expediente ${escapeHTML(amparo.expediente || "—")}</h2>
        <p>Información general, oficios e histórico de movimientos vinculados.</p>
      </header>

      <div class="expediente-detail-content">
        <section class="expediente-detail-section">
          <div class="expediente-detail-section-title">
            <div>
              <h3>Información del amparo</h3>
              <p>Amparo directo al que pertenecen los oficios.</p>
            </div>
          </div>
          <div class="expediente-detail-grid">
            ${campo("Amparo", identificadorAmparo(amparo, seg))}
            ${campo("Expediente", amparo.expediente)}
            ${campo("Quejoso", quejosoDe(amparo, seg))}
            ${campo(
              "Resultado",
              seg?.envioTcc?.resultado
                ? seg.envioTcc.resultado === "negado"
                  ? "Amparo negado"
                  : "Amparo concedido"
                : "Por categorizar",
            )}
          </div>
        </section>

        <section class="expediente-detail-section">
          <div class="expediente-detail-section-title">
            <div>
              <h3>Oficios</h3>
              <p>${oficios.length} oficio(s) registrados para este amparo.</p>
            </div>
          </div>
          <div class="expediente-doc-list">
            ${documentosHTML || '<p class="expediente-history-empty">No hay oficios vinculados a este amparo. Los registrados desde Oficialía aparecerán aquí.</p>'}
          </div>
        </section>

        <section class="expediente-detail-section">
          <div class="expediente-detail-section-title">
            <div>
              <h3>Histórico de actualizaciones</h3>
              <p>Movimientos registrados de los oficios de este amparo.</p>
            </div>
          </div>
          <div class="expediente-history-list">
            ${historicoHTML || '<p class="expediente-history-empty">No hay movimientos vinculados.</p>'}
          </div>
        </section>
      </div>
    </div>
  `);

  const modal = document.getElementById("mampdOficiosModal");

  modal.querySelectorAll("[data-oficio-ver]").forEach((item) => {
    const abrir = () => {
      const oficio = oficios.find(
        (o) => String(o.id) === item.dataset.oficioVer,
      );
      if (oficio) abrirDocumentoOficio(oficio, ctx);
    };

    item.onclick = abrir;
    item.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        abrir();
      }
    };
  });
}

// ---------------------------------------------------------------
// Documento del oficio
// Los oficios de prueba (id "demo-...") no traen archivo porque en
// Amparos Directos no se suben; se les genera un PDF de demostración.
// ---------------------------------------------------------------
function esOficioDemo(oficio) {
  return String(oficio?.id || "").startsWith("demo-");
}

function tieneDocumento(oficio) {
  return Boolean(oficio?.documentoId) || esOficioDemo(oficio);
}

function nombreDocumento(oficio) {
  if (oficio.documentoNombre) return oficio.documentoNombre;
  return esOficioDemo(oficio)
    ? `oficio-${String(oficio.numero || "demo").replace(/[^\w-]+/g, "-")}-prueba.pdf`
    : "Archivo adjunto";
}

async function obtenerDocumentoOficio(oficio) {
  if (oficio.documentoId) {
    const registro = await obtenerArchivoOficio(oficio.documentoId);
    if (registro?.blob) {
      return {
        blob: registro.blob,
        nombre: registro.nombre || nombreDocumento(oficio),
      };
    }
  }

  if (esOficioDemo(oficio)) {
    return {
      blob: new Blob([crearPdfDemo(oficio)], { type: "application/pdf" }),
      nombre: nombreDocumento(oficio),
      demo: true,
    };
  }

  return null;
}

async function abrirDocumentoOficio(oficio, ctx) {
  let doc = null;

  try {
    doc = await obtenerDocumentoOficio(oficio);
  } catch (error) {
    console.error("Error al abrir documento:", error);
  }

  if (!doc?.blob) {
    alert("No se encontró el archivo guardado.");
    return;
  }

  const url = URL.createObjectURL(doc.blob);
  const tipo = doc.blob.type || "";
  const nombre = doc.nombre || "oficio";
  const esPdf = /pdf/i.test(tipo) || /\.pdf$/i.test(nombre);
  const esImagen = /^image\//i.test(tipo);

  const visor = esPdf
    ? `<iframe class="mampd-oficio-visor" src="${url}" title="${escapeHTML(nombre)}"></iframe>`
    : esImagen
      ? `<img class="mampd-oficio-visor-img" src="${url}" alt="${escapeHTML(nombre)}" />`
      : `<p class="expediente-history-empty">Este tipo de archivo no tiene vista previa. Usa "Descargar".</p>`;

  showModal(`
    <div class="expediente-detail-shell" id="mampdOficioDocModal">
      <header class="expediente-detail-header">
        <span class="expediente-detail-eyebrow">OFICIOS</span>
        <h2>Oficio ${escapeHTML(oficio.numero || "sin número")}</h2>
        <p>
          ${escapeHTML(nombre)}${doc.demo ? " · Documento de prueba" : ""}
        </p>
      </header>

      <div class="expediente-detail-content">
        <section class="expediente-detail-section">
          ${visor}
        </section>
      </div>

      <footer class="mampd-oficio-doc-footer">
        <button type="button" class="mesas-secondary-btn" id="mampdOficioDocVolver">
          <i class="fa-solid fa-arrow-left"></i> Volver a oficios
        </button>
        <button type="button" class="mesas-primary-btn" id="mampdOficioDocDescargar">
          <i class="fa-solid fa-file-arrow-down"></i> Descargar
        </button>
      </footer>
    </div>
  `);

  const modal = document.getElementById("mampdOficioDocModal");

  modal.querySelector("#mampdOficioDocVolver").onclick = () => {
    URL.revokeObjectURL(url);
    abrirOficiosAmparo(ctx);
  };

  modal.querySelector("#mampdOficioDocDescargar").onclick = () => {
    const link = document.createElement("a");
    link.href = url;
    link.download = nombre;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };
}

// PDF de una página, sin dependencias, con los datos del oficio.
function crearPdfDemo(oficio) {
  // Solo ASCII: acentos/ñ como escapes octales (Latin-1 = WinAnsi).
  const esc = (t) =>
    String(t ?? "")
      .replace(/[\\()]/g, "\\$&")
      .replace(/[^\x20-\x7e]/g, (c) => {
        const n = c.charCodeAt(0);
        return n < 256 ? `\\${n.toString(8).padStart(3, "0")}` : "?";
      });

  const lineas = [
    [20, `Oficio ${oficio.numero || "sin numero"}`],
    [12, `Fecha: ${formatFecha(oficio.fecha)}`],
    [12, `Procedencia: ${oficio.procedencia || "-"}`],
    [12, `Expediente: ${oficio.expediente || "-"}`],
    [12, `Asunto: ${oficio.asunto || "-"}`],
    [12, ""],
    [11, "Documento de prueba generado para demostracion."],
    [11, "En Amparos Directos los oficios no se suben; este archivo"],
    [11, "solo sirve para probar la vista del documento."],
  ];

  let y = 720;
  const texto = lineas
    .map(([size, t]) => {
      const out = `BT /F1 ${size} Tf 60 ${y} Td (${esc(t)}) Tj ET`;
      y -= size + 12;
      return out;
    })
    .join("\n");

  const objetos = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${texto.length} >>\nstream\n${texto}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  ];

  let pdf = "%PDF-1.4\n";
  const offsets = [];

  objetos.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });

  const xref = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((off) => {
    pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;

  return pdf;
}

function tiempoOficio(valor) {
  const t = new Date(valor).getTime();
  return Number.isNaN(t) ? 0 : t;
}

function formatOficioFechaHora(valor) {
  if (!valor) return "—";
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return String(valor);
  return fecha.toLocaleString("es-MX", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}
