const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 900 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') console.log('CONSOLE ' + m.text()); });
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  const load = (f) => fs.readFileSync(((process.env.LSC_WORK||'/tmp/lsc-test')+'/dxfin/') + f + '.dxf').toString('base64');
  await p.evaluate(async (b64) => { closeNewDialog(); $('#palette').classList.add('collapsed');
    await onFileChosen(new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'LA.dxf')); }, load('LA'));
  // キレイ（ふつう）を全体に
  await p.evaluate(() => { const res = tidyAnalyze(); commit(() => tidyApply(res, { dup: 1, join: 1, text: 1, aux: 1, hatch: 1, table: 1 }, 'hide')); });
  await p.evaluate(async (b64) => { await overlayDXF(new File([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], 'AU.dxf')); }, load('AU'));
  // 選択中の AU にキレイ（tool 経由）
  await p.evaluate(() => setTool('tidy')); await p.waitForTimeout(100);
  console.log('tidy panel:', (await p.locator('#tidy-opts').innerText()).replace(/\n/g, ' | '));
  await p.locator('#tidy-opts [data-lv="3"]').click(); await p.locator('#tidy-opts [data-cat="center"]').uncheck();
  await p.locator('#tidy-opts .go').click(); await p.waitForTimeout(100); await p.keyboard.press('Escape');
  console.log('layers', await p.evaluate(() => doc.layers.map(l => l.name + (l.visible === false ? '(隠)' : '')).join(' ')));
  // AU のケース側面図を範囲で選ぶ（シリンダー中心のまわり）
  const n = await p.evaluate(() => {
    const C = { x: 598.2, y: 467.4 }; const box = { x0: C.x - 110, x1: C.x + 140, y0: C.y - 330, y1: C.y + 90 };
    sel.clear();
    for (const id in doc.ents) { const e = doc.ents[id]; if (!/AU/.test(entGroup(e)) || !entVisible(e)) continue;
      const ps = entSamples(e, 8); if (ps.every(q => q.x > box.x0 && q.x < box.x1 && q.y > box.y0 && q.y < box.y1)) sel.add('e:' + id); }
    view.cx = 520; view.cy = 330; view.s = 1.6; redraw(); return sel.size; });
  console.log('selected', n);
  await p.screenshot({ path: 'ov2.png' });
  // 移動: ボタン → 基準点(AU シリンダー中心) → 移動先(LA シリンダー中心)
  const box = await p.locator('#cv').boundingBox();
  const S = (x, y) => p.evaluate(([x, y]) => toS({x, y}), [x, y]);
  console.log('SNAPB', await p.evaluate(() => { const s = toS({x:598.5,y:467.6}); return JSON.stringify(snapGeo(s.x+2, s.y-1)); })); console.log('SNAPD', await p.evaluate(() => { const s = toS({x:454,y:462.5}); return JSON.stringify(snapGeo(s.x+2, s.y+2)); })); console.log('vis', await p.evaluate(() => Object.values(doc.ents).filter(e => e.type==='circle' && Math.abs(e.r-19)<1e-6).map(e => entLayer(e).name+':'+entVisible(e)+':'+(PT(e.c).x)).join(' ')));
  await p.locator('.rbtn[data-id="move"]').click();
  let s = await S(598.2 + 0.3, 467.4 + 0.2); await p.mouse.move(box.x + s.x + 2, box.y + s.y - 1); await p.mouse.down(); await p.mouse.up();
  s = await S(454, 462.5); await p.mouse.move(box.x + s.x + 2, box.y + s.y + 2, { steps: 5 }); await p.waitForTimeout(50);
  await p.screenshot({ path: 'ov3.png' });
  await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(100);
  console.log('toast', await p.locator('#toast').textContent());
  console.log('AU cyl now', await p.evaluate(() => Object.values(doc.ents).filter(e => e.type === 'circle' && /AU/.test(entGroup(e)) && Math.abs(e.r - 19) < 1e-6).map(e => PT(e.c).x.toFixed(3) + ',' + PT(e.c).y.toFixed(3)).join(' ')));
  await p.evaluate(() => { sel.clear(); view.cx = 454; view.cy = 400; view.s = 4; redraw(); });
  await p.screenshot({ path: 'ov4.png' });
  await p.click('.rgroup:has([data-id="compare"]) .rlabel'); await p.click('[data-run="compare"]'); await p.waitForTimeout(300);
  console.log('cmp:', (await p.locator('#tidy-opts').innerText()).replace(/\n/g, ' | '));
  await p.screenshot({ path: 'ov5.png' });
  await p.keyboard.press('Escape');
  await p.click('.rgroup:has([data-id="measure"]) .rlabel'); await p.click('[data-run="measure"]');
  s = await S(454, 462.5); await p.mouse.click(box.x + s.x + 1, box.y + s.y + 1);
  s = await S(454, 382.5); await p.mouse.move(box.x + s.x + 1, box.y + s.y); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(80);
  console.log('measure', await p.locator('#toast').textContent());
  await p.screenshot({ path: 'ov6.png' });
  await b.close(); })();
