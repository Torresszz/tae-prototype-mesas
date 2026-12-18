// ============================================================
// ALMACÉN: SINDICATOS Y EXPEDIENTE REGISTRAL
// assets/js/modules/asistente/store.js
//
//   sindicatos            -> catálogo (baja lógica)
//   expedientesRegistrales -> bitácora + documentos + registros
//                             históricos por sindicato
//
// registrarMovimientoExpediente() lo puede llamar cualquier rol:
// toda situación de un registral debe quedar en su expediente.
// ============================================================

import { getData, saveData } from "../../storage.js";

import { getSession } from "../../auth.js";

import { createId } from "../../utils.js";

import { leerComoDataUrl } from "../mesas/documentosFirma.js";

const KEY_SINDICATOS = "sindicatos";

const KEY_EXPEDIENTES = "expedientesRegistrales";

export const MAX_ARCHIVO_BYTES = 10 * 1024 * 1024;

const EXTENSIONES_VALIDAS = /\.(pdf|docx?|jpe?g|png)$/i;

export const CATEGORIAS_DOCUMENTO = [
  { clave: "solicitud", etiqueta: "Solicitud / escrito" },
  { clave: "acuerdo", etiqueta: "Acuerdo" },
  { clave: "actuacion", etiqueta: "Actuación" },
  { clave: "constancia", etiqueta: "Constancia" },
  { clave: "estatutos", etiqueta: "Estatutos / toma de nota" },
  { clave: "otro", etiqueta: "Otro" },
];

// ------------------------------------------------------------
// UTILIDADES
// ------------------------------------------------------------

export const ahoraISO = () => new Date().toISOString();

export function texto(valor) {
  return String(valor ?? "").trim();
}

export function normalizar(valor) {
  return texto(valor)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .toUpperCase();
}

const mismoId = (a, b) => String(a) === String(b);

function sesion() {
  return getSession() || {};
}

function usuario() {
  const s = sesion();

  return s.nombre || s.email || "Usuario";
}

function exigirRol(...roles) {
  if (!roles.includes(sesion().rol)) {
    throw new Error("No tienes permiso para realizar esta acción.");
  }
}

function lista(clave) {
  const datos = getData(clave, []);

  return Array.isArray(datos) ? datos : [];
}

function movimiento(accion, detalle = "", extra = {}) {
  return {
    id: createId(),
    fecha: ahoraISO(),
    usuario: usuario(),
    rol: sesion().rol || "",
    accion,
    detalle,
    ...extra,
  };
}

export function etiquetaCategoria(clave) {
  return (
    CATEGORIAS_DOCUMENTO.find((c) => c.clave === clave)?.etiqueta ||
    clave ||
    "—"
  );
}

// ------------------------------------------------------------
// EXPEDIENTES REGISTRALES
// ------------------------------------------------------------

export function listarExpedientes() {
  return lista(KEY_EXPEDIENTES);
}

export function obtenerExpediente(id) {
  return listarExpedientes().find((e) => mismoId(e.id, id)) || null;
}

export function buscarExpedientePorNombre(nombre) {
  const clave = normalizar(nombre);

  if (!clave) return null;

  return listarExpedientes().find((e) => e.nombreNorm === clave) || null;
}

// Devuelve el expediente del sindicato; lo crea si no existe.
export function asegurarExpediente(nombre) {
  const limpio = texto(nombre);

  if (!limpio) return null;

  const existente = buscarExpedientePorNombre(limpio);

  if (existente) return existente;

  const sindicato = buscarSindicatoPorNombre(limpio);

  const nuevo = {
    id: createId(),
    nombre: sindicato?.nombre || limpio,
    nombreNorm: normalizar(limpio),
    sindicatoId: sindicato?.id || null,
    creadoEn: ahoraISO(),
    creadoPor: usuario(),
    bitacora: [],
    documentos: [],
    registrosHistoricos: [],
  };

  saveData(KEY_EXPEDIENTES, [...listarExpedientes(), nuevo]);

  return nuevo;
}

function actualizarExpediente(id, cambiar) {
  const todos = listarExpedientes();

  const indice = todos.findIndex((e) => mismoId(e.id, id));

  if (indice === -1) {
    throw new Error("No se encontró el expediente registral.");
  }

  const expediente = {
    ...todos[indice],
    bitacora: [...(todos[indice].bitacora || [])],
    documentos: [...(todos[indice].documentos || [])],
    registrosHistoricos: [...(todos[indice].registrosHistoricos || [])],
  };

  cambiar(expediente);

  todos[indice] = expediente;

  saveData(KEY_EXPEDIENTES, todos);

  return expediente;
}

// Cualquier rol: asienta un movimiento en el expediente del sindicato.
export function registrarMovimientoExpediente(
  nombreSindicato,
  accion,
  detalle = "",
  extra = {},
) {
  const expediente = asegurarExpediente(nombreSindicato);

  if (!expediente) return null;

  return actualizarExpediente(expediente.id, (e) => {
    e.bitacora.push(movimiento(accion, detalle, extra));
  });
}

// ------------------------------------------------------------
// DOCUMENTOS DEL EXPEDIENTE
// ------------------------------------------------------------

function validarArchivo(archivo) {
  if (!archivo) throw new Error("Selecciona un archivo.");

  if (!EXTENSIONES_VALIDAS.test(archivo.name)) {
    throw new Error("El archivo debe ser .pdf, .doc, .docx, .jpg o .png.");
  }

  if (archivo.size > MAX_ARCHIVO_BYTES) {
    throw new Error("El archivo supera el límite de 10 MB.");
  }
}

// historico = documento ya existente / anterior al sistema.
export async function agregarDocumentoExpediente(
  expedienteId,
  {
    archivo,
    categoria = "otro",
    descripcion = "",
    historico = false,
    fechaDocumento = "",
    registralId = null,
  } = {},
) {
  exigirRol("asistente", "mesa");

  validarArchivo(archivo);

  const dataUrl = await leerComoDataUrl(archivo);

  const documento = {
    id: createId(),
    nombre: archivo.name,
    tipo: archivo.type,
    tamano: archivo.size,
    dataUrl,
    categoria,
    descripcion: texto(descripcion),
    origen: historico ? "historico" : "digital",
    fechaDocumento: texto(fechaDocumento),
    registralId,
    cargadoEn: ahoraISO(),
    cargadoPor: usuario(),
  };

  actualizarExpediente(expedienteId, (e) => {
    e.documentos.push(documento);

    e.bitacora.push(
      movimiento(
        historico ? "Documento anterior cargado" : "Documento cargado",
        `${archivo.name} (${etiquetaCategoria(categoria)})`,
        { documentoId: documento.id },
      ),
    );
  });

  return documento;
}

// ------------------------------------------------------------
// REGISTROS ANTERIORES SIN DIGITALIZAR
// ------------------------------------------------------------

export function agregarRegistroHistorico(
  expedienteId,
  { fecha = "", descripcion = "", referencia = "", categoria = "otro" } = {},
) {
  exigirRol("asistente");

  if (!texto(descripcion)) {
    throw new Error("Describe el registro anterior.");
  }

  const registro = {
    id: createId(),
    fecha: texto(fecha),
    descripcion: texto(descripcion),
    referencia: texto(referencia),
    categoria,
    pendienteDigitalizar: true,
    documentoId: null,
    creadoEn: ahoraISO(),
    creadoPor: usuario(),
  };

  actualizarExpediente(expedienteId, (e) => {
    e.registrosHistoricos.push(registro);

    e.bitacora.push(
      movimiento(
        "Registro anterior capturado (pendiente de digitalizar)",
        registro.descripcion,
        { registroId: registro.id },
      ),
    );
  });

  return registro;
}

export async function digitalizarRegistroHistorico(
  expedienteId,
  registroId,
  archivo,
) {
  exigirRol("asistente");

  const expediente = obtenerExpediente(expedienteId);

  const registro = expediente?.registrosHistoricos?.find((r) =>
    mismoId(r.id, registroId),
  );

  if (!registro) throw new Error("No se encontró el registro anterior.");

  const documento = await agregarDocumentoExpediente(expedienteId, {
    archivo,
    categoria: registro.categoria,
    descripcion: registro.descripcion,
    historico: true,
    fechaDocumento: registro.fecha,
  });

  actualizarExpediente(expedienteId, (e) => {
    const r = e.registrosHistoricos.find((x) => mismoId(x.id, registroId));

    r.pendienteDigitalizar = false;
    r.documentoId = documento.id;
    r.digitalizadoEn = ahoraISO();

    e.bitacora.push(
      movimiento("Registro anterior digitalizado", r.descripcion, {
        registroId: r.id,
        documentoId: documento.id,
      }),
    );
  });

  return documento;
}

// ------------------------------------------------------------
// SINDICATOS (baja lógica)
// ------------------------------------------------------------

export function listarSindicatos({ estatus = "todos" } = {}) {
  const todos = lista(KEY_SINDICATOS);

  if (estatus === "activos") return todos.filter((s) => s.activo !== false);

  if (estatus === "bajas") return todos.filter((s) => s.activo === false);

  return todos;
}

export function obtenerSindicato(id) {
  return lista(KEY_SINDICATOS).find((s) => mismoId(s.id, id)) || null;
}

export function buscarSindicatoPorNombre(nombre) {
  const clave = normalizar(nombre);

  if (!clave) return null;

  return lista(KEY_SINDICATOS).find((s) => s.nombreNorm === clave) || null;
}

export function crearSindicato({
  nombre,
  numeroExpediente = "",
  origen = "manual",
  observaciones = "",
} = {}) {
  exigirRol("asistente");

  const limpio = texto(nombre);

  if (!limpio) throw new Error("Escribe el nombre del sindicato.");

  const existente = buscarSindicatoPorNombre(limpio);

  if (existente) {
    throw new Error(
      existente.activo === false
        ? "Ese sindicato existe y está dado de baja. Reactívalo desde la lista de bajas."
        : "Ya existe un sindicato con ese nombre.",
    );
  }

  const expediente = asegurarExpediente(limpio);

  const sindicato = {
    id: createId(),
    nombre: limpio,
    nombreNorm: normalizar(limpio),
    numeroExpediente: texto(numeroExpediente),
    observaciones: texto(observaciones),
    origen,
    activo: true,
    altaEn: ahoraISO(),
    altaPor: usuario(),
    expedienteId: expediente.id,
    bajaEn: null,
    bajaPor: null,
    bajaMotivo: "",
  };

  saveData(KEY_SINDICATOS, [...lista(KEY_SINDICATOS), sindicato]);

  actualizarExpediente(expediente.id, (e) => {
    e.sindicatoId = sindicato.id;

    e.nombre = sindicato.nombre;

    e.bitacora.push(
      movimiento("Alta de sindicato", `Origen: ${origen}.`, {
        sindicatoId: sindicato.id,
      }),
    );
  });

  return sindicato;
}

function cambiarEstatus(id, activo, motivo) {
  exigirRol("asistente");

  const razon = texto(motivo);

  if (!razon) throw new Error("Escribe el motivo.");

  const todos = lista(KEY_SINDICATOS);

  const indice = todos.findIndex((s) => mismoId(s.id, id));

  if (indice === -1) throw new Error("No se encontró el sindicato.");

  const actual = todos[indice];

  if ((actual.activo !== false) === activo) {
    throw new Error(
      activo
        ? "El sindicato ya está activo."
        : "El sindicato ya está dado de baja.",
    );
  }

  const cambios = activo
    ? {
        activo: true,
        reactivadoEn: ahoraISO(),
        reactivadoPor: usuario(),
      }
    : {
        activo: false,
        bajaEn: ahoraISO(),
        bajaPor: usuario(),
        bajaMotivo: razon,
      };

  todos[indice] = { ...actual, ...cambios };

  saveData(KEY_SINDICATOS, todos);

  registrarMovimientoExpediente(
    actual.nombre,
    activo ? "Sindicato reactivado" : "Baja lógica de sindicato",
    razon,
    { sindicatoId: actual.id },
  );

  return todos[indice];
}

export const darDeBajaSindicato = (id, motivo) =>
  cambiarEstatus(id, false, motivo);

export const reactivarSindicato = (id, motivo) =>
  cambiarEstatus(id, true, motivo);
