// ============================================================
// TERCEROS DE LA DEMANDA (Mesas)
// assets/js/modules/mesas/terceros.js
//
// Los terceros los captura Oficialía al registrar la demanda
// (demandas[].terceros = [{ id, tipo, nombre }]). En Mesas, a cada
// tercero se le puede poner la etiqueta "Se niega a llamamiento":
// un tercero con esa etiqueta NO sale en las listas de acuerdos.
//
// La etiqueta se guarda en mesasDemandas[numero].tercerosNegados
// (ids de los terceros) junto con quién y cuándo la puso.
// ============================================================

import { getData, saveData } from "../../storage.js";
import { escapeHTML } from "../../utils.js";
import { showModal, closeForm } from "../../forms/formHelper.js";
import { getSession } from "../../auth.js";
import { getNumeroExpediente } from "./mesaUtils.js";

const KEY_DEMANDAS_MESA = "mesasDemandas";

function arreglo(clave) {
  const datos = getData(clave, []);

  return Array.isArray(datos) ? datos : [];
}

const claveTercero = (tercero, indice) =>
  String(tercero?.id || tercero?.nombre || `t${indice}`);

// Terceros registrados por Oficialía para el expediente.
export function tercerosDeExpediente(numero) {
  const numeroTexto = String(numero || "");
  const expediente = arreglo("expedientes").find(
    (item) => getNumeroExpediente(item) === numeroTexto,
  );
  const demanda = arreglo("demandas").find(
    (item) =>
      (expediente?.demandaId && item.id === expediente.demandaId) ||
      String(item.expediente || "") === numeroTexto,
  );
  const lista = Array.isArray(demanda?.terceros) ? demanda.terceros : [];

  return lista
    .map((tercero, indice) => ({
      clave: claveTercero(tercero, indice),
      nombre: String(tercero?.nombre || tercero || "").trim(),
    }))
    .filter((tercero) => tercero.nombre);
}

export function tercerosNegados(numero) {
  const registro = (getData(KEY_DEMANDAS_MESA, {}) || {})[String(numero)];

  return new Set(
    Array.isArray(registro?.tercerosNegados) ? registro.tercerosNegados : [],
  );
}

// Terceros que SÍ se publican en listas (sin la etiqueta).
export function tercerosParaLista(numero) {
  const negados = tercerosNegados(numero);

  return tercerosDeExpediente(numero)
    .filter((tercero) => !negados.has(tercero.clave))
    .map((tercero) => tercero.nombre);
}

// Texto corto para tablas: "Nombre, Otro".
export function textoTerceros(numero) {
  const terceros = tercerosDeExpediente(numero);

  return terceros.length ? terceros.map((t) => t.nombre).join(", ") : "";
}

function guardarNegados(numero, claves) {
  const demandas = getData(KEY_DEMANDAS_MESA, {}) || {};
  const registro = demandas[numero] || {
    radicacion: "en-proceso",
    categoria: "por-radicar",
    calificacion: null,
    acuerdo: null,
  };

  registro.tercerosNegados = claves;
  registro.tercerosNegadosEn = new Date().toISOString();
  registro.tercerosNegadosPor = getSession()?.nombre || "";

  demandas[numero] = registro;
  saveData(KEY_DEMANDAS_MESA, demandas);
}

// Modal para poner o quitar la etiqueta.
export function abrirTerceros(numero, alGuardar = () => {}) {
  const terceros = tercerosDeExpediente(numero);
  const negados = tercerosNegados(numero);

  showModal(`
    <div class="mesas-modal-shell">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid fa-users"></i></div>
        <div class="mesas-modal-header-text">
          <h2>Terceros</h2>
          <p>Expediente ${escapeHTML(numero)}</p>
        </div>
      </header>
      <div class="mesas-modal-body">
        ${
          terceros.length
            ? `
          <p class="mesas-terceros-ayuda">
            Marca <strong>"Se niega a llamamiento"</strong> en los terceros que no deben
            aparecer en las listas de acuerdos.
          </p>
          <ul class="mesas-terceros-lista" id="mesasTercerosLista">
            ${terceros
              .map(
                (tercero) => `
              <li>
                <span class="mesas-terceros-nombre">${escapeHTML(tercero.nombre)}</span>
                <label class="mesas-terceros-toggle">
                  <input type="checkbox" data-tercero-clave="${escapeHTML(tercero.clave)}"
                    ${negados.has(tercero.clave) ? "checked" : ""}>
                  <span>Se niega a llamamiento</span>
                </label>
              </li>`,
              )
              .join("")}
          </ul>`
            : `<p class="mesas-terceros-ayuda">Oficialía no registró terceros en esta demanda.</p>`
        }
      </div>
      <footer class="mesas-modal-footer">
        <button type="button" class="mesas-modal-cancel" id="mesasTercerosCancelar">Cancelar</button>
        ${
          terceros.length
            ? `<button type="button" class="mesas-modal-confirm" id="mesasTercerosGuardar">Guardar</button>`
            : ""
        }
      </footer>
    </div>
  `);

  document.getElementById("mesasTercerosCancelar").onclick = closeForm;

  const guardar = document.getElementById("mesasTercerosGuardar");

  if (guardar) {
    guardar.onclick = () => {
      const claves = Array.from(
        document.querySelectorAll("#mesasTercerosLista [data-tercero-clave]:checked"),
      ).map((input) => input.dataset.terceroClave);

      guardarNegados(numero, claves);
      closeForm();
      alGuardar();
    };
  }
}

// Etiquetas para mostrar en tablas/detalle: [{ nombre, negado }]
export function tercerosConEtiqueta(numero) {
  const negados = tercerosNegados(numero);

  return tercerosDeExpediente(numero).map((tercero) => ({
    nombre: tercero.nombre,
    negado: negados.has(tercero.clave),
  }));
}
