const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1000, height: 800 } });
  p.on('console', m => console.log(m.text())); p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  await p.evaluate(() => { closeNewDialog(); $('#palette').classList.add('collapsed'); view.s = 2.5; view.cx = 50; view.cy = 100; redraw(); });
  const box = await p.locator('#cv').boundingBox();
  const S = (x, y) => p.evaluate(([x, y]) => toS({x, y}), [x, y]);
  const mv = async (x, y) => { const s = await S(x, y); await p.mouse.move(box.x + s.x, box.y + s.y, {steps: 4}); };
  const click = async (x, y) => { await mv(x, y); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(60); };
  await p.keyboard.press('r'); await click(0, 0); await mv(100, 200); await p.keyboard.type('100'); await p.keyboard.press('Tab'); await p.keyboard.type('200'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  const dump = () => p.evaluate(() => Object.values(doc.ents).filter(e=>e.type==='line').map(e => `${e.id}:(${PT(e.a).x.toFixed(1)},${PT(e.a).y.toFixed(1)})-(${PT(e.b).x.toFixed(1)},${PT(e.b).y.toFixed(1)})`).join(' ') + ' | ' + Object.values(doc.cons).map(c=>c.type+(c.e?':'+c.e:'')+(c.v?'='+c.v:'')).join(',') + ' red=' + analysis.redundant + ' dof=' + analysis.dof);
  console.log('A', await dump()); await p.evaluate(() => { const o = solveDoc; window.solveDoc = function(opts){ const r = o(opts); const s = buildSystem(); const m = s.eqs.concat(s.consts).filter(q=>Math.abs(q.f())>1e-6).map(q=>q.cid+':'+q.f().toFixed(1)+'['+q.vars+']').join(' '); console.log('solve', opts.lock? [...opts.lock].join('/') : '-', opts.maxIt, r, m, JSON.stringify(Object.values(doc.cons))); return r; }; });
  // drag top-right corner down
  for (const [fx, fy, tx, ty] of [[100, 200, 100, 150], [100, 150, 140, 120], [0, 200, 0, 260]]) {
    await mv(fx, fy); await p.mouse.down(); await mv((fx+tx)/2, (fy+ty)/2); await mv(tx, ty); await p.mouse.up(); await p.waitForTimeout(80);
    console.log('drag', fx, fy, '->', tx, ty, await dump());
  }
  // drag top line itself
  await mv(50, 200); await p.mouse.down(); await mv(60, 230); await mv(70, 250); await p.mouse.up();
  console.log('line drag', await dump());
  await b.close(); })();
