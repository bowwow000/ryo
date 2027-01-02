// 3D の「使い方・練習」: 言葉で探す・道具を始める・練習を始める。スケッチの途中では、スケッチの道具の使い方へ移れる
const { chromium } = require('playwright'), A = require('assert'), D = (process.env.LSC_WORK || '/tmp/lsc-test') + '/shots/';
(async () => {
  const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), er = [];
  const open = async (vp) => { const p = await (await br.newContext(vp)).newPage(); p.setDefaultTimeout(8000); p.on('pageerror', (e) => er.push(e.message)); await p.goto('http://localhost:8123/cad3d/'); await p.waitForFunction(() => window.cad3d?.SK, null, { timeout: 45000 }); return p; };
  const p = await open({ viewport: { width: 1300, height: 850 } }), E = (f, a) => p.evaluate(f, a), find = async (q) => { await p.fill('.hp-q', q); return p.innerText('.hp-l'); };
  A.equal((await p.innerText('#b-lesson')).trim(), '使い方・練習'); await p.click('#b-lesson'); await p.screenshot({ path: D + 't100.png' });
  // 上のメニューの道具と、練習 10 個が、全部 1 回ずつ出る。手順のない道具はない
  A.deepEqual(await E(() => [...document.querySelectorAll('[data-use]')].map((b) => b.dataset.use)), await E(() => RIBBON.flatMap((g) => g.items.map((i) => i.id)))); A.equal(await p.locator('.hp-i:not(:has(ol))').count(), 0);
  A.deepEqual(await E(() => [...document.querySelectorAll('[data-les]')].map((b) => +b.dataset.n).sort((a, b) => a - b)), [...Array(10).keys()]);
  // 言い換えでも見つかる
  for (const [q, want] of [['シフト 斜め', 'スケッチの途中で、斜めから見たい'], ['半分', '対称'], ['方眼', 'グリッド'], ['ビス', '皿ねじ'], ['角を丸く', 'フィレット'], ['ｽﾏﾎ', '長押し'], ['赤く', '履歴が赤く'], ['プリンター', '3MF']]) A((await find(q)).includes(want), q);
  A.match(await find('あああ'), /見つかりません/); await p.screenshot({ path: D + 't100b.png' });
  // 「使う」で道具が始まる
  await find('厚み 伸ばす'); await p.click('[data-use=extrude]'); A.equal(await E(() => cad3d.cmd?.type), 'extrude'); await E(() => cad3d.endCmd(false, true));
  await p.click('#b-lesson'); await p.click('[data-keys]'); A.match(await p.innerText('#dlg'), /回転の支点/); await p.click('#dlg .cancel');
  // スケッチの途中: 練習は出さず、スケッチの道具の使い方へ。そこから 3D の方へも戻れる
  await E(() => { cad3d.startCmd('sketch'); }); await E(() => { cad3d.cmd.feat.plane = { kind: 'origin', p: 'XY' }; cad3d.okCmd(); }); await p.waitForFunction(() => document.body.classList.contains('sketching'));
  await E(() => document.querySelector('#b-lesson').click()); A.equal(await p.locator('[data-les]').count(), 0); await p.screenshot({ path: D + 't100c.png' });
  await p.click('[data-use=extrude]'); A.match(await p.innerText('#toast'), /先にスケッチを終了/); await E(() => document.querySelector('#b-lesson').click()); await p.click('[data-sk]');
  const f = p.frameLocator('#sk'); A.equal(await f.locator('.help h3').innerText(), 'スケッチの道具の使い方'); A.equal(await f.locator('[data-les]').count(), 0); await p.waitForTimeout(200); await p.screenshot({ path: D + 't100d.png' });
  A.deepEqual(await f.locator('[data-use]').evaluateAll((l) => l.map((b) => b.dataset.use).filter((id) => !document.querySelector(`.rbtn[data-id="${id}"]`))), []);
  await f.locator('[data-3d]').click(); A.equal(await p.locator('#dlg .help h3').innerText(), '使い方・練習'); await p.click('#dlg .cancel');
  await f.locator('#palette details summary', { hasText: '操作方法' }).click(); A.equal(await f.locator('.in2d:visible').count(), 0); A.equal(await f.locator('a .in3d:visible').count(), 1); await p.close();
  // スマホ: 「ファイル」から開く。探す欄の答えが見える
  const s = await open({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true }); await s.tap('#b-file'); await s.tap('#menu span:text-is("使い方・練習")'); await s.screenshot({ path: D + 't100s.png' });
  const r = await s.evaluate(() => { const q = (x) => document.querySelector(x).getBoundingClientRect(), d = q('#dlg'), l = q('.hp-l'), c = q('#dlg .cancel'); return { w: d.right <= innerWidth && d.left >= 0, c: c.bottom <= innerHeight, l: l.height, over: document.querySelector('.help').scrollWidth <= document.querySelector('.help').clientWidth }; }); A(r.w && r.c && r.over && r.l > 150, JSON.stringify(r));
  A.deepEqual(er, []); console.log('ok'); await br.close();
})().catch((e) => { console.error('NG', e.stack); process.exit(1); });
