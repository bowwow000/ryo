// 3D の保存: 場所と名前を選ぶ → 次から上書き・名前を変えて保存・開いたファイルに上書き・名前を変えたら選び直す。選べないブラウザはダウンロード
const { chromium } = require('playwright'), A = require('assert'), D = (process.env.LSC_WORK || '/tmp/lsc-test') + '/shots/', B = 'http://localhost:8123/cad3d/';
const wait3 = (p) => p.waitForFunction(() => window.cad3d?.SK, null, { timeout: 45000 });
(async () => {
  const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), c = await br.newContext({ viewport: { width: 1200, height: 800 } });
  await c.addInitScript(() => {
    const root = () => navigator.storage.getDirectory(); window.asked = []; window.next = '';
    window.showSaveFilePicker = async (o) => { asked.push(o.suggestedName); if (!next) throw new DOMException('', 'AbortError'); return (await root()).getFileHandle(next, { create: true }); };
    window.showOpenFilePicker = async () => [await (await root()).getFileHandle(next)];
    window.read = async (n) => JSON.parse(await (await (await (await root()).getFileHandle(n)).getFile()).text());
  });
  const p = await c.newPage(), E = (f, a) => p.evaluate(f, a); p.setDefaultTimeout(8000); p.on('pageerror', (e) => { console.log('ERR', e.message); process.exitCode = 1; });
  const say = (re) => p.waitForFunction((s) => new RegExp(s).test(document.querySelector('#toast').textContent), re), put = (id, w) => E(([id, w]) => cad3d.addTemplate(cad3d.TPL.find((t) => t.id === id), w), [id, 'flat']), n = () => E(() => cad3d.D.feats.length);
  await p.goto(B); await wait3(p); await put('esc31');
  await p.click('#b-file'); await p.screenshot({ path: D + 'ol2-menu.png' }); await p.click('#menu button:has-text("名前を変えて保存")'); await p.waitForFunction(() => asked.length === 1); A.deepEqual(await E(() => [asked, cad3d.D.name]), [['名称未設定.lsc3'], '名称未設定']);   // やめたら何も変わらない
  await E(() => { next = '甲 邸.lsc3'; }); await p.keyboard.press('Control+s'); await say('^保存しました（甲 邸.lsc3）'); A.equal(await p.inputValue('#dname'), '甲 邸'); A.equal(await E(async () => (await read('甲 邸.lsc3')).name), '甲 邸');
  await put('esc39'); let k = await n(); await p.keyboard.press('Control+s'); await say('^上書き'); A.deepEqual(await E(async () => [asked.length, (await read('甲 邸.lsc3')).feats.length]), [2, k]);
  // 戻しても、読み直しても、同じファイルに上書き
  await p.keyboard.press('Control+z'); k = await n(); A.equal(await E(() => cad3d.D.name), '甲 邸'); await p.reload(); await wait3(p); A.equal(await n(), k); await p.keyboard.press('Control+s'); await say('^上書き'); A.deepEqual(await E(async () => [asked.length, (await read('甲 邸.lsc3')).feats.length]), [0, k]);
  // 名前を変えて保存: 前のファイルは残り、次からは新しい方へ
  await E(() => { next = '乙 邸.lsc3'; }); await p.keyboard.press('Control+Shift+s'); await say('^保存しました（乙'); await put('esc39'); await p.keyboard.press('Control+s'); await say('^上書き保存しました（乙'); A.deepEqual(await E(async () => [(await read('甲 邸.lsc3')).feats.length === (await read('乙 邸.lsc3')).feats.length, asked]), [false, ['甲 邸.lsc3']]);
  // 上の欄で名前を変えると、場所を選び直す（打ったまま Ctrl+S でも）
  await p.fill('#dname', '丙/邸'); await E(() => { next = ''; }); await p.keyboard.press('Control+s'); await p.waitForFunction(() => asked.length === 2); A.equal(await E(() => asked[1]), '丙_邸.lsc3');
  // 端末の画面・「最近使ったもの」から開いたものも上書き
  await p.keyboard.press('Control+o'); await E(() => { next = '甲 邸.lsc3'; }); await p.click('.ol-pick'); await p.waitForFunction(() => cad3d.D.name === '甲 邸'); await put('esc39'); k = await n(); await p.keyboard.press('Control+s'); await say('^上書き保存しました（甲'); A.equal(await E(async () => (await read('甲 邸.lsc3')).feats.length), k);
  await p.keyboard.press('Control+o'); await p.waitForFunction(() => document.querySelectorAll('.ol-rec .ol-card').length === 2); await p.click('.ol-rec .ol-go[title="乙 邸.lsc3"]'); await p.waitForFunction(() => cad3d.D.name === '乙 邸'); await p.keyboard.press('Control+s'); await say('^上書き保存しました（乙'); A.equal(await E(() => asked.length), 2);
  // ファイルが消えていたら、選び直す
  await E(async () => { await (await navigator.storage.getDirectory()).removeEntry('乙 邸.lsc3'); }); await p.keyboard.press('Control+s'); await p.waitForFunction(() => asked.length === 3 || /上書き/.test(document.querySelector('#toast').textContent));
  // 選べないブラウザ: 名前を聞いてダウンロード
  const m = await (await br.newContext({ viewport: { width: 390, height: 780 }, acceptDownloads: true })).newPage(); let q = 0; m.on('dialog', (d) => { q++; d.accept('現場A'); }); await m.addInitScript(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; }); await m.goto(B); await wait3(m);
  await m.evaluate(() => cad3d.addTemplate(cad3d.TPL[0], 'flat')); for (const w of [1, 1]) { const [d] = await Promise.all([m.waitForEvent('download'), m.keyboard.press('Control+s')]); A.equal(d.suggestedFilename(), '現場A.lsc3'); A.equal(q, w); }
  console.log('ok'); await br.close();
})().catch((e) => { console.error(e); process.exit(1); });
