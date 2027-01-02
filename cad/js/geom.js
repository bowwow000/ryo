'use strict';
// ============================================================
// 2D ベクトル・幾何ユーティリティ
// ============================================================
// アプリのバージョン（2D・3D の画面で共通に使う）。左 = 使い方が大きく変わる・前のファイルが開けない / 中 = 機能やテンプレートが増えた / 右 = 直しだけ
const APP_VER = { cad: '0.77.3', cad3d: '0.46.1' };
// 片方だけの一式（tools/edition/build.py が <html data-edition> を付ける）。'2d' = 2D だけ、'3d' = 3D だけ、'' = 両方（ふだん）。片方だけなら、もう片方へ移るボタンを出さない
const EDITION = document.documentElement.dataset.edition || '';
// 2D 版から 3D 版へ図形を渡す置き場（同じ窓の間だけ残る）と、2D 版のタブの一覧
const TO3D_KEY = location.pathname.includes('/preview/') ? 'sketchcad.preview.to3d' : 'sketchcad.to3d', TABS2D_KEY = location.pathname.includes('/preview/') ? 'sketchcad.preview.tabs' : 'sketchcad.tabs';
// 画面に出す形: Ver. 0.9.0（12/23 9:00）。stamp = 公開した日時 [年, 月, 日, 時, 分]（UTC）
const verText = (app, stamp) => `Ver. ${APP_VER[app]}（${new Date(Date.UTC(+stamp[0], stamp[1] - 1, +stamp[2], +stamp[3], +stamp[4])).toLocaleString('ja-JP', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}）`;
// ---------- タッチパッド（2D・3D・取付確認で共通）----------
//   二本指でなぞる = 画面の移動、つまむ・広げる = 拡大縮小。マウスのホイールは拡大縮小
//   ブラウザはどちらも同じ wheel で知らせてくるので、動きの細かさで見分ける（外れるときは設定で決め打ちできる）
const WHEEL_KEY = 'sketchcad.wheel', WHEEL_OPTS = [['auto', '自動で見分ける'], ['pad', '画面を移動（タッチパッド）'], ['mouse', '拡大・縮小（マウス）']];
const wheelMode = () => { try { return localStorage.getItem(WHEEL_KEY) || 'auto'; } catch { return 'auto'; } };
const setWheelMode = (v) => { try { localStorage.setItem(WHEEL_KEY, v); } catch { /* */ } };
const wheelSelect = () => `<select data-wheel aria-label="ホイール・二本指の動き" onchange="setWheelMode(this.value)">${WHEEL_OPTS.map(([v, l]) => `<option value="${v}"${wheelMode() === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
// マウスのホイールは 1 目盛り = 120 の倍数で、縦だけ動く
function isNotch(ev) {
  if (ev.deltaMode !== 0) return true;
  if (ev.deltaX && ev.deltaY) return false;
  const d = ev.deltaY || ev.deltaX, w = ev.wheelDeltaY || ev.wheelDeltaX; if (w === undefined) return Number.isInteger(d) && Math.abs(d) >= 40;
  return w !== 0 && w % 120 === 0 && Math.abs(w + 3 * d) > 1e-6;   // Mac のタッチパッドは w = -3d
}
let wheelRun = { t: -1e9, pad: false };
// → { pan: [横, 縦] }（画面の px）か { zoom: 倍率 }。続けて動かしている間は、最初の見分けのまま
function wheelAct(ev) {
  const k = ev.deltaMode === 1 ? 33 : ev.deltaMode === 2 ? 400 : 1, notch = isNotch(ev), m = wheelMode();
  // つまむ・広げる（0.01 で指の動きと同じ倍率。小さい動きでも効くように、少し大きめ）。Chrome はつまむ操作にもホイール 1 目盛りの印（wheelDelta ±120）を付けるので、
  // 印ではなく動きの大きさで見分ける（Ctrl+ホイールは 1 回で 100 前後）
  if (ev.ctrlKey || ev.metaKey) { const d = ev.deltaY * k; return { zoom: Math.exp(-d * (Math.abs(d) >= 40 ? 0.0025 : 0.012)) }; }
  if (ev.timeStamp - wheelRun.t > 250) wheelRun.pad = !notch; wheelRun.t = ev.timeStamp;
  return m === 'pad' || (m === 'auto' && wheelRun.pad) ? { pan: [ev.deltaX * k, ev.deltaY * k] } : { zoom: Math.exp(-ev.deltaY * k * 0.0015) };
}
// Safari（Mac）はつまむ操作をホイールとして送らないので、専用のイベントを使う。指で触る機器は、画面ごとの 2 本指の処理に任せる
function pinchNav(cv, zoom) {
  if (navigator.maxTouchPoints > 0) return; let s = 1;
  cv.addEventListener('gesturestart', (e) => { e.preventDefault(); s = e.scale || 1; });
  cv.addEventListener('gesturechange', (e) => { e.preventDefault(); if (e.scale > 0) { zoom((e.scale / s) ** 1.2, e); s = e.scale; } });
  cv.addEventListener('gestureend', (e) => e.preventDefault());
}
// 3D の画面に付ける。o = { pan(dx, dy), rotate(dx, dy), zoom(倍率, ev), ok() }。スペースキーを押しながら動かす = 移動
function padNav(cv, o) {
  pinchNav(cv, (f, e) => { if (o.ok()) o.zoom(f, e); });
  let space = false, at = null, over = false; const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
  cv.addEventListener('wheel', (e) => { stop(e); if (!o.ok()) return; const a = wheelAct(e); if (a.zoom) o.zoom(a.zoom, e); else if (e.shiftKey) o.rotate(-a.pan[0], -a.pan[1]); else o.pan(-a.pan[0], -a.pan[1]); }, { capture: true, passive: false });
  addEventListener('keydown', (e) => {
    if (e.key !== ' ' || !over || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return; const t = e.target;
    if (t.matches?.('textarea, select, [contenteditable]') || (t.matches?.('input') && t.dataset.num === undefined && t.type === 'text')) return;
    e.preventDefault(); if (!space) { space = true; cv.style.cursor = 'grab'; }
  }, true);
  const off = () => { if (!space) return; space = false; at = null; cv.style.cursor = ''; };
  addEventListener('keyup', (e) => { if (e.key === ' ' && space) { e.preventDefault(); off(); } }, true); addEventListener('blur', off);
  cv.addEventListener('pointerleave', () => { over = false; at = null; });
  cv.addEventListener('pointerdown', (e) => { if (space && e.pointerType === 'mouse') { stop(e); cv.setPointerCapture(e.pointerId); at = [e.clientX, e.clientY]; } }, true);
  cv.addEventListener('pointermove', (e) => { over = true; if (!space || e.pointerType !== 'mouse') { at = null; return; } stop(e); if (at && o.ok()) o.pan(e.clientX - at[0], e.clientY - at[1]); at = [e.clientX, e.clientY]; }, true);
}
const APP_OWNER = 'Takami Kogyo Co., Ltd.';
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

// ---------- テンプレートの形（2D 版・3D 版で共用）。円弧と直線の並び [{ c, r, a, b } | { a, b }]、反時計回り ----------
// 四辺が外へふくらんだ板 { W 最大幅, H 全長, Wb 下端の幅, Wt 上端の幅, Rb/Rt 下・上の辺の R, r 角 R, rim: { w 縁の幅, r 内側の角 R } }
//   原点は外接する四角の左下。Wb・Wt は角を丸める前の幅。並び: 下・右下・右・右上・上・左上・左・左下
function curvedPlate(o) {
  const m = o.W / 2, sag = (R, w) => R - Math.sqrt(R * R - w * w / 4), yb = sag(o.Rb, o.Wb), yt = o.H - sag(o.Rt, o.Wt);
  // 左右の辺: 下端・上端の角を通り、いちばん広い所が W になる円
  const reach = (R, w) => Math.sqrt(R * R - (R - (o.W - w) / 2) ** 2);
  let lo = o.H / 2, hi = 1e6; for (let i = 0; i < 200; i++) { const R = (lo + hi) / 2; if (reach(R, o.Wb) + reach(R, o.Wt) < yt - yb) lo = R; else hi = R; }
  const Rs = hi, y0 = yb + reach(Rs, o.Wb);
  const loop = (d, r) => {   // d = 内側へのずらし
    const S = [{ c: { x: m, y: o.Rb }, r: o.Rb - d }, { c: { x: o.W - Rs, y: y0 }, r: Rs - d }, { c: { x: m, y: o.H - o.Rt }, r: o.Rt - d }, { c: { x: Rs, y: y0 }, r: Rs - d }];
    const V = [[o.W, 0], [o.W, o.H], [0, o.H], [0, 0]], near = (l, i) => l.reduce((a, b) => (G.dist(a, { x: V[i][0], y: V[i][1] }) < G.dist(b, { x: V[i][0], y: V[i][1] }) ? a : b));
    const F = S.map((s, i) => { const t = S[(i + 1) % 4], c = near(G.ccInter(s.c, s.r - r, t.c, t.r - r), i), on = (q) => G.add(q.c, G.mul(G.norm(G.sub(c, q.c)), q.r)); return { c, r, a: on(s), b: on(t) }; });
    return S.flatMap((s, i) => [{ ...s, a: F[(i + 3) % 4].b, b: F[i].a }, F[i]]);
  };
  return { outer: loop(0, o.r), inner: o.rim ? loop(o.rim.w, o.rim.r) : null, Rs, y0, yb, yt };
}
// レバー（握り玉）用の穴 { x, y, d 中央の穴, hd 外側の丸の径, hp その中心間, nd 途中の丸の径, np その中心間 }。左右の切り欠きが中央とつながった 1 つの輪郭
//   並び: 右外・右上の途中・中央の上・左上の途中・左外・左下の途中・中央の下・右下の途中
function leverHole(f) {
  const C = { x: f.x, y: f.y }, at = (d) => ({ x: f.x + d, y: f.y }), up = (l) => l.reduce((a, b) => (a.y > b.y ? a : b)), dn = (p) => ({ x: p.x, y: 2 * f.y - p.y });
  const q1 = up(G.ccInter(at(f.hp / 2), f.hd / 2, at(f.np / 2), f.nd / 2)), q2 = up(G.ccInter(C, f.d / 2, at(f.np / 2), f.nd / 2)), mx = (p) => ({ x: 2 * f.x - p.x, y: p.y });
  const A = (c, r, a, b) => ({ c, r: r / 2, a, b });
  return [A(at(f.hp / 2), f.hd, dn(q1), q1), A(at(f.np / 2), f.nd, q1, q2), A(C, f.d, q2, mx(q2)), A(at(-f.np / 2), f.nd, mx(q2), mx(q1)),
    A(at(-f.hp / 2), f.hd, mx(q1), dn(mx(q1))), A(at(-f.np / 2), f.nd, dn(mx(q1)), dn(mx(q2))), A(C, f.d, dn(mx(q2)), dn(q2)), A(at(f.np / 2), f.nd, dn(q2), dn(q1))];
}
// 円から腕が出た穴 { x, y, d 円の径, w 腕の幅, L 端から端, dirs 腕の向き（度・90° 単位、小さい順）, sq: 腕の先が四角（省略で半円） }
//   腕ごとに [右の辺, 先, 左の辺, 次の腕までの円]
function crossHole(f) {
  const h = f.w / 2, r = f.d / 2, e = Math.sqrt(r * r - h * h), C = { x: f.x, y: f.y }, n = f.dirs.length, l = f.L / 2 - (f.sq ? 0 : h);
  const at = (d, u, v) => { const c = Math.round(Math.cos(d * Math.PI / 180)), s = Math.round(Math.sin(d * Math.PI / 180)); return { x: f.x + c * u - s * v, y: f.y + s * u + c * v }; };
  return f.dirs.flatMap((d, i) => [{ a: at(d, e, -h), b: at(d, l, -h) }, f.sq ? { a: at(d, l, -h), b: at(d, l, h) } : { c: at(d, l, 0), r: h, a: at(d, l, -h), b: at(d, l, h) },
    { a: at(d, l, h), b: at(d, e, h) }, { c: C, r, a: at(d, e, h), b: at(f.dirs[(i + 1) % n], e, -h) }]);
}
// 45° 傾けた角丸の四角 { x, y, d 角から角（丸めたあと）, r }。並び: [右の角, 右上の辺, 上の角, …]
function diamondHole(f) {
  const q = f.d / 2 - f.r, k = f.r * Math.SQRT1_2, D = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  const c = D.map(([x, y]) => ({ x: f.x + x * q, y: f.y + y * q })), p = (i, j) => ({ x: c[i].x + (D[i][0] + D[j][0]) * k, y: c[i].y + (D[i][1] + D[j][1]) * k });
  return D.flatMap((_, i) => { const j = (i + 1) % 4, z = (i + 3) % 4; return [{ c: c[i], r: f.r, a: p(i, z), b: p(i, j) }, { a: p(i, j), b: p(j, i) }]; });
}
// 丸の左右がすぼまった穴 { x, y, d 中央の丸の径, p 左右の小さい丸の中心間, r その半径 }。並び: [右の丸, 辺, 上, 辺, 左の丸, 辺, 下, 辺]
function eyeHole(f) {
  const R = f.d / 2, h = f.p / 2, c = (R - f.r) / h, s = Math.sqrt(1 - c * c), at = (x, r, i, j) => ({ x: f.x + x + i * r * c, y: f.y + j * r * s }), C = { x: f.x, y: f.y };
  const A = (c0, r, a, b) => ({ c: c0, r, a, b }), r = f.r, u = at(h, r, 1, 1), v = at(0, R, 1, 1), w = at(0, R, -1, 1), z = at(-h, r, -1, 1), z2 = at(-h, r, -1, -1), w2 = at(0, R, -1, -1), v2 = at(0, R, 1, -1), u2 = at(h, r, 1, -1);
  return [A({ x: f.x + h, y: f.y }, r, u2, u), { a: u, b: v }, A(C, R, v, w), { a: w, b: z }, A({ x: f.x - h, y: f.y }, r, z, z2), { a: z2, b: w2 }, A(C, R, w2, v2), { a: v2, b: u2 }];
}
// 長穴 { x, y, w 横, h 縦 }（短い方が半円の径）。並び: [先の半円, 辺, 元の半円, 辺]
function pillHole(f) {
  const v = f.h > f.w, r = Math.min(f.w, f.h) / 2, l = Math.max(f.w, f.h) / 2 - r, p = (a, b) => (v ? { x: f.x - b, y: f.y + a } : { x: f.x + a, y: f.y + b });
  return [{ c: p(l, 0), r, a: p(l, -r), b: p(l, r) }, { a: p(l, r), b: p(-l, r) }, { c: p(-l, 0), r, a: p(-l, r), b: p(-l, -r) }, { a: p(-l, -r), b: p(l, -r) }];
}
// シリンダー・サムターン（t.cyl）の半分の輪郭 [半径, 高さ] の並び。高さ 0 = 扉の面、外向きが +。座標は つば(ring) と 本体(core) に分ける
function cylinderHalf(c) {
  const top = c.ring.h + c.proud, bot = top - c.L, r = c.head.d / 2, b = c.body / 2, f = c.flange;
  const low = f ? [[b, bot], [b, -f.h], [f.d / 2, -f.h], [f.d / 2, 0]] : [[b, bot]];
  return { top, bot, ring: [[0, 0], [c.ring.d0 / 2, 0], [c.ring.d1 / 2, c.ring.h], [0, c.ring.h]],
    core: [[0, bot], ...low, [b, 0], [b, top - c.head.h], [r, top - c.head.h], [r, top], [0, top]],
    all: [[0, bot], ...low, [f ? f.d / 2 : b, 0], [c.ring.d0 / 2, 0], [c.ring.d1 / 2, c.ring.h], [r, c.ring.h], [r, top], [0, top]].filter((p, i, a) => !i || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]) };
}
// シリンダーの側面の見本（一覧用）
function cylSvg(c, size = '') {
  const h = cylinderHalf(c), g = c.side === 'in' ? 1 : -1, end = h.top + (c.knob?.h || 0), P = (l) => 'M' + l.map(([r, z]) => `${(g * z).toFixed(2)} ${(-r).toFixed(2)}`).join('L') + 'Z', both = (l) => P([...l, ...l.map(([r, z]) => [-r, z]).reverse()]);
  const L = c.lug, k = c.knob, x0 = Math.min(g * h.bot, g * end) - 3, w = end - h.bot + 6, d = [both(h.core), ...[1, -1].map((s) => P([[s * c.body / 2, h.bot], [s * L.D / 2, h.bot], [s * L.D / 2, h.bot + L.h], [s * c.body / 2, h.bot + L.h]])), both(h.ring), k && both([[k.d0 / 2, h.top], [k.d1 / 2, end]])].filter(Boolean).map((q) => `<path d="${q}"/>`).join('');
  return `<svg ${size}viewBox="${x0} -24 ${w} 48" stroke="#1d4f91" stroke-width="0.6" fill="#dfe6ee">${d}</svg>`;
}
// テンプレートの寸法の確かさ（2D・3D・取付確認で共通）。est = はっきりしない寸法とその理由、need = 穴の位置や外形まで推定なので、測ってから使う品。どちらもなければ注記は出さない
const tplMark = (t) => (t.est ? (t.need ? '要実測' : '目安あり') : ''), tplBadge = (t) => (t.est ? `<i class="est${t.need ? ' need' : ''}" title="${t.est}">${tplMark(t)}</i>` : '');
const EST_HEAD = { 要実測: '【要実測】', 目安あり: '【目安の寸法あり】' }, isEstLine = (s) => Object.values(EST_HEAD).some((h) => s.startsWith(h));
const tplEstText = (t) => (t.est ? `${EST_HEAD[tplMark(t)]}${t.est}` : ''), tplEstAsk = (t) => (t.need ? '加工の前に、必ず実物を測ってください' : '加工の前に、図面か実物と照らし合わせてください');
// 3D・取付確認の説明（注記 → ほかの説明）
const tplMemo = (t) => [t.est && `${tplEstText(t)}。${tplEstAsk(t)}`, t.memo].filter(Boolean).join('。');
// テンプレートのメーカー = 名前の頭（NLS・JL・MIWA）。一覧の上のドロップダウンで絞り込む（選んだものは画面を開いている間おぼえる）
const TPL_MAKERS = [['NLS', 'NLS（日本ロックサービス）'], ['JL', 'JL（日本ロックセキュリティ）'], ['MIWA', 'MIWA（美和ロック）'], ['GOAL', 'GOAL（ゴール）'], ['ART', 'ART（アート）']];
let tplMaker = '';
const tplMakerOf = (t) => (t.my ? 'カスタム' : t.name.split(' ')[0]), tplMakerHit = (t) => !tplMaker || tplMakerOf(t) === tplMaker;
// 使わない品を一覧から隠す（id をブラウザにおぼえる。2D・3D・取付確認で共通）。隠しても、描いた図面やおすすめエスカには影響しない
const TPL_HIDE_KEY = location.pathname.includes('/preview/') ? 'sketchcad.preview.tplhide' : 'sketchcad.tplhide';
let tplHide = new Set(), tplEdit = false, tplAll = [];   // tplEdit: 表示する品を選んでいる間（全部の品にチェックを付けて並べる）
const tplShown = (t) => t.my || tplEdit || !tplHide.has(t.id);
const tplHideLoad = () => { try { const v = JSON.parse(localStorage.getItem(TPL_HIDE_KEY)); tplHide = new Set(Array.isArray(v) ? v : []); } catch { tplHide = new Set(); } };
const tplHideSave = () => { try { localStorage.setItem(TPL_HIDE_KEY, JSON.stringify([...tplHide])); return true; } catch { return false; } };
const tplMakerText = (v) => { const l = tplAll.filter((t) => !v || tplMakerOf(t) === v), n = l.filter((t) => !tplHide.has(t.id)).length; return `${(TPL_MAKERS.find((x) => x[0] === v) || [0, 'すべてのメーカー'])[1]} ${n} 点${n < l.length ? `（非表示 ${l.length - n}）` : ''}`; };
const TPL_BTN = 'font:inherit;white-space:nowrap;font-size:12px;margin:0;padding:5px 10px;border:1px solid #cfd6de;border-radius:4px;background:#fff;color:#1b63c6;cursor:pointer';
// 画面を開くたびに呼ぶ（別のタブや画面で変えた表示・非表示も読み直す）
function tplMakerSelect(all) {
  tplAll = all; tplEdit = false; tplHideLoad();
  return `<div style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:6px;margin:0 0 6px"><select name="maker" class="tpl-maker" style="font:inherit;font-size:13px;flex:1 1 230px;min-width:0;box-sizing:border-box;padding:7px 8px;margin:0;border:1px solid #cfd6de;border-radius:4px;background:#fff" aria-label="メーカー">${['', ...TPL_MAKERS.map((x) => x[0])].filter((v) => !v || v === tplMaker || all.some((t) => tplMakerOf(t) === v)).map((v) => `<option value="${v}" ${v === tplMaker ? 'selected' : ''}>${tplMakerText(v)}</option>`).join('')}</select><button type="button" class="tpl-fold" style="${TPL_BTN}">すべて折りたたむ</button><button type="button" class="tpl-edit" style="${TPL_BTN}" title="一覧に出す品を選ぶ（使わない品を隠す）">表示を選ぶ</button></div>`;
}
// 一覧を「メーカー 種類」ごとの折りたたみにする。閉じたものはブラウザにおぼえる。文字で絞り込んでいる間は全部開く
const TPL_FOLD_KEY = location.pathname.includes('/preview/') ? 'sketchcad.preview.tplfold' : 'sketchcad.tplfold';
const tplFold = new Set((() => { try { const v = JSON.parse(localStorage.getItem(TPL_FOLD_KEY)); return Array.isArray(v) ? v : []; } catch { return []; } })());
function tplGroups(list, html, searching, inner = '') {
  const hid = list.filter((t) => !tplShown(t)).length, sum = 'position:sticky;top:0;z-index:1;padding:6px 8px;background:#eef2f6;border-bottom:1px solid #dde3ea;font-size:12px;font-weight:600;cursor:pointer;user-select:none', box = 'width:auto;margin:0;flex:none';
  list = list.filter(tplShown);
  if (tplEdit) { list = list.filter((t) => !t.my); inner = ''; html = (t) => `<label style="display:flex;align-items:center;gap:8px;padding:5px 8px;font-size:12px;cursor:pointer;border-bottom:1px solid #f0f3f6"><input type="checkbox" class="tpl-h" value="${t.id}" ${tplHide.has(t.id) ? '' : 'checked'} style="${box}"><span style="flex:1">${t.lock ? t.lock.name : t.name}</span></label>`; }
  const top = tplEdit && list.length ? `<div class="tpl-bulk" style="grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:6px 8px;font-size:12px"><span style="flex:1 1 150px">チェックを外した品は、一覧に出ません</span><button type="button" data-all="1" style="${TPL_BTN}">全部表示</button><button type="button" data-all="" style="${TPL_BTN}">全部隠す</button></div>` : '';
  const foot = hid ? `<p class="note tpl-hid" style="grid-column:1/-1;margin:0;padding:8px;font-size:12px">${list.length ? 'ほかに ' : searching ? '見つかった品は、' : 'この一覧の '}${hid} 点${list.length || searching ? 'を非表示にしています' : 'は、すべて非表示です'} <button type="button" class="tpl-edit2" style="${TPL_BTN}">表示を選ぶ</button></p>` : '';
  const m = new Map(); for (const t of list) { const k = t.my ? 'カスタム' : `${tplMakerOf(t)} ${t.kind}`; if (!m.has(k)) m.set(k, []); m.get(k).push(t); }
  const no = (k) => TPL_MAKERS.findIndex((x) => x[0] === k.split(' ')[0]);
  return top + [...m].sort((a, b) => no(a[0]) - no(b[0])).map(([k, l]) => `<details class="tpl-g" data-g="${k}" ${searching || !tplFold.has(k) ? 'open' : ''} style="grid-column:1/-1"><summary style="${sum}">${tplEdit ? `<input type="checkbox" class="tpl-hg" aria-label="${k} をまとめて表示" style="${box};vertical-align:middle"> ` : ''}${k}<span class="tpl-n" style="font-weight:400;color:#5b6672">　${l.length} 点</span></summary><div style="${inner}">${l.map(html).join('')}</div></details>`).join('') + foot;
}
// list: 一覧の入れ物、btn: 「すべて折りたたむ／開く」、searching(): 絞り込み中か。戻り値 = 一覧を書き直したあとに呼ぶ
function tplFoldInit(list, btn, searching) {
  const gs = () => [...list.querySelectorAll('.tpl-g')], label = () => { btn.textContent = gs().some((d) => d.open) || !gs().length ? 'すべて折りたたむ' : 'すべて開く'; };
  const put = (d, open) => { d.open = open; if (searching()) return; if (open) tplFold.delete(d.dataset.g); else tplFold.add(d.dataset.g); };
  const save = () => { try { localStorage.setItem(TPL_FOLD_KEY, JSON.stringify([...tplFold])); } catch { /* おぼえられなくても使える */ } label(); };
  list.style.height = '50vh'; list.style.alignContent = 'start';   // 開け閉めで画面の大きさが変わらないように
  list.addEventListener('click', (e) => { const h = e.target.closest('summary'); if (!h || e.target.closest('.tpl-hg')) return; e.preventDefault(); put(h.parentElement, !h.parentElement.open); save(); });
  btn.addEventListener('click', () => { const open = !gs().some((d) => d.open); for (const d of gs()) put(d, open); save(); if (!open) list.scrollTop = 0; });
  // 表示する品を選ぶ。切り替えは、メーカーを選び直したときと同じ書き直しに乗せる
  const mk = btn.parentElement.querySelector('.tpl-maker'), eb = btn.parentElement.querySelector('.tpl-edit'), hs = (d) => [...d.querySelectorAll('.tpl-h')];
  const sync = () => {
    for (const d of gs()) { const l = hs(d), n = l.filter((x) => x.checked).length, g = d.querySelector('.tpl-hg'); if (g) { g.checked = n === l.length; g.indeterminate = n > 0 && n < l.length; d.querySelector('.tpl-n').textContent = `　${n} / ${l.length} 点を表示`; } }
    for (const o of mk.options) o.textContent = tplMakerText(o.value);
    eb.textContent = tplEdit ? '選び終わる' : '表示を選ぶ'; eb.style.background = tplEdit ? '#1b63c6' : '#fff'; eb.style.color = tplEdit ? '#fff' : '#1b63c6';
  };
  const edit = (on) => { tplEdit = on; mk.dispatchEvent(new Event('change')); list.scrollTop = 0; };
  const set = (l, on) => { tplHideLoad(); for (const x of l) { x.checked = on; if (on) tplHide.delete(x.value); else tplHide.add(x.value); } if (!tplHideSave()) alert('ブラウザに保存できないため、表示・非表示は開き直すと元に戻ります'); sync(); };
  eb.addEventListener('click', () => edit(!tplEdit));
  list.addEventListener('click', (e) => { if (e.target.closest('.tpl-edit2')) { edit(true); return; } const a = e.target.closest('[data-all]'); if (a) set(hs(list), !!a.dataset.all); });
  list.addEventListener('change', (e) => { const x = e.target; if (x.matches('.tpl-h')) set([x], x.checked); else if (x.matches('.tpl-hg')) set(hs(x.closest('.tpl-g')), x.checked); });
  return () => { label(); sync(); };
}
// 穴 1 つ分の輪郭の一覧 [{ circle: { x, y, r } } | { chain }]。長方形・長穴は null
function featureLoops(f) {
  const c = (dx, dy, d) => ({ circle: { x: f.x + dx, y: f.y + dy, r: d / 2 } });
  if (f.type === 'circle') return [c(0, 0, f.d)];
  if (f.type === 'lever') return [{ chain: leverHole(f) }, c(0, f.hp / 2, f.hd), c(0, -f.hp / 2, f.hd)];
  if (f.type === 'quad') return [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([x, y]) => c(x * f.p / 2, y * f.p / 2, f.d));   // 上下左右の 4 つの丸穴（向かい合う穴の中心間 p）
  if (f.type === 'pair') return [c(f.p / 2, 0, f.d), c(-f.p / 2, 0, f.d)];   // 左右の 2 つの丸穴
  if (f.type === 'cross') return [{ chain: crossHole(f) }];
  if (f.type === 'pill') return [{ chain: pillHole(f) }];
  if (f.type === 'diamond') return [{ chain: diamondHole(f) }];
  if (f.type === 'eye') return [{ chain: eyeHole(f) }];
  return null;
}
// 左右対称で直線・円弧の外形（curved のほか）
//   stadium { W, H } 上下が半円 / oval { W, H, r 上下の R } 4 つの円弧の楕円 / disc { W 円の径, H, w 帯の幅, r 角 R } 帯の中央が円 / fork { W, H, g 切り欠きの幅, d 深さ } 下のまん中が切り欠き
const OUTLINE_CHAINS = {
  curved: (o) => curvedPlate(o).outer,
  stadium(o) {
    const r = o.W / 2, p = (x, y) => ({ x, y });
    return [{ c: p(r, r), r, a: p(0, r), b: p(o.W, r) }, { a: p(o.W, r), b: p(o.W, o.H - r) }, { c: p(r, o.H - r), r, a: p(o.W, o.H - r), b: p(0, o.H - r) }, { a: p(0, o.H - r), b: p(0, r) }];
  },
  oval(o) {
    const m = o.W / 2, h = o.H / 2, r = o.r, q = h - r, R = (m * m + q * q - r * r) / (o.W - 2 * r), a = R - m;   // a = 左右の円弧の中心の、中心線からのずれ
    const k = r / (R - r), t = (sx, sy) => ({ x: m + sx * a * k, y: h + sy * (q + q * k) }), c = (x, y) => ({ x, y });
    return [{ c: c(m, r), r, a: t(-1, -1), b: t(1, -1) }, { c: c(m - a, h), r: R, a: t(1, -1), b: t(1, 1) }, { c: c(m, o.H - r), r, a: t(1, 1), b: t(-1, 1) }, { c: c(m + a, h), r: R, a: t(-1, 1), b: t(-1, -1) }];
  },
  fork(o) {
    const m = o.W / 2, g = o.g / 2, q = [[m + g, 0], [o.W, 0], [o.W, o.H], [0, o.H], [0, 0], [m - g, 0], [m - g, o.d], [m + g, o.d]].map(([x, y]) => ({ x, y }));
    return q.map((a, i) => ({ a, b: q[(i + 1) % 8] }));
  },
  disc(o) {
    const m = o.W / 2, h = o.H / 2, w = o.w / 2, r = o.r, e = Math.sqrt(m * m - w * w), p = (x, y) => ({ x: m + x, y }), H = o.H;
    return [{ a: p(-w + r, 0), b: p(w - r, 0) }, { c: p(w - r, r), r, a: p(w - r, 0), b: p(w, r) }, { a: p(w, r), b: p(w, h - e) }, { c: p(0, h), r: m, a: p(w, h - e), b: p(w, h + e) },
      { a: p(w, h + e), b: p(w, H - r) }, { c: p(w - r, H - r), r, a: p(w, H - r), b: p(w - r, H) }, { a: p(w - r, H), b: p(-w + r, H) }, { c: p(-w + r, H - r), r, a: p(-w + r, H), b: p(-w, H - r) },
      { a: p(-w, H - r), b: p(-w, h + e) }, { c: p(0, h), r: m, a: p(-w, h + e), b: p(-w, h - e) }, { a: p(-w, h - e), b: p(-w, r) }, { c: p(-w + r, r), r, a: p(-w, r), b: p(-w + r, 0) }];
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
