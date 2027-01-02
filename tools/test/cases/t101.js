// 3D 0.49.0: 穴の「ビス穴」と「皿（座繰り）」。M3〜M6 で大きさが入る、深さは距離が最初、前の版のザグリはそのまま直せる
const { chromium } = require('playwright'), A = require('assert'), D = (process.env.LSC_WORK || '/tmp/lsc-test') + '/shots/';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), er = [], p = await b.newPage({ viewport: { width: 1300, height: 850 } }), E = (f, a) => p.evaluate(f, a); p.setDefaultTimeout(8000); p.on('pageerror', (e) => er.push(e.message));
  await p.goto('http://localhost:8123/cad3d/'); await p.waitForFunction(() => window.cad3d?.SK, null, { timeout: 45000 });
  await E(() => { const C = cad3d, keep = doc; let d; doc = newDoc(); const q = [[0, 0], [60, 0], [60, 60], [0, 60]].map(([x, y]) => addPt(x, y)); q.forEach((a, i) => addLine(a, q[(i + 1) % 4])); window.pt = addPt(20, 30, { user: true }); d = JSON.parse(JSON.stringify(doc)); doc = keep; const g = C.regionsOf(d)[0];
    window.base = { ...C.blank(), feats: [{ id: 1, type: 'sketch', name: 'S', plane: { kind: 'origin', p: 'XY' }, doc: d }, { id: 2, type: 'extrude', name: 'E', profiles: [{ sk: 1, ents: g.ents, pt: g.pt }], mode: 'one', all: false, dist: -20, dist2: 0, op: 'new', skip: [] }], seq: 3, vis: { 1: false } };
    window.go = (x) => { const d2 = JSON.parse(JSON.stringify(base)); if (x) { d2.feats.push({ id: 3, type: 'hole', name: '穴1', pos: [{ sk: 1, pt }], own: true, ...x }); d2.seq = 4; } C.reset(d2); }; go(); });
  const F = () => E(() => { const f = cad3d.cmd.feat; return { kind: f.kind, d: f.d, d2: f.d2, all: f.all, depth: f.depth, err: cad3d.cmd.error }; }), hit = (t) => p.click(`#cmd button:text-is("${t}")`), cut = () => E(() => 72000 - cad3d.K.volumeOf([...cad3d.stateAt(cad3d.end()).bodies.values()][0])), near = (a, c, m) => A(Math.abs(a - c) < 0.5, `${m} ${a} ${c}`), on = () => p.$$eval('#cmd [data-screw].on', (l) => l.map((x) => x.textContent).join()), cyl = (d, h) => Math.PI * d * d / 4 * h;
  await E(() => { cad3d.startCmd('hole'); const C = cad3d; C.cmd.feat.pos = [{ sk: 1, pt }]; }); await hit('ビス穴');
  A.deepEqual(await F(), { kind: 'scr', d: 4.5, d2: 8, all: false, depth: 10, err: null }); A.equal(await on(), 'M4'); A.equal(await p.locator('#cmd button:text-is("ザグリ")').count(), 0);
  A.deepEqual(await p.$$eval('#cmd [data-seg=all]', (l) => l.map((x) => x.textContent + (x.classList.contains('on') ? '*' : ''))), ['距離*', '貫通']);
  await hit('M5'); A.equal((await F()).d, 5.5); await hit('ねじの下穴'); A.equal((await F()).d, 4.2, '用途を替えても M5'); await p.screenshot({ path: D + 't101.png' });
  await hit('皿（座繰り）'); A.deepEqual([(await F()).d, (await F()).d2, await on()], [5.5, 10, 'M5']); await p.screenshot({ path: D + 't101b.png' });
  await p.fill('[data-num=d]', '5'); await p.waitForTimeout(250); A.equal(await on(), '', '数字で直すと、呼びの色が消える'); await hit('M4'); await hit('OK'); await p.waitForTimeout(200);
  const cone = (Math.PI * 1.75 / 3) * (16 + 4 * 2.25 + 2.25 ** 2); near(await cut(), cone + cyl(4.5, 8.25), '皿 M4 深さ 10');
  // 前の版の穴: 貫通・ザグリのまま。直す画面にはザグリも出る
  await E(() => go({ kind: 'cbore', d: 4, d2: 10, ang2: 90, h2: 3, all: true, depth: 10 })); near(await cut(), cyl(10, 3) + cyl(4, 17), '前のザグリ');
  await E(() => cad3d.startCmd('hole', cad3d.D.feats[2])); A.equal(await p.locator('#cmd [data-seg=kind].on').innerText(), 'ザグリ'); A.equal(await p.locator('#cmd [data-num=h2]').count(), 1); A.equal((await F()).all, true); await hit('OK'); await p.waitForTimeout(200); near(await cut(), cyl(10, 3) + cyl(4, 17), '開いて閉じても同じ');
  await E(() => go({ kind: 'plain', d: 4, d2: 8, ang2: 90, h2: 3, all: true, depth: 10 })); await E(() => cad3d.startCmd('hole', cad3d.D.feats[2])); await hit('ビス穴'); A.equal((await F()).d, 4.5, '前の版の穴もビス穴に替えられる'); await hit('OK'); near(await cut(), cyl(4.5, 20), '貫通のまま');
  await p.setViewportSize({ width: 390, height: 780 }); await E(() => cad3d.startCmd('hole', cad3d.D.feats[2])); await p.screenshot({ path: D + 't101s.png' }); A(await p.$eval('#cmd .body', (q) => q.scrollWidth <= q.clientWidth + 1), '狭い画面でもはみ出さない');
  A.deepEqual(er, []); console.log('ok'); await b.close();
})().catch((e) => { console.error('NG', e.stack); process.exit(1); });
