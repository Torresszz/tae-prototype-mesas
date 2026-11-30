// =====================================================
// STORAGE FILES - IndexedDB
// Almacenamiento de archivos binarios (PDF/DOCX)
// =====================================================

const DB_NAME = "tae_documentos";
const DB_VERSION = 1;
const STORE_NAME = "oficioFiles";

function abrirDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function guardarArchivoOficio(id, archivo) {
  const db = await abrirDB();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");

    tx.objectStore(STORE_NAME).put({
      id,
      nombre: archivo.name,
      tipo: archivo.type,
      blob: archivo,
      guardadoEn: new Date().toISOString(),
    });

    tx.oncomplete = () => {
      db.close();
      resolve(id);
    };

    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };

    tx.onabort = () => {
      db.close();
      reject(tx.error || new Error("No se pudo guardar el archivo."));
    };
  });
}

export async function obtenerArchivoOficio(id) {
  if (!id) return null;

  const db = await abrirDB();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const request = tx.objectStore(STORE_NAME).get(id);

    request.onsuccess = () => {
      const resultado = request.result || null;
      db.close();
      resolve(resultado);
    };

    request.onerror = () => {
      db.close();
      reject(request.error);
    };
  });
}

export async function eliminarArchivoOficio(id) {
  if (!id) return;

  const db = await abrirDB();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);

    tx.oncomplete = () => {
      db.close();
      resolve();
    };

    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}
