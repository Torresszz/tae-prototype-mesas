// ============================================================
// DATOS DE DEMOSTRACIÓN DE LAS SECCIONES DEL MÓDULO MESAS
// assets/js/modules/mesas/demo.js
// FASE 8 - T-21
//
// Lo llama seedSecretariaDemo() (mesas.js) justo después de crear los
// expedientes, promociones y seguimiento de demostración. Genera:
//   - demandas por radicar y radicadas
//   - calificaciones (por acordar / acordadas)
//   - agenda: audiencias y calificaciones, con avisos que ya vencen
//   - consultas (enviar / regresar) y un acumulado
//   - oficios de varios años
//   - plantillas de ejemplo (una por categoría, incluida Audiencia)
//   - exhortos en varios estados (por recibir, en firma, con fecha...)
//   - eventos de promoción y exhorto con aviso a Actuaría (10 días)
//   - dos expedientes nuevos "por recibir" en Mesas
//   - dos promociones "por recibir" (Oficialía → Mesa)
//
// Es IDEMPOTENTE: los registros de demostración llevan ids fijos que
// empiezan con "demo-"; al repetir el botón se reemplazan, sin
// duplicarse y sin tocar los registros reales del usuario.
// ============================================================

import { getData, saveData } from "../../storage.js";
import { todayISO } from "../../utils.js";

import { ARCHIVOS_DEMO } from "./demoArchivos.js";
import { sembrarDocumentoDemo } from "./documentosFirma.js";
import {
  eliminarNotificacionesEvento,
  generarNotificacionesEvento,
} from "./notificaciones.js";
import {
  getNumeroExpediente,
  mesaDeExpediente,
} from "./mesaUtils.js";
import { PLANTILLA_CATEGORIAS } from "./catalogos.js";

// ============================================================
// HELPERS
// ============================================================

const esDemo = (registro) => String(registro?.id || "").startsWith("demo-");

function lista(clave) {
  const datos = getData(clave, []);

  return Array.isArray(datos) ? datos : [];
}

// Fecha local en formato YYYY-MM-DD, desplazada n días respecto a hoy.
function dia(offset) {
  const fecha = new Date();

  fecha.setDate(fecha.getDate() + offset);

  const m = String(fecha.getMonth() + 1).padStart(2, "0");
  const d = String(fecha.getDate()).padStart(2, "0");

  return `${fecha.getFullYear()}-${m}-${d}`;
}

// ============================================================
// FUNCIÓN PRINCIPAL
// numeros: números de los expedientes de demostración (mesas.js)
// ============================================================

export function sembrarDemoFases(numeros = []) {
  const expedientes = lista("expedientes");

  const mapa = new Map(
    expedientes.map((expediente) => [getNumeroExpediente(expediente), expediente]),
  );

  // Solo trabajamos con los expedientes de demostración que existen.
  const existentes = numeros.filter((numero) => mapa.has(numero));

  if (!existentes.length) {
    return;
  }

  const mesaDe = (numero) => mesaDeExpediente(mapa.get(numero));
  const usuarioDe = (numero) => `Mesa ${mesaDe(numero)}`;

  sembrarDemandas(existentes);
  sembrarCalificaciones(existentes);
  sembrarAgenda(existentes, mesaDe);
  sembrarConsultas(existentes, mapa, expedientes, usuarioDe);
  sembrarAcumulado(existentes, usuarioDe);
  sembrarOficios(existentes, usuarioDe);
  sembrarPlantillas();
  sembrarExhortos(usuarioDe);
  sembrarExpedientesPorRecibir();
  sembrarPromocionesPorRecibir(existentes);
}

// Desde la etapa de firma el registro ya trae documento y concepto "Acuerdo".
const ESTADOS_CON_DOCUMENTO = ["en-firma", "en-lista", "en-actuaria", "en-archivo"];

// Concepto "Acuerdo" de demostración según el tipo de asunto (es el
// texto que sale en la columna ACUERDO de las listas).
const CONCEPTOS_DEMO = {
  demanda: "Radicación.",
  calificacion: "Calificación de pruebas.",
  audiencia: "Se señala fecha para el desahogo de la audiencia trifásica.",
  promociones: "Se tiene por presentado el escrito y se ordena notificar a las partes.",
};

function acuerdoDemo(clave, id, nombreBase, estado) {
  if (!ESTADOS_CON_DOCUMENTO.includes(estado)) return {};

  return {
    acuerdo: sembrarDocumentoDemo(clave, `demo-doc-${id}`, {
      nombreBase,
      concepto: CONCEPTOS_DEMO[clave] || CONCEPTOS_DEMO.promociones,
    }),
  };
}

// ============================================================
// DEMANDAS
// radicacion: estados permitidos en Demanda (sin revisión interna)
// ============================================================

const DEMANDAS = {
  "123/2026": ["por-radicar", "en-proceso"],
  "124/2026": ["radicado", "en-lista", -20],
  "125/2026": ["radicado", "en-actuaria", -12],
  "126/2026": ["por-radicar", "en-firma"],
  "127/2026": ["radicado", "en-archivo", -40],
  "128/2026": ["por-radicar", "en-proceso"],
  "129/2026": ["radicado", "en-firma", -5],
  "130/2026": ["radicado", "en-lista", -3],
  "131/2026": ["por-radicar", "en-proceso"],
  "132/2026": ["radicado", "en-actuaria", -1],
  "133/2026": ["por-radicar", "en-proceso"],
  "045/2021": ["radicado", "en-archivo", -60],
  "OJC-012/2026": ["por-radicar", "en-proceso"],
  "087/2020": ["radicado", "en-lista", -90],
};

function sembrarDemandas(numeros) {
  const demandas = getData("mesasDemandas", {}) || {};

  numeros.forEach((numero) => {
    const datos = DEMANDAS[numero];

    if (!datos) {
      return;
    }

    const [categoria, radicacion, offset] = datos;

    demandas[numero] = {
      radicacion,
      categoria,
      ...(categoria === "radicado" ? { radicadoEn: dia(offset) } : {}),
      ...acuerdoDemo(
        "demanda",
        `dem-${numero}`,
        `demanda-${numero.replace("/", "-")}`,
        radicacion,
      ),
    };
  });

  saveData("mesasDemandas", demandas);
}

// ============================================================
// CALIFICACIONES
// estado: "por-acordar" (inicial) + flujo, sin "en-archivo".
// resultado: dato interno para Estadística (acordado = ya firmada).
// ============================================================

const CALIFICACIONES = {
  "123/2026": ["por-acordar", "por-acordar"],
  "124/2026": ["en-firma", "por-acordar"],
  "125/2026": ["en-lista", "acordado", -8],
  "126/2026": ["en-revision-interna", "por-acordar"],
  "127/2026": ["en-actuaria", "acordado", -30],
  "128/2026": ["por-acordar", "por-acordar"],
  "129/2026": ["en-revision-interna", "por-acordar"],
  "130/2026": ["en-lista", "acordado", -2],
  "131/2026": ["por-acordar", "por-acordar"],
  "132/2026": ["en-proceso", "por-acordar"],
  "133/2026": ["en-lista", "acordado", -6],
  "045/2021": ["en-actuaria", "acordado", -45],
  "OJC-012/2026": ["en-proceso", "por-acordar"],
  "087/2020": ["en-firma", "por-acordar"],
};

function sembrarCalificaciones(numeros) {
  const propias = new Set(numeros.filter((numero) => CALIFICACIONES[numero]));

  // Se reemplazan solo las de los expedientes de demostración.
  const restantes = lista("mesasCalificaciones").filter(
    (item) => !propias.has(String(item.expediente)),
  );

  const nuevas = [...propias].map((numero, indice) => {
    const [estado, resultado, offset] = CALIFICACIONES[numero];

    return {
      id: `demo-cal-${indice + 1}`,
      expediente: numero,
      estado,
      estadoUnificado: true,
      resultado,
      notas: "Calificación de demostración.",
      ...(resultado === "acordado" ? { concluidaEn: dia(offset) } : {}),
      ...acuerdoDemo(
        "calificacion",
        `cal-${indice + 1}`,
        `calificacion-${numero.replace("/", "-")}`,
        estado,
      ),
    };
  });

  saveData("mesasCalificaciones", [...restantes, ...nuevas]);
}

// ============================================================
// AGENDA (audiencias y calificaciones) + AVISOS
//
// Audiencia → 1 aviso (Actuaría, 7 días antes). Calificación → 1 aviso
// (Auxiliar, 7 días antes). Promoción y exhorto con fecha → 1 aviso
// (Actuaría, 10 días antes). Los eventos próximos ya traen avisos
// vencidos (visibles en el panel de Alertas). Los eventos pasados
// no generan avisos.
// ============================================================

const EVENTOS = [
  // Audiencias por desahogar (próximas: con aviso ya vencido)
  ["audiencia", "124/2026", 3, "10:00", "Trifásica", "por-desahogar"],
  ["audiencia", "133/2026", 2, "13:00", "Incidental", "por-desahogar"],
  ["audiencia", "126/2026", 6, "09:30", "Confesionales", "por-desahogar"],
  // Audiencia por desahogar lejana (aviso aún no vence)
  ["audiencia", "129/2026", 20, "11:00", "Testimonial", "por-desahogar"],
  // Audiencias desahogadas
  ["audiencia", "125/2026", -10, "12:00", "Cotejos", "desahogada"],
  ["audiencia", "127/2026", -25, "10:30", "Ratificación de convenio", "desahogada"],
  ["audiencia", "087/2020", -7, "09:00", "Inspección", "desahogada"],
  ["audiencia", "128/2026", -14, "11:00", "Trifásica", "desahogada"],
  // Promociones con fecha señalada (aviso a Actuaría 10 días antes)
  ["promocion", "131/2026", 8, "10:00"],
  ["promocion", "129/2026", 25, "09:00"],
  // Calificaciones
  ["calificacion", "123/2026", 4, "09:00"],
  ["calificacion", "OJC-012/2026", 1, "10:00"],
  ["calificacion", "131/2026", 12, "11:30"],
];

// Agenda Auxiliar / Titular de los eventos que no son audiencias
// (hay de cada tipo en ambas agendas).
const AGENDA_DEMO = {
  "calificacion|123/2026": "auxiliar",
  "calificacion|OJC-012/2026": "titular",
  "calificacion|131/2026": "auxiliar",
  "promocion|131/2026": "titular",
  "promocion|129/2026": "auxiliar",
};

function sembrarAgenda(numeros, mesaDe) {
  const agenda = lista("mesasAgenda");

  // Quita los eventos de demostración anteriores y sus avisos.
  agenda.filter(esDemo).forEach((evento) => eliminarNotificacionesEvento(evento.id));

  const reales = agenda.filter((evento) => !esDemo(evento));

  const nuevos = EVENTOS.filter(([, numero]) => numeros.includes(numero)).map(
    ([tipo, numero, offset, hora, tipoAudiencia, estadoAudiencia], indice) => ({
      id: `demo-ag-${indice + 1}`,
      tipo,
      expediente: numero,
      fecha: dia(offset),
      hora,
      notas:
        tipo === "audiencia"
          ? "Audiencia de demostración."
          : tipo === "promocion"
            ? "Promoción de demostración."
            : "Calificación de demostración.",
      mesa: mesaDe(numero),
      creadoPor: "Secretaría de Acuerdos",
      ...(tipo === "audiencia"
        ? { tipoAudiencia, estadoAudiencia }
        : { agenda: AGENDA_DEMO[`${tipo}|${numero}`] || (tipo === "calificacion" ? "auxiliar" : "titular") }),
    }),
  );

  saveData("mesasAgenda", [...reales, ...nuevos]);

  // Avisos solo para eventos que todavía no ocurren.
  const hoy = todayISO();

  nuevos
    .filter((evento) => evento.fecha >= hoy)
    .forEach((evento) => generarNotificacionesEvento(evento));
}

// ============================================================
// CONSULTAS
// Cada expediente termina en la ubicación de su último movimiento.
// ============================================================

const CONSULTAS = [
  ["125/2026", "enviar", "Presidencia", -6],
  ["125/2026", "regresar", "Mesas", -4],
  ["131/2026", "enviar", "Actuaría", -3],
  ["127/2026", "enviar", "Archivo", -15],
  ["045/2021", "enviar", "Proyectos", -2],
];

function sembrarConsultas(numeros, mapa, expedientes, usuarioDe) {
  const restantes = lista("mesasConsultas").filter((item) => !esDemo(item));

  const nuevas = CONSULTAS.filter(([numero]) => numeros.includes(numero)).map(
    ([expediente, accion, destino, offset], indice) => ({
      id: `demo-con-${indice + 1}`,
      expediente,
      accion,
      destino,
      fecha: dia(offset),
      usuario: usuarioDe(expediente),
      creadoEn: new Date(`${dia(offset)}T12:00:00`).toISOString(),
    }),
  );

  saveData("mesasConsultas", [...restantes, ...nuevas]);

  // Ubicación = destino del último movimiento de cada expediente.
  const ultimos = new Map();

  nuevas.forEach((item) => ultimos.set(item.expediente, item));

  expedientes.forEach((registro) => {
    const ultimo = ultimos.get(getNumeroExpediente(registro));

    if (ultimo) {
      registro.ubicacion =
        ultimo.destino === "Mesas"
          ? `Mesa ${mesaDeExpediente(registro)}`
          : ultimo.destino;
    }
  });

  saveData("expedientes", expedientes);
}

// ============================================================
// ACUMULADO (cruza mesas: nuevo de Mesa 2, antiguo de Mesa 3)
// ============================================================

function sembrarAcumulado(numeros, usuarioDe) {
  const restantes = lista("mesasAcumulados").filter((item) => !esDemo(item));

  if (!numeros.includes("129/2026") || !numeros.includes("045/2021")) {
    saveData("mesasAcumulados", restantes);
    return;
  }

  saveData("mesasAcumulados", [
    ...restantes,
    {
      id: "demo-acu-1",
      expedienteNuevo: "129/2026",
      expedienteAntiguo: "045/2021",
      fecha: dia(-4),
      usuario: usuarioDe("129/2026"),
    },
  ]);
}

// ============================================================
// OFICIOS (varios años)
// El consecutivo de cada oficio demo continúa después del mayor
// consecutivo REAL del mismo año, para no repetir números.
// ============================================================

const OFICIOS = [
  // [fecha exacta o offset, dirigidoA, asunto, expediente]
  ["2024-02-14", "Presidencia del Tribunal", "Remisión de acuerdo para firma", "087/2020"],
  ["2024-06-03", "Archivo General", "Envío de expediente concluido", "045/2021"],
  ["2024-11-21", "Actuaría", "Notificación de acuerdo", "087/2020"],
  ["2025-01-20", "Secretaría de Finanzas", "Solicitud de informe", "127/2026"],
  ["2025-04-08", "Actuaría", "Notificación de acuerdo", "045/2021"],
  ["2025-08-15", "Proyectos", "Solicitud de proyecto de resolución", "087/2020"],
  ["2025-12-02", "Archivo General", "Envío de expediente", "127/2026"],
  [-45, "Presidencia del Tribunal", "Remisión de acuerdo para firma", "125/2026"],
  [-30, "Actuaría", "Notificación de acuerdo", "131/2026"],
  [-18, "Secretaría de Educación", "Solicitud de informe", "126/2026"],
  [-7, "Ayuntamiento de Colima", "Requerimiento de documentos", "124/2026"],
  [-2, "Archivo General", "Envío de expediente", "127/2026"],
];

function sembrarOficios(numeros, usuarioDe) {
  const todos = lista("registroOficios");
  const reales = todos.filter((oficio) => !esDemo(oficio));

  // Mayor consecutivo real por año
  const base = {};

  reales.forEach((oficio) => {
    const anio = Number(oficio.anio);

    base[anio] = Math.max(base[anio] || 0, Number(oficio.consecutivo) || 0);
  });

  const nuevos = OFICIOS.filter(([, , , numero]) => numeros.includes(numero)).map(
    ([cuando, dirigidoA, asunto, expediente], indice) => {
      const fecha = typeof cuando === "number" ? dia(cuando) : cuando;
      const anio = Number(fecha.slice(0, 4));

      base[anio] = (base[anio] || 0) + 1;

      return {
        id: `demo-ofi-${indice + 1}`,
        anio,
        consecutivo: base[anio],
        fecha,
        dirigidoA,
        asunto,
        expediente,
        elaboradoPor: usuarioDe(expediente),
      };
    },
  );

  saveData("registroOficios", [...reales, ...nuevos]);
}

// ============================================================
// PLANTILLAS (una por categoría)
// ============================================================

function sembrarPlantillas() {
  const restantes = lista("mesasPlantillas").filter((item) => !esDemo(item));

  const subidoPor = {
    demanda: "Mesa 1",
    promociones: "Mesa 2",
    calificacion: "Mesa 1",
    consultas: "Mesa 3",
    oficios: "Mesa 2",
    audiencia: "Mesa 2",
  };

  const nuevas = PLANTILLA_CATEGORIAS.filter(
    (categoria) => ARCHIVOS_DEMO[categoria.clave],
  ).map((categoria, indice) => {
    const archivo = ARCHIVOS_DEMO[categoria.clave];
    const nombre = `Plantilla de ${categoria.etiqueta.toLowerCase()} (demostración)`;

    return {
      id: `demo-pla-${indice + 1}`,
      nombre,
      categoria: categoria.clave,
      tipoArchivo: archivo.tipoArchivo,
      nombreArchivo: `plantilla-${categoria.clave}-demo.${archivo.tipoArchivo}`,
      tamano: archivo.tamano,
      dataUrl: archivo.dataUrl,
      subidoPor: subidoPor[categoria.clave] || "Mesa 1",
      fecha: dia(-(indice + 1) * 3),
    };
  });

  saveData("mesasPlantillas", [...restantes, ...nuevas]);
}

// ============================================================
// EXHORTOS (los registra Oficialía; Mesa los recibe)
// Número EXH-000/AAAA: continúa después del mayor consecutivo real.
// Mesa por paridad del consecutivo (par → Mesa 1, impar → Mesa 2).
// ============================================================

// [estado, señalamiento, diasLlegada]
//   por-recibir  → aún no recibido en Mesa
//   resto        → recibido con ese estadoMesa
const EXHORTOS = [
  ["por-recibir", null, -2],
  ["por-recibir", null, -1],
  ["en-proceso", { modo: "por-senalar" }, -8],
  ["en-proceso", { modo: "con-fecha", dias: 9, hora: "10:30" }, -10],
  ["en-firma", { modo: "no-requiere" }, -12],
  ["en-actuaria", { modo: "con-fecha", dias: -3, hora: "09:00" }, -20],
];

function sembrarExhortos(usuarioDe) {
  const anio = new Date().getFullYear();
  const todos = lista("exhortos");
  const reales = todos.filter((exhorto) => !esDemo(exhorto));

  let consecutivo = 0;

  reales.forEach((exhorto) => {
    const m = String(exhorto.numero || "").match(/^EXH-(\d+)\/(\d{4})$/i);

    if (m && Number(m[2]) === anio) {
      consecutivo = Math.max(consecutivo, Number(m[1]));
    }
  });

  // Quita eventos y avisos de exhortos de demostración anteriores.
  const agenda = lista("mesasAgenda");

  agenda
    .filter((evento) => String(evento.exhortoId || "").startsWith("demo-"))
    .forEach((evento) => eliminarNotificacionesEvento(evento.id));

  const agendaLimpia = agenda.filter(
    (evento) => !String(evento.exhortoId || "").startsWith("demo-"),
  );

  const eventos = [];

  const nuevos = EXHORTOS.map(([estado, senal, llegada], indice) => {
    consecutivo += 1;

    const mesa = consecutivo % 2 === 0 ? 2 : 1; // impar -> Mesa 1, par -> Mesa 2 (mesaUtils.js)
    const id = `demo-exh-${indice + 1}`;
    const ahora = new Date().toISOString();

    const exhorto = {
      id,
      numero: `EXH-${String(consecutivo).padStart(3, "0")}/${anio}`,
      fecha: dia(llegada),
      origen: `OFICIO-${300 + indice}/${anio}`,
      actor: ["MARÍA LÓPEZ", "JUAN PÉREZ", "ANA RUIZ", "LUIS ORTEGA", "SOFÍA CRUZ", "PEDRO NAVA"][indice],
      demandado: "Gobierno del Estado de Colima",
      autoridad: ["Juzgado Primero de lo Laboral", "Juzgado Segundo de lo Civil", "Tribunal Federal", "Juzgado Mixto de Tecomán", "Juzgado Tercero Familiar", "Juzgado de Manzanillo"][indice],
      interno: false,
      expedienteVinculado: "",
      requerimiento: "Notificación y emplazamiento (demostración).",
      promocion: "",
      estado: "Recibido",
      ubicacion: "",
      creadoEn: ahora,
    };

    if (estado === "por-recibir") {
      return exhorto;
    }

    exhorto.recibidoMesa = true;
    exhorto.recibidoMesaEn = ahora;
    exhorto.mesa = mesa;
    exhorto.estadoMesa = estado;

    Object.assign(
      exhorto,
      acuerdoDemo("oficios", `exh-${indice + 1}`, `exhorto-${consecutivo}`, estado),
    );
    exhorto.historialMesa = [
      { fecha: ahora, movimiento: "Recibido en Mesa; pasa a En proceso" },
    ];
    exhorto.senalamiento = { modo: senal.modo, fecha: "", hora: "", eventoId: "" };

    if (senal.modo === "con-fecha") {
      const evento = {
        id: `exh-${id}`,
        tipo: "exhorto",
        expediente: exhorto.numero,
        exhortoId: id,
        origen: "exhorto",
        fecha: dia(senal.dias),
        hora: senal.hora,
        notas: `Exhorto de ${exhorto.autoridad}`,
        mesa,
        agenda: senal.dias > 0 ? "titular" : "auxiliar",
        creadoPor: `Mesa ${mesa}`,
      };

      exhorto.senalamiento = {
        modo: "con-fecha",
        fecha: evento.fecha,
        hora: senal.hora,
        eventoId: evento.id,
        agenda: evento.agenda,
      };

      eventos.push(evento);
    }

    return exhorto;
  });

  saveData("exhortos", [...nuevos, ...reales]);
  saveData("mesasAgenda", [...agendaLimpia, ...eventos]);

  // Aviso a Actuaría solo para señalamientos que todavía no ocurren.
  const hoy = todayISO();

  eventos
    .filter((evento) => evento.fecha >= hoy)
    .forEach((evento) => generarNotificacionesEvento(evento));
}

// ============================================================
// EXPEDIENTES NUEVOS "POR RECIBIR" (demandas recién registradas)
// 135/2026 (impar → Mesa 2) y 136/2026 (par → Mesa 1).
// ============================================================

const EXPEDIENTES_PENDIENTES = [
  ["135/2026", "CARLOS MENDOZA", "Secretaría de Salud", "Pago de prestaciones", -1],
  ["136/2026", "ELENA VARGAS", "Ayuntamiento de Colima", "Reinstalación", -2],
];

function sembrarExpedientesPorRecibir() {
  const todos = lista("expedientes");

  const restantes = todos.filter((expediente) => !esDemo(expediente));

  const yaReales = new Set(restantes.map((expediente) => getNumeroExpediente(expediente)));

  const nuevos = EXPEDIENTES_PENDIENTES.filter(
    ([numero]) => !yaReales.has(numero),
  ).map(([numero, actor, demandado, acto, offset], indice) => ({
    id: `demo-exp-pend-${indice + 1}`,
    numero,
    expediente: numero,
    fecha: dia(offset),
    fechaRecepcion: dia(offset),
    actor,
    demandado,
    actoDemandado: acto,
    estado: "en-proceso",
    clasificacion: "",
    ubicacion: "Oficialía de Partes · pendiente de recibir en Mesas",
    recibidoMesa: false,
    origen: "demanda",
    creadoEn: new Date().toISOString(),
  }));

  saveData("expedientes", [...nuevos, ...restantes]);
}

// ============================================================
// PROMOCIONES "POR RECIBIR" (las registra Oficialía; Mesa las recibe)
// ============================================================

const PROMOCIONES_PENDIENTES = [
  ["132/2026", "Solicitud de copias certificadas", -1],
  ["133/2026", "Escrito de alegatos", -2],
];

function sembrarPromocionesPorRecibir(numeros) {
  const restantes = lista("promociones").filter((promocion) => !esDemo(promocion));

  const nuevas = PROMOCIONES_PENDIENTES.filter(([numero]) => numeros.includes(numero)).map(
    ([numero, descripcion, offset], indice) => ({
      id: `demo-promo-pend-${indice + 1}`,
      numero,
      expediente: numero,
      fecha: dia(offset),
      tipo: "Promoción",
      descripcion,
      estado: "Pendiente",
      creadoEn: new Date().toISOString(),
      recibidaMesa: false,
      recibidaMesaEn: null,
      recibidaMesaPor: null,
      mesaRecepcion: null,
    }),
  );

  saveData("promociones", [...nuevas, ...restantes]);
}
