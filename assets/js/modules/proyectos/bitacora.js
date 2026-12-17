
// ============================================================
// BITÁCORA - PROYECTOS DE LAUDO
// ============================================================

import { escapeHTML } from "../../utils.js";

const e = valor => escapeHTML(String(valor ?? ""));

// ============================================================
// UTILIDADES
// ============================================================

function normalizar(valor) {

  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

}

function fechaHora(valor) {

  if (!valor) return "Sin registrar";

  const fecha = new Date(valor);

  if (Number.isNaN(fecha.getTime())) {
    return "Sin registrar";
  }

  return fecha.toLocaleString("es-MX", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

}

function tiempo(valor) {

  const t = Date.parse(valor || "");

  return Number.isFinite(t)
    ? t
    : -Infinity;

}

// ============================================================
// OBTENER MOVIMIENTOS DEL PROYECTO
// ============================================================

export function listarMovimientosProyecto(proyecto) {

  const movimientos = Array.isArray(proyecto?.bitacora)
    ? proyecto.bitacora
    : [];

  return movimientos
    .filter(m => m && typeof m === "object")
    .reverse()
    .sort((a, b) => tiempo(b.fecha) - tiempo(a.fecha));

}

// ============================================================
// RENDERIZAR FILAS
// ============================================================

function renderFilas(movimientos) {

  if (!movimientos.length) {

    return `
      <tr>
        <td colspan="4">

          <div class="proyecto-table-empty">

            <i class="fa-solid fa-clock-rotate-left"></i>

            <strong>
              No se encontraron movimientos
            </strong>

            <p>
              Los movimientos registrados aparecerán aquí.
            </p>

          </div>

        </td>
      </tr>
    `;

  }

  return movimientos.map(m => `

    <tr>

      <td>

        ${e(fechaHora(m.fecha))}

      </td>

      <td>

        ${e(m.usuario || "Sin registrar")}

      </td>

      <td>

        <strong>

          ${e(m.accion || "Sin registrar")}

        </strong>

      </td>

      <td>

        ${e(m.detalle || "Sin descripción")}

      </td>

    </tr>

  `).join("");

}

// ============================================================
// RENDERIZAR BITÁCORA
// ============================================================

export function renderBitacoraProyecto(proyecto) {

  const movimientos =
    listarMovimientosProyecto(proyecto);

  return `

    <!-- ENCABEZADO -->

    <section class="proyecto-detail-section">

      <h2>Bitácora de movimientos</h2>

      <p class="proyecto-revision-muted">

        Historial de las acciones registradas en el
        expediente ${e(proyecto.expediente)}.

        Los movimientos se muestran del más reciente
        al más antiguo.

      </p>

    </section>

    <!-- TABLA DE MOVIMIENTOS -->

    <section class="proyecto-table-card">

      <!-- BUSCADOR -->

      <div class="proyecto-toolbar">

        <div class="proyecto-search">

          <i class="fa-solid fa-magnifying-glass"></i>

          <input
            type="search"
            id="proyectoBitacoraBuscar"
            placeholder="Buscar movimiento, usuario o descripción..."
            aria-label="Buscar movimientos de la bitácora"
          >

        </div>

      </div>

      <!-- TABLA -->

      <div class="proyecto-table-scroll">

        <table class="proyecto-table">

          <thead>

            <tr>

              <th>Fecha y hora</th>

              <th>Usuario</th>

              <th>Movimiento</th>

              <th>Descripción</th>

            </tr>

          </thead>

          <tbody id="proyectoBitacoraTabla">

            ${renderFilas(movimientos)}

          </tbody>

        </table>

      </div>

      <!-- PIE DE TABLA -->

      <footer class="proyecto-table-footer">

        <span
          id="proyectoBitacoraConteo"
          aria-live="polite"
        >

          Mostrando ${movimientos.length}
          de ${movimientos.length} movimientos

        </span>

      </footer>

    </section>

  `;

}

// ============================================================
// CONFIGURAR EVENTOS DE BITÁCORA
// ============================================================

export function configurarBitacoraProyecto(
  host,
  proyecto
) {

  const buscar = host.querySelector(
    "#proyectoBitacoraBuscar"
  );

  const tabla = host.querySelector(
    "#proyectoBitacoraTabla"
  );

  const conteo = host.querySelector(
    "#proyectoBitacoraConteo"
  );

  if (!buscar || !tabla || !conteo) return;

  const movimientos =
    listarMovimientosProyecto(proyecto);

  // ACTUALIZAR TABLA

  function actualizar() {

    const consulta = normalizar(buscar.value);

    const visibles = movimientos.filter(m =>

      normalizar([

        m.usuario,

        m.accion,

        m.detalle,

        fechaHora(m.fecha),

      ].join(" ")).includes(consulta)

    );

    tabla.innerHTML = renderFilas(visibles);

    conteo.textContent =
      `Mostrando ${visibles.length} de ${movimientos.length} movimientos`;

  }

  buscar.oninput = actualizar;

  actualizar();

}
