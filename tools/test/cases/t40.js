const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1100, height: 900 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  const j = fs.readFileSync(((process.env.LSC_REPO||'/home/user/ryo')+'/out/NLS_エスカッションNo31.json'), 'utf8');
  await p.evaluate((j) => { closeNewDialog(); $('#palette').classList.add('collapsed'); doc = JSON.parse(j); ensureLayers(); reanalyze(); view.s = 2.5; view.cx = 45; view.cy = 125; redraw(); }, j);
  const box = await p.locator('#cv').boundingBox();
  const S = (x, y) => p.evaluate(([x, y]) => toS({x, y}), [x, y]);
  // select bottom line first (like user), then right-click 6px off the origin
  let s = await S(30, 0); await p.mouse.click(box.x + s.x, box.y + s.y);
  s = await S(0, 0); await p.mouse.click(box.x + s.x + 6, box.y + s.y + 3, { button: 'right' }); await p.waitForTimeout(100);
  console.log('menu1:', (await p.locator('#pop-menu').innerText()).replace(/\n/g,' | '));
  await p.keyboard.press('Escape'); await p.mouse.click(box.x + 5, box.y + 5); 
  s = await S(30, 0); await p.mouse.click(box.x + s.x, box.y + s.y, { button: 'right' }); await p.waitForTimeout(100);
  console.log('menu2:', (await p.locator('#pop-menu').innerText()).replace(/\n/g,' | '));
  await p.locator('#pop-menu .chip', { hasText: '原点から' }).click(); await p.waitForTimeout(100);
  console.log(await p.evaluate(() => 'dof=' + analysis.dof + ' users=' + ptUsers('O').length));
  await b.close(); })();
