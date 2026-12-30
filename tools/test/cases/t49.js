const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 300 }, deviceScaleFactor: 1 });
  await p.goto('http://localhost:8123/cad/'); await p.waitForTimeout(300); await p.evaluate(()=>closeNewDialog());
  await p.screenshot({ path: 'ribbon.png', clip: { x: 0, y: 0, width: 1366, height: 85 } });
  await b.close(); })();
