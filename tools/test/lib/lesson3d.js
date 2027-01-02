// 3D の練習 10 個: 画面の案内（光る所・印・「いま」の文）だけに従って、最後まで進める。cases/u2*.js から 1 つずつ動かす。手で動かすとき: node lesson3d.js <s1〜s10> [pc か sp（スマホの大きさ）] [v 経過を出す]
const { chromium } = require('playwright'), A = require('assert'), D = (process.env.LSC_WORK || '/tmp/lsc-test') + '/shots/', B = 'http://localhost:8123/cad3d/';
const only = process.argv[2], phone = process.argv[3] === 'sp', V = !!process.argv[4];
// できあがりの形: 大きさ・履歴の数・体積の範囲
const H = Math.PI, P8 = (90 * 250 - H * (19 * 19 + 15 * 15)) * 1.5, P9 = 100 * 30 * 25 - 4 * H * 3.5 ** 2 * 20, P10 = 120 * 120 * 10 + 40 * 100 * 150 - 30 * 90 * 145 - H * 19 * 19 * 5;
const SHAPE = { s6: [[30, 30, 30], 7, 26000, 26800], s7: [[90, 1.5, 250], 2, P8 - 1, P8 + 1], s8: [[90, 1.5, 250], 4, P8 - 1.5 * (4 * H * 36 + (4 - H) * 25) - 1, P8 - 1.5 * (4 * H * 36 + (4 - H) * 25) + 1], s9: [[100, 30, 25], 7, P9 - 250, P9 - 100], s10: [[120, 120, 160], 8, P10 - 2, P10 + 2] };
(async () => {
  const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), c = await br.newContext({ viewport: phone ? { width: 390, height: 780 } : { width: 1300, height: 850 }, acceptDownloads: true }), p = await c.newPage(), er = []; p.setDefaultTimeout(6000); await p.addInitScript(() => { delete window.showSaveFilePicker; });
  p.on('pageerror', (e) => er.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load/.test(m.text())) er.push(m.text()); });
  const E = (f, a) => p.evaluate(f, a), wait3 = () => p.waitForFunction(() => window.cad3d?.SK, null, { timeout: 45000 });
  if (process.env.LSC_OFF) await p.addInitScript(() => { if (!localStorage.getItem('sketchcad.settings')) localStorage.setItem('sketchcad.settings', JSON.stringify({ dims: false, glyphs: false, osnap: false, infer: false, gridSnap: true, layerColorV2: true })); });
  await p.goto(B); await wait3(); await E(() => { const d = cad3d.blank(); d.name = '本番'; cad3d.reset(d); cad3d.addTemplate(cad3d.TPL[0], 'flat'); localStorage.setItem('sketchcad3d.state', 'X'); }); const mine = await E(() => JSON.stringify(cad3d.D));
  const look = async () => { await p.waitForTimeout(620); return E(() => { const q = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, in: r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= -1 && r.right <= innerWidth + 1, input: e.matches('input[type=text], textarea') }; }, b = document.querySelector('#lesson'), g = document.querySelector('.ls-glow'), f = document.querySelector('#sk'), fg = document.body.classList.contains('sketching') ? q(f.contentDocument.querySelector('.ls-glow')) : null, fr = f?.getBoundingClientRect(), pt = window.cad3d?.lessons?.now?.g?.pts?.[0], m = q(document.querySelector('#ls-marks > :not(.later) i'));
    return { n: b?.querySelector('header span')?.textContent, t: b?.querySelector('h4')?.textContent, say: b?.querySelector('.ls-now')?.lastChild.textContent, glow: q(g?.matches('.sw') ? g.firstElementChild : g), sk: fg && { ...fg, x: fg.x + fr.left, y: fg.y + fr.top }, pt, m, up: b?.className, box: (({ left, right, top, bottom }) => ({ left, right, top, bottom }))(b.getBoundingClientRect()) }; }); };
  async function run(id) {
    await (phone ? p.click('#b-file').then(() => p.click('#menu span:text-is("使い方・練習")')) : p.click('#b-lesson')); await p.waitForSelector('.ls-list'); if (id === 's1') await p.screenshot({ path: D + `u2-list${phone ? '-sp' : ''}.png` }); await p.click(`.ls-list [data-les="${id}"]`);
    if (id === 's4') await p.waitForSelector('#busy', { state: 'hidden' }); let was = '', same = 0; let far = 0;
    for (let k = 0; k < 160; k++) {
      let s = await look(); if (!(s.glow || s.sk || s.m || s.pt) && !/Enter|動かして/.test(s.say)) s = await look(); const key = s.n + s.say; if (V) console.log(id, s.n, s.t, '|', s.say, s.glow ? 'G' : '', s.sk ? 'SG' : '', s.m ? 'M' : '', s.pt ? 'P' : ''); if (s.n !== was.split('|')[0]) await p.screenshot({ path: D + `u2-${id}${phone ? '-sp' : ''}-${String(k).padStart(2, '0')}.png` });
      const at0 = s.n === '完成' ? 99 : parseInt(s.n, 10); A(at0 >= far, `${id} 前の手順に戻った: ${s.n} ${s.t}`); far = at0;
      if (s.n === '完成') { const want = SHAPE[id]; if (want) { const g = await E(() => { const k = cad3d.K, b = [...cad3d.stateAt(cad3d.end()).bodies.values()]; return { n: b.length, size: k.shapeInfo(b[0]).size.map((v) => Math.round(v * 10) / 10), vol: k.volumeOf(b[0]), f: cad3d.D.feats.length }; }); A.deepEqual([g.n, g.size, g.f], [1, want[0], want[1]], id + ' の形'); A(g.vol > want[2] && g.vol < want[3], `${id} の体積 ${g.vol}`); } if (id === 's1') A.deepEqual(await E(() => { const k = cad3d.K, [s] = cad3d.stateAt(cad3d.end()).bodies.values(), q = k.shapeInfo(s), h = q.faces.map((_, i) => k.faceInfo(s, i)).filter((f) => f.t === 'CYLINDRE').length; return [q.size.map((v) => Math.round(v)), h > 0, Math.abs(k.volumeOf(s) - 20447) < 40]; }), [[60, 120, 3], true, true], '穴が板の中にある'); console.log(id, 'ok'); return; } same = was === s.n + '|' + key ? same + 1 : 0; was = s.n + '|' + key; A(same < 7, `${id} 進まない: ${s.n} ${s.t} ${s.say}`);
      if (same === 6) await p.screenshot({ path: D + `u2-ng-${id}.png` }); const at = s.sk || s.glow || s.m || s.pt, v = /(?:数字の |に )(-?[\d.]+) を(入れ)/.exec(s.say)?.[1] || /^(.+?) と入れ/.exec(s.say)?.[1];
      if (/Enter/.test(s.say) && !s.glow && !s.sk && v) { if (V) console.log(await E(() => { const d = document.querySelector('#sk').contentDocument, a = d.activeElement; return [document.activeElement.id, a.tagName, a.value, document.querySelector('#sk').contentWindow.SKETCH.lessonModel().W]; })); await p.keyboard.type(v); await p.keyboard.press('Enter'); continue; }
      if (/押したまま動かして/.test(s.say)) { await p.mouse.move(phone ? 195 : 700, phone ? 400 : 250); await p.mouse.down(); await p.mouse.move(phone ? 320 : 950, phone ? 440 : 330, { steps: 8 }); await p.mouse.up(); continue; }
      A(at, `${id} 触る所がない: ${s.n} ${s.t} ${s.say}`); if (s.glow || s.sk) A(at.in, `${id} 画面の外: ${s.say}`);
      A(!(at.x > s.box.left && at.x < s.box.right && at.y > s.box.top && at.y < s.box.bottom), `${id} 箱に隠れる: ${s.n} ${s.say}`);
      if (s.m && !s.glow) A(await E(({ x, y }) => document.elementFromPoint(x, y)?.id === 'cv', s.m), `${id} 印が何かの下: ${s.say}`);
      const opt = /で「(.+?)」を選ぶ$/.exec(s.say)?.[1]; if (opt && await E(() => document.querySelector('.ls-glow')?.matches('select'))) { await p.selectOption('.ls-glow', { label: opt }); continue; }
      if (/チェック/.test(s.say)) { await p.mouse.click(at.x, at.y); continue; }
      if (/ダブルクリック/.test(s.say)) await p.mouse.dblclick(at.x, at.y); else await p.mouse.click(at.x, at.y);
      if (v && at.input) { await p.keyboard.press('Control+a'); await p.keyboard.type(v); if (/Enter/.test(s.say)) await p.keyboard.press('Enter'); }
      if (/この組み合わせを 3D/.test(s.say)) await wait3();
    }
    A(0, id + ' 終わらない');
  }
  for (const id of only ? [only] : ['s1', 's2', 's3', 's4', 's5', 's6', 's7', 's8', 's9', 's10']) { await run(id); await p.click('#lesson [data-l=stop]'); A.equal(await p.locator('#lesson, #ls-marks, .ls-glow').count(), 0); }
  await E(() => document.querySelector('#b-lesson').click()); A.equal(await p.locator('.ls-list .done').count(), only ? 1 : 10); await p.keyboard.press('Escape');
  // 前からのデザインと「合うか調べる」の内容は、そのまま
  A(await E((m) => Object.keys(localStorage).some((k) => localStorage.getItem(k) === m), mine)); A.equal(await E(() => localStorage.getItem('sketchcad3d.state')), 'X');
  A.deepEqual(er, []); console.log('ok'); await br.close();
})().catch((e) => { console.error('NG', e.message); process.exit(1); });
