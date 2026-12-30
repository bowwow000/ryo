const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1000, height: 800 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  await p.evaluate(() => { closeNewDialog(); $('#palette').classList.add('collapsed'); view.s = 2.5; view.cx = 50; view.cy = 100; redraw(); });
  const box = await p.locator('#cv').boundingBox();
  const S = (x, y) => p.evaluate(([x, y]) => toS({x, y}), [x, y]);
  const mv = async (x, y) => { const s = await S(x, y); await p.mouse.move(box.x + s.x, box.y + s.y, {steps: 4}); };
  const click = async (x, y) => { await mv(x, y); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(60); };
  await p.keyboard.press('r'); await click(0, 0); await mv(100, 200); await p.keyboard.type('100'); await p.keyboard.press('Tab'); await p.keyboard.type('200'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  console.log(await p.evaluate(() => {
    const out = [JSON.stringify(doc.pts)];
    PT('p2').y = 190;
    const lock = frozenPts(); lock.add('p2');
    const sys = buildSystem(lock);
    out.push('X=' + JSON.stringify([...sys.X]) + ' idx=' + JSON.stringify(sys.idx));
    out.push('consts=' + sys.consts.map(q => q.cid + ':' + q.f()).join(' '));
    for (const g of components(sys.eqs, sys.X.length)) {
      const r = lmSolve(g, sys.X, 25);
      out.push(r + ' ' + g.map(q => q.cid + '[' + q.vars + ']=' + q.f().toFixed(3)).join(' '));
    }
    return out.join('\n');
  }));
  await b.close(); })();
