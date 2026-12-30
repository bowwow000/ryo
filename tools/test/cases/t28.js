const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1000, height: 750 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message + e.stack));
  await p.goto('http://localhost:8123/cad/');
  await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(200);
  await p.evaluate(() => { closeNewDialog(); $('#palette').classList.add('collapsed'); view.s = 3; view.cx = 50; view.cy = 30; redraw(); });
  const box = await p.locator('#cv').boundingBox();
  const S = (x, y) => p.evaluate(([x, y]) => toS({x, y}), [x, y]);
  const mv = async (x, y) => { const s = await S(x, y); await p.mouse.move(box.x + s.x, box.y + s.y, {steps: 3}); };
  const click = async (x, y) => { await mv(x, y); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(60); };
  await p.keyboard.press('r'); await click(0, 0); await mv(50, 40); await p.keyboard.type('100'); await p.keyboard.press('Tab'); await p.keyboard.type('60'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  await p.keyboard.press('l'); await click(-60, 20); await click(-20, 40); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  await p.keyboard.press('Escape'); await p.evaluate(() => { sel.clear(); redraw(); }); await mv(-50, -40);
  const n = () => p.evaluate(() => { const s = shownPts(hoverRefs()); return s ? s.size : 'all'; });
  console.log('idle shown', await n());
  await click(50, 0); console.log('sel bottom edge', await n(), await p.evaluate(() => [...sel].join()));
  await p.screenshot({ path: 'pts1.png' });
  await p.keyboard.press('Escape'); await mv(100, 30); await p.waitForTimeout(80); console.log('hover right edge', await n());
  // line arrow size
  const c = await S(-40, 30); await p.mouse.click(box.x + c.x, box.y + c.y, { button: 'right' });
  await p.click('#pop-menu button.chip:has-text("特大")');
  console.log('line', await p.evaluate(() => { const e = Object.values(doc.ents).find(e => e.arw); return e && e.arw + ' ' + e.arwSz; }));
  await p.evaluate(() => { sel.clear(); redraw(); }); await mv(-50, -40);
  await p.screenshot({ path: 'pts2.png' });
  await p.evaluate(() => { settings.allPts = true; redraw(); }); console.log('allPts', await n());
  await b.close();
})();
