'use strict';
// ============================================================
// 系統図（電気錠・入退室管理などの、機器と配線の図）
//   図形として doc.ents に入れる。どれも点だけを持ち、線や文字は描くたびに作る（記号を動かすと配線も付いてくる）
//     sym   : { p, k(形), t(記号の文字), n(名前), m(品番など), lb(図に出す文字), at(文字の位置 u/d/l/r), old(点線), nl(凡例に出さない) }  p = 中心
//     wire  : { a, b, sa, sb(記号につないだ端), w(配線種の id), rt(通り方 hh/vv/hv/vh。なし = 自動), m(折れる位置。a からの mm), to(行き先の文字), arw(先の矢印), mk(印の位置。道のりの割合 0〜1。なし = いちばん長い所の真ん中), in(線の途中に入れる小さい記号。keito-in.js) }
//     legend: { p(左上), wd(いちばん広い幅。紙の mm。なし = 図枠に収まるまで), wf(幅を手で決めた) }  線の長さは中身に合わせる。中身は、図にある記号と配線種から自動で作る
//     room  : 部屋・階の囲み { ps(中の記号の点), n(名前), fr(枠で囲む) }  大きさは中の記号に合わせて毎回決める
//     work  : 施工区分の表 { p(左上), wd(幅), rows: [{ src(図から作る行の名前), s(直した文字), off(出さない) } | { s, k: [区分の id] }] }
//     sym・wire・文字の kb = 施工区分の id。レイヤーの色より優先して、その区分の色で描く
//   doc.ktk = 施工区分 [{ id, n(名前), aci(色) }]（なければ KT_KINDS）
//   doc.ktc = 配線種 [{ id, n(名前), sl(斜線の数), tx(線に付ける文字), note }]（なければ KT_CABLES）
//   大きさは紙の上の mm。図枠の縮尺が 1/N なら N 倍で描く
// ============================================================
const KT_TYPES = new Set(['sym', 'wire', 'legend', 'room', 'work']);
const isKt = (e) => !!e && KT_TYPES.has(e.type);
const ktZ = () => (doc.sheet && doc.sheet.scale > 0 ? doc.sheet.scale : 1);

const KT_CABLES = [
  { id: 'c1', n: 'CPEV0.9-3P', sl: 3, tx: '' }, { id: 'c2', n: 'CPEVS0.9-2P', sl: 2, tx: 'S' }, { id: 'c3', n: 'CPEVS0.9-3P', sl: 3, tx: 'S' },
  { id: 'c4', n: 'HP1.2-2C', sl: 0, tx: 'HP' }, { id: 'c5', n: 'CAT5e相当', sl: 1, tx: '' },
];
const ktCables = () => (Array.isArray(doc.ktc) ? doc.ktc : KT_CABLES);
const KT_KINDS = [{ id: 'k1', n: '建築', aci: 30 }, { id: 'k2', n: '電気', aci: 5 }, { id: 'k3', n: 'システム', aci: 3 }];
const ktKinds = () => (Array.isArray(doc.ktk) ? doc.ktk : KT_KINDS);
const ktKind = (id) => (id ? ktKinds().find((k) => k.id === id) || null : null);
const ktHasKb = () => Object.values(doc.ents).some((e) => ktKind(e.kb) || ktIns(e).some((x) => ktKind(x.kb)));
const ktTable = (e) => e.type === 'legend' || e.type === 'work';   // 図から自動で作る一覧
const ktCable = (id) => ktCables().find((c) => c.id === id) || null;

// 形: w × h と中の線（中心から。紙の mm）。num = 文字の場所 [x, y, そろえ]
const KT_SHAPES = {
  box: { label: '四角', w: 10, h: 10, ln: [] },
  x: { label: '盤（×）', w: 20, h: 10, ln: [[-10, -5, 10, 5], [-10, 5, 10, -5]], num: [0, -4.3, 'c'] },
  s: { label: '盤（斜線）', w: 20, h: 10, ln: [[-10, -5, 10, 5]], num: [9.2, -4.2, 'r'] },
  v: { label: '盤（V）', w: 20, h: 10, ln: [[-10, 5, 0, -5], [0, -5, 10, 5]], num: [9.4, -4.2, 'r'] },
  sv: { label: '盤（浅いV）', w: 20, h: 10, ln: [[-10, 5, 0, 0], [0, 0, 10, 5]], num: [0, -4, 'c'] },
  a: { label: '盤（山）', w: 20, h: 10, ln: [[-10, -5, 0, 5], [0, 5, 10, -5]], num: [0, -4, 'c'] },
  sa: { label: '盤（低い山）', w: 20, h: 10, ln: [[-10, -5, 0, 0], [0, 0, 10, -5]], num: [0, 1.2, 'c'] },
  h: { label: '盤（ひし形）', w: 20, h: 10, ln: [[0, 5, -10, 0], [-10, 0, 0, -5], [0, -5, 10, 0], [10, 0, 0, 5]], num: [0, -1, 'c'] },
  tk: { label: '通電金具', w: 5, h: 5, in: true, ln: [[-2.5, -2.5, 2.5, 2.5]] },   // in = 線の途中に入れられる（keito-in.js）
  ad: { label: '2線変換アダプター', w: 5, h: 5, in: true, ln: [[-2.5, -2.5, 0, 2.5], [0, 2.5, 2.5, -2.5]] },
  hub: { label: 'HUB', w: 20, h: 7, ln: [[-8, -2, -8, 0], [-8, 0, -5, 0], [-5, 0, -5, -2], [-5, -2, -8, -2], [-4, -2, -4, 0], [-4, 0, -1, 0], [-1, 0, -1, -2], [-1, -2, -4, -2], [0, -2, 0, 0], [0, 0, 3, 0], [3, 0, 3, -2], [3, -2, 0, -2], [4, -2, 4, 0], [4, 0, 7, 0], [7, 0, 7, -2], [7, -2, 4, -2]], num: [9, 0.9, 'r'] },
  pc: { label: 'パソコン', w: 18, h: 13, open: true, ln: [[-6.5, 6.5, 6.5, 6.5], [6.5, 6.5, 6.5, -3], [6.5, -3, -6.5, -3], [-6.5, -3, -6.5, 6.5], [-5.3, 5.3, 5.3, 5.3], [5.3, 5.3, 5.3, -1.8], [5.3, -1.8, -5.3, -1.8], [-5.3, -1.8, -5.3, 5.3], [-6.5, -3, -9, -6.5], [-9, -6.5, 9, -6.5], [9, -6.5, 6.5, -3]], num: [0, 0.8, 'c'] },
};
const KT_SYMS = [
  { group: '盤・装置', items: [['v', '1', '電気錠制御盤'], ['s', '02', '出入管理装置'], ['x', '', '集中管理装置'], ['sv', '', 'KHB'], ['a', '', 'センサー制御装置'], ['sa', '', 'その他の制御装置'], ['h', '', 'ホストコンピュータ'], ['hub', '', 'HUB'], ['pc', '', 'パソコン']] },
  { group: '扉まわり', items: [['box', 'E', '電気錠'], ['box', 'A', '自動扉'], ['box', 'S', '操作表示器'], ['box', 'B', '操作子器'], ['box', 'PS', 'センサー'], ['box', 'IP', 'インターホン'], ['tk', '', '通電金具'], ['ad', '', '2線変換アダプター']] },
  { group: 'リーダー', items: [['box', 'CR', 'カードリーダー'], ['box', 'R', 'テンキーカードリーダー'], ['box', 'QR', 'QRリーダー'], ['box', 'T', 'テンキーリーダー'], ['box', 'TC', 'テンキーコントローラー'], ['box', 'C', '磁気カードリーダー'], ['box', 'CT', 'テンキー付き磁気カードリーダー'], ['box', 'X', '非接触カードリーダー'], ['box', 'XT', 'テンキー付き非接触カードリーダー'], ['box', 'M', 'マイフェアカードリーダー'], ['box', 'MT', 'テンキー付きマイフェアカードリーダー'], ['box', 'F', '指紋リーダー'], ['box', 'FT', 'テンキー付き指紋リーダー'], ['box', 'N', 'ノンタッチリーダー'], ['box', '3', 'スリーキー'], ['box', 'T3', 'T-3820']] },
  { group: 'その他', items: [['box', 'ELV', 'エレベーター'], ['box', 'TB', '宅配ボックス'], ['box', 'TB/IF', '宅配ボックス（IF）'], ['box', '火', '火災報知器'], ['box', 'P', 'プリンター'], ['box', 'KS', 'コンバーター'], ['box', '?', '（自由に決める）']] },
].map((g) => ({ ...g, items: g.items.map(([k, t, n]) => ({ k, t, n, m: '', ...(k === 'hub' || k === 'pc' ? { nl: true } : {}) })) }));   // HUB とパソコンは見れば分かるので、凡例には出さない
const ktShape = (e) => KT_SHAPES[e.k] || (kmIs(e.k) ? kmShape(e.k) : KT_SHAPES.box);   // my: = 自分で作った記号（keito-my.js）
const ktSq = (e) => { const S = ktShape(e); return e.k === 'box' || (!!S.my && S.w === S.h); };   // 四角の記号（盤ではない）
const ktAt = (e) => e.at || (ktSq(e) ? 'd' : 'u');   // 図に出す文字の位置。四角は上に配線が出ることが多いので下
const ktKey = (e) => JSON.stringify([e.k, e.t || '', e.n || '', e.m || '', !!e.old]);
const ktLines = (s) => String(s || '').split('\n').filter((x) => x.trim());

// ---------- 配線の通り道 ----------
const ktFlip = (p) => ({ x: p.y, y: p.x });
// A・B = { x, y, w, h（半分の大きさ） }。oa・ob = 出口のずれ、sh = [A 側, B 側] 自動のときに折れる位置をずらす量。戻り値 { pts, sa, sb（出る辺） }
function ktPath(A, B, rt, m, oa = 0, ob = 0, sh = [0, 0], da, db, pa, pb) {
  if (da || db) return ktSidePath(A, B, da, db, rt, m, oa, ob, sh, pa, pb);
  if (rt === 'vv' || rt === 'vh') {
    const f = (r) => ({ x: r.y, y: r.x, w: r.h, h: r.w }), r = ktPath(f(A), f(B), rt === 'vv' ? 'hh' : 'hv', m, oa, ob, sh), S = { l: 'd', r: 'u', d: 'l', u: 'r' };
    return { pts: r.pts.map(ktFlip), sa: S[r.sa], sb: S[r.sb], bend: r.bend };
  }
  const out = (R, right, y) => ({ x: R.x + (right ? R.w : -R.w), y });
  if (rt === 'hv') {
    const right = B.x >= A.x, up = B.y >= A.y, c = { x: B.x + ob, y: A.y + oa };
    return { pts: [out(A, right, c.y), c, { x: c.x, y: B.y + (up ? -B.h : B.h) }], sa: right ? 'r' : 'l', sb: up ? 'd' : 'u' };
  }
  const right = B.x >= A.x, gap = right ? (B.x - B.w) - (A.x + A.w) : (A.x - A.w) - (B.x + B.w), z = ktZ(), flat = Math.abs(A.y - B.y) < 0.02 * z;
  if (flat && gap > 0) return { pts: [out(A, right, A.y + oa), out(B, !right, A.y + oa)], sa: right ? 'r' : 'l', sb: right ? 'l' : 'r' };
  let X = Number.isFinite(m) ? A.x + m : gap > 2 * z ? (right ? A.x + A.w + gap / 2 : A.x - A.w - gap / 2) + (right ? 1 : -1) * Math.max(-gap / 2, Math.min(gap / 2, sh[1] - sh[0])) : Math.max(A.x + A.w, B.x + B.w) + 6 * z + Math.max(...sh);
  const mg = !Number.isFinite(m) && gap > 2 * z ? Math.min(2 * z, gap / 4) : 2 * z;   // 記号の辺からあける量。記号の間が狭ければ少なめに
  for (let i = 0; i < 2; i++) for (const R of [A, B]) if (Math.abs(X - R.x) < R.w + mg) X = X >= R.x ? R.x + R.w + mg : R.x - R.w - mg;
  const ra = X >= A.x, rb = X >= B.x, ya = A.y + oa, yb = B.y + ob;
  return { pts: [out(A, ra, ya), { x: X, y: ya }, { x: X, y: yb }, out(B, rb, yb)], sa: ra ? 'r' : 'l', sb: rb ? 'r' : 'l', bend: true };
}
// つなぐ辺（l r u d。「ud」のように書くとどちらか）を決めた配線の道。pa・pb = 辺の中心からずらす量（紙の mm）。da・db の片方だけなら、もう片方は一番すっきりする辺。m = 横線（vv）・縦線（hh）を通す位置
const KT_U = { l: { x: -1, y: 0 }, r: { x: 1, y: 0 }, u: { x: 0, y: 1 }, d: { x: 0, y: -1 } };
function ktSidePath(A, B, da, db, rt, m, oa, ob, sh, pa, pb) {
  const z = ktZ(), g = 4 * z, free = !(B.w > 0) && !db, fa = pa !== undefined || !(A.w > 0), fb = pb !== undefined || !(B.w > 0), eps = 0.02 * z; let best = null;
  const edge = (R, s, o, q) => { const u = KT_U[s], h = Math.max(0, (u.x ? R.h : R.w) - 0.3 * z); if (q !== undefined) o = Math.max(-h, Math.min(h, q * z)); return { x: R.x + u.x * R.w + Math.abs(u.y) * o, y: R.y + u.y * R.h + Math.abs(u.x) * o }; };
  const tidy = (l) => {   // 重なった点・まっすぐ続く点を除く。来た道を戻る形は使わない
    const o = [];
    for (const p of l) {
      if (o.length && G.dist(o[o.length - 1], p) < 1e-6 * z) continue;
      if (o.length > 1) { const a = o[o.length - 2], b = o[o.length - 1], u = G.sub(b, a), v = G.sub(p, b); if (Math.abs(G.cross(u, v)) < 1e-9 * z * z) { if (G.dot(u, v) < 0) return null; o.pop(); } }
      o.push(p);
    }
    return o.length > 1 ? o : null;
  };
  const hits = (p, q, R) => R.w > 0 && Math.max(p.x, q.x) > R.x - R.w + eps && Math.min(p.x, q.x) < R.x + R.w - eps && Math.max(p.y, q.y) > R.y - R.h + eps && Math.min(p.y, q.y) < R.y + R.h - eps;
  const put = (sa, sb, l, plus = 0) => {
    const p = tidy(l); if (!p) return; const u = G.sub(p[1], p[0]), v = G.sub(p[p.length - 1], p[p.length - 2]); if (G.dot(u, KT_U[sa]) <= 0 || (sb && G.dot(v, KT_U[sb]) >= 0)) return;
    let s = plus + (p.length - 2) * 8 * z; for (let i = 0; i + 1 < p.length; i++) { s += G.dist(p[i], p[i + 1]); for (const R of [A, B]) if (hits(p[i], p[i + 1], R)) s += 1000 * z; }
    if (!best || s < best.s - 1e-6 * z) best = { s, pts: p, sa, sb };
  };
  for (const sa of da || 'rlud') for (const sb of free ? [''] : db || 'lrdu') {
    const ua = KT_U[sa], ub = sb ? KT_U[sb] : null, P = edge(A, sa, oa, pa), Q = sb ? edge(B, sb, ob, pb) : { x: B.x, y: B.y }, P1 = G.add(P, G.mul(ua, g + sh[0])), Q1 = sb ? G.add(Q, G.mul(ub, g + sh[1])) : Q, fix = Number.isFinite(m) && (rt === 'hh' || rt === 'vv');
    for (const [k, j, R] of [['x', 'y', 'w'], ['y', 'x', 'h']]) {   // k = 途中の線の位置を決める向き
      const facing = sb && ua[k] && ub[k] === -ua[k] && (Q[k] - P[k]) * ua[k] > 0;
      if (facing && !fix) {   // まっすぐ。片方だけ位置が決まっていれば、もう片方をそれに合わせる
        const J = { x: 'w', y: 'h' }[j], v = fb && !fa ? Q[j] : P[j];
        if (Math.abs(P[j] - Q[j]) < eps || (Math.abs(A[j] - B[j]) < (fa !== fb && !(A.w > 0 && B.w > 0) ? z : eps) && !(fa && fb) && [A, B].every((r) => !(r.w > 0) || Math.abs(v - r[j]) < r[J]))) { put(sa, sb, [{ [k]: P[k], [j]: v }, { [k]: Q[k], [j]: v }]); continue; }
      }
      const lo = Math.max(ua[k] > 0 ? P[k] + 2 * z : -Infinity, ub?.[k] > 0 ? Q[k] + 2 * z : -Infinity), hi = Math.min(ua[k] < 0 ? P[k] - 2 * z : Infinity, ub?.[k] < 0 ? Q[k] - 2 * z : Infinity);
      const via = (v, plus) => { const at = (h) => ({ [k]: v, [j]: h }), p = ua[k] ? P : P1, q = !ub || ub[k] ? Q : Q1; put(sa, sb, [P, p, at(p[j]), at(q[j]), q, Q], plus); };
      if (fix) { if ((rt === 'hh') === (k === 'x') && lo <= hi) { const v = A[k] + m, c = Math.max(lo, Math.min(hi, v)); via(c, Math.abs(c - v) * 50); } continue; }
      if (facing) { const w = Math.abs(Q[k] - P[k]) / 2; via((P[k] + Q[k]) / 2 + ua[k] * Math.max(-w, Math.min(w, sh[1] - sh[0])), 0); }
      const s = Math.sign(B[k] - A[k]), gap = Math.abs(B[k] - A[k]) - A[R] - B[R];   // 記号と記号の間も通る
      for (const v of [...(gap > 0 ? [A[k] + s * (A[R] + gap / 2)] : []), P1[k], Q1[k], Math.min(A[k] - A[R], B[k] - B[R]) - g - Math.max(...sh), Math.max(A[k] + A[R], B[k] + B[R]) + g + Math.max(...sh)]) if (v >= lo && v <= hi) via(v, z);
      if (ua[k] && (!ub || ub[j])) put(sa, sb, [P, { [k]: Q[k], [j]: P[j] }, Q]);   // 1 回だけ曲がる
    }
  }
  if (!best) return Number.isFinite(m) ? ktSidePath(A, B, da, db, '', undefined, oa, ob, sh, pa, pb) : { ...ktPath(A, B, ktAuto(A, B, free), undefined, oa, ob, sh) };
  return { pts: best.pts, sa: best.sa, sb: best.sb, bend: best.pts.length > 3 };
}
function ktAuto(A, B, free) {
  const dx = Math.abs(A.x - B.x), dy = Math.abs(A.y - B.y), e = 0.02 * ktZ();
  if (dy < e) return 'hh'; if (dx < e) return 'vv';
  return free ? 'vh' : dx - A.w - B.w >= dy - A.h - B.h ? 'hh' : 'vv';
}
let _kt = { sig: '', map: new Map() };
const ktSymAt = () => { const m = new Map(); for (const id in doc.ents) { const e = doc.ents[id]; if (e.type === 'sym') m.set(e.p, e); } return m; };
// 線の上で p にいちばん近い所 { p, flat（横の線か）, d }
function ktOnPath(pts, p) {
  let b = { p: pts[0], flat: true, d: Infinity };
  for (let i = 0; i + 1 < pts.length; i++) { const q = G.segNearest(p, pts[i], pts[i + 1]).p, d = G.dist(p, q); if (d < b.d - 1e-9) b = { p: q, flat: Math.abs(pts[i].y - pts[i + 1].y) <= Math.abs(pts[i].x - pts[i + 1].x), d }; }
  return b;
}
const ktTied = (e) => !!(e.sb || e.jb);   // b の端が、記号かほかの配線についている（行き先の線ではない）
// 辺の上の空いている位置（紙の mm。中心 = 0）。lim = 中心からの限り、used = もう使っている位置
function ktSlots(lim, used) {
  for (let st = Math.min(3, lim), i = 0; i < 4 && st > 0; i++, st /= 2) { const l = []; for (let k = -Math.floor(lim / st + 1e-6); k * st <= lim + 1e-6; k++) if (used.every((u) => Math.abs(u - k * st) >= st * 0.6)) l.push(k * st); if (l.length) return l; }
  return [0];
}
// 全部の配線の通り道 { 配線の id: { pts, rt, ... } }。同じ辺から出る線は少しずつ離す
// 端が ja・jb（ほかの配線の id）のときは、その線の途中から直角に分かれる
function ktRoutes() {
  const z = ktZ(), wires = [], at = ktSymAt(); let sig = z + '|';
  for (const [p, s] of at) { const q = doc.pts[p]; if (q) sig += p + s.k + q.x + ',' + q.y + ';'; }
  for (const id in doc.ents) { const e = doc.ents[id]; if (e.type !== 'wire' || !doc.pts[e.a] || !doc.pts[e.b]) continue; wires.push(e); const a = doc.pts[e.a], b = doc.pts[e.b]; sig += `${id}:${e.a}>${e.b},${e.sb ? '' : b.x + ',' + b.y},${e.rt || ''},${e.m ?? ''},${e.da || ''}${e.pa ?? ''}>${e.db || ''}${e.pb ?? ''}${e.ja ? `${e.ja}@${a.x},${a.y}` : ''}/${e.jb || ''};`; }
  if (sig === _kt.sig) return _kt.map;
  const rect = (p) => { const s = at.get(p), q = doc.pts[p], S = s && ktShape(s); return { x: q.x, y: q.y, w: S ? S.w / 2 * z : 0, h: S ? S.h / 2 * z : 0 }; };
  const L = wires.map((e) => ({ e, A: rect(e.a), B: rect(e.b) })), of = new Map(L.map((r) => [r.e.id, r]));
  // 分かれる元の線を先に決めてから、その線の道を決める
  const run = (path) => {
    const done = new Map(), go = (r) => {
      const e = r.e; if (done.has(e.id)) return done.get(e.id); done.set(e.id, null); const dirs = {};
      for (const [j, R] of [['ja', 'A'], ['jb', 'B']]) { const up = e[j] && of.get(e[j]), q = up && go(up); if (!q) continue; const n = ktOnPath(q.pts, doc.pts[j === 'ja' ? e.a : e.b]); r[R] = { ...n.p, w: 0, h: 0 }; dirs[j] = n.flat ? 'ud' : 'lr'; }
      const fix = e.rt && !Number.isFinite(e.m); r.rt = e.rt || ktAuto(r.A, r.B, !ktTied(e));
      const o = path(r, (!fix && dirs.ja) || e.da, (!fix && dirs.jb) || e.db); done.set(e.id, o); return o;
    };
    L.forEach(go); return done;
  };
  run((r, da, db) => Object.assign(r, ktPath(r.A, r.B, r.rt, r.e.m, 0, 0, [0, 0], da, db, r.e.pa, r.e.pb)));
  const side = new Map(), add = (p, s, r, end) => { const k = p + s; if (!side.has(k)) side.set(k, []); side.get(k).push({ r, end }); };
  for (const r of L) { if (!r.e.ja) add(r.e.a, r.sa, r, 'a'); if (r.e.sb) add(r.e.b, r.sb, r, 'b'); }
  for (const [k, l] of side) {
    if (l.length < 2) continue;
    const s = k.slice(-1), lr = s === 'l' || s === 'r', far = (o) => { const R = o.end === 'a' ? o.r.B : o.r.A; return lr ? R.y : R.x; }, me = l[0].end === 'a' ? l[0].r.A : l[0].r.B, c = lr ? me.y : me.x;
    const straight = (o) => o.r.pts.length === 2, back = (o) => o.r.bend && o.r.sa === o.r.sb, v = (o) => (straight(o) ? c : back(o) ? 2 * c - far(o) : far(o));   // 折り返す線は、遠くへ行くほど外側
    l.sort((p, q) => v(p) - v(q) || (p.r.e.id < q.r.e.id ? -1 : 1));
    const own = l.filter((o) => o.r.e['p' + o.end] !== undefined).map((o) => o.r.e['p' + o.end]), a = l.filter((o) => o.r.e['p' + o.end] === undefined);   // own = 位置を決めてある線
    const st = a.map((o, i) => (straight(o) ? i : -1)).filter((i) => i >= 0), mid = st.length ? (st[0] + st[st.length - 1]) / 2 : (a.length - 1) / 2;
    const half = (lr ? me.h : me.w) - z, reach = Math.max(mid, a.length - 1 - mid), g = Math.min(3 * z, half / Math.max(reach, 0.5)), put = a.map((_, i) => (i - mid) * g);
    if (a.length === 1) {   // 位置を決めてある線の、左右（上下）対称の所へ。両端ともそろえられるまっすぐな線は、まっすぐのまま動かす
      const o = a[0], v = own.map((u) => -Math.sign(u) * Math.min(Math.abs(u), half / z)).filter((q) => own.every((u) => Math.abs(u - q) >= 0.7)).sort((p, q) => Math.abs(p) - Math.abs(q))[0], n = o.end === 'a' ? 'b' : 'a', R = n === 'a' ? o.r.A : o.r.B;
      if (v !== undefined) {
        if (!straight(o)) put[0] = v * z; else if (R.w > 0 && o.r.e['p' + n] === undefined && side.get(o.r.e[n] + o.r['s' + n])?.length === 1 && Math.abs(v) * z < (lr ? R.h : R.w) - z / 2) o.r['p' + o.end] = v;
      }
    }
    a.forEach((o, i) => {
      if (own.some((u) => Math.abs(u * z - put[i]) < 0.7 * z)) { const f = ktSlots(half / z, [...own, ...put.filter((_, n) => n !== i).map((n) => n / z)]); put[i] = z * f.reduce((p, q) => (Math.abs(q * z - put[i]) < Math.abs(p * z - put[i]) ? q : p)); }
      if (o.end === 'a' || !straight(o)) o.r[o.end === 'a' ? 'oa' : 'ob'] = put[i];
    });
    // 折れる位置: 遠くへ行く線ほど手前で折る。3mm おきで入りきらないときは、相手の記号の側へも広げる（印を置く所が残るよう、2mm おきで足りるうちは手前まで）。それでも足りなければ間を詰める（重ねない）
    const OP = { l: 'r', r: 'l', u: 'd', d: 'u' }, gap = (o) => (o.r.sb === OP[o.r.sa] ? (lr ? Math.abs(o.r.A.x - o.r.B.x) - o.r.A.w - o.r.B.w : Math.abs(o.r.A.y - o.r.B.y) - o.r.A.h - o.r.B.h) : 0);
    for (const up of [true, false]) {
      const t = l.filter((o) => !straight(o) && far(o) > c === up).sort((p, q) => Math.abs(far(p) - c) - Math.abs(far(q) - c)), put = (o, v) => { (o.r.sh ||= [0, 0])[o.end === 'a' ? 0 : 1] = v; }; t.forEach((o, i) => put(o, i * 3 * z));
      const f = t.filter((o) => gap(o) > 0), G0 = Math.min(...f.map(gap)), room = G0 / 2 - Math.min(2 * z, G0 / 4), n = f.length - 1; if (n < 1 || n * 3 * z <= room || new Set(f.map((o) => Math.round(far(o) / z))).size * 2 <= n) continue;   // 行き先がほとんど同じ列なら、詰めても重なるのでそのまま
      const st = Math.min(3 * z, Math.max(room + G0 * 0.2, Math.min(2 * room, n * 2 * z)) / n); f.forEach((o, i) => put(o, gap(o) / 2 - G0 / 2 + room - (n - i) * st));
    }
  }
  const map = run((r, da, db) => { const keep = da || db || r.pa !== undefined || r.pb !== undefined; return { ...ktPath(r.A, r.B, r.rt, r.e.m, r.oa || 0, r.ob || 0, r.sh, keep ? (r.e.ja ? da : r.sa) : undefined, keep ? (r.e.jb ? db : ktTied(r.e) ? r.sb : undefined) : undefined, r.pa ?? r.e.pa, r.pb ?? r.e.pb), rt: r.rt, A: r.A }; });
  ktMarkSpots(map, z); _kt = { sig, map }; return map;
}
// 印をはじめに置く所（道のりの割合 R.mk0）。いちばん長い所の真ん中。ほかの配線と重なる・交わる所なら、その配線だけが通るいちばん長い所の真ん中
function ktMarkSpots(map, z) {
  const S = [], m = 2.6 * z, e = 1.5 * z;
  for (const [id, R] of map) { let sum = 0; R.seg = []; for (let i = 0; i + 1 < R.pts.length; i++) { const a = R.pts[i], b = R.pts[i + 1], d = G.dist(a, b); if (d > 1e-9) { const s = { id, a, b, d, at: sum }; S.push(s); R.seg.push(s); } sum += d; } R.len = sum; }
  for (const [id, R] of map) {
    if (!R.seg.length) continue; const big = R.seg.reduce((p, q) => (q.d > p.d + 1e-6 ? q : p));
    const free = (s) => {   // 線分 s の上の、ほかの配線がない範囲
      const u = G.norm(G.sub(s.b, s.a)), n = { x: -u.y, y: u.x }, cut = [];
      for (const o of S) {
        if (o.id === id) continue; const P = G.sub(o.a, s.a), Q = G.sub(o.b, s.a), h = G.dot(P, n), k = G.dot(Q, n); if (Math.min(h, k) > e || Math.max(h, k) < -e) continue;
        const p = G.dot(P, u), q = G.dot(Q, u); let l = [p, q]; if (Math.abs(h - k) > 2 * e) { const t = Math.max(0, Math.min(1, h / (h - k))), c = p + (q - p) * t; l = [c, c]; }
        const lo = Math.min(...l) - m, hi = Math.max(...l) + m; if (hi > 0 && lo < s.d) cut.push([lo, hi]);
      }
      const out = []; let x = 0; for (const [a, b] of cut.sort((a, b) => a[0] - b[0])) { if (a > x) out.push([x, a]); x = Math.max(x, b); } if (x < s.d) out.push([x, s.d]); return out;
    };
    let at = big.at + big.d / 2;
    if (!free(big).some(([a, b]) => a <= big.d / 2 && b >= big.d / 2)) { let w = 0; for (const s of R.seg) for (const [a, b] of free(s)) if (b - a > w + 1e-6) { w = b - a; at = s.at + (a + b) / 2; } }
    R.mk0 = at / R.len;
  }
}
// 線の途中につく端の点を、今の線の上へ（followAnno から）
function ktSync() {
  const l = Object.values(doc.ents).filter((e) => e.type === 'wire' && (e.ja || e.jb)); if (!l.length) return;
  for (let i = 0; i < 5; i++) {
    const m = ktRoutes(); let mv = 0; const to = (p, q) => { const o = doc.pts[p]; if (!o || !q) return; mv = Math.max(mv, G.dist(o, q)); o.x = q.x; o.y = q.y; };
    for (const e of l) { const R = m.get(e.id); if (!R) continue; if (e.ja) to(e.a, R.pts[0]); if (e.jb) to(e.b, R.pts[R.pts.length - 1]); else if (!e.sb) { const b = doc.pts[e.b], a = doc.pts[e.a]; if (b.follow === e.a) to(e.b, { x: a.x + b.fx, y: a.y + b.fy }); } }
    if (mv < 1e-9) return;
  }
}

// ---------- 描く部品（図面の座標）{ lines: [[a, b]], tris, dots, dash, texts: [{ x, y(文字の下), s, h, al: l/c/r }] } ----------
const ktEmpty = () => ({ lines: [], tris: [], dots: [], texts: [], dash: false });
function ktSymParts(e, c, z, o = ktEmpty()) {
  const S = ktShape(e), P = (x, y) => ({ x: c.x + x * z, y: c.y + y * z }), w = S.w / 2, h = S.h / 2;
  if (!S.open) for (const [a, b, d, f] of [[-w, -h, w, -h], [w, -h, w, h], [w, h, -w, h], [-w, h, -w, -h]]) o.lines.push([P(a, b), P(d, f)]);
  for (const [a, b, d, f] of S.ln) o.lines.push([P(a, b), P(d, f)]);
  for (const t of S.fi || []) o.tris.push(t.map(([a, b]) => P(a, b))); for (const [a, b, r] of S.dt || []) o.dots.push({ c: P(a, b), r: r * z });
  if (e.t) {
    if (S.num) { const p = P(S.num[0], S.num[1]); o.texts.push({ ...p, s: e.t, h: (S.num[3] || 2.6) * z, al: S.num[2] }); } else {
      const l = e.t.split('/'), th = Math.min(4 * Math.min(1, S.h / 10), S.w * 0.84 / Math.max(0.1, ...l.map(textWidth)), S.h * 0.7 / (l.length * 1.25)); l.forEach((s, i) => o.texts.push({ ...P(0, ((l.length - 1) / 2 - i) * th * 1.25 - th * 0.37), s, h: th * z, al: 'c' }));
    }
  }
  const lb = ktLines(e.lb), H = 3, G0 = 1.45;
  lb.forEach((s, i) => {
    const at = ktAt(e), y = at === 'u' ? h + 1.5 + (lb.length - 1 - i) * H * G0 : at === 'd' ? -h - 1.2 - H - i * H * G0 : ((lb.length - 1) / 2 - i) * H * G0 - H * 0.37;
    o.texts.push({ ...P(at === 'l' ? -w - 1.8 : at === 'r' ? w + 1.8 : 0, y), s, h: H * z, al: at === 'l' ? 'r' : at === 'r' ? 'l' : 'c' });
  });
  o.dash = !!e.old; return o;
}
// 配線種の印: 線分 a-b の上の M（なければ真ん中）に、斜線と文字
function ktMark(o, a, b, cab, z, M = G.mid(a, b)) {
  if (!cab) return;
  const u = G.norm(G.sub(b, a)), flat = Math.abs(u.x) >= Math.abs(u.y), d = flat ? { x: 0.65, y: 1.25 } : { x: 1.25, y: 0.65 }, n = Math.max(0, Math.min(6, cab.sl | 0));
  for (let i = 0; i < n; i++) { const c = G.add(M, G.mul(flat ? { x: 1, y: 0 } : { x: 0, y: 1 }, (i - (n - 1) / 2) * 1.2 * z)); o.lines.push([G.sub(c, G.mul(d, z)), G.add(c, G.mul(d, z))]); }
  if (cab.tx) o.texts.push(flat ? { x: M.x, y: M.y + (n ? 1.7 : 0.8) * z, s: cab.tx, h: 2.4 * z, al: 'c' } : { x: M.x + (n ? 1.8 : 0.9) * z, y: M.y - 0.9 * z, s: cab.tx, h: 2.4 * z, al: 'l' });
}
// 印を描く所 { a, b, M }（線分 a-b の上の M）。角にはかからないように、線分の中へ寄せる
function ktMarkAt(e, p, z, mk = e.mk) {
  if (e.mk === undefined && e.in) mk = ktInClear(e, p, z, mk);
  const d = p.slice(1).map((q, i) => G.dist(p[i], q)), sum = d.reduce((s, v) => s + v, 0); if (!(sum > 0)) return null;
  let i = 0, t; if (Number.isFinite(mk)) { t = Math.max(0, Math.min(1, mk)) * sum; while (i < d.length - 1 && t > d[i]) t -= d[i++]; } else { d.forEach((v, k) => { if (v > d[i] + 1e-6) i = k; }); t = d[i] / 2; }
  const m = Math.min(d[i] / 2, (Math.max(0, (ktCable(e.w)?.sl | 0) - 1) * 0.6 + 1.2) * z); t = Math.max(m, Math.min(d[i] - m, t));
  return { a: p[i], b: p[i + 1], M: G.add(p[i], G.mul(G.sub(p[i + 1], p[i]), d[i] ? t / d[i] : 0)) };
}
function ktWireParts(e, R, z) {
  const o = ktEmpty(), p = R.pts, K = ktMarkAt(e, p, z, e.mk ?? R.mk0), S = ktInSpots(e, p, z);
  for (let i = 0; i + 1 < p.length; i++) if (G.dist(p[i], p[i + 1]) > 1e-9) { const on = S.filter((s) => s.i === i); if (on.length) o.lines.push(...ktInCut(p[i], p[i + 1], on, z)); else o.lines.push([p[i], p[i + 1]]); }
  for (const s of S) { const k = ktKind(s.x.kb); if (k) (o.sub ||= []).push({ ...ktSymParts(ktInSym(s.x), s.M, z), aci: k.aci }); else ktSymParts(ktInSym(s.x), s.M, z, o); }
  if (K) ktMark(o, K.a, K.b, ktCable(e.w), z, K.M);
  for (const [j, q] of [['ja', p[0]], ['jb', p[p.length - 1]]]) if (e[j]) o.dots.push({ c: q, r: 0.75 * z });   // 分かれる所の ●
  if (!ktTied(e)) {
    let i = p.length - 2; while (i > 0 && G.dist(p[i], p[i + 1]) < 1e-9) i--;
    const E = p[p.length - 1], u = G.norm(G.sub(E, p[i])), l = ktLines(e.to), H = 3, flat = Math.abs(u.x) >= Math.abs(u.y);
    if (e.arw) { const m = endMarks(E, u, 'arrow', 2.6 * z); o.lines.push(...m.lines); o.tris.push(...m.tris); o.dots.push(...m.dots); }
    const over = flat && i > 0 && e.arw;   // 曲がった先の矢印は、となりと重ならないように文字を上に
    l.forEach((s, k) => {
      const up = l.length - 1 - k;
      if (over) o.texts.push({ x: E.x, y: E.y + (1.7 + up * H * 1.45) * z, s, h: H * z, al: 'c' });
      else if (flat) o.texts.push({ x: E.x + Math.sign(u.x) * 1.5 * z, y: E.y + ((l.length - 1) / 2 - k) * H * 1.45 * z - H * 0.37 * z, s, h: H * z, al: u.x > 0 ? 'l' : 'r' });
      else o.texts.push({ x: E.x, y: E.y + (u.y > 0 ? 1.5 + up * H * 1.45 : -1.2 - H - k * H * 1.45) * z, s, h: H * z, al: 'c' });
    });
  }
  return o;
}
// 凡例に出すもの（見えているレイヤーの記号・配線種を、置いた順に 1 つずつ）
function ktUsed(leg) {
  const s = new Map(), w = new Set();
  for (const id in doc.ents) { const e = doc.ents[id]; if (!isKt(e) || !entVisible(e)) continue; if (e.type === 'sym') { if (leg && e.nl) continue; const k = ktKey(e); if (!s.has(k)) s.set(k, e); } else if (e.type === 'wire' && ktCable(e.w)) w.add(e.w); }
  for (const { e, x } of ktInAll()) if (entVisible(e)) { const y = ktInSym(x), k = ktKey(y); if (!s.has(k)) s.set(k, y); }
  return { syms: [...s.values()], cables: ktCables().filter((c) => w.has(c.id)) };
}
const KT_LEG_W = 180;
// 凡例を折り返す幅（紙の mm）。図枠があれば、その右の枠線までに収める。前の版の 180 は、手で決めた幅ではないので「自動」とみなす
function ktLegMax(e, p, z) {
  const S = doc.sheet?.size && SHEET_SIZES[doc.sheet.size], w = S ? S.w - SHEET_MARGIN * 2 : 0, x = p.x / z, room = x >= 0 && x < w - 45 ? w - x - 5 : Infinity, own = e.wd > 0 && (e.wf || e.wd !== KT_LEG_W) ? e.wd : 0;
  return Math.min(own || (room < Infinity ? room : KT_LEG_W), room);
}
function ktLegendParts(e, p, z) {
  const o = ktEmpty(), W = ktLegMax(e, p, z), P = (x, y) => ({ x: p.x + x * z, y: p.y - y * z }), T = 2.6, R = 3.8, { syms, cables } = ktUsed(true); let y = 0;
  const row = (title, cells) => {
    if (!cells.length) return;
    o.texts.push({ ...P(1, y + 5), s: title, h: 3 * z, al: 'l' }); let x = 6, n = 0; y += 7;
    for (const c of cells) {
      const cw = Math.max(c.w, c.min || 0, ...c.l.map((s) => textWidth(s) * T)) + 6;
      if (x > 6 && x + cw > W) { y += c.h + 2 + n * R + 3; x = 6; n = 0; }
      c.put(P(x + cw / 2, y + c.h / 2)); c.l.forEach((s, i) => o.texts.push({ ...P(x + cw / 2, y + c.h + 3.6 + i * R), s, h: T * z, al: 'c' }));
      n = Math.max(n, c.l.length); x += cw; o.wide = Math.max(o.wide || 0, x);
    }
    y += cells[0].h + 2 + n * R + 3;
  };
  const dashed = [];
  row('【凡例】', syms.map((s) => ({ w: ktShape(s).w, h: 13, l: [s.n, ...ktLines(s.m)].filter(Boolean), put: (c) => { const q = ktSymParts({ ...s, lb: '' }, c, z); (s.old ? dashed : o.lines).push(...q.lines); o.texts.push(...q.texts); o.tris.push(...q.tris); o.dots.push(...q.dots); } })));
  row('【配線種】', cables.map((c) => ({ w: 20, h: 7, l: [c.n, c.note].filter(Boolean), put: (q) => { const a = { x: q.x - 10 * z, y: q.y - 1 * z }, b = { x: q.x + 10 * z, y: q.y - 1 * z }; o.lines.push([a, b]); ktMark(o, a, b, c, z); } })));
  const kinds = ktKinds().filter((k) => Object.values(doc.ents).some((x) => entVisible(x) && (x.kb === k.id || ktIns(x).some((v) => v.kb === k.id))));
  o.sub = kinds.map((k) => ({ ...ktEmpty(), aci: k.aci }));
  row('【施工区分】', kinds.map((k, i) => ({ w: 14, h: 4, l: [], put: (c) => { const q = o.sub[i]; q.lines.push([{ x: c.x - 7 * z, y: c.y }, { x: c.x + 7 * z, y: c.y }]); q.texts.push({ x: c.x, y: c.y - 4.6 * z, s: k.n, h: T * z, al: 'c' }); }, min: textWidth(k.n) * T })));
  if (!y) { const s = '凡例（記号や配線を置くと、ここに出ます）'; o.texts.push({ ...P(2, 7), s, h: 3 * z, al: 'l' }); o.wide = textWidth(s) * 3 + 4; y = 11; }
  o.lines.push([P(0, 0), P(o.wide, 0)]); o.dashed = dashed; o.box = { x0: p.x, x1: p.x + o.wide * z, y1: p.y, y0: p.y - y * z };
  return o;
}
// ---------- 施工区分の表 ----------
const KT_WORK_W = 170, KT_JOB = '　手配・取付・結線・調整';
// 図の色分けから作る行 { 行の名前: { s, k: 区分の id の集まり } }
function ktWorkAuto() {
  const m = new Map(), put = (src, s, kb, id, i) => { if (!m.has(src)) m.set(src, { s, k: new Set(), ids: [], qs: [] }); const r = m.get(src); r.k.add(kb); if (i === undefined) r.ids.push(id); else r.qs.push({ id, i }); }, l = Object.values(doc.ents).filter((e) => entVisible(e) && ktKind(e.kb));
  for (const e of l) if (e.type === 'sym') { const n = ktLines(e.n)[0] || e.t; if (n) put(n, n + KT_JOB, e.kb, e.id); }
  for (const { e, x } of ktInAll()) if (entVisible(e) && ktKind(x.kb)) { const n = ktInName(x); put(n, n + KT_JOB, x.kb, e.id, ktIns(e).indexOf(x)); }
  for (const e of l) if (e.type === 'wire') { if (/^AC/i.test(e.to || '')) put('#ac', `電源（${ktLines(e.to)[0]}）　手配・設置`, e.kb, e.id); else put('#wire', '各種配管・配線工事', e.kb, e.id); }
  return m;
}
// 表の行。auto = 図から作った行（印は図の色分けで決まる）
function ktWorkRows(e) {
  const m = ktWorkAuto(), out = [];
  for (const r of e.rows || []) { if (!r.src) { out.push({ s: r.s, k: new Set(r.k) }); continue; } const a = m.get(r.src); m.delete(r.src); if (a) out.push({ src: r.src, def: a.s, s: r.s ?? a.s, k: a.k, auto: true, off: !!r.off }); }
  for (const [src, a] of m) out.push({ src, def: a.s, s: a.s, k: a.k, auto: true });
  return out;
}
function ktWrap(s, w) { const out = []; for (const l of String(s).split('\n')) { let c = ''; for (const ch of l) { if (c && textWidth(c + ch) > w) { out.push(c); c = ''; } c += ch; } out.push(c); } return out; }
function ktWorkParts(e, p, z) {
  const o = ktEmpty(), P = (x, y) => ({ x: p.x + x * z, y: p.y - y * z }), T = 3, LH = 4.3, PAD = 1.3, kinds = ktKinds(), cw = kinds.map((k) => Math.max(15, textWidth(k.n) * T + 4)), all = cw.reduce((a, b) => a + b, 0);
  const W = Math.max(e.wd > 0 ? e.wd : KT_WORK_W, all + 50), left = W - all, cx = kinds.map((_, i) => left + cw.slice(0, i).reduce((a, b) => a + b, 0)), ys = [0];
  o.sub = kinds.map((k) => ({ ...ktEmpty(), aci: k.aci }));
  let y = LH + PAD * 2; const base = (y0, i) => y0 + PAD + (i + 0.5) * LH + T * 0.37;
  o.texts.push({ ...P(left / 2, base(0, 0)), s: '施工内容', h: T * z, al: 'c' }); kinds.forEach((k, i) => o.sub[i].texts.push({ ...P(cx[i] + cw[i] / 2, base(0, 0)), s: k.n, h: T * z, al: 'c' })); ys.push(y);
  const rows = ktWorkRows(e).filter((r) => !r.off);
  for (const r of rows.length ? rows : [{ s: '（記号や配線に施工区分を付けると、ここに行ができます）', k: new Set() }]) {
    const l = ktWrap(r.s, (left - 4) / T); l.forEach((s, i) => o.texts.push({ ...P(2, base(y, i)), s, h: T * z, al: 'l' }));
    kinds.forEach((k, i) => { if (r.k.has(k.id)) o.sub[i].texts.push({ ...P(cx[i] + cw[i] / 2, base(y, (l.length - 1) / 2)), s: '〇', h: T * z, al: 'c' }); });
    y += l.length * LH + PAD * 2; ys.push(y);
  }
  for (const q of ys) o.lines.push([P(0, q), P(W, q)]); for (const x of [0, ...cx, W]) o.lines.push([P(x, 0), P(x, y)]);
  o.box = { x0: p.x, x1: p.x + W * z, y1: p.y, y0: p.y - y * z }; return o;
}
// 部屋・階の囲み。P(点の id) = 位置
const ktUnion = (l) => l.reduce((a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
function ktPartsBox(o) {
  if (o.box) return o.box; const l = [];
  for (const s of [...o.lines, ...o.tris]) for (const p of s) l.push({ x0: p.x, x1: p.x, y0: p.y, y1: p.y });
  for (const t of o.texts) { const [x, w] = ktTextX(t); l.push({ x0: x, x1: x + w, y0: t.y - t.h * 0.2, y1: t.y + t.h }); }
  return ktUnion(l);
}
function ktRoomParts(e, P, z) {
  const o = ktEmpty(), at = ktSymAt(), own = new Set(e.ps), l = e.ps.map((p) => ktPartsBox(ktSymParts(at.get(p) || { k: 'box' }, P(p), z)));
  for (const [id, R] of ktRoutes()) { const x = doc.ents[id]; if (x?.in) for (const s of ktInSpots(x, R.pts, z)) { const q = x[s.x.end], c = !x['j' + s.x.end] && own.has(q) && at.get(q); if (!c || s.x.d > 25) continue; const f = PT(q), t = P(q), h = KT_IN_H * z, v = G.add(s.M, G.sub(t, f)); l.push({ x0: v.x - h, x1: v.x + h, y0: v.y - h, y1: v.y + h }); } }   // 記号のすぐそばの、線の途中の記号
  // 中に小さい囲みがあれば、それごと囲む。枠のときは、行き先だけの配線も入れる
  for (const id in doc.ents) {
    const x = doc.ents[id];
    if (x.type === 'room' && x.id !== e.id && x.ps.length < e.ps.length && x.ps.every((p) => own.has(p))) l.push(ktPartsBox(ktRoomParts(x, P, z)));
    else if (e.fr && x.type === 'wire' && !ktTied(x) && own.has(x.a)) { const R = ktRoutes().get(id); if (R) { const a = PT(x.a), b = P(x.a); l.push(ktPartsBox(ktShift(ktWireParts(x, R, z), b.x - a.x, b.y - a.y))); } }
  }
  const b = ktUnion(l), n = ktLines(e.n), H = 3, m = 4 * z, x0 = b.x0 - m, x1 = b.x1 + m, line = (...a) => o.lines.push([{ x: a[0], y: a[1] }, { x: a[2], y: a[3] }]);
  if (e.fr) {
    const y0 = b.y0 - m, y1 = b.y1 + m + n.length * H * 1.45 * z; line(x0, y0, x1, y0); line(x1, y0, x1, y1); line(x1, y1, x0, y1); line(x0, y1, x0, y0);
    n.forEach((s, i) => o.texts.push({ x: x0 + 1.5 * z, y: y1 - (1.2 + H + i * H * 1.45) * z, s, h: H * z, al: 'l' }));
  } else {
    const y1 = b.y0 - 1 * z, y0 = y1 - m; line(x0, y1, x0, y0); line(x0, y0, x1, y0); line(x1, y0, x1, y1);
    n.forEach((s, i) => o.texts.push({ x: (x0 + x1) / 2, y: y0 - (1.5 + H + i * H * 1.45) * z, s, h: H * z, al: 'c' }));
  }
  return o;
}
function ktShift(o, dx, dy) {
  const q = (p) => ({ ...p, x: p.x + dx, y: p.y + dy }), l = (a) => (a || []).map((s) => s.map(q));
  return { ...o, lines: l(o.lines), tris: l(o.tris), dashed: l(o.dashed), dots: o.dots.map((d) => ({ ...d, c: q(d.c) })), texts: o.texts.map(q), ...(o.sub ? { sub: o.sub.map((s) => ktShift(s, dx, dy)) } : {}), ...(o.box ? { box: { x0: o.box.x0 + dx, x1: o.box.x1 + dx, y0: o.box.y0 + dy, y1: o.box.y1 + dy } } : {}) };
}
function ktParts(e, at) {
  const z = ktZ();
  if (e.type === 'sym') return ktSymParts(e, at || PT(e.p), z);
  if (e.type === 'legend') return ktLegendParts(e, at || PT(e.p), z);
  if (e.type === 'work') return ktWorkParts(e, at || PT(e.p), z);
  if (e.type === 'room') return ktRoomParts(e, at || PT, z);
  const R = ktRoutes().get(e.id); return R ? ktWireParts(e, R, z) : ktEmpty();
}
const ktTextX = (t) => { const w = textWidth(t.s) * t.h; return [t.al === 'c' ? t.x - w / 2 : t.al === 'r' ? t.x - w : t.x, w]; };
function ktBox(e, at) {
  const o = ktParts(e, at); if (o.box) return o.box; const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const put = (x, y) => { b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); };
  for (const l of [...o.lines, ...o.tris]) for (const p of l) put(p.x, p.y);
  for (const t of o.texts) { const [x, w] = ktTextX(t); put(x, t.y - t.h * 0.2); put(x + w, t.y + t.h); }
  return b;
}
const ktCorners = (e) => { const b = ktBox(e); return [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }]; };
// 範囲選択に使う形: 配線は通り道、ほかは外形
function ktSamples(e) { if (e.type === 'wire') { const R = ktRoutes().get(e.id); return R ? R.pts : [PT(e.a), PT(e.b)]; } const c = ktCorners(e); return [...c, c[0]]; }
function ktNearest(e, p) {
  const inBox = (b) => { const q = { x: Math.max(b.x0, Math.min(b.x1, p.x)), y: Math.max(b.y0, Math.min(b.y1, p.y)) }; return { p: q, d: G.dist(p, q), t: 0 }; };
  if (ktTable(e)) { const r = inBox(ktBox(e)); return r.d ? r : { ...r, d: 5.5 / view.s }; }   // 凡例の上に重なった図形を先に選ぶ
  let best = { p, d: Infinity, t: 0 }; const o = ktParts(e), z = ktZ();
  if (e.type === 'sym') { const c = PT(e.p), S = ktShape(e); best = inBox({ x0: c.x - S.w / 2 * z, x1: c.x + S.w / 2 * z, y0: c.y - S.h / 2 * z, y1: c.y + S.h / 2 * z }); }
  else for (const [a, b] of o.lines) { const r = G.segNearest(p, a, b), d = G.dist(p, r.p); if (d < best.d) best = { p: r.p, d, t: r.t }; }
  for (const t of o.texts) { const [x, w] = ktTextX(t), r = inBox({ x0: x, x1: x + w, y0: t.y, y1: t.y + t.h }); if (r.d < best.d) best = r; }
  return best;
}

// ---------- 画面・印刷・DXF ----------
function ktDraw(e, color, hi, at, parts) {
  const o = parts || ktParts(e, at), path = (l) => { ctx.beginPath(); for (const [a, b] of l) { const p = toS(a), q = toS(b); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); } };
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.setLineDash([]);
  if (hi && ktTable(e)) { const a = toS({ x: o.box.x0, y: o.box.y1 }), b = toS({ x: o.box.x1, y: o.box.y0 }); ctx.setLineDash([4, 3]); ctx.lineWidth = 1; ctx.strokeStyle = color; ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y); ctx.setLineDash([]); }
  else if (hi) { path(o.lines); ctx.strokeStyle = 'rgba(0,162,255,.22)'; ctx.lineWidth = 7; ctx.stroke(); }
  const dl = [5, 3].map((v) => Math.max(1.5, v * Math.min(1, ktZ() * view.s / 3)));
  ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = hi ? 2 : 1.5;
  ctx.setLineDash(o.dash || entLayer(e)?.dash ? dl : []); path(o.lines); ctx.stroke();
  if (o.dashed?.length) { ctx.setLineDash(dl); path(o.dashed); ctx.stroke(); }
  ctx.setLineDash([]);
  for (const t of o.tris) { ctx.beginPath(); t.forEach((p, i) => { const s = toS(p); if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y); }); ctx.closePath(); ctx.fill(); }
  for (const d of o.dots) { const s = toS(d.c); ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(2, d.r * view.s), 0, TAU); ctx.fill(); }
  ctx.textBaseline = 'alphabetic';
  for (const t of o.texts) {
    const s = toS(t), fs = t.h * view.s; if (fs < 1.5) continue;
    ctx.font = `${fs}px ${TEXT_FONT}`; ctx.textAlign = { l: 'left', c: 'center', r: 'right' }[t.al]; ctx.fillText(t.s, s.x, s.y);
  }
  ctx.restore();
  for (const q of o.sub || []) ktDraw({ type: 'sub', layer: e.layer }, hi || color === COL.preview ? color : aciHex(q.aci), false, null, q);   // 区分ごとの色の所
}
