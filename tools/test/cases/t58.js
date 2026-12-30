const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 900 } });
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  console.log(await p.evaluate(async () => { closeNewDialog(); const out = [];
    for (const sx of [W - 65, W - 35, W - 2, W + 60]) {
      const c0 = view.cx; edgeScroll({ buttons: 1 }, sx, 300); await new Promise(r => setTimeout(r, 1200)); stopEdgeScroll();
      out.push(`${sx - W}: ${((view.cx - c0) * view.s).toFixed(0)}px/1.2s`);
    } return out.join('  '); }));
  await b.close(); })();
