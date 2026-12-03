// ============================================================
// DATOS DE PRUEBA - AMPAROS INDIRECTOS
// assets/js/modules/amparosIndirectos/demo.js
// ============================================================

import { getData, saveData } from "../../storage.js";
import { getSession } from "../../auth.js";

import {
  KEYS,
  normalizarOficialia,
  obtenerDetalleAmparo,
  mismoId,
} from "./store.js";

import {
  ETAPAS_JUICIO,
  obtenerTipoPlazo,
} from "./catalogos.js";

import {
  validarNuevoCumplimiento,
} from "./estados.js";

const PREFIJO = "ai-demo-v1";
const USUARIO = "Sistema de demostración";

const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;

const JUZGADO =
  "Juzgado Primero de Distrito del Estado";

// ============================================================
// CASOS DE PRUEBA
// ============================================================

const CASOS = [

  // PENDIENTES DE RECEPCIÓN

  { numero: 1, fase: "recepcion", horas: 2 },
  { numero: 2, fase: "recepcion", horas: 5 },
  { numero: 3, fase: "recepcion", horas: 8 },

  // LOCALIZACIÓN

  { numero: 4, fase: "localizacion", horas: 5 },
  { numero: 5, fase: "localizacion", horas: 60 },

  // INFORMES PREVIOS

  { numero: 6, fase: "previo", horas: 44 },
  { numero: 7, fase: "previo", horas: 52 },

  // INFORMES JUSTIFICADOS

  { numero: 8, fase: "justificado", horas: 336 },
  { numero: 9, fase: "justificado", horas: 120 },

  // INFORMES EN FIRMA

  { numero: 10, fase: "firma-previo", horas: 24 },
  { numero: 11, fase: "firma-justificado", horas: 120 },

  // INFORMES PRESENTADOS

  { numero: 12, fase: "resolucion", horas: 480 },
  { numero: 13, fase: "resolucion", horas: 600 },

  // RESOLUCIONES

  { numero: 14, fase: "sobresee", horas: 720 },
  { numero: 15, fase: "no-ampara", horas: 720 },
  { numero: 16, fase: "ampara-protege", horas: 720 },

  // CUMPLIMIENTOS

  {
    numero: 17,
    fase: "cumplimiento",
    horas: 720,
    plazo: "24h",
    horasRequerimiento: 22,
  },

  {
    numero: 18,
    fase: "cumplimiento",
    horas: 720,
    plazo: "3d",
    horasRequerimiento: 80,
  },

  {
    numero: 19,
    fase: "cumplimiento",
    horas: 720,
    plazo: "10d",
    horasRequerimiento: 48,
  },

  {
    numero: 20,
    fase: "en-vias",
    horas: 720,
    plazo: "3d",
    horasRequerimiento: 144,
  },
];

const ACTOS = [
  "Omisión de radicar la demanda laboral.",
  "Omisión de realizar el emplazamiento.",
  "Omisión de señalar fecha de audiencia.",
  "Fecha de audiencia señalada demasiado lejana.",
  "Omisión de calificar las pruebas.",
  "Omisión de acordar una promoción.",
  "Omisión de emitir el laudo.",
  "Omisión de resolver un incidente.",
  "Omisión de ejecutar el laudo.",
  "Omisión de realizar las notificaciones.",
];

const UBICACIONES = [
  "Mesa 1",
  "Mesa 2",
  "Mesa 3",
  "Secretaría de Acuerdos",
  "Actuaría",
  "Laudos",
];

// ============================================================
// UTILIDADES
// ============================================================

function sumarHoras(fecha, horas) {
  return new Date(
    new Date(fecha).getTime() + horas * HORA
  ).toISOString();
}

function fechaLocal(fecha) {
  const d = new Date(fecha);

  const anio = d.getFullYear();

  const mes = String(
    d.getMonth() + 1
  ).padStart(2, "0");

  const dia = String(
    d.getDate()
  ).padStart(2, "0");

  return `${anio}-${mes}-${dia}`;
}

function horaLocal(fecha) {
  const d = new Date(fecha);

  return [
    String(d.getHours()).padStart(2, "0"),
    String(d.getMinutes()).padStart(2, "0"),
  ].join(":");
}

// ============================================================
// GENERAR UN PDF PEQUEÑO Y VÁLIDO
// No requiere bibliotecas externas.
// ============================================================

function crearPdfDemo(titulo) {

  const texto = String(titulo)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9 /_-]/g, "");

  const contenido = [
    "BT",
    "/F1 18 Tf",
    "50 780 Td",
    "(TRIBUNAL - PROTOTIPO) Tj",
    "0 -35 Td",
    "/F1 13 Tf",
    `(${texto}) Tj`,
    "0 -35 Td",
    "(DOCUMENTO FICTICIO DE PRUEBA) Tj",
    "0 -25 Td",
    "(Sin validez oficial ni firma real.) Tj",
    "ET",
  ].join("\n");

  const objetos = [
    "<< /Type /Catalog /Pages 2 0 R >>",

    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",

    "<< /Type /Page /Parent 2 0 R " +
    "/MediaBox [0 0 595 842] " +
    "/Resources << /Font << /F1 4 0 R >> >> " +
    "/Contents 5 0 R >>",

    "<< /Type /Font /Subtype /Type1 " +
    "/BaseFont /Helvetica >>",

    `<< /Length ${contenido.length} >>\n` +
    `stream\n${contenido}\nendstream`,
  ];

  let pdf = "%PDF-1.4\n";

  const posiciones = [0];

  objetos.forEach((objeto, index) => {

    posiciones.push(pdf.length);

    pdf +=
      `${index + 1} 0 obj\n` +
      `${objeto}\nendobj\n`;

  });

  const inicioXref = pdf.length;

  pdf += `xref\n0 ${objetos.length + 1}\n`;

  pdf += "0000000000 65535 f \n";

  posiciones.slice(1).forEach(posicion => {

    pdf +=
      `${String(posicion).padStart(10, "0")} 00000 n \n`;

  });

  pdf +=
    `trailer\n` +
    `<< /Size ${objetos.length + 1} /Root 1 0 R >>\n` +
    `startxref\n${inicioXref}\n%%EOF\n`;

  return {
    dataUrl: `data:application/pdf;base64,${btoa(pdf)}`,
    tamano: pdf.length,
  };
}

// ============================================================
// GENERADOR PRINCIPAL
// ============================================================

export function cargarDatosPruebaIndirectos() {

  if (getSession()?.rol !== "amparos-indirectos") {
    throw new Error(
      "Solo Amparos Indirectos puede cargar estas pruebas."
    );
  }

  const ahora = Date.now();

  const anio = new Date().getFullYear();

  const colecciones = Object.entries(KEYS)
    .filter(([nombre]) =>
      nombre !== "configuracion"
    );

  const claves = [
    "amparos",
    ...colecciones.map(([, clave]) => clave),
  ];

  // Preparar los datos en memoria antes de guardar.

  const datos = Object.fromEntries(
    claves.map(clave => {

      const registros = getData(clave, []);

      if (!Array.isArray(registros)) {
        throw new Error(
          `Formato incorrecto en ${clave}.`
        );
      }

      return [clave, [...registros]];
    })
  );

  const modificadas = new Set();

  const respaldo = Object.fromEntries(
    claves.map(clave => [
      clave,
      localStorage.getItem(clave),
    ])
  );

  let creados = 0;
  let pendientes = 0;
  let omitidos = 0;

  // ========================================================
  // AGREGAR REGISTRO
  // ========================================================

  function agregar(coleccion, id, fecha, campos) {

    const clave = KEYS[coleccion];

    const registro = {
      ...campos,

      id,

      creadoEn: fecha,

      creadoPor: USUARIO,

      actualizadoEn: null,

      actualizadoPor: null,

      esDemo: true,

      demoKey: id,
    };

    if (datos[clave].some(item =>
      mismoId(item.id, id)
    )) {
      throw new Error(
        `Identificador de prueba duplicado: ${id}`
      );
    }

    datos[clave].push(registro);

    modificadas.add(clave);

    return registro;
  }

  // ========================================================
  // BITÁCORA
  // ========================================================

  function movimiento(
    amparoId,
    sufijo,
    fecha,
    accion,
    descripcion,
    referencia = {}
  ) {

    return agregar(
      "bitacora",
      `${amparoId}-bit-${sufijo}`,
      fecha,
      {
        amparoId,
        accion,
        detalle: descripcion,
        referencia,
        fecha,
        usuario: USUARIO,
      }
    );
  }

  // ========================================================
  // ORIGEN DE OFICIALÍA
  // ========================================================

  function crearOrigen({
    id,
    numeroAmparo,
    expedienteLaboral,
    juzgado,
    quejoso,
    acto,
    oficio,
    fecha,
    requerimiento = false,
  }) {

    const existente = datos.amparos.find(
      item => mismoId(item.id, id)
    );

    if (existente) {
      return existente;
    }

    const origen = {
      id,

      tipoAmparo: "indirecto",

      dia: fechaLocal(fecha),

      hora: horaLocal(fecha),

      llegadaOficialiaEn: fecha,

      expediente: expedienteLaboral,

      promovente: quejoso,

      juzgado: numeroAmparo,

      juzgadoOrigen: juzgado,

      oficio,

      actoReclamado: acto,

      acciones: requerimiento
        ? "Atender requerimiento de cumplimiento."
        : "Localizar expediente y elaborar informes.",

      observaciones: requerimiento
        ? "[DEMO] Requerimiento de cumplimiento."
        : "[DEMO] Amparo nuevo.",

      estado: "Recibido",

      creadoEn: fecha,

      demoKey: id,

      esDemo: true,
    };

    datos.amparos.push(origen);

    modificadas.add("amparos");

    return origen;
  }

  // ========================================================
  // RECEPCIONES
  // ========================================================

  function recepcion(
    amparo,
    origen,
    fecha,
    cumplimientoId = null
  ) {

    return agregar(
      "recepciones",

      `${origen.id}-recepcion`,

      fecha,

      {
        amparoId: amparo.id,

        origenId: origen.id,

        tipoAsunto: cumplimientoId
          ? "cumplimiento"
          : "amparo-nuevo",

        cumplimientoId,

        oficio: origen.oficio,

        oficiosIds: [],

        fechaRecepcionOficialia:
          origen.llegadaOficialiaEn,

        fechaNotificacion: fecha,

        recibidoEn: fecha,

        recibidoPor: USUARIO,

        observaciones: "[DEMO] Recepción de prueba.",

        datosOrigen: normalizarOficialia(origen),
      }
    );
  }

  // ========================================================
  // PLAZOS
  // ========================================================

  function plazo(
    amparo,
    clave,
    fecha,
    cumplimientoId = null,
    porConfirmar = false
  ) {

    const tipo = obtenerTipoPlazo(clave);

    const duracion = tipo.unidad === "horas"
      ? tipo.cantidad * HORA
      : tipo.cantidad * DIA;

    const limite = porConfirmar
      ? null
      : new Date(
          new Date(fecha).getTime() + duracion
        ).toISOString();

    return agregar(
      "plazos",

      `${cumplimientoId || amparo.id}-plazo-${clave}`,

      fecha,

      {
        amparoId: amparo.id,

        cumplimientoId,

        plazoClave: clave,

        tipo: tipo.tipo,

        tipoInforme: tipo.informe || null,

        cantidad: tipo.cantidad,

        unidad: tipo.unidad,

        fechaNotificacion: fecha,

        fechaLimite: limite,

        origenVencimiento: porConfirmar
          ? "pendiente-confirmacion"
          : tipo.unidad === "horas"
            ? "calculado"
            : "manual",

        computoDias: null,

        estado: porConfirmar
          ? "por-confirmar"
          : "pendiente",

        fechaCumplimiento: null,

        cumplidoEnTiempo: null,

        motivoCancelacion: null,
      }
    );
  }

  function cerrarPlazo(registro, fecha) {

    registro.estado = "cumplido";

    registro.fechaCumplimiento = fecha;

    registro.cumplidoEnTiempo =
      registro.fechaLimite
        ? Date.parse(fecha) <=
          Date.parse(registro.fechaLimite)
        : null;

    movimiento(
      registro.amparoId,
      `plazo-${registro.id}`,
      fecha,
      "Plazo atendido",
      "[DEMO] Presentación registrada.",
      { plazoId: registro.id }
    );
  }

  // ========================================================
  // LOCALIZACIÓN Y ETAPA
  // ========================================================

  function localizar(
    amparo,
    numero,
    fecha,
    cumplimiento = null
  ) {

    const contexto =
      cumplimiento?.id || amparo.id;

    const etapa =
      ETAPAS_JUICIO[
        (numero - 1) % ETAPAS_JUICIO.length
      ];

    const ubicacion =
      UBICACIONES[
        (numero - 1) % UBICACIONES.length
      ];

    const localizacion = agregar(
      "localizaciones",

      `${contexto}-localizacion`,

      fecha,

      {
        amparoId: amparo.id,

        cumplimientoId: cumplimiento?.id || null,

        expedienteLaboral: amparo.expedienteLaboral,

        localizado: true,

        ubicacion,

        acto: cumplimiento
          ? cumplimiento.actoPorCumplir
          : amparo.actoReclamado,

        fecha,

        observaciones:
          "[DEMO] Expediente localizado físicamente.",
      }
    );

    agregar(
      "etapas",

      `${contexto}-etapa`,

      fecha,

      {
        amparoId: amparo.id,

        cumplimientoId: cumplimiento?.id || null,

        localizacionId: localizacion.id,

        etapa: etapa.clave,

        fecha,

        fechaAudiencia:
          ["fecha-audiencia", "fecha-lejana"]
            .includes(etapa.clave)
            ? fechaLocal(
                sumarHoras(fecha, 240)
              )
            : null,

        observaciones: "[DEMO] Etapa registrada.",
      }
    );

    movimiento(
      amparo.id,
      `localizacion-${contexto}`,
      fecha,
      "Expediente localizado",
      `Ubicación: ${ubicacion}. Etapa: ${etapa.etiqueta}.`,
      {
        localizacionId: localizacion.id,
        cumplimientoId: cumplimiento?.id || null,
      }
    );
  }

  // ========================================================
  // DOCUMENTOS PDF
  // ========================================================

  function documento(
    amparo,
    informe,
    fecha
  ) {

    const archivo = crearPdfDemo(
      `Informe ${informe.tipo} ${amparo.numeroAmparo}`
    );

    return agregar(
      "documentos",

      `${informe.id}-documento`,

      fecha,

      {
        amparoId: amparo.id,

        informeId: informe.id,

        cumplimientoId: null,

        etapa: "informes",

        tipo: "informe",

        tipoInforme: informe.tipo,

        nombre:
          `DEMO_informe_${informe.tipo}_` +
          `${amparo.numeroAmparo.replace(/\//g, "-")}.pdf`,

        extension: "pdf",

        mimeType: "application/pdf",

        tamano: archivo.tamano,

        dataUrl: archivo.dataUrl,

        reemplazaDocumentoId: null,
      }
    );
  }

  // ========================================================
  // INFORMES
  // ========================================================

  function informe(
    amparo,
    tipo,
    estado,
    plazoRelacionado,
    fecha
  ) {

    const id = `${amparo.id}-informe-${tipo}`;

    const registro = agregar(
      "informes",

      id,

      fecha,

      {
        amparoId: amparo.id,

        plazoId: plazoRelacionado.id,

        tipo,

        sentido: tipo === "previo"
          ? "cierto"
          : "no-cierto",

        oficio: `DEMO-INF-${amparo.numeroAmparo}-${tipo}`,

        fundamentos:
          "Informe ficticio elaborado exclusivamente " +
          "para demostrar el funcionamiento del sistema. " +
          "Se revisaron las actuaciones relacionadas " +
          "con el expediente laboral.",

        anexos: "Copia de las actuaciones de prueba.",

        observaciones: "[DEMO] Sin validez oficial.",

        estado,

        documentoId: null,

        enviadoFirmaEn: null,

        enviadoFirmaPor: null,

        documentoEnviadoId: null,

        fechaFirma: null,

        firmadoPor: null,

        fechaPresentacion: null,

        acuseDocumentoId: null,
      }
    );

    const archivo = documento(
      amparo,
      registro,
      fecha
    );

    registro.documentoId = archivo.id;

    movimiento(
      amparo.id,
      `informe-${tipo}`,
      fecha,
      "Informe elaborado",
      `[DEMO] Informe ${tipo}.`,
      { informeId: registro.id }
    );

    if (estado !== "borrador") {

      registro.enviadoFirmaEn =
        sumarHoras(fecha, 1);

      registro.enviadoFirmaPor = USUARIO;

      registro.documentoEnviadoId = archivo.id;

      movimiento(
        amparo.id,
        `envio-${tipo}`,
        registro.enviadoFirmaEn,
        "Informe enviado a firma",
        "[DEMO] Envío simulado.",
        { informeId: registro.id }
      );
    }

    if (estado === "presentado") {

      registro.fechaFirma =
        sumarHoras(fecha, 2);

      registro.firmadoPor =
        "Firma simulada de demostración";

      registro.fechaPresentacion =
        sumarHoras(fecha, 4);

      movimiento(
        amparo.id,
        `firma-${tipo}`,
        registro.fechaFirma,
        "Informe firmado",
        "[DEMO] Firma simulada, sin validez oficial.",
        { informeId: registro.id }
      );

      movimiento(
        amparo.id,
        `presentacion-${tipo}`,
        registro.fechaPresentacion,
        "Informe presentado",
        "[DEMO] Presentación simulada ante el juzgado.",
        { informeId: registro.id }
      );

      cerrarPlazo(
        plazoRelacionado,
        registro.fechaPresentacion
      );
    }

    return registro;
  }

  // ========================================================
  // RESOLUCIONES
  // ========================================================

  function resolucion(
    amparo,
    resultado,
    fecha
  ) {

    agregar(
      "resoluciones",

      `${amparo.id}-resolucion`,

      fecha,

      {
        amparoId: amparo.id,

        resultado,

        fecha,

        oficio: `DEMO-RES-${amparo.numeroAmparo}`,

        observaciones:
          "[DEMO] Resolución ficticia del juzgado.",

        documentoId: null,
      }
    );

    movimiento(
      amparo.id,
      "resolucion",
      fecha,
      "Resolución registrada",
      `[DEMO] Resultado: ${resultado}.`,
      { resultado }
    );
  }

  // ========================================================
  // GENERAR ORIGEN DE CUMPLIMIENTO
  // ========================================================

  function origenCumplimiento(
    amparo,
    sufijo,
    fecha
  ) {

    return crearOrigen({

      id: `${PREFIJO}-${amparo.id}-req-${sufijo}`,

      numeroAmparo: amparo.numeroAmparo,

      expedienteLaboral: amparo.expedienteLaboral,

      juzgado: amparo.juzgado,

      quejoso: amparo.quejoso,

      acto: amparo.actoReclamado,

      oficio:
        `DEMO-REQ-${amparo.numeroAmparo}-${sufijo}`,

      fecha,

      requerimiento: true,
    });
  }

  // ========================================================
  // CUMPLIMIENTOS RECIBIDOS
  // ========================================================

  function cumplimiento(
    amparo,
    caso,
    fecha
  ) {

    const origen = origenCumplimiento(
      amparo,
      "01",
      fecha
    );

    const id = `${amparo.id}-cumplimiento-01`;

    const enVias = caso.fase === "en-vias";

    const preparando = caso.numero === 18;

    const registro = agregar(
      "cumplimientos",

      id,

      fecha,

      {
        amparoId: amparo.id,

        origenId: origen.id,

        oficioRequerimiento: origen.oficio,

        fechaRequerimiento: fecha,

        plazoClave: caso.plazo,

        actoPorCumplir:
          "Atender el acto señalado en la resolución: " +
          amparo.actoReclamado,

        responsable: USUARIO,

        estado: enVias
          ? "en-vias"
          : preparando
            ? "en-preparacion"
            : "pendiente",

        accionRealizada: enVias
          ? "Se realizaron actuaciones iniciales para atender la resolución."
          : preparando
            ? "Se inició la revisión y preparación del acuerdo correspondiente."
            : "",

        resultado: enVias ? "en-vias" : null,

        documentoId: null,

        fechaPresentacion: enVias
          ? sumarHoras(fecha, 24)
          : null,

        fechaResultado: enVias
          ? sumarHoras(fecha, 48)
          : null,

        observaciones:
          "[DEMO] Requerimiento ficticio.",
      }
    );

    recepcion(
      amparo,
      origen,
      fecha,
      registro.id
    );

    const plazoRegistro = plazo(
      amparo,
      caso.plazo,
      fecha,
      registro.id
    );

    movimiento(
      amparo.id,
      `recepcion-${id}`,
      fecha,
      "Nuevo requerimiento recibido",
      `[DEMO] Plazo ${caso.plazo}.`,
      {
        cumplimientoId: registro.id,
        plazoId: plazoRegistro.id,
      }
    );

    if (caso.numero !== 17) {

      localizar(
        amparo,
        caso.numero,
        sumarHoras(fecha, 2),
        registro
      );

    }

    if (preparando || enVias) {

      movimiento(
        amparo.id,
        `preparacion-${id}`,
        sumarHoras(fecha, 3),
        "Cumplimiento en preparación",
        registro.accionRealizada,
        { cumplimientoId: registro.id }
      );

    }

    if (enVias) {

      cerrarPlazo(
        plazoRegistro,
        registro.fechaPresentacion
      );

      movimiento(
        amparo.id,
        `resultado-${id}`,
        registro.fechaResultado,
        "En vías de cumplimiento",
        "[DEMO] El juzgado requiere continuar las actuaciones.",
        { cumplimientoId: registro.id }
      );

    }

    return registro;
  }

  // ========================================================
  // GENERAR LOS 20 CASOS
  // ========================================================

  for (const caso of CASOS) {

    const numero = caso.numero;

    const referencia =
      String(numero).padStart(2, "0");

    const id = `${PREFIJO}-${referencia}`;

    const origenId = `${id}-origen`;

    // No recrear ni sobrescribir casos existentes.

    if (
      datos.amparos.some(item =>
        mismoId(item.id, origenId)
      ) ||
      datos[KEYS.amparos].some(item =>
        mismoId(item.id, id)
      )
    ) {

      omitidos++;

      continue;
    }

    const fecha = new Date(
      ahora - caso.horas * HORA
    ).toISOString();

    const numeroAmparo =
      `${95000 + numero}/${anio}`;

    const expedienteLaboral =
      `${9500 + numero}/${anio}`;

    const quejoso =
      `PERSONA FICTICIA ${referencia}`;

    const acto =
      ACTOS[(numero - 1) % ACTOS.length];

    // Evitar colisiones con amparos ya registrados.

    const normalizar = valor =>
      String(valor || "").trim().toUpperCase();

    if (datos[KEYS.amparos].some(item =>
      normalizar(item.numeroAmparo) ===
        normalizar(numeroAmparo) &&
      normalizar(item.juzgado) ===
        normalizar(JUZGADO)
    )) {
      throw new Error(
        `Ya existe el amparo ${numeroAmparo}.`
      );
    }

    const origen = crearOrigen({

      id: origenId,

      numeroAmparo,

      expedienteLaboral,

      juzgado: JUZGADO,

      quejoso,

      acto,

      oficio: `DEMO-JD-${95000 + numero}/${anio}`,

      fecha,
    });

    // Los primeros tres quedan en Oficialía.

    if (caso.fase === "recepcion") {

      pendientes++;

      creados++;

      continue;
    }

    // Crear el amparo principal.

    const amparo = agregar(
      "amparos",

      id,

      fecha,

      {
        origenId: origen.id,

        tipo: "indirecto",

        numeroAmparo,

        juzgado: JUZGADO,

        expedienteLaboral,

        quejoso,

        terceroInteresado:
          "ENTIDAD PÚBLICA FICTICIA",

        actoReclamado: acto,

        fechaNotificacion: fecha,

        responsable: USUARIO,

        observaciones:
          "[DEMO] Caso de prueba integral.",

        archivadoEn: null,

        archivadoPor: null,

        motivoArchivo: null,
      }
    );

    recepcion(
      amparo,
      origen,
      fecha
    );

    const previo = plazo(
      amparo,
      "48h",
      fecha
    );

    const justificado = plazo(
      amparo,
      "15d",
      fecha,
      null,
      numero === 5
    );

    movimiento(
      amparo.id,
      "recepcion",
      fecha,
      "Amparo recibido",
      "[DEMO] Recepción desde Oficialía de Partes."
    );

    movimiento(
      amparo.id,
      "plazos",
      fecha,
      "Plazos generados",
      "Informe previo: 48 horas. Informe justificado: 15 días.",
      {
        previoId: previo.id,
        justificadoId: justificado.id,
      }
    );

    creados++;

    if (caso.fase === "localizacion") {
      continue;
    }

    localizar(
      amparo,
      numero,
      sumarHoras(fecha, 2)
    );

    // INFORME PREVIO PENDIENTE

    if (caso.fase === "previo") {

      if (numero === 6) {

        informe(
          amparo,
          "previo",
          "borrador",
          previo,
          sumarHoras(fecha, 4)
        );

      }

      continue;
    }

    // INFORME PREVIO EN FIRMA

    if (caso.fase === "firma-previo") {

      informe(
        amparo,
        "previo",
        "en-firma",
        previo,
        sumarHoras(fecha, 4)
      );

      continue;
    }

    // INFORME PREVIO PRESENTADO

    informe(
      amparo,
      "previo",
      "presentado",
      previo,
      sumarHoras(fecha, 4)
    );

    // INFORME JUSTIFICADO PENDIENTE

    if (caso.fase === "justificado") {

      if (numero === 8) {

        informe(
          amparo,
          "justificado",
          "borrador",
          justificado,
          sumarHoras(fecha, 48)
        );

      }

      continue;
    }

    // INFORME JUSTIFICADO EN FIRMA

    if (caso.fase === "firma-justificado") {

      informe(
        amparo,
        "justificado",
        "en-firma",
        justificado,
        sumarHoras(fecha, 48)
      );

      continue;
    }

    // AMBOS INFORMES PRESENTADOS

    informe(
      amparo,
      "justificado",
      "presentado",
      justificado,
      sumarHoras(fecha, 72)
    );

    if (caso.fase === "resolucion") {
      continue;
    }

    // RESOLUCIONES

    const resultado = [
      "sobresee",
      "no-ampara",
    ].includes(caso.fase)

      ? caso.fase

      : "ampara-protege";

    const fechaResolucion = sumarHoras(
      fecha,
      480
    );

    resolucion(
      amparo,
      resultado,
      fechaResolucion
    );

    if (
      resultado === "sobresee" ||
      resultado === "no-ampara"
    ) {
      continue;
    }

    // AMPARADO, ESPERANDO NUEVO REQUERIMIENTO

    if (caso.fase === "ampara-protege") {

      origenCumplimiento(
        amparo,
        "01",
        sumarHoras(new Date(ahora), -1)
      );

      pendientes++;

      continue;
    }

    // CUMPLIMIENTOS YA RECIBIDOS

    const fechaRequerimiento = new Date(
      ahora - caso.horasRequerimiento * HORA
    ).toISOString();

    cumplimiento(
      amparo,
      caso,
      fechaRequerimiento
    );

    // SEGUNDO REQUERIMIENTO PARA EL CASO EN VÍAS

    if (caso.fase === "en-vias") {

      origenCumplimiento(
        amparo,
        "02",
        sumarHoras(new Date(ahora), -2)
      );

      pendientes++;

    }
  }

  // ========================================================
  // REQUERIMIENTO PARA TU AMPARO DE PRUEBA EXISTENTE
  // ========================================================

  const amparoExistente = datos[KEYS.amparos].find(
    item =>
      String(item.numeroAmparo) === "13421" &&
      item.expedienteLaboral === "135/2026" &&
      item.juzgado === JUZGADO
  );

  if (amparoExistente) {

    const detalle = obtenerDetalleAmparo(
      amparoExistente.id
    );

    if (validarNuevoCumplimiento(detalle).ok) {

      const totalAnterior = datos.amparos.length;

      origenCumplimiento(
        amparoExistente,
        "prueba-recepcion",
        sumarHoras(new Date(ahora), -1)
      );

      if (datos.amparos.length > totalAnterior) {

        pendientes++;

      }
    }
  }

  // ========================================================
  // GUARDAR LOS DATOS
  // ========================================================

  const guardadas = [];

  try {

    for (const clave of modificadas) {

      saveData(
        clave,
        datos[clave]
      );

      guardadas.push(clave);
    }

  } catch (error) {

    // Restaurar únicamente las colecciones modificadas.

    [...guardadas].reverse().forEach(clave => {

      try {

        if (respaldo[clave] === null) {

          localStorage.removeItem(clave);

        } else {

          localStorage.setItem(
            clave,
            respaldo[clave]
          );

        }

      } catch (err) {

        console.error(
          "Error restaurando datos:",
          err
        );

      }

    });

    if (error.name === "QuotaExceededError") {

      throw new Error(
        "No hay espacio suficiente en localStorage. " +
        "Elimina documentos de prueba innecesarios."
      );
    }

    throw error;
  }

  return {
    casosCreados: creados,
    casosOmitidos: omitidos,
    nuevosPendientesRecepcion: pendientes,
  };
}