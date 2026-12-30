const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 900 } });
  p.on('console', m => console.log(m.text())); p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  await p.evaluate(() => { closeNewDialog(); insertTemplate('strikeAU', false); sel.clear(); fitView(); redraw(); });
  await p.waitForTimeout(200);
  const r = await p.evaluate(() => { const b = cv.getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width, h: b.height }; });
  const info = () => p.evaluate(() => {
    const txt = Object.values(doc.ents).find(e => e.type === 'text' && e.str.includes('AU.SK')); const T = PT(txt.p);
    const ln = Object.values(doc.ents).filter(e => e.type === 'line' && !e.cons); const xs = ln.flatMap(e => [PT(e.a).x]); const ys = ln.flatMap(e => [PT(e.a).y]);
    return { tx: +T.x.toFixed(1), ty: +T.y.toFixed(1), minx: +Math.min(...xs).toFixed(1), miny: +Math.min(...ys).toFixed(1), cx: +view.cx.toFixed(1) };
  });
  console.log('before', JSON.stringify(await info()));
  // 外形の右の辺をつかむ
  const s = await p.evaluate(() => { const ln = Object.values(doc.ents).filter(e => e.type === 'line' && !e.cons); const right = ln.sort((a, b) => (PT(b.a).x + PT(b.b).x) - (PT(a.a).x + PT(a.b).x))[0]; const q = { x: (PT(right.a).x + PT(right.b).x) / 2, y: PT(right.a).y * 0.3 + PT(right.b).y * 0.7 }; const sp = toS(q); console.log("pick", pick(sp.x, sp.y)); return sp; });
  await p.mouse.move(r.l + s.x, r.t + s.y); await p.mouse.down(); await p.mouse.move(r.l + r.w - 5, r.t + s.y, { steps: 10 });
  await p.waitForTimeout(1500); await p.mouse.move(r.l + r.w - 300, r.t + s.y, { steps: 5 }); await p.mouse.up(); await p.waitForTimeout(200);
  console.log('after ', JSON.stringify(await info()), 'dof', await p.evaluate(() => analysis.dof));
  await p.screenshot({ path: 'drag.png' });
  await b.close(); })();
