const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1000, height: 750 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message + e.stack));
  await p.goto('http://localhost:8123/cad/');
  await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(200);
  await p.evaluate(() => { const d=$('#new-dlg'); if (d) closeNewDialog(); $('#palette').classList.add('collapsed'); view.s = 3; view.cx = 50; view.cy = 30; redraw(); });
  const box = await p.locator('#cv').boundingBox();
  const S = (x, y) => p.evaluate(([x, y]) => toS({x, y}), [x, y]);
  const mv = async (x, y) => { const s = await S(x, y); await p.mouse.move(box.x + s.x, box.y + s.y, {steps: 3}); };
  const click = async (x, y) => { await mv(x, y); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(60); };
  await p.keyboard.press('l'); await click(0, 0); await click(60, 20); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  await p.keyboard.press('c'); await click(100, 40); await mv(115, 40); await p.keyboard.type('15'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape');
  await p.keyboard.press('c'); await click(40, 60); await mv(48, 60); await p.keyboard.type('8'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
  const ids = await p.evaluate(() => {
    const L = Object.values(doc.ents).find(e => e.type==='line');
    const cs = Object.values(doc.ents).filter(e => e.type==='circle');
    commit(() => {
      addCon({ type: 'dist', p: L.a, q: L.b, v: G.dist(PT(L.a), PT(L.b)), pos: { t: 0, h: 10 } });
      addCon({ type: 'rad', e: cs[0].id, v: cs[0].r, pos: { t: 25, h: 15 } });
      addCon({ type: 'dia', e: cs[1].id, v: cs[1].r*2, pos: { t: 4, h: 0 } });
    });
    const ks = Object.keys(doc.cons).filter(k => isDim(doc.cons[k])); const f = (t) => ks.filter(k => doc.cons[k].type === t); return { L: L.id, dims: [f('dist')[0], f('rad')[0], f('dia')[1]] };
  });
  console.log(JSON.stringify(ids), await p.evaluate(()=>Object.values(doc.cons).filter(isDim).map(c=>c.type+(c.ref?'r':'')).join()));
  await p.evaluate(() => redraw()); await p.waitForTimeout(100);
  // line right click
  await mv(30, 10); await p.mouse.click(box.x + (await S(30,10)).x, box.y + (await S(30,10)).y, { button: 'right' });
  console.log('line menu', await p.evaluate(() => $('#pop-menu') && $('#pop-menu').innerText.replace(/\n/g,' | ')));
  await p.click('#pop-menu button.chip:has-text("両端")');
  console.log('arw', await p.evaluate((id) => ENT(id).arw, ids.L));
  // dims via menu
  const dimAt = async (i) => p.evaluate((id) => { const b = dimBoxes.find(b => b.id === id); return { x: (b.x0+b.x1)/2, y: (b.y0+b.y1)/2 }; }, ids.dims[i]);
  const rclick = async (i) => { await p.evaluate(()=>redraw()); const c = await dimAt(i); await p.mouse.click(box.x + c.x, box.y + c.y, { button: 'right' }); await p.waitForTimeout(50); };
  await rclick(0); console.log('dist menu', await p.evaluate(() => $('#pop-menu').innerText.replace(/\n/g,' | ')));
  await p.click('#pop-menu button.chip:has-text("斜線")');
  await rclick(0); await p.click('#pop-menu button.chip:has-text("水平")');
  await rclick(1); console.log('rad menu', await p.evaluate(() => $('#pop-menu').innerText.replace(/\n/g,' | ')));
  await p.click('#pop-menu button.chip:has-text("外側")');
  await rclick(1); await p.click('#pop-menu button.chip[title="135°"]');
  await rclick(2); await p.click('#pop-menu button.chip:has-text("黒丸")');
  await rclick(2); await p.click('#pop-menu button.chip:has-text("外側")');
  await rclick(2); await p.click('#pop-menu button.chip[title="0°"]');
  await p.mouse.click(box.x+5, box.y+5); await p.keyboard.press('Escape');
  console.log('cons', await p.evaluate(() => JSON.stringify(Object.values(doc.cons).filter(isDim).map(c=>({t:c.type,end:c.end,tdir:c.tdir,place:c.place,pos:c.pos})))));
  await p.evaluate(() => { sel.clear(); redraw(); });
  await p.screenshot({ path: 'arw1.png' });
  await p.evaluate(() => { const c=Object.values(doc.ents).filter(e=>e.type==='circle'); view.cx=(PT(c[0].c).x+PT(c[1].c).x)/2; view.cy=(PT(c[0].c).y+PT(c[1].c).y)/2; view.s=6; redraw(); }); await p.screenshot({ path: 'arw2.png' });
  const dxf = await p.evaluate(() => new TextDecoder('shift_jis').decode(exportDXF({ dims: true, textH: 2.5 })));
  console.log('SOLID', (dxf.match(/\nSOLID\r/g)||[]).length, 'LINE', (dxf.match(/\nLINE\r/g)||[]).length);
  await p.keyboard.press('Control+z'); console.log('undo dia place', await p.evaluate(() => Object.values(doc.cons).filter(c=>c.type==='dia')[0].place));
  await p.reload(); await p.waitForTimeout(200);
  console.log('after reload arw', await p.evaluate(() => Object.values(doc.ents).find(e=>e.type==='line').arw), await p.evaluate(() => Object.values(doc.cons).filter(isDim).map(c=>c.end||'-').join()));
  await b.close();
})();
