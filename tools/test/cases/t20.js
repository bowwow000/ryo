const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1400, height: 850 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message + e.stack));
  await p.goto('http://localhost:8123/cad/');
  await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(200);
  await p.evaluate(() => { view.s = 4; view.cx = 60; view.cy = 30; redraw(); });
  const box = await p.locator('#cv').boundingBox();
  const S = (x, y) => p.evaluate(([x, y]) => toS({x, y}), [x, y]);
  const mv = async (x, y) => { const s = await S(x, y); await p.mouse.move(box.x + s.x, box.y + s.y, {steps: 3}); };
  const click = async (x, y) => { await mv(x, y); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(40); };
  await p.keyboard.press('r'); await click(0, 0); await mv(50, 40); await p.keyboard.type('100'); await p.keyboard.press('Tab'); await p.keyboard.type('60'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape');
  const st = () => p.evaluate(() => Object.values(doc.cons).filter(isDim).map(c => fmtNum(c.v,2) + (c.ref ? 'R' : '') + (c.noPrint ? 'N' : '')).join(' ') + ' dof' + analysis.dof);
  await p.waitForTimeout(100);
  const hid = await p.evaluate(() => Object.values(doc.cons).find(c => isDim(c) && Math.abs(c.v-60)<1e-6).id);
  const lab = async () => { await p.waitForTimeout(80); const s = await p.evaluate((id) => toS(dimGeom(doc.cons[id], px(1)).text), hid); return s; };
  const menu = async () => { const s = await lab(); await p.mouse.click(box.x + s.x, box.y + s.y, { button: 'right' }); await p.waitForTimeout(50); return p.locator('#pop-menu button').allTextContents(); };
  console.log('menu1', await menu());
  await p.click('#pop-menu button:has-text("形を決める")');
  console.log('after ref', await st());
  console.log('menu2', await menu());
  await p.keyboard.press('Escape'); await p.mouse.click(box.x + 5, box.y + 300); 
  // dblclick ref → stays ref, toast
  { const s = await lab(); await p.mouse.dblclick(box.x + s.x, box.y + s.y); await p.waitForTimeout(60); }
  console.log('dbl', await st(), await p.locator('#dim-edit').count(), await p.locator('#toast').textContent());
  // drag top edge up → ref value follows, stays ref
  await p.evaluate(() => { const ids = Object.keys(doc.pts).filter(k => Math.abs(doc.pts[k].y-60)<1e-6); for (const k of ids) doc.pts[k].y = 75; solveAll(); reanalyze(); redraw(); });
  console.log('moved', await st());
  // turn driving back on
  await menu(); await p.click('#pop-menu button:has-text("形を決める")');
  console.log('driving again', await st());
  // noPrint toggle on/off
  await menu(); await p.click('#pop-menu button:has-text("図面に出す")'); console.log('noprint', await st());
  console.log('menu3', await menu()); await p.click('#pop-menu button:has-text("図面に出す")'); console.log('print', await st());
  await b.close();
})();
