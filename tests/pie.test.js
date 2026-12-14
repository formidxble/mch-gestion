// Equipo PIE derivado del horario y PIE de electivos (3°/4° medio). Uso: node tests/pie.test.js <Base_Unificada.xlsx>
const { chromium } = require('playwright'); const assert = require('assert');
(async () => {
  const [base] = process.argv.slice(2), U = 'http://localhost:8765';
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1440, height: 1000 } })).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.setFixedTime(new Date('2026-11-10T07:55:00')); await p.goto(U + '/#config');
  await p.setInputFiles('input[type=file] >> nth=0', base); await p.waitForFunction(() => document.querySelector('#toast').textContent.includes('Base unificada cargada'), null, { timeout: 20000 });
  const r = await p.evaluate(async () => {
    const L = await import('/js/logic.js'), S = await import('/js/store.js'), nom = id => L.nombreCompleto(S.get('funcionarios', id)) || id;
    const eq = id => L.equipoCurso(S.get('cursos', id)).map(nom), pc = (f, i, t, u) => L.candidatos(f, i, t, u).filter(x => x.grupo === 'PIE_CURSO').map(x => nom(x.id));
    const uni = n => L.unidadBloque(S.all('bloques').find(b => b.tipo === 'CLASE' && b.dia == 2 && b.ini === '09:45' && /Electivo 1/.test(b.detalle) && new RegExp(n, 'i').test(b.detalle)));
    const fis = uni('Física'), eco = uni('Economía');
    return { fis, eco, eq1A: eq('1° BÁSICO A'), eq4B: eq('4° MEDIO B'), pFis: pc('2026-11-10', '09:45', '10:30', fis), pEco: pc('2026-11-10', '09:45', '10:30', eco), pCurso: pc('2026-11-10', '09:45', '10:30', '3° MEDIO A'), refuerzo: pc('2026-11-09', '08:15', '09:00', '1° BÁSICO A') };
  });
  console.log(JSON.stringify(r));
  assert(/^E1·/.test(r.fis) && /^E1·/.test(r.eco), 'el docente de electivo se cubre como electivo, no como curso');
  assert(r.eq1A.some(n => /Valenzuela/.test(n)), 'Carolina Valenzuela en el equipo de 1° Básico A');
  assert(r.pFis.length === 1 && /Rodríguez/.test(r.pFis[0]), 'Física: solo su PIE (R. Rodríguez): ' + r.pFis);
  assert(r.pEco.length === 1 && /Tiznado/.test(r.pEco[0]), 'Economía: solo su PIE (J. Tiznado): ' + r.pEco);
  assert(!r.pCurso.some(n => /Espinoza|Tiznado|Silva|Ortiz|Rodríguez/.test(n)), 'en el horario de electivo los cursos no tienen PIE propio: ' + r.pCurso);
  assert(r.refuerzo.some(n => /Valenzuela/.test(n)), 'refuerzo PIE según base de Leandro: ' + r.refuerzo);
  assert.equal(errs.length, 0, errs.join('|')); console.log('✓ equipo PIE derivado y PIE de electivos'); await b.close();
})().catch(e => { console.error('✗', e.message); process.exit(1); });
