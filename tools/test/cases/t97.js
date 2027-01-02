// 3D 0.44.0: 穴は、白い丸（スケッチの点・角・辺の中点・円の中心）にだけ開けられる。面の何もない所は案内が出るだけ。前の版の「面の好きな所の穴」は形が変わらず、数字で直せる
// 練習の間は、寸法の表示を切っていても寸法が出る（設定は変えない）。2D と 3D
const { chromium } = require('playwright'), A = require('assert'), D = (process.env.LSC_WORK || '/tmp/lsc-test') + '/shots/';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), er = [], off = () => { if (!localStorage.getItem('sketchcad.settings')) localStorage.setItem('sketchcad.settings', JSON.stringify({ dims: false, osnap: false, layerColorV2: true })); };
  const open = async (u) => { const p = await (await b.newContext({ viewport: { width: 1300, height: 850 } })).newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => er.push(e.message)); p.on('dialog', (d) => d.accept()); await p.addInitScript(off); await p.goto('http://localhost:8123/' + u); return p; };
  const three = async () => {
    const p = await open('cad3d/'), E = (f, a) => p.evaluate(f, a); await p.waitForFunction(() => window.cad3d?.SK, null, { timeout: 45000 });
    // 60×120×3 の板。スケッチ 1 には、描いた点 (20, 30) もある（押し出すとスケッチは隠れる）
    await E(() => { const C = cad3d, keep = doc; let d; doc = newDoc(); const q = [[0, 0], [60, 0], [60, 120], [0, 120]].map(([x, y]) => addPt(x, y)); q.forEach((a, i) => addLine(a, q[(i + 1) % 4])); addPt(20, 30, { user: true }); d = JSON.parse(JSON.stringify(doc)); doc = keep; const g = C.regionsOf(d)[0];
      window.base = { ...C.blank(), feats: [{ id: 1, type: 'sketch', name: 'S', plane: { kind: 'origin', p: 'XY' }, doc: d }, { id: 2, type: 'extrude', name: 'E', profiles: [{ sk: 1, ents: g.ents, pt: g.pt }], mode: 'one', all: false, dist: 3, dist2: 0, op: 'new', skip: [] }], seq: 3, vis: { 1: false } }; C.reset(JSON.parse(JSON.stringify(base))); C.view.home(0); }); await p.waitForTimeout(300);
    const clk = async (q) => { const [x, y] = await E((w) => { const [a, c] = cad3d.view.screen(w), r = document.querySelector('#cv').getBoundingClientRect(); return [a + r.left, c + r.top]; }, q); await p.mouse.move(x, y); await p.mouse.click(x, y); await p.waitForTimeout(80); }, pos = () => E(() => cad3d.cmd.feat.pos.map((h) => (h.sk ? 'sk' + h.sk : h.pin ? 'pin' : 'old'))), vol = () => E(() => cad3d.K.volumeOf([...cad3d.stateAt(cad3d.end()).bodies.values()][0])), near = (a, c, m) => A(Math.abs(a - c) < 1, `${m} ${a} ${c}`);
    await p.click('.rbtn[data-id=hole]'); await clk([40, 60, 3]); A.deepEqual(await pos(), [], '面の上には開かない'); A.match(await p.innerText('#toast'), /白い丸/);
    await p.screenshot({ path: D + 't97.png' });

    // 角や辺の中点は向きが決まらないので、選んだ面の点だけに丸が出て、穴はその面にまっすぐ入る（押す場所で変わらない）
    const spots = () => E(() => cad3d.view.spots.filter((q) => !q.sk).length), dir = () => E(() => cad3d.K.holePoints(cad3d.cmd.base, cad3d.cmd.feat, cad3d.K.context(cad3d.D.feats)).map((h) => h.z.map((v) => Math.round(v) + 0).join())), face = () => E(() => !!cad3d.cmd.face);
    A.equal(await face(), true); A.equal(await spots(), 8, '上の面の角 4 つと辺 4 つ'); await p.click('#cmd [data-c=noface]'); A.equal(await spots(), 0, '面を選ばないと角や辺には出ない'); await clk([0, 120, 3]); A.deepEqual(await pos(), [], '角だけでは開かない');
    await p.keyboard.press('Escape'); await clk([40, 60, 3]); await p.click('.rbtn[data-id=hole]'); A.equal(await face(), true, '先に選んだ面で始まる'); for (const d of [-4, 4]) { await clk([60, 60 + d * 0.2, 3]); A.deepEqual(await dir(), ['0,0,1'], '辺のどちら側を押しても下向き'); await clk([60, 60, 3]); A.deepEqual(await pos(), []); }
    await clk([60, 60, 3]); await clk([60, 80, 1.5]); await p.screenshot({ path: D + 't97b.png' }); await clk([60, 60, 3]); A.deepEqual(await dir(), ['1,0,0'], '横の面を選び直して同じ点を押すと、横向きに替わる'); await clk([60, 60, 3]); A.deepEqual(await pos(), [], 'もう一度押すと外れる');
    await clk([40, 60, 3]); await clk([0, 120, 0]); A.deepEqual(await pos(), [], '物の陰の角は選べない');
    await clk([0, 120, 3]); A.deepEqual(await pos(), ['pin'], '角'); A.equal(await p.locator('#cmd [data-num^=pos]').count(), 0, '点に付けた穴は数字で動かさない'); await clk([0, 120, 3]); A.deepEqual(await pos(), [], 'もう一度押すと外れる');
    await clk([20, 30, 0]); A.deepEqual(await pos(), ['sk1'], '隠れたスケッチの点'); await p.fill('[data-num=d]', '10'); await p.click('[data-c=ok]'); await p.waitForTimeout(200); near(await vol(), 21600 - Math.PI * 25 * 3, '点の穴'); A.equal(await E(() => [cad3d.view.spots, cad3d.view.g.spots.children.length].join()), ',0', '終わると白い丸も消える');
    // 点を動かすと付いてくる
    A(await E(() => { const C = cad3d, d = JSON.parse(JSON.stringify(C.D)), q = Object.values(d.feats[0].doc.pts).find((t) => t.user && t.x === 20); q.x = 25; C.reset(d); const s = [...C.stateAt(C.end()).bodies.values()][0]; return C.K.shapeInfo(s).edges.some((_, i) => { const e = C.K.edgeInfo(s, i); return e.t === 'CIRCLE' && Math.abs(e.c[0] - 25) < 1e-6; }); }), '点と一緒に動く');
    // 開いた穴の中心（下に面のない所）も選べて、上の面に付く。ザグリ φ16 深さ 1
    await p.click('.rbtn[data-id=hole]'); A.equal(await face(), false); await clk([25, 30, 3]); A.equal((await pos()).length, 1, '円の中心'); await E(() => { cad3d.cmd.feat.kind = 'cbore'; }); await p.click('#cmd [data-seg=all][data-v=true]'); for (const [k, v] of [['d2', 16], ['h2', 1], ['d', 10]]) { await p.fill(`[data-num=${k}]`, String(v)); await p.keyboard.press('Tab'); } await p.click('[data-c=ok]'); await p.waitForTimeout(200); near(await vol(), 21600 - Math.PI * (25 * 3 + (64 - 25)), 'ザグリ');
    // 前の版の穴
    await E(() => { const C = cad3d, d = JSON.parse(JSON.stringify(base)); C.reset(d); const s = C.stateAt(C.end()), id = [...s.bodies.keys()][0], q = s.bodies.get(id), i = C.K.shapeInfo(q).faces.findIndex((_, k) => { const f = C.K.faceInfo(q, k); return f.n?.[2] > 0.9; }); d.feats.push({ id: 3, type: 'hole', name: '穴1', pos: [{ ref: C.K.makeRef(s, id, 'face', i), by: C.K.poseOf(s, id), u: 40, v: 60 }], kind: 'plain', d: 10, d2: 8, ang2: 90, h2: 3, all: true, depth: 10, own: true }); d.seq = 4; C.reset(JSON.parse(JSON.stringify(d))); });
    near(await vol(), 21600 - Math.PI * 75, '前の版の穴'); await E(() => cad3d.startCmd('hole', cad3d.D.feats[2])); A.equal(await p.locator('#cmd [data-num^=pos]').count(), 2); await p.fill('[data-num="pos.0.u"]', '0'); await p.click('[data-c=ok]'); await p.waitForTimeout(200); near(await vol(), 21600 - Math.PI * 37.5, '数字で直せる');
    await p.context().close();
  };
  const two = async () => {
    const p = await open('cad/'), E = (f) => p.evaluate(f); await p.waitForTimeout(400); await E(() => startLesson(LESSONS.findIndex((l) => l.id === 'b'))); await p.waitForTimeout(400);
    const r = await E(() => { doc = newDoc(); const a = addPt(0, 0), c = addPt(50, 0); addLine(a, c); addCon({ type: 'hdist', p: a, q: c, v: 50, pos: { t: 25, h: 10 } }); render(); const on = dimBoxes.length, set = settings.dims; stopLesson(); render(); return [on > 0, set, dimBoxes.length, JSON.parse(localStorage.getItem(SETTINGS_KEY)).dims]; }); A.deepEqual(r, [true, false, 0, false], '2D の練習の間だけ寸法が出る'); await p.context().close();
  };
  await Promise.all([three(), two()]); A.deepEqual(er, []); console.log('ok'); await b.close();
})().catch((e) => { console.error('NG', e.message); process.exit(1); });
