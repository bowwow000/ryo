// 「開く」の画面: 保存したデータ・フォルダの中（前に保存した、絵の入っていないデータも）が小さい絵で並び、選ぶと開く
const { chromium } = require('playwright'), A = require('assert'), D = (process.env.LSC_WORK || '/tmp/lsc-test') + '/shots/';
const B = 'http://localhost:8123/', wait3 = (p) => p.waitForFunction(() => window.cad3d?.SK, null, { timeout: 45000 });
// 絵に、白でない所があるか
const ink = (p, name) => p.evaluate(async (n) => { const m = [...document.querySelectorAll('.ol-card')].find((c) => c.querySelector('.ol-name').textContent === n)?.querySelector('img'); if (!m) return null; await m.decode(); const c = document.createElement('canvas'); c.width = m.naturalWidth; c.height = m.naturalHeight; const g = c.getContext('2d'); g.drawImage(m, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let k = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 215) k++; return k / (d.length / 4); }, name);
const drawn = async (p, name) => { await p.waitForFunction((n) => [...document.querySelectorAll('.ol-card')].find((c) => c.querySelector('.ol-name').textContent === n)?.querySelector('img'), name, { timeout: 20000 }); const v = await ink(p, name); A(v > 0.003, name + ' の絵が白い ' + v); return v; };
const names = (p, s) => p.$$eval(`.ol-${s} .ol-name`, (l) => l.map((x) => x.textContent));
(async () => {
  const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), c = await br.newContext({ viewport: { width: 1200, height: 800 }, acceptDownloads: true });
  await c.addInitScript(() => {   // 本物のファイルとフォルダの代わりに、ブラウザの中の置き場を使う
    const root = () => navigator.storage.getDirectory(); window.next = '';
    window.showSaveFilePicker = async () => (await root()).getFileHandle(next, { create: true });
    window.showDirectoryPicker = async () => (await root()).getDirectoryHandle('現場', { create: true });
    window.putIn = async (path, name, text) => { let d = await root(); for (const x of path) d = await d.getDirectoryHandle(x, { create: true }); const w = await (await d.getFileHandle(name, { create: true })).createWritable(); await w.write(text); await w.close(); };
  });
  const p = await c.newPage(); p.setDefaultTimeout(8000); p.on('dialog', (d) => d.accept()); p.on('pageerror', (e) => { console.log('ERR', e.message); process.exitCode = 1; });
  // ---------- 2D ----------
  await p.goto(B + 'cad/'); await p.waitForTimeout(400); await p.keyboard.press('Control+o'); await p.waitForSelector('.ol-rec .ol-note'); A.equal((await names(p, 'rec')).length, 0); await p.keyboard.press('Escape'); await p.waitForSelector('dialog.ol', { state: 'detached' });
  await p.evaluate(() => { commit(() => { const t = CASE_TPL[0]; addCircle(addPt(0, 0), 20); addLine(addPt(-40, -60), addPt(40, -60)); addText(addPt(-20, 30, { anno: true }), '見本', 8, 0); }); next = '甲 邸.lsc2'; });
  await p.keyboard.press('Control+s'); await p.waitForFunction(() => /保存しました/.test(document.querySelector('#toast').textContent));
  const text = await p.evaluate(() => snapshot());
  await p.evaluate(async (t) => {
    await putIn(['現場'], '前の図面.lsc2', t); await putIn(['現場'], '壊れた.lsc2', '{'); await putIn(['現場'], '関係ない.txt', 'x'); await putIn(['現場', '二階'], '中の図面.lsc2', t);
    await putIn(['現場'], '取込.dxf', exportDXF({ dims: true, construction: false, textH: 3 }));
    const k = document.createElement('canvas'); k.width = 60; k.height = 90; k.getContext('2d').fillRect(0, 0, 60, 90); const u = k.toDataURL('image/png'), d = newDoc(), src = 'ab'.repeat(12); d.imgs = [{ id: 'im1', src, name: '写真', x: 0, y: 0, w: 60, h: 90, ang: 0, op: 1 }]; await putIn(['現場'], '写真だけ.lsc2', JSON.stringify({ ...d, imgData: { [src]: u } }));
  }, text);
  const st = () => p.evaluate(() => [snapshot(), fileName, tabs.length, undoStack.length, imgMem.size, JSON.stringify(view)]), before = await st();
  await p.keyboard.press('Control+o'); await drawn(p, '甲 邸.lsc2'); await p.click('.ol-dir'); for (const n of ['前の図面.lsc2', '取込.dxf', '写真だけ.lsc2']) await drawn(p, n);
  A.deepEqual((await names(p, 'fol')).sort(), ['二階', '写真だけ.lsc2', '前の図面.lsc2', '取込.dxf', '壊れた.lsc2'].sort()); await p.waitForFunction(() => [...document.querySelectorAll('.ol-fol .ol-pic')].some((x) => x.textContent === '絵なし')); A.deepEqual(await st(), before); await p.screenshot({ path: D + 'ol1-2d.png' });
  await p.fill('.ol input', '前の'); A.deepEqual(await names(p, 'fol'), ['前の図面.lsc2']); await p.fill('.ol input', ''); await p.click('.ol-card.dir .ol-go'); await drawn(p, '中の図面.lsc2'); await p.click('.ol-fol .ol-go'); await p.waitForFunction(() => fileName === '中の図面'); A.equal(await p.evaluate(() => Object.keys(doc.ents).length), 3);
  A.equal(await p.evaluate(async () => (await boundFile())?.name), '中の図面.lsc2');   // 「保存」で同じファイルに上書きできる
  await p.reload(); await p.waitForTimeout(400); await p.keyboard.press('Control+o'); await p.waitForFunction(() => document.querySelectorAll('.ol-rec .ol-card').length === 2); A.deepEqual(await names(p, 'rec'), ['中の図面.lsc2', '甲 邸.lsc2']); await drawn(p, '中の図面.lsc2'); await p.waitForSelector('.ol-up');   // 読み直しても、前のフォルダの中
  await p.click('.ol-rec .ol-card:nth-child(2) .ol-go'); await p.waitForFunction(() => fileName === '甲 邸');
  await p.evaluate(async () => { await (await navigator.storage.getDirectory()).removeEntry('甲 邸.lsc2'); openFile(); }); await p.click('.ol-rec .ol-go'); await p.waitForFunction(() => /見つかりません/.test(document.querySelector('.ol-msg').textContent));
  await p.click('.ol-rec .ol-del'); await p.waitForFunction(() => document.querySelectorAll('.ol-rec .ol-card').length === 1); console.log('2D');
  // ---------- 3D ----------
  await p.goto(B + 'cad3d/'); await wait3(p);
  await p.evaluate(async () => { cad3d.addTemplate ? null : 0; const d = cad3d.blank(); d.name = '箱'; d.seq = 3; const pts = {}, ents = {}; [[0, 0], [60, 0], [60, 30], [0, 30]].forEach(([x, y], i) => { pts['p' + i] = { id: 'p' + i, x, y }; ents['l' + i] = { id: 'l' + i, type: 'line', a: 'p' + i, b: 'p' + ((i + 1) % 4), layer: 'L0' }; }); const doc = { pts: { O: { id: 'O', x: 0, y: 0, fixed: true }, ...pts }, ents, cons: {}, layers: [{ id: 'L0', name: '0', aci: 7, visible: true }], curLayer: 'L0', nid: 9 };
    d.feats = [{ id: 1, type: 'sketch', name: 'スケッチ1', plane: { kind: 'origin', p: 'XY' }, doc }]; await putIn(['現場'], '線だけ.lsc3', JSON.stringify(d)); cad3d.reset(d); });
  const r = await p.evaluate(() => { const q = cad3d.regionsOf(cad3d.D.feats[0].doc)[0]; return !!q; }); A(r);
  await p.evaluate(async () => { const d = JSON.parse(JSON.stringify(cad3d.D)); d.feats.push({ id: 2, type: 'lockset', name: '扉・錠1', ...JSON.parse(JSON.stringify((() => { cad3d.startCmd('lockset'); const f = cad3d.cmd.feat; cad3d.endCmd(false); return f; })())), id: 2 }); d.name = '扉'; d.uid = 'tobira'; await putIn(['現場'], '前の扉.lsc3', JSON.stringify(d)); });
  await p.waitForTimeout(500);   // 視点の動きが終わってから
  const s3 = () => p.evaluate(() => [JSON.stringify(cad3d.D), cad3d.hist.length, cad3d.stateAt(cad3d.end()).bodies.size, cad3d.view.cam.zoom, cad3d.view.cv.width, cad3d.view.g.bodies.children.length]), b3 = await s3();
  await p.evaluate(() => { next = '箱.lsc3'; }); await p.keyboard.press('Control+s'); await p.waitForFunction(() => /保存しました/.test(document.querySelector('#toast').textContent)); const saved = await p.evaluate(async () => JSON.parse(await (await (await (await navigator.storage.getDirectory()).getFileHandle('箱.lsc3')).getFile()).text())); A.match(saved.thumb, /^data:image\/jpeg;base64,/); A(saved.thumb.length < 60000);
  await p.keyboard.press('Control+o'); await drawn(p, '箱.lsc3'); await p.click('.ol-dir'); await drawn(p, '線だけ.lsc3'); await drawn(p, '前の扉.lsc3'); A.deepEqual(await s3(), b3); await p.screenshot({ path: D + 'ol1-3d.png' });
  await p.click('.ol-go[title="前の扉.lsc3"]'); await p.waitForFunction(() => cad3d.D.name === '扉'); A((await s3())[2] >= 2); await p.screenshot({ path: D + 'ol1-3d-open.png' });
  await p.keyboard.press('Control+o'); await drawn(p, '前の扉.lsc3'); await p.click('.ol-rec .ol-go[title="箱.lsc3"]'); await p.waitForFunction(() => cad3d.D.name === '箱'); A.equal(await p.evaluate(() => 'thumb' in cad3d.D), false); console.log('3D');
  // ---------- スマホ・iPhone: フォルダは選べなくても、最近使ったものは出る ----------
  const m = await (await br.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari', acceptDownloads: true })).newPage(); m.on('dialog', (d) => d.accept('現場A')); m.on('pageerror', (e) => { console.log('ERR', e.message); process.exitCode = 1; });
  await m.addInitScript(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; delete window.showDirectoryPicker; }); await m.goto(B + 'cad/'); await m.waitForTimeout(400);
  await m.evaluate(() => { commit(() => { addCircle(addPt(0, 0), 20); }); }); await Promise.all([m.waitForEvent('download'), m.evaluate(() => saveFile())]); await m.evaluate(() => openFile()); await drawn(m, '現場A.lsc2'); A.equal(await m.locator('.ol-dir').count(), 0); await m.screenshot({ path: D + 'ol1-sp.png' });
  await m.evaluate(() => newTab()); await m.click('.ol-rec .ol-go'); await m.waitForFunction(() => Object.keys(doc.ents).length === 1 && fileName === '現場A'); console.log('スマホ');
  await br.close();
})().catch((e) => { console.error(e); process.exit(1); });
