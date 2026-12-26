'use strict';
// ============================================================
// かんたんキレイ（取り込んだ DXF の整理）
//   形だけを見て分類する（DXF の寸法・レイヤー情報には頼らない）
//   dup   : 重なった線・長さ 0 の線            → 削除
//   join  : 一直線の細切れ                     → 1 本につなぐ
//   text  : 文字                               → 「整理_文字」レイヤー（非表示）か削除
//   aux   : 図形から飛び出した線（寸法線・引出線・中心線）と小さな矢印
//   hatch : 等間隔の斜線
//   table : 罫線と文字でできた表
// ============================================================
const TIDY_CATS = [
  { id: 'dup', level: 1, label: '重なった線・長さ0の線を消す', color: '#e03131' },
  { id: 'join', level: 1, label: '一直線の細切れを1本につなぐ', color: '#2f9e44' },
  { id: 'text', level: 2, label: '文字', color: '#ae3ec9', layer: '整理_文字' },
  { id: 'aux', level: 2, label: '寸法線・引出線・矢印', color: '#f08c00', layer: '整理_寸法線など' },
  { id: 'center', level: 3, label: '中心線（位置合わせの目印に残すなら外す）', color: '#0b7285', layer: '整理_中心線' },
  { id: 'hatch', level: 3, label: 'ハッチング（等間隔の斜線）', color: '#1c7ed6', layer: '整理_ハッチング' },
  { id: 'table', level: 3, label: '表（罫線と中の文字）', color: '#0c8599', layer: '整理_表' },
];

// ids: 対象の図形 id（省略で図面全体）
function tidyAnalyze(ids) {
  const res = { dup: [], join: [], text: [], aux: [], center: [], hatch: [], table: [] };
  // 拘束・ハッチングに使われている図形は触らない
  const prot = new Set();
  for (const id in doc.cons) for (const e of conEnts(doc.cons[id])) prot.add(e);
  for (const id in doc.ents) { const e = doc.ents[id]; if (e.type === 'hatch') for (const x of hatchEnts(e)) prot.add(x); }
  const scope = (ids || Object.keys(doc.ents)).map((id) => doc.ents[id])
    .filter((e) => e && !e.cons && !prot.has(e.id) && entEditable(e) && !entLayer(e).frame && e.type !== 'hatch' && !isKt(e));
  if (!scope.length) return res;
  const geoAll = Object.values(doc.ents).filter((e) => !e.cons && entVisible(e) && (e.type === 'line' || e.type === 'arc' || e.type === 'circle'));

  // 許容誤差: 図面の大きさから
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const e of scope) for (const p of entSamples(e, 4)) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  const diag = Math.hypot(x1 - x0, y1 - y0) || 1;
  const tol = Math.max(1e-4, diag * 2e-6);
  const K = (p) => Math.round(p.x / tol) + ',' + Math.round(p.y / tol);
  const ends = (e) => (e.type === 'line' || e.type === 'arc') ? [PT(e.a), PT(e.b)] : [];

  // ---- 1. 長さ 0・重なり ----
  const dup = new Set();
  const seen = new Map();
  for (const e of scope) {
    let key = null;
    if (e.type === 'line') {
      const a = PT(e.a), b = PT(e.b);
      if (G.dist(a, b) < tol) { dup.add(e.id); continue; }
      const ka = K(a), kb = K(b); key = 'L' + (ka < kb ? ka + '|' + kb : kb + '|' + ka);
    } else if (e.type === 'circle') key = 'C' + K(PT(e.c)) + '|' + Math.round(e.r / tol);
    else if (e.type === 'arc') { const a = PT(e.a), b = PT(e.b); if (G.dist(a, b) < tol) { dup.add(e.id); continue; } key = 'A' + K(PT(e.c)) + '|' + K(a) + '|' + K(b); }
    if (!key) continue;
    if (seen.has(key)) dup.add(e.id); else seen.set(key, e.id);
  }
  res.dup = [...dup];
  const live = scope.filter((e) => !dup.has(e.id));

  // ---- 2. 一直線の細切れ（同じレイヤー・同じ直線上で重なる・接する線分）----
  const groups = new Map();
  for (const e of live) {
    if (e.type !== 'line') continue;
    const a = PT(e.a), b = PT(e.b);
    let u = G.norm(G.sub(b, a)); if (u.x < -1e-12 || (Math.abs(u.x) < 1e-12 && u.y < 0)) u = G.mul(u, -1);
    const n = G.perp(u), off = G.dot(a, n);
    const key = e.layer + '|' + Math.round(Math.atan2(u.y, u.x) * 1e5) + '|' + Math.round(off / (tol * 10));
    if (!groups.has(key)) groups.set(key, { u, items: [] });
    const g = groups.get(key);
    const ta = G.dot(a, g.u), tb = G.dot(b, g.u);
    g.items.push({ e, t0: Math.min(ta, tb), t1: Math.max(ta, tb), p0: ta <= tb ? a : b, p1: ta <= tb ? b : a });
  }
  for (const g of groups.values()) {
    if (g.items.length < 2) continue;
    g.items.sort((p, q) => p.t0 - q.t0);
    let cur = null;
    const flush = () => { if (cur && cur.ids.length > 1) res.join.push(cur); };
    for (const it of g.items) {
      if (cur && it.t0 <= cur.t1 + tol) {
        cur.ids.push(it.e.id);
        if (it.t1 > cur.t1) { cur.t1 = it.t1; cur.p1 = it.p1; }
      } else { flush(); cur = { ids: [it.e.id], t1: it.t1, p0: it.p0, p1: it.p1, layer: it.e.layer }; }
    }
    flush();
  }

  // ---- 3. 文字 ----
  const texts = live.filter((e) => e.type === 'text');

  // ---- 端点のつながり（T 字に当たっているのも「つながり」と数える）----
  const cell = Math.max(diag / 80, tol * 10);
  const grid = new Map();
  const gk = (i, j) => i + ',' + j;
  for (const e of geoAll) {
    const s = entSamples(e, 24); let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
    for (const p of s) { bx0 = Math.min(bx0, p.x); by0 = Math.min(by0, p.y); bx1 = Math.max(bx1, p.x); by1 = Math.max(by1, p.y); }
    if (e.type === 'circle') { const c = PT(e.c); bx0 = c.x - e.r; bx1 = c.x + e.r; by0 = c.y - e.r; by1 = c.y + e.r; }
    for (let i = Math.floor((bx0 - tol) / cell); i <= Math.floor((bx1 + tol) / cell); i++) {
      for (let j = Math.floor((by0 - tol) / cell); j <= Math.floor((by1 + tol) / cell); j++) {
        const k = gk(i, j); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(e);
      }
    }
  }
  // p が e の途中（端点以外）にあるか
  const onInterior = (p, e) => {
    if (e.type === 'line') {
      const a = PT(e.a), b = PT(e.b);
      if (G.dist(p, a) < tol || G.dist(p, b) < tol) return false;
      return G.dist(p, segFoot(p, a, b)) < tol;
    }
    const c = PT(e.c), r = radius(e);
    if (Math.abs(G.dist(p, c) - r) > tol) return false;
    if (e.type === 'circle') return true;
    const { a0, sweep } = arcInfo(e);
    const t = G.wrap2pi(G.ang(G.sub(p, c)) - a0);
    return t > tol / r && t < sweep - tol / r;
  };
  const hostsAt = (p) => {
    const out = [];
    for (const e of grid.get(gk(Math.floor(p.x / cell), Math.floor(p.y / cell))) || []) if (onInterior(p, e)) out.push(e);
    return out;
  };

  // ---- 4. ハッチング: 同じ向き（水平・垂直以外）の線が等間隔に 3 本以上、両端とも何かに当たっている ----
  const endCount = new Map();
  for (const e of geoAll) for (const p of ends(e)) { const k = K(p); endCount.set(k, (endCount.get(k) || 0) + 1); }
  const touches = (p) => (endCount.get(K(p)) || 0) > 1 || hostsAt(p).length > 0;
  const hatch = new Set();
  const byAng = new Map();
  for (const e of live) {
    if (e.type !== 'line') continue;
    const a = PT(e.a), b = PT(e.b);
    let ang = G.ang(G.sub(b, a)); if (ang < 0) ang += Math.PI; if (ang >= Math.PI - 1e-9) ang -= Math.PI;
    const deg = ang * 180 / Math.PI;
    if (Math.min(Math.abs(deg), Math.abs(deg - 90), Math.abs(deg - 180)) < 1) continue;
    const k = Math.round(deg * 5);
    if (!byAng.has(k)) byAng.set(k, []);
    byAng.get(k).push({ e, n: G.perp(G.polar(1, ang)), a, b });
  }
  for (const arr of byAng.values()) {
    if (arr.length < 3) continue;
    const cand = arr.filter((x) => touches(x.a) && touches(x.b));
    if (cand.length < 3) continue;
    for (const x of cand) {
      x.o = G.dot(x.a, x.n);
      const u = { x: x.n.y, y: -x.n.x }, ta = G.dot(x.a, u), tb = G.dot(x.b, u);
      x.t0 = Math.min(ta, tb); x.t1 = Math.max(ta, tb);
    }
    cand.sort((p, q) => p.o - q.o);
    // すぐ隣に並ぶ線だけを比べる。離れた所や隣り合う所に、間隔や位置の違うハッチがあっても混ざらない
    const near = (i, dir) => {
      const out = [], x = cand[i];
      for (let j = i + dir; j >= 0 && j < cand.length && out.length < 6; j += dir) {
        const y = cand[j], d = Math.abs(y.o - x.o);
        if (d < tol * 5) continue;   // 同じ直線上（途中で切れている斜線）
        if (Math.max(x.t0, y.t0) - Math.min(x.t1, y.t1) < d) out.push({ y, d });
      }
      return out;
    };
    for (let i = 1; i < cand.length - 1; i++) {
      const lo = near(i, -1), hi = near(i, 1);
      lo.forEach((p, m) => hi.forEach((q, n) => {
        // 線の長さより間がずっと広いものは、離れた所の面取りなど（ハッチではない）
        const len = Math.max(...[p.y, cand[i], q.y].map((x) => x.t1 - x.t0));
        if (Math.max(p.d, q.d) > len * 1.2) return;
        // いちばん近い線どうしは 15%、それより先はぴったりのときだけ等間隔とみなす
        if (Math.abs(p.d - q.d) <= Math.max(tol * 5, Math.min(p.d, q.d) * (m + n ? 0.01 : 0.15))) for (const x of [p.y, cand[i], q.y]) hatch.add(x.e.id);
      }));
    }
  }
  res.hatch = [...hatch];

  // ---- 小さな閉じた形（塗りの矢印の三角）: 短い線だけ・4 本以下・閉じている ----
  const th = texts.length ? texts.map((t) => t.h).sort((a, b) => a - b)[texts.length >> 1] : 0;
  const tiny = Math.max(diag * 0.008, th * 1.6);
  const arrows = new Set();
  const shorts = live.filter((e) => e.type === 'line' && !hatch.has(e.id) && G.dist(PT(e.a), PT(e.b)) < tiny);
  for (const c of tidyComponents(shorts, K, () => [])) {
    if (c.length < 2 || c.length > 4) continue;
    const pts = c.flatMap(ends), keys = new Set(pts.map(K));
    if (keys.size > c.length) continue;   // 閉じていない
    const w = Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x)), h = Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y));
    if (Math.max(w, h) < tiny) for (const e of c) arrows.add(e.id);
  }
  const gone = (id) => dup.has(id) || hatch.has(id) || arrows.has(id);

  // ---- 5. 飛び出した線を端から刈り取る（寸法線・引出線・中心線）----
  const alive = new Set(live.filter((e) => (e.type === 'line' || e.type === 'arc') && !gone(e.id)).map((e) => e.id));
  const deg = new Map();       // 端点ごとの「つながり」の数
  const hosted = new Map();    // 図形 id → その途中に当たっている端点
  const addDeg = (k, n) => deg.set(k, (deg.get(k) || 0) + n);
  for (const e of geoAll) {
    if (gone(e.id)) continue;
    for (const p of ends(e)) addDeg(K(p), 1);
  }
  for (const e of geoAll) {
    if (gone(e.id)) continue;
    for (const p of ends(e)) {
      for (const h of hostsAt(p)) {
        if (gone(h.id)) continue;
        addDeg(K(p), 2);
        if (!hosted.has(h.id)) hosted.set(h.id, []);
        hosted.get(h.id).push(K(p));
      }
    }
  }
  const aux = new Set(arrows);
  const queue = [...alive];
  const freeEnd = (e) => ends(e).some((p) => (deg.get(K(p)) || 0) <= 1);
  while (queue.length) {
    const id = queue.pop();
    if (!alive.has(id)) continue;
    const e = doc.ents[id];
    if (!freeEnd(e)) continue;
    alive.delete(id); aux.add(id);
    const touched = [];
    for (const p of ends(e)) { const k = K(p); addDeg(k, -1); touched.push(k); }
    for (const k of hosted.get(id) || []) { addDeg(k, -2); touched.push(k); }
    // 影響を受けた端点を持つ図形をもう一度調べる
    for (const k of touched) {
      const [i, j] = k.split(',').map(Number);
      const p = { x: i * tol, y: j * tol };
      for (const h of grid.get(gk(Math.floor(p.x / cell), Math.floor(p.y / cell))) || []) {
        if (alive.has(h.id) && ends(h).some((q) => K(q) === k)) queue.push(h.id);
      }
    }
  }
  // 残った小さなまとまり（線だけ・4 本以下）も矢印とみなす
  const comps = tidyComponents([...alive].map((id) => doc.ents[id]), K, hostsAt);
  for (const c of comps) {
    if (c.length > 4 || c.some((e) => e.type !== 'line')) continue;
    const pts = c.flatMap(ends);
    const w = Math.max(...pts.map((p) => p.x)) - Math.min(...pts.map((p) => p.x)), h = Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y));
    if (Math.max(w, h) < tiny) for (const e of c) { alive.delete(e.id); aux.add(e.id); }
  }

  // ---- 6. 表: 水平・垂直の線だけでできていて、横いっぱいの罫線が 3 本以上、中に文字がたくさん ----
  const table = new Set(), tableText = new Set();
  for (const c of tidyComponents([...alive].map((id) => doc.ents[id]), K, hostsAt)) {
    if (c.length < 6 || c.some((e) => e.type !== 'line')) continue;
    const H = [], V = [];
    let ok = true;
    for (const e of c) {
      const a = PT(e.a), b = PT(e.b);
      if (Math.abs(a.y - b.y) < tol) H.push({ y: a.y, t0: Math.min(a.x, b.x), t1: Math.max(a.x, b.x) });
      else if (Math.abs(a.x - b.x) < tol) V.push({ y: a.x, t0: Math.min(a.y, b.y), t1: Math.max(a.y, b.y) });
      else { ok = false; break; }
    }
    if (!ok) continue;
    const bx0 = Math.min(...H.map((s) => s.t0), ...V.map((s) => s.y)), bx1 = Math.max(...H.map((s) => s.t1), ...V.map((s) => s.y));
    const by0 = Math.min(...V.map((s) => s.t0), ...H.map((s) => s.y)), by1 = Math.max(...V.map((s) => s.t1), ...H.map((s) => s.y));
    const fullRows = coverCount(H, bx1 - bx0, tol), fullCols = coverCount(V, by1 - by0, tol);
    const rows = new Set(H.map((s) => Math.round(s.y / tol))).size, cols = new Set(V.map((s) => Math.round(s.y / tol))).size;
    const inner = texts.filter((t) => { const p = PT(t.p); return p.x > bx0 - tol && p.x < bx1 + tol && p.y > by0 - tol && p.y < by1 + tol; });
    if (fullRows >= 3 && fullCols >= 2 && inner.length >= 6 && inner.length >= (rows + cols) * 0.6) {
      for (const e of c) table.add(e.id);
      for (const t of inner) tableText.add(t.id);
    }
  }
  res.table = [...table, ...tableText];
  res.aux = [...aux].filter((id) => !table.has(id));
  // 中心線: 中心線のレイヤー（AM_7・CENTER など）か、円・円弧の中心を通り抜ける線
  const ctrs = geoAll.filter((e) => e.type === 'circle' || e.type === 'arc').map((e) => ({ c: PT(e.c), r: radius(e) }));
  const ctol = Math.max(tol * 20, 0.02);
  const isCenter = (e) => {
    if (e.type !== 'line') return false;
    if (/(^|:)(AM_7|CENTER|CEN|CL)$|中心/i.test(entLayer(e).name)) return true;
    const a = PT(e.a), b = PT(e.b);
    return ctrs.some(({ c, r }) => r > ctol && G.dist(c, segFoot(c, a, b)) < ctol && G.dist(a, c) > r * 0.5 && G.dist(b, c) > r * 0.5);
  };
  res.center = res.aux.filter((id) => isCenter(doc.ents[id]));
  const cset = new Set(res.center);
  res.aux = res.aux.filter((id) => !cset.has(id));
  res.text = texts.filter((t) => !tableText.has(t.id)).map((t) => t.id);
  // 寸法線などに入った線は「つなぐ」対象から外す
  const moved = new Set([...res.aux, ...res.center, ...res.hatch, ...table]);
  res.join = res.join.filter((j) => !j.ids.some((id) => moved.has(id)));
  return res;
}

// 線分への最近点
function segFoot(p, a, b) {
  const d = G.sub(b, a), L2 = G.dot(d, d);
  if (L2 < 1e-24) return a;
  const t = Math.max(0, Math.min(1, G.dot(G.sub(p, a), d) / L2));
  return G.add(a, G.mul(d, t));
}
// 同じ高さの線分を合わせて、全長 len をほぼ覆う段の数
function coverCount(segs, len, tol) {
  const by = new Map();
  for (const s of segs) { const k = Math.round(s.y / tol); if (!by.has(k)) by.set(k, []); by.get(k).push(s); }
  let n = 0;
  for (const arr of by.values()) {
    arr.sort((p, q) => p.t0 - q.t0);
    let cov = 0, cur = null;
    for (const s of arr) {
      if (cur && s.t0 <= cur.t1 + tol) cur.t1 = Math.max(cur.t1, s.t1);
      else { if (cur) cov += cur.t1 - cur.t0; cur = { t0: s.t0, t1: s.t1 }; }
    }
    if (cur) cov += cur.t1 - cur.t0;
    if (cov >= len * 0.95) n++;
  }
  return n;
}
// つながった図形のまとまり（端点の一致と T 字）
function tidyComponents(list, K, hostsAt) {
  const idx = new Map(list.map((e, i) => [e.id, i]));
  const par = list.map((_, i) => i);
  const find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
  const uni = (i, j) => { i = find(i); j = find(j); if (i !== j) par[i] = j; };
  const at = new Map();
  list.forEach((e, i) => {
    for (const p of (e.type === 'line' || e.type === 'arc') ? [PT(e.a), PT(e.b)] : []) {
      const k = K(p);
      if (at.has(k)) uni(i, at.get(k)); else at.set(k, i);
      for (const h of hostsAt(p)) if (idx.has(h.id)) uni(i, idx.get(h.id));
    }
  });
  const m = new Map();
  list.forEach((e, i) => { const r = find(i); if (!m.has(r)) m.set(r, []); m.get(r).push(e); });
  return [...m.values()];
}

// ---------- 図ごとのまとまり（ストライク・フロント・ケースなど）----------
//   囲みの重なる線を 1 つの図とみなし、横に並んだ図が 2 つ以上あれば、上下をそろえたまま左右だけ別々に動く組にする
const TIDY_ROW_H = 50, TIDY_HOLE_GAP = 18;
// any: もうまとめてある図や、1 つしかない図も返す（錠ケースを探すとき）
function tidyBlocks(res, ids, any) {
  const skip = new Set(['text', 'aux', 'center', 'hatch', 'table', 'dup'].flatMap((k) => res[k]));
  const held = new Set(); for (const id in doc.cons) { const c = doc.cons[id]; for (const p of conPts(c)) held.add(p); for (const x of conEnts(c)) for (const p of entPts(doc.ents[x])) held.add(p); }
  const mine = (ids || Object.keys(doc.ents)).map((id) => doc.ents[id]).filter((e) => e && e.type !== 'hatch' && !isKt(e) && !e.cons && !entLayer(e).frame && !entLayer(e).locked && (any || entPts(e).every((p) => p !== 'O' && !doc.pts[p].bk && !doc.pts[p].fixed && !held.has(p))));
  const pre = (e) => { const n = entLayer(e).name, i = n.indexOf(':'); return i > 0 ? n.slice(0, i) : ''; };
  const out = [];
  for (const key of new Set(mine.map(pre))) {   // 重ねた図面（「AU:…」のレイヤー）は図面ごと
    const list = mine.filter((e) => pre(e) === key), body = list.filter((e) => isGeo(e) && entVisible(e) && !skip.has(e.id));
    let items = body.map((e) => ({ e, b: tidyBox(e) }));
    const row = (g) => {
      const L = g.filter((c) => !c.holes && c.b.y1 - c.b.y0 >= TIDY_ROW_H), H = (c) => c.b.y1 - c.b.y0;
      const near = (a, c) => Math.min(a.b.y1, c.b.y1) - Math.max(a.b.y0, c.b.y0) >= Math.min(H(a), H(c)) * 0.7;
      return L.map((a) => L.filter((c) => near(a, c))).sort((p, q) => q.length - p.length || Math.max(...q.map(H)) - Math.max(...p.map(H)))[0] || [];
    };
    let cl = tidyClusters(items), r = row(cl);
    if (r.length < 2 && items.length) {   // 図枠など、全体を囲む線があれば除いてやり直す
      const all = tidyUnion(items.map((i) => i.b)), t = 0.02 * Math.max(all.x1 - all.x0, all.y1 - all.y0), w = all.x1 - all.x0, h = all.y1 - all.y0;
      const rim = (b) => (b.x1 - b.x0 > w * 0.9 && (b.y1 < all.y0 + t || b.y0 > all.y1 - t)) || (b.y1 - b.y0 > h * 0.9 && (b.x1 < all.x0 + t || b.x0 > all.x1 - t));
      items = items.filter((i) => i.e.type !== 'line' || !rim(i.b)); cl = tidyClusters(items); r = row(cl);
    }
    if (r.length >= 2 || (any && cl.length)) out.push({ key, cl, row: r, rest: list.filter((e) => !items.some((i) => i.e === e)) });
  }
  return out;
}
const tidyUnion = (l) => ({ x0: Math.min(...l.map((b) => b.x0)), y0: Math.min(...l.map((b) => b.y0)), x1: Math.max(...l.map((b) => b.x1)), y1: Math.max(...l.map((b) => b.y1)) });
function tidyBox(e) {
  if (e.type === 'circle') { const c = PT(e.c); return { x0: c.x - e.r, y0: c.y - e.r, x1: c.x + e.r, y1: c.y + e.r }; }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of entSamples(e, 24)) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  return { x0, y0, x1, y1 };
}
const tidyGap = (a, b) => Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1, 0);
function tidyClusters(items) {
  const cl = [], add = (c, gap, same) => {   // 重なる相手を取り込みながら 1 つにする
    for (let i = 0; i < cl.length; i++) if (same(c, cl[i]) && tidyGap(c.b, cl[i].b) <= gap) { const o = cl.splice(i, 1)[0]; c = { b: tidyUnion([c.b, o.b]), es: c.es.concat(o.es), holes: c.holes && o.holes }; i = -1; }
    cl.push(c);
  };
  for (const { e, b } of items) add({ b, es: [e], holes: e.type === 'circle' }, 0.01, () => true);
  for (const c of cl.filter((x) => x.holes)) { const i = cl.indexOf(c); if (i >= 0) { cl.splice(i, 1); add(c, TIDY_HOLE_GAP, (p, q) => p.holes && q.holes); } }   // 穴だけの図（扉の加工穴）は、近い穴どうしで 1 つ
  return cl;
}
function tidyApplyBlocks(list) {
  let n = 0;
  for (const { cl, row, rest } of list) {
    const main = nid('b');
    for (const c of cl) { c.g = { bk: nid('b'), row: row.includes(c) ? main : nid('b') }; for (const e of c.es) if (doc.ents[e.id]) for (const p of entPts(e)) Object.assign(PT(p), c.g); }
    // 残した中心線・隠した寸法線や文字は、近い図に付ける（図をまたぐ横の線は、両端をそれぞれの図に付ける）
    const to = (q) => { let b = null, d = 40; for (const c of cl) { const k = tidyGap(c.b, { x0: q.x, x1: q.x, y0: q.y, y1: q.y }); if (k < d) { d = k; b = c; } } return b && b.g; };
    const set = (p, g) => { if (g && !PT(p).bk) Object.assign(PT(p), g); };
    for (const e of rest) {
      if (!doc.ents[e.id]) continue; const b = tidyBox(e), ps = entPts(e);
      if (e.type === 'text') { const g = to(PT(e.p)), c = g && cl.find((x) => x.g === g), a = c && c.es.find((x) => doc.ents[x.id]); if (a && !PT(e.p).follow) { const f = entPts(a)[0]; Object.assign(PT(e.p), { follow: f, fx: PT(e.p).x - PT(f).x, fy: PT(e.p).y - PT(f).y }); } }
      else if (e.type === 'line' && b.x1 - b.x0 > b.y1 - b.y0) for (const p of ps) set(p, to(PT(p)));
      else { const g = to({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }); for (const p of ps) set(p, g); }
    }
    n += row.length;
  }
  return n;
}

// ---------- 錠ケースを 1 つずつのレイヤーに ----------
// 図の集まり（tidyBlocks の any）から、フロントまで大きさの合う錠ケースを探す。{ t, list: 候補, x, y, tip, cl: その錠の図, src }
//   その錠の図 = ケース（フロントの横の図も）と、扉の先端の側に並んだフロント・ストライクの図
function tidyLocks(blocks) {
  const out = [];
  for (const src of blocks) {
    let left = src.cl.map((c) => ({ ...c, es: c.es.filter((e) => doc.ents[e.id] && !lockTplOf(entLayer(e))) })).filter((c) => c.es.length); const mine = [], every = left;
    for (let i = 0; i < 6 && left.length; i++) {
      const list = caseGuess(left.flatMap((c) => c.es)).filter((h) => h.best.fit >= 5); if (!list.length) break;
      const { t, best: { x, y, tip } } = list[0], q = t.lock, at = { x0: Math.min(tip, x), x1: Math.max(tip, x), y0: y + 1, y1: y + q.front.H - 1 };
      const cl = left.filter((c) => tidyGap(c.b, at) <= 0); if (!cl.length) break;
      left = left.filter((c) => !cl.includes(c)); mine.push({ t, list, x, y, tip, cl, src, dir: Math.sign(x - tip) || 1 });
    }
    // テンプレートにない錠: 線から寸法を読み取る。同じ所にテンプレートの錠が当たっていても、寸法が違えば読み取った方を使う
    let reads = []; try { reads = lockRead(every); } catch (e) { console.error(e); }
    if (reads.some((r) => r.front)) reads = reads.filter((r) => r.front);   // フロントの正面図まで見つかったものを優先
    const over = (m, r) => Math.min(m.y + m.t.lock.front.H, r.y + r.q.front.H) > Math.max(m.y, r.y) && Math.min(Math.max(m.tip, m.x), Math.max(r.tip, r.x)) > Math.max(Math.min(m.tip, m.x), Math.min(r.tip, r.x));
    for (const r of reads) {
      r.q.dir = r.dir; const cl = readParts(r, every), gone = new Set(cl.flatMap((c) => c.es)), cut = (l) => l.map((c) => ({ ...c, es: c.es.filter((e) => !gone.has(e)) })).filter((c) => c.es.length); if (!cl.length) continue;
      const hits = mine.filter((m) => !m.read && over(m, r)), same = hits.find((m) => Math.abs(m.x - r.x) < 2 && Math.abs(m.y - r.y) < 2 && readSame(m.t.lock, r.q, m.list[0]));
      if (same) { same.rd = r; if (same.cl.some((c) => c.b.y1 - c.b.y0 > r.q.front.H * 1.5)) same.cl = cl; continue; }   // 図がくっついているページは、錠の図だけを取り出す
      for (const m of hits) { mine.splice(mine.indexOf(m), 1); left.push(...m.cl); }
      left = cut(left); mine.push({ t: { id: 'read', layer: '', lock: r.q }, read: true, rd: r, list: hits[0]?.list || [], x: r.x, y: r.y, tip: r.tip, cl, src, dir: r.dir, sure: !!r.front });
    }
    // 残りの図は、扉の先端の側にある、いちばん近い錠に付ける（間にほかの錠があれば、そちらのもの）
    for (const c of left) {
      const cx = (c.b.x0 + c.b.x1) / 2, cy = (c.b.y0 + c.b.y1) / 2;
      const l = mine.filter((m) => (m.tip - cx) * m.dir > 0 && cy > m.y && cy < m.y + m.t.lock.front.H && c.b.y1 - c.b.y0 < m.t.lock.front.H * 1.3).sort((a, b) => Math.abs(a.tip - cx) - Math.abs(b.tip - cx))[0];
      if (l && !l.read && Math.abs(l.tip - cx) < 600) l.cl.push(c);
    }
    out.push(...mine);
  }
  return out;
}
// 錠ごとに「MIWA LA ケース (自作)」のレイヤーへ集める（おすすめ配置・おすすめエスカは、この名前で錠を見分ける）。hideRest: 使わない図は「整理_ほかの図」へ
function tidyApplyLocks(locks, hideRest) {
  const names = [];
  for (const l of locks) {
    const read = l.t.id === 'read', nm = read ? `${(l.name || '').replace(/[:：()（）\s]+/g, ' ').trim() || '図面の錠'} ケース` : l.t.layer; let name = nm + ' (自作)'; for (let k = 2; doc.layers.some((v) => v.name === name); k++) name = `${nm} (自作 ${k})`;
    const of = l.src.key ? entLayer(l.cl[0].es[0]).aci : 7, used = doc.layers.some((v) => v.visible !== false && v.aci === of && lockTplOf(v));
    const L = layerByName(name, used ? freeLayerColor([5, 1, 6, 3, 30, 4]) : of), mine = new Set(l.cl.flatMap((c) => c.es.map((e) => e.id)));
    // 残した中心線・ハッチングなども、錠の図の中にあるものは一緒に
    for (const e of l.src.rest) if (doc.ents[e.id] && entVisible(e) && !/^整理_/.test(entLayer(e).name)) { const b = tidyBox(e); if (l.cl.some((c) => b.x0 > c.b.x0 - 15 && b.x1 < c.b.x1 + 15 && b.y0 > c.b.y0 - 15 && b.y1 < c.b.y1 + 15)) mine.add(e.id); }
    for (const id of mine) if (doc.ents[id]) doc.ents[id].layer = L.id;
    if (read) L.lk = l.t.lock;   // 読み取った寸法は、レイヤーに付けておく
    tidyCutOff(L.id); l.id = L.id; names.push(name);
  }
  if (hideRest && locks.length) {
    let R = null;
    for (const src of new Set(locks.map((l) => l.src))) for (const e of [...src.cl.flatMap((c) => c.es), ...src.rest]) {
      if (!doc.ents[e.id] || !entVisible(e) || locks.some((l) => l.id === e.layer)) continue;
      R = R || layerByName('整理_ほかの図', 8); R.visible = false; e.layer = R.id;
    }
  }
  if (locks.length) {   // 空になった元のレイヤーは消す（1 つは残す）
    const use = new Set([...Object.values(doc.ents).map((e) => e.layer), ...Object.values(doc.pts).map((p) => p.layer)]), gone = doc.layers.filter((v) => !v.frame && !v.kb && !v.locked && !use.has(v.id) && v.id !== doc.layers[0].id);
    doc.layers = doc.layers.filter((v) => !gone.includes(v)); if (!layerById(doc.curLayer) || !doc.layers.some((v) => v.id === doc.curLayer)) doc.curLayer = doc.layers[0].id;
  }
  return names;
}
// レイヤーの図形と、ほかの図形がくっついている点を切り離す（重ねるときに、錠だけを動かせるように）
function tidyCutOff(id) {
  const mine = new Set(), copy = {}; for (const e of Object.values(doc.ents)) if (e.layer === id) for (const p of entPts(e)) mine.add(p);
  const dup = (p) => copy[p] || (copy[p] = (() => { const { id: _, fixed, ...a } = PT(p); return addPt(a.x, a.y, a); })());
  const O = mine.has('O');
  for (const e of Object.values(doc.ents)) if ((e.layer === id ? O : true)) for (const k of ['a', 'b', 'c', 'p']) { const p = e[k]; if (typeof p !== 'string' || !doc.pts[p]) continue; if (e.layer === id ? p === 'O' : p !== 'O' && mine.has(p)) e[k] = dup(p); }
}

// 実行。on: { dup, join, text, ... } の有効なもの / mode: 'hide' | 'delete'
function tidyApply(res, on, mode) {
  let n = 0;
  if (on.dup) for (const id of res.dup) if (doc.ents[id]) { delete doc.ents[id]; n++; }
  for (const c of TIDY_CATS) {
    if (!c.layer || !on[c.id]) continue;
    for (const id of res[c.id]) {
      const e = doc.ents[id]; if (!e) continue;
      if (mode === 'delete') delete doc.ents[id];
      else {
        // 重ねた図面（「AU:…」のレイヤー）は「AU:整理_…」へ分ける
        const nm = entLayer(e).name, i = nm.indexOf(':');
        const lay = layerByName((i > 0 ? nm.slice(0, i + 1) : '') + c.layer, 8); lay.visible = false;
        e.layer = lay.id; delete e.kb;
      }
      n++;
    }
  }
  if (on.join) {
    for (const j of res.join) {
      if (j.ids.some((id) => !doc.ents[id])) continue;
      // 端の点は元の線の点を使い回す
      const findPt = (p) => {
        for (const id of j.ids) { const e = doc.ents[id]; for (const k of [e.a, e.b]) if (G.dist(PT(k), p) < 1e-9) return k; }
        return addPt(p.x, p.y);
      };
      const a = findPt(j.p0), b = findPt(j.p1);
      const keep = doc.curLayer; doc.curLayer = j.layer;
      for (const id of j.ids) delete doc.ents[id];
      addLine(a, b);
      doc.curLayer = keep;
      n += j.ids.length - 1;
    }
  }
  return n;
}

// ---------- ツール（パネル + 色分けのプレビュー）----------
TOOLS.tidy = () => {
  const scopeIds = [...sel].filter((k) => k[0] === 'e').map((k) => k.slice(2));
  const useSel = scopeIds.length > 0;
  const on = {}; let level = 2, mode = 'hide';
  const setLevel = (lv) => { level = lv; for (const c of TIDY_CATS) on[c.id] = c.level <= lv; };
  setLevel(2);
  let res = null, box = null, group = true, blocks = [], guess = [], locks = [], lockOn = true, restHide = true; let picks = [];   // 錠ごとの選び方 [{ x, y, kind, q, name, lab }]
  // 整理したあとに残る（見えている）図形。錠ケースらしければ、そのままカスタムテンプレートに登録できる
  const rest = () => (useSel ? scopeIds : Object.keys(doc.ents)).map((id) => doc.ents[id]).filter((e) => e && !e.cons && entLayer(e).visible !== false && !/^整理_/.test(entLayer(e).name));
  const toMy = () => { const l = rest(); setTool('select'); sel = new Set(l.map((e) => 'e:' + e.id)); growSel(); redraw(); myAddDialog(); };
  // 整理のあとで調べ直しても同じ錠と分かるように、位置で覚える。kind = テンプレートの id・'read' 図面から読み取った寸法・'' 錠ケースにしない
  const pickOf = (l) => {
    const y = l.rd ? l.rd.y : l.y; let p = picks.find((v) => Math.abs(v.x - l.x) < 3 && Math.abs(v.y - y) < 3);
    if (!p) picks.push(p = { x: l.x, y, kind: l.read && !l.sure ? '' : l.t.id, q: l.rd?.q, name: l.src.key || (/^図面\d+$/.test(fileName) ? '図面の錠' : fileName.slice(0, 40)), lab: [] }); return p;
  };
  // 読み取った錠の、名前・寸法・穴の役目
  const readHtml = (l, i, p) => (p.kind !== 'read' ? '' : `<div class="rd"><input data-nm="${i}" value="${escHtml(p.name)}" maxlength="40" aria-label="錠の名前" title="錠の名前"><span class="note">${escHtml(readText(p.q))}<br>図の線から読み取った数字です。扉に開ける穴は、加工図でも確かめてください</span>
      ${readAll(p.q).map((m, k) => ({ m, k })).filter(({ m, k }) => k < p.q.main.length || (m.d || 0) >= 10).slice(0, 5).map(({ m, k }) => `<label>${m.dia ? `角穴 ${fmtNum(m.dia)}` : `φ${fmtNum(m.d)}`}（下から ${fmtNum(m.y, 1)}）<select data-lab="${i},${k}" aria-label="穴の役目">${['シリンダー', 'ハンドル', '穴'].map((v) => `<option ${(p.lab[k] || m.label) === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>`).join('')}</div>`);
  const findCases = (s) => (typeof caseGuess === 'function' && !EMBED ? tidyLocks(tidyBlocks(res, s, true)) : []);
  const analyze = () => { const s = useSel ? scopeIds : null; blocks = []; locks = []; guess = []; try { res = tidyAnalyze(s); blocks = tidyBlocks(res, s); locks = findCases(s); if (!locks.length && typeof caseGuess === 'function' && !EMBED && !findLocks().length) guess = caseGuess(rest()).filter((h) => h.best.n >= 2); } catch (e) { console.error(e); res = null; toast('分析できませんでした: ' + e.message); } };
  const count = (id) => (res ? (id === 'join' ? res.join.reduce((s, j) => s + j.ids.length, 0) : res[id].length) : 0);
  const panel = () => {
    if (!box) { box = document.createElement('div'); box.id = 'tidy-opts'; stage.appendChild(box); }
    box.innerHTML = `<div class="ttl">かんたんキレイ <span class="scope">${useSel ? `選んだ ${scopeIds.length} 個` : '図面全体'}</span></div>
      <div class="lv">${[1, 2, 3].map((l) => `<button data-lv="${l}" class="${l === level ? 'on' : ''}">${l} ${['軽く', 'ふつう', 'しっかり'][l - 1]}</button>`).join('')}</div>
      ${TIDY_CATS.map((c) => `<label><input type="checkbox" data-cat="${c.id}" ${on[c.id] ? 'checked' : ''}><i style="background:${c.color}"></i>${c.label}<b>${count(c.id)}</b></label>`).join('')}
      <div class="mode"><label><input type="radio" name="tidy-mode" value="hide" ${mode === 'hide' ? 'checked' : ''}>隠す（「整理_…」レイヤーへ。あとで表示できる）</label>
      <label><input type="radio" name="tidy-mode" value="delete" ${mode === 'delete' ? 'checked' : ''}>削除する</label></div>
      <label class="grp" title="キレイのあと、横に並んだ図（ストライク・フロント・ケースなど）を形ごと動かせます。上下はそろったまま、左右だけ別々に動きます"><input type="checkbox" data-grp ${group && blocks.length ? 'checked' : ''} ${blocks.length ? '' : 'disabled'}><i style="background:#1d6ad6"></i>図ごとにまとめる（上下はそろえたまま、左右だけ別々に動く）<b>${blocks.reduce((s, b) => s + b.row.length, 0)}</b></label>
      ${locks.length ? `<label class="grp" title="錠ごとに 1 つのレイヤーへ集めます。そのまま「おすすめ配置」「おすすめエスカ」で比べられます"><input type="checkbox" data-lock ${lockOn ? 'checked' : ''}><i style="background:#7a3fc4"></i>錠ケースごとに 1 つのレイヤーにする（そのまま比べられる）<b>${locks.length}</b></label>
      ${lockOn ? `<div class="locks">${locks.map((l, i) => { const p = pickOf(l), op = (v, t) => `<option value="${v}" ${p.kind === v ? 'selected' : ''}>${escHtml(t)}</option>`; return `<label>${locks.length > 1 ? `${i + 1} つ目 ` : ''}<select data-kind="${i}" aria-label="錠ケースの種類">${p.q ? op('read', '図面から読み取った寸法') : ''}${l.list.slice(0, 6).map((h) => op(h.t.id, h.t.layer)).join('')}${op('', '錠ケースにしない')}</select></label>${readHtml(l, i, p)}`; }).join('')}
      <label><input type="checkbox" data-rest ${restHide ? 'checked' : ''}>比べるのに使わない図（加工図など）は隠す</label></div>` : ''}` : ''}
      <div class="btns"><button class="go">実行</button><button class="cancel">閉じる</button></div>
      ${!EMBED && !locks.length && findLocks().length ? `<div class="note" style="margin-top:8px">${findLocks().map((l) => `<b>${escHtml(l.layer)}</b>`).join('・')} を比べられます。${findLocks().length > 1 ? '' : 'もう 1 つの錠を「重ねる」（DXF）か「テンプレ」で入れると、「おすすめ配置」で重ねられます。'}</div><div class="btns">${findLocks().length > 1 ? '<button class="toplace">おすすめ配置へ</button>' : ''}<button class="my">カスタムテンプレートに登録…</button></div>` : ''}
      ${guess.length ? `<div class="note" style="margin-top:8px">穴の形から <b>${escHtml(guess[0].t.layer)}</b> らしい錠ケースです。整理が済んだら、残った図形を錠ケースとしてカスタムテンプレートに登録できます（おすすめ配置・おすすめエスカで使える形）。</div><div class="btns"><button class="my">カスタムテンプレートに登録…</button></div>` : ''}
      ${!EMBED && blocks.length && !locks.length && !guess.length && !findLocks().length ? '<div class="note">錠ケースを比べたいのに見つからないときは、1 つの錠の図（ストライク・フロント・ケース）だけを囲んで選んでから「キレイ」を押してください</div>' : ''}
      <div class="note">色の付いた線が整理されます。図形の形からの判断なので、結果を見て Ctrl+Z で戻せます</div>`;
    box.querySelectorAll('[data-lv]').forEach((b) => b.addEventListener('click', () => { setLevel(+b.dataset.lv); panel(); redraw(); }));
    box.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('change', () => { on[b.dataset.cat] = b.checked; level = 0; panel(); redraw(); }));
    box.querySelectorAll('[name="tidy-mode"]').forEach((b) => b.addEventListener('change', () => { mode = b.value; }));
    box.querySelector('[data-grp]').addEventListener('change', (ev) => { group = ev.target.checked; redraw(); });
    box.querySelector('[data-lock]')?.addEventListener('change', (ev) => { lockOn = ev.target.checked; panel(); redraw(); });
    box.querySelector('[data-rest]')?.addEventListener('change', (ev) => { restHide = ev.target.checked; });
    box.querySelectorAll('[data-kind]').forEach((b) => b.addEventListener('change', () => { pickOf(locks[+b.dataset.kind]).kind = b.value; panel(); redraw(); }));
    box.querySelectorAll('[data-nm]').forEach((b) => b.addEventListener('input', () => { pickOf(locks[+b.dataset.nm]).name = b.value; }));
    box.querySelectorAll('[data-lab]').forEach((b) => b.addEventListener('change', () => { const [i, k] = b.dataset.lab.split(',').map(Number); pickOf(locks[i]).lab[k] = b.value; }));
    box.querySelector('.toplace')?.addEventListener('click', () => setTool('place'));
    box.querySelector('.go').addEventListener('click', run);
    box.querySelector('.my')?.addEventListener('click', toMy);
    box.querySelector('.cancel').addEventListener('click', () => setTool('select'));
  };
  const run = () => {
    if (!res) return;
    let n = 0, m = 0, names = []; const s = useSel ? new Set(scopeIds) : null, before = new Set(Object.keys(doc.ents));
    const ok = commit(() => {
      n = tidyApply(res, on, mode);
      // つないだ線は新しい図形になるので、整理したあとでもう一度まとめ直す
      const ids = s ? Object.keys(doc.ents).filter((id) => s.has(id) || !before.has(id)) : null;
      const cs = lockOn && locks.length ? findCases(ids).filter((l) => { const p = pickOf(l); if (p.kind === 'read') { l.t = { id: 'read', layer: '', lock: readLabel(p.q, p.lab) }; l.name = p.name; } else if (p.kind) l.t = templateById(p.kind); return p.kind; }) : [];
      if (group && blocks.length) m = tidyApplyBlocks(tidyBlocks(res, ids));
      names = tidyApplyLocks(cs, restHide);
    });
    if (!ok) return;
    sel.clear(); renderLayers();
    if (names.length) toast(`${n ? `${n} 個を整理し、` : ''}${names.map((v) => `「${v}」`).join('と')}のレイヤーにまとめました。${findLocks().length > 1 ? '「おすすめ配置」で重ねられます' : ''}`, 6000);
    else if (m) toast(`${n ? `${n} 個を整理し、` : ''}${m} つの図をまとめました。ドラッグで、上下はそろったまま左右に動かせます`);
    else toast(n ? `${n} 個を整理しました${mode === 'hide' && TIDY_CATS.some((c) => c.layer && on[c.id] && res[c.id].length) ? '（隠したものはレイヤーの「整理_…」を表示すると見えます）' : ''}` : '整理するものはありませんでした');
    analyze(); panel(); redraw();
  };
  return {
    hint: 'かんたんキレイ: 段階を選ぶと、整理される線に色が付きます。よければ［実行］（Esc で閉じる）',
    start() { analyze(); panel(); sel.clear(); redraw(); },
    stop() { if (box) box.remove(); box = null; },
    move() {},
    down() {},
    draw() {
      if (!res) return;
      if (group) for (const { b } of blocks.flatMap((x) => x.row)) {
        const a = toS({ x: b.x0, y: b.y1 }), c = toS({ x: b.x1, y: b.y0 });
        ctx.strokeStyle = '#1d6ad6'; ctx.lineWidth = 1.5; ctx.setLineDash([7, 5]); ctx.strokeRect(a.x - 6, a.y - 6, c.x - a.x + 12, c.y - a.y + 12); ctx.setLineDash([]);
      }
      if (lockOn) locks.forEach((l, i) => {   // 錠ケースとしてまとめる図
        if (!pickOf(l).kind) return; const b = tidyUnion(l.cl.map((c) => c.b)), a = toS({ x: b.x0, y: b.y1 }), c = toS({ x: b.x1, y: b.y0 });
        ctx.strokeStyle = '#7a3fc4'; ctx.lineWidth = 2; ctx.setLineDash([]); ctx.strokeRect(a.x - 14, a.y - 14, c.x - a.x + 28, c.y - a.y + 28);
        if (locks.length > 1) { ctx.fillStyle = '#7a3fc4'; ctx.font = 'bold 13px system-ui'; ctx.textAlign = 'left'; ctx.fillText(`${i + 1} つ目`, a.x - 14, a.y - 20); }
      });
      ctx.lineCap = 'round';
      for (const c of TIDY_CATS) {
        if (!on[c.id]) continue;
        const ids = c.id === 'join' ? res.join.flatMap((j) => j.ids) : res[c.id];
        for (const id of ids) {
          const e = doc.ents[id]; if (!e) continue;
          if (e.type === 'text') {
            const b = textLocalBox(e), o = toS(PT(e.p)), a = -(e.ang || 0) * Math.PI / 180;
            ctx.save(); ctx.translate(o.x, o.y); ctx.rotate(a);
            ctx.fillStyle = c.color; ctx.globalAlpha = 0.25;
            ctx.fillRect(b.x0 * view.s, -b.y1 * view.s, (b.x1 - b.x0) * view.s, (b.y1 - b.y0) * view.s);
            ctx.restore(); continue;
          }
          tracePath(e); ctx.strokeStyle = c.color; ctx.globalAlpha = 0.85; ctx.lineWidth = 3; ctx.setLineDash([]); ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    },
  };
};
