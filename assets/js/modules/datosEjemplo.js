// ============================================================
// DATOS DE EJEMPLO: QUITAR / CARGAR SIN BORRAR
// assets/js/modules/datosEjemplo.js
//
// "Quitar" aparta los registros de ejemplo de cada módulo a un
// respaldo en IndexedDB: dejan de verse, pero no se borran.
// "Cargar" los regresa tal como estaban. Si nunca se apartaron,
// los genera desde cero (cargarTodosLosDatosDemo).
//
// La primera vez que se abre esta versión los datos de ejemplo que
// ya había se apartan solos, para que no salgan en todos lados.
// ============================================================

import { getData, saveData } from "../storage.js";

const CLAVE_ESTADO = "datosEjemploEstado"; // "visibles" | "ocultos"
const DB = "tae_datos_ejemplo";
const STORE = "respaldo";
const ID_RESPALDO = "respaldo";

// Catálogos, usuarios y configuración: nunca se tocan.
const CLAVES_PROTEGIDAS = new Set([
  CLAVE_ESTADO,
  "usuarios",
  "entes",
  "actosDemandados",
  "actosDemandadosAgregados",
  "mesasListasConfig",
  "tribunalSession",
]);

// Números de expediente que solo usan los datos de ejemplo
// (los expedientes reales de Oficialía son EXP-AAAA-NNN).
const EXPEDIENTES_EJEMPLO = new Set([
  "045/2021",
  "087/2020",
  "OJC-012/2026",
  "EXP-2026-901",
  "EXP-2026-902",
  "EXP-2026-903",
  "200/2026",
  "202/2026",
  ...rango(120, 142),
  ...rango(300, 302),
  ...rango(320, 325),
  ...rango(400, 402),
  ...Array.from({ length: 9 }, (_, i) => `EXH-00${i + 1}/2026`),
]);

function rango(desde, hasta) {
  const lista = [];

  for (let n = desde; n <= hasta; n += 1) lista.push(`${n}/2026`);

  return lista;
}

const RE_ID_EJEMPLO = /(^|[-_])demo|^AMP-|^AI-|^REG-DEMO/i;

function numeroDe(registro) {
  return String(
    registro?.expediente ||
      registro?.numero ||
      registro?.numeroExpediente ||
      "",
  ).trim();
}

export function esRegistroEjemplo(registro) {
  if (!registro || typeof registro !== "object") return false;

  if (RE_ID_EJEMPLO.test(String(registro.id || ""))) return true;

  if (
    Object.keys(registro).some(
      (clave) => /demo/i.test(clave) && registro[clave],
    )
  ) {
    return true;
  }

  if (/demo/i.test(String(registro.eventoId || ""))) return true;

  if (/^AMP-/.test(String(registro.amparoId || ""))) return true;

  return EXPEDIENTES_EJEMPLO.has(numeroDe(registro));
}

function leer(clave) {
  const texto = localStorage.getItem(clave) || "";

  return /^[[{]/.test(texto.trim()) ? getData(clave, null) : null;
}

function esClaveEjemplo(clave) {
  return (
    EXPEDIENTES_EJEMPLO.has(String(clave)) ||
    /^AMP-|demo/i.test(String(clave))
  );
}

// ------------------------------------------------------------
// RESPALDO EN INDEXEDDB
// ------------------------------------------------------------

function abrir() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);

    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) {
        request.result.createObjectStore(STORE, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function operar(modo, accion) {
  const db = await abrir();

  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, modo);
      const request = accion(tx.objectStore(STORE));

      tx.oncomplete = () => resolve(request?.result);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error || new Error("Operación cancelada"));
    });
  } finally {
    db.close();
  }
}

async function leerRespaldo() {
  return (await operar("readonly", (s) => s.get(ID_RESPALDO))) || null;
}

async function escribirRespaldo(respaldo) {
  await operar("readwrite", (s) => s.put({ ...respaldo, id: ID_RESPALDO }));
}

async function borrarRespaldo() {
  await operar("readwrite", (s) => s.delete(ID_RESPALDO));
}

// ------------------------------------------------------------
// ESTADO
// ------------------------------------------------------------

export function datosEjemploVisibles() {
  return localStorage.getItem(CLAVE_ESTADO) === "visibles";
}

function marcarEstado(estado) {
  localStorage.setItem(CLAVE_ESTADO, estado);
}

export async function resumenDatosEjemplo() {
  let respaldo = null;

  try {
    respaldo = await leerRespaldo();
  } catch (error) {
    console.warn("Respaldo de datos de ejemplo no disponible:", error);
  }

  const apartados = Object.values(respaldo?.claves || {}).reduce(
    (total, item) => total + (item.cantidad || 0),
    0,
  );

  return {
    visibles: datosEjemploVisibles(),
    apartados,
    hayRespaldo: Boolean(respaldo && apartados),
  };
}

// ------------------------------------------------------------
// QUITAR: aparta todo lo de ejemplo al respaldo
// ------------------------------------------------------------

export async function quitarDatosEjemplo() {
  const previo = (await leerRespaldo().catch(() => null)) || { claves: {} };
  const claves = { ...(previo.claves || {}) };
  const cambios = [];
  let total = 0;

  for (let i = 0; i < localStorage.length; i += 1) {
    const clave = localStorage.key(i);

    if (!clave || CLAVES_PROTEGIDAS.has(clave)) continue;

    const valor = leer(clave);

    if (Array.isArray(valor)) {
      const ejemplo = valor.filter(esRegistroEjemplo);

      if (!ejemplo.length) continue;

      const anterior = claves[clave]?.tipo === "lista" ? claves[clave].items : [];

      claves[clave] = {
        tipo: "lista",
        items: [...anterior, ...ejemplo],
        cantidad: anterior.length + ejemplo.length,
      };
      cambios.push([clave, valor.filter((r) => !esRegistroEjemplo(r))]);
      total += ejemplo.length;
    } else if (valor && typeof valor === "object") {
      const llaves = Object.keys(valor).filter(
        (k) => esClaveEjemplo(k) || esRegistroEjemplo(valor[k]),
      );

      if (!llaves.length) continue;

      const anterior = claves[clave]?.tipo === "mapa" ? claves[clave].items : {};
      const items = { ...anterior };
      const resto = { ...valor };

      llaves.forEach((k) => {
        items[k] = valor[k];
        delete resto[k];
      });

      claves[clave] = {
        tipo: "mapa",
        items,
        cantidad: Object.keys(items).length,
      };
      cambios.push([clave, resto]);
      total += llaves.length;
    } else if (/demo/i.test(clave)) {
      claves[clave] = {
        tipo: "texto",
        items: localStorage.getItem(clave),
        cantidad: 1,
      };
      cambios.push([clave, undefined]);
      total += 1;
    }
  }

  // Primero se asegura el respaldo y luego se quitan los datos.
  await escribirRespaldo({ claves, actualizado: new Date().toISOString() });

  cambios.forEach(([clave, resto]) => {
    if (resto === undefined) localStorage.removeItem(clave);
    else saveData(clave, resto);
  });

  marcarEstado("ocultos");

  return total;
}

// ------------------------------------------------------------
// CARGAR: regresa el respaldo o genera datos nuevos
// ------------------------------------------------------------

export async function cargarDatosEjemplo() {
  const respaldo = await leerRespaldo().catch(() => null);
  const claves = respaldo?.claves || {};

  if (!Object.keys(claves).length) {
    const { cargarTodosLosDatosDemo } = await import("./demoGlobal.js");
    const resultados = await cargarTodosLosDatosDemo();

    marcarEstado("visibles");

    return { origen: "generados", resultados };
  }

  let total = 0;

  Object.entries(claves).forEach(([clave, { tipo, items }]) => {
    if (tipo === "lista") {
      const actuales = getData(clave, []);
      const lista = Array.isArray(actuales) ? actuales : [];
      const ids = new Set(lista.map((r) => r?.id).filter(Boolean));
      const nuevos = items.filter((r) => !r?.id || !ids.has(r.id));

      saveData(clave, [...nuevos, ...lista]);
      total += nuevos.length;
    } else if (tipo === "mapa") {
      const actuales = getData(clave, {});
      const mapa = actuales && !Array.isArray(actuales) ? actuales : {};

      saveData(clave, { ...items, ...mapa });
      total += Object.keys(items).length;
    } else if (tipo === "texto" && localStorage.getItem(clave) === null) {
      localStorage.setItem(clave, items);
      total += 1;
    }
  });

  await borrarRespaldo();
  marcarEstado("visibles");

  return { origen: "respaldo", total };
}

// ------------------------------------------------------------
// PRIMERA VEZ: apartar los datos de ejemplo que ya existían
// ------------------------------------------------------------

export async function prepararDatosEjemplo() {
  if (localStorage.getItem(CLAVE_ESTADO)) return;

  try {
    await quitarDatosEjemplo();
  } catch (error) {
    console.warn("No se pudieron apartar los datos de ejemplo:", error);
  }
}
