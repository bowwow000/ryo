'use strict';
// ============================================================
// 2D ベクトル・幾何ユーティリティ
// ============================================================
const TAU = Math.PI * 2;
const G = {
  add: (a, b) => ({ x: a.x + b.x, y: a.y + b.y }),
  sub: (a, b) => ({ x: a.x - b.x, y: a.y - b.y }),
  mul: (a, s) => ({ x: a.x * s, y: a.y * s }),
  dot: (a, b) => a.x * b.x + a.y * b.y,
  cross: (a, b) => a.x * b.y - a.y * b.x,
  len: (a) => Math.hypot(a.x, a.y),
  dist: (a, b) => Math.hypot(a.x - b.x, a.y - b.y),
  norm(a) { const l = Math.hypot(a.x, a.y) || 1; return { x: a.x / l, y: a.y / l }; },
  perp: (a) => ({ x: -a.y, y: a.x }),
  mid: (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }),
  lerp: (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }),
  ang: (a) => Math.atan2(a.y, a.x),
  polar: (r, t) => ({ x: r * Math.cos(t), y: r * Math.sin(t) }),
  wrap2pi(a) { a %= TAU; return a < 0 ? a + TAU : a; },
  wrapPi(a) { a = G.wrap2pi(a); return a > Math.PI ? a - TAU : a; },
  // 点 p の線分 ab 上への射影パラメータ
  projT(p, a, b) {
    const d = G.sub(b, a); const l2 = G.dot(d, d);
    return l2 ? G.dot(G.sub(p, a), d) / l2 : 0;
  },
  segNearest(p, a, b) {
    const t = Math.max(0, Math.min(1, G.projT(p, a, b)));
    return { p: G.lerp(a, b, t), t };
  },
  lineFoot(p, a, b) { return G.lerp(a, b, G.projT(p, a, b)); },
  // 角度 t が a0 から反時計回りに a1 までの範囲にあるか
  angIn(t, a0, a1, eps = 1e-9) {
    const s = G.wrap2pi(a1 - a0) || TAU;
    const u = G.wrap2pi(t - a0);
    return u <= s + eps || u >= TAU - eps;
  },
  // 無限直線どうしの交点（t: ab 上, u: cd 上のパラメータ）
  llInter(a, b, c, d) {
    const r = G.sub(b, a), s = G.sub(d, c);
    const den = G.cross(r, s);
    if (Math.abs(den) < 1e-12 * (G.len(r) * G.len(s) || 1)) return null;
    const ca = G.sub(c, a);
    const t = G.cross(ca, s) / den, u = G.cross(ca, r) / den;
    return { x: a.x + r.x * t, y: a.y + r.y * t, t, u };
  },
  // 直線 ab と円の交点
  lcInter(a, b, c, r) {
    const d = G.sub(b, a), f = G.sub(a, c);
    const A = G.dot(d, d); if (A < 1e-18) return [];
    const B = 2 * G.dot(f, d), C = G.dot(f, f) - r * r;
    let disc = B * B - 4 * A * C;
    if (disc < -1e-9 * B * B) return [];
    disc = Math.sqrt(Math.max(0, disc));
    const ts = disc < 1e-12 ? [-B / (2 * A)] : [(-B - disc) / (2 * A), (-B + disc) / (2 * A)];
    return ts.map((t) => ({ x: a.x + d.x * t, y: a.y + d.y * t, t }));
  },
  ccInter(c1, r1, c2, r2) {
    const d = G.dist(c1, c2);
    if (d < 1e-12 || d > r1 + r2 + 1e-9 || d < Math.abs(r1 - r2) - 1e-9) return [];
    const a = (r1 * r1 - r2 * r2 + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, r1 * r1 - a * a));
    const u = G.mul(G.sub(c2, c1), 1 / d);
    const p = G.add(c1, G.mul(u, a));
    if (h < 1e-12) return [p];
    const n = G.perp(u);
    return [G.add(p, G.mul(n, h)), G.sub(p, G.mul(n, h))];
  },
  circle3(p1, p2, p3) {
    const ax = p1.x, ay = p1.y, bx = p2.x, by = p2.y, cx = p3.x, cy = p3.y;
    const d = 2 * (ax * (by - cy) + bx * (cy - ay) + cx * (ay - by));
    if (Math.abs(d) < 1e-12) return null;
    const a2 = ax * ax + ay * ay, b2 = bx * bx + by * by, c2 = cx * cx + cy * cy;
    const c = { x: (a2 * (by - cy) + b2 * (cy - ay) + c2 * (ay - by)) / d, y: (a2 * (cx - bx) + b2 * (ax - cx) + c2 * (bx - ax)) / d };
    return { c, r: G.dist(c, p1) };
  },
  // 線分と矩形の交差判定
  segRect(a, b, r) {
    const inside = (p) => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1;
    if (inside(a) || inside(b)) return true;
    const c = [{ x: r.x0, y: r.y0 }, { x: r.x1, y: r.y0 }, { x: r.x1, y: r.y1 }, { x: r.x0, y: r.y1 }];
    for (let i = 0; i < 4; i++) {
      const q = G.llInter(a, b, c[i], c[(i + 1) % 4]);
      if (q && q.t >= 0 && q.t <= 1 && q.u >= 0 && q.u <= 1) return true;
    }
    return false;
  },
};

// 数値の表示（小数は3桁まで、末尾の0は省く）
function fmtNum(v, digits = 3) {
  if (!isFinite(v)) return '';
  const s = (Math.round(v * 10 ** digits) / 10 ** digits).toFixed(digits);
  return s.replace(/\.?0+$/, '') || '0';
}

// 入力欄の式を評価（例: 1200/2+50）
function evalExpr(s) {
  s = String(s).trim().replace(/[０-９．＋－＊／（）]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/×/g, '*').replace(/÷/g, '/');
  if (!s || !/^[\d.+\-*/()\s]+$/.test(s)) return NaN;
  try {
    const v = Function('"use strict";return (' + s + ')')();
    return typeof v === 'number' && isFinite(v) ? v : NaN;
  } catch { return NaN; }
}
