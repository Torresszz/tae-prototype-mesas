
// ============================================================
// MÓDULO DE PROYECTOS DE LAUDO
// assets/js/modules/proyectos/index.js
// ============================================================

import { renderProyectosInicio } from "./inicio.js";

// ============================================================
// INICIALIZAR MÓDULO
// ============================================================

export function initProyectos() {

  const inicio = document.getElementById(
    "proyectosInicio"
  );

  const presidencia = document.getElementById(
    "proyectosPresidencia"
  );

  const aclaraciones = document.getElementById(
    "proyectosAclaraciones"
  );

  // ========================================================
  // INICIO
  // ========================================================

  if (inicio) {

    renderProyectosInicio();

  }

  // ========================================================
  // PRESIDENCIA
  // ========================================================

  if (presidencia) {

    presidencia.innerHTML = `

      <div class="proyecto-empty">

        <i class="fa-solid fa-scale-balanced"></i>

        <strong>Presidencia</strong>

        <p>
          Los proyectos enviados a revisión aparecerán aquí.
        </p>

      </div>

    `;

  }

  // ========================================================
  // ACLARACIONES
  // ========================================================

  if (aclaraciones) {

    aclaraciones.innerHTML = `

      <div class="proyecto-empty">

        <i class="fa-solid fa-file-lines"></i>

        <strong>Aclaraciones</strong>

        <p>
          Las aclaraciones de laudo aparecerán aquí.
        </p>

      </div>

    `;

  }

}
