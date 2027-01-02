// 扉の開く向き。上から見た図（平面図）を押して選ぶ。
// 「右勝手・左勝手」はメーカーで見方が違うので、言葉では持たず、室外に立って見た形を印（コード）で持つ。
//   例: 'k-lo' = 片開き（k）、吊元は左（l）、室外へ開く（o）。左右はいつも「室外から見て」。
// コードの頭の文字は開き方ごとに変えてある。開き方を変えたとき、前の向きが別の意味で残らないようにするため。
// 図は 150×88。上が室内、下が室外（室外に立つ人から見た左右が、図の左右と同じになる）。

const LR = { l: '左', r: '右' }, IO = { o: '室外', i: '室内' };
const four = (p, text, draw) => ['o', 'i'].flatMap((io) => ['l', 'r'].map((s) => ({ v: `${p}-${s}${io}`, text: `室外から見て、${text(LR[s], IO[io], LR[s === 'l' ? 'r' : 'l'])}`, draw: draw(s === 'r', io === 'o') })));

// ---- 図の部品。['rect', x, y, w, h, 種類] ['line', x1, y1, x2, y2, 種類] ['arc', cx, cy, r, 始, 終（度）, 種類] ['text', x, y, 文字] ['tri', x, y, 向き（度）]
const T = 8;                                             // 壁の厚み
const flipX = (l) => l.map((p) => {                      // 左の図を裏返して右の図にする
  const [k, ...a] = p, X = (x) => 150 - x;
  if (k === 'rect') return [k, X(a[0] + a[2]), a[1], a[2], a[3], a[4]];
  if (k === 'line') return [k, X(a[0]), a[1], X(a[2]), a[3], a[4]];
  if (k === 'arc') return [k, X(a[0]), a[1], a[2], 180 - a[4], 180 - a[3], a[5]];
  if (k === 'tri') return [k, X(a[0]), a[1], 180 - a[2]];
  return [k, X(a[0]), a[1], a[2]];
});
const walls = (y, x1, x2) => [['rect', 0, 0, 150, y, 'room'], ['rect', 18, y, x1 - 18, T, 'wall'], ['rect', x2, y, 132 - x2, T, 'wall']];
// 開き戸 1 枚。x = 吊元、w = 幅、d = 1（右へ閉じる）/ -1、out = 室外へ開く、sub = あとから開く扉
function leaf(x, y, w, d, out, sub) {
  const e = out ? y + T : y, s = out ? 1 : -1;
  const a0 = d > 0 ? 0 : 180, a1 = out ? 90 : d > 0 ? -90 : 270;
  return [['line', x, e, x + d * w, e, 'ghost'], ['arc', x, e, w, Math.min(a0, a1), Math.max(a0, a1), sub ? 'ghost' : 'move'],
    ['rect', d > 0 ? x : x - 4, out ? e : e - w, 4, w, sub ? 'sub' : 'door'], ...(sub ? [] : [['tri', x + d * 5, e + s * w, d > 0 ? 180 : 0]]), ['dot', x, e]];
}
const yOf = (out) => (out ? 20 : 60);
const side = (l, right) => (right ? flipX(l) : l);
const arrow = (x1, x2, y) => [['line', x1, y, x2, y, 'move'], ['tri', x2, y, x2 > x1 ? 0 : 180]];

const single = (right, out) => side([...walls(yOf(out), 50, 100), ...leaf(50, yOf(out), 50, 1, out)], right);
const oyako = (right, out) => side([...walls(yOf(out), 46, 104), ...leaf(46, yOf(out), 40, 1, out), ...leaf(104, yOf(out), 18, -1, out, true), ['text', 60, out ? 44 : 48, '親'], ['text', 110, out ? 40 : 52, '子']], right);
const both = (right, out) => side([...walls(yOf(out), 37, 113), ...leaf(37, yOf(out), 38, 1, out), ...leaf(113, yOf(out), 38, -1, out, true), ['text', 51, out ? 44 : 48, '先']], right);
const fold = (right, out) => { const y = yOf(out), e = out ? y + T : y, s = out ? 1 : -1; return side([...walls(y, 50, 100), ['line', 50, e, 100, e, 'ghost'], ['line', 51, e, 59, e + s * 25, 'door'], ['line', 59, e + s * 25, 67, e, 'door'], ['dot', 50, e], ...arrow(98, 74, e + s * 12)], right); };
const slide = (right, out) => side([...walls(40, 66, 110), ['rect', 20, out ? 50 : 33, 46, 5, 'open'], ['rect', 65, out ? 50 : 33, 47, 5, 'door'], ...arrow(104, 72, out ? 64 : 24)], right);
const pocket = (right) => side([['rect', 0, 0, 150, 40, 'room'], ['rect', 18, 40, 48, 2, 'wall'], ['rect', 18, 46, 48, 2, 'wall'], ['rect', 110, 40, 22, T, 'wall'], ['rect', 21, 42.5, 44, 3, 'open'], ['rect', 65, 42, 45, 4, 'door'], ...arrow(104, 72, 62)], right);
const pair = (right) => side([...walls(40, 37, 113), ['rect', 37, 45, 41, 4, 'door'], ['rect', 72, 39, 41, 4, 'door'], ...arrow(44, 70, 60), ...arrow(106, 80, 28)], right);
const auto = (right) => side([...walls(40, 66, 110), ['rect', 20, 50, 46, 5, 'open'], ['rect', 65, 50, 47, 5, 'door'], ...arrow(104, 72, 66)], right);
// 2 枚が左右に分かれて開く。引分けと、両側に開く自動ドア
const split = (out) => { const y = out ? 50 : 33, a = out ? 66 : 22; return [...walls(40, 47, 103), ['rect', 19, y, 28, 5, 'open'], ['rect', 103, y, 28, 5, 'open'], ['rect', 46, y, 28.5, 5, 'door'], ['rect', 75.5, y, 28.5, 5, 'door'], ...arrow(70, 52, a), ...arrow(80, 98, a)]; };

// text = 記録・報告書に出す言い方。選ぶ図の下には文字を付けない（図の中の室内・室外だけ。2026/12/30 利用者の希望）
export const SWINGS = {
  片開き: four('k', (s, o) => `吊元は${s}、${o}へ開く`, single),
  親子: four('o', (s, o) => `親扉は${s}（吊元も${s}）、${o}へ開く`, oyako),
  両開き: four('r', (s, o) => `先に開く扉は${s}、${o}へ開く`, both),
  折戸: four('f', (s, o) => `${s}へたたむ、${o}側に折れて出る`, fold),
  片引き: four('s', (s, o) => `${s}へ引いて開く、戸は壁の${o}側`, slide),
  引分け: ['o', 'i'].map((io) => ({ v: `w-${io}`, text: `左右に分かれて開く、戸は壁の${IO[io]}側`, draw: split(io === 'o') })),
  // 引込みは、新しく選ぶ一覧（app.js の OPEN_TYPES）にはない。前に引込みで保存した扉の表示と報告書のために残す
  引込み: ['l', 'r'].map((s) => ({ v: `p-${s}`, text: `室外から見て、${LR[s]}の壁の中へ引き込む`, draw: pocket(s === 'r') })),
  引違い: ['l', 'r'].map((s) => { const o = LR[s === 'l' ? 'r' : 'l']; return { v: `x-${s}`, text: `室外から見て、${LR[s]}の戸が室外側（手前）、${o}の戸が室内側`, draw: pair(s === 'r') }; }),
  自動ドア: [...['l', 'r'].map((s) => ({ v: `a-${s}`, text: `室外から見て、${LR[s]}へ開く`, draw: auto(s === 'r') })), { v: 'a-b', text: '左右に開く', draw: split(true) }],
};
export const swingList = (it) => (Object.hasOwn(SWINGS, it.openType) ? SWINGS[it.openType] : []);
export const swingOf = (it) => swingList(it).find((x) => x.v === it.swing);
export const swingText = (it) => swingOf(it)?.text || '';
// 変更後（施工後）の向き。newSwing に同じ印で持ち、空は「変更なし」。今の向きと同じ、または今の開き方にない印も「変更なし」とみなす。
// 返すのは { openType, swing } か null。返ったものは、そのまま swingOf・swingText・miwaName・miwaNote に渡せる
export const swingAfter = (it) => (it.newSwing && it.newSwing !== it.swing && swingList(it).some((x) => x.v === it.newSwing) ? { openType: it.openType, swing: it.newSwing } : null);

// 美和ロックの呼び方。公式の「当社の錠前の左右勝手の見方について」（www.miwa-lock.co.jp/info/pdf/info_LR.pdf、2026/12/30 確認）のとおり。
// そこに書いてある片開きと引違いだけ。ほかのメーカーは公式の資料で確かめられていないので、足さない
const MIWA_REV = 'FH・LHHF・MHHF・LSD・ALFH・AL5H・TEC・TEF・TED・M700';
export const miwaName = (it) => ({ 'k-lo': '外開き左勝手', 'k-ro': '外開き右勝手', 'k-li': '内開き左勝手', 'k-ri': '内開き右勝手', 'x-l': '左勝手', 'x-r': '右勝手' }[swingOf(it)?.v] || '');
// 開く側から見て決める品（MIWA_REV）は、内開きのとき左右が逆になる
export const miwaNote = (it) => ({ 'k-li': `${MIWA_REV} は「右勝手」`, 'k-ri': `${MIWA_REV} は「左勝手」` }[swingOf(it)?.v] || '');

// ---- 描く ----
const FILL = { room: '#e7f1e4', wall: '#868e96', door: '#1864ab', sub: '#74a9d8', open: '#d0e2f2' };
const LINE = { ghost: ['#adb5bd', 1, [3, 3]], move: ['#e8590c', 1.6, []], door: ['#1864ab', 4, []] };
const LABELS = [['text', 12, 9, '室内'], ['text', 12, 80, '室外']];
const rad = (d) => (d * Math.PI) / 180;
const triPts = ([, x, y, a]) => [0, 140, 220].map((d) => [x + 5 * Math.cos(rad(a + d)), y + 5 * Math.sin(rad(a + d))]);

export function swingSvg(o) {
  const n = (v) => +v.toFixed(2);
  const st = (k) => `stroke="${LINE[k][0]}" stroke-width="${LINE[k][1]}" ${LINE[k][2].length ? `stroke-dasharray="${LINE[k][2].join(' ')}"` : ''} fill="none"`;
  return `<svg viewBox="0 0 150 88" role="img" aria-label="${o.text}"><rect width="150" height="88" fill="#fff"/>${[...o.draw, ...LABELS].map((p) => {
    const [k, a, b, c, d, e, f] = p;
    if (k === 'rect') return `<rect x="${n(a)}" y="${b}" width="${n(c)}" height="${d}" fill="${FILL[e]}"/>`;
    if (k === 'line') return `<path d="M${a} ${b}L${c} ${d}" stroke-linecap="${e === 'door' ? 'round' : 'butt'}" ${st(e)}/>`;
    if (k === 'arc') return `<path d="M${n(a + c * Math.cos(rad(d)))} ${n(b + c * Math.sin(rad(d)))}A${c} ${c} 0 0 1 ${n(a + c * Math.cos(rad(e)))} ${n(b + c * Math.sin(rad(e)))}" ${st(f)}/>`;
    if (k === 'tri') return `<path d="M${triPts(p).map((q) => q.map(n).join(' ')).join('L')}Z" fill="#e8590c"/>`;
    if (k === 'dot') return `<circle cx="${a}" cy="${b}" r="3" fill="#212529"/>`;
    return `<text x="${a}" y="${b}" font-size="9" font-weight="600" text-anchor="middle" dominant-baseline="central" fill="#343a40">${c}</text>`;
  }).join('')}</svg>`;
}
// 報告書 PDF 用。幅 w に合わせて描く（高さは w × 88 / 150）
export function drawSwing(ctx, o, x, y, w, fontOf) {
  ctx.save();
  ctx.translate(x, y); ctx.scale(w / 150, w / 150);
  ctx.beginPath(); ctx.rect(0, 0, 150, 88); ctx.clip();
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 150, 88);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const stroke = (k) => { [ctx.strokeStyle, ctx.lineWidth] = LINE[k]; ctx.setLineDash(LINE[k][2]); ctx.lineCap = k === 'door' ? 'round' : 'butt'; ctx.stroke(); };
  for (const p of [...o.draw, ...LABELS]) {
    const [k, a, b, c, d, e, f] = p;
    ctx.beginPath();
    if (k === 'rect') { ctx.fillStyle = FILL[e]; ctx.fillRect(a, b, c, d); }
    else if (k === 'line') { ctx.moveTo(a, b); ctx.lineTo(c, d); stroke(e); }
    else if (k === 'arc') { ctx.arc(a, b, c, rad(d), rad(e)); stroke(f); }
    else if (k === 'tri') { triPts(p).forEach((q) => ctx.lineTo(...q)); ctx.fillStyle = '#e8590c'; ctx.fill(); }
    else if (k === 'dot') { ctx.arc(a, b, 3, 0, 7); ctx.fillStyle = '#212529'; ctx.fill(); }
    else { ctx.font = fontOf(a === 12 ? 11 : 9, true); ctx.fillStyle = '#343a40'; ctx.fillText(c, a, b); }
  }
  ctx.restore();
}
