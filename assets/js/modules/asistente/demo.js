// ============================================================
// DATOS DE PRUEBA DEL MÓDULO DE LA ASISTENTE
// assets/js/modules/asistente/demo.js
//
// Arma un escenario para recorrer el flujo completo (ver
// CHECKLIST_PRUEBAS_ASISTENTE.md):
//
//   Registrales    2 en revisión de la Asistente · 1 observado (mesa
//                  de origen) · 2 ya enviados a la Magistrada · 1 que
//                  la Magistrada ya recibió (por acordar)
//   Sindicatos     3 en el catálogo · 1 dado de baja · 1 solicitud de
//                  nuevo sindicato en la etapa "Falta acuerdo"
//   Proyectos      2 en revisión · 1 devuelto con observaciones ·
//                  2 con la Magistrada
//   Interlocutorias  una por cada etapa del ciclo (elaboración,
//                  asistente, corrección, magistrada) + una más con
//                  la Magistrada
//
// Es seguro volver a pulsarlo: cada registro lleva un id "demo-asist-…"
// y los que ya existen no se duplican. Solo lo puede usar la Asistente.
// ============================================================

import { getData, saveData } from "../../storage.js";

import { getSession } from "../../auth.js";

import {
  crearSindicato,
  buscarSindicatoPorNombre,
  darDeBajaSindicato,
  registrarMovimientoExpediente,
  ahoraISO,
} from "./store.js";

import { KEY_REGISTRALES, mesaDeRegistral } from "./registralesStore.js";

const AUTOR = "Datos de prueba";

const SINDICATOS = [
  {
    nombre: "Sindicato Independiente de Trabajadores del Campo",
    numeroExpediente: "SIND-001/2024",
  },
  {
    nombre: "Sindicato Único de Servidores Municipales",
    numeroExpediente: "SIND-002/2024",
  },
  {
    nombre: "Sindicato de Trabajadores de la Educación Local",
    numeroExpediente: "SIND-003/2025",
  },
];

const SINDICATO_BAJA = {
  nombre: "Sindicato de Trabajadores del Transporte Urbano",
  numeroExpediente: "SIND-004/2023",
};

// Fecha local "AAAA-MM-DD" desplazada `dias` respecto a hoy.
function dia(dias = 0) {
  const f = new Date(Date.now() + dias * 86400000);

  return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, "0")}-${String(f.getDate()).padStart(2, "0")}`;
}

function hace(dias) {
  return new Date(Date.now() - dias * 86400000).toISOString();
}

function lista(clave) {
  const datos = getData(clave, []);

  return Array.isArray(datos) ? datos : [];
}

function exigirAsistente() {
  if (getSession()?.rol !== "asistente") {
    throw new Error("Solo la Asistente puede cargar los datos de prueba.");
  }
}

// ------------------------------------------------------------
// SINDICATOS
// ------------------------------------------------------------
function sembrarSindicatos() {
  let nuevos = 0;

  SINDICATOS.forEach((s) => {
    if (buscarSindicatoPorNombre(s.nombre)) return;

    crearSindicato({ ...s, origen: "manual", observaciones: "Datos de prueba" });

    nuevos += 1;
  });

  if (!buscarSindicatoPorNombre(SINDICATO_BAJA.nombre)) {
    const baja = crearSindicato({
      ...SINDICATO_BAJA,
      origen: "manual",
      observaciones: "Datos de prueba",
    });

    darDeBajaSindicato(baja.id, "Disolución del sindicato (dato de prueba).");

    nuevos += 1;
  }

  return nuevos;
}

// ------------------------------------------------------------
// REGISTRALES Y SOLICITUDES DE NUEVO SINDICATO
// ------------------------------------------------------------
function demandaRegistral(n, actor, tipoRegistral, diasAtras) {
  const fecha = dia(-diasAtras);

  return {
    id: `demo-asist-reg-${n}`,
    esDemo: true,
    expediente: `REG-${800 + n}/${new Date().getFullYear()}`,
    fecha,
    organo: "Registral",
    observacionesFecha: "",
    actorTipo: "moral",
    actorNombre: actor,
    actorEnteId: null,
    actorCategoria: "",
    actor,
    actores: [actor],
    demandadoTipo: "",
    demandadoNombre: "",
    demandadoEnteId: null,
    demandadoCategoria: "",
    demandado: "",
    demandados: [],
    terceros: [],
    accionesReclamadas: [],
    accion: "",
    actos: "",
    estado: "Activo",
    creadoEn: hace(diasAtras),
    tipo: "registral",
    destino: "Presidencia",
    registral: { estado: "por-recibir", historial: [] },
    tipoRegistral,
  };
}

function sembrarRegistrales() {
  const [campo, municipales, educacion] = SINDICATOS.map((s) => s.nombre);

  const nuevoSindicato = "Sindicato de Trabajadores de la Industria Panificadora";

  // [n, sindicato, tipo, días atrás, estado inicial]
  const plan = [
    [1, campo, "escrito", 6, "en-asistente"],
    [2, municipales, "escrito", 5, "en-asistente"],
    [3, educacion, "escrito", 5, "observado"],
    [4, campo, "escrito", 4, "por-recibir"],
    [5, municipales, "escrito", 3, "por-recibir"],
    [6, educacion, "escrito", 3, "por-acordar"],
    [7, nuevoSindicato, "nuevo-sindicato", 2, "solicitud"],
  ];

  const demandas = lista("demandas");

  const seguimientos = getData(KEY_REGISTRALES, {});

  const todos =
    seguimientos && !Array.isArray(seguimientos) ? seguimientos : {};

  let nuevos = 0;

  plan.forEach(([n, actor, tipo, atras, estado]) => {
    const id = `demo-asist-reg-${n}`;

    if (demandas.some((d) => d.id === id)) return;

    const demanda = demandaRegistral(n, actor, tipo, atras);

    demandas.unshift(demanda);

    registrarMovimientoExpediente(
      actor,
      tipo === "nuevo-sindicato"
        ? "Solicitud de nuevo sindicato recibida en Oficialía"
        : "Escrito registral recibido en Oficialía",
      demanda.expediente,
      { registralId: id, folio: demanda.expediente },
    );

    const historial = (movimiento, diasAtras) => ({
      fecha: hace(diasAtras),
      movimiento,
      usuario: AUTOR,
    });

    if (estado === "observado") {
      todos[id] = {
        estado: "observado",
        mesaOrigen: mesaDeRegistral(demanda),
        historial: [historial("Observado y devuelto a la mesa de origen", 2)],
        observaciones: [
          {
            id: `demo-asist-obs-${n}`,
            fecha: hace(2),
            por: AUTOR,
            mesa: mesaDeRegistral(demanda),
            texto:
              "Falta anexar la constancia de la asamblea y verificar el nombre del sindicato.",
            atendidaEn: null,
            atendidaPor: null,
            respuesta: "",
          },
        ],
      };
    } else if (estado === "por-recibir" || estado === "por-acordar") {
      todos[id] = {
        estado,
        historial: [
          historial("Revisado por la Asistente y enviado a la Magistrada", 2),
        ],
        observaciones: [],
        revisadoAsistenteEn: hace(2),
        revisadoAsistentePor: AUTOR,
      };
    }

    nuevos += 1;
  });

  saveData("demandas", demandas);

  saveData(KEY_REGISTRALES, todos);

  return nuevos;
}

// ------------------------------------------------------------
// PROYECTOS DE LAUDO
// ------------------------------------------------------------
function evento(tipo, diasAtras, texto = "") {
  return {
    id: `demo-asist-ev-${tipo}-${diasAtras}-${Math.random().toString(36).slice(2, 7)}`,
    fecha: hace(diasAtras),
    por: AUTOR,
    tipo,
    texto,
  };
}

function proyectoDemo(n, ubicacion, revision, extra = {}) {
  return {
    id: `demo-asist-proy-${n}`,
    esDemo: true,
    expedienteId: null,
    expediente: `${900 + n}/2026`,
    actor: `Persona Ficticia ${n}`,
    demandado: `Entidad Ficticia ${String.fromCharCode(64 + n)}`,
    proyectista: n % 2 ? "proyectista-1" : "proyectista-2",
    fechaTurno: dia(-10),
    origen: "amparo-indirecto",
    ubicacion,
    calendario: {
      fechaAgendada: null,
      fechaAdmision: null,
      fechaEjecutoria: null,
      fechaCumplimiento: null,
    },
    revision,
    laudo: {
      fechaEmision: null,
      sentido: null,
      fechaRemisionActuaria: null,
      firme: null,
      fechaFirmeza: null,
    },
    aclaraciones: [],
    bitacora: [
      {
        id: `demo-asist-bit-${n}`,
        fecha: hace(10),
        por: AUTOR,
        movimiento: "Expediente registrado",
        detalle: `Se registró el expediente ${900 + n}/2026 en Proyectos.`,
      },
    ],
    creadoEn: hace(10),
    creadoPor: AUTOR,
    actualizadoEn: null,
    actualizadoPor: null,
    ...extra,
  };
}

function sembrarProyectos() {
  const proyectos = lista("proyectos");

  const aprobado = (historial) => ({
    estado: "pendiente",
    fechaEnvio: hace(1),
    observaciones: "",
    revisadoAsistenteEn: hace(1),
    revisadoAsistentePor: AUTOR,
    historial,
  });

  const plan = [
    proyectoDemo(1, "asistente", {
      estado: "en-asistente",
      enviadoAsistenteEn: hace(1),
      historial: [evento("envio", 1)],
    }),
    proyectoDemo(2, "asistente", {
      estado: "en-asistente",
      enviadoAsistenteEn: hace(2),
      historial: [evento("envio", 2)],
    }),
    proyectoDemo(3, "correccion", {
      estado: "observado",
      observaciones: "Falta fundar el cómputo de los intereses.",
      fechaRevision: hace(1),
      historial: [
        evento("envio", 3),
        evento("observacion", 1, "Falta fundar el cómputo de los intereses."),
      ],
    }),
    proyectoDemo(
      4,
      "magistrada",
      aprobado([evento("envio", 3), evento("aprobacion", 1)]),
    ),
    proyectoDemo(
      5,
      "magistrada",
      aprobado([
        evento("envio", 6),
        evento("observacion", 4, "Corregir el nombre del demandado."),
        evento("reenvio", 2),
        evento("aprobacion", 1),
      ]),
    ),
  ];

  let nuevos = 0;

  plan.forEach((proyecto) => {
    if (proyectos.some((p) => p.id === proyecto.id)) return;

    proyectos.unshift(proyecto);

    nuevos += 1;
  });

  saveData("proyectos", proyectos);

  return nuevos;
}

// ------------------------------------------------------------
// RESOLUCIONES, INTERLOCUTORIAS E INCIDENCIAS DE ANIQUILACIÓN
// ------------------------------------------------------------
function interlocutoriaDemo(n, tipo, etapa, asunto, cambios = {}) {
  return {
    id: `demo-asist-inter-${n}`,
    esDemo: true,
    tipo,
    expediente: `${950 + n}/2026`,
    actor: `Persona Ficticia ${10 + n}`,
    demandado: `Entidad Ficticia ${String.fromCharCode(70 + n)}`,
    proyectista: n % 2 ? "proyectista-1" : "proyectista-2",
    fechaTurno: dia(-8),
    asunto,
    fechaLaudo: tipo === "aniquilacion" ? dia(-60) : "",
    etapa,
    observaciones: "",
    historial: [evento("alta", 8, "Registrada en Proyectos.")],
    creadoEn: hace(8),
    creadoPor: AUTOR,
    actualizadoEn: null,
    actualizadoPor: null,
    ...cambios,
  };
}

function sembrarInterlocutorias() {
  const registros = lista("proyectosInterlocutorias");

  const plan = [
    interlocutoriaDemo(
      1,
      "resolucion",
      "elaboracion",
      "Resolución sobre la solicitud de copias certificadas.",
    ),
    interlocutoriaDemo(
      2,
      "interlocutoria",
      "asistente",
      "Incidente de nulidad de notificaciones.",
      {
        enviadoAsistenteEn: hace(1),
        historial: [evento("alta", 8), evento("envio", 1)],
      },
    ),
    interlocutoriaDemo(
      3,
      "aniquilacion",
      "correccion",
      "Se impugna la ejecución del laudo por prescripción.",
      {
        observaciones: "Precisar la fecha de notificación del laudo.",
        fechaRevision: hace(1),
        historial: [
          evento("alta", 8),
          evento("envio", 3),
          evento("observacion", 1, "Precisar la fecha de notificación del laudo."),
        ],
      },
    ),
    interlocutoriaDemo(
      4,
      "interlocutoria",
      "magistrada",
      "Incidente de falta de personalidad.",
      {
        revisadoAsistenteEn: hace(1),
        revisadoAsistentePor: AUTOR,
        enviadoMagistradaEn: hace(1),
        historial: [evento("alta", 8), evento("envio", 3), evento("aprobacion", 1)],
      },
    ),
    interlocutoriaDemo(
      5,
      "resolucion",
      "magistrada",
      "Resolución sobre el cumplimiento de la ejecutoria.",
      {
        revisadoAsistenteEn: hace(2),
        revisadoAsistentePor: AUTOR,
        enviadoMagistradaEn: hace(2),
        historial: [
          evento("alta", 8),
          evento("envio", 5),
          evento("observacion", 4, "Agregar el resumen de antecedentes."),
          evento("reenvio", 3),
          evento("aprobacion", 2),
        ],
      },
    ),
  ];

  let nuevos = 0;

  plan.forEach((registro) => {
    if (registros.some((r) => r.id === registro.id)) return;

    registros.unshift(registro);

    nuevos += 1;
  });

  saveData("proyectosInterlocutorias", registros);

  return nuevos;
}

// ------------------------------------------------------------
// PUNTO DE ENTRADA
// ------------------------------------------------------------
// Devuelve cuántos registros nuevos se agregaron por tipo.
export function cargarDatosDemoAsistente() {
  exigirAsistente();

  const sindicatos = sembrarSindicatos();

  const registrales = sembrarRegistrales();

  const proyectos = sembrarProyectos();

  const interlocutorias = sembrarInterlocutorias();

  return {
    sindicatos,
    registrales,
    proyectos,
    interlocutorias,
    total: sindicatos + registrales + proyectos + interlocutorias,
    fecha: ahoraISO(),
  };
}
