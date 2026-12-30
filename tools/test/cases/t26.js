const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1000, height: 750 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/cad/'); await p.waitForTimeout(300);
  await p.evaluate(() => { $('#palette').classList.add('collapsed'); view.s = 9; view.cx = 70; view.cy = 40; sel.clear(); redraw(); });
  await p.screenshot({ path: 'arw2.png' });
  await b.close();
})();
