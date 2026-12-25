// 見本。頂点と面から、板とつなぎ部品に置きかえて組む
import { Vector3, Quaternion, Matrix4 } from '#three';
import { Model, DEF, S, G, slotW } from '#core';

const L = S + G;
export function fromMesh(verts, faces, faceColor, jointColor) {
  const m = new Model(), V = verts.map((v) => new Vector3(...v).multiplyScalar(L)), edges = new Map();
  faces.forEach((f, k) => {
    const P = f.map((i) => V[i]), c = P.reduce((a, b) => a.add(b), new Vector3()).multiplyScalar(1 / P.length);
    const n = P[1].clone().sub(P[0]).cross(P[2].clone().sub(P[1])).normalize(), o = P[0].clone().add(P[1]).multiplyScalar(0.5).sub(c).normalize();
    const s = DEF[f.length === 4 ? 1 : 2].slots[0], q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(o, n.clone().cross(o), n).multiply(new Matrix4().makeBasis(s.o, s.t, s.n).transpose()));
    const x = m.add(f.length === 4 ? 1 : 2, faceColor(k, f), c, q);
    f.forEach((a, i) => { const b = f[(i + 1) % f.length], key = [Math.min(a, b), Math.max(a, b)].join(); if (!edges.has(key)) edges.set(key, []); edges.get(key).push({ x, i, d: c.clone().sub(V[a].clone().add(V[b]).multiplyScalar(0.5)).normalize(), mid: V[a].clone().add(V[b]).multiplyScalar(0.5), e: V[b].clone().sub(V[a]).normalize() }); });
  });
  for (let u of edges.values()) {
    if (u.length < 2) continue;
    let type, ax, z;
    if (u.length === 3) {   // まっすぐ向き合う 2 枚を 0°・180°、残りを 90° の腕に
      const k = [0, 1, 2].find((i) => Math.abs(u[(i + 1) % 3].d.dot(u[(i + 2) % 3].d)) > 0.9); u = [u[(k + 1) % 3], u[(k + 2) % 3], u[k]];
      type = 7; ax = u[0].d; z = ax.clone().cross(u[2].d).normalize();
    } else {
      const c = u[0].d.dot(u[1].d), a = (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
      type = a > 160 ? 3 : a > 104 ? 5 : 6; z = type === 3 ? u[0].e.clone() : u[0].d.clone().cross(u[1].d).normalize();
      ax = u[0].d.clone().applyAxisAngle(z, ((a - DEF[type].deg[1]) / 2) * (Math.PI / 180));
    }
    const j = m.add(type, jointColor, u[0].mid, new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(ax, z.clone().cross(ax), z)));
    u.forEach((r, i) => m.link(j, i, r.x, r.i, slotW(j, i).n.dot(slotW(r.x, r.i).n) < 0));
  }
  m.settle([...m.parts.keys()]);
  return m;
}

const near = (a, b) => Math.abs(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) - 1) < 1e-6;
function hull(verts) {   // 辺の長さが 1 の立体の、三角と四角の面を拾う
  const out = [], N = verts.map((v) => new Vector3(...v)), seen = new Set();
  const add = (f) => {
    const n = N[f[1]].clone().sub(N[f[0]]).cross(N[f[2]].clone().sub(N[f[1]])).normalize(), h = n.dot(N[f[0]]); if (h < 0) return;
    if (N.some((v) => n.dot(v) > h + 1e-6)) return;
    const key = [...f].sort().join(); if (!seen.has(key)) { seen.add(key); out.push(f); }
  };
  const nb = verts.map((v) => verts.map((_, j) => j).filter((j) => near(v, verts[j])));
  verts.forEach((_, a) => nb[a].forEach((b) => nb[b].forEach((c) => {
    if (c === a) return; if (nb[a].includes(c)) return add([a, b, c]);
    nb[c].forEach((d) => { if (d !== b && nb[a].includes(d) && N[a].clone().add(N[c]).distanceTo(N[b].clone().add(N[d])) < 1e-6) add([a, b, c, d]); });
  })));
  return out;
}
const signs = [1, -1], perms = (f) => { const r = []; for (const a of signs) for (const b of signs) for (const c of signs) r.push(...f(a, b, c)); return [...new Map(r.map((v) => [v.map((x) => (x + 0).toFixed(4)).join().replace(/-0\.0000/g, '0.0000'), v])).values()]; };

const h = 0.5, r = Math.SQRT1_2, k = (1 + Math.SQRT2) / 2;
const ring = (y) => [[-h, y, h], [h, y, h], [h, y, -h], [-h, y, -h]], wall = (a, b) => [0, 1, 2, 3].map((i) => [a + i, a + ((i + 1) % 4), b + ((i + 1) % 4), b + i]);
const roof = (a, top) => [0, 1, 2, 3].map((i) => [a + i, a + ((i + 1) % 4), top]);

export const SAMPLES = [
  { name: 'さいころ', make() { const v = [...ring(0), ...ring(1)]; return fromMesh(v, [[3, 2, 1, 0], ...wall(0, 4), [4, 5, 6, 7]], (i) => ['red', 'blue', 'yellow', 'blue', 'yellow', 'red'][i], 'white'); } },
  { name: 'おうち', make() { const v = [...ring(0), ...ring(1), [0, 1 + r, 0]]; return fromMesh(v, [[3, 2, 1, 0], ...wall(0, 4), ...roof(4, 8)], (i, f) => (f.length === 3 ? 'red' : i ? 'white' : 'brown'), 'orange'); } },
  { name: 'ボール', make() { const v = perms((a, b) => [[a * r, b * r, 0], [a * r, 0, b * r], [0, a * r, b * r]]); return fromMesh(v, hull(v), (i, f) => (f.length === 3 ? 'white' : 'sky'), 'blue'); } },
  { name: '大きいボール', make() { const v = perms((a, b, c) => [[a * h, b * h, c * k], [a * h, b * k, c * h], [a * k, b * h, c * h]]); const F = hull(v); return fromMesh(v, F, (i, f) => (f.length === 3 ? 'yellow' : f.some((x) => Math.abs(v[x][1]) > 1) && !f.every((x) => Math.abs(v[x][1]) > 1) ? 'orange' : 'red'), 'white'); } },
  { name: 'ロケット', make() {
    const v = [...ring(0), ...ring(1), ...ring(2), ...ring(3), [0, 3 + r, 0], [0, -0.866, h], [h, -0.866, 0], [0, -0.866, -h], [-h, -0.866, 0]];
    const legs = [0, 1, 2, 3].map((i) => [(i + 1) % 4, i, 17 + i]);
    return fromMesh(v, [[3, 2, 1, 0], ...wall(0, 4), ...wall(4, 8), ...wall(8, 12), ...roof(12, 16), ...legs], (i, f) => (f.length === 3 ? 'red' : i > 4 && i < 9 ? 'sky' : 'white'), 'blue');
  } },
  { name: '花', top: true, make() {
    const v = [[0, 0, 0]], F = [], p = (a, d) => [Math.cos(a) * d, 0, -Math.sin(a) * d], T = Math.PI / 3;
    for (let i = 0; i < 6; i++) v.push(p(i * T, 1));
    for (let i = 0; i < 6; i++) {
      const a = 1 + i, b = 1 + ((i + 1) % 6), o = p((i + h) * T, 1), t = p((i + h) * T, 1.7), n = v.length, q = (x, y) => x.map((c, j) => c + y[j]);
      v.push(q(v[a], o), q(v[b], o), q(p((i + h) * T, 0.866), t.map((c) => c * (1.866 / 1.7)))); F.push([0, a, b], [b, a, n, n + 1], [n + 1, n, n + 2]);
    }
    return fromMesh(v, F, (i) => ['yellow', 'pink', 'red'][i % 3], 'white');
  } },
];
