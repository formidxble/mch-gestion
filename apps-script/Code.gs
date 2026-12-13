/**
 * Gestión (antes SIG-UTP) · Backend en Google Apps Script sobre una Google Sheet.
 * Seguridad: cada petición trae un ID token de Google; se verifica firma/audiencia con Google
 * y el correo debe estar en la hoja `usuarios` (rol admin | editor | lector).
 * La base de datos es la misma Hoja de Google "Gestión-BD" (pestañas 01_… a 09_…), así que se puede editar
 * desde la app, a mano en la hoja o con otras herramientas: los cambios hechos fuera de la app se detectan por la
 * fecha de modificación del archivo y las apps descargan todo de nuevo.
 * Instalación: ver README. Ejecuta `instalar()` una vez desde el editor.
 */
// Pestaña de la Hoja para cada tabla (mismos nombres que la base unificada .xlsx).
var HOJAS = { semanas: '01_Semanas_Clases', eventos: '02_Eventos_Calendario', ausencias: '03_Ausencias_Reemplazos', funcionarios: '04_Funcionarios',
  espacios: '05_Espacios_Edificios', cursos: '06_Cursos', matriz: '07_Matriz_Fija_Semanal', bloques: '08_Bloques_Docentes', cumpleanos: '09_Cumpleanos',
  proyectos: '10_Proyectos', tareas: '11_Tareas', reservas: '12_Reservas', suspensiones: '13_Cursos_Sin_Clases',
  solicitudes: '14_Solicitudes' };
var MARGEN_EXTERNO = 10000; // ms: diferencia mínima para considerar que alguien editó la hoja fuera de la app
var TABLAS = {
  semanas: ['id', 'inicio', 'fin', 'tipo', 'semestre', 'etiqueta'],
  eventos: ['id', 'fecha', 'titulo', 'hora', 'mensual', 'seccion', 'detalle', 'cursos', 'espacio_id', 'origen', 'web'], // web: SI = se publica en la página web del colegio (otro script lo lee) // sin jornada (sale de la hora), responsable, área ni nota especial
  ausencias: ['id', 'fecha', 'hasta', 'func_id', 'nombre', 'tipo', 'jornada', 'nota', 'cobertura'],
  funcionarios: ['id', 'nombre', 'estamento', 'departamento', 'cargo', 'jefatura', 'horas_contrato', 'horas_lectivas', 'horas_no_lectivas', 'email', 'cubre_ciclos', 'ciclo'],
  cursos: ['id', 'orden', 'ciclo', 'jornada', 'sala_id', 'profesor_jefe', 'equipo_pie', 'profesor_jefe_id', 'equipo_pie_ids'],
  espacios: ['id', 'nombre', 'edificio', 'tipo', 'capacidad', 'encargado', 'reservable', 'orden', 'ubicacion'],
  bloques: ['id', 'func_id', 'dia', 'ini', 'fin', 'tipo', 'curso_id', 'detalle', 'sala_id'],
  matriz: ['id', 'categoria', 'dia', 'ini', 'fin', 'titulo', 'grupo', 'sala_id', 'participantes', 'participantes_ids', 'desde', 'hasta', 'sin'], // desde/hasta: vigencia; sin: fechas quitadas solo esa semana
  cumpleanos: ['id', 'nombre', 'dia', 'mes', 'func_id'],
  proyectos: ['id', 'area', 'nombre', 'responsable', 'estado', 'doc_url', 'orden'],
  tareas: ['id', 'proyecto_id', 'titulo', 'responsable', 'inicio', 'fin', 'hito', 'estado', 'duracion_min', 'agendada', 'evento_id', 'nota'],
  reservas: ['id', 'fecha', 'ini', 'fin', 'espacio_id', 'curso_id', 'grupo', 'func_id', 'responsable', 'asignatura', 'actividad', 'recursos', 'lugar_original', 'origen'],
  suspensiones: ['id', 'fecha', 'hasta', 'cursos', 'jornada', 'motivo'],
  // Solicitudes de permiso de los docentes (administrativos) con el material para cada bloque que se debe cubrir.
  solicitudes: ['id', 'func_id', 'nombre', 'tipo', 'fecha', 'hasta', 'jornada', 'motivo', 'materiales', 'estado', 'respuesta', 'aus_id', 'creado', 'resuelto']
};
var META = ['_rev', '_del', '_por'];
var SOLO_ADMIN = { funcionarios: 1, cursos: 1, espacios: 1, bloques: 1, matriz: 1, semanas: 1 };
var MAX_OPS = 1500, MAX_CELDA = 30000; // celdas de hasta 30 000 caracteres (Sheets admite 50 000): coberturas y materiales en JSON
// Datos que reciben los docentes: sin planeación interna, sin correos ni horas de contrato, y de las ausencias solo el reemplazo que les toca (sin motivo).
var DOCENTE_NO = { proyectos: 1, tareas: 1 };
var DOCENTE_COLS = { funcionarios: ['id', 'nombre', 'estamento', 'departamento', 'cargo'], ausencias: ['id', 'fecha', 'hasta', 'func_id', 'jornada', 'cobertura'] };

/** Ejecutar UNA vez: prepara las pestañas (agrega columnas de control) y te registra como administrador. */
function instalar() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), p = PropertiesService.getScriptProperties(), rev = Math.max(1, Number(p.getProperty('REV')) || 0);
  Object.keys(TABLAS).forEach(function (t) {
    var sh = hoja_(ss, HOJAS[t], TABLAS[t].concat(META)), vals = sh.getDataRange().getDisplayValues(), cr = vals[0].indexOf('_rev');
    var marcas = [], hay = false; // filas que vienen de la base unificada: quedan como ya sincronizadas
    for (var r = 1; r < vals.length; r++) { var v = vals[r][cr]; if (!v && vals[r][0]) hay = true; marcas.push([v || (vals[r][0] ? String(rev) : '')]); }
    if (hay) sh.getRange(2, cr + 1, marcas.length, 1).setNumberFormat('@').setValues(marcas);
  });
  hoja_(ss, 'accesos', ACCESOS_COLS);
  var u = hoja_(ss, 'usuarios', ['email', 'rol', 'nombre', 'func_id']); // func_id: ficha de la nómina (rol docente)
  if (u.getLastRow() < 2) u.appendRow([Session.getEffectiveUser().getEmail().toLowerCase(), 'admin', 'Administrador/a']);
  p.setProperty('REV', String(rev));
  if (!p.getProperty('EXTERNO')) p.setProperty('EXTERNO', '1');
  if (!p.getProperty('GOOGLE_CLIENT_ID')) p.setProperty('GOOGLE_CLIENT_ID', 'PEGA_AQUI_TU_CLIENT_ID');
  SpreadsheetApp.flush(); p.setProperty('ULTIMA', String(Date.now()));
}
/** Pestaña con encabezados: si existe, agrega al final las columnas que falten (no toca las que ya están). */
function hoja_(ss, nombre, cols) {
  var sh = ss.getSheetByName(nombre) || ss.insertSheet(nombre);
  if (sh.getLastRow() === 0) { sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold'); sh.setFrozenRows(1); }
  else {
    var head = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getDisplayValues()[0], faltan = cols.filter(function (c) { return head.indexOf(c) < 0; });
    if (faltan.length) { if (sh.getMaxColumns() < head.length + faltan.length) sh.insertColumnsAfter(sh.getMaxColumns(), head.length + faltan.length - sh.getMaxColumns()); sh.getRange(1, head.length + 1, 1, faltan.length).setValues([faltan]).setFontWeight('bold'); }
  }
  sh.getRange(1, 1, sh.getMaxRows(), sh.getMaxColumns()).setNumberFormat('@'); // todo como texto: evita fórmulas inyectadas
  return sh;
}
// ---------- filas escritas a mano en la planilla ----------
// Donde va una persona se puede escribir su correo institucional: se traduce al código de su ficha (F01…).
// Una ausencia escrita a mano necesita solo: fecha (desde), hasta (vacío = un día), func_id (correo o código), jornada y tipo;
// el servidor completa id, nombre y formatos la próxima vez que alguien abre la plataforma.
var REF_PERSONA = { ausencias: ['func_id'], bloques: ['func_id'], cumpleanos: ['func_id'], matriz: ['participantes_ids'] };
function sinTildes_(s) { return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
/** Correo (en minúsculas) → código de ficha, solo fichas vigentes. */
function correos_(ss) {
  var sh = ss.getSheetByName(HOJAS.funcionarios), out = { porCorreo: {}, nombre: {} }; if (!sh) return out;
  var v = sh.getDataRange().getDisplayValues(), h = v[0], ie = h.indexOf('email'), ii = h.indexOf('id'), id = h.indexOf('_del'), inom = h.indexOf('nombre');
  for (var r = 1; r < v.length; r++) { if (!v[r][ii] || (id >= 0 && v[r][id])) continue; out.nombre[v[r][ii]] = v[r][inom];
    if (ie >= 0 && v[r][ie]) out.porCorreo[String(v[r][ie]).trim().toLowerCase()] = v[r][ii]; }
  return out;
}
function persona_(s, F) { s = String(s || '').trim(); return s.indexOf('@') > 0 ? (F.porCorreo[s.toLowerCase()] || s) : s; }
/** 15/12/2026, 15-12-26 o 2026-12-15 → 2026-12-15; si no se entiende, se deja como está (lo marca el modo revisión). */
function fechaIso_(s) {
  s = String(s || '').trim(); if (!s || /^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  var m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{2}|\d{4})$/); if (!m) return s;
  var y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
}
function jornada_(s) {
  var t = sinTildes_(s); if (!t || /ambas|completa|todo|dia/.test(t)) return 'AMBAS';
  if (/^(m|am)$|manana/.test(t)) return 'MANANA'; if (/^(t|pm)$|tarde/.test(t)) return 'TARDE';
  return String(s).trim(); // p. ej. un rango 11:00-14:00
}
function tipoAus_(s) {
  var t = sinTildes_(s), k = String(s || '').trim().toUpperCase(); if (!t) return '';
  if (['LICENCIA', 'ADMINISTRATIVO', 'ADMIN_MEDIO', 'SALIDA_CAMPEONATO', 'CAPACITACION'].indexOf(k) >= 0) return k;
  if (/^lic/.test(t)) return 'LICENCIA'; if (/medio|1\/2/.test(t)) return 'ADMIN_MEDIO'; if (/^adm/.test(t)) return 'ADMINISTRATIVO';
  return k;
}
function completarManuales_(ss, rev) {
  var F = correos_(ss);
  Object.keys(REF_PERSONA).forEach(function (t) {
    var sh = ss.getSheetByName(HOJAS[t]); if (!sh || sh.getLastRow() < 2) return;
    var vals = sh.getDataRange().getDisplayValues(), h = vals[0], c = {}, cambio = false; h.forEach(function (x, i) { c[x] = i; });
    for (var r = 1; r < vals.length; r++) {
      var f = vals[r], ant = f.join('\u0001');
      REF_PERSONA[t].forEach(function (k) { if (c[k] == null || !f[c[k]]) return;
        f[c[k]] = String(f[c[k]]).split(',').map(function (x) { return persona_(x, F); }).join(k === 'participantes_ids' ? ',' : ''); });
      if (t === 'ausencias' && c._rev != null && !f[c._rev] && (f[c.fecha] || f[c.func_id])) { // fila escrita a mano
        if (!f[c.id]) f[c.id] = 'AU-' + Date.now().toString(36) + Utilities.getUuid().replace(/-/g, '').slice(0, 6);
        f[c.fecha] = fechaIso_(f[c.fecha]); if (c.hasta != null) f[c.hasta] = fechaIso_(f[c.hasta]);
        if (c.hasta != null && f[c.hasta] === f[c.fecha]) f[c.hasta] = '';
        if (c.jornada != null) f[c.jornada] = jornada_(f[c.jornada]);
        if (c.tipo != null) f[c.tipo] = tipoAus_(f[c.tipo]);
        if (c.nombre != null && !f[c.nombre] && F.nombre[f[c.func_id]]) f[c.nombre] = F.nombre[f[c.func_id]];
        f[c._rev] = String(rev); if (c._por != null) f[c._por] = 'planilla';
      }
      if (f.join('\u0001') !== ant) cambio = true;
    }
    if (!cambio) return;
    for (var w = 1; w < vals.length; w++) for (var z = 0; z < h.length; z++) vals[w][z] = limpiar_(vals[w][z]);
    sh.getRange(1, 1, vals.length, h.length).setNumberFormat('@').setValues(vals);
  });
  SpreadsheetApp.flush();
}

/** ¿Alguien modificó la Hoja fuera de la app (a mano o con otra herramienta) desde la última escritura del backend? */
function cambioExterno_(ss, props) {
  try { return DriveApp.getFileById(ss.getId()).getLastUpdated().getTime() > (Number(props.getProperty('ULTIMA')) || 0) + MARGEN_EXTERNO; }
  catch (e) { return false; }
}

/**
 * Sirve la app (página "index" de este proyecto, que carga el código desde GitHub Pages).
 * Implementar como Aplicación web · Ejecutar como: Yo · Acceso: solo usuarios del dominio del colegio.
 * Así Google identifica a cada persona con su cuenta institucional y no hace falta Google Cloud.
 */
function doGet() {
  return HtmlService.createHtmlOutputFromFile('index').setTitle('Gestión · Colegio Marina de Chile')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL); // permite incrustarla en el Google Sites del colegio
}

/** Llamado por la app con google.script.run: la identidad la da la sesión de Google (cuentas del dominio). */
function api(cuerpo) {
  try {
    var email = String(Session.getActiveUser().getEmail() || '').trim().toLowerCase();
    if (!email) return JSON.stringify({ ok: false, code: 401, error: 'No se pudo identificar tu cuenta. Entra con tu cuenta del colegio.' });
    var us = usuarioDe_(email), role = us.role;
    if (!role) return JSON.stringify({ ok: false, code: 403, error: 'La cuenta ' + email + ' no está autorizada. Pide acceso a la Jefatura de UTP.' });
    var req = JSON.parse(cuerpo || '{}');
    if (!(req.ops || []).length) { try { respaldar_(false); } catch (e) { console.error('respaldo', e); } } // al abrir la app: copia si corresponde
    var u = { ok: true, email: email, role: role, func_id: us.func_id }; registrarAcceso_(u, 'Apps Script');
    return JSON.stringify(conAccesos_(procesar_(req, u), req, u));
  } catch (err) { console.error(err); return JSON.stringify({ ok: false, code: 500, error: 'Error interno del servidor.' }); }
}

// ---------- registro de accesos ----------
// Cada vez que alguien entra a la plataforma (primera petición tras 30 minutos sin actividad) se agrega una fila a la pestaña `accesos`:
// fecha y hora, cuenta, rol, ficha y por dónde entró. Solo la administración puede verlo desde Configuración. Nunca interrumpe la app.
var ACCESO_VENTANA_S = 1800, ACCESOS_MAX = 5000, ACCESOS_COLS = ['fecha_hora', 'email', 'rol', 'func_id', 'via'];
function registrarAcceso_(u, via) {
  try {
    var cache = CacheService.getScriptCache(), k = 'acc_' + u.email;
    if (cache.get(k)) return; // sigue en la misma visita
    cache.put(k, '1', ACCESO_VENTANA_S);
    var sh = hoja_(SpreadsheetApp.getActiveSpreadsheet(), 'accesos', ACCESOS_COLS);
    sh.appendRow([Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss'), u.email, u.role, u.func_id || '', via]);
    if (sh.getLastRow() > ACCESOS_MAX + 500) sh.deleteRows(2, sh.getLastRow() - ACCESOS_MAX - 1); // conserva los últimos ACCESOS_MAX
  } catch (e) { console.error('acceso', e); }
}
/** Si un administrador lo pide (`accesos: true`), agrega a la respuesta los últimos 300 ingresos (más recientes primero). */
function conAccesos_(res, req, u) {
  if (!req.accesos || u.role !== 'admin' || !res || !res.ok) return res;
  try {
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('accesos'), n = sh ? sh.getLastRow() - 1 : 0, out = [];
    if (n > 0) { var v = sh.getRange(Math.max(2, sh.getLastRow() - 299), 1, Math.min(n, 300), ACCESOS_COLS.length).getDisplayValues(); for (var i = v.length - 1; i >= 0; i--) out.push(v[i]); }
    res.accesos = out;
  } catch (e) { res.accesos = []; }
  return res;
}

// ---------- respaldo automático ----------
// Cada 2 días se guarda una copia completa de la Hoja en la carpeta "SIG-UTP Respaldos" (junto a la base) y se conservan
// las últimas 15. Se hace al abrir la app y, si se ejecutó instalarRespaldo(), también con una tarea diaria de Apps Script.
var RESPALDO_CADA_MS = 2 * 24 * 3600 * 1000, RESPALDOS_MAX = 15, CARPETA_RESPALDOS = 'SIG-UTP Respaldos';
function respaldar_(forzar) {
  var p = PropertiesService.getScriptProperties(), vence = function () { return Date.now() - (Number(p.getProperty('RESPALDO')) || 0) >= RESPALDO_CADA_MS - 3600000; };
  if (!forzar && !vence()) return false;
  var lock = LockService.getScriptLock(); if (!lock.tryLock(2000)) return false;
  try {
    if (!forzar && !vence()) return false; // otra ejecución ya lo hizo
    var ss = SpreadsheetApp.getActiveSpreadsheet(), f = DriveApp.getFileById(ss.getId()), ps = f.getParents(), padre = ps.hasNext() ? ps.next() : DriveApp.getRootFolder();
    var it = padre.getFoldersByName(CARPETA_RESPALDOS), dir = it.hasNext() ? it.next() : padre.createFolder(CARPETA_RESPALDOS);
    f.makeCopy(ss.getName() + ' · respaldo ' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH.mm'), dir);
    p.setProperty('RESPALDO', String(Date.now()));
    var copias = [], fs = dir.getFiles(); while (fs.hasNext()) copias.push(fs.next());
    copias.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
    copias.slice(RESPALDOS_MAX).forEach(function (x) { x.setTrashed(true); }); // a la papelera: se puede recuperar 30 días
    return true;
  } finally { lock.releaseLock(); }
}
/** Ejecutar UNA vez desde el editor: crea la tarea diaria (copia cada 2 días aunque nadie abra la app) y hace la primera copia. */
function instalarRespaldo() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === 'respaldoAutomatico') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('respaldoAutomatico').timeBased().everyDays(1).atHour(3).create();
  respaldar_(true);
}
function respaldoAutomatico() { respaldar_(false); }
/** Copia inmediata (por ejemplo, antes de un cambio grande). */
function respaldarAhora() { respaldar_(true); }

function doPost(e) {
  try {
    var req = JSON.parse(e.postData.contents || '{}');
    var u = autenticar_(req.token);
    if (!u.ok) return json_(u);
    registrarAcceso_(u, 'GitHub Pages');
    return json_(conAccesos_(procesar_(req, u), req, u));
  } catch (err) {
    console.error(err);
    return json_({ ok: false, code: 500, error: 'Error interno del servidor.' });
  }
}

/** Valida permisos y aplica los cambios (común a doPost con token y a api() con sesión de Google). */
function procesar_(req, u) {
  var ops = req.ops || [];
  if (ops.length > MAX_OPS) return { ok: false, code: 413, error: 'Demasiados cambios en una sola petición.' };
  if (ops.length && u.role === 'lector') return { ok: false, code: 403, error: 'Tu cuenta es de solo lectura.' };
  if (ops.length && u.role === 'docente') { // docentes: solo sus propias reservas de espacios
    if (!u.func_id) return { ok: false, code: 403, error: 'Tu cuenta aún no está vinculada a la nómina. Pide a UTP que agregue tu correo.' };
    if (ops.length > 10) return { ok: false, code: 413, error: 'Demasiados cambios en una sola petición.' };
    for (var d = 0; d < ops.length; d++) if (ops[d].t !== 'reservas' && ops[d].t !== 'solicitudes') return { ok: false, code: 403, error: 'Tu cuenta solo puede pedir espacios y solicitar permisos.' };
  }
  if (req.subir) return subirArchivo_(req.subir, u);
  for (var i = 0; i < ops.length; i++) {
    if (!TABLAS[ops[i].t] || typeof ops[i].id !== 'string' || !ops[i].id) return { ok: false, code: 400, error: 'Operación inválida.' };
    if (SOLO_ADMIN[ops[i].t] && u.role !== 'admin' && !(ops[i].t === 'semanas' && !ops[i].del))
      return { ok: false, code: 403, error: 'Solo un administrador puede modificar la configuración (' + ops[i].t + ').' };
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var bad = validarReservas_(ops, u) || validarSolicitudes_(ops, u); if (bad) return bad;
    return sincronizar_(ops, Number(req.since) || 0, u);
  }
  finally { lock.releaseLock(); }
}

/** Reservas: un docente solo crea o borra las suyas (func_id forzado a su ficha) y nunca se acepta una que se traslape con otra del mismo espacio.
 * La validación de traslape corre solo en cambios pequeños (el administrador puede cargar un historial completo de una vez). */
function validarReservas_(ops, u) {
  var rs = ops.filter(function (o) { return o.t === 'reservas'; }); if (!rs.length) return null;
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJAS.reservas); if (!sh) return null;
  var vals = sh.getDataRange().getDisplayValues(), h = vals[0], col = {}; h.forEach(function (x, i) { col[x] = i; });
  var ex = {}, lista = [];
  for (var r = 1; r < vals.length; r++) { var f = vals[r]; if (!f[col.id] || (col._del != null && f[col._del])) continue; var it = { id: f[col.id], fecha: f[col.fecha], ini: f[col.ini], fin: f[col.fin], esp: f[col.espacio_id], fid: f[col.func_id], quien: f[col.responsable] }; ex[it.id] = it; lista.push(it); }
  var mins = function (t) { var m = /^(\d{1,2}):(\d{2})/.exec(String(t || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
  var nuevas = [];
  for (var i = 0; i < rs.length; i++) {
    var o = rs[i], viejo = ex[o.id];
    if (u.role === 'docente') {
      if (viejo && viejo.fid !== u.func_id) return { ok: false, code: 403, error: 'Solo puedes modificar tus propias reservas.' };
      if (!o.del) { var row = o.row || {}; row.func_id = u.func_id; row.origen = 'SIG-UTP'; o.row = row; }
    }
    if (o.del || ops.length > 20) continue;
    var w = o.row || {}, a = mins(w.ini), b = mins(w.fin);
    if (!/^\d{4}-\d\d-\d\d$/.test(String(w.fecha || '')) || !(a >= 0) || !(b > a) || !w.espacio_id) return { ok: false, code: 400, error: 'La reserva necesita fecha, espacio y un horario válido.' };
    if (u.role === 'docente' && w.fecha < Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd')) return { ok: false, code: 400, error: 'No se pueden pedir espacios en fechas pasadas.' };
    nuevas.push({ id: o.id, fecha: w.fecha, a: a, b: b, esp: w.espacio_id });
  }
  for (var n = 0; n < nuevas.length; n++) {
    var x = nuevas[n], todas = lista.map(function (e) { return { id: e.id, fecha: e.fecha, a: mins(e.ini), b: mins(e.fin), esp: e.esp, quien: e.quien }; }).concat(nuevas.slice(0, n));
    for (var k = 0; k < todas.length; k++) { var y = todas[k]; if (y.id !== x.id && y.fecha === x.fecha && y.esp === x.esp && y.a < x.b && y.b > x.a)
      return { ok: false, code: 409, error: 'Ese espacio ya está reservado de ' + Math.floor(y.a / 60) + ':' + ('0' + y.a % 60).slice(-2) + ' a ' + Math.floor(y.b / 60) + ':' + ('0' + y.b % 60).slice(-2) + (y.quien ? ' (' + y.quien + ')' : '') + '. Elige otro horario.' }; }
  }
  return null;
}

/** Solicitudes: el docente solo crea, edita o retira las suyas mientras estén pendientes; nunca puede aprobarlas. */
function validarSolicitudes_(ops, u) {
  if (u.role !== 'docente') return null;
  var ss = ops.filter(function (o) { return o.t === 'solicitudes'; }); if (!ss.length) return null;
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(HOJAS.solicitudes), ex = {};
  if (sh && sh.getLastRow() > 1) { var vals = sh.getDataRange().getDisplayValues(), col = {}; vals[0].forEach(function (x, i) { col[x] = i; });
    for (var r = 1; r < vals.length; r++) if (vals[r][col.id]) ex[vals[r][col.id]] = { fid: vals[r][col.func_id], estado: vals[r][col.estado] }; }
  for (var i = 0; i < ss.length; i++) {
    var o = ss[i], viejo = ex[o.id];
    if (viejo && viejo.fid !== u.func_id) return { ok: false, code: 403, error: 'Solo puedes modificar tus propias solicitudes.' };
    if (viejo && viejo.estado && viejo.estado !== 'PENDIENTE') return { ok: false, code: 409, error: 'Esa solicitud ya fue revisada por UTP: no se puede cambiar.' };
    if (!o.del) { var w = o.row || {}; w.func_id = u.func_id; w.estado = 'PENDIENTE'; w.respuesta = ''; w.aus_id = ''; w.resuelto = ''; o.row = w;
      if (!/^\d{4}-\d\d-\d\d$/.test(String(w.fecha || ''))) return { ok: false, code: 400, error: 'La solicitud necesita una fecha válida.' }; }
  }
  return null;
}

/** Material para los reemplazos: guarda el archivo en la carpeta «SIG-UTP Materiales» (junto a la Hoja) y devuelve su enlace. */
var MAX_ARCHIVO = 10 * 1024 * 1024, CARPETA_MATERIALES = 'SIG-UTP Materiales';
function subirArchivo_(a, u) {
  if (u.role === 'lector' || (u.role === 'docente' && !u.func_id)) return { ok: false, code: 403, error: 'Tu cuenta no puede subir archivos.' };
  var nombre = String(a.nombre || 'material').replace(/[\\/:*?"<>|]/g, '_').slice(0, 120), datos = String(a.datos || '');
  if (!datos || datos.length > MAX_ARCHIVO * 1.4) return { ok: false, code: 413, error: 'El archivo supera los 10 MB.' };
  var ss = SpreadsheetApp.getActiveSpreadsheet(), ps = DriveApp.getFileById(ss.getId()).getParents(), padre = ps.hasNext() ? ps.next() : DriveApp.getRootFolder();
  var it = padre.getFoldersByName(CARPETA_MATERIALES), dir = it.hasNext() ? it.next() : padre.createFolder(CARPETA_MATERIALES);
  var blob = Utilities.newBlob(Utilities.base64Decode(datos), String(a.tipo || 'application/octet-stream'), (u.func_id ? u.func_id + ' · ' : '') + nombre);
  var f = dir.createFile(blob);
  try { f.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { try { f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e2) { } }
  return { ok: true, archivo: { nombre: nombre, url: f.getUrl() } };
}

function sincronizar_(ops, since, u) {
  var props = PropertiesService.getScriptProperties();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (cambioExterno_(ss, props)) { // edición fuera de la app: se avisa a todas las apps con un nuevo número EXTERNO
    try { completarManuales_(ss, Number(props.getProperty('REV')) || 0); } catch (e) { console.error('completarManuales_: ' + e); }
    props.setProperties({ EXTERNO: String((Number(props.getProperty('EXTERNO')) || 0) + 1), ULTIMA: String(Date.now()) });
  }
  var all = props.getProperties();
  var rev = Number(all.REV) || 0, desde = since > 0 ? since : -1; // descarga completa: incluye filas escritas a mano (sin _rev)
  var porTabla = {};
  ops.forEach(function (o) { (porTabla[o.t] = porTabla[o.t] || []).push(o); });
  var nuevas = {};
  if (ops.length) rev++;
  var changes = {};
  Object.keys(TABLAS).forEach(function (t) {
    if (u.role === 'docente' && DOCENTE_NO[t]) return; // los docentes no reciben planeación interna
    var tocada = porTabla[t], trev = Number(all['REV_' + t]) || 0;
    if (!tocada && trev <= since && since > 0) return; // sin novedades: no se lee la hoja
    var sh = ss.getSheetByName(HOJAS[t]);
    if (tocada) { // tabla o columnas nuevas (p. ej. 14_Solicitudes, orden de espacios): se crean antes de escribir para no perder datos
      var h0 = sh && sh.getLastRow() ? sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getDisplayValues()[0] : [];
      if (!sh || TABLAS[t].concat(META).some(function (c) { return h0.indexOf(c) < 0; })) sh = hoja_(ss, HOJAS[t], TABLAS[t].concat(META));
    }
    if (!sh) return;
    var vals = sh.getDataRange().getDisplayValues();
    var head = vals[0], col = {};
    head.forEach(function (h, i) { col[h] = i; });
    if (tocada) {
      var fila = {};
      for (var r = 1; r < vals.length; r++) fila[vals[r][col.id]] = r;
      tocada.forEach(function (o) {
        var r = fila[o.id];
        if (r == null) { if (o.del) return; r = vals.length; fila[o.id] = r; vals.push(head.map(function () { return ''; })); vals[r][col.id] = o.id; }
        if (o.del) { vals[r][col._del] = '1'; }
        else {
          TABLAS[t].forEach(function (c) { if (c !== 'id' && o.row && o.row[c] !== undefined) vals[r][col[c]] = limpiar_(o.row[c]); });
          vals[r][col._del] = '';
        }
        vals[r][col._rev] = String(rev); vals[r][col._por] = u.email;
      });
      if (sh.getMaxRows() < vals.length) sh.insertRowsAfter(sh.getMaxRows(), vals.length - sh.getMaxRows());
      // getDisplayValues oculta el apóstrofo protector: se vuelve a sanear todo antes de escribir.
      for (var w = 1; w < vals.length; w++) for (var z = 0; z < head.length; z++) vals[w][z] = limpiar_(vals[w][z]);
      sh.getRange(1, 1, vals.length, head.length).setNumberFormat('@').setValues(vals);
      nuevas['REV_' + t] = String(rev);
    }
    var out = [];
    for (var k = 1; k < vals.length; k++) {
      var rr = Number(vals[k][col._rev]) || 0;
      if (rr <= desde || !vals[k][col.id]) continue;
      var obj = {}, cols = u.role === 'docente' && DOCENTE_COLS[t] ? DOCENTE_COLS[t] : TABLAS[t];
      cols.forEach(function (c) { var v = vals[k][col[c]]; if (v !== '' && v != null) obj[c] = v.charAt(0) === "'" ? v.slice(1) : v; });
      if (u.role === 'docente' && t === 'solicitudes' && vals[k][col.func_id] !== u.func_id) continue; // solo las propias
      if (u.role === 'docente' && t === 'ausencias' && String(vals[k][col.cobertura] || '').indexOf(':"' + u.func_id + '"') < 0) { // solo los reemplazos que le tocan a esta persona
        if (since > 0) out.push({ id: obj.id, _del: 1 }); continue; }
      if (vals[k][col._del]) { if (since === 0) continue; obj._del = 1; }
      out.push(obj);
    }
    if (out.length) changes[t] = out;
  });
  if (ops.length) { SpreadsheetApp.flush(); nuevas.REV = String(rev); nuevas.ULTIMA = String(Date.now()); props.setProperties(nuevas); }
  return { ok: true, rev: rev, externo: Number(all.EXTERNO) || 0, respaldo: Number(all.RESPALDO) || 0, role: u.role, email: u.email, yo: u.func_id || '', changes: changes };
}

/** Texto plano acotado; neutraliza valores que Sheets interpretaría como fórmula. */
function limpiar_(v) {
  if (v == null) return '';
  var s = String(v).slice(0, MAX_CELDA);
  return /^[=+@]/.test(s) ? "'" + s : s;
}

function autenticar_(token) {
  if (!token || typeof token !== 'string' || token.length > 4096) return { ok: false, code: 401, error: 'Inicia sesión con tu cuenta Google.' };
  var cache = CacheService.getScriptCache();
  var key = 'tok_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token));
  var email = cache.get(key);
  if (!email) {
    var res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(token), { muteHttpExceptions: true });
    if (res.getResponseCode() !== 200) return { ok: false, code: 401, error: 'Sesión expirada. Vuelve a iniciar sesión.' };
    var c = JSON.parse(res.getContentText());
    var cid = PropertiesService.getScriptProperties().getProperty('GOOGLE_CLIENT_ID');
    if (c.aud !== cid || (c.iss !== 'accounts.google.com' && c.iss !== 'https://accounts.google.com') ||
      String(c.email_verified) !== 'true' || Number(c.exp) * 1000 < Date.now())
      return { ok: false, code: 401, error: 'Credencial no válida para esta aplicación.' };
    email = String(c.email).toLowerCase();
    cache.put(key, email, Math.max(1, Math.min(600, Number(c.exp) - Math.floor(Date.now() / 1000))));
  }
  var us = usuarioDe_(email);
  if (!us.role) return { ok: false, code: 403, error: 'La cuenta ' + email + ' no está autorizada. Pide acceso a la Jefatura de UTP.' };
  return { ok: true, email: email, role: us.role, func_id: us.func_id };
}
/** Rol y ficha de una cuenta. Roles: admin, editor, lector (hoja `usuarios`) y docente. Un correo que no está en `usuarios` pero sí en
 * la nómina (columna email de 04_Funcionarios) entra como docente: ve su semana/día y pide espacios. Los cambios de permisos tardan 2 minutos. */
function usuarioDe_(email) {
  var cache = CacheService.getScriptCache(), k = 'usr_' + email, c = cache.get(k);
  if (c != null) return JSON.parse(c);
  var ss = SpreadsheetApp.getActiveSpreadsheet(), r = '', fid = '', vals = ss.getSheetByName('usuarios').getDataRange().getDisplayValues(), h = vals[0], ic = h.indexOf('func_id');
  for (var i = 1; i < vals.length; i++) if (String(vals[i][0]).trim().toLowerCase() === email) { r = String(vals[i][1]).trim().toLowerCase(); fid = ic >= 0 ? String(vals[i][ic]).trim() : ''; break; }
  if (['admin', 'editor', 'lector', 'docente'].indexOf(r) < 0) r = '';
  if (fid.indexOf('@') > 0) fid = persona_(fid, correos_(ss)); // en `usuarios` la ficha puede escribirse con el correo
  var sf = ss.getSheetByName(HOJAS.funcionarios);
  if (sf && (!r || (r === 'docente' && !fid))) { // nómina: correo → ficha
    var fv = sf.getDataRange().getDisplayValues(), fh = fv[0], ie = fh.indexOf('email'), ii = fh.indexOf('id'), id = fh.indexOf('_del');
    if (ie >= 0) for (var n = 1; n < fv.length; n++) if (!(id >= 0 && fv[n][id]) && String(fv[n][ie]).trim().toLowerCase() === email) { fid = fv[n][ii]; if (!r) r = 'docente'; break; }
  }
  var o = { role: r, func_id: fid };
  cache.put(k, JSON.stringify(o), 120);
  return o;
}
function rol_(email) { return usuarioDe_(email).role; }

/** Mantenimiento opcional: elimina físicamente las filas borradas (ejecutar a fin de semestre). */
function purgarEliminados() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABLAS).forEach(function (t) {
    var sh = ss.getSheetByName(HOJAS[t]), vals = sh.getDataRange().getDisplayValues(), d = vals[0].indexOf('_del');
    for (var r = vals.length - 1; r >= 1; r--) if (vals[r][d]) sh.deleteRow(r + 1);
  });
}

function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
