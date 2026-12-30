const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 900, height: 750 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message + e.stack));
  await p.goto('http://localhost:8123/cad/');
  await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(200);
  await p.evaluate(() => { $('#palette').classList.add('collapsed'); view.s = 2.6; view.cx = 50; view.cy = 100; redraw(); });
  const box = await p.locator('#cv').boundingBox();
  const S = (x, y) => p.evaluate(([x, y]) => toS({x, y}), [x, y]);
  const mv = async (x, y) => { const s = await S(x, y); await p.mouse.move(box.x + s.x, box.y + s.y, {steps: 3}); };
  const click = async (x, y) => { await mv(x, y); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(60); };
  await p.keyboard.press('r'); await click(0, 0); await mv(50, 100); await p.keyboard.type('100'); await p.keyboard.press('Tab'); await p.keyboard.type('200'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape');
  for (const [a, c] of [[[0, 150], [50, 200]], [[100, 150], [50, 200]]]) {
    await p.keyboard.press('f'); await click(...a); await click(...c); await p.keyboard.type('5'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  }
  console.log('cons', await p.evaluate(() => Object.values(doc.cons).map(c=>c.type).join()));
  await mv(300, -60); await p.waitForTimeout(100);
  console.log('glyphs quiet', await p.evaluate(() => glyphBoxes.length));
  await p.screenshot({ path: 'g1.png' });
  await mv(0, 100); await p.waitForTimeout(150);
  console.log('glyphs hover left', await p.evaluate(() => glyphBoxes.length));
  await p.screenshot({ path: 'g2.png' });
  await p.evaluate(() => { settings.glyphQuiet = false; redraw(); }); await mv(300, -60); await p.waitForTimeout(100);
  console.log('glyphs all', await p.evaluate(() => glyphBoxes.length));
  await p.screenshot({ path: 'g3.png' });
  await b.close();
})();
