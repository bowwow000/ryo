const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1100, height: 900 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  const j = fs.readFileSync(((process.env.LSC_REPO||'/home/user/ryo')+'/out/NLS_エスカッションNo31.json'), 'utf8');
  await p.evaluate((j) => { closeNewDialog(); $('#palette').classList.add('collapsed'); doc = JSON.parse(j); ensureLayers(); reanalyze(); view.s = 2.5; view.cx = 45; view.cy = 125; redraw(); }, j);
  const box = await p.locator('#cv').boundingBox();
  const S = (x, y) => p.evaluate(([x, y]) => toS({x, y}), [x, y]);
  const info = () => p.evaluate(() => `dof=${analysis.dof} O=(${PT('O').x},${PT('O').y}) users=${ptUsers('O').length} corner=${(()=>{const e=Object.values(doc.ents).find(e=>e.type==='line');return JSON.stringify(PT(e.a))})()}`);
  console.log('before', await info());
  let s = await S(0, 0); await p.mouse.click(box.x + s.x, box.y + s.y, { button: 'right' }); await p.waitForTimeout(100);
  console.log('menu', await p.locator('#pop-menu').innerText());
  await p.locator('#pop-menu button', { hasText: '原点から切り離す' }).click(); await p.waitForTimeout(100);
  console.log('after', await info(), await p.locator('#toast, .toast').first().innerText().catch(()=>''));
  // drag right edge line
  s = await S(90, 125); await p.mouse.move(box.x + s.x, box.y + s.y); await p.mouse.down();
  const t = await S(120, 145); await p.mouse.move(box.x + t.x, box.y + t.y, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(100);
  console.log('dragged', await info());
  // shared point at top-right corner: detach
  const tr = await p.evaluate(() => { const e = Object.values(doc.ents).filter(e=>e.type==='line'&&!e.cons)[1]; return [PT(e.b).x, PT(e.b).y, e.b]; });
  s = await S(tr[0], tr[1]); await p.mouse.click(box.x + s.x, box.y + s.y, { button: 'right' }); await p.waitForTimeout(100);
  console.log('menu2', await p.locator('#pop-menu').innerText());
  await p.locator('#pop-menu button').first().click(); await p.waitForTimeout(100);
  console.log('after2', await p.evaluate((id) => ptUsers(id).length + ' dof=' + analysis.dof, tr[2]));
  await p.keyboard.press('Control+z'); await p.keyboard.press('Control+z'); await p.keyboard.press('Control+z'); await p.waitForTimeout(100);
  console.log('undo', await info());
  await b.close(); })();
