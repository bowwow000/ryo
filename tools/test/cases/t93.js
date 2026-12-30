// 3D 0.40.1: 円筒錠（UH・US・ULW）を「扉・錠を置く」に置ける。「錠の交換」の 3D で、内側の板の縁が板と同じ所に出る。
// 「合うか調べる」の注意は 2D 版の「おすすめエスカ」と同じ見方（シリンダーは胴 φ32、ねじは φ4、新しい錠の穴に重なる前の穴は数えない）。本当に当たる物の注意は残る
const { chromium } = require('playwright'); const A = require('assert');
(async () => { const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }); const cx = await b.newContext({ viewport: { width: 1366, height: 900 } });
  const p = await cx.newPage(); p.on('pageerror', (e) => { console.log('E', e.message); process.exitCode = 1; }); p.on('dialog', (d) => d.accept());
  // 円筒錠: どのバックセットでも置ける。ケースの奥が先端より手前になる値は断る
  await p.goto('http://localhost:8123/cad3d/'); await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await p.reload(); await p.waitForFunction(() => window.cad3d?.SK, null, { timeout: 60000 });
  const r = await p.evaluate(async () => { const C = window.cad3d, M = await import('#cases'), bad = []; const put = (cid, bs, side, back) => { const D = C.blank(), s0 = M.caseStart(cid, bs); if (back !== undefined) s0.dims.back = back; D.feats = [{ id: 1, type: 'lockset', name: 'L', cid, door: true, T: 40, bs: s0.bs, side, dims: s0.dims, prov: [] }]; D.seq = 2; C.reset(D); return [C.stateAt(C.end()).bodies.size, C.hist.map((h) => h.error).filter(Boolean).join()]; };
    for (const id of ['caseGUH', 'caseGUS', 'caseGULW']) for (const bs of M.caseBy(id).bs) for (const side of ['R', 'L']) { const q = put(id, bs, side); if (q[0] < 3 || q[1]) bad.push([id, bs, side, ...q]); }
    return { bad, deep: put('caseGUH', 60, 'R', -58)[1], la: put('caseLA', 64, 'R')[0] }; });
  A.deepEqual(r.bad, []); A(/小さすぎます/.test(r.deep)); A(r.la >= 3);
  // 錠の交換 → 3D: 縁のある板（EAL19-1）の内側の縁が、板と同じ所に出る
  await p.goto('http://localhost:8123/cad/'); await p.waitForTimeout(400);
  for (const dir of [1, -1]) { await p.evaluate((dir) => { closeNewDialog(); if (!kjBox) kokanStart(); Object.assign(kj, kjNew(), { dir, i: 2 }); kjCalc = null; kjDraw(); kj.esc = 'tpl:eal19'; kjGo(3); }, dir); await p.waitForTimeout(300);
    const fr = p.frames().find((x) => /fit\.html\?kokan/.test(x.url())); await fr.waitForFunction(() => window.cad3d && cad3d.bodies?.some((q) => /^p/.test(q.key)));
    const xs = await fr.evaluate(async () => { const P = await import('#profile'); return cad3d.bodies.filter((q) => /^p/.test(q.key)).map((q) => q.prisms.map((m) => { const bx = P.profileBox(m.profile); return [bx.x0, bx.x1].map((x) => +(m.frame.o[0] + m.frame.x[0] * x).toFixed(2)).sort((a, c) => a - c); })); });
    A.equal(xs.length, 2); for (const pr of xs) { A.equal(pr.length, 2); A.deepEqual(pr[0], pr[1]); } A.deepEqual(xs[0][0], xs[1][0]); }
  // 合うか調べる
  const f = await cx.newPage(); f.on('pageerror', (e) => { console.log('E', e.message); process.exitCode = 1; });
  await f.goto('http://localhost:8123/cad3d/fit.html'); await f.waitForFunction(() => window.cad3d); await f.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await f.reload(); await f.waitForFunction(() => window.cad3d);
  const set = async (cid, bs, tpl, old = []) => { await f.evaluate(([cid, old]) => { const s = cad3d.st; s.door.old = old; cad3d.st = s; const sel = document.querySelector('#case-sel'); if (sel.value !== cid) { sel.value = cid; sel.dispatchEvent(new Event('change', { bubbles: true })); } }, [cid, old]); await f.waitForTimeout(200); };
  const swapTo = async (name) => { for (let i = 0; i < 60; i++) { if ((await f.evaluate(() => cad3d.st.plates[0].name)) === name) return true; await f.click('[data-act=next][data-i="0"]'); await f.waitForTimeout(120); } return false; };
  const out = () => f.evaluate(() => [...document.querySelectorAll('.checks li')].filter((l) => /^外/.test(l.textContent)).map((l) => l.className + ':' + l.textContent));
  // 純正の EAL19-1 を AU に: 黄色なし。板の穴が扉の穴より小さいことは伝える
  await set('miwaAU', 76); A(await swapTo('MIWA EAL19-1')); let c = await out(); A(!c.some((x) => /^(warn|bad)/.test(x)), c.join('\n')); A(c.some((x) => /^ok:.*シリンダーの胴（φ32）は通る/.test(x)));
  // 「◀ ▶」で出る品は、穴にかぶる注意が出ない（AU・LA・GOAL LG・AHL）
  for (const id of ['miwaAU', 'caseLA', 'caseGLG', 'caseGAHL']) { await set(id, id === 'caseLA' || id === 'caseGLG' ? 64 : 76); const n = await f.evaluate(() => +(/\/ (\d+)/.exec(document.querySelector('.cnt').textContent) || [0, 0])[1]); A(n >= 3, id + ' ' + n);
    for (let i = 0; i < n; i++) { await f.click('[data-act=next][data-i="0"]'); await f.waitForTimeout(60); c = await out(); A(!c.some((x) => /^warn.*(穴（φ[\d.]+）に板が)/.test(x)), id + '\n' + c.join('\n')); } }
  // 本当に当たる物は残る: ねじの所に穴のない板、シリンダーの胴より小さい穴
  await set('caseLA', 64); A(await swapTo('MIWA ELA2074')); c = await out(); A(c.some((x) => /^warn.*左右のビス（間隔 34）の所に、板の穴がない/.test(x)), c.join('\n'));
  A.equal(await f.evaluate(async () => { const S = await import('#solid'), P = await import('#profile'); const sec = S.profileSection([{ outer: P.rectLoop(-40, -40, 40, 40), holes: [{ loop: P.circleLoop(0, 0, 14, false) }] }]); return [S.coverRatio(sec, 0, 0, 32) > 0.002, S.coverRatio(sec, 0, 0, 27) < 0.002, +S.hiddenRatio(sec, 10, 0, 20, []).toFixed(2) < 1, +S.hiddenRatio(sec, 10, 0, 20, [[0, 0, 60]]).toFixed(3)].join(); }), 'true,true,true,1');
  // 前の穴: 新しい錠の穴に重なる所は「見える」に数えない（LA 64 → AU 76 と No.31）。板の外に出る穴は見える
  await set('miwaAU', 76, null, [{ d: 38, x: 64, y: 95 }, { d: 15, x: 64, y: 0 }]); A(await swapTo('NLS No.31 MH・AM・AU用（新）')); c = await out(); A.equal(c.filter((x) => /^ok:.*前の穴 φ(38|15) は隠れる/.test(x)).length, 2, c.join('\n'));
  await set('miwaAU', 76, null, [{ d: 20, x: 130, y: 300 }]); c = await out(); A(c.some((x) => /^warn.*前の穴 φ20 が見える/.test(x)), c.join('\n'));
  console.log('ok'); await b.close(); })().catch((e) => { console.log('FAIL', e.message, e.stack.split('\n').find((l) => /t93/.test(l))); process.exit(1); });
