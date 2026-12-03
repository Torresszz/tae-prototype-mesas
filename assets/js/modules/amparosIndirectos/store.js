// ============================================================
// ALMACENAMIENTO - AMPAROS INDIRECTOS
// assets/js/modules/amparosIndirectos/store.js
// ============================================================

import { getData, saveData } from "../../storage.js";

import {
  createId,
  getTipoAmparo,
} from "../../utils.js";

import { getSession } from "../../auth.js";

import {
  CONFIGURACION_INICIAL,
} from "./catalogos.js";

// ============================================================
// CLAVES DE ALMACENAMIENTO
// ============================================================

export const KEYS = Object.freeze({
  amparos: "aiAmparos",
  recepciones: "aiRecepciones",
  informes: "aiInformes",
  plazos: "aiPlazos",
  resoluciones: "aiResoluciones",
  cumplimientos: "aiCumplimientos",
  documentos: "aiDocumentos",
  localizaciones: "aiLocalizaciones",
  etapas: "aiEtapasJuicio",
  solicitudes: "aiSolicitudes",
  bitacora: "aiBitacora",
  configuracion: "aiConfiguracion",
});

// Claves compartidas: solamente para consulta.

const KEY_OFICIALIA = "amparos";
const KEY_EXPEDIENTES = "expedientes";
const KEY_OFICIOS = "oficios";

// ============================================================
// FUNCIONES GENERALES
// ============================================================

export function ahoraISO() {
  return new Date().toISOString();
}

export function nombreUsuario() {
  const session = getSession();

  return (
    session?.nombre ||
    session?.email ||
    "Sistema"
  );
}

export function mismoId(a, b) {
  return (
    a != null &&
    b != null &&
    String(a) === String(b)
  );
}

// ============================================================
// VALIDAR COLECCIÓN
// ============================================================

function obtenerClave(coleccion) {
  if (
    !Object.hasOwn(KEYS, coleccion) ||
    coleccion === "configuracion"
  ) {
    throw new Error(
      `Colección no válida: ${coleccion}`
    );
  }

  return KEYS[coleccion];
}

// ============================================================
// CONSULTAR REGISTROS
// ============================================================

export function listar(coleccion) {
  const registros = getData(
    obtenerClave(coleccion),
    []
  );

  if (!Array.isArray(registros)) {
    throw new Error(
      `Datos incorrectos en ${coleccion}.`
    );
  }

  return registros;
}

export function obtener(coleccion, id) {
  return (
    listar(coleccion).find(
      item => mismoId(item.id, id)
    ) || null
  );
}

// ============================================================
// CONSULTAR REGISTROS POR AMPARO
// ============================================================

export function listarPorAmparo(
  coleccion,
  amparoId
) {
  return listar(coleccion).filter(
    item => mismoId(item.amparoId, amparoId)
  );
}

// ============================================================
// VALIDAR RELACIONES
// ============================================================

function validarRelacion(coleccion, registro) {
  if (coleccion === "amparos") {
    return;
  }

  if (!registro.amparoId) {
    throw new Error(
      "El registro debe estar vinculado a un amparo."
    );
  }

  const amparo = obtener(
    "amparos",
    registro.amparoId
  );

  if (!amparo) {
    throw new Error(
      "No se encontró el amparo relacionado."
    );
  }
}

// ============================================================
// CREAR REGISTRO
// ============================================================

export function crearRegistro(
  coleccion,
  datos = {}
) {
  const registros = listar(coleccion);

  const registro = {
    ...datos,

    id: String(datos.id || createId()),

    creadoEn: ahoraISO(),

    creadoPor: nombreUsuario(),

    actualizadoEn: null,

    actualizadoPor: null,
  };

  if (
    registros.some(
      item => mismoId(item.id, registro.id)
    )
  ) {
    throw new Error(
      "Ya existe un registro con ese identificador."
    );
  }

  validarRelacion(coleccion, registro);

  registros.push(registro);

  saveData(
    obtenerClave(coleccion),
    registros
  );

  return registro;
}

// ============================================================
// ACTUALIZAR REGISTRO
// ============================================================

export function actualizarRegistro(
  coleccion,
  id,
  cambios = {}
) {
  if (coleccion === "bitacora") {
    throw new Error(
      "Los movimientos de bitácora no se pueden editar."
    );
  }

  const registros = listar(coleccion);

  const index = registros.findIndex(
    item => mismoId(item.id, id)
  );

  if (index === -1) {
    throw new Error(
      "No se encontró el registro solicitado."
    );
  }

  const anterior = registros[index];

  const actualizado = {
    ...anterior,
    ...cambios,

    // Conservar identidad y datos de creación.

    id: anterior.id,

    creadoEn: anterior.creadoEn,

    creadoPor: anterior.creadoPor,

    actualizadoEn: ahoraISO(),

    actualizadoPor: nombreUsuario(),
  };

  // No permitir cambiar de amparo un registro existente.

  if (coleccion !== "amparos") {
    actualizado.amparoId = anterior.amparoId;
  }

  validarRelacion(coleccion, actualizado);

  registros[index] = actualizado;

  saveData(
    obtenerClave(coleccion),
    registros
  );

  return actualizado;
}

// ============================================================
// AMPAROS REGISTRADOS EN OFICIALÍA
// ============================================================

export function listarOficialiaIndirectos() {
  const amparos = getData(
    KEY_OFICIALIA,
    []
  );

  return amparos.filter(
    amparo => getTipoAmparo(amparo) === "indirecto"
  );
}

export function obtenerOficialia(id) {
  return (
    listarOficialiaIndirectos().find(
      amparo => mismoId(amparo.id, id)
    ) || null
  );
}

// ============================================================
// NORMALIZAR DATOS DE OFICIALÍA
// ============================================================

export function normalizarOficialia(amparo) {
  if (!amparo) {
    return null;
  }

  // En Oficialía:
  // juzgado = número de expediente de amparo.
  // juzgadoOrigen = autoridad de origen.
  //
  // Algunos datos demo antiguos utilizan juzgado
  // para almacenar el nombre de la autoridad.

  const juzgadoOriginal = String(
    amparo.juzgado || ""
  ).trim();

  const contieneAutoridad =
    /juzgado/i.test(juzgadoOriginal);

  const numeroAmparo =
    amparo.numeroAmparo ||
    (
      contieneAutoridad
        ? ""
        : juzgadoOriginal
    );

  const juzgado =
    amparo.juzgadoOrigen ||
    (
      contieneAutoridad
        ? juzgadoOriginal
        : ""
    );

  const fechaRecepcionOficialia =
    amparo.llegadaOficialiaEn ||
    (
      amparo.dia && amparo.hora
        ? `${amparo.dia}T${amparo.hora}`
        : null
    );

  return {
    origenId: String(amparo.id),

    numeroAmparo,

    juzgado,

    expedienteLaboral:
      amparo.expediente || "",

    quejoso:
      amparo.promovente || "",

    actoReclamado:
      amparo.actoReclamado || "",

    oficio:
      amparo.oficio || "",

    fechaRecepcionOficialia,

    acciones:
      amparo.acciones || "",

    observaciones:
      amparo.observaciones || "",

    demoKey:
      amparo.demoKey || null,
  };
}

// ============================================================
// EXPEDIENTES LABORALES
// ============================================================

export function listarExpedientesLaborales() {
  return getData(
    KEY_EXPEDIENTES,
    []
  );
}

export function buscarExpedienteLaboral(numero) {
  const referencia = String(
    numero || ""
  ).trim().toUpperCase();

  if (!referencia) {
    return null;
  }

  return (
    listarExpedientesLaborales().find(
      expediente =>
        String(
          expediente.numero ||
          expediente.expediente ||
          ""
        ).trim().toUpperCase() === referencia
    ) || null
  );
}

// ============================================================
// OFICIOS DE OFICIALÍA
// ============================================================

export function listarOficiosOrigen(origenId) {
  return getData(
    KEY_OFICIOS,
    []
  ).filter(
    oficio => mismoId(
      oficio.amparoId,
      origenId
    )
  );
}

// ============================================================
// CONSULTAR RECEPCIONES
// ============================================================

export function obtenerRecepcionOrigen(origenId) {
  return (
    listar("recepciones").find(
      recepcion => mismoId(
        recepcion.origenId,
        origenId
      )
    ) || null
  );
}

// ============================================================
// AMPAROS INDIRECTOS
// ============================================================

export function listarAmparos() {
  return listar("amparos");
}

export function obtenerAmparo(id) {
  return obtener("amparos", id);
}

// Buscar amparo por número y juzgado.
// El número por sí solo puede repetirse entre juzgados.

export function buscarAmparo(numero, juzgado) {
  const normalizar = valor =>
    String(valor || "").trim().toUpperCase();

  if (!normalizar(numero) || !normalizar(juzgado)) {
    return null;
  }

  return (
    listarAmparos().find(
      amparo =>
        normalizar(amparo.numeroAmparo) ===
          normalizar(numero) &&
        normalizar(amparo.juzgado) ===
          normalizar(juzgado)
    ) || null
  );
}

// ============================================================
// INFORMES
// ============================================================

export function listarInformes(amparoId = null) {
  return amparoId === null
    ? listar("informes")
    : listarPorAmparo("informes", amparoId);
}

// ============================================================
// PLAZOS
// ============================================================

export function listarPlazos(amparoId = null) {
  return amparoId === null
    ? listar("plazos")
    : listarPorAmparo("plazos", amparoId);
}

// ============================================================
// CUMPLIMIENTOS
// ============================================================

export function listarCumplimientos(amparoId = null) {
  return amparoId === null
    ? listar("cumplimientos")
    : listarPorAmparo("cumplimientos", amparoId);
}

// ============================================================
// DOCUMENTOS
// ============================================================

export function listarDocumentos(amparoId) {
  return listarPorAmparo(
    "documentos",
    amparoId
  );
}

// ============================================================
// BITÁCORA
// ============================================================

export function registrarMovimiento(
  amparoId,
  accion,
  detalle = "",
  referencia = {}
) {
  if (!String(accion || "").trim()) {
    throw new Error(
      "La acción de bitácora es obligatoria."
    );
  }

  return crearRegistro("bitacora", {
    amparoId,

    accion,

    detalle,

    referencia,

    fecha: ahoraISO(),

    usuario: nombreUsuario(),
  });
}

export function listarBitacora(amparoId) {
  return listarPorAmparo(
    "bitacora",
    amparoId
  ).sort(
    (a, b) =>
      String(b.fecha).localeCompare(
        String(a.fecha)
      )
  );
}

// ============================================================
// DETALLE COMPLETO DEL AMPARO
// ============================================================

export function obtenerDetalleAmparo(amparoId) {
  const amparo = obtenerAmparo(amparoId);

  if (!amparo) {
    return null;
  }

  return {
    amparo,

    recepciones:
      listarPorAmparo(
        "recepciones",
        amparoId
      ),

    localizaciones:
      listarPorAmparo(
        "localizaciones",
        amparoId
      ),

    etapas:
      listarPorAmparo(
        "etapas",
        amparoId
      ),

    informes:
      listarInformes(amparoId),

    plazos:
      listarPlazos(amparoId),

    resoluciones:
      listarPorAmparo(
        "resoluciones",
        amparoId
      ),

    cumplimientos:
      listarCumplimientos(amparoId),

    documentos:
      listarDocumentos(amparoId),

    solicitudes:
      listarPorAmparo(
        "solicitudes",
        amparoId
      ),

    bitacora:
      listarBitacora(amparoId),
  };
}

// ============================================================
// CONFIGURACIÓN DEL MÓDULO
// ============================================================

export function obtenerConfiguracion() {
  const guardada = getData(
    KEYS.configuracion,
    {}
  );

  return {
    ...CONFIGURACION_INICIAL,

    diasInhabiles: [
      ...CONFIGURACION_INICIAL.diasInhabiles
    ],

    extensionesPermitidas: [
      ...CONFIGURACION_INICIAL.extensionesPermitidas
    ],

    ...guardada,
  };
}

export function guardarConfiguracion(cambios = {}) {
  const configuracion = {
    ...obtenerConfiguracion(),
    ...cambios,
  };

  if (
    ![null, "habiles", "naturales"].includes(
      configuracion.computoDias
    )
  ) {
    throw new Error(
      "El tipo de cómputo de días no es válido."
    );
  }

  if (!Array.isArray(configuracion.diasInhabiles)) {
    throw new Error(
      "El calendario de días inhábiles no es válido."
    );
  }

  saveData(
    KEYS.configuracion,
    configuracion
  );

  return configuracion;
}