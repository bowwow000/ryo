const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage();
  p.on('console', m => console.log('LOG', m.text())); p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  console.log(await p.evaluate(() => { closeNewDialog(); doc = newDoc(); buildTemplate(templateById('strikeAU')); cleanup(); solveAll(); reanalyze();
    const f = (id) => { const q = PT(id); return id + '(' + q.x.toFixed(1) + ',' + q.y.toFixed(1) + ')'; };
    return Object.values(doc.cons).map(c => c.type + ' ' + (c.p ? f(c.p) : '') + ' ' + (c.q ? f(c.q) : '') + ' ' + (c.e || '') + ' v=' + (c.v ?? '') + (c.ref ? ' ref' : '')).join('\n'); }));
  await b.close(); })();
