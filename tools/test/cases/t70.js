// 3D: スケッチの途中で読み込み直しても、描きかけが開き直される（新しいスケッチ・前からあるスケッチ）。終了すれば描きかけの控えは消える
const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 900 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  const ready = () => p.waitForFunction(() => window.cad3d?.SK, null, { timeout: 60000 }), inSk = () => p.waitForFunction(() => document.body.classList.contains('sketching'), null, { timeout: 15000 });
  const ents = () => p.evaluate(() => Object.keys(window.cad3d.SK.peek ? JSON.parse(window.cad3d.SK.peek()).ents : {}).length), drafts = () => p.evaluate(() => Object.keys(localStorage).filter((k) => k.includes('.draft.')).length), bad = [];
  await p.goto('http://localhost:8123/cad3d/'); await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await p.reload(); await ready();
  // 1) 新しいスケッチを描いてすぐ読み込み直す
  await p.evaluate(() => { const C = window.cad3d; C.startCmd('sketch'); C.cmd.feat.plane = { kind: 'origin', p: 'XY' }; C.okCmd(); }); await inSk();
  await p.evaluate(() => { const w = document.getElementById('sk').contentWindow; const a = w.addPt(0, 0), b2 = w.addPt(30, 0), c = w.addPt(30, 20), d = w.addPt(0, 20); w.addLine(a, b2); w.addLine(b2, c); w.addLine(c, d); w.addLine(d, a); w.redraw(); });
  await p.reload(); await ready(); await inSk().catch(() => {});
  const n1 = await ents(); console.log('新しいスケッチ: 開き直した線', n1); if (n1 !== 4) bad.push('新しいスケッチ');
  await p.click('#b-finish'); await p.waitForTimeout(700);
  const f1 = await p.evaluate(() => window.cad3d.D.feats.map((f) => f.type + ':' + Object.keys(f.doc.ents).length).join()); console.log('終了後', f1, '控え', await drafts()); if (f1 !== 'sketch:4' || await drafts()) bad.push('終了後');
  // 2) 前からあるスケッチを直している途中（1.5 秒ごとの控えを待つ）
  await p.evaluate(() => document.querySelector('#tl [data-i="0"]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))); await inSk();
  await p.evaluate(() => { const w = document.getElementById('sk').contentWindow; const c = w.addPt(15, 10); w.addCircle(c, 4); w.redraw(); }); await p.waitForTimeout(2200);
  if (await drafts() !== 1) bad.push('1.5 秒ごとの控え');
  await p.reload(); await ready(); await inSk().catch(() => {});
  const n2 = await ents(); console.log('前からあるスケッチ: 開き直した図形', n2); if (n2 !== 5) bad.push('前からあるスケッチ');
  await p.click('#b-finish'); await p.waitForTimeout(700);
  const f2 = await p.evaluate(() => JSON.parse(localStorage.getItem('sketchcad3d.design')).feats.map((f) => f.type + ':' + Object.keys(f.doc.ents).length).join()); console.log('保存の中身', f2); if (f2 !== 'sketch:5' || await drafts()) bad.push('保存');
  // 3) 何も変えずに読み込み直したら、スケッチは開かない
  await p.evaluate(() => document.querySelector('#tl [data-i="0"]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))); await inSk(); await p.waitForTimeout(1800);
  await p.reload(); await ready(); await p.waitForTimeout(1500); if (await p.evaluate(() => document.body.classList.contains('sketching'))) bad.push('変えていないのに開いた');
  await b.close(); if (bad.length) { console.log('NG ' + bad.join(' / ')); process.exit(1); } console.log('ok'); })();
