// ============================================================
// ACTUARÍA (SECRETARIO ACTUARIO)
// assets/js/modules/actuaria.js
//
// Flujo de trabajo (documento "Actuaría - Flujo de Trabajo"):
//   1. Recepción de expedientes: llegan en listados internos de
//      Secretaría de Acuerdos, Proyectos y Amparos Directos.
//   2. Registro y control interno: se verifica número, procedencia y
//      datos del listado; queda constancia de recepción.
//   3. Distribución a secretarios actuarios: de pares, de nones o de
//      amparos.
//   4. Práctica de notificaciones y diligencias.
//   5. Devolución del expediente con sus constancias al área que
//      corresponda (Archivo, Mesa de Acuerdos, Proyectos, Amparos) y
//      constancia de entrega.
//
// De dónde salen los "Por recibir" (no se duplican datos):
//   - Secretaría de Acuerdos: todo lo que la mesa pasó a Actuaría
//     (estado "en-actuaria") en Expedientes, Demanda, Promociones,
//     Calificación y Exhortos.
//   - Amparos Directos: amparos con ubicación Actuaría
//     (mesasAmparosSeguimiento[id].actuaria.activo).
//   - Proyectos: PENDIENTE (el apartado aún no tiene contenido).
//
// Datos propios (localStorage):
//   actuariaExpedientes = [{ id, clave, fuente, fuenteId, expediente,
//     procedencia, mesa, actor, demandado, acuerdo, listaNumero,
//     tipoNotificacion, estado: "por-distribuir"|"en-diligencia"|"devuelto",
//     recibidoEn, recibidoPor, constanciaRecepcion, grupo, actuario,
//     asignadoEn, diligencias: [...], devolucion: {...}, historial: [...] }]
//   actuariaConstancias = [{ id, folio, tipo: "recepcion"|"entrega",
//     fecha, area, expedientes: [], usuario, observaciones }]
//
// ⚠️ Interpretaciones (el módulo aún no está definido por el equipo):
//   - Al devolver a "Archivo" o "Mesa de Acuerdos" un asunto de
//     Secretaría de Acuerdos, su estado cambia como si la mesa hubiera
//     usado "Pasar a Archivo" o "Regresar a Mesa".
//   - Devolver a "Amparos" o "Proyectos" solo queda registrado; Amparos
//     Directos sigue usando su propio "Regresar de Actuaría".
//   - Para devolver se pide al menos una diligencia registrada.
// ============================================================

import { getData, saveData } from "../storage.js";
import { createId, escapeHTML, todayISO } from "../utils.js";
import { getSession, getUsuariosPublicos } from "../auth.js";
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

const KEY = "actuariaExpedientes";
const KEY_CONSTANCIAS = "actuariaConstancias";

export const PROCEDENCIAS = ["Secretaría de Acuerdos", "Proyectos", "Amparos Directos"];

export const GRUPOS = {
  pares: "Actuarios de pares",
  nones: "Actuarios de nones",
  amparos: "Actuarios de amparos",
};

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

const FUENTES = {
  seguimiento: "Expediente",
  demanda: "Demanda",
  promocion: "Promoción",
  calificacion: "Calificación",
  exhorto: "Exhorto",
  amparo: "Amparo directo",
};

const VISTAS = [
  { clave: "recibir", etiqueta: "Por recibir", paso: 1 },
  { clave: "constancias", etiqueta: "Control interno", paso: 2 },
  { clave: "distribuir", etiqueta: "Por distribuir", paso: 3 },
  { clave: "diligencias", etiqueta: "Notificaciones y diligencias", paso: 4 },
  { clave: "devueltos", etiqueta: "Devueltos", paso: 5 },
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

export function getRegistros() {
  return lista(KEY);
}

function guardarRegistros(registros) {
  saveData(KEY, registros);
}

function getConstancias() {
  return lista(KEY_CONSTANCIAS);
}

// Folio consecutivo por tipo y año: ACT-R-0001/2026 o ACT-E-0001/2026.
function nuevaConstancia(tipo, datos) {
  const constancias = getConstancias();
  const anio = new Date().getFullYear();
  const prefijo = tipo === "recepcion" ? "ACT-R" : "ACT-E";
  const consecutivo =
    constancias.filter((c) => c.tipo === tipo && c.anio === anio).length + 1;

  const constancia = {
    id: createId(),
    tipo,
    anio,
    consecutivo,
    folio: `${prefijo}-${String(consecutivo).padStart(4, "0")}/${anio}`,
    fecha: new Date().toISOString(),
    usuario: usuario(),
    ...datos,
  };

  constancias.unshift(constancia);
  saveData(KEY_CONSTANCIAS, constancias);

  return constancia;
}

// Grupo sugerido: amparos, o pares / nones según el número.
export function grupoSugerido(item) {
  if (item.fuente === "amparo" || item.procedencia === "Amparos Directos") {
    return "amparos";
  }

  const { consecutivo } = parseNumeroExpediente(item.expediente);

  if (!consecutivo) return "";

  return consecutivo % 2 === 0 ? "pares" : "nones";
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

  // PENDIENTE: "Proyectos" se agrega cuando exista su apartado.

  return pendientes
    .filter((item) => !recibidas.has(item.clave))
    .map((item) => ({
      ...item,
      tipoNotificacion:
        item.fuente === "amparo" ? "" : etiquetaTipoNotificacion(item.expediente),
    }));
}

function recibirListado(procedencia, claves) {
  const porRecibir = pendientesDeRecibir().filter(
    (item) => item.procedencia === procedencia && claves.includes(item.clave),
  );

  if (!porRecibir.length) return null;

  const constancia = nuevaConstancia("recepcion", {
    area: procedencia,
    expedientes: porRecibir.map((item) => item.expediente),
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
      constanciaRecepcion: constancia.folio,
      grupo: "",
      actuario: "",
      diligencias: [],
      historial: [
        {
          fecha: ahora,
          movimiento: `Recibido de ${procedencia} (constancia ${constancia.folio})`,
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

function actuariosDisponibles() {
  return getUsuariosPublicos().filter((u) => u.rol === "actuaria");
}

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

  if (!accion || registro.fuente === "amparo") return false;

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
  };
}

function coincide(item) {
  const termino = busqueda.trim().toLowerCase();

  if (!termino) return true;

  return [item.expediente, item.actor, item.demandado, item.actuario, item.procedencia]
    .join(" ")
    .toLowerCase()
    .includes(termino);
}

function celdaExpediente(item) {
  return `
    <strong class="mesas-expediente-number">${escapeHTML(item.expediente)}</strong>
    <small class="actuaria-sub">${escapeHTML(FUENTES[item.fuente] || item.fuente)}${
      item.mesa ? ` · Mesa ${item.mesa}` : ""
    }${item.listaNumero ? ` · Lista ${item.listaNumero}` : ""}</small>
    ${
      item.tipoNotificacion === "Requiere notificación personal"
        ? `<span class="actuaria-tag personal">Notificación personal</span>`
        : ""
    }`;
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
      <section class="mesas-secretaria-table-card actuaria-listado">
        <header class="actuaria-listado-header">
          <div>
            <strong>Listado de ${escapeHTML(procedencia)}</strong>
            <span>${deArea.length} expediente(s). Marca los que verificaste (número, procedencia y datos del listado).</span>
          </div>
          <button type="button" class="mesas-primary-btn" data-act-accion="recibir-listado"
            data-procedencia="${escapeHTML(procedencia)}">
            <i class="fa-solid fa-inbox"></i> Recibir listado
          </button>
        </header>
        <div class="mesas-table-wrapper">
          <table class="mesas-fase6-table">
            <thead>
              <tr>
                <th>Verificado</th>
                <th>Expediente</th>
                <th>Actor</th>
                <th>Demandado</th>
                <th>Acuerdo / motivo</th>
              </tr>
            </thead>
            <tbody>
              ${deArea
                .map(
                  (item) => `
                <tr>
                  <td><input type="checkbox" checked data-act-verificado="${escapeHTML(item.clave)}"
                    data-procedencia="${escapeHTML(procedencia)}"
                    aria-label="Verificado ${escapeHTML(item.expediente)}"></td>
                  <td>${celdaExpediente(item)}</td>
                  <td>${escapeHTML(item.actor)}</td>
                  <td>${escapeHTML(item.demandado)}</td>
                  <td>${escapeHTML(item.acuerdo)}</td>
                </tr>`,
                )
                .join("")}
            </tbody>
          </table>
        </div>
      </section>`;
  }).join("");
}

function tablaRegistros(registros, columnasExtra, acciones) {
  const visibles = registros.filter(coincide);

  if (!visibles.length) return vacio("No hay expedientes en esta vista.");

  return `
    <section class="mesas-secretaria-table-card">
      <div class="mesas-table-wrapper">
        <table class="mesas-fase6-table">
          <thead>
            <tr>
              <th>Expediente</th>
              <th>Procedencia</th>
              <th>Actor</th>
              ${columnasExtra.map((c) => `<th>${c.titulo}</th>`).join("")}
              <th>Acciones</th>
            </tr>
          </thead>
          <tbody>
            ${visibles
              .map(
                (r) => `
              <tr>
                <td>${celdaExpediente(r)}</td>
                <td>${escapeHTML(r.procedencia)}<small class="actuaria-sub">Recibido ${escapeHTML(
                  formatFecha(r.recibidoEn),
                )}</small></td>
                <td>${escapeHTML(r.actor)}</td>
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

function renderConstancias() {
  const constancias = getConstancias().filter(
    (c) =>
      !busqueda.trim() ||
      `${c.folio} ${c.area} ${c.expedientes.join(" ")}`.toLowerCase().includes(busqueda.trim().toLowerCase()),
  );

  if (!constancias.length) return vacio("Aún no hay constancias de recepción ni de entrega.");

  return `
    <section class="mesas-secretaria-table-card">
      <div class="mesas-table-wrapper">
        <table class="mesas-fase6-table">
          <thead>
            <tr>
              <th>Folio</th>
              <th>Tipo</th>
              <th>Fecha</th>
              <th>Área</th>
              <th>Expedientes</th>
              <th>Usuario</th>
            </tr>
          </thead>
          <tbody>
            ${constancias
              .map(
                (c) => `
              <tr>
                <td><strong>${escapeHTML(c.folio)}</strong></td>
                <td><span class="actuaria-tag ${c.tipo}">${c.tipo === "recepcion" ? "Recepción" : "Entrega"}</span></td>
                <td>${escapeHTML(formatFecha(c.fecha))}</td>
                <td>${escapeHTML(c.area || "—")}</td>
                <td>${escapeHTML(c.expedientes.join(", "))}</td>
                <td>${escapeHTML(c.usuario || "—")}</td>
              </tr>`,
              )
              .join("")}
          </tbody>
        </table>
      </div>
    </section>`;
}

export function renderActuaria() {
  const host = document.getElementById("actuariaContenido");

  if (!host) return;

  const pendientes = pendientesDeRecibir();
  const registros = getRegistros();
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
          titulo: "Grupo sugerido",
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
        { titulo: "Asignado a", valor: (r) => `${escapeHTML(GRUPOS[r.grupo] || "—")}<small class="actuaria-sub">${escapeHTML(r.actuario || "Sin actuario")}</small>` },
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
    );
  } else if (vistaActiva === "devueltos") {
    cuerpo = tablaRegistros(
      registros.filter((r) => r.estado === "devuelto"),
      [
        { titulo: "Devuelto a", valor: (r) => escapeHTML(r.devolucion?.destino || "—") },
        { titulo: "Fecha", valor: (r) => escapeHTML(formatFecha(r.devolucion?.fecha)) },
        { titulo: "Constancia", valor: (r) => escapeHTML(r.devolucion?.constancia || "—") },
      ],
      botonVer,
    );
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
          <span><b class="actuaria-paso">${v.paso}</b> ${v.etiqueta}</span>
          <strong>${totales[v.clave]}</strong>
        </button>`,
      ).join("")}
    </div>

    <div class="actuaria-busqueda">
      <input type="search" id="actuariaBuscar" placeholder="Buscar expediente, actor, actuario..."
        value="${escapeHTML(busqueda)}" aria-label="Buscar en Actuaría">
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

  host.onclick = (event) => {
    const vista = event.target.closest("[data-act-vista]");

    if (vista) {
      vistaActiva = vista.dataset.actVista;
      renderActuaria();

      return;
    }

    const boton = event.target.closest("[data-act-accion]");

    if (!boton) return;

    const { actAccion, id, procedencia } = boton.dataset;

    if (actAccion === "recibir-listado") {
      const claves = [
        ...host.querySelectorAll(`[data-act-verificado][data-procedencia="${CSS.escape(procedencia)}"]:checked`),
      ].map((input) => input.dataset.actVerificado);

      if (!claves.length) {
        aviso = "Marca al menos un expediente verificado para recibir el listado.";
        renderActuaria();

        return;
      }

      const constancia = recibirListado(procedencia, claves);

      if (constancia) {
        aviso = `Listado de ${procedencia} recibido: ${constancia.expedientes.length} expediente(s). Constancia de recepción ${constancia.folio}.`;
        vistaActiva = "distribuir";
      }

      renderActuaria();
    } else if (actAccion === "asignar") {
      abrirAsignar(id);
    } else if (actAccion === "diligencia") {
      abrirDiligencia(id);
    } else if (actAccion === "devolver") {
      abrirDevolver(id);
    } else if (actAccion === "ver") {
      abrirDetalle(id);
    }
  };
}

// ------------------------------------------------------------
// MODALES
// ------------------------------------------------------------

function modal({ icono, titulo, subtitulo, cuerpo, confirmar = "Guardar", soloCerrar = false }) {
  showModal(`
    <div class="mesas-modal-shell">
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

  const grupo = registro.grupo || grupoSugerido(registro);
  const actuarios = actuariosDisponibles();

  modal({
    icono: "fa-people-arrows",
    titulo: registro.estado === "en-diligencia" ? "Reasignar expediente" : "Distribuir a secretario actuario",
    subtitulo: `${registro.expediente} · ${registro.procedencia}`,
    confirmar: "Asignar",
    cuerpo: `
      <label class="mesas-fase6-field">
        <span>Grupo</span>
        <select id="actuariaGrupo">
          <option value="">Selecciona</option>
          ${Object.entries(GRUPOS)
            .map(([clave, texto]) => `<option value="${clave}" ${clave === grupo ? "selected" : ""}>${texto}</option>`)
            .join("")}
        </select>
      </label>
      <label class="mesas-fase6-field">
        <span>Secretario actuario</span>
        <input id="actuariaActuario" type="text" list="actuariaActuarios"
          value="${escapeHTML(registro.actuario || "")}" placeholder="Nombre del actuario (opcional)">
        <datalist id="actuariaActuarios">
          ${actuarios.map((u) => `<option value="${escapeHTML(u.nombre)}"></option>`).join("")}
        </datalist>
      </label>
      <p class="mesas-fase6-help">Grupo sugerido por el número del expediente o por venir de Amparos.</p>`,
  });

  document.getElementById("actuariaGuardar").onclick = () => {
    const nuevoGrupo = document.getElementById("actuariaGrupo").value;

    if (!nuevoGrupo) {
      mostrarError("Selecciona el grupo de actuarios.");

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

function abrirDevolver(id) {
  const registro = getRegistros().find((r) => r.id === id);

  if (!registro) return;

  const sugerido = registro.fuente === "amparo" ? "Amparos" : "Mesa de Acuerdos";

  modal({
    icono: "fa-reply",
    titulo: "Devolver expediente",
    subtitulo: `${registro.expediente} · ${registro.diligencias?.length || 0} diligencia(s)`,
    confirmar: "Devolver con constancia",
    cuerpo: `
      <label class="mesas-fase6-field">
        <span>Área a la que se devuelve</span>
        <select id="devDestino">
          ${DESTINOS_DEVOLUCION.map(
            (d) => `<option value="${d}" ${d === sugerido ? "selected" : ""}>${d}</option>`,
          ).join("")}
        </select>
      </label>
      <label class="mesas-fase6-field">
        <span>Observaciones / constancias que se anexan</span>
        <textarea id="devObservaciones" rows="3"></textarea>
      </label>
      <p class="mesas-fase6-help">
        Se genera la constancia de entrega. Si el asunto viene de Secretaría de Acuerdos,
        "Archivo" lo pasa a Archivo y "Mesa de Acuerdos" lo regresa a la mesa.
      </p>`,
  });

  document.getElementById("actuariaGuardar").onclick = () => {
    if (!registro.diligencias?.length) {
      mostrarError("Registra al menos una notificación o diligencia antes de devolver el expediente.");

      return;
    }

    const destino = document.getElementById("devDestino").value;
    const observaciones = document.getElementById("devObservaciones").value.trim();

    const constancia = nuevaConstancia("entrega", {
      area: destino,
      expedientes: [registro.expediente],
      observaciones,
    });

    const actualizado = devolverEnOrigen(registro, destino);

    actualizarRegistro(
      id,
      {
        estado: "devuelto",
        devolucion: {
          destino,
          observaciones,
          fecha: new Date().toISOString(),
          por: usuario(),
          constancia: constancia.folio,
          origenActualizado: actualizado,
        },
      },
      `Devuelto a ${destino} (constancia ${constancia.folio})`,
    );

    closeForm();
    aviso = `${registro.expediente} devuelto a ${destino}. Constancia de entrega ${constancia.folio}.`;
    vistaActiva = "devueltos";
    renderActuaria();
  };
}

function abrirDetalle(id) {
  const r = getRegistros().find((item) => item.id === id);

  if (!r) return;

  const filas = [
    ["Procedencia", `${r.procedencia}${r.mesa ? ` · Mesa ${r.mesa}` : ""}`],
    ["Asunto", FUENTES[r.fuente] || r.fuente],
    ["Actor", r.actor],
    ["Demandado", r.demandado],
    ["Acuerdo / motivo", r.acuerdo],
    ["Tipo de notificación", r.tipoNotificacion || "—"],
    ["Constancia de recepción", r.constanciaRecepcion],
    ["Grupo", GRUPOS[r.grupo] || "Sin asignar"],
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
             <p>${escapeHTML(r.devolucion.destino)} · ${escapeHTML(formatFecha(r.devolucion.fecha))} · Constancia ${escapeHTML(r.devolucion.constancia)}${
               r.devolucion.observaciones ? `<br><small>${escapeHTML(r.devolucion.observaciones)}</small>` : ""
             }</p>`
          : ""
      }
      <h4 class="actuaria-subtitulo">Historial</h4>
      <ul class="actuaria-lista">${(r.historial || [])
        .map((h) => `<li>${escapeHTML(formatFecha(h.fecha))} · ${escapeHTML(h.movimiento)} · ${escapeHTML(h.usuario || "")}</li>`)
        .join("")}</ul>`,
  });
}
