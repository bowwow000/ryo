// ============================================================
// おすすめエスカッション: 位置を合わせた 2 つの錠ケース（前の錠 → 新しい錠）から、合いそうな品を並べる
// ============================================================
// 図面の中の錠ケース（テンプレートで入れたもの）を探す。レイヤー名で品を、円・円弧の並びで今の位置を見つける
function findLocks() {
  const out = [];
  for (const l of doc.layers) {
    if (l.visible === false) continue;
    const t = lockTplOf(l); if (!t) continue;
    let q = t.lock; const ents = Object.values(doc.ents).filter((e) => e.layer === l.id && !e.cons);
    const tl = caseTol(l.name); let best;
    if (t.read) ({ best, q } = readFind(ents, q)); else best = caseMatch(ents, q, tl).best;
    if (!best) continue;
    // 扉の先端: 横から見たフロント（高さ H の縦線が厚み T の間隔で 2 本）の、軸から遠い方
    let tip = best.tip ?? null;
    if (tip === null) {
      const up = ents.filter((e) => e.type === 'line' && Math.abs(PT(e.a).x - PT(e.b).x) < 0.01 && Math.abs(Math.abs(PT(e.a).y - PT(e.b).y) - q.front.H) < tl).map((e) => PT(e.a).x);
      for (const a of up) for (const b of up) if (Math.abs(Math.abs(a - b) - q.front.T) < tl * 0.4) { const far = Math.abs(a - best.x) > Math.abs(b - best.x) ? a : b; if (tip === null || Math.abs(far - best.x) < Math.abs(tip - best.x)) tip = far; }
    }
    if (tip === null) tip = best.x - q.bs;
    else if (best.tip !== undefined && Math.abs(Math.abs(best.x - tip) - q.bs) > 0.5) q = { ...q, bs: +Math.abs(best.x - tip).toFixed(1) };   // 取り込んだ図のバックセット
    if (!t.read && q.sets) { const bs = Math.abs(best.x - tip), v = q.sets.find((s) => Math.abs(s[0] - bs) < 0.5); if (v && v[0] !== q.bs) q = caseVariant(t, v[0]).lock; }   // バックセット違いは、その奥行き・デッドの出・トロヨケの深さで
    out.push({ id: l.id, layer: l.name, t, q, x: best.x, y: best.y, tip, short: l.name.replace(/^(MIWA|GOAL) /, '').replace(/ ケース/, '') });
  }
  return out;
}
// 自分で登録した錠ケース（レイヤー名に「(自作」。取り込んだ DXF など）は、描き方の小さな違いを許す
const CASE_MY_TOL = 0.3;
const caseTol = (name) => (/\(自作/.test(name) ? CASE_MY_TOL : 0.05);
// 選んだ図形から、合いそうな錠ケースを探す（よく合う順）。登録（my-tpl.js）とキレイ（tidy.js）で使う
//   穴のほかに、フロント（横から見た厚み・正面の幅）・ストライク・ケースの奥行きも比べる。best.tip があれば、フロントの大きさと高さも合っている
function caseGuess(ents) {
  if (!ents.some((e) => isCirc(e))) return [];
  const edges = caseEdges(ents);
  return CASE_TPL.map((t) => ({ t, ...caseMatch(ents, t.lock, CASE_MY_TOL, edges) })).filter((h) => h.best && (h.best.n >= Math.min(2, h.of) || h.best.fit >= 5))
    .sort((a, b) => b.best.fit + 8 * b.best.n / b.of - a.best.fit - 8 * a.best.n / a.of || b.best.n - a.best.n);
}
// 縦の線 { x, 下端, 上端 }
const caseEdges = (ents) => ents.filter((e) => e.type === 'line' && Math.abs(PT(e.a).x - PT(e.b).x) < 0.05 && Math.abs(PT(e.a).y - PT(e.b).y) > 5).map((e) => ({ x: PT(e.a).x, y0: Math.min(PT(e.a).y, PT(e.b).y), y1: Math.max(PT(e.a).y, PT(e.b).y) }));
// 錠の軸が x・下端が y のとき、フロント・ストライク・ケースの外形がどれだけ合うか。{ fit, tip }（フロントがなければ fit = 0）
function caseFit(ed, q, x, y) {
  const F = q.front, k = q.strike; let tip = null;
  const side = ed.filter((a) => Math.abs(a.y0 - y) < 0.5 && Math.abs(a.y1 - y - F.H) < 0.5);
  for (const a of side) for (const b of side) if (Math.abs(b.x - a.x - F.T) < 0.12) { const far = Math.abs(a.x - x) > Math.abs(b.x - x) ? a.x : b.x; if (tip === null || Math.abs(far - x) < Math.abs(tip - x)) tip = far; }
  if (tip === null) return { fit: 0 };
  const dir = Math.sign(x - tip) || 1, bs = Math.abs(x - tip), set = (q.sets || [[q.bs, q.bs + q.back]]).find((v) => Math.abs(v[0] - bs) < 1), out = ed.filter((a) => (tip - a.x) * dir > 1);
  const pair = (w, h, m) => out.some((a) => out.some((b) => Math.abs(b.x - a.x - w) < 0.6 && [a, b].every((v) => Math.abs((v.y0 + v.y1) / 2 - m) < 1 && v.y1 - v.y0 > h * 0.7 && v.y1 - v.y0 < h + 0.6)));
  let fit = 3, st = false; if (set) fit += 1;
  if (pair(F.W, F.H, y + F.H / 2)) fit += 2;
  if (k && pair(k.l + k.r, k.H, y + F.H - k.down - k.H / 2)) { fit += 2; st = true; }
  if (set && ed.some((a) => Math.abs((a.x - tip) * dir - set[1]) < 0.6 && Math.min(a.y1, y + q.case.y1) - Math.max(a.y0, y + q.case.y0) > (q.case.y1 - q.case.y0) * 0.7)) fit += 2;
  // デッド・ラッチの先: 出の位置に、その高さの縦線があるか（フロントが同じ錠どうしを見分ける）
  if (q.bolts?.length) fit += 2 * q.bolts.filter((b) => out.some((a) => Math.abs((tip - a.x) * dir - b.out) < 1.5 && Math.abs((a.y0 + a.y1) / 2 - y - b.y) < 2 && a.y1 - a.y0 > b.h * 0.6 && a.y1 - a.y0 < b.h + 2)).length / q.bolts.length;
  return { fit, tip, st };
}
// 図形の円が、錠ケースの穴（ハンドル・シリンダーなど）といくつ重なるか。best = 錠の下端・軸の位置、n = 合った穴の数、of = 穴の数
//   取り込んだ図面（許す差が大きいとき）は、外形も合う位置を先にする（鍵穴の小さい円などを、ほかの穴と間違えないように）
function caseMatch(ents, q, tol, edges = tol > 0.1 ? caseEdges(ents) : null, rings = null) {
  const round = ents.filter((e) => isCirc(e)).map((e) => ({ x: PT(e.c).x, y: PT(e.c).y, r: radius(e) }));
  const want = rings || [...q.main, ...(q.holes || [])].flatMap((m) => lockDiscs(m, 0, m.y).filter((d) => !d.soft));
  let best = null;
  for (const w of want) for (const c of round) {
    if (Math.abs(c.r - w.r) > tol) continue;
    const x = c.x - w.x, y = c.y - w.y, n = want.filter((v) => round.some((d) => Math.abs(d.r - v.r) < tol && Math.hypot(d.x - v.x - x, d.y - v.y - y) < tol)).length;
    const f = edges ? caseFit(edges, q, x, y) : { fit: 0 };
    if (!best || f.fit > best.fit || (f.fit === best.fit && n > best.n)) best = { x, y, n, ...f };
  }
  return { best, of: want.length };
}
// 扉の穴 1 つを、円の集まりで表す（soft: 図の円とは一致しない、覆えたかを見るためだけの点）
function lockDiscs(m, x, y) {
  const s = [], add = (dx, dy, r, soft) => s.push({ x: x + (m.dx || 0) + dx, y: y + dy, r, soft });
  if (m.d) add(0, 0, m.d / 2);
  if (m.pair) for (const k of [-1, 1]) add(k * m.pair.p / 2, 0, m.pair.d / 2);
  if (m.vpair) { add(0, m.vpair.up, m.vpair.d / 2); add(0, -m.vpair.dn, m.vpair.d / 2); }
  if (m.eye) { add(0, 0, m.eye.d / 2); for (const k of [-1, 1]) add(k * m.eye.p / 2, 0, m.eye.r); }
  if (m.pill) for (const k of [-1, 1]) add(0, k * (m.pill.h - m.pill.w) / 2, m.pill.w / 2);
  if (m.dia) { const r = 5, p = m.dia / 2 - r; add(0, 0, p * Math.SQRT1_2 + r, true); for (const k of [-1, 1]) { add(k * p, 0, r, true); add(0, k * p, r, true); } }   // 45° に傾けた四角
  if (m.rect) { for (const a of [-1, 0, 1]) for (const b of [0, 0.5, 1]) add(a * m.rect.w / 2, b * m.rect.h, 0, true); if (m.rect.notch) add(0, m.rect.notch.up, m.rect.notch.r); }
  return s;
}
// 小判座を、縦に並べた円の集まりで表す（x, y = ハンドルの軸）
const pillSeat = (q, x, y) => { const s = q.seatPill, r = s && s.w / 2, out = []; if (s) for (let h = r - s.dn; h <= s.up - r + 1e-6; h += 2.5) out.push({ x, y: y + h, r }); return out; };
// 板の形: 外形の中か、板のある所かを、線との交わりの数で調べる
const plateCache = new Map();
function plateShape(t) {
  if (plateCache.has(t.id)) return plateCache.get(t.id);
  const segs = [], poly = (ps) => { for (let i = 1; i < ps.length; i++) segs.push([ps[i - 1], ps[i]]); }, curve = (g, sw, n) => Array.from({ length: n + 1 }, (_, i) => G.add(g.c, G.polar(g.r, g.a0 + sw * i / n)));
  const sh = templateShapes({ ...t, id: t.id + ':plate', rim: null, outline: { ...t.outline, rim: null } });
  for (const g of sh) { if (g.t === 'l') poly([g.a, g.b]); else if (g.t === 'c') poly(curve({ ...g, a0: 0 }, Math.PI * 2, 48)); else poly(curve(g, G.wrap2pi(g.a1 - g.a0), 12)); }
  const xs = segs.flat().map((p) => p.x), ys = segs.flat().map((p) => p.y);
  const at = (p) => {   // 'out' = 板の外 / 'hole' = 板の穴の中 / 'plate' = 板
    const y = p.y + 1.234e-5; let l = 0, r = 0;
    for (const [a, b] of segs) if ((a.y > y) !== (b.y > y)) { if (a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y) > p.x) r++; else l++; }
    return !l || !r ? 'out' : r % 2 ? 'plate' : 'hole';
  };
  const s = { sh, at, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys), screws: sh.filter((g) => g.t === 'c' && g.r <= 3.25).map((g) => g.c) };
  plateCache.set(t.id, s); return s;
}
// 板の穴を、大きい穴（big）と、ねじ用の小穴（aux）に分ける。src = もとの穴。切り欠きが中央とつながった穴（EAL19 など）や小穴の組も、丸穴と同じに調べられる
//   arm: 中央の丸から出た腕 { L 端から端, v 縦もある }（この中ならどこでもねじが通る）
function plateHoles(t) {
  const out = [], put = (src, d, x, y, o) => out.push({ type: 'circle', src, d, x, y, ...o });
  for (const f of t.features || []) {
    if (f.type === 'circle') put(f, f.d, f.x, f.y, { big: f.d >= 13 });
    else if (f.type === 'lever') { put(f, f.d, f.x, f.y, { big: true }); for (const k of [-1, 1]) put(f, f.hd, f.x + k * f.hp / 2, f.y); }
    else if (f.type === 'cross') put(f, f.d, f.x, f.y, { big: true, arm: f.w >= 5 && f.dirs.includes(0) ? { L: f.L, v: f.dirs.includes(90) } : null });
    else if (f.type === 'pair' || f.type === 'quad') for (const k of [-1, 1]) { put(f, f.d, f.x + k * f.p / 2, f.y); if (f.type === 'quad') put(f, f.d, f.x, f.y + k * f.p / 2); }
    else if (f.type !== 'mark') out.push({ ...f, src: f, big: true });
  }
  return out;
}
// 1 つの品を、前の錠 old・新しい錠 neu に当てて調べる。いちばん良い置き方を返す（前の穴が隠れない・先端からはみ出すときは null）
function escFit(t, old, neu) {
  const S = plateShape(t), axes = neu.q.main.map((m) => ({ m, x: neu.x + (m.dx || 0), y: neu.y + m.y })), dir = Math.sign(neu.x - neu.tip) || 1;
  const feats = plateHoles(t), big = feats.filter((f) => f.big), tip = dir > 0 ? Math.max(neu.tip, old.tip) : Math.min(neu.tip, old.tip);
  const oldDiscs = [...old.q.main, ...(old.q.holes || [])].flatMap((m) => lockDiscs(m, old.x, old.y + m.y)), newDiscs = axes.flatMap((a) => lockDiscs(a.m, neu.x, a.y));
  // 新しい錠の穴とハンドルの座の下になる所は、前の穴が重なっていても見えない
  const under = [...newDiscs, ...axes.map((a) => ({ x: a.x, y: a.y, r: a.m.pair ? (a.m.pair.p + a.m.pair.d) / 2 : 0 })), ...axes.filter((a) => /ハンドル|ノブ/.test(a.m.label || '')).flatMap((a) => pillSeat(neu.q, a.x, a.y))], covered = (p) => under.some((d) => Math.hypot(p.x - d.x, p.y - d.y) <= d.r + 1);
  const spots = [];
  for (const f of big) for (const a of axes) spots.push({ x: a.x - f.x, y: a.y - f.y });
  for (const f of big) for (const g of big) for (const a of axes) for (const b of axes) if (f.y > g.y && a.y > b.y && Math.abs(f.y - g.y - a.y + b.y) < 6) spots.push({ x: a.x - (f.x + g.x) / 2, y: (a.y + b.y - f.y - g.y) / 2 });   // 上下のずれを半分ずつに
  if (!big.length) { const ys = [...oldDiscs, ...newDiscs].flatMap((d) => [d.y - d.r, d.y + d.r]); spots.push({ x: neu.x - (S.x0 + S.x1) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 - (S.y0 + S.y1) / 2 }); }
  let best = null;
  for (const o of spots) {
    const gap = dir > 0 ? S.x0 + o.x - tip : tip - (S.x1 + o.x); if (gap < -0.01) continue;
    // 前の錠の穴: 1 点でも板の外に出たら、隠れていない
    let seen = 0, n = 0, bare = false;
    for (const d of oldDiscs) for (const k of d.r ? [1, 0.6, 0] : [0]) for (let i = 0; i < (k ? 32 : 1); i++) { const p = { x: d.x + d.r * k * Math.cos(i * Math.PI / 16), y: d.y + d.r * k * Math.sin(i * Math.PI / 16) }, c = S.at({ x: p.x - o.x, y: p.y - o.y }); n++; if (c === 'out') bare = true; if (c === 'hole' && !covered(p)) seen++; }
    if (bare) continue;
    const used = new Set(), todo = [], care = []; let off = 0, pts = 0;
    for (const a of axes) {
      const nm = a.m.label ? a.m.label.replace(/（.*/, '') : 'シリンダー', cyl = /シリンダー/.test(nm);
      const near = feats.map((f) => ({ f, e: Math.hypot(f.x + o.x - a.x, f.y + o.y - a.y) })).filter((v) => v.e < 3 && v.f.big).sort((p, q) => p.e - q.e)[0];
      if (!near) { todo.push(`${nm}の穴を開ける`); continue; }
      const f = near.f; used.add(f.src); off = Math.max(off, near.e); pts++;
      if (near.e > 0.5) care.push(`${nm}の穴が ${fmtNum(near.e, 1)} mm ずれる`);
      if (a.m.dia) { if (!(f.type === 'diamond' && f.d >= a.m.dia - 2) && !(f.type === 'circle' && f.d >= a.m.dia - 1)) todo.push(`${nm}の角穴（対角 ${fmtNum(a.m.dia)}）を開ける`); continue; }
      if (f.type === 'diamond' && a.m.pair && f.d >= a.m.pair.p + a.m.pair.d - 2) continue;
      if (f.type !== 'circle') { care.push(`${nm}の穴の形を確かめる`); continue; }
      if (cyl) { if (f.d < 32) todo.push(`${nm}の穴 φ${fmtNum(f.d)} を広げる`); else if (f.d > 40) care.push(`${nm}の穴 φ${fmtNum(f.d)} が大きい`); continue; }
      const span = a.m.pair ? a.m.pair.p : a.m.eye ? a.m.eye.p : 0, edge = a.m.pair ? a.m.pair.d : a.m.eye ? a.m.eye.r * 2 : 0;
      if (a.m.d && f.d < a.m.d - 2) todo.push(`${nm}の穴 φ${fmtNum(f.d)} を広げる`);
      const small = feats.filter((g) => !g.big), vp = a.m.vpair;
      if (vp) { const s = [vp.up, -vp.dn].map((d) => small.find((g) => Math.hypot(g.x + o.x - a.x, g.y + o.y - a.y - d) < 2)); s.forEach((g) => g && used.add(g.src)); if (!s.every(Boolean)) todo.push(`${nm}のねじの穴（縦に、軸の上 ${fmtNum(vp.up)}・下 ${fmtNum(vp.dn)}）を開ける`); }
      if (!span) continue;
      const pick = (vx, vy) => [-1, 1].map((k) => small.find((g) => Math.hypot(g.x + o.x - a.x - k * vx * span / 2, g.y + o.y - a.y - k * vy * span / 2) < 2));
      const h = pick(1, 0), v = a.m.tap ? pick(0, 1) : [];   // v = 上下のねじ
      for (const g of [...h, ...v]) if (g) used.add(g.src);
      if (f.d < span + edge && !(f.arm && f.arm.L >= span + edge - 2) && !h.every(Boolean) && !(v.length && v.every(Boolean))) todo.push(`${nm}のねじの穴（間隔 ${fmtNum(span)}）を開ける`);
    }
    const extra = [...new Set(feats.map((f) => f.src))].filter((f) => !used.has(f) && !(f.type === 'circle' && f.d <= 6.5)); if (extra.length) care.push(`使わない穴が ${extra.length} か所残る`);
    if (seen) care.push('前の錠の穴が、板の穴から少し見える');
    const hit = S.screws.filter((s) => [...oldDiscs, ...newDiscs].some((d) => Math.hypot(s.x + o.x - d.x, s.y + o.y - d.y) < d.r + 2)).length; if (hit) care.push(`ビス ${hit} 本が扉の穴にかかる`);
    const rank = extra.length || hit || off > 1 || care.some((c) => /大きい|形を/.test(c)) ? 2 : todo.length ? 1 : 0, cost = rank * 1000 + extra.length * 60 + hit * 40 + todo.length * 25 + off * 10 + seen / n * 20 - pts;
    if (!best || cost < best.cost) best = { t, at: o, rank, cost, todo, care, gap, area: (S.x1 - S.x0) * (S.y1 - S.y0) };
  }
  return best;
}
function recommendEsc(old, neu) {
  // 名前か、説明の「…用」に新しい錠の名前がある品を先に
  const key = neu.short.replace(/ .*/, '').replace(/^6(?=[A-Z])/, ''), named = (t) => (new RegExp(`(^|[^A-Z0-9])${key.replace(/[^\w]/g, '\\$&')}([^A-Z0-9]|$)`).test(t.name.replace(/^(NLS|JL|MIWA|GOAL) /, '') + ' ' + (/^[^。]*用/.exec(t.memo || '') || [''])[0]) ? 1 : 0);
  // 「A→B」という品名の板は B に付ける板。新しい錠が B でなければ、「そのまま合いそう」には入れない
  const aim = (t) => { const m = /→\s*([A-Z][A-Z0-9]*(?:・[A-Z][A-Z0-9]*)*)/.exec(t.name); return m && !m[1].split('・').some((v) => key.startsWith(v)) ? m[1] : ''; };
  return TEMPLATES.filter((t) => t.kind === 'エスカッション').map((t) => { try { const r = escFit(t, old, neu), a = r && aim(t); return a ? { ...r, rank: Math.max(r.rank, 2), care: [...r.care, `品名は ${a} 用の板`] } : r; } catch (e) { console.error(e); return null; } }).filter(Boolean)
    .sort((a, b) => a.rank - b.rank || named(b.t) - named(a.t) || a.cost - b.cost || a.area - b.area);
}

// ---------- 新しい錠の本体（扉の面に付くカバー・一体の座）で、前の錠の穴が隠れるか。隠れればエスカッションは要らない ----------
// 前の錠の、その側（室外側・室内側）に見える穴。片側だけの穴は、名前の（室内側）（室外側）で分ける
function sideDiscs(l, side) {
  const other = side === '室外側' ? '室内側' : '室外側';
  return [...l.q.main, ...(l.q.holes || [])].flatMap((m, h) => {
    const lb = m.label || '', one = lb.includes(other), k = /^\d-φ/.test(lb) && one ? { ...m, pair: null } : one ? null : m;   // 「2-φ8（室内側）」は、その小穴だけが片側
    return k ? lockDiscs(k, l.x, l.y + m.y).map((d) => ({ ...d, h, nm: lb.replace(/（.*/, '').replace(/^\d-φ.*/, '') })) : [];
  });
}
// 前の錠の扉の穴が、新しい錠の丸座とシリンダーの座の下に全部入るか。入ればエスカッションは要らない見込み（本体のある錠は bodyFits で見る）
//   返り値 { why 説明, care: [確かめること] }。隠れない穴があれば null。シリンダーの座の径がデータにない品（GOAL）は、同じ位置のシリンダーの穴だけ隠れるとみなし、確かめるように書く
function escNone(old, neu) {
  const q = neu.q; if (q.bodies?.length || Math.sign(old.x - old.tip) !== Math.sign(neu.x - neu.tip)) return null;
  const isH = (m) => /ハンドル|ノブ/.test(m.label || ''), isC = (m) => /シリンダー/.test(m.label || 'シリンダー'), at = (l, m) => ({ x: l.x + (m.dx || 0), y: l.y + m.y }), covers = [], care = [];
  for (const m of q.main) { const r = isH(m) ? q.seat / 2 : isC(m) ? q.ring / 2 : 0; if (r) covers.push({ ...at(neu, m), r }); if (isH(m)) { const p = at(neu, m); covers.push(...pillSeat(q, p.x, p.y)); } }
  for (const m of [...old.q.main, ...(old.q.holes || [])]) {
    const p = at(old, m), ds = lockDiscs(m, old.x, old.y + m.y); if (m.tap) for (const k of [-1, 1]) ds.push({ x: p.x, y: p.y + k * m.tap / 2, r: 2 });
    if (ds.every((d) => covers.some((c) => Math.hypot(d.x - c.x, d.y - c.y) + d.r <= c.r - 0.5))) continue;
    if (!q.ring && m.d && m.d <= 38 && !m.pair && !m.pill && isC(m) && q.main.some((n) => n.d && isC(n) && !isH(n) && Math.hypot(at(neu, n).x - p.x, at(neu, n).y - p.y) < 0.5)) { care.push(`新しいシリンダーの座が、前の穴 φ${fmtNum(m.d)} より大きいかを確かめる（座の径はデータにない）`); continue; }
    return null;
  }
  const sp = q.seatPill, op = old.q.seatPill, pl = (s) => `小判座 ${fmtNum(s.w)}×${fmtNum(s.up + s.dn)}`;
  if (sp ? old.q.seat : op && q.seat) care.push(`${sp ? `丸座 φ${fmtNum(old.q.seat)}` : pl(op)} から ${sp ? pl(sp) : `丸座 φ${fmtNum(q.seat)}`} に変わるので、前の座の跡が見えることがある`);
  else if (old.q.seat > q.seat) care.push(`丸座が φ${fmtNum(old.q.seat)} から φ${fmtNum(q.seat)} に小さくなるので、前の座の跡が見えることがある`);
  return { why: '前の錠の穴は、新しい錠の丸座とシリンダーの座の下に入る', care };
}
// 点がカバーのどれだけ内側か（外なら負）。body = [幅, 下, 上, 角の丸み]
function bodyDepth(b, seats, x, y) {
  const [W, y0, y1, r] = b, qx = Math.abs(x) - W / 2 + r, qy = Math.abs(y - (y0 + y1) / 2) - (y1 - y0) / 2 + r;
  return Math.max(r - Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) - Math.min(Math.max(qx, qy), 0), ...seats.map((s) => s.r - Math.hypot(x, y - s.y)));
}
// 1 つの側を調べる。dy = 新しい錠を上へずらす量。返り値 { min いちばん少ない余裕, bad 見える穴 }
function bodySide(b, seats, old, neu, side, dy = 0) {
  const dir = Math.sign(neu.x - neu.tip) || 1, bad = []; let min = Infinity;
  for (const d of sideDiscs(old, side)) {
    let w = null;
    for (let i = 0; i < (d.r ? 48 : 1); i++) { const x = d.x + d.r * Math.cos(i * Math.PI / 24) - neu.x, y = d.y + d.r * Math.sin(i * Math.PI / 24) - neu.y - dy, k = bodyDepth(b, seats, x, y); if (!w || k < w.k) w = { k, x, y }; }
    min = Math.min(min, w.k);
    if (w.k < -0.05) { const ex = Math.abs(w.x) - b[0] / 2, up = w.y > b[2] ? w.y - b[2] : w.y < b[1] ? b[1] - w.y : 0; bad.push({ h: d.h, nm: d.nm, k: -w.k, to: up > ex ? (w.y > b[2] ? '上' : '下') : w.x * dir > 0 ? '奥側' : '先端側' }); }
  }
  return { min, bad: bad.sort((p, q) => q.k - p.k).filter((v, i, a) => a.findIndex((u) => u.h === v.h) === i) };   // 1 つの穴につき、いちばん見える所だけ
}
// 型ごとに、室外側・室内側をまとめて 1 件。parts = 図に出す形（室外側から見た図なので、室外側 = 実線・室内側 = 破線。同じ形なら 1 つ）
function bodyFits(old, neu) {
  const q = neu.q, axis = q.main[q.main.length - 1], seats = q.seat ? [{ y: axis.y, r: q.seat / 2 }] : [], SIDES = [['out', '室外側'], ['in', '室内側']];
  return (q.bodies || []).map(([type, v]) => {
    const all = (dy) => SIDES.every(([k, s]) => !bodySide(v[k], seats, old, neu, s, dy).bad.length), opt = caseTrims(q).find((o) => o.key === type), at = { x: neu.x - q.bs, y: neu.y };
    let move = 0; const ok = all(0); if (!ok) for (let i = 1; i <= 120 && !move; i++) move = all(i / 2) ? i / 2 : all(-i / 2) ? -i / 2 : 0;
    return { body: true, type, ok, move, opt, t: { name: opt.parts[0].name.replace(/（.*/, '') }, parts: opt.parts.map((p) => ({ dash: p.dash, at, t: trimTemplate(q, p) })),
      sides: SIDES.map(([k, side]) => ({ side, size: `${fmtNum(v[k][0])}×${fmtNum(v[k][2] - v[k][1])}`, ...bodySide(v[k], seats, old, neu, side) })) };
  });
}
const bodyText = (r) => `${r.side} ${r.size}: ` + (r.bad.length ? r.bad.slice(0, 2).map((h) => `前の${h.nm ? h.nm + 'の' : ''}穴が${h.to}に ${fmtNum(h.k, 1)} mm 見える`).join('・') + (r.bad.length > 2 ? `・ほか ${r.bad.length - 2} か所` : '') : `前の穴は全部隠れる（${r.min < 1 ? 'ぎりぎり。実物で確かめる' : `余裕 ${fmtNum(r.min, 1)} mm`}）`);
// パネルの一覧の先頭に出す欄
const bodyHtml = (list, cur) => list.map((r, i) => `<div class="rec-h" style="color:${r.ok ? '#2b8a3e' : '#c26a00'}">${r.ok ? '本体で隠れる（エスカッション不要）' : '本体だけでは隠れない'}</div>
  <button data-i="${i}" class="${i === cur ? 'on' : ''}"><b>${escHtml(r.t.name)}</b>${r.sides.map((s) => `<span class="${s.bad.length ? 'warn' : 'ok'}">${escHtml(bodyText(s))}</span>`).join('')}${r.move ? `<span>新しい錠を ${fmtNum(Math.abs(r.move), 1)} mm ${r.move > 0 ? '上げる' : '下げる'}と、両側とも隠れる</span>` : ''}<span>${r.parts.length > 1 ? '図では 室外側 = 実線、室内側 = 破線' : '室外側・室内側とも同じ形'}</span></button>`).join('');

// 向き（前の錠 → 新しい錠）の選択。「おすすめ配置」と「おすすめエスカ」で同じ向きを使う
let lockPair = null;   // [前の錠, 新しい錠] のレイヤーの id
const pairOf = (locks) => { const p = (lockPair || []).map((id) => locks.findIndex((l) => l.id === id)); if (p.length === 2 && !p.includes(-1)) return p; const nm = (l) => l.layer.replace(/ \(自作.*/, ''), j = locks.findIndex((l) => nm(l) !== nm(locks[0])); return [0, j > 0 ? j : 1]; };   // はじめは、別の品どうし
function pairHtml(locks, pair) {
  const pairs = locks.flatMap((_, i) => locks.map((__, j) => [i, j])).filter(([i, j]) => i !== j), name = ([i, j]) => `${escHtml(locks[i].short)} → ${escHtml(locks[j].short)}`, on = (p) => p[0] === pair[0] && p[1] === pair[1];
  return pairs.length === 2 ? `<div class="lv">${pairs.map((p) => `<button data-p="${p}" class="${on(p) ? 'on' : ''}">${name(p)}</button>`).join('')}</div>` : `<select data-pair aria-label="前の錠と新しい錠">${pairs.map((p) => `<option value="${p}" ${on(p) ? 'selected' : ''}>${name(p)}</option>`).join('')}</select>`;
}
function pairBind(box, locks, fn) {
  const go = (v) => { const p = v.split(',').map(Number); lockPair = p.map((i) => locks[i].id); fn(p); };
  box.querySelectorAll('[data-p]').forEach((x) => x.addEventListener('click', () => go(x.dataset.p))); box.querySelector('[data-pair]')?.addEventListener('change', (ev) => go(ev.target.value));
}
const LOCK_NEED = '「テンプレ」から前の錠と新しい錠のケースを 2 つ入れてから押してください';

TOOLS.recommend = () => {
  let locks = [], pair = [0, 1], res = [], bod = [], none = null, cur = 0, box = null, own = null;   // own = 自作中（esc-own.js）{ v, t, at, res }
  const HEAD = ['そのまま合いそう', '穴の加工をすれば使えそう', '合わない所がある'], COL = ['#2b8a3e', '#1c7ed6', '#c26a00'];
  // 仮表示の色 = 追加したときのレイヤーの色。図面でまだ使っていない色から選ぶ
  const color = () => freeLayerColor([3, 6, 200, 94, 4, 30, 2, 1, 5]);
  const two = () => pair.map((i) => locks[i]), now = () => (own ? (own.res && !own.res.err.length ? own : null) : [...bod, ...res][cur]);   // now = いま図面に重ねて見せる品
  const run = () => { res = recommendEsc(...two()); bod = bodyFits(...two()); none = escNone(...two()); cur = none ? -1 : 0; if (own) own = { v: ownAuto(...two(), { ord: own.v.ord }) }; };
  const panel = () => {
    if (!box) { box = document.createElement('div'); box.id = 'tidy-opts'; box.className = 'cmp rec'; stage.appendChild(box); }
    const [a, b] = pair.map((i) => locks[i]), axis = (l) => l.q.main[l.q.main.length - 1], dy = b.y + axis(b).y - a.y - axis(a).y, dt = Math.abs(b.tip - a.tip), show = res.filter((r) => r.rank < 2), rows = show.length >= 3 ? res.slice(0, Math.max(show.length, 8)) : res.slice(0, 8);
    let last = -1;
    box.innerHTML = `<div class="ttl">おすすめエスカ <span class="scope">前の錠 → 新しい錠</span></div>
      ${pairHtml(locks, pair)}
      <div class="note">いまの位置: 扉の先端の差 ${fmtNum(dt, 1)} mm、${escHtml((axis(a).label || '軸').replace(/（.*/, ''))}の高さの差 ${fmtNum(Math.abs(dy), 1)} mm${dt > 0.5 ? '<br><b>扉の先端がそろっていません。「おすすめ配置」で合わせると正しく調べられます</b>' : ''}</div>
      ${dt > 0.5 ? '<div class="lv"><button data-goto>おすすめ配置を開く</button></div>' : ''}
      <div class="lv own-tab"><button data-own="0" class="${own ? '' : 'on'}">品から選ぶ</button><button data-own="1" class="${own ? 'on' : ''}">自作する</button></div>
      ${own ? '<div class="own"></div>' : `<div class="rec-list">${none ? `<div class="rec-h" style="color:#2b8a3e">エスカッションは要らない見込み</div><p class="note">${[none.why, ...none.care].map(escHtml).join('。')}。</p>${rows.length ? '<p class="note">付けたいときは、下の品から選べます。</p>' : ''}` : ''}${bodyHtml(bod, cur)}${rows.map((r, j) => [r, j + bod.length]).map(([r, i]) => `${r.rank !== last ? (last = r.rank, `<div class="rec-h" style="color:${COL[r.rank]}">${HEAD[r.rank]}</div>`) : ''}<button data-i="${i}" class="${i === cur ? 'on' : ''}"><b>${escHtml(r.t.name)}</b>${r.t ? tplBadge(r.t) : ''}<span>${[`先端まで ${fmtNum(r.gap, 1)} mm`, ...r.todo, ...r.care].map(escHtml).join('・')}</span></button>`).join('') || '<p class="note">前の錠の穴がすべて隠れて、扉の先端からはみ出さない品は見つかりませんでした。「自作する」で板を作れます。</p>'}</div>`}
      <div class="btns"><button class="go" ${now() ? '' : 'disabled'}>図面に追加</button><button class="cancel">閉じる</button></div>
      <div class="kp"><span>出力</span><button data-paper="cut" ${dt > 0.5 ? 'disabled' : ''}>切り欠き図</button>${own ? '<button data-paper="esc">エスカ図面</button>' : ''}</div>
      <div class="note">${own ? '扉と錠の寸法だけで決めた板です。' : '寸法だけで選んだ候補です。「目安あり」「要実測」は、はっきりしない寸法がある品です。'}座の大きさ・ドア枠・内外の向きは、実物とメーカーの資料で確かめてください。</div>`;
    pairBind(box, locks, (p) => { pair = p; run(); panel(); redraw(); }); box.querySelector('[data-goto]')?.addEventListener('click', () => setTool('place'));
    box.querySelectorAll('[data-i]').forEach((x) => x.addEventListener('click', () => { cur = +x.dataset.i; box.querySelector('.go').disabled = !now(); box.querySelectorAll('[data-i]').forEach((y) => y.classList.toggle('on', y === x)); redraw(); }));
    box.querySelectorAll('[data-own]').forEach((x) => x.addEventListener('click', () => { own = +x.dataset.own ? own || { v: { ...ownAuto(...two()), ...kokanOf(...two())?.own } } : null; panel(); redraw(); }));
    if (own) ownForm(box.querySelector('.own'), own, ...two(), () => { box.querySelector('.go').disabled = box.querySelector('[data-paper="esc"]').disabled = !now(); redraw(); });
    box.querySelectorAll('[data-paper]').forEach((x) => x.addEventListener('click', () => kokanDialog(x.dataset.paper, ...two(), own && now())));
    box.querySelector('.go').addEventListener('click', add); box.querySelector('.cancel').addEventListener('click', () => setTool('select'));
  };
  const add = () => {
    const r = now(); if (!r) return; const neu = two()[1], lname = r.t.layer || r.t.name, keep = doc.curLayer, aci = color(), had = new Set(doc.layers.map((l) => l.id)); let name = lname, made = [];
    for (let k = 2; doc.layers.some((l) => l.name === name); k++) name = `${lname} (${k})`;
    if (!commit(() => { if (r.body) { made = addTrim(neu.q, r.opt, r.parts[0].at, neu.id); return; } doc.curLayer = layerByName(name, aci).id; made = buildTemplate(r.t, { at: r.at }); noteAway(made); doc.curLayer = keep; })) return;
    if (own) kokanSave(...two(), { own: own.v });
    renderLayers(); setTool('select'); sel = new Set(made.filter((m) => doc.ents[m]).map((m) => 'e:' + m)); redraw();
    toast(`${r.t.name} を、合わせた位置に追加しました（レイヤー「${doc.layers.filter((l) => !had.has(l.id)).map((l) => l.name).join('」「')}」）`);
  };
  return {
    hint: 'おすすめエスカ: 前の錠と新しい錠の向きを選び、一覧の品を押すと、図面の上に形が出ます。「自作する」なら寸法を決めて板を作れます（Esc で閉じる）',
    start() {
      locks = findLocks();
      if (locks.length < 2) { toast(`${LOCK_NEED}。離れているときは、先に「おすすめ配置」で重ねます`, 6000); setTool('select'); return; }
      sel.clear(); pair = pairOf(locks); run(); panel(); redraw();
    },
    stop() { if (box) box.remove(); box = null; own = null; },
    move() {}, down() {},
    draw() {
      const r = now(); if (!r) return;
      ctx.setLineDash([]);
      for (const q of r.parts || [r]) {
        const lines = templateShapes(q.t).map((g) => (g.t === 'l' ? [g.a, g.b] : Array.from({ length: 49 }, (_, i) => G.add(g.c, G.polar(g.r, (g.t === 'c' ? 0 : g.a0) + (g.t === 'c' ? Math.PI * 2 : G.wrap2pi(g.a1 - g.a0)) * i / 48)))).map((p) => toS(G.add(p, q.at))));
        for (const [w, col] of [[7, 'rgba(255,255,255,0.85)'], [3, aciHex(color())]]) {   // 白いふち → 色の線
          ctx.lineWidth = w; ctx.strokeStyle = col; ctx.setLineDash(q.dash ? [10, 6] : []);
          for (const ps of lines) { ctx.beginPath(); ps.forEach((s, i) => { if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y); }); ctx.stroke(); }
        }
      }
      ctx.setLineDash([]);
      if (own) for (const q of ownSeatRings(two()[1], own.v)) if (q.r > 0) {   // ハンドルの座: 目安の点線だけ（図面には入れない）
        const c = toS(q), h = q.h * view.s; ctx.beginPath(); ctx.arc(c.x, c.y - h, q.r * view.s, Math.PI, TAU); ctx.arc(c.x, c.y, q.r * view.s, 0, Math.PI); ctx.closePath();
        ctx.setLineDash([]); ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.stroke();
        ctx.setLineDash([6, 5]); ctx.lineWidth = 2; ctx.strokeStyle = aciHex(color()); ctx.stroke(); ctx.setLineDash([]);
      }
    },
  };
};

