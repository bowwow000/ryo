// ============================================================
// 履歴（スケッチ・押し出し…）から立体を作る。形の計算は OpenCascade（replicad 経由）
//   design.feats を順に実行。状態 state = { bodies: Map(id → shape), frames: Map(スケッチ・平面の id → frame) }
//   frame = { o, x, y, z }（世界座標、mm。z が上）
//   面・角の参照は「どこにある・どんな形か」で覚えておき、作り直したあとは一番近いものを探す
// ============================================================
import * as R from '#replicad';
import init from '#oc';
import { findRegion } from '#regions';
import { caseBoxes } from '#cases';

export async function initKernel(wasmUrl) { R.setOC(await init({ locateFile: () => wasmUrl })); }

// ---------- ベクトル ----------
export const V = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul: (a, k) => [a[0] * k, a[1] * k, a[2] * k],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(...a), norm: (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
};
export const toWorld = (f, x, y, z = 0) => [0, 1, 2].map((i) => f.o[i] + f.x[i] * x + f.y[i] * y + f.z[i] * z);
export const toLocal = (f, p) => { const d = V.sub(p, f.o); return [V.dot(d, f.x), V.dot(d, f.y), V.dot(d, f.z)]; };
const clean = (v) => v.map((x) => (Math.abs(x) < 1e-12 ? 0 : x));
// 法線と通る点 → 座標系。原点は世界の原点を面に下ろした点、y はできるだけ上向き
export function frameFrom(n, p) {
  const z = clean(V.norm(n)), x = Math.abs(z[2]) > 0.9999 ? [1, 0, 0] : V.norm(V.cross([0, 0, 1], z));
  return { o: clean(V.mul(z, V.dot(z, p))), x: clean(x), y: clean(V.cross(z, x)), z };
}
export const ORIGIN = { XY: frameFrom([0, 0, 1], [0, 0, 0]), XZ: frameFrom([0, -1, 0], [0, 0, 0]), YZ: frameFrom([1, 0, 0], [0, 0, 0]) };
const INSIDE = frameFrom([0, 1, 0], [0, 0, 0]);   // 扉の内側（+Y）から見た面
export const AXES = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1] };

// ---------- 面・角の情報と参照 ----------
const tup = (v) => v.toTuple();
const infoC = new WeakMap();
export function shapeInfo(s) {
  let r = infoC.get(s); if (r) return r;
  const bb = s.boundingBox.bounds, size = V.sub(bb[1], bb[0]);
  r = { bb, size, faces: s.faces, edges: s.edges, fi: [], ei: [] }; infoC.set(s, r); return r;
}
export function faceInfo(s, i) {
  const q = shapeInfo(s); if (q.fi[i]) return q.fi[i];
  const f = q.faces[i], t = f.geomType, c = tup(f.center); let n = null;
  if (t === 'PLANE') n = clean(tup(f.normalAt()));
  return (q.fi[i] = { t, c, n, area: R.measureArea(f) });
}
export function edgeInfo(s, i) {
  const q = shapeInfo(s); if (q.ei[i]) return q.ei[i];
  const e = q.edges[i], t = e.geomType, a = tup(e.pointAt(0)), h = tup(e.pointAt(0.5)), b = tup(e.pointAt(1)), len = e.length, closed = V.dist(a, b) < 1e-7 && len > 1e-6;
  const o = { t, a, b, len, closed, m: closed ? V.mul(V.add(a, h), 0.5) : h };
  if (t === 'LINE') o.d = V.norm(V.sub(b, a));
  if (t === 'CIRCLE') {   // 3 点から中心と半径
    const p = closed ? tup(e.pointAt(0.25)) : h, q1 = closed ? h : b, u = V.sub(p, a), v = V.sub(q1, a), w = V.cross(u, v), l = V.dot(w, w);
    o.c = V.add(a, V.mul(V.add(V.mul(V.cross(w, u), V.dot(v, v)), V.mul(V.cross(v, w), V.dot(u, u))), 1 / (2 * l))); o.r = V.dist(o.c, a); o.d = V.norm(w);
  }
  return (q.ei[i] = o);
}
const relOf = (s, p) => { const { bb, size } = shapeInfo(s); return p.map((x, i) => (size[i] > 1e-9 ? (x - bb[0][i]) / size[i] : 0.5)); };
export function makeRef(state, b, k, i) {
  const s = state.bodies.get(b);
  if (k === 'face') { const f = faceInfo(s, i); return { b, k, t: f.t, p: f.c, n: f.n, q: f.area, rel: relOf(s, f.c) }; }
  const e = edgeInfo(s, i); return { b, k, t: e.t, p: e.m, n: e.d || null, q: e.len, rel: relOf(s, e.m) };
}
export function resolveRef(state, ref) {
  const ids = state.bodies.has(ref.b) ? [ref.b] : [...state.bodies.keys()]; let best = null;
  for (const b of ids) {
    const s = state.bodies.get(b), q = shapeInfo(s), diag = V.len(q.size) || 1, n = ref.k === 'face' ? q.faces.length : q.edges.length;
    for (let i = 0; i < n; i++) {
      const o = ref.k === 'face' ? faceInfo(s, i) : edgeInfo(s, i); if (o.t !== ref.t) continue;
      const p = ref.k === 'face' ? o.c : o.m, d = ref.k === 'face' ? o.n : o.d, rel = relOf(s, p);
      let sc = Math.min(V.dist(p, ref.p), V.len(rel.map((x, j) => (x - ref.rel[j]) * q.size[j])));
      if (ref.n && d) { const c = V.dot(ref.n, d); sc += (1 - (ref.k === 'face' ? c : Math.abs(c))) * diag; }
      sc += Math.min(1, Math.abs((ref.k === 'face' ? o.area : o.len) - ref.q) / Math.max(ref.q, 1e-6)) * diag * 0.02;
      if (sc < diag * 0.3 && (!best || sc < best.sc)) best = { sc, b, i };
    }
  }
  return best;
}
// 面に開けた穴・面に描いたスケッチは、あとで板が動いたら（バックセットを変えた、移動を直したなど）板と一緒に動く。
//   poses = ボディの置き場所（もとのスケッチの座標系。動かしたら一緒に動く）、by = 選んだときの置き場所。今との差だけ、面の座標系を動かす
//   by のない前のデザインは世界の位置のままで、開いたときに今の置き場所を by に入れる（anchorFeats）。開いただけでは形は変わらない
const WORLD = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, FK = ['o', 'x', 'y', 'z'];
export const poseOf = (state, b) => { const f = state.poses.get(b) || WORLD; return { o: f.o, x: f.x, y: f.y, z: f.z }; };
const mapPose = (f, pt, dir) => ({ o: clean(pt(f.o)), x: clean(dir(f.x)), y: clean(dir(f.y)), z: clean(dir(f.z)) });
const samePose = (a, b) => FK.every((k) => V.dist(a[k], b[k]) < 1e-7), hand = (f) => Math.sign(V.dot(V.cross(f.x, f.y), f.z));
const shift = (a, b) => { const dir = (v) => [0, 1, 2].map((i) => V.dot(v, a.x) * b.x[i] + V.dot(v, a.y) * b.y[i] + V.dot(v, a.z) * b.z[i]); return { dir, pt: (p) => toWorld(b, ...toLocal(a, p)) }; };   // 置き場所 a → b の動き
function moved(state, h, b) { const by = h.by; if (!by || b !== h.ref.b) return null; const now = poseOf(state, b); return samePose(by, now) || hand(by) !== hand(now) ? null : [by, now]; }
function faceAt(state, h) {   // h = { ref, by } → { r, q 面, f 座標系 }
  const m = state.bodies.has(h.ref.b) && moved(state, h, h.ref.b), go = m && shift(m[0], m[1]), r = need(state, go ? { ...h.ref, p: go.pt(h.ref.p), n: h.ref.n && go.dir(h.ref.n) } : h.ref), q = faceInfo(state.bodies.get(r.b), r.i);
  if (!q.n) throw new Error('平らな面を選んでください'); if (!go || r.b !== h.ref.b) return { r, q, f: frameFrom(q.n, q.c) };
  const back = shift(m[1], m[0]); return { r, q, f: mapPose(frameFrom(back.dir(q.n), back.pt(q.c)), go.pt, go.dir) };
}
// by のない穴・スケッチに、今の置き場所を入れる。入れたら true
export function anchorFeats(feats, hist) {
  let n = 0; feats.forEach((f, i) => {
    if (hist[i]?.error) return; const st = i ? hist[i - 1].state : emptyState();
    for (const h of [...(f.type === 'hole' ? f.pos : []), ...(f.plane?.kind === 'face' ? [f.plane] : [])]) if (h.ref && !h.by && st.bodies.has(h.ref.b)) { h.by = poseOf(st, h.ref.b); n++; }
  });
  if (n) memo.forEach((m, i) => { if (feats[i]) m.key = JSON.stringify(feats[i]); }); return n > 0;   // 形は変わらないので、計算し直さない
}
const need = (state, ref) => { const r = resolveRef(state, ref); if (!r) throw new Error(ref.k === 'face' ? '選んだ面が見つかりません。選び直してください' : '選んだ角が見つかりません。選び直してください'); return r; };

// ---------- 平面の参照 → frame ----------
export function planeFrame(state, p) {
  if (!p) throw new Error('平面を選んでください');
  let f;
  if (p.kind === 'origin') f = ORIGIN[p.p];
  else if (p.kind === 'plane') { f = state.frames.get(p.id); if (!f) throw new Error('元の平面が見つかりません'); }
  else f = faceAt(state, p).f;
  if (p.at || p.off) f = { ...f, o: toWorld(f, p.at?.[0] || 0, p.at?.[1] || 0, p.off || 0) };   // テンプレートを置くときのずらし
  if (p.turn) f = p.turn === 'y' ? { o: f.o, x: f.y, y: f.z, z: f.x } : { o: f.o, x: f.x, y: f.z, z: V.mul(f.y, -1) };   // 横から見る面（シリンダーの側面）
  return f;
}

// ---------- 輪郭 → 面 ----------
function wireOf(pieces, W) {
  const E = [], onArc = (g, t) => { const a = Math.atan2(g.a.y - g.c.y, g.a.x - g.c.x) + g.s * t; return W(g.c.x + g.r * Math.cos(a), g.c.y + g.r * Math.sin(a)); };
  for (const g of pieces) {
    if (g.q) E.push(R.makeBezierCurve([W(g.a.x, g.a.y), ...g.q.map((p) => W(p.x, p.y)), W(g.b.x, g.b.y)]));
    else if (!g.c) E.push(R.makeLine(W(g.a.x, g.a.y), W(g.b.x, g.b.y)));
    else if (Math.abs(g.s) > Math.PI * 2 - 1e-9) E.push(R.makeCircle(g.r, W(g.c.x, g.c.y), V.mul(W.z, Math.sign(g.s))));
    else E.push(R.makeThreePointArc(W(g.a.x, g.a.y), onArc(g, 0.5), W(g.b.x, g.b.y)));
  }
  return R.assembleWire(E);
}
export function regionFace(r, f, lift = 0) {
  const W = (x, y) => toWorld(f, x, y, lift); W.z = f.z;
  return R.makeFace(wireOf(r.outer, W), r.holes.map((h) => wireOf(h, W)));
}
// 選んだプロファイル → [{ face(lift) → Face, z }]
function profileFaces(state, ctx, list) {
  if (!list?.length) throw new Error('プロファイル（囲まれた所か平らな面）を選んでください');
  return list.flatMap((p) => {
    if (p.ref) {
      const r = need(state, p.ref), s = state.bodies.get(r.b), q = faceInfo(s, r.i); if (!q.n) throw new Error('平らな面を選んでください');
      return { z: q.n, c: q.c, pose: poseOf(state, r.b), face: (l) => (l ? shapeInfo(s).faces[r.i].clone().translate(V.mul(q.n, l)) : shapeInfo(s).faces[r.i]) };
    }
    const sk = ctx.feat(p.sk), f = state.frames.get(p.sk); if (!sk || !f) throw new Error('元のスケッチが見つかりません');
    const g = findRegion(sk.doc, p); if (!g) throw new Error(`「${sk.name}」の選んだ領域が見つかりません。選び直してください`);
    const c = toWorld(f, g.pt.x, g.pt.y); return g.shapes ? g.shapes.map((s) => ({ z: f.z, c, pose: f, text: true, face: (l) => regionFace(s, f, l) })) : { z: f.z, c, pose: f, face: (l) => regionFace(g, f, l) };
  });
}
export const profileAnchor = (state, ctx, list) => { const q = profileFaces(state, ctx, list); return { p: q[0].c, z: q[0].z }; };
function fuseAll(a) {   // 触れているものだけ結合し、離れているもの（文字の 1 画ずつなど）はまとめるだけ
  const out = []; for (let s of a) { for (let i = out.length - 1; i >= 0; i--) if (bbHit(out[i], s)) s = out.splice(i, 1)[0].fuse(s); out.push(s); }
  return out.length > 1 ? R.makeCompound(out.map((s) => s.clone())) : out[0];
}

// ---------- ボディの出し入れ ----------
const vol = (s) => R.measureVolume(s);
const bbHit = (a, b, e = 1e-4) => { const p = shapeInfo(a).bb, q = shapeInfo(b).bb; return [0, 1, 2].every((i) => p[0][i] <= q[1][i] + e && q[0][i] <= p[1][i] + e); };
function put(state, id, shape, whole) {   // 分かれたら大きい順に別のボディへ（文字のように、はじめから離れているボディは 1 つのまま）
  const so = shape.solids; if (!so.length) { state.bodies.delete(id); return; }
  if (so.length === 1) { state.bodies.set(id, so[0]); return; }
  if (whole || state.bodies.get(id)?.solids.length > 1) { state.bodies.set(id, shape); return; }
  so.sort((a, b) => vol(b) - vol(a)); state.bodies.set(id, so[0]);
  for (let i = 1, k = 2; i < so.length; i++) { while (state.bodies.has(`${id}_${k}`)) k++; state.bodies.set(`${id}_${k}`, so[i]); state.poses.set(`${id}_${k}`, poseOf(state, id)); }
}
function operate(state, tool, op, feat, whole, only) {   // only = 相手にするボディ（穴の「そのボディだけ」）
  const skip = new Set(feat.skip || []), id = 'b' + feat.id, live = [...state.bodies].filter(([k]) => !skip.has(k) && (!only || only.has(k)));
  if (op === 'new') { put(state, id, tool, whole); return; }
  if (op === 'join') {
    let cur = tool, first = null;
    for (const [k, s] of live) {
      if (!bbHit(s, cur)) continue;
      const n = cur.solids.length, f = s.fuse(cur); if (f.solids.length >= n + s.solids.length) continue;
      cur = f; if (first === null) first = k; else state.bodies.delete(k);
    }
    put(state, first ?? id, cur, whole && first === null); return;
  }
  let hit = false;
  for (const [k, s] of live) {
    if (!bbHit(s, tool)) continue;
    const v0 = vol(s), r = op === 'cut' ? s.cut(tool) : s.intersect(tool), v1 = r.solids.length ? vol(r) : 0;
    if (op === 'cut' && Math.abs(v1 - v0) < 1e-6 * Math.max(1, v0)) continue;   // 当たっていない
    if (op === 'int' && v1 < 1e-9) continue;
    hit = true; put(state, k, r);
  }
  if (!hit) throw new Error(op === 'cut' ? '切り取る所にボディがありません（向きか距離を確かめてください）' : '重なっているボディがありません');
}
const sizeAll = (state, tool) => { let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (const s of [...state.bodies.values(), ...(tool ? [tool] : [])]) { const q = shapeInfo(s).bb; a = a.map((x, i) => Math.min(x, q[0][i])); b = b.map((x, i) => Math.max(x, q[1][i])); } return a[0] > b[0] ? 1000 : V.dist(a, b); };

// 軸まわりの形（r, 深さ）を回して工具にする
function lathe(pts, o, dir) {
  const x = V.norm(Math.abs(dir[2]) > 0.9 ? V.cross([0, 1, 0], dir) : V.cross([0, 0, 1], dir)), W = pts.map(([r, d]) => V.add(o, V.add(V.mul(x, r), V.mul(dir, d))));
  return R.revolution(R.makeFace(R.assembleWire(W.map((p, i) => R.makeLine(p, W[(i + 1) % W.length])))), o, dir, 360);
}
const num = (v, name, min = 1e-3) => { if (!(v >= min)) throw new Error(`${name}は ${min >= 0.01 ? min + ' 以上' : '0 より大きい値'}にしてください`); return v; };
const bodyOf = (state, id) => { const s = state.bodies.get(id); if (!s) throw new Error('選んだボディが見つかりません'); return s; };
function occ(fn, msg) { try { return fn(); } catch (e) { if (e instanceof Error && /[ぁ-ん]/.test(e.message)) throw e; console.warn(e); throw new Error(msg); } }

// ---------- 各機能 ----------
//   注意: replicad の translate・rotate・mirror・makeCompound は元の形を消すので、必ず clone してから使う
const DO = {
  sketch(st, f) { st.frames.set(f.id, planeFrame(st, f.plane)); },
  plane(st, f) { const b = planeFrame(st, f.plane); st.frames.set(f.id, { ...b, o: V.add(b.o, V.mul(b.z, f.d)) }); },
  extrude(st, f, ctx) {
    const pr = profileFaces(st, ctx, f.profiles); let a = 0, b = f.dist;
    if (f.all) { const L = sizeAll(st) * 2 + 10; if (f.mode === 'sym') { a = -L; b = L; } else b = f.dist < 0 ? -L : L; }
    else if (f.mode === 'sym') { a = -Math.abs(f.dist) / (f.half ? 1 : 2); b = -a; } else if (f.mode === 'two') a = -f.dist2;
    if (Math.abs(b - a) < 1e-4) throw new Error('距離を入れてください');
    const tool = occ(() => fuseAll(pr.map((p) => R.basicFaceExtrusion(p.face(a), new R.Vector(V.mul(p.z, b - a))))), '押し出しの計算に失敗しました');
    ctx.tool = tool; st.poses.set('b' + f.id, pr[0].pose); operate(st, tool, f.op, f, pr.every((p) => p.text));
  },
  revolve(st, f, ctx) {
    const pr = profileFaces(st, ctx, f.profiles); let o = [0, 0, 0], d;
    if (!f.axis) throw new Error('回転の軸（直線の角・スケッチの線・原点の軸）を選んでください');
    if (f.axis.o) d = AXES[f.axis.o];
    else if (f.axis.ref) { const r = need(st, f.axis.ref), e = edgeInfo(st.bodies.get(r.b), r.i); if (e.t !== 'LINE') throw new Error('軸には直線を選んでください'); o = e.a; d = e.d; }
    else { const sk = ctx.feat(f.axis.sk), e = sk?.doc.ents[f.axis.ent], fr = st.frames.get(f.axis.sk); if (!e || !fr) throw new Error('軸の線が見つかりません'); const A = sk.doc.pts[e.a], B = sk.doc.pts[e.b]; o = toWorld(fr, A.x, A.y); d = V.norm(V.sub(toWorld(fr, B.x, B.y), o)); }
    if (!(Math.abs(f.ang) > 0.01 && Math.abs(f.ang) <= 360)) throw new Error('角度は 360 度までにしてください');
    const tool = occ(() => fuseAll(pr.map((p) => R.revolution(p.face(0), o, d, f.ang))), '回転の計算に失敗しました（軸が輪郭を横切っていないか確かめてください）');
    ctx.tool = tool; st.poses.set('b' + f.id, pr[0].pose); operate(st, tool, f.op, f, pr.every((p) => p.text));
  },
  hole(st, f, ctx) {
    if (!f.pos?.length) throw new Error('穴の位置（点か角）をクリックしてください');
    const flat = !['csk', 'cbore'].includes(f.kind), r = num(f.d, '直径', 0.01) / 2, L = f.all ? sizeAll(st) * 2 + 10 : num(f.depth, '深さ', 0.01), R2 = flat ? r : f.d2 / 2, up = 1;
    if (!flat && R2 <= r) throw new Error(`${f.kind === 'csk' ? '皿' : 'ザグリ'}の直径は穴より大きくしてください`);
    const pts = flat ? [[0, -up], [r, -up], [r, L], [0, L]] : f.kind === 'csk' ? [[0, -up], [R2, -up], [R2, 0], [r, (R2 - r) / Math.tan((f.ang2 || 90) * Math.PI / 360)], [r, L], [0, L]] : [[0, -up], [R2, -up], [R2, num(f.h2, 'ザグリの深さ', 0.01)], [r, f.h2], [r, L], [0, L]];
    if (pts[pts.length - 3][1] >= L) throw new Error((f.kind === 'csk' ? '皿' : 'ザグリ') + 'より深い穴にしてください');
    const skip = new Set(f.skip || []), live = () => [...st.bodies].filter(([k]) => !skip.has(k));
    // 工具と重なる所（体積と、穴の入口から測った近さ）
    const meet = (s, t, h, dir) => { if (!bbHit(s, t)) return null; const x = s.intersect(t); if (!x.solids.length) return null; const v = vol(x), q = shapeInfo(x).bb; let near = Infinity; for (let i = 0; i < 8; i++) near = Math.min(near, V.dot(V.sub([q[i & 1][0], q[i >> 1 & 1][1], q[i >> 2][2]], h.p), dir)); return v > 1e-9 ? { v, near } : null; };
    const hp = holePoints(st, f, ctx).map((h) => {
      let dir = V.mul(h.z, -1);
      // スケッチの点の穴: 点のすぐ下に材料がなく、すぐ上にあるときは、材料のある側へ開ける（前は、ボディのない側へ開けて穴にならなかった）
      if (h.sk && f.flip === undefined) { const e = 0.05, has = (d) => { const t = lathe([[0, 0], [r, 0], [r, e], [0, e]], h.p, d); return live().some(([, s]) => (meet(s, t, h, d)?.v || 0) > 1e-3 * Math.PI * r * r * e); }; if (!has(dir) && has(h.z)) dir = h.z; }
      return { ...h, dir, tool: lathe(pts, h.p, dir) };
    });
    ctx.tool = R.makeCompound(hp.map((h) => h.tool.clone())); let hit = false;
    for (const h of hp) {
      let only = null;
      if (f.own === true) {   // そのボディだけ: 面をクリックした穴はその面のボディ、スケッチの点の穴は入口にいちばん近いボディ
        if (h.b) only = new Set([h.b]);
        else { const l = live().map(([k, s]) => [k, meet(s, h.tool, h, h.dir)]).filter((x) => x[1]), n = Math.min(...l.map((x) => x[1].near)); only = new Set(l.filter((x) => x[1].near <= n + 1e-4).map((x) => x[0])); }
      }
      try { operate(st, h.tool, 'cut', f, false, only); hit = true; } catch { /* 当たらない穴は数えない */ }
    }
    if (!hit) throw new Error('穴の位置にボディがありません');
  },
  fillet: (st, f) => edgeOp(st, f, 'fillet', num(f.r, '半径', 0.01), 'この半径では丸められません。小さくするか、角を選び直してください'),
  chamfer: (st, f) => edgeOp(st, f, 'chamfer', num(f.r, '距離', 0.01), 'この距離では面取りできません。小さくするか、角を選び直してください'),
  shell(st, f) {
    if (!f.faces?.length) throw new Error('開ける面を選んでください'); num(f.t, '厚み', 0.01);
    for (const [b, l] of group(st, f.faces)) { const s = st.bodies.get(b), F = l.map((i) => shapeInfo(s).faces[i]); const r = occ(() => s.shell({ filter: new R.FaceFinder().inList(F), thickness: f.t }), 'この厚みではシェルにできません'); if (!r.solids.length) throw new Error('この厚みではシェルにできません'); put(st, b, r); }
  },
  move(st, f) {
    if (!f.bodies?.length) throw new Error('ボディを選んでください');
    const c = moveCenter(st, f);
    f.bodies.forEach((b, i) => { let s = bodyOf(st, b).clone(); [[1, 0, 0], [0, 1, 0], [0, 0, 1]].forEach((ax, k) => { if (f.rot[k]) s = s.rotate(f.rot[k], c, ax); }); if (V.len(f.d) > 0) s = s.translate(f.d); const id = f.copy ? `b${f.id}${i ? '_' + (i + 1) : ''}` : b; st.poses.set(id, mapPose(poseOf(st, b), (p) => V.add(V.add(turn(V.sub(p, c), f.rot), c), f.d), (v) => turn(v, f.rot))); st.bodies.set(id, s); });
  },
  mirror(st, f) {
    if (!f.bodies?.length) throw new Error('ボディを選んでください'); if (!f.plane) throw new Error('対称面を選んでください');
    const p = planeFrame(st, f.plane), P = new R.Plane(p.o, p.x, p.z);
    f.bodies.forEach((b, i) => { const s = bodyOf(st, b), m = s.clone().mirror(P); if (f.op === 'join') { const u = s.fuse(m); if (u.solids.length === 1) { put(st, b, u); return; } } const id = `b${f.id}${i ? '_' + (i + 1) : ''}`, dir = (v) => V.sub(v, V.mul(p.z, 2 * V.dot(v, p.z))); st.poses.set(id, mapPose(poseOf(st, b), (q) => V.add(p.o, dir(V.sub(q, p.o))), dir)); st.bodies.set(id, m); });
  },
  pattern(st, f) {
    if (!f.bodies?.length) throw new Error('ボディを選んでください'); const n = Math.round(f.n), m = Math.round(f.n2 || 1); if (!(n >= 1 && m >= 1 && n * m <= 200)) throw new Error('個数は 1〜200 にしてください');
    let k = 1; for (const b of f.bodies) { const s = bodyOf(st, b); for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) if (i || j) { const id = `b${f.id}_${k++}`, d = V.add(V.mul(AXES[f.axis], i * f.step), V.mul(AXES[f.axis2], j * f.step2)), q = poseOf(st, b); st.poses.set(id, { ...q, o: V.add(q.o, d) }); st.bodies.set(id, s.clone().translate(d)); } }
  },
  combine(st, f) {
    if (!f.target?.length) throw new Error('ターゲットのボディを選んでください'); if (!f.tools?.length) throw new Error('ツールのボディを選んでください');
    const t = f.target[0]; let s = bodyOf(st, t); for (const k of f.tools) { if (k === t) throw new Error('ターゲットとツールには別のボディを選んでください'); const u = bodyOf(st, k); s = f.op === 'join' ? s.fuse(u) : f.op === 'cut' ? s.cut(u) : s.intersect(u); }
    if (!s.solids.length) throw new Error('結果が空になります'); if (!f.keep) for (const k of f.tools) st.bodies.delete(k); put(st, t, s);
  },
  remove(st, f) { for (const b of f.bodies) st.bodies.delete(b); },
  // ---- 鍵屋: 扉と錠前ケース（外側 = 手前、−Y の向き。ハンドルの中心が原点の高さ、先端が X = 0）----
  lockset(st, f) {
    const X = -f.bs * (f.side === 'L' ? -1 : 1);   // 板を合わせる基準: 外・内の面の、ハンドルとシリンダーの中心
    for (const [w, z] of [['lev', 0], ['cyl', f.dims.pitch]]) { st.frames.set(`${f.id}_out_${w}`, { ...ORIGIN.XZ, o: [X, -f.T / 2, z] }); st.frames.set(`${f.id}_in_${w}`, { ...INSIDE, o: [X, f.T / 2, z] }); }
    const q = caseBoxes(f), solid = (a) => { const b = R.makeBox(a[0], a[1]); return b; };
    const bore = (c) => (c.chain ? R.basicFaceExtrusion(regionFace({ outer: c.chain, holes: [] }, { ...ORIGIN.XZ, o: [0, c.y1, 0] }), new R.Vector([0, c.y0 - c.y1, 0])) : R.makeCylinder(c.d / 2, c.y1 - c.y0, [c.x, c.y0, c.z], [0, 1, 0]));
    const cut = (s, l) => l.reduce((x, y) => x.cut(y), s);
    if (f.door) st.bodies.set(`b${f.id}_door`, occ(() => cut(solid(q.door), [solid(q.pocket), solid(q.recess), ...q.doorBores.map(bore), ...q.doorBoxes.map(solid)]), '扉を作れません。寸法を確かめてください'));
    st.bodies.set(`b${f.id}_case`, occ(() => cut(solid(q.case), [...q.caseBores.map(bore), ...(q.spindle ? [solid(q.spindle)] : [])]), 'ケースを作れません。寸法を確かめてください'));
    st.bodies.set(`b${f.id}_front`, solid(q.front));
    if (q.upper) { st.bodies.set(`b${f.id}_upper`, solid(q.upper.case)); st.bodies.set(`b${f.id}_upfront`, solid(q.upper.front)); }   // 上に離れて付くケース
  },
};
const turn = (v, rot) => rot.reduce((p, a, k) => { if (!a) return p; const t = a * Math.PI / 180, i = (k + 1) % 3, j = (k + 2) % 3, q = [...p]; q[i] = p[i] * Math.cos(t) - p[j] * Math.sin(t); q[j] = p[i] * Math.sin(t) + p[j] * Math.cos(t); return q; }, v);   // X・Y・Z の順に回す
export function moveCenter(st, f) { const all = f.bodies.map((b) => shapeInfo(bodyOf(st, b)).bb); return [0, 1, 2].map((i) => (Math.min(...all.map((q) => q[0][i])) + Math.max(...all.map((q) => q[1][i]))) / 2); }
function group(st, refs) { const m = new Map(); for (const r of refs) { const q = need(st, r); if (!m.has(q.b)) m.set(q.b, []); if (!m.get(q.b).includes(q.i)) m.get(q.b).push(q.i); } return m; }
function edgeOp(st, f, op, r, msg) {
  if (!f.edges?.length) throw new Error('角（エッジ）か面を選んでください');
  const m = new Map(), add = (b, i) => { if (!m.has(b)) m.set(b, new Set()); m.get(b).add(i); };
  for (const x of f.edges) { const q = need(st, x); if (x.k === 'edge') { add(q.b, q.i); continue; } const s = shapeInfo(st.bodies.get(q.b)), hs = new Set(s.faces[q.i].edges.map((e) => e.hashCode)), nb = new Set(s.faces.filter((_, i) => i !== q.i).flatMap((g) => g.edges.map((e) => e.hashCode))); s.edges.forEach((e, i) => { if (hs.has(e.hashCode) && nb.has(e.hashCode)) add(q.b, i); }); }   // 面を選んだらまわりの角すべて（筒の継ぎ目は角ではないので除く）
  for (const [b, l] of m) {
    const s = st.bodies.get(b), E = [...l].map((i) => shapeInfo(s).edges[i]);
    const out = occ(() => s[op]({ filter: new R.EdgeFinder().inList(E), radius: r }), msg); if (!out.solids.length || !(vol(out) > 0)) throw new Error(msg); put(st, b, out);
  }
}
// フィレット・面取りの矢印: 角から、両側の面の真ん中（直角の角なら斜め 45°）へ向かう線。to = 見ている人への向き
// k = 半径 1 あたりの、角から丸めた面までの距離（矢印の根元は縁から始まり、丸めた面の上を動く）、g = 半径を 1 変えるのに引く長さ（直角なら 1。k で割ると少し引いただけで大きく変わりすぎる）
export function edgeAnchor(st, refs, to, op) {
  const x = refs[0], q = need(st, x), s = st.bodies.get(q.b), { edges, faces, size } = shapeInfo(s), F = faces.map((f) => new Set(f.edges.map((e) => e.hashCode)));
  const rim = x.k === 'face' && new Set((faceInfo(s, q.i).n ? faces[q.i].clone().outerWire() : faces[q.i]).edges.map((e) => e.hashCode));   // 平らな面なら外まわりの角だけ（中の穴の縁に出すと、面の途中に浮いて見える）
  const list = rim ? edges.filter((e) => rim.has(e.hashCode)).slice(0, 24) : [edges[q.i]], h = Math.min(0.05, V.len(size) / 1000), long = (d) => Math.sqrt(Math.max(0, 1 - V.dot(d, to) ** 2)); let best = null;
  for (const e of list) {
    const fs = faces.filter((_, i) => F[i].has(e.hashCode)); if (fs.length !== 2) continue;   // 筒の継ぎ目などは丸められない
    const at = (t) => { const p = tup(e.pointAt(t)), tan = V.norm(tup(e.tangentAt(t))), n = fs.map((f) => tup(f.normalAt(p))); return { p, n, d: n.map((m) => V.norm(V.cross(m, tan))) }; };
    const o = at(0.5), sg = fs.map((f, i) => { const off = (g) => R.measureDistanceBetween(R.makeVertex(V.add(o.p, V.mul(o.d[i], g * h))), f); return off(1) <= off(-1) ? 1 : -1; });   // 面の内側はどちらか（1 本の角の中では変わらない）
    for (const t of edgeInfo(s, edges.indexOf(e)).closed ? Array.from({ length: 16 }, (_, i) => i / 16) : [0.5]) {
      const { p, n, d } = at(t), a = V.mul(d[0], sg[0]), b = V.mul(d[1], sg[1]), m = V.add(a, b); if (V.len(m) < 1e-3) continue;
      const dir = V.norm(m), sc = long(dir) + 0.5 * n.filter((v) => V.dot(v, to) > 0.1).length;   // 両側の面が見えている所（手前の角）を優先
      if (!best || sc > best.sc + 1e-6) best = { sc, p, n, a, b, dir };
    }
  }
  if (!best) return null;
  const { p, n, a, b, dir } = best, half = Math.max(0.05, Math.acos(Math.max(-1, Math.min(1, V.dot(a, b)))) / 2), cham = op === 'chamfer', g = cham ? 1 : Math.max(0.1, Math.min(10, 1 / Math.tan(half)));
  if (long(dir) > 0.35) return { p, dir, g, k: Math.max(0.01, cham ? Math.cos(half) : 1 / Math.sin(half) - 1) };
  const w = (i, d) => long(d) + (V.dot(n[i], to) > 0.05 ? 1 : 0); return { p, dir: w(0, a) >= w(1, b) ? a : b, g, k: g };   // 真正面から見て矢印が点になってしまう時は、面に沿わせる
}
export function holePoints(st, f, ctx) {
  return f.pos.map((h) => {
    if (h.sk) { const sk = ctx.feat(h.sk), fr = st.frames.get(h.sk), p = sk?.doc.pts[h.pt]; if (!p || !fr) throw new Error('穴の位置の点が見つかりません'); return { p: toWorld(fr, p.x, p.y), z: V.mul(fr.z, f.flip ? -1 : 1), sk: true }; }
    const { r, q, f: fr } = faceAt(st, h); return { p: toWorld(fr, h.u, h.v), z: q.n, fr, b: r.b };
  });
}

// ---------- 履歴の実行（変わった所からだけ計算し直す）----------
export const emptyState = () => ({ bodies: new Map(), frames: new Map(), poses: new Map() });
export const copyState = (s) => ({ bodies: new Map(s.bodies), frames: new Map(s.frames), poses: new Map(s.poses) });
export function applyFeature(state, f, ctx) {   // 戻り値 { state, error, tool }
  const st = copyState(state); ctx.tool = null;
  try { DO[f.type](st, f, ctx); return { state: st, error: null, tool: ctx.tool }; } catch (e) { if (!/[ぁ-んァ-ン]/.test(e?.message || '')) console.warn(f.type, e); return { state, error: /[ぁ-んァ-ン]/.test(e?.message || '') ? e.message : '計算に失敗しました。寸法か選んだ物を変えてみてください', tool: ctx.tool }; }
}
let memo = [];
export const forget = () => { memo = []; };
export function runApart(feats) { const keep = memo; memo = []; try { return runHistory(feats); } finally { memo = keep; } }   // 今のデザインの途中の計算を残したまま、別のデザインを計算する
export const context = (feats) => ({ feat: (id) => feats.find((f) => f.id === id), tool: null });
export function runHistory(feats) {   // 戻り値 [{ state, error }]（feats と同じ並び）
  const ctx = context(feats); let same = true, st = emptyState(); const out = [];
  feats.forEach((f, i) => {
    const key = JSON.stringify(f); same = same && memo[i]?.key === key;
    if (!same) { const r = f.off ? { state: st, error: null } : applyFeature(st, f, ctx); memo[i] = { key, state: r.state, error: r.error }; }
    out.push(memo[i]); st = memo[i].state;
  });
  if (memo.length > feats.length && !same) memo.length = feats.length;
  return out;
}

// ---------- 表示・書き出し用 ----------
const meshC = new WeakMap();
export function meshOf(s) {
  let m = meshC.get(s); if (m) return m;
  const o = { tolerance: Math.min(0.1, Math.max(0.01, V.len(shapeInfo(s).size) / 4000)), angularTolerance: 0.2 }, a = s.mesh(o), e = s.meshEdges(o);
  m = { pos: new Float32Array(a.vertices), nor: new Float32Array(a.normals), tri: new Uint32Array(a.triangles), faces: a.faceGroups.map((g) => [g.start, g.count]), lines: new Float32Array(e.lines), edges: e.edgeGroups.map((g) => [g.start, g.count]) };
  meshC.set(s, m); return m;
}
// STL・3MF 用: 点を共有した閉じた網目（細かさは 0.01mm）
export function printMesh(s, opt = { tolerance: 0.01, angularTolerance: 0.1 }) {
  const a = s.clone().mesh(opt), map = new Map(), pos = [], idx = [];
  for (let i = 0; i < a.vertices.length; i += 3) { const p = a.vertices.slice(i, i + 3), k = p.map((x) => Math.round(x * 1e5)).join(); if (!map.has(k)) { map.set(k, pos.length / 3); pos.push(...p); } idx.push(map.get(k)); }
  const tri = []; for (let i = 0; i < a.triangles.length; i += 3) { const [x, y, z] = [0, 1, 2].map((k) => idx[a.triangles[i + k]]); if (x !== y && y !== z && z !== x) tri.push(x, y, z); }
  return { pos, tri, np: 3 };
}
// 取付確認に渡す形。広い面の側を扉に当てる向き（z = 0 が扉側）に置き直す
//   同じ厚みの板（丸穴・90° の皿穴つき）は輪郭 shapes（正確な線と円弧）で、それ以外は網目 mesh で渡す
export function platePart(s) {
  const q = shapeInfo(s), planes = q.faces.map((_, i) => ({ i, ...faceInfo(s, i) })).filter((f) => f.n);
  const n = planes.length ? planes.reduce((m, f) => (f.area > m.area ? f : m)).n : [0, -1, 0];
  const m = printMesh(s, { tolerance: 0.02, angularTolerance: 0.15 }), span = (d) => { let a = Infinity, b = -Infinity; for (let i = 0; i < m.pos.length; i += 3) { const h = m.pos[i] * d[0] + m.pos[i + 1] * d[1] + m.pos[i + 2] * d[2]; a = Math.min(a, h); b = Math.max(b, h); } return [a, b]; };
  const [lo, hi] = span(n), at = (d, h) => planes.filter((f) => V.dot(f.n, d) > 0.99999 && Math.abs(V.dot(f.c, d) - h) < 1e-3), sum = (l) => l.reduce((a, f) => a + f.area, 0);
  const neg = V.mul(n, -1), A = sum(at(n, hi)), B = sum(at(neg, -lo));
  // 表 = 狭い側（皿・フィレットで減る）。同じなら上・手前・右を向いた側
  const F = Math.abs(A - B) > Math.max(A, B) * 1e-3 ? (A > B ? neg : n) : n[2] * 4 - n[1] * 2 + n[0] > 0 ? n : neg, z0 = F === n ? lo : -hi, t = hi - lo;
  const f = frameFrom(F, V.mul(F, z0)), L = (p) => toLocal(f, p), xy = (p) => { const l = L(p); return { x: l[0], y: l[1] }; };
  const circles = q.edges.map((_, i) => edgeInfo(s, i)).filter((e) => e.t === 'CIRCLE' && e.closed && Math.abs(V.dot(e.d, F)) > 0.99999).map((e) => ({ p: L(e.c), r: e.r }));
  const csk = [], together = (a, b) => Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]) < 1e-3;
  if (q.faces.some((g) => g.geomType === 'CONE')) for (const a of circles) for (const b of circles) if (together(a, b) && Math.abs(a.p[2] - t) < 1e-3 && a.r > b.r + 1e-3 && Math.abs(a.r - b.r - (t - b.p[2])) < 1e-3) csk.push({ x: a.p[0], y: a.p[1], R: a.r, r: b.r, z: b.p[2] });
  const shapes = exactPlate();
  const lay = { dir: F, z0 };   // 表の向きと、裏の面の位置（扉に付いているかを見る）
  if (shapes) return { t, shapes, ...lay };
  const pos = new Float32Array(m.pos.length); for (let i = 0; i < pos.length; i += 3) pos.set(L([m.pos[i], m.pos[i + 1], m.pos[i + 2]]), i);
  return { t, ...lay, mesh: { pos, tri: Uint32Array.from(m.tri) }, csk: csk.map((c) => ({ x: c.x, y: c.y, D: c.R * 2 })), circles: circles.map((c) => ({ x: c.p[0], y: c.p[1], r: c.r })) };

  function exactPlate() {
    const back = at(V.mul(F, -1), -z0); if (back.length !== 1 || at(F, z0 + t).length !== 1) return null;
    const out = [], E = q.faces[back[0].i].edges, key = (p) => p.map((x) => Math.round(x * 1e4)).join(), bm = new Set(E.map((e) => key(tup(e.pointAt(0.5))) + '|' + e.length.toFixed(4))); let used = 0;
    q.edges.forEach((e, i) => {
      const o = edgeInfo(s, i); if (!bm.has(key(tup(e.pointAt(0.5))) + '|' + e.length.toFixed(4))) return; used++;
      if (o.t === 'LINE') out.push({ type: 'line', a: xy(o.a), b: xy(o.b) });
      else if (o.t === 'CIRCLE' && o.closed) out.push({ type: 'circle', c: xy(o.c), r: o.r });
      else if (o.t === 'CIRCLE') { const a = xy(o.a), b = xy(o.b), h = xy(o.m), ccw = (b.x - a.x) * (h.y - a.y) - (b.y - a.y) * (h.x - a.x) < 0; out.push({ type: 'arc', a: ccw ? a : b, b: ccw ? b : a, c: xy(o.c), r: o.r }); }
      else out.push(null);
    });
    if (out.includes(null) || used !== E.length) return null;
    // 面の数と体積が「輪郭 × 厚み − 皿」と合うときだけ、同じ厚みの板とみなす
    let vol0 = back[0].area * t, faces = 2 + E.length;
    for (const c of csk) { const h = c.R - c.r; vol0 -= (Math.PI * h * (c.R * c.R + c.R * c.r + c.r * c.r)) / 3 - Math.PI * c.r * c.r * h; if (c.z > 1e-3) faces++; out.push({ type: 'circle', c: { x: c.x, y: c.y }, r: c.R }); }
    return faces === q.faces.length && Math.abs(vol0 - vol(s)) < Math.max(1e-3, vol0 * 1e-5) ? out : null;
  }
}
// OpenCascade は色を線形の値として受け取り、書くときに明るくするので、先に戻しておく
const linHex = (c) => '#' + [1, 3, 5].map((i) => { const v = parseInt(c.slice(i, i + 2), 16) / 255; return Math.round((v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4) * 255).toString(16).padStart(2, '0'); }).join('');
export const stepBlob = (list) => { const log = console.log; console.log = () => {}; try { return R.exportSTEP(list.map((x) => ({ name: x.name, shape: x.shape, color: linHex(x.color || '#b4bcc6') })), { unit: 'MM', modelUnit: 'MM' }); } finally { console.log = log; } };
export function cutShape(s, axis, pos, flip) { const n = AXES[axis], q = shapeInfo(s).bb, i = 'XYZ'.indexOf(axis); if (pos <= q[0][i]) return flip ? null : s; if (pos >= q[1][i]) return flip ? s : null; const f = frameFrom(n, V.mul(n, pos)); return s.cutPlane(new R.Plane(f.o, f.x, f.z), 0, flip ? 'negative' : 'positive'); }
export const volumeOf = vol;
export function interference(a, b) { if (!bbHit(a, b, 0)) return null; const r = a.intersect(b); return r.solids.length && vol(r) > 1e-4 ? { shape: r, vol: vol(r) } : null; }
export function measureDist(s1, k1, i1, s2, k2, i2) { const g = (s, k, i) => (k === 'body' ? s : shapeInfo(s)[k === 'face' ? 'faces' : 'edges'][i]); return R.measureDistanceBetween(g(s1, k1, i1), g(s2, k2, i2)); }
