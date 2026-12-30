const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1400, height: 850 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message + e.stack));
  p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8123/cad/');
  await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(200);
  await (async()=>{await p.click('.rgroup:has([data-id="new"]) .rlabel');await p.click('[data-run="new"]')})(); await p.waitForTimeout(50);
  await p.keyboard.type('○○ビル'); await p.fill('#new-dlg [name="name"]', '扉加工図面'); await p.fill('#new-dlg [name="scale"]', '1'); await p.click('#new-dlg .ok'); await p.waitForTimeout(150);
  // user drawing
  await p.evaluate(() => commit(() => addLine(addPt(50,50), addPt(150,50))));
  // simulate older doc: strip sheetKey & fields
  await p.evaluate(() => { for (const e of Object.values(doc.ents)) delete e.sheetKey; delete doc.sheet.fields; });
  const st = () => p.evaluate(() => { const t = Object.values(doc.ents).filter(e=>e.type==='text' && entLayer(e).frame); const bb = docBBox(false); return JSON.stringify({ f: readSheetFields(), sheet: [doc.sheet.size, doc.sheet.scale], bb: [Math.round(bb.x1), Math.round(bb.y1)], user: Object.values(doc.ents).filter(e=>!entLayer(e).frame).length, layers: doc.layers.map(l=>l.name+(l.locked?'🔒':'')).join(), texts: t.length }); });
  console.log('before', await st());
  // open via palette button
  await p.click('#sheet-edit'); await p.waitForTimeout(80);
  console.log('prefill', await p.evaluate(() => ['title','name','date','author','scale'].map(k => document.querySelector(`#new-dlg [name="${k}"]`).value).join(' | ')), await p.locator('#new-dlg h3').textContent());
  await p.fill('#new-dlg [name="author"]', '鍵田'); await p.fill('#new-dlg [name="name"]', '扉加工図面 改'); await p.fill('#new-dlg [name="scale"]', '2');
  await p.click('#new-dlg .ok'); await p.waitForTimeout(150);
  console.log('after', await st(), await p.locator('#toast').textContent());
  await p.screenshot({ path: 'edit1.png' });
  // dblclick title block
  const s = await p.evaluate(() => toS({ x: 700, y: 20 }));
  const box = await p.locator('#cv').boundingBox();
  await p.mouse.dblclick(box.x + s.x, box.y + s.y); await p.waitForTimeout(80);
  console.log('dbl opens', await p.locator('#new-dlg').count());
  await p.selectOption('#new-dlg [name="size"]', 'A4'); await p.click('#new-dlg .ok'); await p.waitForTimeout(150);
  console.log('A4', await st());
  await p.keyboard.press('Control+z'); await p.waitForTimeout(80);
  console.log('undo', await st());
  // remove frame
  await p.click('#sheet-edit'); await p.selectOption('#new-dlg [name="size"]', 'none'); await p.click('#new-dlg .ok'); await p.waitForTimeout(100);
  console.log('none', await p.evaluate(() => JSON.stringify({ sheet: doc.sheet || null, ents: Object.keys(doc.ents).length, layers: doc.layers.map(l=>l.name) })));
  // add frame back
  await p.click('#sheet-edit'); console.log('prefill none', await p.inputValue('#new-dlg [name="size"]'));
  await p.selectOption('#new-dlg [name="size"]', 'A3'); await p.click('#new-dlg .ok'); await p.waitForTimeout(100);
  console.log('re-add', await st());
  await b.close();
})();
