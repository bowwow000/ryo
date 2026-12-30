const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1400, height: 850 }, deviceScaleFactor: 1 });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message + e.stack));
  p.on('console', m => { if (m.type()==='error') console.log('ERR', m.text()); });
  p.on('dialog', d => d.accept());
  await p.goto('http://localhost:8123/cad/');
  await p.evaluate(() => { localStorage.clear(); });
  await p.reload(); await p.waitForTimeout(200);
  await p.evaluate(() => { view.s = 4; view.cx = 60; view.cy = 30; redraw(); });
  const box = await p.locator('#cv').boundingBox();
  const S = (x, y) => p.evaluate(([x, y]) => toS({x, y}), [x, y]);
  const mv = async (x, y) => { const s = await S(x, y); await p.mouse.move(box.x + s.x, box.y + s.y, {steps: 3}); };
  const click = async (x, y) => { await mv(x, y); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(40); };
  // rectangle 0,0 - 100,60 typed
  await p.keyboard.press('r'); await click(0, 0); await mv(50, 40); await p.keyboard.type('100'); await p.keyboard.press('Tab'); await p.keyboard.type('60'); await p.keyboard.press('Enter');
  await p.keyboard.press('Escape');
  // circle inside at 70,30 r 10
  await p.keyboard.press('c'); await click(70, 30); await click(80, 30); await p.keyboard.press('Escape');
  // hatch tool
  await p.keyboard.press('Shift+H'); await p.waitForTimeout(50);
  console.log('tool', await p.evaluate(() => tool.name), 'panel', await p.locator('#hatch-opts').count());
  await mv(20, 30); 
  await click(20, 30);
  const h = await p.evaluate(() => JSON.stringify(Object.values(doc.ents).filter(e=>e.type==='hatch').map(e=>({loops:e.loops.length, n:e.loops.map(l=>l.length), pat:e.pat, ang:e.ang, space:e.space}))));
  console.log('hatch', h);
  console.log('area', await p.evaluate(() => { const e = Object.values(doc.ents).find(e=>e.type==='hatch'); return hatchPolys(e).map(q=>Math.abs(polyArea(q)).toFixed(1)); }));
  await p.screenshot({ path: 'h1.png' });
  // click inside circle -> separate hatch (circle face)
  await p.click('#hatch-opts [data-p="solid"]');
  console.log('edited pat', await p.evaluate(() => Object.values(doc.ents).filter(e=>e.type==='hatch').map(e=>e.pat).join()));
  await click(70, 30);
  console.log('count', await p.evaluate(() => Object.values(doc.ents).filter(e=>e.type==='hatch').map(e=>e.pat+':'+e.loops.length).join()));
  // click again same region -> no dup
  await click(20, 30);
  console.log('count2', await p.evaluate(() => Object.values(doc.ents).filter(e=>e.type==='hatch').length));
  // set first hatch to cross, angle 30
  await p.click('#hatch-opts [data-p="cross"]');
  await p.fill('#hatch-opts [data-k="ang"]', '30'); await p.press('#hatch-opts [data-k="ang"]', 'Enter');
  console.log('after edit', await p.evaluate(() => Object.values(doc.ents).filter(e=>e.type==='hatch').map(e=>e.pat+'/'+e.ang).join()));
  await p.keyboard.press('Escape');
  console.log('tool after esc', await p.evaluate(() => tool.name), await p.locator('#hatch-opts').count());
  await p.screenshot({ path: 'h2.png' });
  // change the width dimension 100 -> 140 : hatch follows
  const dim = await p.evaluate(() => Object.values(doc.cons).find(c => (c.type==='hdist'||c.type==='dist') && Math.abs(c.v-100)<1e-6)?.id);
  await p.evaluate((id) => { setDimValue(id, 140); }, dim);
  console.log('area after dim', await p.evaluate(() => { const e = Object.values(doc.ents).find(e=>e.type==='hatch' && e.loops.length===2); return hatchPolys(e).map(q=>Math.abs(polyArea(q)).toFixed(1)); }));
  // pick inside hatch selects hatch; on edge selects line
  { const s = await S(20, 30); console.log('pick in', await p.evaluate(([x,y]) => { const k = pick(x,y); return k && ENT(k.slice(2)).type; }, [s.x, s.y])); }
  { const s = await S(0, 30); console.log('pick edge', await p.evaluate(([x,y]) => { const k = pick(x,y); return k && ENT(k.slice(2)).type; }, [s.x, s.y])); }
  // DXF export
  const dx = await p.evaluate(() => { const u8 = exportDXF({dims:false, construction:false, textH:2.5}); return new TextDecoder().decode(u8); });
  console.log('dxf LINE', (dx.match(/\nLINE\r/g)||[]).length, 'SOLID', (dx.match(/\nSOLID\r/g)||[]).length);
  // copy/paste all
  await p.keyboard.press('Control+a'); await p.keyboard.press('Control+c'); await p.keyboard.press('Control+v');
  await click(110, -40); console.log('pasted', await p.evaluate(() => Object.values(doc.ents).filter(e=>e.type==='hatch').length));
  console.log('after paste hatches', await p.evaluate(() => Object.values(doc.ents).filter(e=>e.type==='hatch').map(e=>hatchEnts(e).every(x=>doc.ents[x])).join()));
  // undo paste, mirror? delete circle -> its hatches
  await p.keyboard.press('Control+z');
  const cid = await p.evaluate(() => Object.values(doc.ents).find(e=>e.type==='circle').id);
  await p.evaluate((cid) => { commit(() => deleteItems(['e:'+cid])); }, cid);
  console.log('after delete circle', await p.evaluate(() => Object.values(doc.ents).filter(e=>e.type==='hatch').map(e=>e.loops.length).join()), await p.evaluate(()=>undoStack.length));
  // drag hatch moves rectangle
  await p.keyboard.press('Escape'); 
  const before = await p.evaluate(() => JSON.stringify(Object.values(doc.pts).map(q=>[q.x,q.y])));
  { const a = await S(20, 30), c = await S(30, 40); await p.mouse.move(box.x+a.x, box.y+a.y); await p.mouse.down(); await p.mouse.move(box.x+c.x, box.y+c.y, {steps: 6}); await p.mouse.up(); }
  console.log('drag moved', before !== await p.evaluate(() => JSON.stringify(Object.values(doc.pts).map(q=>[q.x,q.y]))));
  console.log('ls', await p.evaluate(() => { const d = JSON.parse(localStorage.getItem(tabDocKey(tabs[tabIdx]))); return Object.values(d.ents).filter(e=>e.type==='hatch').length + ' cur ' + Object.values(doc.ents).filter(e=>e.type==='hatch').length; }));
  // reload persists
  await p.reload(); await p.waitForTimeout(200);
  console.log('reload hatches', await p.evaluate(() => Object.values(doc.ents).filter(e=>e.type==='hatch').map(e=>e.loops.length).join()));
  await b.close();
})();
