// LOCKSMITH GATE 図解説明書用の画面写真（タブレット横向き 1180×820）
// 使い方: WORK=作業フォルダ node shoot.js（アプリを localhost:8123 で動かしておく）
// 番号の印の位置は、画面の部品の位置から自動で求めて marks.json に書く
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const os = require('os');
// 作業フォルダ（assets.py で作った画像を置き、画面の写真などもここに出す）
const WORK = process.env.WORK || path.join(os.tmpdir(), 'gate-manual');
const REPO = path.resolve(__dirname, '../../..');
const A = (f) => path.join(WORK, f);
const S = (n) => A('shots/' + n + '.png');
// 見本の写真は、アプリから読めるように gate/ に一時的に写す（終わったら消す）
const TMP_PH = [1, 2, 3, 4].map((k) => [A(`ph${k}.jpg`), path.join(REPO, 'gate', `_manual_ph${k}.jpg`)]);
TMP_PH.forEach(([a, b]) => fs.copyFileSync(a, b));
const cleanTmp = () => TMP_PH.forEach(([, b]) => { try { fs.unlinkSync(b); } catch { /* noop */ } });
process.on('exit', cleanTmp);
const W = 1180, H = 820, BASE = 'http://localhost:8123/gate/';
const marks = {};
fs.mkdirSync(A('shots'), { recursive: true });

// Microsoft の通信は、つながっているふりの空の答えを返す（ログイン済みの画面を撮るため）
async function mockGraph(ctx) {
  await ctx.route(/login\.microsoftonline/, (r) => r.abort());
  await ctx.route(/graph\.microsoft\.com/, (r) => {
    const u = r.request().url(), m = r.request().method();
    if (/\/me\?/.test(u)) return r.fulfill({ json: { displayName: '高見興業（サンプル）', mail: 'sample@example.com' } });
    if (m === 'GET') return r.fulfill({ json: { id: 'x', value: [] } });
    return r.fulfill({ json: { id: 'f' + Math.random().toString(36).slice(2), eTag: 'e', webUrl: '' } });
  });
}

(async () => {
  const b = await chromium.launch({ args: ['--lang=ja-JP'], env: { ...process.env, LANG: 'ja_JP.UTF-8', LANGUAGE: 'ja' } });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1.5, serviceWorkers: 'block', hasTouch: true, acceptDownloads: true, locale: 'ja-JP' });
  await mockGraph(ctx);
  const pg = await ctx.newPage();
  pg.on('pageerror', (e) => console.log('ERR', e.message));
  // spec: [セレクター, 番号, 置き方]  置き方 l=左の外 r=右の外 c=真ん中 in=中の左 t=左上
  const shot = async (n, spec = [], wait = 450, page = pg) => {
    await page.waitForTimeout(wait);
    await page.screenshot({ path: S(n) });
    const out = [];
    for (const [sel, k, how = 'l'] of spec) {
      const bx = await page.locator(sel).first().boundingBox().catch(() => null);
      if (!bx) { console.log('  no mark', n, sel); continue; }
      let x = bx.x + bx.width / 2, y = bx.y + bx.height / 2;
      if (how === 'l') x = bx.x - 16; if (how === 'll') x = bx.x - 42; if (how === 'r') x = bx.x + bx.width + 16; if (how === 'in') x = bx.x + 18; if (how === 't') { x = bx.x + 6; y = bx.y + 6; }
      if (how === 'b') { y = bx.y + bx.height + 14; }
      if (how === 'bb') { y = bx.y + bx.height + 26; }
      if (how === 'ir') { x = bx.x + bx.width - 18; }
      if (how === 'a') { y = bx.y - 13; }
      if (how === 'tr') { x = bx.x + bx.width - 14; y = bx.y - 11; }
      x = Math.min(W - 14, Math.max(14, x)); y = Math.min(H - 14, Math.max(14, y));
      out.push([+(x / W * 100).toFixed(2), +(y / H * 100).toFixed(2), k]);
    }
    marks[n] = out;
    console.log('shot', n);
  };

  await pg.goto(BASE); await pg.waitForSelector('#newProject');
  await pg.evaluate(() => {
    localStorage.setItem('genba.od.token', JSON.stringify({ access: 'x', exp: Date.now() + 864e5, refresh: 'r' }));
    localStorage.setItem('genba.od.me', JSON.stringify({ name: '高見興業（サンプル）', mail: 'sample@example.com' }));
  });
  await pg.evaluate(async () => {
    const db = await import('./db.js');
    const now = Date.now();
    await db.put('projects', { id: 'p_other', name: '△△マンション改修工事', address: '大阪市北区（サンプル）', createdAt: now - 9e7, updatedAt: now - 9e7 });
  });
  await pg.reload(); await pg.waitForSelector('#newProject');
  await pg.click('#newProject'); await pg.waitForSelector('.sheet input');
  const ins = await pg.$$('.sheet input');
  await ins[0].fill('○○ビル 建具改修工事'); await ins[1].fill('大阪市中央区（サンプル）');
  await shot('02_newproject', [['.sheet input >> nth=0', 1, 'l'], ['.sheet .btn.primary', 2, 'r']]);
  await pg.click('.sheet .btn.primary');
  await pg.waitForSelector('#importBtn');
  await shot('03_project_empty', [['#importBtn', 3, 'l']]);
  const [fc] = await Promise.all([pg.waitForEvent('filechooser'), pg.click('#importBtn')]);
  await fc.setFiles([A('1F.png'), A('2F.png')]);
  await pg.waitForSelector('.dcard >> nth=1', { timeout: 20000 });
  await pg.waitForTimeout(800);
  const pid = await pg.evaluate(() => location.hash.split('/')[2]);
  await pg.evaluate(async (pid) => {
    const db = await import('./db.js');
    const ds = (await db.by('drawings', 'projectId', pid)).sort((a, b) => a.createdAt - b.createdAt);
    const blob = async (u) => (await fetch(u)).blob();
    const now = Date.now(), old = now - 3 * 864e5;
    const day = (n) => { const t = new Date(now - n * 864e5); return new Date(t - t.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
    const good = (u, id, m, n, k, bs = '', col = '') => ({ u, id, m, n, code: '', bs, col, k });
    const mk = (d, code, x, y, o) => ({ id: 'i_' + code, projectId: pid, drawingId: d.id, code, x, y, kind: '扉', openType: '片開き', fire: 'なし', status: 'todo', createdAt: old, updatedAt: old, _hw2: 1, ...o });
    const dv = (d, code, kind, x, y, o) => ({ id: 'd_' + code, type: 'memo', dev: 1, _hw2: 1, projectId: pid, drawingId: d.id, code, kind, x, y, status: 'todo', note: '', createdAt: old, updatedAt: old, ...o });
    const lg = (id, of, o) => ({ id, type: 'memo', log: 1, _hw2: 1, projectId: pid, drawingId: 'log', of: 'i_' + of, ofCode: of, x: 0.5, y: 0.5, by: '', note: '', createdAt: old, updatedAt: old, ...o });
    const [d1, d2] = ds; d1.name = '1F 平面図'; d2.name = '2F 平面図'; await db.put('drawings', d1); await db.put('drawings', d2);
    await db.putMany('items', [
      mk(d1, '1F-1', 0.19, 0.465, { swing: 'k-lo', goods: [good('g1', 'caseLA', 'MIWA', 'LA ケース（レバーハンドル錠）', 1, '64', 'シルバー'), good('g2', '', '', 'MIWA レバーハンドル', 1, '', 'シルバー')], room: '事務室', w: '900', h: '2000', t: '40', maker: 'MIWA', model: 'LA', otherHw: 'レバーハンドル', bs: '64', newWork: '交換', newLock: 'MIWA LA', newBs: '64', newNote: 'U9LA-1 シルバー', status: 'done', note: '既存錠前を交換済み' }),
      mk(d1, '1F-2', 0.45, 0.465, { swing: 'k-ro', goods: [good('g3', 'caseLA', 'MIWA', 'LA ケース（レバーハンドル錠）', 1, '64', 'シルバー')], room: '会議室', w: '900', h: '2000', t: '40', maker: 'MIWA', model: 'LA', bs: '64', newWork: '追加', newLock: 'MIWA AL4M', newBs: '64', newNote: '電気錠を足す', status: 'done' }),
      mk(d1, '1F-3', 0.69, 0.465, { swing: 'k-li', newSwing: 'k-ri', goods: [good('g4', 'caseLA', 'MIWA', 'LA ケース（レバーハンドル錠）', 1, '51', 'シルバー')], room: '応接室', w: '850', h: '2000', t: '36', maker: 'GOAL', model: 'LX', bs: '51', newWork: '交換', newLock: 'MIWA LA', newBs: '51', status: 'wip', note: 'ストライク調整中' }),
      mk(d1, '1F-4', 0.87, 0.465, { swing: 'k-ro', room: '倉庫', w: '800', h: '2000', t: '40', fire: '防火設備', maker: 'MIWA', model: 'DA', status: 'ng', note: 'ドアクローザー油漏れ\n交換が必要', showNote: '1' }),
      mk(d1, '1F-5', 0.14, 0.6, { room: '階段', fire: '特定防火設備', w: '900', h: '2000', t: '45', maker: 'MIWA', model: 'LH', otherHw: 'ドアクローザー' }),
      mk(d1, '1F-6', 0.66, 0.6, { room: 'WC(男)', w: '750', h: '2000', t: '36', otherHw: '表示錠' }),
      mk(d1, '1F-7', 0.82, 0.6, { lx: 0.93, ly: 0.75, room: 'WC(女)', w: '750', h: '2000', t: '36', otherHw: '表示錠', status: 'ng', note: '表示錠のガタつき' }),
      { id: 'm_1', type: 'memo', code: '1', note: '搬入場所\n台車は廊下側から', projectId: pid, drawingId: d1.id, x: 0.45, y: 0.72, createdAt: now, updatedAt: now },
      { id: 't_1', type: 'text', note: '※シリンダーは\n同一キーで手配', projectId: pid, drawingId: d1.id, x: 0.36, y: 0.3, lx: 0.24, ly: 0.2, createdAt: now, updatedAt: now },
      dv(d1, 'CP-1', '制御盤', 0.37, 0.69, { maker: 'MIWA', model: 'BAN-DS1', room: 'EV 横の盤', doors: ['i_1F-4'], status: 'done' }),
      dv(d1, 'CR-1', 'カードリーダー', 0.95, 0.56, { maker: 'ART', model: 'XR-10W', room: '倉庫 入口', doors: ['i_1F-4'], note: '取り付け高さ 1100' }),
      lg('l_1', '1F-1', { at: day(0), trouble: '鍵が回りにくい', act: '建付調整、交換', part: '錠ケース', from: 'MIWA LA', toMaker: 'MIWA', toModel: 'LA', more: [{ part: 'シリンダー', from: 'MIWA U9', toMaker: 'MIWA', toModel: 'U9' }], res: 'done' }),
      lg('l_2', '1F-1', { at: day(160), trouble: '鍵が回りにくい', act: '清掃・注油', note: '次に出たら錠ケースを交換', res: 'watch' }),
      lg('l_3', '1F-4', { at: day(0), trouble: '扉が閉まりきらない', act: '調整', note: 'ドアクローザーの交換が必要', res: 'open' }),
      mk(d2, '2F-1', 0.25, 0.465, { swing: 'k-li', goods: [good('g5', 'caseLA', 'MIWA', 'LA ケース（レバーハンドル錠）', 1, '64', 'シルバー')], room: '執務室A', w: '900', h: '2000', t: '40', maker: 'MIWA', model: 'LA', bs: '64', status: 'done' }),
      mk(d2, '2F-2', 0.55, 0.465, { swing: 'k-lo', goods: [good('g6', 'caseLA', 'MIWA', 'LA ケース（レバーハンドル錠）', 1, '64', 'シルバー')], room: '執務室B', w: '900', h: '2000', t: '40', maker: 'MIWA', model: 'LA', bs: '64', status: 'wip' }),
      mk(d2, '2F-3', 0.83, 0.465, { swing: 'k-lo', goods: [good('g7', 'caseAL4M', 'MIWA', 'AL4M ケース（本締電気錠）', 1, '64'), good('g8', 'miwaTED8CC', 'MIWA', 'TED-8CC・TED-8C 通電金具', 1)], room: 'サーバー室', w: '900', h: '2000', t: '45', fire: '防火設備', maker: 'MIWA', model: 'AL4M（電気錠）' }),
    ]);
    const ph = async (id, item, u, caption, stage = 'survey') => { const b = await blob(u); await db.put('photos', { id, itemId: item, projectId: pid, blob: b, thumb: b, width: 1200, height: 1600, caption, stage, createdAt: now }); };
    await ph('ph_a', 'i_1F-1', '_manual_ph1.jpg', '正面');
    await ph('ph_b', 'i_1F-1', '_manual_ph4.jpg', '錠・レバー', 'before');
    await ph('ph_e', 'i_1F-1', '_manual_ph3.jpg', '交換後', 'after');
    await ph('ph_c', 'i_1F-4', '_manual_ph2.jpg', '正面');
    await ph('ph_m', 'm_1', '_manual_ph2.jpg', '搬入口', 'other');
    await ph('ph_d', 'i_1F-3', '_manual_ph3.jpg', '正面');
    // △△マンションは OneDrive に保存済みにしておく
    const o = await db.get('projects', 'p_other'); o.cloud = { provider: 'onedrive', driveId: 'x', folderId: 'fo', sub: {}, webUrl: '' }; await db.putRaw('projects', o);
  }, pid);
  await pg.reload(); await pg.waitForSelector('.dcard');
  await shot('04_project_drawings', [['.tabs [data-tab=drawings]', 1, 'l'], ['.tabs [data-tab=list]', 2, 'ir'], ['.tabs [data-tab=log]', 3, 'r'], ['.dcard >> nth=0', 4, 't'], ['.dmenu >> nth=0', 5, 'l'], ['#actions button:last-child', 6, 'l'], ['#importBtn', 7, 'l'], ['[data-quick=pdf]', 8, 'a'], ['[data-quick=report]', 9, 'a'], ['[data-quick=goods]', 10, 'a']], 800);

  // 現場一覧
  await pg.goto(BASE + '#/'); await pg.waitForSelector('.card');
  await shot('01_home', [['#actions .pr-pill', 1, 'l'], ['#actions .pill:has-text("説明書")', 2, 'b'], ['#actions button:has-text("☁")', 3, 'b'], ['#actions button:last-child', 4, 'b'], ['#cloudLine', 5, 'l'], ['.card >> nth=0', 6, 't'], ['.up-btn', 7, 'r'], ['#newProject', 8, 'l'], ['#ver', 9, 'l']], 900);
  await pg.click('#actions button:last-child'); await shot('20_homemenu', [['.sheet-btn:has-text("全データをバックアップ")', 1, 'in'], ['.sheet-btn:has-text("バックアップから復元")', 2, 'in'], ['.sheet-btn:has-text("使用容量")', 3, 'in']]);
  await pg.click('.sheet-btn.cancel');
  const btns = await pg.$$('#actions button');
  for (const x of btns) if ((await x.textContent()) === '☁') { await x.click(); break; }
  await shot('21_cloudpick', [['.sheet-btn:has-text("OneDrive")', 2, 'in'], ['.sheet-btn:has-text("Google")', 3, 'in'], ['.sheet-btn:has-text("Dropbox")', 4, 'in']]);
  await pg.click('.sheet-btn:has-text("OneDrive")');
  await shot('21_cloudmenu', [['.sheet-btn:has-text("今すぐ同期")', 1, 'in'], ['.sheet-btn:has-text("OneDrive の現場を開く")', 2, 'in'], ['.sheet-btn:has-text("共有リンク")', 3, 'in'], ['.sheet-btn:has-text("ほかの保存先")', 4, 'in'], ['.sheet-btn:has-text("ログアウト")', 5, 'in']]);
  await pg.click('.sheet-btn.cancel');

  // 現場の ⋯
  await pg.goto(`${BASE}#/p/${pid}/drawings`); await pg.reload(); await pg.waitForSelector('.dcard');
  await pg.click('.dmenu >> nth=0');
  await shot('11_drawingmenu', [['.sheet-btn:has-text("名前を変更")', 1, 'in'], ['.sheet-btn:has-text("前へ移動")', 2, 'in'], ['.sheet-btn:has-text("後ろへ移動")', 3, 'in'], ['.sheet-btn:has-text("図面を削除")', 4, 'in']]);
  await pg.reload(); await pg.waitForSelector('.dcard');
  await pg.click('#actions button:last-child');
  await shot('12_projectmenu', [['.sheet-btn:has-text("CSV")', 1, 'in'], ['.sheet-btn:has-text("この現場をバックアップ")', 2, 'in']]);
  await pg.reload(); await pg.waitForSelector('.dcard');

  // 図面
  await pg.click('.dcard >> nth=0'); await pg.waitForSelector('.pin');
  await shot('05_drawing', [['#addBtn', 1, 'b'], ['.pin[data-id="i_1F-3"] span', 2, 'b'], ['.pin[data-id="i_1F-7"]', 3, 'r'], ['.gdot', 4, 'l'], ['#chips .chip >> nth=0', 5, 't'], ['.zoom', 6, 'l'], ['.pin[data-id="i_1F-1"] .pc', 7, 'r'], ['.pin[data-id="i_1F-4"] .cmt', 8, 'b'], ['.pin.t-memo', 9, 'l'], ['.pin.t-text', 10, 'l'], ['.pin.t-dev[data-id="d_CP-1"]', 11, 'l'], ['.pin[data-id="i_1F-4"] .bad', 12, 'a']], 900);
  // 図面の上での動き: 「完了」を薄くしたところ
  await pg.click('#chips [data-s=done]');
  await shot('05e_moves', [['.pin[data-id="i_1F-7"]', 1, 'r'], ['.ptip[data-tip="i_1F-7"]', 2, 'l'], ['.pin.t-text', 3, 'l'], ['.ptip[data-tip="t_1"]', 4, 'r'], ['#chips [data-s=done]', 5, 'a'], ['.pin[data-id="i_1F-2"]', 6, 'l']], 700);
  await pg.click('#chips [data-s=done]'); await pg.waitForTimeout(300);
  await pg.click('#addBtn'); await shot('06_addmode', [['#addbar [data-k=door]', 1, 'l'], ['#addbar [data-k=dev]', 2, 'a'], ['#addbar [data-k=memo]', 3, 'a'], ['#addbar [data-k=text]', 4, 'r'], ['#addhint', 5, 'r']]);
  await pg.click('#addbar [data-k=dev]'); await pg.click('#addbar [data-dk="カードリーダー"]');
  await shot('06c_adddev', [['#addbar [data-k=dev]', 1, 'a'], ['#adddev [data-dk="カードリーダー"]', 2, 'a']]);
  await pg.click('#addbar [data-k=door]');
  await pg.click('#addBtn');
  await pg.click('.pin.t-text'); await shot('06b_textmenu', [['.sheet-btn:has-text("文字を直す")', 1, 'in'], ['.sheet-btn:has-text("矢印をやめる")', 2, 'in'], ['.sheet-btn.danger', 3, 'in']]);
  await pg.click('.sheet-btn.cancel'); await pg.waitForTimeout(300);
  await pg.click('.pin[data-id="i_1F-1"] span'); await pg.waitForSelector('#dpanel .form');
  // 枠の中を、見せたい所が上に来るように送る（枠の見出しは上に残る）
  const panelTo = (sel) => pg.evaluate((q) => {
    const p = document.querySelector('#dpanel'), e = p.querySelector(q), l = e.closest('label') || e;
    p.scrollTop += l.getBoundingClientRect().top - p.getBoundingClientRect().top - 72;
  }, sel);
  await shot('05c_panel', [['.pin.sel span', 1, 'l'], ['#dpanel [data-a=full]', 2, 'b'], ['#dpanel [data-a=menu]', 3, 'b'], ['#dpanel [data-a=close]', 4, 'b'], ['#dpanel [data-logs] h2', 5, 'l']], 700);
  await shot('30_panellog', [['#dpanel [data-addlog]', 1, 'l'], ['#dpanel .log >> nth=0', 2, 'l']]);
  await panelTo('[name=code]');
  await shot('07_pinfo', [['#dpanel [name=code]', 1, 'l'], ['#dpanel [name=room]', 2, 'l'], ['#dpanel [name=openType]', 3, 'l'], ['#dpanel [data-swing=swing]', 4, 'l'], ['#dpanel [name=w]', 5, 'l'], ['#dpanel [name=maker]', 6, 'l']]);
  await panelTo('[name=maker]');
  await shot('07b_pinfo2', [['#dpanel [name=maker]', 6, 'l'], ['#dpanel [name=model]', 7, 'ir'], ['#dpanel [name=bs]', 8, 'ir'], ['#dpanel [name=newWork] >> nth=0', 9, 'l'], ['#dpanel [name=newLock]', 10, 'l'], ['#dpanel [data-swing=newSwing]', 11, 'l'], ['#dpanel [name=newNote]', 12, 'l']]);
  await panelTo('[data-goods]');
  await shot('31_goods', [['#dpanel .g-card >> nth=0', 1, 'l'], ['#dpanel [data-good=""]', 2, 'l'], ['#dpanel [data-goodslist]', 3, 'a']]);
  await pg.click('#dpanel [data-good=""]'); await pg.waitForSelector('.g-sheet [data-rows] .g-card');
  await shot('32_goodspick', [['.g-sheet [type=search]', 4, 'l'], ['.g-sheet [data-tabs]', 5, 'l'], ['.g-sheet [data-mks]', 6, 'l'], ['.g-sheet [data-own]', 7, 'l'], ['.g-sheet [data-pick] >> nth=0', 8, 'l']]);
  await pg.click('.g-sheet [data-pick=caseLA]'); await pg.waitForSelector('.g-form');
  await shot('33_goodsform', [['.g-form [data-bs]', 1, 'l'], ['.g-form .g-swing', 2, 'l'], ['.g-form [name=col]', 3, 'l'], ['.g-form .g-num', 4, 'l'], ['.g-form .btn.primary', 5, 'l']]);
  await pg.click('.g-sheet [data-x]'); await pg.waitForTimeout(300);
  // メモを図面にも出したところ（撮ったら元に戻す）
  await pg.locator('#dpanel [name=showNote]').click(); await panelTo('[name=otherHw]');
  await shot('08_pstatus', [['#dpanel [name=otherHw]', 1, 'l'], ['#dpanel .seg:has([name=status])', 2, 'l'], ['#dpanel [name=note]', 3, 'l'], ['#dpanel [name=showNote]', 4, 'l'], ['.pin[data-id="i_1F-1"] .cmt', 5, 'bb']], 900);
  await pg.locator('#dpanel [name=showNote]').click(); await pg.waitForTimeout(700);
  await panelTo('.ph-group');
  await shot('09_pphoto', [['#dpanel .ph-group >> nth=0', 1, 'l'], ['#dpanel [data-cam=survey]', 2, 'bb'], ['#dpanel [data-lib=survey]', 3, 'bb'], ['#dpanel .photos .ph >> nth=0', 4, 'r']]);
  await pg.evaluate(() => { const p = document.querySelector('#dpanel'); p.scrollTop = p.scrollHeight; });
  await shot('05d_panel_bottom', [['#dpanel [data-a=move]', 5, 'l'], ['#dpanel [data-a=del]', 6, 'l']], 500);
  await pg.click('#dpanel [data-a=menu]'); await shot('09_itemmenu', [['.sheet-btn:has-text("複製")', 1, 'in']]);
  await pg.click('.sheet-btn.cancel'); await pg.waitForTimeout(300);
  await pg.click('#dpanel [data-a=close]');

  // 錠の工事: 追加と交換
  for (const [id, n] of [['i_1F-2', '40_work'], ['i_1F-1', '40b_work']]) {
    await pg.click(`.pin[data-id="${id}"] span`); await pg.waitForSelector('#dpanel .form'); await pg.waitForTimeout(400);
    await panelTo('[name=maker]');
    await shot(n, [['#dpanel [name=newWork] >> nth=0', 1, 'l'], ['#dpanel [name=maker]', 2, 'l'], ['#dpanel [name=newLock]', 3, 'l'], ['#dpanel [name=newBs]', 4, 'ir']]);
    await pg.click('#dpanel [data-a=close]');
  }

  // 開く向き: 施工後も選ぶ扉
  await pg.click('.pin[data-id="i_1F-3"] span'); await pg.waitForSelector('#dpanel .form'); await pg.waitForTimeout(400);
  await pg.click('#dpanel [data-swing=swing] [data-swopen]'); await panelTo('[name=openType]');
  await shot('34_swing', [['#dpanel [name=openType]', 1, 'l'], ['#dpanel [data-swing=swing] .swing.on', 2, 'l']]);
  await pg.click('#dpanel [data-swing=swing] .swing.on'); await pg.waitForTimeout(300); await panelTo('[data-swing=newSwing]');
  await shot('34b_newswing', [['#dpanel [data-swing=newSwing] .swing-chg', 3, 'l'], ['#dpanel [data-swing=newSwing] svg', 4, 'l']]);
  // 機器
  await pg.click('#dpanel [data-a=close]'); await pg.click('.pin[data-id="d_CR-1"] span'); await pg.waitForSelector('#dpanel .form'); await pg.waitForTimeout(400);
  await panelTo('[name=kind]');
  await shot('35_dev', [['.pin[data-id="d_CR-1"] span', 3, 'l'], ['#dpanel [name=kind]', 4, 'l'], ['#dpanel [name=maker]', 5, 'l'], ['#dpanel [name=model]', 6, 'l'], ['#dpanel [data-doors]', 7, 'l'], ['#dpanel .seg', 8, 'l']]);
  await pg.click('#dpanel [data-a=close]');
  // 履歴の記録
  await pg.click('.pin[data-id="i_1F-4"] span'); await pg.waitForSelector('#dpanel .log'); await pg.click('#dpanel .log'); await pg.waitForSelector('.log-edit');
  await shot('36_logedit', [['.log-edit [name=at]', 1, 'll'], ['.log-edit [data-words]', 2, 'll'], ['.log-edit [data-acts]', 3, 'll'], ['.log-edit [data-l=words] >> nth=0', 4, 'll']]);
  await pg.click('.log-edit [data-l=words][data-k=Act]'); await pg.waitForSelector('.words');
  await shot('36c_words', [['.words .w-row input', 10, 'll'], ['.words [data-m="-1"] >> nth=0', 11, 'a'], ['.words [data-rm] >> nth=0', 12, 'a'], ['.words [data-add]', 13, 'll']]);
  await pg.click('.words [data-cancel]'); await pg.waitForTimeout(300);
  await pg.click('.log-edit [data-l=back] >> nth=0'); await pg.waitForTimeout(400);
  await pg.click('#dpanel [data-a=close]');
  // 交換した所が 2 か所ある記録
  await pg.click('[data-z=fit]'); await pg.waitForTimeout(300); await pg.click('.pin[data-id="i_1F-1"] span'); await pg.waitForSelector('#dpanel .log'); await pg.click('#dpanel .log'); await pg.waitForSelector('.log-edit');
  await pg.evaluate(() => { const p = document.querySelector('#dpanel'), e = p.querySelector('[data-acts]'); p.scrollTop += e.getBoundingClientRect().top - p.getBoundingClientRect().top - 90; });
  await shot('36b_logswap', [['.log-edit [name=part]', 5, 'll'], ['.log-edit [name=part_1]', 6, 'll'], ['.log-edit [data-l=exadd]', 7, 'll']]);
  await pg.evaluate(() => { const p = document.querySelector('#dpanel'); p.scrollTop = p.scrollHeight; });
  await shot('36d_logend', [['.log-edit .seg', 8, 'll'], ['.log-edit [name=by]', 9, 'll']]);
  await pg.click('.log-edit [data-l=back] >> nth=0'); await pg.waitForTimeout(400);
  await pg.click('#dpanel [data-a=close]');

  // 扉の画面（「⤢」で大きく開いたところ）
  await pg.goto(BASE + '#/i/i_1F-1'); await pg.waitForSelector('.item-page .form');
  await shot('07_item', [], 900);
  await pg.goto(BASE + '#/i/i_1F-1'); await pg.reload(); await pg.waitForSelector('.photos .ph');
  await pg.click('.photos .ph >> nth=0');
  await shot('10_photo', [['[data-a=close]', 1, 'b'], ['[data-a=board]', 2, 'b'], ['[data-a=share]', 3, 'b'], ['[data-a=share] ~ [data-a=del]', 4, 'b'], ['.pv-stage-seg', 5, 'l'], ['.pv-cap input:not([type=radio])', 6, 'r']], 700);
  // 写真に黒板を入れる
  await pg.click('[data-a=board]');
  await shot('10b_board', [['[data-a=board]', 1, 'b'], ['[data-b=on]', 2, 'l'], ['[data-pos=br]', 3, 'r'], ['[data-style=green]', 4, 'r'], ['[data-size=l]', 5, 'r'], ['[data-b=all]', 6, 'a'], ['.pv-sw.sm', 7, 'l']], 700);
  // 黒板の部分だけを大きく（白・緑の見比べ用）
  const boardCrop = async (name, right) => {
    const bx = await pg.locator('.pv-board').boundingBox();
    const w = bx.width * 0.5, h = bx.height * 0.36;
    await pg.screenshot({ path: S(name), clip: { x: right ? bx.x + bx.width - w : bx.x, y: bx.y + bx.height - h, width: w, height: h } });
  };
  await boardCrop('10d_white', false);
  await pg.click('[data-style=green]'); await pg.click('[data-pos=br]'); await pg.waitForTimeout(300);
  await boardCrop('10e_green', true);
  await pg.click('[data-a=share]');
  await shot('10c_share', [['.sheet-btn:has-text("黒板入り")', 8, 'in'], ['.sheet-btn:has-text("元の写真")', 9, 'in']], 500);
  await pg.click('.sheet-btn.cancel'); await pg.waitForTimeout(300);
  await pg.click('[data-a=close]'); await pg.waitForTimeout(300);

  // 一覧
  await pg.goto(`${BASE}#/p/${pid}/list`); await pg.reload(); await pg.waitForSelector('#rows');
  await shot('13_list', [['#q', 1, 'l'], ['.filter .chip >> nth=4', 2, 'b'], ['.row-item >> nth=0', 3, 'l']], 600);
  await pg.fill('#q', 'WC'); await shot('14_list_search', [['#q', 1, 'l']]);

  // 履歴のタブ
  await pg.goto(`${BASE}#/p/${pid}/log`); await pg.reload(); await pg.waitForSelector('.log');
  await shot('37_logtab', [['#order', 8, 'll'], ['#chips', 9, 'll'], ['.log >> nth=0', 10, 'll'], ['#logCsv', 11, 'll']], 600);

  // 使う商品の一覧・日報
  await pg.goto(`${BASE}#/p/${pid}`); await pg.reload(); await pg.waitForSelector('.dcard');
  await pg.click('[data-quick=goods]'); await pg.waitForSelector('.g-table');
  await shot('38_goodslist', [['.g-table tr >> nth=1', 6, 'l']]);
  await pg.click('.g-sheet [data-x]'); await pg.waitForTimeout(300);
  await pg.click('[data-quick=pdf]'); await pg.waitForSelector('.report-form');
  await pg.click('.report-form label:has([name=kind][value=day])');
  await pg.fill('.report-form [data-part=day] [name=from]', '09:00'); await pg.fill('.report-form [data-part=day] [name=to]', '16:30');
  await pg.fill('.report-form [data-part=day] [name=org]', '高見興業（サンプル）'); await pg.fill('.report-form [data-part=day] [name=who]', '山田（サンプル）');
  await pg.fill('.report-form [data-part=day] [data-work] >> nth=0', '錠ケースを取り付け');
  await pg.fill('.report-form [data-part=day] [name=other]', '次回、1F-4 のドアクローザーを交換します');
  await pg.evaluate(() => document.activeElement.blur());
  await pg.evaluate(() => { document.querySelector('.report-form').closest('.sheet').scrollTop = 0; });
  await shot('39_day', [['.report-form .seg >> nth=0', 1, 'l'], ['.report-form [data-part=day] .day-chips', 2, 'l'], ['.report-form [data-part=day] [name=from]', 3, 'l'], ['.report-form [data-part=day] [name=org]', 4, 'l']]);
  await pg.evaluate(() => document.querySelector('.report-form .btn.primary').scrollIntoView({ block: 'end' }));
  await shot('39b_day', [['.report-form [data-part=day] [data-list]', 5, 'l'], ['.report-form [data-part=day] [name=other]', 6, 'l']]);
  await pg.click('.report-form .btn.primary'); await pg.waitForSelector('text=保存・共有', { timeout: 60000 });
  const [dd] = await Promise.all([pg.waitForEvent('download', { timeout: 30000 }), pg.click('text=保存・共有')]);
  await dd.saveAs(A('day.pdf'));

  // 報告書
  await pg.goto(`${BASE}#/p/${pid}`); await pg.reload(); await pg.waitForSelector('.dcard');
  await pg.click('[data-quick=pdf]'); await pg.waitForSelector('.report-form');
  await pg.click('.report-form label:has([name=kind][value=site])');
  await pg.fill('.report-form input[name=author]', '高見興業（サンプル）');
  await pg.evaluate(() => { const s = document.querySelector('.report-form').closest('.sheet'); if (s) s.scrollTop = 0; });
  await shot('15_report_dialog', [['.report-form .seg >> nth=0', 1, 'l'], ['.report-form [name=title]', 2, 'l'], ['.report-form [data-part=site] .checks >> nth=0', 3, 'l']], 600);
  await pg.evaluate(() => { document.activeElement.blur(); document.querySelector('.report-form .btn.primary').scrollIntoView({ block: 'end' }); });
  await shot('15b_report_dialog2', [['.log-opts .seg >> nth=0', 4, 'l'], ['.log-opts .seg >> nth=1', 5, 'l'], ['.report-form [name=perPage]', 6, 'l'], ['.report-form [name=filter]', 7, 'r'], ['.report-form .btn.primary', 8, 'r']], 600);
  await pg.click('.report-form .btn.primary');
  await pg.waitForSelector('text=保存・共有', { timeout: 60000 });
  await shot('17_report_done', [['.sheet-btn:has-text("プレビュー")', 9, 'in'], ['.sheet-btn:has-text("保存・共有")', 10, 'in']]);
  const [dl] = await Promise.all([pg.waitForEvent('download', { timeout: 30000 }), pg.click('text=保存・共有')]);
  await dl.saveAs(A('report.pdf'));

  // OneDrive につないだ現場で扉を消すときの案内
  await pg.evaluate(async (pid) => { const db = await import('./db.js'); const o = await db.get('projects', pid); o.cloud = { provider: 'onedrive', driveId: 'x', folderId: 'fp', sub: {}, webUrl: '' }; await db.putRaw('projects', o); }, pid);
  await pg.goto(`${BASE}#/p/${pid}/drawings`); await pg.reload(); await pg.waitForSelector('.dcard');
  await pg.click('.dcard >> nth=0'); await pg.waitForSelector('.pin');
  await pg.click('.pin[data-id="i_1F-1"] span'); await pg.waitForSelector('#dpanel .form');
  await pg.click('#dpanel [data-a=del]');
  await shot('23_delshared', [['.sheet .btn.danger, .sheet-btn.danger', 1, 'in']], 500);

  // ログインしていないとき（別の入れ物で）
  const ctx2 = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1.5, serviceWorkers: 'block', locale: 'ja-JP' });
  await ctx2.route(/graph\.microsoft\.com|login\.microsoftonline/, (r) => r.abort());
  const p2 = await ctx2.newPage();
  await p2.goto(BASE); await p2.waitForSelector('#newProject');
  await p2.evaluate(async () => { const db = await import('./db.js'); await db.put('projects', { id: 'p1', name: '○○ビル 建具改修工事', address: '大阪市中央区（サンプル）', createdAt: 1, updatedAt: Date.now() }); });
  await p2.reload(); await p2.waitForSelector('.card');
  await shot('22_nolog', [['#nolog', 1, 'in']], 600, p2);

  // 練習（選ぶ画面と、「扉と錠の情報を入れる」をしている所）
  await p2.click('#actions .pr-pill'); await p2.waitForSelector('.pr-list');
  await shot('41_practice', [['.pr-list button >> nth=0', 1, 'l']], 600, p2);
  await p2.goto(BASE + '?practice=b'); await p2.waitForSelector('.pr-now'); await p2.waitForSelector('.pin');
  await p2.click('.pin span'); await p2.waitForSelector('#dpanel .form');
  await shot('41b_practice', [['.pr-glow', 2, 'l'], ['#practice .pr-now', 3, 'r'], ['#practice [data-p=redo]', 4, 'r'], ['#practice [data-p=quit]', 5, 'r']], 1500, p2);

  fs.writeFileSync(A('marks.json'), JSON.stringify(marks, null, 1));
  await b.close();
})();
