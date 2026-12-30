const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1000, height: 700 }, hasTouch: true }); const p = await ctx.newPage();
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  await p.evaluate(() => { closeNewDialog(); insertTemplate('strikeAU', true); });
  await p.waitForTimeout(200);
  const cdp = await ctx.newCDPSession(p);
  const r = await p.evaluate(() => { const b = cv.getBoundingClientRect(); return { l: b.left, t: b.top }; });
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: r.l + q[0], y: r.t + q[1], id: i })) });
  const s = await p.evaluate(() => { const bx = dimBoxes.find(b => doc.cons[b.id].type === 'hdist' && Math.abs(doc.cons[b.id].v - 19) < 1e-6) || dimBoxes[0]; return { x: (bx.x0 + bx.x1) / 2, y: (bx.y0 + bx.y1) / 2 }; });
  for (let i = 0; i < 1; i++) { await T('touchStart', [[s.x, s.y]]); await p.waitForTimeout(20); await T('touchEnd', []); await p.waitForTimeout(60); }
  await p.waitForTimeout(200);
  console.log('active:', await p.evaluate(() => document.activeElement.tagName + ' ' + (document.activeElement.value || '')));
  await b.close(); })();
