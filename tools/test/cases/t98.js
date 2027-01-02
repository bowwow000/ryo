// 合うか調べる: 前に付いていた錠を選ぶと穴が入る（手で足した穴は残る・バックセット・元に戻す）。板を替えると、その板の側から見える向きに回る（見えていれば動かさない）
const { chromium } = require('playwright'), A = require('assert'), D = (process.env.LSC_WORK || '/tmp/lsc-test') + '/shots/';
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 1300, height: 850 } }), E = (f, a) => p.evaluate(f, a); p.setDefaultTimeout(8000); p.on('pageerror', (e) => { console.log('ERR', e.message); process.exitCode = 1; });
  await p.goto('http://localhost:8123/cad3d/fit.html'); await p.waitForSelector('#busy', { state: 'hidden', timeout: 45000 });
  const old = () => E(() => cad3d.st.door.old.map((o) => [o.d, o.x, o.y, o.side || ''].join(' '))), seen = () => E(() => document.querySelector('.checks').innerText.split('\n').filter((s) => /前の穴.*見える/.test(s)).length);
  await p.click('#olds summary'); await p.click('[data-act=addold]'); await p.selectOption('#old-sel', 'caseTK5LT');
  A.deepEqual(await old(), ['38 64 80 ', '20 64 0 ', '8 81 0 ', '8 47 0 ', '15 64 113 ', '26 64 143 in', '15 64 196 ', '38 76 115 ']); await p.screenshot({ path: D + 't98-old.png' });
  await p.click('[data-oldbs="51"]'); A.equal((await old())[0], '38 51 80 '); await p.click('[data-oldbs="64"]'); await p.click('[data-act=delold][data-i="7"]'); A.equal((await old()).length, 7); A(await seen() > 0);
  // 内側の板を替えると内側から、外側の板なら外側から。見えている間は動かさない
  const z = () => E(() => { const v = cad3d.eye(); return Math.sign(v[2]) * (Math.abs(v[2]) > 0.25 ? 1 : 0); }), eye = () => E(() => cad3d.eye().map((v) => +v.toFixed(3)).join());
  const next = async (i) => { await p.click(`[data-act=next][data-i="${i}"]`); await p.waitForTimeout(700); }; A.equal(await z(), 1); const e0 = await eye(); await next(0); A.equal(await eye(), e0); await next(1); A.equal(await z(), -1); A.equal(await seen(), 0); await p.screenshot({ path: D + 't98-in.png' });
  await p.click('[data-view=edge]'); await next(1); A.equal(await z(), -1); const e1 = await eye(); await next(1); A.equal(await eye(), e1); await next(0); A.equal(await z(), 1);
  // 四角い穴・ハンドルのない錠・選ばない
  const all = await E(() => [...document.querySelectorAll('#old-sel option')].map((o) => o.value).filter(Boolean)); A(all.length > 35); for (const id of all) { await p.selectOption('#old-sel', id); A(await E(() => cad3d.st.door.old.length + (cad3d.st.door.oldEx || []).length > 0 && cad3d.st.door.old.every((o) => o.d > 0 && isFinite(o.x + o.y))), id); }
  await p.selectOption('#old-sel', 'caseDA'); A.equal((await old())[0].split(' ')[2], '95', 'シリンダーだけの錠は、シリンダーの高さをそろえる');
  await p.selectOption('#old-sel', ''); A.equal(await E(() => cad3d.st.door.oldLock || cad3d.st.door.oldEx || cad3d.st.door.old.length), 0);
  console.log('ok'); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
