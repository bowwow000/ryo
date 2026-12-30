const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1400, height: 850 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message + e.stack));
  await p.goto('http://localhost:8123/cad/');
  await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(200);
  console.log('ribbon', await p.evaluate(() => { const r = $('#ribbon-groups'); return [r.scrollWidth, r.clientWidth, getComputedStyle(r).overflowX]; }));
  await p.evaluate(() => { view.s = 4; view.cx = 60; view.cy = 30; redraw(); });
  const box = await p.locator('#cv').boundingBox();
  const S = (x, y) => p.evaluate(([x, y]) => toS({x, y}), [x, y]);
  const mv = async (x, y) => { const s = await S(x, y); await p.mouse.move(box.x + s.x, box.y + s.y, {steps: 3}); };
  const click = async (x, y) => { await mv(x, y); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(40); };
  // rect then fillet a corner
  await p.keyboard.press('r'); await click(0, 0); await mv(50, 40); await p.keyboard.type('60'); await p.keyboard.press('Tab'); await p.keyboard.type('40'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape');
  await p.keyboard.press('f'); await p.keyboard.type('10'); await p.keyboard.press('Enter').catch(()=>{});
  await click(55, 40); await click(60, 35); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  console.log('types', await p.evaluate(() => Object.values(doc.ents).map(e=>e.type).join()));
  // vertical axis line x=-10
  await p.keyboard.press('l'); await click(-10, -10); await click(-10, 60); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  await p.keyboard.press('Shift+H'); await click(20, 20); await p.keyboard.press('Escape');
  console.log('hatch', await p.evaluate(() => Object.values(doc.ents).filter(e=>e.type==='hatch').map(e=>e.loops[0].map(x=>ENT(x.e).type+(x.r?'-':'+')).join(' ') + ' area ' + Math.abs(polyArea(hatchPolys(e)[0])).toFixed(1)).join()));
  // mirror: select all except axis
  const axis = await p.evaluate(() => Object.values(doc.ents).find(e=>e.type==='line' && Math.abs(PT(e.a).x+10)<1e-6 && Math.abs(PT(e.b).x+10)<1e-6).id);
  await p.evaluate((axis) => { sel = new Set(Object.keys(doc.ents).filter(k=>k!==axis).map(k=>'e:'+k)); setTool('mirror'); TOOLS; tool.enter(); tool.place(axis); }, axis);
  console.log('after mirror', await p.evaluate(() => Object.values(doc.ents).filter(e=>e.type==='hatch').map(e=>hatchEnts(e).every(x=>doc.ents[x]) + ' area ' + Math.abs(polyArea(hatchPolys(e)[0])).toFixed(1) + ' ang ' + e.ang + ' cx ' + (hatchPolys(e)[0].reduce((s,q)=>s+q.x,0)/hatchPolys(e)[0].length).toFixed(1)).join(' | ')), 'red', await p.evaluate(()=>analysis.redundant));
  await p.evaluate(() => fitView && fitView()).catch(()=>{});
  await p.keyboard.press('F6'); await p.waitForTimeout(100);
  await p.screenshot({ path: 'h3.png' });
  // solid DXF of hatch with hole, triangle area check
  console.log('tri', await p.evaluate(() => { const r = [{x:0,y:0},{x:10,y:0},{x:10,y:10},{x:0,y:10}], h=[{x:3,y:3},{x:6,y:3},{x:6,y:6},{x:3,y:6}]; const t = triangulate([r,h]); return t.length + ' ' + t.reduce((s,[a,b,c])=>s+Math.abs(G.cross(G.sub(b,a),G.sub(c,a)))/2,0); }));
  await b.close();
})();
