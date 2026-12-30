const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1000, height: 700 }, hasTouch: true }); const p = await ctx.newPage();
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  await p.evaluate(() => { closeNewDialog(); setTool('line'); window._log = []; cv.addEventListener('pointerdown', e => _log.push('down ' + e.pointerType + ' ' + e.button), true); cv.addEventListener('pointerup', e => _log.push('up'), true); });
  const cdp = await ctx.newCDPSession(p);
  const r = await p.evaluate(() => { const b = cv.getBoundingClientRect(); return { l: b.left, t: b.top }; });
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((q, i) => ({ x: r.l + q[0], y: r.t + q[1], id: i })) });
  for (const q of [[100, 100], [250, 120]]) { await T('touchStart', [q]); await p.waitForTimeout(20); await T('touchEnd', []); await p.waitForTimeout(150);
    console.log(await p.evaluate(([x, y]) => document.elementFromPoint(x, y).id || document.elementFromPoint(x, y).className, [r.l + 250, r.t + 120])); }
  console.log(await p.evaluate(() => _log.join(', ')), await p.evaluate(() => Object.keys(doc.ents).length));
  await b.close(); })();
