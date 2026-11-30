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

function abrirOficiosAmparo({ amparo, oficios = [] }) {
  const lista = oficios.length
    ? oficios
        .map(
          (oficio) => `
        <article class="mampd-oficio-card">
          <header class="mampd-oficio-card-header">
            <strong>
              ${escapeHTML(oficio.numero || "Oficio sin número")}
            </strong>
            <span>${escapeHTML(formatFecha(oficio.fecha))}</span>
          </header>

          <p>
            <strong>Procedencia:</strong>
            ${escapeHTML(oficio.procedencia || "—")}
          </p>

          <p>
            <strong>Asunto:</strong>
            ${escapeHTML(oficio.asunto || "—")}
          </p>

          ${
            oficio.documentoId
              ? `
                <button
                  type="button"
                  class="mesas-secondary-btn"
                  data-oficio-archivo="${escapeHTML(oficio.documentoId)}"
                >
                  <i class="fa-solid fa-file-arrow-down"></i>
                  Abrir documento
                </button>
                <small class="mampd-pend-sub">
                  ${escapeHTML(oficio.documentoNombre || "Archivo adjunto")}
                </small>
              `
              : `
                <small class="mampd-pend-sub">
                  No hay documento escaneado adjunto.
                </small>
              `
          }
        </article>
      `,
        )
        .join("")
    : `
      <div class="mesas-empty-state">
        <strong>No hay oficios vinculados a este amparo.</strong>
        <span>Los oficios registrados desde Oficialía aparecerán aquí.</span>
      </div>
    `;

  showModal(`
    <div class="mesas-modal-shell" id="mampdOficiosModal">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step">
          <i class="fa-solid fa-folder-open"></i>
        </div>

        <div class="mesas-modal-header-text">
          <h2>Oficios del amparo</h2>
          <p>
            Expediente ${escapeHTML(amparo.expediente || "—")}
          </p>
        </div>
      </header>

      <div class="mesas-modal-body">
        <div class="mampd-oficios-lista">
          ${lista}
        </div>
      </div>

      <footer class="mesas-modal-footer">
        <button
          type="button"
          class="mesas-modal-cancel"
          id="mampdOficiosCerrar"
        >
          Cerrar
        </button>
      </footer>
    </div>
  `);

  const modal = document.getElementById("mampdOficiosModal");

  modal.querySelector("#mampdOficiosCerrar").onclick = closeForm;

  modal.querySelectorAll("[data-oficio-archivo]").forEach((boton) => {
    boton.onclick = async () => {
      const id = boton.dataset.oficioArchivo;

      try {
        const registro = await obtenerArchivoOficio(id);

        if (!registro?.blob) {
          alert("No se encontró el archivo guardado.");
          return;
        }

        const url = URL.createObjectURL(registro.blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = registro.nombre || "oficio";
        link.target = "_blank";
        link.rel = "noopener";

        document.body.appendChild(link);
        link.click();
        link.remove();

        // Se conserva la URL unos segundos para permitir que el navegador
        // inicie la descarga/apertura.
        setTimeout(() => URL.revokeObjectURL(url), 60000);
      } catch (error) {
        console.error("Error al abrir documento:", error);
        alert("No se pudo abrir el documento.");
      }
    };
  });
}
