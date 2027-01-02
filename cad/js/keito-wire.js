'use strict';
// ============================================================
// 系統図の配線を引く・つなぎ直す（道の決め方と描き方は keito.js）
// つなぐ所 T = { sym: 記号の id, side: 辺（なければ自動）, want: 辺の上の位置の希望 }
//          | { wire: 元の配線の id, p, flat }（線の途中から分かれる） | { p }（何もない所 = 行き先）
// ============================================================
const ktRect = (p) => { const s = ktSymAt().get(p), q = PT(p), S = s && ktShape(s), z = ktZ(); return { x: q.x, y: q.y, w: S ? S.w / 2 * z : 0, h: S ? S.h / 2 * z : 0 }; };
const ktJ = (side) => (KT_U[side].x ? 'y' : 'x');   // 辺に沿った向き
const ktLim = (c, side) => (KT_U[side].x ? c.h : c.w) / ktZ() - 1;

// ---------- 辺の上の位置 ----------
// 記号の点 p の、辺 side を使っている線の位置（紙の mm）
function ktUsed1(p, side, skip) {
  const l = [], au = [], c = PT(p), j = ktJ(side), z = ktZ();
  for (const [id, R] of ktRoutes()) { if (id === skip) continue; const e = ENT(id); if (!e.ja && e.a === p && R.sa === side) au.push(e.pa === undefined) && l.push((R.pts[0][j] - c[j]) / z); if (e.sb && e.b === p && R.sb === side) au.push(e.pb === undefined) && l.push((R.pts[R.pts.length - 1][j] - c[j]) / z); }
  return skip && l.length === 1 && au[0] ? [0] : l;   // 動かしている線を除くと 1 本だけなら、その線は中心に戻る
}
// つく位置。まだ線がなければ undefined（中心のまま）。to = 同じくらいなら寄せる向き（+1 / -1）
function ktSlotOf(p, side, want, to, skip) {
  const used = ktUsed1(p, side, skip); if (!used.length) return undefined; const w = Math.abs(want || 0) < 1 ? 0 : want, v = (s) => Math.abs(s - w) - (Math.sign(s) === to ? 0.01 : 0);
  return ktSlots(ktLim(ktRect(p), side), used).reduce((a, b) => (v(b) < v(a) - 1e-6 ? b : a));
}
const ktSlotPt = (c, side, slot) => ({ x: c.x + KT_U[side].x * c.w, y: c.y + KT_U[side].y * c.h, ...{ [ktJ(side)]: c[ktJ(side)] + (slot || 0) * ktZ() } });
// ふちの近くを指していれば、その辺（まん中なら null = 自動）
function ktSideAt(id, w) { const c = ktRect(ENT(id).p), x = (w.x - c.x) / c.w, y = (w.y - c.y) / c.h; return Math.max(Math.abs(x), Math.abs(y)) <= 0.55 ? null : Math.abs(x) >= Math.abs(y) ? (x < 0 ? 'l' : 'r') : y < 0 ? 'd' : 'u'; }
const ktWant = (id, side, w) => { const c = PT(ENT(id).p), j = ktJ(side); return (w[j] - c[j]) / ktZ(); };
function ktSymT(id, side, w) { return { sym: id, ...(side ? { side, want: ktWant(id, side, w) } : {}) }; }
// 近づけた側の辺を st.side に。記号に入ったときに横切った辺を覚え、ふちの近くへ動かしたらその辺に変える
function ktEndSide(st, over, w) {
  if (!over) { st.side = null; st.out = w; return; }
  const c = ktRect(ENT(over).p), n = (p) => ({ x: (p.x - c.x) / c.w, y: (p.y - c.y) / c.h }), of = (q) => (Math.abs(q.x) >= Math.abs(q.y) ? (q.x < 0 ? 'l' : 'r') : q.y < 0 ? 'd' : 'u'), q = n(w);
  if (over !== st.over || !st.side) {
    st.side = of(q);
    if (st.out) { const o = n(st.out), t = (k) => (Math.abs(o[k]) > 1 && o[k] !== q[k] ? (Math.sign(o[k]) - o[k]) / (q[k] - o[k]) : -1); st.side = t('x') >= t('y') ? (o.x < 0 ? 'l' : 'r') : o.y < 0 ? 'd' : 'u'; if (t('x') < 0 && t('y') < 0) st.side = of(q); }
  } else if (Math.max(Math.abs(q.x), Math.abs(q.y)) > 0.55) st.side = of(q);
}

// ---------- 線の途中 ----------
// id から分かれた線（その先も）。自分の枝には、つなげない
function ktBranches(id) {
  const s = new Set([id]); for (let n = 0; n !== s.size;) { n = s.size; for (const k in doc.ents) { const e = doc.ents[k]; if (e.type === 'wire' && (s.has(e.ja) || s.has(e.jb))) s.add(k); } }
  return s;
}
function ktWireT(sx, sy, skip) {
  const w = toW(sx, sy), tol = lastPointerType === 'touch' ? 14 : 8; let best = null, bd = tol;
  for (const [id, R] of ktRoutes()) { const e = ENT(id); if (skip?.has(id) || !entVisible(e) || !entEditable(e)) continue; const n = ktOnPath(R.pts, w), d = n.d * view.s; if (d < bd) { bd = d; best = { wire: id, ...n }; } }
  if (!best) return null;
  const R = ktRoutes().get(best.wire), q = ktAlign(best.p), k = best.flat ? 'x' : 'y', n = ktOnPath(R.pts, { ...best.p, [k]: q[k] });   // ほかの記号とそろう所・2.5mm きざみ
  return n.d < 1e-6 * ktZ() && n.flat === best.flat ? { wire: best.wire, p: n.p, flat: n.flat } : { wire: best.wire, p: best.p, flat: best.flat };
}
// 動かす点に、線の途中につく端も足す（元の線がまるごと動くとき）
function ktJoinPts(pts) {
  const full = new Set(), l = Object.values(doc.ents).filter((e) => e.type === 'wire'); if (!l.some((e) => e.ja || e.jb)) return;
  for (let n = -1; n !== full.size;) {
    n = full.size;
    for (const e of l) { if (full.has(e.id)) continue; const a = e.ja ? full.has(e.ja) : pts.has(e.a), b = e.jb ? full.has(e.jb) : e.sb ? pts.has(e.b) : a; if (e.ja && a) pts.add(e.a); if (e.jb && b) pts.add(e.b); if (a && b) full.add(e.id); }
  }
}
const ktJoins = () => { const o = {}; for (const id in doc.ents) { const e = doc.ents[id]; if (e.type === 'wire') for (const [j, k] of [['ja', 'a'], ['jb', 'b']]) if (e[j]) o[e[k]] = { x: PT(e[k]).x, y: PT(e[k]).y }; } return o; };
// ドラッグ中: 毎回、始めの位置から決め直す（行って戻したら元の所に）
function ktJoinsBack(st) { st.joins ||= ktJoins(); for (const p in st.joins) if (!st.base[p] && doc.pts[p] && p !== st.slide) Object.assign(PT(p), st.joins[p]); }

// ---------- 2 つの所を結ぶ線を決める ----------
const ktTRect = (T) => (T.sym ? ktRect(ENT(T.sym).p) : { ...T.p, w: 0, h: 0 });
const ktTDirs = (T) => (T.sym ? T.side || undefined : T.wire ? (T.flat ? 'ud' : 'lr') : undefined);
function ktPlan(a, b, skip) {
  const A = ktTRect(a), B = ktTRect(b), free = !b.sym && !b.wire, z = ktZ(), path = (o) => ktPath(A, B, ktAuto(A, B, free), undefined, 0, 0, [0, 0], o.da, o.db, o.pa, o.pb), o = { da: ktTDirs(a), db: ktTDirs(b), pa: a.keep, pb: b.keep };
  const r = path(o);
  for (const [T, k, C, E] of [[a, 'a', A, B], [b, 'b', B, A]]) {
    if (!T.sym || T.stay) continue; const s = r['s' + k], j = ktJ(s), v = ktSlotOf(ENT(T.sym).p, s, T.side ? T.want : 0, Math.sign(E[j] - C[j]), skip); if (v === undefined) continue;
    o['d' + k] = s; o['p' + k] = v;
  }
  // 向かい合ってまっすぐ引けるなら、両方を同じ高さ（幅）に
  if (a.sym && b.sym && !b.stay && o.pa !== undefined && o.pb !== undefined && ktJ(r.sa) === ktJ(r.sb) && Math.abs(A[ktJ(r.sa)] - B[ktJ(r.sa)]) < 0.02 * z && Math.abs(o.pa) <= ktLim(B, r.sb) + 0.01 && ktUsed1(ENT(b.sym).p, r.sb, skip).every((u) => Math.abs(u - o.pa) > 1.4)) o.pb = o.pa;
  return { ...o, r: path(o) };
}
// 決めた形を配線 x に書く。k = 書く端（'a' / 'b'）
function ktSetEnd(x, k, T, plan) {
  for (const f of ['d', 'p', 'j']) delete x[f + k]; if (k === 'b') delete x.sb;
  if (T.sym) { x[k] = ENT(T.sym).p; if (k === 'b') x.sb = true; if (T.side || plan['p' + k] !== undefined) x['d' + k] = plan['d' + k]; if (plan['p' + k] !== undefined) x['p' + k] = plan['p' + k]; } else x[k] = addPt(T.p.x, T.p.y, { anno: true });
  if (T.wire) x['j' + k] = T.wire;
}
// 今ついている所
function ktEndT(e, k) {
  if (e['j' + k]) { const R = ktRoutes().get(e.id), up = ktRoutes().get(e['j' + k]), p = R.pts[k === 'a' ? 0 : R.pts.length - 1]; return { wire: e['j' + k], p, flat: up ? ktOnPath(up.pts, p).flat : true, stay: true }; }
  if (k === 'a' || e.sb) return { sym: ktSymAt().get(e[k])?.id, side: e['d' + k], keep: e['p' + k], stay: true };
  return { p: { x: PT(e.b).x, y: PT(e.b).y }, stay: true };
}

// ---------- 印 ----------
function ktDot(p, fill, r) { const s = toS(p); ctx.setLineDash([]); ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, TAU); ctx.fillStyle = fill ? COL.sel : '#fff'; ctx.fill(); ctx.strokeStyle = fill ? '#fff' : COL.sel; ctx.lineWidth = 1.5; ctx.stroke(); }
// 記号のつなげる所に小さい ○、つながる所（on = 点）は塗った ●。もう線がある辺は、空いている位置にずらして出す
function ktDots(id, on, skip) {
  const p = ENT(id).p, c = ktRect(p), z = ktZ(), r = Math.max(2, Math.min(5, Math.min(c.w, c.h) * view.s * 0.3));
  for (const s in KT_U) { const used = ktUsed1(p, s, skip), l = used.length ? ktSlots(ktLim(c, s), used) : [0], q = l.length > 1 || used.length ? Math.max(2, Math.min(r, 1.2 * z * view.s)) : r; for (const v of l) { const d = ktSlotPt(c, s, v); if (!on || G.dist(d, on) > 0.5 * z) ktDot(d, false, q); } }
  if (on) ktDot(on, true, Math.max(3.5, Math.min(r * 1.6, 2 * z * view.s)));
}
const ktPreview = (o, plan) => ktDraw({ type: 'wire' }, COL.preview, false, null, ktWireParts(o, plan.r, ktZ()));
const ktSameT = (a, b) => !!a && !!b && ((a.sym && a.sym === b.sym) || (a.wire && a.wire === b.wire));

// ---------- 配線を引く ----------
TOOLS.ktwire = () => {
  let a = null, cur = null, to = {}, T1 = null, press = null;   // a = つなぐ元、T1 = 今指している所、to = 近づけた側の覚え
  const bar = () => {
    if (ktCab && !ktCable(ktCab)) ktCab = ktCables()[0]?.id || '';
    const d = ktBar(`<h4>配線種を選ぶ</h4><div class="kt-l kt-w">${[...ktCables(), { id: '', n: '印を付けない' }].map((c) => `<button type="button" data-c="${c.id}" aria-pressed="${c.id === ktCab}">${ktCabSvg(c.id ? c : null)}<span>${escHtml(c.n)}</span></button>`).join('')}</div><button type="button" class="kt-ed">配線種を足す・直す…</button>`);
    d.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; if (b.className === 'kt-ed') { ktCableDialog(); return; } ktCab = b.dataset.c; bar(); cv.focus(); });
  };
  const alive = (T) => T && (T.sym ? !!ENT(T.sym) : T.wire ? !!ENT(T.wire) : true), live = () => { if (!alive(a)) a = null; if (!alive(T1)) T1 = null; if (to.over && !ENT(to.over)) to = {}; };
  // 指している所。jump = 指で軽く押したとき（どちらから来たかは見ない）
  const aim = (sx, sy, jump) => {
    const w = toW(sx, sy), s = ktSymHit(sx, sy); cur = ktAlign(w);
    if (!a || jump) { to = {}; T1 = s ? ktSymT(s, ktSideAt(s, w), w) : ktWireT(sx, sy, a?.wire && new Set([a.wire])); } else {
      const t = s && s !== a.sym ? s : null; ktEndSide(to, t, w); to.over = t;
      T1 = t ? ktSymT(t, to.side, w) : s ? { sym: s } : ktWireT(sx, sy, a.wire && new Set([a.wire]));
    }
    if (a && !T1) T1 = { p: { x: cur.x, y: cur.y } };
  };
  const done = () => { a = null; T1 = null; to = {}; snapNow = null; setHint(T.hint); redraw(); return true; };
  const add = (b, o = {}) => commit(() => {
    const id = nid('e'), pl = ktPlan(a, b), x = doc.ents[id] = { id, type: 'wire', sa: true, ...(ktCab ? { w: ktCab } : {}), ...o, layer: doc.curLayer };
    ktSetEnd(x, 'a', a, pl); ktSetEnd(x, 'b', b, pl); if (/^AC/i.test(o.to || '')) delete x.w; if (!ktTied(x)) ktFollow(x.b, x.a);
  }) && done();
  const T = {
    get hint() { return a ? 'つなぐ先の記号か配線をクリック（● の所につきます。近づけた側に変わります）／何もない所をクリックすると、行き先（「制御器へ」など）を書けます／Esc でやめる' : 'つなぐ元の記号をクリック（ふちを押すと、その ● から出ます。まん中なら自動）／配線の上を押すと、そこから分かれます／そのまま先の記号までドラッグしてもつながります／Esc で終わり'; },
    get from() { return a?.sym || null; }, get n() { return a ? 1 : 0; },   // 練習の案内用: つなぐ元・押した数
    start: bar, stop: ktBarOff, reset() { live(); bar(); setHint(T.hint); },
    move(sx, sy) { live(); aim(sx, sy, lastPointerType === 'touch' && !press); hoverKey = T1?.sym ? 'e:' + T1.sym : T1?.wire ? 'e:' + T1.wire : null; snapNow = a && T1?.p && !T1.wire ? cur : null; redraw(); },
    down(ev, sx, sy) {
      if (ev.button !== 0) return; live();
      if (!a) {
        aim(sx, sy); if (!T1) { toast(Object.values(doc.ents).some((e) => e.type === 'sym') ? 'まず、つなぐ元の記号か配線を押してください' : '先に「記号」で記号を置いてください'); return; }
        a = T1; to = {}; press = { sx, sy }; setHint(T.hint); T.move(sx, sy); return;
      }
      aim(sx, sy, lastPointerType === 'touch' && !press); const b = T1; if (ktSameT(a, b)) return;
      if (b.sym || b.wire) { add(b); return; }
      ktToDialog({ to: ktLastTo, arw: !/^AC/i.test(ktLastTo), cab: ktCable(ktCab)?.n }, (to, arw) => { ktLastTo = to; return add(b, { ...(to ? { to } : {}), ...(arw ? { arw: true } : {}) }); });
    },
    // 押したまま、つなぐ先まで動かして放してもよい
    up(ev, sx, sy) { const p = press; if (p && a && Math.hypot(sx - p.sx, sy - p.sy) > 10) { aim(sx, sy); if (!ktSameT(a, T1)) T.down({ button: 0 }, sx, sy); } press = null; },
    abort() { press = null; },
    esc() { press = null; if (!a) return false; done(); return true; },
    draw() {
      live(); if (!T1) return;
      const mark = (S, on) => { if (S.sym) ktDots(S.sym, on); else if (S.wire) ktDot(on || S.p, true, 6); };
      if (!a || ktSameT(a, T1)) { const S = a || T1; mark(S, S.sym && S.side ? ktSlotPt(ktRect(ENT(S.sym).p), S.side, ktSlotOf(ENT(S.sym).p, S.side, S.want, 0)) : null); return; }
      const pl = ktPlan(a, T1); if (a.sym) ktDraw(ENT(a.sym), COL.sel, true);
      ktPreview({ w: ktCab, sb: !!T1.sym, ja: a.wire, jb: T1.wire, arw: !T1.sym && !T1.wire }, pl);
      mark(a, pl.r.pts[0]); mark(T1, pl.r.pts[pl.r.pts.length - 1]);
    },
  };
  return T;
};

// ---------- つなぎ直し: 端をつかんで、別の記号か配線の上で放す ----------
const ktEndR = () => (lastPointerType === 'touch' ? 20 : 9);
function ktEndNear(R, w) {   // 線の端の近くをつかんだか
  let len = 0, best = Infinity, at = 0; const p = R.pts;
  for (let i = 0; i + 1 < p.length; i++) { const n = G.segNearest(w, p[i], p[i + 1]).p, d = G.dist(w, n); if (d < best) { best = d; at = len + G.dist(p[i], n); } len += G.dist(p[i], p[i + 1]); }
  const r = Math.min(26 / view.s, len * 0.3); return at < r ? 'a' : len - at < r ? 'b' : null;
}
const ktOneWire = () => { const k = sel.size === 1 && [...sel][0], e = k && k[0] === 'e' && ENT(k.slice(2)); return e && e.type === 'wire' && entVisible(e) && entEditable(e) ? e : null; };
// 記号のふち（線が出ている所の近く）を押したか { id, end }。記号の内側は、大きさの 3 割までにして、記号そのものも動かせるようにする
function ktEdgeHit(sx, sy) {
  if (sel.size > 1) return null; const w = toW(sx, sy), at = ktSymAt(), z = ktZ(), T = lastPointerType === 'touch' ? 22 : 14; let best = null, bd = T;
  const s = ktSymHit(sx, sy); if (s && sel.has('e:' + s)) return null;   // 選んだ記号は、どこをつかんでも記号が動く
  for (const [id, R] of ktRoutes()) {
    const e = ENT(id); if (!entVisible(e) || !entEditable(e) || keyGroup('e:' + id)) continue;
    for (const end of ['a', 'b']) {
      const q = at.get(e[end]); if (!q) continue; const p = end === 'a' ? R.pts[0] : R.pts[R.pts.length - 1], d = G.dist(p, w) * view.s; if (d >= bd) continue;
      const S = ktShape(q), c = PT(q.p), hw = S.w / 2 * z, hh = S.h / 2 * z, dx = hw - Math.abs(w.x - c.x), dy = hh - Math.abs(w.y - c.y);
      if (dx > 0 && dy > 0 && Math.min(dx, dy) > 0.3 * Math.min(hw, hh) * 2) continue;
      bd = d; best = { id, end };
    }
  }
  return best;
}
// 選んだ配線の端の ○ を押したか { id, end }
function ktEndHit(sx, sy) {
  const e = ktOneWire(), R = e && ktRoutes().get(e.id); if (!R) return null; const a = toS(R.pts[0]), b = toS(R.pts[R.pts.length - 1]), da = Math.hypot(a.x - sx, a.y - sy), db = Math.hypot(b.x - sx, b.y - sy);
  if (Math.min(da, db) > Math.min(ktEndR(), Math.max(4, Math.hypot(a.x - b.x, a.y - b.y) / 3))) return null; return { id: e.id, end: da < db ? 'a' : 'b' };
}
function ktEndMove(st, sx, sy) {
  const e = ENT(st.eid), w = toW(sx, sy), p = { x: st.at.x + w.x - st.w.x, y: st.at.y + w.y - st.w.y }, s = toS(p);
  const hit = ktSymHit(sx, sy), over = hit || ktSymHit(s.x, s.y), q = hit ? w : p; ktEndSide(st, over, q); st.over = over; st.moved = true; st.skip ||= ktBranches(e.id);
  st.stay = ktEndT(e, st.end === 'a' ? 'b' : 'a'); const skip = st.stay.wire ? new Set([...st.skip, st.stay.wire]) : st.skip, c = ktAlign(p, new Set(ktFreeEnds(e)));
  st.T = over ? ktSymT(over, st.side, q) : ktWireT(sx, sy, skip) || ktWireT(s.x, s.y, skip) || { p: { x: c.x, y: c.y } };
  hoverKey = over ? 'e:' + over : st.T.wire ? 'e:' + st.T.wire : null; snapNow = !over && !st.T.wire && c.guides.length ? c : null;
}
// 放したときの形 { a, b, plan }。何もない所で放したら、残った方から出る「行き先」の線
function ktEndPlan(st) {
  const empty = !st.T.sym && !st.T.wire, flip = st.end === 'a' && empty; if (flip && st.stay.p && !st.stay.wire) return null;
  const [a, b] = st.end === 'b' || flip ? [st.stay, st.T] : [st.T, st.stay]; return { a, b, flip, plan: ktPlan(a, b, st.eid) };
}
function ktEndDraw(st) {
  if (!st.moved || !ENT(st.eid) || ktSameT(st.T, st.stay)) return; const e = ENT(st.eid), P = ktEndPlan(st); if (!P) return; const { a, b, plan } = P, free = !b.sym && !b.wire, l = plan.r.pts;
  if (st.T.sym) ktDraw(ENT(st.T.sym), COL.sel, true);
  ktPreview({ w: e.w, sb: !!b.sym, ja: a.wire, jb: b.wire, arw: free && (ktTied(e) ? true : e.arw), to: free ? e.to : undefined, ...(e.in ? { in: P.flip ? ktInFlip(e) : e.in } : {}) }, plan);
  const on = P.flip || st.end === 'b' ? l[l.length - 1] : l[0]; if (st.T.sym) ktDots(st.T.sym, on, st.eid); else if (st.T.wire) ktDot(on, true, 6);
}
function ktEndDrop(st) {
  hoverKey = null; snapNow = null; if (!st.moved || !ENT(st.eid)) return; const id = st.eid, e = ENT(id), T = st.T;
  if (ktSameT(T, st.stay)) { toast(T.sym ? '両方の端を同じ記号にはつなげません' : '両方の端を同じ配線にはつなげません'); return; }
  const P = ktEndPlan(st); if (!P) { toast('こちらの端は、記号か配線の上で放してください'); return; }
  const put = (o) => commit(() => {
    const x = ENT(id), free = !P.b.sym && !P.b.wire; delete x.m; delete x.rt;
    if (P.flip) { if (x.mk !== undefined) x.mk = 1 - x.mk; if (x.in) x.in = ktInFlip(x); const s = {}; for (const f of ['d', 'p', 'j']) s[f] = x[f + 'b']; x.a = x.b; for (const f of ['d', 'p', 'j']) if (s[f] !== undefined) x[f + 'a'] = s[f]; else delete x[f + 'a']; ktSetEnd(x, 'b', T, P.plan); } else ktSetEnd(x, st.end, T, P.plan);
    if (!free) { delete x.to; delete x.arw; } else { if (o) { if (o.to) x.to = o.to; if (o.arw) x.arw = true; } ktFollow(x.b, x.a); }
  });
  const now = ktRoutes().get(id), l = P.plan.r.pts, q = P.flip || st.end === 'b' ? l[l.length - 1] : l[0], was = now && now.pts[st.end === 'a' ? 0 : now.pts.length - 1];
  if (T.sym && ENT(T.sym).p === e[st.end] && was && now['s' + st.end] === T.side && G.dist(q, was) < 0.3 * ktZ()) return;   // 同じ所に戻した
  if (T.sym || T.wire || !ktTied(e)) { put(); return; }
  ktToDialog({ to: ktLastTo, arw: !/^AC/i.test(ktLastTo) }, (to, arw) => { ktLastTo = to; return put({ to, arw }); });   // やめると元のまま
}

// ---------- 配線種の印（斜線・文字）をつかんで、線の上を動かす ----------
function ktMarkBox(e) {
  const R = ktRoutes().get(e.id), c = ktCable(e.w), z = ktZ(), K = R && c && (c.sl > 0 || c.tx) && ktMarkAt(e, R.pts, z, e.mk ?? R.mk0); if (!K) return null;
  const o = ktEmpty(); ktMark(o, K.a, K.b, c, z, K.M); const b = ktPartsBox(o), p = toS({ x: b.x0, y: b.y1 }), q = toS({ x: b.x1, y: b.y0 }); return { x0: p.x, y0: p.y, x1: q.x, y1: q.y, M: K.M };
}
// 印を押したか（配線の id）。線の端のほうが近いとき・記号の上は、そちらを先に
function ktMarkHit(sx, sy, k) {
  if (sel.size > 1 || (k && !(k[0] === 'e' && ['sym', 'wire'].includes(ENT(k.slice(2)).type)))) return null;
  const w = toW(sx, sy), pad = lastPointerType === 'touch' ? 12 : 4; let best = null, bd = Infinity;
  for (const p of ktSymAt().keys()) { const c = ktRect(p); if (Math.abs(w.x - c.x) <= c.w && Math.abs(w.y - c.y) <= c.h) return null; }
  for (const [id, R] of ktRoutes()) {
    const e = ENT(id); if (!entVisible(e) || !entEditable(e) || keyGroup('e:' + id)) continue;
    const b = ktMarkBox(e); if (!b || sx < b.x0 - pad || sx > b.x1 + pad || sy < b.y0 - pad || sy > b.y1 + pad) continue;
    const d = G.dist(w, b.M); if (d < bd && d <= Math.min(G.dist(w, R.pts[0]), G.dist(w, R.pts[R.pts.length - 1]))) { bd = d; best = id; }
  }
  return best;
}
function ktMarkMove(st, w) {
  const e = ENT(st.mark), R = ktRoutes().get(e.id), p = R.pts, n = ktOnPath(p, { x: st.at.x + w.x - st.w.x, y: st.at.y + w.y - st.w.y }); let sum = 0, at = 0, bd = Infinity; const mids = [];
  for (let i = 0; i + 1 < p.length; i++) {
    const L = G.dist(p[i], p[i + 1]), r = G.segNearest(n.p, p[i], p[i + 1]).p, d = G.dist(n.p, r); if (d < bd - 1e-9) { bd = d; at = sum + G.dist(p[i], r); }
    mids.push(sum + L / 2); sum += L;
  }
  const mid = R.mk0 * sum; mids.push(mid); if (setOn('osnap')) { const m = mids.reduce((a, b) => (Math.abs(b - at) < Math.abs(a - at) ? b : a)); if (Math.abs(m - at) * view.s < 6) at = m; }   // 真ん中に吸い付く
  if (Math.abs(at - mid) < 1e-6 * sum) delete e.mk; else e.mk = +(at / sum).toFixed(5);
}
function ktMarkRing(id, on) {
  const b = ktMarkBox(ENT(id)); if (!b) return; const g = 4;
  ctx.setLineDash([]); ctx.beginPath(); ctx.roundRect(b.x0 - g, b.y0 - g, b.x1 - b.x0 + 2 * g, b.y1 - b.y0 + 2 * g, 5); ctx.fillStyle = 'rgba(0,162,255,.16)'; ctx.fill(); if (on) { ctx.strokeStyle = COL.sel; ctx.lineWidth = 1.5; ctx.stroke(); }
}
// 選んだ配線・カーソルを乗せた配線の端に、つかむ所の ○ を出す
function ktEndMarks(mark) {
  const h = sel.size < 2 && hoverKey?.[0] === 'e' ? ENT(hoverKey.slice(2)) : null, one = ktOneWire();
  for (const e of new Set([one, h?.type === 'wire' ? h : null])) {
    const R = e && ktRoutes().get(e.id); if (!R) continue; if (!keyGroup('e:' + e.id)) ktMarkRing(e.id, mark === e.id);
    for (const p of [R.pts[0], R.pts[R.pts.length - 1]]) ktDot(p, false, e === one ? 5 : 4);
  }
}
const KT_WIRE_HINT = '配線: 端（記号のふち）をつかんで別の記号や配線の上で放すと、つなぎ直せます（近づけた側の辺につながります）／線の途中をつかむと、通り道が動きます／斜線の印をつかむと、印だけが線の上を動きます／右クリックで配線種';
