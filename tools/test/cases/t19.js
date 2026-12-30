const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1400, height: 850 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message + e.stack));
  p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8123/cad/');
  await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(200);
  await (async()=>{await p.click('.rgroup:has([data-id="new"]) .rlabel');await p.click('[data-run="new"]')})(); await p.waitForTimeout(100);
  console.log('dlg', await p.locator('#new-dlg').count(), 'focused', await p.evaluate(() => document.activeElement.name));
  await p.keyboard.type('○○様邸 玄関錠交換');
  await p.fill('#new-dlg [name="name"]', '扉 加工図');
  await p.fill('#new-dlg [name="scale"]', '5');
  await p.fill('#new-dlg [name="author"]', '鍵田');
  await p.fill('#new-dlg [name="company"]', 'ロックサービス');
  await p.click('#new-dlg .ok'); await p.waitForTimeout(200);
  console.log('layers', await p.evaluate(() => JSON.stringify(doc.layers.map(l=>[l.name,l.locked,!!l.frame, l.id===doc.curLayer]))));
  console.log('ents', await p.evaluate(() => Object.values(doc.ents).map(e=>e.type).reduce((m,t)=>(m[t]=(m[t]||0)+1,m),{})), 'dof', await p.evaluate(()=>analysis.dof), 'scale', await p.evaluate(()=>settings.scale), 'file', await p.evaluate(()=>fileName));
  console.log('bbox', await p.evaluate(() => JSON.stringify(docBBox(false))));
  await p.screenshot({ path: 'sheet1.png' });
  // draw a rectangle on layer 0 inside, hatch inside empty area should say no region (frame excluded)
  const box = await p.locator('#cv').boundingBox();
  const S = (x, y) => p.evaluate(([x, y]) => toS({x, y}), [x, y]);
  const mv = async (x, y) => { const s = await S(x, y); await p.mouse.move(box.x + s.x, box.y + s.y, {steps: 3}); };
  const click = async (x, y) => { await mv(x, y); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(40); };
  await p.keyboard.press('r'); await click(200, 300); await mv(600, 900); await p.keyboard.type('800'); await p.keyboard.press('Tab'); await p.keyboard.type('600'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape');
  console.log('rect layer', await p.evaluate(() => Object.values(doc.ents).filter(e=>!entLayer(e).frame).map(e=>entLayer(e).name).join()), 'dof', await p.evaluate(()=>analysis.dof));
  await p.keyboard.press('Shift+H'); await click(1500, 1000);
  console.log('hatch outside', await p.evaluate(() => Object.values(doc.ents).filter(e=>e.type==='hatch').length), await p.locator('#toast').textContent());
  await p.keyboard.press('Escape');
  // pick on frame line → nothing (locked)
  const s = await S(0, 500); console.log('pick frame', await p.evaluate(([x,y]) => pick(x,y), [s.x, s.y]));
  // DXF has 図枠 layer & title texts
  const dx = await p.evaluate(() => new TextDecoder('shift_jis').decode(exportDXF({dims:true, construction:false, textH: settings.textH*settings.scale})));
  console.log('dxf', dx.includes('図枠'), dx.includes('○○様邸'), dx.includes('1/5'));
  await p.keyboard.press('F6'); await p.waitForTimeout(100);
  await p.screenshot({ path: 'sheet2.png' });
  // A4 portrait no-dup, none option
  await (async()=>{await p.click('.rgroup:has([data-id="new"]) .rlabel');await p.click('[data-run="new"]')})(); await p.selectOption('#new-dlg [name="size"]', 'none'); await p.click('#new-dlg .ok'); await p.waitForTimeout(100);
  console.log('none', await p.evaluate(() => Object.keys(doc.ents).length + ' ' + doc.layers.length));
  await (async()=>{await p.click('.rgroup:has([data-id="new"]) .rlabel');await p.click('[data-run="new"]')})(); console.log('remember author', await p.inputValue('#new-dlg [name="author"]'), await p.inputValue('#new-dlg [name="size"]'));
  await p.keyboard.press('Escape'); console.log('closed', await p.locator('#new-dlg').count());
  await b.close();
})();
