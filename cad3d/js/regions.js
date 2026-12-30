// ============================================================
// スケッチの線から、押し出しに使える「囲まれた領域」（プロファイル）を全部見つける
//   交わる線は交点で分ける（Fusion と同じように、線で区切られた所がそれぞれ選べる）
//   region = { outer: [piece], holes: [[piece]], ents: [外側の図形 id], poly, holePolys, area, pt }
//   文字は 1 つの文字列が 1 つの領域（text: true、shapes = 部分ごとの { outer, holes, poly, holePolys }。poly は拾いやすいように全体の枠）
//   piece  = { a, b } | { a, b, q: [制御点] } | { a, b, c, r, s }   s = 回る角度（+ が反時計回り）。円まるごとは a と b が同じ
// ============================================================
import { textReady, isTextProfile, textShapes } from '#text';
const TOL = 1e-4;
const at = (g, t) => (g.c ? { x: g.c.x + g.r * Math.cos(g.a0 + g.s * t), y: g.c.y + g.r * Math.sin(g.a0 + g.s * t) } : G.lerp(g.a, g.b, t));
export function piecePts(g, dev = 0.05) {   // 始点を含み終点は含まない折れ線
  if (g.q) { const p = [g.a, ...g.q, g.b]; return Array.from({ length: 10 }, (_, i) => { let l = p; for (const t = i / 10; l.length > 1;) l = l.slice(1).map((b, k) => ({ x: l[k].x + (b.x - l[k].x) * t, y: l[k].y + (b.y - l[k].y) * t })); return [l[0].x, l[0].y]; }); }
  if (!g.c) return [[g.a.x, g.a.y]];
  const n = Math.max(2, Math.ceil(Math.abs(g.s) / Math.min(0.2, 2 * Math.acos(1 - Math.min(0.5, dev / g.r))))), a0 = Math.atan2(g.a.y - g.c.y, g.a.x - g.c.x);
  return Array.from({ length: n }, (_, i) => [g.c.x + g.r * Math.cos(a0 + (g.s * i) / n), g.c.y + g.r * Math.sin(a0 + (g.s * i) / n)]);
}
const rev = (g) => (g.c ? { ...g, a: g.b, b: g.a, s: -g.s } : { ...g, a: g.b, b: g.a });
export const area = (p) => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return s / 2; };
export function inPoly(x, y, p) {
  let ins = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) ins = !ins;
  return ins;
}
export const inRegion = (r, x, y) => inPoly(x, y, r.poly) && !r.holePolys.some((h) => inPoly(x, y, h));

// 2D 版のテンプレートのトロヨケ（裏の形の破線）は、錠の図と一緒のときは形に数えない（profile.js にも同じもの）
const refLayer = (d, l) => !!l?.ref && Object.values(d.ents).some((e) => e.layer === l.of);
function curves(d) {
  const lay = new Map((d.layers || []).map((l) => [l.id, l])), base = d.layers?.[0], out = [], ref = new Set((d.layers || []).filter((l) => refLayer(d, l)));
  for (const id in d.ents) {
    const e = d.ents[id], l = lay.get(e.layer) || base;
    if (e.cons || !['line', 'circle', 'arc'].includes(e.type) || l?.visible === false || l?.frame || ref.has(l)) continue;
    const P = (k) => { const p = d.pts[e[k]]; return { x: p.x, y: p.y }; };
    if (e.type === 'line') { const a = P('a'), b = P('b'), len = G.dist(a, b); if (len > TOL) out.push({ id, a, b, len }); continue; }
    const c = P('c');
    if (e.type === 'circle') { if (e.r > TOL) out.push({ id, c, r: e.r, a0: 0, s: TAU, full: true, len: TAU * e.r }); continue; }
    const a = P('a'), b = P('b'), r = G.dist(a, c), a0 = G.ang(G.sub(a, c)), s = G.wrap2pi(G.ang(G.sub(b, c)) - a0) || TAU;
    if (r > TOL) out.push({ id, a, b, c, r, a0, s, len: r * s });
  }
  return out;
}
const paramOf = (g, p) => {   // 曲線の上の点 → 0〜1（外なら null）
  if (!g.c) { const t = G.projT(p, g.a, g.b); return t * g.len < -TOL || (t - 1) * g.len > TOL || G.dist(G.lerp(g.a, g.b, t), p) > TOL ? null : Math.max(0, Math.min(1, t)); }
  if (Math.abs(G.dist(p, g.c) - g.r) > TOL) return null;
  let u = G.wrap2pi(G.ang(G.sub(p, g.c)) - g.a0); if ((TAU - u) * g.r < TOL) u = 0;
  if (g.full) return u / TAU;
  return u * g.r > g.len + TOL ? null : Math.min(1, u / g.s);
};
const cross = (g, h) => (!g.c && !h.c ? [G.llInter(g.a, g.b, h.a, h.b)].filter(Boolean) : !g.c ? G.lcInter(g.a, g.b, h.c, h.r) : !h.c ? G.lcInter(h.a, h.b, g.c, g.r) : G.ccInter(g.c, g.r, h.c, h.r));

const cache = new WeakMap();
export function regionsOf(d) {
  if (cache.has(d)) return cache.get(d);
  const cs = curves(d), cuts = cs.map((g) => (g.full ? [] : [0, 1]));
  for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
    const g = cs[i], h = cs[j], pts = cross(g, h);
    for (const [u, k] of [[g, h], [h, g]]) if (!u.full) pts.push(u.a, u.b);   // 相手の線の上に乗っている端点
    for (const p of pts) { const t = paramOf(g, p), u = paramOf(h, p); if (t !== null && u !== null) { cuts[i].push(t); cuts[j].push(u); } }
  }
  // 節点（近い点は同じ点に）
  const grid = new Map(), nodes = [];
  const node = (p) => {
    const kx = Math.round(p.x / (TOL * 4)), ky = Math.round(p.y / (TOL * 4));
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const n = grid.get(kx + i + ',' + (ky + j)); if (n !== undefined && G.dist(nodes[n], p) < TOL * 3) return n; }
    nodes.push({ x: p.x, y: p.y }); grid.set(kx + ',' + ky, nodes.length - 1); return nodes.length - 1;
  };
  const edges = [], loops = [], seen = new Set();
  cs.forEach((g, i) => {
    const ts = [...new Set(cuts[i])].sort((a, b) => a - b).filter((t, k, a) => !k || (t - a[k - 1]) * g.len > TOL * 2);
    if (g.full && ts.length > 1 && (1 - ts[ts.length - 1] + ts[0]) * g.len < TOL * 2) ts.pop();
    if (g.full && !ts.length) { const p = at(g, 0); loops.push([{ a: p, b: p, c: g.c, r: g.r, s: TAU, id: g.id }]); return; }
    const n = g.full ? ts.length : ts.length - 1;
    for (let k = 0; k < n; k++) {
      const t0 = ts[k], t1 = g.full && k === n - 1 ? ts[0] + 1 : ts[k + 1], A = node(at(g, t0)), B = node(at(g, t1)), m = at(g, (t0 + t1) / 2);
      if (A === B && !(g.c && (t1 - t0) * g.len > TOL * 8)) continue;
      const key = [A, B].sort((a, b) => a - b).join() + ':' + Math.round(m.x / 0.001) + ',' + Math.round(m.y / 0.001);   // 重なった線は 1 本に
      if (seen.has(key)) continue; seen.add(key);
      const p = { a: nodes[A], b: nodes[B], id: g.id }; if (g.c) Object.assign(p, { c: g.c, r: g.r, s: g.s * (t1 - t0) });
      if (A === B) { loops.push([{ ...p, s: TAU }]); continue; }
      edges.push({ A, B, p, len: g.len * (t1 - t0) });
    }
  });
  // 行き止まりの線を外す
  for (let again = true; again;) {
    again = false; const deg = new Map();
    for (const e of edges) { deg.set(e.A, (deg.get(e.A) || 0) + 1); deg.set(e.B, (deg.get(e.B) || 0) + 1); }
    for (let i = edges.length - 1; i >= 0; i--) if (deg.get(edges[i].A) < 2 || deg.get(edges[i].B) < 2) { edges.splice(i, 1); again = true; }
  }
  const adj = new Map(), halves = [];
  for (const e of edges) { const f = { from: e.A, to: e.B, p: e.p, len: e.len }, b = { from: e.B, to: e.A, p: rev(e.p), len: e.len }; f.tw = b; b.tw = f; halves.push(f, b); for (const h of [f, b]) { if (!adj.has(h.from)) adj.set(h.from, []); adj.get(h.from).push(h); } }
  for (const l of adj.values()) {
    const dd = Math.min(...l.map((h) => h.len)) * 0.2;   // 少し進んだ所の向きで並べる（接する円弧と直線も区別できる）
    for (const h of l) { const p = h.p; let q; if (p.c) { const a = G.ang(G.sub(p.a, p.c)) + Math.sign(p.s) * dd / p.r; q = { x: p.c.x + p.r * Math.cos(a), y: p.c.y + p.r * Math.sin(a) }; } else q = G.add(p.a, G.mul(G.norm(G.sub(p.b, p.a)), dd)); h.ang = G.ang(G.sub(q, p.a)); }
    l.sort((a, b) => a.ang - b.ang);
  }
  const faces = [], backs = [];   // faces = 囲まれた所（反時計回り）/ backs = かたまりの外まわり（時計回り）
  const push = (pieces) => { const poly = pieces.flatMap((g) => piecePts(g)), a = area(poly), f = { pieces, poly, area: Math.abs(a) }; if (Math.abs(a) > 1e-6) (a > 0 ? faces : backs).push(f); };
  const comp = new Map(); let nc = 0;
  for (const s of adj.keys()) { if (comp.has(s)) continue; const st = [s]; comp.set(s, nc); while (st.length) for (const h of adj.get(st.pop())) if (!comp.has(h.to)) { comp.set(h.to, nc); st.push(h.to); } nc++; }
  const used = new Set();
  for (const h0 of halves) {
    if (used.has(h0)) continue; const pieces = []; let h = h0;
    do { used.add(h); pieces.push(h.p); const l = adj.get(h.to); h = l[(l.indexOf(h.tw) - 1 + l.length) % l.length]; } while (h !== h0 && !used.has(h));
    const n = [faces.length, backs.length]; push(pieces);
    for (const [L, k] of [[faces, n[0]], [backs, n[1]]]) if (L.length > k) L[k].comp = comp.get(h0.from);
  }
  for (const l of loops) { const c = nc++, n = faces.length; push(l); if (faces.length > n) faces[n].comp = c; push(l.map(rev)); backs[backs.length - 1].comp = c; }
  // かたまりごとの外まわりを、すぐ外の領域の穴にする
  for (const b of backs) {
    const [x, y] = b.poly[0]; let best = null;
    for (const f of faces) if (f.comp !== b.comp && f.area > b.area && inPoly(x, y, f.poly) && (!best || f.area < best.area)) best = f;
    if (best) (best.holes ??= []).push(b);
  }
  const out = faces.map((f) => ({ outer: f.pieces, holes: (f.holes || []).map((h) => h.pieces), poly: f.poly, holePolys: (f.holes || []).map((h) => h.poly), ents: [...new Set(f.pieces.map((p) => p.id))].sort(), area: f.area - (f.holes || []).reduce((s, h) => s + h.area, 0) }));
  for (const r of out) r.pt = insidePoint(r);
  const lay = new Map((d.layers || []).map((l) => [l.id, l])), txt = Object.values(d.ents).filter((e) => isTextProfile(d, e) && lay.get(e.layer)?.visible !== false && !lay.get(e.layer)?.frame);
  if (txt.length && !textReady()) return out;   // 書体を読み込むまでは文字なし（覚えておかない）
  for (const e of txt) {
    const sh = textShapes(d, e); if (!sh.length) continue; const all = sh.flatMap((q) => q.poly), t = ((e.ang || 0) * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
    const u = all.map(([x, y]) => x * c + y * s), v = all.map(([x, y]) => y * c - x * s), [u0, u1, v0, v1] = [Math.min(...u), Math.max(...u), Math.min(...v), Math.max(...v)], W = (a, b) => [a * c - b * s, a * s + b * c], m = W((u0 + u1) / 2, (v0 + v1) / 2);
    out.push({ text: true, shapes: sh, outer: [], holes: [], poly: [W(u0, v0), W(u1, v0), W(u1, v1), W(u0, v1)], holePolys: [], ents: [e.id], area: sh.reduce((q, x) => q + x.a, 0), pt: { x: m[0], y: m[1] } });
  }
  cache.set(d, out); return out;
}
function insidePoint(r) {   // 領域の内側の点（いちばん広く空いている水平線の中央）
  const ys = [...new Set([r.poly, ...r.holePolys].flat().map((p) => p[1]))].sort((a, b) => a - b); let best = null;
  const step = Math.max(1, Math.floor(ys.length / 24));
  for (let i = 0; i + step < ys.length; i += step) {
    const y = (ys[i] + ys[i + step]) / 2 + 1e-7, xs = [];
    for (const p of [r.poly, ...r.holePolys]) for (let k = 0, j = p.length - 1; k < p.length; j = k++) if ((p[k][1] > y) !== (p[j][1] > y)) xs.push(p[k][0] + ((y - p[k][1]) * (p[j][0] - p[k][0])) / (p[j][1] - p[k][1]));
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) { const w = Math.min(xs[k + 1] - xs[k], (ys[i + step] - ys[i]) * 4); if (!best || w > best.w) best = { w, x: (xs[k] + xs[k + 1]) / 2, y }; }
  }
  return best ? { x: best.x, y: best.y } : { x: r.poly[0][0], y: r.poly[0][1] };
}
// 保存しておいた選択 { ents, pt } に当たる領域（寸法を変えて形が動いても、囲む線の顔ぶれで見つける）
export function findRegion(d, ref) {
  let best = null;
  for (const r of regionsOf(d)) {
    const same = r.ents.filter((e) => ref.ents.includes(e)).length, j = same / (r.ents.length + ref.ents.length - same);
    const s = j + (inRegion(r, ref.pt.x, ref.pt.y) ? 0.3 : 0) - Math.min(0.1, G.dist(r.pt, ref.pt) * 1e-4);
    if ((j >= 0.5 || s > 0.25 && j > 0) && (!best || s > best.s)) best = { r, s };
  }
  return best?.r || null;
}
