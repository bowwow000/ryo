'use strict';
// ============================================================
// 図面から錠ケースの寸法を読み取る（テンプレートにない錠も、そのまま比べられるように）
//   使うのは線の位置だけ。読み取れない寸法は null のまま（推測の数字は入れない）
//   高さは フロントの下端が 0。左右は、扉の先端からケースの奥へ向かう側を dir（1 = 右、-1 = 左）とする
// ============================================================
// 縦の線を x ごとにまとめる: { x, y0, y1 端から端, len 線のある長さ }（途中で切れた線も 1 本とみなす。大きく空いた所では分ける）
function readCols(es) {
  const v = [];
  for (const e of es) if (e.type === 'line') { const a = PT(e.a), b = PT(e.b); if (Math.abs(a.x - b.x) < 0.05 && Math.abs(a.y - b.y) > 0.5) v.push([a.x, Math.min(a.y, b.y), Math.max(a.y, b.y)]); }
  v.sort((a, b) => a[0] - b[0]); const out = [];
  for (let i = 0; i < v.length;) {
    let j = i + 1; while (j < v.length && v[j][0] - v[i][0] < 0.12) j++;
    const l = v.slice(i, j).sort((a, b) => a[1] - b[1]);
    for (const gap of [6, 45]) { let c = null; const run = []; for (const [x, y0, y1] of l) { if (c && y0 - c.y1 < gap) { c.len += Math.max(0, y1 - Math.max(y0, c.y1)); c.y1 = Math.max(c.y1, y1); } else run.push(c = { x, y0, y1, len: y1 - y0 }); } out.push(...run.filter((c) => gap === 6 || !out.some((o) => o.x === c.x && o.y0 === c.y0 && o.y1 === c.y1))); }   // 細かく分けた形と、大きくつないだ形の両方
    i = j;
  }
  for (const c of out) c.h = c.y1 - c.y0; return out;
}
const readRows = (es) => es.filter((e) => e.type === 'line' && Math.abs(PT(e.a).y - PT(e.b).y) < 0.05 && Math.abs(PT(e.a).x - PT(e.b).x) > 0.5).map((e) => ({ y: PT(e.a).y, x0: Math.min(PT(e.a).x, PT(e.b).x), x1: Math.max(PT(e.a).x, PT(e.b).x) }));
const readRound = (es) => es.filter((e) => isCirc(e)).map((e) => ({ x: PT(e.c).x, y: PT(e.c).y, r: radius(e), full: e.type === 'circle' }));
const r1 = (v) => Math.round(v * 10) / 10;

// 横から見たフロント（同じ高さの縦線が、薄い間隔で並ぶ）と、その片側のケースを全部探す。[{ dir, tip, y, H, T, back, c0, c1, cir }]
function readBodies(R) {
  const { cols, rows, round } = R, out = [], same = (a, b) => Math.abs(a.y0 - b.y0) < 0.8 && Math.abs(a.y1 - b.y1) < 0.8, tall = cols.filter((c) => c.h > 55 && c.h < 1500 && c.len > c.h * 0.35);
  for (const [i, a] of tall.entries()) for (let j = i + 1; j < tall.length && tall[j].x - a.x < 12.5; j++) {
    const b = tall[j]; if (b.x - a.x < 1.4 || !same(a, b)) continue;
    for (const dir of [1, -1]) {
      const inn = dir > 0 ? b.x : a.x, d = (x) => (x - inn) * dir;
      const backs = cols.filter((c) => d(c.x) > 14 && d(c.x) < 220 && c.h > Math.min(35, a.h * 0.3) && c.y0 > a.y0 - 1 && c.y1 < a.y1 + 1), hi = Math.max(0, ...backs.map((c) => c.h));
      for (const c of backs.sort((p, q) => (q.h > hi * 0.85) - (p.h > hi * 0.85) || d(q.x) - d(p.x))) {
        // ケースの上下の横線: フロントの近くから、ケースの奥まで
        const lo = rows.filter((r) => { const u = [d(r.x0), d(r.x1)].sort((p, q) => p - q); return r.y > a.y0 - 1 && r.y < a.y1 + 1 && r.y > c.y0 - 25 && r.y < c.y1 + 25 && u[0] < d(c.x) * 0.45 && u[0] > -14 && u[1] > d(c.x) * 0.55 && u[1] < d(c.x) + 1.5; }).map((r) => r.y); if (lo.length < 2) continue;
        const c0 = Math.min(...lo), c1 = Math.max(...lo); if (c1 - c0 < Math.max(25, a.h * 0.25) || c1 - c0 > a.h * 0.985) continue;   // ケースはフロントより短い
        // フロントが 2 枚重ねのときは、いちばん外の線が扉の先端
        const fs = tall.filter((f) => same(f, a) && d(f.x) < 0.1 && d(f.x) > -12.5), tip = dir > 0 ? Math.min(...fs.map((f) => f.x)) : Math.max(...fs.map((f) => f.x));
        const cir = round.filter((o) => d(o.x) > 3 && d(o.x) < d(c.x) + 12 && o.y > a.y0 && o.y < a.y1 && o.r > 1.9);
        out.push({ dir, tip, y: a.y0, H: a.h, T: Math.abs(inn - tip), back: c.x, c0, c1, cir, sc: cir.filter((o) => o.r > 3.5).length * 0.5 + (c1 - c0) / a.h * 4 + Math.abs(inn - tip) / 10 }); break;
      }
    }
  }
  return out;
}
// 45° に傾けた四角の穴（AU 型のハンドルなど）。{ x, y, s 角から角 }
function readDiamonds(es) {
  const sl = es.filter((e) => e.type === 'line').map((e) => [PT(e.a), PT(e.b)]).filter(([a, b]) => Math.abs(Math.abs(a.x - b.x) - Math.abs(a.y - b.y)) < 0.1 && Math.abs(a.x - b.x) > 4 && Math.abs(a.x - b.x) < 45), out = [];
  for (const [a, b] of sl) {   // 左の辺（下 → 左 → 上）から、向かいの辺を探す
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, h = Math.abs(a.x - b.x), up = (a.x - b.x) * (a.y - b.y) > 0; if (!up) continue;
    for (const [p, q] of sl) { const n = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }; if ((p.x - q.x) * (p.y - q.y) < 0 || !(Math.abs(n.x - m.x - h) < 1.5 && Math.abs(m.y - n.y - h) < 1.5)) continue;
      const c = { x: (m.x + n.x) / 2, y: (m.y + n.y) / 2 }; if (sl.filter(([u, v]) => (u.x - v.x) * (u.y - v.y) < 0 && Math.abs(Math.abs((u.x + v.x) / 2 - c.x) - h / 2) < 1.5 && Math.abs(Math.abs((u.y + v.y) / 2 - c.y) - h / 2) < 1.5).length < 2) continue;
      if (!out.some((o) => Math.hypot(o.x - c.x, o.y - c.y) < 1 && o.s >= n.x - m.x + h)) out.push({ ...c, s: r1(n.x - m.x + h) }); }
  }
  return out;
}
// ケースの中の穴を、高さごとにまとめる。main = 軸の上の大きい穴（シリンダー・ハンドル）、holes = そのほか
function readAxes(B, es) {
  const g = []; for (const o of [...B.cir].sort((a, b) => b.r - a.r)) { const s = g.find((v) => Math.hypot(v.x - o.x, v.y - o.y) < 0.6); if (s) s.rs.push(o.r); else g.push({ x: o.x, y: o.y, rs: [o.r] }); }
  const dia = readDiamonds(es).filter((o) => (o.x - B.tip) * B.dir > 8 && (B.back - o.x) * B.dir > -12 && o.y > B.y && o.y < B.y + B.H);
  for (const o of dia) { const s = g.find((v) => Math.hypot(v.x - o.x, v.y - o.y) < 1.5); if (s) s.dia = o.s; else g.push({ x: o.x, y: o.y, rs: [], dia: o.s }); }
  // 角の丸い 45° の四角: 上下左右に同じ円弧が並ぶ
  for (const a of [...g]) for (const c of [...g]) { const w = (c.x - a.x) / 2, x = a.x + w, y = a.y; if (w < 9 || w > 35 || Math.abs(a.y - c.y) > 0.4) continue;
    const rr = a.rs.find((p) => p > 1.5 && p < 9 && c.rs.some((q) => Math.abs(p - q) < 0.05)), ud = [1, -1].map((k) => g.find((v) => Math.abs(v.x - x) < 0.4 && Math.abs(v.y - y - k * w) < 0.4 && v.rs.some((q) => Math.abs(q - rr) < 0.05))); if (!rr || !ud.every(Boolean)) continue;
    for (const v of [a, c, ...ud]) if (g.includes(v)) g.splice(g.indexOf(v), 1); const s = g.find((v) => Math.hypot(v.x - x, v.y - y) < 1.5), z = r1(2 * w + 2 * rr); if (s) s.dia = z; else g.push({ x, y, rs: [], dia: z, corner: [a, c].map((v) => ({ x: v.x, y: v.y, r: rr })) }); }
  const isCyl = (v) => !v.dia && v.rs.some((r) => r > 13.4 && r < 25), pick = (v) => v.rs.filter((r) => r > 13.4 && r < 25).sort((a, b) => Math.abs(a - 19) - Math.abs(b - 19))[0];
  // 左右に同じ小穴が並ぶ（ハンドル座のねじ穴）
  const pairOf1 = (v) => { for (const a of g) if (a.x < v.x - 6 && Math.abs(a.y - v.y) < 0.5) for (const b of g) if (Math.abs(b.y - v.y) < 0.5 && Math.abs(a.x + b.x - 2 * v.x) < 0.5 && b.x > v.x && b.x - a.x < 75) { const r = a.rs.filter((p) => p < 8 && b.rs.some((q) => Math.abs(p - q) < 0.05)); if (r.length) return { p: r1(b.x - a.x), d: r1(r[0] * 2), use: [a, b] }; } return null; };
  for (const v of g) v.pair = pairOf1(v);
  const used = new Set(g.flatMap((v) => (v.pair ? v.pair.use : []))), big = g.filter((v) => !used.has(v) && (v.dia || Math.max(...v.rs) >= 3.9 || v.pair));
  const cyls = big.filter(isCyl).sort((a, b) => (a.pair ? 1 : 0) - (b.pair ? 1 : 0) || Math.abs(pick(a) - 19) - Math.abs(pick(b) - 19) || b.y - a.y);
  const cyl = cyls.find((v) => !v.pair) || null, others = big.filter((v) => v !== cyl), key = (v) => (v.dia ? 60 : 0) + (v.pair ? 40 : 0) + Math.max(0, ...v.rs.filter((r) => r < 25)), hs = others.filter((v) => v.dia || v.pair || Math.max(...v.rs) >= 5.5).filter((v) => !cyl || Math.abs(v.y - cyl.y) > 12).sort((a, b) => key(b) - key(a)), handle = hs.find((v) => !cyl || Math.abs(v.x - cyl.x) < 1.5) || (cyl ? null : hs[0]) || null;
  const ax = cyl || handle; if (!ax || (handle && !handle.dia && !(Math.max(...handle.rs.filter((r) => r < 25)) >= 3.9))) return null;
  const n2 = (v) => Math.round(v * 20) / 20, size = (v) => (v.dia ? { dia: v.dia } : { d: n2(2 * Math.max(...v.rs.filter((r) => r < 25), v.rs.length ? 0 : 0)) });
  const at = (v) => ({ y: n2(v.y - B.y), ...(Math.abs(v.x - ax.x) > 0.3 ? { dx: n2((v.x - ax.x) * B.dir) } : {}) });
  const main = []; if (cyl) main.push({ ...at(cyl), d: n2(pick(cyl) * 2), label: 'シリンダー' }); if (handle) main.push({ ...at(handle), ...size(handle), ...(handle.pair ? { pair: { p: handle.pair.p, d: handle.pair.d } } : {}), label: 'ハンドル' });
  const inside = (v) => [cyl, handle].some((m) => m && Math.hypot(v.x - m.x, v.y - m.y) + Math.max(0, ...v.rs) <= Math.max(m.dia ? m.dia / 2 : 0, ...m.rs) + 0.5);   // 鍵穴の丸など、シリンダーの中の線
  const holes = others.filter((v) => v !== handle && !v.dia && !inside(v) && Math.max(...v.rs) < 25 && Math.max(...v.rs) > 3.4 && v.y > B.c0 && v.y < B.c1).map((v) => ({ ...at(v), ...size(v), ...(v.pair ? { pair: { p: v.pair.p, d: v.pair.d } } : {}), label: '穴' }));
  const rings = g.flatMap((v) => (v.corner ? v.corner : v.rs.length ? [{ x: v.x, y: v.y, r: Math.max(...v.rs) }] : [])).map((v) => [n2((v.x - ax.x) * B.dir), n2(v.y - B.y), n2(v.r)]);
  return { x: ax.x, main: main.sort((a, b) => b.y - a.y), holes, rings };
}
// 扉の先端から出ている錠（デッド・ラッチ）
function readBolts(B, es, main) {
  const l = [], rows = readRows(es);
  for (const c of readCols(es)) { const out = (B.tip - c.x) * B.dir; if (out < 3 || out > 60 || c.h < 6 || c.h > B.H * 0.5 || c.y0 < B.y || c.y1 > B.y + B.H) continue;
    if (!rows.some((r) => r.y > c.y0 - 4 && r.y < c.y1 + 4 && Math.min(...[r.x0, r.x1].map((x) => (B.tip - x) * B.dir)) < 1.5 && Math.max(...[r.x0, r.x1].map((x) => (B.tip - x) * B.dir)) > out * 0.4)) continue;
    const s = l.find((v) => Math.min(v.c.y1, c.y1) - Math.max(v.c.y0, c.y0) > 0); if (!s) l.push({ c, out, y0: c.y0, y1: c.y1 }); else { s.y0 = Math.min(s.y0, c.y0); s.y1 = Math.max(s.y1, c.y1); if (out > s.out) Object.assign(s, { c, out }); } }
  const bs = l.map((v) => ({ y: r1((v.y0 + v.y1) / 2 - B.y), h: r1(v.y1 - v.y0), out: r1(v.out) })).sort((a, b) => b.y - a.y), h = main.find((m) => m.label === 'ハンドル');
  if (bs.length === 1 && !h) bs[0].label = 'デッド';
  if (bs.length === 2 && h) { const [n, f] = [...bs].sort((a, b) => Math.abs(a.y - h.y) - Math.abs(b.y - h.y)); if (f.out >= n.out) { f.label = 'デッド'; n.label = 'ラッチ'; } }
  if (bs.length > 2) { const [a, b] = [...bs].sort((p, q) => q.out - p.out); if (a.out > 15 && a.out > b.out + 3) a.label = 'デッド'; }
  return bs;
}
// 正面から見た板（フロント・ストライク）を全部探す: 同じ高さの左右の辺と、上下の横線で囲まれた細長い形。中のねじ穴と開口も読む
function readPlates(R) {
  const { cols, rows, round } = R, out = [], tall = cols.filter((c) => c.h > 28 && c.len > c.h * 0.4);
  for (const [i, a] of tall.entries()) for (let j = i + 1; j < tall.length && tall[j].x - a.x < 75; j++) {
    const b = tall[j], W = b.x - a.x; if (W < 12) continue; const m = (a.y0 + a.y1) / 2, lip = Math.abs(a.h - b.h) > 1.2; if (Math.abs((b.y0 + b.y1) / 2 - m) > 1 || Math.min(a.h, b.h) < Math.max(a.h, b.h) * 0.5) continue;
    // 上下の横線: 角の丸み・リップの切り欠きの分だけ、縦線の端より外にあってよい
    const top = (y, k) => { const l = rows.filter((r) => r.x0 > a.x - 1 && r.x1 < b.x + 1 && r.x1 - r.x0 > W * 0.25 && (r.y - y) * k > -0.6 && (r.y - y) * k < 26); let to = a.x; for (const r of [...l].sort((p, q) => p.x0 - q.x0)) { if (r.x0 - to > 16) return null; to = Math.max(to, r.x1); } if (b.x - to > 16) return null; return l.length ? (k > 0 ? Math.max(...l.map((r) => r.y)) : Math.min(...l.map((r) => r.y))) : null; };
    const y1 = top(Math.max(a.y1, b.y1), 1), y0 = top(Math.min(a.y0, b.y0), -1); if (y0 === null || y1 === null || Math.abs((y0 + y1) / 2 - m) > 1) continue;
    const H = y1 - y0; if (H < 35 || Math.max(a.h, b.h) < H * 0.6 || H < W * 1.2) continue;
    const cir = round.filter((o) => o.full && o.r > 0.9 && o.r < 6.5 && o.x > a.x + 4 && o.x < b.x - 4 && o.y > y0 && o.y < y1); let screw = null;
    for (const p of cir) for (const q of cir) if (q.y - p.y > H * 0.45 && p.y - y0 > 3.5 && Math.abs(p.x - q.x) < 0.2 && Math.abs(p.y - y0 - y1 + q.y) < 1.2) { const s = { x: p.x, off: r1((p.y - y0 + y1 - q.y) / 2), d: r1(2 * p.r) }; if (!screw || s.off < screw.off - 0.2 || (Math.abs(s.off - screw.off) < 0.2 && s.d < screw.d)) screw = s; }
    // 中の開口: 縦線と横線で囲まれた所。いちばん大きいもの
    const inn = cols.filter((v) => v.x > a.x + 1 && v.x < b.x - 1 && v.y0 > y0 + 2 && v.y1 < y1 - 2 && v.h > 6); let open = null;
    for (const p of inn) for (const q of inn) { const w = q.x - p.x, o = Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0); if (w < 5 || o < 8 || o < Math.max(p.h, q.h) * 0.6) continue; const z0 = Math.min(p.y0, q.y0), z1 = Math.max(p.y1, q.y1); if (![z0, z1].some((z) => rows.some((r) => r.x1 > p.x + w * 0.3 && r.x0 < q.x - w * 0.3 && Math.abs(r.y - z) < 5))) continue; if (!open || w * (z1 - z0) > open.w * (open.y1 - open.y0)) open = { x0: p.x, x1: q.x, w, y0: z0, y1: z1 }; }
    out.push({ x0: a.x, x1: b.x, y0, y1, W, H, screw, open, lip });
  }
  return out;
}
// 図の集まり cl（tidy.js の { b, es }）から、錠を読み取る。[{ q 寸法, x, y, tip, dir, cl その錠の図 }]
function lockRead(cl) {
  const es = cl.flatMap((c) => c.es), R = { cols: readCols(es), rows: readRows(es), round: readRound(es) }, n2 = (v) => Math.round(v * 20) / 20, out = [];
  const plates = readPlates(R), cand = [];
  for (const B of readBodies(R)) {
    const near = es.filter((e) => { const b = tidyBox(e); return b.y0 > B.y - 2 && b.y1 < B.y + B.H + 2 && (b.x0 - B.tip) * B.dir > -70 && (b.x1 - B.tip) * B.dir > -70 && (b.x0 - B.back) * B.dir < 20 && (b.x1 - B.back) * B.dir < 20; });
    const A = readAxes(B, near); if (!A) continue; const bs = Math.abs(A.x - B.tip); if (bs < 18 || bs > 200) continue;
    const bolts = readBolts(B, near, A.main), mid = B.y + B.H / 2, ps = plates.filter((p) => (B.tip - p.x1) * B.dir > 2 && (B.tip - p.x0) * B.dir > 2 && Math.abs(B.tip - (p.x0 + p.x1) / 2) < 900).map((p) => ({ ...p, far: Math.abs(B.tip - (p.x0 + p.x1) / 2) }));
    const front = ps.filter((p) => !p.lip && p.W < 55 && Math.abs(p.H - B.H) < 1.5 && Math.abs((p.y0 + p.y1) / 2 - mid) < 1.5).sort((a, b) => (b.screw ? 1 : 0) - (a.screw ? 1 : 0) || Math.round(a.far / 40) - Math.round(b.far / 40) || b.W - a.W)[0] || null;
    if (!front && !bolts.length) continue;   // 錠の本体ではない（取っ手・リーダーなど）
    const inF = (p) => front && p.x0 > front.x0 - 1 && p.x1 < front.x1 + 1, strike = ps.filter((p) => !inF(p) && p.H < B.H * 1.4 && p.open && Math.abs((p.y0 + p.y1) / 2 - mid) < B.H * 0.4 && !(front && Math.abs(p.H - B.H) < 1.5)).sort((a, b) => (b.screw ? 1 : 0) + (b.open ? 1 : 0) - (a.screw ? 1 : 0) - (a.open ? 1 : 0) || Math.round(a.far / 60) - Math.round(b.far / 60) || b.W * b.H - a.W * a.H)[0] || null;
    cand.push({ B, A, bolts, near, front, strike, bs, sc: B.sc + (front ? 4 : 0) + (strike ? 2 : 0) + bolts.length * 2 + A.main.length * 2 });
  }
  for (const v of cand.sort((a, b) => b.sc - a.sc)) {
    const { B, A, front, strike } = v; if (out.some((o) => B.y < o.y + o.q.front.H && o.y < B.y + B.H && Math.min(B.tip, B.back) < Math.max(o.tip, o.back) && Math.min(o.tip, o.back) < Math.max(B.tip, B.back))) continue;   // 同じ錠の別の読み方
    const q = { read: true, bs: n2(v.bs), back: n2(Math.abs(B.back - A.x)), front: { W: front ? n2(front.W) : null, H: n2(B.H), T: n2(B.T) }, case: { y0: n2(B.c0 - B.y), y1: n2(B.c1 - B.y), t: null }, main: A.main, holes: A.holes, rings: A.rings, bolts: v.bolts, screw: front?.screw ? [front.screw.off, front.screw.d] : null, strike: null };
    if (strike) { const p = strike, ax = p.screw ? p.screw.x : (p.x0 + p.x1) / 2, o = p.open; q.strike = { down: n2(B.y + B.H - p.y1), H: n2(p.H), l: n2(ax - p.x0), r: n2(p.x1 - ax), screw: p.screw ? [p.screw.off, p.screw.d] : null, box: o ? [n2(o.y1 - o.y0), n2(o.w), null] : null }; }
    out.push({ q, x: A.x, y: B.y, tip: B.tip, dir: B.dir, back: B.back, front, strike });
  }
  return out;
}

// ---------- 読み取った錠を、テンプレートの錠と同じように使う ----------
// 錠ケースのレイヤーなら { id, layer, lock }。読み取った錠は、寸法をレイヤーに持っている（l.lk）
const lockTplOf = (l) => (l.lk ? { id: 'read:' + l.id, layer: l.name, lock: l.lk, read: true } : CASE_TPL.find((c) => l.name === c.layer || l.name.startsWith(c.layer + ' (')));
// 読み取った錠が、図面の今どこにあるか（動かした・左右を反転したあとも）。円の並びと外形で探す。返り値 { best, q 左右を今の向きに直した寸法 }
function readFind(ents, q) {
  let hit = null; const edges = caseEdges(ents);
  for (const dir of [1, -1]) {
    const { best } = caseMatch(ents, q, CASE_MY_TOL, edges, q.rings.map(([dx, y, r]) => ({ x: dx * dir, y, r }))); if (!best) continue;
    const v = best.n * 4 + best.fit + (best.tip !== undefined && Math.sign(best.x - best.tip) === dir ? 3 : 0); if (!hit || v > hit.v) hit = { v, best, dir };
  }
  if (!hit) return { best: null, q };
  const turn = (m) => (m.dx ? { ...m, dx: m.dx * hit.dir } : m), k = q.strike;
  if (hit.best.tip === undefined || Math.sign(hit.best.x - hit.best.tip) !== hit.dir) hit.best.tip = hit.best.x - q.bs * hit.dir;
  return { best: hit.best, q: { ...q, main: q.main.map(turn), holes: q.holes.map(turn), strike: k && hit.dir !== q.dir ? { ...k, l: k.r, r: k.l } : k } };
}
// 読み取った寸法 q と、テンプレートの寸法 t が同じ錠といえるか（h = テンプレートを当てた結果。穴が全部合っていれば、読み取りの役目違いは見ない）
function readSame(t, q, h) {
  const near = (a, b, d) => a == null || b == null || Math.abs(a - b) <= d, ax = (l, re) => l.main.find((m) => re.test(m.label || 'シリンダー'))?.y;
  return near(t.front.H, q.front.H, 1) && near(t.front.W, q.front.W, 1) && (t.sets || [[t.bs]]).some((v) => near(v[0], q.bs, 1)) && (h.best.n === h.of || [/シリンダー/, /ハンドル|ノブ/].every((re) => near(ax(t, re), ax(q, re), 1.5))) && (h.best.st || !q.strike || near(t.strike?.H, q.strike.H, 1));
}
// 錠の本体・フロント・ストライクの図だけを取り出す（つまみ・取っ手・断面などは入れない）。[{ b, es }]
function readParts(r, cl) {
  const { q, tip, dir, y } = r, u = (x) => (x - tip) * dir, edge = (p) => Math.max(u(p.x0), u(p.x1)), room = Math.max(...[r.front, r.strike].filter(Boolean).map(edge), -90);   // room = 隣の図の端
  const lo = Math.max(room + 1, -Math.max(8, ...q.bolts.map((b) => b.out + 4))), hi = q.bs + Math.max(q.back, ...q.main.map((m) => (m.dia || m.d || 0) / 2)) + 14, xs = [tip + lo * dir, tip + hi * dir];
  const boxes = [{ x0: Math.min(...xs), x1: Math.max(...xs), y0: y - 3, y1: y + q.front.H + 3 }, ...[r.front, r.strike].filter(Boolean).map((p) => ({ x0: p.x0 - 1, x1: p.x1 + 1, y0: p.y0 - 1, y1: p.y1 + 1 }))], used = new Set();
  return boxes.map((k) => { const es = cl.flatMap((c) => c.es).filter((e) => { const b = tidyBox(e); return !used.has(e) && b.x0 > k.x0 && b.x1 < k.x1 && b.y0 > k.y0 && b.y1 < k.y1; }); es.forEach((e) => used.add(e)); return { b: es.length ? tidyUnion(es.map(tidyBox)) : k, es }; }).filter((c) => c.es.length);
}
const readAll = (q) => [...q.main, ...q.holes];
// 穴の役目を選び直す。lab[i] = 'シリンダー'・'ハンドル'・'穴'（readAll の並び）。軸の穴が 1 つもなくなるときは変えない
function readLabel(q, lab) {
  const all = readAll(q).map((m, i) => ({ ...m, label: lab[i] || m.label })), main = all.filter((m) => m.label !== '穴').sort((a, b) => b.y - a.y);
  return main.length ? { ...q, main, holes: all.filter((m) => m.label === '穴') } : q;
}
// パネルに出す読み取り結果（読み取れなかった所は「—」）
function readText(q) {
  const n = (v) => (v == null ? '—' : fmtNum(v, 1)), k = q.strike;
  return `バックセット ${n(q.bs)}・フロント ${n(q.front.W)}×${n(q.front.H)}・ケースの高さ ${n(q.case.y1 - q.case.y0)}・ストライク ${k ? `${n(k.l + k.r)}×${n(k.H)}` : '—'}`;
}
