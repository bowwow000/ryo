'use strict';
// ============================================================
// LOCKSMITHCAD — 画面・操作
// ============================================================
const $ = (s, el = document) => el.querySelector(s);
const cv = $('#cv');
const ctx = cv.getContext('2d');
const stage = $('#stage');
let W = 0, H = 0, DPR = 1;
const view = { cx: 0, cy: 0, s: 3 };   // s = 1mm あたりの画面px

// 試し版（/preview/ 以下）は本番と保存場所を分ける
const IS_PREVIEW = location.pathname.includes('/preview/');
// 3D 版（cad3d/）の中でスケッチ画面として開かれたとき（?embed=1）。保存はせず、js/embed.js が受け渡しする
const EMBED = new URLSearchParams(location.search).has('embed');
const SETTINGS_KEY = IS_PREVIEW ? 'sketchcad.preview.settings' : 'sketchcad.settings';
const DOC_KEY = IS_PREVIEW ? 'sketchcad.preview.doc' : 'sketchcad.doc';
if (IS_PREVIEW) {
  document.title = '【試し版】' + document.title;
  addEventListener('DOMContentLoaded', () => { const t = document.querySelector('.app-title .wm') || document.querySelector('.app-title'); if (t) t.insertAdjacentHTML('beforeend', '<span class="preview-badge">試し版</span>'); });
}
const settings = Object.assign({
  grid: true, glyphs: true, dims: true,
  osnap: true, gridSnap: false, infer: true, construction: false,
  glyphQuiet: true, allPts: false, dxfDims: true, dxfCons: false, textH: 2.5, scale: 1,
}, safeJSON(localStorage.getItem(SETTINGS_KEY)) || {});
// レイヤーの色で表示を標準に（以前の設定を一度だけ切り替える）
if (!EMBED && !settings.layerColorV2) { settings.layerColor = true; settings.layerColorV2 = true; try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* */ } }
// 練習の間は、寸法の表示や点へのスナップを切っている人でも、案内のとおりに触れるようにする（設定そのものは変えないので、やめると元どおり）
const LESSON_SET = { dims: true, osnap: true, infer: true, gridSnap: false };
let lessonOn = () => false;   // 中身は lesson.js
const setOn = (k) => (lessonOn() ? LESSON_SET[k] : settings[k]);
function safeJSON(s) { try { return JSON.parse(s); } catch { return null; } }
function saveSettings() { if (EMBED) return; try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* */ } }

const COL = {
  bg: '#fbfcfd', grid1: '#eef1f5', grid2: '#dde3ea', axisX: '#e46a6a', axisY: '#45ad65',
  free: '#1d6ad6', freeHalo: '#bfd4f2', full: '#16191d', cons: '#e0861b', sel: '#00a2ff', hover: '#6fb8ff',
  dim: '#30363d', refDim: '#6b7785', text: '#16191d', hatch: '#5d6b7a', preview: '#1d6ad6', fixed: '#c0392b', trim: '#e5242b', snap: '#ff8a00',
};

let sel = new Set();        // 'p:<id>' | 'e:<id>' | 'k:<id>'
let hoverKey = null;
let geoVer = 0;         // 形が変わるたびに増える（ハッチングの面探索キャッシュ用）
let analysis = { dof: 0, redundant: 0, freePts: new Set(), freeR: new Set() };
const undoStack = [], redoStack = [];
let tool = null;
const mouse = { sx: 0, sy: 0, inside: false, shift: false };
let glyphBoxes = [], dimBoxes = [];
let snapNow = null;
let clipboard = null;
let fileName = '図面1';

// ---------- 座標変換 ----------
const toS = (p) => ({ x: W / 2 + (p.x - view.cx) * view.s, y: H / 2 - (p.y - view.cy) * view.s });
const toW = (sx, sy) => ({ x: view.cx + (sx - W / 2) / view.s, y: view.cy - (sy - H / 2) / view.s });
const px = (n) => n / view.s;
// 3D 版のスケッチで、立体を回して斜めから見ているとき（ふだんは null）。正面向きに描く画面の座標（sx, sy）を、画面の中心のまわりに
// { a, b, c, d } でゆがめ、{ x, y } ずらして見せる。描く・拾う計算は正面向きのままで、出入り口（evPos・render・入力欄の位置）だけ直す
let TILT = null;
const raw = { x: 0, y: 0 };   // 最後のマウスの位置（画面のそのままの px）
const toV = (p) => { if (!TILT) return p; const t = TILT, x = p.x - W / 2, y = p.y - H / 2; return { x: W / 2 + t.x + t.a * x + t.c * y, y: H / 2 + t.y + t.b * x + t.d * y }; };
const tiltDet = () => TILT.a * TILT.d - TILT.b * TILT.c;
const toFlat = (x, y) => { if (!TILT) return { x, y }; const t = TILT, k = tiltDet(), q = Math.abs(k) < 1e-3 ? (k < 0 ? -1e-3 : 1e-3) : k, u = x - W / 2 - t.x, v = y - H / 2 - t.y; return { x: W / 2 + (t.d * u - t.c * v) / q, y: H / 2 + (t.a * v - t.b * u) / q }; };
// 見えている範囲（正面向きの座標）。真横に近いと限りなく広がるので、画面の 3 倍まで
function seenBox() {
  if (!TILT) return { x0: 0, y0: 0, x1: W, y1: H };
  const q = [[0, 0], [W, 0], [W, H], [0, H]].map(([x, y]) => toFlat(x, y)), m = 3 * Math.max(W, H), lim = (v, c) => Math.max(c - m, Math.min(c + m, v));
  return { x0: lim(Math.min(...q.map((p) => p.x)), W / 2), y0: lim(Math.min(...q.map((p) => p.y)), H / 2), x1: lim(Math.max(...q.map((p) => p.x)), W / 2), y1: lim(Math.max(...q.map((p) => p.y)), H / 2) };
}
// 画面を動かす（px）・つかんで動かす
function slideView(dx, dy) { if (TILT) { TILT.x += dx; TILT.y += dy; } else { view.cx -= dx / view.s; view.cy += dy / view.s; } }
const startPan = (sx, sy) => { pan = { sx, sy, cx: view.cx, cy: view.cy, rx: raw.x, ry: raw.y, x: TILT?.x, y: TILT?.y }; };
function movePan(sx, sy) { if (TILT) { TILT.x = pan.x + raw.x - pan.rx; TILT.y = pan.y + raw.y - pan.ry; } else { view.cx = pan.cx - (sx - pan.sx) / view.s; view.cy = pan.cy + (sy - pan.sy) / view.s; } }

function resize() {
  const r = stage.getBoundingClientRect();
  W = r.width; H = r.height; DPR = window.devicePixelRatio || 1;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  render();
}

// ============================================================
// 履歴・確定処理
// ============================================================
const snapshot = () => JSON.stringify(doc);
function restore(s) { doc = JSON.parse(s); }
function reanalyze() {
  geoVer++;
  // 図枠のある図面は、図面の縮尺を DXF の縮尺設定にも使う（開く・元に戻すでも合わせる）
  //   図枠のない図面に戻ったら、図枠に合わせる前の縮尺に戻す（1/5 の図枠を使ったあと、枠なしの図面の DXF で寸法の文字が 5 倍にならないように）
  const sc0 = settings.scale;
  if (doc.sheet && doc.sheet.scale) { if (settings.scale !== doc.sheet.scale) { if (settings.scaleOwn == null) settings.scaleOwn = settings.scale; settings.scale = doc.sheet.scale; } }
  else if (settings.scaleOwn != null) { settings.scale = settings.scaleOwn; delete settings.scaleOwn; }
  if (settings.scale !== sc0) {
    saveSettings();
    const sc = document.querySelector('[data-setting="scale"]'); if (sc) sc.value = settings.scale;
  }
  for (const id in doc.cons) { const c = doc.cons[id]; if (c.ref && isDim(c)) try { measureDim(c); } catch { /* */ } }
  try { analysis = analyzeDoc(); } catch (e) { console.error(e); }
  updateStatus();
}
function autosave() {
  if (EMBED) return;
  saveTabDoc(); saveTabIndex(); renderTabs();
}
function pushUndo(before) {
  geoVer++;
  undoStack.push(before); if (undoStack.length > 300) undoStack.shift();
  redoStack.length = 0; autosave();
}
function pruneSel() {
  const pe = ptStates().edit;
  for (const k of [...sel]) {
    const [t, id] = splitKey(k);
    if ((t === 'p' && (!doc.pts[id] || !pe.has(id))) || (t === 'e' && (!doc.ents[id] || !entEditable(doc.ents[id]))) || (t === 'k' && !doc.cons[id])) sel.delete(k);
  }
}
// 変更をまとめて確定。拘束を解けなければ元に戻す
function commit(fn, opts = {}) {
  const before = snapshot();
  const red0 = analysis.redundant;
  let res;
  const fail = (msg) => { restore(before); reanalyze(); if (msg && !opts.quiet) toast(msg); redraw(); return false; };
  try {
    res = fn();
    if (res === false) { restore(before); return false; }
    cleanup();
    if (!solveAll()) return fail(opts.msg || '拘束を満たす形が見つかりません（矛盾しています）');
    reanalyze();
    if (opts.check && analysis.redundant > red0) return fail('拘束が過剰になります（すでに決まっている形です）');
  } catch (err) {
    console.error(err);
    return fail('エラー: ' + err.message);
  }
  pushUndo(before); pruneSel(); redraw();
  return res === undefined ? true : res;
}
// ロックしたレイヤーの図形は動かさずに解く
function solveAll(opts = {}) {
  const lock = frozenPts();
  if (opts.lock) for (const k of opts.lock) lock.add(k);
  const ok = solveDoc({ ...opts, lock });
  followAnno(lock);
  return ok;
}
// 文字の基準点に follow（くっつく点）があれば、その点からのずれ（fx, fy）を保って付いていく。
// 文字そのものを動かしたとき（lock に入っている）は、ずれの方を覚え直す
function followAnno(lock) {
  for (const id in doc.pts) {
    const p = doc.pts[id]; if (!p.anno || !p.follow) continue;
    const a = doc.pts[p.follow]; if (!a) { delete p.follow; continue; }
    if (lock && lock.has(id)) { p.fx = p.x - a.x; p.fy = p.y - a.y; }
    else { p.x = a.x + (p.fx || 0); p.y = a.y + (p.fy || 0); }
  }
  ktSync();
}
// 自動拘束: 冗長になるものは付けない
function addAutoCon(o) {
  if (!o) return null;
  const base = analyzeDoc().redundant;
  const id = addCon(o);
  if (analyzeDoc().redundant > base) { delete doc.cons[id]; return null; }
  return id;
}
function undo() {
  if (!undoStack.length) return;
  redoStack.push(snapshot()); restore(undoStack.pop());
  afterHistory();
}
function redo() {
  if (!redoStack.length) return;
  undoStack.push(snapshot()); restore(redoStack.pop());
  afterHistory();
}
function afterHistory() {
  geoVer++;
  pruneSel(); reanalyze(); autosave();
  if (tool && tool.reset) tool.reset();
  redraw();
}

// ============================================================
// ヒットテスト・スナップ
// ============================================================
function pick(sx, sy, f = {}) {
  f = Object.assign({ pts: true, ents: true, glyphs: true, dims: true }, f);
  if (f.dims) for (const b of dimBoxes) if (sx >= b.x0 && sx <= b.x1 && sy >= b.y0 && sy <= b.y1) return 'k:' + b.id;
  if (f.glyphs) for (const b of glyphBoxes) if (sx >= b.x0 && sx <= b.x1 && sy >= b.y0 && sy <= b.y1) return 'k:' + b.id;
  let best = null, bd = 8;
  const ps = f.pts ? ptStates() : null, rp = f.ref && f.pts ? refPts() : null;   // ref: 立体の面の輪郭（投影）も、寸法・拘束の相手にできる
  if (f.pts) {
    for (const id in doc.pts) {
      if (doc.pts[id].anno || !(ps.edit.has(id) || rp?.has(id))) continue;
      const s = toS(doc.pts[id]);
      const d = Math.hypot(s.x - sx, s.y - sy);
      if (d < bd) { bd = d; best = 'p:' + id; }
    }
    if (best) return best;
  }
  if (f.ents) {
    const w = toW(sx, sy);
    bd = 7;
    let hatch = null, hArea = Infinity;
    for (const id in doc.ents) {
      const e = doc.ents[id];
      if (!(entEditable(e) || (f.ref && isRef(e))) || (f.entFilter && !f.entFilter(e))) continue;
      if (e.type === 'hatch') {   // ハッチングは他に何もないときだけ（小さい方を優先）
        if (nearestOnEnt(e, w).d === 0) { const ps = hatchPolys(e); const ar = Math.abs(polyArea(ps[0])); if (ar < hArea) { hArea = ar; hatch = 'e:' + id; } }
        continue;
      }
      const d = nearestOnEnt(e, w).d * view.s;
      if (d < bd) { bd = d; best = 'e:' + id; }
    }
    if (!best) best = hatch;
  }
  return best;
}

function gridStep() {
  const raw = 12 / view.s;
  const p = 10 ** Math.floor(Math.log10(raw));
  for (const m of [1, 2, 5, 10]) if (m * p >= raw) return { step: m * p, major: m === 2 ? m * p * 5 : m === 5 ? m * p * 2 : m * p * 10 };
  return { step: 10 * p, major: 100 * p };
}

function snapPoint(sx, sy, o = {}) {
  const w = toW(sx, sy);
  const res = { x: w.x, y: w.y, kind: 'none', guides: [] };
  const ex = o.exclude || new Set();
  const gs = () => {
    if (!setOn('gridSnap')) return;
    const st = gridStep().step;
    if (!res.guides.some((g) => g.axis === 'x')) res.x = Math.round(res.x / st) * st;
    if (!res.guides.some((g) => g.axis === 'y')) res.y = Math.round(res.y / st) * st;
  };
  if (!setOn('osnap')) { gs(); return res; }
  let best = null, bd = 9;
  const vis = ptStates().vis;
  for (const id in doc.pts) {
    if (ex.has(id) || doc.pts[id].anno || !vis.has(id)) continue;
    const s = toS(doc.pts[id]); const d = Math.hypot(s.x - sx, s.y - sy);
    if (d < bd) { bd = d; best = id; }
  }
  if (best) { const p = doc.pts[best]; return { x: p.x, y: p.y, kind: 'pt', pid: best, guides: [] }; }
  const exE = o.excludeEnts || new Set();
  bd = 9;
  for (const id in doc.ents) {
    const e = doc.ents[id];
    if (e.type !== 'line' || exE.has(id) || !entVisible(e)) continue;
    const m = G.mid(PT(e.a), PT(e.b)); const s = toS(m); const d = Math.hypot(s.x - sx, s.y - sy);
    if (d < bd) { bd = d; best = { x: m.x, y: m.y, kind: 'mid', eid: id, guides: [] }; }
  }
  if (best) return best;
  bd = 7;
  for (const id in doc.ents) {
    if (exE.has(id) || !isGeo(doc.ents[id]) || !entVisible(doc.ents[id])) continue;
    const n = nearestOnEnt(doc.ents[id], w); const d = n.d * view.s;
    if (d < bd) { bd = d; best = { x: n.p.x, y: n.p.y, kind: 'on', eid: id, guides: [] }; }
  }
  if (best) return best;
  // 位置合わせ（他の点と水平・垂直に揃える）
  let gx = null, gy = null, dx = 6, dy = 6;
  const extra = o.extraPts || [];
  const cand = [], sb = seenBox();
  for (const id in doc.pts) if (!ex.has(id) && !doc.pts[id].anno && vis.has(id)) cand.push(doc.pts[id]);
  cand.push(...extra);
  for (const p of cand) {
    const s = toS(p);
    if (s.x < sb.x0 - 50 || s.x > sb.x1 + 50 || s.y < sb.y0 - 50 || s.y > sb.y1 + 50) continue;
    const ax = Math.abs(s.x - sx), ay = Math.abs(s.y - sy);
    if (ax < dx && ay > 4) { dx = ax; gx = p; }
    if (ay < dy && ax > 4) { dy = ay; gy = p; }
  }
  if (gx) { res.x = gx.x; res.guides.push({ axis: 'x', from: { x: gx.x, y: gx.y } }); }
  if (gy) { res.y = gy.y; res.guides.push({ axis: 'y', from: { x: gy.x, y: gy.y } }); }
  gs();
  return res;
}

// スナップ結果から点を得る（既存点なら共有、線上・中点なら拘束を予約）
function ptFromSnap(sn, autos, x = sn.x, y = sn.y) {
  if (sn.kind === 'pt') return sn.pid;
  const id = addPt(x, y);
  if (sn.kind === 'mid') autos.push({ type: 'mid', p: id, e: sn.eid });
  else if (sn.kind === 'on') autos.push({ type: 'on', p: id, e: sn.eid });
  return id;
}

function lineDistW(p, e) {
  const a = PT(e.a), b = PT(e.b), d = G.sub(b, a);
  return G.cross(d, G.sub(p, a)) / (G.len(d) || 1e-12);
}
function makeTan(eid, fid) {
  const E = ENT(eid), F = ENT(fid);
  if (!E || !F) return null;
  if (E.type === 'line' && isCirc(F)) return { type: 'tan', e: eid, f: fid, s: Math.sign(lineDistW(PT(F.c), E)) || 1 };
  if (F.type === 'line' && isCirc(E)) return { type: 'tan', e: eid, f: fid, s: Math.sign(lineDistW(PT(E.c), F)) || 1 };
  if (isCirc(E) && isCirc(F)) {
    const d = G.dist(PT(E.c), PT(F.c)), r1 = radius(E), r2 = radius(F);
    return { type: 'tan', e: eid, f: fid, mode: Math.abs(d - (r1 + r2)) <= Math.abs(d - Math.abs(r1 - r2)) ? 'out' : 'in' };
  }
  return null;
}
// 図形の端点 pid から外へ向かう接線方向
function outTangent(eid, pid) {
  const e = ENT(eid), P = PT(pid);
  if (e.type === 'line') return G.norm(G.sub(P, PT(e.a === pid ? e.b : e.a)));
  const r = G.sub(P, PT(e.c));
  return pid === e.b ? G.norm(G.perp(r)) : G.norm(G.mul(G.perp(r), -1));
}

// ============================================================
// 寸法の形状
// ============================================================
// 円のふちまでの寸法: f = 点 p が中心の円、g = 点 q が中心の円、fk・gk = ふちの側（寸法の向きに +1 か -1）。中心までの寸法にはない
const rimAt = (P, c, ent, k, u) => (c[ent] ? G.add(P, G.mul(u, c[k] * radius(ENT(c[ent])))) : P), rimLen = (c) => (c.g ? c.gk * radius(ENT(c.g)) : 0) - (c.f ? c.fk * radius(ENT(c.f)) : 0);
function dimFrame(c) {
  const X = { x: 1, y: 0 }, Y = { x: 0, y: 1 };
  switch (c.type) {
    case 'dist': {
      let p = PT(c.p), q = PT(c.q); const d = G.sub(q, p);
      const u = G.len(d) < 1e-12 ? X : G.norm(d); p = rimAt(p, c, 'f', 'fk', u); q = rimAt(q, c, 'g', 'gk', u);
      return { o: G.mid(p, q), u, n: G.perp(u), P1: p, P2: q };
    }
    case 'hdist': case 'vdist': { const u = c.type === 'hdist' ? X : Y, p = rimAt(PT(c.p), c, 'f', 'fk', u), q = rimAt(PT(c.q), c, 'g', 'gk', u); return { o: G.mid(p, q), u: X, n: Y, P1: p, P2: q }; }
    case 'pldist': {
      const e = ENT(c.e), a = PT(e.a), b = PT(e.b), p = rimAt(PT(c.p), c, 'f', 'fk', G.perp(G.norm(G.sub(b, a))));
      const f = G.lineFoot(p, a, b); const d = G.sub(f, p);
      const u = G.len(d) < 1e-9 ? G.perp(G.norm(G.sub(b, a))) : G.norm(d);
      return { o: G.mid(p, f), u, n: G.perp(u), P1: p, P2: f };
    }
    case 'rad': case 'dia': return { o: PT(ENT(c.e).c), u: X, n: Y };
    case 'ang': {
      const e = ENT(c.e), f = ENT(c.f);
      const v = G.llInter(PT(e.a), PT(e.b), PT(f.a), PT(f.b));
      return { o: v ? { x: v.x, y: v.y } : G.mid(G.mid(PT(e.a), PT(e.b)), G.mid(PT(f.a), PT(f.b))), u: X, n: Y };
    }
  }
  return null;
}
function dimLabel(c) {
  const F = dimFrame(c); const pos = c.pos || { t: 0, h: 0 };
  return G.add(F.o, G.add(G.mul(F.u, pos.t), G.mul(F.n, pos.h)));
}
function setDimLabel(c, w) {
  const F = dimFrame(c); const d = G.sub(w, F.o);
  c.pos = { t: G.dot(d, F.u), h: G.dot(d, F.n) };
}
function dimText(c) {
  const v = c.ref ? measureDim({ ...c }).v : c.v;   // 参照寸法はいつも今の形を測る
  const t = c.type === 'rad' ? 'R' + fmtNum(v, 2) : c.type === 'dia' ? 'φ' + fmtNum(v, 2) : c.type === 'ang' ? fmtNum(v, 2) + '°' : fmtNum(v, 2);
  return c.ref ? '(' + t + ')' : t;
}
// k = 1px あたりの長さ（画面用）/ DXF では文字高さから決める
function dimGeom(c, k) {
  const F = dimFrame(c); if (!F) return null;
  const L = dimLabel(c);
  const segs = [], arrows = [], arcs = [];
  let text = L, textAng = 0;
  const gap = 3 * k, over = 5 * k;
  const linear = (P1, P2, D1, D2) => {
    for (const [P, D] of [[P1, D1], [P2, D2]]) {
      const v = G.sub(D, P), l = G.len(v);
      if (l > gap) { const u = G.mul(v, 1 / l); segs.push([G.add(P, G.mul(u, gap)), G.add(D, G.mul(u, over))]); }
    }
    const dl = G.sub(D2, D1), dlen = G.len(dl);
    const u = dlen > 1e-12 ? G.mul(dl, 1 / dlen) : F.u;
    const tL = G.dot(G.sub(L, D1), u);
    const s0 = Math.min(0, tL), s1 = Math.max(dlen, tL);
    segs.push([G.add(D1, G.mul(u, s0)), G.add(D1, G.mul(u, s1))]);
    if (dlen > 1e-9) { arrows.push({ at: D1, dir: G.mul(u, -1) }); arrows.push({ at: D2, dir: u }); }
    text = G.add(D1, G.mul(u, tL));
    textAng = G.ang(u);
    if (textAng > Math.PI / 2 + 1e-9) textAng -= Math.PI; else if (textAng <= -Math.PI / 2 + 1e-9) textAng += Math.PI;
  };
  switch (c.type) {
    case 'dist': case 'pldist': {
      const h = G.dot(G.sub(L, F.o), F.n);
      linear(F.P1, F.P2, G.add(F.P1, G.mul(F.n, h)), G.add(F.P2, G.mul(F.n, h)));
      break;
    }
    case 'hdist': linear(F.P1, F.P2, { x: F.P1.x, y: L.y }, { x: F.P2.x, y: L.y }); break;
    case 'vdist': linear(F.P1, F.P2, { x: L.x, y: F.P1.y }, { x: L.x, y: F.P2.y }); break;
    case 'rad': case 'dia': {
      const e = ENT(c.e); const C = PT(e.c), r = radius(e);
      let dir = G.sub(L, C); dir = G.len(dir) < 1e-12 ? { x: 1, y: 0 } : G.norm(dir);
      const E2 = G.add(C, G.mul(dir, r)), E1 = G.sub(C, G.mul(dir, r));
      if (c.place === 'out') {   // 外側: 円の外から中心へ向かう矢印
        const ext = 14 * k, tail = G.add(C, G.mul(dir, Math.max(G.dist(L, C), r + ext)));
        if (c.type === 'rad') { segs.push([E2, tail]); arrows.push({ at: E2, dir: G.mul(dir, -1) }); }
        else { segs.push([G.sub(E1, G.mul(dir, ext)), tail]); arrows.push({ at: E1, dir }, { at: E2, dir: G.mul(dir, -1) }); }
      } else {
        const far = G.dist(L, C) > r ? L : E2;
        if (c.type === 'rad') {   // 大きな R は中心からではなく、数字の手前から引く（中心が図の外の遠くになるため）
          const near = G.dist(L, C) - 10 * k; segs.push([r > 100 && near > 0 && near < r ? G.add(C, G.mul(dir, near)) : C, far]); arrows.push({ at: E2, dir }); }
        else { segs.push([E1, far]); arrows.push({ at: E1, dir: G.mul(dir, -1) }, { at: E2, dir }); }
      }
      textAng = G.ang(dir);
      if (textAng > Math.PI / 2) textAng -= Math.PI; else if (textAng <= -Math.PI / 2) textAng += Math.PI;
      break;
    }
    case 'ang': {
      const e = ENT(c.e), f = ENT(c.f);
      const d1 = G.mul(G.sub(PT(e.b), PT(e.a)), c.f1 || 1), d2 = G.mul(G.sub(PT(f.b), PT(f.a)), c.f2 || 1);
      const V = F.o, R = Math.max(G.dist(L, V), 12 * k);
      const a0 = G.ang(d1); const sweep = G.wrapPi(G.ang(d2) - a0);
      arcs.push({ c: V, r: R, a0, sweep });
      const sg = Math.sign(sweep) || 1;
      arrows.push({ at: G.add(V, G.polar(R, a0)), dir: G.mul(G.perp(G.polar(1, a0)), -sg) });
      arrows.push({ at: G.add(V, G.polar(R, a0 + sweep)), dir: G.mul(G.perp(G.polar(1, a0 + sweep)), sg) });
      // 線が円弧まで届かないときの延長線
      for (const [ent, d] of [[e, d1], [f, d2]]) {
        const tip = G.add(V, G.mul(G.norm(d), R));
        const ends = [PT(ent.a), PT(ent.b)];
        const reach = Math.max(...ends.map((p) => G.dot(G.sub(p, V), G.norm(d))));
        if (reach < R - gap) segs.push([G.add(V, G.mul(G.norm(d), Math.max(reach, 0) + gap)), G.add(tip, G.mul(G.norm(d), over))]);
      }
      const am = a0 + sweep / 2; text = G.add(V, G.polar(R, am));
      textAng = am - Math.PI / 2;
      textAng = G.wrapPi(textAng);
      if (textAng > Math.PI / 2) textAng -= Math.PI; else if (textAng <= -Math.PI / 2) textAng += Math.PI;
      text = L;
      break;
    }
  }
  if (c.tdir === 'h') textAng = 0; else if (c.tdir === 'v') textAng = Math.PI / 2;
  return { segs, arrows, arcs, text, textAng, end: c.end || 'arrow', endSz: c.endSz || 1, str: dimText(c) };
}

// 現在の形から寸法値を測る（新しく寸法を付けるとき）
function measureDim(c) {
  switch (c.type) {
    case 'dist': { const d = G.dist(PT(c.p), PT(c.q)) + rimLen(c); if (c.f || c.g) c.s = d < 0 ? -1 : 1; c.v = Math.abs(d); break; }
    case 'hdist': { const d = PT(c.q).x - PT(c.p).x + rimLen(c); c.s = d < 0 ? -1 : 1; c.v = Math.abs(d); break; }
    case 'vdist': { const d = PT(c.q).y - PT(c.p).y + rimLen(c); c.s = d < 0 ? -1 : 1; c.v = Math.abs(d); break; }
    case 'pldist': { const d = lineDistW(PT(c.p), ENT(c.e)) - rimLen(c); c.s = d < 0 ? -1 : 1; c.v = Math.abs(d); break; }
    case 'rad': c.v = radius(ENT(c.e)); break;
    case 'dia': c.v = 2 * radius(ENT(c.e)); break;
    case 'ang': {
      const e = ENT(c.e), f = ENT(c.f);
      const d1 = G.mul(G.sub(PT(e.b), PT(e.a)), c.f1 || 1), d2 = G.mul(G.sub(PT(f.b), PT(f.a)), c.f2 || 1);
      const a = Math.atan2(G.cross(d1, d2), G.dot(d1, d2));
      c.s = a < 0 ? -1 : 1; c.v = Math.abs(a) * 180 / Math.PI; break;
    }
  }
  return c;
}

// ============================================================
// 描画
// ============================================================
let rafPending = false;
function redraw() {
  if (rafPending) return;
  rafPending = true;
  requestAnimationFrame(() => { rafPending = false; render(); });
}

function isFull(e) {
  if (entPts(e).some((p) => analysis.freePts.has(p))) return false;
  return !(e.type === 'circle' && analysis.freeR.has(e.id));
}
// 表示する点: 選んだ・マウスを合わせた図形の端点と、線に付いていない点だけ（null = 全部）
function shownPts(hl) {
  if (settings.allPts) return null;
  const s = new Set(), used = new Set();
  for (const id in doc.ents) for (const p of entPts(doc.ents[id])) used.add(p);
  for (const id in doc.pts) if (!used.has(id)) s.add(id);
  const keys = [...sel, hoverKey, ...hl];
  for (const k of keys) {
    if (!k) continue;
    if (k[0] === 'p') s.add(k.slice(2));
    else if (k[0] === 'e' && doc.ents[k.slice(2)]) for (const p of entPts(doc.ents[k.slice(2)])) s.add(p);
  }
  if (snapNow && snapNow.pid) s.add(snapNow.pid);
  return s;
}
function hoverRefs() {
  // 拘束にマウスを合わせたら対象の図形も強調
  const s = new Set();
  const ks = [hoverKey, ...[...sel].filter((k) => k[0] === 'k')];
  for (const k of ks) {
    if (!k || k[0] !== 'k') continue;
    const c = doc.cons[k.slice(2)]; if (!c) continue;
    for (const e of conEnts(c)) s.add('e:' + e);
    for (const p of conPts(c)) s.add('p:' + p);
  }
  return s;
}

function tracePath(e, c = ctx) {
  c.beginPath();
  if (e.type === 'line') {
    const a = toS(PT(e.a)), b = toS(PT(e.b));
    c.moveTo(a.x, a.y); c.lineTo(b.x, b.y);
  } else {
    const { c: cc, r, a0, a1 } = arcInfo(e);
    const s = toS(cc);
    if (e.type === 'circle') c.arc(s.x, s.y, r * view.s, 0, TAU);
    else c.arc(s.x, s.y, r * view.s, -a0, -a1, true);
  }
}
function traceShape(sh) {
  // プレビュー用 {type:'line', a, b} {type:'circle', c, r} {type:'arc', c, r, a0, a1}
  ctx.beginPath();
  if (sh.type === 'line') { const a = toS(sh.a), b = toS(sh.b); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
  else if (sh.type === 'circle') { const s = toS(sh.c); ctx.arc(s.x, s.y, sh.r * view.s, 0, TAU); }
  else { const s = toS(sh.c); ctx.arc(s.x, s.y, sh.r * view.s, -sh.a0, -sh.a1, true); }
}

function render() {
  if (textDraft && textDraft.place) textDraft.place();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  if (EMBED) ctx.clearRect(0, 0, W, H); else { ctx.fillStyle = COL.bg; ctx.fillRect(0, 0, W, H); }   // 埋め込みのときは下の立体が透けて見える
  if (TILT) { const t = TILT, o = toV({ x: 0, y: 0 }); ctx.setTransform(DPR * t.a, DPR * t.b, DPR * t.c, DPR * t.d, DPR * o.x, DPR * o.y); }
  if (settings.grid) drawGrid();
  window.drawImages?.();   // 下絵の画像は、いちばん下
  drawAxes();
  const hl = hoverRefs();

  // 図形（作図線 → 通常線の順）
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const rank = (e) => (e.type === 'hatch' ? 0 : e.cons ? 1 : 2);
  const order = Object.values(doc.ents).sort((a, b) => rank(a) - rank(b));
  // レイヤーの色で表示しているとき: まだ動く線を青くふちどる（位置が決まると消える）。ハッチングの上、線の下にまとめて描く
  const halos = () => {
    ctx.setLineDash([]); ctx.strokeStyle = COL.freeHalo; ctx.lineWidth = 7;
    for (const e of order) {
      if (!['line', 'circle', 'arc'].includes(e.type) || isFull(e)) continue; const lay = entLayer(e), k = 'e:' + e.id;
      if (lay.visible === false || lay.frame || sel.has(k) || hoverKey === k || hl.has(k)) continue;
      ctx.globalAlpha = lay.locked ? 0.4 : 1; tracePath(e); ctx.stroke();
    }
  };
  let haloed = !settings.layerColor || !settings.freeMark;
  for (const e of order) {
    if (!haloed && e.type !== 'hatch') { haloed = true; halos(); }
    const k = 'e:' + e.id;
    const lay = entLayer(e);
    if (lay.visible === false) continue;
    const isSel = sel.has(k), isHov = hoverKey === k || hl.has(k);
    ctx.globalAlpha = lay.locked ? 0.4 : 1;
    const kb = e.kb && ktKind(e.kb), lcol = kb ? aciHex(kb.aci) : settings.layerColor ? aciHex(lay.aci) : null;   // 施工区分の色を先に
    if (e.type === 'text') {
      if (textDraft && textDraft.editId === e.id) continue;
      drawText(e, isSel ? COL.sel : isHov ? COL.hover : lcol || COL.text, isSel || isHov);
      continue;
    }
    if (isKt(e)) { if (tool?.grab === e.id) continue; ktDraw(e, isSel ? COL.sel : isHov ? COL.hover : lcol || COL.text, isSel || isHov); continue; }
    if (e.type === 'hatch') {
      drawHatch(hatchPolys(e), e, isSel ? COL.sel : isHov ? COL.hover : lcol || COL.hatch, isSel || isHov);
      continue;
    }
    if (isSel || isHov) {
      tracePath(e); ctx.strokeStyle = isSel ? 'rgba(0,162,255,.25)' : 'rgba(111,184,255,.3)'; ctx.lineWidth = 7; ctx.setLineDash([]); ctx.stroke();
    }
    tracePath(e);
    ctx.lineWidth = isSel ? 2 : 1.5;
    ctx.strokeStyle = isSel ? COL.sel : isHov ? COL.hover : e.cons ? COL.cons : lcol || (isFull(e) ? COL.full : COL.free);
    ctx.setLineDash(e.cons ? [6, 4] : e.hid || lay.dash ? [9, 5] : []);
    ctx.stroke();
    for (const a of lineArrows(e)) drawEndS(a.at, a.dir, e.arwSt || 'arrow', ctx.strokeStyle, 1.5, e.arwSz);
  }
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);

  // 点
  const pst = ptStates();
  const shown = shownPts(hl);
  for (const id in doc.pts) {
    if (id === 'O') continue;
    const p = doc.pts[id];
    if (p.anno || !pst.vis.has(id) || !pst.edit.has(id)) continue;   // ロック中のレイヤーの点は描かない
    if (shown && !shown.has(id)) continue;
    const s = toS(p); const k = 'p:' + id;
    const isSel = sel.has(k), isHov = hoverKey === k || hl.has(k);
    const sz = isSel || isHov ? 7 : 5;
    ctx.fillStyle = p.fixed ? COL.fixed : '#fff';
    ctx.strokeStyle = isSel ? COL.sel : isHov ? COL.hover : p.fixed ? COL.fixed : analysis.freePts.has(id) ? COL.free : COL.full;
    ctx.lineWidth = 1.3;
    ctx.fillRect(s.x - sz / 2, s.y - sz / 2, sz, sz); ctx.strokeRect(s.x - sz / 2, s.y - sz / 2, sz, sz);
    if (p.fixed) { ctx.beginPath(); ctx.moveTo(s.x - 6, s.y + 6); ctx.lineTo(s.x + 6, s.y - 6); ctx.stroke(); }
  }
  // 原点
  {
    const s = toS(doc.pts.O); const k = 'p:O';
    ctx.beginPath(); ctx.arc(s.x, s.y, sel.has(k) || hoverKey === k ? 6 : 4.5, 0, TAU);
    ctx.fillStyle = sel.has(k) ? COL.sel : hoverKey === k ? COL.hover : '#f39c12'; ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke();
  }

  if (setOn('dims')) drawDims(); else dimBoxes = [];
  if (settings.glyphs) drawGlyphs(); else glyphBoxes = [];

  if (window.lessonMarks) { ctx.save(); lessonMarks(); ctx.restore(); }
  if (tool && tool.draw) { ctx.save(); tool.draw(); ctx.restore(); }
  if (textDraft && textDraft.str) {
    drawText({ type: 'text', str: textDraft.str, h: textDraft.h, ang: textDraft.ang, p: '__draft' }, COL.preview, true, textDraft.pos);
  }
  drawSnap();
}

// ハッチングの描画（画面座標で境界をクリップして模様の線を引く）
function hatchPath(polys) {
  ctx.beginPath();
  for (const poly of polys) {
    poly.forEach((p, i) => { const s = toS(p); if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y); });
    ctx.closePath();
  }
}
function drawHatch(polys, h, color, hi) {
  if (!polys.length) return;
  ctx.save();
  hatchPath(polys);
  if (hi) { ctx.fillStyle = 'rgba(0,162,255,.10)'; ctx.fill('evenodd'); }
  ctx.fillStyle = color;
  if (h.pat === 'solid') { ctx.globalAlpha *= 0.55; ctx.fill('evenodd'); ctx.restore(); return; }
  ctx.clip('evenodd');
  const fams = h.pat === 'cross' ? [h.ang, h.ang + 90] : [h.ang];
  const gap = h.space * view.s;
  ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.setLineDash([]);
  for (const deg of fams) {
    const a = deg * Math.PI / 180;
    const u = { x: Math.cos(a), y: Math.sin(a) }, n = { x: -u.y, y: u.x };
    let d0 = Infinity, d1 = -Infinity, t0 = Infinity, t1 = -Infinity;
    for (const p of polys[0]) { const d = G.dot(p, n), t = G.dot(p, u); d0 = Math.min(d0, d); d1 = Math.max(d1, d); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
    const k0 = Math.ceil(d0 / h.space), k1 = Math.floor(d1 / h.space);
    if (gap < 2.5 || k1 - k0 > 4000) {   // 細かすぎる → 薄く塗るだけ
      const b = seenBox(); ctx.globalAlpha *= 0.25; ctx.fillRect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0); break;
    }
    ctx.beginPath();
    for (let k = k0; k <= k1; k++) {
      const base = G.mul(n, k * h.space);
      const A = toS(G.add(base, G.mul(u, t0))), B = toS(G.add(base, G.mul(u, t1)));
      ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

// 文字の描画（pos を渡すと基準点の代わりに使う＝入力中のプレビュー）
function drawText(e, color, box, pos) {
  const o = toS(pos || PT(e.p));
  const fs = e.h * view.s;
  const a = -(e.ang || 0) * Math.PI / 180;
  ctx.save();
  ctx.translate(o.x, o.y); ctx.rotate(a);
  if (fs < 1.5) {
    // 小さすぎて読めないときは枠だけ
    const w = Math.max(...textLines(e).map((l) => textWidth(l))) * fs;
    ctx.fillStyle = color; ctx.globalAlpha = 0.35; ctx.fillRect(0, -fs, Math.max(w, 1), Math.max(fs, 1)); ctx.globalAlpha = 1;
  } else {
    ctx.font = `${fs}px ${TEXT_FONT}`; ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    const ink = ctx.fillStyle; let est = false;   // テンプレートの注記（【要実測】…加工の前に…）は、画面ではだいだい色
    textLines(e).forEach((line, i) => { est = est || isEstLine(line); ctx.fillStyle = est ? '#d9480f' : ink; ctx.fillText(line, 0, i * TEXT_LINE * fs); if (line.startsWith('加工の前に')) est = false; });
  }
  if (box) {
    const b = textLocalBox(e);
    ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
    ctx.strokeRect(b.x0 * view.s - 2, -b.y1 * view.s - 2, (b.x1 - b.x0) * view.s + 4, (b.y1 - b.y0) * view.s + 4);
    ctx.setLineDash([]);
    ctx.fillStyle = color; ctx.fillRect(-2.5, -2.5, 5, 5);
  }
  ctx.restore();
}

function drawGrid() {
  const { step, major } = gridStep();
  const tl = toW(0, 0), br = toW(W, H);
  const lines = (st, color) => {
    if (st * view.s < 6) return;
    ctx.beginPath();
    for (let x = Math.ceil(tl.x / st) * st; x <= br.x; x += st) { const sx = Math.round(toS({ x, y: 0 }).x) + 0.5; ctx.moveTo(sx, 0); ctx.lineTo(sx, H); }
    for (let y = Math.ceil(br.y / st) * st; y <= tl.y; y += st) { const sy = Math.round(toS({ x: 0, y }).y) + 0.5; ctx.moveTo(0, sy); ctx.lineTo(W, sy); }
    ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.stroke();
  };
  lines(step, COL.grid1);
  lines(major, COL.grid2);
}
function drawAxes() {
  const o = toS({ x: 0, y: 0 }), b = seenBox();
  ctx.lineWidth = 1;
  ctx.strokeStyle = COL.axisX; ctx.beginPath(); ctx.moveTo(b.x0, Math.round(o.y) + 0.5); ctx.lineTo(b.x1, Math.round(o.y) + 0.5); ctx.stroke();
  ctx.strokeStyle = COL.axisY; ctx.beginPath(); ctx.moveTo(Math.round(o.x) + 0.5, b.y0); ctx.lineTo(Math.round(o.x) + 0.5, b.y1); ctx.stroke();
}

// 線の端の印（寸法の端末・矢印付きの線）。size は矢印の長さ（図面の単位）
const END_STYLES = [
  { id: 'arrow', label: '▶ 矢印' }, { id: 'open', label: '＞ 開き矢印' }, { id: 'tick', label: '／ 斜線' },
  { id: 'dot', label: '● 黒丸' }, { id: 'none', label: '― なし' },
];
function endMarks(at, dir, style, size) {
  const out = { lines: [], tris: [], dots: [] };
  const n = G.perp(dir), back = G.sub(at, G.mul(dir, size)), w = size * 0.36;
  if (style === 'arrow') out.tris.push([at, G.add(back, G.mul(n, w)), G.sub(back, G.mul(n, w))]);
  else if (style === 'open') out.lines.push([at, G.add(back, G.mul(n, w))], [at, G.sub(back, G.mul(n, w))]);
  else if (style === 'tick') { const t = G.mul(G.norm(G.add(dir, n)), size * 0.5); out.lines.push([G.sub(at, t), G.add(at, t)]); }
  else if (style === 'dot') out.dots.push({ c: at, r: size * 0.3 });
  return out;
}
const END_SIZES = [{ v: 0.6, label: '小' }, { v: 1, label: '中' }, { v: 1.5, label: '大' }, { v: 2.2, label: '特大' }];
function drawEndS(at, dir, style, color, lw, mul) {
  const m = endMarks(at, dir, style, px(9) * (mul || 1));
  ctx.save(); ctx.setLineDash([]); ctx.fillStyle = color; ctx.strokeStyle = color; ctx.lineWidth = lw || 1.2;
  for (const [a, b, c] of m.tris) { const A = toS(a), B = toS(b), C = toS(c); ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.lineTo(C.x, C.y); ctx.closePath(); ctx.fill(); }
  for (const [a, b] of m.lines) { const A = toS(a), B = toS(b); ctx.beginPath(); ctx.moveTo(A.x, A.y); ctx.lineTo(B.x, B.y); ctx.stroke(); }
  for (const d of m.dots) { const s = toS(d.c); ctx.beginPath(); ctx.arc(s.x, s.y, d.r * view.s, 0, TAU); ctx.fill(); }
  ctx.restore();
}
// 線の端の矢印: e.arw = 'a' | 'b' | 'ab'
function lineArrows(e) {
  if (e.type !== 'line' || !e.arw) return [];
  const a = PT(e.a), b = PT(e.b); if (G.dist(a, b) < 1e-9) return [];
  const u = G.norm(G.sub(b, a)), out = [];
  if (e.arw.includes('b')) out.push({ at: b, dir: u });
  if (e.arw.includes('a')) out.push({ at: a, dir: G.mul(u, -1) });
  return out;
}
function drawArrowS(at, dir, color) {
  const s = toS(at); const d = { x: dir.x, y: -dir.y };
  const L = 9, Wd = 3.2; const n = { x: -d.y, y: d.x };
  ctx.beginPath();
  ctx.moveTo(s.x, s.y);
  ctx.lineTo(s.x - d.x * L + n.x * Wd, s.y - d.y * L + n.y * Wd);
  ctx.lineTo(s.x - d.x * L - n.x * Wd, s.y - d.y * L - n.y * Wd);
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
}
function drawDimGeom(dg, color, key, faint) {
  ctx.save();
  if (faint) { ctx.globalAlpha = 0.45; ctx.setLineDash([4, 3]); }
  ctx.strokeStyle = color; ctx.lineWidth = 1;
  ctx.beginPath();
  for (const [a, b] of dg.segs) { const sa = toS(a), sb = toS(b); ctx.moveTo(sa.x, sa.y); ctx.lineTo(sb.x, sb.y); }
  ctx.stroke();
  for (const ar of dg.arcs) {
    const s = toS(ar.c); ctx.beginPath();
    ctx.arc(s.x, s.y, ar.r * view.s, -ar.a0, -(ar.a0 + ar.sweep), ar.sweep > 0); ctx.stroke();
  }
  for (const a of dg.arrows) drawEndS(a.at, a.dir, dg.end, color, 1, dg.endSz);
  ctx.font = '12px system-ui, -apple-system, "Segoe UI", "Hiragino Sans", "Noto Sans JP", sans-serif';
  const s = toS(dg.text); const tw = ctx.measureText(dg.str).width;
  const box = { x0: s.x - tw / 2 - 4, y0: s.y - 9, x1: s.x + tw / 2 + 4, y1: s.y + 9 };
  ctx.fillStyle = 'rgba(251,252,253,.92)'; ctx.fillRect(box.x0, box.y0, box.x1 - box.x0, box.y1 - box.y0);
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(dg.str, s.x, s.y + 0.5);
  ctx.restore();
  if (key) dimBoxes.push({ id: key, ...box });
}
// 拘束・寸法の対象が非表示レイヤーなら描かない
function conVisible(c, vis) {
  return conEnts(c).every((e) => entVisible(ENT(e))) && conPts(c).every((p) => vis.has(p));
}
// 寸法線をレイヤーの色で描くとき: 寸法の付いた図形のレイヤーを探す（2 つのレイヤーにまたがる寸法はいつもの色）
// force: 画面の設定によらず調べる（印刷用）
function dimLayerColor(force) {
  if (!force && (!settings.layerColor || !(settings.dimLayer || tool?.name === 'place'))) return () => null;
  const at = userPtLayers(); for (const id in doc.ents) for (const p of entPts(doc.ents[id])) if (p !== 'O' && !at.has(p)) at.set(p, doc.ents[id].layer);
  return (c) => { const s = new Set([...conEnts(c).map((e) => doc.ents[e]?.layer), ...conPts(c).map((p) => at.get(p))].filter(Boolean)), l = s.size === 1 && layerById([...s][0]); return l ? aciHex(l.aci) : null; };
}
function drawDims() {
  const lcol = dimLayerColor();
  dimBoxes = [];
  const vis = ptStates().vis;
  for (const id in doc.cons) {
    const c = doc.cons[id];
    if (!isDim(c) || !conVisible(c, vis)) continue;
    const dg = dimGeom(c, px(1)); if (!dg) continue;
    const k = 'k:' + id;
    drawDimGeom(dg, sel.has(k) ? COL.sel : hoverKey === k ? COL.hover : lcol(c) || (c.ref ? COL.refDim : COL.dim), id, !!c.noPrint);
  }
}

// ---------- 拘束記号 ----------
const GLYPH = {
  hor: 'M4 12h16', ver: 'M12 4v16', par: 'M6 19L13 5M11 19L18 5', perp: 'M12 4v15M4 19h16',
  equal: 'M5 9h14M5 15h14', tan: 'M12 4a6 6 0 1 0 .01 0M3 16.5h18', coll: 'M3 19l6-6M15 7l6-6M11 11l2-2',
  mid: 'M3 18h18M12 8l5 7H7z', conc: 'M12 4a8 8 0 1 0 .01 0M12 9a3 3 0 1 0 .01 0', on: 'M3 17h18M12 7a4 4 0 1 0 .01 0',
  sym: 'M12 3v18M8 7l-5 5 5 5M16 7l5 5-5 5', coin: 'M4 19l8-7 8 7M12 9a3 3 0 1 0 .01 0',
  fix: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3', hv: 'M3 18h10M17 4v12',
};
const glyphPaths = {};
function glyphPath(t) { return glyphPaths[t] || (glyphPaths[t] = new Path2D(GLYPH[t])); }

function drawGlyphs() {
  glyphBoxes = [];
  const count = new Map();
  const S = 15;
  const place = (anchorKey, base, step) => {
    const n = count.get(anchorKey) || 0; count.set(anchorKey, n + 1);
    return { x: base.x + step.x * n, y: base.y + step.y * n };
  };
  const entAnchor = (eid) => {
    const e = ENT(eid);
    if (e.type === 'line') {
      const a = toS(PT(e.a)), b = toS(PT(e.b));
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      let t = { x: b.x - a.x, y: b.y - a.y }; const l = Math.hypot(t.x, t.y) || 1; t = { x: t.x / l, y: t.y / l };
      let n = { x: -t.y, y: t.x }; if (n.y > 0) n = { x: -n.x, y: -n.y };
      return { base: { x: m.x + n.x * 13, y: m.y + n.y * 13 }, step: { x: t.x * 17, y: t.y * 17 } };
    }
    const { c, r, a0, sweep } = arcInfo(e);
    const am = e.type === 'circle' ? Math.PI / 4 : a0 + sweep / 2;
    const s = toS(G.add(c, G.polar(r, am)));
    const o = { x: Math.cos(am), y: -Math.sin(am) };
    return { base: { x: s.x + o.x * 13, y: s.y + o.y * 13 }, step: { x: -o.y * 17, y: o.x * 17 } };
  };
  const ptAnchor = (pid) => { const s = toS(PT(pid)); return { base: { x: s.x + 12, y: s.y - 13 }, step: { x: 17, y: 0 } }; };
  const vis = ptStates().vis;
  const items = [];
  const focusKeys = new Set([...sel, hoverKey].filter(Boolean));
  for (const id in doc.cons) {
    const c = doc.cons[id];
    if (isDim(c) || !conVisible(c, vis)) continue;
    const at = [];
    switch (c.type) {
      case 'hor': case 'ver': if (c.e) at.push(['e', c.e]); else at.push(['p', c.q]); break;
      case 'par': case 'perp': case 'equal': case 'tan': case 'coll': case 'conc': at.push(['e', c.e], ['e', c.f]); break;
      case 'on': case 'mid': at.push(['p', c.p]); break;
      case 'sym': at.push(['p', c.p], ['p', c.q]); break;
    }
    const k = 'k:' + id;
    // 控えめ表示: 選択・マウスを合わせた図形（や拘束そのもの）の記号だけはっきり出す
    const focus = sel.has(k) || hoverKey === k || conEnts(c).some((e) => focusKeys.has('e:' + e)) || conPts(c).some((q) => focusKeys.has('p:' + q));
    for (const [t, rid] of at) {
      const an = t === 'e' ? entAnchor(rid) : ptAnchor(rid);
      const p = place(t + rid, an.base, an.step);
      const box = { x0: p.x - S / 2, y0: p.y - S / 2, x1: p.x + S / 2, y1: p.y + S / 2 };
      if (!TILT && (box.x1 < 0 || box.x0 > W || box.y1 < 0 || box.y0 > H)) continue;
      items.push({ id, k, type: c.type, box, focus });
    }
  }
  const quiet = settings.glyphQuiet !== false;
  const drawn = quiet ? dimBoxes.map((b) => ({ ...b })) : [];   // 寸法の文字にも重ねない
  const overlaps = (b) => drawn.some((d) => b.x0 < d.x1 - 2 && b.x1 > d.x0 + 2 && b.y0 < d.y1 - 2 && b.y1 > d.y0 + 2);
  items.sort((a, b) => (b.focus ? 1 : 0) - (a.focus ? 1 : 0));
  for (const it of items) {
    const { box, k } = it;
    const faint = quiet && !it.focus;
    if (faint && overlaps(box)) continue;   // 重なる記号は省く（図形を選ぶと出る）
    drawn.push(box);
    const isSel = sel.has(k), isHov = hoverKey === k;
    ctx.save();
    if (faint) ctx.globalAlpha = 0.38;
    ctx.fillStyle = isSel ? '#d9f0ff' : isHov ? '#eaf5ff' : 'rgba(255,255,255,.95)';
    ctx.strokeStyle = isSel || isHov ? COL.sel : faint ? '#c3cbd3' : '#a9b3be';
    ctx.lineWidth = 1;
    roundRect(box.x0, box.y0, S, S, 3); ctx.fill(); ctx.stroke();
    ctx.translate(box.x0 + 1.5, box.y0 + 1.5); ctx.scale(12 / 24, 12 / 24);
    ctx.strokeStyle = isSel || isHov ? '#0070c0' : '#3b4754'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.stroke(glyphPath(it.type === 'on' ? 'on' : it.type));
    ctx.restore();
    glyphBoxes.push({ id: it.id, ...box });
  }
}
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

function drawSnap() {
  const sn = snapNow; if (!sn) return;
  const s = toS(sn);
  ctx.lineWidth = 1.5; ctx.strokeStyle = COL.snap; ctx.setLineDash([]);
  if (sn.kind === 'pt') { ctx.strokeRect(s.x - 6, s.y - 6, 12, 12); }
  else if (sn.kind === 'mid') { ctx.beginPath(); ctx.moveTo(s.x, s.y - 7); ctx.lineTo(s.x + 7, s.y + 5); ctx.lineTo(s.x - 7, s.y + 5); ctx.closePath(); ctx.stroke(); }
  else if (sn.kind === 'on') { ctx.beginPath(); ctx.moveTo(s.x - 5, s.y - 5); ctx.lineTo(s.x + 5, s.y + 5); ctx.moveTo(s.x + 5, s.y - 5); ctx.lineTo(s.x - 5, s.y + 5); ctx.stroke(); }
  for (const g of sn.guides || []) {
    const f = toS(g.from);
    ctx.setLineDash([3, 3]); ctx.strokeStyle = 'rgba(255,138,0,.8)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(s.x, s.y); ctx.stroke();
    ctx.setLineDash([]);
  }
}
function strokePreview(sh, color = COL.preview, dash = []) {
  traceShape(sh); ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.setLineDash(dash); ctx.stroke(); ctx.setLineDash([]);
}
function dotS(p, color = COL.preview) { const s = toS(p); ctx.fillStyle = '#fff'; ctx.strokeStyle = color; ctx.lineWidth = 1.3; ctx.fillRect(s.x - 2.5, s.y - 2.5, 5, 5); ctx.strokeRect(s.x - 2.5, s.y - 2.5, 5, 5); }
// 円の中心の印（寸法を付ける間）
function drawCenters() {
  ctx.lineWidth = 1.5; ctx.setLineDash([]);
  for (const id in doc.ents) {
    const e = doc.ents[id]; if (e.type !== 'circle' || !entVisible(e) || !entEditable(e)) continue;
    const s = toS(PT(e.c)), on = hoverKey === 'p:' + e.c, h = on ? 9 : Math.max(3, Math.min(6, e.r * view.s * 0.6)); ctx.strokeStyle = on ? COL.snap : COL.sel;
    ctx.beginPath(); ctx.moveTo(s.x - h, s.y); ctx.lineTo(s.x + h, s.y); ctx.moveTo(s.x, s.y - h); ctx.lineTo(s.x, s.y + h); ctx.stroke();
    if (on) { ctx.beginPath(); ctx.arc(s.x, s.y, 6, 0, TAU); ctx.stroke(); }
  }
}
function inferBadge(p, text) {
  const s = toS(p);
  ctx.font = '11px system-ui, sans-serif'; const w = ctx.measureText(text).width + 8;
  ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.strokeStyle = COL.snap; ctx.lineWidth = 1;
  roundRect(s.x + 10, s.y - 24, w, 15, 3); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#9a5200'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, s.x + 14, s.y - 16);
}

// ============================================================
// 数値入力（ヘッドアップ表示）
// ============================================================
const hud = {
  el: $('#hud'), keys: [], inputs: [],
  open(defs) {
    const keys = defs.map((d) => d.k).join();
    if (this.keys.join() === keys && !this.el.hidden) return;
    this.el.innerHTML = ''; this.keys = defs.map((d) => d.k); this.inputs = [];
    for (const d of defs) {
      const lab = document.createElement('label');
      lab.innerHTML = `<span>${d.label}</span>`;
      const inp = document.createElement('input');
      inp.type = 'text'; inp.inputMode = 'decimal'; inp.autocomplete = 'off'; inp.spellcheck = false;
      inp.dataset.k = d.k;
      inp.addEventListener('input', () => {
        inp.dataset.locked = inp.value.trim() !== '' && isFinite(evalExpr(inp.value)) ? '1' : '';
        lab.classList.toggle('locked', !!inp.dataset.locked);
        if (tool && tool.move) tool.move(mouse.sx, mouse.sy);
      });
      inp.addEventListener('keydown', (ev) => {
        if (ev.key === 'Tab') {
          ev.preventDefault();
          const i = this.inputs.indexOf(inp);
          const nx = this.inputs[(i + (ev.shiftKey ? -1 : 1) + this.inputs.length) % this.inputs.length];
          nx.focus(); nx.select();
        } else if (ev.key === 'Enter') {
          ev.preventDefault(); inp.blur();
          if (tool && tool.enter) tool.enter();
        } else if (ev.key === 'Escape') {
          ev.preventDefault(); ev.stopPropagation();
          this.unlock(); inp.blur();
          if (tool && tool.move) tool.move(mouse.sx, mouse.sy);
        }
        ev.stopPropagation();
      });
      inp.addEventListener('focus', () => inp.select());
      lab.appendChild(inp); this.el.appendChild(lab); this.inputs.push(inp);
    }
    this.el.hidden = false;
  },
  close() { this.el.hidden = true; this.el.innerHTML = ''; this.keys = []; this.inputs = []; },
  isOpen() { return !this.el.hidden && this.inputs.length > 0; },
  set(vals, sp) {
    for (const inp of this.inputs) {
      if (inp.dataset.locked || document.activeElement === inp) continue;
      const v = vals[inp.dataset.k]; inp.value = v === undefined ? '' : fmtNum(v, 2);
    }
    if (sp && lastPointerType === 'touch') { this.el.style.transform = 'translate(8px, 8px)'; return; }   // 指: 次のタップの邪魔にならないよう左上に
    if (sp) {
      sp = toV(sp); const w = this.el.offsetWidth, h = this.el.offsetHeight, y = Math.max(4, Math.min(sp.y + 18, H - h - 6)); let x = Math.min(sp.x + 18, W - w - 6);
      const pal = $('#palette').getBoundingClientRect(), o = cv.getBoundingClientRect();   // パレットの下に隠れるときは、その左へ
      if (pal.width && x + w > pal.left - o.left && x < pal.right - o.left && y < pal.bottom - o.top && y + h > pal.top - o.top) x = pal.left - o.left - w - 8;
      this.el.style.transform = `translate(${Math.max(4, x)}px, ${Math.max(4, y)}px)`;
    }
  },
  get(k) {
    const inp = this.inputs.find((i) => i.dataset.k === k);
    if (!inp || !inp.dataset.locked) return null;
    const v = evalExpr(inp.value); return isFinite(v) ? v : null;
  },
  unlock() { for (const inp of this.inputs) { inp.dataset.locked = ''; inp.parentElement.classList.remove('locked'); } },
  focused() { return this.inputs.includes(document.activeElement); },
  typeStart(ch) {
    const inp = this.inputs.find((i) => !i.dataset.locked) || this.inputs[0];
    if (!inp) return;
    inp.focus(); inp.value = ch;
    inp.dispatchEvent(new Event('input'));
    const n = inp.value.length; inp.setSelectionRange(n, n);
  },
};

// 寸法をダブルクリック: 値を編集（参照寸法は測った値なので変えられない）
function openDim(cid) {
  const c = doc.cons[cid];
  if (c.ref) { toast('参照寸法は値を変えられません（右クリック →「形を決める」をオンにすると変更できます）'); return; }
  if (dimBlock(c)) { dimBlockNote(cid); return; }   // グループ・まとまりの中
  editDim(cid);
}
// 駆動寸法 ⇔ 参照寸法
function setDimRef(ids, ref, quiet) {
  return commit(() => {
    for (const id of ids) { const c = doc.cons[id]; if (ref) c.ref = true; else { measureDim(c); delete c.ref; } }
  }, ref ? {} : { check: true, quiet: true });
}
function dimMenu(cid, x, y) {
  const k = 'k:' + cid;
  if (!sel.has(k)) { sel.clear(); sel.add(k); }
  const ids = [...sel].filter((s) => s[0] === 'k' && doc.cons[s.slice(2)] && isDim(doc.cons[s.slice(2)])).map((s) => s.slice(2));
  const c = doc.cons[cid];
  redraw();
  const chk = (on) => (on ? '✓ ' : '\u3000 ');
  const setAll = (fn) => commit(() => { for (const id of ids) fn(doc.cons[id]); });
  const opt = (key, val, dflt) => (cc) => { if (val === dflt) delete cc[key]; else cc[key] = val; };
  const circ = c.type === 'rad' || c.type === 'dia';
  const style = [
    { row: '端末', opts: END_STYLES.map((s) => ({ label: s.label, on: (c.end || 'arrow') === s.id, act: () => setAll(opt('end', s.id, 'arrow')) })) },
    { row: '大きさ', opts: END_SIZES.map((z) => ({ label: z.label, on: (c.endSz || 1) === z.v, act: () => setAll(opt('endSz', z.v, 1)) })) },
    { row: '文字の向き', opts: [['', '線に沿う'], ['h', '水平'], ['v', '垂直']].map(([v, l]) => ({ label: l, on: (c.tdir || '') === v, act: () => setAll(opt('tdir', v, '')) })) },
  ];
  if (!circ && c.type !== 'ang') {   // 円の、中心・手前のふち・向こうのふちのどこまで測るか
    const cs = [['p', 'f', 'fk'], ['q', 'g', 'gk']].map((x) => [...x, Object.values(doc.ents).find((e) => e.type === 'circle' && e.c === c[x[0]] && (!c[x[1]] || c[x[1]] === e.id)) || ENT(c[x[1]])]).filter((x) => c[x[0]] && x[3]);
    const F = dimFrame({ ...c, f: undefined, g: undefined }), dir = c.type === 'hdist' ? { x: 1, y: 0 } : c.type === 'vdist' ? { x: 0, y: 1 } : c.type === 'pldist' ? G.perp(G.norm(G.sub(PT(ENT(c.e).b), PT(ENT(c.e).a)))) : F.u;
    cs.forEach(([p, ent, k, e], i) => {
      const near = G.dot(G.sub(p === 'p' ? F.P2 : F.P1, PT(c[p])), dir) < 0 ? -1 : 1;
      style.unshift({ row: cs.length > 1 ? `円 ${i + 1}` : '測る所', opts: [[0, '円の中心'], [near, '手前のふち'], [-near, '向こうのふち']].map(([v, l]) => ({ label: l, on: (c[ent] ? c[k] : 0) === v,
        act: () => commit(() => { const at = dimLabel(c); if (v) { c[ent] = e.id; c[k] = v; } else { delete c[ent]; delete c[k]; } if (c.type === 'dist') delete c.s; measureDim(c); setDimLabel(c, at); }) })) });
    });
  }
  if (circ) {
    const C = PT(ENT(c.e).c);
    const ang0 = G.ang(G.sub(dimLabel(c), C));
    // 内側・外側: 文字も円の内・外へ移す
    const place = (where) => setAll((cc) => {
      if (cc.type !== 'rad' && cc.type !== 'dia') return;
      const e = ENT(cc.e), C2 = PT(e.c), r2 = radius(e);
      const a = G.ang(G.sub(dimLabel(cc), C2));
      if (where === 'out') cc.place = 'out'; else delete cc.place;
      setDimLabel(cc, G.add(C2, G.polar(where === 'out' ? r2 + px(26) : r2 * (cc.type === 'rad' ? 0.55 : 0.45), a)));
    });
    style.push({ row: '配置', opts: [{ label: '◎ 内側', on: c.place !== 'out', act: () => place('in') }, { label: '○→ 外側', on: c.place === 'out', act: () => place('out') }] });
    // 配置角度: 中心からの向きを 45° きざみで
    const arrowsCh = ['→', '↗', '↑', '↖', '←', '↙', '↓', '↘'];
    style.push({ row: '角度', opts: arrowsCh.map((ch, i) => ({
      label: ch, title: (i * 45) + '°', on: Math.abs(G.wrapPi(ang0 - i * Math.PI / 4)) < 1e-3,
      act: () => setAll((cc) => {
        if (cc.type !== 'rad' && cc.type !== 'dia') return;
        const C2 = PT(ENT(cc.e).c);
        setDimLabel(cc, G.add(C2, G.polar(G.dist(dimLabel(cc), C2), i * Math.PI / 4)));
      }),
    })) });
  }
  popMenu({ getBoundingClientRect: () => ({ left: x, bottom: y }) }, [
    { label: c.ref ? '値を変更（参照寸法は不可）' : '値を変更', disabled: !!c.ref, act: () => openDim(cid) },
    { sep: true },
    ...style,
    { sep: true },
    { label: chk(!c.ref) + '形を決める（オフ: 参照寸法＝測って表示するだけ）', act: () => { if (!setDimRef(ids, !c.ref)) toast('形がもう決まっているので、形を決める寸法にはできません'); } },
    { label: chk(!c.noPrint) + '図面に出す（オフ: 画面だけ・DXFに出さない）', act: () => commit(() => { for (const id of ids) { if (c.noPrint) delete doc.cons[id].noPrint; else doc.cons[id].noPrint = true; } }) },
    { sep: true },
    { label: '削除', danger: true, act: () => { commit(() => deleteItems(ids.map((i) => 'k:' + i))); sel.clear(); } },
  ]);
}

// 線・円・円弧の右クリック: 実線 ⇔ 作図線、矢印（線だけ）
function lineMenu(eid, x, y) {
  const k = 'e:' + eid;
  if (!sel.has(k)) { sel.clear(); sel.add(k); growSel(); }
  const ids = [...sel].filter((s) => s[0] === 'e' && ENT(s.slice(2)) && ENT(s.slice(2)).type === 'line').map((s) => s.slice(2));
  const e = ENT(eid);
  const geo = [...sel].filter((s) => s[0] === 'e' && isGeo(ENT(s.slice(2)))).map((s) => s.slice(2));   // 線の種類は、選んだ線・円・円弧の全部が対象
  redraw();
  const setAll = (fn) => commit(() => { for (const id of ids) fn(ENT(id)); });
  const all = (on) => geo.every((id) => !!ENT(id).cons === on);
  popMenu({ getBoundingClientRect: () => ({ left: x, bottom: y }) }, [
    { row: '線の種類', opts: [[false, '― 実線'], [true, '- - 作図線']].map(([v, l]) => ({ label: l, title: 'X キーでも切り替えられます', on: all(v), act: () => { if (!all(v)) commit(() => { for (const id of geo) ENT(id).cons = v; }); } })) },
    ...(e.type !== 'line' ? [] : [{ row: '矢印', opts: [['', '― なし'], ['b', '→ 終点'], ['a', '← 始点'], ['ab', '↔ 両端']].map(([v, l]) => ({
      label: l, on: (e.arw || '') === v, act: () => setAll((ee) => { if (v) ee.arw = v; else { delete ee.arw; delete ee.arwSt; } }),
    })) },
    { row: '形', opts: END_STYLES.filter((s) => s.id !== 'none').map((s) => ({
      label: s.label, on: (e.arwSt || 'arrow') === s.id,
      act: () => setAll((ee) => { if (!ee.arw) ee.arw = 'b'; if (s.id === 'arrow') delete ee.arwSt; else ee.arwSt = s.id; }),
    })) },
    { row: '大きさ', opts: END_SIZES.map((z) => ({
      label: z.label, on: (e.arwSz || 1) === z.v,
      act: () => setAll((ee) => { if (!ee.arw) ee.arw = 'b'; if (z.v === 1) delete ee.arwSz; else ee.arwSz = z.v; }),
    })) },
    ...detachRow(e)]),
    ...blockRow(e),
    ...(EMBED ? [] : [{ label: '選択中の図形だけ印刷…', act: () => printDialog(true) }, ...(EDITION ? [] : [{ label: '3D に持っていく…', act: to3d }])]),
  ]);
}
// まとまり（キレイで作った、形ごと動く組）の右クリック
function blockRow(e) {
  const one = entGrpId(e.id), many = [...sel].filter((k) => k[0] === 'e').length > 1 && !(one && [...sel].every((k) => keyGroup(k) === one));
  const grow = [...(many ? [{ label: 'まとめる', title: '選んだ図形を 1 つのグループにします（Ctrl+G）', act: groupSel }] : []), ...(one ? [{ label: '解除', title: '1 つずつ直せるようにします（Ctrl+Shift+G）', act: ungroupSel }] : [])];
  const gr = [...(grow.length ? [{ row: 'グループ', opts: grow }] : []), ...(EMBED ? [] : [{ label: 'テンプレートに登録…', act: myAddDialog }])], p0 = PT(entPts(e)[0]); if (!p0.bk || p0.grp) return gr;
  const { bk, row } = p0, all = Object.values(doc.pts), linked = all.some((p) => p.row === row && p.bk !== bk);
  return [...gr, { row: 'まとまり', opts: [
    ...(linked ? [{ label: '上下のつながりを外す', title: 'この図だけ、上下にも別に動かせるようにします', act: () => { if (commit(() => { const r = nid('b'); for (const p of all) if (p.bk === bk) p.row = r; })) toast('この図だけ、上下にも別に動かせます'); } }] : []),
    { label: '解く', title: '形ごと動く組をやめて、線を 1 本ずつ直せるようにします', act: () => { if (commit(() => { for (const p of all) if (p.bk === bk) { delete p.bk; delete p.row; } })) toast('まとまりを解きました。線を 1 本ずつ動かせます'); } },
  ] }];
}

// 点の右クリック: くっついた点を切り離す
// 右クリック用: 表示の有無に関係なく、線や円につながった近くの点を探す
function nearPt(sx, sy, tol) {
  const used = new Set(); for (const id in doc.ents) { const e = doc.ents[id]; if (e.type !== 'text' && entEditable(e)) for (const q of entPts(e)) used.add(q); }
  let best = null, bd = tol;
  for (const id of used) { const P0 = PT(id); if (!P0 || P0.anno) continue; const s = toS(P0); const d = Math.hypot(s.x - sx, s.y - sy); if (d < bd) { bd = d; best = id; } }
  return best;
}
function ptUsers(pid) { return Object.values(doc.ents).filter((e) => entPts(e).includes(pid)); }
function detachPoint(pid) {
  const P0 = PT(pid); if (!P0) return;
  const users = ptUsers(pid).filter((e) => e.type !== 'text');
  const swap = (e, from, to) => { for (const f of ['a', 'b', 'c', 'p']) if (e[f] === from) e[f] = to; };
  if (P0.fixed) {
    // 原点（固定点）: 図形側に新しい点を作って原点から離す。拘束も図形側へ移す
    if (!users.length) return;
    commit(() => {
      const np = addPt(P0.x, P0.y);
      for (const e of users) swap(e, pid, np);
      for (const id in doc.cons) { const c = doc.cons[id]; for (const f of PT_FIELDS) if (c[f] === pid) c[f] = np; }
      for (const id in doc.pts) if (doc.pts[id].follow === pid) doc.pts[id].follow = np;   // 注記も図形の方に付ける
    }) && toast('原点から切り離しました（図形をドラッグして動かせます）');
    return;
  }
  if (users.length < 2) return;
  // ふつうの共有点: 1つめの図形以外に新しい点を作る（拘束は1つめの図形に残る）
  if (commit(() => { for (const e of users.slice(1)) swap(e, pid, addPt(P0.x, P0.y, blockOf([pid]))); })) toast(`${users.length} つの図形の端点を切り離しました`);
}
function canDetach(pid) {
  const P0 = PT(pid); if (!P0) return false;
  const n = ptUsers(pid).filter((e) => e.type !== 'text').length;
  return P0.fixed ? n > 0 : n > 1;
}
function detachRow(e) {
  const opts = [];
  for (const [f, l] of [['a', '始点'], ['b', '終点']]) {
    const pid = e[f]; if (!canDetach(pid)) continue;
    opts.push({ label: PT(pid).fixed ? l + 'を原点から' : l + 'を', act: () => detachPoint(pid) });
  }
  return opts.length ? [{ row: '切り離す', opts }] : [];
}
function pointMenu(pid, x, y) {
  const P0 = PT(pid); if (!P0) return;
  const n = ptUsers(pid).filter((e) => e.type !== 'text').length;
  const can = P0.fixed ? n > 0 : n > 1;
  sel.clear(); sel.add('p:' + pid); redraw();
  popMenu({ getBoundingClientRect: () => ({ left: x, bottom: y }) }, [
    { label: P0.fixed ? '原点から切り離す' : 'くっついた点を切り離す', disabled: !can, act: () => detachPoint(pid) },
    ...(P0.grp ? [{ label: 'グループを解除', act: () => { sel.clear(); sel.add('p:' + pid); growSel(); ungroupSel(); } }] : []),
  ]);
}

// 寸法値の編集ボックス。開いている間は、ほかの寸法をクリックするとその数値が入る
let dimEdit = null;   // { cid, inp }
const pickDim = (sx, sy) => pick(sx, sy, { pts: false, ents: false, glyphs: false });
// 数値を写せる寸法（長さどうし・角度どうし）のキー
function dimSource(sx, sy) {
  const k = dimEdit && pickDim(sx, sy), id = k && k.slice(2);
  return k && id !== dimEdit.cid && (doc.cons[id].type === 'ang') === (doc.cons[dimEdit.cid].type === 'ang') ? k : null;
}
function insertDimValue(k) {
  const i = dimEdit.inp;
  i.setRangeText(fmtNum(doc.cons[k.slice(2)].v, 4), i.selectionStart, i.selectionEnd, 'end');
  i.focus();
}
function editDim(cid) {
  if (dimEdit) dimEdit.finish();   // 前の入力欄が開いていたら、入れかけの値を先に反映する
  const c = doc.cons[cid]; if (!c) return;
  const old = $('#dim-edit'); if (old) old.remove();
  const s = toV(toS(dimGeom(c, px(1)).text));
  const inp = document.createElement('input');
  inp.id = 'dim-edit'; inp.type = 'text'; inp.inputMode = 'decimal'; inp.value = fmtNum(c.v, 4);
  inp.style.left = (s.x - 45) + 'px'; inp.style.top = (s.y - 13) + 'px';
  stage.appendChild(inp);
  const init = inp.value, t0 = performance.now();
  setHint('値を入力して Enter（1200/2 のような式も可）。ほかの寸法をクリックすると、その数値が入ります');
  let done = false, clicked = false;
  // 開いた直後のクリック（配置のダブルクリックなど）と、開いてから最初のクリック、ダブルクリックでは、数字全体を選んだままにする
  // （入力欄をもう一度クリックしただけで選択が外れ、打った数字が元の数字に混ざるのを防ぐ。2 回目からのクリックは、その位置にカーソル）
  inp.addEventListener('mousedown', (ev) => {
    const first = !clicked && inp.value === init; clicked = true;
    if (performance.now() - t0 < 500 || first) { ev.preventDefault(); inp.focus(); inp.select(); }
  });
  inp.addEventListener('dblclick', () => inp.select());
  let overInp = false;   // 入力欄の上にマウスがある（閉じたとき、その下の図形を光らせる）
  inp.addEventListener('pointermove', (ev) => { const q = evPos(ev); mouse.sx = q.sx; mouse.sy = q.sy; overInp = true; });
  inp.addEventListener('pointerleave', () => { overInp = false; });
  // クリック直後はキャンバスにフォーカスが戻るので少し待ってから
  setTimeout(() => { if (done) return; inp.focus(); inp.select(); inp.addEventListener('blur', finish); }, 0);
  const close = () => { if (!done) { done = true; inp.remove(); if (dimEdit === me) { dimEdit = null; hoverKey = null; setHint(tool.hint); redraw(); } cv.focus(); } };
  const valid = (v) => isFinite(v) && v > 0 && !(c.type === 'ang' && v >= 180);
  // 閉じたあと、マウスを動かさなくても、下にあるものが光るようにする
  const over = () => mouse.inside || overInp || mouse.onEdit || inp.matches(':hover');   // 閉じる前に聞く
  const rehover = (on) => { mouse.onEdit = false; if (!dimEdit && on && tool && tool.move && !pan) { try { tool.move(mouse.sx, mouse.sy, { shiftKey: mouse.shift, buttons: 0 }); } catch {} } };
  // Enter を押さずにほかの所をクリックしたとき: 書き換えてあれば、その値を使う（黙って捨てない）
  const finish = () => {
    if (done) return;
    const txt = inp.value.trim(), on = over();
    if (txt === '' || txt === init) { close(); rehover(on); return; }
    const v = evalExpr(txt);
    close();
    if (valid(v)) setDimValue(cid, v); else toast('入力した値は使えないので、元の値のままにしました');
    rehover(on);
  };
  const me = dimEdit = { cid, inp, finish };
  inp.addEventListener('keydown', (ev) => {
    ev.stopPropagation();
    if (ev.key === 'Enter') {
      const v = evalExpr(inp.value), on = over();
      if (!valid(v)) { toast('正しい値を入力してください'); return; }
      close(); setDimValue(cid, v); rehover(on);
    } else if (ev.key === 'Escape') { const on = over(); close(); rehover(on); }
  });
}
function setDimValue(cid, v) {
  if (commit(() => { doc.cons[cid].v = v; }, { quiet: true })) return true;
  // 一気に変えると解けないことがあるので少しずつ変える
  const ok = commit(() => {
    const c = doc.cons[cid]; const v0 = c.v;
    for (let i = 1; i <= 12; i++) { c.v = v0 + (v - v0) * i / 12; if (!solveAll()) return false; }
  }, { quiet: true });
  const c = doc.cons[cid], ps = [...conPts(c), ...conEnts(c).flatMap((x) => entPts(ENT(x)))].map(PT);
  if (!ok) toast('この値では形を作れません（ほかの寸法や拘束と合いません）。元の値に戻しました' + (ps.some((p) => p.bk) ? '。グループやまとまりの中の形は変わらないので、解除すると変えられることがあります' : ''));
  return ok;
}

// ============================================================
// ツール
// ============================================================
const TOOLS = {};

function setTool(name, arg) {
  if (tool && tool.stop) tool.stop();
  hud.close(); snapNow = null; hoverKey = null;
  tool = TOOLS[name](arg);
  tool.name = name; tool.arg = arg;
  if (tool.start) tool.start();
  setHint(tool.hint);
  updateRibbon();
  if (mouse.inside && tool.move) tool.move(mouse.sx, mouse.sy);
  redraw();
}

// ---------- 選択 ----------
TOOLS.select = () => {
  let st = null, onMark = null, onIn = null;   // onMark・onIn = カーソルを乗せた配線の印・線の途中の記号
  const T = {
    hint: (EMBED ? 'Shift+ドラッグ: 回して見る／' : '') + 'クリックで選択（Shiftで追加）／ドラッグで移動／空白をドラッグで範囲選択（左→右: 囲む・右→左: 交差）／寸法: ダブルクリックで値を変更・右クリックで表示（端末・文字の向き・内側外側・角度）／線: 右クリックで矢印／右ボタンを押したままドラッグ: 画面を動かす・何もない所で短く押す: メニュー',
    edge(k, sx, sy) { return !k || (k[0] === 'e' && ['sym', 'wire'].includes(ENT(k.slice(2)).type)) ? window.ktEdgeHit?.(sx, sy) || null : null; },
    down(ev, sx, sy) {
      if (ev.button !== 0) return;
      const add = ev.shiftKey || ev.ctrlKey || ev.metaKey, inl = add ? null : ktInHit(sx, sy), end = add || inl ? null : ktEndHit(sx, sy); ktInSel = inl;
      if (inl) { sel = new Set(['e:' + inl.id]); st = { mode: 'press', k: 'e:' + inl.id, in: inl, sx, sy, w: toW(sx, sy) }; setHint('線の途中の記号: ドラッグで線の上を動かす／Delete で消す／右クリックで施工区分'); redraw(); return; }   // 通電金具など
      if (end) { st = { mode: 'press', k: 'e:' + end.id, end: end.end, sx, sy, w: toW(sx, sy) }; redraw(); return; }   // 配線の端の ○
      let k = pick(sx, sy); const mark = add ? null : ktMarkHit(sx, sy, k), edge = add || mark ? null : T.edge(k, sx, sy); if (mark || edge) k = 'e:' + (mark || edge.id);   // 記号のふち → 線の端
      const g = k && keyGroup(k), ks = g ? groupKeys(g) : [k];   // グループは全体を選ぶ
      if (g && !ks.includes(k)) k = ks.find((x) => x[0] === 'e') || k;
      if (k) {
        if (add) { const on = !sel.has(k); for (const x of ks) if (on) sel.add(x); else sel.delete(x); }
        else if (!sel.has(k)) { sel.clear(); for (const x of ks) sel.add(x); }
        st = { mode: 'press', k, sx, sy, w: toW(sx, sy), add, ...(edge ? { end: edge.end } : {}), ...(mark ? { mark } : {}) };
        followLayer(k);   // 触った図形のレイヤーを作図するレイヤーに
        setHint(ktOneWire() ? KT_WIRE_HINT : T.hint);
      } else {
        if (!add) sel.clear();
        st = { mode: 'box', sx, sy, ex: sx, ey: sy, w0: toW(sx, sy) };   // 始点は図面の位置で覚える（自動スクロールしてもずれない）
      }
      redraw();
    },
    move(sx, sy) {
      if (!st) { onIn = ktInHit(sx, sy); if (onIn) { onMark = null; hoverKey = null; redraw(); return; } const k = pick(sx, sy); onMark = window.ktMarkHit?.(sx, sy, k) || null; const edge = onMark ? null : T.edge(k, sx, sy); hoverKey = onMark ? 'e:' + onMark : edge ? 'e:' + edge.id : k; redraw(); return; }
      if (st.mode === 'press' && Math.hypot(sx - st.sx, sy - st.sy) > 4) beginDrag(st);
      if (st.mode === 'drag') dragTo(st, sx, sy);
      if (st.mode === 'box') { const s0 = toS(st.w0); st.sx = s0.x; st.sy = s0.y; st.ex = sx; st.ey = sy; }
      redraw();
    },
    up() {
      if (st && st.mode === 'drag') endDrag(st);
      else if (st && st.mode === 'box') boxSelect(st);
      st = null; redraw();
    },
    dbl(sx, sy) {
      const k = pick(sx, sy);
      if (!k) { if (inTitleBlock(toW(sx, sy))) editSheet(); return; }
      const [t, id] = splitKey(k);
      if (t === 'k' && isDim(doc.cons[id])) openDim(id);
      else if (t === 'e' && ENT(id).type === 'text') openTextEditor(PT(ENT(id).p), id);
      else if (t === 'e' && isKt(ENT(id))) ktEdit(id);
      else if (t === 'e' && ENT(id).type === 'hatch') setTool('hatch', id);
      else if (t === 'e' && !entGrpId(id)) { for (const e of connectedEnts(id)) sel.add('e:' + e); redraw(); }
    },
    reset() { st = null; },
    abort() {   // 指 2 本の操作になったとき: 1 本目で動かしかけた分を戻す
      if (st && st.mode === 'drag' && st.before) { restore(st.before); reanalyze(); }
      st = null; hoverKey = snapNow = null; redraw();
    },
    esc() { if (st?.kind !== 'ktend') return false; st = null; hoverKey = snapNow = null; redraw(); return true; },   // つなぎ直しをやめる
    get grab() { return st?.kind === 'ktend' && st.moved ? st.eid : null; },   // つなぎ直している配線（元の線は描かない）
    draw() {
      drawGroups(); const inl = ktInCur(); if (onIn && !st) ktInRing(onIn); if (inl) ktInRing(inl, true); if (st?.in) return; if (st?.kind === 'ktend') ktEndDraw(st); else if (st?.kind === 'ktmark') ktMarkRing(st.mark, true); else if (!st || st.mode === 'press') window.ktEndMarks?.(st?.mark || onMark);
      if (!st || st.mode !== 'box') return;
      const x0 = Math.min(st.sx, st.ex), y0 = Math.min(st.sy, st.ey);
      const w = Math.abs(st.ex - st.sx), h = Math.abs(st.ey - st.sy);
      const crossing = boxLeft(st);
      ctx.fillStyle = crossing ? 'rgba(69,173,101,.08)' : 'rgba(29,106,214,.08)';
      ctx.strokeStyle = crossing ? '#45ad65' : '#1d6ad6'; ctx.lineWidth = 1;
      ctx.setLineDash(crossing ? [5, 3] : []);
      ctx.fillRect(x0, y0, w, h); ctx.strokeRect(x0 + 0.5, y0 + 0.5, w, h); ctx.setLineDash([]);
    },
  };
  return T;
};

function connectedEnts(eid) {
  const out = new Set([eid]); const queue = [eid];
  const byPt = new Map();
  for (const id in doc.ents) {
    const e = doc.ents[id]; if ((e.type !== 'line' && e.type !== 'arc') || !entEditable(e)) continue;
    for (const p of [e.a, e.b]) { if (!byPt.has(p)) byPt.set(p, []); byPt.get(p).push(id); }
  }
  while (queue.length) {
    const e = ENT(queue.pop()); if (e.type !== 'line' && e.type !== 'arc') continue;
    for (const p of [e.a, e.b]) for (const n of byPt.get(p) || []) if (!out.has(n)) { out.add(n); queue.push(n); }
  }
  return out;
}

function savePositions() {
  const p = {}, r = {};
  for (const id in doc.pts) p[id] = [doc.pts[id].x, doc.pts[id].y];
  for (const id in doc.ents) if (doc.ents[id].type === 'circle') r[id] = doc.ents[id].r;
  return { p, r };
}
function restorePositions(s) {
  for (const id in s.p) if (doc.pts[id]) { doc.pts[id].x = s.p[id][0]; doc.pts[id].y = s.p[id][1]; }
  for (const id in s.r) if (doc.ents[id]) doc.ents[id].r = s.r[id];
}
function beginDrag(st) {
  const [t, id] = splitKey(st.k);
  st.mode = 'drag'; st.before = snapshot(); st.lock = new Set(); st.base = {};
  if (t === 'e' && ktBeginDrag(st, id)) return;
  if (t === 'k') {
    if (isDim(doc.cons[id])) { st.kind = 'dim'; st.cid = id; } else st.mode = 'none';
    return;
  }
  if (t === 'e' && ENT(id).type === 'circle' && !PT(ENT(id).c).bk && !(sel.size > 1 && sel.has(st.k))) {
    st.kind = 'radius'; st.eid = id; st.lock.add(id + '.r'); return;
  }
  const keys = sel.has(st.k) && sel.size > 1 ? [...sel] : [st.k];
  const pts = new Set();
  for (const k of keys) {
    const [kt, kid] = splitKey(k);
    if (kt === 'p') pts.add(kid);
    else if (kt === 'e' && doc.ents[kid]) {
      const e = doc.ents[kid];
      if (e.type === 'wire') { ktFreeEnds(e).forEach((p) => pts.add(p)); continue; }   // 記号につないだ端は、記号が動いたときだけ動く
      for (const x of e.type === 'hatch' ? hatchEnts(e) : [kid]) if (doc.ents[x]) entPts(doc.ents[x]).forEach((p) => pts.add(p));
    }
  }
  ktJoinPts(pts); for (const p of [...pts]) if (doc.pts[p].fixed) pts.delete(p);
  if (!pts.size && keys.every((k) => ENT(k.slice(2))?.type === 'wire')) { st.mode = 'none'; return; }
  if (!pts.size) { st.mode = 'none'; toast('固定されているため動かせません'); return; }
  st.kind = 'move';
  const mv = blockMove(pts);
  if (!mv.size) { st.mode = 'none'; toast('まとまりの中に、固定した点かロックしたレイヤーの図形があるため動かせません'); return; }
  for (const [p, m] of mv) {   // まとまりの点は形ごと動く。上下がつながった相手は、上下だけ付いてくる
    st.base[p] = { x: PT(p).x, y: PT(p).y, mx: m.x, my: m.y }; if (m.x) st.lock.add(p);
  }
}
function dragTo(st, sx, sy) {
  const w = toW(sx, sy);
  if (st.kind === 'dim') { setDimLabel(doc.cons[st.cid], w); return; }
  if (st.kind === 'ktbend' || st.kind === 'move') ktJoinsBack(st);
  if (st.kind === 'ktbend') { ktBend(st, w); followAnno(); return; }
  if (st.kind === 'ktmark') { ktMarkMove(st, w); return; }
  if (st.kind === 'ktin') { ktInMove(st, w); return; }
  if (st.kind === 'ktend') { ktEndMove(st, sx, sy); return; }
  const prev = savePositions();
  if (st.kind === 'radius') {
    ENT(st.eid).r = Math.max(G.dist(w, PT(ENT(st.eid).c)), px(2));
  } else {
    const { dx, dy } = ktDragMove(st, w.x - st.w.x, w.y - st.w.y);
    for (const p in st.base) { const b = st.base[p]; PT(p).x = b.x + (b.mx ? dx : 0); PT(p).y = b.y + (b.my ? dy : 0); }
  }
  if (!st.slide && solveAll({ lock: st.lock, maxIt: 25 })) return;
  // 動かせない方向がある → 動ける方向だけ、マウスに一番近い所へ（以後のドラッグ中は初めからこちらで解く）
  if (st.kind === 'move') { st.slide = true; if (solveAll({ hold: st.lock, maxIt: 40 })) return; }
  if (solveAll({ maxIt: 40 })) return;
  restorePositions(prev);
}
function endDrag(st) {
  if (st.kind === 'ktend') { ktEndDrop(st); return; }
  snapNow = null;
  if (st.kind !== 'dim') { solveAll(); reanalyze(); }
  pushUndo(st.before);
}
const boxLeft = (st) => toV({ x: st.ex, y: st.ey }).x < toV({ x: st.sx, y: st.sy }).x;   // 右→左に囲んでいる（見えている向きで）
function boxSelect(st) {
  if (Math.abs(st.ex - st.sx) < 3 && Math.abs(st.ey - st.sy) < 3) return;
  const crossing = boxLeft(st);
  const a = toW(Math.min(st.sx, st.ex), Math.max(st.sy, st.ey)), b = toW(Math.max(st.sx, st.ex), Math.min(st.sy, st.ey));
  const r = { x0: a.x, y0: a.y, x1: b.x, y1: b.y };
  const inside = (p) => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1;
  for (const id in doc.ents) {
    const e = doc.ents[id];
    if (!entEditable(e)) continue;
    const sm = entSamples(e, 48);
    let hit;
    if (crossing) { hit = false; for (let i = 0; i + 1 < sm.length && !hit; i++) hit = G.segRect(sm[i], sm[i + 1], r); }
    else hit = sm.every(inside);
    if (hit) sel.add('e:' + id);
  }
  const pe = ptStates().edit;
  for (const id in doc.pts) if (doc.pts[id].user && pe.has(id) && inside(doc.pts[id])) sel.add('p:' + id);
  const sr = { x0: Math.min(st.sx, st.ex), x1: Math.max(st.sx, st.ex), y0: Math.min(st.sy, st.ey), y1: Math.max(st.sy, st.ey) };
  for (const bx of dimBoxes) {
    const ok = crossing ? !(bx.x1 < sr.x0 || bx.x0 > sr.x1 || bx.y1 < sr.y0 || bx.y0 > sr.y1) : (bx.x0 >= sr.x0 && bx.x1 <= sr.x1 && bx.y0 >= sr.y0 && bx.y1 <= sr.y1);
    if (ok) sel.add('k:' + bx.id);
  }
  growSel();
  // 囲んだ図形でいちばん多いレイヤーを作図するレイヤーに
  const cnt = new Map();
  for (const k of sel) if (k[0] === 'e') { const l = keyLayer(k); if (l) cnt.set(l, (cnt.get(l) || 0) + 1); }
  let best = null; for (const [l, n] of cnt) if (!best || n > cnt.get(best)) best = l;
  if (best) followLayer('e:' + [...sel].find((k) => k[0] === 'e' && keyLayer(k) === best).slice(2));
}

// Shift を押している間、A から引く線の角度を 15° 刻みにそろえる。
// 図形の線の近くでは、角度を保ったままその線の上で止める。戻り値 { sn, B, infer }
const ANG_STEP = Math.PI / 12;
function angleSnap(A, sn, sx, sy, ex) {
  const d = G.sub(sn, A); if (G.len(d) * view.s < 3) return null;
  const k = ((Math.round(Math.atan2(d.y, d.x) / ANG_STEP) % 24) + 24) % 24, u = k % 6 ? G.polar(1, k * ANG_STEP) : [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }][k / 6];
  const at = (t) => G.add(A, G.mul(u, t)), near = (p) => { const s = toS(p); return Math.hypot(s.x - sx, s.y - sy) < 60; };
  const hit = (s) => {   // 吸い付いた先が、この向きの線の上にあるか
    if (s.kind === 'pt' || s.kind === 'mid') { const v = G.sub(s, A); if (G.dot(v, u) > 0 && Math.abs(G.cross(u, v)) < 1e-6) return { ...s, guides: [] }; if (s.kind === 'pt') return null; }
    if (s.kind !== 'on' && s.kind !== 'mid') return null;
    const e = ENT(s.eid), ts = [];
    if (e.type === 'line') {
      const p = PT(e.a), v = G.sub(PT(e.b), p), c = G.cross(u, v); if (Math.abs(c) < 1e-9 * G.len(v)) return null;
      const w = G.sub(p, A), q = G.cross(w, u) / c; if (q >= 0 && q <= 1) ts.push(G.cross(w, v) / c);
    } else {
      const { c, r } = arcInfo(e), w = G.sub(A, c), b = G.dot(w, u), q = b * b - G.dot(w, w) + r * r; if (q < 0) return null;
      ts.push(...[-1, 1].map((m) => -b + m * Math.sqrt(q)).filter((t) => nearestOnEnt(e, at(t)).d < 1e-6));
    }
    const p = ts.filter((t) => t * view.s > 3).map(at).filter(near).sort((a, b) => G.dist(a, sn) - G.dist(b, sn))[0];
    return p ? { kind: 'on', eid: s.eid, x: p.x, y: p.y, guides: [] } : null;
  };
  const B = at(G.dot(d, u)), s = toS(B), r = hit(sn) || hit(snapPoint(s.x, s.y, { exclude: ex })) || { kind: 'none', ...B, guides: [] };
  return { sn: r, B: { x: r.x, y: r.y }, infer: k % 12 === 0 ? 'hor' : k % 12 === 6 ? 'ver' : null };
}

// ---------- 線分（連続線・接線円弧） ----------
TOOLS.line = () => {
  let chain = null;   // { startSnap, cur, first, prev }
  let pv = null;      // { A, B, sn, infer }
  let arc = null;     // 接線円弧 { sx, sy, active, pv }
  const exclude = () => new Set(chain && chain.cur ? [chain.cur] : []);
  const T = {
    hint: 'クリックで始点 → クリックで連続線。数字キーで長さ入力（Tabで角度）。Shift を押しながらで角度が 15° 刻み。終点からドラッグで接線円弧。Esc／右クリックで終了',
    reset() { chain = null; pv = null; arc = null; hud.close(); },
    get n() { return chain ? 1 : 0; },   // クリックした数（練習の案内用。ほかの道具も同じ）
    curPos() { return chain.cur ? PT(chain.cur) : chain.startSnap; },
    down(ev, sx, sy) {
      if (ev.button === 2) { T.reset(); redraw(); return; }
      if (ev.button !== 0) return;
      if (!chain) {
        chain = { startSnap: snapPoint(sx, sy), cur: null, first: null, prev: null };
        hud.open([{ k: 'len', label: '長さ' }, { k: 'ang', label: '角度' }]);
        T.move(sx, sy); return;
      }
      if (chain.cur && chain.prev) {
        const s = toS(PT(chain.cur));
        if (Math.hypot(s.x - sx, s.y - sy) < 9) { arc = { sx, sy, active: false, pv: null }; return; }
      }
      T.place();
    },
    move(sx, sy) {
      if (arc) {
        if (!arc.active && Math.hypot(sx - arc.sx, sy - arc.sy) > 5) arc.active = true;
        if (arc.active) { T.arcPreview(sx, sy); redraw(); return; }
      }
      if (!chain) { snapNow = snapPoint(sx, sy); redraw(); return; }
      const A = T.curPos();
      let sn = snapPoint(sx, sy, { exclude: exclude(), extraPts: chain.cur ? [] : [A] });
      let B = { x: sn.x, y: sn.y }, infer = null;
      const L = hud.get('len'), ANG = hud.get('ang');
      if (ANG !== null) {
        const dir = G.polar(1, ANG * Math.PI / 180);
        const len = L !== null ? L : G.dot(G.sub(B, A), dir);
        B = G.add(A, G.mul(dir, len));
        sn = { kind: 'none', x: B.x, y: B.y, guides: [] };
        const a = G.wrap2pi(ANG * Math.PI / 180);
        if (Math.abs(Math.sin(a)) < 1e-9) infer = 'hor'; else if (Math.abs(Math.cos(a)) < 1e-9) infer = 'ver';
      } else {
        if (L !== null && sn.kind !== 'none') sn = { kind: 'none', x: B.x, y: B.y, guides: [] };
        const fix = mouse.shift && angleSnap(A, sn, sx, sy, exclude());
        if (fix) { ({ sn, B, infer } = fix); if (L !== null && sn.kind !== 'none') sn = { kind: 'none', x: B.x, y: B.y, guides: [] }; }
        else if (setOn('infer') && sn.kind !== 'pt' && sn.kind !== 'on' && sn.kind !== 'mid') {
          const d = G.sub(B, A); const sdx = Math.abs(d.x) * view.s, sdy = Math.abs(d.y) * view.s;
          if (sdy < 7 && sdx > 12) { B.y = A.y; infer = 'hor'; sn.guides = sn.guides.filter((g) => g.axis !== 'y'); }
          else if (sdx < 7 && sdy > 12) { B.x = A.x; infer = 'ver'; sn.guides = sn.guides.filter((g) => g.axis !== 'x'); }
          else if (chain.prev && ENT(chain.prev).type === 'line') {
            const pd = outTangent(chain.prev, chain.cur);
            const nd = G.norm(d); const pp = G.perp(pd);
            if (Math.abs(G.dot(nd, pd)) < Math.sin(2 * Math.PI / 180) && G.len(d) * view.s > 12) {
              B = G.add(A, G.mul(pp, G.dot(d, pp))); infer = 'perp'; sn.guides = [];
            }
          }
        }
        if (L !== null) { B = G.add(A, G.mul(G.norm(G.sub(B, A)), L)); sn.guides = []; }
        sn.x = B.x; sn.y = B.y;
      }
      pv = { A, B, sn, infer };
      snapNow = sn;
      hud.set({ len: G.dist(A, B), ang: G.ang(G.sub(B, A)) * 180 / Math.PI }, toS(B));
      redraw();
    },
    up(ev, sx, sy) {
      if (!arc) return;
      const a = arc; arc = null;
      if (a.active && a.pv) T.placeArc(a.pv);
      T.move(sx, sy);
    },
    place() {
      if (!pv) return;
      const { sn, B, infer } = pv;
      if (sn.kind === 'pt' && sn.pid === chain.cur) return;
      if (G.dist(pv.A, B) * view.s < 2 && sn.kind !== 'pt') return;
      const L = hud.get('len');
      let res = null;
      const ok = commit(() => {
        const autos = [];
        const a = chain.cur || ptFromSnap(chain.startSnap, autos);
        const b = ptFromSnap(sn, autos, B.x, B.y);
        if (a === b) return false;
        const l = addLine(a, b, settings.construction);
        if (infer === 'hor' || infer === 'ver') autos.push({ type: infer, e: l });
        if (infer === 'perp') autos.push({ type: 'perp', e: chain.prev, f: l });
        for (const o of autos) addAutoCon(o);
        if (L !== null) addCon({ type: 'dist', p: a, q: b, v: L, pos: { t: 0, h: px(22) } });
        res = { a, b, l };
      }, { check: L !== null });
      if (!ok || !res) return;
      if (!chain.first) chain.first = res.a;
      hud.unlock();
      if (res.b === chain.first) { T.reset(); snapNow = null; }
      else { chain.cur = res.b; chain.prev = res.l; }
      T.move(mouse.sx, mouse.sy);
    },
    arcPreview(sx, sy) {
      const S = PT(chain.cur); const t = outTangent(chain.prev, chain.cur);
      const sn = snapPoint(sx, sy, { exclude: exclude() });
      const E = { x: sn.x, y: sn.y }; const n = G.perp(t);
      const den = G.dot(n, G.sub(S, E));
      snapNow = sn;
      if (Math.abs(den) * view.s < 0.5) { arc.pv = null; return; }
      const s = -G.dot(G.sub(S, E), G.sub(S, E)) / (2 * den);
      const C = G.add(S, G.mul(n, s));
      arc.pv = { S, E, C, r: Math.abs(s), ccw: s > 0, sn };
    },
    placeArc(a) {
      let res = null;
      commit(() => {
        const autos = [];
        const e = ptFromSnap(a.sn, autos);
        if (e === chain.cur) return false;
        const c = addPt(a.C.x, a.C.y);
        const id = a.ccw ? addArc(c, chain.cur, e, settings.construction) : addArc(c, e, chain.cur, settings.construction);
        addAutoCon(makeTan(chain.prev, id));
        for (const o of autos) addAutoCon(o);
        res = { e, id };
      });
      if (!res) return;
      if (res.e === chain.first) T.reset(); else { chain.cur = res.e; chain.prev = res.id; }
    },
    enter() { if (chain && pv) T.place(); },
    get drawn() { return !!chain?.prev; },   // 1 本でも引いたあとの Esc は「選択」に戻る（引いた線をすぐ選べる）。始点だけなら、始点をやめる。右クリックは区切るだけ
    esc() { if (chain) { T.reset(); redraw(); return true; } return false; },
    dbl() { T.reset(); redraw(); },
    draw() {
      if (arc && arc.active && arc.pv) {
        const p = arc.pv;
        const a0 = G.ang(G.sub(p.ccw ? p.S : p.E, p.C)), a1 = G.ang(G.sub(p.ccw ? p.E : p.S, p.C));
        strokePreview({ type: 'arc', c: p.C, r: p.r, a0, a1 }); dotS(p.E);
        return;
      }
      if (!chain || !pv) return;
      strokePreview({ type: 'line', a: pv.A, b: pv.B }, settings.construction ? COL.cons : COL.preview, settings.construction ? [6, 4] : []);
      dotS(pv.A); dotS(pv.B);
      if (pv.infer) inferBadge(pv.B, { hor: '水平', ver: '垂直', perp: '直交' }[pv.infer]);
    },
  };
  return T;
};

// ---------- 長方形 ----------
TOOLS.rect = (center) => {
  let p0 = null, pv = null;
  const T = {
    hint: center ? '中心をクリック → 角をクリック（数字キーで幅・高さ入力）' : '1つ目の角をクリック → 対角をクリック（数字キーで幅・高さ入力）',
    get n() { return p0 ? 1 : 0; },
    reset() { p0 = null; pv = null; hud.close(); },
    down(ev, sx, sy) {
      if (ev.button === 2) { T.reset(); redraw(); return; }
      if (ev.button !== 0) return;
      if (!p0) { p0 = snapPoint(sx, sy); hud.open([{ k: 'w', label: '幅' }, { k: 'h', label: '高さ' }]); T.move(sx, sy); return; }
      T.place();
    },
    move(sx, sy) {
      if (!p0) { snapNow = snapPoint(sx, sy); redraw(); return; }
      let sn = snapPoint(sx, sy, { extraPts: [p0] });
      const Wv = hud.get('w'), Hv = hud.get('h');
      let dx = sn.x - p0.x, dy = sn.y - p0.y;
      const k = center ? 2 : 1;
      if (Wv !== null) dx = (dx < 0 ? -1 : 1) * Wv / k;
      if (Hv !== null) dy = (dy < 0 ? -1 : 1) * Hv / k;
      if (Wv !== null || Hv !== null) sn = { kind: 'none', x: p0.x + dx, y: p0.y + dy, guides: [] };
      pv = { dx, dy, sn };
      snapNow = sn;
      hud.set({ w: Math.abs(dx) * k, h: Math.abs(dy) * k }, toS({ x: p0.x + dx, y: p0.y + dy }));
      redraw();
    },
    corners() {
      const { dx, dy } = pv;
      if (center) return [{ x: p0.x - dx, y: p0.y - dy }, { x: p0.x + dx, y: p0.y - dy }, { x: p0.x + dx, y: p0.y + dy }, { x: p0.x - dx, y: p0.y + dy }];
      return [{ x: p0.x, y: p0.y }, { x: p0.x + dx, y: p0.y }, { x: p0.x + dx, y: p0.y + dy }, { x: p0.x, y: p0.y + dy }];
    },
    place() {
      if (!pv || Math.abs(pv.dx) * view.s < 2 || Math.abs(pv.dy) * view.s < 2) return;
      const Wv = hud.get('w'), Hv = hud.get('h');
      const cs = T.corners(), sn = pv.sn, dx = pv.dx, dy = pv.dy;
      const ok = commit(() => {
        const autos = [];
        let ids;
        if (center) {
          ids = cs.map((p, i) => (i === 2 ? ptFromSnap(sn, autos, p.x, p.y) : addPt(p.x, p.y)));
          const cp = ptFromSnap(p0, autos);
          if (cp !== 'O') PT(cp).user = true;
          const diag = addLine(ids[0], ids[2], true);
          autos.push({ type: 'mid', p: cp, e: diag });
        } else {
          ids = [ptFromSnap(p0, autos), addPt(cs[1].x, cs[1].y), ptFromSnap(sn, autos, cs[2].x, cs[2].y), addPt(cs[3].x, cs[3].y)];
        }
        const ls = [0, 1, 2, 3].map((i) => addLine(ids[i], ids[(i + 1) % 4], settings.construction));
        for (const o of autos) addAutoCon(o);
        addAutoCon({ type: 'hor', e: ls[0] }); addAutoCon({ type: 'ver', e: ls[1] });
        addAutoCon({ type: 'hor', e: ls[2] }); addAutoCon({ type: 'ver', e: ls[3] });
        const h = -Math.sign(dx || 1) * Math.sign(dy || 1) * px(22);
        if (Wv !== null) addCon({ type: 'dist', p: ids[0], q: ids[1], v: Wv, pos: { t: 0, h } });
        if (Hv !== null) addCon({ type: 'dist', p: ids[1], q: ids[2], v: Hv, pos: { t: 0, h } });
      }, { check: Wv !== null || Hv !== null });
      if (ok) { T.reset(); snapNow = null; }
    },
    enter() { if (p0 && pv) T.place(); },
    esc() { if (p0) { T.reset(); redraw(); return true; } return false; },
    draw() {
      if (!p0 || !pv) return;
      const cs = T.corners();
      for (let i = 0; i < 4; i++) strokePreview({ type: 'line', a: cs[i], b: cs[(i + 1) % 4] });
      if (center) { strokePreview({ type: 'line', a: cs[0], b: cs[2] }, COL.cons, [6, 4]); dotS(p0); }
      cs.forEach((p) => dotS(p));
    },
  };
  return T;
};

// ---------- 円（中心と直径） ----------
TOOLS.circle = () => {
  let c0 = null, pv = null;
  const T = {
    hint: '中心をクリック → 円周上をクリック（数字キーで直径入力）',
    get n() { return c0 ? 1 : 0; },
    reset() { c0 = null; pv = null; hud.close(); },
    down(ev, sx, sy) {
      if (ev.button === 2) { T.reset(); redraw(); return; }
      if (ev.button !== 0) return;
      if (!c0) { c0 = snapPoint(sx, sy); hud.open([{ k: 'd', label: '直径' }]); T.move(sx, sy); return; }
      T.place();
    },
    move(sx, sy) {
      if (!c0) { snapNow = snapPoint(sx, sy); redraw(); return; }
      const D = hud.get('d');
      const sn = snapPoint(sx, sy, { exclude: new Set(c0.kind === 'pt' ? [c0.pid] : []) });
      let r = G.dist(c0, sn);
      if (D !== null) r = D / 2;
      pv = { r, sn: D !== null ? null : sn };
      snapNow = D !== null ? null : sn;
      hud.set({ d: r * 2 }, toS({ x: c0.x + r * Math.SQRT1_2, y: c0.y - r * Math.SQRT1_2 }));
      redraw();
    },
    place() {
      if (!pv || pv.r * view.s < 2) return;
      const D = hud.get('d'); const r = pv.r, sn = pv.sn;
      const ok = commit(() => {
        const autos = [];
        const c = ptFromSnap(c0, autos);
        const id = addCircle(c, r, settings.construction);
        if (sn && sn.kind === 'pt') autos.push({ type: 'on', p: sn.pid, e: id });
        for (const o of autos) addAutoCon(o);
        if (D !== null) addCon({ type: 'dia', e: id, v: D, pos: { t: r * 0.8 + px(20), h: r * 0.8 + px(20) } });
      }, { check: D !== null });
      if (ok) { T.reset(); snapNow = null; }
    },
    enter() { if (c0 && pv) T.place(); },
    esc() { if (c0) { T.reset(); redraw(); return true; } return false; },
    draw() {
      if (!c0 || !pv) return;
      strokePreview({ type: 'circle', c: c0, r: pv.r }); dotS(c0);
    },
  };
  return T;
};

// ---------- 3点円弧 ----------
TOOLS.arc = () => {
  let s1 = null, s2 = null, pv = null;
  const T = {
    hint: '始点をクリック → 終点をクリック → 通過点（ふくらみ）をクリック',
    get n() { return s2 ? 2 : s1 ? 1 : 0; },
    reset() { s1 = s2 = pv = null; },
    down(ev, sx, sy) {
      if (ev.button === 2) { T.reset(); redraw(); return; }
      if (ev.button !== 0) return;
      const sn = snapPoint(sx, sy);
      if (!s1) { s1 = sn; return; }
      if (!s2) { if (G.dist(s1, sn) * view.s > 3) s2 = sn; return; }
      if (pv) T.place();
    },
    move(sx, sy) {
      const sn = snapPoint(sx, sy); snapNow = sn;
      pv = null;
      if (s1 && s2) {
        const ci = G.circle3(s1, s2, sn);
        if (ci) {
          const a1 = G.ang(G.sub(s1, ci.c)), a2 = G.ang(G.sub(s2, ci.c)), am = G.ang(G.sub(sn, ci.c));
          const ccw = G.angIn(am, a1, a2);
          pv = { c: ci.c, r: ci.r, ccw, a0: ccw ? a1 : a2, a1: ccw ? a2 : a1 };
        }
      }
      redraw();
    },
    place() {
      const p = pv;
      const ok = commit(() => {
        const autos = [];
        const a = ptFromSnap(s1, autos), b = ptFromSnap(s2, autos);
        if (a === b) return false;
        const c = addPt(p.c.x, p.c.y);
        if (p.ccw) addArc(c, a, b, settings.construction); else addArc(c, b, a, settings.construction);
        for (const o of autos) addAutoCon(o);
      });
      if (ok) { T.reset(); snapNow = null; }
    },
    esc() { if (s1) { T.reset(); redraw(); return true; } return false; },
    draw() {
      if (s1) dotS(s1);
      if (s1 && !s2 && snapNow) strokePreview({ type: 'line', a: s1, b: snapNow }, '#9fb6d6', [4, 4]);
      if (s2) dotS(s2);
      if (pv) strokePreview({ type: 'arc', c: pv.c, r: pv.r, a0: pv.a0, a1: pv.a1 });
    },
  };
  return T;
};

// ---------- 点 ----------
TOOLS.point = () => ({
  hint: 'クリックで点を配置（線上・中点にも置けます）',
  down(ev, sx, sy) {
    if (ev.button !== 0) return;
    const sn = snapPoint(sx, sy);
    commit(() => {
      if (sn.kind === 'pt') { doc.pts[sn.pid].user = sn.pid !== 'O'; delete doc.pts[sn.pid].corner; return; }
      const autos = [];
      const id = addPt(sn.x, sn.y, { user: true, layer: doc.curLayer });
      if (sn.kind === 'mid') autos.push({ type: 'mid', p: id, e: sn.eid });
      if (sn.kind === 'on') autos.push({ type: 'on', p: id, e: sn.eid });
      for (const o of autos) addAutoCon(o);
    });
  },
  move(sx, sy) { snapNow = snapPoint(sx, sy); redraw(); },
});

// ---------- 文字 ----------
let textDraft = null;     // 入力中の文字 { pos, str, h, ang, editId }
let lastTextH = null, lastTextAng = 0;
function niceNum(v) {
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a));
}
function openTextEditor(pos, editId) {
  closeTextEditor(false);
  const e = editId ? ENT(editId) : null;
  textDraft = {
    pos: { x: pos.x, y: pos.y }, editId: editId || null,
    str: e ? e.str : '', h: e ? e.h : (lastTextH || niceNum(18 / view.s)), ang: e ? e.ang || 0 : lastTextAng,
  };
  const box = document.createElement('div');
  box.id = 'text-edit';
  box.innerHTML = `
    <textarea rows="1" placeholder="文字を入力" spellcheck="false"></textarea>
    <div class="row">
      <label>高さ <input data-k="h" type="text" inputmode="decimal"> mm</label>
      <label>角度 <input data-k="ang" type="text" inputmode="decimal"> °</label>
      <button class="ok">OK</button>
    </div>
    <div class="tip">Enter: 確定　Shift+Enter: 改行　Esc: 取消</div>`;
  stage.appendChild(box);
  const ta = box.querySelector('textarea');
  const hIn = box.querySelector('[data-k="h"]'), aIn = box.querySelector('[data-k="ang"]');
  ta.value = textDraft.str; hIn.value = fmtNum(textDraft.h, 3); aIn.value = fmtNum(textDraft.ang, 2);
  const fit = () => { ta.rows = Math.min(8, Math.max(1, ta.value.split('\n').length)); };
  const place = () => {
    const s = toV(toS(textDraft.pos));
    const below = s.y + 14;
    box.style.left = Math.max(4, Math.min(W - box.offsetWidth - 4, s.x)) + 'px';
    box.style.top = Math.max(4, Math.min(H - box.offsetHeight - 4, below)) + 'px';
  };
  const sync = () => {
    textDraft.str = ta.value;
    const h = evalExpr(hIn.value), an = evalExpr(aIn.value);
    if (isFinite(h) && h > 0) textDraft.h = h;
    if (isFinite(an)) textDraft.ang = an;
    fit(); redraw();
  };
  for (const el of [ta, hIn, aIn]) {
    el.addEventListener('input', sync);
    el.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing && ev.keyCode !== 229) { ev.preventDefault(); closeTextEditor(true); }
      else if (ev.key === 'Escape') { ev.preventDefault(); closeTextEditor(false); }
      else if (ev.key === 'Enter' && el !== ta) ev.preventDefault();
    });
  }
  box.querySelector('.ok').addEventListener('click', () => closeTextEditor(true));
  fit(); place();
  textDraft.place = place;
  ta.focus(); ta.select();
  setTimeout(() => { if (document.activeElement !== ta) { ta.focus(); ta.select(); } }, 0);
  redraw();
}
function closeTextEditor(apply) {
  const box = $('#text-edit');
  const d = textDraft;
  textDraft = null;
  if (box) box.remove();
  if (!d) return;
  if (apply) {
    const str = d.str.replace(/\s+$/, '');
    if (d.editId) {
      commit(() => {
        const e = ENT(d.editId); if (!e) return false;
        if (!str) { delete doc.ents[d.editId]; return; }
        e.str = str; e.h = d.h; e.ang = d.ang;
      });
    } else if (str) {
      commit(() => { addText(addPt(d.pos.x, d.pos.y, { anno: true }), str, d.h, d.ang); });
      lastTextH = d.h; lastTextAng = d.ang;
    }
  }
  cv.focus();
  redraw();
}
TOOLS.text = () => ({
  hint: 'クリックで文字の位置（1行目の左下）を指定 → 文字・高さ・角度を入力して Enter／既存の文字はダブルクリックで編集',
  down(ev, sx, sy) {
    if (ev.button !== 0) return;
    const sn = snapPoint(sx, sy);
    openTextEditor(sn);
    snapNow = null;
  },
  move(sx, sy) { if (!textDraft) snapNow = snapPoint(sx, sy); redraw(); },
  dbl(sx, sy) {
    const k = pick(sx, sy, { pts: false, glyphs: false, dims: false, entFilter: (e) => e.type === 'text' });
    if (k) openTextEditor(PT(ENT(k.slice(2)).p), k.slice(2));
  },
  esc() { if (textDraft) { closeTextEditor(false); return true; } return false; },
  stop() { closeTextEditor(true); },
});

// ---------- ハッチング ----------
let lastHatch = null;   // { pat, ang, space }
TOOLS.hatch = (editId) => {
  let region = null;
  const P = lastHatch ? { ...lastHatch } : { pat: 'line', ang: 45, space: niceNum(12 / view.s) };
  if (editId && ENT(editId)) { const e = ENT(editId); Object.assign(P, { pat: e.pat, ang: e.ang, space: e.space }); sel.clear(); sel.add('e:' + editId); }
  let box = null;
  const apply = () => {
    lastHatch = { ...P };
    if (editId && ENT(editId)) {
      const e = ENT(editId);
      if (e.pat !== P.pat || e.ang !== P.ang || e.space !== P.space) commit(() => { Object.assign(ENT(editId), P); });
    }
    redraw();
  };
  const T = {
    hint: editId ? '模様・角度・間隔を変更できます（Esc で終了）／別の閉じた領域をクリックすると新しく追加' : '閉じた領域の内側をクリックしてハッチング（内側の閉じた図形は穴になります）。Esc で終了',
    start() {
      box = document.createElement('div');
      box.id = 'hatch-opts';
      box.innerHTML = `<div class="ttl">ハッチング${editId ? 'の編集' : ''}</div>
        <div class="pats">${HATCH_PATTERNS.map((p) => `<button data-p="${p.v}" title="${p.label}">${p.label}</button>`).join('')}</div>
        <label>角度 <input data-k="ang" type="text" inputmode="decimal"> °</label>
        <label>間隔 <input data-k="space" type="text" inputmode="decimal"> mm</label>`;
      stage.appendChild(box);
      const sync = () => {
        box.querySelectorAll('[data-p]').forEach((b) => b.classList.toggle('on', b.dataset.p === P.pat));
        box.querySelector('[data-k="ang"]').value = fmtNum(P.ang, 2);
        box.querySelector('[data-k="space"]').value = fmtNum(P.space, 4);
        box.querySelectorAll('label').forEach((l) => l.classList.toggle('dis', P.pat === 'solid' && l.querySelector('[data-k="space"]')));
      };
      box.querySelectorAll('[data-p]').forEach((b) => b.addEventListener('click', () => { P.pat = b.dataset.p; sync(); apply(); cv.focus(); }));
      for (const inp of box.querySelectorAll('input')) {
        const k = inp.dataset.k;
        const set = () => { const v = evalExpr(inp.value); if (isFinite(v) && (k !== 'space' || v > 0)) { P[k] = v; apply(); } sync(); };
        inp.addEventListener('change', set);
        inp.addEventListener('keydown', (ev) => {
          ev.stopPropagation();
          if (ev.key === 'Enter') { ev.preventDefault(); set(); cv.focus(); }
          else if (ev.key === 'Escape') { ev.preventDefault(); sync(); cv.focus(); }
        });
      }
      sync();
    },
    stop() { if (box) box.remove(); box = null; },
    reset() { region = null; },
    down(ev, sx, sy) {
      if (ev.button !== 0) return;
      const w = toW(sx, sy);
      const r = regionAt(w, facesCached(geoVer));
      if (!r) { toast('閉じた領域が見つかりません（線の端点がつながっているか確認してください）'); return; }
      const key = (loops) => loops.map((l) => l.map((x) => x.e).sort().join(',')).sort().join('|');
      const k0 = key(r.loops);
      for (const id in doc.ents) {
        const e = doc.ents[id];
        if (e.type === 'hatch' && key(e.loops) === k0) { editId = id; Object.assign(P, { pat: e.pat, ang: e.ang, space: e.space }); sel.clear(); sel.add('e:' + id); T.stop(); T.start(); redraw(); return; }
      }
      const id = commit(() => addHatch(r.loops, P.pat, P.ang, P.space));
      if (id) { lastHatch = { ...P }; editId = id; sel.clear(); sel.add('e:' + id); T.stop(); T.start(); }
      region = null; redraw();
    },
    move(sx, sy) {
      region = regionAt(toW(sx, sy), facesCached(geoVer));
      redraw();
    },
    draw() {
      if (!region) return;
      hatchPath(region.polys);
      ctx.fillStyle = 'rgba(29,106,214,.12)'; ctx.fill('evenodd');
      ctx.strokeStyle = COL.preview; ctx.lineWidth = 2; ctx.setLineDash([]); ctx.stroke();
    },
  };
  return T;
};

// ---------- 寸法 ----------
TOOLS.dim = () => {
  let picks = [];   // { k, w }
  let temp = null;
  const T = {
    hint: '寸法を付ける線・円・点をクリック（2つ続けて押すと、その間の寸法。円は中心まで。Shift を押しながら円を押すと、ふちまで）→ 配置位置をクリック → 値を入力して Enter。付けた寸法の数値をクリックすると値を変更',
    get n() { return picks.length; },
    reset() { picks = []; temp = null; sel.clear(); },
    down(ev, sx, sy) {
      if (ev.button === 2) { T.reset(); redraw(); return; }
      if (ev.button !== 0) return;
      const k = T.pick(sx, sy);
      const w = toW(sx, sy);
      const pk = { k, w, rim: ev.shiftKey };
      if (temp) {
        if (k && T.canExtend(pk)) { picks.push(pk); sel.add(k); T.build(w); redraw(); return; }
        T.create(); return;
      }
      const kd = !picks.length && pickDim(sx, sy);
      if (kd) { openDim(kd.slice(2)); return; }   // 付けてある寸法をクリック → 値を変更
      if (!k || (picks.length && T.canExtend(pk) === false)) return;
      picks.push(pk); sel.add(k);
      T.build(w); redraw();
    },
    // 2 つの間の寸法では、円は中心のことにする。Shift を押しながら押した円だけ、ふち
    pair(l) { return l.length < 2 ? l : l.map((p) => (p.k[0] === 'e' && isCirc(ENT(p.k.slice(2))) && !p.rim ? { ...p, k: 'p:' + ENT(p.k.slice(2)).c } : p)); },
    canExtend(pk) {
      if (picks.length !== 1 || pk.k === picks[0].k) return false;
      const raw = [picks[0], pk].map((p) => (p.k[0] === 'e' ? ENT(p.k.slice(2)).type : 'p')); if (raw[0] === 'arc' || (raw[1] === 'arc' && !pk.rim)) return false;   // 角の丸みは、寸法を置くときにうっかり押しやすいので除く
      const [a, b] = T.pair([picks[0], pk]).map((p) => splitKey(p.k)), c = ([t, id]) => (t === 'p' ? id : isCirc(ENT(id)) ? ENT(id).c : null), p = c(a), q = c(b);
      if (p && q) return G.dist(PT(p), PT(q)) > 1e-6;
      if (!p && !q) return true;   // 線と線
      const e = ENT((p ? b : a)[1]), A = PT(e.a), o = p || q; if (o === e.a || o === e.b) return false;
      return (p ? a : b)[0] === 'e' || Math.abs(G.cross(G.norm(G.sub(PT(e.b), A)), G.sub(PT(o), A))) > 1e-6;
    },
    // 円の中心の点は、小さい円でもふちを押せるように、中心に近いときだけ
    pick(sx, sy) {
      const k = pick(sx, sy, { glyphs: false, dims: false, ref: true, entFilter: isGeo }); if (!k || k[0] !== 'p') return k;
      const p = k.slice(2), e = Object.values(doc.ents).find((q) => q.type === 'circle' && q.c === p && (entEditable(q) || isRef(q))); if (!e) return k;
      const s = toS(PT(p)), r = e.r * view.s; return Math.hypot(s.x - sx, s.y - sy) > r / 2 && r > 5 ? 'e:' + e.id : k;
    },
    // next = 今カーソルを乗せているもの（押したらこうなる、の見本）
    build(w, next) {
      temp = null;
      const list = T.pair(next ? [...picks, next] : picks), ks = list.map((p) => splitKey(p.k));
      const types = ks.map(([t, id]) => (t === 'p' ? 'p' : ENT(id).type));
      const twoPt = (p, q) => {
        const P = PT(p), Q = PT(q);
        const inX = w.x > Math.min(P.x, Q.x) && w.x < Math.max(P.x, Q.x);
        const inY = w.y > Math.min(P.y, Q.y) && w.y < Math.max(P.y, Q.y);
        const type = inX && !inY ? 'hdist' : inY && !inX ? 'vdist' : 'dist';
        return { type, p, q };
      };
      if (ks.length === 1) {
        const [t, id] = ks[0];
        if (t === 'p') return;
        const e = ENT(id);
        if (e.type === 'line') temp = twoPt(e.a, e.b);
        else temp = { type: e.type === 'circle' ? 'dia' : 'rad', e: id };
      } else if (ks.length === 2) {
        const [[t1, i1], [t2, i2]] = ks;
        if (t1 === 'p' && t2 === 'p') temp = twoPt(i1, i2);
        else if (t1 === 'p' && types[1] === 'line') temp = { type: 'pldist', p: i1, e: i2 };
        else if (types[0] === 'line' && t2 === 'p') temp = { type: 'pldist', p: i2, e: i1 };
        else if ([0, 1].some((i) => types[i] === 'circle' || types[i] === 'arc')) {
          // 円のふち: 中心どうしの寸法に、押した側の半径を足し引きする
          const li = types.indexOf('line'), side = (i, u) => (G.dot(G.sub(list[i].w, PT(ENT(ks[i][1]).c)), u) < 0 ? -1 : 1), P = (i) => (ks[i][0] === 'p' ? ks[i][1] : ENT(ks[i][1]).c);
          if (li >= 0) { const e = ENT(ks[li][1]); temp = { type: 'pldist', p: P(1 - li), e: ks[li][1], f: ks[1 - li][1], fk: side(1 - li, G.perp(G.norm(G.sub(PT(e.b), PT(e.a))))) }; }
          else {
            temp = twoPt(P(0), P(1)); const u = temp.type === 'hdist' ? { x: 1, y: 0 } : temp.type === 'vdist' ? { x: 0, y: 1 } : G.norm(G.sub(PT(temp.q), PT(temp.p)));
            if (ks[0][0] === 'e') { temp.f = ks[0][1]; temp.fk = side(0, u); } if (ks[1][0] === 'e') { temp.g = ks[1][1]; temp.gk = side(1, u); }
          }
        } else if (types[0] === 'line' && types[1] === 'line') {
          const e = ENT(i1), f = ENT(i2);
          const d1 = G.norm(G.sub(PT(e.b), PT(e.a))), d2 = G.norm(G.sub(PT(f.b), PT(f.a)));
          if (Math.abs(G.cross(d1, d2)) < 1e-6) temp = { type: 'pldist', p: f.a, e: i1 };
          else {
            const V = G.llInter(PT(e.a), PT(e.b), PT(f.a), PT(f.b));
            temp = { type: 'ang', e: i1, f: i2, f1: G.dot(d1, G.sub(w, V)) < 0 ? -1 : 1, f2: G.dot(d2, G.sub(w, V)) < 0 ? -1 : 1 };
          }
        } else { T.reset(); toast('この組み合わせには寸法を付けられません'); return; }
      } else { T.reset(); return; }
      measureDim(temp);
      setDimLabel(temp, w);
    },
    move(sx, sy) {
      const w = toW(sx, sy);
const k = T.pick(sx, sy), pk = k && { k, w, rim: mouse.shift };
      if (temp && pk && T.canExtend(pk)) { hoverKey = k; T.build(w, pk); temp.pos = { t: 0, h: px(26) }; }   // 数字がカーソルの下を隠さないように、少し離して見せる
      else if (temp) { hoverKey = null; T.build(w); }
      else hoverKey = (!picks.length && pickDim(sx, sy)) || k;
      redraw();
    },
    create() {
      const c = temp; temp = null;
      let id = null;
      let ok = commit(() => { id = addCon(c); }, { check: true, quiet: true });
      if (!ok) {   // 形がもう決まっている → 測って表示するだけの参照寸法にする
        ok = commit(() => { id = addCon({ ...c, ref: true }); });
        if (ok) toast('形が決まっているので参照寸法（括弧付き）として追加しました');
      }
      picks = []; sel.clear();
      if (ok && id && dimBlock(doc.cons[id])) toast('1 つにまとめた図の中なので、今の大きさで寸法を入れました（値を変えるには、解除が必要です）');
      else if (ok && id && !doc.cons[id].ref) editDim(id);
      redraw();
    },
    esc() { if (picks.length) { T.reset(); redraw(); return true; } return false; },
    draw() {
      drawCenters();
      const [t, id] = hoverKey ? splitKey(hoverKey) : [];   // 円は、ふちと中心のどちらを押すことになるかを出す
      const at = t === 'p' && Object.values(doc.ents).some((e) => e.type === 'circle' && e.c === id) ? PT(id) : t === 'e' && ENT(id).type === 'circle' ? toW(mouse.sx, mouse.sy) : null;
      if (at) inferBadge(at, t !== 'p' && !picks.length ? '円の直径' : t !== 'p' && mouse.shift ? '円のふちまで' : '円の中心まで');
      if (!temp) return;
      const dg = dimGeom(temp, px(1));
      if (dg) drawDimGeom(dg, COL.sel, null);
    },
  };
  return T;
};

// ---------- トリム ----------
function trimPlan(eid, m) {
  const e = ENT(eid);
  const cuts = [];
  for (const oid in doc.ents) {
    if (oid === eid || !entVisible(doc.ents[oid])) continue;
    for (const q of entIntersections(e, doc.ents[oid])) cuts.push({ x: q.x, y: q.y, other: oid, t: entParam(e, q) });
  }
  const tm = entParam(e, m);
  if (e.type === 'circle') {
    const ts = cuts.filter((c, i) => cuts.findIndex((d) => Math.abs(d.t - c.t) < 1e-9) === i);
    if (ts.length < 2) return { eid, del: true };
    ts.sort((a, b) => a.t - b.t);
    let lo = ts.filter((c) => c.t < tm).pop() || ts[ts.length - 1];
    let hi = ts.find((c) => c.t > tm) || ts[0];
    return { eid, lo, hi };
  }
  const max = e.type === 'line' ? 1 : arcInfo(e).sweep;
  const eps = e.type === 'line' ? 1e-7 : 1e-7;
  let lo = null, hi = null;
  for (const c of cuts) {
    if (c.t <= eps || c.t >= max - eps) continue;
    if (c.t < tm && (!lo || c.t > lo.t)) lo = c;
    if (c.t > tm && (!hi || c.t < hi.t)) hi = c;
  }
  if (!lo && !hi) return { eid, del: true };
  return { eid, lo, hi };
}
function trimShape(plan) {
  // プレビュー用: 消える部分
  const e = ENT(plan.eid);
  if (plan.del) return e.type === 'line' ? { type: 'line', a: PT(e.a), b: PT(e.b) } : e.type === 'circle' ? { type: 'circle', c: PT(e.c), r: e.r } : { type: 'arc', ...arcInfo(e) };
  if (e.type === 'line') return { type: 'line', a: plan.lo || PT(e.a), b: plan.hi || PT(e.b) };
  const { c, r } = arcInfo(e);
  const a0 = plan.lo ? G.ang(G.sub(plan.lo, c)) : G.ang(G.sub(PT(e.a), c));
  const a1 = plan.hi ? G.ang(G.sub(plan.hi, c)) : G.ang(G.sub(PT(e.b), c));
  return { type: 'arc', c, r, a0, a1 };
}
function cutPoint(cut, e) {
  const g = blockOf(entPts(e)); if (g) return addPt(cut.x, cut.y, g);   // まとまりの線は、切った点もまとまりに入れる
  for (const id in doc.pts) if (!doc.pts[id].anno && G.dist(doc.pts[id], cut) < 1e-6) return id;
  const id = addPt(cut.x, cut.y);
  addCon({ type: 'on', p: id, e: cut.other });
  return id;
}
function applyTrim(plan) {
  const e = ENT(plan.eid);
  if (plan.del) { delete doc.ents[plan.eid]; return; }
  if (e.type === 'circle') {
    const a = cutPoint(plan.hi, e), b = cutPoint(plan.lo, e);
    e.type = 'arc'; e.a = a; e.b = b; delete e.r;
    return;
  }
  if (!plan.lo) { e.a = cutPoint(plan.hi, e); return; }
  if (!plan.hi) { e.b = cutPoint(plan.lo, e); return; }
  const oldB = e.b;
  e.b = cutPoint(plan.lo, e);
  const nb = cutPoint(plan.hi, e), free = !PT(nb).bk;
  if (e.type === 'line') { const nl = addLine(nb, oldB, e.cons); ENT(nl).layer = e.layer; if (free) addCon({ type: 'coll', e: plan.eid, f: nl }); }
  else { const na = addArc(e.c, nb, oldB, e.cons); ENT(na).layer = e.layer; if (free) addCon({ type: 'equal', e: plan.eid, f: na }); }
}
TOOLS.trim = () => {
  let plan = null;
  const T = {
    hint: '消したい部分にマウスを合わせてクリック（交点で区切られた部分が消えます）',
    move(sx, sy) {
      const k = pick(sx, sy, { pts: false, glyphs: false, dims: false, entFilter: isGeo });
      plan = k ? trimPlan(k.slice(2), toW(sx, sy)) : null;
      redraw();
    },
    down(ev, sx, sy) {
      if (ev.button !== 0 || !plan) return;
      const p = plan; plan = null;
      commit(() => applyTrim(p));
      T.move(sx, sy);
    },
    reset() { plan = null; },
    draw() { if (plan) strokePreview(trimShape(plan), COL.trim, [5, 4]); },
  };
  return T;
};

// ---------- オフセット ----------
function orderChains(eids) {
  const set = new Set(eids);
  const chains = [];
  for (const id of eids) if (ENT(id).type === 'circle') { chains.push({ items: [{ eid: id, rev: false }], closed: true }); set.delete(id); }
  const byPt = new Map();
  for (const id of set) { const e = ENT(id); for (const p of [e.a, e.b]) { if (!byPt.has(p)) byPt.set(p, []); byPt.get(p).push(id); } }
  if ([...byPt.values()].some((l) => l.length > 2)) {
    for (const id of set) chains.push({ items: [{ eid: id, rev: false }], closed: false });
    return chains;
  }
  const done = new Set();
  const walk = (startId, startPt) => {
    const items = []; let id = startId, p = startPt;
    while (id && !done.has(id)) {
      done.add(id); const e = ENT(id);
      const rev = e.a !== p; items.push({ eid: id, rev });
      p = rev ? e.a : e.b;
      id = (byPt.get(p) || []).find((n) => !done.has(n));
    }
    return { items, end: p };
  };
  for (const [p, l] of byPt) if (l.length === 1 && !done.has(l[0])) chains.push({ ...walk(l[0], p), closed: false });
  for (const id of set) if (!done.has(id)) { const w = walk(id, ENT(id).a); chains.push({ items: w.items, closed: true }); }
  return chains;
}
function offsetSegs(ch, delta) {
  const segs = [];
  for (const it of ch.items) {
    const e = ENT(it.eid);
    if (e.type === 'line') {
      let P = PT(e.a), Q = PT(e.b); if (it.rev) [P, Q] = [Q, P];
      const n = G.perp(G.norm(G.sub(Q, P)));
      segs.push({ type: 'line', src: e, P: G.add(P, G.mul(n, delta)), Q: G.add(Q, G.mul(n, delta)) });
    } else if (e.type === 'circle') {
      const r = e.r - delta; if (r <= 1e-9) return null;
      segs.push({ type: 'circle', src: e, c: PT(e.c), r });
    } else {
      const { c, r: r0 } = arcInfo(e);
      const r = it.rev ? r0 + delta : r0 - delta; if (r <= 1e-9) return null;
      let P = PT(e.a), Q = PT(e.b); if (it.rev) [P, Q] = [Q, P];
      segs.push({ type: 'arc', src: e, c, r, rev: it.rev, P: G.add(c, G.mul(G.norm(G.sub(P, c)), r)), Q: G.add(c, G.mul(G.norm(G.sub(Q, c)), r)) });
    }
  }
  const join = (s1, s2) => {
    const q1 = s1.Q, q2 = s2.P;
    if (G.dist(q1, q2) < 1e-9) return q1;
    let cands = [];
    if (s1.type === 'line' && s2.type === 'line') { const x = G.llInter(s1.P, s1.Q, s2.P, s2.Q); if (x) cands = [x]; }
    else if (s1.type === 'line') cands = G.lcInter(s1.P, s1.Q, s2.c, s2.r);
    else if (s2.type === 'line') cands = G.lcInter(s2.P, s2.Q, s1.c, s1.r);
    else cands = G.ccInter(s1.c, s1.r, s2.c, s2.r);
    const m = G.mid(q1, q2);
    if (!cands.length) return m;
    cands.sort((a, b) => G.dist(a, m) - G.dist(b, m));
    return { x: cands[0].x, y: cands[0].y };
  };
  const n = segs.length, was = segs.map((s) => (s.type === 'line' ? G.sub(s.Q, s.P) : s.type === 'arc' ? arcSweepOf(s) : 0));
  if (segs[0].type !== 'circle') {
    for (let i = 0; i + 1 < n; i++) { const j = join(segs[i], segs[i + 1]); segs[i].Q = j; segs[i + 1].P = j; }
    if (ch.closed && n > 1) { const j = join(segs[n - 1], segs[0]); segs[n - 1].Q = j; segs[0].P = j; }
    // 行きすぎて線の向きが逆になった所があれば、裏返った図形になるので作らない
    if (segs.some((s, i) => (s.type === 'line' ? G.dot(G.sub(s.Q, s.P), was[i]) <= 1e-9 : arcSweepOf(s) - was[i] > Math.PI || arcSweepOf(s) < 1e-9))) return null;
  }
  return segs;
}
const arcSweepOf = (s) => { const [A, B] = s.rev ? [s.Q, s.P] : [s.P, s.Q]; return G.wrap2pi(G.ang(G.sub(B, s.c)) - G.ang(G.sub(A, s.c))); };
function segShape(s) {
  if (s.type === 'line') return { type: 'line', a: s.P, b: s.Q };
  if (s.type === 'circle') return { type: 'circle', c: s.c, r: s.r };
  const [A, B] = s.rev ? [s.Q, s.P] : [s.P, s.Q];
  return { type: 'arc', c: s.c, r: s.r, a0: G.ang(G.sub(A, s.c)), a1: G.ang(G.sub(B, s.c)) };
}
TOOLS.offset = () => {
  let chains = null, pv = null;
  const T = {
    hint: 'オフセットする線をクリック（つながった線はまとめて）→ マウスで方向、数字キーで距離 → クリック／Enter',
    start() {
      const ents = [...sel].filter((k) => k[0] === 'e').map((k) => k.slice(2)).filter((id) => isGeo(ENT(id)));
      if (ents.length) { chains = orderChains(ents); hud.open([{ k: 'd', label: '距離' }]); }
    },
    get n() { return chains ? 1 : 0; },
    reset() { chains = null; pv = null; hud.close(); },
    down(ev, sx, sy) {
      if (ev.button === 2) { T.reset(); redraw(); return; }
      if (ev.button !== 0) return;
      if (!chains) {
        const k = pick(sx, sy, { pts: false, glyphs: false, dims: false, entFilter: isGeo });
        if (!k) return;
        const id = k.slice(2);
        chains = orderChains([...connectedEnts(id)]);
        for (const c of chains) for (const it of c.items) sel.add('e:' + it.eid);
        hud.open([{ k: 'd', label: '距離' }]);
        T.move(sx, sy); return;
      }
      T.place();
    },
    move(sx, sy) {
      if (!chains) { hoverKey = pick(sx, sy, { pts: false, glyphs: false, dims: false, entFilter: isGeo }); redraw(); return; }
      const m = toW(sx, sy);
      let best = null;
      for (const ch of chains) for (const it of ch.items) {
        const e = ENT(it.eid); const n = nearestOnEnt(e, m);
        if (!best || n.d < best.d) best = { d: n.d, e, it };
      }
      if (!best) return;
      let side;
      const { e, it } = best;
      if (e.type === 'line') { let P = PT(e.a), Q = PT(e.b); if (it.rev) [P, Q] = [Q, P]; side = G.cross(G.sub(Q, P), G.sub(m, P)) >= 0 ? 1 : -1; }
      else { const inside = G.dist(m, PT(e.c)) < radius(e); side = (inside ? 1 : -1) * (it.rev ? -1 : 1); }
      const D = hud.get('d');
      const dist = D !== null ? D : best.d;
      pv = { segsList: chains.map((ch) => offsetSegs(ch, side * dist)), dist, side };
      hud.set({ d: dist }, { x: sx, y: sy });
      redraw();
    },
    place() {
      if (pv && pv.segsList.some((s) => !s)) { toast('この距離では、線が内側に入りきりません。距離を小さくしてください', 5000); return; }
      if (!pv || pv.dist * view.s < 0.5) return;
      const list = pv.segsList;
      const ok = commit(() => {
        const made = [];
        list.forEach((segs, ci) => {
          const ch = chains[ci];
          if (segs[0].type === 'circle') { const s = segs[0]; const n = addCircle(s.src.c, s.r, s.src.cons); ENT(n).layer = s.src.layer; made.push(n); return; }
          const ids = [addPt(segs[0].P.x, segs[0].P.y)];
          segs.forEach((s, i) => {
            const last = i === segs.length - 1;
            ids.push(last && ch.closed ? ids[0] : addPt(s.Q.x, s.Q.y));
          });
          segs.forEach((s, i) => {
            const P = ids[i], Q = ids[i + 1];
            if (s.type === 'line') {
              const id = addLine(P, Q, s.src.cons); ENT(id).layer = s.src.layer; made.push(id);
              addAutoCon({ type: 'par', e: s.src.id, f: id });
            } else { const n = s.rev ? addArc(s.src.c, Q, P, s.src.cons) : addArc(s.src.c, P, Q, s.src.cons); ENT(n).layer = s.src.layer; made.push(n); }
          });
        });
        sel.clear();
      });
      if (ok) { T.reset(); setTool('select'); }
    },
    enter() { T.place(); },
    esc() { if (chains) { T.reset(); sel.clear(); redraw(); return true; } return false; },
    draw() {
      if (!pv) return;
      for (const segs of pv.segsList) if (segs) for (const s of segs) strokePreview(segShape(s));
    },
  };
  return T;
};

// ---------- フィレット ----------
let lastFilletR = null;
function filletPlan(i1, i2, r) {
  const e1 = ENT(i1), e2 = ENT(i2);
  if (!e1 || !e2 || e1.type !== 'line' || e2.type !== 'line') return null;
  const shared = [e1.a, e1.b].find((p) => p === e2.a || p === e2.b);
  let V, n1, n2;
  if (shared) { V = PT(shared); n1 = e1.a === shared ? 'a' : 'b'; n2 = e2.a === shared ? 'a' : 'b'; }
  else {
    const x = G.llInter(PT(e1.a), PT(e1.b), PT(e2.a), PT(e2.b)); if (!x) return null;
    V = { x: x.x, y: x.y };
    n1 = G.dist(PT(e1.a), V) < G.dist(PT(e1.b), V) ? 'a' : 'b';
    n2 = G.dist(PT(e2.a), V) < G.dist(PT(e2.b), V) ? 'a' : 'b';
  }
  const far1 = PT(e1[n1 === 'a' ? 'b' : 'a']), far2 = PT(e2[n2 === 'a' ? 'b' : 'a']);
  const u1 = G.norm(G.sub(far1, V)), u2 = G.norm(G.sub(far2, V));
  const th = Math.acos(Math.max(-1, Math.min(1, G.dot(u1, u2))));
  if (th < 1e-3 || th > Math.PI - 1e-3) return null;
  const d = r / Math.tan(th / 2);
  if (d > G.dist(far1, V) + 1e-9 || d > G.dist(far2, V) + 1e-9) return { tooBig: true };
  const T1 = G.add(V, G.mul(u1, d)), T2 = G.add(V, G.mul(u2, d));
  const C = G.add(V, G.mul(G.norm(G.add(u1, u2)), r / Math.sin(th / 2)));
  const ccw = G.cross(G.sub(T1, C), G.sub(T2, C)) > 0;
  return { i1, i2, n1, n2, shared, V, T1, T2, C, r, ccw };
}
TOOLS.fillet = () => {
  let l1 = null, l2 = null, pv = null;
  const lineOnly = { pts: false, glyphs: false, dims: false, entFilter: (e) => e.type === 'line' };
  const T = {
    hint: '角をつくる2本の線分をクリック → 半径を入力して Enter（またはクリック）',
    get n() { return l2 ? 2 : l1 ? 1 : 0; },
    reset() { l1 = l2 = pv = null; hud.close(); sel.clear(); },
    down(ev, sx, sy) {
      if (ev.button === 2) { T.reset(); redraw(); return; }
      if (ev.button !== 0) return;
      const k = pick(sx, sy, lineOnly);
      if (!l1) { if (k) { l1 = k.slice(2); sel.add(k); } redraw(); return; }
      if (!l2) {
        if (k && k.slice(2) !== l1) {
          l2 = k.slice(2); sel.add(k);
          hud.open([{ k: 'r', label: '半径' }]);
          T.move(sx, sy);
        }
        return;
      }
      T.place();
    },
    defaultR() {
      if (lastFilletR) return lastFilletR;
      const L = Math.min(G.dist(PT(ENT(l1).a), PT(ENT(l1).b)), G.dist(PT(ENT(l2).a), PT(ENT(l2).b)));
      const v = L * 0.2; const p = 10 ** Math.floor(Math.log10(v));
      return Math.max(p, Math.round(v / p) * p);
    },
    move(sx, sy) {
      if (!l2) { hoverKey = pick(sx, sy, lineOnly); redraw(); return; }
      const r = hud.get('r') ?? T.defaultR();
      pv = filletPlan(l1, l2, r);
      const anchor = pv && pv.C ? toS(pv.C) : { x: sx, y: sy };
      hud.set({ r }, anchor);
      redraw();
    },
    place() {
      if (!pv || pv.tooBig) { toast(pv && pv.tooBig ? '半径が大きすぎます' : 'この2本にはフィレットを付けられません'); return; }
      const p = pv;
      const ok = commit(() => {
        const e1 = ENT(p.i1), e2 = ENT(p.i2), g = blockOf([...entPts(e1), ...entPts(e2)]);
        const t1 = addPt(p.T1.x, p.T1.y, g), t2 = addPt(p.T2.x, p.T2.y, g), c = addPt(p.C.x, p.C.y, g);
        const keepSharp = !g && p.shared && Object.values(doc.cons).some((k) => conPts(k).includes(p.shared));
        e1[p.n1] = t1; e2[p.n2] = t2;
        const arc = p.ccw ? addArc(c, t1, t2, e1.cons) : addArc(c, t2, t1, e1.cons);
        ENT(arc).layer = e1.layer;
        if (g) return;   // まとまりの中は形が決まっているので、拘束・寸法は付けない
        addCon(makeTan(p.i1, arc)); addCon(makeTan(p.i2, arc));
        addCon({ type: 'rad', e: arc, v: p.r, pos: { t: (p.V.x - p.C.x) * 1.6, h: (p.V.y - p.C.y) * 1.6 } });
        if (keepSharp) {
          if (!PT(p.shared).user) Object.assign(PT(p.shared), { user: true, corner: true });
          addCon({ type: 'on', p: p.shared, e: p.i1 }); addCon({ type: 'on', p: p.shared, e: p.i2 });
        }
      });
      if (ok) { lastFilletR = p.r; T.reset(); }
    },
    enter() { if (l2) T.place(); },
    esc() { if (l1) { T.reset(); redraw(); return true; } return false; },
    draw() {
      if (!pv || pv.tooBig) return;
      const a0 = G.ang(G.sub(pv.ccw ? pv.T1 : pv.T2, pv.C)), a1 = G.ang(G.sub(pv.ccw ? pv.T2 : pv.T1, pv.C));
      strokePreview({ type: 'arc', c: pv.C, r: pv.r, a0, a1 });
      dotS(pv.T1); dotS(pv.T2);
    },
  };
  return T;
};

// ---------- ミラー ----------
TOOLS.mirror = () => {
  let objs = new Set([...sel].filter((k) => k[0] === 'e').map((k) => k.slice(2)));
  let stage2 = objs.size > 0;
  const T = {
    get stage2() { return stage2; },
    get hint() { return stage2 ? '対称軸にする線分をクリック（ほかの図形を押すと、写すものに追加）' : 'ミラーする図形をクリックで選択 → Enter（または右クリック）で対称軸の選択へ'; },
    start() { setHint(T.hint); },
    down(ev, sx, sy) {
      if (ev.button === 2) { if (!stage2 && objs.size) { stage2 = true; setHint(T.hint); } return; }
      if (ev.button !== 0) return;
      const k = pick(sx, sy, { pts: false, glyphs: false, dims: false });
      if (!k) return;
      const id = k.slice(2);
      if (!stage2 || ENT(id).type !== 'line') { if (objs.has(id)) { objs.delete(id); sel.delete(k); } else { objs.add(id); sel.add(k); } if (stage2 && !objs.size) { stage2 = false; setHint(T.hint); } redraw(); return; }   // 先に選んであっても、線以外は続けて足せる
      T.place(id);
    },
    move(sx, sy) { hoverKey = pick(sx, sy, { pts: false, glyphs: false, dims: false }); redraw(); },
    enter() { if (!stage2 && objs.size) { stage2 = true; setHint(T.hint); } },
    place(mid) {
      const ok = commit(() => {
        const ml = ENT(mid); const A = PT(ml.a), B = PT(ml.b); const u = G.norm(G.sub(B, A));
        const refl = (p) => { const r = G.sub(p, A); const pr = G.mul(u, G.dot(r, u)); return G.add(A, G.sub(G.mul(pr, 2), r)); };
        const map = {};
        const onAxis = (pid) => Math.abs(G.cross(u, G.sub(PT(pid), A))) < 1e-7;
        const mp = (pid, half) => {
          if (map[pid]) return map[pid];
          const p = PT(pid);
          if (onAxis(pid)) return (map[pid] = pid);
          const q = refl(p); const id = addPt(q.x, q.y);
          addCon(Object.assign({ type: 'sym', p: pid, q: id, g: mid }, half ? { half: true } : {}));
          return (map[pid] = id);
        };
        const list = [...objs].filter((id) => id !== mid && doc.ents[id]);
        // 円弧を先に: 円弧の端点の1つは「中点が軸上」だけにする（残りは円弧の条件で決まる）
        list.sort((x, y) => (ENT(x).type === 'arc' ? 0 : 1) - (ENT(y).type === 'arc' ? 0 : 1));
        const keepCur = doc.curLayer;
        const emap = {};
        for (const id of list) {
          const e = ENT(id);
          doc.curLayer = e.layer || keepCur;   // 元の図形と同じレイヤーに作る
          if (e.type === 'hatch') continue;
          if (isKt(e)) continue;   // 最後にまとめて
          if (e.type === 'text') { const q = refl(PT(e.p)); const t = addText(addPt(q.x, q.y, { anno: true }), e.str, e.h, e.ang); if (e.kb) ENT(t).kb = e.kb; continue; }
          if (e.type === 'line') emap[id] = addLine(mp(e.a), mp(e.b), e.cons);
          else if (e.type === 'circle') { const n = emap[id] = addCircle(mp(e.c), e.r, e.cons); addCon({ type: 'equal', e: id, f: n }); }
          else {
            mp(e.c);
            if (!map[e.b] && !onAxis(e.b)) { mp(e.a); mp(e.b, true); }
            else if (!map[e.a] && !onAxis(e.a)) { mp(e.b); mp(e.a, true); }
            emap[id] = addArc(mp(e.c), mp(e.b), mp(e.a), e.cons);
          }
        }
        ktMirror(list, refl);
        // ハッチングは境界ごと選ばれていればミラー（円弧は向きが逆になる）
        for (const id of list) {
          const e = ENT(id);
          if (e.type !== 'hatch' || !hatchEnts(e).every((x) => emap[x])) continue;
          doc.curLayer = e.layer || keepCur;
          addHatch(e.loops.map((l) => l.map((x) => ({ e: emap[x.e], r: ENT(x.e).type === 'arc' ? !x.r : x.r }))), e.pat, -e.ang + 2 * G.ang(u) * 180 / Math.PI, e.space);
        }
        doc.curLayer = keepCur;
        sel.clear();
      });
      if (ok) setTool('select');
    },
    esc() { return false; },
  };
  return T;
};

// ---------- 貼り付け ----------
function pasteAt(o, after) {
  let ids = [];
  if (!commit(() => { ids = insertClip(clipboard, o.x, o.y, after); })) return;
  if (EMBED) window.SKETCH.onpasted?.();
  setTool('select'); sel = new Set(ids.map((i) => 'e:' + i)); renderLayers(); redraw();
  const tip = settings.layerColor || EMBED ? '' : '。線の色をレイヤーの色にするには、「レイヤーの色で表示」にチェックを入れてください';
  if (!clipboard.layers && tip) toast(`レイヤー「${layerById(doc.curLayer).name}」に貼り付けました${tip}`);
  if (clipboard.layers) toast(`レイヤーを ${clipboard.layers.length} 個貼り付けました（元に戻す: Ctrl+Z）${tip}`);
}
TOOLS.paste = (after) => {
  const bb = (() => { let x0 = Infinity, y0 = Infinity; for (const id in clipboard.pts) { x0 = Math.min(x0, clipboard.pts[id].x); y0 = Math.min(y0, clipboard.pts[id].y); } return { x: x0, y: y0 }; })();
  let off = null;
  return {
    hint: 'クリックで貼り付け位置を指定（左下の基準点がマウス位置になります）。Enter で、コピー元と同じ位置',
    move(sx, sy) { const sn = snapPoint(sx, sy); snapNow = sn; off = { x: sn.x - bb.x, y: sn.y - bb.y }; redraw(); },
    down(ev) { if (ev.button === 0 && off) pasteAt(off, after); },
    enter() { pasteAt(clipboard.at || { x: 0, y: 0 }, after); },
    draw() {
      if (!off) return;
      for (const id in clipboard.ents) {
        const e = clipboard.ents[id]; const P = (pid) => ({ x: clipboard.pts[pid].x + off.x, y: clipboard.pts[pid].y + off.y });
        if (e.type === 'line') strokePreview({ type: 'line', a: P(e.a), b: P(e.b) });
        else if (e.type === 'text') drawText(e, COL.preview, false, P(e.p));
        else if (isKt(e)) { ktGhost(e, P); continue; }
        else if (e.type === 'hatch') continue;
        else if (e.type === 'circle') strokePreview({ type: 'circle', c: P(e.c), r: e.r });
        else { const c = P(e.c), a = P(e.a), b = P(e.b); strokePreview({ type: 'arc', c, r: G.dist(a, c), a0: G.ang(G.sub(a, c)), a1: G.ang(G.sub(b, c)) }); }
      }
    },
  };
};

// ---------- 拘束 ----------
const CON_INFO = {
  hv: { label: '水平／垂直', hint: '線分、または2点（円は中心）をクリック。2点は横に離れていれば高さ、縦に離れていれば左右をそろえる' },
  coin: { label: '一致', hint: '点と点、または点と線・円をクリック' },
  tan: { label: '接線', hint: '線と円（円弧）、または円どうしをクリック。なめらかに接する形にする' },
  par: { label: '平行', hint: '2本の線分をクリック' },
  perp: { label: '直交', hint: '2本の線分をクリック' },
  equal: { label: '等しい', hint: '2本の線分、または2つの円・円弧をクリック' },
  mid: { label: '中点', hint: '点と線分をクリック' },
  conc: { label: '同心', hint: '2つの円・円弧（または中心の点）をクリック' },
  coll: { label: '同一直線', hint: '2本の線分、線分と点、または2点をクリック（円は中心。2点は横に離れていれば高さ、縦に離れていれば左右をそろえる）' },
  sym: { label: '対称', hint: '2点（または2本の線・2つの円）→ 対称軸の線分をクリック' },
  fix: { label: '固定', hint: '点・線・円をクリックで固定／固定解除' },
};
// 2 点のそろえ方: 斜め 45° で区切り、左右に離れていれば高さ（水平）、上下に離れていれば左右（垂直）を合わせる。ちょうど 45° は左右
const lineUpDir = (p, q) => { const d = G.sub(PT(q), PT(p)); return Math.abs(d.x) > Math.abs(d.y) + 1e-6 ? 'hor' : 'ver'; };
const lineUpText = { hor: '高さをそろえる', ver: '左右をそろえる' };
// 実際に合わせる向き。45° で決めた向きがほかの拘束で決まっていて合わせられないときは、もう片方（図面は変えない）
function lineUpPick(p, q) {
  const dir = lineUpDir(p, q), other = dir === 'hor' ? 'ver' : 'hor', off = dir === 'hor' ? PT(q).y - PT(p).y : PT(q).x - PT(p).x;
  if (Math.abs(off) < 1e-6) return dir;   // もうそろっているときは、向きを変えない
  const before = snapshot(), red = analysis.redundant;
  const can = (type) => { try { addCon({ type, p, q }); if (!solveAll()) return false; reanalyze(); return analysis.redundant <= red; } finally { restore(before); reanalyze(); } };
  return can(dir) || !can(other) ? dir : other;
}
function lineUpPts(p, q) {
  const dir = lineUpDir(p, q), type = lineUpPick(p, q); addCon({ type, p, q });
  if (type !== dir) toast(type === 'ver' ? '高さはほかの拘束で決まっているので、左右をそろえました' : '左右はほかの拘束で決まっているので、高さをそろえました');
}
// picks から拘束を作る。{ok, apply} / {more} / {bad}
function conFromPicks(type, keys) {
  const it = keys.map((k) => { const [t, id] = splitKey(k); return t === 'p' ? { t: 'p', id } : { t: ENT(id).type, id }; });
  const n = it.length;
  const isLine = (x) => x.t === 'line', isC = (x) => x.t === 'circle' || x.t === 'arc', isP = (x) => x.t === 'p';
  const ctr = (x) => (isP(x) ? x.id : isC(x) ? ENT(x.id).c : null);   // 点、または円・円弧の中心
  const lineUp = { ok: true, apply: () => lineUpPts(...it.map(ctr)) };   // 2 点（円は中心）をそろえる
  const more = { more: true }, bad = { bad: true };
  switch (type) {
    case 'hv':
      if (n >= 1 && it.every(isLine)) return { ok: true, apply: () => it.forEach((x) => { const e = ENT(x.id); const d = G.sub(PT(e.b), PT(e.a)); addCon({ type: Math.abs(d.x) >= Math.abs(d.y) ? 'hor' : 'ver', e: x.id }); }) };
      if (n === 1 && ctr(it[0])) return more;
      if (n === 2 && it.every(ctr) && ctr(it[0]) !== ctr(it[1])) return lineUp;
      return bad;
    case 'coin':
      if (n === 1) return isP(it[0]) || it[0].t ? more : bad;
      if (n === 2) {
        if (isP(it[0]) && isP(it[1])) return { ok: true, apply: () => mergePts(it[0].id, it[1].id) };
        const p = it.find(isP), e = it.find((x) => !isP(x));
        if (p && e) return { ok: true, apply: () => addCon({ type: 'on', p: p.id, e: e.id }) };
      }
      return bad;
    case 'tan':
      if (n === 1) return isP(it[0]) ? bad : more;
      if (n === 2 && !isP(it[0]) && !isP(it[1]) && (isC(it[0]) || isC(it[1]))) return { ok: true, apply: () => addCon(makeTan(it[0].id, it[1].id)) };
      return bad;
    case 'coll':
      if (n === 1) return more;
      if (n === 2 && it.every(isLine)) return { ok: true, apply: () => {
        const red = analysis.redundant, id = addCon({ type, e: it[0].id, f: it[1].id });
        if (!solveAll()) return; reanalyze();
        // もう平行と決まっている線どうし（水平と水平など）は、片方の端が線の上にあるだけで足りる
        if (analysis.redundant > red) { delete doc.cons[id]; addCon({ type: 'on', p: ENT(it[1].id).a, e: it[0].id }); }
      } };
      if (n === 2 && it.every(ctr) && ctr(it[0]) !== ctr(it[1])) return lineUp;
      if (n === 2) { const l = it.find(isLine), c = it.find((x) => !isLine(x)); if (l && ctr(c)) return { ok: true, apply: () => addCon({ type: 'on', p: ctr(c), e: l.id }) }; }
      return bad;
    case 'par': case 'perp':
      if (n === 1) return isLine(it[0]) ? more : bad;
      if (n === 2 && it.every(isLine)) return { ok: true, apply: () => addCon({ type, e: it[0].id, f: it[1].id }) };
      return bad;
    case 'equal':
      if (n === 1) return isP(it[0]) ? bad : more;
      if (n === 2 && (it.every(isLine) || it.every(isC))) return { ok: true, apply: () => addCon({ type, e: it[0].id, f: it[1].id }) };
      return bad;
    case 'conc':
      if (n === 1) return ctr(it[0]) ? more : bad;
      if (n === 2 && it.every(isC)) return { ok: true, apply: () => addCon({ type, e: it[0].id, f: it[1].id }) };
      if (n === 2 && it.every(ctr) && ctr(it[0]) !== ctr(it[1])) return { ok: true, apply: () => mergePts(ctr(it[0]), ctr(it[1])) };
      return bad;
    case 'mid':
      if (n === 1) return isP(it[0]) || isLine(it[0]) ? more : bad;
      if (n === 2) { const p = it.find(isP), l = it.find(isLine); if (p && l) return { ok: true, apply: () => addCon({ type, p: p.id, e: l.id }) }; }
      return bad;
    case 'sym':
      if (n < 3) return n === 2 && it[0].t !== it[1].t && !(isC(it[0]) && isC(it[1])) ? bad : more;
      if (n === 3 && isLine(it[2])) {
        const g = it[2].id;
        if (isP(it[0]) && isP(it[1])) return { ok: true, apply: () => addCon({ type, p: it[0].id, q: it[1].id, g }) };
        if (isLine(it[0]) && isLine(it[1])) return { ok: true, apply: () => {
          const e = ENT(it[0].id), f = ENT(it[1].id); const ml = ENT(g); const A = PT(ml.a), u = G.norm(G.sub(PT(ml.b), A));
          const refl = (p) => { const r = G.sub(p, A); return G.add(A, G.sub(G.mul(u, 2 * G.dot(r, u)), r)); };
          const ra = refl(PT(e.a));
          const [fa, fb] = G.dist(ra, PT(f.a)) <= G.dist(ra, PT(f.b)) ? [f.a, f.b] : [f.b, f.a];
          addCon({ type, p: e.a, q: fa, g }); addCon({ type, p: e.b, q: fb, g });
        } };
        if (isC(it[0]) && isC(it[1])) return { ok: true, apply: () => { addCon({ type, p: ENT(it[0].id).c, q: ENT(it[1].id).c, g }); addCon({ type: 'equal', e: it[0].id, f: it[1].id }); } };
      }
      return bad;
    case 'fix':
      if (n >= 1) return { ok: true, apply: () => {
        const pts = new Set();
        for (const x of it) { if (isP(x)) pts.add(x.id); else entPts(ENT(x.id)).forEach((p) => pts.add(p)); }
        pts.delete('O');
        const all = [...pts].every((p) => PT(p).fixed);
        for (const p of pts) { if (all) delete PT(p).fixed; else PT(p).fixed = true; }
      } };
      return bad;
  }
  return bad;
}
function applyCon(type, keys) {
  const r = conFromPicks(type, keys);
  if (!r.ok) return r;
  const ok = commit(() => { r.apply(); }, { check: type !== 'fix' });
  return { ok, done: true };
}
TOOLS.con = (type) => {
  let picks = [], trial = {};   // trial: 2 点目に乗せたときの試し計算
  const T = {
    hint: `${CON_INFO[type].label}: ${CON_INFO[type].hint}`,
    start() {
      const keys = [...sel].filter((k) => k[0] === 'p' || (k[0] === 'e' && isGeo(ENT(k.slice(2))))).filter((k) => !keyGroup(k));   // グループごと選んでいるときは、相手を押して選び直す
      if (keys.length) {
        const r = applyCon(type, keys);
        if (r.done) { sel.clear(); setTimeout(() => setTool('select')); return; }
        if (r.more) { picks = keys; return; }
      }
      sel.clear();
    },
    get n() { return picks.length; },
    reset() { picks = []; trial = {}; sel.clear(); },
    down(ev, sx, sy) {
      if (ev.button === 2) { T.reset(); redraw(); return; }
      if (ev.button !== 0) return;
      const k = pick(sx, sy, { glyphs: false, dims: false, ref: true, entFilter: isGeo });
      if (!k) return;
      if (picks.includes(k)) { picks = picks.filter((x) => x !== k); sel.delete(k); redraw(); return; }
      picks.push(k); sel.add(k);
      const u0 = undoStack[undoStack.length - 1], r = applyCon(type, picks);
      if (r.done && undoStack[undoStack.length - 1] === u0 && sameBlockKeys(picks)) toast('1 つにまとめた図の中どうしなので、形を変える拘束は付けられません。グループ（まとまり）を解除すると付けられます');
      if (r.done || r.bad) {
        if (r.bad) toast('この組み合わせには「' + CON_INFO[type].label + '」を付けられません');
        T.reset();
      }
      redraw();
    },
    move(sx, sy) { hoverKey = pick(sx, sy, { glyphs: false, dims: false, ref: true }); redraw(); },
    // 2 点目に乗せたら、どちらを合わせるかを見せる
    draw() {
      if (!['hv', 'coll'].includes(type) || picks.length !== 1 || !hoverKey) return;
      const at = (k) => { const [t, id] = splitKey(k); return t === 'p' ? id : t === 'e' && isCirc(ENT(id)) ? ENT(id).c : null; }, p = at(picks[0]), q = at(hoverKey);
      if (!p || !q || p === q || !PT(p) || !PT(q)) return;
      if (trial.key !== p + ' ' + q) trial = { key: p + ' ' + q, dir: lineUpPick(p, q) };
      const dir = trial.dir, A = PT(p), B = PT(q);
      strokePreview({ type: 'line', a: A, b: dir === 'hor' ? { x: B.x, y: A.y } : { x: A.x, y: B.y } }, COL.preview, [5, 4]); inferBadge(B, lineUpText[dir]);
    },
    esc() { if (picks.length) { T.reset(); redraw(); return true; } return false; },
  };
  return T;
};

// ============================================================
// 編集コマンド
// ============================================================
function deleteSelection() {
  if (!sel.size) return; const inl = ktInCur(); if (inl) { ktInDelete(inl); sel.clear(); redraw(); return; }   // 線の途中の記号だけ
  const keys = [...sel].filter((k) => k !== 'p:O');
  commit(() => { deleteItems(keys); });
  sel.clear(); redraw();
}
function toggleConstruction() {
  const ents = [...sel].filter((k) => k[0] === 'e').map((k) => k.slice(2));
  if (!ents.length) {
    settings.construction = !settings.construction; saveSettings(); updateRibbon();
    toast(settings.construction ? '作図線モード: 新しい線は作図線になります' : '作図線モードを終了');
    return;
  }
  const to = !ents.every((id) => ENT(id).cons);
  commit(() => { for (const id of ents) ENT(id).cons = to; });
}
function selectAll() { sel = new Set(Object.keys(doc.ents).filter((id) => entEditable(doc.ents[id])).map((id) => 'e:' + id)); redraw(); }
function copySel() {
  if (laySelWhole()) return laySelCopy();
  const ents = [...sel].filter((k) => k[0] === 'e').map((k) => k.slice(2));
  if (!ents.length) return false;
  clipboard = extract(ents, linkedPts(ents)); renderLaySel(); toast(`${ents.length} 個の図形をコピーしました${tabs.length > 1 ? '（別のタブでも Ctrl+V で貼り付けられます）' : ''}`);
  return true;
}
function pasteClip(after) { if (!clipboard) return; if (Object.keys(clipboard.pts).length) setTool('paste', after); else pasteAt({ x: 0, y: 0 }, after); }

function fitView() {
  const bb = withImgs(docBBox(true));
  if (!bb) { view.cx = 0; view.cy = 0; view.s = 3; redraw(); return; }
  const w = Math.max(bb.x1 - bb.x0, 1e-3), h = Math.max(bb.y1 - bb.y0, 1e-3);
  view.s = Math.min((W - 120) / w, (H - 120) / h);
  if (!isFinite(view.s) || view.s <= 0) view.s = 3;
  view.s = Math.min(view.s, 200);
  view.cx = (bb.x0 + bb.x1) / 2; view.cy = (bb.y0 + bb.y1) / 2; if (TILT) TILT.x = TILT.y = 0;
  redraw();
}
function zoomAt(sx, sy, f) {
  const w = toW(sx, sy);
  view.s = Math.max(1e-4, Math.min(1e4, view.s * f));
  view.cx = w.x - (sx - W / 2) / view.s;
  view.cy = w.y + (sy - H / 2) / view.s;
  redraw();
}

// ============================================================
// ファイル
// ============================================================
function download(name, data, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
// 新規作成: 図枠（用紙・縮尺・表題欄）を選ぶ
function newFile() { sheetDialog(false); }
// 図枠・表題欄を後から変える
function editSheet() { sheetDialog(true); }
function sheetDialog(edit) {
  closeNewDialog();
  const last = settings.sheet || { size: 'A3', scale: 1 };
  const sh = edit ? inferSheet() : null;
  const cur = edit
    ? { size: sh ? sh.size || 'A3' : 'none', scale: sh ? sh.scale : settings.scale, f: sh ? readSheetFields() : { date: todayStr(), author: settings.author, company: settings.company } }
    : { size: last.size, scale: last.scale || 1, f: { date: todayStr(), author: settings.author, company: settings.company } };
  const dlg = document.createElement('div');
  dlg.id = 'new-dlg';
  const opt = (v, l) => `<option value="${v}"${cur.size === v ? ' selected' : ''}>${l}</option>`;
  const fv = (k) => escHtml(cur.f[k] || '');
  dlg.innerHTML = `<form>
    <h3>${edit ? '図枠・表題欄の変更' : '新規作成'}</h3>
    <div class="grid">
      <label>用紙</label><select name="size">${Object.entries(SHEET_SIZES).map(([k, v]) => opt(k, v.label + '（図枠つき）')).join('')}${opt('none', '図枠なし')}</select>
      <label>縮尺</label><span>1 / <input name="scale" type="number" min="1" step="1" value="${cur.scale || 1}"></span>
      <label>件名</label><input name="title" placeholder="例: ○○様邸 玄関錠交換" value="${fv('title')}">
      <label>図面名</label><input name="name" placeholder="例: 扉 加工図" value="${fv('name')}">
      <label>日付</label><input name="date" value="${fv('date')}">
      <label>作成者</label><input name="author" value="${fv('author')}">
      <label>会社名</label><input name="company" value="${fv('company')}">
      <label>図番</label><input name="number" value="${fv('number')}">
    </div>
    <p class="note">${edit ? '描いた図形はそのままで、図枠と表題欄だけを作り直します。' : '図枠は「図枠」レイヤー（ロック中）に入ります。図面は実寸（mm）で描けば、縮尺に合わせて図枠が大きくなります。' + (isBlankDoc() ? '' : '今の図面はそのまま残り、新しいタブに作ります。')}</p>
    <div class="btns"><button type="button" class="cancel">キャンセル</button><button type="submit" class="ok">${edit ? '変更' : '作成'}</button></div>
  </form>`;
  document.body.appendChild(dlg);
  const form = dlg.querySelector('form');
  const sync = () => { const none = form.size.value === 'none'; form.querySelectorAll('.grid input').forEach((i) => { i.disabled = none; }); };
  form.size.addEventListener('change', sync); sync();
  dlg.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') closeNewDialog(); });
  dlg.querySelector('.cancel').addEventListener('click', closeNewDialog);
  dlg.addEventListener('pointerdown', (ev) => { if (ev.target === dlg) closeNewDialog(); });
  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const size = form.size.value, scale = Math.max(1, Math.round(evalExpr(form.scale.value)) || 1);
    const fields = {}; for (const k of SHEET_FIELDS) fields[k] = form[k].value.trim();
    closeNewDialog();
    settings.sheet = { size, scale };
    if (size !== 'none') { settings.author = fields.author; settings.company = fields.company; if (settings.scale !== scale && settings.scaleOwn == null) settings.scaleOwn = settings.scale; settings.scale = scale; }
    saveSettings();
    const sc = document.querySelector('[data-setting="scale"]'); if (sc) sc.value = settings.scale;
    if (edit) {
      const moved = !sh || sh.size !== size || sh.scale !== scale;
      if (commit(() => { rebuildSheet({ size, scale, fields }); })) {
        renderLayers();
        if (moved && size !== 'none') fitView();
        toast(size === 'none' ? '図枠を削除しました' : '図枠・表題欄を変更しました');
      }
      return;
    }
    fileName = fields.title || (isBlankDoc() && /^図面\d+$/.test(fileName) ? fileName : tabName());
    const fresh = useTabFor(fileName);   // 何か描いてあるタブは残して、新しいタブで作る
    const before = snapshot();
    doc = newDoc();
    if (size !== 'none') buildSheet({ size, scale, fields });
    sel.clear(); if (fresh) autosave(); else pushUndo(before); reanalyze(); renderLayers();
    setTool('select');
    if (size !== 'none') fitView(); else { view.cx = 0; view.cy = 0; view.s = 3; redraw(); }
  });
  setTimeout(() => form.title.focus(), 0);
}
function closeNewDialog() { const d = $('#new-dlg'); if (d) d.remove(); if (typeof cv !== 'undefined') cv.focus(); }
const FILE_EXT = '.lsc2';   // 3D 版は .lsc3（どちらも中身は JSON）。前の版の .json もそのまま開ける
function exportDxfFile() {
  const bytes = exportDXF({ dims: settings.dxfDims, construction: settings.dxfCons, textH: settings.textH * settings.scale });
  download(fileName + '.dxf', new Blob([bytes], { type: 'application/dxf' }));
  toast('DXF を書き出しました（' + fileName + '.dxf）');
}
// h = Chrome・Edge で開いたときの、上書き用のファイル（.lsc2 だけ）
async function onFileChosen(file, h) {
  if (!file) return;
  if (isImageFile(file)) { await imgAddFile(file); return; }
  const name = file.name.replace(/\.[^.]+$/, '');
  const buf = await file.arrayBuffer();
  if (/\.dxf$/i.test(file.name)) {
    const shapes = importDXF(decodeDXF(buf));
    if (!shapes.length) { toast('読み込める図形がありませんでした' + skippedNote(shapes)); return; }
    useTabFor(name);   // 新しいタブで開く（今のタブが空ならそこに）
    let n = 0;
    if (!commit(() => { doc = newDoc(); n = addShapes(shapes); })) { fileName = name; autosave(); toast('DXF を読み込めませんでした（図形を取り込む途中で止まりました）'); return; }   // 失敗したのに「読み込みました」と出さない
    fileName = name; autosave();
    toast(`DXF から ${n} 個の図形を読み込みました（別のタブへはコピー＆貼り付けで）${skippedNote(shapes)}`);
    sel.clear(); fitView();
  } else {
    const d = safeJSON(new TextDecoder().decode(buf));
    if (d && Array.isArray(d.feats)) { toast('これは 3D 版のファイル（.lsc3）です。LOCKSMITHCAD 3D で開いてください'); return; }
    if (d && d.kind === 'mytpl') { myImportData(d); return; }   // カスタムテンプレートを書き出したファイル
    if (!d || !d.pts || !d.ents || !d.cons) { toast('LOCKSMITHCAD のファイルではありません'); return; }
    await imgTake(d);
    const fresh = useTabFor(name);
    const before = snapshot();
    doc = d; if (!doc.pts.O) doc.pts.O = { id: 'O', x: 0, y: 0, fixed: true };
    ensureLayers();
    fileName = name; if (h && file.name.toLowerCase().endsWith(FILE_EXT)) bindFile(h);
    if (fresh) autosave(); else pushUndo(before);
    sel.clear(); reanalyze(); renderLayers(); fitView();
    toast('開きました: ' + file.name);
    noteFile(file.name, new TextDecoder().decode(buf), h);
  }
}

// ============================================================
// レイヤーパネル
// ============================================================
const escHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICON_EYE = '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const ICON_EYE_OFF = '<svg viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 6.1A10 10 0 0 1 12 6c6.4 0 10 6 10 6a17 17 0 0 1-3.2 3.8M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.6 9.6 0 0 0 5.4-1.6"/></svg>';
const ICON_LOCK = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const ICON_UNLOCK = '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/></svg>';

function layerCounts() {
  const n = {};
  for (const id in doc.ents) { const l = entLayer(doc.ents[id]).id; n[l] = (n[l] || 0) + 1; }
  return n;
}
function renderLayers() {
  const list = $('#layer-list'); if (!list || !doc.layers) return;
  const counts = layerCounts();
  list.innerHTML = '';
  for (const l of doc.layers) {
    const cur = l.id === doc.curLayer;
    const row = document.createElement('div');
    row.className = 'lay-row' + (cur ? ' cur' : '') + (l.visible === false ? ' hidden' : '') + (l.locked ? ' locked' : '') + (laySel.has(l.id) ? ' picked' : '');
    row.title = l.name + '\n' + (cur ? '作図中のレイヤー' : 'クリックで作図するレイヤーに切替（Ctrl・Shift を押しながらで複数選択）');
    row.innerHTML = `
      <input type="checkbox" class="lay-pick" ${laySel.has(l.id) ? 'checked' : ''} title="選ぶ（複数選んで、まとめて移動・削除）" aria-label="${escHtml(l.name)}を選ぶ">
      <button class="lay-color" style="background:${aciHex(l.aci)}" title="色を変更"></button>
      <span class="lay-name">${escHtml(l.name)}</span>
      <span class="lay-count">${counts[l.id] || 0}</span>
      <button class="lay-eye" title="${cur ? '作図中のレイヤーは常に表示' : l.visible === false ? '表示する' : '隠す'}" ${cur ? 'disabled' : ''}>${l.visible === false ? ICON_EYE_OFF : ICON_EYE}</button>
      <button class="lay-lock" title="${cur ? '作図中のレイヤーはロックできません' : l.locked ? 'ロック解除' : 'ロック（選択・編集できなくする）'}" ${cur ? 'disabled' : ''}>${l.locked ? ICON_LOCK : ICON_UNLOCK}</button>
      <button class="lay-menu" title="その他の操作">⋯</button>`;
    row.addEventListener('click', (ev) => { if (ev.target.closest('button, input')) return; if (ev.ctrlKey || ev.metaKey || ev.shiftKey) { if (!laySel.size && !cur && ev.shiftKey) { laySelLast = doc.curLayer; } laySelToggle(l.id, ev.shiftKey); return; } if (clipboard?.layers && laySel.size) { laySelReset(); sel.clear(); if (cur) { renderLayers(); redraw(); } } if (!cur) setCurLayer(l.id); });
    row.querySelector('.lay-pick').addEventListener('click', (ev) => laySelToggle(l.id, ev.shiftKey));
    row.querySelector('.lay-name').addEventListener('dblclick', () => renameLayer(l.id));
    row.querySelector('.lay-color').addEventListener('click', (ev) => {
      popMenu(ev.currentTarget, LAYER_COLORS.map((c) => ({ swatch: c.hex, label: c.name, act: () => commit(() => { const x = layerById(l.id); x.aci = c.aci; ktLayerEdited(x); }) })));
    });
    row.querySelector('.lay-eye').addEventListener('click', () => commit(() => { const x = layerById(l.id); x.visible = x.visible === false; }));
    row.querySelector('.lay-lock').addEventListener('click', () => commit(() => { const x = layerById(l.id); x.locked = !x.locked; }));
    row.querySelector('.lay-menu').addEventListener('click', (ev) => layerMenu(l.id, ev.currentTarget));
    row.addEventListener('contextmenu', (ev) => { ev.preventDefault(); layerMenu(l.id, row.querySelector('.lay-menu')); });
    list.appendChild(row);
  }
  renderLaySel();
  const st = $('#st-layer'); if (st) st.textContent = 'レイヤー: ' + layerById(doc.curLayer).name;
}
// 選んだもの（図形・点・寸法）のレイヤー。寸法などは使っている図形か点から
function keyLayer(k) {
  const [t, id] = splitKey(k);
  if (t === 'e' && doc.ents[id]) return doc.ents[id].layer;
  if (t === 'p' && doc.pts[id]) {
    if (doc.pts[id].layer) return doc.pts[id].layer;
    for (const eid in doc.ents) if (entPts(doc.ents[eid]).includes(id)) return doc.ents[eid].layer;
  }
  if (t === 'k' && doc.cons[id]) {
    const c = doc.cons[id];
    for (const eid of conEnts(c)) if (doc.ents[eid]) return doc.ents[eid].layer;
    for (const pid of conPts(c)) { const l = pid !== 'O' && keyLayer('p:' + pid); if (l) return l; }
  }
  return null;
}
function followLayer(k) {
  const l = keyLayer(k); if (!l || l === doc.curLayer) return;
  const L = doc.layers.find((x) => x.id === l); if (!L || L.locked || L.frame || L.visible === false) return;
  doc.curLayer = l; renderLayers();
}
function setCurLayer(id) { commit(() => { doc.curLayer = id; ensureLayers(); }); }
function addLayer() {
  let n = 1; const names = new Set(doc.layers.map((l) => l.name));
  while (names.has(String(n))) n++;
  commit(() => {
    const l = { id: nid('L'), name: String(n), aci: freeLayerColor(), visible: true, locked: false };
    doc.layers.push(l); doc.curLayer = l.id; ensureLayers();
  });
  setTimeout(() => renameLayer(doc.curLayer), 0);
}
function renameLayer(id) {
  const row = [...document.querySelectorAll('.lay-row')][doc.layers.findIndex((l) => l.id === id)];
  if (!row) return;
  const span = row.querySelector('.lay-name');
  const inp = document.createElement('input');
  inp.className = 'lay-rename'; inp.value = layerById(id).name;
  span.replaceWith(inp); inp.focus(); inp.select();
  let done = false;
  const finish = (ok) => {
    if (done) return; done = true;
    const v = inp.value.trim();
    if (ok && v && v !== layerById(id).name) {
      if (doc.layers.some((l) => l.name === v && l.id !== id)) { toast('同じ名前のレイヤーがあります'); renderLayers(); return; }
      commit(() => { const x = layerById(id), was = x.name; x.name = v; ktLayerEdited(x, was); });
    } else renderLayers();
  };
  inp.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') finish(true); else if (ev.key === 'Escape') finish(false); });
  inp.addEventListener('blur', () => finish(true));
}
function deleteLayer(id) {
  if (doc.layers.length <= 1) { toast('レイヤーが1つだけのときは削除できません'); return; }
  const l = layerById(id); const n = layerCounts()[id] || 0;
  if (n && !confirm(`レイヤー「${l.name}」と、その中の図形 ${n} 個を削除しますか？`)) return;
  commit(() => {
    dropLayers(new Set([id]));
  });
}
function moveSelToLayer(id) {
  const ents = [...sel].filter((k) => k[0] === 'e').map((k) => k.slice(2));
  const pts = [...sel].filter((k) => k[0] === 'p').map((k) => k.slice(2)).filter((p) => doc.pts[p] && doc.pts[p].user);
  if (!ents.length && !pts.length) { toast('移動する図形を選択してください'); return; }
  commit(() => { for (const e of ents) { ENT(e).layer = id; delete ENT(e).kb; } for (const p of pts) PT(p).layer = id; });
  toast(`${ents.length + pts.length} 個の図形をレイヤー「${layerById(id).name}」へ移動しました`);
}
function layerMenu(id, anchor) {
  const l = layerById(id);
  const hasSel = [...sel].some((k) => k[0] === 'e' || k[0] === 'p');
  const editable = l.visible !== false && !l.locked;
  popMenu(anchor, [
    { label: '選択した図形をこのレイヤーへ移動', disabled: !hasSel, act: () => moveSelToLayer(id) },
    { label: 'このレイヤーの図形をすべて選択', disabled: !editable, act: () => { sel = new Set(Object.keys(doc.ents).filter((e) => entLayer(doc.ents[e]).id === id).map((e) => 'e:' + e)); redraw(); } },
    { label: 'このレイヤーだけ表示', act: () => commit(() => { doc.curLayer = id; for (const x of doc.layers) x.visible = x.id === id; ensureLayers(); }) },
    { label: 'すべてのレイヤーを表示', act: () => commit(() => { for (const x of doc.layers) x.visible = true; }) },
    { sep: true },
    ...trimMenu(id),
    ...(l.frame ? [{ label: '図枠・表題欄を変更…', act: editSheet }] : []),
    { label: l.dash ? '線を実線にする' : '線を破線にする', act: () => commit(() => { const x = layerById(id); if (x.dash) delete x.dash; else x.dash = true; }) },
    { label: '名前を変更', act: () => renameLayer(id) },
    { label: 'レイヤーを削除', danger: true, disabled: doc.layers.length <= 1, act: () => deleteLayer(id) },
  ]);
}
function popMenu(anchor, items) {
  closeMenu();
  const m = document.createElement('div'); m.id = 'pop-menu';
  for (const it of items) {
    if (it.sep) { m.appendChild(document.createElement('hr')); continue; }
    if (it.row) {   // 見出し + すぐ選べるボタンの列
      const r = document.createElement('div'); r.className = 'row';
      const h = document.createElement('span'); h.textContent = it.row; r.appendChild(h);
      for (const o of it.opts) {
        const b = document.createElement('button'); b.className = 'chip' + (o.on ? ' on' : '');
        b.textContent = o.label; if (o.title) b.title = o.title;
        b.addEventListener('click', () => { closeMenu(); o.act(); });
        r.appendChild(b);
      }
      m.appendChild(r); continue;
    }
    if (it.note) { const n = document.createElement('p'); n.className = 'note'; n.textContent = it.note; m.appendChild(n); continue; }
    const b = document.createElement('button');
    b.className = it.danger ? 'danger' : it.main ? 'main' : '';
    b.disabled = !!it.disabled;
    b.innerHTML = (it.swatch ? `<i style="background:${it.swatch}"></i>` : it.svg ? `<span class="ic">${it.svg}</span>` : '') + escHtml(it.label) + (it.key ? `<kbd>${escHtml(it.key)}</kbd>` : '');
    b.addEventListener('click', () => { closeMenu(); it.act(); });
    m.appendChild(b);
  }
  m.addEventListener('contextmenu', (ev) => ev.preventDefault());
  document.body.appendChild(m);
  const r = anchor.getBoundingClientRect();
  m.style.left = Math.min(window.innerWidth - m.offsetWidth - 6, r.left) + 'px';
  m.style.top = Math.max(6, Math.min(window.innerHeight - m.offsetHeight - 6, r.bottom + 2)) + 'px';
  setTimeout(() => document.addEventListener('pointerdown', onMenuOutside, true), 0);
}
function onMenuOutside(ev) { if (!ev.target.closest('#pop-menu')) closeMenu(); }
function closeMenu() { const m = $('#pop-menu'); if (m) m.remove(); document.removeEventListener('pointerdown', onMenuOutside, true); }

// ============================================================
// 画面の部品
// ============================================================
let toastTimer = 0;
function toast(msg) {
  const el = $('#toast'); el.textContent = msg; el.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), Math.max(2600, String(msg).length * 80));   // 長い文は長めに出す
}
let hintGone = 0;
function setHint(t) { const h = $('#hint'); h.textContent = t || ''; h.classList.remove('gone'); clearTimeout(hintGone); hintGone = setTimeout(() => h.classList.add('gone'), 6000); }   // gone はスマホの幅だけ: 数秒で消して、図をふさがない
function updateStatus() {
  renderLayers();
  const n = Object.keys(doc.ents).length;
  const el = $('#st-dof');
  if (!n) { el.textContent = '図形なし'; el.className = ''; return; }
  if (analysis.dof === 0) { el.textContent = '完全拘束'; el.className = 'full'; }
  else { el.textContent = `未拘束（自由度 ${analysis.dof}）`; el.className = 'free'; }
  const extra = analysis.redundant - (analysis.inner || 0); if (extra > 0) el.textContent += `／冗長 ${extra}`;
}

const SVG = {
  select: '<path d="M5 3l14 8.5-6.2 1.4L9.6 19z"/>',
  group: '<rect x="2.5" y="2.5" width="19" height="19" rx="1" stroke-dasharray="3 2.5"/><rect x="6" y="6" width="7" height="6"/><circle cx="14.5" cy="14.5" r="3.5"/>',
  ungroup: '<rect x="2.5" y="3" width="8" height="7"/><circle cx="17" cy="17" r="4"/><path d="M13.5 10.5l7-7M14.5 3.5l6 6" stroke-width="1.8"/>',
  new: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
  open: '<path d="M3 6h6l2 2h10v11H3z"/>',
  save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>',
  saveas: '<path d="M12 20H5V4h11l3 3v4"/><path d="M8 4v5h7V4M8 20v-6h4"/><path d="M14 21l.7-2.8 4.8-4.8 2.1 2.1-4.8 4.8z"/>',
  dxf: '<path d="M12 4v11M8 11l4 4 4-4M5 19h14"/>',
  to3d: '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M4 7.5l8 4.5 8-4.5M12 12v9"/>',
  tidy: '<path d="M4 20l9-9M14 4l1 2.5L17.5 7.5 15 8.5 14 11l-1-2.5L10.5 7.5 13 6.5zM19 13l.6 1.4L21 15l-1.4.6L19 17l-.6-1.4L17 15l1.4-.6z"/>',
  print: '<path d="M7 9V4h10v5M7 17H4v-7a1 1 0 0 1 1-1h14a1 1 0 0 1 1 1v7h-3"/><path d="M7 14h10v6H7z"/>',
  line: '<path d="M6 18L18 6"/><rect x="3.5" y="15.5" width="5" height="5" fill="#fff"/><rect x="15.5" y="3.5" width="5" height="5" fill="#fff"/>',
  rect: '<rect x="4" y="6" width="16" height="12"/>',
  rectc: '<rect x="4" y="6" width="16" height="12"/><path d="M12 10v4M10 12h4"/>',
  circle: '<circle cx="12" cy="12" r="8"/><path d="M12 12h8" stroke-dasharray="2 2"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/>',
  arc: '<path d="M4 18a9 9 0 0 1 16 0"/><rect x="2" y="16" width="4" height="4" fill="#fff"/><rect x="18" y="16" width="4" height="4" fill="#fff"/>',
  point: '<path d="M12 5v14M5 12h14"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/>',
  text: '<path d="M5 7V5h14v2M12 5v14M9 19h6"/>',
  image: '<rect x="3" y="5" width="18" height="14" rx="1.5"/><circle cx="8.5" cy="10" r="1.6"/><path d="M4 17.5l5-4.5 3 2.5 4-4.5 4.5 5"/>',
  hatch: '<rect x="4" y="4" width="16" height="16"/><path d="M4 12l8-8M4 20L20 4M12 20l8-8"/>',
  trim: '<circle cx="6" cy="18" r="2.6"/><circle cx="18" cy="18" r="2.6"/><path d="M7.7 16L17 4M16.3 16L7 4"/>',
  offset: '<path d="M4 19V9a5 5 0 0 1 5-5h11"/><path d="M8.5 20v-9a3 3 0 0 1 3-3H20" stroke-dasharray="2.5 2"/>',
  fillet: '<path d="M4 4v6a10 10 0 0 0 10 10h6"/><path d="M4 12v8h8" stroke-dasharray="2 2"/>',
  mirror: '<path d="M12 3v18" stroke-dasharray="2 2"/><path d="M9 7L4 17h5z"/><path d="M15 7l5 10h-5z"/>',
  cons: '<path d="M4 20L20 4" stroke-dasharray="4 3"/>',
  dim: '<path d="M4 6v12M20 6v12M4 12h16M4 12l3-2.5M4 12l3 2.5M20 12l-3-2.5M20 12l-3 2.5"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
  del: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
  tpl: '<rect x="6" y="3" width="12" height="18" rx="1.5"/><circle cx="12" cy="8.5" r="2.3"/><circle cx="12" cy="15" r="3.2"/>',
  overlay: '<rect x="3" y="3" width="12" height="12"/><rect x="9" y="9" width="12" height="12" stroke-dasharray="3 2"/>',
  move: '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
  measure: '<path d="M3 16L16 3l5 5L8 21z"/><path d="M7 12l2 2M10 9l2 2M13 6l2 2"/>',
  compare: '<path d="M4 6h7v12H4z"/><path d="M13 6h7v12h-7z" stroke-dasharray="3 2"/><path d="M12 3v18"/>',
  place: '<rect x="3" y="8" width="11" height="13" rx="1.5"/><path d="M10 8V4.5A1.5 1.5 0 0 1 11.5 3h8A1.5 1.5 0 0 1 21 4.5v10a1.5 1.5 0 0 1-1.5 1.5H14"/><path d="M8.5 11v7M6 15.5L8.5 18l2.5-2.5"/>',
  ktsym: '<rect x="3" y="6" width="18" height="12"/><path d="M10 9v6M10 9h4M10 12h3M10 15h4"/>',
  ktwire: '<rect x="2.5" y="13" width="7" height="7"/><rect x="14.5" y="4" width="7" height="7"/><path d="M6 13V7.5h8.5M8.5 9.5l2-4M11 9.5l2-4"/>',
  ktroom: '<rect x="3" y="5" width="7" height="7"/><rect x="14" y="5" width="7" height="7"/><path d="M2 15v4h20v-4"/>',
  ktdup: '<rect x="3" y="7" width="7" height="10"/><rect x="14" y="7" width="7" height="10" stroke-dasharray="2.5 2"/><path d="M17.5 10v4M15.5 12h4"/>',
  ktkb: '<path d="M14.5 4.5l5 5L10 19l-5.5.5L5 14z"/><path d="M12 7l5 5M3 22h18"/>',
  ktwork: '<rect x="3" y="4" width="18" height="16"/><path d="M3 9h18M3 14.5h18M12 4v16M16.5 4v16"/>',
  ktleg: '<rect x="3" y="4" width="5" height="5"/><rect x="3" y="15" width="5" height="5"/><path d="M11 6.5h10M11 17.5h10M3 12h18"/>',
  ktcab: '<path d="M3 7h18M3 17h18M10 9.5l2-5M13 9.5l2-5M8 19.5l2-5"/>',
  kokan: '<path d="M5 21V3h9v18z"/><circle cx="11" cy="12.5" r="1"/><path d="M17 7.5h4.5l-2-2M21.5 16.5H17l2 2"/>',
  recommend: '<rect x="3" y="3" width="10" height="18" rx="1.5"/><circle cx="8" cy="8" r="2"/><circle cx="8" cy="15" r="1.5"/><path d="M15 13l2.5 2.5L22 10"/>',
};
const icon = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${SVG[k] || `<path d="${GLYPH[k]}"/>`}</svg>`;

const RIBBON = [
  { group: 'ファイル', items: [
    { id: 'new', label: '新規', icon: 'new', act: newFile },
    { id: 'open', label: '開く', icon: 'open', act: openFile, key: 'Ctrl+O', tip: '図面（.lsc2・前の .json）または DXF を開く' },
    { id: 'image', label: '画像', icon: 'image', tool: 'image', tip: '写真や紙の図面の画像を下絵に敷く。長さの分かる 2 点を押すと実寸になり、上からなぞれる' },
    { id: 'tpl', label: 'テンプレ', icon: 'tpl', act: () => templateDialog(), tip: 'テンプレート（エスカッションなど）を新しい図面で開く／今の図面に別レイヤーで追加' },
    { id: 'save', label: '保存', icon: 'save', act: saveFile, key: 'Ctrl+S', tip: '前に保存したファイルに上書きする。まだ保存していない図面は、名前と場所を選ぶ' },
    { id: 'saveas', label: '別名で保存', lines: '別名で<br>保存', icon: 'saveas', act: saveFileAs, key: 'Ctrl+Shift+S', tip: '名前と場所を選んで、新しいファイルに保存する' },
    { id: 'dxf', label: 'DXF', icon: 'dxf', act: exportDxfFile, tip: 'DXF 出力: JWCAD などで開ける DXF に書き出し' },
    ...(EDITION ? [] : [{ id: 'to3d', label: '3Dへ', icon: 'to3d', act: to3d, tip: '選んだ図形（選んでいなければ図面の全部）を 3D 版に持っていき、厚みを付けて立体にする' }]),
    { id: 'print', label: '印刷', icon: 'print', act: () => printDialog(), tip: '図枠の用紙サイズ・縮尺どおりに印刷（PDF 保存も）。選んだ図形だけの印刷や、レイヤーの色のままの印刷もできる  Ctrl+P' },
  ] },
  { group: '選択', items: [
    { id: 'select', label: '選択', icon: 'select', tool: 'select', key: 'Esc', tip: '図形を選ぶ・動かす。描いている途中でも、押すと選択に戻る。空いた所からドラッグすると囲んで選べる' },
    { id: 'group', label: 'グループ', icon: 'group', act: groupSel, key: 'Ctrl+G', tip: '選んだ図形を 1 つにまとめる。どこをつかんでも、形を変えずに全体が動く' },
    { id: 'ungroup', label: '解除', icon: 'ungroup', act: ungroupSel, key: 'Ctrl+Shift+G', tip: '選んだグループを解いて、1 つずつ直せるようにする' },
  ] },
  { group: '作成', items: [
    { id: 'line', label: '線分', icon: 'line', tool: 'line', key: 'L' },
    { id: 'rect', label: '長方形', icon: 'rect', tool: 'rect', key: 'R' },
    { id: 'rectc', label: '中心長方形', icon: 'rectc', tool: 'rect', arg: true, key: 'Shift+R' },
    { id: 'circle', label: '円', icon: 'circle', tool: 'circle', key: 'C' },
    { id: 'arc', label: '円弧', icon: 'arc', tool: 'arc', key: 'A', tip: '3点円弧' },
    { id: 'point', label: '点', icon: 'point', tool: 'point', key: 'P' },
    { id: 'text', label: '文字', icon: 'text', tool: 'text', key: 'Shift+T', tip: 'テキスト: 文字を記入（ダブルクリックで編集）' },
    { id: 'hatch', label: 'ハッチ', icon: 'hatch', tool: 'hatch', key: 'Shift+H', tip: 'ハッチング: 閉じた領域に斜線・塗りつぶし（ダブルクリックで編集）' },
  ] },
  { group: '寸法', items: [{ id: 'dim', label: '寸法', icon: 'dim', tool: 'dim', key: 'D' }] },   // よく使うので、作成のすぐ隣
  { group: '修正', items: [
    { id: 'trim', label: 'トリム', icon: 'trim', tool: 'trim', key: 'T' },
    { id: 'offset', label: 'オフセット', icon: 'offset', tool: 'offset', key: 'O' },
    { id: 'fillet', label: 'フィレット', icon: 'fillet', tool: 'fillet', key: 'F' },
    { id: 'mirror', label: 'ミラー', icon: 'mirror', tool: 'mirror', key: 'M' },
    { id: 'cons', label: '作図線', icon: 'cons', act: toggleConstruction, key: 'X', tip: '選んだ線を 実線 ⇔ 作図線 に切替（右クリックでも可。何も選んでいなければ作図線モード）' },
    { id: 'tidy', label: 'キレイ', icon: 'tidy', tool: 'tidy', tip: 'かんたんキレイ: 取り込んだ図面の寸法線・文字・ハッチングなどを段階的に整理（図形を選んでおくとその部分だけ）。錠ケースは、そのまま「おすすめ配置」で比べられるようにまとめる' },
  ] },
  { group: '拘束', items: Object.keys(CON_INFO).map((t) => ({ id: 'con-' + t, label: CON_INFO[t].label, ...(t === 'hv' ? { lines: '水平<br>垂直' } : {}), icon: t, tool: 'con', arg: t, key: t === 'hv' ? 'H' : undefined })) },
  { group: '重ね合わせ', items: [
    { id: 'kokan', label: '錠の交換', lines: '錠の<br>交換', icon: 'kokan', act: () => kokanStart(), keepFocus: true, tip: '今の扉と錠、新しい錠を選ぶだけで、足す加工・エスカ・3D での見え方を順に確かめて、切り欠き図とエスカ図面まで出す。図面を描かなくても使える' },
    { id: 'overlay', label: '重ねる', icon: 'overlay', act: () => overlayFile(), tip: 'DXF を今の図面に重ねて読み込む（色付き・「名前:レイヤー」に分かれる）' },
    { id: 'move', label: '移動', icon: 'move', tool: 'move', key: 'W', tip: '選んだ図形を、基準点 → 移動先のクリックで動かす（端点・中心・交点・中点に吸着）' },
    { id: 'measure', label: '測る', icon: 'measure', tool: 'measure', key: 'Shift+M', tip: '2点の距離（横・縦も）を測る' },
    { id: 'compare', label: '比較', icon: 'compare', tool: 'compare', tip: '重ねた2つの図面の、片方にしかない線を色分け' },
    { id: 'place', label: 'おすすめ配置', lines: 'おすすめ<br>配置', icon: 'place', tool: 'place', tip: '離れている2つの錠ケースを、扉の先端と高さ（レバー・シリンダーなど）を合わせて重ねる。前のストライクの元穴が見えるかも分かり、上下にずらせる' },
    { id: 'recommend', label: 'おすすめエスカ', lines: 'おすすめ<br>エスカ', icon: 'recommend', tool: 'recommend', tip: '重ねた2つの錠ケースから、前の穴が隠れるエスカッションを選ぶ・自作する（LA→AU・AU→LA の向きを選べる）' },
  ] },
  { group: '系統図', items: [
    { id: 'ktsym', label: '記号', icon: 'ktsym', tool: 'ktsym', tip: '電気錠・リーダー・制御盤などの記号を選んで置く（ダブルクリックで文字や名前を変更）' },
    { id: 'ktwire', label: '配線', icon: 'ktwire', tool: 'ktwire', tip: '記号 → 記号と押して線でつなぐ。何もない所を押すと「制御器へ」のように行き先を書ける' },
    { id: 'ktroom', label: '部屋', icon: 'ktroom', act: () => ktRoomAct(), tip: '選んだ記号を、部屋や階の名前つきで囲む（下のカッコ・枠）。記号を動かすと囲みも変わる' },
    { id: 'ktdup', label: '組で増やす', lines: '組で<br>増やす', icon: 'ktdup', tool: 'ktdup', act: () => ktDupAct(), keepFocus: true, tip: '選んだ記号・配線・囲みを、部屋や階ごとにまとめて増やす。名前の番号も順に増える' },
    { id: 'ktkb', label: '施工区分', lines: '施工<br>区分', icon: 'ktkb', tool: 'ktkb', tip: '記号・配線・文字を、建築・電気・システムなどの施工区分ごとに色分けする' },
    { id: 'ktwork', label: '区分表', icon: 'ktwork', act: () => ktTableAct('work'), tip: '施工区分の表（施工内容と 〇 印）を置く。図の色分けから自動で作り、行は足したり直したりできる' },
    { id: 'ktleg', label: '凡例', icon: 'ktleg', act: () => ktTableAct('legend'), tip: '図で使った記号と配線種の一覧を置く。記号や配線を増やすと、自動で変わる' },
    { id: 'ktcab', label: '配線種', icon: 'ktcab', act: () => ktCableDialog(), tip: '配線種の名前・斜線の数・線に付ける文字を決める' },
  ] },
  { group: '編集', items: [
    { id: 'undo', label: '元に戻す', lines: '元に<br>戻す', icon: 'undo', act: undo, key: 'Ctrl+Z' },
    { id: 'redo', label: 'やり直し', lines: 'やり<br>直し', icon: 'redo', act: redo, key: 'Ctrl+Y' },
    { id: 'del', label: '削除', icon: 'del', act: deleteSelection, key: 'Delete' },
    { id: 'fit', label: '全体表示', lines: '全体<br>表示', icon: 'fit', act: fitView, key: 'F6' },
  ] },
];
// 今使っている道具のアイコンか。引数で分かれるのは長方形と拘束だけ（画像・ハッチは、直す相手が入る）
function toolIs(it) { return !!(it.tool && tool && tool.name === it.tool && (!['rect', 'con'].includes(it.tool) || (tool.arg ?? null) === (it.arg ?? null))); }
function updateRibbon() {
  for (const b of document.querySelectorAll('.rbtn')) {
    const it = RIBBON.flatMap((g) => g.items).find((x) => x.id === b.dataset.id);
    const active = toolIs(it);
    b.classList.toggle('active', !!active || (it.id === 'cons' && settings.construction));
  }
  ribbonActive();
  const cb = document.querySelector('[data-setting="construction"]');
  if (cb) cb.checked = !!settings.construction;
}
function buildPalette() {
  for (const inp of document.querySelectorAll('[data-setting]')) {
    const k = inp.dataset.setting;
    if (inp.type === 'checkbox') inp.checked = !!settings[k]; else inp.value = settings[k];
    // 数値は入力をやめて少し待てば反映（Enter や欄から離れるのを待たない）
    let tmr = 0;
    if (inp.type !== 'checkbox') inp.addEventListener('input', () => { clearTimeout(tmr); tmr = setTimeout(() => inp.dispatchEvent(new Event('change')), 700); });
    inp.addEventListener('change', () => {
      clearTimeout(tmr);
      settings[k] = inp.type === 'checkbox' ? inp.checked : parseFloat(inp.value) || settings[k];
      if (k === 'scale' && inferSheet() && doc.sheet.scale !== settings[k]) {   // 図枠も縮尺に合わせる
        const n = settings[k];
        if (commit(() => { rescaleSheet(n); })) { fitView(); toast(`図枠を縮尺 1/${n} に合わせました`); }
      }
      saveSettings(); updateRibbon(); redraw();
    });
  }
  $('#pal-toggle').addEventListener('click', () => { $('#palette').classList.toggle('collapsed'); });
  $('#lay-add').addEventListener('click', addLayer);
  $('#sheet-edit').addEventListener('click', editSheet);
}

// ============================================================
// 入力イベント
// ============================================================
let pan = null, spaceDown = false;
function evPos(ev) { const r = cv.getBoundingClientRect(); raw.x = ev.clientX - r.left; raw.y = ev.clientY - r.top; const p = toFlat(raw.x, raw.y); return { sx: p.x, sy: p.y }; }
let lastPointerType = 'mouse';
cv.addEventListener('pointerdown', (ev) => {
  lastPointerType = ev.pointerType;
  // 寸法の値を入力中に、ほかの寸法をクリック → その数値を入れる（入力欄は開いたまま）
  const at = evPos(ev), src = ev.button === 0 && !spaceDown && !touches.size ? dimSource(at.sx, at.sy) : null;
  keepEdit = !!src;
  if (src) { insertDimValue(src); return; }
  if (ev.pointerType === 'touch' && touchDown(ev)) return;
  pointerDown(ev);
});
let keepEdit = false;
cv.addEventListener('mousedown', (ev) => { if (keepEdit) ev.preventDefault(); });   // 入力欄からフォーカスを取らない
function pointerDown(ev) {
  const { sx, sy } = evPos(ev);
  if (textDraft && ev.button === 0 && !spaceDown) {
    // 入力中に作図領域をクリック → 確定（文字ツールならその位置に次の文字）
    closeTextEditor(true);
    return;
  }
  cv.focus();
  mouse.sx = sx; mouse.sy = sy; mouse.shift = ev.shiftKey;
  if (turnDown(ev, sx, sy)) return;
  if (ev.button === 1 || (ev.button === 0 && spaceDown)) {
    ev.preventDefault();
    startPan(sx, sy);
    cv.setPointerCapture(ev.pointerId); cv.style.cursor = 'grabbing';
    return;
  }
  if (ev.button === 2) { rightDown(ev); return; }
  rightSeen = false;
  if (tiltFlat()) return;
  try { cv.setPointerCapture(ev.pointerId); } catch {}
  // 指ではマウスのように「動かしてから押す」がないので、押した所へ動かしたことにしてから押す
  if (ev.pointerType !== 'mouse' && tool && tool.move) tool.move(sx, sy, ev);
  if (tool && tool.down) tool.down(ev, sx, sy);
}

// ---------- 3D 版のスケッチ: Shift を押しながらドラッグ（左・中ボタン）で、立体を回して見る ----------
// 動かさずに離したら、ふつうの Shift+クリック（続けて選ぶなど）。回すのは 3D 側（SKETCH.onturn → setTilt）
let turn = null;
function turnDown(ev, sx, sy) {
  if (!EMBED || !window.SKETCH?.onturn || !ev.shiftKey || ev.pointerType === 'touch' || spaceDown || ev.button > 1) return false;
  ev.preventDefault(); turn = { ev, sx, sy, x: raw.x, y: raw.y, on: false }; try { cv.setPointerCapture(ev.pointerId); } catch { /* */ }
  return true;
}
function turnMove() {
  if (!turn.on) { if (Math.hypot(raw.x - turn.x, raw.y - turn.y) < 4) return; turn.on = true; cv.style.cursor = 'grabbing'; hoverKey = snapNow = null; const r = cv.getBoundingClientRect(); window.SKETCH.onturn('start', turn.x + r.left, turn.y + r.top); }
  window.SKETCH.onturn('move', raw.x - turn.x, raw.y - turn.y); turn.x = raw.x; turn.y = raw.y;
}
function turnUp(ev, sx, sy) {
  const t = turn; turn = null; cv.style.cursor = '';
  if (t.on) { if (tool?.move) tool.move(sx, sy, ev); return; }
  if (t.ev.button || tiltFlat()) return;
  mouse.shift = true; tool?.down?.(t.ev, t.sx, t.sy); tool?.up?.(ev, t.sx, t.sy); mouse.shift = ev.shiftKey;
}
// 真横に近い向きでは、押した所が図面のどこか決まらないので描けない
function tiltFlat() {
  if (!TILT || Math.abs(tiltDet()) > 0.1) return false;
  toast('スケッチの面を真横から見ているので、ここでは描けません。Shift を押しながらドラッグして向きを変えるか、「正面に戻す」を押してください'); return true;
}

// ---------- タッチ（iPhone・iPad）: 指 1 本 = いつものクリック・ドラッグ、指 2 本 = スクロールとピンチで拡大縮小 ----------
const touches = new Map();
let touchPending = null, touchGesture = null, touchRest = false;
function touchPos(ev) { const { sx, sy } = evPos(ev); return { x: sx, y: sy }; }
function flushTouch() {
  const p = touchPending; if (!p) return;
  clearTimeout(p.timer); touchPending = null;
  pointerDown(p.ev);
}
function startGesture() {
  const [a, b] = [...touches.values()];
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  touchGesture = { mid, d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), s: view.s,
    w: { x: view.cx + (mid.x - W / 2) / view.s, y: view.cy - (mid.y - H / 2) / view.s } };
}
function touchDown(ev) {
  touches.set(ev.pointerId, touchPos(ev));
  try { cv.setPointerCapture(ev.pointerId); } catch {}
  if (touches.size === 1 && !touchGesture && !touchRest) {
    // 2 本目が来るかもしれないので少しだけ待つ（来なければふつうのタップ・ドラッグ）。長押しでメニューを出せるときは、離す・動かす・長押しになるまで待つ（ctx-menu.js）
    const { x, y } = touches.get(ev.pointerId), hold = touchHoldOk();
    touchPending = { ev, x, y, hold, timer: setTimeout(hold ? touchHoldWait : flushTouch, 90) };
    return true;
  }
  if (touches.size >= 2) {
    if (touchPending) { clearTimeout(touchPending.timer); touchPending = null; hoverKey = snapNow = null; }
    else if (!touchGesture && tool && tool.abort) tool.abort();   // 1 本目で始めたドラッグは取り消す
    stopEdgeScroll(); startGesture();
    return true;
  }
  return true;
}
function touchMove(ev) {
  if (!touches.has(ev.pointerId)) return false;
  const q = touchPos(ev); touches.set(ev.pointerId, q);
  if (touchGesture) {
    if (touches.size < 2) return true;
    const [a, b] = [...touches.values()];
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, d = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
    const g = touchGesture;
    view.s = Math.max(1e-4, Math.min(1e4, g.s * d / g.d));
    view.cx = g.w.x - (mid.x - W / 2) / view.s; view.cy = g.w.y + (mid.y - H / 2) / view.s;
    redraw(); return true;
  }
  if (touchRest) return true;
  if (touchPending) {
    if (Math.hypot(q.x - touchPending.x, q.y - touchPending.y) < (touchPending.hold ? HOLD_MOVE : 6)) return true;
    flushTouch();
  }
  return false;
}
function touchUp(ev) {
  if (!touches.has(ev.pointerId)) return false;
  touches.delete(ev.pointerId);
  if (touchGesture) {
    if (touches.size < 2) { touchGesture = null; touchRest = touches.size > 0; }
    else startGesture();
    return true;
  }
  if (touchRest) { if (!touches.size) touchRest = false; return true; }
  if (touchPending) {
    // タップ: すばやく 2 回で、ダブルクリックと同じ（寸法の値の変更など）
    const q = { x: touchPending.x, y: touchPending.y, t: performance.now() };
    flushTouch();
    const prev = lastTap; lastTap = q;
    if (prev && q.t - prev.t < 400 && Math.hypot(q.x - prev.x, q.y - prev.y) < 25) {
      lastTap = null;
      setTimeout(() => { if (tool && tool.dbl) tool.dbl(q.x, q.y); }, 0);
    }
  }
  return false;
}
let lastTap = null;
// 下の操作説明は、マウスを動かしている間は消して、止まったら出す
let hintTimer = 0;
function hintAway() {
  const h = $('#hint'); if (!h) return;
  h.classList.add('away');
  clearTimeout(hintTimer); hintTimer = setTimeout(() => h.classList.remove('away'), 1200);
}
cv.addEventListener('pointerleave', () => { clearTimeout(hintTimer); const h = $('#hint'); if (h) h.classList.remove('away'); });
cv.addEventListener('pointermove', (ev) => {
  if (ev.pointerType === 'touch' && touchMove(ev)) return;
  hintAway();
  const { sx, sy } = evPos(ev);
  if (spaceDown && !pan && !ev.buttons && mouse.inside && ev.pointerType === 'mouse') {   // スペースキーを押しながら動かすだけで移動（タッチパッド用）
    slideView(raw.x - (mouse.rx ?? raw.x), raw.y - (mouse.ry ?? raw.y)); mouse.rx = raw.x; mouse.ry = raw.y; mouse.sx = sx; mouse.sy = sy; cv.style.cursor = 'grab'; redraw(); return;
  }
  mouse.sx = sx; mouse.sy = sy; mouse.rx = raw.x; mouse.ry = raw.y; mouse.inside = true; mouse.shift = ev.shiftKey;
  const w = toW(sx, sy);
  $('#st-xy').textContent = `X ${fmtNum(w.x, 2)}  Y ${fmtNum(w.y, 2)}`;
  if (turn) { turnMove(); return; }
  rightMove(sx, sy);
  if (pan) {
    movePan(sx, sy);
    redraw(); return;
  }
  if (dimEdit) { hoverKey = dimSource(sx, sy); redraw(); return; }
  if (tool && tool.move) tool.move(sx, sy, ev);
  edgeScroll(ev, sx, sy);
});
// ドラッグしたまま画面の端（外も含む）まで来て少し止めると、その方向へ自動スクロール（奥ほど速い）
const EDGE = 70, EDGE_WAIT = 200;
let edgeRun = null;
function edgeScroll(ev, sx, sy) {
  const cl = (d) => Math.max(-EDGE * 1.5, Math.min(EDGE * 1.5, d));   // 外へ大きく出ても速くなりすぎない
  // 作図エリアの端か、パソコン画面の端（窓が画面からはみ出していてエリアの端に届かないとき）
  const sc = window.screen || {}, sl = sc.availLeft || 0, st = sc.availTop || 0;
  const scrR = sc.availWidth ? sl + sc.availWidth - 1 : Infinity, scrB = sc.availHeight ? st + sc.availHeight - 1 : Infinity;
  const ex = (a, lo, hi) => a < lo + EDGE ? a - (lo + EDGE) : a > hi - EDGE ? a - (hi - EDGE) : 0;
  const pick2 = (a, b) => Math.abs(a) >= Math.abs(b) ? a : b;
  const dx = cl(pick2(ex(sx, 0, W), ev.screenX ? ex(ev.screenX, sl, scrR) : 0));
  const dy = cl(pick2(ex(sy, 0, H), ev.screenY ? ex(ev.screenY, st, scrB) : 0));
  if (TILT || !(ev.buttons & 1) || spaceDown || pan || (!dx && !dy)) { stopEdgeScroll(); return; }
  if (edgeRun) { edgeRun.dx = dx; edgeRun.dy = dy; edgeRun.ev = ev; return; }
  const run = edgeRun = { dx, dy, ev, t0: performance.now() };
  let last = run.t0;
  const step = (now) => {
    if (edgeRun !== run) return;
    const dt = Math.min(50, now - last); last = now;
    if (now - run.t0 > EDGE_WAIT) {
      // 奥へ行くほど速く: 帯に入ったところ 50px/秒 → 端で約 950px/秒 → 外まで出すと最大約 2100px/秒
      const sp = (d) => { if (!d) return 0; const t = Math.abs(d) / EDGE; return Math.sign(d) * (50 + 900 * t * t) * dt / 1000; };
      view.cx += sp(run.dx) / view.s; view.cy -= sp(run.dy) / view.s;
      const cx = Math.max(0, Math.min(W, mouse.sx)), cy = Math.max(0, Math.min(H, mouse.sy));
      if (tool && tool.move) tool.move(cx, cy, run.ev);
      redraw();
    }
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function stopEdgeScroll() { edgeRun = null; }
cv.addEventListener('lostpointercapture', stopEdgeScroll);
window.addEventListener('pointerup', stopEdgeScroll, true);
window.addEventListener('blur', () => { stopEdgeScroll(); spaceDown = false; });
document.addEventListener('visibilitychange', stopEdgeScroll);
// 途中で操作を取り上げられたとき（着信・通知・システムの操作など）: 動かしかけた分は元に戻す
cv.addEventListener('pointercancel', (ev) => {
  stopEdgeScroll(); rightCancel();
  if (pan || turn) { pan = turn = null; cv.style.cursor = ''; }
  if (ev.pointerType === 'touch') {
    touches.delete(ev.pointerId);
    if (touchPending && touchPending.ev.pointerId === ev.pointerId) { clearTimeout(touchPending.timer); touchPending = null; }
    if (touches.size < 2) touchGesture = null; else startGesture();
    touchRest = touches.size === 1;
  }
  if (tool && tool.abort) tool.abort();
});
cv.addEventListener('pointerup', (ev) => {
  if (ev.pointerType === 'touch' && touchUp(ev)) return;
  stopEdgeScroll();
  const { sx, sy } = evPos(ev), panned = !!pan;
  if (turn) { turnUp(ev, sx, sy); return; }
  if (rightUp()) { if (panned && tool.move) tool.move(sx, sy, ev); return; }
  if (pan) { pan = null; cv.style.cursor = ''; if (tool && tool.move) tool.move(sx, sy, ev); return; }   // 数字の欄や引きかけの線を、今のカーソルの所へ
  if (tool && tool.up) tool.up(ev, sx, sy);
});
// Shift を押した・離した瞬間に、引いている線へ反映する
const setShift = (on) => { if (mouse.shift === on) return; mouse.shift = on; if (['line', 'dim'].includes(tool?.name) && mouse.inside) tool.move(mouse.sx, mouse.sy); };
addEventListener('keydown', (ev) => { if (ev.key === 'Shift') setShift(true); }, true);
addEventListener('keyup', (ev) => { if (ev.key === 'Shift') setShift(false); }, true);
addEventListener('blur', () => setShift(false));
cv.addEventListener('pointerleave', (ev) => { mouse.inside = false; mouse.onEdit = !!(dimEdit && ev.relatedTarget === dimEdit.inp); });   // onEdit = 寸法の入力欄の上へ出ただけ
cv.addEventListener('dblclick', (ev) => { if (dimEdit || performance.now() - holdEnd < 700) return; const { sx, sy } = evPos(ev); if (tool && tool.dbl) tool.dbl(sx, sy); });
// 右ボタンは押した時間で動きが変わるので、離したときに処理する（ctx-menu.js）。ここに来るのは Mac の Ctrl+クリック・メニューキー・ペンの長押し。指の長押しは touchHold が受け持つ
cv.addEventListener('contextmenu', (ev) => {
  ev.preventDefault();
  if (touches.size || (ev.pointerType ?? lastPointerType) === 'touch') return;   // Android・Windows は、指の長押しでもここに来る
  if (rightSeen) { rightSeen = false; return; }
  if (!tool || tool.name !== 'select' || textDraft) return;
  const { sx, sy } = evPos(ev);
  if (!shapeMenu(sx, sy, ev.clientX, ev.clientY)) { if (tool.abort) tool.abort(); quickMenu(ev.clientX, ev.clientY); }
});
$('#wheel-set').innerHTML = wheelSelect();
let wheelTurnT = -1e9;
function wheelTurn(ev, [x, y]) {
  if (ev.timeStamp - wheelTurnT > 300) window.SKETCH.onturn('start', ev.clientX, ev.clientY); wheelTurnT = ev.timeStamp;
  window.SKETCH.onturn('move', -x, -y); const q = evPos(ev); tool?.move?.(q.sx, q.sy);
}
cv.addEventListener('wheel', (ev) => {
  ev.preventDefault();
  const { sx, sy } = evPos(ev);
  const a = wheelAct(ev);
  if (turn?.on) return;
  if (a.zoom) zoomAt(sx, sy, a.zoom);
  else if (EMBED && ev.shiftKey && window.SKETCH?.onturn) { wheelTurn(ev, a.pan); return; }   // Shift + 二本指 = 回す（3D の画面と同じ）
  else { slideView(-a.pan[0], -a.pan[1]); redraw(); }
  if (pan) startPan(sx, sy);   // つかんだまま拡大しても、図面が飛ばないように
  if (tool && tool.move) tool.move(sx, sy);
}, { passive: false });

pinchNav(cv, (f, ev) => { const { sx, sy } = evPos(ev); zoomAt(sx, sy, f); });

const KEYS = {
  l: () => setTool('line'), r: () => setTool('rect'), R: () => setTool('rect', true), c: () => setTool('circle'),
  a: () => setTool('arc'), p: () => setTool('point'), d: () => setTool('dim'), t: () => setTool('trim'),
  o: () => setTool('offset'), f: () => setTool('fillet'), m: () => setTool('mirror'), x: toggleConstruction,
  h: () => setTool('con', 'hv'), s: () => setTool('select'), T: () => setTool('text'), H: () => { if (!EMBED) setTool('hatch'); },
  w: () => setTool('move'), M: () => setTool('measure'),
};
let escField = null;   // 入力の印がある欄と、その元の値
for (const t of ['focusin', 'change']) window.addEventListener(t, (ev) => { if (ev.target.matches?.('input, select')) escField = { el: ev.target, v: ev.target.value }; });
window.addEventListener('keydown', (ev) => {
  if ($('#new-dlg')) { if (ev.key === 'Escape') closeNewDialog(); return; }   // ダイアログ中はショートカット無効
  const tg = ev.target;
  if (ev.key === 'Escape' && tg?.matches?.('input, select') && !ev.isComposing) { if (escField && escField.el === tg && escField.v !== tg.value) { tg.value = escField.v; cv.focus(); return; } cv.focus(); }   // 右の欄などに入力の印があっても、Esc は効く。打ちかけなら、まず元の値に戻す
  else if (tg && (tg.tagName === 'INPUT' || tg.tagName === 'SELECT' || tg.tagName === 'TEXTAREA') && (!/^(checkbox|radio)$/.test(tg.type) || ' TabEnter'.includes(ev.key))) return;   // チェックを押した直後も、Ctrl+V などは効かせる
  const mod = ev.ctrlKey || ev.metaKey;
  const k = ev.key;
  // 文字の入力中はショートカットにせず入力欄へ
  const ta = textDraft && $('#text-edit textarea');
  if (ta) {
    if (k === 'Escape') { closeTextEditor(false); return; }
    ta.focus();
    if (k.length === 1 && !mod) {
      ev.preventDefault();
      ta.setRangeText(k, ta.selectionStart, ta.selectionEnd, 'end');
      ta.dispatchEvent(new Event('input'));
    }
    return;
  }
  if (mod) {
    const kl = k.toLowerCase();
    if (kl === 'z') { ev.preventDefault(); if (ev.shiftKey) redo(); else undo(); }
    else if (kl === 'y') { ev.preventDefault(); redo(); }
    else if (EMBED && 'spo'.includes(kl)) ev.preventDefault();   // 保存・印刷・開くは 3D 版の側で
    else if (kl === 's') { ev.preventDefault(); if (ev.shiftKey) saveFileAs(); else saveFile(); }
    else if (kl === 'p') { ev.preventDefault(); printDialog(); }
    else if (kl === 'o') { ev.preventDefault(); openFile(); }
    else if (kl === 'a') { ev.preventDefault(); selectAll(); }
    else if (kl === 'g') { ev.preventDefault(); if (ev.shiftKey) ungroupSel(); else groupSel(); }
    else if (kl === 'c') { if (copySel()) ev.preventDefault(); }
    else if (kl === 'x') { if (copySel()) { ev.preventDefault(); deleteSelection(); } }
    else if (kl === 'v' && EMBED && !clipboard) { ev.preventDefault(); window.SKETCH.onpastekey?.(); }   // 3D 版: 2D の図面を選ぶ画面を出す
    else if (kl === 'v') { if (tool?.name === 'image' || !clipboard) return; ev.preventDefault(); pasteClip(); }   // それ以外は、画像の貼り付け（images.js）
    return;
  }
  if (k === ' ') { spaceDown = true; ev.preventDefault(); return; }
  if (hud.isOpen() && /^[0-9.\-(]$/.test(k)) { ev.preventDefault(); hud.typeStart(k); return; }
  if (k === 'Tab' && hud.isOpen()) { ev.preventDefault(); hud.inputs[0].focus(); return; }
  if (k === 'Escape') {
    const drawn = tool?.drawn || ['trim', 'offset', 'fillet', 'mirror', 'tidy'].includes(tool?.name);   // 「修正」の道具は、途中でも 1 回で「選択」へ
    if (tool && tool.esc && tool.esc() && !drawn) return; tool?.cancel?.();
    if (settings.construction) { settings.construction = false; saveSettings(); updateRibbon(); }   // 作図線モードも切る（「選択」だけが光った状態に。選んだ線は変えない）
    if (tool && tool.name !== 'select') setTool('select');
    else { sel.clear(); redraw(); }
    return;
  }
  if (k === 'Enter') { if (tool && tool.enter) tool.enter(); return; }
  if (k === 'Delete' || k === 'Backspace') { ev.preventDefault(); deleteSelection(); return; }
  if (k === 'F6' || k === 'Home') { ev.preventDefault(); fitView(); return; }
  const fn = KEYS[ev.shiftKey ? k.toUpperCase() : k.toLowerCase()] || KEYS[k.toLowerCase()];
  if (fn && !ev.altKey) { ev.preventDefault(); fn(); }
});
window.addEventListener('keyup', (ev) => { if (ev.key === ' ') { spaceDown = false; if (!pan && cv.style.cursor === 'grab') cv.style.cursor = ''; } });
window.addEventListener('resize', resize);
$('#file-open').addEventListener('change', (ev) => onFileChosen(ev.target.files[0]));
// ドラッグ＆ドロップで開く
stage.addEventListener('dragover', (ev) => { ev.preventDefault(); });
stage.addEventListener('drop', (ev) => { ev.preventDefault(); const f = ev.dataTransfer.files[0], h = ev.dataTransfer.items?.[0]?.getAsFileSystemHandle?.(); Promise.resolve(h).catch(() => null).then((x) => onFileChosen(f, x)); });

// ============================================================
// タブ（複数の図面を同時に開く）
// ============================================================
const TABS_KEY = TABS2D_KEY;
let tabs = [], tabIdx = 0;
const tabDocKey = (t) => TABS_KEY + '.' + t.id;
function newTabRec(name, d) { return { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name, doc: d || newDoc(), undo: [], redo: [], view: { cx: 0, cy: 0, s: 3 } }; }
function saveTabIndex() {
  if (EMBED) return;
  if (!tabs.length) return;
  const t = tabs[tabIdx]; if (t) { t.name = fileName; t.view = { ...view }; }
  try {
    // 別の窓で開いているタブは残す（あとから保存した窓が、もう一方の窓のタブを消さないように）
    const mine = new Set(tabs.map((x) => x.id)), old = safeJSON(localStorage.getItem(TABS_KEY));
    const others = (old && Array.isArray(old.tabs) ? old.tabs : []).filter((x) => !mine.has(x.id) && (TABS_KEY + '.' + x.id) in localStorage);
    localStorage.setItem(TABS_KEY, JSON.stringify({ active: tabIdx, tabs: [...tabs.map((x) => ({ id: x.id, name: x.name, view: x.view })), ...others] }));
  } catch { /* 図面の保存（saveTabDoc）の方で知らせる */ }
}
function saveTabDoc() {
  if (EMBED) return;
  const t = tabs[tabIdx]; if (!t) return;
  const put = () => { try { localStorage.setItem(tabDocKey(t), snapshot()); return true; } catch { return false; } };
  let ok = put();
  if (!ok && localStorage.getItem(DOC_KEY) !== null) { localStorage.removeItem(DOC_KEY); ok = put(); }   // 以前の版の控えを消して空ける
  const el = $('#st-save'); const was = el && !el.hidden;
  if (el) el.hidden = ok;
  if (!ok && !was) setTimeout(() => toast('ブラウザの保存容量がいっぱいで、自動保存できません。「保存」でファイルに残すか、使わないタブを閉じてください'), 0);
}
// 同じ図面を別の窓でも開いているとき: 別の窓で変わった分を、この窓も受け取る
//   古い控えのまま 1 か所でも直すと、別の窓で描いた分を上書きして消してしまうため
window.addEventListener('storage', (ev) => {
  if (EMBED || !ev.key || !ev.newValue) return;
  const i = tabs.findIndex((x) => tabDocKey(x) === ev.key); if (i < 0) return;
  const d = safeJSON(ev.newValue); if (!d || !d.pts || !d.ents || !d.cons) return;
  const t = tabs[i];
  if (i !== tabIdx) { ensureLayers(d); t.doc = d; t.undo = []; t.redo = []; return; }   // 開いていないタブ: 控えを新しくするだけ
  if (ev.newValue === snapshot()) return;
  // 今見ているタブ: この窓を使っていない間（別の窓で作業中）なら、新しい方に合わせる
  if (!document.hasFocus() && !textDraft) {
    if (dimEdit) dimEdit.finish();
    setTool('select');
    doc = d; undoStack.length = 0; redoStack.length = 0;
    laySelReset(); sel.clear(); hoverKey = null; ensureLayers();
    reanalyze(); renderLayers(); redraw();
    return;
  }
  toast('この図面は別の窓でも変更されています。両方で直すと片方の変更が消えるので、どちらかを閉じてください');
});
// 今のタブの中身をしまう
function stashTab() {
  // 入力の途中なら、今のタブの中で終わらせてからしまう（文字が、切り替えた先の図面に入らないように）
  if (dimEdit) dimEdit.finish();
  if (textDraft) closeTextEditor(true);
  const t = tabs[tabIdx]; if (!t) return;
  t.name = fileName; t.doc = doc; t.view = { ...view };
  t.undo = undoStack.splice(0); t.redo = redoStack.splice(0);
}
function loadTab(i) {
  laySelReset();
  tabIdx = i; const t = tabs[i];
  doc = t.doc; fileName = t.name;
  undoStack.push(...t.undo); redoStack.push(...t.redo); t.undo = []; t.redo = [];
  Object.assign(view, t.view);
  sel.clear(); hoverKey = null;
  ensureLayers();
  try { solveAll(); } catch { /* */ }   // 拘束からずれて保存された形を直す（解けるときだけ反映）
  reanalyze(); renderLayers();
  if (typeof cv !== 'undefined') setTool('select');
  saveTabIndex(); renderTabs(); redraw();
}
function switchTab(i) {
  if (i === tabIdx || !tabs[i]) return;
  closeMenu(); closeNewDialog();
  stashTab(); loadTab(i);
}
// 名前を決めていないタブは「図面1・図面2…」（使っていない、いちばん小さい番号）
function tabName(names = tabs.map((t, i) => (i === tabIdx ? fileName : t.name))) { let n = 1; while (names.includes('図面' + n)) n++; return '図面' + n; }
function newTab(name, d) {
  if (!name) name = tabName();
  stashTab();
  tabs.push(newTabRec(name, d));
  loadTab(tabs.length - 1); saveTabDoc();
}
const isBlankDoc = () => !Object.keys(doc.ents).length && !doc.imgs;
// ファイルを開く・新規作成の行き先: 今のタブが空ならそこ、何かあれば新しいタブ。新しいタブなら true
function useTabFor(name) {
  if (isBlankDoc()) { unbindFile(); fileName = name; undoStack.length = 0; redoStack.length = 0; return true; }
  newTab(name); return true;
}
function closeTab(i) {
  const t = tabs[i]; if (!t) return;
  const d = i === tabIdx ? doc : t.doc;
  if ((Object.keys(d.ents).length || d.imgs) && !confirm(`「${i === tabIdx ? fileName : t.name}」を閉じますか？\n（保存していない内容は消えます）`)) return;
  unbindFile(t);
  try { localStorage.removeItem(tabDocKey(t)); } catch { /* */ }
  if (tabs.length === 1) {   // 最後の1枚は空の図面にする
    tabs[0] = newTabRec('図面1'); undoStack.length = 0; redoStack.length = 0; loadTab(0); saveTabDoc(); return;
  }
  if (i === tabIdx) {
    undoStack.length = 0; redoStack.length = 0;
    tabs.splice(i, 1); loadTab(Math.min(i, tabs.length - 1));
  } else {
    stashTab(); tabs.splice(i, 1);
    if (i < tabIdx) tabIdx--;
    loadTab(tabIdx);
  }
}
function renameTab(i) {
  const cur = i === tabIdx ? fileName : tabs[i].name;
  const v = prompt('タブ（ファイル）の名前', cur);
  if (!v || !v.trim()) return;
  if (i === tabIdx) fileName = v.trim(); else tabs[i].name = v.trim();
  saveTabIndex(); renderTabs();
}
function renderTabs() {
  const bar = $('#tabs'); if (!bar || !tabs.length) return;
  bar.innerHTML = EDITION ? '' : '<span class="d23" role="group" aria-label="2D と 3D の切り替え"><b aria-current="page">2D</b><a href="../cad3d/" title="3D 版に切り替える（図面は残ります）">3D</a></span>';
  bar.querySelector('.d23 a')?.addEventListener('click', (ev) => { if (ev.ctrlKey || ev.metaKey || ev.shiftKey) return; ev.preventDefault(); go3d(); });
  tabs.forEach((t, i) => {
    const b = document.createElement('div');
    b.className = 'tab' + (i === tabIdx ? ' on' : '');
    const name = i === tabIdx ? fileName : t.name;
    b.title = name + '（ダブルクリックで名前を変更）';
    b.innerHTML = `<span>${escHtml(name)}</span><button class="tab-x" title="閉じる">×</button>`;
    b.addEventListener('pointerdown', (ev) => { if (ev.button === 1) { ev.preventDefault(); closeTab(i); } });
    b.addEventListener('click', (ev) => { if (ev.target.closest('.tab-x')) closeTab(i); else switchTab(i); });
    b.addEventListener('dblclick', (ev) => { if (!ev.target.closest('.tab-x')) renameTab(i); });
    bar.appendChild(b);
  });
  const add = document.createElement('button');
  add.className = 'tab-add'; add.title = '新しいタブ'; add.textContent = '+';
  add.addEventListener('click', () => { newTab(); newFile(); });
  bar.appendChild(add);
  bar.insertAdjacentHTML('beforeend', '<span class="tab-links"><button class="tab-how" title="道具の使い方を探す・練習する">使い方・練習</button><a class="tab-help" href="manual.pdf" target="_blank" rel="noopener" title="図解の説明書（PDF）を開く  F1" aria-label="説明書">説明書</a><a class="tab-notes" href="notes.html" target="_blank" rel="noopener" title="リリースノート（版ごとに変わったこと）を開く" aria-label="リリースノート"><span class="l">リリースノート</span><span class="s">更新</span></a></span>');
  bar.querySelector('.tab-how').addEventListener('click', () => helpDialog());
}
// 3D 版へ切り替える。図面はブラウザに残るので、戻ってくると続きから
function go3d(ask = true) { if (textDraft) closeTextEditor(true); closeMenu(); closeNewDialog(); saveTabDoc(); saveTabIndex(); try { if (ask && !sessionStorage.getItem(TO3D_KEY)) sessionStorage.setItem(TO3D_KEY, '{"ask":1}'); } catch { /* */ } location.href = '../cad3d/'; }
// 選んだ図形（なければ全部）を 3D 版へ渡す。受け取りは cad3d/js/app.js
// 選んでいる図形を覚えておく（3D 版の「選択中だけ」で使う）。画面を離れるとき・ほかの窓に移るときに書く
function keepSel() {
  if (EMBED || !tabs[tabIdx]) return; const ids = [...sel].filter((k) => k[0] === 'e').map((k) => k.slice(2));
  try { if (ids.length) localStorage.setItem(TABS_KEY + '.sel', JSON.stringify({ tab: tabs[tabIdx].id, ids })); else localStorage.removeItem(TABS_KEY + '.sel'); } catch { /* */ }
}
for (const k of ['pagehide', 'blur']) window.addEventListener(k, keepSel);
document.addEventListener('visibilitychange', () => { if (document.hidden) keepSel(); });
function to3d() {
  if (textDraft) closeTextEditor(true);
  const ok = (e) => e && ['line', 'circle', 'arc', 'text'].includes(e.type) && !e.cons && entVisible(e) && !entLayer(e).frame, ids = [...sel].filter((k) => k[0] === 'e').map((k) => k.slice(2));
  if (!(ids.length ? ids.map((id) => doc.ents[id]) : Object.values(doc.ents)).some(ok)) { toast(ids.length ? '選んだ中に、3D に持っていける線・円・文字がありません' : '3D に持っていける線・円・文字がありません。先に形を描いてください'); return; }
  try { sessionStorage.setItem(TO3D_KEY, JSON.stringify({ name: fileName, ids: ids.length ? ids : null, doc: { ...JSON.parse(snapshot()), imgs: undefined } })); } catch { toast('図面が大きすぎて渡せませんでした。使う図形だけを選んでから、もう一度押してください'); return; }
  go3d();
}
function initTabs() {
  if (EMBED) { tabs.push(newTabRec('スケッチ')); return 0; }   // 3D 版の中では「スケッチ」のまま
  const idx = safeJSON(localStorage.getItem(TABS_KEY));
  if (idx && Array.isArray(idx.tabs) && idx.tabs.length) {
    for (const r of idx.tabs) {
      const d = safeJSON(localStorage.getItem(TABS_KEY + '.' + r.id));
      if (!d || !d.pts || !d.ents || !d.cons) continue;
      ensureLayers(d);
      tabs.push({ id: r.id, name: r.name || '', doc: d, undo: [], redo: [], view: r.view || { cx: 0, cy: 0, s: 3 } });
    }
  }
  for (const t of tabs) if (!t.name || t.name === 'スケッチ') t.name = tabName(tabs.map((x) => x.name));   // 前の版の名前「スケッチ」も番号付きに
  if (!tabs.length) {   // 以前の版の保存データ（1枚だけ）から
    const saved = safeJSON(localStorage.getItem(DOC_KEY));
    tabs.push(newTabRec('図面1', saved && saved.pts && saved.ents && saved.cons ? saved : null));
    return 0;
  }
  return Math.min(Math.max(0, (idx && idx.active) | 0), tabs.length - 1);
}

// ============================================================
// 起動
// ============================================================
(function init() {
  const ti = initTabs();
  tabIdx = ti; doc = tabs[ti].doc; fileName = tabs[ti].name; Object.assign(view, tabs[ti].view);
  const hadView = !!(safeJSON(localStorage.getItem(TABS_KEY)));
  ensureLayers();
  buildRibbon(); watchRibbon(); buildPalette();
  resize();
  try { solveAll(); } catch { /* */ }   // 拘束からずれて保存された形を直す
  reanalyze();
  setTool('select');
  renderTabs(); saveTabDoc(); saveTabIndex();
  if (Object.keys(doc.ents).length && !hadView) fitView();
  if (!EMBED) cv.focus();
})();
// 版の表示（どの版を開いているか確かめるため。app.js の ?v=年月日時分）
(() => {
  const s = [...document.scripts].find((x) => /app\.js\?v=\d+/.test(x.src)); const el = document.getElementById('st-ver');
  if (!s || !el) return;
  const v = s.src.match(/v=(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})/); if (!v) return;
  el.textContent = verText('cad', v.slice(1));
})();
// アプリとしてインストール（PWA）・ネットがなくても開けるように
if (!EMBED && 'serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW登録失敗', e));
}
// iPhone・iPad は知らない拡張子を絞り込みに書くと選べなくなるので、絞り込みをやめる
if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) $('#file-open').removeAttribute('accept');
// インストールしたアプリ: .lsc2 のファイルをダブルクリックで開いたとき
if (!EMBED && 'launchQueue' in window) {
  // このあとのファイル（images.js など）も読み終わってから開く（早すぎると「ファイルを開けませんでした」になる）
  const loaded = new Promise((ok) => (document.readyState === 'complete' ? ok() : addEventListener('load', ok, { once: true })));
  const open1 = async (get, h) => { try { await loaded; await onFileChosen(await get(), h); } catch (e) { console.error(e); toast('ファイルを開けませんでした'); } };
  window.launchQueue.setConsumer(async (q) => {
    try { if (await launchPass(q, '../cad3d/', (n) => go3d(!n))) return; } catch (e) { console.error(e); toast('ファイルを開けませんでした'); return; }   // 3D のアイコン・.lsc3 が押された
    for (const h of q.files || []) await open1(() => h.getFile(), h);
  });
  launchTake().then(async (l) => { for (const x of l) await open1(() => x.file, x.h); }).catch((e) => console.error(e));   // 3D の画面から渡されたファイル
}
// ---------- 図解の説明書（PDF）。タブの右端・「操作方法」・F1 ----------
window.addEventListener('keydown', (ev) => { if (ev.key !== 'F1') return; ev.preventDefault(); ev.stopPropagation(); if (!ev.repeat) window.open('manual.pdf', '_blank', 'noopener'); }, true);
// ---------- このアプリについて（ロゴをクリック）----------
function aboutDialog() {
  closeNewDialog();
  const ver = ($('#st-ver') && $('#st-ver').textContent) || '';
  const dlg = document.createElement('div'); dlg.id = 'new-dlg';
  dlg.innerHTML = `<form class="about">
    <div class="about-head"><img src="logo.svg" alt=""><div><b>LOCKSMITHCAD</b><span>${escHtml(ver)}${IS_PREVIEW ? '（試し版）' : ''}</span></div></div>
    <p>錠前・エスカッションなどの図面を、寸法と拘束で描く 2D CAD です。</p>
    <h4>作成</h4>
    <p>${APP_OWNER}</p>
    <h4>データの扱い</h4>
    <p>描いた図面は、お使いのブラウザの中だけに保存されます。作成者やほかの場所には送られません。ブラウザのデータを消すと図面も消えるので、残したいものは「保存」（.lsc2）や「DXF」でファイルにしてください。</p>
    <h4>ご注意</h4>
    <p>テンプレートは参考です。図面から読み取った値や推定の値（「目安あり」「要実測」の印）も含まれます。加工の前に、必ず実際の図面・実物と照らし合わせてください。このアプリや、作った図面を使ったことによる損害について、作成者は責任を負いません。</p>
    <p class="note">MIWA・NLS・JL などの名前は、各社の商品名・商標です。このアプリは各社の公式のものではありません。</p>
    <p class="copy">© ${new Date().getFullYear()} ${APP_OWNER}</p>
    <div class="btns"><button type="submit" class="ok">閉じる</button></div>
  </form>`;
  document.body.appendChild(dlg);
  const form = dlg.querySelector('form');
  form.addEventListener('submit', (ev) => { ev.preventDefault(); closeNewDialog(); });
  dlg.addEventListener('pointerdown', (ev) => { if (ev.target === dlg) closeNewDialog(); });
  dlg.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') closeNewDialog(); });
  setTimeout(() => form.querySelector('.ok').focus(), 0);
}
(() => {
  const t = document.querySelector('.app-title'); if (!t) return;
  t.style.cursor = 'pointer'; t.title = 'このアプリについて';
  t.addEventListener('click', aboutDialog);
})();
