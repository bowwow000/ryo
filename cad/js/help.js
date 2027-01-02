'use strict';
// ============================================================
// 使い方（ヘルプ）: 道具の説明・困ったときを、言葉で探せる画面。練習（lesson.js）もここから始める
// ============================================================
// 道具ごとの手順。ないものは、アイコンの注釈（tip）だけを出す
const HELP_STEPS = {
  new: ['用紙の大きさ・縮尺・件名を選んで、図枠つきの新しい図面を作る'], open: ['ファイルを画面に放り込んでも開ける'],
  tpl: ['「部材・製品・カスタム」から選ぶ', '「今の図面に追加」か「新しい図面で開く」を押す', '自分の図形は、選んで右クリック →「テンプレートに登録…」で足せる'],
  line: ['始まりの点をクリック', '次の点をクリック（続けて引ける）', 'Esc で終わって「選択」に戻る（右クリックなら、続けて別の線を引ける）。長さは数字キー、角度は Tab のあとに入れる。Shift を押すと 15° 刻み'],
  rect: ['1 つ目の角をクリック', '反対の角をクリック。数字キーで幅、Tab で高さを入れてもよい'], rectc: ['まん中をクリック', '角をクリック'],
  circle: ['中心をクリック', '円の上になる所をクリック。数字キーなら直径'], arc: ['始まりの点 → 終わりの点 → ふくらむ所、の順にクリック'], point: ['置く所をクリック。線の上やまん中にも置ける'],
  text: ['置く所をクリック', '文字を入れて Enter。あとからダブルクリックで直せる'], image: ['「画像を選ぶ」か、図面へドラッグ、Ctrl+V で入れる', '長さの分かる 2 点を押し、実際の長さを mm で入れる', '「閉じる」を押して、上から線や円でなぞる。いらなくなったら「画像を表示」を外す'], hatch: ['線で閉じた所の内側をクリック', '模様・角度・間隔を選ぶ'],
  trim: ['消したい所にカーソルを合わせる（色が変わる）', 'クリックすると、交わった所までが消える'], offset: ['線をクリック', '間隔を数字で入れて Enter（マウスを動かした側にできる）'],
  fillet: ['角を作る 2 本の線をクリック', '半径を入れて Enter'], mirror: ['写したい図形をクリック（いくつでも）→ Enter', '折り返しの線をクリック。元の形を直すと、写した方も一緒に変わる'],
  cons: ['線を選んでから押すと、点線の「作図線」になる。中心線などの下書き用で、印刷や DXF には出ない'],
  to3d: ['立体にしたい図形を選ぶ（選ばなければ図面の全部）', '押すと 3D 版に切り替わり、寸法ごと入る', '厚みにしたい所をクリックし、数字を入れて「OK」。2D へは、左上の「2D」で戻る'],
  dim: ['線・円・2 つの点などをクリック', '数字を置く所をクリック', '値を入れて Enter。形がその寸法に変わる', '線 → 円のように続けて押すと、円の中心までの寸法になる。ふちまでにしたいときは、Shift を押しながら円を押すか、付けた寸法を右クリックして選ぶ', '付けた寸法はダブルクリックで直せる'],
  move: ['図形を選んでから押す', '基準にする点をクリック', '移す先をクリック'], measure: ['2 つの点をクリック'], undo: ['押すたびに 1 つ前に戻る'], redo: ['戻しすぎたときに、1 つ進める'], del: ['図形を選んでから押す'], fit: ['図面の全部が画面に入る大きさにする'],
  kokan: ['今の扉の厚みと、付いている錠を選ぶ', '新しい錠を選ぶ。足す加工と、前の穴を隠すエスカが出る', '3D で形を確かめて、「出力」で切り欠き図とエスカ図面を印刷・PDF にする'],
  group: ['図形を 2 つ以上選んでから押す'], ktwire: ['つなぐ記号を順にクリック', '端をつかむと、つなぎ直せる。線の上の数の印をつかむと、印を動かせる'],
};
// [質問, 答え, 1 = 3D のスケッチでは出さない]
const HELP_FAQ = [
  ['図形をまとめて選びたい', '「選択」にして、何もない所から右下へドラッグして囲みます（全部入った図形が選ばれる）。左上へ向かって囲むと、少しでも触れた図形が選ばれます。1 つずつ足すときは Shift を押しながらクリック。'],
  ['画面を動かしたい・大きくしたい', 'ホイールで拡大・縮小、右ボタンを押したままで移動。スマホは指 2 本。タッチパッドは、二本指でなぞると移動、つまむ・広げるで拡大・縮小（スペースキーを押しながら動かしても移動）。うまく見分けられないときは、「作図の補助」の「ホイール・二本指」で決められます。どこにいるか分からなくなったら「全体表示」（F6）。'],
  ['スマホで右クリックのメニューを出したい', '指で 0.5 秒ほど長押しします。図形や寸法の上ならその図形のメニュー、何もない所ならよく使う道具のメニューが出ます。線や寸法を描いている途中は出ません。'],
  ['線が動かない', '寸法や拘束で、位置と大きさが全部決まっています。動かしたいときは、寸法をダブルクリックして値を変えるか、いらない寸法・拘束記号を右クリック →「削除」（選んで Delete でも同じ）で消します。'],
  ['どの線がまだ動くのか知りたい', '右の「レイヤーの色で表示」のチェックを外すと、まだ動かせる線が青、全部決まった線が黒になります。青いままでも、印刷や保存はできます。'],
  ['寸法が（ ）になって値を変えられない', 'ほかの寸法で、もう大きさが決まっている所です。値を変えたいときは、決めている方の寸法を直します。'],
  ['「拘束が過剰」「矛盾」と出る', '同じ所を 2 回決めようとしています。すでにある寸法か拘束記号を 1 つ消してから、付け直してください。'],
  ['図形が選べない・消せない', 'レイヤーに鍵がかかっているか、隠れています。右の「レイヤー」の鍵と目の印を見てください。'],
  ['小さな記号がたくさん出て見にくい', '右の「表示」の「拘束記号」のチェックを外すと消えます。線どうしの決まりは、そのまま残ります。'],
  ['間違えた', '「元に戻す」（Ctrl+Z）で、1 つずつ戻ります。描いている途中なら Esc。'],
  ['保存したものはどこにある', '作業中の図面は、このブラウザに自動で残ります。残しておきたい図面は「保存」（Ctrl+S）でファイルにしてください。ブラウザのデータを消すと、自動で残した分は消えます。', 1],
  ['実物大で印刷したい', '「印刷」で縮尺を 1:1 にし、プリンターの画面の「用紙に合わせる」は切って、100% で印刷します。', 1],
];
const helpNorm = (s) => s.toLowerCase().normalize('NFKC');
function helpDialog(q = '') {
  closeNewDialog();
  const dlg = document.createElement('div'); dlg.id = 'new-dlg'; const its = RIBBON.flatMap((g) => g.items.map((it) => ({ ...it, group: g.group, src: it }))).filter((it) => !EMBED || document.querySelector(`#ribbon [data-id="${it.id}"]`));   // 3D のスケッチでは、上に出ている道具だけ
  dlg.innerHTML = `<form class="help"><h3>${EMBED ? 'スケッチの道具の使い方' : '使い方・練習'}</h3>
    ${EMBED ? '' : `<div class="hp-les">${LESSON_GROUPS.map(([g, ids]) => `<section><h4>練習：${g}</h4>${ids.map((id) => { const i = LESSONS.findIndex((l) => l.id === id), l = LESSONS[i]; return `<button type="button" data-les="${i}"><b>${l.level}<em>${lessonDone(id) ? '✓ できた' : `約 ${l.min} 分`}</em></b><span>${escHtml(l.title)}</span></button>`; }).join('')}</section>`).join('')}</div>`}
    <input name="q" value="${escHtml(q)}" placeholder="やりたいこと・道具の名前で探す（例: 角を丸く、消す、寸法）" aria-label="使い方を探す" autocomplete="off"><div class="hp-l"></div>
    <div class="btns">${EMBED ? '<a href="#" data-3d>3D の使い方・練習</a>' : '<a href="manual.pdf" target="_blank" rel="noopener">図解の説明書（PDF）</a>'}<button type="button" class="cancel">閉じる</button></div></form>`;
  document.body.appendChild(dlg); const f = dlg.querySelector('form'), L = dlg.querySelector('.hp-l');
  const draw = () => {
    const w = helpNorm(f.q.value).split(/\s+/).filter(Boolean), hit = (s) => w.every((x) => helpNorm(s).includes(x));
    const faq = HELP_FAQ.filter((x) => !(EMBED && x[2]) && hit(x[0] + ' ' + x[1]));
    const tools = RIBBON.map((g) => [g.group, its.filter((it) => it.group === g.group && hit([g.group, it.label, it.tip, HELP_WORD[it.id], it.arg && CON_INFO[it.arg]?.hint, ...(HELP_STEPS[it.id] || [])].join(' ')))]).filter((x) => x[1].length);
    L.innerHTML = (faq.length ? `<h4>困ったとき</h4>${faq.map(([a, b]) => `<details ${w.length ? 'open' : ''}><summary>${escHtml(a)}</summary><p>${escHtml(b)}</p></details>`).join('')}` : '')
      + tools.map(([g, l]) => `<h4>${escHtml(g)}</h4>${l.map((it) => { const st = HELP_STEPS[it.id], tip = it.tip || (it.tool === 'con' ? CON_INFO[it.arg].hint : ''); return `<div class="hp-i">${icon(it.icon)}<div><b>${escHtml(it.label)}</b>${it.key ? ` <kbd>${escHtml(it.key)}</kbd>` : ''}${tip ? `<p>${escHtml(tip)}</p>` : ''}${st ? (st.length > 1 ? `<ol>${st.map((s) => `<li>${escHtml(s)}</li>`).join('')}</ol>` : `<p>${escHtml(st[0])}</p>`) : ''}</div><button type="button" data-use="${it.id}" aria-label="${escHtml(it.label)}を使う">使う</button></div>`; }).join('')}`).join('')
      || '<p class="note">見つかりません。別の言葉で探すか、図解の説明書を見てください。</p>';
    L.scrollTop = 0;
  };
  f.q.addEventListener('input', draw); f.addEventListener('submit', (ev) => ev.preventDefault());
  dlg.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') closeNewDialog(); });
  dlg.addEventListener('pointerdown', (ev) => { if (ev.target === dlg) closeNewDialog(); });
  dlg.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-3d]')) { ev.preventDefault(); closeNewDialog(); window.SKETCH.onhelp?.(); return; }
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.les) { closeNewDialog(); startLesson(+b.dataset.les); } else if (b.dataset.use) { closeNewDialog(); runRibbon(its.find((it) => it.id === b.dataset.use).src); } else if (b.classList.contains('cancel')) closeNewDialog();
  });
  draw(); if (!matchMedia('(pointer: coarse)').matches) f.q.focus();
}
// 探すときの言い換え
const HELP_WORD = { to3d: '立体 厚み 3D 切り替え 押し出し 3Dプリント', image: '写真 スキャン 紙の図面 下絵 トレース なぞる 取り込み jpg png', trim: '消す 切る はみ出し', fillet: '角を丸く 角丸 R', offset: '平行 ずらす 間隔', mirror: '反転 左右 対称 コピー', cons: '中心線 補助線 点線', dim: '寸法 長さ 大きさ 直径 角度 サイズ', circle: '丸 穴', rect: '四角', text: '文字 メモ 注記', hatch: '斜線 塗りつぶし', dxf: 'JWCAD 書き出し', print: 'PDF 紙', overlay: 'JWCAD 読み込み', open: 'JWCAD 読み込み', del: '消す', undo: '間違えた 取り消し', group: 'まとめる', tpl: '錠 エスカ 登録', save: '残す ファイル', fit: '迷子 見えない', move: '動かす' };
