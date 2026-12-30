const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 900 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  await p.evaluate(() => { closeNewDialog(); insertTemplate('esc31', true); });
  await p.waitForTimeout(300);
  const r = await p.evaluate(() => { const b = cv.getBoundingClientRect(); return { l: b.left, t: b.top, w: b.width, h: b.height }; });
  // 図面の右上の空き地から始めて、左下の端まで引っ張り自動スクロール → 全体が窓で囲まれるはず
  const s = await p.evaluate(() => toS({ x: 100, y: 260 }));
  await p.evaluate(() => { view.cx += 0; });
  await p.mouse.move(r.l + s.x, r.t + s.y); await p.mouse.down(); await p.mouse.move(r.l + 200, r.t + r.h - 2, { steps: 10 });
  await p.waitForTimeout(700); await p.screenshot({ path: 'edge.png' });
  await p.mouse.move(r.l + 150, r.t + r.h - 150, { steps: 3 });
  await p.mouse.up(); await p.waitForTimeout(200);
  console.log('sel', await p.evaluate(() => [...sel].filter(k => k[0] === 'e').length), 'ents', await p.evaluate(() => Object.keys(doc.ents).length));
  await b.close(); })();
