// ============================================================
// 自作エスカッション: 前の錠の穴を隠して、新しい錠の穴を開けた長方形の板を作る（「おすすめ」の「自作する」）
// ============================================================
// v = { W, H, ax 左の辺→新しい錠の軸, ay 下の辺→いちばん下の軸, ds 軸ごとの穴の径, tap 上下のねじ穴も, seat 座の径, r 角 R, sc ビスあり, edge ビスの辺からの距離, nx・ny ビスの横・縦の数, mid 縦 3 本のときの中段の高さ（下の辺から。null = 自動） }
const ownLow = (neu) => neu.y + Math.min(...neu.q.main.map((m) => m.y));
// ビスは板のまわりに並べる（四隅の間を等間隔に。横 1 列は左右の中央）。上の段から順に
function ownScrews(v) {
  if (!v.sc) return [];
  const nx = v.nx || 2, ny = v.ny || 2, e = v.edge, xs = nx === 1 ? [v.W / 2] : Array.from({ length: nx }, (_, i) => e + (v.W - 2 * e) * i / (nx - 1)), ys = Array.from({ length: ny }, (_, i) => v.H - e - (v.H - 2 * e) * i / (ny - 1));
  if (ny === 3 && v.midY !== undefined) ys[1] = v.midY;
  return ys.flatMap((y, j) => xs.filter((_, i) => j === 0 || j === ny - 1 || i === 0 || i === nx - 1).map((x) => [x, y]));
}
// 縦 3 本の中段の高さ: 数字を入れてあればそこ、なければ上下の中央。扉の穴か座に近いときは、いちばん近い空いた所へずらす
function ownMid(v, old, neu) {
  const half = v.H / 2; if (v.mid != null) return v.mid; if (v.ny !== 3 || !v.sc || !(v.H > 0)) return half;
  const base = ownScrewHits({ ...v, midY: -9999 }, old, neu), ok = (y) => ownScrewHits({ ...v, midY: y }, old, neu) === base;
  for (let d = 0; d <= half - v.edge - 15; d++) for (const y of d ? [half + d, half - d] : [half]) if (ok(y)) return y;
  return half;
}
const ownTip = (old, neu) => { const dir = Math.sign(neu.x - neu.tip) || 1; return { dir, tip: dir > 0 ? Math.max(neu.tip, old.tip) : Math.min(neu.tip, old.tip) }; };
const ownGap = (v, old, neu) => { const { dir, tip } = ownTip(old, neu), x0 = neu.x - v.ax; return dir > 0 ? x0 - tip : tip - x0 - v.W; };
const ownAxisName = (m) => (m.label ? m.label.replace(/（.*/, '') : 'シリンダー');
// 座（ハンドル・ノブの丸座）が載る軸。シリンダーは穴のまわりだけ
const ownSeats = (neu, v) => neu.q.main.filter((m) => /ハンドル|ノブ/.test(m.label || '')).map((m) => ({ x: neu.x, y: neu.y + m.y, r: v.seat / 2, m }));
function ownHoles(old, neu) {
  const at = (l, ms) => ms.flatMap((m) => lockDiscs(m, l.x, l.y + m.y));
  return { oldD: at(old, [...old.q.main, ...(old.q.holes || [])]), newD: at(neu, neu.q.main) };
}
// ちょうどよい大きさ: 穴のまわりに 8 mm、座のまわりに 3 mm。軸を左右の中央に置き、扉の先端に近すぎるときだけ片側を詰める
function ownAuto(old, neu, keep = {}) {
  const v = { r: 5, sc: true, nx: 2, ny: 2, mid: null, edge: 10, seat: neu.q.seat ?? 62, tap: false, ds: neu.q.main.map((m) => m.d || 0), ...keep }, { dir, tip } = ownTip(old, neu), { oldD, newD } = ownHoles(old, neu);
  const ds = [...[...oldD, ...newD].map((d) => ({ x: d.x, y: d.y, r: d.r + 8 })), ...ownSeats(neu, v).map((s) => ({ ...s, r: s.r + 3 }))], up5 = (x) => Math.ceil(x / 5 - 1e-6) * 5;
  const u = (d) => (d.x - neu.x) * dir, far = Math.max(...ds.map((d) => u(d) + d.r)), half = Math.max(far, ...ds.map((d) => d.r - u(d))), room = (neu.x - tip) * dir - 5;   // room = 先端の側に取れる幅
  v.W = up5(half * 2); let side = v.W / 2;
  if (side > room) { side = Math.max(5, Math.floor(room * 2) / 2); v.W = up5(side + far); }
  v.ax = dir > 0 ? side : v.W - side;
  const lo = Math.min(...ds.map((d) => d.y - d.r)), hi = Math.max(...ds.map((d) => d.y + d.r)), low = ownLow(neu);
  v.H = up5(hi - lo);
  for (let i = 0; ; i++) {   // ビスが穴や座にかかる間は、上下にのばす
    v.ay = Math.round((low - (hi + lo) / 2 + v.H / 2) * 2) / 2;
    if (i >= 20 || !ownScrewHits({ ...v, ny: 2 }, old, neu)) return v;   // 大きさは上下の段だけで決める
    v.H += 5;
  }
}
const ownScrewHits = (v, old, neu) => {
  const { oldD, newD } = ownHoles(old, neu), x0 = neu.x - v.ax, y0 = ownLow(neu) - v.ay;
  return ownScrews(v).filter(([x, y]) => [...oldD, ...newD, ...ownSeats(neu, v)].some((d) => Math.hypot(x0 + x - d.x, y0 + y - d.y) < d.r + 5)).length;
};
let ownNo = 0;   // 形の控え（templateShapes・plateShape）が前の寸法のものを返さないように、作るたびに別の id にして、前の控えは消す
function ownTemplate(v, old, neu) {
  for (const id of ['ownEsc' + ownNo, `ownEsc${ownNo}:plate`]) { tplPreviewCache.delete(id); plateCache.delete(id); }
  ownNo++;
  const y0 = v.ay - Math.min(...neu.q.main.map((m) => m.y)), features = neu.q.main.flatMap((m, i) => {
    const c = { x: v.ax, y: y0 + m.y }, l = [];
    if (v.ds[i] > 0) l.push({ type: 'circle', d: v.ds[i], ...c });
    if (m.pair) l.push({ type: m.tap && v.tap ? 'quad' : 'pair', p: m.pair.p, d: m.pair.d, dy: v.ds[i] / 2 + 8, ...c });
    if (m.eye) l.push({ type: 'eye', ...m.eye, ...c });
    return l;
  });
  const name = `自作エスカッション ${old.short}→${neu.short}`;
  return { id: 'ownEsc' + ownNo, kind: 'エスカッション', name, layer: name, outline: { type: 'rect', W: v.W, H: v.H }, cornerR: v.r, features, screws: v.sc, screwPos: v.sc ? ownScrews(v) : undefined,
    notes: [`${fmtNum(v.W)}×${fmtNum(v.H)}、扉の先端まで ${fmtNum(ownGap(v, old, neu), 1)}`] };
}
// 作れない・気をつける所。err があるときは図面に追加できない
function ownCheck(v, t, at, old, neu) {
  const err = [], care = [], { oldD, newD } = ownHoles(old, neu), x1 = at.x + v.W, y1 = at.y + v.H;
  if (![v.W, v.H, v.ax, v.ay, v.seat, v.r, v.edge, ...v.ds].every(Number.isFinite) || v.W <= 0 || v.H <= 0 || v.r < 0 || v.ds.some((d, i) => d < 0 || (neu.q.main[i].d && !d))) return { err: ['数字を正しく入れてください'], care };
  if (v.r * 2 >= Math.min(v.W, v.H)) err.push('角 R が板より大きい');
  if (v.sc && (v.edge < 3 || v.edge * 2 >= Math.min(v.W, v.H))) err.push('ビスの位置が板に合わない');
  if (v.sc && v.ny === 3 && !(v.midY > v.edge && v.midY < v.H - v.edge)) err.push('中段のビスが、上下のビスの間に入っていない');
  const sp = ownScrews(v); if (sp.some((a, i) => sp.some((b, j) => j > i && Math.hypot(a[0] - b[0], a[1] - b[1]) < 8))) err.push('ビスどうしが近すぎる');
  const cut = neu.q.main.flatMap((m, i) => lockDiscs({ ...m, d: v.ds[i] }, neu.x, neu.y + m.y).concat(m.tap && v.tap ? [-1, 1].map((k) => ({ x: neu.x, y: neu.y + m.y + k * m.tap / 2, r: m.pair.d / 2 })) : [])).filter((d) => d.r > 0);
  const inset = (d) => Math.min(d.x - d.r - at.x, x1 - d.x - d.r, d.y - d.r - at.y, y1 - d.y - d.r);
  if (cut.some((d) => inset(d) <= 0)) err.push('新しい錠の穴が板からはみ出す'); else if (cut.some((d) => inset(d) < 5)) care.push('穴から板の端までが 5 mm より狭い');
  if (err.length) return { err, care };
  const S = plateShape(t);
  let bare = false, seen = false;
  const hid = [...ownSeats(neu, v), ...newD.map((d) => ({ ...d, r: d.r + 1 }))];
  for (const d of oldD) for (const k of d.r ? [1, 0.6, 0] : [0]) for (let i = 0; i < (k ? 48 : 1); i++) {
    const a = i * Math.PI / 24, p = { x: d.x + d.r * k * Math.cos(a), y: d.y + d.r * k * Math.sin(a) }, c = S.at({ x: p.x - at.x, y: p.y - at.y });
    if (c === 'out') bare = true; else if (c === 'hole' && !hid.some((h) => Math.hypot(p.x - h.x, p.y - h.y) <= h.r)) seen = true;
  }
  if (bare) care.unshift('前の錠の穴が板からはみ出して見える');
  if (seen) care.push('前の錠の穴が、板の穴から少し見える');
  if (ownGap(v, old, neu) < -0.01) care.unshift('板が扉の先端からはみ出す');
  if (ownSeats(neu, v).some((s) => inset(s) < 0)) care.push(`座 φ${fmtNum(v.seat)} が板からはみ出す`);
  const n = ownScrewHits(v, old, neu); if (n) care.push(`ビス ${n} 本が、扉の穴か座に近い`);
  if (neu.q.holes) care.push(`${neu.short} は扉だけに開ける穴がほかに ${neu.q.holes.length} か所。板にも要るか確かめる`);
  if (neu.q.main.some((m) => m.pill && m.d)) care.push('サムターン側は穴の形が違う（長穴）');
  return { err, care };
}
// 入力欄。cb() = 数字が変わったあと（仮表示の描き直し）
function ownForm(host, st, old, neu, cb) {
  const v = st.v, num = (k, label, val, min = 0) => `<label class="own-n"><span>${label}</span><input type="number" step="any" min="${min}" data-n="${k}" value="${fmtNum(val)}"></label>`;
  const low = neu.q.main.reduce((a, m) => (m.y < a.y ? m : a)), hasTap = neu.q.main.some((m) => m.tap);
  host.innerHTML = `<div class="own-g">
    ${num('W', '幅', v.W)}${num('H', '高さ', v.H)}
    ${num('gap', '扉の先端まで', ownGap(v, old, neu), '')}${num('ay', `下端〜${escHtml(ownAxisName(low))}芯`, v.ay)}
    ${neu.q.main.map((m, i) => (m.d ? num('d' + i, `${escHtml(ownAxisName(m))} φ`, v.ds[i]) : '')).join('')}
    ${ownSeats(neu, v).length ? num('seat', '座 φ（参考）', v.seat) : ''}${num('r', '角 R', v.r)}${num('edge', 'ビス 辺から', v.edge)}${v.sc && v.ny === 3 ? num('mid', 'ビス 中段の高さ', ownMid(v, old, neu)) : ''}</div>
    <label><input type="checkbox" data-c="sc" ${v.sc ? 'checked' : ''}>M4 皿ビス</label>
    <div class="own-k"><span>ビスの数</span>横 <select data-k="nx" aria-label="ビスの横の数">${[1, 2, 3, 4].map((n) => `<option ${n === v.nx ? 'selected' : ''}>${n}</option>`).join('')}</select> × 縦 <select data-k="ny" aria-label="ビスの縦の数">${[2, 3, 4, 5, 6].map((n) => `<option ${n === v.ny ? 'selected' : ''}>${n}</option>`).join('')}</select><b></b></div>
    ${hasTap ? `<label><input type="checkbox" data-c="tap" ${v.tap ? 'checked' : ''}>ハンドルの上下にもねじの穴を開ける</label>` : ''}
    <div class="own-s"></div><button class="own-auto">自動の寸法に戻す</button>`;
  const show = (skip) => {
    v.midY = ownMid(v, old, neu); const mid = host.querySelector('[data-n="mid"]'); if (mid && skip !== 'mid') mid.value = fmtNum(v.midY);
    host.querySelectorAll('[data-k]').forEach((s) => { s.disabled = !v.sc; }); host.querySelector('.own-k b').textContent = v.sc ? `計 ${ownScrews(v).length} 本` : 'なし';
    const val = { W: v.W, H: v.H, gap: ownGap(v, old, neu), ay: v.ay };
    for (const k in val) if (k !== skip) host.querySelector(`[data-n="${k}"]`).value = fmtNum(val[k]);
    host.querySelector('[data-n="edge"]').disabled = !v.sc;
    st.t = ownTemplate(v, old, neu); st.at = { x: neu.x - v.ax, y: ownLow(neu) - v.ay }; st.res = ownCheck(v, st.t, st.at, old, neu);
    const { err, care } = st.res, s = host.querySelector('.own-s');
    s.innerHTML = [...err.map((x) => `<div class="bad">${escHtml(x)}</div>`), ...care.map((x) => `<div class="warn">${escHtml(x)}</div>`)].join('') || '<div class="ok">前の錠の穴は、板と座ですべて隠れます</div>';
    cb();
  };
  host.querySelectorAll('[data-n]').forEach((i) => i.addEventListener('input', () => {
    const k = i.dataset.n, x = i.value.trim() === '' ? NaN : +i.value, ok = Number.isFinite(x), { dir, tip } = ownTip(old, neu);
    if (ok && k === 'W') { v.ax += (x - v.W) / 2; v.W = x; }          // 幅・高さは、中央を変えずに両側へ
    else if (ok && k === 'H') { v.ay += (x - v.H) / 2; v.H = x; }
    else if (ok && k === 'gap') v.ax = dir > 0 ? neu.x - tip - x : neu.x - tip + x + v.W;
    else if (k[0] === 'd') v.ds[+k.slice(1)] = x;
    else if (ok) v[k] = x;
    if (!ok) { st.res = { err: ['数字を正しく入れてください'], care: [] }; host.querySelector('.own-s').innerHTML = '<div class="bad">数字を正しく入れてください</div>'; cb(); return; }
    show(k);
  }));
  host.querySelectorAll('[data-c]').forEach((i) => i.addEventListener('change', () => { v[i.dataset.c] = i.checked; ownForm(host, st, old, neu, cb); }));
  host.querySelectorAll('[data-k]').forEach((i) => i.addEventListener('change', () => { v[i.dataset.k] = +i.value; v.mid = null; const k = i.dataset.k; ownForm(host, st, old, neu, cb); host.querySelector(`[data-k="${k}"]`).focus(); }));
  host.querySelector('.own-auto').addEventListener('click', () => { st.v = ownAuto(old, neu, { nx: v.nx, ny: v.ny, sc: v.sc }); ownForm(host, st, old, neu, cb); });
  show();
}
