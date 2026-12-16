
// ============================================================
// MÓDULO DE PROYECTOS DE LAUDO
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

  // INICIO

  if (inicio) {

    inicio.innerHTML = `
      <div class="proyecto-empty">
        <i class="fa-solid fa-folder-open"></i>
        <strong>Proyectos de laudo</strong>
        <p>El listado de expedientes aparecerá aquí.</p>
      </div>
    `;

  }

  // PRESIDENCIA

  if (presidencia) {

    presidencia.innerHTML = `
      <div class="proyecto-empty">
        <i class="fa-solid fa-scale-balanced"></i>
        <strong>Presidencia</strong>
        <p>Los proyectos enviados a revisión aparecerán aquí.</p>
      </div>
    `;

  }

  // ACLARACIONES

  if (aclaraciones) {

    aclaraciones.innerHTML = `
      <div class="proyecto-empty">
        <i class="fa-solid fa-file-lines"></i>
        <strong>Aclaraciones</strong>
        <p>Las aclaraciones de laudo aparecerán aquí.</p>
      </div>
    `;

  }

}
