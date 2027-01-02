// ============================================================
// 練習: 本物と同じ画面を、見本の現場で順に触って覚える。できたら自動で次の手順へ進む
//   ・「?practice=印」で開き直し、データの置き場所ごと本物と分ける（mode.js・db.js）。クラウドにはつながない（cloud.js）
//   ・始めるたびに、練習用の置き場所を空にして、見本の現場を入れ直す
//   手順 { t 見出し, d 説明（HTML）, ok(D) できたか, g(D) 次に触る所 { el 光らせる部品 / at 図面の位置, say 「いま」に出す文 }, once 一度できたら戻らない（画面を見るだけの手順） }
//   最初の「できていない手順」が今の手順（消してしまったときは、手順も戻る）
// ============================================================
import * as db from './db.js';
import { PRACTICE } from './mode.js';

// ---------- 画面の部品をさがす ----------
const seen = (e) => !!e && e.getClientRects().length > 0;
const $ = (s, root = document) => [...root.querySelectorAll(s)].find(seen) || null;
const view = () => document.body.dataset.view;
const sheet = () => [...document.querySelectorAll('.sheet-wrap.open .sheet')].pop() || null;
const inSheet = (s) => { const x = sheet(); return x && $(s, x); };
const sheetBtn = (word) => { const x = sheet(); return x && [...x.querySelectorAll('.sheet-btn')].find((b) => b.textContent.includes(word)); };
const pane = () => $('#dpanel') || $('#ipage');
const tap = (el, name, more = '') => ({ el, say: `「${name}」を押す${more}` });

// ---------- 道順: 行きたい画面にいなければ、次に押す所を返す。着いていれば null ----------
const shut = () => {
  const pv = $('.photo-view'); if (pv) return tap($('[data-a=close]', pv), '閉じる');
  const x = sheet(); if (!x) return null;
  const c = $('.cancel, [data-cancel], [data-x]', x); return { el: c, say: c?.hasAttribute('data-x') ? '右上の ✕ を押して閉じる' : '「キャンセル」を押して閉じる' };
};
const toProject = (tab) => {
  const s = shut(); if (s) return s;
  if (view() === 'home') { const c = $('.card'); return c ? { el: c, say: '現場の名前を押して開く' } : { el: $('#practice [data-p=redo]'), say: '現場がなくなりました。「始めからやり直す」を押す' }; }
  if (view() !== 'p') return tap($('#back'), '戻る', '（左上）');
  const b = $(`[data-tab="${tab}"]`); return b && !b.classList.contains('active') ? tap(b, { drawings: '図面', list: '一覧', log: '履歴' }[tab]) : null;
};
const toPlan = () => {
  if (view() === 'd') return shut();
  if (view() === 'i') return shut() || tap($('[data-a=back]'), '図面に戻る');
  const r = toProject('drawings'); if (r) return r;
  const c = $('.dcard'); return c ? { el: c, say: '図面を押して開く' } : tap($('#importBtn'), '＋ 図面を取り込む');
};
const moving = () => (view() === 'd' && $('#hint') ? tap($('#moveCancel'), 'やめる') : null);
// 扉・機器の情報の枠（図面の横か、全体の画面）を開く
const toPane = (it, log) => {
  if (!it) return { el: $('#practice [data-p=redo]'), say: '見本の扉がなくなりました。「始めからやり直す」を押す' };
  const s = shut(); if (s) return s;
  const open = view() === 'i' ? location.hash.startsWith(`#/i/${it.id}`) : view() === 'd' && $('.pin.sel')?.dataset.id === it.id && $('#dpanel');
  if (!open) {
    const r = toPlan() || moving(); if (r) return r;
    const p = $(`.pin[data-id="${it.id}"]`), name = it.code || it.kind || '印';
    return { el: p, pin: true, say: `図面の「${name}」を押す` };
  }
  const e = $('.log-edit'); return e && !log ? tap([...e.querySelectorAll('[data-l=back]')].pop(), '完了') : null;
};
// 図面に置く: ＋追加 → 種類 → 位置
const KIND = { door: '扉（GATE）', dev: '機器', memo: 'メモ', text: '文字・矢印' };
const toAdd = (k, at, dev) => {
  const r = toPlan() || moving(); if (r) return r;
  const bar = $('#addbar'); if (!bar) return tap($('#addBtn'), '＋追加', '（右上）');
  const b = $(`[data-k="${k}"]`, bar); if (!b.classList.contains('on')) return tap(b, KIND[k]);
  const v = dev && $(`[data-dk="${dev}"]`, bar); if (v && !v.classList.contains('on')) return tap(v, dev);
  return { at, say: '図面の、丸が光っている所を押す（だいたいで大丈夫）' };
};
const fld = (k, say) => ({ el: $(`[name="${k}"]`, pane())?.closest('.fld'), say });
const pick = (k, v, say) => ({ el: $(`[name="${k}"][value="${v}"]`, pane())?.closest('label') || [...pane().querySelectorAll(`[name="${k}"]`)].find((x) => x.value === v)?.closest('label'), say });
const sample = () => tap(sheetBtn('見本'), '見本を使う');
const menu = (word) => (sheetBtn(word) ? tap(sheetBtn(word), word) : toProject('drawings') || { el: $('#actions .bar-btn:last-child'), say: '右上の「⋯」を押す' });

// ---------- 見本の現場 ----------
const SPOT = [['事務室', 0.225, 0.431], ['会議室', 0.5125, 0.431], ['倉庫', 0.7875, 0.431], ['更衣室', 0.225, 0.569], ['機械室', 0.5125, 0.569], ['通用口', 0.075, 0.5]];
const at = (n) => ({ x: SPOT[n - 1][1], y: SPOT[n - 1][2] });
let T = null;   // app.js から渡される道具
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
// 平面図（実在しない建物）
function planCanvas() {
  const [c, x] = canvas(2000, 1300);
  x.fillStyle = '#fff'; x.fillRect(0, 0, 2000, 1300); x.strokeStyle = x.fillStyle = '#222'; x.lineWidth = 10;
  const ln = (...p) => { x.beginPath(); x.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) x.lineTo(p[i], p[i + 1]); x.stroke(); };
  x.strokeRect(150, 150, 1700, 1000); ln(150, 560, 1850, 560); ln(150, 740, 1300, 740, 1300, 1150); for (const a of [750, 1300]) ln(a, 150, a, 560); ln(750, 740, 750, 1150);
  // 扉（すき間と、開く向きの弧）。up = 上の部屋へ開く
  const door = (X, Y, up) => { x.fillStyle = '#fff'; x.fillRect(X - 45, Y - 8, 90, 16); x.lineWidth = 4; ln(X - 45, Y, X - 45, Y + up * 90); x.beginPath(); x.arc(X - 45, Y, 90, up < 0 ? -Math.PI / 2 : 0, up < 0 ? 0 : Math.PI / 2); x.stroke(); };
  door(450, 560, -1); door(1025, 560, -1); door(1575, 560, -1); door(450, 740, 1); door(1025, 740, 1); door(1575, 1150, -1);
  x.fillStyle = '#fff'; x.fillRect(142, 605, 16, 90); ln(150, 605, 240, 605); x.beginPath(); x.arc(150, 605, 90, 0, Math.PI / 2); x.stroke();
  x.fillStyle = '#222'; x.textAlign = 'center'; x.font = '44px -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif';
  for (const [t, X, Y] of [['事務室', 450, 320], ['会議室', 1025, 320], ['倉庫', 1575, 320], ['更衣室', 450, 980], ['機械室', 1025, 980], ['エントランス', 1575, 900], ['廊下', 760, 665]]) x.fillText(t, X, Y);
  x.font = '32px -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif'; x.fillText('1階平面図　練習用の見本（実在の建物ではありません）', 1000, 1235);
  return c;
}
// 扉の写真のかわりの絵。after = 新しい錠
function photoCanvas(after) {
  const [c, x] = canvas(900, 1200);
  x.fillStyle = '#d9d4c8'; x.fillRect(0, 0, 900, 1200); x.fillStyle = '#8b98a5'; x.fillRect(120, 60, 660, 1140); x.fillStyle = '#a9b5c1'; x.fillRect(150, 90, 600, 1110);
  x.fillStyle = after ? '#f1f3f5' : '#b59a5b'; x.fillRect(620, 540, 80, 250); x.strokeStyle = '#555'; x.lineWidth = 3; x.strokeRect(620, 540, 80, 250);
  x.fillStyle = after ? '#ced4da' : '#8a7340';
  if (after) { x.fillRect(480, 590, 190, 30); x.strokeRect(480, 590, 190, 30); } else { x.beginPath(); x.arc(660, 605, 40, 0, 7); x.fill(); x.stroke(); }
  x.beginPath(); x.arc(660, 725, 24, 0, 7); x.fill(); x.stroke(); x.fillStyle = '#333'; x.fillRect(657, 712, 6, 26);
  x.textAlign = 'center'; x.font = 'bold 40px -apple-system, "Hiragino Sans", "Noto Sans JP", sans-serif'; x.fillText(after ? '見本の写真（新しい錠）' : '見本の写真（古い錠）', 450, 230);
  return c;
}
async function seed(doors = [], more) {
  const now = Date.now(), pid = T.uid(), did = T.uid();
  await db.put('projects', { id: pid, name: '練習ビル', address: '練習用の見本です', createdAt: now, updatedAt: now });
  const src = planCanvas(), full = await T.resizeToBlob(src, 4000, 'image/jpeg', 0.9), thumb = await T.resizeToBlob(src, 480, 'image/jpeg', 0.8);
  await db.put('drawings', { id: did, projectId: pid, name: '1階平面図', blob: full.blob, thumb: thumb.blob, width: full.width, height: full.height, createdAt: now });
  const its = doors.map(([n, o], i) => ({ id: T.uid(), projectId: pid, drawingId: did, ...at(n), code: `SD-${n}`, kind: '扉', room: SPOT[n - 1][0], status: 'todo', _hw2: 1, createdAt: now - 9000 + i, updatedAt: now - 9000 + i, ...o }));
  for (const i of its) await db.put('items', i);
  await more?.({ pid, did, its, now });
  return did;
}
const LOCK = { openType: '片開き', maker: 'MIWA', model: 'LA', bs: '64' };
const logRow = (it, id, o) => ({ id, projectId: it.projectId, drawingId: 'log', type: 'memo', log: 1, _hw2: 1, of: it.id, ofCode: it.code, x: 0.5, y: 0.5, res: 'done', part: '', from: '', toMaker: '', toModel: '', note: '', by: '', ...o });
async function addPhoto(it, stage, caption, now) {
  const c = photoCanvas(stage === 'after'), f = await T.resizeToBlob(c, 1920), t = await T.resizeToBlob(c, 360, 'image/jpeg', 0.75);
  await db.put('photos', { id: T.uid(), itemId: it.id, projectId: it.projectId, blob: f.blob, thumb: t.blob, width: f.width, height: f.height, caption, stage, createdAt: now });
}

// ---------- 練習の中身 ----------
const pdfDone = () => !!sheet()?.querySelector('.sheet-title')?.textContent.startsWith('PDFができました');
// 報告書の画面で「作るもの」を選び、PDF を作るところまでの道順
const kind = () => $('.report-form [name=kind]:checked')?.value || 'day';
const makePdf = (k, name) => (inSheet('.report-form') ? (kind() === k ? tap(inSheet('.report-form .primary'), 'PDFを作成') : tap(inSheet(`.report-form [name=kind][value=${k}]`).closest('label'), name)) : pdfDone() ? closePdf() : menu('報告書・日報を作成'));
const closePdf = () => ({ el: sheetBtn('キャンセル'), say: '見るときは「プレビュー」。見終わったら「キャンセル」で閉じる' });
export const LESSONS = [
  { id: 'a', title: '現場を作って、扉を登録する', steps: [
    { t: '新しい現場を作る', d: '現場ごとに、図面・扉・写真をまとめて残します。<br>右下の「<b>＋ 新規現場</b>」を押し、名前を入れて「<b>作成</b>」。', ok: (D) => D.p,
      g: () => { const n = inSheet('[name=name]'); return !n ? tap($('#newProject'), '＋ 新規現場') : n.value.trim() ? tap(inSheet('.primary'), '作成') : { el: n, say: '現場名に 練習ビル と入れる' }; } },
    { t: '図面を取り込む', d: '「<b>＋ 図面を取り込む</b>」を押します。本番では PDF・画像・カメラの写真を選びます。<br>練習では「<b>見本を使う</b>」で、見本の平面図が入ります。', ok: (D) => D.drawings.length,
      g: () => (sheetBtn('見本') ? sample() : toProject('drawings') || tap($('#importBtn'), '＋ 図面を取り込む')) },
    { t: '図面に、扉を置く', d: '図面を開いて「<b>＋追加</b>」を押し、扉のある所を押します。扉の印を GATE と呼びます。<br>図面は、指 2 本やホイールで大きくできます。', ok: (D) => D.doors.length, g: () => toAdd('door', at(1)) },
    { t: '符号と室名を入れる', d: '扉の情報の枠が開きます。「<b>符号</b>」に <b>SD-1</b>、「<b>室名・場所</b>」に <b>事務室</b> と入れます。<br>入れたものは、すぐ自動で保存されます。', ok: (D) => D.doors.some((i) => i.code && i.room),
      g: (D) => { const i = D.doors[0]; return toPane(i) || (i.code ? fld('room', '「室名・場所」に 事務室 と入れる') : fld('code', '「符号」に SD-1 と入れる')); } },
    { t: 'もう 1 つ、扉を置く', d: '同じように「<b>＋追加</b>」で、会議室の扉を置きます。<br>符号は、前の扉の次の番号（<b>SD-2</b>）が自動で入ります。', ok: (D) => D.doors.length > 1, g: () => toAdd('door', at(2)) },
    { t: '状態を「施工中」にする', d: '情報の枠の「<b>状態</b>」で「<b>施工中</b>」を押します。図面の印の色が変わり、どこまで進んだかが図面でわかります。', ok: (D) => D.doors.some((i) => i.status && i.status !== 'todo'),
      g: (D) => toPane(D.doors.find((i) => $('.pin.sel')?.dataset.id === i.id) || D.doors[0]) || pick('status', 'wip', '「状態」の「施工中」を押す') },
  ], end: '現場・図面・扉の登録ができました。本番でも、やることは同じです。<br>扉の印は、あとから「図面上の位置を変更」で動かせます。' },

  { id: 'b', title: '扉と錠の情報を入れる', seed: () => seed([[1]]), steps: [
    { t: '開き方を選ぶ', d: '図面の <b>SD-1</b> を押して、情報の「<b>開き方</b>」で <b>片開き</b> を選びます。', ok: (D) => D.doors.some((i) => i.openType), g: (D) => toPane(D.doors[0]) || fld('openType', '「開き方」で 片開き を選ぶ') },
    { t: '開く向きを、図で選ぶ', d: '開き方を選ぶと、上から見た図が並びます。合う図を押します（練習では、どれでも大丈夫です）。<br>左右は、<b>室外に立って見た向き</b>です。', ok: (D) => D.doors.some((i) => i.swing), g: (D) => toPane(D.doors[0]) || { el: $('[data-swing=swing] .swings', pane()) || fld('openType').el, say: '「開く向き」の図を 1 つ押す' } },
    { t: '今付いている錠を入れる', d: '「<b>メーカー</b>」は <b>MIWA</b>、「<b>品番</b>」は <b>LA</b>、「<b>BS</b>」は <b>64</b>。<br>BS（バックセット）は、扉の端から鍵穴の中心までの長さです。', ok: (D) => D.doors.some((i) => i.maker && i.model && i.bs),
      g: (D) => { const i = D.doors[0]; return toPane(i) || (!i.maker ? fld('maker', '「メーカー」で MIWA を選ぶ') : !i.model ? fld('model', '「品番」に LA と入れる') : fld('bs', '「BS」に 64 と入れる')); } },
    { t: '交換か、追加かを選ぶ', d: '「<b>錠の工事</b>」で「<b>交換</b>」を押します。<br>今の錠を残して別の錠を足すときは「<b>追加</b>」です。', ok: (D) => D.doors.some((i) => i.newWork), g: (D) => toPane(D.doors[0]) || pick('newWork', '交換', '「錠の工事」の「交換」を押す') },
    { t: '交換後の錠を選ぶ', d: '「<b>交換後の錠</b>」で <b>MIWA AU</b> を選びます。<br>今の錠と同じ BS がその錠にあれば、BS は自動で入ります。なければ、その錠にある数値から選びます。', ok: (D) => D.doors.some((i) => i.newLock && i.newBs),
      g: (D) => { const i = D.doors[0]; return toPane(i) || (i.newLock ? fld('newBs', '「BS (mm)」で数値を選ぶ') : fld('newLock', '「交換後の錠」で MIWA の AU を選ぶ')); } },
  ], end: 'ここで入れた情報は、一覧・報告書・CSV にそのまま出ます。<br>一覧にない品は、どの欄でも「✎ 一覧にない（入力する）」で書けます。' },

  { id: 'c', title: '写真を撮って、黒板を入れる', seed: () => seed([[1, { ...LOCK, status: 'wip' }]]), steps: [
    { t: '施工前の写真を入れる', d: '<b>SD-1</b> を開き、写真の「<b>施工前</b>」で「<b>🖼 選択</b>」。本番で撮るときは「📷 撮影」です。<br>練習では「<b>見本を使う</b>」で、見本の写真が入ります。', ok: (D) => D.photos.some((p) => p.stage === 'before'),
      g: (D) => (sheetBtn('見本') ? sample() : toPane(D.doors[0]) || { el: $('[data-lib=before]', pane()), say: '「施工前」の「🖼 選択」を押す' }) },
    { t: '写真に、黒板を入れる', d: '入れた写真を押して大きくし、「<b>黒板</b>」を押します。工事名・場所・符号・日付が自動で入ります。<br>位置・色・大きさも選べます。元の写真は変わりません。', ok: (D) => D.photos.some((p) => p.board?.on),
      g: (D) => { const v = $('.photo-view'); return v ? (v.querySelector('[data-b=on]').checked ? tap($('[data-a=close]', v), '閉じる', '（ここで保存されます）') : tap($('[data-a=board]', v), '黒板')) : toPane(D.doors[0]) || { el: $('.ph', pane()), say: '入れた写真を押す' }; } },
    { t: '写真に、説明を付ける', d: '写真を開いて、下の「<b>キャプション</b>」に <b>交換前の錠</b> と入れ、「<b>閉じる</b>」。<br>黒板の備考と、報告書の写真の下に出ます。', ok: (D) => D.photos.some((p) => p.caption),
      g: (D) => { const v = $('.photo-view'), c = v && $('.pv-cap input:not([type=radio])', v); return v ? (c.value.trim() ? tap($('[data-a=close]', v), '閉じる') : { el: c, say: '下の欄に 交換前の錠 と入れる' }) : toPane(D.doors[0]) || { el: $('.ph', pane()), say: '写真を押す' }; } },
    { t: '施工後の写真を入れる', d: '同じように「<b>施工後</b>」の「<b>🖼 選択</b>」→「<b>見本を使う</b>」。', ok: (D) => D.photos.some((p) => p.stage === 'after'),
      g: (D) => (sheetBtn('見本') ? sample() : toPane(D.doors[0]) || { el: $('[data-lib=after]', pane()), say: '「施工後」の「🖼 選択」を押す' }) },
    { t: '状態を「完了」にする', d: '作業が終わったら、「<b>状態</b>」を「<b>完了</b>」に。図面の印が緑になります。', ok: (D) => D.doors.some((i) => i.status === 'done'), g: (D) => toPane(D.doors[0]) || pick('status', 'done', '「状態」の「完了」を押す') },
  ], end: '施工前・施工後の写真がそろいました。図面の印には、写真の枚数が青い丸で出ます。<br>いつも黒板を入れるときは、黒板の画面の「これから撮る写真にも入れる」を押しておきます。' },

  { id: 'd', title: '機器・メモ・文字を図面に置く', seed: () => seed([[1], [2]]), steps: [
    { t: 'カードリーダーを置く', d: '「<b>＋追加</b>」→「<b>機器</b>」→「<b>カードリーダー</b>」を選んで、事務室の扉の近くを押します。番号（CR-1）は自動で付きます。', ok: (D) => D.devs.length, g: () => toAdd('dev', { x: 0.3, y: 0.48 }, 'カードリーダー') },
    { t: 'メーカーと型番を選ぶ', d: '「<b>型番</b>」で、ART の <b>XR-10W</b> を選びます（練習では、どれでも大丈夫です）。メーカーは自動で入ります。', ok: (D) => D.devs.some((i) => i.model), g: (D) => toPane(D.devs[0]) || fld('model', '「型番」から 1 つ選ぶ') },
    { t: 'どの扉の機器かを選ぶ', d: '「<b>どの扉の機器</b>」に、近い扉が並びます。<b>SD-1</b> を押します。<br>扉の方からも、付いている機器が見えるようになります。', ok: (D) => D.devs.some((i) => i.doors?.length), g: (D) => toPane(D.devs[0]) || { el: $('[data-doors] .chip', pane()), say: '「どの扉の機器」の SD-1 を押す' } },
    { t: 'メモを置く', d: '「<b>＋追加</b>」→「<b>メモ</b>」で、廊下を押します。コメントに <b>搬入は通用口から</b> と書くと、図面にも出ます。写真も付けられます。', ok: (D) => D.memos.some((i) => i.note), g: (D) => (D.memos[0] ? toPane(D.memos[0]) || fld('note', '「コメント」に 搬入は通用口から と書く') : toAdd('memo', { x: 0.6, y: 0.5 })) },
    { t: '文字と矢印を書く', d: '「<b>＋追加</b>」→「<b>文字・矢印</b>」で、矢印で指したい所を押し、<b>ここに電源</b> と書いて「<b>置く</b>」。', ok: (D) => D.texts.length, g: () => { const n = inSheet('textarea[name=t]'); return n ? (n.value.trim() ? tap(inSheet('.primary'), '置く') : { el: n, say: 'ここに電源 と書く' }) : toAdd('text', { x: 0.62, y: 0.7 }); } },
    { t: '番号の札を、横へずらす', d: '印が重なって見にくいときは、番号の札をつかんで動かします。扉の位置はそのままで、線でつながります。<br><b>SD-2</b> の札を、つかんで斜め上へ動かしてください。', ok: (D) => D.items.some((i) => i.type !== 'text' && typeof i.lx === 'number'),
      g: (D) => { const i = D.doors.find((x) => x.code === 'SD-2') || D.doors[0]; const r = toPlan() || moving(); return r || { el: $(`.pin[data-id="${i?.id}"]`), pin: true, say: '「SD-2」をつかんで（押したまま）、斜め上へ動かす' }; } },
  ], end: '図面に、必要なことを全部書き込めるようになりました。<br>札は、元の位置の近くで離すと線なしに戻ります。線の先の丸や矢印の先も、つかんで動かせます。文字は、押すと直せます。' },

  { id: 'e', title: '不具合と交換の履歴を残す', seed: () => seed([[1, { ...LOCK, status: 'done' }], [2, { ...LOCK, status: 'done' }]], async ({ its, now }) => {
    const t = now - 40 * 864e5; await db.put('items', logRow(its[0], 'seed-log', { at: T.ymd(t), trouble: '鍵が回りにくい', act: '調整', note: 'シリンダーを清掃', createdAt: t, updatedAt: t }));
  }), steps: [
    { t: '不具合を記録する', d: '<b>SD-1</b> を開いて、「不具合・交換の履歴」の「<b>＋ 記録</b>」。<br>不具合の内容から <b>鍵が回りにくい</b> を押します。前にも同じ不具合があると、回数が出ます。', ok: (D) => D.logs[0]?.trouble, g: (D) => toPane(D.door(1), true) || { el: $('.log-edit [data-words]') || $('[data-addlog]', pane()), say: $('.log-edit') ? '「鍵が回りにくい」を押す' : '「＋ 記録」を押す' } },
    { t: '錠を交換したことを書く', d: '「したこと」で「<b>交換</b>」を押し、交換した所は <b>錠ケース</b>、新しい品のメーカーは <b>MIWA</b>、品番は <b>AU</b>。<br>前の品は自動で入ります。', ok: (D) => D.logs.some((l) => l.act?.split('、').includes('交換') && ['錠ケース', '電気錠'].includes(l.part) && l.toMaker && l.toModel), g: (D) => {
      const r = toPane(D.door(1), true), e = $('.log-edit'), f = e?.querySelector('form'); if (r) return r;
      if (!e) return { el: $(`[data-log="${D.logs[0].id}"]`), say: '書きかけの履歴を押して開く' };
      const at2 = (k, say) => ({ el: f.elements[k].closest('.fld'), say });
      return !f.act.value.split('、').includes('交換') ? tap($('[data-act=交換]', e), '交換') : f.part.value !== '錠ケース' ? at2('part', '「交換した所」で 錠ケース を選ぶ') : !f.toMaker.value ? at2('toMaker', '「新しい品のメーカー」で MIWA を選ぶ') : at2('toModel', '「新しい品番」に AU と入れる');
    } },
    { t: '扉の情報も、新しい品に変える', d: '「<b>扉の情報の品番も、新しい品に変える</b>」を押します。扉の品番が、今付いている錠になります。', ok: (D) => D.logs.some((l) => l.toModel && D.items.some((i) => i.id === l.of && i.model === l.toModel)),
      g: (D) => toPane(D.door(1), true) || ($('.log-edit') ? { el: $('.log-edit [data-l=apply]'), say: '「扉の情報の品番も、新しい品に変える」を押す' } : { el: $(`[data-log="${D.logs[0].id}"]`), say: '履歴を押して開く' }) },
    { t: '現場全体の履歴を見る', once: true, d: '「<b>完了</b>」で閉じて、左上の「<b>戻る</b>」で現場の画面へ。「<b>履歴</b>」を押すと、全部の扉の記録が並びます。', ok: () => view() === 'p' && $('#logCsv'), g: () => { const e = $('.log-edit'); return e && !shut() ? tap([...e.querySelectorAll('[data-l=back]')].pop(), '完了') : toProject('log'); } },
    { t: '扉ごとに並べる', once: true, d: '「<b>扉・機器ごと（多い順）</b>」を押すと、何度も不具合が出ている扉が上に来ます。', ok: () => $('[data-o=item].active'), g: () => toProject('log') || tap($('[data-o=item]'), '扉・機器ごと（多い順）') },
  ], end: '履歴は、検索や「対応中」「交換」での絞り込み、Excel で開ける CSV の出力もできます。<br>「したこと」はいくつでも選べます。選ぶボタンの言葉は、横の「ボタンを編集」で足したり変えたりできます。<br>対応中の不具合がある扉は、図面の印に赤い「!」が付きます。' },

  { id: 'f', title: '使う商品を選んで、数をまとめる', seed: () => seed([[1, { ...LOCK, swing: '' }], [2, LOCK], [3, LOCK]]), steps: [
    { t: '扉に、商品を入れる', d: '<b>SD-1</b> を開き、「使う商品」の「<b>＋ 商品を足す</b>」。図を見て 1 つ選び、「<b>この扉に入れる</b>」。<br>品名や品番で探すこともできます（練習では、どれでも大丈夫です）。', ok: (D) => D.doors.some((i) => i.goods?.length), g: (D) => goodsPick(D.door(1)) },
    { t: '同じ商品を、ほかの扉にも入れる', d: '図面で <b>SD-2</b> を押して、さっきと<b>同じ商品</b>を入れます。<br>錠の数は、扉 1 枚に 1 つのままで大丈夫です。', ok: (D) => sameGood(D).length > 1, g: (D) => {
      const i = D.doors.find((x) => x.goods?.length), g = i?.goods[0]; if (!g) return goodsPick(D.door(1));
      const to = D.doors.find((x) => !x.goods?.some((y) => goodKey(y) === goodKey(g))), name = [g.m, g.n].filter(Boolean).join(' ');
      if (inSheet('.g-form')) return inSheet('.g-form')?.textContent.includes(name) || !g.id ? goodsPick(to) : { el: inSheet('.g-back'), say: `「戻る」を押して、「${name}」を選ぶ` };
      const p = g.id && inSheet(`[data-pick="${CSS.escape(g.id)}"]`);
      return p ? { el: p, say: `「${name}」を押す` } : inSheet('[data-rows]') ? { el: inSheet('.g-body'), say: `「${name}」をさがして押す` } : goodsPick(to);
    } },
    { t: '現場全体の合計を見る', once: true, d: '「使う商品」の「<b>現場全体の一覧</b>」を押すと、同じ品がまとまって、合計の数が出ます。まだ商品が入っていない扉もわかります。', ok: () => $('.g-table'), g: (D) => toPane(D.doors.find((i) => i.goods?.length)) || tap($('[data-goodslist]', pane()), '現場全体の一覧') },
  ], end: '注文や見積の数を、ここから拾えます。現場の画面の「⋯」→「使う商品の一覧」でも開けます。<br>一覧にない品は、商品を選ぶ画面で自分で書けます。<br>丁番やビスなど、1 枚に何個も使う品は、入れた商品を押すと数を変えられます。同じ錠が 2 つになるのは、2 ロックの扉のときです。' },

  { id: 'g', title: '扉を増やす・探す・絞り込む', seed: () => seed([[1, { status: 'done' }], [2, { status: 'wip' }], [3, { status: 'ng', note: 'ストライクの位置を直す' }], [4], [5], [6, { ...LOCK, status: 'done' }]]), steps: [
    { t: '同じ内容の扉を、複製する', d: '<b>SD-6</b>（通用口）を開き、枠の右上の「<b>⋯</b>」→「<b>同じ内容で複製</b>」。続けて、エントランスの扉の位置を押します。<br>符号は次の番号になり、写真と履歴は写りません。', ok: (D) => D.doors.length > 6 && D.doors.some((i) => i.code === 'SD-7' && Math.abs(i.x - 0.095) > 0.002),
      g: (D) => (sheetBtn('複製') ? tap(sheetBtn('複製'), '同じ内容で複製') : view() === 'd' && $('#hint') ? { at: { x: 0.7875, y: 0.87 }, say: '図面の、丸が光っている所を押す' } : D.door(7) ? toPane(D.door(7)) || tap($('[data-a=move]', pane()), '図面上の位置を変更') : toPane(D.door(6)) || { el: $('[data-a=menu]', pane()) || $('#actions .bar-btn:last-child'), say: '枠の右上の「⋯」を押す' }) },
    { t: '終わった扉を、図面で薄くする', once: true, d: '図面の下の、色のついたボタンは状態ごとの数です。「<b>完了</b>」を押すと、終わった扉が薄くなり、残りの扉が目立ちます。もう一度押すと戻ります。薄い扉も、押せば開けます。', ok: () => view() === 'd' && $('#chips [data-s=done]:not(.on)'), g: () => toPlan() || moving() || tap($('#chips [data-s=done]'), '完了', '（図面の下）') },
    { t: '扉を、言葉で探す', once: true, d: '左上の「<b>戻る</b>」で現場の画面へ。「<b>一覧</b>」を押して、検索に <b>会議</b> と入れます。<br>符号・室名・型番・メモ・商品など、何でも探せます。', ok: () => view() === 'p' && $('#q')?.value.trim() && $('#rows .row-item'), g: () => toProject('list') || { el: $('#q'), say: '検索の欄に 会議 と入れる' } },
    { t: '「要是正」だけを出す', once: true, d: '検索の文字を消してから、「<b>要是正</b>」を押します。直しが要る扉だけが残ります。', ok: () => view() === 'p' && $('#chips [data-s=ng].on') && $('#rows .row-item'), g: () => toProject('list') || ($('#q').value.trim() ? { el: $('#q'), say: '検索の文字を消す' } : tap($('#chips [data-s=ng]'), '要是正')) },
    { t: '直した扉を「完了」にする', d: '一覧の <b>SD-3</b> を押して開き、「<b>状態</b>」を「<b>完了</b>」にします。', ok: (D) => D.doors.every((i) => i.status !== 'ng'), g: (D) => { const i = D.doors.find((x) => x.status === 'ng'), r = view() === 'p' && !shut() && $(`.row-item[href="#/i/${i.id}"]`); return r ? { el: r, say: `「${i.code}」を押す` } : toPane(i) || pick('status', 'done', '「状態」の「完了」を押す'); } },
  ], end: '扉が多い現場でも、すぐ目当ての扉にたどり着けます。<br>「戻る」を押すと、絞り込んだ一覧の続きから見られます。' },

  { id: 'h', title: '報告書と日報を作る', seed: () => seed([[1, { ...LOCK, status: 'done', newWork: '交換', newLock: 'MIWA AU', newBs: '64' }], [2, { ...LOCK, status: 'wip' }], [3, { ...LOCK, status: 'todo' }]], async ({ its, now }) => {
    await addPhoto(its[0], 'before', '交換前', now - 7000); await addPhoto(its[0], 'after', '交換後', now - 5000);
    await db.put('items', logRow(its[1], 'seed-log', { at: T.ymd(now), trouble: '扉がこすれる', act: '調整', note: '丁番を締め直した', createdAt: now, updatedAt: now }));
  }), steps: [
    { t: '報告書 PDF を作る', once: true, d: '右上の「<b>⋯</b>」→「<b>報告書・日報を作成</b>」。「作るもの」は「<b>現場全体</b>」のまま、表紙・図面・一覧・写真など、入れるものを選んで「<b>PDFを作成</b>」。<br>履歴は、扉ごと・日付ごとのまとめ方と、載せる期間も選べます。<br>「プレビュー」で中身を見られます。', ok: () => pdfDone() && run.form === 'site', g: () => makePdf('site', '現場全体') },
    { t: '作業報告書（日報）を作る', once: true, d: 'もう一度「<b>⋯</b>」→「<b>報告書・日報を作成</b>」。「作るもの」で「<b>その日の作業（日報）</b>」を選びます。その日に入れた写真と履歴が、自動で集まります。時間や作業した人を足して「<b>PDFを作成</b>」。<br>「両方を 1 つに」を選ぶと、報告書と日報を 1 つの PDF にできます。', ok: () => pdfDone() && run.form === 'day', g: () => makePdf('day', 'その日の作業（日報）') },
    { t: '画面でレポートを見る', once: true, d: '「<b>⋯</b>」→「<b>写真付きレポートを画面で見る</b>」。PDF にしなくても、その場で見せられます。', ok: () => view() === 'r' && $('.report'), g: () => (pdfDone() ? closePdf() : menu('写真付きレポート')) },
  ], end: '提出するものは、全部ここから作れます。<br>同じ「⋯」から、一覧を CSV（Excel）で出したり、現場をバックアップしたりできます。' },
];
// 2 つ以上の扉に入っている商品（最初に見つけた扉の品と同じもの）
const goodKey = (g) => g.id || g.n;
const sameGood = (D) => { const g = D.doors.find((i) => i.goods?.length)?.goods[0]; return g ? D.doors.filter((i) => i.goods?.some((y) => goodKey(y) === goodKey(g))) : []; };
// 商品を選ぶところまでの道順
const goodsPick = (it) => (inSheet('.g-form .primary') ? tap(inSheet('.g-form .primary'), 'この扉に入れる') : inSheet('[data-pick]') ? { el: inSheet('.g-body'), say: '商品を 1 つ押す（どれでも大丈夫）' } : toPane(it) || tap($('[data-good=""]', pane()), '＋ 商品を足す'));

// ---------- できた印（これだけは本物の側に残す。現場のデータではない） ----------
const DONE = 'genba.practice.done', RUN = 'genba.practice.run';
const doneList = () => { try { const l = JSON.parse(localStorage.getItem(DONE) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
const no = (l) => LESSONS.indexOf(l) + 1;

// 練習を選ぶ画面
export function practiceSheet(x) {
  const ok = doneList();
  const s = x.openSheet(`<div class="sheet-title">練習</div><p class="pr-lead">見本の現場を使って、本物と同じ画面で順に試せます。<b>本物の現場には、何も入りません。</b></p>
    <div class="pr-list">${LESSONS.map((l) => `<button type="button" data-id="${l.id}"><i>${no(l)}</i><span><b>${l.title}</b><small>手順 ${l.steps.length}</small></span><em>${ok.includes(l.id) ? '✓ できた' : ''}</em></button>`).join('')}</div>
    <p class="pr-lead">クラウドへの保存は、練習ではできません（説明書を見てください）。</p><button type="button" class="sheet-btn cancel" data-x>閉じる</button>`);
  s.el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-id]'); if (b) return start(b.dataset.id);
    if (e.target === s.el || e.target.closest('[data-x]')) s.close();
  });
}
// 始める: 印を消してから開き直す（boot が、練習用の置き場所を空にして見本を入れる）
function start(id) {
  try { sessionStorage.removeItem(RUN); } catch { /* noop */ }
  if (id === PRACTICE) { history.replaceState(null, '', `./?practice=${id}`); location.reload(); } else location.href = `./?practice=${id}`;
}
const quit = () => { location.href = './'; };

// 本番でファイルを選ぶ所: 練習では、見本も選べるようにする
export async function samplePick(o, x, real) {
  const plan = /pdf/.test(o.accept || '');
  const a = await x.actionSheet(plan ? '練習用の平面図があります' : '練習用の写真があります', [{ label: plan ? '見本を使う（1階平面図）' : '見本を使う', value: 's' }, { label: '自分のファイルから選ぶ', value: 'f' }]);
  if (!a) return [];
  if (a === 'f') return real();
  const { blob } = await x.resizeToBlob(plan ? planCanvas() : photoCanvas(o.stage === 'after'), 4000, 'image/jpeg', 0.9);
  return [new File([blob], plan ? '1階平面図.jpg' : '見本.jpg', { type: 'image/jpeg' })];
}

// ---------- 進み具合 ----------
const run = { l: null, i: 0, past: {}, form: '', D: null, dirty: true, typed: 0, next: -1, html: '', key: '', fold: false };
const save = () => { try { sessionStorage.setItem(RUN, JSON.stringify({ id: run.l.id, past: run.past })); } catch { /* 開き直すと始めからになるだけ */ } };
// 画面を出す前に呼ぶ
export async function boot(x) {
  T = x; run.l = LESSONS.find((l) => l.id === PRACTICE);
  if (!run.l) return quit();
  let old = null; try { old = JSON.parse(sessionStorage.getItem(RUN) || 'null'); } catch { /* noop */ }
  if (old?.id === run.l.id) run.past = old.past || {};   // 途中で開き直した: 続きから
  else {
    for (const k of Object.keys(sessionStorage).filter((v) => v.startsWith('genba.'))) sessionStorage.removeItem(k);
    await db.clearPractice();
    const did = await run.l.seed?.();
    history.replaceState(null, '', `./?practice=${run.l.id}${did ? `#/${run.l.id === 'h' ? `p/${(await db.all('projects'))[0].id}` : `d/${did}`}` : ''}`);
    save();
  }
  const el = document.createElement('section'); el.id = 'practice'; el.setAttribute('aria-label', '練習');
  document.body.append(el); document.body.classList.add('pr');
  el.addEventListener('click', (e) => {
    const k = e.target.closest('[data-p]')?.dataset.p; if (!k) return;
    if (k === 'quit') quit(); if (k === 'redo') start(run.l.id); if (k === 'list') practiceSheet(T);
    if (k === 'next') start(LESSONS[no(run.l)].id); if (k === 'fold') { run.fold = !run.fold; draw(); }
  });
  new ResizeObserver(() => document.body.style.setProperty('--pr-h', `${el.offsetHeight}px`)).observe(el);
  db.onChange(() => { run.dirty = true; });
  document.addEventListener('input', (e) => { if (e.target.matches('textarea, input:not([type=radio], [type=checkbox])')) run.typed = Date.now(); }, true);
  await tick(); setInterval(tick, 300);
}
async function read() {
  run.dirty = false;
  const [ps, drawings, items, photos] = await Promise.all(['projects', 'drawings', 'items', 'photos'].map((s) => db.all(s)));
  items.sort((a, b) => a.createdAt - b.createdAt);
  const doors = items.filter((i) => !i.type);
  run.D = { p: ps[0], drawings, items, photos, doors, door: (n) => doors.find((i) => i.code === `SD-${n}`), devs: items.filter((i) => i.dev), memos: items.filter((i) => i.type === 'memo' && !i.dev && !i.log), texts: items.filter((i) => i.type === 'text'),
    logs: items.filter((i) => i.log && i.id !== 'seed-log') };   // 練習で書いた履歴だけ
}
let busy = false;
async function tick() {
  if (busy) return; busy = true;
  try {
    if (run.dirty) await read();
    if ($('.report-form')) run.form = kind();
    const st = run.l.steps;
    let i = st.findIndex((s, n) => { if (s.once && run.past[n]) return false; const ok = s.ok(run.D); if (ok && s.once) run.past[n] = 1; return !ok; }); if (i < 0) i = st.length;
    // 2 回続けて同じで、文字を打ち終わっているときだけ進める（1 文字目で次へ行かないように）
    if (i !== run.i && i === run.next && Date.now() - run.typed > 1200) {
      const up = i > run.i; run.i = i; save();
      if (up) { run.fold = false; const el = $('#practice'); el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit'); }
      if (i === st.length && !doneList().includes(run.l.id)) try { localStorage.setItem(DONE, JSON.stringify([...doneList(), run.l.id])); } catch { /* 印が残らないだけ */ }
    }
    run.next = i;
    draw();
  } catch (e) { console.error('練習', e); } finally { busy = false; }
}
function draw() {
  const { l, i } = run, st = l.steps, end = i >= st.length, s = st[i], nx = LESSONS[no(l)];
  let g = null;   // できた直後は、次の手順に替わるまで案内を出さない
  if (!end && run.next === i) try { g = s.g(run.D); } catch (e) { console.error('練習', e); }
  g = spot(g);
  const html = `<header><b>練習 ${no(l)}</b><span>${end ? '完成' : `${i + 1} / ${st.length}`}</span><button type="button" data-p="fold">${run.fold ? '広げる' : 'たたむ'}</button><button type="button" data-p="quit">やめる</button></header>`
    + (run.fold ? '' : `<div class="pr-bar"><i style="width:${(i / st.length) * 100}%"></i></div>`
      + (end ? `<h2>できました！</h2><p class="pr-d">${l.end}</p><div class="pr-end">${nx ? `<button type="button" class="btn primary" data-p="next">次の練習へ</button>` : ''}<button type="button" class="btn" data-p="list">練習を選ぶ</button></div>`
        : `<h2>${s.t}</h2><p class="pr-d">${s.d}</p>${g?.say ? `<p class="pr-now"><b>いま</b>${g.say}</p>` : ''}`)
      + `<footer><button type="button" data-p="redo">↶ 始めからやり直す</button><small>練習用の見本です。本物の現場には入りません。</small></footer>`);
  const el = document.getElementById('practice'); if (html !== run.html) { run.html = html; el.innerHTML = html; }
  glow(run.fold ? null : g?.el);
  // 光らせた所が画面の外なら、見える所まで動かす（同じ所では 1 回だけ）
  const key = `${i}|${g?.say || ''}`;
  if (g?.el && key !== run.key && !g.pin) g.el.scrollIntoView({ block: 'center' });
  run.key = key;
}
// 図面の上の丸。見えない所にあるときは「全体」を押してもらう
function spot(g) {
  const box = $('#content'), old = document.querySelector('.pr-spot'); let p = old;
  if (!g?.at && !g?.pin) { old?.remove(); return g; }
  if (g.pin) { old?.remove(); p = g.el; } else if (box) {
    if (!p || p.parentElement !== box) { old?.remove(); p = document.createElement('div'); p.className = 'pr-spot'; box.append(p); }
    p.style.left = `${g.at.x * 100}%`; p.style.top = `${g.at.y * 100}%`;
  }
  const r = p?.getBoundingClientRect(), v = $('#stage')?.getBoundingClientRect(); if (!r || !v) return g;
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  const out = x < v.left || x > v.right || y < v.top || y > v.bottom; if (!g.pin) p.style.visibility = out ? 'hidden' : '';
  return out ? { el: $('[data-z=fit]'), say: '画面の外にあります。「⤢」を押して全体を出す' } : g;
}
function glow(el) {
  document.querySelectorAll('.pr-glow').forEach((x) => { if (x !== el) x.classList.remove('pr-glow'); });
  el?.classList.add('pr-glow');
}
