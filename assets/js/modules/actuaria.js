// ============================================================
// ACTUARÍA (SECRETARIO ACTUARIO)
// assets/js/modules/actuaria.js
//
// Flujo de trabajo (documento "Actuaría - Flujo de Trabajo"):
//   1. Recepción de expedientes en listados internos de Secretaría de
//      Acuerdos, Proyectos y Amparos Directos. Al recibir se registra la
//      ubicación física (anaquel) de cada expediente.
//   2. Control interno: listas de recepción y de devolución con número
//      de lista consecutivo de Actuaría.
//   3. Distribución a los actuarios. Cada actuario pertenece a una mesa:
//      Mesa 1, Mesa 2, Amparos Directos o Amparos Indirectos. Lo que
//      manda Mesa 3 va al actuario de Mesa 1 o de Mesa 2 según el número
//      (impar = Mesa 1, par = Mesa 2).
//   4. Práctica de notificaciones y diligencias.
//   5. Devolución de varios expedientes a la vez (fojas y observaciones
//      de cada uno), que queda como lista de devolución en el control
//      interno.
//
// Además:
//   - Directorio de abogados (actor y demandado) por expediente. Se
//     registra cuando Actuaría recibe el auto de radicación.
//   - Pestaña Registral: diligencias de cotejo e inspección de los
//     expedientes registrales (sindicatos).
//   - Alertas por expediente tomadas de un catálogo que administra
//     Actuaría; quedan en el expediente como estatus hasta atenderlas.
//
// De dónde salen los "Por recibir" (no se duplican datos):
//   - Secretaría de Acuerdos: lo que la mesa pasó a Actuaría
//     (estado "en-actuaria") en Expedientes, Demanda, Promociones,
//     Calificación y Exhortos.
//   - Amparos Directos: mesasAmparosSeguimiento[id].actuaria.activo.
//   - Proyectos: laudos y acuerdos de aclaración con fecha de remisión
//     a Actuaría.
//   - Amparos Indirectos: PENDIENTE, ese módulo todavía no envía
//     expedientes a Actuaría.
//
// Datos propios (localStorage):
//   actuariaExpedientes     registros recibidos (asignación, diligencias,
//                           ubicación, devolución, historial)
//   actuariaConstancias     listas de recepción y de devolución
//   actuariaDirectorio      { [expediente]: { actor, demandado } } abogados
//   actuariaAlertas         { [expediente]: [alertas] }
//   actuariaCatalogoAlertas [ "texto de la alerta", ... ]
//   actuariaRegistrales     { [demandaId]: [diligencias registrales] }
// ============================================================

import { getData, saveData } from "../storage.js";
import { createId, escapeHTML, todayISO } from "../utils.js";
import { getSession } from "../auth.js";
import { showModal, closeForm } from "../forms/formHelper.js";
import {
  aplicarAccion,
  aplicarAccionSeguimiento,
} from "./mesas/flujoEstados.js";
import {
  mesaDeExpediente,
  parseNumeroExpediente,
} from "./mesas/mesaUtils.js";
import { etiquetaTipoNotificacion } from "./mesas/expedienteExtras.js";
import { montarAgendaPresidencia } from "./mesas/agendaPresidencia.js";

const KEY = "actuariaExpedientes";
const KEY_CONSTANCIAS = "actuariaConstancias";
const KEY_DIRECTORIO = "actuariaDirectorio";
const KEY_ALERTAS = "actuariaAlertas";
const KEY_CATALOGO_ALERTAS = "actuariaCatalogoAlertas";
const KEY_REGISTRALES = "actuariaRegistrales";

export const PROCEDENCIAS = ["Secretaría de Acuerdos", "Proyectos", "Amparos Directos"];

// Cada actuario pertenece a una mesa.
export const GRUPOS = {
  mesa1: "Actuario de Mesa 1",
  mesa2: "Actuario de Mesa 2",
  directos: "Actuario de Amparos Directos",
  indirectos: "Actuario de Amparos Indirectos",
};

// Registros guardados con la clasificación anterior.
const GRUPOS_ANTERIORES = { nones: "mesa1", pares: "mesa2", amparos: "directos" };

export const DESTINOS_DEVOLUCION = ["Archivo", "Mesa de Acuerdos", "Proyectos", "Amparos"];

export const TIPOS_DILIGENCIA = {
  personal: "Notificación personal",
  emplazamiento: "Emplazamiento",
  lista: "Notificación por lista",
  estrados: "Notificación por estrados",
  otra: "Otra diligencia",
};

export const RESULTADOS_DILIGENCIA = {
  entregada: "Se entregó cédula y copia autorizada",
  ausencia: "Ausencia: se fijó instructivo",
  negativa: "Negativa a recibir",
  cerrado: "Inmueble cerrado",
  publicada: "Publicada en lista / estrados",
  otro: "Otro",
};

export const TIPOS_DILIGENCIA_REGISTRAL = {
  cotejo: "Cotejo",
  inspeccion: "Inspección",
};

const FUENTES = {
  seguimiento: "Expediente",
  demanda: "Auto de radicación",
  promocion: "Promoción",
  calificacion: "Calificación",
  exhorto: "Exhorto",
  amparo: "Amparo directo",
  laudo: "Laudo",
  aclaracion: "Aclaración de laudo",
};

const SENTIDOS = {
  absolutorio: "absolutorio",
  condenatorio: "condenatorio",
  caducidad: "de caducidad",
  procedente: "procedente",
  improcedente: "improcedente",
};

const VISTAS = [
  { clave: "recibir", etiqueta: "Por recibir", paso: "1" },
  { clave: "constancias", etiqueta: "Control interno", paso: "2" },
  { clave: "distribuir", etiqueta: "Por distribuir", paso: "3" },
  { clave: "diligencias", etiqueta: "Notificaciones y diligencias", paso: "4" },
  { clave: "devueltos", etiqueta: "Devueltos", paso: "5" },
  { clave: "registral", etiqueta: "Registral", icono: "fa-file-signature" },
  { clave: "directorio", etiqueta: "Directorio", icono: "fa-address-book" },
];

let vistaActiva = "recibir";
let busqueda = "";
let aviso = "";

// ------------------------------------------------------------
// UTILIDADES
// ------------------------------------------------------------

const lista = (clave) => {
  const datos = getData(clave, []);

  return Array.isArray(datos) ? datos : [];
};

const mapa = (clave) => {
  const datos = getData(clave, {});

  return datos && !Array.isArray(datos) ? datos : {};
};

function usuario() {
  const sesion = getSession();

  return sesion?.nombre || sesion?.email || "Actuaría";
}

function formatFecha(valor) {
  if (!valor) return "—";

  const texto = String(valor);

  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) {
    const [a, m, d] = texto.split("-");

    return `${d}/${m}/${a}`;
  }

  const fecha = new Date(texto);

  return Number.isNaN(fecha.getTime())
    ? texto
    : fecha.toLocaleString("es-MX", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
}

const textoONada = (valor) => (String(valor ?? "").trim() ? String(valor).trim() : "—");

export function normalizarGrupo(grupo) {
  return GRUPOS_ANTERIORES[grupo] || grupo || "";
}

export function getRegistros() {
  return lista(KEY);
}

function guardarRegistros(registros) {
  saveData(KEY, registros);
}

function getConstancias() {
  return lista(KEY_CONSTANCIAS);
}

// Número de lista consecutivo de Actuaría, por tipo y año:
// lista de recepción 1/2026, 2/2026... y lista de devolución 1/2026...
function nuevaLista(tipo, datos) {
  const constancias = getConstancias();
  const anio = new Date().getFullYear();
  const numero =
    constancias.filter((c) => tipoLista(c) === tipo && c.anio === anio).length + 1;

  const constancia = {
    id: createId(),
    tipo,
    anio,
    numero,
    numeroLista: `${numero}/${anio}`,
    fecha: new Date().toISOString(),
    usuario: usuario(),
    ...datos,
  };

  constancias.unshift(constancia);
  saveData(KEY_CONSTANCIAS, constancias);

  return constancia;
}

// Las constancias del 11 de diciembre usaban "entrega" y folio ACT-.
const tipoLista = (c) => (c.tipo === "entrega" ? "devolucion" : c.tipo);
const numeroDeLista = (c) => c.numeroLista || c.folio || "—";

const etiquetaLista = (tipo) =>
  tipo === "recepcion" ? "Lista de recepción" : "Lista de devolución";

// Grupo sugerido: Amparos Directos, o el actuario de la mesa. Lo que
// viene de Mesa 3 (o sin mesa, como Proyectos) va a Mesa 1 o Mesa 2
// según el número: impar = Mesa 1, par = Mesa 2.
export function grupoSugerido(item) {
  if (item.fuente === "amparo" || item.procedencia === "Amparos Directos") {
    return "directos";
  }

  if (Number(item.mesa) === 1) return "mesa1";
  if (Number(item.mesa) === 2) return "mesa2";

  const { consecutivo } = parseNumeroExpediente(item.expediente);

  if (!consecutivo) return "";

  return consecutivo % 2 === 0 ? "mesa2" : "mesa1";
}

// ------------------------------------------------------------
// DIRECTORIO, ALERTAS Y REGISTRALES
// ------------------------------------------------------------

export function getDirectorio() {
  return mapa(KEY_DIRECTORIO);
}

function abogadosDe(expediente) {
  return getDirectorio()[expediente] || null;
}

function guardarAbogados(expediente, datos) {
  const directorio = getDirectorio();

  directorio[expediente] = {
    ...datos,
    actualizadoEn: new Date().toISOString(),
    actualizadoPor: usuario(),
  };

  saveData(KEY_DIRECTORIO, directorio);
}

export function getCatalogoAlertas() {
  return lista(KEY_CATALOGO_ALERTAS);
}

function alertasDe(expediente) {
  const alertas = mapa(KEY_ALERTAS)[expediente];

  return Array.isArray(alertas) ? alertas : [];
}

export function alertasActivas(expediente) {
  return alertasDe(expediente).filter((a) => !a.atendida);
}

function guardarAlertas(expediente, alertas) {
  const todas = mapa(KEY_ALERTAS);

  todas[expediente] = alertas;
  saveData(KEY_ALERTAS, todas);
}

function getRegistralesActuaria() {
  return mapa(KEY_REGISTRALES);
}

// Expedientes registrales: demandas que Oficialía capturó con el
// Órgano Registral (consecutivo REG-001/AAAA).
function expedientesRegistrales() {
  const diligencias = getRegistralesActuaria();

  return lista("demandas")
    .filter((d) => d.organo === "Registral")
    .map((d) => ({
      demanda: d,
      diligencias: Array.isArray(diligencias[d.id]) ? diligencias[d.id] : [],
    }));
}

// ------------------------------------------------------------
// 1. RECEPCIÓN: lo que las áreas pasaron a Actuaría
// ------------------------------------------------------------

function partesDe(numero) {
  const expediente = lista("expedientes").find(
    (e) => String(e.numero || e.expediente || "").trim() === String(numero || "").trim(),
  );

  return {
    actor: expediente?.actor || "—",
    demandado: expediente?.demandado || "—",
  };
}

function conceptoDe(registro, respaldo) {
  const acuerdo = registro?.acuerdo || {};

  return (
    acuerdo.extracto ||
    acuerdo.concepto ||
    acuerdo.titulo ||
    acuerdo.texto ||
    respaldo
  );
}

function itemMesa(fuente, fuenteId, numero, registro, respaldo) {
  return {
    clave: `${fuente}:${fuenteId}:${registro?.firmadoEn || ""}`,
    fuente,
    fuenteId,
    expediente: numero,
    procedencia: "Secretaría de Acuerdos",
    mesa: mesaDeExpediente({ numero }),
    ...partesDe(numero),
    acuerdo: conceptoDe(registro, respaldo),
    listaNumero: registro?.listaNumero || null,
  };
}

export function pendientesDeRecibir() {
  const recibidas = new Set(getRegistros().map((r) => r.clave));
  const pendientes = [];

  Object.entries(mapa("mesasSeguimiento")).forEach(([numero, registro]) => {
    if (registro?.estado === "en-actuaria") {
      pendientes.push(itemMesa("seguimiento", numero, numero, registro, "Acuerdo del expediente."));
    }
  });

  Object.entries(mapa("mesasDemandas")).forEach(([numero, registro]) => {
    if (registro?.radicacion === "en-actuaria") {
      pendientes.push(itemMesa("demanda", numero, numero, registro, "Auto de radicación."));
    }
  });

  lista("promociones").forEach((promocion) => {
    if (promocion?.estadoAcuerdo === "en-actuaria") {
      const numero = promocion.expediente || promocion.numero;

      pendientes.push(
        itemMesa("promocion", promocion.id, numero, promocion, promocion.descripcion || "Acuerdo de promoción."),
      );
    }
  });

  lista("mesasCalificaciones").forEach((calificacion) => {
    if (calificacion?.estado === "en-actuaria") {
      pendientes.push(
        itemMesa("calificacion", calificacion.id, calificacion.expediente, calificacion, "Calificación."),
      );
    }
  });

  lista("exhortos").forEach((exhorto) => {
    if (exhorto?.estadoMesa === "en-actuaria") {
      pendientes.push({
        ...itemMesa("exhorto", exhorto.id, exhorto.numero, exhorto, exhorto.requerimiento || "Exhorto."),
        actor: exhorto.actor || "—",
        demandado: exhorto.demandado || "—",
        mesa: Number(exhorto.mesa) || null,
      });
    }
  });

  const amparos = lista("amparos");

  Object.entries(mapa("mesasAmparosSeguimiento")).forEach(([id, seg]) => {
    if (!seg?.actuaria?.activo) return;

    const amparo = amparos.find((a) => a.id === id) || {};

    pendientes.push({
      clave: `amparo:${id}:${seg.actuaria.desde || ""}`,
      fuente: "amparo",
      fuenteId: id,
      expediente: amparo.expediente || id,
      procedencia: "Amparos Directos",
      mesa: null,
      actor: seg.quejoso || amparo.promovente || amparo.actor || "—",
      demandado: amparo.demandado || "—",
      acuerdo: seg.actuaria.motivo || "Notificación del amparo.",
      listaNumero: null,
    });
  });

  // Proyectos: laudos y acuerdos de aclaración remitidos a Actuaría.
  lista("proyectos").forEach((proyecto) => {
    const base = {
      expediente: proyecto.expediente,
      procedencia: "Proyectos",
      mesa: null,
      actor: proyecto.actor || partesDe(proyecto.expediente).actor,
      demandado: proyecto.demandado || partesDe(proyecto.expediente).demandado,
      listaNumero: null,
    };
    const laudo = proyecto.laudo || {};

    if (laudo.fechaRemisionActuaria) {
      pendientes.push({
        ...base,
        clave: `laudo:${proyecto.id}:${laudo.fechaRemisionActuaria}`,
        fuente: "laudo",
        fuenteId: proyecto.id,
        acuerdo: `Laudo${laudo.sentido ? ` ${SENTIDOS[laudo.sentido] || laudo.sentido}` : ""}${
          laudo.fechaEmision ? ` emitido el ${formatFecha(laudo.fechaEmision)}` : ""
        }.`,
      });
    }

    (Array.isArray(proyecto.aclaraciones) ? proyecto.aclaraciones : []).forEach((a) => {
      if (!a?.fechaRemisionActuaria) return;

      pendientes.push({
        ...base,
        clave: `aclaracion:${proyecto.id}:${a.id}:${a.fechaRemisionActuaria}`,
        fuente: "aclaracion",
        fuenteId: `${proyecto.id}:${a.id}`,
        acuerdo: `Acuerdo de aclaración de laudo${a.sentido ? ` (${SENTIDOS[a.sentido] || a.sentido})` : ""}.`,
      });
    });
  });

  // PENDIENTE: Amparos Indirectos todavía no envía expedientes a Actuaría.

  return pendientes
    .filter((item) => !recibidas.has(item.clave))
    .map((item) => ({
      ...item,
      tipoNotificacion:
        ["amparo", "laudo", "aclaracion"].includes(item.fuente)
          ? ""
          : etiquetaTipoNotificacion(item.expediente),
    }));
}

// ubicaciones = { [clave]: "Anaquel ..." }
function recibirListado(procedencia, ubicaciones) {
  const claves = Object.keys(ubicaciones);
  const porRecibir = pendientesDeRecibir().filter(
    (item) => item.procedencia === procedencia && claves.includes(item.clave),
  );

  if (!porRecibir.length) return null;

  const constancia = nuevaLista("recepcion", {
    area: procedencia,
    expedientes: porRecibir.map((item) => item.expediente),
    detalle: porRecibir.map((item) => ({
      expediente: item.expediente,
      actor: item.actor,
      demandado: item.demandado,
      ubicacion: ubicaciones[item.clave],
      observaciones: item.acuerdo,
    })),
  });

  const ahora = new Date().toISOString();
  const registros = getRegistros();

  porRecibir.forEach((item) => {
    registros.unshift({
      id: createId(),
      ...item,
      estado: "por-distribuir",
      recibidoEn: ahora,
      recibidoPor: usuario(),
      listaRecepcion: constancia.numeroLista,
      ubicacion: ubicaciones[item.clave],
      grupo: "",
      actuario: "",
      diligencias: [],
      historial: [
        {
          fecha: ahora,
          movimiento: `Recibido de ${procedencia} (lista de recepción ${constancia.numeroLista}); ubicación: ${ubicaciones[item.clave]}`,
          usuario: usuario(),
        },
      ],
    });
  });

  guardarRegistros(registros);

  return constancia;
}

// ------------------------------------------------------------
// 3. DISTRIBUCIÓN
// ------------------------------------------------------------

function actualizarRegistro(id, cambios, movimiento) {
  const registros = getRegistros();
  const registro = registros.find((r) => r.id === id);

  if (!registro) return null;

  Object.assign(registro, cambios);

  registro.historial = [
    ...(registro.historial || []),
    { fecha: new Date().toISOString(), movimiento, usuario: usuario() },
  ];

  guardarRegistros(registros);

  return registro;
}

// ------------------------------------------------------------
// 5. DEVOLUCIÓN: actualiza el asunto de origen (Mesas)
// ------------------------------------------------------------

function devolverEnOrigen(registro, destino) {
  const accion =
    destino === "Archivo" ? "archivar" : destino === "Mesa de Acuerdos" ? "regresar-mesa" : "";

  if (!accion || ["amparo", "laudo", "aclaracion"].includes(registro.fuente)) return false;

  const movimiento = `Actuaría devuelve el expediente a ${destino}`;
  const opciones = { movimiento, usuario: usuario() };

  if (registro.fuente === "seguimiento") {
    return aplicarAccionSeguimiento(registro.fuenteId, accion, opciones).ok;
  }

  const config = {
    demanda: { clave: "mesasDemandas", campo: "radicacion", campoHistorial: "historialRadicacion" },
    promocion: { clave: "promociones", campo: "estadoAcuerdo", campoHistorial: "historial" },
    calificacion: { clave: "mesasCalificaciones", campo: "estado", campoHistorial: "historial" },
    exhorto: { clave: "exhortos", campo: "estadoMesa", campoHistorial: "historialMesa" },
  }[registro.fuente];

  if (!config) return false;

  const datos = getData(config.clave, registro.fuente === "demanda" ? {} : []);
  const objetivo = Array.isArray(datos)
    ? datos.find((d) => d.id === registro.fuenteId)
    : datos?.[registro.fuenteId];

  if (!objetivo) return false;

  const resultado = aplicarAccion(objetivo, accion, {
    campo: config.campo,
    campoHistorial: config.campoHistorial,
    ...opciones,
  });

  if (resultado.ok) saveData(config.clave, datos);

  return resultado.ok;
}

// ------------------------------------------------------------
// RENDER
// ------------------------------------------------------------

function contadores(pendientes, registros) {
  return {
    recibir: pendientes.length,
    distribuir: registros.filter((r) => r.estado === "por-distribuir").length,
    diligencias: registros.filter((r) => r.estado === "en-diligencia").length,
    devueltos: registros.filter((r) => r.estado === "devuelto").length,
    constancias: getConstancias().length,
    registral: expedientesRegistrales().length,
    directorio: Object.keys(getDirectorio()).length,
  };
}

function coincideTexto(...valores) {
  const termino = busqueda.trim().toLowerCase();

  if (!termino) return true;

  return valores.join(" ").toLowerCase().includes(termino);
}

const coincide = (item) =>
  coincideTexto(item.expediente, item.actor, item.demandado, item.actuario, item.procedencia, item.ubicacion);

function renderAlertas(expediente) {
  return alertasActivas(expediente)
    .map(
      (a) =>
        `<span class="actuaria-tag alerta" title="Desde ${escapeHTML(formatFecha(a.fecha))}"><i class="fa-solid fa-triangle-exclamation"></i> ${escapeHTML(a.alerta)}</span>`,
    )
    .join(" ");
}

function celdaExpediente(item) {
  const sinAbogados = item.fuente === "demanda" && !abogadosDe(item.expediente);

  return `
    <strong class="mesas-expediente-number">${escapeHTML(item.expediente)}</strong>
    <small class="actuaria-sub">${escapeHTML(FUENTES[item.fuente] || item.fuente)}${
      item.mesa ? ` · Mesa ${item.mesa}` : ""
    }${item.listaNumero ? ` · Lista de acuerdos ${item.listaNumero}` : ""}</small>
    ${
      item.tipoNotificacion === "Requiere notificación personal"
        ? `<span class="actuaria-tag personal">Notificación personal</span>`
        : ""
    }
    ${sinAbogados && item.id ? `<span class="actuaria-tag pendiente">Registrar abogados</span>` : ""}
    ${renderAlertas(item.expediente)}`;
}

function vacio(texto) {
  return `
    <div class="mesas-empty-state">
      <div class="mesas-empty-icon"><i class="fa-regular fa-folder-open"></i></div>
      <strong>${escapeHTML(texto)}</strong>
    </div>`;
}

function renderRecibir(pendientes) {
  const visibles = pendientes.filter(coincide);

  if (!visibles.length) {
    return vacio("No hay expedientes por recibir.");
  }

  return PROCEDENCIAS.map((procedencia) => {
    const deArea = visibles.filter((i) => i.procedencia === procedencia);

    if (!deArea.length) return "";

    return `
      <section class="mesas-secretaria-table-card actuaria-listado" data-act-listado="${escapeHTML(procedencia)}">
        <header class="actuaria-listado-header">
          <div>
            <strong>Listado de ${escapeHTML(procedencia)}</strong>
            <span>${deArea.length} expediente(s). Marca los que verificaste (número, procedencia y datos del listado) e indica en qué anaquel queda cada uno.</span>
          </div>
          <button type="button" class="mesas-primary-btn" data-act-accion="recibir-listado"
            data-procedencia="${escapeHTML(procedencia)}">
            <i class="fa-solid fa-inbox"></i> Recibir listado
          </button>
        </header>
        <p class="mesas-fase6-error actuaria-error-listado" hidden></p>
        <div class="mesas-table-wrapper">
          <table class="mesas-fase6-table">
            <thead>
              <tr>
                <th>Verificado</th>
                <th>Expediente</th>
                <th>Actor</th>
                <th>Demandado</th>
                <th>Extracto del acuerdo</th>
                <th>Ubicación (anaquel)</th>
              </tr>
            </thead>
            <tbody>
              ${deArea
                .map(
                  (item) => `
                <tr>
                  <td><input type="checkbox" checked data-act-verificado="${escapeHTML(item.clave)}"
                    aria-label="Verificado ${escapeHTML(item.expediente)}"></td>
                  <td>${celdaExpediente(item)}</td>
                  <td>${escapeHTML(item.actor)}</td>
                  <td>${escapeHTML(item.demandado)}</td>
                  <td>${escapeHTML(item.acuerdo)}</td>
                  <td><input type="text" class="actuaria-input-celda" data-act-anaquel="${escapeHTML(item.clave)}"
                    placeholder="Ej. Anaquel 3" aria-label="Anaquel de ${escapeHTML(item.expediente)}"></td>
                </tr>`,
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </section>`;
  }).join("");
}

function tablaRegistros(registros, columnasExtra, acciones, { seleccionable = false } = {}) {
  const visibles = registros.filter(coincide);

  if (!visibles.length) return vacio("No hay expedientes en esta vista.");

  return `
    <section class="mesas-secretaria-table-card">
      ${
        seleccionable
          ? `<div class="actuaria-toolbar">
               <label class="actuaria-check-todos"><input type="checkbox" data-act-todos> Seleccionar todos</label>
               <button type="button" class="mesas-primary-btn" data-act-accion="devolver-seleccion">
                 <i class="fa-solid fa-reply-all"></i> Devolver seleccionados
               </button>
             </div>`
          : ""
      }
      <div class="mesas-table-wrapper">
        <table class="mesas-fase6-table">
          <thead>
            <tr>
              ${seleccionable ? "<th></th>" : ""}
              <th>Expediente</th>
              <th>Procedencia</th>
              <th>Actor</th>
              <th>Demandado</th>
              <th>Extracto del acuerdo</th>
              <th>Ubicación</th>
              ${columnasExtra.map((c) => `<th>${c.titulo}</th>`).join("")}
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            ${visibles
              .map(
                (r) => `
              <tr>
                ${
                  seleccionable
                    ? `<td><input type="checkbox" data-act-seleccion="${escapeHTML(r.id)}" aria-label="Seleccionar ${escapeHTML(r.expediente)}"></td>`
                    : ""
                }
                <td>${celdaExpediente(r)}</td>
                <td>${escapeHTML(r.procedencia)}<small class="actuaria-sub">Recibido ${escapeHTML(
                  formatFecha(r.recibidoEn),
                )}</small></td>
                <td>${escapeHTML(r.actor)}</td>
                <td>${escapeHTML(r.demandado)}</td>
                <td class="actuaria-extracto">${escapeHTML(r.acuerdo || "—")}</td>
                <td>${escapeHTML(textoONada(r.ubicacion))}</td>
                ${columnasExtra.map((c) => `<td>${c.valor(r)}</td>`).join("")}
                <td><div class="mesas-actions">${acciones(r)}</div></td>
              </tr>`,
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </section>`;
}

const botonVer = (r) =>
  `<button type="button" class="mesas-secondary-btn" data-act-accion="ver" data-id="${escapeHTML(r.id)}">Ver</button>`;

// Control interno: un renglón por expediente de cada lista.
function renderConstancias() {
  const registros = getRegistros();
  const filas = [];

  getConstancias().forEach((c) => {
    const detalle = Array.isArray(c.detalle) && c.detalle.length
      ? c.detalle
      : (c.expedientes || []).map((expediente) => {
          const r = registros.find((x) => x.expediente === expediente) || {};

          return { expediente, actor: r.actor, demandado: r.demandado, ubicacion: r.ubicacion };
        });

    detalle.forEach((d) => filas.push({ c, d }));
  });

  const visibles = filas.filter(({ c, d }) =>
    coincideTexto(numeroDeLista(c), c.area, d.expediente, d.actor, d.demandado, d.observaciones),
  );

  if (!visibles.length) return vacio("Aún no hay listas de recepción ni de devolución.");

  return `
    <section class="mesas-secretaria-table-card">
      <div class="mesas-table-wrapper">
        <table class="mesas-fase6-table">
          <thead>
            <tr>
              <th>Número de lista</th>
              <th>Tipo</th>
              <th>Fecha</th>
              <th>Área</th>
              <th>Expediente</th>
              <th>Actor</th>
              <th>Demandado</th>
              <th>Ubicación</th>
              <th>Fojas</th>
              <th>Observaciones</th>
              <th>Usuario</th>
            </tr>
          </thead>
          <tbody>
            ${visibles
              .map(({ c, d }) => {
                const tipo = tipoLista(c);

                return `
              <tr>
                <td><strong>${escapeHTML(numeroDeLista(c))}</strong></td>
                <td><span class="actuaria-tag ${tipo}">${tipo === "recepcion" ? "Recepción" : "Devolución"}</span></td>
                <td>${escapeHTML(formatFecha(c.fecha))}</td>
                <td>${escapeHTML(c.area || "—")}</td>
                <td><strong>${escapeHTML(d.expediente || "—")}</strong></td>
                <td>${escapeHTML(textoONada(d.actor))}</td>
                <td>${escapeHTML(textoONada(d.demandado))}</td>
                <td>${escapeHTML(textoONada(d.ubicacion))}</td>
                <td>${escapeHTML(d.fojas ? String(d.fojas) : "—")}</td>
                <td>${escapeHTML(textoONada(tipo === "recepcion" ? "" : d.observaciones || c.observaciones))}</td>
                <td>${escapeHTML(c.usuario || "—")}</td>
              </tr>`;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    </section>`;
}

function renderRegistral() {
  const registrales = expedientesRegistrales().filter(({ demanda }) =>
    coincideTexto(demanda.expediente, demanda.actor, demanda.observacionesFecha),
  );

  if (!registrales.length) return vacio("No hay expedientes registrales.");

  return `
    <section class="mesas-secretaria-table-card">
      <div class="mesas-table-wrapper">
        <table class="mesas-fase6-table">
          <thead>
            <tr>
              <th>Expediente</th>
              <th>Sindicato / actor</th>
              <th>Fecha de recepción</th>
              <th>Diligencias registrales</th>
              <th>Última diligencia</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            ${registrales
              .map(({ demanda, diligencias }) => {
                const ultima = diligencias[diligencias.length - 1];

                return `
              <tr>
                <td><strong class="mesas-expediente-number">${escapeHTML(demanda.expediente || "—")}</strong>
                  ${renderAlertas(demanda.expediente)}</td>
                <td>${escapeHTML(textoONada(demanda.actor))}</td>
                <td>${escapeHTML(formatFecha(demanda.fecha))}</td>
                <td>${diligencias.length}</td>
                <td>${
                  ultima
                    ? `${escapeHTML(TIPOS_DILIGENCIA_REGISTRAL[ultima.tipo] || ultima.tipo)} · ${escapeHTML(formatFecha(ultima.fecha))}`
                    : "—"
                }</td>
                <td><div class="mesas-actions">
                  <button type="button" class="mesas-secondary-btn" data-act-accion="ver-registral" data-id="${escapeHTML(demanda.id)}">Ver</button>
                  <button type="button" class="mesas-primary-btn" data-act-accion="diligencia-registral" data-id="${escapeHTML(demanda.id)}">Agregar diligencia registral</button>
                </div></td>
              </tr>`;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    </section>`;
}

function datosAbogado(abogado) {
  if (!abogado?.nombre) return `<span class="actuaria-sub">Sin registrar</span>`;

  return `<strong>${escapeHTML(abogado.nombre)}</strong>
    <small class="actuaria-sub">${escapeHTML(textoONada(abogado.domicilio))}</small>
    <small class="actuaria-sub">${escapeHTML(abogado.telefono ? `Tel. ${abogado.telefono}` : "")}</small>`;
}

function renderDirectorio() {
  const registros = getRegistros();
  const filas = Object.entries(getDirectorio())
    .map(([expediente, datos]) => {
      const r = registros.find((x) => x.expediente === expediente) || partesDe(expediente);

      return { expediente, datos, actor: r.actor, demandado: r.demandado };
    })
    .filter((f) =>
      coincideTexto(f.expediente, f.actor, f.demandado, f.datos.actor?.nombre, f.datos.demandado?.nombre),
    )
    .sort((a, b) => String(b.datos.actualizadoEn).localeCompare(String(a.datos.actualizadoEn)));

  return `
    <div class="actuaria-toolbar">
      <span class="actuaria-sub">Abogados del actor y del demandado de cada expediente. Se registran al recibir el auto de radicación.</span>
      <button type="button" class="mesas-primary-btn" data-act-accion="abogados-nuevo">
        <i class="fa-solid fa-user-plus"></i> Registrar abogados
      </button>
    </div>
    ${
      !filas.length
        ? vacio("Aún no hay abogados registrados.")
        : `
    <section class="mesas-secretaria-table-card">
      <div class="mesas-table-wrapper">
        <table class="mesas-fase6-table">
          <thead>
            <tr>
              <th>Expediente</th>
              <th>Actor</th>
              <th>Abogado del actor</th>
              <th>Demandado</th>
              <th>Abogado del demandado</th>
              <th>Actualizado</th>
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            ${filas
              .map(
                (f) => `
              <tr>
                <td><strong class="mesas-expediente-number">${escapeHTML(f.expediente)}</strong></td>
                <td>${escapeHTML(textoONada(f.actor))}</td>
                <td>${datosAbogado(f.datos.actor)}</td>
                <td>${escapeHTML(textoONada(f.demandado))}</td>
                <td>${datosAbogado(f.datos.demandado)}</td>
                <td>${escapeHTML(formatFecha(f.datos.actualizadoEn))}<small class="actuaria-sub">${escapeHTML(f.datos.actualizadoPor || "")}</small></td>
                <td><button type="button" class="mesas-secondary-btn" data-act-accion="abogados" data-expediente="${escapeHTML(f.expediente)}">Editar</button></td>
              </tr>`,
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </section>`
    }`;
}

export function renderActuaria() {
  const host = document.getElementById("actuariaContenido");

  if (!host) return;

  const pendientes = pendientesDeRecibir();
  const registros = getRegistros().map((r) => ({ ...r, grupo: normalizarGrupo(r.grupo) }));
  const totales = contadores(pendientes, registros);
  const mensaje = aviso;

  aviso = "";

  let cuerpo = "";

  if (vistaActiva === "recibir") {
    cuerpo = renderRecibir(pendientes);
  } else if (vistaActiva === "distribuir") {
    cuerpo = tablaRegistros(
      registros.filter((r) => r.estado === "por-distribuir"),
      [
        {
          titulo: "Actuario sugerido",
          valor: (r) => escapeHTML(GRUPOS[grupoSugerido(r)] || "—"),
        },
      ],
      (r) =>
        `${botonVer(r)}<button type="button" class="mesas-primary-btn" data-act-accion="asignar" data-id="${escapeHTML(r.id)}">Asignar</button>`,
    );
  } else if (vistaActiva === "diligencias") {
    cuerpo = tablaRegistros(
      registros.filter((r) => r.estado === "en-diligencia"),
      [
        { titulo: "Asignado a", valor: (r) => `${escapeHTML(GRUPOS[r.grupo] || "—")}<small class="actuaria-sub">${escapeHTML(r.actuario || "Sin nombre de actuario")}</small>` },
        {
          titulo: "Diligencias",
          valor: (r) =>
            r.diligencias?.length
              ? `${r.diligencias.length} · <small>${escapeHTML(
                  RESULTADOS_DILIGENCIA[r.diligencias[r.diligencias.length - 1].resultado] || "",
                )}</small>`
              : "Ninguna",
        },
      ],
      (r) => `
        ${botonVer(r)}
        <button type="button" class="mesas-secondary-btn" data-act-accion="asignar" data-id="${escapeHTML(r.id)}">Reasignar</button>
        <button type="button" class="mesas-primary-btn" data-act-accion="diligencia" data-id="${escapeHTML(r.id)}">Registrar diligencia</button>
        <button type="button" class="mesas-primary-btn" data-act-accion="devolver" data-id="${escapeHTML(r.id)}">Devolver</button>`,
      { seleccionable: true },
    );
  } else if (vistaActiva === "devueltos") {
    cuerpo = tablaRegistros(
      registros.filter((r) => r.estado === "devuelto"),
      [
        { titulo: "Devuelto a", valor: (r) => escapeHTML(r.devolucion?.destino || "—") },
        { titulo: "Fecha", valor: (r) => escapeHTML(formatFecha(r.devolucion?.fecha)) },
        { titulo: "Fojas", valor: (r) => escapeHTML(r.devolucion?.fojas ? String(r.devolucion.fojas) : "—") },
        { titulo: "Observaciones", valor: (r) => escapeHTML(textoONada(r.devolucion?.observaciones)) },
        { titulo: "Lista de devolución", valor: (r) => escapeHTML(r.devolucion?.numeroLista || r.devolucion?.constancia || "—") },
      ],
      botonVer,
    );
  } else if (vistaActiva === "registral") {
    cuerpo = renderRegistral();
  } else if (vistaActiva === "directorio") {
    cuerpo = renderDirectorio();
  } else {
    cuerpo = renderConstancias();
  }

  host.innerHTML = `
    ${mensaje ? `<div class="actuaria-aviso" role="status">${escapeHTML(mensaje)}</div>` : ""}

    <div class="mesas-fase4-counters" role="tablist">
      ${VISTAS.map(
        (v) => `
        <button type="button" role="tab" class="mesas-fase4-counter ${vistaActiva === v.clave ? "active" : ""}"
          data-act-vista="${v.clave}">
          <span>${
            v.paso
              ? `<b class="actuaria-paso">${v.paso}</b>`
              : `<b class="actuaria-paso"><i class="fa-solid ${v.icono}"></i></b>`
          } ${v.etiqueta}</span>
          <strong>${totales[v.clave]}</strong>
        </button>`,
      ).join("")}
    </div>

    <div class="actuaria-busqueda">
      <input type="search" id="actuariaBuscar" placeholder="Buscar expediente, actor, demandado, actuario..."
        value="${escapeHTML(busqueda)}" aria-label="Buscar en Actuaría">
      <button type="button" class="mesas-secondary-btn" data-act-accion="catalogo-alertas">
        <i class="fa-solid fa-bell"></i> Catálogo de alertas
      </button>
    </div>

    ${cuerpo}
  `;

  const buscar = host.querySelector("#actuariaBuscar");

  buscar.oninput = () => {
    busqueda = buscar.value;
    renderActuaria();

    const nuevo = document.getElementById("actuariaBuscar");

    nuevo?.focus();
    nuevo?.setSelectionRange(nuevo.value.length, nuevo.value.length);
  };

  host.onchange = (event) => {
    if (event.target.matches("[data-act-todos]")) {
      host.querySelectorAll("[data-act-seleccion]").forEach((input) => {
        input.checked = event.target.checked;
      });
    }
  };

  host.onclick = (event) => {
    const vista = event.target.closest("[data-act-vista]");

    if (vista) {
      vistaActiva = vista.dataset.actVista;
      renderActuaria();

      return;
    }

    const boton = event.target.closest("[data-act-accion]");

    if (!boton) return;

    const { actAccion, id, procedencia, expediente } = boton.dataset;

    if (actAccion === "recibir-listado") {
      manejarRecepcion(boton.closest("[data-act-listado]"), procedencia);
    } else if (actAccion === "asignar") {
      abrirAsignar(id);
    } else if (actAccion === "diligencia") {
      abrirDiligencia(id);
    } else if (actAccion === "devolver") {
      abrirDevolver([id]);
    } else if (actAccion === "devolver-seleccion") {
      const ids = [...host.querySelectorAll("[data-act-seleccion]:checked")].map((i) => i.dataset.actSeleccion);

      if (!ids.length) {
        aviso = "Selecciona al menos un expediente para devolver.";
        renderActuaria();

        return;
      }

      abrirDevolver(ids);
    } else if (actAccion === "ver") {
      abrirDetalle(id);
    } else if (actAccion === "abogados") {
      abrirAbogados(expediente);
    } else if (actAccion === "abogados-nuevo") {
      abrirAbogados("");
    } else if (actAccion === "catalogo-alertas") {
      abrirCatalogoAlertas();
    } else if (actAccion === "diligencia-registral") {
      abrirDiligenciaRegistral(id);
    } else if (actAccion === "ver-registral") {
      abrirDetalleRegistral(id);
    }
  };
}

function manejarRecepcion(seccion, procedencia) {
  const error = seccion?.querySelector(".actuaria-error-listado");
  const ubicaciones = {};
  const faltantes = [];

  seccion?.querySelectorAll("[data-act-verificado]:checked").forEach((input) => {
    const clave = input.dataset.actVerificado;
    const anaquel = seccion.querySelector(`[data-act-anaquel="${CSS.escape(clave)}"]`)?.value.trim() || "";

    if (!anaquel) {
      faltantes.push(input.closest("tr")?.querySelector(".mesas-expediente-number")?.textContent || clave);
    }

    ubicaciones[clave] = anaquel;
  });

  const mostrar = (texto) => {
    if (!error) return;

    error.textContent = texto;
    error.hidden = false;
  };

  if (!Object.keys(ubicaciones).length) {
    mostrar("Marca al menos un expediente verificado para recibir el listado.");

    return;
  }

  if (faltantes.length) {
    mostrar(`Indica el anaquel de: ${faltantes.join(", ")}.`);

    return;
  }

  const constancia = recibirListado(procedencia, ubicaciones);

  if (constancia) {
    aviso = `Listado de ${procedencia} recibido: ${constancia.expedientes.length} expediente(s). Lista de recepción ${constancia.numeroLista}.`;
    vistaActiva = "distribuir";
  }

  renderActuaria();
}

// ------------------------------------------------------------
// MODALES
// ------------------------------------------------------------

function modal({ icono, titulo, subtitulo, cuerpo, confirmar = "Guardar", soloCerrar = false, ancho = "" }) {
  showModal(`
    <div class="mesas-modal-shell ${ancho}">
      <header class="mesas-modal-header">
        <div class="mesas-modal-step"><i class="fa-solid ${icono}"></i></div>
        <div class="mesas-modal-header-text">
          <h2>${escapeHTML(titulo)}</h2>
          <p>${escapeHTML(subtitulo)}</p>
        </div>
      </header>
      <div class="mesas-modal-body">
        <div class="mesas-fase6-form">
          ${cuerpo}
          <p class="mesas-fase6-error" id="actuariaError" hidden></p>
        </div>
      </div>
      <footer class="mesas-modal-footer">
        <button type="button" class="mesas-modal-cancel" id="actuariaCancelar">${soloCerrar ? "Cerrar" : "Cancelar"}</button>
        ${soloCerrar ? "" : `<button type="button" class="mesas-modal-confirm" id="actuariaGuardar">${escapeHTML(confirmar)}</button>`}
      </footer>
    </div>`);

  document.getElementById("actuariaCancelar").onclick = closeForm;
}

function mostrarError(texto) {
  const error = document.getElementById("actuariaError");

  error.textContent = texto;
  error.hidden = false;
}

function abrirAsignar(id) {
  const registro = getRegistros().find((r) => r.id === id);

  if (!registro) return;

  const grupo = normalizarGrupo(registro.grupo) || grupoSugerido(registro);

  modal({
    icono: "fa-people-arrows",
    titulo: registro.estado === "en-diligencia" ? "Reasignar expediente" : "Distribuir a secretario actuario",
    subtitulo: `${registro.expediente} · ${registro.procedencia}${registro.mesa ? ` · Mesa ${registro.mesa}` : ""}`,
    confirmar: "Asignar",
    cuerpo: `
      <label class="mesas-fase6-field">
        <span>Actuario de</span>
        <select id="actuariaGrupo">
          <option value="">Selecciona</option>
          ${Object.entries(GRUPOS)
            .map(([clave, texto]) => `<option value="${clave}" ${clave === grupo ? "selected" : ""}>${texto}</option>`)
            .join("")}
        </select>
      </label>
      <label class="mesas-fase6-field">
        <span>Nombre del secretario actuario</span>
        <input id="actuariaActuario" type="text"
          value="${escapeHTML(registro.actuario || "")}" placeholder="Opcional">
      </label>
      <p class="mesas-fase6-help">Se sugiere el actuario de la mesa que lo envió. Lo de Mesa 3 y Proyectos va a Mesa 1 si el número es impar y a Mesa 2 si es par.</p>`,
  });

  document.getElementById("actuariaGuardar").onclick = () => {
    const nuevoGrupo = document.getElementById("actuariaGrupo").value;

    if (!nuevoGrupo) {
      mostrarError("Selecciona el actuario.");

      return;
    }

    const actuario = document.getElementById("actuariaActuario").value.trim();

    actualizarRegistro(
      id,
      { grupo: nuevoGrupo, actuario, estado: "en-diligencia", asignadoEn: new Date().toISOString() },
      `Asignado a ${GRUPOS[nuevoGrupo]}${actuario ? ` (${actuario})` : ""}`,
    );

    closeForm();
    aviso = `${registro.expediente} asignado a ${GRUPOS[nuevoGrupo]}.`;
    vistaActiva = "diligencias";
    renderActuaria();
  };
}

function bloqueAbogados(expediente) {
  const datos = abogadosDe(expediente);

  if (!datos) return "";

  const linea = (rotulo, a) =>
    a?.nombre
      ? `<li><strong>${rotulo}:</strong> ${escapeHTML(a.nombre)}${a.domicilio ? ` · ${escapeHTML(a.domicilio)}` : ""}${
          a.telefono ? ` · Tel. ${escapeHTML(a.telefono)}` : ""
        }</li>`
      : "";

  return `<div class="actuaria-referencia"><span>Abogados registrados</span><ul class="actuaria-lista">${linea(
    "Actor",
    datos.actor,
  )}${linea("Demandado", datos.demandado)}</ul></div>`;
}

function abrirDiligencia(id) {
  const registro = getRegistros().find((r) => r.id === id);

  if (!registro) return;

  const ahora = new Date();
  const hora = `${String(ahora.getHours()).padStart(2, "0")}:${String(ahora.getMinutes()).padStart(2, "0")}`;
  const tipoInicial = registro.tipoNotificacion === "Notificación por lista" ? "lista" : "personal";

  modal({
    icono: "fa-stamp",
    titulo: "Registrar notificación o diligencia",
    subtitulo: `${registro.expediente} · ${registro.actor}`,
    cuerpo: `
      ${bloqueAbogados(registro.expediente)}
      <label class="mesas-fase6-field">
        <span>Tipo</span>
        <select id="dilTipo">
          ${Object.entries(TIPOS_DILIGENCIA)
            .map(([c, t]) => `<option value="${c}" ${c === tipoInicial ? "selected" : ""}>${t}</option>`)
            .join("")}
        </select>
      </label>
      <div class="actuaria-dos">
        <label class="mesas-fase6-field"><span>Fecha</span><input id="dilFecha" type="date" value="${todayISO()}"></label>
        <label class="mesas-fase6-field"><span>Hora</span><input id="dilHora" type="time" value="${hora}"></label>
      </div>
      <label class="mesas-fase6-field">
        <span>Persona a notificar</span>
        <input id="dilPersona" type="text" value="${escapeHTML(registro.actor !== "—" ? registro.actor : "")}">
      </label>
      <div id="dilDomicilioCampos">
        <label class="mesas-fase6-field">
          <span>Domicilio</span>
          <input id="dilDomicilio" type="text" placeholder="Calle, número, colonia, municipio">
        </label>
        <label class="mesas-fase6-field">
          <span>¿El domicilio coincide con el señalado en autos?</span>
          <select id="dilCoincide">
            <option value="si">Sí</option>
            <option value="no">No</option>
          </select>
        </label>
        <label class="mesas-fase6-field">
          <span>Elementos que lo acreditan</span>
          <input id="dilElementos" type="text" placeholder="Número exterior, fachada, dicho de vecinos...">
        </label>
      </div>
      <label class="mesas-fase6-field">
        <span>Resultado</span>
        <select id="dilResultado">
          ${Object.entries(RESULTADOS_DILIGENCIA).map(([c, t]) => `<option value="${c}">${t}</option>`).join("")}
        </select>
      </label>
      <label class="mesas-fase6-field" id="dilRecibeCampo">
        <span>Quién recibe</span>
        <input id="dilRecibe" type="text" placeholder="Nombre y carácter de quien recibe">
      </label>
      <label class="mesas-fase6-field">
        <span>Circunstancias de la diligencia</span>
        <textarea id="dilCircunstancias" rows="3"
          placeholder="Quién recibe, ausencia, negativa o inmueble cerrado, según proceda."></textarea>
      </label>`,
  });

  const tipo = document.getElementById("dilTipo");
  const resultado = document.getElementById("dilResultado");

  const sincronizar = () => {
    const enLista = ["lista", "estrados"].includes(tipo.value);

    document.getElementById("dilDomicilioCampos").style.display = enLista ? "none" : "";

    if (enLista && resultado.value !== "publicada") resultado.value = "publicada";

    document.getElementById("dilRecibeCampo").style.display =
      resultado.value === "entregada" ? "" : "none";
  };

  tipo.onchange = sincronizar;
  resultado.onchange = sincronizar;
  sincronizar();

  document.getElementById("actuariaGuardar").onclick = () => {
    const fecha = document.getElementById("dilFecha").value;
    const enLista = ["lista", "estrados"].includes(tipo.value);
    const domicilio = document.getElementById("dilDomicilio").value.trim();

    if (!fecha) {
      mostrarError("Indica la fecha de la diligencia.");

      return;
    }

    if (!enLista && !domicilio) {
      mostrarError("Indica el domicilio donde se practicó la diligencia.");

      return;
    }

    if (resultado.value === "entregada" && !document.getElementById("dilRecibe").value.trim()) {
      mostrarError("Indica quién recibe la cédula.");

      return;
    }

    const diligencia = {
      id: createId(),
      tipo: tipo.value,
      fecha,
      hora: document.getElementById("dilHora").value,
      persona: document.getElementById("dilPersona").value.trim(),
      domicilio: enLista ? "" : domicilio,
      domicilioCoincide: enLista ? null : document.getElementById("dilCoincide").value === "si",
      elementos: enLista ? "" : document.getElementById("dilElementos").value.trim(),
      resultado: resultado.value,
      recibe: resultado.value === "entregada" ? document.getElementById("dilRecibe").value.trim() : "",
      circunstancias: document.getElementById("dilCircunstancias").value.trim(),
      registradoEn: new Date().toISOString(),
      registradoPor: usuario(),
    };

    actualizarRegistro(
      id,
      { diligencias: [...(registro.diligencias || []), diligencia] },
      `${TIPOS_DILIGENCIA[diligencia.tipo]}: ${RESULTADOS_DILIGENCIA[diligencia.resultado]}`,
    );

    closeForm();
    aviso = `Diligencia registrada en ${registro.expediente}.`;
    renderActuaria();
  };
}

// Devolución de uno o varios expedientes con el mismo destino.
function abrirDevolver(ids) {
  const registros = getRegistros().filter((r) => ids.includes(r.id) && r.estado === "en-diligencia");

  if (!registros.length) return;

  const sugerido = registros.every((r) => r.fuente === "amparo")
    ? "Amparos"
    : registros.every((r) => ["laudo", "aclaracion"].includes(r.fuente))
      ? "Proyectos"
      : "Mesa de Acuerdos";

  modal({
    icono: "fa-reply-all",
    titulo: registros.length > 1 ? "Devolver expedientes" : "Devolver expediente",
    subtitulo: `${registros.length} expediente(s). Se registra la lista de devolución en el control interno.`,
    confirmar: "Devolver",
    ancho: "actuaria-modal-ancho",
    cuerpo: `
      <label class="mesas-fase6-field">
        <span>Área a la que se devuelven</span>
        <select id="devDestino">
          ${DESTINOS_DEVOLUCION.map(
            (d) => `<option value="${d}" ${d === sugerido ? "selected" : ""}>${d}</option>`,
          ).join("")}
        </select>
      </label>
      <div class="mesas-table-wrapper">
        <table class="mesas-fase6-table actuaria-tabla-devolucion">
          <thead>
            <tr>
              <th>No. expediente</th>
              <th>Actor</th>
              <th>Demandado</th>
              <th>Fojas</th>
              <th>Observaciones (para qué se devuelve)</th>
            </tr>
          </thead>
          <tbody>
            ${registros
              .map(
                (r) => `
              <tr>
                <td><strong>${escapeHTML(r.expediente)}</strong>
                  <small class="actuaria-sub">${r.diligencias?.length || 0} diligencia(s)</small></td>
                <td>${escapeHTML(r.actor)}</td>
                <td>${escapeHTML(r.demandado)}</td>
                <td><input type="number" min="1" step="1" class="actuaria-input-celda actuaria-fojas"
                  data-dev-fojas="${escapeHTML(r.id)}" aria-label="Fojas de ${escapeHTML(r.expediente)}"></td>
                <td><input type="text" class="actuaria-input-celda"
                  data-dev-observaciones="${escapeHTML(r.id)}" aria-label="Observaciones de ${escapeHTML(r.expediente)}"></td>
              </tr>`,
              )
              .join("")}
          </tbody>
        </table>
      </div>
      <p class="mesas-fase6-help">
        Si el asunto viene de Secretaría de Acuerdos, "Archivo" lo pasa a Archivo y
        "Mesa de Acuerdos" lo regresa a la mesa.
      </p>`,
  });

  document.getElementById("actuariaGuardar").onclick = () => {
    const sinDiligencia = registros.filter((r) => !r.diligencias?.length).map((r) => r.expediente);

    if (sinDiligencia.length) {
      mostrarError(`Registra al menos una notificación o diligencia antes de devolver: ${sinDiligencia.join(", ")}.`);

      return;
    }

    const capturas = registros.map((r) => ({
      r,
      fojas: Number(document.querySelector(`[data-dev-fojas="${CSS.escape(r.id)}"]`).value),
      observaciones: document.querySelector(`[data-dev-observaciones="${CSS.escape(r.id)}"]`).value.trim(),
    }));

    const sinFojas = capturas.filter((c) => !Number.isInteger(c.fojas) || c.fojas < 1).map((c) => c.r.expediente);

    if (sinFojas.length) {
      mostrarError(`Indica el número de fojas de: ${sinFojas.join(", ")}.`);

      return;
    }

    const sinObservaciones = capturas.filter((c) => !c.observaciones).map((c) => c.r.expediente);

    if (sinObservaciones.length) {
      mostrarError(`Indica para qué se devuelve: ${sinObservaciones.join(", ")}.`);

      return;
    }

    const destino = document.getElementById("devDestino").value;

    const constancia = nuevaLista("devolucion", {
      area: destino,
      expedientes: capturas.map((c) => c.r.expediente),
      detalle: capturas.map((c) => ({
        expediente: c.r.expediente,
        actor: c.r.actor,
        demandado: c.r.demandado,
        ubicacion: c.r.ubicacion,
        fojas: c.fojas,
        observaciones: c.observaciones,
      })),
    });

    capturas.forEach(({ r, fojas, observaciones }) => {
      const actualizado = devolverEnOrigen(r, destino);

      actualizarRegistro(
        r.id,
        {
          estado: "devuelto",
          devolucion: {
            destino,
            fojas,
            observaciones,
            fecha: new Date().toISOString(),
            por: usuario(),
            numeroLista: constancia.numeroLista,
            origenActualizado: actualizado,
          },
        },
        `Devuelto a ${destino} con ${fojas} foja(s) (lista de devolución ${constancia.numeroLista}): ${observaciones}`,
      );
    });

    closeForm();
    aviso = `${capturas.length} expediente(s) devuelto(s) a ${destino}. Lista de devolución ${constancia.numeroLista}.`;
    vistaActiva = "devueltos";
    renderActuaria();
  };
}

// Abogados del actor y del demandado (directorio).
function abrirAbogados(expediente) {
  const datos = expediente ? abogadosDe(expediente) || {} : {};
  const expedientesActuaria = [...new Set(getRegistros().map((r) => r.expediente))];

  const campos = (prefijo, rotulo, a = {}) => `
    <fieldset class="actuaria-fieldset">
      <legend>${rotulo}</legend>
      <label class="mesas-fase6-field"><span>Nombre</span>
        <input id="${prefijo}Nombre" type="text" value="${escapeHTML(a.nombre || "")}"></label>
      <label class="mesas-fase6-field"><span>Domicilio para oír notificaciones</span>
        <input id="${prefijo}Domicilio" type="text" value="${escapeHTML(a.domicilio || "")}"></label>
      <label class="mesas-fase6-field"><span>Teléfono</span>
        <input id="${prefijo}Telefono" type="tel" value="${escapeHTML(a.telefono || "")}"></label>
    </fieldset>`;

  modal({
    icono: "fa-address-book",
    titulo: expediente ? "Abogados del expediente" : "Registrar abogados",
    subtitulo: expediente ? expediente : "Directorio de Actuaría",
    cuerpo: `
      ${
        expediente
          ? ""
          : `<label class="mesas-fase6-field">
               <span>Expediente</span>
               <input id="aboExpediente" type="text" list="aboExpedientes" placeholder="Ej. 124/2026">
               <datalist id="aboExpedientes">
                 ${expedientesActuaria.map((e) => `<option value="${escapeHTML(e)}"></option>`).join("")}
               </datalist>
             </label>`
      }
      ${campos("aboActor", "Abogado del actor", datos.actor)}
      ${campos("aboDemandado", "Abogado del demandado", datos.demandado)}`,
  });

  document.getElementById("actuariaGuardar").onclick = () => {
    const numero = expediente || document.getElementById("aboExpediente").value.trim();

    if (!numero) {
      mostrarError("Indica el número de expediente.");

      return;
    }

    const leer = (prefijo) => ({
      nombre: document.getElementById(`${prefijo}Nombre`).value.trim(),
      domicilio: document.getElementById(`${prefijo}Domicilio`).value.trim(),
      telefono: document.getElementById(`${prefijo}Telefono`).value.trim(),
    });

    const actor = leer("aboActor");
    const demandado = leer("aboDemandado");

    if (!actor.nombre && !demandado.nombre) {
      mostrarError("Indica al menos el nombre de un abogado.");

      return;
    }

    guardarAbogados(numero, { actor, demandado });

    closeForm();
    aviso = `Abogados del expediente ${numero} guardados en el directorio.`;
    renderActuaria();
  };
}

function abrirCatalogoAlertas() {
  const pintar = () => {
    const catalogo = getCatalogoAlertas();

    document.getElementById("catAlertasLista").innerHTML = catalogo.length
      ? catalogo
          .map(
            (texto, i) => `
          <li>
            <span>${escapeHTML(texto)}</span>
            <button type="button" class="mesas-secondary-btn" data-cat-quitar="${i}">Quitar</button>
          </li>`,
          )
          .join("")
      : `<li class="actuaria-sub">El catálogo está vacío.</li>`;
  };

  modal({
    icono: "fa-bell",
    titulo: "Catálogo de alertas",
    subtitulo: "Alertas que Actuaría puede asignar a los expedientes",
    soloCerrar: true,
    cuerpo: `
      <ul class="actuaria-catalogo" id="catAlertasLista"></ul>
      <div class="actuaria-agregar">
        <input id="catAlertasNueva" type="text" placeholder="Nueva alerta" aria-label="Nueva alerta">
        <button type="button" class="mesas-primary-btn" id="catAlertasAgregar">Agregar</button>
      </div>`,
  });

  pintar();

  document.getElementById("catAlertasAgregar").onclick = () => {
    const input = document.getElementById("catAlertasNueva");
    const texto = input.value.trim();

    if (!texto) {
      mostrarError("Escribe el texto de la alerta.");

      return;
    }

    const catalogo = getCatalogoAlertas();

    if (catalogo.some((c) => c.toLowerCase() === texto.toLowerCase())) {
      mostrarError("Esa alerta ya está en el catálogo.");

      return;
    }

    saveData(KEY_CATALOGO_ALERTAS, [...catalogo, texto]);
    input.value = "";
    document.getElementById("actuariaError").hidden = true;
    pintar();
  };

  document.getElementById("catAlertasLista").onclick = (event) => {
    const boton = event.target.closest("[data-cat-quitar]");

    if (!boton) return;

    const catalogo = getCatalogoAlertas();

    catalogo.splice(Number(boton.dataset.catQuitar), 1);
    saveData(KEY_CATALOGO_ALERTAS, catalogo);
    pintar();
  };

  document.getElementById("actuariaCancelar").onclick = () => {
    closeForm();
    renderActuaria();
  };
}

// Sección de alertas dentro del detalle del expediente.
function htmlAlertas(expediente) {
  const alertas = alertasDe(expediente);
  const catalogo = getCatalogoAlertas();

  return `
    <h4 class="actuaria-subtitulo">Alertas</h4>
    ${
      alertas.length
        ? `<ul class="actuaria-lista">${alertas
            .map(
              (a) => `<li class="${a.atendida ? "actuaria-atendida" : ""}">
                <strong>${escapeHTML(a.alerta)}</strong> · ${escapeHTML(formatFecha(a.fecha))} · ${escapeHTML(a.usuario || "")}
                ${
                  a.atendida
                    ? `<br><small>Atendida el ${escapeHTML(formatFecha(a.atendidaEn))} por ${escapeHTML(a.atendidaPor || "")}</small>`
                    : ` <button type="button" class="mesas-secondary-btn" data-alerta-atender="${escapeHTML(a.id)}">Marcar como atendida</button>`
                }
              </li>`,
            )
            .join("")}</ul>`
        : "<p>Sin alertas.</p>"
    }
    ${
      catalogo.length
        ? `<div class="actuaria-agregar">
             <select id="alertaNueva" aria-label="Alerta">
               ${catalogo.map((c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`).join("")}
             </select>
             <button type="button" class="mesas-primary-btn" data-alerta-agregar>Agregar alerta</button>
           </div>`
        : `<p class="actuaria-sub">El catálogo de alertas está vacío. Agrégalas con el botón "Catálogo de alertas".</p>`
    }`;
}

function activarAlertas(expediente, refrescar) {
  const body = document.querySelector(".mesas-modal-body");

  if (!body) return;

  body.onclick = (event) => {
    const agregar = event.target.closest("[data-alerta-agregar]");
    const atender = event.target.closest("[data-alerta-atender]");

    if (agregar) {
      const texto = document.getElementById("alertaNueva").value;
      const alertas = alertasDe(expediente);

      if (alertas.some((a) => !a.atendida && a.alerta === texto)) {
        mostrarError("Esa alerta ya está activa en el expediente.");

        return;
      }

      guardarAlertas(expediente, [
        ...alertas,
        { id: createId(), alerta: texto, fecha: new Date().toISOString(), usuario: usuario(), atendida: false },
      ]);
      refrescar();
    } else if (atender) {
      guardarAlertas(
        expediente,
        alertasDe(expediente).map((a) =>
          a.id === atender.dataset.alertaAtender
            ? { ...a, atendida: true, atendidaEn: new Date().toISOString(), atendidaPor: usuario() }
            : a,
        ),
      );
      refrescar();
    }
  };
}

function abrirDetalle(id) {
  const r = getRegistros().find((item) => item.id === id);

  if (!r) return;

  const grupo = normalizarGrupo(r.grupo);
  const filas = [
    ["Procedencia", `${r.procedencia}${r.mesa ? ` · Mesa ${r.mesa}` : ""}`],
    ["Asunto", FUENTES[r.fuente] || r.fuente],
    ["Actor", r.actor],
    ["Demandado", r.demandado],
    ["Extracto del acuerdo", r.acuerdo],
    ["Tipo de notificación", r.tipoNotificacion || "—"],
    ["Lista de recepción", r.listaRecepcion || r.constanciaRecepcion],
    ["Actuario de", GRUPOS[grupo] || "Sin asignar"],
    ["Secretario actuario", r.actuario || "—"],
  ];

  modal({
    icono: "fa-folder-open",
    titulo: `Expediente ${r.expediente}`,
    subtitulo: "Control interno de Actuaría",
    soloCerrar: true,
    cuerpo: `
      <div class="mesas-modal-info">
        ${filas
          .map(
            ([e, v]) =>
              `<div class="mesas-modal-info-item"><span>${escapeHTML(e)}</span><strong>${escapeHTML(v || "—")}</strong></div>`,
          )
          .join("")}
      </div>

      <h4 class="actuaria-subtitulo">Ubicación del expediente</h4>
      <div class="actuaria-agregar">
        <input id="detUbicacion" type="text" value="${escapeHTML(r.ubicacion || "")}" placeholder="Ej. Anaquel 3" aria-label="Ubicación">
        <button type="button" class="mesas-secondary-btn" id="detGuardarUbicacion">Guardar ubicación</button>
      </div>

      <div id="detAlertas">${htmlAlertas(r.expediente)}</div>

      <h4 class="actuaria-subtitulo">Abogados</h4>
      ${bloqueAbogados(r.expediente) || "<p>Sin abogados registrados.</p>"}
      <button type="button" class="mesas-secondary-btn" id="detAbogados">
        ${abogadosDe(r.expediente) ? "Editar abogados" : "Registrar abogados"}
      </button>

      <h4 class="actuaria-subtitulo">Notificaciones y diligencias</h4>
      ${
        r.diligencias?.length
          ? `<ul class="actuaria-lista">${r.diligencias
              .map(
                (d) => `<li>
                  <strong>${escapeHTML(TIPOS_DILIGENCIA[d.tipo])}</strong> · ${escapeHTML(formatFecha(d.fecha))} ${escapeHTML(d.hora || "")}
                  · ${escapeHTML(RESULTADOS_DILIGENCIA[d.resultado])}
                  ${d.domicilio ? `<br><small>${escapeHTML(d.domicilio)} · ${d.domicilioCoincide ? "coincide con autos" : "NO coincide con autos"}${d.elementos ? ` · ${escapeHTML(d.elementos)}` : ""}</small>` : ""}
                  ${d.recibe ? `<br><small>Recibe: ${escapeHTML(d.recibe)}</small>` : ""}
                  ${d.circunstancias ? `<br><small>${escapeHTML(d.circunstancias)}</small>` : ""}
                </li>`,
              )
              .join("")}</ul>`
          : "<p>Sin diligencias registradas.</p>"
      }
      ${
        r.devolucion
          ? `<h4 class="actuaria-subtitulo">Devolución</h4>
             <p>${escapeHTML(r.devolucion.destino)} · ${escapeHTML(formatFecha(r.devolucion.fecha))} · Lista de devolución ${escapeHTML(
               r.devolucion.numeroLista || r.devolucion.constancia || "—",
             )}${r.devolucion.fojas ? ` · ${escapeHTML(String(r.devolucion.fojas))} foja(s)` : ""}${
               r.devolucion.observaciones ? `<br><small>${escapeHTML(r.devolucion.observaciones)}</small>` : ""
             }</p>`
          : ""
      }
      <h4 class="actuaria-subtitulo">Historial</h4>
      <ul class="actuaria-lista">${(r.historial || [])
        .map((h) => `<li>${escapeHTML(formatFecha(h.fecha))} · ${escapeHTML(h.movimiento)} · ${escapeHTML(h.usuario || "")}</li>`)
        .join("")}</ul>`,
  });

  document.getElementById("actuariaCancelar").onclick = () => {
    closeForm();
    renderActuaria();
  };

  document.getElementById("detGuardarUbicacion").onclick = () => {
    const ubicacion = document.getElementById("detUbicacion").value.trim();

    if (!ubicacion) {
      mostrarError("Indica la ubicación del expediente.");

      return;
    }

    actualizarRegistro(r.id, { ubicacion }, `Ubicación actualizada: ${ubicacion}`);
    closeForm();
    aviso = `Ubicación de ${r.expediente} actualizada.`;
    renderActuaria();
  };

  document.getElementById("detAbogados").onclick = () => abrirAbogados(r.expediente);

  const refrescar = () => {
    document.getElementById("detAlertas").innerHTML = htmlAlertas(r.expediente);
  };

  activarAlertas(r.expediente, refrescar);
}

// ------------------------------------------------------------
// REGISTRAL: diligencias de cotejo e inspección
// ------------------------------------------------------------

function abrirDiligenciaRegistral(demandaId) {
  const registral = expedientesRegistrales().find((x) => x.demanda.id === demandaId);

  if (!registral) return;

  const { demanda } = registral;
  const ahora = new Date();
  const hora = `${String(ahora.getHours()).padStart(2, "0")}:${String(ahora.getMinutes()).padStart(2, "0")}`;

  modal({
    icono: "fa-file-signature",
    titulo: "Agregar diligencia registral",
    subtitulo: `${demanda.expediente} · ${demanda.actor || ""}`,
    cuerpo: `
      <label class="mesas-fase6-field">
        <span>Tipo de diligencia</span>
        <select id="regTipo">
          ${Object.entries(TIPOS_DILIGENCIA_REGISTRAL).map(([c, t]) => `<option value="${c}">${t}</option>`).join("")}
        </select>
      </label>
      <div class="actuaria-dos">
        <label class="mesas-fase6-field"><span>Fecha</span><input id="regFecha" type="date" value="${todayISO()}"></label>
        <label class="mesas-fase6-field"><span>Hora</span><input id="regHora" type="time" value="${hora}"></label>
      </div>
      <label class="mesas-fase6-field">
        <span>Lugar de la diligencia</span>
        <input id="regLugar" type="text" placeholder="Domicilio o lugar donde se practicó">
      </label>
      <label class="mesas-fase6-field">
        <span>Persona que atiende</span>
        <input id="regAtiende" type="text" placeholder="Nombre y cargo">
      </label>
      <label class="mesas-fase6-field">
        <span id="regObjetoRotulo">Documentos cotejados</span>
        <textarea id="regObjeto" rows="3"></textarea>
      </label>
      <label class="mesas-fase6-field">
        <span>Resultado y circunstancias</span>
        <textarea id="regResultado" rows="3"></textarea>
      </label>`,
  });

  const tipo = document.getElementById("regTipo");

  tipo.onchange = () => {
    document.getElementById("regObjetoRotulo").textContent =
      tipo.value === "cotejo" ? "Documentos cotejados" : "Objeto de la inspección";
  };

  document.getElementById("actuariaGuardar").onclick = () => {
    const fecha = document.getElementById("regFecha").value;
    const objeto = document.getElementById("regObjeto").value.trim();
    const resultado = document.getElementById("regResultado").value.trim();

    if (!fecha) {
      mostrarError("Indica la fecha de la diligencia.");

      return;
    }

    if (!objeto) {
      mostrarError(
        tipo.value === "cotejo" ? "Indica los documentos cotejados." : "Indica el objeto de la inspección.",
      );

      return;
    }

    if (!resultado) {
      mostrarError("Indica el resultado de la diligencia.");

      return;
    }

    const todas = getRegistralesActuaria();
    const actuales = Array.isArray(todas[demandaId]) ? todas[demandaId] : [];

    todas[demandaId] = [
      ...actuales,
      {
        id: createId(),
        expediente: demanda.expediente,
        tipo: tipo.value,
        fecha,
        hora: document.getElementById("regHora").value,
        lugar: document.getElementById("regLugar").value.trim(),
        atiende: document.getElementById("regAtiende").value.trim(),
        objeto,
        resultado,
        registradoEn: new Date().toISOString(),
        registradoPor: usuario(),
      },
    ];

    saveData(KEY_REGISTRALES, todas);

    closeForm();
    aviso = `Diligencia de ${TIPOS_DILIGENCIA_REGISTRAL[tipo.value].toLowerCase()} registrada en ${demanda.expediente}.`;
    renderActuaria();
  };
}

function abrirDetalleRegistral(demandaId) {
  const registral = expedientesRegistrales().find((x) => x.demanda.id === demandaId);

  if (!registral) return;

  const { demanda, diligencias } = registral;

  modal({
    icono: "fa-file-signature",
    titulo: `Expediente registral ${demanda.expediente}`,
    subtitulo: demanda.actor || "",
    soloCerrar: true,
    cuerpo: `
      <div id="detAlertas">${htmlAlertas(demanda.expediente)}</div>
      <h4 class="actuaria-subtitulo">Diligencias registrales</h4>
      ${
        diligencias.length
          ? `<ul class="actuaria-lista">${diligencias
              .map(
                (d) => `<li>
                  <strong>${escapeHTML(TIPOS_DILIGENCIA_REGISTRAL[d.tipo] || d.tipo)}</strong> · ${escapeHTML(formatFecha(d.fecha))} ${escapeHTML(d.hora || "")}
                  ${d.lugar ? ` · ${escapeHTML(d.lugar)}` : ""}${d.atiende ? ` · Atiende: ${escapeHTML(d.atiende)}` : ""}
                  <br><small>${escapeHTML(d.objeto)}</small>
                  <br><small>${escapeHTML(d.resultado)}</small>
                  <br><small>${escapeHTML(d.registradoPor || "")}</small>
                </li>`,
              )
              .join("")}</ul>`
          : "<p>Sin diligencias registrales.</p>"
      }`,
  });

  document.getElementById("actuariaCancelar").onclick = () => {
    closeForm();
    renderActuaria();
  };

  activarAlertas(demanda.expediente, () => {
    document.getElementById("detAlertas").innerHTML = htmlAlertas(demanda.expediente);
  });
}

// ------------------------------------------------------------
// AGENDAS (módulos aparte en el menú de Actuaría)
//   interna            -> agenda de la Magistrada, solo consulta
//   personal-actuaria  -> agenda propia de Actuaría
// ------------------------------------------------------------

export function renderAgendaActuaria(agenda) {
  montarAgendaPresidencia(document.getElementById("actuariaAgenda"), agenda);
}
