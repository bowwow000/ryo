// 3D: 保存してあったデザインが開けないとき、元のデータを取っておき、ファイルに保存できる（上書きでなくさない）
const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true }); const p = await ctx.newPage(); const bad = [];
  const ready = () => p.waitForFunction(() => window.cad3d?.SK, null, { timeout: 60000 });
  await p.goto('http://localhost:8123/cad3d/'); await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await p.reload(); await ready();
  await p.evaluate(() => { const C = window.cad3d; const keep = doc; let d; try { doc = newDoc(); const a = addPt(0, 0), b2 = addPt(50, 0), c = addPt(50, 100), e = addPt(0, 100); addLine(a, b2); addLine(b2, c); addLine(c, e); addLine(e, a); d = JSON.parse(JSON.stringify(doc)); } finally { doc = keep; }
    const g = C.regionsOf(d)[0], D = C.blank(); D.name = '大事な板'; D.feats = [{ id: 1, type: 'sketch', name: 'S1', plane: { kind: 'origin', p: 'XY' }, doc: d }, { id: 2, type: 'extrude', name: 'E1', profiles: [{ sk: 1, ents: g.ents, pt: g.pt }], mode: 'one', all: false, dist: 10, dist2: 0, op: 'new' }]; D.seq = 3; C.reset(D); });
  // 1) 中身が少し壊れている（線の端の点がない）
  const broken = await p.evaluate(() => { const d = JSON.parse(localStorage.getItem('sketchcad3d.design')); const e = Object.values(d.feats[0].doc.ents)[0]; delete d.feats[0].doc.pts[e.a]; const s = JSON.stringify(d); localStorage.setItem('sketchcad3d.design', s); sessionStorage.clear(); return s; });
  await p.reload(); await ready(); await p.waitForSelector('#dlg[open] .keep');
  console.log(await p.textContent('#dlg h3'));
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('#dlg .keep')]); const got = fs.readFileSync(await dl.path(), 'utf8');
  console.log('ファイル名', dl.suggestedFilename()); if (got !== broken || !dl.suggestedFilename().startsWith('大事な板')) bad.push('ファイル');
  // 何か操作して上書きされても、元のデータは残っていて、メニューから保存できる
  await p.evaluate(() => { const i = document.getElementById('dname'); i.value = '新しい作業'; i.dispatchEvent(new Event('change', { bubbles: true })); });
  if (await p.evaluate(() => localStorage.getItem('sketchcad3d.design.broken')) !== broken) bad.push('控え');
  await p.click('#b-file'); if (!await p.getByText('開けなかったデザインを保存').count()) bad.push('メニュー'); await p.keyboard.press('Escape');
  // 2) 読めない中身（JSON でない）
  await p.evaluate(() => { localStorage.setItem('sketchcad3d.design', '{こわれた'); sessionStorage.clear(); });
  await p.reload(); await ready(); await p.waitForSelector('#dlg[open] .keep').catch(() => bad.push('読めない中身の知らせ'));
  if (await p.evaluate(() => localStorage.getItem('sketchcad3d.design.broken')) !== '{こわれた') bad.push('読めない中身の控え');
  // 3) ふつうのデザインでは何も出ない
  await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await p.reload(); await ready(); await p.waitForTimeout(500);
  if (await p.evaluate(() => document.getElementById('dlg').open || localStorage.getItem('sketchcad3d.design.broken') !== null)) bad.push('ふつうのデザイン');
  await b.close(); if (bad.length) { console.log('NG ' + bad.join(' / ')); process.exit(1); } console.log('ok'); })();
