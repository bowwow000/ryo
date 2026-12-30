const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1000, height: 700 }, hasTouch: true }); const p = await ctx.newPage();
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  await p.evaluate(() => { closeNewDialog(); insertTemplate('esc31', true); sel.clear(); fitView(); redraw(); });
  await p.waitForTimeout(200);
  const cdp = await ctx.newCDPSession(p);
  const r = await p.evaluate(() => { const b = cv.getBoundingClientRect(); return { l: b.left, t: b.top }; });
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: r.l + q[0], y: r.t + q[1], id: i })) });
  const V = () => p.evaluate(() => ({ cx: +view.cx.toFixed(2), cy: +view.cy.toFixed(2), s: +view.s.toFixed(3), sel: sel.size, undo: undoStack.length }));
  console.log('start', JSON.stringify(await V()));
  // 2 本指でパン（右へ 100、下へ 50）
  await T('touchStart', [[300, 300], [400, 300]]);
  for (let i = 1; i <= 5; i++) await T('touchMove', [[300 + i * 20, 300 + i * 10], [400 + i * 20, 300 + i * 10]]);
  await T('touchEnd', []);
  console.log('pan  ', JSON.stringify(await V()));
  // ピンチで 2 倍
  await T('touchStart', [[300, 300], [400, 300]]);
  for (let i = 1; i <= 5; i++) await T('touchMove', [[300 - i * 10, 300], [400 + i * 10, 300]]);
  await T('touchEnd', []);
  console.log('pinch', JSON.stringify(await V()));
  // 1 本指のタップで線を選ぶ
  await p.evaluate(() => { fitView(); });
  const s = await p.evaluate(() => { const e = Object.values(doc.ents).find(e => e.type === 'line' && !e.cons); const A = PT(e.a), B = PT(e.b); return toS({ x: A.x * 0.6 + B.x * 0.4, y: A.y * 0.6 + B.y * 0.4 }); });
  console.log('s', JSON.stringify(s), await p.evaluate(([x,y]) => pick(x,y), [s.x, s.y]), await p.evaluate(() => [W,H]));
  await T('touchStart', [[s.x, s.y]]); await p.waitForTimeout(30); await T('touchEnd', []); await p.waitForTimeout(150);
  console.log('tap  ', JSON.stringify(await V()));
  // 1 本指で空白から範囲選択
  await T('touchStart', [[5, 5]]); await p.waitForTimeout(120);
  for (let i = 1; i <= 8; i++) await T('touchMove', [[5 + i * 110, 5 + i * 80]]);
  await T('touchEnd', []); await p.waitForTimeout(100);
  console.log('box  ', JSON.stringify(await V()));
  await b.close(); })();
