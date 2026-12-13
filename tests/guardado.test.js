// Pruebas unitarias y de integración (Node sin navegador) del sistema de guardado verificado.
// Carga el backend real (apps-script/Code.gs) y el almacén real (js/store.js).
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');

function crearBackend() {
  const sheets = {}, props = {}, cache = {}, respaldos = [];
  let usuarioGAS = 'admin@colegio.test';
  let ahora = 1790000000000;
  let actualizado = ahora;
  let hookPostSetValues = null;

  function Sheet(name) { this.name = name; this.d = []; }
  Sheet.prototype = {
    getName() { return this.name; },
    getLastRow() { return this.d.length; },
    getLastColumn() { return this.d[0] ? this.d[0].length : 0; },
    getMaxRows() { return Math.max(this.d.length, 1000); },
    getMaxColumns() { return 26; },
    setFrozenRows() { },
    insertRowsAfter() { },
    insertColumnsAfter() { },
    appendRow(r) { this.d.push(r.map(String)); actualizado = ahora; },
    deleteRow(n) { this.d.splice(n - 1, 1); actualizado = ahora; },
    clearContents() { this.d = []; },
    getDataRange() { return this.getRange(1, 1, this.d.length, this.getLastColumn()); },
    getRange(r, c, nr, nc) {
      const s = this;
      return {
        setFontWeight() { return this; },
        setNumberFormat() { return this; },
        setValues(v) {
          if (v.length !== nr) throw new Error('Filas datos (' + v.length + ') != rango (' + nr + ')');
          for (let i = 0; i < v.length; i++) if (v[i].length !== nc) throw new Error('Columnas datos (' + v[i].length + ') != rango (' + nc + ')');
          actualizado = ahora;
          for (let i = 0; i < v.length; i++) {
            s.d[r - 1 + i] = s.d[r - 1 + i] || [];
            for (let j = 0; j < v[i].length; j++) {
              const x = String(v[i][j]);
              if (/^[=+]/.test(x)) throw new Error('FORMULA SIN SANEAR: ' + x);
              s.d[r - 1 + i][c - 1 + j] = x.replace(/^'/, '');
            }
          }
          if (hookPostSetValues) hookPostSetValues(s);
          return this;
        },
        getDisplayValues() {
          const o = [];
          for (let i = 0; i < nr; i++) {
            const row = [];
            for (let j = 0; j < nc; j++) row.push((s.d[r - 1 + i] || [])[c - 1 + j] || '');
            o.push(row);
          }
          return o;
        },
        getSheet() { return s; },
        getRow() { return r; },
        getNumRows() { return nr; }
      };
    }
  };

  const ss = {
    getId: () => 'hoja-prueba',
    getName: () => 'Gestión-BD Prueba',
    getSheetByName: n => sheets[n] || null,
    getSheets: () => Object.values(sheets),
    insertSheet: n => sheets[n] = new Sheet(n),
    deleteSheet: sh => { delete sheets[sh.getName()]; }
  };

  const sandbox = {
    console, JSON, Math, String, Number, Object, Array, Infinity, encodeURIComponent,
    Date: class extends Date { constructor(...a) { super(...(a.length ? a : [ahora])); } static now() { return ahora; } },
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, flush() { } },
    HtmlService: {},
    DriveApp: {
      getFileById: () => ({
        getLastUpdated: () => new Date(actualizado),
        getParents: () => ({ hasNext: () => false }),
        makeCopy: n => { respaldos.push({ n, c: ahora }); }
      }),
      Access: { DOMAIN_WITH_LINK: 'd', ANYONE_WITH_LINK: 'a' },
      Permission: { VIEW: 'v' },
      getRootFolder: () => ({
        getFoldersByName: () => ({ hasNext: () => false }),
        createFolder: () => ({ getFiles: () => ({ hasNext: () => false }) })
      })
    },
    Session: {
      getScriptTimeZone: () => 'America/Santiago',
      getEffectiveUser: () => ({ getEmail: () => 'admin@colegio.test' }),
      getActiveUser: () => ({ getEmail: () => usuarioGAS })
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: k => props[k] ?? null,
        setProperty: (k, v) => { props[k] = v; },
        getProperties: () => ({ ...props }),
        setProperties: o => Object.assign(props, o)
      })
    },
    CacheService: {
      getScriptCache: () => ({
        get: k => cache[k] ?? null,
        put: (k, v) => { cache[k] = v; }
      })
    },
    LockService: { getScriptLock: () => ({ waitLock() { }, tryLock: () => true, releaseLock() { } }) },
    Utilities: {
      getUuid: () => crypto.randomUUID(),
      newBlob: (bytes, tipo, nombre) => ({ bytes, tipo, nombre }),
      base64Decode: b => [...Buffer.from(b, 'base64')],
      formatDate: (d, tz, f) => /HH/.test(f || '') ? new Date(d).toISOString().slice(0, 16) : new Date(d).toISOString().slice(0, 10),
      DigestAlgorithm: { SHA_256: 1 },
      computeDigest: (a, s) => [...crypto.createHash('sha256').update(s).digest()],
      base64EncodeWebSafe: b => Buffer.from(b).toString('base64url')
    },
    UrlFetchApp: { fetch: () => ({ getResponseCode: () => 200, getContentText: () => '{}' }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ t, setMimeType() { return this; } }) },
    Logger: { log() { } }
  };

  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'apps-script/Code.gs'), 'utf8'), sandbox);
  sandbox.instalar();
  sheets.usuarios.appendRow(['editor@colegio.test', 'editor', 'Editor Prueba', '']);
  sheets.usuarios.appendRow(['docente@colegio.test', 'docente', 'Docente Prueba', 'F1']);
  sheets['04_Funcionarios'].appendRow(['F1', 'Docente', 'Prueba', 'Docente', 'Lenguaje', 'Docente', '44', '30', '14', '05-10', 'docente@colegio.test', '', '', '1', '', '']);

  return {
    sandbox, sheets, props, cache, respaldos,
    setUser: e => { usuarioGAS = e; },
    setNow: t => { ahora = t; },
    advanceNow: ms => { ahora += ms; },
    setActualizado: t => { actualizado = t; },
    setHookPostSetValues: fn => { hookPostSetValues = fn; },
    clearCache: () => { for (const k of Object.keys(cache)) delete cache[k]; }
  };
}

function crearMockLS(backing = new Map()) {
  let throwOnSet = false;
  return {
    backing,
    setThrow: v => { throwOnSet = v; },
    api: {
      getItem: k => backing.has(k) ? backing.get(k) : null,
      setItem: (k, v) => { if (throwOnSet) throw new Error('QuotaExceededError'); backing.set(k, String(v)); },
      removeItem: k => backing.delete(k),
      get length() { return backing.size; },
      key: i => [...backing.keys()][i] ?? null
    }
  };
}

let seqMod = 0;
async function montarStore({ backend, lsMock, handler, cfg = {} }) {
  const winListeners = {}, docListeners = {};
  const lsObj = lsMock || crearMockLS();

  const winObj = {
    SIG_CONFIG: { API_URL: '', GOOGLE_CLIENT_ID: '', ANIO: 2026, DEBOUNCE_MS: 5, SYNC_TIMEOUT_MS: 500, ...cfg },
    google: {
      script: {
        run: {
          withSuccessHandler(ok) {
            return {
              withFailureHandler(no) {
                return {
                  api(cuerpo) {
                    const run = () => {
                      if (handler) return handler(cuerpo, ok, no);
                      Promise.resolve().then(() => ok(backend.sandbox.api(cuerpo)));
                    };
                    run();
                  }
                };
              }
            };
          }
        }
      }
    },
    addEventListener: (t, f) => { (winListeners[t] = winListeners[t] || []).push(f); },
    dispatchEvent: (t, ev) => { for (const f of (winListeners[t] || [])) f(ev); }
  };

  Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
  globalThis.window = winObj;
  globalThis.SIG_CONFIG = winObj.SIG_CONFIG;
  globalThis.google = winObj.google;
  globalThis.localStorage = lsObj.api;
  globalThis.sessionStorage = { getItem: () => null, setItem() { }, removeItem() { } };
  globalThis.location = { reload() { }, hash: '', protocol: 'http:' };
  globalThis.document = {
    hidden: false,
    addEventListener: (t, f) => { (docListeners[t] = docListeners[t] || []).push(f); }
  };

  const url = `file://${path.join(ROOT, 'js/store.js')}?t=${++seqMod}_${Date.now()}`;
  const S = await import(url);
  S.cargarLocal();
  return { S, lsMock: lsObj, winObj, winListeners, docListeners };
}

(async () => {
  // 1. Guardado verificado normal en modo GAS
  {
    const B = crearBackend();
    const { S } = await montarStore({ backend: B });
    let guardadoEvt = null;
    S.onGuardado(g => { guardadoEvt = g; });
    await S.sincronizar();
    assert.equal(S.estado.sync, 'ok');
    assert.equal(S.estado.verificado, true);
    S.put('eventos', { id: 'EV-1', fecha: '2026-12-15', titulo: 'Acto cívico', hora: '09:00', mensual: 'SI', seccion: 'ESTUDIANTES' });
    assert.equal(S.pendientes(), 1);
    assert.equal(S.estado.sync, 'pendiente');
    await S.sincronizar();
    assert.equal(S.pendientes(), 0);
    assert.equal(S.estado.sync, 'ok');
    assert.equal(S.estado.verificado, true);
    assert(guardadoEvt && guardadoEvt.count === 1 && guardadoEvt.verificado === true);
    assert.equal(S.historialGuardados().length, 1);
    assert(B.sheets['02_Eventos_Calendario'].d.some(r => r[0] === 'EV-1' && r[2] === 'Acto cívico'));
    console.log('✓ 1. Guardado verificado post-escritura con ack y historial');
  }

  // 2. Fallo silencioso de escritura al releer la Hoja -> code 500, no avanza REV, op se conserva y reintento posterior guarda
  {
    const B = crearBackend();
    const { S } = await montarStore({ backend: B });
    await S.sincronizar();
    const revAntes = B.props.REV;
    let corrupto = true;
    B.setHookPostSetValues(sh => {
      if (corrupto && sh.getName() === '02_Eventos_Calendario') {
        const colT = sh.d[0].indexOf('titulo');
        sh.d[sh.d.length - 1][colT] = 'VALOR_PERDIDO';
        corrupto = false;
      }
    });
    S.put('eventos', { id: 'EV-2', fecha: '2026-12-16', titulo: 'Jornada', mensual: 'NO', seccion: 'UTP' });
    await S.sincronizar();
    assert.equal(S.estado.sync, 'error');
    assert(/no confirmó/.test(S.estado.error));
    assert.equal(S.pendientes(), 1, 'op no confirmado debe seguir en outbox');
    assert.equal(B.props.REV, revAntes, 'REV no debe avanzar si falla verificación');

    await S.sincronizar();
    assert.equal(S.pendientes(), 0);
    assert.equal(S.estado.sync, 'ok');
    assert(B.sheets['02_Eventos_Calendario'].d.some(r => r[0] === 'EV-2' && r[2] === 'Jornada'));
    console.log('✓ 2. Fallo silencioso de Sheets detectado, outbox conservado y recuperado');
  }

  // 3. Edición concurrente del mismo ID mientras un guardado está en vuelo
  {
    const B = crearBackend();
    let resolveInFlight = null;
    let bloquearSiguiente = false;
    const { S } = await montarStore({
      backend: B,
      handler(cuerpo, ok) {
        const req = JSON.parse(cuerpo);
        if (bloquearSiguiente && req.ops && req.ops.length) {
          bloquearSiguiente = false;
          const resp = B.sandbox.api(cuerpo);
          resolveInFlight = () => ok(resp);
          return;
        }
        Promise.resolve().then(() => ok(B.sandbox.api(cuerpo)));
      }
    });
    await S.sincronizar();
    S.put('eventos', { id: 'EV-CONC', fecha: '2026-12-17', titulo: 'Versión 1', seccion: 'ESTUDIANTES' });
    bloquearSiguiente = true;
    const syncProm = S.sincronizar();
    await new Promise(r => setTimeout(r, 15));
    // Usuario edita el mismo evento mientras op1 sigue en vuelo
    S.put('eventos', { id: 'EV-CONC', fecha: '2026-12-17', titulo: 'Versión 2', seccion: 'ESTUDIANTES' });
    assert.equal(S.get('eventos', 'EV-CONC').titulo, 'Versión 2');
    resolveInFlight();
    await syncProm;
    assert.equal(S.pendientes(), 0);
    assert.equal(S.get('eventos', 'EV-CONC').titulo, 'Versión 2', 'no debe pisarse con Versión 1');
    assert(B.sheets['02_Eventos_Calendario'].d.some(r => r[0] === 'EV-CONC' && r[2] === 'Versión 2'));
    console.log('✓ 3. Edición concurrente del mismo ID protegida por opId único');
  }

  // 4. Timeout de google.script.run libera syncing y reintento posterior guarda
  {
    const B = crearBackend();
    let colgar = false;
    const { S } = await montarStore({
      backend: B,
      cfg: { SYNC_TIMEOUT_MS: 80, DEBOUNCE_MS: 10000 },
      handler(cuerpo, ok) {
        if (colgar) return; // nunca responde
        Promise.resolve().then(() => ok(B.sandbox.api(cuerpo)));
      }
    });
    await S.sincronizar();
    S.put('eventos', { id: 'EV-TO', fecha: '2026-12-18', titulo: 'Con timeout', seccion: 'UTP' });
    colgar = true;
    await S.sincronizar();
    assert.equal(S.estado.sync, 'error');
    assert(/tardó demasiado/.test(S.estado.error));
    assert.equal(S.pendientes(), 1);
    colgar = false;
    await S.sincronizar();
    assert.equal(S.pendientes(), 0);
    assert.equal(S.estado.sync, 'ok');
    assert(B.sheets['02_Eventos_Calendario'].d.some(r => r[0] === 'EV-TO'));
    console.log('✓ 4. Timeout en Apps Script libera lock/syncing y conserva outbox');
  }

  // 5 & 6. Rechazo parcial en lote (bisección salva los válidos y pone en cuarentena solo el rechazado; reintento y descarte)
  {
    const B = crearBackend();
    const { S } = await montarStore({ backend: B, cfg: { DEBOUNCE_MS: 10000 } });
    await S.sincronizar();
    // Reserva ocupada previa en el servidor
    B.sandbox.api(JSON.stringify({
      since: 0,
      ops: [{ opId: 'pre', t: 'reservas', id: 'RS-OCUP', row: { fecha: '2026-12-20', ini: '09:00', fin: '10:00', espacio_id: 'SALA-1', actividad: 'Ocupada' } }]
    }));
    S.put('eventos', { id: 'EV-B1', fecha: '2026-12-20', titulo: 'Válido 1', seccion: 'ESTUDIANTES' });
    S.put('eventos', { id: 'EV-B2', fecha: '2026-12-20', titulo: 'Válido 2', seccion: 'ESTUDIANTES' });
    S.put('reservas', { id: 'RS-CHOCA', fecha: '2026-12-20', ini: '09:15', fin: '09:45', espacio_id: 'SALA-1', actividad: 'Choque' });
    S.put('eventos', { id: 'EV-B3', fecha: '2026-12-20', titulo: 'Válido 3', seccion: 'UTP' });
    S.put('eventos', { id: 'EV-B4', fecha: '2026-12-20', titulo: 'Válido 4', seccion: 'PIE' });
    assert.equal(S.pendientes(), 5);
    await S.sincronizar();
    assert.equal(S.pendientes(), 0);
    assert.equal(S.cambiosRechazados().length, 1);
    assert.equal(S.cambiosRechazados()[0].op.id, 'RS-CHOCA');
    assert.equal(S.cambiosRechazados()[0].code, 409);
    assert.equal(S.estado.sync, 'error');
    for (const id of ['EV-B1', 'EV-B2', 'EV-B3', 'EV-B4']) {
      assert(B.sheets['02_Eventos_Calendario'].d.some(r => r[0] === id), 'debe haberse guardado ' + id);
    }
    const respJson = JSON.parse(S.respaldoPendienteJSON());
    assert.equal(respJson.rechazados.length, 1);

    // Liberamos el conflicto en la Hoja y reintentamos el op en cuarentena
    B.sandbox.api(JSON.stringify({ since: 0, ops: [{ opId: 'del-pre', t: 'reservas', id: 'RS-OCUP', del: 1 }] }));
    S.reintentarRechazado(S.cambiosRechazados()[0].op.opId);
    await new Promise(r => setTimeout(r, 30));
    assert.equal(S.cambiosRechazados().length, 0);
    assert.equal(S.pendientes(), 0);
    assert.equal(S.estado.sync, 'ok');
    assert(B.sheets['12_Reservas'].d.some(r => r[0] === 'RS-CHOCA'));

    // Descarte de rechazado
    B.setUser('docente@colegio.test');
    S.put('reservas', { id: 'RS-MALA', fecha: '2020-01-01', ini: '09:00', fin: '10:00', espacio_id: 'SALA-1' });
    await S.sincronizar();
    assert.equal(S.cambiosRechazados().length, 1);
    S.descartarRechazado();
    assert.equal(S.cambiosRechazados().length, 0);
    assert.equal(S.estado.sync, 'ok');
    console.log('✓ 5 & 6. Bisección salvó los 4 eventos válidos y aisló/reintentó/descartó el rechazo');
  }

  // 7. Seguridad multi-pestaña (mergeOutbox + storage event)
  {
    const B = crearBackend();
    const sharedMap = new Map();
    const ls1 = crearMockLS(sharedMap);
    const { S: S1 } = await montarStore({ backend: B, lsMock: ls1, cfg: { DEBOUNCE_MS: 10000 } });
    await S1.sincronizar();

    const ls2 = crearMockLS(sharedMap);
    const { S: S2, winObj: win2 } = await montarStore({ backend: B, lsMock: ls2, cfg: { DEBOUNCE_MS: 10000 } });
    S1.put('eventos', { id: 'EV-T1', fecha: '2026-12-21', titulo: 'De pestaña 1', seccion: 'UTP' });
    // Antes de que pestaña 2 reciba evento storage, pestaña 2 también escribe
    S2.put('eventos', { id: 'EV-T2', fecha: '2026-12-21', titulo: 'De pestaña 2', seccion: 'UTP' });
    const rawOut = JSON.parse(sharedMap.get('sigutp:outbox'));
    assert.equal(rawOut.length, 2, 'ambos cambios deben convivir en localStorage: ' + rawOut.map(x => x.id));
    win2.dispatchEvent('storage', { key: 'sigutp:outbox' });
    assert.equal(S2.pendientes(), 2);
    await S2.sincronizar();
    assert(B.sheets['02_Eventos_Calendario'].d.some(r => r[0] === 'EV-T1'));
    assert(B.sheets['02_Eventos_Calendario'].d.some(r => r[0] === 'EV-T2'));
    console.log('✓ 7. Seguridad multi-pestaña: cambios simultáneos no se sobrescriben');
  }

  // 8. Fallo de localStorage (cuota llena) mantiene op en memoria y sube a la Hoja
  {
    const B = crearBackend();
    const lsFull = crearMockLS();
    const { S } = await montarStore({ backend: B, lsMock: lsFull, cfg: { DEBOUNCE_MS: 10000 } });
    await S.sincronizar();
    lsFull.setThrow(true);
    S.put('eventos', { id: 'EV-LSFULL', fecha: '2026-12-22', titulo: 'Con LS lleno', seccion: 'INFO' });
    assert.equal(S.estado.lsError, true);
    assert.equal(S.pendientes(), 1);
    await S.sincronizar();
    assert.equal(S.pendientes(), 0);
    assert.equal(S.estado.ultimoGuardado.count, 1);
    assert(B.sheets['02_Eventos_Calendario'].d.some(r => r[0] === 'EV-LSFULL'));
    console.log('✓ 8. Fallo de localStorage avisado y cambio subido desde memoria');
  }

  // 9. Compatibilidad hacia atrás cuando Code.gs aún no envía `ack`
  {
    const B = crearBackend();
    let calls = 0;
    const { S } = await montarStore({
      backend: B,
      cfg: { DEBOUNCE_MS: 10000 },
      handler(cuerpo, ok) {
        calls++;
        Promise.resolve().then(() => ok(JSON.stringify({
          ok: true, rev: calls, externo: 1, role: 'admin', email: 'admin@colegio.test', yo: '', changes: {}
        })));
      }
    });
    await S.sincronizar();
    assert.equal(S.estado.verificado, false);
    S.put('eventos', { id: 'EV-OLD', fecha: '2026-12-23', titulo: 'Backend anterior', seccion: 'UTP' });
    await S.sincronizar();
    assert.equal(S.pendientes(), 0);
    assert.equal(S.estado.verificado, false);
    assert.equal(S.estado.sync, 'ok');
    console.log('✓ 9. Compatibilidad transitoria sin ack funciona sin bucles');
  }

  // 10. registrarAcceso_ no dispara falso cambioExterno_; edición real en la Hoja sí lo hace
  {
    const B = crearBackend();
    B.setActualizado(1790000000000);
    B.props.ULTIMA = '1790000000000';
    B.clearCache();
    const r1 = JSON.parse(B.sandbox.api(JSON.stringify({ since: 0, ops: [] })));
    assert.equal(r1.ok, true);
    const extInicial = r1.externo;
    assert(B.sheets.accesos.d.length >= 2, 'acceso registrado');
    // Siguiente llamada sin edición manual: NO debe disparar cambioExterno_
    B.advanceNow(15000);
    const r2 = JSON.parse(B.sandbox.api(JSON.stringify({ since: r1.rev, ops: [] })));
    assert.equal(r2.externo, extInicial, 'registrarAcceso_ no debe disparar falso cambioExterno_');
    // Edición externa real (actualizado > ULTIMA + 10000)
    B.advanceNow(20000);
    B.setActualizado(1790000035000 + 25000);
    const r3 = JSON.parse(B.sandbox.api(JSON.stringify({ since: r2.rev, ops: [] })));
    assert.equal(r3.externo, extInicial + 1, 'edición externa real sí incrementa EXTERNO');
    console.log('✓ 10. registrarAcceso_ no genera falsos EXTERNO; edición externa real sí se detecta');
  }

  // 11. beforeunload previene cierre solo cuando hay pendientes o está sincronizando
  {
    const B = crearBackend();
    let hold = false, release = null;
    const { S, winListeners } = await montarStore({
      backend: B,
      cfg: { DEBOUNCE_MS: 10000 },
      handler(cuerpo, ok) {
        if (hold) { const r = B.sandbox.api(cuerpo); release = () => ok(r); return; }
        Promise.resolve().then(() => ok(B.sandbox.api(cuerpo)));
      }
    });
    const fireUnload = () => {
      let prevented = false;
      const ev = { preventDefault() { prevented = true; }, returnValue: undefined };
      for (const f of (winListeners.beforeunload || [])) f(ev);
      return prevented;
    };
    await S.sincronizar();
    assert.equal(fireUnload(), false, 'limpio no bloquea cierre');
    S.put('eventos', { id: 'EV-BU', fecha: '2026-12-24', titulo: 'Pendiente', seccion: 'UTP' });
    assert.equal(fireUnload(), true, 'con pendiente sí bloquea cierre');
    hold = true;
    const p = S.sincronizar();
    assert.equal(fireUnload(), true, 'sincronizando en vuelo sí bloquea cierre');
    release();
    await p;
    assert.equal(fireUnload(), false, 'al terminar ya no bloquea');
    console.log('✓ 11. Protección beforeunload con pendientes y guardado en vuelo');
  }

  // 12. Contratos existentes de Code.gs (fórmulas saneadas + verificación, patch solicitudes, bloqueo docente 403)
  {
    const B = crearBackend();
    // Fórmula saneada pasa verificación normVerif_
    const rF = JSON.parse(B.sandbox.api(JSON.stringify({
      since: 0,
      ops: [{ opId: 'f1', t: 'eventos', id: 'EV-FORM', row: { fecha: '2026-12-15', titulo: '=IMPORTXML("http://x","//a")', seccion: 'INFO' } }]
    })));
    assert.equal(rF.ok, true);
    assert.equal(rF.verified, true);
    assert.equal(rF.changes.eventos.find(e => e.id === 'EV-FORM').titulo, '=IMPORTXML("http://x","//a")');

    // Patch parcial de solicitudes desde docente luego admin
    B.setUser('docente@colegio.test');
    assert.equal(JSON.parse(B.sandbox.api(JSON.stringify({
      since: 0, ops: [{ opId: 's1', t: 'solicitudes', id: 'SOL-P', row: { fecha: '2026-12-18', tipo: 'ADMINISTRATIVO', materiales: '{}' } }]
    }))).ok, true);
    assert.equal(JSON.parse(B.sandbox.api(JSON.stringify({
      since: 0, ops: [{ opId: 's2', t: 'eventos', id: 'EV-NO', row: { fecha: '2026-12-18', titulo: 'No permitido' } }]
    }))).code, 403);
    B.setUser('admin@colegio.test');
    const rAdm = JSON.parse(B.sandbox.api(JSON.stringify({
      since: 0, ops: [{ opId: 's3', t: 'solicitudes', id: 'SOL-P', row: { estado: 'APROBADA', respuesta: 'Ok' } }]
    })));
    assert.equal(rAdm.ok, true);
    assert.equal(rAdm.verified, true);
    const colEst = B.sheets['14_Solicitudes'].d[0].indexOf('estado');
    const colFec = B.sheets['14_Solicitudes'].d[0].indexOf('fecha');
    const rowSol = B.sheets['14_Solicitudes'].d.find(r => r[0] === 'SOL-P');
    assert.equal(rowSol[colEst], 'APROBADA');
    assert.equal(rowSol[colFec], '2026-12-18', 'actualización parcial conserva campos existentes');
    const rep1 = B.sandbox.migrarV2();
    const rep2 = B.sandbox.migrarV2();
    assert.equal(rep2.hojasDel.length, 0);
    console.log('✓ 12. Contratos de Code.gs (fórmulas, patch parcial, bloqueo docente y migrarV2) intactos');
  }

  console.log('\nTODO OK');
  process.exit(0);
})().catch(e => {
  console.error('FALLO:', e);
  process.exit(1);
});
