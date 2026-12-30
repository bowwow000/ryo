const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 800 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/cad/');
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('sketchcad.settings', JSON.stringify({ layerColor: false })); }); await p.reload(); await p.waitForTimeout(200);
  console.log('layerColor', await p.evaluate(() => settings.layerColor), await p.evaluate(() => [1,2,3,5,7,8,9,10,30,40,94,130,171,210,250,255].map(a => a + aciHex(a)).join(' ')));
  await p.evaluate(() => { closeNewDialog(); });
  await p.setInputFiles('#file-open', (process.env.LSC_WORK||'/tmp/lsc-test') + '/tidy/test.dxf'); await p.waitForTimeout(300);
  await p.evaluate(() => { const L = Object.values(doc.ents).filter(e => e.type === 'line'); commit(() => { const a = layerByName('AM_6', 40), c = layerByName('LA', 5), d = layerByName('X', 130); L.forEach((e, i) => e.layer = [a, c, d][i % 3].id); }); renderLayers(); fitView(); });
  await p.screenshot({ path: 'lc.png' });
  await p.reload(); await p.waitForTimeout(200); console.log('after reload', await p.evaluate(() => settings.layerColor));
  await b.close();
})();
