const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1400, height: 850 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message + e.stack));
  p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8123/cad/');
  await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(200);
  await (async()=>{await p.click('.rgroup:has([data-id="new"]) .rlabel');await p.click('[data-run="new"]')})(); await p.waitForTimeout(50);
  await p.keyboard.type('○○ビル'); await p.fill('#new-dlg [name="scale"]', '1'); await p.click('#new-dlg .ok'); await p.waitForTimeout(150);
  const st = () => p.evaluate(() => { const bb = docBBox(false); const t = Object.values(doc.ents).filter(e=>e.type==='text'); return `bbox ${bb.x1.toFixed(0)}x${bb.y1.toFixed(0)} scale ${t.find(e=>e.sheetKey==='scale').str}`; });
  // type only, no Enter/blur
  await p.click('[data-setting="scale"]', { clickCount: 3 }); await p.keyboard.type('2'); await p.waitForTimeout(1000);
  console.log('typed 2', await st());
  // spinner-like: arrow up
  await p.keyboard.press('ArrowUp'); await p.waitForTimeout(1000);
  console.log('arrow', await st());
  await b.close();
})();
