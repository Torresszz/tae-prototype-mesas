// ============================================================
// FORMULARIO DE DEMANDA
// ============================================================

import { showModal, closeForm } from "./formHelper.js";

import { createId, escapeHTML } from "../utils.js";

import { getData, saveData } from "../storage.js";

import { getSession } from "../auth.js";

import { expedientesDelActor } from "../modules/anexos.js";

import { registrarMovimientoExpediente } from "../modules/asistente/store.js";
// ============================================================
// CATÁLOGOS
// ============================================================

let catalogoEntes = [];
let catalogoAcciones = [];

let tercerosTemporales = [];

// ============================================================
// INICIALIZACIÓN
// ============================================================

export function initDemandaForm() {
  window.openDemandaForm = openDemandaForm;
}

// Al marcar "Otros" aparece el input de captura manual
function setupAccionOtro() {
  const lista = document.getElementById("accionesReclamadasList");
  const wrapper = document.getElementById("accionOtroWrapper");
  const input = document.getElementById("demAccionOtro");

  if (!lista || !wrapper || !input) {
    return;
  }

  lista.addEventListener("change", (event) => {
    const target = event.target;

    if (target.name !== "accionesReclamadas" || target.value !== "otros") {
      return;
    }

    wrapper.style.display = target.checked ? "block" : "none";
    input.required = target.checked;

    if (target.checked) {
      input.focus({ preventScroll: true });
      wrapper.scrollIntoView({ block: "nearest" });
    } else {
      input.value = "";
    }
  });
}

// ============================================================
// CARGAR CATÁLOGOS (Actualizado para leer localStorage)
// ============================================================

async function loadCatalogs() {
  try {
    // 1. Cargar Entes de localStorage primero
    let localEntes = getData("entes", null);

    if (!localEntes) {
      // Si no existen en localStorage, cargar fallback desde JSON
      const entesURL = new URL("../../data/entes.json", import.meta.url);
      const entesResponse = await fetch(entesURL);

      if (entesResponse.ok) {
        const data = await entesResponse.json();
        catalogoEntes = Array.isArray(data) ? data : data.entes || [];
        // Guardar en localStorage para futuras lecturas
        saveData("entes", catalogoEntes);
      }
    } else {
      catalogoEntes = localEntes;
    }

    // 2. Cargar Actos Demandados: primero catálogo administrable en localStorage.
    const actosLocales = getData("actosDemandados", null);
    if (Array.isArray(actosLocales) && actosLocales.length) {
      catalogoAcciones = agregarActosNuevos(actosLocales);
    } else {
      const accionesURL = new URL(
        "../../data/acciones-reclamadas.json",
        import.meta.url,
      );
      const accionesResponse = await fetch(accionesURL);
      if (accionesResponse.ok) {
        const data = await accionesResponse.json();
        catalogoAcciones = Array.isArray(data) ? data : data.acciones || [];
        saveData("actosDemandados", catalogoAcciones);
      }
    }
  } catch (error) {
    console.warn("No fue posible cargar los catálogos:", error);
  }
}

// ============================================================
// ABRIR FORMULARIO
// ============================================================

export async function openDemandaForm() {
  await loadCatalogs();

  tercerosTemporales = [];

  showModal(`

        <div class="demanda-form-shell">


            <!-- ============================================
                 ENCABEZADO
            ============================================= -->

            <header class="demanda-form-header">

                <div>

                    <span class="demanda-form-eyebrow">
                        DEMANDAS
                    </span>

                    <h2>
                        Registrar nueva demanda
                    </h2>

                    <p>
                        Captura la información necesaria para registrar
                        la demanda en el sistema.
                    </p>

                </div>

            </header>


            <!-- ============================================
                 FORMULARIO
            ============================================= -->

            <form id="demandaFormElement">

                <div class="demanda-form-content">


                    <!-- ====================================
                         1. IDENTIFICACIÓN
                    ===================================== -->

                    <section class="demanda-form-section">

                        <div class="demanda-section-header">

                            <span class="demanda-section-number">
                                1
                            </span>

                            <div>

                                <h3>
                                    Identificación
                                </h3>

                                <p>
                                    Datos principales de recepción.
                                </p>

                            </div>

                        </div>


                        <div class="demanda-fields-grid">


                            <div class="demanda-field">

                                <label for="demFecha">

                                    Fecha en la que llega

                                    <span>*</span>

                                </label>

                                <input
                                    id="demFecha"
                                    type="date"
                                    required
                                >

                            </div>

                            <div class="demanda-field">

                                <label for="demOrgano">

                                    Órgano

                                    <span>*</span>

                                </label>

                                <select
                                    id="demOrgano"
                                    required
                                >
                                    <option value="TAE" selected>TAE</option>
                                    <option value="OJC">OJC</option>
                                    <option value="OCL">OCL</option>
                                    <option value="Registral">Registral</option>
                                </select>

                                <small id="demOrganoAyuda" hidden>
                                    Registral: solicitud de un sindicato. Lleva su
                                    propio consecutivo (REG-001/${new Date().getFullYear()}),
                                    sin demandado, terceros ni acto demandado.
                                </small>

                            </div>

                            <div class="demanda-field full" id="demTipoRegistralBox" hidden>
                              <label for="demTipoRegistral">
                                Tipo de solicitud registral <span>*</span>
                              </label>

                              <select id="demTipoRegistral">
                                <option value="escrito" selected>Escrito de un sindicato ya registrado</option>
                                <option value="nuevo-sindicato">Solicitud de registro de un nuevo sindicato</option>
                              </select>
                            </div>



                            <div class="demanda-field full">

                                <label for="demObservacionesFecha">
                                    Observaciones de recepción
                                </label>

                                <textarea
                                    id="demObservacionesFecha"
                                    rows="2"
                                    placeholder="Ej. Documento recibido fuera del horario habitual..."
                                ></textarea>

                                <small>
                                    Utiliza este campo para registrar entregas
                                    fuera de horario u otra observación de recepción.
                                </small>

                            </div>


                        </div>

                    </section>



                    <!-- ====================================
                         2. ACTOR Y DEMANDADO
                    ===================================== -->

                    <section class="demanda-form-section">

                        <div class="demanda-section-header">

                            <span class="demanda-section-number">
                                2
                            </span>

                            <div>

                                <h3 id="demPartesTitulo">
                                    Actor y demandado
                                </h3>

                                <p>
                                    Identifica las partes involucradas.
                                </p>

                            </div>

                        </div>


                        <div class="demanda-parties-grid">


                            <!-- ACTOR -->

                            <article class="demanda-party-card">

                                <div class="demanda-party-heading">

                                    <div class="demanda-party-icon">

                                        <i class="fa-solid fa-user"></i>

                                    </div>

                                    <div>

                                        <h4>
                                            Actor
                                        </h4>

                                        <span>
                                            Parte que promueve la demanda
                                        </span>

                                    </div>

                                </div>


                                <div class="demanda-field">

                                    <label for="demActorTipo">

                                        Tipo de persona

                                        <span>*</span>

                                    </label>

                                    <select
                                        id="demActorTipo"
                                        required
                                    >

                                        <option value="">
                                            Selecciona una opción
                                        </option>

                                        <option value="fisica">
                                            Persona física
                                        </option>

                                        <option value="moral">
                                            Persona moral
                                        </option>

                                    </select>

                                </div>


                                <div
                                    id="actorFisicaContainer"
                                    class="demanda-field demanda-dynamic-field"
                                    hidden
                                >

                                    <label for="demActorNombre">

                                        Nombre completo

                                        <span>*</span>

                                    </label>


                                    <div
                                        class="demanda-nombres"
                                        id="demActorNombres"
                                        data-parte="actor"
                                    >
                                        <input
                                            id="demActorNombre"
                                            type="text"
                                            class="demanda-nombre-input"
                                            placeholder="Nombre completo del actor"
                                        >
                                    </div>

                                    <button
                                        type="button"
                                        class="demanda-nombre-add"
                                        data-agregar-nombre="demActorNombres"
                                        hidden
                                    >
                                        <i class="fa-solid fa-plus"></i>
                                        Agregar otro actor
                                    </button>

                                </div>


                               ${renderMoralFields("actorMoralContainer", "demActor")}

                            </article>



                            <!-- DEMANDADO -->

                            <article class="demanda-party-card" id="demDemandadoCard">

                                <div class="demanda-party-heading">

                                    <div class="demanda-party-icon">

                                        <i class="fa-solid fa-building"></i>

                                    </div>

                                    <div>

                                        <h4>
                                            Demandado
                                        </h4>

                                        <span>
                                            Parte contra la que se promueve
                                        </span>

                                    </div>

                                </div>


                                <div class="demanda-field">

                                    <label for="demDemandadoTipo">

                                        Tipo de persona

                                        <span>*</span>

                                    </label>

                                    <select
                                        id="demDemandadoTipo"
                                        required
                                    >

                                        <option value="">
                                            Selecciona una opción
                                        </option>

                                        <option value="fisica">
                                            Persona física
                                        </option>

                                        <option value="moral">
                                            Persona moral
                                        </option>

                                    </select>

                                </div>


                                <div
                                    id="demandadoFisicaContainer"
                                    class="demanda-field demanda-dynamic-field"
                                    hidden
                                >

                                    <label for="demDemandadoNombre">

                                        Nombre completo

                                        <span>*</span>

                                    </label>


                                    <div
                                        class="demanda-nombres"
                                        id="demDemandadoNombres"
                                        data-parte="demandado"
                                    >
                                        <input
                                            id="demDemandadoNombre"
                                            type="text"
                                            class="demanda-nombre-input"
                                            placeholder="Nombre completo del demandado"
                                        >
                                    </div>

                                    <button
                                        type="button"
                                        class="demanda-nombre-add"
                                        data-agregar-nombre="demDemandadoNombres"
                                        hidden
                                    >
                                        <i class="fa-solid fa-plus"></i>
                                        Agregar otro demandado
                                    </button>

                                </div>


                                ${renderMoralFields("demandadoMoralContainer", "demDemandado")}

                            </article>


                        </div>

                        <!-- ANEXAR EXPEDIENTE: aparece si el actor ya tiene expediente -->

                        <div id="demAnexoBox" class="demanda-anexo" hidden></div>

                    </section>



                    <!-- ====================================
                         3. TERCEROS
                    ===================================== -->

                    <section class="demanda-form-section" id="demSeccionTerceros">

                        <div class="demanda-section-header">

                            <span class="demanda-section-number">
                                3
                            </span>

                            <div>

                                <h3>
                                    Terceros
                                </h3>

                                <p>
                                    Agrega terceros desde el catálogo o
                                    mediante captura manual.
                                </p>

                            </div>

                        </div>


                        <div class="demanda-terceros-entry">


                            <div class="demanda-field">

                                <label for="demTerceroCatalogo">
                                    Catálogo
                                </label>

                                <select id="demTerceroCatalogo">

                                    ${renderEntesOptions("Seleccionar ente")}

                                </select>

                            </div>


                            <div class="demanda-field">

                                <label for="demTerceroManual">
                                    Captura manual
                                </label>

                                <input
                                    id="demTerceroManual"
                                    type="text"
                                    placeholder="Nombre opcional"
                                >

                            </div>


                            <button
                                id="addTerceroBtn"
                                type="button"
                                class="demanda-add-tercero"
                            >

                                <i class="fa-solid fa-plus"></i>

                                Agregar

                            </button>


                        </div>


                        <div
                            id="tercerosList"
                            class="demanda-terceros-list"
                        >

                            <div class="demanda-empty-inline">

                                <i class="fa-solid fa-users"></i>

                                <span>
                                    No se han agregado terceros.
                                </span>

                            </div>

                        </div>

                    </section>



                    <!-- ====================================
                         4. ACCIÓN RECLAMADA
                    ===================================== -->

                    <section class="demanda-form-section" id="demSeccionActos">

                        <div class="demanda-section-header">

                            <span class="demanda-section-number">
                                4
                            </span>

                            <div>

                                <h3>
                                    Acto demandado
                                </h3>

                                <p>
                                    Selecciona una o varias opciones del catálogo.
                                </p>

                            </div>

                        </div>


                        <div
                            id="accionesReclamadasList"
                            class="demanda-actions-grid"
                        >

                            ${renderAccionesCheckboxes()}

                        </div>

                        <div
                            id="accionOtroWrapper"
                            class="demanda-field"
                            style="display:none; padding:0 14px 14px;"
                        >
                            <label for="demAccionOtro">
                                Especifica la acción reclamada
                                <span>*</span>
                            </label>

                            <input
                                id="demAccionOtro"
                                type="text"
                                placeholder="Escribe la acción reclamada"
                                autocomplete="off"
                            >
                        </div>

                    </section>



                    <!-- ====================================
                         5. SEGUIMIENTO
                    ===================================== -->

                    <section class="demanda-form-section">

                        <div class="demanda-section-header">

                            <span class="demanda-section-number">
                                5
                            </span>

                            <div>

                                <h3>
                                    Seguimiento
                                </h3>

                                <p>
                                    Estado inicial del registro.
                                </p>

                            </div>

                        </div>


                        <div class="demanda-followup">

                            <div class="demanda-field">

                                <label for="demEstado">
                                    Estado
                                </label>

                                <select id="demEstado">

                                    <option value="Recibido">
                                        Recibido
                                    </option>

                                    <option value="En revisión">
                                        En revisión
                                    </option>

                                    <option value="En instrucción">
                                        En instrucción
                                    </option>

                                    <option value="Pendiente">
                                        Pendiente
                                    </option>

                                </select>

                            </div>

                        </div>

                    </section>


                </div>



                <!-- ========================================
                     FOOTER
                ========================================= -->

                <footer class="demanda-form-footer">

                    <button
                        id="cancelDemandaBtn"
                        type="button"
                        class="demanda-btn-secondary"
                    >
                        Cancelar
                    </button>


                    <button
                        type="submit"
                        class="demanda-btn-primary"
                    >

                        <i class="fa-solid fa-check"></i>

                        Registrar demanda

                    </button>

                </footer>


            </form>

        </div>

    `);

  setToday();

  setupPartySelectors();

  setupOrganoRegistral();

  setupAnexarExpediente();

  setupTerceros();

  setupAccionOtro();

  setupCancel();

  setupSubmit();
}

// ============================================================
// ENTES
// ============================================================

function renderEntesOptions(placeholder = "Seleccionar ente del catálogo") {
  const activos = catalogoEntes.filter((ente) => ente.activo !== false);

  if (!activos.length) {
    return `
            <option value="">
                Catálogo pendiente de cargar
            </option>
        `;
  }

  const grupos = {};

  activos.forEach((ente) => {
    const grupo = ente.grupo || "Otros";

    if (!grupos[grupo]) {
      grupos[grupo] = [];
    }

    grupos[grupo].push(ente);
  });

  let html = `

        <option value="">
            ${placeholder}
        </option>

    `;

  Object.entries(grupos).forEach(([grupo, entes]) => {
    html += `

                    <optgroup
                        label="${escapeHTML(grupo)}"
                    >

                `;

    entes.forEach((ente) => {
      html += `

                            <option
                                value="${escapeHTML(String(ente.id))}"
                            >
                                ${escapeHTML(ente.nombre)}
                            </option>

                        `;
    });

    html += `
                    </optgroup>
                `;
  });

  return html;
}

const CATEGORIA_OTRO = "Otro";

function getCategoriasEntes() {
  const categorias = catalogoEntes
    .filter((ente) => ente.activo !== false)
    .map((ente) => ente.grupo || "Sin categoría");

  return [...new Set(categorias)];
}

function renderCategoriaOptions() {
  return `
        <option value="">Seleccionar categoría</option>
        ${getCategoriasEntes()
          .map(
            (c) => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`,
          )
          .join("")}
        <option value="${CATEGORIA_OTRO}">Otro</option>
    `;
}

function renderEntesDeCategoria(categoria) {
  const entes = catalogoEntes.filter(
    (ente) =>
      ente.activo !== false && (ente.grupo || "Sin categoría") === categoria,
  );

  return `
        <option value="">Seleccionar ente</option>
        ${entes
          .map(
            (ente) =>
              `<option value="${escapeHTML(String(ente.id))}">${escapeHTML(ente.nombre)}</option>`,
          )
          .join("")}
    `;
}

// Bloque completo de persona moral: Categoría -> Ente (o input si es "Otro")
function renderMoralFields(containerId, base) {
  return `
        <div id="${containerId}" class="demanda-dynamic-field demanda-moral-group" hidden>

            <div class="demanda-field">
                <label for="${base}Categoria">Categoría <span>*</span></label>
                <select id="${base}Categoria">
                    ${renderCategoriaOptions()}
                </select>
            </div>

            <div id="${base}EnteWrap" class="demanda-field" hidden>
                <label for="${base}Ente">Ente <span>*</span></label>
                <select id="${base}Ente"></select>
            </div>

            <div id="${base}OtroWrap" class="demanda-field" hidden>
                <label for="${base}Otro">Nombre del ente <span>*</span></label>
                <input
                    id="${base}Otro"
                    type="text"
                    placeholder="Escribe el nombre del ente"
                    autocomplete="off"
                >
            </div>

            <!-- Otras personas morales (botón "+") -->
            <div class="demanda-morales-extra" id="${base}MoralesExtra"></div>

            <button
                type="button"
                class="demanda-nombre-add"
                data-agregar-moral="${base}"
            >
                <i class="fa-solid fa-plus"></i>
                Agregar otra persona moral
            </button>
        </div>
    `;
}

// Fila extra de persona moral: Categoría -> Ente (o nombre si es "Otro")
function renderMoralExtra() {
  return `
        <div class="demanda-field">
            <label>Categoría <span>*</span></label>
            <select class="moral-cat" required>
                ${renderCategoriaOptions()}
            </select>
        </div>
        <div class="demanda-field moral-ente-wrap" hidden>
            <label>Ente <span>*</span></label>
            <select class="moral-ente"></select>
        </div>
        <div class="demanda-field moral-otro-wrap" hidden>
            <label>Nombre del ente <span>*</span></label>
            <input
                class="moral-otro"
                type="text"
                placeholder="Escribe el nombre del ente"
                autocomplete="off"
            >
        </div>
        <button
            type="button"
            class="demanda-nombre-quitar demanda-moral-quitar"
            data-quitar-moral
            title="Quitar esta persona moral"
            aria-label="Quitar esta persona moral"
        >
            <i class="fa-solid fa-xmark"></i>
        </button>
    `;
}

// ============================================================
// ACCIONES RECLAMADAS
// ============================================================

function renderAccionesCheckboxes() {
  if (!catalogoAcciones.length) {
    return `

            <div class="demanda-catalog-placeholder">

                <div class="demanda-catalog-icon">

                    <i class="fa-solid fa-list-check"></i>

                </div>

                <div>

                    <strong>
                        Catálogo de actos demandados pendiente
                    </strong>

                    <p>
                        Las opciones se cargarán automáticamente
                        desde acciones-reclamadas.json.
                    </p>

                </div>

            </div>

        `;
  }

  return catalogoAcciones
    .filter((item) => item.activo !== false)
    .map(
      (item) => `

                <label class="demanda-action-option">

                    <input
                        type="checkbox"
                        name="accionesReclamadas"
                        value="${escapeHTML(String(item.id || item.nombre))}"
                    >

                    <span class="demanda-check">

                        <i class="fa-solid fa-check"></i>

                    </span>

                    <span>
                        ${escapeHTML(item.nombre)}
                    </span>

                </label>

            `,
    )
    .join("");
}

// ============================================================
// FECHA
// ============================================================

function setToday() {
  const input = document.getElementById("demFecha");

  if (!input) {
    return;
  }

  const now = new Date();

  const year = now.getFullYear();

  const month = String(now.getMonth() + 1).padStart(2, "0");

  const day = String(now.getDate()).padStart(2, "0");

  input.value = `${year}-${month}-${day}`;
}

// ============================================================
// PERSONA FÍSICA / MORAL
// ============================================================
function setupPartySelectors() {
  setupNombresMultiples("demActorNombres");
  setupNombresMultiples("demDemandadoNombres");

  setupPartySelector({
    tipo: "demActorTipo",
    fisica: "actorFisicaContainer",
    moral: "actorMoralContainer",
    nombre: "demActorNombre",
    base: "demActor",
  });

  setupPartySelector({
    tipo: "demDemandadoTipo",
    fisica: "demandadoFisicaContainer",
    moral: "demandadoMoralContainer",
    nombre: "demDemandadoNombre",
    base: "demDemandado",
  });
}

function setupPartySelector({ tipo, fisica, moral, nombre, base }) {
  const selector = document.getElementById(tipo);
  const fisicaEl = document.getElementById(fisica);
  const moralEl = document.getElementById(moral);
  const nombreEl = document.getElementById(nombre);

  const categoria = document.getElementById(`${base}Categoria`);
  const enteWrap = document.getElementById(`${base}EnteWrap`);
  const ente = document.getElementById(`${base}Ente`);
  const otroWrap = document.getElementById(`${base}OtroWrap`);
  const otro = document.getElementById(`${base}Otro`);

  if (!selector || !categoria || !ente || !otro) {
    return;
  }

  const extras = document.getElementById(`${base}MoralesExtra`);
  const agregarMoral = document.querySelector(`[data-agregar-moral="${base}"]`);

  // Muestra/oculta campos y ajusta cuáles son obligatorios
  const sync = () => {
    const esFisica = selector.value === "fisica";
    const esMoral = selector.value === "moral";

    // Las personas morales extra solo existen mientras sea "moral".
    if (!esMoral && extras) {
      extras.innerHTML = "";
    }
    const cat = categoria.value;
    const esOtro = cat === CATEGORIA_OTRO;

    fisicaEl.hidden = !esFisica;
    moralEl.hidden = !esMoral;

    if (nombreEl) {
      nombreEl.required = esFisica;
    }

    categoria.required = esMoral;

    enteWrap.hidden = !cat || esOtro;
    ente.required = esMoral && !!cat && !esOtro;

    otroWrap.hidden = !esOtro;
    otro.required = esMoral && esOtro;
  };

  selector.addEventListener("change", sync);

  categoria.addEventListener("change", () => {
    ente.innerHTML = renderEntesDeCategoria(categoria.value);
    ente.value = "";
    otro.value = "";

    sync();

    if (categoria.value === CATEGORIA_OTRO) {
      otro.focus();
    }
  });

  // Varias personas morales: cada fila con su Categoría -> Ente.
  agregarMoral?.addEventListener("click", () => {
    const fila = document.createElement("div");

    fila.className = "demanda-moral-extra";
    fila.innerHTML = renderMoralExtra();
    extras.appendChild(fila);
    fila.querySelector(".moral-cat").focus();
  });

  extras?.addEventListener("change", (event) => {
    const cat = event.target.closest(".moral-cat");

    if (!cat) {
      return;
    }

    const fila = cat.closest(".demanda-moral-extra");
    const enteSel = fila.querySelector(".moral-ente");
    const otroInput = fila.querySelector(".moral-otro");
    const esOtro = cat.value === CATEGORIA_OTRO;

    enteSel.innerHTML = renderEntesDeCategoria(cat.value);
    otroInput.value = "";
    fila.querySelector(".moral-ente-wrap").hidden = !cat.value || esOtro;
    fila.querySelector(".moral-otro-wrap").hidden = !esOtro;
    enteSel.required = Boolean(cat.value) && !esOtro;
    otroInput.required = esOtro;
  });

  extras?.addEventListener("click", (event) => {
    if (event.target.closest("[data-quitar-moral]")) {
      event.target.closest(".demanda-moral-extra")?.remove();
    }
  });
}

// ============================================================
// ANEXAR EXPEDIENTE
// Si el actor ya tiene un expediente guardado, aparece la casilla
// "Anexar expediente". Solo se anexa si se marca.
// ============================================================

function setupAnexarExpediente() {
  const form = document.getElementById("demandaFormElement");
  const caja = document.getElementById("demAnexoBox");

  if (!form || !caja) {
    return;
  }

  let firma = "";

  const actualizar = (event) => {
    // Los cambios dentro de la propia caja no la vuelven a dibujar.
    if (event && caja.contains(event.target)) {
      return;
    }

    const actor = esRegistral()
      ? { nombres: [] }
      : getPartyData("demActorTipo", "demActorNombre", "demActor");

    const coincidencias = expedientesDelActor(
      actor.nombres || actor.nombre || "",
    );
    const nuevaFirma = coincidencias
      .map((e) => e.numero || e.expediente)
      .join("|");

    if (nuevaFirma === firma) {
      return;
    }

    firma = nuevaFirma;

    if (!coincidencias.length) {
      caja.hidden = true;
      caja.innerHTML = "";

      return;
    }

    caja.hidden = false;
    caja.innerHTML = `
      <div class="demanda-anexo-texto">
        <i class="fa-solid fa-paperclip"></i>
        <div>
          <strong>El actor ya tiene ${coincidencias.length === 1 ? "un expediente" : `${coincidencias.length} expedientes`}</strong>
          <span>${coincidencias
            .map(
              (e) =>
                `${escapeHTML(e.numero || e.expediente)} · ${escapeHTML(e.actor || "")}`,
            )
            .join("<br>")}</span>
        </div>
      </div>

      <label class="demanda-anexo-check">
        <input type="checkbox" id="demAnexar">
        <span>Anexar expediente</span>
      </label>

      <select id="demAnexarA" ${coincidencias.length === 1 ? "hidden" : ""} aria-label="Expediente al que se anexa">
        ${coincidencias
          .map((e) => {
            const numero = escapeHTML(e.numero || e.expediente);

            return `<option value="${numero}">Anexar a ${numero}</option>`;
          })
          .join("")}
      </select>

      <small>
        El expediente nuevo se registra con su propio número y queda con
        candado: "Anexado a" el expediente elegido.
      </small>
    `;
  };

  form.addEventListener("input", actualizar);
  form.addEventListener("change", actualizar);
}

// Número del expediente al que se anexa (solo si la casilla está marcada).
function expedienteParaAnexar() {
  if (esRegistral() || !document.getElementById("demAnexar")?.checked) {
    return "";
  }

  return document.getElementById("demAnexarA")?.value || "";
}

// ============================================================
// ÓRGANO REGISTRAL
// Solicitud de un sindicato: el actor siempre es persona moral y
// no hay demandado, terceros ni acto demandado.
// ============================================================

function esRegistral() {
  return document.getElementById("demOrgano")?.value === "Registral";
}

function setupOrganoRegistral() {
  const organo = document.getElementById("demOrgano");

  if (!organo) {
    return;
  }

  organo.addEventListener("change", () => {
    const registral = esRegistral();
    const actorTipo = document.getElementById("demActorTipo");
    const demandadoTipo = document.getElementById("demDemandadoTipo");

    document.getElementById("demOrganoAyuda").hidden = !registral;
    document.getElementById("demTipoRegistralBox").hidden = !registral;
    document.getElementById("demDemandadoCard").hidden = registral;
    document.getElementById("demSeccionTerceros").hidden = registral;
    document.getElementById("demSeccionActos").hidden = registral;
    document.getElementById("demPartesTitulo").textContent = registral
      ? "Actor (sindicato)"
      : "Actor y demandado";

    // Seguimiento pasa a ser la sección 3 cuando se ocultan la 3 y la 4.
    const numeros = document.querySelectorAll(
      "#demandaFormElement .demanda-section-number",
    );
    const seguimiento = numeros[numeros.length - 1];

    if (seguimiento) {
      seguimiento.textContent = registral ? "3" : "5";
    }

    // Demandado: sin datos ni campos obligatorios en Registral.
    if (registral) {
      demandadoTipo.value = "";
      demandadoTipo.dispatchEvent(new Event("change"));
    }

    demandadoTipo.required = !registral;

    // Actor siempre persona moral.
    if (registral) {
      actorTipo.value = "moral";
      actorTipo.dispatchEvent(new Event("change"));
    }

    actorTipo.querySelector('option[value="fisica"]').disabled = registral;
    actorTipo.querySelector('option[value=""]').disabled = registral;

    if (registral) {
      tercerosTemporales = [];
      renderTerceros();

      const otro = document.getElementById("demAccionOtro");

      document
        .querySelectorAll('input[name="accionesReclamadas"]:checked')
        .forEach((input) => {
          input.checked = false;
        });

      if (otro) {
        otro.required = false;
        otro.value = "";
        document.getElementById("accionOtroWrapper").style.display = "none";
      }
    }
  });
}

// ============================================================
// TERCEROS
// ============================================================

function setupTerceros() {
  const button = document.getElementById("addTerceroBtn");

  if (!button) {
    return;
  }

  button.addEventListener("click", addTercero);
}

function addTercero() {
  const catalogSelect = document.getElementById("demTerceroCatalogo");

  const manualInput = document.getElementById("demTerceroManual");

  const catalogId = catalogSelect?.value || "";

  const manual = manualInput?.value.trim() || "";

  if (!catalogId && !manual) {
    return;
  }

  if (catalogId) {
    const ente = catalogoEntes.find(
      (item) => String(item.id || item.nombre) === String(catalogId),
    );

    if (ente) {
      tercerosTemporales.push({
        id: createId(),

        tipo: "catalogo",

        enteId: catalogId,

        nombre: ente.nombre,
      });
    }
  }

  if (manual) {
    tercerosTemporales.push({
      id: createId(),

      tipo: "manual",

      nombre: manual,
    });
  }

  if (catalogSelect) {
    catalogSelect.value = "";
  }

  if (manualInput) {
    manualInput.value = "";
  }

  renderTerceros();
}

function renderTerceros() {
  const container = document.getElementById("tercerosList");

  if (!container) {
    return;
  }

  if (!tercerosTemporales.length) {
    container.innerHTML = `

            <div class="demanda-empty-inline">

                <i class="fa-solid fa-users"></i>

                <span>
                    No se han agregado terceros.
                </span>

            </div>

        `;

    return;
  }

  container.innerHTML = tercerosTemporales
    .map(
      (tercero) => `

                <div class="demanda-tercero-chip">

                    <div>

                        <span>

                            ${
                              tercero.tipo === "catalogo"
                                ? "Catálogo"
                                : "Manual"
                            }

                        </span>

                        <strong>

                            ${escapeHTML(tercero.nombre)}

                        </strong>

                    </div>


                    <button
                        type="button"
                        data-tercero-id="${tercero.id}"
                    >

                        <i class="fa-solid fa-xmark"></i>

                    </button>

                </div>

            `,
    )
    .join("");

  container.querySelectorAll("[data-tercero-id]").forEach((button) => {
    button.addEventListener("click", () => {
      tercerosTemporales = tercerosTemporales.filter(
        (item) => item.id !== button.dataset.terceroId,
      );

      renderTerceros();
    });
  });
}

// ============================================================
// CANCELAR
// ============================================================

function setupCancel() {
  document
    .getElementById("cancelDemandaBtn")
    ?.addEventListener("click", closeForm);
}

// ============================================================
// SUBMIT
// ============================================================

function setupSubmit() {
  document
    .getElementById("demandaFormElement")
    ?.addEventListener("submit", saveDemanda);
}

// ============================================================
// GUARDAR
// ============================================================

function saveDemanda(event) {
  event.preventDefault();

  // Registral: solicitud de sindicato (sin demandado, terceros ni actos).
  const registral = esRegistral();

  const actor = getPartyData("demActorTipo", "demActorNombre", "demActor");

  const demandado = registral
    ? { tipo: "", nombre: "", nombres: [], enteId: null, categoria: "" }
    : getPartyData("demDemandadoTipo", "demDemandadoNombre", "demDemandado");

  if (registral && !actor.nombre) {
    alert("Captura el sindicato (persona moral) que hace la solicitud.");

    return;
  }

  if (!registral && (!actor.nombre || !demandado.nombre)) {
    alert("Completa los datos del actor y del demandado.");

    return;
  }

  const manualOtro =
    document.getElementById("demAccionOtro")?.value.trim() || "";

  const acciones = Array.from(
    document.querySelectorAll('input[name="accionesReclamadas"]:checked'),
  ).map((input) => {
    const item = catalogoAcciones.find(
      (action) => String(action.id || action.nombre) === input.value,
    );

    const esOtros = input.value === "otros";

    return {
      id: input.value,
      nombre: esOtros ? manualOtro || "Otros" : item?.nombre || input.value,
      manual: esOtros,
    };
  });

  if (!registral && catalogoAcciones.length && acciones.length === 0) {
    alert("Selecciona al menos una acción demandada.");

    return;
  }

  const demandas = getData("demandas", []);

  // La Demanda origina el Expediente: el folio se genera aquí y
  // se reutiliza tanto en la demanda como en el expediente creado.
  const expedientes = getData("expedientes", []);
  const anioActual = new Date().getFullYear();
  const patronExpediente = new RegExp(`^EXP-${anioActual}-(\\d+)$`, "i");

  const ultimoConsecutivo = expedientes.reduce((maximo, item) => {
    const numero = String(item.numero || item.expediente || "").trim();
    const coincidencia = numero.match(patronExpediente);

    if (!coincidencia) {
      return maximo;
    }

    return Math.max(maximo, Number(coincidencia[1]) || 0);
  }, 0);

  // Registral lleva su propio consecutivo: REG-001/AAAA.
  const numeroExpediente = registral
    ? siguienteNumeroRegistral(demandas, anioActual)
    : `EXP-${anioActual}-${String(ultimoConsecutivo + 1).padStart(3, "0")}`;

  const nuevaDemanda = {
    id: createId(),

    expediente: numeroExpediente,

    fecha: document.getElementById("demFecha").value,

    // Órgano que conoce del asunto: TAE, OJC u OCL.
    organo: document.getElementById("demOrgano")?.value || "TAE",

    observacionesFecha: document
      .getElementById("demObservacionesFecha")
      .value.trim(),

    actorTipo: actor.tipo,

    actorNombre: actor.nombre,

    actorEnteId: actor.enteId,

    actorCategoria: actor.categoria,

    actor: actor.nombre,

    // Persona física: cada nombre por separado (actor = nombres unidos).
    actores: actor.nombres,

    demandadoTipo: demandado.tipo,

    demandadoNombre: demandado.nombre,

    demandadoEnteId: demandado.enteId,

    demandadoCategoria: demandado.categoria,

    demandado: demandado.nombre,

    demandados: demandado.nombres,

    terceros: [...tercerosTemporales],

    accionesReclamadas: acciones,

    accion: acciones.map((item) => item.nombre).join(", "),

    actos: acciones.map((item) => item.nombre).join(", "),

    estado: document.getElementById("demEstado").value,
    creadoEn: new Date().toISOString(),
  };

  // Anexar expediente (solo si la casilla se marcó).
  const anexarA = expedienteParaAnexar();

  if (anexarA) {
    nuevaDemanda.anexadoA = anexarA;
  }

  if (registral) {
    // Va a Presidencia (Registrales), no a Mesas.
    nuevaDemanda.tipo = "registral";
    nuevaDemanda.terceros = [];
    nuevaDemanda.accionesReclamadas = [];
    nuevaDemanda.accion = "";
    nuevaDemanda.actos = "";
    nuevaDemanda.actorTipo = "moral";
    nuevaDemanda.destino = "Presidencia";
    nuevaDemanda.registral = {
      estado: "por-recibir",
      historial: [],
    };
    nuevaDemanda.tipoRegistral =
      document.getElementById("demTipoRegistral")?.value || "escrito";
  }

  demandas.unshift(nuevaDemanda);

  saveData("demandas", demandas);

  if (registral) {
    registrarMovimientoExpediente(
      actor.nombre,
      nuevaDemanda.tipoRegistral === "nuevo-sindicato"
        ? "Solicitud de nuevo sindicato recibida en Oficialía"
        : "Escrito registral recibido en Oficialía",
      numeroExpediente,
      { folio: numeroExpediente },
    );

    closeForm();

    window.renderDemandas?.();
    window.initDashboardPage?.();

    return;
  }

  // La demanda es el origen del expediente. Conservamos la clave
  // `expedientes` para que Amparos y los demás módulos sigan
  // trabajando con la misma fuente de referencia.
  expedientes.unshift({
    id: createId(),
    numero: nuevaDemanda.expediente,
    expediente: nuevaDemanda.expediente,
    fecha: nuevaDemanda.fecha,
    fechaRecepcion: nuevaDemanda.fecha,
    actor: nuevaDemanda.actor,
    demandado: nuevaDemanda.demandado,
    organo: nuevaDemanda.organo,
    actoDemandado: nuevaDemanda.actos || nuevaDemanda.accion || "",
    estado: nuevaDemanda.estado,
    clasificacion: "",
    // Pendiente de recibir en Mesas (se marca al recibirlo en Mesa).
    ubicacion: "Oficialía de Partes · pendiente de recibir en Mesas",
    recibidoMesa: false,
    demandaId: nuevaDemanda.id,
    origen: "demanda",
    creadoEn: nuevaDemanda.creadoEn,
    // Anexado a un expediente anterior del mismo actor (candado).
    ...(anexarA
      ? {
          anexadoA: anexarA,
          anexadoEn: nuevaDemanda.creadoEn,
          anexadoPor: getSession()?.nombre || "Oficialía de Partes",
        }
      : {}),
  });

  saveData("expedientes", expedientes);

  closeForm();

  if (window.renderDemandas) {
    window.renderDemandas();
  }

  if (window.initDashboardPage) {
    window.initDashboardPage();
  }
}

// ============================================================
// DATOS DE PARTE
// ============================================================

function getPartyData(tipoId, nombreId, base) {
  const tipo = document.getElementById(tipoId)?.value || "";

  if (tipo === "fisica") {
    // Todos los nombres capturados (el primero y los agregados con "+").
    const nombres = Array.from(
      document.querySelectorAll(`#${base}Nombres .demanda-nombre-input`),
    )
      .map((input) => input.value.trim())
      .filter(Boolean);

    return {
      tipo: "fisica",
      nombre: nombres.join(", "),
      nombres,
      enteId: null,
      categoria: "",
    };
  }

  if (tipo === "moral") {
    const categoria = document.getElementById(`${base}Categoria`)?.value || "";

    // "Otro": el nombre se captura manualmente
    if (categoria === CATEGORIA_OTRO) {
      return conMoralesExtra(base, {
        tipo: "moral",
        nombre: document.getElementById(`${base}Otro`)?.value.trim() || "",
        enteId: null,
        categoria: CATEGORIA_OTRO,
      });
    }

    const selectedId = document.getElementById(`${base}Ente`)?.value || "";

    const ente = catalogoEntes.find(
      (item) => String(item.id || item.nombre) === String(selectedId),
    );

    return conMoralesExtra(base, {
      tipo: "moral",
      nombre: ente?.nombre || "",
      enteId: selectedId || null,
      categoria,
    });
  }

  return { tipo: "", nombre: "", enteId: null, categoria: "" };
}

// Persona moral principal + las agregadas con "+".
// nombre = todos unidos con coma; nombres / entesIds por separado.
function conMoralesExtra(base, principal) {
  const extras = Array.from(
    document.querySelectorAll(`#${base}MoralesExtra .demanda-moral-extra`),
  ).map((fila) => {
    const categoria = fila.querySelector(".moral-cat")?.value || "";

    if (categoria === CATEGORIA_OTRO) {
      return {
        nombre: fila.querySelector(".moral-otro")?.value.trim() || "",
        enteId: null,
      };
    }

    const enteId = fila.querySelector(".moral-ente")?.value || "";
    const ente = catalogoEntes.find(
      (item) => String(item.id || item.nombre) === String(enteId),
    );

    return { nombre: ente?.nombre || "", enteId: enteId || null };
  });

  const todos = [
    { nombre: principal.nombre, enteId: principal.enteId },
    ...extras,
  ].filter((item) => item.nombre);

  return {
    ...principal,
    nombre: todos.map((item) => item.nombre).join(", "),
    nombres: todos.map((item) => item.nombre),
    entesIds: todos.map((item) => item.enteId),
  };
}

function siguienteNumeroRegistral(demandas, anio) {
  const patron = new RegExp(`^REG-(\\d+)/${anio}$`, "i");

  const ultimo = demandas.reduce((maximo, item) => {
    const coincide = String(item.expediente || "")
      .trim()
      .match(patron);

    return coincide ? Math.max(maximo, Number(coincide[1]) || 0) : maximo;
  }, 0);

  return `REG-${String(ultimo + 1).padStart(3, "0")}/${anio}`;
}

// ============================================================
// VARIOS NOMBRES (PERSONA FÍSICA)
// Al escribir un nombre aparece "+ Agregar otro"; cada clic agrega un
// recuadro nuevo. Así no se separan los nombres con comas.
// ============================================================

function setupNombresMultiples(contenedorId) {
  const contenedor = document.getElementById(contenedorId);
  const boton = document.querySelector(
    `[data-agregar-nombre="${contenedorId}"]`,
  );

  if (!contenedor || !boton) {
    return;
  }

  const parte = contenedor.dataset.parte || "";

  // El botón se muestra cuando el último recuadro ya tiene texto.
  const sync = () => {
    const inputs = contenedor.querySelectorAll(".demanda-nombre-input");
    const ultimo = inputs[inputs.length - 1];

    boton.hidden = !ultimo || !ultimo.value.trim();
  };

  contenedor.addEventListener("input", sync);

  contenedor.addEventListener("click", (event) => {
    const quitar = event.target.closest("[data-quitar-nombre]");

    if (!quitar) {
      return;
    }

    quitar.closest(".demanda-nombre-extra")?.remove();
    sync();
  });

  boton.addEventListener("click", () => {
    const fila = document.createElement("div");

    fila.className = "demanda-nombre-extra";
    fila.innerHTML = `
      <input
        type="text"
        class="demanda-nombre-input"
        placeholder="Nombre completo de otro ${escapeHTML(parte)}"
      >
      <button
        type="button"
        class="demanda-nombre-quitar"
        data-quitar-nombre
        title="Quitar este nombre"
        aria-label="Quitar este nombre"
      >
        <i class="fa-solid fa-xmark"></i>
      </button>
    `;

    contenedor.appendChild(fila);
    fila.querySelector("input").focus();
    sync();
  });
}

// ============================================================
// ACTOS DEMANDADOS NUEVOS
// Opciones agregadas al catálogo después de que el navegador ya lo
// guardó. Se agregan una sola vez: si el Administrador las borra,
// no vuelven a aparecer.
// ============================================================

const ACTOS_NUEVOS = [{ id: "antiguedad", nombre: "Antigüedad", activo: true }];

function agregarActosNuevos(catalogo) {
  const agregados = getData("actosDemandadosAgregados", []);
  const yaAgregados = new Set(Array.isArray(agregados) ? agregados : []);
  let cambio = false;

  ACTOS_NUEVOS.forEach((acto) => {
    if (yaAgregados.has(acto.id)) {
      return;
    }

    yaAgregados.add(acto.id);
    cambio = true;

    const existe = catalogo.some(
      (item) =>
        String(item.id) === acto.id ||
        String(item.nombre || "").toLowerCase() === acto.nombre.toLowerCase(),
    );

    if (!existe) {
      // Antes de "Otros", que siempre va al final.
      const otros = catalogo.findIndex((item) => item.id === "otros");

      if (otros >= 0) {
        catalogo.splice(otros, 0, { ...acto });
      } else {
        catalogo.push({ ...acto });
      }
    }
  });

  if (cambio) {
    saveData("actosDemandados", catalogo);
    saveData("actosDemandadosAgregados", [...yaAgregados]);
  }

  return catalogo;
}
