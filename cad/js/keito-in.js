'use strict';
// ============================================================
// 系統図: 線の途中に入れる小さい記号（通電金具・2線変換アダプター）
//   wire.in = [{ k(形。ktShape の in), n・t(自分で作った記号の名前・文字), end('a' / 'b' どちらの端から数えるか), d(端から記号の中心まで。紙の mm), kb(施工区分) }]
//   線は 1 本のまま、記号の所だけ切って描く。端から数えるので、電気錠を動かしても、すぐそばに付いてくる
//   配列は書き換えずに、いつも新しく作る（増やした配線と同じ物を指さないように）
// ============================================================
const KT_IN_H = 2.5, KT_IN_GAP = 1.5;   // 記号の半分の大きさ・記号とのあき（紙の mm）
const ktIns = (e) => (e && e.type === 'wire' && Array.isArray(e.in) ? e.in.filter((x) => ktShape(x).in) : []);
const ktInFlip = (e) => ktIns(e).map((x) => ({ ...x, end: x.end === 'a' ? 'b' : 'a' }));   // 線の始めと終わりを入れ替えたとき
const ktInName = (x) => x.n || ktShape(x).label;
const ktInSym = (x) => ({ type: 'sym', k: x.k, t: x.t || '', n: ktInName(x), m: '' });
const ktInOf = (s) => ({ k: s.k, ...(kmIs(s.k) ? { n: s.n, ...(s.t ? { t: s.t } : {}) } : {}) });   // 選んだ記号 → 線の途中に入れる形
const ktInSame = (x, y) => ktKey(ktInSym(x)) === ktKey(ktInSym(y));
const ktInAll = () => Object.values(doc.ents).flatMap((e) => ktIns(e).map((x) => ({ e, x })));
function ktInSet(id, l) { const e = ENT(id); if (l.length) e.in = l; else delete e.in; }
const ktInKb = (x, kb) => { const { kb: _, ...r } = x; return kb ? { ...r, kb } : r; };
// 描く所 [{ x, M(中心), i(何番目の線分), t(線分の始めから) }]。角にはかからないように寄せる
function ktInSpots(e, pts, z) {
  const l = ktIns(e), h = KT_IN_H * z, seg = pts.slice(1).map((q, i) => G.dist(pts[i], q)), sum = seg.reduce((a, b) => a + b, 0); if (!l.length || !(sum > 0)) return [];
  const fit = seg.map((d, i) => i).filter((i) => seg[i] >= 2 * h), out = [];
  const put = (s) => {   // 道のり s にいちばん近い、記号が入る所
    let at = 0, best = null;
    seg.forEach((d, i) => { if (!fit.length ? d > 0 : fit.includes(i)) { const t = d >= 2 * h ? Math.max(h, Math.min(d - h, s - at)) : d / 2, g = Math.abs(at + t - s); if (!best || g < best.g - 1e-9) best = { g, i, t, s: at + t }; } at += d; });
    return best;
  };
  for (const end of ['b', 'a']) {
    let last = -Infinity;
    for (const x of l.filter((v) => v.end === end).sort((p, q) => p.d - q.d)) {
      const f = Math.max(x.d * z, last + 2 * h), r = put(end === 'b' ? sum - f : f); last = end === 'b' ? sum - r.s : r.s;
      out.push({ x, i: r.i, t: r.t, s: r.s, M: G.add(pts[r.i], G.mul(G.norm(G.sub(pts[r.i + 1], pts[r.i])), r.t)) });
    }
  }
  return out;
}
// 線分 a-b を、記号の所だけあけて描く
function ktInCut(a, b, on, z) {
  const u = G.norm(G.sub(b, a)), L = G.dist(a, b), out = []; let x = 0;
  for (const s of [...on].sort((p, q) => p.t - q.t)) { if (s.t - KT_IN_H * z > x + 1e-9) out.push([G.add(a, G.mul(u, x)), G.add(a, G.mul(u, s.t - KT_IN_H * z))]); x = Math.max(x, s.t + KT_IN_H * z); }
  if (x < L - 1e-9) out.push([G.add(a, G.mul(u, x)), b]); return out;
}
// 配線種の印が記号と重なるときに、あいている所のまん中へ（道のりの割合）
function ktInClear(e, pts, z, mk) {
  const S = ktInSpots(e, pts, z); if (!S.length) return mk; const seg = pts.slice(1).map((q, i) => G.dist(pts[i], q)), sum = seg.reduce((a, b) => a + b, 0), r = (KT_IN_H + 2.4) * z;
  let at = mk * sum; if (!Number.isFinite(at) || S.every((s) => Math.abs(s.s - at) >= r)) return mk;
  let w = 0, o = 0; seg.forEach((d, i) => { let x = 0; const cut = S.filter((s) => s.i === i).sort((p, q) => p.t - q.t); for (const [lo, hi] of [...cut.map((s) => [s.t - KT_IN_H * z, s.t + KT_IN_H * z]), [d, d]]) { if (lo - x > w + 1e-6) { w = lo - x; at = o + (x + lo) / 2; } x = Math.max(x, hi); } o += d; });
  return at / sum;
}

// ---------- 置く ----------
const ktInWires = (sid) => { const p = ENT(sid)?.p; return Object.values(doc.ents).filter((e) => e.type === 'wire' && entVisible(e) && entEditable(e)).flatMap((e) => [...(!e.ja && e.a === p ? [{ id: e.id, end: 'a' }] : []), ...(e.sb && e.b === p ? [{ id: e.id, end: 'b' }] : [])]); };
const ktInNext = (e, end) => { const l = ktIns(e).filter((x) => x.end === end); return l.length ? Math.max(...l.map((x) => x.d)) + 2 * KT_IN_H + KT_IN_GAP : KT_IN_GAP + KT_IN_H; };
// 指している所 { id(配線), x(入れる記号) } / { no: 置けない理由 } / null = 線も記号もない所
function ktInAim(sym, sx, sy) {
  const v = ktInOf(sym), w = toW(sx, sy), z = ktZ(), s = ktSymHit(sx, sy);
  if (s) {
    const l = ktInWires(s); if (!l.length) return { no: 'この記号には、まだ線がありません。先に「配線」でつないでから押してください' };
    const R = ktRoutes(), at = (o) => { const p = R.get(o.id)?.pts; return p ? G.dist(w, p[o.end === 'a' ? 0 : p.length - 1]) : Infinity; }, o = l.reduce((a, b) => (at(b) < at(a) ? b : a)), e = ENT(o.id);
    if (ktIns(e).some((x) => ktInSame(x, v) && x.end === o.end)) return { no: `${ktInName(v)}は、もう付いています` };
    return { id: o.id, x: { ...v, end: o.end, d: ktInNext(e, o.end) } };
  }
  const T = ktWireT(sx, sy); if (!T) return null; return { id: T.wire, x: { ...v, ...ktInAt(T.wire, w, z) } };
}
// 配線の上の、w にいちばん近い所を { end, d } に。近い方の端から数える
function ktInAt(id, w, z, end) {
  const p = ktRoutes().get(id).pts, n = ktOnPath(p, w); let sum = 0, at = 0, bd = Infinity;
  for (let i = 0; i + 1 < p.length; i++) { const q = G.segNearest(n.p, p[i], p[i + 1]).p, d = G.dist(q, n.p); if (d < bd - 1e-9) { bd = d; at = sum + G.dist(p[i], q); } sum += G.dist(p[i], p[i + 1]); }
  end ||= at < sum / 2 ? 'a' : 'b'; return { end, d: Math.max(KT_IN_GAP + KT_IN_H, Math.round((end === 'a' ? at : sum - at) / z * 2) / 2) };
}
const ktInAdd = (T) => ktInSet(T.id, [...ktIns(ENT(T.id)), T.x]);
function ktInGhost(T) { const e = ENT(T.id), R = ktRoutes().get(T.id); if (!R) return; const s = ktInSpots({ ...e, in: [...ktIns(e), T.x] }, R.pts, ktZ()).find((q) => q.x === T.x); if (s) ktDraw(ktInSym(T.x), COL.preview, true, null, ktSymParts(ktInSym(T.x), s.M, ktZ())); }

// ---------- つかむ・消す ----------
let ktInSel = null;   // 選んだ記号 { id(配線), i }
const ktInCur = () => { const q = ktInSel; return q && tool?.name === 'select' && sel.size === 1 && sel.has('e:' + q.id) && ktIns(ENT(q.id))[q.i] ? q : null; };
function ktInHit(sx, sy) {
  if (sel.size > 1) return null; const w = toW(sx, sy), z = ktZ(), r = KT_IN_H * z + (lastPointerType === 'touch' ? 8 : 2) / view.s; let best = null, bd = Infinity;
  for (const p of ktSymAt().keys()) { const c = ktRect(p); if (Math.abs(w.x - c.x) <= c.w && Math.abs(w.y - c.y) <= c.h) return null; }
  for (const [id, R] of ktRoutes()) {
    const e = ENT(id), l = ktIns(e); if (!l.length || !entVisible(e) || !entEditable(e) || keyGroup('e:' + id)) continue;
    for (const s of ktInSpots(e, R.pts, z)) { const d = Math.max(Math.abs(w.x - s.M.x), Math.abs(w.y - s.M.y)); if (d <= r && d < bd) { bd = d; best = { id, i: l.indexOf(s.x) }; } }
  }
  return best;
}
function ktInRing(q, on) {
  const e = q && ENT(q.id), R = e && ktRoutes().get(q.id), x = ktIns(e)[q?.i], s = R && x && ktInSpots(e, R.pts, ktZ()).find((v) => v.x === x); if (!s) return;
  const c = toS(s.M), g = KT_IN_H * ktZ() * view.s + 4; ctx.setLineDash([]); ctx.beginPath(); ctx.roundRect(c.x - g, c.y - g, 2 * g, 2 * g, 4); ctx.fillStyle = 'rgba(0,162,255,.16)'; ctx.fill(); if (on) { ctx.strokeStyle = COL.sel; ctx.lineWidth = 1.5; ctx.stroke(); }
}
function ktInMove(st, w) { const l = ktIns(ENT(st.in.id)); ktInSet(st.in.id, l.map((x, i) => (i === st.in.i ? { ...x, ...ktInAt(st.in.id, w, ktZ()) } : x))); }
function ktInDelete(q) { ktInSel = null; return commit(() => ktInSet(q.id, ktIns(ENT(q.id)).filter((_, i) => i !== q.i))); }
function ktInMenu(q, x, y) {
  sel = new Set(['e:' + q.id]); ktInSel = q; redraw(); const it = ktIns(ENT(q.id))[q.i];
  popMenu({ getBoundingClientRect: () => ({ left: x, bottom: y }) }, [{ row: '施工区分', opts: [...ktKinds(), { id: '', n: 'なし' }].map((c) => ({ label: c.n, on: (ktKind(it.kb)?.id || '') === c.id, act: () => commit(() => ktInPaint([q], c.id)) })) },
    { sep: true }, { label: `${ktInName(it)}を消す`, danger: true, act: () => ktInDelete(q) }]);
}
// 施工区分を付ける。qs = [{ id, i }]
function ktInPaint(qs, kb) { for (const id of new Set(qs.map((q) => q.id))) ktInSet(id, ktIns(ENT(id)).map((x, i) => (qs.some((q) => q.id === id && q.i === i) ? ktInKb(x, kb) : x))); }
const ktInAlike = (q) => { const k = ktIns(ENT(q.id))[q.i]; return Object.values(doc.ents).filter((e) => e.type === 'wire' && entEditable(e)).flatMap((e) => ktIns(e).flatMap((x, i) => (ktInSame(x, k) ? [{ id: e.id, i }] : []))); };
// 右クリックで、選んだ電気錠にまとめて付ける・外す
function ktInRow(ids) {
  const ws = ids.map((id) => ktInWires(id)[0]).filter(Boolean); if (!ws.length) return [];
  const has = (o, k) => ktIns(ENT(o.id)).some((x) => ktInSame(x, k) && x.end === o.end), all = [{ k: 'tk' }, { k: 'ad' }];
  for (const s of kmSyms()) if (ktShape(s).in && all.length < 8 && !all.some((x) => ktInSame(x, s))) all.push(ktInOf(s));   // 自分で作った小さい記号も
  return [{ row: '線の途中', opts: all.map((k) => { const on = ws.every((o) => has(o, k)); return { label: ktInName(k), title: on ? '押すと外します' : '押すと、つないだ線の、記号のすぐそばに入ります', on, act: () => commit(() => { for (const o of ws) { const e = ENT(o.id); if (on) ktInSet(o.id, ktIns(e).filter((x) => !(ktInSame(x, k) && x.end === o.end))); else if (!has(o, k)) ktInSet(o.id, [...ktIns(e), { ...k, end: o.end, d: ktInNext(e, o.end) }]); } }) }; }) }];
}
