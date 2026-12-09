# Estructura de datos actual · TAE "Tribunal / Estado de la Demanda"

Versión del proyecto: cambios del 9 de diciembre de 2026 (incluye Anexar expediente).
Propósito: saber con qué datos cuenta hoy el prototipo antes de migrarlo a MongoDB + NestJS (API) + Next.js (front).

La estructura se sacó del código y de los datos reales que el prototipo guarda al usarlo: datos de ejemplo cargados, flujo completo de Oficialía → Mesas → Magistrada, excusas, registrales, listas, agendas y anexos.

---

## 1. Dónde se guarda hoy

| Almacén | Qué guarda | Equivalente al migrar |
|---|---|---|
| **localStorage** (≈ 45 claves) | Todos los registros: cada clave es un arreglo de registros o un mapa `{ llave: registro }` | Colecciones de MongoDB |
| **IndexedDB** `tae_archivos_storage` / `archivos` | Archivos (PDF / Word) apartados de los registros; en el registro queda `"idbref:<id>"` | GridFS o almacenamiento de objetos (S3, Azure Blob, MinIO) |
| **IndexedDB** `tae_documentos` / `oficioFiles` | PDFs de oficios de Oficialía (`{ id, nombre, tipo, blob, guardadoEn }`) | Igual que arriba |
| **IndexedDB** `tae_datos_ejemplo` / `respaldo` | Respaldo de los datos de ejemplo apartados | No se migra (pasa a *seeds*) |
| **sessionStorage** `tribunalSession` | Sesión: `{ email, nombre, rol, area, mesa, paginaInicial, iniciadoEn }` | JWT / sesión del servidor |

**Convenciones actuales:**
- `id`: texto generado en el navegador (`createId()`, p. ej. `"mxgjjmagkk4olb"`). Los datos de ejemplo usan `demo-*`, `AMP-*`, `AI-*`.
- Las relaciones se hacen casi siempre por **número de expediente en texto** (`"EXP-2026-001"`, `"124/2026"`, `"OJC-012/2026"`), no por id.
- Fechas: mezcla de `"AAAA-MM-DD"` (día), ISO completo (`"2026-12-09T19:45:12.438Z"`) y hora suelta `"HH:MM"`.
- Archivos: `{ nombre, tipo|tipoArchivo, tamano, dataUrl }`. Desde el 9 de diciembre, `dataUrl` grande = referencia a IndexedDB.

---

## 2. Colecciones actuales por módulo

Formato: `campo: tipo`, con comentario cuando hace falta. `[]` = arreglo, `{}` = objeto anidado, `?` = opcional.

### 2.1 Sistema y catálogos

**`usuarios`** (lista)
```
email: string            // llave única
password: string         // ⚠️ en texto plano ("123")
nombre: string
rol: "admin" | "mesa" | "presidencia" | "oficialia" | "amparos-directos" | "amparos-indirectos"
area: string
mesa?: 1 | 2 | 3         // solo usuarios de mesa
paginaInicial: string
ultimoAcceso?: ISO
```

**`entes`** (catálogo de personas morales)
```
id: string (slug)  nombre: string  grupo: string (categoría)  activo: bool
```

**`actosDemandados`** (catálogo)
```
id: string (slug)  nombre: string  activo: bool
```

**Auxiliares (no se migran):**
- `actosDemandadosAgregados`: string[], control de opciones agregadas al catálogo.
- `datosEjemploEstado`: "visibles" | "ocultos".
- `amparosIndirectosDemoVersion`: texto.
- `mesasListasConfig`: obsoleta desde el 9 de diciembre.

### 2.2 Oficialía de Partes

**`demandas`** (lista): demanda tal como la captura Oficialía.
```
id: string
expediente: string             // "EXP-2026-001" | "REG-001/2026" (Registral)
fecha: "AAAA-MM-DD"            // fecha en que llega
organo: "TAE" | "OJC" | "OCL" | "Registral"
tipo?: "registral"
observacionesFecha: string
actorTipo: "fisica" | "moral"
actor: string                  // nombres unidos con ", "
actores: string[]              // cada nombre por separado
actorNombre, actorEnteId, actorCategoria
demandadoTipo, demandado, demandados[], demandadoNombre, demandadoEnteId, demandadoCategoria
terceros: [{ id, tipo: "catalogo"|"manual", enteId?, nombre }]
accionesReclamadas: [{ id, nombre, manual: bool }]
accion: string  actos: string  // nombres de los actos unidos
estado: "Recibido" | "En revisión" | "En instrucción" | "Pendiente"
destino?: "Presidencia"        // Registral
registral?: { estado, historial[] }
anexadoA?: string              // número del expediente al que se anexó
creadoEn: ISO
```

**`expedientes`** (lista): se crea junto con la demanda; es la **tabla central** que leen todos los módulos.
```
id: string
numero: string  expediente: string   // ⚠️ el mismo valor duplicado
origen: "demanda" | ...
demandaId: string                    // → demandas.id
fecha, fechaRecepcion: "AAAA-MM-DD"  hora?: "HH:MM"
actor, demandado: string  terceros?: string
actoDemandado: string
organo: "TAE" | "OJC" | "OCL"
estado: string  clasificacion: string  ubicacion: string
recibidoMesa: bool  recibidoMesaEn?: ISO  recibidoMesaPor?: string   // "Recibir todo"
mesaRecepcion?: 1|2|3
archivoAdjunto?: { nombre, ... }
anexadoA?: string  anexadoEn?: ISO  anexadoPor?: string               // Anexar expediente
creadoEn: ISO
```
⚠️ **La mesa NO se guarda: se calcula** en `mesaUtils.mesaDeExpediente()`:
- OJC o año ≤ 2021 → Mesa 3; impar → Mesa 1; par → Mesa 2.
- Si una excusa del secretario se redirigió, va a la mesa del usuario elegido.
- Si el expediente está anexado, va a la mesa del expediente principal.

**`promociones`** (lista): escritos sobre un expediente existente (Oficialía → Mesas).
```
id  numeroPromocion: string ("PROM-…")
expediente: string  numero: string (duplicado)
fecha, hora  tipo  descripcion  observacion
archivoAdjunto?: { nombre, dataUrl? }
estado: "Pendiente" | ...                   // estado en Oficialía
recibidaMesa: bool  recibidaMesaEn  recibidaMesaPor  mesaRecepcion
estadoPromocion: "por-acordar" | ...        // situación en Mesas
estadoAcuerdo: estado de flujo (ver 3.1)
acuerdo?: { concepto, texto?, archivo, documentoId, extracto? }
acordadoEn?  firmadoEn?  listaId?  listaNumero?
creadoEn
```

**`exhortos`** (lista)
```
id  numero: "EXH-001/2026"  fecha  origen (oficio)  autoridad
actor  demandado  requerimiento  promocion
interno: bool  expedienteVinculado: string        // exhorto interno ligado a un expediente
estado (Oficialía)  ubicacion
recibidoMesa  recibidoMesaEn  mesa: 1|2|3
estadoMesa: estado de flujo  historialMesa: [{ fecha, movimiento }]
senalamiento: { modo: "por-senalar"|..., fecha, hora, eventoId, agenda }
acuerdo?: { archivo, documentoId, concepto }  firmadoEn?  listaId?  listaNumero?
creadoEn
```

**`amparos`** (lista): lo que registra Oficialía; lo leen Amparos Directos e Indirectos.
```
id  expediente  dia  hora  tipo|tipoAmparo: "directo"|"indirecto"
promovente  actor  demandado  juzgado  juzgadoOrigen  oficio
actoReclamado  acciones  observaciones  estado  situacion  etapa
plazoClave  plazoCantidad  plazoUnidad ("horas"|"dias")
recibido: bool  llegadaOficialiaEn  creadoEn  actualizadoEn?
```

**`oficios`** (lista): oficios **recibidos** en Oficialía.
```
id  numero  fecha  procedencia  asunto  expediente
estado  destino: "Administrativo"|"Presidencia"|"Otro"  destinoOtro
recibidoPor  fechaRecepcion  origen?  amparoId?  expedienteAmparo?  creadoEn
```
(El PDF de cada oficio va en IndexedDB `tae_documentos`.)

**`registrales`** (lista): escritos de sindicatos ya existentes (página "Registral" de Oficialía).
```
id  expediente  sindicato  fecha  oficio  tipo  estado  descripcion  destino  creadoEn
```

**`enviosMesas`** (lista): envíos desde el Resumen Histórico.
```
id  fecha  totales por tipo  destinos  registros: [{ id, tipo, referencia, destino, grupo }]
```

**Bitácoras de edición:**
- `expedienteHistorial`: `[{ id, expediente, fecha, detalle }]`.
- `amparoHistorial`: `[{ id, amparoId, expediente, fecha, detalle }]`.

### 2.3 Secretaría de Acuerdos (Mesas)

Varias claves son **mapas por número de expediente** (`{ "EXP-2026-001": {...} }`).

**`mesasSeguimiento`** (mapa por expediente): estado del expediente en la tabla Mesas y su acuerdo.
```
estado: estado de flujo   ultimoMovimiento  ubicacion
recibidoEn  recibidoPor
acuerdo?: { texto, archivo, documentoId, concepto, creadoPor, creadoEn }
firmadoEn?  firmadoPor?  listaId?  listaNumero?
historial: [{ fecha, movimiento, usuario }]
```

**`mesasDemandas`** (mapa por expediente): Demanda en mesa (atender / calificar / radicar).
```
radicacion: estado de flujo   categoria: "por-radicar" | "radicado"   radicadoEn
calificacion?: { resultado: "radicar"|"prevenir"|"rechazar"(Incompetencia)|"otro", notas, fecha, usuario }   // "Estatus"
acuerdo?: { concepto, titulo, archivo, documentoId, estado, extracto, guardadoEn/Por, enviadoFirmaEn/Por }
firmadoEn?  listaId?  listaNumero?
tercerosNegados?: string[]  tercerosNegadosEn/Por        // "Se niega a llamamiento"
historialRadicacion: [{ fecha, movimiento, usuario }]
recibidoEn  recibidoPor
```

**`mesasCalificaciones`** (lista): entra al desahogarse la audiencia Trifásica.
```
id  expediente  estado: estado de flujo  resultado: "por-acordar"|"acordado"
estadoUnificado: bool  notas  concluidaEn?
acuerdo?: { archivo, documentoId, concepto }  firmadoEn?  listaId?  listaNumero?  historial?
```

**`mesasAgenda`** (lista): audiencias y eventos de promociones, calificaciones y exhortos.
```
id  tipo: "audiencia"|"calificacion"|"promocion"|"exhorto"
agenda?: "auxiliar"|"titular"
expediente  fecha  hora  notas  mesa: 1|2|3
tipoAudiencia?: "Trifásica"|"Testimonial"|...|"Incidental"
estadoAudiencia?: "por-desahogar"|"desahogada"
origen?  exhortoId?  creadoPor
```

**`mesasNotificaciones`** (lista): avisos a Auxiliar, Actuaría y Archivo.
```
id  eventoId (→ mesasAgenda.id)  destinatario: "auxiliar"|"actuaria"|"archivo"
expediente  fechaAviso  mensaje  leida: bool
```

**Otras colecciones de Mesas:**
- **`mesasConsultas`** (lista, enviar / regresar expedientes): `{ id, expediente, accion: "enviar"|"regresar", destino, fecha, usuario, creadoEn }`.
- **`mesasAcumulados`** (lista): `{ id, expedienteAntiguo, expedienteNuevo, fecha, usuario }`.
- **`registroOficios`** (lista): números de oficio que **emite** el Tribunal, con consecutivo por año.
  ```
  id  anio  consecutivo  fecha  dirigidoA  asunto  expediente ("" si es administrativo)
  elaboradoPor  tipo: "expediente"|"administrativo"  origen?  amparoId?
  ```
  El número que se muestra es `TAE-SA-<consecutivo 4 dígitos>/<año>`.
- **`mesasPlantillas`** (lista): `{ id, categoria, subcategoria?, nombre, nombreArchivo, tipoArchivo, tamano, dataUrl, fecha, subidoPor }`.
- **`mesasDocumentosFirma`** (lista, archivos enviados a firma): `{ id, nombre, tipoArchivo, tamano, dataUrl, fecha, subidoPor }`. Los acuerdos lo referencian con `documentoId`.

**`mesasListas`** (lista): listas de acuerdos publicadas. Cada una es una foto que no cambia.
```
id  numero (consecutivo GLOBAL)  fecha  mesa  origen: "manual"|"automatica"
usuario  usuarioNombre  generadaEn
columnas: string[]  conTerceros: bool
filas: [{ expediente, anio, actor, demandado, terceros: string[], acuerdos: string[] }]
```

**Auxiliares de listas y expedientes:**
- `mesasListasRevisionAuto`: `{ "<mesa>": "AAAA-MM-DD" }`.
- `mesasListasExcluidos`: `{ "<fuente>:<clave>:<firmadoEn>": { mesa, expediente, excluidoEn, excluidoPor } }`. Son los acuerdos que el Administrador no publica.
- `mesasTipoNotificacion`: `{ "<expediente>": { tipo: "lista"|"personal", actualizadoEn, actualizadoPor } }`.

**`mesasExcusas`** (mapa por expediente → lista)
```
[{ tipo: "secretario"|"magistrada", motivo, estado: "por-redirigir"|"redirigida",
   marcadoEn, marcadoPor,
   excusado: { email?, nombre, mesa?, rol? },
   redirigidoA?: { email, nombre, rol, mesa }, redirigidoEn?, redirigidoPor? }]
```

### 2.4 Presidencia (Magistrada)

- **`presidenciaAgenda`** (lista): `{ id, agenda: "interna"|"personal", fecha, hora, titulo, descripcion, para: "todos"|"1"|"2"|"3", creadoPor, creadoEn }`.
- **`presidenciaRegistrales`** (mapa por id de la demanda Registral):
  ```
  estado: "por-recibir"|"por-acordar"|"en-firma"|"acordada"
  recibidoEn/Por  firmadoEn/Por
  acuerdo?: { titulo, notas, archivo: { nombre, tipo, tamano, dataUrl }, guardadoEn }
  historial: [{ fecha, movimiento, usuario }]
  ```

### 2.5 Amparos Directos

**`mesasAmparosSeguimiento`** (mapa por id de amparo): el registro más grande del sistema, que concentra todo el trámite del amparo.
```
etapa  situacion  desde  ubicacion  categoria  quejoso  juzgado  plazoClave
recibidoMesa  recibidoEn  recibidoPor
recibidoMesaIndirectos  recibidoMesaIndirectosEn/Por
partes: { quejosos: [{ nombre, domicilio }], terceros: [{ nombre, domicilio }] }
radicacion: { tipo, tipoEtiqueta, archivo, documentoId, generadaEn/Por, subidoEn, enviadaActuaria, enviadaActuariaEn }
informe: { numero, consecutivo, anio, fecha, dirigidoA, texto, enviado, anexos: { expediente, demanda, notificaciones } }
informeOficio
firmas: [{ id, documentoId, archivo, estado, estadoProcesal, fojas, enviadoEn/Por, firmadoEn/Por, listaId, listaNumero }]
tcc: { llegadaEn, alerta: { activa, pospuestaHasta, pospuestaFecha?, agenda?: { eventoId, fecha, hora } } }
envioTcc: { resultado: "concedido"|..., numeroAD, oficioId, oficioNumero, categorizadoEn/Por }
cuadernillo: { generado, observaciones, oficiosTC[], docs: { <seccion>: { documentoId, archivo, ... } } }
cuad: { demanda, informe, laudo, notificaciones: bool }
niega: { notas }  cumplimiento: { cumplido, laudoNuevo, reenviado }
actuaria?: { activo, desde, motivo, etapaOrigen }
suspension?: { resultado }  requerimientos[]  acuerdoTexto  actoCierto  motivo  motivoRecibido
historial: [{ fecha, movimiento, por }]
```

**Otras colecciones de Amparos Directos:**
- `mesasAmparosPlantillas` (lista): misma forma que `mesasPlantillas`.
- `mesasAmparosListas` (lista): listas de Amparos Directos, misma idea que `mesasListas`.
- `mesasAmparosListasRevisionAuto`: fecha de la última revisión automática (`"AAAA-MM-DD"`).
- `amparosDirectosAgenda` (lista): `{ id, amparoId, expediente, fecha, hora, nota, creadoEn, creadoPor }`.
- `amparosDirectosEnviosTccAvisos` (lista): `{ id, oficioId, amparoId, expediente, numeroOficio, fecha, creadoEn, leida }`.

### 2.6 Amparos Indirectos

Conviven **dos modelos**: uno antiguo (`mesasAmparosIndirectos*`) y uno más nuevo, normalizado (`ai*`, en `amparosIndirectos/store.js`).

**Modelo antiguo:**
- `mesasAmparosIndirectosInformes` (lista): `{ id, amparoId, tipo: "previo"|"justificado"|"sobreseimiento"|..., oficio, fecha, fechaRecepcion, origen, recibidoEn/Por, motivo, observaciones, previoId?, justificadoId?, creadoEn/Por }`.
- `mesasAmparosIndirectosDocumentos` (lista): documentos de esos informes.

**Modelo nuevo:** todas sus colecciones llevan `id, creadoEn, creadoPor, actualizadoEn, actualizadoPor` y se relacionan por `amparoId`.

| Clave | Campos principales |
|---|---|
| `aiAmparos` | origenId, tipo "indirecto", numeroAmparo, juzgado, expedienteLaboral, quejoso, terceroInteresado, actoReclamado, fechaNotificacion, responsable |
| `aiRecepciones` | amparoId, origenId, tipoAsunto, cumplimientoId, oficio, oficiosIds[], fechaRecepcionOficialia, fechaNotificacion, recibidoEn/Por |
| `aiInformes` | amparoId, plazoId, tipo, estado, documentoId, enviadoFirmaEn/Por, fechaFirma, firmadoPor, fechaPresentacion |
| `aiPlazos` | amparoId, cumplimientoId?, plazoClave, tipo, tipoInforme?, cantidad, unidad, fechaNotificacion, fechaLimite, origenVencimiento, computoDias, estado (pendiente / cumplido), fechaCumplimiento? |
| `aiResoluciones` | amparoId, resultado, fecha, oficio, observaciones, documentoId |
| `aiCumplimientos` | amparoId, origenId, oficioRequerimiento, fechaRequerimiento, plazoClave, actoPorCumplir, responsable, estado, accionRealizada |
| `aiDocumentos` | amparoId, informeId?, cumplimientoId?, resolucionId?, etapa, tipo, tipoInforme?, version "borrador"/"firmado", cuadernilloSeccion?, nombre, extension, mimeType, tamano, dataUrl, reemplazaDocumentoId |
| `aiLocalizaciones` | amparoId, cumplimientoId, expedienteLaboral, localizado, ubicacion, acto, fecha, observaciones |
| `aiEtapasJuicio` | amparoId, cumplimientoId, localizacionId, etapa, fecha, fechaAudiencia, observaciones |
| `aiSolicitudes` | solicitudes del trámite (definida en el almacén; casi sin uso en las pantallas actuales) |
| `aiBitacora` | movimientos (auditoría del módulo) |
| `aiConfiguracion` | `{ version, computoDias: null (PENDIENTE hábiles/naturales), diasInhabiles[], alertaHoras, alertaDias }` |

---

## 3. Reglas que viven en el código (y deben pasar al backend)

### 3.1 Estados de flujo
Archivo `mesas/flujoEstados.js`. Los usan demanda, promoción, calificación, exhorto y el acuerdo del expediente.
```
por-acordar → en-proceso → en-revision-interna → en-firma → en-lista → en-actuaria → en-archivo
```
- Al firmar se guarda `firmadoEn`.
- Al publicarse en lista se guardan `listaId` y `listaNumero`.

### 3.2 Consecutivos
Hoy se calculan como "máximo + 1" en el navegador.

| Consecutivo | Formato | Alcance |
|---|---|---|
| Expediente de demanda | `EXP-AAAA-NNN` | por año |
| Registral | `REG-NNN/AAAA` | por año |
| Oficios emitidos | `TAE-SA-NNNN/AAAA` | por año, compartido por todas las mesas y Presidencia |
| Lista de acuerdos | número entero | **global**, una lista por mesa por día, automática a las 15:00 de lunes a viernes |
| Exhortos | `EXH-NNN/AAAA` | — |

### 3.3 Otras reglas
- **Mesa:** ver 2.2 (paridad, OJC / ≤2021, excusa, anexo).
- **Permisos:**
  - Solo `presidencia` firma, salvo quien la sustituye por una excusa.
  - Solo `mesa` sube plantillas; Presidencia también en Oficios.
  - Admin: usuarios, catálogos, listas y datos de ejemplo.
- **Listas:** los acuerdos firmados sin `listaId` de 5 fuentes (seguimiento, demanda, promoción, calificación, exhorto), menos los que el Administrador desmarcó. Los terceros que "se niegan a llamamiento" no se publican.

---

## 4. Relaciones

```mermaid
erDiagram
  DEMANDAS ||--|| EXPEDIENTES : "demandaId"
  EXPEDIENTES ||--o{ PROMOCIONES : "expediente (número)"
  EXPEDIENTES ||--o| MESAS_SEGUIMIENTO : "llave = número"
  EXPEDIENTES ||--o| MESAS_DEMANDAS : "llave = número"
  EXPEDIENTES ||--o| MESAS_CALIFICACIONES : "expediente"
  EXPEDIENTES ||--o{ MESAS_AGENDA : "expediente"
  MESAS_AGENDA ||--o{ MESAS_NOTIFICACIONES : "eventoId"
  EXPEDIENTES ||--o{ EXHORTOS : "expedienteVinculado"
  EXPEDIENTES ||--o{ AMPAROS : "expediente"
  AMPAROS ||--o| MESAS_AMPAROS_SEGUIMIENTO : "llave = id"
  EXPEDIENTES ||--o{ MESAS_EXCUSAS : "llave = número"
  EXPEDIENTES ||--o{ EXPEDIENTES : "anexadoA"
  MESAS_LISTAS ||--o{ ACUERDOS_FIRMADOS : "listaId (en cada fuente)"
  MESAS_DOCUMENTOS_FIRMA ||--o{ ACUERDOS_FIRMADOS : "documentoId"
  USUARIOS ||--o{ MESAS_EXCUSAS : "excusado / redirigidoA (email)"
  DEMANDAS ||--o| PRESIDENCIA_REGISTRALES : "llave = demanda.id"
```

---

## 5. Recomendaciones para la migración

### 5.1 Lo más importante

1. **Relacionar por id, no por número de expediente.**
   - Hoy un cambio de número rompería promociones, agenda, excusas, listas, anexos, etc.
   - En Mongo: `expedientes._id` (ObjectId) y `numero` con **índice único**. Las demás colecciones guardan `expedienteId` (y, si se quiere, `numero` solo para mostrar).
   - Quitar el duplicado `numero` / `expediente`.

2. **Unificar los acuerdos en una sola colección `acuerdos`.**
   - Hoy el "acuerdo" vive en 5 lugares (`mesasSeguimiento`, `mesasDemandas`, `promociones`, `mesasCalificaciones`, `exhortos`), cada uno con su campo de estado (`estado`, `radicacion`, `estadoAcuerdo`, `estadoMesa`).
   - Propuesta: `acuerdos { expedienteId, fuente: "demanda"|"promocion"|"calificacion"|"exhorto"|"seguimiento", fuenteId, estado, titulo, extracto, documentoId, enviadoFirmaEn/Por, firmadoEn/Por, listaId, publicar: bool }`.
   - Simplifica mucho Listas, Estadística, Firma y el "Estatus".

3. **Archivos fuera de los documentos.**
   - MongoDB limita cada documento a 16 MB, y hoy los archivos van como `dataUrl` dentro de los registros.
   - Usar GridFS o S3 / MinIO y guardar solo `{ archivoId, nombre, mimeType, tamano }`.
   - Una sola colección `documentos` sustituye a `mesasDocumentosFirma`, `mesasPlantillas`, `mesasAmparosPlantillas`, `aiDocumentos` y los archivos de oficios.

4. **Consecutivos atómicos.**
   - El "máximo + 1" del navegador da números repetidos cuando dos personas registran al mismo tiempo.
   - Usar una colección `consecutivos { _id: "EXP-2026" | "REG-2026" | "OFICIO-2026" | "LISTA", valor }` con `findOneAndUpdate({ $inc: { valor: 1 } })`, o una transacción.

5. **Seguridad de usuarios.**
   - Contraseñas con hash (argon2 / bcrypt).
   - Sesión con JWT o cookie httpOnly.
   - Permisos por rol en *Guards* de NestJS (hoy solo se ocultan botones en el front).
   - Las excusas (candado) deben filtrarse **en el servidor**, no solo en la vista.

### 5.2 Modelo de datos

6. **Guardar la mesa al recibir** (`expedientes.mesa`), con historial de cambios. Hoy se recalcula siempre (paridad, OJC, excusas, anexos): si la regla cambia, los expedientes viejos "se mueven" solos, como pasó con el cambio de pares e impares.

7. **Partes como subdocumentos.** Cambiar `actor` / `actores` / `actorTipo` / `actorEnteId` (más lo mismo de demandado y terceros) por:
   ```
   partes: [{ rol: "actor"|"demandado"|"tercero", tipo: "fisica"|"moral", nombre, enteId?, seNiegaLlamamiento? }]
   ```
   Sirve también para "Anexar expediente": un índice por `partes.nombreNormalizado`.

8. **Un solo modelo de Amparos.** Hoy hay 4 fuentes: `amparos`, `mesasAmparosSeguimiento`, `mesasAmparosIndirectos*` y `ai*`.
   - Propuesta: `amparos` (datos generales + tipo directo / indirecto) y colecciones hijas por `amparoId`: plazos, informes, cumplimientos, resoluciones.
   - El modelo `ai*` ya está casi normalizado y sirve de base.

9. **Una bitácora común** `movimientos { entidad, entidadId, expedienteId, fecha, usuarioId, accion, detalle }`. Reemplaza los `historial[]`, `historialRadicacion[]`, `historialMesa[]`, `expedienteHistorial`, `amparoHistorial` y `aiBitacora`. Da auditoría completa.

10. **Fechas como `Date`.** Guardar en UTC y mostrar en `America/Mexico_City`. Los campos de "solo día" (fecha de llegada, audiencia) pueden quedar como `"AAAA-MM-DD"`, pero en un campo claramente nombrado.

11. **Catálogos y estados como *enums*** compartidos entre Nest (DTOs con `class-validator`) y Next (tipos TypeScript en un paquete común).

12. **Quitar del esquema lo que es de la maqueta:** `demoKey`, `demoSecretaria`, `demoRecepcionUnificada` y el respaldo de datos de ejemplo. Los ejemplos pasan a un script de *seed*.

13. **Mapas por llave → documentos.** `mesasDemandas`, `mesasSeguimiento`, `mesasExcusas`, `mesasTipoNotificacion` y `presidenciaRegistrales` pueden ir dentro del expediente (si son 1 a 1 y pequeños) o como colecciones con `expedienteId`. Recomendado:
    - **Dentro del expediente:** `tipoNotificacion`, `excusas[]`, `anexadoA`, `recepcion`.
    - **Como colección:** los acuerdos (punto 2).

14. **Listas:** conservar `listas` como documento inmutable (foto del PDF), con sus `filas` incrustadas. Está bien así. Agregar índice único `{ mesa, fecha }`.

### 5.3 Propuesta de colecciones (MongoDB)

**Núcleo y Oficialía:**
- `usuarios`
- `catalogos` (entes, actos, tipos de audiencia, autoridades…)
- `expedientes` (incluye partes, mesa, recepción, excusas, anexo, tipo de notificación)
- `demandas` (o incrustada en el expediente)
- `promociones`
- `exhortos`
- `oficiosRecibidos`
- `registrales` (solicitudes y escritos de sindicatos)

**Mesas y Presidencia:**
- `acuerdos`
- `listas`
- `agenda` (audiencias, eventos de mesa, interna, personal)
- `notificaciones`
- `consultas`
- `acumulados`
- `oficiosEmitidos` (antes `registroOficios`)

**Amparos:**
- `amparos`, `amparoPlazos`, `amparoInformes`, `amparoCumplimientos`, `amparoResoluciones`

**Transversales:**
- `documentos` + GridFS / S3
- `plantillas`
- `consecutivos`
- `movimientos`
- `configuracion` (días inhábiles, cómputo de plazos, hora de listas…)

**Índices sugeridos:**
- `expedientes.numero` (único), `expedientes.mesa`, `expedientes.partes.nombreNormalizado`.
- `acuerdos { expedienteId, estado }`, `acuerdos { estado, listaId, mesa }`.
- `promociones.expedienteId`.
- `agenda { fecha, mesa }`.
- `listas { mesa, fecha }` (único).
- `oficiosEmitidos { anio, consecutivo }` (único).
- `movimientos { expedienteId, fecha }`.

### 5.4 Sobre elegir MongoDB

El dominio es **muy relacional**:
- expediente ↔ acuerdos ↔ firma ↔ listas ↔ actuaría;
- consecutivos que no deben repetirse;
- auditoría;
- reportes de Estadística por rango de fechas.

MongoDB funciona si se siguen los puntos 1, 2, 4 y 9: ids, colección de acuerdos, consecutivos atómicos y transacciones en las operaciones de varios documentos (por ejemplo, generar una lista y sellar sus acuerdos).

Vale la pena que el equipo compare con **PostgreSQL + Prisma o TypeORM** en NestJS. Las ventajas son llaves foráneas, transacciones simples, secuencias para los consecutivos y reportes con SQL. Con Next.js + NestJS cualquiera de las dos funciona; la decisión depende de la experiencia del equipo y de la infraestructura del Tribunal.

### 5.5 Pendientes de negocio que afectan el esquema
- Cómputo de plazos de amparos: días hábiles o naturales (`aiConfiguracion.computoDias = null`).
- Usuario Auxiliar de la Magistrada (agenda personal).
- Contenido de Proyectos e Incidentes.
- Mesa de los expedientes OCL. Hoy siguen la paridad.
- Trámite definitivo de Registrales en Presidencia. El actual es una interpretación.
