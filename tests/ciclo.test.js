// Ventana «ver el ciclo» y electivos con nombre. Uso: node tests/ciclo.test.js <Base_Unificada.xlsx>
const { chromium } = require('playwright'); const assert = require('assert');
(async () => {
  const [base] = process.argv.slice(2), U = 'http://localhost:8765';
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1400, height: 1000 } })).newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.setFixedTime(new Date('2026-11-10T07:55:00')); await p.goto(U + '/#config');
  await p.setInputFiles('input[type=file] >> nth=0', base); await p.waitForFunction(() => document.querySelector('#toast').textContent.includes('Base unificada cargada'), null, { timeout: 20000 });
  await p.evaluate(async () => { const S = await import('/js/store.js'); S.put('ausencias', { id: 'T1', fecha: '2026-11-10', hasta: '2026-11-10', func_id: 'F62', nombre: 'Mellado', motivo: 'Licencia', tipo: 'LICENCIA', jornada: 'AMBAS' }); });
  await p.goto(U + '/#hoy'); await p.waitForSelector('[data-a=ver-ciclo]'); await p.click('[data-a=ver-ciclo][data-ini="09:45"]'); await p.waitForSelector('.modal .tbl.ciclo');
  let t = await p.textContent('.modal'); console.log(t.replace(/\s+/g, ' ').slice(0, 700));
  assert(/E-Media/.test(t) && /3º Medio A/.test(t) && /Electivos a esta hora/.test(t) && /Física/.test(t) && /Romina Rodríguez/.test(t), 'ventana del ciclo con electivos, docentes y PIE');
  await p.keyboard.press('Escape'); await p.waitForTimeout(150);
  // notita del reemplazo
  await p.click('[data-a=nota-cob]'); await p.fill('#f_nota_cob', 'Deja guía en UTP'); await p.click('[data-a=guardar-nota-cob]'); await p.waitForTimeout(300);
  assert(/Deja guía en UTP/.test(await p.textContent('#view')), 'la nota se ve en Hoy');
  const aus = await p.evaluate(async () => { const S = await import('/js/store.js'); return S.get('ausencias', 'T1').cobertura; }); assert(/"n\|/.test(aus), 'la nota queda en la cobertura: ' + aus);
  await p.click('[data-a=nota-cob]'); await p.fill('#f_nota_cob', ''); await p.click('[data-a=guardar-nota-cob]'); await p.waitForTimeout(300);
  assert(!/Deja guía/.test(await p.textContent('#view')), 'vaciar la nota la elimina'); console.log('✓ notita en reemplazos');
  await p.goto(U + '/#horarios'); await p.waitForTimeout(300); await p.evaluate(async () => { const S = await import('/js/app.js').catch(() => null); });
  const hay = await p.evaluate(() => /ver electivos/.test(document.body.textContent)); console.log('marcas de electivo visibles en la vista actual:', hay);
  assert.equal(errs.length, 0, errs.join('|')); console.log('✓ ventana del ciclo'); await b.close();
})().catch(e => { console.error('✗', e.message); process.exit(1); });
