const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1000, height: 750 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message + e.stack));
  p.on('dialog', d => { console.log('DIALOG', d.message().replace(/\n/g,' ')); d.accept(); });
  await p.goto('http://localhost:8123/cad/');
  await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(200);
  await p.evaluate(() => { closeNewDialog(); $('#palette').classList.add('collapsed'); view.s = 3; view.cx = 50; view.cy = 30; redraw(); });
  const box = await p.locator('#cv').boundingBox();
  const S = (x, y) => p.evaluate(([x, y]) => toS({x, y}), [x, y]);
  const mv = async (x, y) => { const s = await S(x, y); await p.mouse.move(box.x + s.x, box.y + s.y, {steps: 3}); };
  const click = async (x, y) => { await mv(x, y); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(60); };
  const st = () => p.evaluate(() => ({ tabs: tabs.map((t,i)=> (i===tabIdx?'*':'') + (i===tabIdx?fileName:t.name)).join(' / '), ents: Object.keys(doc.ents).length, undo: undoStack.length }));
  await p.keyboard.press('r'); await click(0, 0); await mv(50, 40); await p.keyboard.type('100'); await p.keyboard.press('Tab'); await p.keyboard.type('60'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  console.log('tab1', JSON.stringify(await st()));
  const dxf = await p.evaluate(() => Array.from(exportDXF({ dims: true, textH: 2.5 })));
  fs.writeFileSync('rect.dxf', Buffer.from(dxf));
  // select all & copy
  await p.keyboard.press('Control+a'); await p.keyboard.press('Control+c');
  console.log('toast', await p.locator('#toast').textContent());
  // new tab via +
  await p.click('#tabs .tab-add'); await p.waitForTimeout(100);
  console.log('dialog open', await p.locator('#new-dlg').count());
  await p.keyboard.press('Escape');
  console.log('tab2', JSON.stringify(await st()));
  await p.keyboard.press('Control+v'); await click(20, 20); await p.keyboard.press('Escape');
  console.log('tab2 after paste', JSON.stringify(await st()));
  // open dxf -> new tab
  await p.setInputFiles('#file-open', 'rect.dxf'); await p.waitForTimeout(300);
  console.log('after dxf', JSON.stringify(await st()), await p.locator('#toast').textContent());
  await p.screenshot({ path: 'tabs1.png' });
  // switch to tab 1, undo works on own history
  await p.click('#tabs .tab >> nth=0'); await p.waitForTimeout(100);
  console.log('tab1 again', JSON.stringify(await st()));
  await p.keyboard.press('Control+z'); console.log('tab1 undo', JSON.stringify(await st()));
  await p.keyboard.press('Control+y');
  // reload
  await p.reload(); await p.waitForTimeout(300);
  console.log('reload', JSON.stringify(await st()));
  // close tab 2 (has ents → confirm)
  await p.click('#tabs .tab >> nth=1 >> .tab-x'); await p.waitForTimeout(100);
  console.log('closed', JSON.stringify(await st()));
  console.log('keys', await p.evaluate(() => Object.keys(localStorage).sort().join(' ')));
  await b.close();
})();
