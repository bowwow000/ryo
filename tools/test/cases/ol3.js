// 書き出し（STL・3MF・STEP）の場所と名前を選ぶ: 3D の画面と「合うか調べる」。やめたら残る・名前を変えたら部品の名前も変わる・デザインの「保存」の上書き先と混ざらない・選べないブラウザはダウンロード
const { chromium } = require('playwright'), A = require('assert'), B = 'http://localhost:8123/cad3d/';
const wait3 = (p) => p.waitForFunction(() => window.cad3d?.SK, null, { timeout: 45000 });
(async () => {
  const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), c = await br.newContext({ viewport: { width: 1200, height: 800 } });
  await c.addInitScript(() => {
    const root = () => navigator.storage.getDirectory(); window.asked = []; window.next = '';
    window.showSaveFilePicker = async (o) => { asked.push([o.id, o.suggestedName, JSON.stringify(o.types[0].accept)]); if (!next) throw new DOMException('', 'AbortError'); return (await root()).getFileHandle(next, { create: true }); };
    window.read = async (n) => { const b = new Uint8Array(await (await (await (await root()).getFileHandle(n)).getFile()).arrayBuffer()); return { n: b.length, s: new TextDecoder().decode(b) }; };
  });
  const p = await c.newPage(), E = (f, a) => p.evaluate(f, a); p.setDefaultTimeout(8000); p.on('pageerror', (e) => { console.log('ERR', e.message); process.exitCode = 1; });
  const say = (re) => p.waitForFunction((s) => new RegExp(s).test(document.querySelector('#toast').textContent), re);
  await p.goto(B); await wait3(p); await E(() => { cad3d.addTemplate(cad3d.TPL[0], 'flat'); next = '現場.lsc3'; }); await p.keyboard.press('Control+s'); await say('^保存しました（現場.lsc3）');
  // やめると画面に残る → 名前を変えて保存
  await p.click('.rbtn[data-id="export"]'); await p.fill('#xname', '札'); await E(() => { next = ''; }); await p.click('[data-x="3mf"]'); await p.waitForFunction(() => asked.length === 2); A.deepEqual(await E(() => asked[1]), ['lsc3dout', '札.3mf', '{"model/3mf":[".3mf"]}']); A(await p.isVisible('#dlg'));
  await E(() => { next = '別の札.3mf'; }); await p.click('[data-x="3mf"]'); await say('^別の札.3mf を書き出しました$'); A(!await p.isVisible('#dlg')); const r = await E(() => read('別の札.3mf')); A(r.n > 500); A(/別の札/.test(r.s), '中の部品の名前');
  await p.click('.rbtn[data-id="export"]'); A.equal(await p.inputValue('#xname'), '別の札'); await E(() => { next = '別の札.stl'; }); await p.click('[data-x="stl"]'); await say('^別の札.stl'); A(await E(async () => { const b = await read('別の札.stl'); return b.n > 84; }));
  // デザインの「保存」は、前の .lsc3 に上書きのまま
  const k = await E(() => asked.length); await p.keyboard.press('Control+s'); await say('^上書き保存しました（現場.lsc3）'); A.equal(await E(() => asked.length), k); A.equal(await E(() => cad3d.D.name), '現場');
  // 合うか調べる
  await p.goto(B + 'fit.html'); await p.waitForSelector('#busy', { state: 'hidden', timeout: 45000 }); await E(() => { next = '板.step'; }); await p.click('[data-exp="step"]'); await say('^板.step を書き出しました'); A.match(await E(async () => (await read('板.step')).s.slice(0, 20)), /^ISO-10303/); await E(() => { next = ''; document.querySelector('#toast').textContent = ''; }); await p.click('[data-exp="stl"]'); await p.waitForFunction(() => asked.length === 2); A.equal(await p.textContent('#toast'), '');
  // 選べないブラウザ
  const m = await (await br.newContext({ acceptDownloads: true })).newPage(); await m.addInitScript(() => { delete window.showSaveFilePicker; }); await m.goto(B); await wait3(m); await m.evaluate(() => cad3d.addTemplate(cad3d.TPL[0], 'flat')); await m.click('.rbtn[data-id="export"]'); await m.fill('#xname', '札'); const [d] = await Promise.all([m.waitForEvent('download'), m.click('[data-x="3mf"]')]); A.equal(d.suggestedFilename(), '札.3mf');
  console.log('ok'); await br.close();
})().catch((e) => { console.error(e); process.exit(1); });
