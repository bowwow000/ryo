'use strict';
// ============================================================
// ハッチング
//   {type:'hatch', loops:[[{e, r}, ...], ...], pat, ang, space, layer}
//   loops[0] が外側の境界、残りは穴。境界は図形の参照なので、形を変えると追従する
//   pat: 'line'（斜線） | 'cross'（交差） | 'solid'（塗りつぶし）
// ============================================================
const HATCH_PATTERNS = [
  { v: 'line', label: '斜線' },
  { v: 'cross', label: '交差' },
  { v: 'solid', label: '塗りつぶし' },
];

function addHatch(loops, pat, ang, space) {
  const id = nid('e');
  doc.ents[id] = { id, type: 'hatch', loops, pat, ang, space, layer: doc.curLayer };
  return id;
}

// 円弧を分割する数
function arcSegs(sweep) { return Math.max(4, Math.ceil(Math.abs(sweep) / (Math.PI / 24))); }

// 境界1つ分の多角形（向きつき）
function loopPoly(loop) {
  const out = [];
  for (const { e: id, r } of loop) {
    const e = doc.ents[id];
    if (!e) return null;
    if (e.type === 'line') { const a = PT(e.a), b = PT(e.b); out.push(r ? { x: b.x, y: b.y } : { x: a.x, y: a.y }); }
    else if (e.type === 'circle') {
      const c = PT(e.c), n = 64;
      for (let i = 0; i < n; i++) out.push(G.add(c, G.polar(e.r, (TAU * i) / n)));
    } else if (e.type === 'arc') {
      const { c, r: rad, a0, sweep } = arcInfo(e);
      const n = arcSegs(sweep);
      for (let i = 0; i < n; i++) {
        const t = r ? a0 + sweep * (n - i) / n : a0 + sweep * i / n;
        out.push(G.add(c, G.polar(rad, t)));
      }
    } else return null;
  }
  return out.length >= 3 ? out : null;
}
function hatchPolys(h) {
  const polys = [];
  for (const loop of h.loops) { const p = loopPoly(loop); if (p) polys.push(p); else if (!polys.length) return []; }
  return polys;
}
function polyArea(p) {
  let a = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j].x * p[i].y - p[i].x * p[j].y);
  return a / 2;
}
function pip(q, poly) {
  let ins = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.y > q.y) !== (b.y > q.y) && q.x < (b.x - a.x) * (q.y - a.y) / (b.y - a.y) + a.x) ins = !ins;
  }
  return ins;
}

// ---------- 閉じた領域（面）を探す ----------
// 端点を共有する線分・円弧をグラフとみなし、各頂点で「時計回りに次の辺」をたどって面を列挙する
function findFaces() {
  const adj = new Map();
  const add = (v, h) => { if (!adj.has(v)) adj.set(v, []); adj.get(v).push(h); };
  const faces = [];
  for (const id in doc.ents) {
    const e = doc.ents[id];
    if (e.cons || !entVisible(e) || entLayer(e).frame) continue;   // 図枠は境界にしない
    if (e.type === 'line') {
      const a = PT(e.a), b = PT(e.b);
      add(e.a, { e: id, r: false, to: e.b, ang: G.ang(G.sub(b, a)) });
      add(e.b, { e: id, r: true, to: e.a, ang: G.ang(G.sub(a, b)) });
    } else if (e.type === 'arc') {
      const c = PT(e.c);
      add(e.a, { e: id, r: false, to: e.b, ang: G.ang(G.perp(G.sub(PT(e.a), c))) });
      add(e.b, { e: id, r: true, to: e.a, ang: G.ang(G.mul(G.perp(G.sub(PT(e.b), c)), -1)) });
    } else if (e.type === 'circle') {
      const loop = [{ e: id, r: false }];
      const poly = loopPoly(loop);
      faces.push({ loop, poly, area: Math.abs(polyArea(poly)), ents: new Set([id]) });
    }
  }
  for (const l of adj.values()) l.sort((p, q) => p.ang - q.ang);
  const seen = new Set();
  const key = (h) => h.e + (h.r ? '-' : '+');
  let total = 0; for (const l of adj.values()) total += l.length;
  for (const [, list] of adj) {
    for (const h0 of list) {
      if (seen.has(key(h0))) continue;
      const loop = []; let h = h0, steps = 0, ok = false;
      while (steps++ <= total + 2) {
        seen.add(key(h)); loop.push({ e: h.e, r: h.r });
        const lv = adj.get(h.to);
        const ti = lv.findIndex((x) => x.e === h.e && x.r === !h.r);
        const nx = lv[(ti - 1 + lv.length) % lv.length];
        h = nx;
        if (key(h) === key(h0)) { ok = true; break; }
        if (seen.has(key(h))) break;
      }
      if (!ok) continue;
      const poly = loopPoly(loop);
      if (!poly) continue;
      const area = polyArea(poly);
      if (area > 1e-9) faces.push({ loop, poly, area, ents: new Set(loop.map((x) => x.e)) });
    }
  }
  return faces;
}
let _faceCache = { ver: -1, faces: [] };
function facesCached(ver) {
  if (_faceCache.ver !== ver) _faceCache = { ver, faces: findFaces() };
  return _faceCache.faces;
}
// 点 P を囲む一番小さい領域と、その中の穴
function regionAt(P, faces) {
  const containing = faces.filter((f) => pip(P, f.poly)).sort((a, b) => a.area - b.area);
  if (!containing.length) return null;
  const outer = containing[0];
  const shares = (f, g) => { for (const e of f.ents) if (g.ents.has(e)) return true; return false; };
  const cand = faces.filter((f) => f !== outer && f.area < outer.area && !pip(P, f.poly) && !shares(f, outer) && f.poly.every((q) => pip(q, outer.poly)));
  const holes = cand.filter((f) => !cand.some((g) => g !== f && g.area > f.area && !shares(f, g) && pip(f.poly[0], g.poly)));
  return { loops: [outer.loop, ...holes.map((f) => f.loop)], polys: [outer.poly, ...holes.map((f) => f.poly)] };
}

// ---------- 模様の線（世界座標の線分） ----------
function hatchSegments(polys, ang, space, maxLines = 20000) {
  const segs = [];
  if (!polys.length || !(space > 0)) return segs;
  const fams = [ang];
  return segs.concat(...fams.map((a) => familySegs(polys, a, space, maxLines)));
}
function familySegs(polys, angDeg, space, maxLines) {
  const a = angDeg * Math.PI / 180;
  const u = { x: Math.cos(a), y: Math.sin(a) }, n = { x: -u.y, y: u.x };
  let dmin = Infinity, dmax = -Infinity;
  for (const p of polys[0]) { const d = G.dot(p, n); dmin = Math.min(dmin, d); dmax = Math.max(dmax, d); }
  const k0 = Math.ceil(dmin / space), k1 = Math.floor(dmax / space);
  if (k1 - k0 > maxLines) return [];
  const out = [];
  for (let k = k0; k <= k1; k++) {
    const d = k * space;
    const ts = [];
    for (const poly of polys) {
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const p = poly[j], q = poly[i];
        const dp = G.dot(p, n), dq = G.dot(q, n);
        if ((dp < d) === (dq < d)) continue;
        const t = (d - dp) / (dq - dp);
        const x = { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
        ts.push(G.dot(x, u));
      }
    }
    ts.sort((x, y) => x - y);
    for (let i = 0; i + 1 < ts.length; i += 2) {
      if (ts[i + 1] - ts[i] < 1e-9) continue;
      const base = G.mul(n, d);
      out.push([G.add(base, G.mul(u, ts[i])), G.add(base, G.mul(u, ts[i + 1]))]);
    }
  }
  return out;
}
function hatchLines(h, maxLines) {
  const polys = hatchPolys(h);
  if (h.pat === 'solid') return [];
  const s = familySegs(polys, h.ang, h.space, maxLines);
  return h.pat === 'cross' ? s.concat(familySegs(polys, h.ang + 90, h.space, maxLines)) : s;
}

// ---------- 塗りつぶしの三角形分割（DXF の SOLID 用） ----------
// 穴は外周とつないで1つの多角形にしてから耳切り法で分割
function triangulate(polys) {
  if (!polys.length) return [];
  const ccw = (p) => (polyArea(p) < 0 ? p.slice().reverse() : p.slice());
  const cw = (p) => (polyArea(p) > 0 ? p.slice().reverse() : p.slice());
  let outer = ccw(polys[0]);
  const holes = polys.slice(1).map(cw).sort((a, b) => Math.max(...b.map((p) => p.x)) - Math.max(...a.map((p) => p.x)));
  for (const hole of holes) {
    // 穴の一番右の点から右へ伸ばした線が最初に当たる外周の辺 → その辺の右側の頂点とつなぐ
    let mi = 0; hole.forEach((p, i) => { if (p.x > hole[mi].x) mi = i; });
    const M = hole[mi];
    let best = -1, bx = Infinity;
    for (let i = 0; i < outer.length; i++) {
      const p = outer[i], q = outer[(i + 1) % outer.length];
      if ((p.y > M.y) === (q.y > M.y)) continue;
      const x = p.x + (q.x - p.x) * (M.y - p.y) / (q.y - p.y);
      if (x >= M.x && x < bx) { bx = x; best = p.x > q.x ? i : (i + 1) % outer.length; }
    }
    if (best < 0) continue;
    const ring = hole.slice(mi).concat(hole.slice(0, mi + 1));
    outer = outer.slice(0, best + 1).concat(ring, [outer[best]], outer.slice(best + 1));
  }
  // 耳切り法
  const tris = [];
  const V = outer.slice();
  const isEar = (i) => {
    const a = V[(i - 1 + V.length) % V.length], b = V[i], c = V[(i + 1) % V.length];
    if (G.cross(G.sub(b, a), G.sub(c, b)) <= 1e-12) return false;
    for (let k = 0; k < V.length; k++) {
      const p = V[k];
      if (p === a || p === b || p === c || (p.x === a.x && p.y === a.y) || (p.x === b.x && p.y === b.y) || (p.x === c.x && p.y === c.y)) continue;
      const d1 = G.cross(G.sub(b, a), G.sub(p, a)), d2 = G.cross(G.sub(c, b), G.sub(p, b)), d3 = G.cross(G.sub(a, c), G.sub(p, c));
      if (d1 >= 0 && d2 >= 0 && d3 >= 0) return false;
    }
    return true;
  };
  let guard = V.length * V.length + 10;
  while (V.length > 3 && guard-- > 0) {
    let cut = false;
    for (let i = 0; i < V.length; i++) {
      if (isEar(i)) { tris.push([V[(i - 1 + V.length) % V.length], V[i], V[(i + 1) % V.length]]); V.splice(i, 1); cut = true; break; }
    }
    if (!cut) break;
  }
  if (V.length === 3) tris.push([V[0], V[1], V[2]]);
  return tris;
}
