const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1000, height: 700 }, hasTouch: true }); const p = await ctx.newPage();
  p.on('console', m => console.log('LOG', m.text())); p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  await p.evaluate(() => { closeNewDialog(); insertTemplate('strikeAU', false); sel.clear(); fitView(); redraw(); });
  const cdp = await ctx.newCDPSession(p);
  const r = await p.evaluate(() => { const b = cv.getBoundingClientRect(); return { l: b.left, t: b.top }; });
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: r.l + q[0], y: r.t + q[1], id: i })) });
  const X = () => p.evaluate(() => Math.min(...Object.values(doc.ents).filter(e => e.type === 'line' && !e.cons).map(e => PT(e.a).x)).toFixed(2));
  const s = await p.evaluate(() => { const ln = Object.values(doc.ents).filter(e => e.type === 'line' && !e.cons && Math.abs(PT(e.a).x - PT(e.b).x) < 1e-6); const e = ln[0]; return toS({ x: PT(e.a).x, y: PT(e.a).y * 0.3 + PT(e.b).y * 0.7 }); });
  console.log('x0', await X());
  await T('touchStart', [[s.x, s.y]]); await p.waitForTimeout(120);
  for (let i = 1; i <= 4; i++) await T('touchMove', [[s.x + i * 20, s.y]]);
  console.log('dragging', await X());
  await T('touchStart', [[s.x + 80, s.y], [s.x + 200, s.y]]);
  for (let i = 1; i <= 3; i++) await T('touchMove', [[s.x + 80, s.y + i * 10], [s.x + 200, s.y + i * 10]]);
  await T('touchEnd', []); await p.waitForTimeout(100);
  console.log('after 2-finger', await X(), 'undo', await p.evaluate(() => undoStack.length));
  // 線ツール: タップ 2 回で線
  await p.evaluate(() => setTool('line'));
  const n0 = await p.evaluate(() => Object.keys(doc.ents).length);
  for (const q of [[100, 100], [250, 120]]) { await T('touchStart', [q]); await p.waitForTimeout(20); await T('touchEnd', []); await p.waitForTimeout(150); }
  console.log('before esc', await p.evaluate(() => Object.keys(doc.ents).length - 0), await p.evaluate(() => tool.name));
  await p.evaluate(() => tool.esc && tool.esc());
  console.log('line ents +', await p.evaluate(() => Object.keys(doc.ents).length) - n0);
  await b.close(); })();
