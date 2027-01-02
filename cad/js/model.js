'use strict';
// ============================================================
// スケッチのデータ（点・図形・拘束）
//   pts : { id: {id, x, y, fixed?, user?, bk?, row?} }      原点は 'O'
//         bk = まとまり（形は変えず、左右に一緒に動く点の組）/ row = 上下に一緒に動く組（まとまりをまたぐ）
//   ents: { id: {id, type:'line', a, b, cons} | {type:'circle', c, r} | {type:'arc', c, a, b}
//          | {type:'text', p, str, h, ang} | 系統図の sym・wire・legend・room・work（keito.js） }
//         円弧は中心 c から a → b へ反時計回り
//   cons: { id: {id, type, p?, q?, e?, f?, g?, v?, pos?, ...} }
//         p,q = 点の参照 / e,f,g = 図形の参照 / v = 寸法値
// ============================================================
let doc = newDoc();

function newDoc() {
  return {
    app: 'sketch-cad', version: 2, nid: 1, pts: { O: { id: 'O', x: 0, y: 0, fixed: true } }, ents: {}, cons: {},
    layers: [{ id: 'L0', name: '0', aci: 7, visible: true, locked: false }], curLayer: 'L0',
  };
}

// ============================================================
// レイヤー
//   layers: [{ id, name, aci(DXFの色番号), visible, locked }]
//   図形・ユーザー点は layer（レイヤーid）を持つ。なければ先頭のレイヤー
// ============================================================
const LAYER_COLORS = [
  { aci: 7, hex: '#16191d', name: '黒' }, { aci: 1, hex: '#e03131', name: '赤' }, { aci: 3, hex: '#2f9e44', name: '緑' },
  { aci: 5, hex: '#1c5fd4', name: '青' }, { aci: 4, hex: '#1098ad', name: '水色' }, { aci: 6, hex: '#c2255c', name: '紫' },
  { aci: 2, hex: '#c99a06', name: '黄' }, { aci: 30, hex: '#e8590c', name: '橙' }, { aci: 8, hex: '#868e96', name: '灰' },
];
// AutoCAD の色番号 (ACI) → 画面の色。基本色は白い背景で見やすい色に、それ以外は色相環から作る
function aciHex(aci) {
  const n = Math.abs(aci | 0);
  const base = LAYER_COLORS.find((c) => c.aci === n);
  if (base) return base.hex;
  if (n === 9) return '#adb5bd';
  if (n >= 250 && n <= 255) { const v = Math.round(51 + (n - 250) * 36).toString(16).padStart(2, '0'); return '#' + v + v + v; }
  if (n < 10 || n > 249) return LAYER_COLORS[0].hex;
  const i = n - 10, hue = Math.floor(i / 10) * 15, k = i % 10;
  const val = [0.85, 0.72, 0.58, 0.46, 0.32][k >> 1], sat = k & 1 ? 0.45 : 1;
  // HSV → RGB（白い背景で見えるよう明るさは控えめ）
  const f = (m) => { const t = (m + hue / 60) % 6; return val - val * sat * Math.max(0, Math.min(t, 4 - t, 1)); };
  return '#' + [f(5), f(3), f(1)].map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
}
function ensureLayers(d = doc) {
  if (!Array.isArray(d.layers) || !d.layers.length) d.layers = [{ id: 'L0', name: '0', aci: 7, visible: true, locked: false }];
  if (!d.layers.some((l) => l.id === d.curLayer)) d.curLayer = d.layers[0].id;
  const cur = d.layers.find((l) => l.id === d.curLayer);
  cur.visible = true; cur.locked = false;   // 作図中のレイヤーは常に表示・編集可
  if (d === doc && typeof ktKbSync === 'function') ktKbSync();   // 施工区分とレイヤーをそろえる（前の版の図面も）
}
function layerById(id) { return doc.layers.find((l) => l.id === id) || doc.layers[0]; }
function layerByName(name, aci = 7) {
  let l = doc.layers.find((x) => x.name === name);
  if (!l) { l = { id: nid('L'), name, aci, visible: true, locked: false }; doc.layers.push(l); }
  return l;
}
// 新しいレイヤーの色: 使われていない色を order の順に。全部使っていれば一番少ない色
const NEW_LAYER_ACI = [5, 1, 3, 6, 30, 4, 2, 200, 94, 36, 7, 8];
function freeLayerColor(order = NEW_LAYER_ACI) {
  const n = (aci) => doc.layers.filter((l) => l.aci === aci).length;
  return order.reduce((a, b) => (n(b) < n(a) ? b : a));
}
const entLayer = (e) => layerById(e.layer);
// 単独の点（user）のレイヤー { 点の id: レイヤーの id }。点に layer がなければ、つながっている図形 → 拘束・寸法でつながる点の順に探す
//   （角 R の仮想の角・穴の中心など。これがないと、レイヤーを消しても隠しても点だけ残る）
function userPtLayers() {
  const own = new Map(), need = new Set();
  for (const id in doc.pts) { const p = doc.pts[id]; if (!p.user || id === 'O') continue; if (p.layer) own.set(id, p.layer); else need.add(id); }
  if (!need.size) return own;
  const all = new Map(own), put = (p, l) => { if (p !== 'O' && l && !all.has(p)) all.set(p, l); };
  for (const id in doc.ents) for (const p of entPts(doc.ents[id])) put(p, doc.ents[id].layer);
  const cons = Object.values(doc.cons);
  for (const c of cons) { const e = conEnts(c).map((x) => doc.ents[x]).find(Boolean); if (e) for (const p of conPts(c)) put(p, e.layer); }
  for (let more = true; more;) {
    more = false;
    for (const c of cons) { const ps = conPts(c), k = ps.find((p) => all.has(p)); if (k) for (const p of ps) if (p !== 'O' && !all.has(p)) { put(p, all.get(k)); more = true; } }
  }
  for (const id of need) if (all.has(id)) own.set(id, all.get(id));
  return own;
}
const entVisible = (e) => entLayer(e).visible !== false;
const entEditable = (e) => { const l = entLayer(e); return l.visible !== false && !l.locked; };
// 立体の面に描くときの、面の輪郭（3D 版の sketchDoc が「投影」レイヤー LP に入れる）。動かせないが、寸法・拘束の相手にはできる
const isRef = (e) => e.layer === 'LP' && entLayer(e).visible !== false && entLayer(e).id === 'LP';
function refPts() { const s = new Set(); for (const id in doc.ents) if (isRef(doc.ents[id])) for (const p of entPts(doc.ents[id])) s.add(p); return s; }
// 点の状態: vis = 表示中の図形の点 / edit = 編集できる図形だけに使われている点
function ptStates() {
  const vis = new Set(['O']), lockedUse = new Set(), editUse = new Set();
  for (const id in doc.ents) {
    const e = doc.ents[id]; const l = entLayer(e);
    for (const p of entPts(e)) {
      if (l.visible !== false) vis.add(p);
      if (l.visible !== false && !l.locked) editUse.add(p); else lockedUse.add(p);
    }
  }
  const pl = userPtLayers();
  for (const id in doc.pts) {
    const p = doc.pts[id]; if (!p.user || id === 'O') continue;
    const l = layerById(pl.get(id));
    if (l.visible !== false) vis.add(id);
    if (l.visible !== false && !l.locked) editUse.add(id); else lockedUse.add(id);
  }
  const edit = new Set(['O']);
  for (const p of editUse) if (!lockedUse.has(p)) edit.add(p);
  return { vis, edit };
}
// ロックしたレイヤーの点（ソルバーで動かさない）
function frozenPts() {
  const s = new Set();
  for (const id in doc.ents) { const e = doc.ents[id]; if (entLayer(e).locked) for (const p of entPts(e)) s.add(p); }
  return s;
}
function nid(pfx) { return pfx + (doc.nid++); }
const PT = (id) => doc.pts[id];
const ENT = (id) => doc.ents[id];

function addPt(x, y, extra) { const id = nid('p'); doc.pts[id] = Object.assign({ id, x, y }, extra); return id; }
function addLine(a, b, cons = false) { const id = nid('e'); doc.ents[id] = { id, type: 'line', a, b, cons, layer: doc.curLayer }; return id; }
function addCircle(c, r, cons = false) { const id = nid('e'); doc.ents[id] = { id, type: 'circle', c, r, cons, layer: doc.curLayer }; return id; }
function addArc(c, a, b, cons = false) { const id = nid('e'); doc.ents[id] = { id, type: 'arc', c, a, b, cons, layer: doc.curLayer }; return id; }
// 文字: 基準点 p（1行目の左下）、高さ h(mm)、角度 ang(度)、str は改行で複数行
function addText(p, str, h, ang = 0) { const id = nid('e'); doc.ents[id] = { id, type: 'text', p, str, h, ang, layer: doc.curLayer }; return id; }
function addCon(o) { const id = nid('k'); doc.cons[id] = Object.assign({ id }, o); return id; }

const PT_FIELDS = ['p', 'q'];
const ENT_FIELDS = ['e', 'f', 'g'];
const DIM_TYPES = new Set(['dist', 'hdist', 'vdist', 'pldist', 'rad', 'dia', 'ang']);
const isDim = (c) => DIM_TYPES.has(c.type);
const isCirc = (e) => e && (e.type === 'circle' || e.type === 'arc');

function entPts(e) { return e.type === 'line' ? [e.a, e.b] : e.type === 'circle' ? [e.c] : e.type === 'text' || e.type === 'sym' || e.type === 'legend' || e.type === 'work' ? [e.p] : e.type === 'wire' ? [e.a, e.b] : e.type === 'room' ? e.ps : e.type === 'hatch' ? [] : [e.c, e.a, e.b]; }
const isGeo = (e) => e && e.type !== 'text' && e.type !== 'hatch' && !isKt(e);
const hatchEnts = (h) => h.loops.flat().map((x) => x.e);

// ---------- 文字の大きさ ----------
let TEXT_FONT = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Noto Sans JP", "Yu Gothic", Meiryo, sans-serif';
const TEXT_LINE = 1.5;   // 行間（文字高さの倍率）
let _measureCtx = null;
function textWidth(str) {   // 高さ 1 のときの幅
  if (!_measureCtx) { _measureCtx = document.createElement('canvas').getContext('2d'); _measureCtx.font = '100px ' + TEXT_FONT; }
  return _measureCtx.measureText(str).width / 100;
}
function textLines(e) { return String(e.str).split('\n'); }
// 文字の外形（ローカル座標: x 右, y 上。基準点が原点）
function textLocalBox(e) {
  const lines = textLines(e);
  const w = Math.max(...lines.map((l) => textWidth(l))) * e.h;
  return { x0: 0, x1: Math.max(w, e.h * 0.3), y0: -(lines.length - 1) * TEXT_LINE * e.h - e.h * 0.25, y1: e.h };
}
function textToWorld(e, q) {
  const a = (e.ang || 0) * Math.PI / 180, o = PT(e.p);
  return { x: o.x + q.x * Math.cos(a) - q.y * Math.sin(a), y: o.y + q.x * Math.sin(a) + q.y * Math.cos(a) };
}
function textToLocal(e, p) {
  const a = (e.ang || 0) * Math.PI / 180, o = PT(e.p); const d = G.sub(p, o);
  return { x: d.x * Math.cos(a) + d.y * Math.sin(a), y: -d.x * Math.sin(a) + d.y * Math.cos(a) };
}
function textCorners(e) {
  const b = textLocalBox(e);
  return [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }].map((q) => textToWorld(e, q));
}
function radius(e) { return e.type === 'circle' ? e.r : G.dist(PT(e.a), PT(e.c)); }
function arcInfo(e) {
  if (e.type === 'circle') return { c: PT(e.c), r: e.r, a0: 0, a1: TAU, sweep: TAU };
  const c = PT(e.c), r = radius(e);
  const a0 = G.ang(G.sub(PT(e.a), c)), a1 = G.ang(G.sub(PT(e.b), c));
  return { c, r, a0, a1, sweep: G.wrap2pi(a1 - a0) || TAU };
}
function conPts(c) { const r = []; for (const k of PT_FIELDS) if (c[k]) r.push(c[k]); return r; }
function conEnts(c) { const r = []; for (const k of ENT_FIELDS) if (c[k]) r.push(c[k]); return r; }

// ---------- 図形上の最近点・交点 ----------
function nearestOnEnt(e, p) {
  if (isKt(e)) return ktNearest(e, p);
  if (e.type === 'hatch') {
    const polys = hatchPolys(e);
    if (!polys.length) return { p, d: Infinity };
    let ins = false; for (const q of polys) if (pip(p, q)) ins = !ins;
    return { p, d: ins ? 0 : Infinity, t: 0 };
  }
  if (e.type === 'text') {
    const b = textLocalBox(e), q = textToLocal(e, p);
    const c = { x: Math.max(b.x0, Math.min(b.x1, q.x)), y: Math.max(b.y0, Math.min(b.y1, q.y)) };
    const w = textToWorld(e, c);
    return { p: w, d: G.dist(p, w), t: 0 };
  }
  if (e.type === 'line') {
    const { p: q, t } = G.segNearest(p, PT(e.a), PT(e.b));
    return { p: q, d: G.dist(p, q), t };
  }
  const c = PT(e.c), r = radius(e);
  let t = G.ang(G.sub(p, c));
  if (e.type === 'arc') {
    const { a0, a1 } = arcInfo(e);
    if (!G.angIn(t, a0, a1)) {
      const pa = PT(e.a), pb = PT(e.b);
      const q = G.dist(p, pa) < G.dist(p, pb) ? pa : pb;
      return { p: { x: q.x, y: q.y }, d: G.dist(p, q), t: G.ang(G.sub(q, c)) };
    }
  }
  const q = G.add(c, G.polar(r, t));
  return { p: q, d: G.dist(p, q), t };
}

// 図形の「曲線パラメータ」: 線分は t(0〜1)、円弧は a0 からの角度、円は角度
function entParam(e, p) {
  if (e.type === 'line') return G.projT(p, PT(e.a), PT(e.b));
  const ang = G.ang(G.sub(p, PT(e.c)));
  if (e.type === 'arc') return G.wrap2pi(ang - arcInfo(e).a0);
  return G.wrap2pi(ang);
}
function onEntExtent(e, p, eps = 1e-7) {
  if (e.type === 'line') { const t = G.projT(p, PT(e.a), PT(e.b)); return t >= -eps && t <= 1 + eps; }
  if (e.type === 'arc') { const { a0, a1 } = arcInfo(e); return G.angIn(G.ang(G.sub(p, PT(e.c))), a0, a1, 1e-7); }
  return true;
}
function rawInter(e1, e2) {
  if (e1.type === 'line' && e2.type === 'line') {
    const q = G.llInter(PT(e1.a), PT(e1.b), PT(e2.a), PT(e2.b));
    return q ? [q] : [];
  }
  if (e1.type === 'line') return G.lcInter(PT(e1.a), PT(e1.b), PT(e2.c), radius(e2));
  if (e2.type === 'line') return G.lcInter(PT(e2.a), PT(e2.b), PT(e1.c), radius(e1));
  return G.ccInter(PT(e1.c), radius(e1), PT(e2.c), radius(e2));
}
function entIntersections(e1, e2) {
  if (!isGeo(e1) || !isGeo(e2)) return [];
  return rawInter(e1, e2).filter((q) => onEntExtent(e1, q) && onEntExtent(e2, q)).map((q) => ({ x: q.x, y: q.y }));
}

// 図形上のサンプル点（範囲選択・描画用）
function entSamples(e, n = 32) {
  if (isKt(e)) return ktSamples(e);
  if (e.type === 'line') return [PT(e.a), PT(e.b)];
  if (e.type === 'text') { const c = textCorners(e); return [...c, c[0]]; }
  if (e.type === 'hatch') { const ps = hatchPolys(e); return ps.length ? [...ps[0], ps[0][0]] : []; }
  const { c, r, a0, sweep } = arcInfo(e);
  const out = [];
  for (let i = 0; i <= n; i++) out.push(G.add(c, G.polar(r, a0 + sweep * i / n)));
  return out;
}
// ---------- 整理（不要な点・壊れた拘束を消す） ----------
function cleanup() {
  ktCleanup(); if (typeof ktKbSync === 'function') ktKbSync();
  for (const id in doc.ents) {
    const e = doc.ents[id];
    if (entPts(e).some((p) => !doc.pts[p])) { delete doc.ents[id]; continue; }
    if (e.type === 'hatch') continue;
    if ((e.type === 'line' || e.type === 'arc') && e.a === e.b) delete doc.ents[id];
    else if (e.type === 'arc' && (e.c === e.a || e.c === e.b)) delete doc.ents[id];
  }
  // 境界がなくなったハッチングを消す
  for (const id in doc.ents) {
    const e = doc.ents[id];
    if (e.type !== 'hatch') continue;
    const ok = (l) => l.every((x) => doc.ents[x.e] && isGeo(doc.ents[x.e]));
    if (!e.loops.length || !ok(e.loops[0])) { delete doc.ents[id]; continue; }
    if (!e.loops.every(ok)) e.loops = e.loops.filter(ok);   // 穴の境界が消えたら穴だけなくす
  }
  // 図形・ユーザー点に使われていない点を消す
  const used = new Set(['O']);
  for (const id in doc.ents) for (const p of entPts(doc.ents[id])) used.add(p);
  // 仮想の角（corner）は、もとの線が全部消えたら一緒に消す
  const held = new Set(); for (const id in doc.cons) { const c = doc.cons[id]; if (c.type === 'on' && doc.ents[c.e]) held.add(c.p); }
  for (const id in doc.pts) if (doc.pts[id].user && (!doc.pts[id].corner || held.has(id))) used.add(id);
  for (const id in doc.pts) if (!used.has(id)) delete doc.pts[id];
  for (const id in doc.cons) {
    const c = doc.cons[id];
    if (conPts(c).some((p) => !doc.pts[p]) || conEnts(c).some((e) => !doc.ents[e])) { delete doc.cons[id]; continue; }
    // 意味のない拘束
    if (c.p && c.q && c.p === c.q) { delete doc.cons[id]; continue; }
    if (c.e && c.f && c.e === c.f) { delete doc.cons[id]; continue; }
    if ((c.type === 'on' || c.type === 'mid') && c.e) {
      const e = doc.ents[c.e];
      if (e.type !== 'circle' && (e.a === c.p || e.b === c.p)) { delete doc.cons[id]; continue; }
      if (e.c === c.p && c.type === 'on') { delete doc.cons[id]; continue; }
    }
    if (c.type === 'hor' || c.type === 'ver') { if (c.e && doc.ents[c.e].type !== 'line') delete doc.cons[id]; }
  }
}

// ---------- まとまり（キレイで作る。形は変えずに動く図のかたまり）----------
const sameBlock = (ids) => { const b = ids.length && doc.pts[ids[0]] && doc.pts[ids[0]].bk; return b && ids.every((i) => doc.pts[i].bk === b) ? b : null; };
const blockAttr = (p) => ({ bk: p.bk, row: p.row, ...(p.grp ? { grp: true } : {}), ...(p.up ? { up: p.up } : {}) });   // grp・up はグループ（group.js）
const blockOf = (ids) => (sameBlock(ids) ? blockAttr(doc.pts[ids[0]]) : undefined);
// 点の組を動かすとき、一緒に動く点 → { x: 左右も動くか, y: 上下も動くか }。固定・ロックの点が入ったまとまりは動かさない
function blockMove(ids) {
  const out = new Map(), bks = new Set(), rows = new Set(), hold = frozenPts(), nx = new Set(), ny = new Set();
  for (const id of ids) { const p = doc.pts[id]; if (p.bk) { bks.add(p.bk); rows.add(p.row); } else out.set(id, { x: true, y: true }); }
  if (!bks.size) return out;
  for (const id in doc.pts) { const p = doc.pts[id]; if (p.bk && (p.fixed || hold.has(id))) { nx.add(p.bk); ny.add(p.row); } }
  for (const id in doc.pts) {
    const p = doc.pts[id]; if (!p.bk) continue;
    const m = { x: bks.has(p.bk) && !nx.has(p.bk), y: rows.has(p.row) && !ny.has(p.row) };
    if (m.x || m.y) out.set(id, m);
  }
  return out;
}

// 点 drop を keep に統合（一致拘束）
function mergePts(keep, drop) {
  if (keep === drop) return;
  if (drop === 'O') { [keep, drop] = [drop, keep]; }
  const kp = doc.pts[keep], dp = doc.pts[drop];
  // まとまりの点は、ほかのまとまりや原点と 1 つにすると形がくずれるので、左右と上下をそろえる拘束でつなぐ
  if ((kp.bk && dp.bk && (kp.bk !== dp.bk || G.dist(kp, dp) > 1e-6)) || (keep === 'O' && dp.bk) || [keep, drop].some((p) => refPts().has(p))) {
    addCon({ type: 'ver', p: keep, q: drop }); addCon({ type: 'hor', p: keep, q: drop }); return;
  }
  if (dp.bk) Object.assign(kp, blockAttr(dp));
  if (dp.fixed) kp.fixed = true;
  if (kp.user ? dp.user && !dp.corner : !dp.corner) delete kp.corner; else if (!kp.user && dp.user && kp.id !== 'O') kp.corner = true;
  if (dp.user) kp.user = kp.user || (kp.id !== 'O');
  for (const id in doc.ents) {
    const e = doc.ents[id];
    for (const k of ['a', 'b', 'c', 'p']) if (e[k] === drop) e[k] = keep;
  }
  for (const id in doc.cons) {
    const c = doc.cons[id];
    for (const k of PT_FIELDS) if (c[k] === drop) c[k] = keep;
  }
  for (const id in doc.pts) if (doc.pts[id].follow === drop) doc.pts[id].follow = keep;
  delete doc.pts[drop];
  cleanup();
}

// 選択した項目を削除
function deleteItems(keys) {
  for (const k of keys) {
    const [t, id] = splitKey(k);
    if (t === 'e') delete doc.ents[id];
    else if (t === 'k') delete doc.cons[id];
    else if (t === 'p' && id !== 'O' && doc.pts[id]) {
      for (const eid in doc.ents) if (entPts(doc.ents[eid]).includes(id)) delete doc.ents[eid];
      delete doc.pts[id];
    }
  }
  cleanup();
}
const splitKey = (k) => [k[0], k.slice(2)];

// ---------- コピー＆貼り付け ----------
// loose = 図形に付かない点（角 R の仮想の角など）も入れるとき、その id
// 図形には付いていないが、写す図形どうしを寸法・拘束でつないでいる点（中心の点・仮想の角など）。これを忘れると、写した先で寸法が外れてばらばらに動く
// origin = 原点から寸法を付けて形を決めているときは、原点も入れる
function linkedPts(ids, loose = [], origin = false) {
  const all = new Set(ids), used = new Set(Object.values(doc.ents).flatMap(entPts)), own = new Set(ids.flatMap((id) => entPts(doc.ents[id]))), add = new Set(loose), have = new Set([...own, ...add]), cons = Object.values(doc.cons).filter((c) => conEnts(c).every((e) => all.has(e))), o = cons.some((c) => c.type === 'on' && c.p === 'O');   // o = 原点が、写す図形の線の上（仮想の角・辺のまん中など）にある
  for (let n = -1; n !== have.size;) { n = have.size; for (const c of cons) { const ps = conPts(c); if (conEnts(c).length || ps.some((p) => have.has(p))) for (const p of ps) if ((p !== 'O' || o) && !have.has(p) && !used.has(p)) { have.add(p); add.add(p); } } }
  // 1 つのものにしかつながっていない点は、いらない
  for (let n = -1; n !== add.size;) { n = add.size; for (const p of [...add]) if (!loose.includes(p) && cons.filter((c) => conPts(c).includes(p) && conPts(c).every((q) => have.has(q))).length < 2) { add.delete(p); have.delete(p); } }
  if (origin && !have.has('O') && cons.some((c) => conPts(c).includes('O'))) {   // 原点をはずすと、全体の上下左右の 2 つより多く動くようになるなら、原点も入れる
    const keep = doc, dof = (l) => { doc = { ...keep, cons: Object.fromEntries(l.map((c) => [c.id, c])) }; return analyzeDoc().dof; };
    try { if (dof(cons.filter((c) => !conPts(c).includes('O'))) > dof(cons) + 2) add.add('O'); } finally { doc = keep; }
  }
  return [...add];
}
function extract(entIds, loose = []) {
  const ents = {}, pts = {}, cons = {};
  for (const id of entIds) { const e = doc.ents[id]; if (!e) continue; ents[id] = JSON.parse(JSON.stringify(e)); for (const p of entPts(e)) pts[p] = { ...doc.pts[p] }; }
  for (const id of loose) if (doc.pts[id]) pts[id] = { ...doc.pts[id] };
  for (const id in ents) if (ents[id].type === 'hatch' && hatchEnts(ents[id]).some((x) => !ents[x])) delete ents[id];   // 境界ごと選ばれたときだけ
  for (const id in doc.cons) {
    const c = doc.cons[id];
    if (conEnts(c).every((e) => ents[e]) && conPts(c).every((p) => pts[p]) && (conEnts(c).length || conPts(c).length)) cons[id] = JSON.parse(JSON.stringify(c));
  }
  for (const id in pts) { delete pts[id].fixed; if (id === 'O') { pts[id].id = 'O'; if ([...loose].includes('O')) pts[id].user = true; } }
  return { ...ktExtract(ents, pts), pts, ents, cons };
}
// after = レイヤーごとのコピーのとき、どのレイヤーの下に入れるか（省略でいちばん下）
function insertClip(clip, dx, dy, after) {
  const lm = clip.layers ? clipLayers(clip.layers, after) : null, lay = (id) => (lm && lm[id]) || doc.curLayer;   // レイヤーごとのコピーは、レイヤーも作る
  const map = {}, gm = {}, re = (k) => gm[k] || (gm[k] = nid('b')), ra = (p) => ({ ...blockAttr(p), bk: re(p.bk), row: re(p.row), ...(p.up ? { up: ra(p.up) } : {}) });   // まとまりは、貼り付けた側だけの新しい組にする
  for (const id in clip.pts) { const p = clip.pts[id]; map[id] = addPt(p.x + dx, p.y + dy, { ...(p.anno ? { anno: true } : p.user ? { user: true, layer: lay(p.layer), ...(p.corner ? { corner: true } : {}) } : {}), ...(p.bk ? ra(p) : {}) }); }
  for (const id in clip.pts) {   // 図形に付いて動く文字: 貼り付けた先でも一緒に動くようにする
    const p = clip.pts[id]; if (!p.follow) continue;
    let f = p.follow;
    if (!map[f]) {   // 原点など、相手の点が入っていないとき: 一緒に貼る図形のいちばん近い点に付け替える
      f = null; let d = Infinity;
      for (const k in clip.pts) { const q = clip.pts[k]; if (!q.anno && G.dist(p, q) < d) { d = G.dist(p, q); f = k; } }
    }
    if (f) Object.assign(doc.pts[map[id]], { follow: map[f], fx: p.x - clip.pts[f].x, fy: p.y - clip.pts[f].y });
  }
  const emap = {}, newIds = [];
  for (const id in clip.ents) {
    const e = { ...clip.ents[id] };
    for (const k of ['a', 'b', 'c', 'p']) if (e[k]) e[k] = map[e[k]];
    if (e.ps) e.ps = e.ps.map((p) => map[p]);
    const nidv = nid('e'); e.id = nidv; e.layer = lay(e.layer); doc.ents[nidv] = e; emap[id] = nidv; newIds.push(nidv);
  }
  for (const id of newIds) { const e = doc.ents[id]; if (e.type === 'hatch') e.loops = e.loops.map((l) => l.map((x) => ({ e: emap[x.e], r: x.r }))); }
  ktPaste(clip, newIds, emap);
  for (const id in clip.cons) {
    const c = JSON.parse(JSON.stringify(clip.cons[id])); delete c.id;
    for (const k of PT_FIELDS) if (c[k]) c[k] = map[c[k]];
    for (const k of ENT_FIELDS) if (c[k]) c[k] = emap[c[k]];
    addCon(c);
  }
  return newIds;
}

function docBBox(includeOrigin = true) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const addP = (p) => { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); };
  for (const id in doc.ents) {
    const e = doc.ents[id];
    if (!entVisible(e)) continue;
    if (e.type === 'circle') { const c = PT(e.c); addP({ x: c.x - e.r, y: c.y - e.r }); addP({ x: c.x + e.r, y: c.y + e.r }); }
    else for (const p of isKt(e) ? ktCorners(e) : entSamples(e, 16)) addP(p);
  }
  const pl = userPtLayers();
  for (const id in doc.pts) if ((doc.pts[id].user && layerById(pl.get(id)).visible !== false) || (includeOrigin && id === 'O')) addP(doc.pts[id]);
  if (!isFinite(x0)) return null;
  return { x0, y0, x1, y1 };
}
