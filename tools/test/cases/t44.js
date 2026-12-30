const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 900 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') console.log('CONSOLE ' + m.text()); });
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  console.log('ribbon', await p.evaluate(() => [document.querySelector('#ribbon-groups').scrollWidth, document.querySelector('#ribbon-groups').clientWidth, innerWidth]));
  const load = (f) => fs.readFileSync(((process.env.LSC_WORK||'/tmp/lsc-test')+'/dxfin/') + f + '.dxf').toString('base64');
  await p.evaluate(async (b64) => { closeNewDialog(); $('#palette').classList.add('collapsed');
    await onFileChosen(new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'LA.dxf')); }, load('LA'));
  const r = await p.evaluate(async (b64) => { await overlayDXF(new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'AU.dxf'));
    return { sel: sel.size, layers: doc.layers.map(l => l.name + '/' + l.aci).join(' '), toast: document.querySelector('#toast')?.textContent }; }, load('AU'));
  console.log(JSON.stringify(r));
  await p.waitForTimeout(300); await p.screenshot({ path: 'ov1.png' });
  // circles listing (for alignment): large circles by group
  console.log(await p.evaluate(() => Object.values(doc.ents).filter(e => e.type === 'circle' && e.r > 3).map(e => entGroup(e) + ' ' + entLayer(e).name + ' r' + e.r.toFixed(2) + ' @' + PT(e.c).x.toFixed(1) + ',' + PT(e.c).y.toFixed(1)).join('\n')));
  await b.close(); })();
