// ============================================================
// UTILIDADES COMPARTIDAS DE MESAS
// assets/js/modules/mesas/mesaUtils.js
//
// Se usa a partir de Fase 4 para que Demanda, Promociones y
// Calificación trabajen con la misma asignación de mesa.
// ============================================================

import { getData } from "../../storage.js";
import { getSession } from "../../auth.js";
import { anexadoA, expedientePorNumero } from "../anexos.js";
import {
  asignadoPorExcusa,
  bloqueadoPorExcusa,
  mesaPorExcusa,
} from "./excusas.js";


// ============================================================
// NÚMERO DE EXPEDIENTE
// ============================================================

export function getNumeroExpediente(expediente) {
  return String(
    expediente?.numero ||
    expediente?.expediente ||
    "",
  );
}


// ============================================================
// INTERPRETAR NÚMERO
// ============================================================

export function parseNumeroExpediente(numero) {
  const texto = String(numero || "");

  // Ejemplo:
  // 124/2026
  let match = texto.match(
    /(\d+)\s*\/\s*(\d{4})/,
  );

  if (match) {
    return {
      consecutivo: Number(match[1]),
      anio: Number(match[2]),
    };
  }


  // Ejemplo:
  // EXP-2026-124
  match = texto.match(
    /(\d{4})\D+(\d+)/,
  );

  if (match) {
    return {
      consecutivo: Number(match[2]),
      anio: Number(match[1]),
    };
  }


  return {
    consecutivo: null,
    anio: null,
  };
}


// ============================================================
// ASIGNACIÓN DE MESA
//
// Mesa 1 = impares
// Mesa 2 = pares
// Mesa 3 = OJC y expedientes de 2021 o anteriores
// ============================================================

export function mesaDeExpediente(expediente) {
  const numero =
    getNumeroExpediente(expediente);


  // Excusa del secretario redirigida por la Magistrada a un usuario
  // de otra mesa: el expediente pasa a esa mesa.
  const mesaExcusa =
    numero ? mesaPorExcusa(numero) : null;

  if (mesaExcusa) {
    return mesaExcusa;
  }


  // Expediente anexado: va a la mesa del expediente al que se anexó. ⚠️
  const principal =
    numero && !expediente?._anexoVisto ? anexadoA(expediente?.anexadoA ? expediente : numero) : "";

  if (principal && principal !== numero) {
    return mesaDeExpediente({
      ...(expedientePorNumero(principal) || { numero: principal }),
      _anexoVisto: true,
    });
  }

  const {
    consecutivo,
    anio,
  } =
    parseNumeroExpediente(numero);


  const anioFecha =
    Number(
      String(
        expediente?.fechaRecepcion ||
        expediente?.fecha ||
        expediente?.creadoEn ||
        "",
      ).slice(0, 4),
    );


  const anioEfectivo =
    anio ||
    anioFecha ||
    null;


  const texto = [
    numero,
    expediente?.tipo,
    // Órgano capturado por Oficialía (TAE / OJC / OCL) ⚠️
    expediente?.organo,
    expediente?.clasificacion,
    expediente?.asunto,
  ]
    .filter(Boolean)
    .join(" ");


  if (
    /\bOJC\b/i.test(texto) ||
    (
      anioEfectivo &&
      anioEfectivo <= 2021
    )
  ) {
    return 3;
  }


  if (consecutivo === null) {
    return 1;
  }


  return (
    consecutivo % 2 === 0
      ? 2
      : 1
  );
}


// ============================================================
// MESA DEL USUARIO
// null = usuario con acceso a todas las mesas
// ============================================================

export function mesaUsuarioActual() {
  return getSession()?.mesa || null;
}


// ============================================================
// ¿EL EXPEDIENTE YA FUE RECIBIDO POR MESAS?
// Oficialía crea los expedientes nuevos con recibidoMesa:false
// ("Pendiente de recibir"); Mesa los recibe desde su tarjeta
// "Expedientes por recibir". Los registros anteriores a este cambio
// no traen el campo y se consideran recibidos.
// ============================================================

export function expedienteRecibidoEnMesa(expediente) {
  return expediente?.recibidoMesa !== false;
}


// ============================================================
// EXPEDIENTES VISIBLES PARA EL USUARIO ACTUAL
// (solo los que Mesas ya recibió)
// ============================================================

export function getExpedientesMesaActual() {
  const datos =
    getData(
      "expedientes",
      [],
    );

  // Los expedientes de los que el usuario se excusó no se muestran
  // (candado).
  const expedientes =
    (Array.isArray(datos)
      ? datos
      : []
    )
      .filter(expedienteRecibidoEnMesa)
      .filter(
        (expediente) =>
          !bloqueadoPorExcusa(
            getNumeroExpediente(expediente),
          ),
      );

  const mesa =
    mesaUsuarioActual();


  if (!mesa) {
    return expedientes;
  }


  // También los que la Magistrada le redirigió por una excusa.
  return expedientes.filter(
    (expediente) =>
      mesaDeExpediente(expediente) ===
        Number(mesa) ||
      asignadoPorExcusa(
        getNumeroExpediente(expediente),
      ),
  );
}


// ============================================================
// BUSCAR EXPEDIENTE EXACTO
// ============================================================

export function buscarExpedienteExacto(numero) {
  const buscado =
    String(numero || "")
      .trim()
      .toLowerCase();

  if (!buscado) {
    return null;
  }


  return (
    getExpedientesMesaActual()
      .find(
        (expediente) =>
          getNumeroExpediente(expediente)
            .trim()
            .toLowerCase() ===
          buscado,
      ) ||
    null
  );
}