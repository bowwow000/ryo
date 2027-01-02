// 3D: スケッチ中に Shift+ドラッグで回して見る。斜めのまま描ける・拾える、正面に戻る、Shift+クリックは今までどおり。グリッドは、面に描くときは立体の上にも出て、原点の平面に描くときは立体と重なる所に出ない
const { chromium } = require('playwright'); const fs = require('fs'), W = process.env.LSC_WORK || '/tmp/lsc-test'; fs.mkdirSync(W, { recursive: true });
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 900 } }); const bad = [], ok = (n, v, x = '') => { console.log(v ? 'ok ' : 'NG ', n, x); if (!v) bad.push(n); };
  p.on('pageerror', e => { console.log('PAGEERR ' + e.message); bad.push('エラー'); });
  await p.goto('http://localhost:8123/cad3d/'); await p.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); await p.reload(); await p.waitForFunction(() => window.cad3d?.SK, null, { timeout: 60000 });
  const inSk = async () => { await p.waitForFunction(() => document.body.classList.contains('sketching'), null, { timeout: 15000 }); await p.waitForTimeout(200); };
  const sk = (f, a) => p.evaluate(([s, x]) => document.getElementById('sk').contentWindow.eval('(' + s + ')')(x), [f.toString(), a]);
  // 図面の点 → ページの位置（2D 側の計算と、3D のカメラの計算）
  const at2 = async (x, y) => { const r = await sk(([X, Y]) => { const q = toV(toS({ x: X, y: Y })), c = cv.getBoundingClientRect(); return [q.x + c.left, q.y + c.top]; }, [x, y]), f = await p.evaluate(() => { const a = document.getElementById('sk').getBoundingClientRect(); return [a.left, a.top]; }); return [r[0] + f[0], r[1] + f[1]]; };
  const at3 = (v) => p.evaluate((w) => { const q = window.cad3d.view.screen(w), c = document.getElementById('cv').getBoundingClientRect(); return [q[0] + c.left, q[1] + c.top]; }, v);
  const near = (a, c, t = 0.6) => Math.hypot(a[0] - c[0], a[1] - c[1]) < t, settle = () => p.waitForTimeout(120);
  const drag = async (a, c, o = {}) => { if (o.shift) await p.keyboard.down('Shift'); await p.mouse.move(...a); await p.mouse.down({ button: o.button || 'left' }); await p.mouse.move((a[0] + c[0]) / 2, (a[1] + c[1]) / 2, { steps: 4 }); await p.mouse.move(...c, { steps: 4 }); await p.mouse.up({ button: o.button || 'left' }); if (o.shift) await p.keyboard.up('Shift'); await settle(); };
  const tilt = () => sk(() => TILT && { ...TILT }), count = (t) => sk((k) => Object.values(doc.ents).filter((e) => e.type === k && e.layer !== 'LP').length, t);
  // 厚さ 10 の板（60×100、φ30 の穴）を作り、上の面にスケッチ
  await p.evaluate(() => { const C = window.cad3d; C.startCmd('sketch'); C.cmd.feat.plane = { kind: 'origin', p: 'XY' }; C.okCmd(); }); await inSk();
  await sk(() => { const q = [[0, 0], [60, 0], [60, 100], [0, 100]].map(([x, y]) => addPt(x, y)); q.forEach((a, i) => addLine(a, q[(i + 1) % 4])); addCircle(addPt(30, 70), 15); redraw(); }); await p.click('#b-finish'); await p.waitForTimeout(700);
  await p.evaluate(() => { const C = window.cad3d, s = C.D.feats[0]; C.startCmd('extrude'); const r = C.view.regions.slice().sort((a, c) => c.r.area - a.r.area)[0]; const q = C.view.screen([10, 10, 0]), c = document.getElementById('cv').getBoundingClientRect(); window._c = [q[0] + c.left, q[1] + c.top]; }); await p.mouse.click(...await p.evaluate(() => window._c)); await p.evaluate(() => { const C = window.cad3d; C.cmd.feat.d = 10; C.okCmd(); }); await p.waitForTimeout(700);
  ok('板ができた', await p.evaluate(() => window.cad3d.view.pickList.length === 1));
  await p.evaluate(() => window.cad3d.startCmd('sketch')); await p.mouse.click(...await at3([10, 20, 10])); await inSk();
  const z = await p.evaluate(() => window.cad3d.view.skView && 1); ok('面のスケッチに入った', z === 1);
  await sk(() => { settings.grid = true; fitView(); }); await settle(); const v0 = await sk(() => ({ ...view }));
  // グリッド: 立体の所になく、外と穴の中にはある（WebGL の絵の、明るさの変わり目を横一列で数える）
  const edges = async (n, a, c) => { const [x0, y] = await at2(...a), [x1] = await at2(...c), f = `${W}/t99-${n}.png`; const buf = await p.screenshot({ path: f }); return p.evaluate(async ([u, X0, X1, Y]) => { const i = new Image(); i.src = u; await i.decode(); const k = document.createElement('canvas'); k.width = i.width; k.height = i.height; const g = k.getContext('2d'); g.drawImage(i, 0, 0); const d = g.getImageData(X0, Y, X1 - X0, 1).data; let m = 0; for (let j = 4; j < d.length; j += 4) if (Math.abs(d[j] - d[j - 4]) > 3) m++; return m; }, ['data:image/png;base64,' + buf.toString('base64'), Math.round(x0), Math.round(x1), Math.round(y)]); };
  await p.mouse.move(700, 880);
  const g1 = await edges('front', [3, 23], [57, 23]), g2 = await edges('front', [70, 23], [110, 23]), g3 = await edges('front', [19, 73], [41, 73]); ok('面のスケッチ: グリッドは立体の上にも外にも穴の中にも出る', g1 > 3 && g2 > 3 && g3 > 1, [g1, g2, g3].join());
  // 回す
  const c0 = await at2(20, 30); await drag(c0, [c0[0] + 60, c0[1] - 130], { shift: true }); const t1 = await tilt();
  ok('Shift+左ドラッグで傾く', !!t1 && Math.abs(t1.a * t1.d - t1.b * t1.c) < 0.95, JSON.stringify(t1)); ok('掴んだ所が動かない', near(await at2(20, 30), c0, 1)); ok('範囲選択にならない', await sk(() => sel.size === 0));
  const fr = (x, y) => p.evaluate(([X, Y]) => { const C = window.cad3d, v = C.view; return v.skP && [X, Y, 10]; }, [x, y]); const o = await sk(() => 1);
  for (const q of [[0, 0], [60, 100], [30, 70]]) { const w = await fr(...q); ok('2D と 3D の位置が合う ' + q, near(await at2(...q), await at3(w))); }
  await edges('tilt', [6, 23], [50, 23]);
  // 斜めのまま描く: 円
  await sk(() => { setTool('circle'); }); await p.mouse.click(...await at2(20, 20)); await p.mouse.move(...await at2(27, 20), { steps: 3 }); await p.mouse.click(...await at2(28, 20)); await settle();
  const ci = await sk(() => Object.values(doc.ents).filter((e) => e.type === 'circle' && e.layer !== 'LP').map((e) => [PT(e.c).x, PT(e.c).y, e.r])[0]); ok('斜めで円がかける', ci && Math.abs(ci[0] - 20) < 0.6 && Math.abs(ci[1] - 20) < 0.6 && Math.abs(ci[2] - 8) < 0.6, ci); await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await sk(() => setTool('select'));
  // 円をドラッグで動かす・Shift+クリックで続けて選ぶ
  await p.mouse.click(...await at2(ci[0] + ci[2], ci[1])); const s1 = await sk(() => sel.size); await p.keyboard.down('Shift'); await p.mouse.click(...await at2(ci[0], ci[1])); await p.keyboard.up('Shift'); ok('Shift+クリックで続けて選ぶ', s1 === 1 && await sk(() => sel.size) === 2, s1);
  // 中ボタンで移動、Shift+中ボタンで回す
  const a0 = await at2(0, 0); await drag([900, 500], [950, 530], { button: 'middle' }); const a1 = await at2(0, 0); ok('斜めのまま移動', near([a1[0] - a0[0], a1[1] - a0[1]], [50, 30], 1)); const t2 = await tilt(); await drag([900, 500], [960, 500], { button: 'middle', shift: true }); const t3 = await tilt(); ok('Shift+中ドラッグで回る', Math.abs(t3.a - t2.a) > 0.01);
  // ホイールで拡大: カーソルの下が動かない
  const m = await at2(40, 40); await p.mouse.move(...m); await p.mouse.wheel(0, -240); await settle(); ok('拡大してもカーソルの下が動かない', near(await at2(40, 40), m, 1)); ok('拡大のあとも 2D と 3D が合う', near(await at2(60, 100), await at3([60, 100, 10])));
  // 真横: 描けない
  const h0 = await count('line'); const dy = await p.evaluate(() => { const v = window.cad3d.view; return Math.asin(v.axes()[2][2]) / (2 * Math.PI) * v.h; }); await drag([900, 300], [900, 300 - Math.round(dy)], { shift: true }); await sk(() => setTool('line')); const k = await sk(() => Math.abs(tiltDet())); await p.mouse.click(700, 400); await p.mouse.click(800, 450); await settle(); ok('真横では描けない', k < 0.1 && await count('line') === h0, k); await p.screenshot({ path: W + '/t99-side.png' }); await sk(() => setTool('select'));
  // 正面に戻す
  await p.click('#b-front'); await p.waitForTimeout(600); ok('正面に戻る', await tilt() === null && await p.evaluate(() => document.getElementById('b-front').hidden)); ok('戻したあとも位置が合う', near(await at2(60, 100), await at3([60, 100, 10])));
  await sk(() => fitView()); await settle(); const v1 = await sk(() => ({ ...view })); ok('全体表示で元と同じ', Math.abs(v1.s - v0.s) < 1e-6);
  // 斜めのまま終了
  await drag([900, 500], [860, 380], { shift: true }); await p.click('#b-finish'); await p.waitForTimeout(700); ok('斜めのまま終了できる', await p.evaluate(() => { const C = window.cad3d; return C.D.feats.length === 3 && !document.body.classList.contains('sketching') && document.getElementById('b-front').hidden && !C.view.g.erase.visible && !C.view.g.skgrid.children.length && C.view.ctl.enabled; }));
  // 原点の平面のスケッチ: 立体と重なる所にはグリッドが出ない（正面・斜め）
  await p.evaluate(() => { const C = window.cad3d; C.startCmd('sketch'); C.cmd.feat.plane = { kind: 'origin', p: 'XY' }; C.okCmd(); }); await inSk(); await sk(() => { view.cx = 50; view.cy = 50; view.s = 6; redraw(); }); await settle(); await p.mouse.move(700, 880);
  const e1 = await edges('xy', [3, 23], [57, 23]), e2 = await edges('xy', [70, 23], [110, 23]), e3 = await edges('xy', [19, 73], [41, 73]); ok('原点の平面: 立体の上になし・外と穴の中にあり', e1 === 0 && e2 > 3 && e3 > 1, [e1, e2, e3].join());
  const c1 = await at2(20, 30); await drag(c1, [c1[0] + 40, c1[1] - 80], { shift: true }); await p.mouse.move(700, 880); await edges('xy-tilt', [6, 23], [50, 23]); const e4 = await p.evaluate(() => window.cad3d.view.g.erase.visible); ok('斜めでも消す', e4); await p.click('#b-finish'); await p.waitForTimeout(600);
  // 押し出しの「対称」: 最初は片側の長さ。計測のない前のデザインは全体の長さのまま
  const tall = async (h) => { await p.evaluate((q) => { const C = window.cad3d, D = JSON.parse(JSON.stringify(C.D)), f = D.feats[1]; D.feats = D.feats.slice(0, 2); f.mode = 'sym'; f.dist = 40; if (q === null) delete f.half; else f.half = q; C.reset(D); }, h); await p.waitForTimeout(300); return p.evaluate(() => { const C = window.cad3d, b = C.K.shapeInfo([...C.stateAt(C.end()).bodies.values()][0]).bb; return [b[0][2], b[1][2]].map((v) => Math.round(v)).join(); }); };
  const s3 = [await tall(true), await tall(false), await tall(null)]; ok('対称の長さ', s3.join(' ') === '-40,40 -20,20 -20,20', s3.join(' '));
  await p.evaluate(() => document.querySelector('#tl [data-i="1"]').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))); await p.waitForSelector('#cmd [data-seg=half]'); const hv = () => p.evaluate(() => document.querySelector('#cmd [data-seg=half].on')?.textContent); ok('前のデザインは「全体の長さ」で開く', await hv() === '全体の長さ'); await p.click('#cmd [data-seg=half][data-v=true]'); ok('片側に替わる', await hv() === '片側の長さ'); await p.screenshot({ path: W + '/t99-sym.png' }); await p.click('#cmd [data-c=cancel]');
  ok('新しい押し出しは片側', await p.evaluate(() => { const C = window.cad3d; C.startCmd('extrude'); const h = C.cmd.feat.half; C.endCmd?.(false); return h === true; })); await p.keyboard.press('Escape'); await p.waitForTimeout(300);
  // 立てた面でも、回したあと 2D と 3D の位置が合い、正面に戻る
  for (const P of ['XZ', 'YZ']) {
    await p.evaluate((q) => { const C = window.cad3d; C.startCmd('sketch'); C.cmd.feat.plane = { kind: 'origin', p: q }; C.okCmd(); }, P); await inSk(); const w = P === 'XZ' ? [30, 0, 20] : [0, 30, 20];
    const q0 = await p.evaluate(() => window.cad3d.view.cam.quaternion.toArray()), l = await p.evaluate(([v, c]) => { const s = window.cad3d.view.screen(v), r = document.getElementById('cv').getBoundingClientRect(), k = document.getElementById('sk').getBoundingClientRect(); return [s[0] + r.left - k.left, s[1] + r.top - k.top]; }, [w]), f = await sk(([x, y]) => { const c = cv.getBoundingClientRect(); return toW(x - c.left, y - c.top); }, l);
    await drag([600, 500], [720, 560], { shift: true }); ok(P + ' で回しても位置が合う', !!await tilt() && near(await at2(f.x, f.y), await at3(w))); await p.screenshot({ path: `${W}/t99-${P}.png` });
    await p.click('#b-front'); await p.waitForTimeout(600); const q1 = await p.evaluate(() => window.cad3d.view.cam.quaternion.toArray()); ok(P + ' で正面に戻る', Math.abs(q0.reduce((m, v, i) => m + v * q1[i], 0)) > 1 - 1e-9 && near(await at2(f.x, f.y), await at3(w))); await p.click('#b-finish'); await p.waitForTimeout(600);
  }
  await b.close(); if (bad.length) { console.log('NG ' + bad.join(' / ')); process.exit(1); } console.log('ok'); })();
