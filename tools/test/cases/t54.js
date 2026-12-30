const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 900 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  await p.evaluate(() => { closeNewDialog(); insertTemplate('esc31', true); });
  await p.waitForTimeout(300);
  const r = await p.evaluate(() => { const b = cv.getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width, h: b.height }; });
  const v0 = await p.evaluate(() => ({ ...view }));
  // 範囲選択のドラッグで左端へ
  await p.mouse.move(r.l + 600, r.t + 400); await p.mouse.down(); await p.mouse.move(r.l + 300, r.t + 400, { steps: 5 }); await p.mouse.move(r.l + 5, r.t + 400, { steps: 5 });
  await p.waitForTimeout(500);
  const v1 = await p.evaluate(() => ({ ...view }));
  await p.mouse.up(); await p.waitForTimeout(200);
  const v2 = await p.evaluate(() => ({ ...view }));
  console.log('cx', v0.cx.toFixed(1), v1.cx.toFixed(1), v2.cx.toFixed(1), 'sel', await p.evaluate(() => sel.size));
  // 点のドラッグで下端へ（穴の中心を引っ張る）
  const s = await p.evaluate(() => { const c = Object.values(doc.ents).find(e => e.type === 'circle' && Math.abs(e.r - 19) < 1e-6); return toS(PT(c.c)); });
  const cy0 = await p.evaluate(() => view.cy);
  await p.mouse.move(r.l + s.x, r.t + s.y); await p.mouse.down(); await p.mouse.move(r.l + s.x, r.t + r.h - 3, { steps: 8 });
  await p.waitForTimeout(400); await p.mouse.up(); await p.waitForTimeout(200);
  console.log('cy', cy0.toFixed(1), (await p.evaluate(() => view.cy)).toFixed(1));
  await b.close(); })();
