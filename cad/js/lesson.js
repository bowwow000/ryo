'use strict';
// ============================================================
// 練習: 指示どおりに描いて覚える。新しいタブで始め、図面の形を見て、できたら自動で次へ進む
//   板 1〜4 = 描く・写す・直す・印刷、錠の交換 1・2 = 「錠の交換」の画面・図面の上、系統図 1〜3 = 記号と配線
//   cad3d/js/lesson.js（3D の練習）も、スケッチの中ではここの案内を使う（下の lessonSketch）
//   手順 { t 見出し, d 説明（HTML。文字列か関数）, ok(m) できたか, g(m) 次に触る所, once 一度できたら、元の状態に戻ってもできたままにする（画面を開く・切り替える手順） }。最初の「できていない手順」が今の手順（元に戻すと、手順も戻る）
// ============================================================
const lsEq = (a, b) => Math.abs(a - b) < 0.02;
// 板（四角）と穴を、左上から測った値にする
function lessonModel() {
  const es = Object.values(doc.ents).filter((e) => !e.cons && !entLayer(e).frame), ln = es.filter((e) => e.type === 'line').map((e) => [PT(e.a), PT(e.b)]), v = ln.filter(([a, b]) => lsEq(a.x, b.x) && !lsEq(a.y, b.y)), h = ln.filter(([a, b]) => lsEq(a.y, b.y) && !lsEq(a.x, b.x)), m = { W: 0, H: 0, r: [], c: [], ax: [] };
  if (v.length < 2 || h.length < 2) return m;
  m.solid = ln; const xs = v.map((l) => l[0].x), ys = h.map((l) => l[0].y), x0 = Math.min(...xs), y1 = Math.max(...ys); m.W = Math.max(...xs) - x0; m.H = y1 - Math.min(...ys); m.x0 = x0; m.y1 = y1;
  m.r = es.filter((e) => e.type === 'arc').map(radius); m.c = es.filter((e) => e.type === 'circle').map((e) => ({ id: e.id, x: PT(e.c).x - x0, y: y1 - PT(e.c).y, d: radius(e) * 2 }));
  m.ax = Object.values(doc.ents).filter((e) => e.type === 'line' && e.cons).map((e) => { const a = PT(e.a), b = PT(e.b); return lsEq(a.x, b.x) ? { v: a.x - x0 } : lsEq(a.y, b.y) ? { h: y1 - a.y } : {}; });
  return m;
}
const lsHole = (m, d, x, y) => m.c.some((c) => lsEq(c.d, d) && (x === undefined || lsEq(c.x, x)) && (y === undefined || lsEq(c.y, y)));
const lsN = (m, d) => m.c.filter((c) => lsEq(c.d, d)).length;
// 次に触る所（板の左上から測った位置）。k: l 線 / c 円 / p 点 / z だいたいの場所（どこでもよい。dx・dy は画面の px）/ s 同じく、画面の割合の位置
const lsTop = (m, t = '上の線') => ({ k: 'l', a: [0, 0], b: [m.W, 0], t }), lsLeft = (m, t = '左の線') => ({ k: 'l', a: [0, 0], b: [0, m.H], t }), lsBot = (m) => ({ k: 'l', a: [0, m.H], b: [m.W, m.H], t: '下の線' }), lsRight = (m) => ({ k: 'l', a: [m.W, 0], b: [m.W, m.H], t: '右の線' });
const lsC = (c, t) => ({ k: 'c', a: [c.x, c.y], r: c.d / 2, t }), lsP = (x, y, t) => ({ k: 'p', a: [x, y], t }), lsZ = (x, y, dx = 0, dy = 0) => ({ k: 'z', a: [x, y], dx, dy, t: 'この辺りをクリック' });
const lsNew = (x, y, d) => ({ b: 'circle', v: d, m: [lsZ(x, y)] }), lsNear = (m, d, x, y) => m.c.filter((c) => lsEq(c.d, d)).sort((p, q) => Math.hypot(p.x - x, p.y - y) - Math.hypot(q.x - x, q.y - y))[0];
// 穴 c を、左から x・上から y（下の穴は、下から）に置く。横が済んでいれば縦
const lsPut = (m, c, x, y, t) => {
  if (Object.values(doc.cons).some((q) => (q.f && ENT(q.f).c === ENT(c.id).c && q.type !== 'ang') || (q.g && isDim(q) && ENT(q.g).c === ENT(c.id).c))) return { icon: 'undo', say: '円のふちまでの寸法になっています。「元に戻す」を押して、＋（中心）で付け直す' };
  const low = y > m.H / 2, hz = !lsEq(c.x, x), v = hz ? x : low ? m.H - y : y, R = c.d / 2 * view.s, cp = ENT(c.id).c;
  // もう付いているのに値が違うときは、付け直さずに、その数字を直す
  const had = Object.values(doc.cons).find((q) => { if (q.type !== 'pldist' || q.ref || q.p !== cp) return false; const a = PT(ENT(q.e).a), b = PT(ENT(q.e).b); return hz ? lsEq(a.x, b.x) && lsEq(a.x, m.x0) : lsEq(a.y, b.y) && lsEq(a.y, low ? m.y1 - m.H : m.y1); });
  if (had) { const p = dimLabel(had); return { b: 'select', v, m: [{ k: 'p', a: [p.x - m.x0, m.y1 - p.y], t: 'この数字を直す', dbl: true, n: dimText(had) }] }; }
  if (hz) return { b: 'dim', v, m: [lsLeft(m), lsP(c.x, c.y, t), lsZ(c.x, c.y, 0, (low || c.d > 9 ? -1 : 1) * (R + 58))] };   // 穴の真下（か真上）
  return { b: 'dim', v, m: [low ? lsBot(m) : lsTop(m), lsP(c.x, c.y, t), lsZ(c.x, c.y, R + 56, 0)] };
};
// 中心線を引いて作図線にする。a → b = まん中どうし、at(線の両端) = 引いた線かどうか
const lsAxis = (m, up) => {
  const mid = up ? m.x0 + m.W / 2 : m.y1 - m.H / 2, e = Object.values(doc.ents).find((q) => q.type === 'line' && !q.cons && !entLayer(q).frame && [q.a, q.b].every((p) => Math.abs((up ? PT(p).x : PT(p).y) - mid) < 0.02));
  if (!e) return { b: 'line', m: up ? [lsP(m.W / 2, 0, '上の線のまん中'), lsP(m.W / 2, m.H, '下の線のまん中')] : [lsP(0, m.H / 2, '左の線のまん中'), lsP(m.W, m.H / 2, '右の線のまん中')] };
  if (tool.name === 'line') return { say: 'Esc を押す（「選択」に戻る）' };
  if (!sel.has('e:' + e.id)) return { b: 'select', m: [up ? { k: 'l', a: [m.W / 2, m.H * 0.55], b: [m.W / 2, m.H * 0.9], t: '引いた線' } : { k: 'l', a: [m.W * 0.55, m.H / 2], b: [m.W * 0.95, m.H / 2], t: '引いた線' }] };
  return { icon: 'cons' };
};
const lsMirror = (m, l, up) => {
  const t = tool.name === 'mirror' && tool.stage2, i = l.findIndex((c) => !sel.has('e:' + c.id));
  return { b: 'mirror', m: [...l.map((c) => lsC(c, 'ビス穴')), { say: 'Enter を押す' }, up ? { k: 'l', a: [m.W / 2, m.H * 0.55], b: [m.W / 2, m.H * 0.9], t: 'まん中の点線' } : { k: 'l', a: [m.W * 0.55, m.H / 2], b: [m.W * 0.95, m.H / 2], t: 'まん中の点線' }], i: i >= 0 ? i : t ? l.length + 1 : l.length };
};
// まだ丸くない角
const lsCorner = (m) => {
  const arc = Object.values(doc.ents).filter((e) => e.type === 'arc').map((e) => [PT(e.c).x - m.x0, m.y1 - PT(e.c).y]);
  const [x, y] = [[0, 0], [1, 0], [0, 1], [1, 1]].find(([a, b]) => !arc.some((c) => Math.hypot(c[0] - a * m.W, c[1] - b * m.H) < 12)) || [0, 0], X = x * m.W, Y = y * m.H, sx = x ? -1 : 1, sy = y ? -1 : 1;
  return { b: 'fillet', v: 5, m: [{ k: 'l', a: [X + sx * 8, Y], b: [X + sx * 38, Y], t: y ? '下の線' : '上の線' }, { k: 'l', a: [X, Y + sy * 8], b: [X, Y + sy * 60], t: x ? '右の線' : '左の線' }] };
};
// 面に描くスケッチ: 面の輪郭（投影）と、描いた線・円。位置は図面の座標
function lsFace() {
  const es = Object.values(doc.ents), lp = es.filter((e) => e.layer === 'LP'), own = es.filter((e) => e.layer !== 'LP' && !e.cons);
  const ln = (l) => l.filter((e) => e.type === 'line').map((e) => ({ id: e.id, a: PT(e.a), b: PT(e.b) })), cir = (l) => l.filter((e) => e.type === 'circle').map((e) => ({ id: e.id, c: e.c, x: PT(e.c).x, y: PT(e.c).y, d: radius(e) * 2 }));
  const box = (l) => {   // 四角の 4 辺と大きさ
    const v = l.filter((q) => lsEq(q.a.x, q.b.x)), h = l.filter((q) => lsEq(q.a.y, q.b.y)); if (v.length < 2 || h.length < 2) return null;
    const at = (a, f) => a.reduce((m, q) => (f(q, m) ? q : m)), L = at(v, (q, m) => q.a.x < m.a.x), R = at(v, (q, m) => q.a.x > m.a.x), B = at(h, (q, m) => q.a.y < m.a.y), T = at(h, (q, m) => q.a.y > m.a.y); return { L, R, B, T, x: L.a.x, y: B.a.y, W: R.a.x - L.a.x, H: T.a.y - B.a.y };
  };
  return { f: box(ln(lp)), old: cir(lp), box: box(ln(own)), c: cir(own) };
}
// 寸法の数字の位置（幅 W の寸法）
const lsDimAt = (m) => { const c = Object.values(doc.cons).find((q) => q.type === 'hdist' && !q.ref && lsEq(q.v, m.W)); if (!c) return null; const F = dimFrame(c), p = G.add(F.o, G.add(G.mul(F.u, c.pos.t), G.mul(F.n, c.pos.h))); return [p.x - m.x0, m.y1 - p.y]; };
// テンプレートの画面・左の欄の中の、押す所
const lsTpl = (id) => {
  const d = $('#new-dlg form.tpl'), name = id.slice(4); if (!d) return { icon: 'tpl' };
  const q = d.querySelector(`input[name=t][value="${id}"]`), row = q && q.closest('label').offsetParent ? q.closest('label') : null;   // 「すべて」のままでも、見えていればそのまま選べる
  if (!row) return tplCls !== 'prod' ? { el: d.querySelector('[data-cls=prod]'), say: '「製品」を押す' } : { el: d.querySelector('[name=q]'), say: `${id.slice(4)} と入れて探す` };
  return q.checked ? { el: d.querySelector('.ok'), say: '「今の図面に追加」を押す' } : { el: row, say: `${name} の行を押す（バックセットは、どれでも大丈夫）` };
};
const LS_DIM = '「<b>寸法</b>」を押して、';
const LESSONS = [
  { id: 'a', sheet: ['A3', 1, '四角いエスカ'], level: '板 1', title: '四角いエスカを 1 枚描く', min: 5, goal: { W: 90, H: 250, r: 5, c: [[45, 100, 35], [45, 10, 4], [45, 240, 4]] }, steps: [
    { t: '四角を描く', g: (m) => ({ b: 'rect', m: [lsKtZ(60, 255), lsKtZ(140, 25)] }), d: 'A3 の図枠の中に描きます。「<b>長方形</b>」を押して、枠の中で 1 回クリック。右下へ動かして、もう 1 回クリック。<br>大きさは、だいたいで大丈夫です。あとで寸法で決めます。', ok: (m) => m.W > 3 && m.H > 3 },
    { t: '幅を 90 にする', g: (m) => ({ b: 'dim', v: 90, m: [lsTop(m), lsZ(m.W / 2, 0, 0, -30)] }), d: LS_DIM + '四角の<b>上の線</b>をクリック。少し上でもう 1 回クリックすると、数字を入れられます。<br><b>90</b> と入れて <kbd>Enter</kbd>。', ok: (m) => lsEq(m.W, 90) },
    { t: '高さを 250 にする', g: (m) => ({ b: 'dim', v: 250, m: [lsLeft(m), lsZ(0, m.H / 2, -45, 0)] }), d: '同じように<b>左の線</b>をクリックし、少し左でクリック。<b>250</b> と入れて <kbd>Enter</kbd>。<br>はみ出したら「<b>全体表示</b>」（F6）を押します。', ok: (m) => lsEq(m.H, 250) },
    { t: '四隅を R5 で丸くする', g: lsCorner, d: (m) => `「<b>フィレット</b>」を押して、角を作る 2 本の線を続けてクリック。<b>5</b> と入れて <kbd>Enter</kbd>。<br>四隅ともやります（あと <b>${Math.max(0, 4 - m.r.filter((r) => lsEq(r, 5)).length)}</b> か所）。`, ok: (m) => m.r.filter((r) => lsEq(r, 5)).length >= 4 },
    { t: 'シリンダーの穴 φ35 を描く', g: (m) => lsNew(m.W * 0.45, m.H * 0.36, 35), d: '「<b>円</b>」を押して、板の中の上寄りをクリック。そのまま <b>35</b> と入れて <kbd>Enter</kbd>。<br>CAD では、直径を φ（ファイ）と書きます。', ok: (m) => lsHole(m, 35) },
    { t: '穴を、左から 45 の所に置く', g: (m) => lsPut(m, lsNear(m, 35, 45, 100), 45, 100, '円の中心'), d: LS_DIM + '<b>左の線</b> → <b>円の中心（＋）</b> の順にクリック。上の方でクリックして、<b>45</b>、<kbd>Enter</kbd>。<br>円がちょうどまん中に来ます。', ok: (m) => lsHole(m, 35, 45) },
    { t: '穴を、上から 100 の所に置く', g: (m) => lsPut(m, lsNear(m, 35, 45, 100), 45, 100, '円の中心'), d: '今度は、<b>上の線</b> → <b>円の中心（＋）</b>。横でクリックして、<b>100</b>、<kbd>Enter</kbd>。', ok: (m) => lsHole(m, 35, 45, 100) },
    { t: '上のビス穴 φ4 を描く', g: (m) => lsNew(m.W * 0.42, 16, 4), d: '「<b>円</b>」で、板の上の端の近くをクリック。<b>4</b>、<kbd>Enter</kbd>。<br>小さいときは、ホイールで大きくします。', ok: (m) => lsN(m, 4) > 0 },
    { t: 'ビス穴を、左から 45・上から 10 に', g: (m) => lsPut(m, lsNear(m, 4, 45, 10), 45, 10, '小さい円の中心'), d: 'さっきと同じやり方です。<b>左の線</b> → <b>小さい円の中心</b> で <b>45</b>、<b>上の線</b> → <b>小さい円の中心</b> で <b>10</b>。', ok: (m) => lsHole(m, 4, 45, 10) },
    { t: '下にもビス穴を 1 つ', g: (m) => (lsN(m, 4) < 2 ? lsNew(m.W * 0.42, m.H - 16, 4) : lsPut(m, lsNear(m, 4, 45, 240), 45, 240, '小さい円の中心')), d: '下の端の近くにも φ<b>4</b> の円を描き、<b>左の線</b>から <b>45</b>、<b>下の線</b>から <b>10</b> に。', ok: (m) => lsHole(m, 4, 45, 240) },
  ], end: 'エスカが 1 枚描けました。大きさも、穴の位置も、全部寸法で決まっています。<br>寸法をダブルクリックして値を変えると、形が付いてきます。「<b>保存</b>」でファイルに残せます。' },
  { id: 'b', sheet: ['A3', 1, 'ビス穴 4 か所のエスカ', 60, 14], level: '板 2', title: '四隅のビス穴を、鏡写しで作る', min: 5, goal: { W: 100, H: 250, r: 5, c: [[45, 100, 35], [10, 10, 4], [90, 10, 4], [10, 240, 4], [90, 240, 4]] }, setup: () => { buildTemplate({ id: 'lesson', name: '練習', outline: { type: 'rect', W: 90, H: 250 }, features: [{ type: 'circle', d: 35, x: 45, y: 150 }], screws: false });
    // 幅 90・高さ 250 を直に変えられるように、右の 45 と下の 150 の代わりに、全体の寸法で決める
    const d = Object.values(doc.cons).filter(isDim), mx = (c) => PT(c.p).x + PT(c.q).x, r = d.filter((c) => c.type === 'hdist' && c.v === 45).sort((p, q) => mx(q) - mx(p))[0];
    for (const c of [r, d.find((c) => c.v === 150)]) delete doc.cons[c.id]; for (const c of d) delete c.ref; for (const k in doc.ents) if (ENT(k).type === 'text') delete doc.ents[k]; cleanup(); }, steps: [
    { t: '左上に、ビス穴 φ4 を 1 つ描く', g: (m) => lsNew(15, 15, 4), d: '板はもう描いてあります。「<b>円</b>」で、左上の角の近くに φ<b>4</b> の穴を描きます。', ok: (m) => lsN(m, 4) > 0 },
    { t: '左から 10・上から 10 に置く', g: (m) => lsPut(m, lsNear(m, 4, 10, 10), 10, 10, '小さい円の中心'), d: LS_DIM + '<b>左の線</b> → <b>小さい円の中心</b> で <b>10</b>、<b>上の線</b> → <b>小さい円の中心</b> で <b>10</b>。', ok: (m) => lsHole(m, 4, 10, 10) },
    { t: '縦の中心線を引く', g: (m) => lsAxis(m, true), d: '「<b>線分</b>」で、<b>上の線のまん中</b>（△ が出る所）→ <b>下の線のまん中</b>をクリック。<br><kbd>Esc</kbd> を押すと「<b>選択</b>」に戻るので、引いた線をクリックで選び、「<b>作図線</b>」（<kbd>X</kbd>）を押して点線にします。作図線は下書き用で、印刷には出ません。', ok: (m) => m.ax.some((a) => lsEq(a.v, m.W / 2)) },
    { t: 'ビス穴を、右へ写す', g: (m) => lsMirror(m, [lsNear(m, 4, 10, 10)], true), d: '先に上の「<b>ミラー</b>」を押してから、<b>ビス穴</b>をクリック → <kbd>Enter</kbd> → <b>縦の中心線</b>をクリック。', ok: (m) => lsHole(m, 4, 10, 10) && lsHole(m, 4, m.W - 10, 10) },
    { t: '横の中心線を引く', g: (m) => lsAxis(m, false), d: '同じように、<b>左の線のまん中</b> → <b>右の線のまん中</b>に線を引いて、<b>作図線</b>にします。', ok: (m) => m.ax.some((a) => lsEq(a.h, m.H / 2)) },
    { t: '上の 2 つを、下へ写す', g: (m) => lsMirror(m, [lsNear(m, 4, 10, 10), lsNear(m, 4, m.W - 10, 10)], false), d: '先に上の「<b>ミラー</b>」を押してから、<b>上のビス穴</b>を <b>1 つずつ、2 つとも</b>クリック → <kbd>Enter</kbd> → <b>横の中心線</b>。', ok: (m) => lsN(m, 4) >= 4 && lsHole(m, 4, 10, m.H - 10) && lsHole(m, 4, m.W - 10, m.H - 10) },
    { t: '幅を 100 に変えてみる', g: (m) => { const a = lsDimAt(m); return { b: 'select', v: 100, m: a ? [{ k: 'p', a, t: 'ダブルクリック', dbl: true }] : [] }; }, d: '「<b>選択</b>」に戻して、上の <b>90</b> の寸法をダブルクリック。<b>100</b> にして <kbd>Enter</kbd>。<br>右のビス穴が、端から 10 のまま付いてきます。', ok: (m) => lsEq(m.W, 100) && lsHole(m, 4, 90, 10) && lsHole(m, 4, 90, 240) },
  ], end: '1 つ描いて写すと、直すのも 1 か所で済みます。左上の <b>10</b> を変えると、4 つの穴が全部動きます。試してみてください。' },
  { id: 'd', sheet: ['A3', 1, '切り欠きのある板', 60, 14], level: '板 3', title: 'いらない線を消して、形を直す', min: 3, setup: () => {
    buildTemplate({ id: 'lesson', name: '練習', outline: { type: 'rect', W: 90, H: 250 }, features: [], screws: false }); for (const k in doc.ents) if (ENT(k).type === 'text') delete doc.ents[k]; cleanup();
    const p = [[70, 100], [110, 100], [110, 40], [70, 40]].map(([x, y]) => addPt(x, y)); p.forEach((a, i) => addLine(a, p[(i + 1) % 4])); addCircle(addPt(30, 190), 8);
  }, steps: [
    { t: 'いらない円を消す', g: (m) => (sel.has('e:' + m.c[0].id) ? { icon: 'del' } : { b: 'select', m: [lsC(m.c[0], 'いらない円のふち')] }), d: '描き損じの円が残っています。「<b>選択</b>」で<b>円のふち</b>をクリックして、「<b>削除</b>」（<kbd>Delete</kbd>）を押します。', ok: (m) => m.W > 0 && !m.c.length },
    { t: '切り欠きの口を開ける', g: () => ({ b: 'trim', m: [lsP(90, 180, 'この線')] }), d: '右の四角は、板の切り欠きにする所です。「<b>トリム</b>」を押して、四角の<b>中を通る板の線</b>をクリック。<br>トリムは、線と線が<b>交わった所まで</b>を消す道具です。', ok: (m) => !lsOn(m, 90, 180) },
    { t: 'はみ出した線を消す', g: (m) => ({ b: 'trim', i: 0, m: [LS_OUT.filter(([x, y]) => lsOn(m, x, y)).map(([x, y]) => lsP(x, y, 'はみ出した線'))[0]] }), d: (m) => `そのまま、板の右へ<b>はみ出した線</b>を 1 本ずつクリックします（あと <b>${LS_OUT.filter(([x, y]) => lsOn(m, x, y)).length}</b> 本）。<br>消しすぎたら「<b>元に戻す</b>」で 1 つずつ戻せます。`, ok: (m) => LS_OUT.every(([x, y]) => !lsOn(m, x, y)) },
    { t: '3 mm 内側に、同じ形の線を引く', g: () => ({ b: 'offset', m: [lsP(0, 125, '板の左の線'), { say: 'カーソルを板の内側に置いたまま、数字の 3 を入れて Enter' }] }), d: '「<b>オフセット</b>」を押して、<b>板の左の線</b>をクリック。つながった線が、まとめて選ばれます。<br>カーソルを<b>板の内側</b>へ動かして、<b>3</b>、<kbd>Enter</kbd>。切り欠きの形も付いてきます。', ok: (m) => lsOn(m, 3, 125) && lsOn(m, 67, 180) },
  ], end: '形を後から直す道具がそろいました。切り欠きだけでなく、座板のふちや、削る前と後の形を描くときにも使えます。' },
  { id: 'p', sheet: ['A3', 1, '四角いエスカ', 60, 14], level: '板 4', title: '文字と件名を入れて、印刷する', min: 3, setup: () => { buildTemplate({ id: 'lesson', name: '練習', outline: { type: 'rect', W: 90, H: 250 }, features: [{ type: 'circle', d: 35, x: 45, y: 150 }], screws: true }); for (const q in doc.ents) if (ENT(q).type === 'text') delete doc.ents[q]; cleanup(); }, steps: [
    { t: '材質を書く', g: () => {
      const f = $('#text-edit textarea'); if (f) return f.value.trim() ? { el: $('#text-edit .ok'), say: '「OK」を押す' } : { el: f, say: 'SUS304 と入れる' }; return { b: 'text', m: [lsKtZ(215, 200)] };
    }, d: '「<b>文字</b>」を押して、板の<b>右の空いた所</b>をクリック。<b>SUS304</b> と入れて「<b>OK</b>」。<br>文字は、あとからダブルクリックで直せます。', ok: () => Object.values(doc.ents).some((e) => e.type === 'text' && !entLayer(e).frame && /SUS ?304/i.test(e.str.normalize('NFKC'))) },
    { t: '件名を入れる', g: () => {
      const f = $('#new-dlg [name=title]'); if (f) return f.value.trim() && f.value.trim() !== lsTitle ? { el: $('#new-dlg .ok'), say: '「変更」を押す' } : { el: f, say: '「件名」に 見本邸 と入れる' };
      const L = sheetLayout(doc.sheet.size), N = doc.sheet.scale; return { b: 'select', m: [{ k: 'p', w: { x: (L.x0 + L.tw * 0.6) * N, y: L.th * 0.7 * N }, t: '表題欄', dbl: true }] };
    }, d: '「<b>選択</b>」に戻して、右下の<b>表題欄</b>をダブルクリック。「<b>件名</b>」を <b>見本邸</b> に変えて「<b>変更</b>」。<br>図面名・日付・会社名も、ここで直せます。', ok: () => { const v = readSheetFields().title; return !!v && v !== lsTitle; } },
    { t: '印刷の画面を開く', once: true, g: () => ({ icon: 'print' }), d: '「<b>印刷</b>」を押すと、出来上がりの見本が出ます。図枠の縮尺が 1/1 なら、<b>実物と同じ大きさ</b>で出ます。', ok: () => !!$('#new-dlg .print') },
    { t: '色を選んで、見本を見る', once: true, g: () => { const f = $('#new-dlg .print'); return f ? { el: f.querySelector('.ink label:nth-child(2)'), say: '「レイヤーの色のまま」を押す' } : { icon: 'print' }; }, d: '紙に出す色は、<b>黒</b>か<b>レイヤーの色</b>かを選べます。「<b>レイヤーの色のまま</b>」を押すと、見本も変わります。<br>「<b>縮尺を確かめる目盛り</b>」は、紙の左下の <b>50 mm の線</b>です。印刷したあと定規を当てれば、プリンターが勝手に縮めていないかが分かります。', ok: () => $('#new-dlg .print [name=ink]:checked')?.value === '1' },
    { t: '印刷の画面を閉じる', once: true, g: () => ({ el: $('#new-dlg .print .cancel'), say: '「キャンセル」を押す' }), d: '本当に印刷するときは「<b>印刷・PDF</b>」を押し、次の画面で「<b>倍率: 100%</b>」「<b>余白: なし</b>」にします。送り先を「PDF に保存」にすると、PDF になります。<br>練習なので、ここでは「<b>キャンセル</b>」で閉じます。', ok: () => !$('#new-dlg .print') },
  ], end: '図面を紙に出す所までできました。一部だけ印刷したいときは、先に図形を選んでから「<b>印刷</b>」を押します。<br>「<b>保存</b>」でファイルに残すと、「<b>開く</b>」の画面に小さい絵で並びます。JWCAD などに渡すときは「<b>DXF</b>」です。' },
  { id: 'x', free: true, level: '錠の交換 1', title: '錠を選ぶだけで、切り欠き図を作る', min: 4, steps: [
    { t: '「錠の交換」を開く', once: true, g: () => ({ icon: 'kokan' }), d: '今の錠と新しい錠を選ぶだけで、<b>足す加工</b>と<b>前の穴を隠すエスカ</b>が分かる画面です。図面を描かなくても使えます。<br>「<b>錠の交換</b>」を押します。', ok: () => !!kjBox },
    { t: '扉の厚みを 36 にする', once: true, g: () => lsKj(0, () => ({ el: kjBox.querySelector('[data-v=T]'), say: '「扉の厚み」を 36 にする' })), d: '今の扉のことを入れる画面です。練習では <b>LA</b>（バックセット 64）が付いている扉にしてあります。<br>「<b>扉の厚み</b>」を <b>36</b> にします。', ok: () => !!kjBox && kj.T === 36 },
    { t: '新しい錠を AU にする', once: true, g: () => lsKj(1, () => { const b = kjBox.querySelector('[data-new=caseAU]'); return b ? { el: b, say: '「MIWA AU」を押す' } : { say: '一覧から、替えたい錠を選ぶ' }; }), d: '「<b>次へ</b>」で「新しい錠」に進み、一覧から <b>MIWA AU</b> を選びます。<br>穴がどちらへ何 mm ずれるか、気をつける所がいくつあるかが、錠ごとに出ます。', ok: () => !!kjBox && kj.i >= 1 && kj.neu !== LS_KJ.neu },
    { t: '足す加工と、エスカを見る', once: true, g: () => (kjBox && kj.i === 2 && kj.esc !== 'own' ? { el: kjBox.querySelector('[data-esc=own]'), say: '「自作する」を押す' } : kjBox && kj.i === 2 ? { el: kjBox.querySelector('.foot .go'), say: '図と一覧を見たら、「次へ」を押す' } : lsKj(2)), d: '図の<b>橙の斜線</b>が、新しく削る所です。右には、扉と枠に足す加工の寸法が並びます。<br>その下でエスカを選べます。練習では「<b>自作する</b>」を選んで、「<b>次へ</b>」。', ok: () => !!kjBox && kj.i > 2 && kj.esc === 'own' },
    ...(kj3dOn() ? [{ t: '3D で形を確かめる', once: true, g: () => lsKj(3, () => ({ el: kjBox.querySelector('.foot .go'), say: '形を見たら、「次へ」を押す' })), d: '錠とエスカを付けた形が出ます。図をつかむと<b>回り</b>、ホイールで大きさが変わります。<br>前の穴が隠れているかを見て、「<b>次へ</b>」。', ok: () => !!kjBox && kj.i > 3 }] : []),
    { t: '現場名を入れる', once: true, g: () => lsKj(4, () => ({ el: kjBox.querySelector('[data-v=site]'), say: '「現場名・扉の名前」に 見本邸 と入れる' })), d: '作業者用の<b>切り欠き図</b>（扉・枠）と、金物屋用の<b>エスカ図面</b>が出ます。いらない紙は、印を外します。<br>「<b>現場名・扉の名前</b>」に <b>見本邸</b> と入れると、図面に入ります。', ok: () => !!kjBox && kj.i === 4 && !!kj.site.trim() },
    { t: '2D の図面にする', once: true, g: () => lsKj(4, () => ({ el: kjBox.querySelector('[data-doc]'), say: '「2D の図面にする」を押す' })), d: '紙で渡すだけなら「<b>まとめて印刷・PDF</b>」で終わりです。<br>形を細かく直したいときは「<b>2D の図面にする</b>」。同じ内容が、新しい図面に入ります。', ok: () => !kjBox && !!doc.kokan },
  ], end: '錠の交換が、選ぶだけで図面になりました。入れた内容は閉じても残るので、続きから始められます（練習の内容は、ふだんの「錠の交換」には残りません）。<br>実際の加工の前には、必ず実物とメーカーの資料で寸法を確かめてください。' },
  { id: 'c', sheet: ['A3', 3, '錠の交換'], level: '錠の交換 2', title: '図面の上で 2 つの錠を見比べる', min: 5, steps: [
    { t: '前に付いていた錠 LA を入れる', g: () => lsTpl('caseLA'), d: '「<b>テンプレ</b>」→「<b>製品</b>」で <b>LA</b> の行を押し、「<b>今の図面に追加</b>」。<br>BS はバックセット（扉の端から鍵穴の中心まで）です。この練習では、どれを選んでも大丈夫です。', ok: () => lsLock('LA') },
    { t: '新しい錠 AU も入れる', g: () => lsTpl('caseAU'), d: '同じように、<b>AU</b> の行を押して「<b>今の図面に追加</b>」。バックセットは、こちらもどれでも大丈夫です。横に並びます。', ok: () => lsLock('LA') && lsLock('AU') },
    { t: '2 つを重ねる', once: true, g: () => { const q = tool.name === 'place' && $('#tidy-opts [data-at="0"]'); return q ? { el: q, say: 'いちばん上の候補を押す' } : { icon: 'place' }; }, d: '「<b>おすすめ配置</b>」を押し、向きが <b>LA → AU</b> になっているのを見て、いちばん上の候補をクリック。<br>扉の先端と高さを合わせて重なります。', ok: () => { const a = lsLock('LA'), b = lsLock('AU'); return a && b && isOver(a, b); } },
    { t: '並べて見比べる', once: true, g: () => { const q = tool.name === 'place' && $('#tidy-opts [data-side="1"]'); return q ? { el: q, say: '「並べて比較」を押す' } : { icon: 'place' }; }, d: '「<b>並べて比較</b>」を押すと、ストライク・フロント・錠ケースが<b>部品ごとに隣どうし</b>に並び、左の欄に寸法の違いが出ます。<br>どこを彫り足すかを、図と数字で確かめられます。', ok: () => tool.name === 'place' && sideOn },
    { t: '元の穴が隠れるエスカを選ぶ', g: () => { const q = tool.name === 'recommend' && $('#tidy-opts .go'); const nx = tool.name === 'place' && $('#tidy-opts .next'); if (!q && !(nx && sideOn) && !(lsLock('LA') && lsLock('AU') && isOver(lsLock('LA'), lsLock('AU')))) { const at = tool.name === 'place' && $('#tidy-opts [data-at="0"]'); return at ? { el: at, say: '重なりが戻っています。いちばん上の候補を押す' } : { icon: 'place', say: '重なりが戻っています。もう一度「おすすめ配置」を押す' }; } if (!q) return nx ? { el: nx, say: '下の「おすすめエスカへ」を押す' } : { icon: 'recommend' }; if ($('#tidy-opts .own')) return { el: q, say: '板の大きさはそのままで、「図面に追加」を押す' }; return $('#tidy-opts .rec-list [data-i]') ? { el: q, say: '一覧から選んで「図面に追加」を押す' } : { el: $('#tidy-opts [data-own="1"]'), say: 'この組み合わせに合う品がないので、「自作する」を押す' }; }, d: '「<b>おすすめエスカへ</b>」を押すと、重ねた形に戻って、合いそうな順にエスカが並びます。どれかを選んで、「<b>図面に追加</b>」。<br>合う品がないときは「自作する」で板を作れます。<br>寸法が多くて見にくいときは、右のパレットの「<b>寸法</b>」のチェックを外しても大丈夫です。付け直せば、また出ます。', ok: () => lsLock('LA') && lsLock('AU') && doc.layers.some((l) => Object.values(doc.ents).some((e) => e.layer === l.id) && (/自作/.test(l.name) || TEMPLATES.some((t) => t.kind === 'エスカッション' && l.name.startsWith(t.layer || t.name)))) },
  ], end: '図面の上でも、錠の交換の下調べができました。メーカーの DXF など、<b>一覧にない錠</b>を比べるときは、こちらのやり方を使います。レイヤーの目の印で、錠やエスカを 1 つずつ隠して見比べられます。<br>実際の加工の前には、必ず実物とメーカーの資料で寸法を確かめてください。' },
  { id: 'k1', sheet: ['A4', 1, '電気錠 系統図'], level: '系統図 1', title: '制御盤・電気錠・リーダーを配線でつなぐ', min: 4, steps: [
    { t: '電気錠制御盤を置く', g: () => lsKtPut('電気錠制御盤', lsKtZ(120, 165)), d: '系統図は、機器を記号で、つながりを線で表す図です。寸法は要りません。<br>「<b>記号</b>」を押し、左の欄で「<b>電気錠制御盤</b>」を選んで、図枠の中をクリック。', ok: () => lsKt('電気錠制御盤')[0] },
    { t: '電気錠を置く', g: () => { const p = lsKtAt('電気錠制御盤'); return lsKtPut('電気錠', lsKtZ(p.x - 20, p.y - 35)); }, d: '左の欄で「<b>電気錠</b>」（<b>E</b>）に替えて、制御盤の<b>左下</b>をクリック。', ok: () => lsKt('電気錠制御盤')[0] && lsKt('電気錠')[0] },
    { t: 'カードリーダーを置く', g: () => { const p = lsKtAt('電気錠制御盤'), e = lsKtAt('電気錠'); return lsKtPut('カードリーダー', lsKtZ(p.x + 20, e.y)); }, d: '「<b>カードリーダー</b>」（<b>CR</b>）を、電気錠の<b>右</b>に置きます。高さの近くでは、ほかの記号とそろう所に吸い付きます。', ok: () => ['電気錠制御盤', '電気錠', 'カードリーダー'].every((n) => lsKt(n)[0]) },
    { t: '制御盤と電気錠をつなぐ', g: () => lsKtWire('電気錠制御盤', '電気錠'), d: '「<b>配線</b>」を押して、<b>制御盤</b> → <b>電気錠</b> の順にクリック。<br>線に付く斜線は、ペア数の印です。配線種は左の欄で選べます（練習では、どれでも大丈夫）。', ok: () => lsKtTied('電気錠制御盤', '電気錠') },
    { t: '違う配線種で、リーダーもつなぐ', g: () => { const w = lsKtTied('電気錠制御盤', '電気錠')?.w || '', b = tool.name === 'ktwire' && !tool.n && ktCab === w && $(`#kt-bar [data-c]:not([data-c="${w}"]):not([data-c=""]):not([data-c=c1])`); return b ? { el: b, say: `左の欄で「${b.querySelector('span').textContent}」を押す` } : lsKtWire('電気錠制御盤', 'カードリーダー'); }, d: '左の欄で<b>別の配線種</b>を選んでから、<b>制御盤</b> → <b>カードリーダー</b>。<br>線の印が変わります。', ok: () => lsKtTied('電気錠制御盤', '電気錠') && lsKtTied('電気錠制御盤', 'カードリーダー') },
    { t: '制御盤の電源を書く', g: () => {
      const f = $('#new-dlg form.kt [name=to]'); if (f) return f.value.trim() ? { el: $('#new-dlg .ok'), say: '「決定」を押す' } : { el: f, say: 'AC100V と入れる' };
      const e = lsKt('電気錠制御盤')[0], p = PT(e.p); return { b: 'ktwire', i: tool.name === 'ktwire' && tool.n ? 1 : 0, m: [lsKtC(e), lsKtZ(p.x + 40, p.y)] };
    }, d: '「<b>配線</b>」のまま、<b>制御盤</b> → 右の<b>何もない所</b>をクリック。<br>行き先を聞かれるので、<b>AC100V</b> と入れて「<b>決定</b>」。電源の線には、配線種の印（斜線）は付きません。別の盤へ行く線は、「制御器へ」のように書けます。', ok: () => Object.values(doc.ents).some((e) => e.type === 'wire' && !ktTied(e) && e.to) },
    { t: '電気錠に、場所の名前を付ける', g: () => {
      const f = $('#new-dlg form.kt [name=lb]'); if (f) return f.value.trim() ? { el: $('#new-dlg .ok'), say: '「決定」を押す' } : { el: f, say: '「図に出す文字」に 通用口 と入れる' };
      return { b: 'select', m: [{ ...lsKtC(lsKt('電気錠')[0]), dbl: true }] };
    }, d: '「<b>選択</b>」に戻して、<b>電気錠</b>（E）をダブルクリック。「<b>図に出す文字</b>」に <b>通用口</b> と入れて「<b>決定</b>」。', ok: () => lsKt('電気錠').some((e) => e.lb) },
    { t: '凡例を置く', g: () => { const p = lsKtAt('電気錠制御盤'), e = lsKtAt('電気錠'); return { b: 'ktleg', m: [lsKtZ(p.x - 40, e.y - 25)] }; }, d: '「<b>凡例</b>」を押して、図の<b>下</b>をクリック。<br>使った記号と配線種の一覧が、自動でできます。', ok: () => Object.values(doc.ents).some((e) => e.type === 'legend') },
  ], end: '系統図の基本ができました。「<b>選択</b>」で記号をドラッグすると、配線が付いてきます。試してみてください。<br>記号や配線を足すと、凡例も自動で変わります。' },
  { id: 'k2', sheet: ['A4', 1, '電気錠 系統図（1〜4 階）', 62, 115], level: '系統図 2', title: '階ごとに増やして、施工区分で色分けする', min: 4, setup: () => {
    const s = (n, x, y) => PT(ENT(ktAddSym(KT_SYMS.flatMap((g) => g.items).find((q) => q.n === n), { x, y })).p).id, a = s('電気錠制御盤', 0, 40), w = (b, c) => { const id = nid('e'); doc.ents[id] = { id, type: 'wire', a, b, sa: true, sb: true, w: c, layer: doc.curLayer }; };
    w(s('電気錠', -10, 0), 'c1'); w(s('カードリーダー', 10, 0), 'c2');
  }, steps: [
    { t: '1 階の 2 つを、名前つきで囲む', g: () => {
      const f = $('#new-dlg form.kt [name=n]'); if (f && $('#new-dlg [name=fr]')) return f.value.trim() ? { el: $('#new-dlg .ok'), say: '「決定」を押す' } : { el: f, say: '「名前」に 1F と入れる' };
      const e = lsKt('電気錠')[0], c = lsKt('カードリーダー')[0]; if (sel.has('e:' + e.id) && sel.has('e:' + c.id) && !sel.has('e:' + lsKt('電気錠制御盤')[0]?.id)) return { icon: 'ktroom' };
      const p = PT(e.p), q = PT(c.p), z = (x, y, t) => ({ k: 'p', w: { x, y }, t }); return { b: 'select', say: '1 から 2 まで、囲むようにドラッグ', m: [z(Math.min(p.x, q.x) - 12, Math.max(p.y, q.y) + 10, 'ここから'), z(Math.max(p.x, q.x) + 12, Math.min(p.y, q.y) - 10, 'ここまで')] };
    }, d: '制御盤と、1 階の電気錠・リーダーは描いてあります。<b>E</b> と <b>CR</b> を、左上から右下へ囲んで選び、「<b>部屋</b>」。<br>名前に <b>1F</b> と入れて「<b>決定</b>」。', ok: () => lsRooms().length },
    { t: '同じ組を、あと 3 階分増やす', g: () => {
      const f = $('#kt-bar.dup [name=n]'); if (f) return +f.value === 3 ? { el: $('#kt-bar .ok'), say: '「3 組増やす」を押す' } : { el: f, say: '「増やす数」を 3 にする' };
      const r = lsRooms()[0]; if (sel.has('e:' + r.id)) return { icon: 'ktdup' }; const b = ktBox(r); return { b: 'select', m: [{ k: 'l', w: { x: b.x0, y: r.fr ? b.y0 : b.y0 + 1 }, w2: { x: b.x1, y: r.fr ? b.y0 : b.y0 + 1 }, t: '1F の囲み' }], say: '1F の囲みの線をクリックして選ぶ' };
    }, d: '囲みを選んだまま「<b>組で増やす</b>」。「<b>増やす数</b>」を <b>3</b> にして「<b>3 組増やす</b>」。<br>名前は <b>2F・3F・4F</b> と自動で進み、制御盤への配線も一緒に増えます。', ok: () => lsRooms().length >= 4 },
    { t: '施工区分で色分けする', g: () => {
      const c = Object.values(doc.ents).filter(isKt).flatMap(ktCorners), p = toS({ x: Math.min(...c.map((v) => v.x)), y: Math.max(...c.map((v) => v.y)) }), q = toS({ x: Math.max(...c.map((v) => v.x)), y: Math.min(...c.map((v) => v.y)) }); if (p.x < 0 || p.y < 0 || q.x > W || q.y > H) return { icon: 'fit', say: '画面からはみ出しています。「全体表示」を押す' };
      const x = lsKbNext(), b = tool.name === 'ktkb' && ktKbNow !== x.kb && $(`#kt-bar [data-k="${x.kb}"]`); if (b) return { el: b, say: `左の欄で「${ktKind(x.kb).n}」を押す` };
      if (tool.name === 'select' && sel.size) return { b: 'select', m: [lsKtZ(Math.min(...lsKt('電気錠').map((e) => PT(e.p).x)) - 15, lsKtAt('電気錠制御盤').y)], say: '何もない所をクリックして、選択を外す' }; return { b: 'ktkb', m: [x.m] };
    }, d: '誰が施工するかを、色で分けます。「<b>施工区分</b>」を押し、左の欄で区分を選んで図をクリック。同じ記号・同じ配線種は、まとめて変わります。<br>ここでは<b>例として</b>、電気錠 = <b>建築</b>、配線 = <b>電気</b>、リーダーと制御盤 = <b>システム</b>にします。担当は現場ごとに変えられます。', ok: () => lsRooms().length >= 4 && !lsKbNext() },
    { t: '施工区分の表を置く', g: () => { const l = Object.values(doc.ents).filter((e) => e.type === 'sym').map((e) => PT(e.p)); return { b: 'ktwork', m: [lsKtZ(Math.min(...l.map((p) => p.x)), Math.min(...l.map((p) => p.y)) - 25)] }; }, d: '「<b>区分表</b>」を押して、図の<b>下</b>をクリック。<br>色分けをもとに、誰が何をするかの表（〇 印）が自動でできます。', ok: () => Object.values(doc.ents).some((e) => e.type === 'work') },
  ], end: '階ごとの系統図と、施工区分の表ができました。<br><b>担当は、現場に合わせて変えられます。</b>表をダブルクリックして印を押すと、図の色も一緒に変わります。1 つだけ変えるときは、記号を右クリック →「施工区分」。担当の名前は「施工区分」の「足す・直す」で変えられます。<br>「<b>印刷</b>」で「施工区分・レイヤーの色」を選ぶと、色分けのまま出せます。' },
  { id: 'k3', sheet: ['A4', 1, '電気錠 系統図', 62, 115], level: '系統図 3', title: '通電金具と、自分の記号を入れる', min: 4, setup: () => {
    const s = (n, x, y) => PT(ENT(ktAddSym(KT_SYMS.flatMap((g) => g.items).find((q) => q.n === n), { x, y })).p).id, a = s('電気錠制御盤', 0, 45); for (const x of [-20, 20]) { const id = nid('e'); doc.ents[id] = { id, type: 'wire', a, b: s('電気錠', x, 0), sa: true, sb: true, w: 'c1', layer: doc.curLayer }; }
  }, steps: [
    { t: '左の電気錠に、通電金具を付ける', g: () => lsKtPut('通電金具', lsKtC(lsKtL()[0])), d: '扉と枠の間で線を渡す<b>通電金具</b>は、配線の<b>途中</b>に入れます。<br>「<b>記号</b>」を押し、左の欄で「<b>通電金具</b>」を選んで、<b>左の電気錠</b>（E）をクリック。', ok: () => lsTk() >= 1 },
    { t: '右の電気錠には、右クリックで付ける', g: () => {
      const b = [...document.querySelectorAll('#pop-menu .chip')].find((x) => x.textContent === '通電金具'); if (b) return { el: b, say: '「通電金具」を押す' }; const e = lsKtL().find((q) => !lsHasTk(q)) || lsKtL()[1], tc = lastPointerType === 'touch';
      return { b: 'select', m: [{ ...lsKtC(e), menu: true }], say: `光っている「電気錠」を${tc ? '長押し' : '右クリック'}` };
    }, d: '「<b>選択</b>」に戻して、<b>右の電気錠</b>を<b>右クリック</b>（スマホは長押し）。「線の途中」の「<b>通電金具</b>」を押します。<br>先に何個か選んでおくと、<b>まとめて</b>付けられます。', ok: () => lsTk() >= 2 },
    { t: '自分の記号を作る', once: true, g: () => {
      const f = $('#new-dlg form.ktm'); if (f) return f.n.value.trim() ? { el: f.querySelector('.ok'), say: '「決定」を押す' } : { el: f.n, say: '「名前」に 練習の記号 と入れる' };
      const b = tool.name === 'ktsym' && $('#kt-bar [data-km=new]'); return b ? { el: b, say: '左の欄の下の「＋ 記号を作る…」を押す' } : { icon: 'ktsym' };
    }, d: '一覧にない機器は、記号を自分で作れます。「<b>記号</b>」の欄のいちばん下の「<b>＋ 記号を作る…</b>」を押し、線や塗りを選んで形を決めます。<br>「<b>名前</b>」に <b>練習の記号</b> と入れて「<b>決定</b>」。名前は凡例に出ます。', ok: () => !!lsMySym() },
    { t: '作った記号を置く', g: () => {
      const at = lsKtZ(lsKtAt('電気錠制御盤').x + 45, lsKtAt('電気錠制御盤').y), s = lsMySym(); if (tool.name === 'ktsym' && (!ktPick || !kmIs(ktPick.k) || ktShape(ktPick).in) && s) { const b = [...document.querySelectorAll('#kt-bar .kt-g button')].find((x) => x.querySelector('span').textContent === s.n); if (b) return { el: b, say: `左の欄で「${s.n}」を押す` }; } return { b: 'ktsym', m: [at] };
    }, d: '作った記号が選ばれています。制御盤の<b>右</b>をクリックして置きます。<br>「<b>自分の記号</b>」に残るので、次からは選ぶだけです。', ok: () => Object.values(doc.ents).some((e) => e.type === 'sym' && kmIs(e.k)) },
    { t: '凡例を置く', g: () => { const p = lsKtAt('電気錠制御盤'), e = lsKtL()[0]; return { b: 'ktleg', m: [lsKtZ(p.x - 40, PT(e.p).y - 25)] }; }, d: '「<b>凡例</b>」を押して、図の<b>下</b>をクリック。<br>通電金具も、自分で作った記号も、名前つきで一覧に入ります。', ok: () => Object.values(doc.ents).some((e) => e.type === 'legend') },
  ], end: '一覧にない機器も、系統図に描けるようになりました。「記号」の欄の「<b>書き出す</b>」で、作った記号を別のパソコンへ持っていけます。<br>練習で作った記号がいらなければ、「記号」の欄でその記号を選んで「<b>消す</b>」を押します。' },
];
// 一覧の並び（使い方の画面）
const LESSON_GROUPS = [['板を描く', ['a', 'b', 'd', 'p']], ['錠の交換', ['x', 'c']], ['系統図', ['k1', 'k2', 'k3']]];
// ---------- 板 3・錠の交換 1・系統図 3 で使うもの ----------
// 板の左上から測った点に、線があるか
const lsOn = (m, x, y) => { const p = { x: m.x0 + x, y: m.y1 - y }; return !!m.solid?.some(([a, b]) => G.dist(G.segNearest(p, a, b).p, p) < 0.02); }, LS_OUT = [[100, 150], [110, 180], [100, 210]];
let lsTitle = '';   // 板 4: 始めに入っていた件名
// 「錠の交換」の練習は、ふだんの入力と混ざらないように、別の所に残す
const LS_KJ = { old: 'caseLA', obs: 64, neu: 'caseLH', nbs: 64, T: 40 }, lsKjOn = () => lesson?.l.id === 'x' && lesson.i < lesson.l.steps.length;
// 画面 i まで進ませてから、f の案内を出す
const lsKj = (i, f) => (!kjBox ? { icon: 'kokan' } : kj.i < i ? { el: kjBox.querySelector('.foot .go'), say: '「次へ」を押す' } : kj.i > i ? { el: kjBox.querySelector('.foot [data-go]'), say: '「もどる」を押す' } : f());
const lsKtL = () => lsKt('電気錠').sort((a, b) => PT(a.p).x - PT(b.p).x), lsHasTk = (e) => Object.values(doc.ents).some((w) => w.type === 'wire' && (w.a === e.p || w.b === e.p) && ktIns(w).some((x) => x.k === 'tk')), lsTk = () => lsKtL().filter(lsHasTk).length;
const lsMySym = () => kmSyms().filter((s) => !ktShape(s).in).pop();   // 図の空いた所に置ける、いちばん新しい記号
// ---------- 系統図の練習で使うもの ----------
const lsKt = (n) => Object.values(doc.ents).filter((e) => e.type === 'sym' && e.n === n), lsKtAt = (n) => PT(lsKt(n)[0].p), lsRooms = () => Object.values(doc.ents).filter((e) => e.type === 'room');
const lsKtC = (e) => { const s = ktShape(e); return { k: 'c', w: PT(e.p), r: Math.hypot(s.w, s.h) / 2 * ktZ(), t: e.n }; };
const lsKtZ = (x, y) => ({ k: 'z', w: { x, y }, dx: 0.01, dy: 0, t: 'この辺りをクリック' });   // dx = 画面からはみ出すときは、画面の中へ寄せる
const lsKtTied = (a, b) => { const has = (n, p) => lsKt(n).some((e) => e.p === p); return Object.values(doc.ents).find((e) => e.type === 'wire' && e.sb && ((has(a, e.a) && has(b, e.b)) || (has(b, e.a) && has(a, e.b)))); };
const lsKtPut = (n, at) => { if (tool.name === 'ktsym' && ktPick?.n !== n) { const b = [...document.querySelectorAll('#kt-bar .kt-g button')].find((x) => x.querySelector('span').textContent === n); if (b) return { el: b, say: `左の欄で「${n}」を押す` }; } return { b: 'ktsym', m: [at] }; };
// どちらの記号から押してもよい
const lsKtWire = (a, b) => { const A = lsKt(a)[0], B = lsKt(b)[0], on = tool.name === 'ktwire' && tool.n, rev = on && tool.from === B.id; if (on && tool.from !== A.id && !rev) return { say: '別の所から引き始めています。Esc を押してやり直す' }; return { b: 'ktwire', i: on ? 1 : 0, m: rev ? [lsKtC(B), lsKtC(A)] : [lsKtC(A), lsKtC(B)] }; };
// 色分けの練習で、次に塗る物。左の欄と右のパレットに隠れていない物を先に
function lsKbNext() {
  const es = Object.values(doc.ents), R = ktRoutes(), pal = $('#palette'), x0 = $('#kt-bar') ? $('#kt-bar').offsetLeft + $('#kt-bar').offsetWidth : 0, x1 = pal && !pal.classList.contains('collapsed') ? pal.offsetLeft : W;
  const want = [...lsKt('電気錠').map((e) => [e, 'k1']), ...es.filter((e) => e.type === 'wire').map((e) => [e, 'k2']), ...lsKt('カードリーダー').map((e) => [e, 'k3']), ...lsKt('電気錠制御盤').map((e) => [e, 'k3'])].filter(([e, k]) => e.kb !== k); if (!want.length) return null;
  const l = want.filter(([e]) => e.type === want[0][0].type && e.n === want[0][0].n).map(([e, kb]) => {
    if (e.type === 'sym') return { kb, m: lsKtC(e) }; const p = R.get(e.id).pts, i = p.length - 2; return { kb, m: { k: 'p', w: { x: (p[i].x + p[i + 1].x) / 2, y: (p[i].y + p[i + 1].y) / 2 }, t: '配線' } };   // 線は、記号の近く（ほかの線と重ならない所）
  });
  return l.find((x) => { const s = toS(x.m.w); return s.x > x0 + 15 && s.x < x1 - 15 && s.y > 15 && s.y < H - 15; }) || l[0];
}
const lsLock = (s) => findLocks().find((l) => l.short.split(' ')[0] === s);

// ---------- 進み具合 ----------
const lsKey = () => SETTINGS_KEY + '.lesson', lessonDone = (id) => (safeJSON(localStorage.getItem(lsKey())) || []).includes?.(id);
let lesson = null;   // { l, tab タブの id, i 今の手順（steps.length = 完成）, seen 前に見たときの手順, box, html, tmr }
let lesson3d = false;   // 3D の練習の間（embed.js の lessonOn）
lessonOn = () => lesson3d || (!!lesson && lesson.l.id !== '3d' && !lesson.l.free && lsHere());
function startLesson(n) {
  stopLesson(); setTool('select'); const l = LESSONS[n]; if (!l.free) lsSheet(l); else { if ($('#new-dlg')) closeNewDialog(); try { localStorage.setItem(KJ_KEY + '.lesson', JSON.stringify(LS_KJ)); } catch { /* 前の内容から始まるだけ */ } }
  const box = document.createElement('section'); box.id = 'lesson'; box.setAttribute('aria-label', `練習 ${l.level}`); cv.parentElement.appendChild(box);
  lesson = { l, tab: l.free ? null : tabs[tabIdx].id, i: 0, seen: 0, marks: [undoStack.length], did: new Set(), box, html: '', tmr: setInterval(lessonTick, 300) }; lsTools();
  box.addEventListener('click', (ev) => {
    const k = ev.target.closest('[data-l]')?.dataset.l; if (!k) return;
    if (k === 'stop') { stopLesson(); return; } if (k === 'fold') { lesson.fold = !lesson.fold; lessonDraw(); return; }
    if (k === 'back') { const i = tabs.findIndex((t) => t.id === lesson.tab); if (i >= 0) switchTab(i); lessonTick(); return; }
    if (k === 'redo') { lessonReset(lesson.i); return; } if (k === 'prev') { lessonReset(lsPrev()); return; }
    if (k === 'next') startLesson(n + 1);
  });
  lessonTick();
}
// 練習の図面を、新しいタブに作る
function lsSheet(l) {
  if (isBlankDoc()) { useTabFor(`練習 ${l.level}`); renderTabs(); } else newTab(`練習 ${l.level}`);
  // 図枠の中で始める。描いてある物は、まず原点のそばに作ってから、寸法ごと枠の中へずらす（図枠の左下が原点のまま）
  const [size, scale, name, x, y] = l.sheet; doc = newDoc(); lsTitle = `練習 ${l.level}`;
  if (l.setup) {
    l.setup(); solveAll(); const o = addPt(0, 0); Object.assign(PT(o), { fixed: true, user: true, corner: true }); for (const t of ['ents', 'cons']) doc[t] = JSON.parse(JSON.stringify(doc[t]).replaceAll('"O"', `"${o}"`));
    for (const p in doc.pts) if (p !== 'O') { doc.pts[p].x += x; doc.pts[p].y += y; } solveAll();
  }
  buildSheet({ size, scale, fields: { title: lsTitle, name, date: todayStr() } }); cleanup();
  undoStack.length = redoStack.length = 0; sel.clear(); reanalyze(); renderLayers(); autosave(); lsView(l);
  if (innerWidth <= 640) $('#palette').classList.add('collapsed');   // スマホでは、右の欄が図面を隠すので閉じる
}
// やり直し: 手順ごとに、始めたときの「元に戻す」の数を marks に覚えておき、そこまで戻す
const lsPrev = () => lesson.marks.slice(0, lesson.i).findLastIndex((m) => m < lesson.marks[lesson.i]);   // 1 つ前の手順（一度に済んだ手順は飛ばす）。なければ -1
const lsDirty = () => undoStack.length > lesson.marks[lesson.i] || tool.name !== 'select' || !!sel.size || !!$('#new-dlg');
function lessonReset(i) {
  const to = lesson.marks[i]; if (to === undefined) return; for (const k of lesson.did) if (k >= i) lesson.did.delete(k);
  if ($('#new-dlg')) closeNewDialog(); setTool('select'); while (undoStack.length > to) undo(); sel.clear(); lsTools();
  lesson.seen = -1; lessonTick(); lessonTick(); cv.focus();
}
// 道具の選び方も、練習の始めの状態に
function lsTools() {
  if (settings.construction) { settings.construction = false; saveSettings(); updateRibbon(); }
  if (lesson.l.id === 'k1') { ktPick = null; ktCab = 'c1'; }   // 記号を選ぶ所から練習する
}
// 図枠の全体を見せる。スマホでは小さすぎるので、描く所に寄せる
function lsView(l) { fitView(); if (innerWidth <= 640) { const k = l.id[0] === 'k', f = k ? 2.4 : 1.35; if (view.s < f) { view.s = f; if (k) { view.cx = 120; view.cy = 130; } else { view.cx = 105; view.cy = 140; } redraw(); } } }
function stopLesson() { if (!lesson) return; if (lsKjOn() && kjBox) kjClose(); clearInterval(lesson.tmr); lesson.box.remove(); lesson = null; lessonGlow(null); redraw(); }
const lsHere = () => !lesson.tab || tabs[tabIdx].id === lesson.tab;
// 最初の「できていない手順」。全部できていれば -1
function lsNow(steps, did) { const m = lessonModel(); return steps.findIndex((x, k) => { if (did.has(k)) return false; const ok = x.ok(m); if (ok && x.once) did.add(k); return !ok; }); }
function lessonTick() {
  const s = lesson; if (!s) return; if (s.tab && !tabs.some((t) => t.id === s.tab)) { stopLesson(); return; }
  const over = !!kjBox && !!s.l.free, home = over ? document.body : cv.parentElement; if (s.box.parentElement !== home) home.appendChild(s.box); s.box.classList.toggle('over', over);   // 「錠の交換」の画面では、その上に出す
  if (lsHere()) {
    let i; try { i = lsNow(s.l.steps, s.did); } catch (e) { console.error(e); return; }
    if (i < 0) i = s.l.steps.length;
    if (i !== s.seen) s.at = undoStack.length;   // 手順が変わったときの数
    s.marks[s.i] = Math.min(s.marks[s.i], undoStack.length);
    if (i !== s.i && i === s.seen) {   // 2 回続けて同じときだけ進める（ドラッグの途中で行き来しないように）
      const up = i > s.i; if (up) for (let n = s.i + 1; n <= i; n++) s.marks[n] = s.at; s.i = i; if (up) { s.fold = false; s.box.classList.remove('hit'); void s.box.offsetWidth; s.box.classList.add('hit'); }
      if (i === s.l.steps.length && !lessonDone(s.l.id)) try { localStorage.setItem(lsKey(), JSON.stringify([...LESSONS.map((x) => x.id).filter(lessonDone), s.l.id])); } catch { /* 印が残らないだけ */ }
    }
    s.seen = i;
  }
  lessonDraw();
}
function lessonDraw() {
  const s = lesson, st = s.l.steps, here = lsHere(), end = s.i >= st.length, x = st[s.i], G1 = here && !end ? lessonGuide() : null; s.say = G1?.say; s.cur = G1?.cur;
  const head = `<header><b>練習：${s.l.level}</b><span>${end ? '完成' : `${s.i + 1} / ${st.length}`}</span><button data-l="fold" aria-label="${s.fold ? '広げる' : 'たたむ'}">${s.fold ? '▲' : '▼'}</button><button data-l="stop" aria-label="練習をやめる" title="練習をやめる（図面は残ります）">×</button></header>`;
  const n = LESSONS.indexOf(s.l), lsBack = (redo) => s.l.free ? '' : `<div class="ls-undo">${redo ? `<button data-l="redo"${lsDirty() ? '' : ' disabled'} title="今の手順だけを、始めからやり直します">↶ この手順をやり直す</button>` : ''}<button data-l="prev"${lsPrev() < 0 ? ' disabled' : ''} title="1 つ前の手順を、始めからやり直します">前の手順へ</button></div>`;
  const html = head + (s.fold ? '' : `<div class="ls-bar"><i style="width:${(s.i / st.length) * 100}%"></i></div>` + (!here ? '<p>別のタブを開いています。</p><button class="go" data-l="back">練習のタブに戻る</button>'
    : end ? `<h4>できました！</h4><p>${s.l.end}</p>${LESSONS[n + 1] ? `<button class="go" data-l="next">次は「${LESSONS[n + 1].level}」へ</button>` : ''}${lsBack(false)}`
      : `<div class="ls-b"><div><h4>${x.t}</h4><p class="ls-d">${typeof x.d === 'function' ? x.d(lessonModel()) : x.d}</p>${s.say ? `<p class="ls-now"><b>いま</b>${escHtml(s.say)}</p>` : ''}</div>${s.l.goal ? lessonGoal(s.l.goal) : ''}</div>${lsBack(true)}`));
  if (html !== s.html) { s.html = html; s.box.innerHTML = html; }
  lessonGlow(G1?.icon, G1?.el); lessonPlace(); redraw();
}
// 左の欄（おすすめ配置など）が出ている間は、その右へよける
function lessonPlace() { const p = $('#tidy-opts') || $('#kt-bar'), w = p && innerWidth > 900 ? p.offsetLeft + p.offsetWidth + 8 : 0; lesson.box.style.left = w ? `${w}px` : '';
  // 触る所が欄の下に隠れるときは、欄を上と下で入れ替える
  const c = lesson.cur, b = lesson.box; if (b.classList.contains('over')) {
    const g = $('#kokan .ls-glow')?.getBoundingClientRect(), w = b.offsetWidth, h = b.offsetHeight, hit = (top) => g.left < b.offsetLeft + w + 8 && g.right > b.offsetLeft - 8 && g.top < top + h + 8 && g.bottom > top - 8; if (g && !lesson.fold) b.classList.toggle('up', hit(innerHeight - 14 - h) && !hit(104)); return;
  }
  if (!c || lesson.fold) return; const q = lsScr(c), at = q[1] ? { x: (q[0].x + q[1].x) / 2, y: (q[0].y + q[1].y) / 2 } : q[0];
  const hit = (top) => at.x > b.offsetLeft - 16 && at.x < b.offsetLeft + b.offsetWidth + 16 && at.y > top - 16 && at.y < top + b.offsetHeight + 16;
  b.classList.toggle('up', hit(cv.clientHeight - 48 - b.offsetHeight) && !hit(46)); }
// できあがりの見本
const lessonGoal = (g) => `<figure><svg viewBox="-3 -3 ${g.W + 6} ${g.H + 6}" aria-hidden="true"><rect width="${g.W}" height="${g.H}" rx="${g.r}"/>${g.c.map(([x, y, d]) => `<circle cx="${x}" cy="${y}" r="${d / 2}"/>`).join('')}</svg><figcaption>できあがり</figcaption></figure>`;
// 次に触る所を決める。戻り値 { icon 光らせるアイコン, el 光らせる画面の部品, marks 図面に出す印, i 今の印, say 「いま」に出す文 }
function lessonGuide() {
  const x = lesson.l.steps[lesson.i]; let q; try { q = x.g(lessonModel()); } catch (e) { console.error(e); return {}; }
  const num = `数字の ${q.v} を入れて Enter`, name = (id) => $(`.rbtn[data-id="${id}"]`).getAttribute('aria-label');
  if (q.el || (q.say && !q.m)) return q;
  if (dimEdit) return { say: num };
  const icon = q.icon || (tool.name !== q.b ? q.b : null);
  if (icon) { const b = $(`.rbtn[data-id="${icon}"]`), off = b.classList.contains('off'); return { icon, say: off && !$('#rib-menu') ? `上の「${b.closest('.rgroup').dataset.group}」を押して、「${name(icon)}」を選ぶ` : `「${name(icon)}」を押す` }; }
  const i = q.i ?? tool.n ?? 0, c = q.m[i]; if (!c) return { say: q.v ? num : '' }; if (c.say) return { say: c.say };
  const p = lsScr(c), out = c.k === 's' ? false : c.k === 'l' ? Math.max(p[0].x, p[1].x) < 0 || Math.min(p[0].x, p[1].x) > W || Math.max(p[0].y, p[1].y) < 0 || Math.min(p[0].y, p[1].y) > H : p[0].x < 0 || p[0].x > W || p[0].y < 0 || p[0].y > H;
  if (out && !c.dx && !c.dy) return { icon: 'fit', say: '画面からはみ出しています。「全体表示」を押す' };
  return { marks: q.m.filter((t) => !t.say), cur: c, say: q.say || (c.dbl && c.w) ? q.say || `光っている「${c.t}」をダブルクリック` : 'sz'.includes(c.k) ? '薄い丸の辺りをクリック（だいたいで大丈夫）' : c.dbl ? `光っている ${c.n || '90'} の数字をダブルクリック` : `光っている「${c.t}」をクリック` };
}
// 印の画面の位置
function lsScr(c) {
  if (c.k === 's') return [{ x: W * c.a[0], y: H * c.a[1] }]; const m = c.w ? null : lessonModel(), at = c.w ? (p) => toS(p) : ([x, y]) => toS({ x: m.x0 + x, y: m.y1 - y });   // w = 図面の座標で決めた位置（系統図）
  if (c.k === 'l') return [at(c.w || c.a), at(c.w2 || c.b)]; const s = at(c.w || c.a); return c.dx || c.dy ? [{ x: Math.min(W - 60, Math.max(60, s.x + c.dx)), y: Math.min(H - 60, Math.max(30, s.y + c.dy)) }] : [s];
}
// 図面の上の印（render から呼ぶ）。これから触る所を番号順に全部見せ、今触る所だけはっきり出す。だいたいでよい場所は薄い点線の丸
function lessonMarks() {
  const s = lesson; if (!s || s.fold || !lsHere() || s.i >= s.l.steps.length || s.l.id === 'c' || s.l.free) return;
  const q = lessonGuide(); if (!q.marks) return; const done = q.marks.indexOf(q.cur), w = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0.6 + 0.4 * Math.sin(Date.now() / 190), all = q.marks.map((c, i) => [c, i]).slice(done);
  ctx.save(); ctx.lineCap = ctx.lineJoin = 'round'; ctx.textBaseline = 'middle';
  for (const [c, i] of all.reverse()) {   // 今の印がいちばん上
    const on = c === q.cur, zone = 'sz'.includes(c.k), p = lsScr(c), R = zone ? 24 : c.k === 'c' ? Math.max(9, c.r * view.s) : 9, f = on ? 1 : 0.5;
    const path = () => { ctx.beginPath(); if (c.k === 'l') { ctx.moveTo(p[0].x, p[0].y); ctx.lineTo(p[1].x, p[1].y); } else ctx.arc(p[0].x, p[0].y, R, 0, TAU); }, line = (a, lw) => { ctx.globalAlpha = a; ctx.lineWidth = lw; path(); ctx.stroke(); };
    ctx.strokeStyle = ctx.fillStyle = '#e8590c'; ctx.setLineDash([]);
    if (zone) { ctx.globalAlpha = 0.12 * f; path(); ctx.fill(); ctx.setLineDash([4, 5]); line(0.6 * f, 1); ctx.setLineDash([]); } else { if (on) line(0.1 + 0.2 * w, 8); line(on ? 1 : 0.4, 2); }
    let x = p[0].x + (zone ? 0 : R + 13), y = p[0].y; if (c.k === 'l') { const up = Math.abs(p[0].x - p[1].x) < 2; const g = up ? 0.3 : 0.75; x = p[0].x + (p[1].x - p[0].x) * g + (up ? 16 : 0); y = p[0].y + (p[1].y - p[0].y) * g + (up ? 0 : 18); }
    if (q.marks.length > 1) { ctx.globalAlpha = f; ctx.beginPath(); ctx.arc(x, y, 9, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; ctx.fillStyle = '#fff'; ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(i + 1, x, y + 0.5); x += 14; }
    if (!on && !zone) continue;   // 名前は今の所だけ。だいたいの場所には、いつも「おおよそ」と添える
    ctx.globalAlpha = on ? 1 : 0.75; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'left'; if (zone) x = p[0].x + R + 6; else if (c.k !== 'l' && q.marks.length > 1) { x = p[0].x - 4; y += 20; } ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.strokeText(c.t, x, y); ctx.fillStyle = '#b23c06'; ctx.fillText(c.t, x, y);
  }
  ctx.restore();
}
// アイコン（隠れているときは欄の名前、一覧を開いていればその行）か、画面の部品を光らせる
function lessonGlow(id, part) {
  const b = id && $(`.rbtn[data-id="${id}"]`), el = part || (b && (b.classList.contains('off') ? $(`#rib-menu [data-run="${id}"]`) || b.closest('.rgroup').querySelector('.rlabel') : b));
  document.querySelectorAll('.ls-glow').forEach((x) => { if (x !== el) x.classList.remove('ls-glow'); });
  if (el && !el.classList.contains('ls-glow')) { el.classList.add('ls-glow'); if (part) el.scrollIntoView({ block: el.closest('.tpl-list, #kokan') ? 'center' : 'nearest' }); }
}
