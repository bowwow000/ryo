'use strict';
// ============================================================
// 練習: 指示どおりに描いて覚える。新しいタブで始め、図面の形を見て、できたら自動で次へ進む
//   手順 { t 見出し, d 説明（HTML。文字列か関数）, b 光らせるアイコンの id, ok(m) できたか }。最初の「できていない手順」が今の手順（元に戻すと、手順も戻る）
// ============================================================
const lsEq = (a, b) => Math.abs(a - b) < 0.02;
// 板（四角）と穴を、左上から測った値にする
function lessonModel() {
  const es = Object.values(doc.ents).filter((e) => !e.cons), ln = es.filter((e) => e.type === 'line').map((e) => [PT(e.a), PT(e.b)]), v = ln.filter(([a, b]) => lsEq(a.x, b.x) && !lsEq(a.y, b.y)), h = ln.filter(([a, b]) => lsEq(a.y, b.y) && !lsEq(a.x, b.x)), m = { W: 0, H: 0, r: [], c: [], ax: [] };
  if (v.length < 2 || h.length < 2) return m;
  const xs = v.map((l) => l[0].x), ys = h.map((l) => l[0].y), x0 = Math.min(...xs), y1 = Math.max(...ys); m.W = Math.max(...xs) - x0; m.H = y1 - Math.min(...ys);
  m.r = es.filter((e) => e.type === 'arc').map(radius); m.c = es.filter((e) => e.type === 'circle').map((e) => ({ x: PT(e.c).x - x0, y: y1 - PT(e.c).y, d: radius(e) * 2 }));
  m.ax = Object.values(doc.ents).filter((e) => e.type === 'line' && e.cons).map((e) => { const a = PT(e.a), b = PT(e.b); return lsEq(a.x, b.x) ? { v: a.x - x0 } : lsEq(a.y, b.y) ? { h: y1 - a.y } : {}; });
  return m;
}
const lsHole = (m, d, x, y) => m.c.some((c) => lsEq(c.d, d) && (x === undefined || lsEq(c.x, x)) && (y === undefined || lsEq(c.y, y)));
const lsN = (m, d) => m.c.filter((c) => lsEq(c.d, d)).length;
const LS_DIM = '「<b>寸法</b>」を押して、';
const LESSONS = [
  { id: 'a', level: '初級', title: '四角いエスカを 1 枚描く', min: 5, goal: { W: 90, H: 250, r: 5, c: [[45, 100, 35], [45, 10, 4], [45, 240, 4]] }, steps: [
    { t: '四角を描く', b: 'rect', d: '「<b>長方形</b>」を押して、図面の上で 1 回クリック。右下へ動かして、もう 1 回クリック。<br>大きさは、だいたいで大丈夫です。あとで寸法で決めます。', ok: (m) => m.W > 3 && m.H > 3 },
    { t: '幅を 90 にする', b: 'dim', d: LS_DIM + '四角の<b>上の線</b>をクリック。少し上でもう 1 回クリックすると、数字を入れられます。<br><b>90</b> と入れて <kbd>Enter</kbd>。', ok: (m) => lsEq(m.W, 90) },
    { t: '高さを 250 にする', b: 'dim', d: '同じように<b>左の線</b>をクリックし、少し左でクリック。<b>250</b> と入れて <kbd>Enter</kbd>。<br>はみ出したら「<b>全体表示</b>」（F6）を押します。', ok: (m) => lsEq(m.H, 250) },
    { t: '四隅を R5 で丸くする', b: 'fillet', d: (m) => `「<b>フィレット</b>」を押して、角を作る 2 本の線を続けてクリック。<b>5</b> と入れて <kbd>Enter</kbd>。<br>四隅ともやります（あと <b>${Math.max(0, 4 - m.r.filter((r) => lsEq(r, 5)).length)}</b> か所）。`, ok: (m) => m.r.filter((r) => lsEq(r, 5)).length >= 4 },
    { t: 'シリンダーの穴 φ35 を描く', b: 'circle', d: '「<b>円</b>」を押して、板の中の上寄りをクリック。そのまま <b>35</b> と入れて <kbd>Enter</kbd>。<br>CAD では、直径を φ（ファイ）と書きます。', ok: (m) => lsHole(m, 35) },
    { t: '穴を、左から 45 の所に置く', b: 'dim', d: LS_DIM + '<b>左の線</b> → <b>円</b> の順にクリック。上の方でクリックして、<b>45</b>、<kbd>Enter</kbd>。<br>円がちょうどまん中に来ます。', ok: (m) => lsHole(m, 35, 45) },
    { t: '穴を、上から 100 の所に置く', b: 'dim', d: '今度は、<b>上の線</b> → <b>円</b>。横でクリックして、<b>100</b>、<kbd>Enter</kbd>。', ok: (m) => lsHole(m, 35, 45, 100) },
    { t: '上のビス穴 φ4 を描く', b: 'circle', d: '「<b>円</b>」で、板の上の端の近くをクリック。<b>4</b>、<kbd>Enter</kbd>。<br>小さいときは、ホイールで大きくします。', ok: (m) => lsN(m, 4) > 0 },
    { t: 'ビス穴を、左から 45・上から 10 に', b: 'dim', d: 'さっきと同じやり方です。<b>左の線</b> → <b>小さい円</b> で <b>45</b>、<b>上の線</b> → <b>小さい円</b> で <b>10</b>。', ok: (m) => lsHole(m, 4, 45, 10) },
    { t: '下にもビス穴を 1 つ', b: 'circle', d: '下の端の近くにも φ<b>4</b> の円を描き、<b>左の線</b>から <b>45</b>、<b>下の線</b>から <b>10</b> に。', ok: (m) => lsHole(m, 4, 45, 240) },
  ], end: 'エスカが 1 枚描けました。大きさも、穴の位置も、全部寸法で決まっています。<br>寸法をダブルクリックして値を変えると、形が付いてきます。「<b>保存</b>」でファイルに残せます。' },
  { id: 'b', level: '中級', title: '四隅のビス穴を、鏡写しで作る', min: 5, goal: { W: 100, H: 250, r: 5, c: [[45, 100, 35], [10, 10, 4], [90, 10, 4], [10, 240, 4], [90, 240, 4]] }, setup: () => { buildTemplate({ id: 'lesson', name: '練習', outline: { type: 'rect', W: 90, H: 250 }, features: [{ type: 'circle', d: 35, x: 45, y: 150 }], screws: false });
    // 幅 90・高さ 250 を直に変えられるように、右の 45 と下の 150 の代わりに、全体の寸法で決める
    const d = Object.values(doc.cons).filter(isDim), mx = (c) => PT(c.p).x + PT(c.q).x, r = d.filter((c) => c.type === 'hdist' && c.v === 45).sort((p, q) => mx(q) - mx(p))[0];
    for (const c of [r, d.find((c) => c.v === 150)]) delete doc.cons[c.id]; for (const c of d) delete c.ref; for (const k in doc.ents) if (ENT(k).type === 'text') delete doc.ents[k]; cleanup(); }, steps: [
    { t: '左上に、ビス穴 φ4 を 1 つ描く', b: 'circle', d: '板はもう描いてあります。「<b>円</b>」で、左上の角の近くに φ<b>4</b> の穴を描きます。', ok: (m) => lsN(m, 4) > 0 },
    { t: '左から 10・上から 10 に置く', b: 'dim', d: LS_DIM + '<b>左の線</b> → <b>小さい円</b> で <b>10</b>、<b>上の線</b> → <b>小さい円</b> で <b>10</b>。', ok: (m) => lsHole(m, 4, 10, 10) },
    { t: '縦の中心線を引く', b: 'line', d: '「<b>線分</b>」で、<b>上の線のまん中</b>（△ が出る所）→ <b>下の線のまん中</b>をクリックし、<kbd>Esc</kbd>。<br>引いた線をクリックで選び、「<b>作図線</b>」（<kbd>X</kbd>）を押して点線にします。作図線は下書き用で、印刷には出ません。', ok: (m) => m.ax.some((a) => lsEq(a.v, m.W / 2)) },
    { t: 'ビス穴を、右へ写す', b: 'mirror', d: '「<b>ミラー</b>」を押して、<b>ビス穴</b>をクリック → <kbd>Enter</kbd> → <b>縦の中心線</b>をクリック。', ok: (m) => lsHole(m, 4, 10, 10) && lsHole(m, 4, m.W - 10, 10) },
    { t: '横の中心線を引く', b: 'line', d: '同じように、<b>左の線のまん中</b> → <b>右の線のまん中</b>に線を引いて、<b>作図線</b>にします。', ok: (m) => m.ax.some((a) => lsEq(a.h, m.H / 2)) },
    { t: '上の 2 つを、下へ写す', b: 'mirror', d: '「<b>ミラー</b>」で、<b>上のビス穴 2 つ</b>をクリック → <kbd>Enter</kbd> → <b>横の中心線</b>。', ok: (m) => lsN(m, 4) >= 4 && lsHole(m, 4, 10, m.H - 10) && lsHole(m, 4, m.W - 10, m.H - 10) },
    { t: '幅を 100 に変えてみる', b: 'select', d: '「<b>選択</b>」に戻して、上の <b>90</b> の寸法をダブルクリック。<b>100</b> にして <kbd>Enter</kbd>。<br>右のビス穴が、端から 10 のまま付いてきます。', ok: (m) => lsEq(m.W, 100) && lsHole(m, 4, 90, 10) && lsHole(m, 4, 90, 240) },
  ], end: '1 つ描いて写すと、直すのも 1 か所で済みます。左上の <b>10</b> を変えると、4 つの穴が全部動きます。試してみてください。' },
  { id: 'c', level: '上級', title: '錠を替えて、元の穴を隠すエスカを選ぶ', min: 5, steps: [
    { t: '前に付いていた錠 LA を入れる', b: 'tpl', d: '「<b>テンプレ</b>」→「<b>製品</b>」で <b>LA</b> を探して選び、「<b>今の図面に追加</b>」。', ok: () => lsLock('LA') },
    { t: '新しい錠 AU も入れる', b: 'tpl', d: '同じように、<b>AU</b> を「<b>今の図面に追加</b>」。横に並びます。', ok: () => lsLock('LA') && lsLock('AU') },
    { t: '2 つを重ねる', b: 'place', d: '「<b>おすすめ配置</b>」を押し、向きが <b>LA → AU</b> になっているのを見て、いちばん上の候補をクリック。<br>扉の先端と高さを合わせて重なります。', ok: () => { const a = lsLock('LA'), b = lsLock('AU'); return a && b && isOver(a, b); } },
    { t: '元の穴が隠れるエスカを選ぶ', b: 'recommend', d: '「<b>おすすめエスカ</b>」を押すと、合いそうな順に並びます。どれかを選んで、「<b>図面に追加</b>」。<br>合う品がないときは「自作する」で板を作れます。', ok: () => lsLock('LA') && lsLock('AU') && doc.layers.some((l) => Object.values(doc.ents).some((e) => e.layer === l.id) && (/自作/.test(l.name) || TEMPLATES.some((t) => t.kind === 'エスカッション' && l.name.startsWith(t.layer || t.name)))) },
  ], end: '錠の交換の下調べができました。レイヤーの目の印で、錠やエスカを 1 つずつ隠して見比べられます。<br>実際の加工の前には、必ず実物とメーカーの資料で寸法を確かめてください。' },
];
const lsLock = (s) => findLocks().find((l) => l.short.split(' ')[0] === s);

// ---------- 進み具合 ----------
const lsKey = () => SETTINGS_KEY + '.lesson', lessonDone = (id) => (safeJSON(localStorage.getItem(lsKey())) || []).includes?.(id);
let lesson = null;   // { l, tab タブの id, i 今の手順（steps.length = 完成）, seen 前に見たときの手順, box, html, tmr }
function startLesson(n) {
  stopLesson(); setTool('select'); const l = LESSONS[n];
  if (isBlankDoc()) { useTabFor(`練習 ${l.level}`); renderTabs(); } else newTab(`練習 ${l.level}`);
  if (l.setup) { doc = newDoc(); l.setup(); solveAll(); undoStack.length = redoStack.length = 0; }
  reanalyze(); renderLayers(); autosave(); if (l.setup) fitView(); else redraw();
  if (innerWidth <= 640) $('#palette').classList.add('collapsed');   // スマホでは、右の欄が図面を隠すので閉じる
  const box = document.createElement('section'); box.id = 'lesson'; box.setAttribute('aria-label', `練習 ${l.level}`); cv.parentElement.appendChild(box);
  lesson = { l, tab: tabs[tabIdx].id, i: 0, seen: 0, box, html: '', tmr: setInterval(lessonTick, 300) };
  box.addEventListener('click', (ev) => {
    const k = ev.target.closest('[data-l]')?.dataset.l; if (!k) return;
    if (k === 'stop') { stopLesson(); return; } if (k === 'fold') { lesson.fold = !lesson.fold; lessonDraw(); return; }
    if (k === 'back') { const i = tabs.findIndex((t) => t.id === lesson.tab); if (i >= 0) switchTab(i); lessonTick(); return; }
    if (k === 'next') startLesson(n + 1);
  });
  lessonTick();
}
function stopLesson() { if (!lesson) return; clearInterval(lesson.tmr); lesson.box.remove(); lesson = null; lessonGlow(null); }
function lessonTick() {
  const s = lesson; if (!s) return; if (!tabs.some((t) => t.id === s.tab)) { stopLesson(); return; }
  if (tabs[tabIdx].id === s.tab) {
    let i; try { const m = lessonModel(); i = s.l.steps.findIndex((x) => !x.ok(m)); } catch (e) { console.error(e); return; }
    if (i < 0) i = s.l.steps.length;
    if (i !== s.i && i === s.seen) {   // 2 回続けて同じときだけ進める（ドラッグの途中で行き来しないように）
      const up = i > s.i; s.i = i; if (up) { s.fold = false; s.box.classList.remove('hit'); void s.box.offsetWidth; s.box.classList.add('hit'); }
      if (i === s.l.steps.length && !lessonDone(s.l.id)) try { localStorage.setItem(lsKey(), JSON.stringify([...LESSONS.map((x) => x.id).filter(lessonDone), s.l.id])); } catch { /* 印が残らないだけ */ }
    }
    s.seen = i;
  }
  lessonDraw();
}
function lessonDraw() {
  const s = lesson, st = s.l.steps, here = tabs[tabIdx].id === s.tab, end = s.i >= st.length, x = st[s.i], head = `<header><b>練習：${s.l.level}</b><span>${end ? '完成' : `${s.i + 1} / ${st.length}`}</span><button data-l="fold" aria-label="${s.fold ? '広げる' : 'たたむ'}">${s.fold ? '▲' : '▼'}</button><button data-l="stop" aria-label="練習をやめる" title="練習をやめる（図面は残ります）">×</button></header>`;
  const n = LESSONS.indexOf(s.l);
  const html = head + (s.fold ? '' : `<div class="ls-bar"><i style="width:${(s.i / st.length) * 100}%"></i></div>` + (!here ? '<p>別のタブを開いています。</p><button class="go" data-l="back">練習のタブに戻る</button>'
    : end ? `<h4>できました！</h4><p>${s.l.end}</p>${LESSONS[n + 1] ? `<button class="go" data-l="next">次は「${LESSONS[n + 1].level}」へ</button>` : ''}`
      : `<div class="ls-b"><div><h4>${x.t}</h4><p>${typeof x.d === 'function' ? x.d(lessonModel()) : x.d}</p>${lessonHid(x.b)}</div>${s.l.goal ? lessonGoal(s.l.goal) : ''}</div>`));
  if (html !== s.html) { s.html = html; s.box.innerHTML = html; }
  lessonPlace(); lessonGlow(here && !end ? x.b : null);
}
// 左の欄（おすすめ配置など）が出ている間は、その右へよける
function lessonPlace() { const p = $('#tidy-opts') || $('#kt-bar'), w = p && innerWidth > 900 ? p.offsetLeft + p.offsetWidth + 8 : 0; lesson.box.style.left = w ? `${w}px` : ''; }
// 狭くてアイコンが隠れているときの案内
const lessonHid = (id) => { const b = $(`.rbtn.off[data-id="${id}"]`); return b ? `<p class="ls-hid">「${escHtml(b.getAttribute('aria-label'))}」は、上の「<b>${escHtml(b.closest('.rgroup').dataset.group)}</b>」を押すと出てきます。</p>` : ''; };
// できあがりの見本
const lessonGoal = (g) => `<figure><svg viewBox="-3 -3 ${g.W + 6} ${g.H + 6}" aria-hidden="true"><rect width="${g.W}" height="${g.H}" rx="${g.r}"/>${g.c.map(([x, y, d]) => `<circle cx="${x}" cy="${y}" r="${d / 2}"/>`).join('')}</svg><figcaption>できあがり</figcaption></figure>`;
// 使うアイコンを光らせる。狭くて隠れているときは、欄の名前を光らせる
function lessonGlow(id) {
  const b = id && $(`.rbtn[data-id="${id}"]`), el = b && (b.classList.contains('off') ? b.closest('.rgroup').querySelector('.rlabel') : b);
  document.querySelectorAll('.ls-glow').forEach((x) => { if (x !== el) x.classList.remove('ls-glow'); }); el?.classList.add('ls-glow');
}
