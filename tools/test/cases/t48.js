const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 300 } });
  await p.goto('http://localhost:8123/cad/'); await p.waitForTimeout(300); await p.evaluate(()=>closeNewDialog());
  console.log(await p.evaluate(() => { const r=$('#ribbon'); return r.scrollWidth + ' / ' + r.clientWidth + ' | ' + [...r.children].map(c => (c.id||c.className) + ':' + Math.round(c.getBoundingClientRect().width)).join(' ') + ' || ' + [...document.querySelectorAll('.rgroup')].map(g => g.querySelector('.rlabel').textContent + ':' + Math.round(g.getBoundingClientRect().width)).join(' '); }));
  await b.close(); })();
