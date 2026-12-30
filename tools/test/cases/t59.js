const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 900 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  await p.evaluate(() => { closeNewDialog(); insertTemplate('strikeAU', false); insertTemplate('esc31', false); sel.clear(); fitView(); redraw(); });
  const r = await p.evaluate(() => { const b = cv.getBoundingClientRect(); return { l: b.left, t: b.top }; });
  const name = () => p.evaluate(() => layerById(doc.curLayer).name + ' / ' + $('#st-layer').textContent);
  console.log('start', await name());
  for (const lay of ['JL AU', 'NLS No.31']) {
    const s = await p.evaluate((lay) => { const L = doc.layers.find(l => l.name.startsWith(lay)); const e = Object.values(doc.ents).find(e => e.layer === L.id && e.type === 'line' && !e.cons); const A = PT(e.a), B = PT(e.b); return toS({ x: A.x * 0.7 + B.x * 0.3, y: A.y * 0.7 + B.y * 0.3 }); }, lay);
    await p.mouse.click(r.l + s.x, r.t + s.y); await p.waitForTimeout(100);
    console.log('click', lay, '->', await name(), 'undo', await p.evaluate(() => undoStack.length));
  }
  const bb = await p.evaluate(() => { const L = doc.layers.find(l => l.name.startsWith("JL AU")); const pts = Object.values(doc.ents).filter(e => e.layer === L.id && e.type === "line").flatMap(e => [PT(e.a), PT(e.b)]); const a = toS({ x: Math.min(...pts.map(q => q.x)) - 5, y: Math.max(...pts.map(q => q.y)) + 30 }), b = toS({ x: Math.max(...pts.map(q => q.x)) + 5, y: Math.min(...pts.map(q => q.y)) - 5 }); return { a, b }; });
  await p.mouse.move(r.l + bb.a.x, r.t + bb.a.y); await p.mouse.down(); await p.mouse.move(r.l + bb.b.x, r.t + bb.b.y, { steps: 5 }); await p.mouse.up();
  console.log("box ->", await name(), "sel", await p.evaluate(() => sel.size));
  await b.close(); })();
