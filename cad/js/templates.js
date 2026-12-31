// ============================================================
// テンプレート: エスカッションなどを寸法・拘束つきで描く
// ============================================================
// 共通の決まり（エスカッション）
const ESC_RULE = { cornerR: 5, screwEdge: 10, screwD: 4, screwCsk: 6, screwNote: 'M4 皿ビス（φ4・皿φ6）' };

// 形のデータ: 原点 = プレートの左下、x 右・y 上（mm）
// outline: { type: 'rect', W, H } / { type: 'circle', D }（中心が原点）
//   ほかに curved・stadium・oval・disc（geom.js）。rim: { w, h } = 縁の幅と高さ（circle・curved）
// features: cross・diamond・quad・pair・lever（geom.js）/ { type: 'circle', d, x, y } / { type: 'rect', w, h, x, y, r }（x,y は中心）/ { type: 'slot', w, h, x, y }
// screws: false で四隅のビス穴なし
const TEMPLATES = [...(typeof ESC_DATA !== 'undefined' ? ESC_DATA : []), ...(typeof STRIKE_DATA !== 'undefined' ? STRIKE_DATA : []), ...(typeof CASE_TPL !== 'undefined' ? CASE_TPL : []), ...(typeof GOALKIT_DATA !== 'undefined' ? GOALKIT_DATA : []), ...(typeof TSUDEN_DATA !== 'undefined' ? TSUDEN_DATA : []), ...(typeof DEVICE_DATA !== 'undefined' ? DEVICE_DATA : [])];

// 「caseLA@38」= LA のバックセット 38
function templateById(id) { const [k, bs] = String(id).split('@'), t = allTpls().find((x) => x.id === k); return bs ? caseVariant(t, bs) : t; }
const tplBs = new Map();   // 錠ケースごとに、前に選んだバックセット
const tplPick = (t) => (tplBs.has(t.id) ? caseVariant(t, tplBs.get(t.id)) : t);

// t を今の図面に描く。opt.at = 左下の位置（省略で原点にくっつけて完全拘束）。戻り値: 作った図形の id
function buildTemplate(t, opt = {}) {
  if (t.my) return buildMy(t, opt.at);
  const made = [];
  const ox = opt.at ? opt.at.x : 0, oy = opt.at ? opt.at.y : 0;
  const P = (x, y, extra) => addPt(ox + x, oy + y, extra);
  const W0 = (w) => ({ x: ox + w.x, y: oy + w.y });   // 寸法の文字位置（プレート基準 → 図面）
  const L = (a, b, c) => { const id = addLine(a, b, c); made.push(id); return id; };
  const C = (c, r) => { const id = addCircle(c, r); made.push(id); return id; };
  const dim = (o, at, ref) => { const id = addCon(o); const c = doc.cons[id]; measureDim(c); if (ref) c.ref = true; setDimLabel(c, W0(at)); return c; };
  // 角を丸める（フィレットと同じ: 角の点は「仮想の角」として残し、寸法の基準に使える）
  const round = (i1, i2, r) => {
    const p = filletPlan(i1, i2, r); if (!p || p.tooBig) return null;
    const e1 = ENT(p.i1), e2 = ENT(p.i2);
    const t1 = addPt(p.T1.x, p.T1.y), t2 = addPt(p.T2.x, p.T2.y), c = addPt(p.C.x, p.C.y);   // もう図面の座標なので P は使わない
    e1[p.n1] = t1; e2[p.n2] = t2;
    const arc = p.ccw ? addArc(c, t1, t2, e1.cons) : addArc(c, t2, t1, e1.cons);
    made.push(arc);
    addCon(makeTan(p.i1, arc)); addCon(makeTan(p.i2, arc));
    if (p.shared) { if (!PT(p.shared).user) Object.assign(PT(p.shared), { user: true, corner: true }); addCon({ type: 'on', p: p.shared, e: p.i1 }); addCon({ type: 'on', p: p.shared, e: p.i2 }); }
    return arc;
  };
  // 長方形（4 本の線・水平垂直）。戻り値 { pts:[左下,右下,右上,左上], lines:[下,右,上,左] }
  const box = (x0, y0, x1, y1, p0) => {
    const a = p0 || P(x0, y0), b = P(x1, y0), c = P(x1, y1), d = P(x0, y1);
    const ls = [L(a, b), L(b, c), L(c, d), L(d, a)];
    addCon({ type: 'hor', e: ls[0] }); addCon({ type: 'ver', e: ls[1] }); addCon({ type: 'hor', e: ls[2] }); addCon({ type: 'ver', e: ls[3] });
    return { pts: [a, b, c, d], lines: ls };
  };
  const roundBox = (bx, r, dimAt, which = [0, 1, 2, 3]) => {
    const arcs = [];
    for (const i of which) arcs.push(round(bx.lines[i], bx.lines[(i + 1) % 4], r));
    if (arcs[0]) {
      dim({ type: 'rad', e: arcs[0] }, dimAt(arcs[0]));
      for (const a of arcs.slice(1)) if (a) addCon({ type: 'equal', e: arcs[0], f: a });
    }
  };

  const o = t.outline;
  if (t.cyl) { buildCylinder(t, { P, L, C, dim, made, O: opt.at ? null : 'O' }, opt.part); return made; }
  if (t.dev) { buildDevice(t, { P, L, C, dim, made, box, roundBox, O: opt.at ? null : 'O' }); return made; }
  if (t.trim) { buildTrim(t, { P, L, C, W0, dim, made, box, roundBox }, opt.on); return made; }
  if (t.lock) { buildCase(t, { P, L, C, dim, made, box, roundBox, O: opt.at ? null : 'O' }); return made; }
  if (o.type === 'circle') {
    const R = o.D / 2;
    const c0 = opt.at ? P(0, 0) : 'O';
    const ce = C(c0, R);
    dim({ type: 'dia', e: ce }, { x: R * 0.75 + 8, y: R * 0.75 + 8 });
    if (o.rim) dim({ type: 'dia', e: C(c0, R - o.rim.w) }, { x: R * 0.75 + 8, y: -R * 0.6 - 8 });   // 縁の内側
    for (const f of t.features || []) if (!drawAround(f, c0, { P, L, C, dim, made })) addFeature(f, { ref: c0, x0: 0, y0: 0, W: 0, H: 0, centered: true });
    if (t.note !== false) made.push(addText(P(R + 15, -R, { anno: true, follow: c0, fx: R + 15, fy: -R }), templateNote(t), 3.5));
    return made;
  }
  const K = { P, L, C, dim, made, O: opt.at ? null : 'O' };
  if (OUTLINE_CHAINS[o.type]) { buildSymmetric(t, K); return made; }
  // ---- 長方形（taper: 下の幅 W・上の幅 Wt の台形、左右対称）のプレート ----
  const W = o.W, H = o.H, off = o.type === 'taper' ? (W - o.Wt) / 2 : 0;
  let plate;
  if (off) {
    const a = opt.at ? P(0, 0) : 'O', b = P(W, 0), c = P(W - off, H), d = P(off, H);
    const ls = [L(a, b), L(b, c), L(c, d), L(d, a)];
    addCon({ type: 'hor', e: ls[0] });   // 上の辺は直列寸法の所で水平に揃える
    plate = { pts: [a, b, c, d], lines: ls };
  } else plate = box(0, 0, W, H, opt.at ? null : 'O');
  const [p00, pW0, pWH, p0H] = plate.pts;
  // 寸法: 1 段目 = 端から穴・ビスまでを直列（差の寸法を一直線）、2 段目 = 全体（参考寸法）
  const STEP = 7;
  // 角 R
  // cornerRs: 角ごとの R（0 右下・1 右上・2 左上・3 左下）。同じ R の角どうしは「等しい」でまとめる
  const rs = t.cornerRs || [0, 1, 2, 3].map((i) => (!t.corners || t.corners.includes(i)) ? (t.cornerR ?? ESC_RULE.cornerR) : 0);
  for (const r of new Set(rs)) {
    if (!(r > 0)) continue;
    roundBox(plate, r, (arc) => {
      const c = PT(ENT(arc).c), sx = c.x - ox < W / 2 ? -1 : 1, sy = c.y - oy < H / 2 ? -1 : 1;
      return { x: c.x - ox + sx * r * 2.2, y: c.y - oy + sy * r * 2.2 };
    }, [0, 1, 2, 3].filter((i) => rs[i] === r));
  }

  // ---- 加工穴 ----
  const ctx0 = { x0: 0, y0: 0, W, H, top: p0H, bottom: p00 };
  // 同じ x / y の点は揃える拘束でまとめ、違う x / y は最後に直列寸法でつなぐ
  const xs = new Map([[0, p00], [Math.round(W * 100), pW0]]), ys = new Map([[0, p00], [Math.round(H * 100), p0H]]);
  function place(pid, x, y) {
    const kx = Math.round(x * 100), ky = Math.round(y * 100);
    if (xs.has(kx)) addCon({ type: 'ver', p: xs.get(kx), q: pid }); else xs.set(kx, pid);
    if (ys.has(ky)) addCon({ type: 'hor', p: ys.get(ky), q: pid }); else ys.set(ky, pid);
  }
  if (off) { xs.set(Math.round(off * 100), p0H); place(pWH, W - off, H); }
  function addFeature(f, cx) {
    if (f.type === 'circle') {
      if (cx.centered) {
        const c = f.x || f.y ? P(f.x, f.y) : cx.ref;
        const ce = C(c, f.d / 2);
        if (c !== cx.ref) { dim({ type: 'hdist', p: cx.ref, q: c }, { x: f.x / 2, y: f.y - f.d }); dim({ type: 'vdist', p: cx.ref, q: c }, { x: f.x - f.d, y: f.y / 2 }); }
        dim({ type: 'dia', e: ce }, { x: f.x + f.d * 0.4 + 6, y: f.y + f.d * 0.4 + 6 });
        return;
      }
      const c = P(f.x, f.y);
      const ce = C(c, f.d / 2);
      place(c, f.x, f.y);
      dim({ type: 'dia', e: ce }, { x: f.x + f.d * 0.38 + 7, y: f.y + f.d * 0.38 + 7 });
      return ce;
    }
    if (['cross', 'diamond', 'quad', 'pair', 'pill', 'eye'].includes(f.type)) {
      const c = [...xs, ...ys].map((q) => q[1]).find((q) => q !== p00 && G.dist(PT(q), { x: ox + f.x, y: oy + f.y }) < 0.005) || P(f.x, f.y);
      if (PT(c) && ![...xs.values(), ...ys.values()].includes(c)) place(c, f.x, f.y);
      drawAround(f, c, K); return null;
    }
    if (f.type === 'mark') {   // 穴の寸法がない所: 中心の点と名前だけ
      const m = P(f.x, f.y, { user: true });
      place(m, f.x, f.y);
      made.push(addText(P(f.x + 3, f.y + 3, { anno: true, follow: m, fx: 3, fy: 3 }), f.label || 'レバー中心', 3));
      return null;
    }
    if (f.type === 'rect' || f.type === 'slot') {
      const w = f.w, h = f.h, x0 = f.x - w / 2, y0 = f.y - h / 2;
      const bx = box(x0, y0, x0 + w, y0 + h);
      dim({ type: 'hdist', p: bx.pts[3], q: bx.pts[2] }, { x: f.x, y: y0 + h + 6 });
      dim({ type: 'vdist', p: bx.pts[1], q: bx.pts[2] }, { x: x0 + w + 6, y: f.y });
      // 中心: 対角の作図線の中点
      const ctr = P(f.x, f.y); PT(ctr).user = true;
      const dg = L(bx.pts[0], bx.pts[2], true);
      addCon({ type: 'mid', p: ctr, e: dg });
      place(ctr, f.x, f.y);
      const rr = f.type === 'slot' ? Math.min(w, h) / 2 - 1e-3 : f.r || 0;
      if (rr > 0) roundBox(bx, rr, (arc) => { const c = PT(ENT(arc).c); return { x: c.x - ox + rr + 6, y: c.y - oy + rr + 6 }; });
      return null;
    }
    return null;
  }
  for (const f of t.features || []) addFeature(f, ctx0);

  // ---- ビス穴（標準は四隅・各辺から 10。screwPos で位置を指定）----
  if (t.screws !== false) {
    const e = ESC_RULE.screwEdge, d = t.screwD || ESC_RULE.screwD, csk = t.screwCsk || ESC_RULE.screwCsk;
    const pos = t.screwPos || [[e, H - e], [W - e, H - e], [e, e], [W - e, e]];
    const ks = pos.map(([x, y]) => P(x, y));
    const q = ks.map((k) => C(k, d / 2));
    const cs = csk ? ks.map((k) => C(k, csk / 2)) : [];
    const [x0s, y0s] = pos[0];
    pos.forEach(([x, y], i) => place(ks[i], x, y));
    dim({ type: 'dia', e: q[0] }, { x: x0s + 9, y: y0s - 9 });
    for (const x of q.slice(1)) addCon({ type: 'equal', e: q[0], f: x });
    if (cs.length) {
      dim({ type: 'dia', e: cs[0] }, { x: x0s + 12, y: y0s + 4 });
      for (const x of cs.slice(1)) addCon({ type: 'equal', e: cs[0], f: x });
    }
  }
  // ---- 直列寸法（上側に横、左側に縦）----
  const kxs = [...xs.keys()].sort((a, b) => a - b), kys = [...ys.keys()].sort((a, b) => a - b);
  for (let i = 1; i < kxs.length; i++)
    dim({ type: 'hdist', p: xs.get(kxs[i - 1]), q: xs.get(kxs[i]) }, { x: (kxs[i - 1] + kxs[i]) / 200, y: H + STEP });
  for (let i = 1; i < kys.length; i++)
    dim({ type: 'vdist', p: ys.get(kys[i - 1]), q: ys.get(kys[i]) }, { x: -STEP, y: (kys[i - 1] + kys[i]) / 200 });
  // 全体寸法: 直列で決まるので参考寸法（間が 1 つだけなら直列がそのまま全体）
  if (kxs.length > 2) dim({ type: 'hdist', p: p0H, q: pWH }, { x: W / 2, y: H + STEP * 2 }, true);
  if (kys.length > 2) dim({ type: 'vdist', p: p00, q: p0H }, { x: -STEP * 2, y: H / 2 }, true);
  if (off) dim({ type: 'hdist', p: p00, q: pW0 }, { x: W / 2, y: -STEP }, true);   // 台形: 下の幅も参考寸法で
  if (t.note !== false) made.push(addText(P(W + 20, 0, { anno: true, follow: p00, fx: W + 20, fy: 0 }), templateNote(t), 3.5));   // 図形を動かすと一緒に付いてくる
  return made;
}
// 機器（device-data.js）: 左から 正面図・側面図・背面図。高さは正面図にそろえ、図どうしの間だけ寸法でつなぐ
function buildDevice(t, K) {
  const { P, L, C, dim, made, box, roundBox } = K, q = t.dev, { W, H } = q, con = (type, x) => addCon({ type, ...x }), O = K.O || P(0, 0), o = { x: PT(O).x, y: PT(O).y };
  const S = Math.max(7, Math.round(H / 40)), gap = S * 6 + 10, th = 3.5 * Math.max(1, Math.round(H / 100) / 2), soft = (c, est) => { if (est) c.noPrint = true; return c; };
  const hd = (p, a, y, est, ref) => soft(dim({ type: 'hdist', p, q: a }, { x: (PT(p).x + PT(a).x) / 2 - o.x, y }, ref), est), vd = (p, a, x, est, ref) => soft(dim({ type: 'vdist', p, q: a }, { x, y: (PT(p).y + PT(a).y) / 2 - o.y }, ref), est);
  // 1 つの図。w 幅、items 並べるもの、r 角。2 つ目からは高さを正面図の角にそろえる
  let first = null;
  const view = (x0, w, items, r, title, wEst, H = q.H) => {
    const b = box(x0, 0, x0 + w, H, first ? null : O), [p0, p1, , p3] = b.pts, xs = new Map([[0, [p0]]]), ys = new Map([[0, [p0]]]), dia = new Map(), pill = {};
    if (first) { con('hor', { p: first.pts[1], q: p0 }); if (H === q.H) con('hor', { p: first.pts[2], q: p3 }); else vd(p0, p3, x0 - S * 2.8); } else vd(p0, p3, -S * 2);
    hd(p0, p1, H + S * 1.4, wEst);
    // 位置: 同じ x・y の点はそろえ、違うものは端から順の寸法でつなぐ（最後に）
    const put = (m, v, p, est, type) => { const k = [...m.keys()].find((u) => Math.abs(u - v) < 0.005); if (k === undefined) m.set(v, [p, est]); else { con(type, { p: m.get(k)[0], q: p }); if (!est) m.get(k)[1] = false; } };
    const at = (x, y, est) => { const p = P(x0 + x, y, { user: true }); put(xs, x, p, est, 'ver'); put(ys, y, p, est, 'hor'); return p; };
    const hole = (d, x, y, est, dEst) => { const e = C(at(x, y, est), d / 2); if (dia.has(d)) con('equal', { e: dia.get(d), f: e }); else { dia.set(d, e); soft(dim({ type: 'dia', e }, { x: x0 + x + d * 0.4 + S, y: y + d * 0.4 + S * 0.7 }), dEst); } };
    for (const f of items) {
      const est = f[f.length - 1] === '~', dEst = est || f[f.length - 1] === '~d', [k, a, c, d, e, g, h] = f;
      if (k === 'c') hole(a, c, d, est, dEst);
      else if (k === 'm') hole(4, a, c, est, true);
      else if (k === 'k') { hole(a, d, e, est, est); hole(c, d, e - g, est, est); }
      else if (k === 'p') { const m = at(d, e, est), n = new Set(Object.keys(doc.cons)); drawAround({ type: 'pill', x: x0 + d, y: e, w: a, h: c }, m, { ...K, pills: pill.s || (pill.s = new Map()) }); if (dEst) for (const i in doc.cons) if (!n.has(i) && isDim(doc.cons[i])) doc.cons[i].noPrint = true; }
      else if (k === 'r') {
        const bx = box(x0 + d - a / 2, e - c / 2, x0 + d + a / 2, e + c / 2);
        if (!first || q.views) { put(xs, d - a / 2, bx.pts[3], est, 'ver'); put(ys, e + c / 2, bx.pts[3], est, 'hor'); }   // 正面図・通電金具は左上の角から、背面図（配線の穴）は中心から
        else con('mid', { p: at(d, e, est), e: L(bx.pts[0], bx.pts[2], true) });
        hd(bx.pts[3], bx.pts[2], e + c / 2 + S * 0.7, est); vd(bx.pts[1], bx.pts[2], x0 + d + a / 2 + S * 0.7, est);
        if (g > 0) { const n = new Set(Object.keys(doc.cons)); roundBox(bx, g, (arc) => { const v = PT(ENT(arc).c); return { x: v.x - o.x + S, y: v.y - o.y + S }; }, Array.isArray(h) ? h : undefined); for (const i in doc.cons) if (!n.has(i) && isDim(doc.cons[i])) doc.cons[i].noPrint = true; }
      } else if (k === 'h') { const u = P(x0, a), v = P(x0 + w, a); con('hor', { e: L(u, v) }); con('on', { p: u, e: b.lines[3] }); con('on', { p: v, e: b.lines[1] }); put(ys, a, u, est, 'hor'); }
      else if (k === 'v') { const u = P(x0 + a, 0), v = P(x0 + a, H); con('ver', { e: L(u, v) }); con('on', { p: u, e: b.lines[0] }); con('on', { p: v, e: b.lines[2] }); put(xs, a, u, est, 'ver'); }
    }
    const chain = (m, end, last, fn, pos) => { const l = [...m].sort((a, c) => a[0] - c[0]); for (let i = 1; i < l.length; i++) fn(l[i - 1][1][0], l[i][1][0], pos, l[i - 1][1][1] || l[i][1][1]); if (l.length > 1 && end - l[l.length - 1][0] > 0.005) fn(l[l.length - 1][1][0], last, pos, l[l.length - 1][1][1], true); };
    chain(xs, w, p1, hd, -S); chain(ys, H, p3, vd, x0 - S);
    const rs = Array.isArray(r) ? r : [r, r, r, r], n = new Set(Object.keys(doc.cons));
    for (const v of new Set(rs)) if (v > 0) roundBox(b, v, (arc) => { const c = PT(ENT(arc).c); return { x: c.x - o.x + (c.x - o.x < x0 + w / 2 ? -1 : 1) * (v + S), y: c.y - o.y + (c.y - o.y < H / 2 ? -1 : 1) * (v + S * 0.6) }; }, [0, 1, 2, 3].filter((i) => rs[i] === v));
    for (const i in doc.cons) if (!n.has(i) && isDim(doc.cons[i])) doc.cons[i].noPrint = true;
    if (t.note !== false) { const y = -S * 2 - 2 - th; made.push(addText(P(x0, y, { anno: true, follow: p0, fx: 0, fy: y }), title, th)); }
    first = first || b; return b;
  };
  // 側面図の、板の奥に付く箱（壁・扉・枠の中に入る所など）。x0 図の左端、D 全体の奥行
  const bury = (side, x0, u, D) => {
    const x1 = x0 + D, a = P(x0 + u.t, u.y), b = P(x1, u.y), c = P(x1, u.y + u.h), d = P(x0 + u.t, u.y + u.h); con('hor', { e: L(a, b) }); con('ver', { e: L(b, c) }); con('hor', { e: L(c, d) }); con('on', { p: a, e: side.lines[1] }); con('on', { p: d, e: side.lines[1] });
    hd(u.tot ? side.pts[0] : a, b, -S); vd(b, c, x1 + S, u.hEst); vd(side.pts[1], a, x0 + u.t + S * 0.8, true);
  };
  let f;
  if (q.views) {   // 図の並びを自分で決める品（通電金具・ガラス戸錠など）: w 図の幅、h 図の高さ（なければ 1 つ目と同じ）、items、r、title、sub 奥の箱（tot なら全体の奥行の寸法を出す。tEst・hEst は測った値）と D 全体の奥行、frame なら外枠は作図線
    let x = 0, prev;
    for (const v of q.views) {
      const b = view(x, v.sub ? v.sub.t : v.w, v.items || [], v.r || 0, v.title, v.sub && v.sub.tEst, v.h); if (v.frame) for (const l of b.lines) ENT(l).cons = true;
      if (v.sub) bury(b, x, v.sub, v.D);
      if (prev) hd(prev.pts[1], b.pts[0], -S * 3, true);
      f = f || b; prev = b; x += (v.sub ? v.D : v.w) + gap;
    }
  } else {
    f = view(0, W, q.front || [], q.r, '正面図'); const xS = W + gap, side = view(xS, q.sub ? q.sub.t : q.D, [], 0, '側面図（左が正面）');
    if (q.sub) bury(side, xS, q.sub, q.D);
    hd(f.pts[1], side.pts[0], -S * 3, true);
    if (q.back) { const b = view(xS + q.D + gap, W, q.back, Array.isArray(q.r) ? [q.r[3], q.r[2], q.r[1], q.r[0]] : q.r, '背面図（裏から見た図）'); hd(side.pts[1], b.pts[0], -S * 3, true); }
  }
  if (t.note !== false) { const y = -S * 3 - 6 - th * 2; made.push(addText(P(0, y, { anno: true, follow: f.pts[0], fx: 0, fy: y }), templateNote(t), th)); }
}
// 錠ケース（case-tpl.js）: 右 = 扉の面から見たケースと扉の穴、左 = フロントの正面。原点 = フロントの前面の下端（扉の先端）
function buildCase(t, K) {
  const { P, L, C, dim, made, box, roundBox } = K, q = t.lock, F = q.front, bs = q.bs, D = bs + q.back, con = (type, x) => addCon({ type, ...x }), O = K.O || P(0, 0), o = { x: PT(O).x, y: PT(O).y };
  const hd = (p, a, y, ref) => dim({ type: 'hdist', p, q: a }, { x: (PT(p).x + PT(a).x) / 2 - o.x, y }, ref), vd = (p, a, x, ref) => dim({ type: 'vdist', p, q: a }, { x, y: (PT(p).y + PT(a).y) / 2 - o.y }, ref);
  const chain = (m, x) => { const l = [...m].sort((a, b) => a[0] - b[0]); for (let i = 1; i < l.length; i++) vd(l[i - 1][1], l[i][1], x); };
  // 横から見たフロントと、ケース（フロント側の線は共通）
  const f = box(0, 0, F.T, F.H, O), a = P(F.T, q.case.y0), b = P(D, q.case.y0), c = P(D, q.case.y1), d = P(F.T, q.case.y1);
  con('hor', { e: L(a, b) }); con('ver', { e: L(b, c) }); con('hor', { e: L(c, d) }); con('on', { p: a, e: f.lines[1] }); con('on', { p: d, e: f.lines[1] });
  // 軸の穴
  const axis = q.main.map((m) => P(bs, m.y, { user: true })), wide = Math.max(D, ...[...q.main, ...(q.holes || [])].map((m) => bs + (m.rect ? m.rect.w / 2 : m.pair ? (m.pair.p + m.pair.d) / 2 : m.eye ? m.eye.p / 2 + m.eye.r : m.d / 2)));
  for (const p of axis.slice(1)) con('ver', { p: axis[0], q: p });
  const hole = (m, p) => {
    if (m.d) dim({ type: 'dia', e: C(p, m.d / 2) }, { x: bs + m.d * 0.38 + 7, y: m.y + m.d * 0.38 + 5 });
    if (m.pair) drawAround({ type: 'pair', x: bs, y: m.y, p: m.pair.p, d: m.pair.d, dy: m.d / 2 + 6 }, p, K);
    if (m.vpair) {   // 軸の上と下（間隔は同じでない）
      const v = m.vpair, [u, w] = [m.y + v.up, m.y - v.dn].map((y) => { const k = P(bs, y); con('ver', { p, q: k }); return k; }), e = C(u, v.d / 2); con('equal', { e, f: C(w, v.d / 2) });
      dim({ type: 'dia', e }, { x: bs + v.d / 2 + 6, y: m.y + v.up + v.d / 2 + 3 }); vd(p, u, bs - (m.d || 0) / 2 - 6); vd(w, p, bs - (m.d || 0) / 2 - 6);
    }
    if (m.pill) drawAround({ type: 'pill', x: bs, y: m.y, ...m.pill }, p, K);
    if (m.eye) drawAround({ type: 'eye', x: bs, y: m.y, ...m.eye }, p, K);
  };
  q.main.forEach((m, i) => hole(m, axis[i]));
  const rows = q.main.map((m, i) => [m.y, axis[i]]);
  chain([[0, f.pts[1]], [q.case.y0, b], ...rows, [q.case.y1, c], [F.H, f.pts[2]]], wide + 10);
  // 扉だけに開ける穴: 軸の穴から順に、差の寸法でつなぐ（両側が決まっている間は参考寸法）
  const fixed = new Set(axis), ex = [...rows];
  for (const m of q.holes || []) {
    const p = P(bs, m.y, { user: true }); con('ver', { p: axis[0], q: p }); ex.push([m.y, p]);
    if (!m.rect) { hole(m, p); continue; }
    const r = m.rect, x0 = bs - r.w / 2, x1 = bs + r.w / 2, y1 = m.y + r.h;
    if (r.notch) {   // 下の辺のまん中が半円にふくらんだ角穴
      const n = r.notch, e = Math.sqrt(n.r * n.r - n.up * n.up), g = P(bs, m.y + n.up, { user: true }), v = [[x0, m.y], [bs - e, m.y], [bs + e, m.y], [x1, m.y], [x1, y1], [x0, y1]].map((s) => P(...s));
      const l1 = L(v[0], v[1]), arc = addArc(g, v[1], v[2]), l2 = L(v[2], v[3]), rs = L(v[3], v[4]), tp = L(v[4], v[5]), ls = L(v[5], v[0]); made.push(arc);
      con('hor', { e: l1 }); con('hor', { e: l2 }); con('hor', { p, q: v[1] }); con('hor', { p, q: v[2] }); con('ver', { e: rs }); con('hor', { e: tp }); con('ver', { e: ls }); con('equal', { e: l1, f: l2 }); con('ver', { p: axis[0], q: g });
      dim({ type: 'rad', e: arc }, { x: bs - n.r - 12, y: m.y - n.r + 4 }); hd(v[5], v[4], y1 + 7); ex.push([m.y + n.up, g], [y1, v[4]]);
    } else {
      const bx = box(x0, m.y, x1, y1); con('mid', { p, e: bx.lines[0] }); hd(bx.pts[3], bx.pts[2], y1 + 7); ex.push([y1, bx.pts[2]]);
      if (r.r) roundBox(bx, r.r, () => ({ x: x1 + 6, y: y1 + 6 }));
    }
  }
  if (q.holes) {
    ex.sort((m, n) => m[0] - n[0]); let on = false;   // on: 軸の穴の間に入った
    const lo = Math.min(...q.main.map((m) => m.y)), hi = Math.max(...q.main.map((m) => m.y));
    for (let i = 1; i < ex.length; i++) { const [m, n] = [ex[i - 1], ex[i]], both = fixed.has(m[1]) && fixed.has(n[1]); if (both && m[0] >= lo && n[0] <= hi && !on) continue; vd(m[1], n[1], wide + 20, m[0] >= lo && n[0] <= hi && fixed.has(n[1])); on = !fixed.has(n[1]); }
  }
  const yb = Math.min(0, ...(q.holes || []).filter((m) => m.d).map((m) => m.y - m.d / 2));   // 下にはみ出す穴があれば寸法をその下へ
  hd(O, f.pts[1], -7); hd(O, axis.reduce((m, p) => (PT(p).y < PT(m).y ? p : m)), yb - 14); hd(axis.reduce((m, p) => (PT(p).y < PT(m).y ? p : m)), b, yb - 14); hd(O, b, yb - 21, true);
  // フロントの正面。高さは横から見た図とそろえる。左右の間隔は決めない（ドラッグで自由に寄せられる）
  const gx = -(40 + F.W), v = box(gx, 0, -40, F.H), top = P(gx + F.W / 2, F.H, { user: true }), low = q.screw[0], ys = [[0, v.pts[0]]];
  con('hor', { p: O, q: v.pts[1] }); con('hor', { p: f.pts[3], q: v.pts[2] }); con('mid', { p: top, e: v.lines[2] }); hd(v.pts[3], v.pts[2], F.H + 7);
  const sc = [low, F.H - low].map((y) => { const p = P(gx + F.W / 2, y); con('ver', { p: top, q: p }); ys.push([y, p]); return C(p, q.screw[1] / 2); });
  dim({ type: 'dia', e: sc[1] }, { x: -40 + 8, y: F.H - low + 6 }); con('equal', { e: sc[1], f: sc[0] });
  const bp = [];
  for (const m of q.bolts) {
    const mx = gx + F.W / 2, twin = q.bolts.slice(0, q.bolts.indexOf(m)).findIndex((v) => v.y === m.y), k = box(mx - m.w / 2, m.y - m.h / 2, mx + m.w / 2, m.y + m.h / 2), p = twin < 0 ? P(mx, m.y, { user: true }) : bp[twin]; bp.push(p); con('mid', { p, e: L(k.pts[0], k.pts[2], true) }); if (twin < 0) { con('ver', { p: top, q: p }); ys.push([m.y, p]); }   // twin: 真ん中が同じ部品は点を共有する
    hd(k.pts[3], k.pts[2], m.y + m.h / 2 + 4); vd(k.pts[1], k.pts[2], -40 + 7);
  }
  ys.sort((m, n) => m[0] - n[0]); for (let i = 1; i < ys.length; i++) vd(ys[i - 1][1], ys[i][1], gx - 7); vd(ys[ys.length - 1][1], v.pts[3], gx - 7, true); vd(v.pts[0], v.pts[3], gx - 19, true);
  if (q.upper) {   // 上に離れて付くケース。横の位置と幅は下のケースにそろえる
    const y = q.upper.y, u = box(0, y, F.T, y + F.H), [e, g, h, k] = [[F.T, y + q.case.y0], [D, y + q.case.y0], [D, y + q.case.y1], [F.T, y + q.case.y1]].map((s) => P(...s)), w = box(gx, y, -40, y + F.H);
    con('ver', { p: f.pts[3], q: u.pts[0] }); con('ver', { p: f.pts[2], q: u.pts[1] }); con('hor', { e: L(e, g) }); con('ver', { e: L(g, h) }); con('hor', { e: L(h, k) }); con('on', { p: e, e: u.lines[1] }); con('on', { p: k, e: u.lines[1] }); con('ver', { p: c, q: g });
    chain([[F.H, f.pts[2]], [y, u.pts[1]], [y + q.case.y0, g], [y + q.case.y1, h], [y + F.H, u.pts[2]]], wide + 10);
    con('ver', { p: v.pts[3], q: w.pts[0] }); con('ver', { p: v.pts[2], q: w.pts[1] }); con('hor', { p: u.pts[0], q: w.pts[1] }); con('hor', { p: u.pts[3], q: w.pts[2] });
    const s = [low, F.H - low].map((z) => { const p = P(gx + F.W / 2, y + z); con('ver', { p: top, q: p }); con('equal', { e: sc[1], f: C(p, q.screw[1] / 2) }); return p; }); vd(w.pts[0], s[0], gx - 7); vd(s[1], w.pts[3], gx - 7);
  }
  if (q.strike) buildStrike(q, K, { v, hd, vd, con, right: gx - 55 });
  if (t.note !== false) made.push(addText(P(wide + 40, 0, { anno: true, follow: O, fx: wide + 40, fy: 0 }), templateNote(t), 3.5));
}
// ストライクの正面。フロントの正面の左に、取り付く高さをそろえて置く。左右の間隔は決めない
function buildStrike(q, K, { v, hd, vd, con, right }) {
  const { P, L, C, dim, made, box, roundBox } = K, cr = q.strike.cr || {}, rounds = [], k = q.strike, H = q.front.H, y1 = H - k.down, y0 = y1 - k.H, e = k.screw[0], te = k.te ?? e, out = k.tongue || 0;   // te = 出っぱりが始まる所（ストライクの端から）
  const ax = right - Math.max(k.r, out), left = ax - Math.max(k.l, -out), sy = k.sy || 0, sc = [y0 + e + sy, y1 - e + sy].map((y) => P(ax, y)), cs = sc.map((p) => C(p, k.screw[1] / 2)); con('ver', { p: sc[0], q: sc[1] }); con('equal', { e: cs[1], f: cs[0] });
  let lb, rb, rt, lt;   // 本体の四隅
  if (!out) {
    const b = box(ax - k.l, y0, ax + k.r, y1), s = k.r > k.l ? 1 : -1, side = (u) => (u > 0 ? [0, 1] : [3, 2]); [lb, rb, rt, lt] = b.pts;
    if (cr.lip) rounds.push(() => roundBox(b, cr.lip, () => ({ x: s > 0 ? ax + k.r + 4 : left - 4, y: y0 - 4 }), side(s))); if (cr.out) rounds.push(() => roundBox(b, cr.out, () => ({ x: s > 0 ? left - 4 : ax + k.r + 5, y: y0 - 3 }), side(-s)));
  }
  else {   // ねじの高さの間だけ、受けの舌が出っぱる形
    const s = Math.sign(out), a = ax + s * (s > 0 ? k.r : k.l), z = ax - s * (s > 0 ? k.l : k.r), w = ax + out;
    const p = [[z, y0], [z, y1], [a, y1], [a, y1 - te], [w, y1 - te], [w, y0 + te], [a, y0 + te], [a, y0]].map((c) => P(...c));
    const ls = p.map((c, i) => { const e = L(c, p[(i + 1) % 8]); con(i % 2 ? 'hor' : 'ver', { e }); return e; });
    if (cr.lip) rounds.push(() => roundBox({ lines: ls.slice(3, 6) }, cr.lip, () => ({ x: w + s * 5, y: y0 + te - 4 }), [1, 0]));   // 出っぱりの先の 2 つの角
    con('ver', { p: p[3], q: p[6] }); if (te === e) { con('hor', { p: sc[1], q: p[3] }); con('hor', { p: sc[0], q: p[6] }); } else { vd(p[3], p[2], w + s * 15.5); vd(p[7], p[6], w + s * 15.5); }
    [lb, rb, rt, lt] = s > 0 ? [p[0], p[7], p[2], p[1]] : [p[7], p[0], p[1], p[2]];
    if (s > 0) hd(sc[0], p[5], y0 - 14); else hd(p[5], sc[0], y0 - 14);
  }
  hd(lb, sc[0], y0 - 7); hd(sc[0], rb, y0 - 7); vd(rt, v.pts[3], right + 26);
  dim({ type: 'dia', e: cs[1] }, { x: ax + 9, y: y1 - e + 5 });
  const ys = [[y0, lb], [y0 + e + sy, sc[0]]];
  for (const [a, b, l, r] of k.open) { const o = box(ax - l, y0 + a, ax + r, y0 + b); hd(o.pts[3], sc[1], y0 + b + 4); hd(sc[1], o.pts[2], y0 + b + 4); ys.push([y0 + a, o.pts[0]], [y0 + b, o.pts[3]]); const [ol, or] = cr.open || [];
    if (or) rounds.push(() => roundBox(o, or, () => ({ x: ax + r - or - 4, y: y0 + a + or + 4 }), ol === or ? [0, 1, 2, 3] : [0, 1])); if (ol && ol !== or) rounds.push(() => roundBox(o, ol, () => ({ x: ax - l + ol + 4, y: y0 + a + ol + 4 }), [2, 3])); }
  ys.push([y1 - e + sy, sc[1]], [y1, lt]); for (let i = 1; i < ys.length; i++) vd(ys[i - 1][1], ys[i][1], left - 7);
  vd(lb, lt, left - 24, true);
  for (const f of rounds) f();
  if (k.box) buildTrough(q, K, { hd, vd, con, ax, y0, y1, lb, lt, sc });
}
// トロヨケ: ストライクの正面には裏の箱を破線で重ね、その左に、横から見たストライクの板とトロヨケの深さを描く
//   破線の印（e.hid）は線ごとに付け、レイヤーは錠と同じ（消す・隠す・動かすが一緒になる）。3D は e.hid を形として数えない。上下はストライクの真ん中。MIWA はカタログに数字がないので「目安」と書く
function buildTrough(q, K, { hd, vd, con, ax, y0, y1, lb, lt, sc }) {
  const { P, L, dim, made, box } = K, k = q.strike, [H, W, D, T] = k.box, by = k.by || 0, m = (y0 + y1) / 2 + by, b0 = m - H / 2, b1 = m + H / 2, wl = k.bl ?? W / 2, face = ax - 82, mid = P(ax, m, { user: true });
  if (by || k.sy) { con('ver', { p: mid, q: sc[0] }); L(sc[0], sc[1], true); } else con('mid', { p: mid, e: L(sc[0], sc[1], true) });
  // 横から見た図。表（扉の側）が右
  const pl = box(face - T, y0, face, y1), bx = box(face - D, b0, face - T, b1), c = P(face - T, m, { user: true });
  con('hor', { p: pl.pts[0], q: lb }); con('hor', { p: pl.pts[3], q: lt }); con('on', { p: bx.pts[1], e: pl.lines[3] }); con('mid', { p: c, e: bx.lines[1] }); con('hor', { p: c, q: mid });
  vd(bx.pts[0], bx.pts[3], face - D - 7); hd(bx.pts[0], pl.pts[1], y0 - 14); hd(pl.pts[0], pl.pts[1], y0 - 7);
  if (!troAbout(q)) vd(pl.pts[0], bx.pts[0], face - D - 7, !(by || k.sy));
  made.push(addText(P(face - D - 14, y1 + 8, { anno: true, follow: pl.pts[3], fx: T - D - 14, fy: 8 }), 'トロヨケ' + (troAbout(q) ? `（上下の位置は目安${k.step ? '。上の方は浅い' : ''}）` : ''), 3.5));
  // 正面に重ねる箱
  const f = box(ax - wl, b0, ax - wl + W, b1); for (const e of f.lines) ENT(e).hid = true;
  con('hor', { p: f.pts[0], q: bx.pts[0] }); con('hor', { p: f.pts[3], q: bx.pts[3] });
  if (k.bl) { hd(f.pts[3], sc[1], y1 + 7); hd(sc[1], f.pts[2], y1 + 7); }
  else { const t = P(ax, b1, { user: true }); con('mid', { p: t, e: f.lines[2] }); con('ver', { p: t, q: sc[1] }); hd(f.pts[3], f.pts[2], y1 + 7); }
}
// シリンダー・サムターン: 左右どちらかに外を向けた側面図と、外から見た正面図。原点 = 扉の面と軸の交点
//   part（3D 版のスケッチ用）: 'rev' = 回す半分の形、'lug' = 耳を軸の向きに見た形、'knob' = つまみの側面
function buildCylinder(t, K, part) {
  const { P, L, C, dim, made } = K, c = t.cyl, h = cylinderHalf(c), con = (type, x) => addCon({ type, ...x }), O = K.O || P(0, 0, { user: true });
  const hd = (p, q, y) => dim({ type: 'hdist', p, q }, { x: (PT(p).x + PT(q).x) / 2 - PT(O).x, y }), vd = (p, q, x) => dim({ type: 'vdist', p, q }, { x, y: (PT(p).y + PT(q).y) / 2 - PT(O).y });
  if (part === 'rev') {
    const n = h.all.length, p = h.all.map(([r, z]) => P(r, z)), xs = new Map([[0, O]]), ys = new Map([[0, O]]);
    p.forEach((q, i) => {
      const [r, z] = h.all[i], b = p[(i + 1) % n], [r2, z2] = h.all[(i + 1) % n], e = L(q, b); if (z === z2) con('hor', { e }); else if (r === r2) con('ver', { e });
      if (i === n - 1) con('on', { p: O, e });
    });
    const link = new Map(p.map((q, i) => [q, h.all[i]])), root = (m, k, q) => { if (!m.has(k)) m.set(k, q); };
    for (const [q, [r, z]] of link) { root(xs, r, q); root(ys, z, q); }
    for (const [r, q] of xs) if (r) hd(O, q, h.bot - 6 - r / 2);
    for (const [z, q] of ys) if (z) vd(O, q, c.ring.d0 / 2 + 6 + Math.abs(z) / 2);
    // 同じ半径・同じ高さで辺がつながっていない点をそろえる
    reanalyze(); for (const [q, [r, z]] of link) for (const [m, k, type] of [[xs, r, 'ver'], [ys, z, 'hor']]) { if (m.get(k) === q || !analysis.dof) continue; const d = analysis.dof, id = addCon({ type, p: m.get(k), q }); reanalyze(); if (analysis.dof === d || analysis.redundant) { delete doc.cons[id]; reanalyze(); } }
    return;
  }
  if (part === 'lug') {
    const w = c.lug.w / 2, R = c.lug.D / 2, y = Math.sqrt(R * R - w * w), i0 = c.body / 2 - 4; let first = null;
    for (const s of [1, -1]) {
      const a = P(-w, s * i0), b = P(w, s * i0), e = P(w, s * y), d = P(-w, s * y), l = L(a, b), arc = s > 0 ? addArc(O, e, d) : addArc(O, d, e); made.push(arc);
      con('hor', { e: l }); con('ver', { e: L(b, e) }); con('ver', { e: L(d, a) }); vd(O, a, -w - 6);
      if (first) { con('ver', { p: first.a, q: a }); con('ver', { p: first.b, q: b }); con('equal', { e: first.arc, f: arc }); }
      else { hd(a, b, i0 - 4); hd(O, b, i0 - 8); dim({ type: 'rad', e: arc }, { x: w + 8, y: R }); first = { a, b, arc }; }
    }
    return;
  }
  if (part === 'knob') {
    const k = c.knob, p = [[-k.d0 / 2, h.top], [k.d0 / 2, h.top], [k.d1 / 2, h.top + k.h], [-k.d1 / 2, h.top + k.h]].map((q) => P(...q)), l = p.map((q, i) => L(q, p[(i + 1) % 4]));
    con('hor', { e: l[0] }); con('hor', { e: l[2] }); vd(O, p[0], -k.d0 / 2 - 6); vd(p[1], p[2], k.d0 / 2 + 8); hd(p[0], p[1], h.top - 5); hd(O, p[1], h.top - 9); hd(p[3], p[2], h.top + k.h + 5); hd(O, p[2], h.top + k.h + 9);
    return;
  }
  const g = c.side === 'in' ? 1 : -1, X = (z) => g * z, sta = [], end = h.top + (c.knob ? c.knob.h : 0);
  // 軸の上下に対になる点。xs = 同じ位置の点の代表、寸法は最後に
  const xs = new Map([[0, O]]), A = P(X(end), 0, { user: true }), B = P(X(h.bot), 0, { user: true }), axis = L(A, B, true); con('hor', { e: axis }); con('on', { p: O, e: axis });
  xs.set(end, A); xs.set(h.bot, B);
  const at = (z, r) => { const a = P(X(z), r), b = P(X(z), -r); if (xs.has(z)) con('ver', { p: xs.get(z), q: a }); else xs.set(z, a); con('sym', { p: a, q: b, g: axis }); const s = { z, r, a, b }; sta.push(s); return s; };
  const both = (p, q, hor = true) => { const e = L(p.a, q.a); if (hor) con('hor', { e }); L(p.b, q.b); }, cap = (p) => L(p.a, p.b), R = c.ring;
  const r0 = at(0, R.d0 / 2), r1 = at(R.h, R.d1 / 2); both(r0, r1, false); cap(r0); cap(r1);
  const h1 = at(R.h, c.head.d / 2), h0 = at(h.top, c.head.d / 2); both(h1, h0); cap(h0);
  let b0;
  if (c.flange) { const f0 = at(0, c.flange.d / 2), f1 = at(-c.flange.h, c.flange.d / 2); both(f0, f1); cap(f1); b0 = at(-c.flange.h, c.body / 2); vd(f1.a, f1.b, X(-c.flange.h) - g * 26); } else b0 = at(0, c.body / 2);
  const b1 = at(h.bot + c.lug.h, c.body / 2), g1 = at(h.bot + c.lug.h, c.lug.D / 2), g0 = at(h.bot, c.lug.D / 2), b2 = at(h.bot, c.body / 2);
  both(b0, b1); both(b1, b2); L(b1.a, g1.a); L(b1.b, g1.b); both(g1, g0); cap(g0);
  const q = at(h.bot + c.lug.e, c.body / 2), k1 = C(q.a, c.lug.d / 2); con('hor', { p: b2.a, q: q.a }); con('equal', { e: k1, f: C(q.b, c.lug.d / 2) }); dim({ type: 'dia', e: k1 }, { x: X(h.bot) - g * 6, y: c.lug.D / 2 + 9 });
  let n0;
  if (c.knob) { n0 = at(h.top, c.knob.d0 / 2); const n1 = at(end, c.knob.d1 / 2); both(n0, n1, false); cap(n1); vd(n0.a, n0.b, X(end) + g * 14); vd(n1.a, n1.b, X(end) + g * 7); }
  // 径
  const far = X(h.bot), y1 = R.d0 / 2;
  vd(r0.a, r0.b, far - g * 32); vd(r1.a, r1.b, X(end) + g * 21); vd(h0.a, h0.b, X(end) + g * (c.knob ? 28 : 7)); vd(b2.a, b2.b, far - g * 7); vd(g0.a, g0.b, far - g * 14);
  // 軸の向き
  hd(O, r1.b, -y1 - 7); hd(b2.b, h0.b, -y1 - 14); hd(r1.a, h0.a, y1 + 14); hd(g1.a, g0.a, y1 + 7); hd(q.a, b2.a, y1 + 21);
  if (c.flange) hd(O, xs.get(-c.flange.h), y1 + 21); if (c.knob) hd(n0.a, A, y1 + 7);
  // 正面（外から見る）。つばの径は側面図とそろえる
  const cx = X(end) + g * (R.d0 / 2 + 45), F = P(cx, 0), T = P(cx, R.d0 / 2, { user: true }), big = C(F, R.d0 / 2); con('hor', { p: O, q: F }); con('ver', { p: F, q: T }); con('hor', { p: r0.a, q: T }); con('on', { p: T, e: big });
  hd(A, F, -y1 - 14); for (const s of [r1, h0]) { const u = P(cx, s.r, { user: true }); con('ver', { p: F, q: u }); con('hor', { p: s.a, q: u }); con('on', { p: u, e: C(F, s.r) }); }
  if (c.knob) { const w = c.knob.w / 2, y = c.knob.d0 / 2, p = [P(cx - w, -y), P(cx + w, -y), P(cx + w, y), P(cx - w, y)], l = p.map((a, i) => L(a, p[(i + 1) % 4])); con('hor', { e: l[0] }); con('ver', { e: l[1] }); con('hor', { e: l[2] }); con('ver', { e: l[3] }); con('hor', { p: n0.a, q: p[3] }); const d = L(p[0], p[2], true); con('mid', { p: F, e: d }); hd(p[3], p[2], y1 + 7); }
  if (t.note !== false) { const x = Math.min(X(h.bot), cx - R.d0 / 2, X(end)), y = -y1 - 26; made.push(addText(P(x, y, { anno: true, follow: O, fx: x, fy: y }), templateNote(t), 3.5)); }
}
// 円弧と直線の並び → 端の点を共有した図形。ctr[i] があればその点を円弧の中心に使う
function drawChain(list, { P, L, made }, ctr = []) {
  const p = list.map((q) => P(q.a.x, q.a.y)), c = list.map((q, i) => (q.c ? ctr[i] || P(q.c.x, q.c.y) : null));
  return { p, c, e: list.map((q, i) => { const b = p[(i + 1) % list.length]; if (!q.c) return L(p[i], b); const id = addArc(c[i], p[i], b); made.push(id); return id; }) };
}
// 中心の点 c のまわりの穴（geom.js の crossHole・diamondHole と、quad・pair）。f.type が違えば false
function drawAround(f, c, K) {
  const { P, L, C, dim } = K, con = (type, x) => addCon({ type, ...x });
  if (['quad', 'pair', 'pill', 'diamond', 'cross', 'eye'].includes(f.type)) PT(c).user = true;   // 中心の点は図形につながらないので、片付けで消えないように
  // 中心をはさんで向かい合う 2 点: c と水平（垂直）で、c が中点
  const pair = (d, v, pts) => { const [a, b] = pts || [P(f.x - (v ? 0 : d / 2), f.y - (v ? d / 2 : 0)), P(f.x + (v ? 0 : d / 2), f.y + (v ? d / 2 : 0))]; const l = L(a, b, true); con(v ? 'ver' : 'hor', { p: c, q: b }); con('mid', { p: c, e: l }); return { a, b, l }; };
  if (f.type === 'quad' || f.type === 'pair') {
    const h = pair(f.p, false), v = f.type === 'quad' && pair(f.p, true), k = [h.b, h.a, ...(v ? [v.a, v.b] : [])].map((q) => C(q, f.d / 2));
    for (const x of k.slice(1)) con('equal', { e: k[0], f: x });
    dim({ type: 'dia', e: k[0] }, { x: f.x + f.p / 2 + 7, y: f.y - f.d / 2 - 5 });
    if (v) con('equal', { e: h.l, f: v.l });
    dim({ type: 'hdist', p: h.a, q: h.b }, { x: f.x, y: f.y - (v ? f.p / 2 : 0) - (f.dy || 12) });
    return true;
  }
  if (f.type === 'pill') {   // 長穴。同じ大きさのものは最初の 1 つにだけ寸法をつけて「等しい」でまとめる
    const v = f.h > f.w, k = drawChain(pillHole(f), K); for (let i = 0; i < 4; i++) addCon(makeTan(k.e[i], k.e[(i + 1) % 4]));
    con(v ? 'ver' : 'hor', { e: k.e[1] }); const h = pair(0, v, [k.c[2], k.c[0]]), s = K.pills || (K.pills = new Map()), key = [Math.min(f.w, f.h), Math.max(f.w, f.h)].join();
    if (s.has(key)) { con('equal', { e: s.get(key).a, f: k.e[0] }); con('equal', { e: s.get(key).l, f: h.l }); return true; }
    s.set(key, { a: k.e[0], l: h.l });
    dim({ type: 'dia', e: k.e[0] }, { x: f.x + f.w / 2 + 6, y: f.y + f.h / 2 + 6 });
    if (v) dim({ type: 'vdist', p: k.c[2], q: k.c[0] }, { x: f.x - f.w / 2 - 6, y: f.y }); else dim({ type: 'hdist', p: k.c[2], q: k.c[0] }, { x: f.x, y: f.y - f.h / 2 - 6 });
    return true;
  }
  if (f.type === 'eye') {
    const k = drawChain(eyeHole(f), K, [null, null, c, null, null, null, c, null]);
    for (let i = 0; i < 8; i++) addCon(makeTan(k.e[i], k.e[(i + 1) % 8]));
    con('equal', { e: k.e[0], f: k.e[4] }); con('equal', { e: k.e[2], f: k.e[6] });
    dim({ type: 'dia', e: k.e[2] }, { x: f.x + f.d / 2, y: f.y + f.d / 2 + 6 }); dim({ type: 'rad', e: k.e[4] }, { x: f.x - f.p / 2 - 10, y: f.y + f.r + 6 });
    pair(0, false, [k.c[4], k.c[0]]); dim({ type: 'hdist', p: k.c[4], q: k.c[0] }, { x: f.x, y: f.y - f.d / 2 - 6 });
    return true;
  }
  if (f.type === 'diamond') {
    const k = drawChain(diamondHole(f), K), n = 8;
    for (let i = 0; i < n; i++) addCon(makeTan(k.e[i], k.e[(i + 1) % n]));
    for (const i of [2, 4, 6]) con('equal', { e: k.e[0], f: k.e[i] });
    dim({ type: 'rad', e: k.e[0] }, { x: f.x + f.d / 2 + 8, y: f.y - 6 });
    const h = pair(0, false, [k.c[4], k.c[0]]), v = pair(0, true, [k.c[6], k.c[2]]); con('equal', { e: h.l, f: v.l });
    dim({ type: 'hdist', p: k.c[4], q: k.c[0] }, { x: f.x, y: f.y - f.d / 2 - 6 });
    return true;
  }
  if (f.type !== 'cross') return false;
  const n = f.dirs.length, k = drawChain(crossHole(f), K, f.dirs.flatMap(() => [null, null, null, c])), arm = f.dirs.map((d, i) => ({ v: d % 180 !== 0, r: k.e[i * 4], tip: k.e[i * 4 + 1], l: k.e[i * 4 + 2], c: k.c[i * 4 + 1], p2: k.p[i * 4 + 1], p3: k.p[i * 4 + 2] }));
  for (let i = 1; i < n; i++) con('equal', { e: k.e[3], f: k.e[i * 4 + 3] });
  dim({ type: 'dia', e: k.e[3] }, { x: f.x + f.d * 0.36 + 6, y: f.y + f.d * 0.36 + 9 });
  for (const a of arm) { con(a.v ? 'ver' : 'hor', { e: a.r }); con(a.v ? 'ver' : 'hor', { e: a.l }); }
  for (const a of arm.slice(1)) con('equal', { e: arm[0].tip, f: a.tip });
  if (f.sq) {   // 先が四角（向かい合う 2 本だけ）
    const [a, b] = arm; for (const x of arm) con(x.v ? 'hor' : 'ver', { e: x.tip });
    con('mid', { p: c, e: L(a.p2, b.p2, true) }); con(a.v ? 'ver' : 'hor', { p: a.p2, q: b.p3 });
    const h = f.L / 2;
    if (a.v) { dim({ type: 'hdist', p: a.p3, q: a.p2 }, { x: f.x + 9, y: f.y + h + 5 }); dim({ type: 'vdist', p: b.p3, q: a.p2 }, { x: f.x - f.d / 2 + 6, y: f.y }); }
    else { dim({ type: 'vdist', p: a.p2, q: a.p3 }, { x: f.x + h + 5, y: f.y + 9 }); dim({ type: 'hdist', p: b.p3, q: a.p2 }, { x: f.x, y: f.y - f.d / 2 + 6 }); }
    return true;
  }
  for (const a of arm) { addCon(makeTan(a.r, a.tip)); addCon(makeTan(a.tip, a.l)); }
  dim({ type: 'dia', e: arm[0].tip }, { x: f.x + (arm[0].v ? 0 : f.L / 2) + 7, y: f.y + (arm[0].v ? f.L / 2 : 0) + 8 });
  const ls = arm.slice(0, n / 2).map((a, i) => pair(0, a.v, [arm[i + n / 2].c, a.c]).l);
  for (const x of ls.slice(1)) con('equal', { e: ls[0], f: x });
  const a = arm[0], b = arm[n / 2];
  if (a.v) dim({ type: 'vdist', p: b.c, q: a.c }, { x: f.x - f.L / 2 - 6, y: f.y }); else dim({ type: 'hdist', p: b.c, q: a.c }, { x: f.x, y: f.y - f.L / 2 - 7 });
  return true;
}
// 左右対称の外形（geom.js の OUTLINE_CHAINS）を、中心線のまわりに拘束つきで描く。穴も中心線の上
function buildSymmetric(t, K) {
  const { P, L, C, dim, made, O } = K, o = t.outline, m = o.W / 2, con = (type, x) => addCon({ type, ...x });
  const B = P(m, 0, { user: true }), T = P(m, o.H, { user: true }), axis = L(B, T, true);
  con('ver', { e: axis });
  if (O) { con('hor', { p: O, q: B }); dim({ type: 'hdist', p: O, q: B }, { x: m / 2, y: o.type === 'curved' ? -21 : -14 }); }
  const ys = [[0, B], [o.H, T]], onAxis = (y) => { const c = P(m, y); con('on', { p: c, e: axis }); ys.push([y, c]); return c; };
  ({ curved: curvedOutline, stadium: stadiumOutline, oval: ovalOutline, disc: discOutline, fork: forkOutline })[o.type](o, { ...K, B, T, axis, m, con, onAxis });
  for (const f of t.features || []) {
    const c = ys.find((q) => Math.abs(q[0] - f.y) < 0.005)?.[1] || onAxis(f.y);
    if (f.type === 'circle') dim({ type: 'dia', e: C(c, f.d / 2) }, { x: f.x + f.d * 0.38 + 7, y: f.y + f.d * 0.38 + 7 });
    else if (f.type === 'lever') drawLever(f, c, K);
    else drawAround(f, c, K);
  }
  if (t.screws !== false) {   // 中心線の上のビス（下穴と皿）
    const cs = t.screwPos.map(([, y]) => onAxis(y));
    [[t.screwD || ESC_RULE.screwD, -7], [t.screwCsk || ESC_RULE.screwCsk, 5]].forEach(([d, dy]) => {
      const k = cs.map((c) => C(c, d / 2)); dim({ type: 'dia', e: k[0] }, { x: m + 12, y: t.screwPos[0][1] + dy }); for (const x of k.slice(1)) con('equal', { e: k[0], f: x });
    });
  }
  ys.sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < ys.length; i++) dim({ type: 'vdist', p: ys[i - 1][1], q: ys[i][1] }, { x: -7, y: (ys[i - 1][0] + ys[i][0]) / 2 });
  if (ys.length > 2) dim({ type: 'vdist', p: B, q: T }, { x: -14, y: o.H / 2 }, true);
  if (t.note !== false) made.push(addText(P(o.W + 20, 0, { anno: true, follow: B, fx: m + 20, fy: 0 }), templateNote(t), 3.5));
}
// 上下が半円の長円
function stadiumOutline(o, K) {
  const { B, T, axis, m, con, dim } = K, k = drawChain(OUTLINE_CHAINS.stadium(o), K), [eb, er, et, el] = k.e;
  con('on', { p: B, e: eb }); con('on', { p: T, e: et }); con('on', { p: k.c[0], e: axis }); con('on', { p: k.c[2], e: axis }); con('ver', { e: er });
  for (const [e, f] of [[eb, er], [er, et], [et, el], [el, eb]]) addCon(makeTan(e, f));
  dim({ type: 'hdist', p: k.p[0], q: k.p[1] }, { x: m, y: -7 });
}
// 楕円（4 つの円弧）
function ovalOutline(o, K) {
  const { P, B, T, axis, m, con, dim } = K, k = drawChain(OUTLINE_CHAINS.oval(o), K), [eb, er, et, el] = k.e, y = o.H / 2;
  con('on', { p: B, e: eb }); con('on', { p: T, e: et }); con('on', { p: k.c[0], e: axis }); con('on', { p: k.c[2], e: axis });
  for (const [e, f] of [[eb, er], [er, et], [et, el], [el, eb]]) addCon(makeTan(e, f));
  con('equal', { e: eb, f: et }); con('equal', { e: er, f: el });
  dim({ type: 'rad', e: et }, { x: m + 8, y: o.H - 12 });
  const M = P(o.W, y, { user: true }), N = P(0, y, { user: true });
  con('on', { p: M, e: er }); con('hor', { p: M, q: k.c[1] }); con('on', { p: N, e: el }); con('hor', { p: N, q: k.c[3] });
  dim({ type: 'hdist', p: N, q: M }, { x: m, y: -7 });
}
// 下のまん中が切り欠き
function forkOutline(o, K) {
  const { B, T, axis, m, con, dim } = K, { e, p } = drawChain(OUTLINE_CHAINS.fork(o), K);
  e.forEach((x, i) => con(i % 2 ? 'ver' : 'hor', { e: x }));
  con('hor', { p: p[0], q: p[5] });
  con('sym', { p: p[1], q: p[4], g: axis, half: true }); con('sym', { p: p[0], q: p[5], g: axis, half: true });
  con('hor', { p: B, q: p[1] }); con('on', { p: T, e: e[2] });
  dim({ type: 'hdist', p: p[3], q: p[2] }, { x: m, y: o.H + 7 }); dim({ type: 'hdist', p: p[5], q: p[0] }, { x: m, y: -7 }); dim({ type: 'vdist', p: p[1], q: p[7] }, { x: o.W + 7, y: o.d / 2 });
}
// 帯の中央が円
function discOutline(o, K) {
  const { B, T, axis, m, con, dim, onAxis } = K, c = onAxis(o.H / 2), ctr = []; ctr[3] = ctr[9] = c;
  const k = drawChain(OUTLINE_CHAINS.disc(o), K, ctr), e = k.e;
  con('hor', { e: e[0] }); con('hor', { e: e[6] }); for (const i of [2, 4, 8, 10]) con('ver', { e: e[i] });
  for (const [a, b] of [[0, 1], [1, 2], [4, 5], [5, 6], [6, 7], [7, 8], [10, 11], [11, 0]]) addCon(makeTan(e[a], e[b]));
  for (const i of [5, 7, 11]) con('equal', { e: e[1], f: e[i] }); dim({ type: 'rad', e: e[1] }, { x: m + o.w / 2 + 7, y: -4 });
  con('ver', { p: k.p[2], q: k.p[5] }); con('ver', { p: k.p[8], q: k.p[11] }); con('equal', { e: e[3], f: e[9] }); dim({ type: 'dia', e: e[3] }, { x: o.W + 6, y: o.H / 2 + 22 });
  con('sym', { p: k.p[2], q: k.p[11], g: axis, half: true }); dim({ type: 'hdist', p: k.p[11], q: k.p[2] }, { x: m, y: -7 });
  con('on', { p: B, e: e[0] }); con('on', { p: T, e: e[6] });
}
// 四辺がふくらんだ板（geom.js の curvedPlate）
function curvedOutline(o, K) {
  const { P, L, B, T, axis, m, con, dim, O } = K, g = curvedPlate(o);
  const out = drawChain(g.outer, K), [eb, ebr, er, etr, et, etl, el, ebl] = out.e;
  con('on', { p: B, e: eb }); con('on', { p: T, e: et });
  // 端の点 p[i] は円弧 i の始まり: 右下 1・2、右上 3・4 と、左上 5・6、左下 7・0 が左右の組
  for (const [i, j] of [[1, 0], [2, 7], [3, 6], [4, 5]]) con('sym', { p: out.p[i], q: out.p[j], g: axis });
  for (const [e, f] of [[eb, ebr], [ebr, er], [er, etr], [etr, et], [et, etl], [etl, el], [ebl, eb]]) addCon(makeTan(e, f));   // 残りの 1 か所は左右対称から決まる
  // いちばん広い所
  const M = P(o.W, g.y0, { user: true }), N = P(0, g.y0, { user: true });
  con('on', { p: M, e: er }); con('hor', { p: M, q: out.c[2] }); con('on', { p: N, e: el }); con('hor', { p: N, q: out.c[6] });
  dim({ type: 'hdist', p: N, q: M }, { x: m, y: -14 });
  // 下端・上端の幅（角を丸める前の点）
  for (const [w, y, e, at] of [[o.Wb, g.yb, eb, -7], [o.Wt, g.yt, et, o.H + 7]]) {
    const r = P(m + w / 2, y, { user: true }), l = P(m - w / 2, y, { user: true });
    con('on', { p: r, e }); con('on', { p: r, e: er }); con('on', { p: l, e }); con('on', { p: l, e: el });
    dim({ type: 'hdist', p: l, q: r }, { x: m, y: at });
  }
  dim({ type: 'rad', e: eb }, { x: m - 22, y: 16 });
  if (o.Rb === o.Rt) con('equal', { e: eb, f: et }); else dim({ type: 'rad', e: et }, { x: m + 20, y: o.H - 14 });
  dim({ type: 'rad', e: etr }, { x: m + o.Wt / 2 + 7, y: o.H + 2 }); con('equal', { e: etr, f: ebr });
  // 縁の内側の線（外周から同じ幅だけ内側）
  if (g.inner) {
    const w = o.rim.w, inn = drawChain(g.inner, K, [out.c[0], null, out.c[2], null, out.c[4], null, out.c[6], null]), [ib, i1, ir, i2, it, i3, il, i4] = inn.e;
    [[ib, i1], [i1, ir], [ir, i2], [i2, it], [it, i3], [i3, il], [il, i4], [i4, ib]].forEach(([e, f]) => addCon(makeTan(e, f)));
    dim({ type: 'rad', e: i1 }, { x: o.W + 9, y: 4 }); for (const f of [i2, i3, i4]) con('equal', { e: i1, f });
    const gap = [[B, m, w, ib, 0], [M, o.W - w, g.y0, ir, 1], [T, m, o.H - w, it, 0], [N, w, g.y0, il, 1]].map(([p, x, y, e, h]) => { const q = P(x, y); con('on', { p: q, e }); const l = L(p, q, true); con(h ? 'hor' : 'ver', { e: l }); return { p, q, l }; });
    for (const x of gap.slice(1)) con('equal', { e: gap[0].l, f: x.l });
    dim({ type: 'hdist', p: gap[1].q, q: gap[1].p }, { x: o.W + 9, y: g.y0 + 5 });
  }
}
// レバー（握り玉）用の穴（geom.js の leverHole）
function drawLever(f, c, K) {
  const { P, L, C, dim } = K, con = (type, x) => addCon({ type, ...x });
  // 切り欠きの丸の中心: 右は横、左は中央の点が中点になる作図線で対称に
  const pair = (d) => { const r = P(f.x + d / 2, f.y), l = P(f.x - d / 2, f.y); con('hor', { p: c, q: r }); con('mid', { p: c, e: L(l, r, true) }); return [l, r]; };
  const [hl, hr] = pair(f.hp), [nl, nr] = pair(f.np), k = drawChain(leverHole(f), K, [hr, nr, c, nl, hl, nl, c, nr]).e;
  dim({ type: 'dia', e: k[2] }, { x: f.x + 13, y: f.y + f.d / 2 + 5 }); con('equal', { e: k[2], f: k[6] });
  dim({ type: 'dia', e: k[1] }, { x: f.x + f.np / 2 + 6, y: f.y + 12 }); for (const i of [3, 5, 7]) con('equal', { e: k[1], f: k[i] });
  dim({ type: 'dia', e: k[0] }, { x: f.x + f.hp / 2 + 7, y: f.y - 9 }); con('equal', { e: k[0], f: k[4] });
  dim({ type: 'hdist', p: nl, q: nr }, { x: f.x, y: f.y - 3 }); dim({ type: 'hdist', p: hl, q: hr }, { x: f.x, y: f.y - f.hp / 2 - 9 });
  // 上下の丸穴
  const u = P(f.x, f.y + f.hp / 2), d = P(f.x, f.y - f.hp / 2), ax = L(d, u, true); con('ver', { e: ax }); con('mid', { p: c, e: ax });
  for (const q of [u, d]) con('equal', { e: k[0], f: C(q, f.hd / 2) });
  dim({ type: 'vdist', p: d, q: u }, { x: f.x - f.hp / 2 - 7, y: f.y + 9 });
}
function templateNote(t) {
  const lines = [t.name];
  if (t.code) lines.push('商品コード ' + t.code);
  if (t.material) lines.push(t.material);
  if (t.outline.type === 'rect' || t.outline.type === 'taper') {
    const r = t.cornerR ?? ESC_RULE.cornerR;
    const corner = t.cornerRs ? '角 ' + [...new Set(t.cornerRs)].filter((x) => x > 0).map((x) => 'R' + x).join('・') : t.corners && t.corners.length < 4 ? `角 R${r}（${t.corners.length} か所）` : `角 R${r}`;
    if (t.screws !== false || corner !== '角 R0') lines.push(corner + (t.screws === false ? '' : t.screwPos ? `・${t.screwNote || ESC_RULE.screwNote} ${t.screwPos.length} か所` : `・四隅 ${ESC_RULE.screwNote}（辺から ${ESC_RULE.screwEdge}）`));
  }
  if (t.est) lines.splice(1, 0, ...tplEstText(t).split('、').map((s, i, a) => (i < a.length - 1 ? s + '、' : s)), tplEstAsk(t));   // 名前のすぐ下（画面ではだいだい色。紙と DXF にはふつうの色で出る）
  if (t.notes) lines.push(...t.notes);
  if (t.memo) lines.push(...t.memo.split('。').filter(Boolean));
  return lines.join('\n');
}

// ---------- 選ぶ画面の形の見本（作りかけの図面には触らない: 別の図面で描いて絵にし、すぐ元に戻す）----------
const tplPreviewCache = new Map();
function templateShapes(t) {
  if (tplPreviewCache.has(t.id)) return tplPreviewCache.get(t.id);
  const keep = doc; let out = null;
  try {
    doc = newDoc(); buildTemplate(t, { at: { x: 0, y: 0 } }); solveAll();
    out = [];
    for (const k in doc.ents) {
      const e = doc.ents[k];
      if (isKt(e)) { for (const [a, b] of ktParts(e).lines) out.push({ t: 'l', a: { ...a }, b: { ...b } }); continue; }
      if (e.cons || !['line', 'circle', 'arc'].includes(e.type)) continue;
      if (e.type === 'line') out.push({ t: 'l', a: { ...PT(e.a) }, b: { ...PT(e.b) }, ...((e.hid || entLayer(e)?.dash) && { dash: true }) });
      else { const g = arcInfo(e); out.push({ t: e.type === 'circle' ? 'c' : 'a', c: { ...g.c }, r: g.r, a0: g.a0, a1: g.a1 }); }
    }
  } catch (err) { console.error(err); out = []; }
  doc = keep;
  tplPreviewCache.set(t.id, out);
  return out;
}
// extra = 重ねて描くもの [{ sh 形, dash }]（錠ケースの外装）
function drawTemplatePreview(cvs, t, extra = []) {
  const dpr = window.devicePixelRatio || 1, w = cvs.clientWidth, h = cvs.clientHeight;
  cvs.width = w * dpr; cvs.height = h * dpr;
  const c = cvs.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
  if (!t) return;
  const sh = [...templateShapes(t), ...extra.flatMap((x) => x.sh.map((g) => ({ ...g, ink: '#2b8a3e', dash: x.dash })))]; if (!sh.length) return;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const ext = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const g of sh) if (g.t === 'l') { ext(g.a.x, g.a.y); ext(g.b.x, g.b.y); }
    else if (g.t !== 'c') { const sw = G.wrap2pi(g.a1 - g.a0); for (let i = 0; i <= 24; i++) { const q = G.add(g.c, G.polar(g.r, g.a0 + sw * i / 24)); ext(q.x, q.y); } }   // 円弧は描く所だけ
    else { ext(g.c.x - g.r, g.c.y - g.r); ext(g.c.x + g.r, g.c.y + g.r); }
  const pad = 14, k = Math.min((w - pad * 2) / Math.max(1e-6, x1 - x0), (h - pad * 2 - 18) / Math.max(1e-6, y1 - y0));
  const ox = (w - (x1 - x0) * k) / 2, oy = (h - 18 - (y1 - y0) * k) / 2;
  const S = (p) => ({ x: ox + (p.x - x0) * k, y: oy + (y1 - p.y) * k });
  c.strokeStyle = '#1d4f91'; c.lineWidth = 1.3;
  for (const g of sh) {
    c.beginPath(); c.strokeStyle = g.ink || '#1d4f91'; c.setLineDash(g.dash ? [4, 3] : []);
    if (g.t === 'l') { const a = S(g.a), b = S(g.b); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); }
    else { const q = S(g.c); if (g.t === 'c') c.arc(q.x, q.y, g.r * k, 0, Math.PI * 2); else c.arc(q.x, q.y, g.r * k, -g.a0, -g.a1, true); }
    c.stroke();
  }
  c.setLineDash([]); c.fillStyle = '#5b6672'; c.font = '11px system-ui, sans-serif'; c.textAlign = 'center';
  const o = t.outline, size = o.type === 'circle' ? `φ${o.D}` : o.type === 'taper' ? `上${o.Wt}・下${o.W}×${o.H}` : o.type === 'curved' ? `上${o.Wt}・最大${o.W}・下${o.Wb}×${o.H}` : `${o.W}×${o.H}`;
  c.fillText(size + ' mm', w / 2, h - 6);
}

// ---------- テンプレートを選ぶ画面 ----------
function templateDialog() {
  closeNewDialog();
  let all = allTpls(); const base = () => all.filter((t) => !tplCls || tplClsOf(t) === tplCls);
  const dlg = document.createElement('div'); dlg.id = 'new-dlg';
  const size = (t) => t.outline.type === 'circle' ? `φ${t.outline.D}` : t.outline.type === 'taper' ? `${t.outline.Wt}/${t.outline.W}×${t.outline.H}` : `${t.outline.W}×${t.outline.H}`;
  dlg.innerHTML = `<form class="tpl">
    <h3>テンプレート</h3>
    ${tplTabsHtml()}${tplMakerSelect(all)}${myBarHtml()}
    <input name="q" placeholder="絞り込み（例: AU、LA、BS38、90×250、φ55）" autocomplete="off">
    <div class="tpl-body"><div class="tpl-list"></div><div class="tpl-prev"><canvas></canvas><p class="tpl-prev-name">カーソルを乗せると形を表示</p><p class="tpl-est" hidden></p><label class="tpl-bs" hidden>バックセット <select name="bs"></select></label><label class="tpl-bs tpl-trim" hidden>外装 <select name="trim"></select></label></div></div>
    <p class="note tpl-rule">角 R${ESC_RULE.cornerR}・四隅に ${ESC_RULE.screwNote}（辺から ${ESC_RULE.screwEdge}）で、寸法と拘束つきで描きます（丸座は角・ビスなし。JL の品・錠ケース・通電金具・ART の機器は図面どおり）。寸法はあとから変えられます。</p>
    <p class="note tpl-care">テンプレートは参考です。加工の前に、実際の図面や実物と照らし合わせてください。<i class="est">目安あり</i>は一部の寸法がはっきりしない品、<i class="est need">要実測</i>は穴の位置や外形まで推定の品です。</p>
    <div class="btns"><button type="button" class="cancel">閉じる</button><button type="button" class="new">新しい図面で開く</button><button type="submit" class="ok">今の図面に追加</button></div>
  </form>`;
  document.body.appendChild(dlg);
  const form = dlg.querySelector('form'), list = dlg.querySelector('.tpl-list');
  const pcv = dlg.querySelector('.tpl-prev canvas'), pname = dlg.querySelector('.tpl-prev-name');
  let cur = null, shown = null;
  const trimBox = dlg.querySelector('.tpl-trim'), bsBox = dlg.querySelector('.tpl-bs'), pick = (id) => tplPick(all.find((t) => t.id === id)).id;
  // 絞り込みの言葉。「38」「BS38」「LA 38」の数字は、錠ケースではバックセットとして探す（bs = その値）
  const words = () => form.q.value.trim().toLowerCase().replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/[xｘ]/g, '×').replace(/(^|\s)(?:bs|バックセット)\s*(?=\d)/g, '$1bs').split(/\s+/).filter(Boolean);
  const wantBs = (t) => { const w = words().map((x) => /^(?:bs)?(\d+)$/.exec(x)).find(Boolean); return w && t.lock && t.lock.sets && t.lock.sets.some((v) => v[0] === +w[1]) ? +w[1] : null; };
  const hay = (t) => (t.kind + ' ' + (t.lock ? t.lock.name + ' ' + (t.lock.sets || [[t.lock.bs]]).map((v) => 'bs' + v[0]).join(' ') : t.name + ' ' + size(t)) + ' ' + (t.code || '') + ' ' + tplMark(t) + ' ' + (t.est || '') + ' ' + (t.memo || '')).toLowerCase();
  // 錠ケースの名前: 代表の値だけ書くと「それしかない」と読めるので、選べるバックセットを全部並べる
  const rowName = (t) => (!t.lock ? escHtml(t.name) : `${escHtml(t.lock.name)} <em>BS ${t.lock.sets ? t.lock.sets.map((v) => `<button type="button" data-bs="${v[0]}" class="${t.id === cur && tplPick(t).lock.bs === v[0] ? 'on' : ''}" title="バックセット ${v[0]} を選ぶ">${v[0]}</button>`).join('') : `${t.lock.bs} のみ`}</em>`);
  const show = (id) => {
    const t0 = id && all.find((x) => x.id === id), t = t0 && (id !== cur && wantBs(t0) ? caseVariant(t0, wantBs(t0)) : tplPick(t0)), sets = t && id === cur && t.lock && t.lock.sets;
    bsBox.hidden = !sets; if (sets) form.bs.innerHTML = sets.map((v) => `<option value="${v[0]}" ${v[0] === t.lock.bs ? 'selected' : ''}>${v[0]} mm</option>`).join('');
    const trims = t && t.lock ? caseTrims(t.lock) : [], tr = trims.length ? trimOf(t.lock) : null, key = t && t.id + '/' + (tr ? tr.key : '');
    trimBox.hidden = !(trims.length && id === cur); if (!trimBox.hidden) form.trim.innerHTML = `<option value="">描かない</option>${trims.map((o) => `<option value="${o.key}" ${tr === o || (tr && tr.key === o.key) ? 'selected' : ''}>${escHtml(o.label)}</option>`).join('')}`;
    const el = dlg.querySelector('.tpl-est'); el.hidden = !(t && t.est); el.className = 'tpl-est' + (t && t.need ? ' need' : ''); el.textContent = t && t.est ? `${tplEstText(t)}。${tplEstAsk(t)}` : '';
    pname.textContent = t ? t.name : 'カーソルを乗せると形を表示';   // 名前の行数や欄の有無で見本の高さが変わるので、描く前に
    const now = key + '/' + pcv.clientHeight; if (now === shown) return; shown = now;
    drawTemplatePreview(pcv, t, tr ? tr.parts.map((p) => ({ sh: templateShapes(trimTemplate(t.lock, p)), dash: p.dash })) : []);
  };
  const relabel = tplFoldInit(list, form.querySelector('.tpl-fold'), () => !!form.q.value.trim());
  // 「38」で探して選んだら、バックセットも 38 にする
  const useBs = () => { const t = cur && all.find((x) => x.id === cur), v = t && wantBs(t); if (v) tplBs.set(cur, v); };
  const render = () => {
    const w = words(), q = w.length;
    const hit = base().filter((t) => tplMakerHit(t) && w.every((x) => hay(t).includes(x)));
    for (const b of dlg.querySelectorAll('.new, .ok')) b.disabled = tplEdit;
    if (cur && (tplEdit || !hit.some((t) => t.id === cur && tplShown(t)))) { cur = null; show(null); }   // 見えていないものを入れないように
    list.innerHTML = tplGroups(hit, (t) => `<label class="${t.id === cur ? 'on' : ''}"><input type="radio" name="t" value="${t.id}" ${t.id === cur ? 'checked' : ''}><span>${rowName(t)}</span>${t.lock ? '' : `<b>${size(t)}</b>`}${tplBadge(t)}${t.my && tplCls === 'my' ? myRowHtml(t, hit.indexOf(t), hit.length, !q) : ''}</label>`, !!q) || `<p class="note">${tplCls === 'my' && !q ? 'まだありません。図面で図形を選んでから、上の「選んだ図形を登録」か、右クリックの「テンプレートに登録…」を押してください。' : '見つかりません'}</p>`;
    relabel();
    list.querySelectorAll('input[name=t]').forEach((r) => r.addEventListener('change', () => { cur = r.value; useBs(); render(); show(cur); }));
    list.querySelectorAll('button[data-bs]').forEach((b) => b.addEventListener('click', (ev) => { ev.preventDefault(); cur = b.closest('label').querySelector('input').value; if (b.classList.contains('on')) return; tplBs.set(cur, +b.dataset.bs); render(); show(cur); }));   // 選んだ値をもう一度押したときは描き直さない（描き直すと dblclick が届かない）
    list.querySelectorAll('label').forEach((l) => l.addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse') show(l.querySelector('input').value); }));
  };
  // 部材・製品・カスタムの切り替え。メーカーの欄は、その中にあるものだけにする
  const tabs = dlg.querySelector('.tpl-tabs'), bar = dlg.querySelector('.my-bar'), nSel = [...sel].filter((k) => k[0] === 'e').length;
  const setCls = (v) => {
    tplCls = v; tplAll = base(); tplEdit = false; if (tplMaker && !tplAll.some((t) => tplMakerOf(t) === tplMaker)) tplMaker = form.maker.value = '';
    for (const b of tabs.children) b.setAttribute('aria-pressed', b.dataset.cls === v); for (const o of form.maker.options) o.hidden = !!o.value && !tplAll.some((t) => tplMakerOf(t) === o.value);
    form.maker.parentElement.style.display = v === 'my' ? 'none' : 'flex'; bar.hidden = v !== 'my'; dlg.querySelector('.tpl-rule').hidden = dlg.querySelector('.tpl-care').hidden = v === 'my'; bar.querySelector('.my-add').disabled = !nSel; bar.querySelector('.my-exp').disabled = !myLoad().length; bar.querySelector('span').textContent = nSel ? `${nSel} 個の図形を選んでいます` : '先に、図面で図形を選んでください';
    list.scrollTop = 0; render();
  };
  tabs.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) setCls(b.dataset.cls); });
  bar.querySelector('.my-add').addEventListener('click', myAddDialog);
  bar.querySelector('.my-exp').addEventListener('click', myExport);
  bar.querySelector('.my-imp').addEventListener('click', () => myImportPick(() => { if (!dlg.isConnected) return; all = allTpls(); setCls('my'); }));
  list.addEventListener('click', (ev) => {
    const b = ev.target.closest('.my-b button'); if (!b) return; ev.preventDefault(); const id = b.closest('label').querySelector('input').value, mv = b.dataset.mv;
    if (!myRowAct(id, mv)) return; const top = list.scrollTop; all = allTpls(); setCls('my'); list.scrollTop = top;
    if (+mv) { const s = `input[value="${id}"]`, r = list.querySelector(s)?.closest('label'); (r?.querySelector(`[data-mv="${mv}"]:enabled`) || r?.querySelector('[data-mv]:enabled'))?.focus(); }
  });
  let before = null, tap = null;   // 1 つ前と今回に押したもの。見出し → 品 と続けて押したときを、品のダブルクリックと間違えない
  list.addEventListener('click', (ev) => { if (ev.target.tagName === 'INPUT' && ev.detail === 0) return; before = tap; tap = ev.target.closest('label')?.querySelector('input').value || null; }, true);
  list.addEventListener('dblclick', (ev) => { if (tplEdit || ev.target.closest('.my-b')) return; const v = ev.target.closest('label')?.querySelector('input').value; if (v && v === before && v === tap) { cur = v; insertTemplate(pick(cur), false); } });
  form.bs.addEventListener('change', () => { tplBs.set(cur, +form.bs.value); render(); show(cur); });
  form.trim.addEventListener('change', () => { trimPick = form.trim.value; show(cur); });
  form.q.addEventListener('input', () => { useBs(); render(); if (cur) show(cur); });
  form.maker.addEventListener('change', () => { tplMaker = form.maker.value; list.scrollTop = 0; render(); });
  list.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') show(cur); });   // 外れたら選んでいるものに戻す
  setCls(tplCls);
  dlg.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') closeNewDialog(); });
  dlg.querySelector('.cancel').addEventListener('click', closeNewDialog);
  dlg.addEventListener('pointerdown', (ev) => { if (ev.target === dlg) closeNewDialog(); });
  dlg.querySelector('.new').addEventListener('click', () => { if (cur) insertTemplate(pick(cur), true); else toast('テンプレートを選んでください'); });
  form.addEventListener('submit', (ev) => { ev.preventDefault(); if (cur) insertTemplate(pick(cur), false); else toast('テンプレートを選んでください'); });
  setTimeout(() => form.q.focus(), 0);
}
// 置く場所（テンプレートの基準点の位置）: 描いてある図形の右側。何もなければ原点から少し離す（原点には固定しない）
function templateSpot(t) {
  let x1 = -Infinity, y0 = Infinity, l = Infinity, b = Infinity, top = -Infinity;
  for (const k in doc.ents) {
    const e = doc.ents[k]; if (!entVisible(e) || entLayer(e).frame) continue;
    for (const p of entSamples(e, 8)) { x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); }
  }
  const arc = (g) => Array.from({ length: 25 }, (_, i) => G.add(g.c, G.polar(g.r, g.a0 + G.wrap2pi(g.a1 - g.a0) * i / 24)));
  for (const g of templateShapes(t)) for (const p of g.t === 'l' ? [g.a, g.b] : g.t === 'c' ? [{ x: g.c.x - g.r, y: g.c.y - g.r }] : arc(g)) { l = Math.min(l, p.x); b = Math.min(b, p.y); top = Math.max(top, p.y); }
  if (!isFinite(l)) l = b = top = 0;
  const x = isFinite(x1) ? Math.ceil((x1 + 50) / 10) * 10 : 50, L = doc.sheet?.size && sheetLayout(doc.sheet.size), mid = L ? (L.th + L.H) / 2 * (doc.sheet.scale || 1) - (top - b) / 2 : 0, y = isFinite(y0) ? Math.floor(y0 / 10) * 10 : Math.max(50, Math.round(mid / 10) * 10);   // 図枠があれば、表題欄の上のまん中
  return { x: Math.round((x - l) * 100) / 100, y: Math.round((y - b) * 100) / 100 };
}
// 置いたあとの知らせに足す注記
const estTail = (t) => (t.est ? `。${tplEstText(t)}。${tplEstAsk(t)}` : '');
// newTab: true = 新しいタブ / false = 今の図面の空いている所に、別レイヤーで
function insertTemplate(id, newTab) {
  const t = templateById(id); if (!t) return;
  closeNewDialog();
  const lname = t.layer || t.name, trim = t.lock ? trimOf(t.lock) : null;
  if (newTab) {
    templateShapes(t); const fresh = useTabFor(t.name);
    const before = snapshot();
    let ok = false;
    try {
      doc = newDoc(); fileName = t.name;
      const at = templateSpot(t), l = t.my ? null : layerByName(lname, freeLayerColor()); if (l) doc.curLayer = l.id;
      const m = buildTemplate(t, { at }); if (t.my) doc.curLayer = entLayer(ENT(m[0])).id; if (trim) addTrim(t.lock, trim, at, l.id); cleanup(); solveAll(); ok = true;
    } catch (e) { console.error(e); toast('作れませんでした: ' + e.message); }
    if (!ok) { restore(before); reanalyze(); redraw(); return; }
    sel.clear(); if (fresh) autosave(); else pushUndo(before);
    reanalyze(); renderLayers(); setTool('select'); fitView();
    toast(`${t.name} を新しい図面で開きました${estTail(t)}`);
    return;
  }
  const at = templateSpot(t);
  let made = [];
  const keep = doc.curLayer;
  let name = lname; for (let k = 2; doc.layers.some((l) => l.name === name); k++) name = lname + ' (' + k + ')';
  const ok = commit(() => {
    if (t.my) { made = buildTemplate(t, { at }); name = entLayer(ENT(made[0])).name; return; }
    const l = layerByName(name, freeLayerColor()); doc.curLayer = l.id;
    made = buildTemplate(t, { at }); if (trim) made.push(...addTrim(t.lock, trim, at, l.id));
    doc.curLayer = keep;
  });
  if (!ok) return;
  sel = new Set(made.filter((m) => doc.ents[m]).map((m) => 'e:' + m));
  renderLayers(); setTool('select'); fitView();
  toast(`${t.name} をレイヤー「${name}」に追加しました（選択中。「移動」で位置を合わせられます）${estTail(t)}`);
}
