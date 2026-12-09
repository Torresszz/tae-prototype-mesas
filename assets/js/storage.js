// =====================================================
// STORAGE
// Manejo de LocalStorage
//
// Los archivos (PDF / Word) se guardan como "data:..." dentro de
// los registros. LocalStorage solo admite unos 5 MB por sitio, así
// que un par de acuerdos grandes lo llenaban (QuotaExceededError).
//
// Ahora, al guardar, cada archivo grande se aparta a IndexedDB
// (sin límite práctico) y en LocalStorage queda solo una
// referencia "idbref:<id>". Al leer, la referencia se cambia otra
// vez por el archivo, así que el resto del sistema no nota nada.
// Los archivos se cargan en memoria al abrir la página (await de
// nivel superior), antes de que cualquier módulo lea datos.
// =====================================================

const REF = "idbref:";
const UMBRAL_ARCHIVO = 20000; // caracteres de un "data:..." para apartarlo

const DB_ARCHIVOS = "tae_archivos_storage";
const STORE_ARCHIVOS = "archivos";

const cacheArchivos = new Map();
const pendientesIDB = new Set();

function abrirDBArchivos() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB no disponible"));

      return;
    }

    const request = indexedDB.open(DB_ARCHIVOS, 1);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE_ARCHIVOS)) {
        db.createObjectStore(STORE_ARCHIVOS, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function escribirArchivosIDB(entradas) {
  if (!entradas.length) return;

  const db = await abrirDBArchivos();

  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ARCHIVOS, "readwrite");
    const store = tx.objectStore(STORE_ARCHIVOS);

    entradas.forEach(([id, valor]) => store.put({ id, valor }));

    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error("Escritura cancelada"));
  });

  db.close();
}

async function leerArchivosIDB() {
  const db = await abrirDBArchivos();

  const filas = await new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ARCHIVOS, "readonly");
    const request = tx.objectStore(STORE_ARCHIVOS).getAll();

    request.onsuccess = () => resolve(request.result || []);
    request.onerror = () => reject(request.error);
  });

  db.close();

  return filas;
}

// Id estable por contenido: el mismo archivo no se duplica.
function idDeArchivo(texto) {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;

  for (let i = 0; i < texto.length; i += 1) {
    const c = texto.charCodeAt(i);

    h1 = Math.imul(h1 ^ c, 16777619) >>> 0;
    h2 = Math.imul(h2 + c, 2246822519) >>> 0;
  }

  return `f${texto.length.toString(36)}${h1.toString(36)}${h2.toString(36)}`;
}

function esArchivoGrande(valor) {
  return (
    typeof valor === "string" &&
    valor.length > UMBRAL_ARCHIVO &&
    valor.startsWith("data:")
  );
}

// Devuelve el JSON listo para LocalStorage y los archivos nuevos
// que hay que escribir en IndexedDB.
function serializar(data) {
  const nuevos = [];

  const texto = JSON.stringify(data, (_clave, valor) => {
    if (!esArchivoGrande(valor)) return valor;

    const id = idDeArchivo(valor);

    if (!cacheArchivos.has(id)) {
      cacheArchivos.set(id, valor);
      nuevos.push([id, valor]);
    }

    return REF + id;
  });

  return { texto, nuevos };
}

function deserializar(texto) {
  if (!texto.includes(REF)) return JSON.parse(texto);

  return JSON.parse(texto, (_clave, valor) => {
    if (typeof valor === "string" && valor.startsWith(REF)) {
      return cacheArchivos.get(valor.slice(REF.length)) ?? valor;
    }

    return valor;
  });
}

function guardarEnIDB(nuevos) {
  if (!nuevos.length) return;

  const tarea = escribirArchivosIDB(nuevos).catch((error) => {
    console.error("No se pudieron apartar archivos a IndexedDB:", error);
  });

  pendientesIDB.add(tarea);
  tarea.finally(() => pendientesIDB.delete(tarea));
}

// Espera a que terminen las escrituras de archivos pendientes.
export function archivosGuardados() {
  return Promise.all([...pendientesIDB]);
}

export function saveData(key, data) {
  const { texto, nuevos } = serializar(data);

  guardarEnIDB(nuevos);

  try {
    localStorage.setItem(key, texto);
  } catch (error) {
    if (error?.name === "QuotaExceededError") {
      console.error(
        `Sin espacio en el navegador al guardar "${key}" (${texto.length} caracteres).`,
      );
    }

    throw error;
  }
}

export function getData(key, fallback = []) {
  try {
    const data = localStorage.getItem(key);

    if (!data) {
      return fallback;
    }

    return deserializar(data);
  } catch (error) {
    console.error("Error leyendo storage:", key, error);

    return fallback;
  }
}

// ------------------------------------------------------------
// ARRANQUE: cargar archivos apartados y liberar LocalStorage
// ------------------------------------------------------------

async function prepararArchivos() {
  try {
    const filas = await leerArchivosIDB();

    filas.forEach((fila) => cacheArchivos.set(fila.id, fila.valor));
  } catch (error) {
    console.warn("Archivos de IndexedDB no disponibles:", error);

    return;
  }

  // Registros guardados antes de este cambio: se apartan sus
  // archivos grandes. Primero se escribe en IndexedDB y solo
  // después se reemplaza en LocalStorage, para no perder nada.
  const claves = [];

  for (let i = 0; i < localStorage.length; i += 1) {
    const clave = localStorage.key(i);
    const valor = localStorage.getItem(clave) || "";

    if (valor.length > UMBRAL_ARCHIVO && valor.includes('"data:')) {
      claves.push(clave);
    }
  }

  for (const clave of claves) {
    try {
      const datos = deserializar(localStorage.getItem(clave));
      const { texto, nuevos } = serializar(datos);

      await escribirArchivosIDB(nuevos);
      localStorage.setItem(clave, texto);
    } catch (error) {
      console.warn(`No se pudo optimizar "${clave}":`, error);
    }
  }
}

await Promise.race([
  prepararArchivos(),
  new Promise((resolve) => setTimeout(resolve, 4000)),
]);

// Obtiene la lista actualizada de nombres de entes que están activos
export function getEntesActivos() {
  const entes = getData("entes", []);

  // Si aún no se han cargado en localStorage, se retorna arreglo vacío
  // o la lista activa
  return entes
    .filter((ente) => ente.activo)
    .map((ente) => ente.nombre);
}


export function removeData(key) {
  localStorage.removeItem(key);
}

export function clearStorage() {
  localStorage.clear();
}
