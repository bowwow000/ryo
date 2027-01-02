// ============================================================
// 使い方・練習: 練習の一覧、困ったときの答え、できることの手順を、言葉で探せる 1 つの画面（2D の「使い方」と同じ作り）
//   ・画面やボタンの名前を変えたら、ここの文と at・el も合わせる
//   ・「使う」は、その場所まで移ってから押す。現場や図面が決まっていなければ、選んでもらう
// ============================================================
import * as db from './db.js';
import { PRACTICE } from './mode.js';
import { practiceListHtml, startPractice } from './practice.js';

const FAQ = [
  ['図面と GATE', [
    ['何から始めればよいか分からない', '上の「練習 1」で、見本の現場を使って順に試せます。本番では、現場一覧の「＋ 新規現場」→「＋ 図面を取り込む」→ 図面を開いて「＋追加」、の順です。', 'はじめて 最初 初めて'],
    ['図面を大きくしたい・動かしたい', '指 2 本で広げる・つまむ、またはマウスのホイールで大きさが変わります。図面の何もない所をつかむと動きます。どこを見ているか分からなくなったら、右下の「⤢」で全体に戻ります。', '拡大 縮小 ズーム スクロール 迷子'],
    ['GATE や番号が重なって見にくい', '番号の札をつかんで、空いている所へ動かします。扉の位置から線が引かれ、扉の位置は変わりません。見なくてよい状態は、図面の下の色のボタンを押すと薄くなります。', '札 どかす ずらす 引き出し線'],
    ['GATE の位置を間違えた', 'その GATE を押して、枠のいちばん下の「図面上の位置を変更」を押し、正しい所をタップします。札に線が付いているときは、線の先の丸をつかんで動かすこともできます。', '動かす 移動 直す ずれ'],
    ['矢印や線の先だけを動かしたい', '先の所をつかむと、先だけが動きます。文字や番号の札をつかむと、札だけが動きます。', '指している先 引き出し線 矢印'],
    ['GATE が薄くなった・つかんでも動かない', '図面の下の色のボタン（現場調査・施工中・完了・要是正・機器）で外した状態です。もう一度押すと、元の濃さに戻ります。薄いままでも、押せば開けます。', '消えた 見えない 表示されない 動かせない'],
    ['横に出た枠を閉じたい', '図面の何もない所を押すか、図面をつかんで動かすと閉じます。枠の「✕」でも閉じます。書きかけの内容は保存されます。', '右の欄 パネル 消す 邪魔'],
    ['図面の印に赤い「!」が付いた', 'その扉や機器に「対応中」の履歴があります。直し終わったら、履歴を開いて「今の様子」を「対応済み」にすると消えます。', 'びっくりマーク 不具合'],
    ['取り込んだ図面の日本語が消えている', '前の版で取り込んだ図面です。同じ PDF を、もう一度「＋ 図面を取り込む」で入れてください。', '文字が出ない 文字化け PDF'],
  ]],
  ['扉の情報・写真・履歴', [
    ['保存のボタンがない', '入れた内容は、自動で保存されます。そのまま閉じて大丈夫です。', '保存する 登録する 残す'],
    ['間違えて消した', 'GATE には「元に戻す」がありません。バックアップを取ってあれば、現場一覧の「⋯」→「バックアップから復元」で戻せます。ただし、同じ現場の中身は、バックアップを取ったときのものに上書きされます。', '取り消し 復活 削除 元に戻す 消す 消えた'],
    ['一覧にない錠や型番を入れたい', '選ぶ欄の「✎ 一覧にない（入力する）」を選ぶと、自分で書けます。使う商品では「✎ ほかの品を書く」を押します。', '品番 メーカー 手入力 その他'],
    ['「交換」と「追加」のどちらか迷う', '今の錠と入れ替えるなら「交換」、今の錠を残して別の錠を足すなら「追加」です。電気錠を足すときなどは「追加」を選びます。', '錠の工事 取り付ける錠 新しい錠'],
    ['取り付ける錠の BS が空のまま', '今の錠と同じ BS が、その錠にありません。下に出る数値から、図面や実物で確かめて選んでください。', 'バックセット 64 51'],
    ['開く向きの左右が分からない', '室外（廊下や外。シリンダーのある側）に立って見た向きです。上から見た図の中から、扉と同じ図を押してください。右勝手・左勝手はメーカーで見方が違うので、GATE では図で残します。', '勝手 右勝手 左勝手 吊元 内開き 外開き'],
    ['写真を違う欄に入れた', '写真を押して大きく開き、下の「現場調査・施工前・施工後・その他」で正しい欄を押します。', '施工前 施工後 付け替え 移す'],
    ['黒板を外したい・文字を直したい', '写真を開いて「黒板」を押します。「黒板を入れる」のチェックを外すと、元の写真に戻ります。黒板の文字は扉の情報から入るので、扉の方を直すと変わります。', '工事写真 緑 白'],
    ['履歴に選びたい言葉がない', '「不具合の内容」「したこと」の「ボタンを編集」で、言葉を足す・直す・並べ替えることができます。ほかの現場でも使えます。', '不具合内容 対応内容 ボタン 編集'],
    ['同じような扉をいくつも入れたい', '1 枚入れ終わったら、枠の「⋯」→「同じ内容で複製（位置を指定）」を押し、置く所をタップします。符号は次の番号になります。', 'コピー 複製 連続 まとめて'],
  ]],
  ['報告書', [
    ['日報に写真が出てこない', '写真は、GATE に入れた日で集まります（撮った日ではありません）。「作業日」で、写真を入れた日を選んでください。', '作業報告書 日付 ない'],
    ['対応が何日かに分かれた', '履歴は、行った日ごとに 1 件ずつ記録します。報告書を作るとき、履歴のまとめ方を「日付ごと」にするか、「期間を選ぶ」で載せる日を決められます。', '別の日 期間 履歴 まとめ方'],
    ['報告書の図面の順番が違う', '現場の画面で図面の「⋯」を押し、「前へ移動」「後ろへ移動」で並べ替えます。', 'フロア 並び順 階'],
    ['Excel で使いたい', '現場の「⋯」→「一覧をCSVで出力」を押します。履歴は「履歴」タブのいちばん下から出せます。', 'エクセル CSV 表 書き出し'],
  ]],
  ['保存・ほかの機器', [
    ['入れたものはどこにある', '使っている機器のブラウザの中です。クラウドに保存した現場は、そこにも置かれます。iPad・iPhone では、Safari とホーム画面のアプリで置き場所が別です。', '保存 場所 データ どこ'],
    ['ほかの機器で現場が見えない', '元の機器で、現場一覧の「☁ まだ … にありません」を押して保存します。見る側では、同じ保存先に同じアカウントでログインし、「☁」→「… の現場を開く」で入れます。', 'スマホ パソコン タブレット 共有 同期'],
    ['ほかの人と同じ現場を使いたい', 'OneDrive に保存した現場だけ共有できます。現場の「⋯」→「☁ OneDrive のフォルダを開く（共有設定）」から共有します。もらった人は「☁」→「共有リンクから現場を追加」です。', 'チーム 共有 複数人 一緒に'],
    ['「ログイン切れ」「再ログインが必要」と出る', '上の帯か「☁」を押して、もう一度ログインすると、続きから同期します。Google ドライブは、約 1 時間で切れるきまりです。', 'Google グーグル OneDrive Dropbox 未ログイン'],
    ['電波がない所で使いたい', '一度開いておけば、電波がなくても使えます。直した分は、電波が戻ってから送られます。', 'オフライン 圏外 地下'],
    ['機種を変える・端末を替える', '替える前に、現場一覧の「⋯」→「全データをバックアップ」でファイルにし、新しい機器で「バックアップから復元」を押します。', '機種変更 引っ越し 移す 新しいスマホ'],
    ['容量がいっぱいになってきた', 'クラウドに保存した現場は、現場の「⋯」→「☁ この端末の写真の容量を空ける」で、送り終えた写真を機器から消せます。クラウドには残ります。', '重い 空き 写真 減らす'],
    ['新しい機能が出てこない', 'アプリを閉じて、開き直してください。自動で新しい版になります。今の版は、現場一覧の右下の「Ver.」で分かります。', '更新 アップデート 古い バージョン'],
  ]],
];

// at: home / project / drawing / door = 使う場所。el = 押す（door では光らせる）部品。call = 呼ぶ道具。real = 練習では使えない。tap = 場所を移ったときは押さずに光らせる（ファイルを選ぶ窓は、直に押さないと開かない）。2 なら、いつも光らせるだけ
const PLACE = { home: '現場一覧', project: '現場の画面', drawing: '図面', door: '扉を押したところ' };
const TOOLS = [
  ['現場', [
    { id: 'new', n: '新規現場', at: 'home', el: '#newProject', s: ['右下の「＋ 新規現場」を押す', '現場名を入れて「作成」'], w: '作る 追加 始める 物件' },
    { id: 'edit', n: '現場の名前・住所を直す', at: 'project', call: 'projectMenu', s: ['現場の「⋯」→「現場情報を編集」'], w: '変更 名称 削除' },
    { id: 'list', n: '一覧で探す', at: 'project', el: '[data-tab=list]', s: ['「一覧」を押す', '符号・室名・品番などを入れる。色のボタンで、要是正だけなどに絞り込める'], w: '検索 絞り込み 扉 要是正 機器' },
    { id: 'logs', n: '現場全体の履歴', at: 'project', el: '[data-tab=log]', s: ['「履歴」を押す', '新しい順か、扉・機器ごとに並べる。「対応中」だけにもできる'], w: '不具合 交換 記録 検索' },
  ]],
  ['図面', [
    { id: 'import', n: '図面を取り込む', at: 'project', tab: 'drawings', el: '#importBtn', tap: 1, s: ['「＋ 図面を取り込む」を押す', 'PDF・画像・カメラの写真を選ぶ。PDF は 1 ページずつ図面になる'], w: 'PDF 写真 追加 読み込み 平面図' },
    { id: 'door', n: '扉（GATE）を置く', at: 'drawing', add: 'door', s: ['「＋追加」→「扉（GATE）」を押す', '図面の、扉のある所をタップする。符号は次の番号が入る'], w: '追加 登録 建具 ピン ドア' },
    { id: 'dev', n: '機器を置く', at: 'drawing', add: 'dev', s: ['「＋追加」→「機器」を押す', '種類を選んで、図面の位置をタップする', '型番と、どの扉の機器かを入れる'], w: '制御盤 カードリーダー テンキー 電源 電気錠 追加' },
    { id: 'memo', n: 'メモを置く', at: 'drawing', add: 'memo', s: ['「＋追加」→「メモ」を押す', '図面の位置をタップして、コメントを書く。写真も付けられる'], w: 'コメント 搬入 写真 追加' },
    { id: 'text', n: '文字・矢印を書く', at: 'drawing', add: 'text', s: ['「＋追加」→「文字・矢印」を押す', '指したい所をタップして、文字を入れる'], w: '書き込み 注記 赤字 追加' },
    { id: 'dmenu', n: '図面の名前・並び順を変える', at: 'project', tab: 'drawings', el: '.dmenu', tap: 2, s: ['図面の「⋯」を押す', '「名前を変更」か「前へ移動」「後ろへ移動」を選ぶ'], w: 'フロア 順番 階 削除' },
  ]],
  ['扉', [
    { id: 'info', n: '扉と今の錠の情報を入れる', at: 'door', el: '[name=code]', s: ['図面の GATE を押す', '符号・室名・寸法・メーカー・品番・BS を入れる。自動で保存される'], w: '錠前 寸法 品番 符号 バックセット 防火' },
    { id: 'swing', n: '開く向きを図で選ぶ', at: 'door', el: '[name=openType]', s: ['「開き方」を選ぶ', '並んだ図から、扉と同じものを押す'], w: '勝手 左右 右勝手 左勝手 吊元 片開き 引戸' },
    { id: 'work', n: '取り付ける錠を選ぶ', at: 'door', el: '[name=newWork]', s: ['「錠の工事」で「交換」か「追加」を押す', '錠と BS を選ぶ。工事で向きが変わる扉は「施工後の開く向き」も選ぶ'], w: '交換 追加 新しい錠 電気錠 BS' },
    { id: 'status', n: '状態を変える', at: 'door', el: '[name=status]', s: ['「状態」で、現場調査・施工中・完了・要是正を選ぶ。図面の色も変わる'], w: '完了 施工中 要是正 色 進み具合' },
    { id: 'goods', n: '使う商品を入れる', at: 'door', el: '[data-good=""]', s: ['「＋ 商品を足す」を押す', '図を見て品を選び、色と数を入れて「この扉に入れる」'], w: '部材 エスカ シリンダー 手配 発注 数 材料' },
    { id: 'photo', n: '写真を付ける', at: 'door', el: '[data-cam]', s: ['施工前・施工後などの欄で「📷 撮影」か「🖼 選択」を押す', '写真を押すと、大きく見る・説明を書く・共有する'], w: 'カメラ 撮影 施工前 施工後 送る LINE メール' },
    { id: 'board', n: '写真に黒板を入れる', at: 'door', el: '[data-ph]', s: ['付けた写真を押して開く', '「黒板」を押す。位置・色・大きさを選べる'], w: '工事写真 黒板 緑' },
    { id: 'log', n: '不具合・交換を記録する', at: 'door', el: '[data-addlog]', s: ['「＋ 記録」を押す', '日付・不具合の内容・したこと・今の様子を入れる'], w: '履歴 修理 対応 調整 点検 クレーム' },
    { id: 'dup', n: '同じ扉を増やす', at: 'door', el: '[data-a=menu]', el2: '#actions .bar-btn:last-child', s: ['枠の「⋯」→「同じ内容で複製（位置を指定）」を押す', '置く所をタップする'], w: 'コピー 複製' },
    { id: 'move', n: '位置を変える・扉を消す', at: 'door', el: '[data-a=move]', s: ['枠のいちばん下の「図面上の位置を変更」か「この項目を削除」を押す'], w: '移動 動かす 削除 消す 間違えた' },
  ]],
  ['まとめて出す', [
    { id: 'pdf', n: '報告書・日報を作成', at: 'project', el: '[data-quick=pdf]', s: ['「報告書・日報を作成」を押す', '「作るもの」を、現場全体・その日の作業（日報）・両方を 1 つに、から選ぶ', '「PDFを作成」→「保存・共有」'], w: 'PDF 印刷 提出 作業報告書 日報 メール' },
    { id: 'report', n: '写真付きレポートを見る', at: 'project', el: '[data-quick=report]', s: ['押すと、写真つきの一覧がその場で開く。右上から印刷もできる'], w: '見せる 印刷 お客さん' },
    { id: 'goodslist', n: '使う商品の一覧', at: 'project', el: '[data-quick=goods]', s: ['全部の扉の商品が、品ごと・開く向きごとに合計で出る'], w: '合計 手配 発注 数 部材 集計' },
    { id: 'csv', n: '一覧を CSV（Excel）で出力', at: 'project', call: 'exportCsv', s: ['現場の「⋯」→「一覧をCSVで出力」'], w: 'エクセル 表 書き出し' },
  ]],
  ['保存・共有', [
    { id: 'cloud', n: '☁ クラウドに保存する', at: 'home', call: 'cloudMenu', real: 1, s: ['「☁」から、OneDrive・Google ドライブ・Dropbox のどれかにログインする', '現場一覧の「☁ まだ … にありません」を押す'], w: '同期 共有 ほかの機器 チーム ログイン オンライン' },
    { id: 'backup', n: '全データをバックアップ', at: 'home', call: 'exportBackup', real: 1, s: ['現場一覧の「⋯」→「全データをバックアップ」。1 つのファイルになる'], w: '控え 機種変更 保存 ファイル' },
    { id: 'restore', n: 'バックアップから復元', at: 'home', call: 'importBackup', real: 1, s: ['現場一覧の「⋯」→「バックアップから復元」で、ファイルを選ぶ。同じ現場は上書きになる'], w: '戻す 機種変更 読み込み' },
    { id: 'usage', n: '使用容量を確認', at: 'home', call: 'showUsage', s: ['現場一覧の「⋯」→「使用容量を確認」'], w: '空き 写真 重い' },
  ]],
];

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// 全角・半角、大文字・小文字、カタカナ・ひらがなの違いを気にせずに探す
const norm = (s) => s.normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96));

// x = app.js の道具 { openSheet, actionSheet, toast, go, ... TOOLS の call }
export function helpSheet(x) {
  const wide = matchMedia('(min-width: 700px)').matches;
  const s = x.openSheet(`<div class="hp-head"><h2>使い方・練習</h2><button type="button" data-x aria-label="閉じる">✕</button></div>
    <div class="hp-body">
      <details class="hp-les" ${wide ? 'open' : ''}><summary>練習（見本の現場で、順に試す）</summary>${practiceListHtml()}
        <p>本物の現場には、何も入りません。クラウドへの保存とバックアップは、練習ではできません。</p></details>
      <input type="search" class="hp-q" placeholder="やりたいことで探す（例: 位置、黒板、日報）" aria-label="使い方を探す" autocomplete="off">
      <div class="hp-l"></div>
    </div>
    <div class="hp-foot"><a href="manual.pdf" target="_blank" rel="noopener">図解の説明書（PDF）</a><button type="button" class="btn" data-x>閉じる</button></div>`);
  s.el.querySelector('.sheet').classList.add('hp');
  const q = s.el.querySelector('.hp-q'), L = s.el.querySelector('.hp-l');
  const draw = () => {
    const w = norm(q.value).split(/\s+/).filter(Boolean), hit = (...t) => { const h = norm(t.join(' ')); return w.every((k) => h.includes(k)); };
    const faq = FAQ.map(([g, l]) => [g, l.filter((f) => hit(...f))]).filter((g) => g[1].length);
    const tools = TOOLS.map(([g, l]) => [g, l.filter((t) => !(PRACTICE && t.real) && hit(g, t.n, t.w, ...t.s))]).filter((g) => g[1].length);
    L.innerHTML = faq.map(([g, l]) => `<h3>困ったとき：${g}</h3>${l.map(([a, b]) => `<details ${w.length ? 'open' : ''}><summary>${esc(a)}</summary><p>${esc(b)}</p></details>`).join('')}`).join('')
      + tools.map(([g, l]) => `<h3>できること：${g}</h3>${l.map((t) => `<div class="hp-i"><div><b>${esc(t.n)}</b> <small>${PLACE[t.at]}</small>${t.s.length > 1 ? `<ol>${t.s.map((v) => `<li>${esc(v)}</li>`).join('')}</ol>` : `<p>${esc(t.s[0])}</p>`}</div><button type="button" class="btn sm" data-use="${t.id}" aria-label="${esc(t.n)}を使う">使う</button></div>`).join('')}`).join('')
      || '<p class="hp-none">見つかりません。別の言葉で探すか、下の「図解の説明書（PDF）」を見てください。</p>';
    L.scrollTop = 0;
  };
  q.addEventListener('input', draw);
  const esckey = (e) => { if (e.key === 'Escape' && !e.isComposing) close(); };
  const close = () => { document.removeEventListener('keydown', esckey); s.close(); };
  document.addEventListener('keydown', esckey);
  s.el.addEventListener('click', (e) => {
    const les = e.target.closest('[data-les]'), use = e.target.closest('[data-use]');
    if (les) return startPractice(les.dataset.les);
    if (use) { close(); return runTool(TOOLS.flatMap((g) => g[1]).find((t) => t.id === use.dataset.use), x).catch((err) => x.toast(err.message, 4000)); }
    if (e.target === s.el || e.target.closest('[data-x]')) close();
  });
  draw();
  if (!matchMedia('(pointer: coarse)').matches) q.focus({ preventScroll: true });
}

// ---------- 「使う」 ----------
const vis = (sel) => [...document.querySelectorAll(sel)].find((e) => !e.closest('#sheet-root') && e.getClientRects().length);
const wait = async (sel) => { for (let i = 0; i < 60; i++) { const e = vis(sel); if (e) return e; await new Promise((r) => setTimeout(r, 50)); } return null; };
function flash(el) {
  const t = el.matches('input, select, textarea') ? el.closest('.fld') || el : el;
  t.scrollIntoView({ block: 'center' }); t.classList.add('hp-flash'); setTimeout(() => t.classList.remove('hp-flash'), 2600);
}
// いま開いている現場・図面（なければ null）
async function here() {
  const [v, id] = location.hash.replace(/^#\//, '').split('?')[0].split('/');
  const p = { project: null, drawing: null };
  if (v === 'p' || v === 'r') p.project = id;
  if (v === 'd') p.drawing = id;
  if (v === 'i') p.drawing = (await db.get('items', id))?.drawingId || null;
  if (p.drawing) p.project = (await db.get('drawings', p.drawing))?.projectId || null;
  return p;
}
async function runTool(t, x) {
  if (t.at === 'home') {
    if (t.call) return x[t.call]();
    if (!vis(t.el)) x.go('#/');
    return (await wait(t.el))?.click();
  }
  // 扉の枠がもう開いていれば、その場所を見せる
  if (t.at === 'door') { const pane = vis('#dpanel, #ipage'), e = pane?.querySelector('[name=code]') && (vis(t.el) || (t.el2 && vis(t.el2))); if (e) return flash(e); }
  const at = await here();
  let pid = at.project;
  if (!pid) {
    const ps = (await db.all('projects')).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    if (!ps.length) return x.toast('先に、「＋ 新規現場」で現場を作ってください', 4000);
    pid = ps.length === 1 ? ps[0].id : await x.actionSheet('どの現場で使いますか', ps.map((p) => ({ label: p.name, value: p.id })));
    if (!pid) return;
  }
  if (t.at === 'project') {
    if (t.call) return x[t.call](await db.get('projects', pid));
    const now = vis(t.el); if (now && t.tap !== 2) return now.click();
    if (document.body.dataset.view !== 'p') x.go(`#/p/${pid}`);
    if (t.tab) { const tab = await wait(`[data-tab=${t.tab}]`); if (tab && !tab.classList.contains('active')) tab.click(); }
    if (t.id === 'dmenu' && !(await db.by('drawings', 'projectId', pid)).length) return x.toast('先に、図面を取り込んでください', 4000);
    const e = await wait(t.el); if (!e) return;
    if (!t.tap) return e.click();
    flash(e); return x.toast(`光っている「${e.textContent.trim()}」を押してください`, 4000);
  }
  // 図面・扉
  let did = at.drawing;
  if (!did) {
    const ds = (await db.by('drawings', 'projectId', pid)).sort((a, b) => (a.order ?? a.createdAt) - (b.order ?? b.createdAt));
    if (!ds.length) { x.go(`#/p/${pid}`); const e = await wait('#importBtn'); if (e) flash(e); return x.toast('先に、図面を取り込んでください', 4000); }
    did = ds.length === 1 ? ds[0].id : await x.actionSheet('どの図面で使いますか', ds.map((d) => ({ label: d.name, value: d.id })));
    if (!did) return;
  }
  if (document.body.dataset.view !== 'd') x.go(`#/d/${did}`);
  const add = await wait('#addBtn'); if (!add) return x.toast('図面上の位置を決めてから、もう一度押してください', 4000);
  if (t.at === 'drawing') { if (!add.classList.contains('active')) add.click(); return (await wait(`#addbar [data-k=${t.add}]`))?.click(); }
  const any = (await db.by('items', 'drawingId', did)).some((i) => !i.type);
  x.toast(any ? `図面の GATE を押してください。${t.s[t.s.length > 1 && /GATE を押す/.test(t.s[0]) ? 1 : 0]}` : '先に、「＋追加」で扉（GATE）を置いてください', 6000);
}
