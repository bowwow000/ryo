const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 300 } });
  await p.goto('http://localhost:8123/cad/'); await p.waitForTimeout(300); await p.evaluate(()=>closeNewDialog());
  console.log(await p.evaluate(() => { const r=$('#ribbon'); return r.scrollWidth + ' / ' + r.clientWidth; }));
  await p.screenshot({ path: 'rib.png', clip: { x: 0, y: 0, width: 1366, height: 110 } }); await b.close(); })();
