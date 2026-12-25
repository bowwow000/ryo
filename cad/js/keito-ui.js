'use strict';
// ============================================================
// 系統図の操作: 記号を置く・配線でつなぐ・凡例・配線種（データと描き方は keito.js）
// ============================================================
let ktPick = { ...KT_SYMS[0].items[0] }, ktCab = 'c1', ktLastTo = '';   // 最後に選んだ記号・配線種・行き先

// ---------- ほかの機能から呼ばれるもの ----------
// 記号が消えたら、つないでいた配線も消す
function ktCleanup() {
  const at = new Set(), rooms = []; let any = false;
  for (const id in doc.ents) { const e = doc.ents[id]; if (e.type === 'sym') at.add(e.p); else if (e.type === 'wire') any = true; else if (e.type === 'room') rooms.push(e); }
  if (any) for (const id in doc.ents) { const e = doc.ents[id]; if (e.type === 'wire' && (e.a === e.b || !at.has(e.a) || (e.sb && !at.has(e.b)))) delete doc.ents[id]; }
  for (const e of rooms) { if (e.ps.some((p) => !at.has(p))) e.ps = e.ps.filter((p) => at.has(p)); if (!e.ps.length) delete doc.ents[e.id]; }
}
const ktFreeEnds = (e) => (e.sb ? [] : [e.b]);
// コピー: 両端の記号がそろっている配線だけ。使っている配線種も持っていく
function ktExtract(ents, pts) {
  const at = new Set(Object.values(ents).filter((e) => e.type === 'sym').map((e) => e.p)), used = new Set(), kb = new Set(); let cut = false;
  for (const id in ents) { const e = ents[id]; if (e.type !== 'wire') continue; if (!at.has(e.a) || (e.sb && !at.has(e.b))) { delete ents[id]; cut = true; } else if (e.w) used.add(e.w); }
  for (const id in ents) { const e = ents[id]; if (e.type !== 'room' || e.ps.every((p) => at.has(p))) continue; cut = true; e.ps = e.ps.filter((p) => at.has(p)); if (!e.ps.length) delete ents[id]; }
  if (cut) { const keep = new Set(Object.values(ents).flatMap(entPts)); for (const p in pts) if (!keep.has(p) && !pts[p].user) delete pts[p]; }
  for (const e of Object.values(ents)) { if (e.kb) kb.add(e.kb); if (e.type === 'work') for (const r of e.rows || []) for (const k of r.k || []) kb.add(k); }
  const pickUp = (l, u) => l.filter((c) => u.has(c.id)).map((c) => ({ ...c })), ktc = pickUp(ktCables(), used), ktk = pickUp(ktKinds(), kb);
  return { ...(ktc.length ? { ktc } : {}), ...(ktk.length ? { ktk } : {}) };
}
const ktSame = (a, b) => a.n === b.n && (a.sl | 0) === (b.sl | 0) && (a.tx || '') === (b.tx || '');
function ktPaste(clip, ids) {
  if (clip.ktk) {   // 施工区分: 名前が同じなら、貼り付けた先の区分（色も先のもの）を使う
    const map = {}; for (const c of clip.ktk) { const hit = ktKinds().find((x) => x.n === c.n); if (hit) { map[c.id] = hit.id; continue; } const id = nid('c'); doc.ktk = [...ktKinds().map((x) => ({ ...x })), { ...c, id }]; map[c.id] = id; }
    for (const id of ids) { const e = doc.ents[id]; if (e.kb) e.kb = map[e.kb] || e.kb; if (e.type === 'work' && e.rows) e.rows = e.rows.map((r) => (r.k ? { ...r, k: r.k.map((k) => map[k] || k) } : r)); }
  }
  if (!clip.ktc) return; const map = {};
  for (const c of clip.ktc) {
    const l = ktCables(), hit = l.find((x) => x.id === c.id && ktSame(x, c)) || l.find((x) => ktSame(x, c)); if (hit) { map[c.id] = hit.id; continue; }
    const id = nid('c'); doc.ktc = [...l.map((x) => ({ ...x })), { ...c, id }]; map[c.id] = id;
  }
  for (const id of ids) { const e = doc.ents[id]; if (e.type === 'wire' && e.w) e.w = map[e.w] || e.w; }
}
function ktMirror(list, refl) {
  const map = {}, ents = list.map((id) => ENT(id)).filter(isKt), pt = (p) => { const q = refl(PT(p)); return addPt(q.x, q.y, { anno: true }); };
  const side = (s) => { const v = G.sub(refl(KT_U[s]), refl({ x: 0, y: 0 })); return Math.abs(v.x) >= Math.abs(v.y) ? (v.x < 0 ? 'l' : 'r') : v.y < 0 ? 'd' : 'u'; };   // つないだ辺も裏返す
  const put = (e, o) => { const id = nid('e'); doc.ents[id] = { ...JSON.parse(JSON.stringify(e)), id, ...o }; };
  for (const e of ents) if (e.type === 'sym') put(e, { p: map[e.p] = pt(e.p) });
  for (const e of ents) if (e.type === 'wire' && map[e.a] && (!e.sb || map[e.b])) { const b = e.sb ? map[e.b] : pt(e.b); if (!e.sb) ktFollow(b, map[e.a]); put(e, { a: map[e.a], b, m: undefined, ...(e.da ? { da: side(e.da) } : {}), ...(e.db ? { db: side(e.db) } : {}) }); }
  for (const e of ents) if (e.type === 'room' && e.ps.every((p) => map[p])) put(e, { ps: e.ps.map((p) => map[p]) });
}
// 行き先を書いた端は、つないだ記号に付いて動く
function ktFollow(p, a) { Object.assign(PT(p), { follow: a, fx: PT(p).x - PT(a).x, fy: PT(p).y - PT(a).y }); }
function ktGhost(e, P) {
  if (e.type === 'wire') { strokePreview({ type: 'line', a: P(e.a), b: P(e.b) }, COL.preview, [4, 4]); return; }
  ktDraw(e, COL.preview, false, e.type === 'room' ? P : P(e.p));
}

// ---------- 位置をそろえる: ほかの記号の中心 → 2.5mm きざみ ----------
function ktAlign(w, skip = new Set()) {
  const r = { x: w.x, y: w.y, kind: 'none', guides: [] }; if (!settings.osnap) return r;
  let dx = 7, dy = 7, gx = null, gy = null; const st = 2.5 * ktZ();
  for (const id in doc.ents) {
    const e = doc.ents[id]; if ((e.type !== 'sym' && e.type !== 'wire') || !entVisible(e)) continue;
    const p = e.type === 'sym' ? e.p : e.sb ? null : e.b; if (!p || skip.has(p)) continue; const q = PT(p), ax = Math.abs(q.x - w.x) * view.s, ay = Math.abs(q.y - w.y) * view.s;
    if (ax < dx) { dx = ax; gx = q; } if (ay < dy) { dy = ay; gy = q; }
  }
  const round = (v) => (st * view.s >= 3 ? Math.round(v / st) * st : v);
  if (gx) { r.x = gx.x; r.guides.push({ axis: 'x', from: { x: gx.x, y: gx.y } }); } else r.x = round(w.x);
  if (gy) { r.y = gy.y; r.guides.push({ axis: 'y', from: { x: gy.x, y: gy.y } }); } else r.y = round(w.y);
  return r;
}
// 選択ツールのドラッグ。true = ここで決めた
function ktBeginDrag(st, id) {
  const e = ENT(id); if (!isKt(e)) return false;
  if (e.type !== 'wire') { st.kt = e.type === 'room' ? e.ps[0] : e.p; return false; }
  if (sel.size > 1 && sel.has(st.k)) { st.kt = e.sb ? null : e.b; return false; }
  const R = ktRoutes().get(id); if (!R) { st.mode = 'none'; return true; }
  st.eid = id; const end = st.end || ktEndNear(R, st.w) || (e.sb ? null : 'b');   // 行き先の線は、どこをつかんでも先が動く
  if (end) { st.kind = 'ktend'; st.end = end; st.at = end === 'a' ? R.pts[0] : R.pts[R.pts.length - 1]; return true; }
  let best = Infinity; for (let i = 0; i + 1 < R.pts.length; i++) { const p = R.pts[i], q = R.pts[i + 1], d = G.dist(st.w, G.segNearest(st.w, p, q).p); if (d < best) { best = d; st.flat = Math.abs(p.y - q.y) < Math.abs(p.x - q.x); } }
  st.kind = 'ktbend'; return true;
}
// 線の途中をつかんで動かす。横の線は上下に、縦の線は左右に動く。記号の高さ（幅）まで戻すと、記号の横（縦）からまっすぐ出る
function ktBend(st, w) {
  const e = ENT(st.eid), z = ktZ(), at = ktSymAt(), R = (p) => { const S = ktShape(at.get(p)), q = PT(p); return st.flat ? { u: q.y, v: q.x, a: S.h / 2 * z, b: S.w / 2 * z } : { u: q.x, v: q.y, a: S.w / 2 * z, b: S.h / 2 * z }; };
  const A = R(e.a), B = R(e.b), c = st.flat ? w.y : w.x, inA = Math.abs(c - A.u) < A.a, inB = Math.abs(c - B.u) < B.a, far = Math.abs(A.v - B.v) > A.b + B.b, side = st.flat ? 'h' : 'v', out = st.flat ? 'v' : 'h', g = 1.25 * z;
  delete e.m;
  if (e.da || e.db) { const m = c - A.u; e.rt = out + out; e.m = settings.osnap ? Math.round(m / g) * g : m; return; }   // つないだ辺はそのまま
  if (inA && inB && Math.abs(A.u - B.u) < 0.02 * z && far) e.rt = side + side;
  else if (inA && !inB && Math.abs(A.u - B.u) > B.a + z && Math.abs(A.v - B.v) > A.b + z) e.rt = side + out;
  else if (inB && !inA && Math.abs(A.u - B.u) > A.a + z && Math.abs(A.v - B.v) > B.b + z) e.rt = out + side;
  else { e.rt = out + out; const m = c - A.u; e.m = settings.osnap ? Math.round(m / g) * g : m; }
}

// ---------- 配線のつなぎ直し: 端をつかんで、別の記号の上で放す ----------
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
    for (const end of e.sb ? ['a', 'b'] : ['a']) {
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
  const hit = ktSymHit(sx, sy), over = hit || ktSymHit(s.x, s.y); ktEndSide(st, over, hit ? w : p); st.over = over; st.cur = ktAlign(p, new Set(e.sb ? [] : [e.b])); st.moved = true;
  hoverKey = st.over ? 'e:' + st.over : null; snapNow = !st.over && st.cur.guides.length ? st.cur : null;
}
// 近づけた側の辺を st.side に。記号に入ったときに横切った辺を覚え、ふちの近くへ動かしたらその辺に変える
function ktEndSide(st, over, w) {
  if (!over) { st.side = null; st.out = w; return; }
  const c = ktRect(ENT(over).p), n = (p) => ({ x: (p.x - c.x) / c.w, y: (p.y - c.y) / c.h }), of = (q) => (Math.abs(q.x) >= Math.abs(q.y) ? (q.x < 0 ? 'l' : 'r') : q.y < 0 ? 'd' : 'u'), q = n(w);
  if (over !== st.over || !st.side) {
    st.side = of(q);
    if (st.out) { const o = n(st.out), t = (k) => (Math.abs(o[k]) > 1 && o[k] !== q[k] ? (Math.sign(o[k]) - o[k]) / (q[k] - o[k]) : -1); st.side = t('x') >= t('y') ? (o.x < 0 ? 'l' : 'r') : o.y < 0 ? 'd' : 'u'; if (t('x') < 0 && t('y') < 0) st.side = of(q); }
  } else if (Math.max(Math.abs(q.x), Math.abs(q.y)) > 0.55) st.side = of(q);
}
// ふちの近くを指していれば、その辺（まん中なら null = 自動）
function ktSideAt(id, w) { const c = ktRect(ENT(id).p), x = (w.x - c.x) / c.w, y = (w.y - c.y) / c.h; return Math.max(Math.abs(x), Math.abs(y)) <= 0.55 ? null : Math.abs(x) >= Math.abs(y) ? (x < 0 ? 'l' : 'r') : y < 0 ? 'd' : 'u'; }
// つなぐ点の印: 上下左右の 4 か所に小さい ○、つながる所（on = 辺か点の並び）は塗った ●
function ktDots(id, on) {
  const c = ktRect(ENT(id).p), r = Math.max(2, Math.min(5, Math.min(c.w, c.h) * view.s * 0.3));
  const dot = (p, fill, r) => { const s = toS(p); ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, Math.PI * 2); ctx.fillStyle = fill ? COL.sel : '#fff'; ctx.fill(); ctx.strokeStyle = fill ? '#fff' : COL.sel; ctx.lineWidth = 1.5; ctx.stroke(); };
  ctx.setLineDash([]); for (const k in KT_U) if (k !== on) dot({ x: c.x + KT_U[k].x * c.w, y: c.y + KT_U[k].y * c.h }, false, r);
  if (on) dot({ x: c.x + KT_U[on].x * c.w, y: c.y + KT_U[on].y * c.h }, true, r * 1.6);
}
const ktRect = (p) => { const s = ktSymAt().get(p), q = PT(p), S = s && ktShape(s), z = ktZ(); return { x: q.x, y: q.y, w: S ? S.w / 2 * z : 0, h: S ? S.h / 2 * z : 0 }; };
function ktEndDraw(st) {
  if (!st.moved || !ENT(st.eid)) return; const e = ENT(st.eid), stay = ktRect(st.end === 'a' ? e.b : e.a), mv = st.over ? ktRect(ENT(st.over).p) : { x: st.cur.x, y: st.cur.y, w: 0, h: 0 }, z = ktZ();
  if (st.over && ENT(st.over).p === (st.end === 'a' ? e.b : e.a)) return;
  const flip = st.end === 'a' && !st.over && e.sb, [A, B] = st.end === 'b' || flip ? [stay, mv] : [mv, stay], free = !(B.w > 0), da = st.end === 'a' ? st.side || (flip ? e.db : e.da) : e.da, db = free ? undefined : st.end === 'b' ? st.side : e.db;
  if (st.over) ktDraw(ENT(st.over), COL.sel, true);
  ktDraw({ type: 'wire' }, COL.preview, false, null, ktWireParts({ w: e.w, sb: !free, arw: e.sb ? true : e.arw, to: e.to }, ktPath(A, B, ktAuto(A, B, free), undefined, 0, 0, [0, 0], da, db), z));
  if (st.over) ktDots(st.over, st.side);
}
function ktEndDrop(st) {
  hoverKey = null; snapNow = null; if (!st.moved || !ENT(st.eid)) return; const id = st.eid, e = ENT(id), stay = st.end === 'a' ? e.b : e.a, q = st.cur;
  if (st.over) {
    const p = ENT(st.over).p, R = ktRoutes().get(id); if (p === e[st.end] && (e.sb || st.end === 'a') && R && R['s' + st.end] === st.side) return;
    if (p === stay) { toast('両方の端を同じ記号にはつなげません'); return; }
    commit(() => { const x = ENT(id); x[st.end] = p; x['d' + st.end] = st.side; delete x.m; delete x.rt; if (st.end === 'b') { x.sb = true; delete x.to; delete x.arw; } else if (!x.sb) ktFollow(x.b, p); }); return;
  }
  if (!e.sb) {
    if (st.end === 'a') { toast('こちらの端は、記号の上で放してください'); return; }
    commit(() => { Object.assign(PT(ENT(id).b), { x: q.x, y: q.y }); ktFollow(ENT(id).b, ENT(id).a); }); return;
  }
  // 何もない所で放した: 残った方の記号から出る「行き先」の線にする（やめると元のまま）
  ktToDialog({ to: ktLastTo, arw: !/^AC/i.test(ktLastTo) }, (to, arw) => { ktLastTo = to; return commit(() => { const x = ENT(id); if (st.end === 'a') { if (x.db) x.da = x.db; else delete x.da; } delete x.db; x.a = stay; x.b = addPt(q.x, q.y, { anno: true }); delete x.sb; delete x.rt; delete x.m; if (to) x.to = to; if (arw) x.arw = true; ktFollow(x.b, stay); }); });
}
// 選んだ配線・カーソルを乗せた配線の端に、つかむ所の ○ を出す
function ktEndMarks() {
  const h = sel.size < 2 && hoverKey?.[0] === 'e' ? ENT(hoverKey.slice(2)) : null, one = ktOneWire();
  for (const e of new Set([one, h?.type === 'wire' ? h : null])) {
    const R = e && ktRoutes().get(e.id); if (!R) continue;
    for (const p of [R.pts[0], R.pts[R.pts.length - 1]]) { const s = toS(p); ctx.beginPath(); ctx.arc(s.x, s.y, e === one ? 5 : 4, 0, Math.PI * 2); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = COL.sel; ctx.lineWidth = 2; ctx.stroke(); }
  }
}
const KT_WIRE_HINT = '配線: 端（記号のふち）をつかんで別の記号の上で放すと、つなぎ直せます（近づけた側の辺につながります）／線の途中をつかむと、通り道が動きます／右クリックで配線種';
function ktDragMove(st, dx, dy) {
  const b = st.kt && st.base[st.kt]; if (!b) return { dx, dy };
  const q = ktAlign({ x: b.x + dx, y: b.y + dy }, new Set(Object.keys(st.base))); snapNow = q.guides.length ? q : null;
  return { dx: q.x - b.x, dy: q.y - b.y };
}

// ---------- 横に出る選択欄 ----------
function ktBar(html) { ktBarOff(); const d = document.createElement('div'); d.id = 'kt-bar'; d.innerHTML = html; stage.appendChild(d); for (const k of ['pointerdown', 'wheel', 'dblclick']) d.addEventListener(k, (ev) => ev.stopPropagation()); return d; }
function ktBarOff() { $('#kt-bar')?.remove(); }
const ktSvg = (o, x0, y0, w, h, cls = '') => `<svg class="${cls}" viewBox="${x0} ${y0} ${w} ${h}" fill="none" stroke="currentColor" stroke-width="${w / 45}" stroke-linecap="round">${o.lines.map(([a, b]) => `<path d="M${a.x} ${-a.y}L${b.x} ${-b.y}"${o.dash ? ` stroke-dasharray="${w / 14} ${w / 22}"` : ''}/>`).join('')}${o.texts.map((t) => `<text x="${t.x}" y="${-t.y}" font-size="${t.h}" fill="currentColor" stroke="none" text-anchor="${{ l: 'start', c: 'middle', r: 'end' }[t.al]}">${escHtml(t.s)}</text>`).join('')}</svg>`;
const ktSymSvg = (s) => ktSvg(ktSymParts({ ...s, lb: '' }, { x: 0, y: 0 }, 1), -11, -7, 22, 14);
const ktCabSvg = (c) => { const o = ktEmpty(), a = { x: -10, y: 0 }, b = { x: 10, y: 0 }; o.lines.push([a, b]); ktMark(o, a, b, c, 1); return ktSvg(o, -11, -5, 22, 7); };

// ---------- 記号 ----------
function ktAddSym(s, p) { const id = nid('e'); doc.ents[id] = { id, type: 'sym', p: addPt(p.x, p.y, { anno: true }), k: s.k, t: s.t || '', n: s.n || '', m: s.m || '', ...(s.old ? { old: true } : {}), ...(s.nl ? { nl: true } : {}), ...(ktKind(s.kb) ? { kb: s.kb } : {}), layer: doc.curLayer }; return id; }
const ktSymHit = (sx, sy) => { const k = pick(sx, sy, { pts: false, glyphs: false, dims: false, entFilter: (e) => e.type === 'sym' }); return k ? k.slice(2) : null; };
TOOLS.ktsym = () => {
  let cur = null, list = [];
  const bar = () => {
    const mine = ktUsed().syms.map(({ k, t, n, m, old, nl, kb }) => ({ k, t, n, m, ...(old ? { old } : {}), ...(nl ? { nl } : {}), ...(kb ? { kb } : {}) })), gs = [...(mine.length ? [{ group: 'この図面で使った記号', items: mine }] : []), ...KT_SYMS]; list = gs.flatMap((g) => g.items); let i = 0;
    const top = $('#kt-bar .kt-l')?.scrollTop || 0;
    const d = ktBar(`<h4>記号を選ぶ</h4><div class="kt-l">${gs.map((g) => `<h5>${g.group}</h5><div class="kt-g">${g.items.map((s) => `<button type="button" data-i="${i++}" title="${escHtml([s.n, s.m, s.old ? '点線' : ''].filter(Boolean).join('・'))}">${ktSymSvg(s)}<span>${escHtml(s.n || s.t)}${s.m ? `<small>${escHtml(s.m)}</small>` : ''}</span></button>`).join('')}</div>`).join('')}</div>`);
    const mark = () => { let hit = false; for (const b of d.querySelectorAll('button')) { const on = !hit && ktKey(list[b.dataset.i]) === ktKey(ktPick); hit ||= on; b.setAttribute('aria-pressed', on); } };
    d.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (b) { ktPick = { ...list[b.dataset.i] }; mark(); cv.focus(); } }); mark(); d.querySelector('.kt-l').scrollTop = top;
  };
  return {
    hint: '記号の欄で選び、置く所をクリック（続けて置けます）／置いたあと、選択に戻してダブルクリックすると、文字・名前を変えられます／Esc で終わり',
    start: bar, stop: ktBarOff, reset: () => bar(),
    move(sx, sy) { cur = snapNow = ktAlign(toW(sx, sy)); redraw(); },
    down(ev, sx, sy) {
      if (ev.button !== 0) return; const q = ktAlign(toW(sx, sy)), at = toS(q);
      if (ktSymHit(at.x, at.y)) { toast('そこには記号があります。少し離して置いてください'); return; }
      if (commit(() => { ktAddSym(ktPick, q); })) bar();
    },
    draw() { if (cur && mouse.inside) { ctx.globalAlpha = 0.7; ktDraw({ ...ktPick, type: 'sym' }, COL.preview, false, cur); } },
  };
};
function ktSymDialog(id) {
  const e = ENT(id), same = Object.values(doc.ents).filter((x) => x.type === 'sym' && x.id !== id && entEditable(x) && ktKey(x) === ktKey(e));
  ktForm(`<h3>記号</h3><div class="grid">
    <label>形</label><select name="k">${Object.entries(KT_SHAPES).map(([k, s]) => `<option value="${k}"${k === e.k ? ' selected' : ''}>${s.label}</option>`).join('')}</select>
    <label>記号の文字</label><input name="t" value="${escHtml(e.t || '')}" placeholder="例: E、CR、02" maxlength="12">
    <label>名前</label><input name="n" value="${escHtml(e.n || '')}" placeholder="凡例に出ます（例: 電気錠）">
    <label>品番など</label><textarea name="m" rows="2" placeholder="凡例で名前の下に出ます（例: XR-10W、別途工事）">${escHtml(e.m || '')}</textarea>
    <label>図に出す文字</label><textarea name="lb" rows="2" placeholder="記号のそばに出ます（例: 入室用）">${escHtml(e.lb || '')}</textarea>
    <label>その位置</label><select name="at">${[['u', '上'], ['d', '下'], ['l', '左'], ['r', '右']].map(([v, l]) => `<option value="${v}"${ktAt(e) === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
    <label class="ck"><input type="checkbox" name="old"${e.old ? ' checked' : ''}> 点線で描く（既設・移設など）</label>
    <label class="ck"><input type="checkbox" name="leg"${e.nl ? '' : ' checked'}> 凡例に出す</label>
    ${same.length ? `<label class="ck"><input type="checkbox" name="all" checked> 同じ記号のほかの ${same.length} 個も直す（「図に出す文字」と位置は、この記号だけ）</label>` : ''}`, (f) => {
    const v = { k: f.k.value, t: f.t.value.trim(), n: f.n.value.trim(), m: f.m.value.trim() }, old = f.old.checked;
    return commit(() => {
      for (const x of [e, ...(f.all?.checked ? same : [])]) { Object.assign(ENT(x.id), v); if (old) ENT(x.id).old = true; else delete ENT(x.id).old; if (f.leg.checked) delete ENT(x.id).nl; else ENT(x.id).nl = true; }
      const x = ENT(id); x.lb = f.lb.value.trim(); x.at = f.at.value; if (!x.lb) { delete x.lb; delete x.at; }
    });
  });
}

// ---------- 配線 ----------
TOOLS.ktwire = () => {
  let a = null, cur = null, over = null, press = null, sa = null, to = {};   // sa = 元の記号から出る辺、to = { over, side, out } つなぐ先と、つく辺
  const bar = () => {
    if (ktCab && !ktCable(ktCab)) ktCab = ktCables()[0]?.id || '';
    const d = ktBar(`<h4>配線種を選ぶ</h4><div class="kt-l kt-w">${[...ktCables(), { id: '', n: '印を付けない' }].map((c) => `<button type="button" data-c="${c.id}" aria-pressed="${c.id === ktCab}">${ktCabSvg(c.id ? c : null)}<span>${escHtml(c.n)}</span></button>`).join('')}</div><button type="button" class="kt-ed">配線種を足す・直す…</button>`);
    d.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; if (b.className === 'kt-ed') { ktCableDialog(); return; } ktCab = b.dataset.c; bar(); cv.focus(); });
  };
  const T = {
    get hint() { return a ? 'つなぐ先の記号をクリック（● の所につきます。近づけた側に変わります）／何もない所をクリックすると、行き先（「XA-02へ」など）を書けます／Esc でやめる' : 'つなぐ元の記号をクリック（ふちを押すと、その ● から出ます。まん中なら自動）／そのまま先の記号までドラッグしてもつながります／Esc で終わり'; },
    start: bar, stop: ktBarOff, reset() { if (a && !ENT(a)) a = null; bar(); setHint(T.hint); },
    move(sx, sy) { over = ktSymHit(sx, sy); hoverKey = over ? 'e:' + over : null; const w = toW(sx, sy), t = over && over !== a ? over : null; if (a && (press || lastPointerType !== 'touch')) { ktEndSide(to, t, w); to.over = t; } else { to = { over, side: over && ktSideAt(over, w) }; } cur = ktAlign(toW(sx, sy)); snapNow = a && !over ? cur : null; redraw(); },
    down(ev, sx, sy) {
      if (ev.button !== 0) return; const s = ktSymHit(sx, sy);
      if (!a) { if (!s) { toast(Object.values(doc.ents).some((e) => e.type === 'sym') ? 'まず、つなぐ元の記号を押してください' : '先に「記号」で記号を置いてください'); return; } sa = ktSideAt(s, toW(sx, sy)); a = s; to = {}; press = { sx, sy }; setHint(T.hint); T.move(sx, sy); return; }
      if (s === a) return; if (s && lastPointerType === 'touch' && !press) to = { over: s, side: ktSideAt(s, toW(sx, sy)) };   // 指で軽く押したとき
      const db = s && to.over === s ? to.side : null;
      const from = ENT(a).p, w = ktCab, add = (b, o) => { const id = nid('e'); doc.ents[id] = { id, type: 'wire', a: from, b, sa: true, ...(w ? { w } : {}), ...(sa ? { da: sa } : {}), ...o, layer: doc.curLayer }; return id; };
      const done = () => { a = null; to = {}; snapNow = null; setHint(T.hint); redraw(); return true; };
      if (s) { if (commit(() => { add(ENT(s).p, { sb: true, ...(db ? { db } : {}) }); })) done(); return; }
      const q = ktAlign(toW(sx, sy));
      ktToDialog({ to: ktLastTo, arw: !/^AC/i.test(ktLastTo) }, (to, arw) => { ktLastTo = to; return commit(() => { const b = addPt(q.x, q.y, { anno: true }); const wid = add(b, { ...(to ? { to } : {}), ...(arw ? { arw: true } : {}) }); if (/^AC/i.test(to)) delete ENT(wid).w; ktFollow(b, from); }) && done(); });
    },
    // 記号を押したまま、つなぐ先まで動かして放してもよい
    up(ev, sx, sy) { const p = press; if (p && a && Math.hypot(sx - p.sx, sy - p.sy) > 10 && ktSymHit(sx, sy) !== a) T.down({ button: 0 }, sx, sy); press = null; },
    abort() { press = null; },
    esc() { press = null; if (!a) return false; a = null; snapNow = null; setHint(T.hint); redraw(); return true; },
    draw() {
      if (!a && over && ENT(over)) ktDots(over, to.side);
      if (!a || !ENT(a) || !cur) return; const z = ktZ(), R = (id) => { const e = ENT(id), S = ktShape(e), p = PT(e.p); return { x: p.x, y: p.y, w: S.w / 2 * z, h: S.h / 2 * z }; };
      const A = R(a), B = over && over !== a ? R(over) : { x: cur.x, y: cur.y, w: 0, h: 0 }, t = to.over && ENT(to.over) ? to.over : null, r = ktPath(A, B, ktAuto(A, B, !B.w), undefined, 0, 0, [0, 0], sa, t ? to.side : null);
      ktDraw(ENT(a), COL.sel, true); if (over === a) { ktDots(a, sa); return; } ktDraw({ type: 'wire' }, COL.preview, false, null, ktWireParts({ w: ktCab, sb: !!B.w, arw: !B.w }, r, z));
      ktDots(a, r.sa); if (t) ktDots(t, r.sb);
    },
  };
  return T;
};
// 行き先の候補: 図にある盤・装置の「品番など」か名前 + 「へ」
function ktToList() {
  const s = new Set(); for (const e of ktUsed().syms) if (e.k !== 'box') { const m = ktLines(e.m)[0] || e.n; if (m) s.add(m + 'へ'); }
  for (const id in doc.ents) if (doc.ents[id].to) s.add(doc.ents[id].to); s.add('AC100V'); s.add('火報連動'); return [...s];
}
const ktToFields = (v) => `<label>行き先の文字</label><input name="to" value="${escHtml(v.to || '')}" list="kt-to" placeholder="例: XA-02へ、AC100V" autocomplete="off"><datalist id="kt-to">${ktToList().map((x) => `<option value="${escHtml(x)}">`).join('')}</datalist>`;
function ktToDialog(v, done) {
  ktForm(`<h3>配線の行き先</h3><div class="grid">${ktToFields(v)}</div><label class="ck"><input type="checkbox" name="arw"${v.arw ? ' checked' : ''}> 先に矢印を付ける</label>`, (f) => done(f.to.value.trim(), f.arw.checked), (f) => {
    let hand = false; f.arw.addEventListener('change', () => { hand = true; }); f.to.addEventListener('input', () => { if (!hand) f.arw.checked = !/^AC/i.test(f.to.value); });   // 電源は矢印なし
  });
}
const KT_ROUTES = [['', '自動'], ['hh', '横から出て横へ'], ['vv', '縦から出て縦へ'], ['hv', '横から出て縦へ'], ['vh', '縦から出て横へ']];
function ktSetRoute(ids, v) { return commit(() => { for (const id of ids) { const e = ENT(id); if (v) e.rt = v; else delete e.rt; delete e.m; delete e.da; delete e.db; } }); }
function ktWireDialog(id) {
  const e = ENT(id);
  ktForm(`<h3>配線</h3><div class="grid"><label>配線種</label><select name="w">${[...ktCables(), { id: '', n: '印を付けない' }].map((c) => `<option value="${c.id}"${(e.w || '') === c.id ? ' selected' : ''}>${escHtml(c.n)}</option>`).join('')}</select>
    <label>通り方</label><select name="rt">${e.da || e.db ? '<option value="side" selected>つないだ辺のまま</option>' : ''}${KT_ROUTES.map(([v, l]) => `<option value="${v}"${!e.da && !e.db && (e.rt || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select>${e.sb ? '' : ktToFields(e)}</div>
    ${e.sb ? '' : `<label class="ck"><input type="checkbox" name="arw"${e.arw ? ' checked' : ''}> 先に矢印を付ける</label>`}`, (f) => commit(() => {
    const x = ENT(id); if (f.w.value) x.w = f.w.value; else delete x.w;
    if (f.rt.value !== 'side' && (x.da || x.db || (x.rt || '') !== f.rt.value)) { delete x.da; delete x.db; if (f.rt.value) x.rt = f.rt.value; else delete x.rt; delete x.m; }
    if (!x.sb) { const to = f.to.value.trim(); if (to) x.to = to; else delete x.to; if (f.arw.checked) x.arw = true; else delete x.arw; }
  }));
}

// ---------- 配線種 ----------
function ktCableDialog() {
  const used = new Set(Object.values(doc.ents).filter((e) => e.type === 'wire' && e.w).map((e) => e.w));
  const row = (c) => `<div class="kt-c" data-id="${escHtml(c.id)}"><span class="kpv"></span><input data-f="n" value="${escHtml(c.n)}" placeholder="例: CPEVS1.2-2P" aria-label="名前"><select data-f="sl" aria-label="斜線の数">${[0, 1, 2, 3, 4, 5].map((n) => `<option${(c.sl | 0) === n ? ' selected' : ''}>${n}</option>`).join('')}</select><input data-f="tx" value="${escHtml(c.tx || '')}" maxlength="8" aria-label="線に付ける文字"><input data-f="note" value="${escHtml(c.note || '')}" placeholder="例: MAX100m" aria-label="注記"><button type="button" class="x" title="${used.has(c.id) ? '図で使っているので消せません' : 'この配線種を消す'}"${used.has(c.id) ? ' disabled' : ''}>×</button></div>`;
  ktForm(`<h3>配線種</h3><div class="kt-c hd"><span></span><b>名前</b><b>斜線</b><b>文字</b><b>注記</b><i></i></div><div class="kt-cl">${ktCables().map(row).join('')}</div><button type="button" class="kt-add">＋ 配線種を足す</button><p class="note">名前と注記は凡例に、斜線と文字は線の上に出ます。この図面に保存されます。</p>`, (f) => {
    const l = [...f.querySelectorAll('.kt-cl .kt-c')].map((d) => ({ d, v: read(d) }));
    const bad = l.find((x) => !x.v.n && (used.has(x.v.id) || x.v.tx || x.v.sl || x.v.note)); if (bad) { toast('配線種の名前を入れてください'); bad.d.querySelector('[data-f="n"]').focus(); return false; }
    const ok = commit(() => { doc.ktc = l.filter((x) => x.v.n).map((x) => ({ ...x.v, id: x.v.id || nid('c') })); }); if (ok && tool?.name === 'ktwire') tool.reset(); return ok;
  }, (f) => {
    const show = (d) => { d.querySelector('.kpv').innerHTML = ktCabSvg(read(d)); }; f.querySelectorAll('.kt-cl .kt-c').forEach(show);
    f.addEventListener('input', (ev) => { const d = ev.target.closest('.kt-cl .kt-c'); if (d) show(d); });
    f.addEventListener('click', (ev) => {
      if (ev.target.closest('.x')) ev.target.closest('.kt-c').remove();
      else if (ev.target.closest('.kt-add')) { const l = f.querySelector('.kt-cl'); l.insertAdjacentHTML('beforeend', row({ id: '', n: '', sl: 1, tx: '' })); show(l.lastElementChild); l.lastElementChild.querySelector('[data-f="n"]').focus(); }
    });
  }, 'ktc');
  function read(d) { const v = (k) => d.querySelector(`[data-f="${k}"]`).value.trim(), note = v('note'); return { id: d.dataset.id, n: v('n'), sl: +v('sl'), tx: v('tx'), ...(note ? { note } : {}) }; }
}

// ---------- 凡例 ----------
// type = legend（凡例）/ work（施工区分の表）。図に 1 つずつ
const KT_TBL = { legend: ['凡例', '置いた記号と配線から自動で変わります'], work: ['施工区分の表', '図の色分けから自動で変わります。ダブルクリックで行を足したり直したりできます'] };
function ktTableAct(type) {
  const old = Object.values(doc.ents).find((e) => e.type === type && entEditable(e));
  if (old) { setTool('select'); sel = new Set(['e:' + old.id]); redraw(); toast(`${KT_TBL[type][0]}はもうあります。ドラッグで動かせます。中身は、${KT_TBL[type][1]}`); return; }
  setTool(type === 'work' ? 'ktwork' : 'ktleg');
}
const ktTableTool = (type) => () => {
  let cur = null; const S = doc.sheet?.size && SHEET_SIZES[doc.sheet.size], w = S ? S.w - SHEET_MARGIN * 2 - 10 : 0, wd = type === 'work' ? Math.min(KT_WORK_W, w || KT_WORK_W) : w ? Math.min(400, w) : KT_LEG_W;
  return {
    hint: `${KT_TBL[type][0]}の左上の位置をクリック／中身は、${KT_TBL[type][1]}／Esc でやめる`,
    move(sx, sy) { cur = ktAlign(toW(sx, sy)); redraw(); },
    down(ev, sx, sy) { if (ev.button !== 0) return; const q = ktAlign(toW(sx, sy)); let id; if (commit(() => { id = nid('e'); doc.ents[id] = { id, type, p: addPt(q.x, q.y, { anno: true }), wd, layer: doc.curLayer }; })) { setTool('select'); sel = new Set(['e:' + id]); redraw(); } },
    draw() { if (cur && mouse.inside) ktDraw({ type, wd }, COL.preview, false, cur); },
  };
};
TOOLS.ktleg = ktTableTool('legend'); TOOLS.ktwork = ktTableTool('work');
function ktLegendDialog(id) {
  const e = ENT(id);
  ktForm(`<h3>凡例</h3><div class="grid"><label>幅（紙の mm）</label><input name="wd" inputmode="decimal" value="${fmtNum(e.wd || KT_LEG_W, 1)}"></div><p class="note">幅に入りきらない分は、次の段に送ります。中身は、置いた記号と配線から自動で変わります。名前を直すときは、図の記号をダブルクリックしてください。</p>`, (f) => {
    const v = evalExpr(f.wd.value); if (!(v >= 40)) { toast('幅は 40 以上の数字を入れてください'); return false; } return commit(() => { ENT(id).wd = v; });
  });
}

// ---------- 共通 ----------
const ktEdit = (id) => ({ sym: ktSymDialog, wire: ktWireDialog, legend: ktLegendDialog, room: ktRoomDialog, work: ktWorkDialog })[ENT(id).type](id);
function ktForm(html, done, init, cls = '') {
  closeNewDialog(); const dlg = document.createElement('div'); dlg.id = 'new-dlg';
  dlg.innerHTML = `<form class="kt ${cls}" autocomplete="off">${html}<div class="btns"><button type="button" class="no">やめる</button><button type="submit" class="ok">決定</button></div></form>`;
  document.body.appendChild(dlg); const f = dlg.querySelector('form'); init?.(f);
  dlg.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') closeNewDialog(); else if (ev.key === 'Enter' && ev.target.tagName === 'INPUT' && ev.isComposing) ev.preventDefault(); });
  dlg.querySelector('.no').addEventListener('click', closeNewDialog); dlg.addEventListener('pointerdown', (ev) => { if (ev.target === dlg) closeNewDialog(); });
  f.addEventListener('submit', (ev) => { ev.preventDefault(); if (done(f) !== false) closeNewDialog(); });
  const i = f.querySelector('input:not([type=checkbox]), select'); if (i && lastPointerType !== 'touch') { i.focus(); i.select?.(); }
}
function ktMenu(id, x, y) {
  const k = 'e:' + id, e = ENT(id); if (!sel.has(k)) { sel.clear(); sel.add(k); growSel(); redraw(); }
  const pickd = [...sel].filter((s) => s[0] === 'e' && ENT(s.slice(2))?.type === e.type).map((s) => s.slice(2)), wires = () => pickd, rows = [];
  if (e.type === 'wire') {
    rows.push({ row: '配線種', opts: [...ktCables(), { id: '', n: '印なし' }].map((c) => ({ label: c.n, on: (e.w || '') === c.id, act: () => commit(() => { for (const i of wires()) if (c.id) ENT(i).w = c.id; else delete ENT(i).w; }) })) });
    rows.push({ row: '通り方', opts: KT_ROUTES.map(([v, l]) => ({ label: l, on: !e.da && !e.db && (e.rt || '') === v, act: () => ktSetRoute(wires(), v) })) });
  }
  if (e.type === 'sym') rows.push({ row: '線', opts: [[false, '― 実線'], [true, '- - 点線']].map(([v, l]) => ({ label: l, title: '点線は、既設・移設の機器などに', on: !!e.old === v, act: () => commit(() => { for (const i of pickd) if (v) ENT(i).old = true; else delete ENT(i).old; }) })) });
  if (e.type === 'sym' || e.type === 'wire') rows.push({ row: '施工区分', opts: [...ktKinds(), { id: '', n: 'なし' }].map((c) => ({ label: c.n, on: (ktKind(e.kb)?.id || '') === c.id, act: () => commit(() => ktSetKb([...sel].filter((s) => s[0] === 'e').map((s) => s.slice(2)), c.id)) })) });
  popMenu({ getBoundingClientRect: () => ({ left: x, bottom: y }) }, [...rows, { label: { sym: '文字・名前を変える…', wire: '配線を直す…', legend: '凡例の幅を変える…', room: '名前・形を変える…', work: '表の行を足す・直す…' }[e.type], act: () => ktEdit(id) },
    ...(e.type === 'sym' ? [{ label: 'この記号を続けて置く', act: () => { const { k: kk, t, n, m, old, nl, kb } = e; ktPick = { k: kk, t, n, m, ...(old ? { old } : {}), ...(nl ? { nl } : {}), ...(kb ? { kb } : {}) }; setTool('ktsym'); } }] : []),
    ...(e.type === 'sym' ? [{ label: '部屋・階で囲む…', act: ktRoomAct }] : []), ...(e.type === 'sym' || e.type === 'room' ? [{ label: '組で増やす…', act: ktDupAct }] : []),
    ...(e.type === 'legend' ? [{ label: '配線種を足す・直す…', act: ktCableDialog }] : []), ...(e.type === 'work' ? [{ label: '施工区分を足す・直す…', act: ktKindDialog }] : []), ...blockRow(e), { sep: true }, { label: '削除', danger: true, act: deleteSelection }]);
}
