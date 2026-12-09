// ============================================================
// ANEXAR EXPEDIENTE
// assets/js/modules/anexos.js
//
// Al registrar una demanda, si el actor ya tiene un expediente, Oficialía
// puede marcar "Anexar expediente". El expediente nuevo se crea igual
// (con su propio número), pero queda con candado:
//   "Anexado a: <número del expediente anterior>".
// Solo se anexa si la casilla se marca.
//
// Datos: expediente.anexadoA / anexadoEn / anexadoPor y
//        demanda.anexadoA (llave "demandas").
// ⚠️ Interpretación: se compara el nombre del ACTOR (cada nombre por
// separado, sin importar mayúsculas ni acentos). El expediente anexado
// va a la misma mesa que el expediente al que se anexó.
// ============================================================

import { escapeHTML } from "../utils.js";

let cacheTexto = null;
let cacheExpedientes = [];

// Lectura con caché: se usa en cada fila de las tablas.
function expedientes() {
  const texto = localStorage.getItem("expedientes") || "[]";

  if (texto !== cacheTexto) {
    cacheTexto = texto;

    try {
      const datos = JSON.parse(texto);

      cacheExpedientes = Array.isArray(datos) ? datos : [];
    } catch {
      cacheExpedientes = [];
    }
  }

  return cacheExpedientes;
}

const numeroDe = (expediente) =>
  String(expediente?.numero || expediente?.expediente || "").trim();

export function normalizarNombre(texto) {
  return String(texto || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase();
}

function nombresDe(valor) {
  const lista = Array.isArray(valor) ? valor : String(valor || "").split(",");

  return lista.map(normalizarNombre).filter((nombre) => nombre.length > 2);
}

// Expedientes guardados cuyo actor coincide con alguno de los nombres.
// Si el expediente encontrado ya está anexado, se propone el principal.
export function expedientesDelActor(nombres) {
  const buscados = new Set(nombresDe(nombres));

  if (!buscados.size) return [];

  const porNumero = new Map(expedientes().map((e) => [numeroDe(e), e]));
  const encontrados = new Map();

  expedientes().forEach((expediente) => {
    const actores = nombresDe(expediente.actores || expediente.actor);

    if (!actores.some((nombre) => buscados.has(nombre))) return;

    const principal = expediente.anexadoA
      ? porNumero.get(String(expediente.anexadoA)) || expediente
      : expediente;

    encontrados.set(numeroDe(principal), principal);
  });

  // El más antiguo primero: es el que se propone para anexar.
  return [...encontrados.values()].sort((a, b) =>
    String(a.creadoEn || a.fecha || "").localeCompare(String(b.creadoEn || b.fecha || "")) ||
    numeroDe(a).localeCompare(numeroDe(b)),
  );
}

// Número del expediente al que está anexado (o "").
export function anexadoA(numeroOExpediente) {
  if (numeroOExpediente && typeof numeroOExpediente === "object" && numeroOExpediente.anexadoA) {
    return String(numeroOExpediente.anexadoA);
  }

  const numero =
    typeof numeroOExpediente === "object" ? numeroDe(numeroOExpediente) : String(numeroOExpediente || "").trim();

  if (!numero) return "";

  const expediente = expedientes().find((e) => numeroDe(e) === numero);

  return expediente?.anexadoA ? String(expediente.anexadoA) : "";
}

// Expedientes anexados a este.
export function anexosDe(numero) {
  const buscado = String(numero || "").trim();

  return expedientes()
    .filter((e) => String(e.anexadoA || "") === buscado)
    .map(numeroDe);
}

export function expedientePorNumero(numero) {
  const buscado = String(numero || "").trim();

  return expedientes().find((e) => numeroDe(e) === buscado) || null;
}

// Etiqueta con candado para listas y tablas.
export function renderCandadoAnexo(numeroOExpediente) {
  const principal = anexadoA(numeroOExpediente);

  if (!principal) return "";

  return `
    <span class="anexo-candado" title="Expediente anexado a ${escapeHTML(principal)}">
      <i class="fa-solid fa-lock"></i>
      Anexado a: ${escapeHTML(principal)}
    </span>`;
}

// Aviso para la carátula / detalle del expediente.
export function renderAvisoAnexo(numero) {
  const principal = anexadoA(numero);
  const anexos = anexosDe(numero);

  if (!principal && !anexos.length) return "";

  return `
    <div class="anexo-aviso ${principal ? "anexado" : ""}">
      <i class="fa-solid ${principal ? "fa-lock" : "fa-paperclip"}"></i>
      <div>
        ${
          principal
            ? `<strong>Anexado a: ${escapeHTML(principal)}</strong>
               <p>Este expediente se anexó al expediente ${escapeHTML(principal)}; se consulta, pero se trabaja en el expediente principal.</p>`
            : `<strong>Expedientes anexados</strong>
               <p>${anexos.map(escapeHTML).join(", ")}</p>`
        }
      </div>
    </div>`;
}
