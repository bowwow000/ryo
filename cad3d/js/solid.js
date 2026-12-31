// ============================================================
// 立体の計算（manifold-3d）: 押し出し・穴・皿・切り取り・断面・重なり
//   prism = { profile, t, frame }   profile を z = 0〜t に押し出し、frame で置く
//   frame = { o:[x,y,z], x:[..], y:[..] }   z = x × y
// ============================================================
import Module from '#manifold';
import { loopPts, arcSteps } from '#profile';

let M3 = null, CS = null, MM = null;
const pool = [];   // 計算の途中の立体（wasm のメモリ）は freeSolids() でまとめて消す
const T = (m) => { pool.push(m); return m; };
export async function initSolid(wasmUrl) {
  const w = await Module({ locateFile: () => wasmUrl }); w.setup();
  M3 = w.Manifold; CS = w.CrossSection; MM = w.Mesh;
}
export const markSolids = () => pool.length;
export function freeSolids(from = 0) { for (const m of pool.splice(from)) m.delete(); }

export const FRAME0 = { o: [0, 0, 0], x: [1, 0, 0], y: [0, 1, 0] };
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const framePt = (f, p) => { const z = cross(f.x, f.y); return [0, 1, 2].map((i) => f.o[i] + f.x[i] * p[0] + f.y[i] * p[1] + z[i] * p[2]); };
const mat = (f) => { const z = cross(f.x, f.y); return [...f.x, 0, ...f.y, 0, ...z, 0, ...f.o, 1]; };
// y 軸まわりに 180° 回す（扉の先端の左右を替える）
export const turnFrame = (f) => { const r = (v) => [-v[0], v[1], -v[2]]; return { o: r(f.o), x: r(f.x), y: r(f.y) }; };

// 90° の皿: 下穴 φd・皿 φD・板厚 t → { r: 下穴の半径, zc: 皿の底の高さ }。皿が板より深いときは裏の穴が広がる
export function cskOf(d, D, t) {
  const r = Math.max(d / 2, D / 2 - t);
  return { r, zc: Math.max(0, t - (D / 2 - r)) };
}
export function prismSolid({ profile, t, frame = FRAME0 }) {
  const solids = [];
  for (const rg of profile) {
    let s = T(M3.extrude([loopPts(rg.outer)], t));
    const cuts = [];
    for (const h of rg.holes) {
      cuts.push(T(T(M3.extrude([loopPts(h.loop).reverse()], t + 2)).translate([0, 0, -1])));
      if (!h.csk) continue;
      const c = h.loop.circle, R = h.csk / 2, k = cskOf(c.r * 2, h.csk, t), e = Math.min(0.5, k.r / 2);
      const n = arcSteps(R, Math.PI) * 2;
      cuts.push(T(T(M3.cylinder(t - k.zc + 2 * e, k.r - e, R + e, n)).translate([c.x, c.y, k.zc - e])));
    }
    if (cuts.length) s = T(M3.difference(s, T(M3.union(cuts))));
    solids.push(s);
  }
  const u = solids.length === 1 ? solids[0] : T(M3.union(solids));
  return T(u.transform(mat(frame)));
}
// シリンダー: つば（扉の面が 0）と本体（軸の向きに dz ずらす）を合わせた立体
export function cylinderBody(c, frame, dz = 0) {
  const h = cylinderHalf(c), L = c.lug, k = c.knob, rev = (p) => T(M3.revolve([p], arcSteps(22, Math.PI) * 2)), up = (s, z) => T(s.translate([0, 0, z]));
  const strip = T(T(M3.cube([L.w, L.D + 2, L.h])).translate([-L.w / 2, -L.D / 2 - 1, h.bot])), lug = T(M3.intersection(strip, T(T(M3.cylinder(L.h, L.D / 2, L.D / 2, arcSteps(L.D / 2, Math.PI) * 2)).translate([0, 0, h.bot]))));
  const parts = [rev(h.ring), up(rev(h.core), dz), up(lug, dz)];
  if (k) parts.push(up(T(T(M3.extrude([[[-k.d0 / 2, 0], [k.d0 / 2, 0], [k.d1 / 2, k.h], [-k.d1 / 2, k.h]]], k.w)).transform([0, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 0, -k.w / 2, 0, h.top, 1])), dz));
  return T(T(M3.union(parts)).transform(mat(frame)));
}
// 網目（3D のモデルから来た形）→ 立体。閉じていなければ例外
export function meshSolid({ pos, tri }, frame = FRAME0) { const m = new MM({ numProp: 3, vertProperties: pos, triVerts: tri }); m.merge(); const s = T(new M3(m)); if (s.isEmpty() || !(s.volume() > 0)) throw new Error('閉じた形ではありません'); return T(s.transform(mat(frame))); }
export const outlinePolys = (s) => T(T(s.project()).simplify(0.002)).toPolygons();   // 真上から見た輪郭
export const unionSolids = (a) => (a.length === 1 ? a[0] : T(M3.union(a)));
export const boxSolid = (a, b) => T(T(M3.cube([b[0] - a[0], b[1] - a[1], b[2] - a[2]])).translate(a));
// z 方向の丸穴
export const boreSolid = (x, y, d, z0, z1) => T(T(M3.cylinder(z1 - z0, d / 2, d / 2, arcSteps(d / 2, Math.PI) * 2)).translate([x, y, z0]));
export const cutSolid = (a, cuts) => (cuts.length ? T(M3.difference(a, unionSolids(cuts))) : a);
export const turnSolid = (a) => T(a.transform(mat(turnFrame(FRAME0))));
export const overlapVolume = (a, b) => T(M3.intersection(a, b)).volume();
// 断面: normal の向き（+ 側）を残す
export const trimSolid = (a, normal, off) => T(a.trimByPlane(normal, off));
export function solidMesh(s) { const m = s.getMesh(); return { pos: m.vertProperties, tri: m.triVerts, np: m.numProp }; }

// ---------- 板の面だけの計算（取付の確認）----------
export function profileSection(profile) {
  const list = profile.map((rg) => T(new CS([loopPts(rg.outer), ...rg.holes.map((h) => loopPts(h.loop))])));
  return list.length === 1 ? list[0] : T(CS.union(list));
}
export function circleSection(x, y, d) { return T(T(CS.circle(d / 2, 96)).translate([x, y])); }
// 円のうち板にかぶっている割合（0〜1）
export function coverRatio(sec, x, y, d) { const c = circleSection(x, y, d); return T(sec.intersect(c)).area() / c.area(); }
export const moveSection = (s, x, y) => T(s.translate([x, y])), joinSections = (l) => (l.length === 1 ? l[0] : T(CS.union(l)));
// 円（か、ほかの形の穴 shape）のうち、板か、ほかの円（新しい錠の穴・座の下）に隠れる割合（0〜1）。discs = [[x, y, d], …]
export function hiddenRatio(sec, x, y, d, discs, shape) { const c = shape || circleSection(x, y, d), u = discs.length ? T(CS.union([sec, ...discs.map((q) => circleSection(...q))])) : sec; return T(u.intersect(c)).area() / c.area(); }
