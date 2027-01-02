// ============================================================
// 3D 表示: カメラ・ビューキューブ・ボディ/スケッチ/平面の描画・拾い上げ・矢印
//   操作は Fusion と同じ: ホイール = 拡大縮小、中ドラッグ = 画面移動、Shift+中ドラッグ = 回転
//   （左ドラッグ・指 1 本でも回転、指 2 本で移動と拡大）。回転の支点は掴んだ所（pivot.js）
//   タッチパッド: 二本指でなぞる = 移動、つまむ・広げる = 拡大縮小、Shift + 二本指 = 回転、Space + 動かす = 移動（cad/js/geom.js の padNav）
// ============================================================
import * as TH from '#three';
import { V, meshOf, shapeInfo, faceInfo, edgeInfo, toWorld, toLocal } from '#kernel';
import { grabPivot, pivotMode } from '#pivot';
import { regionsOf, inRegion, piecePts } from '#regions';

const v3 = (p) => new TH.Vector3(p[0], p[1], p[2]);
const COL = { body: '#b4bcc6', edge: '#2b3440', hov: '#ffb74d', sel: '#1d7bf0', sketch: '#1d6ad6', region: '#5aa0f5', tool: { cut: '#e0433f', join: '#4f8fe0', new: '#4f8fe0', int: '#c78a1a' } };
const dark = (c) => { if (!c) return false; const n = parseInt(c.slice(1), 16); return (n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 < 70; };
const BIAS = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };

// 形の角・辺の中点・円の中心 [{ p, label, faces 点の付いた平らな面 [{ i, n }], side 中点なら辺の両端 }]
const spotC = new WeakMap();
function spotsOf(s) {
  let l = spotC.get(s); if (l) return l; const q = shapeInfo(s), at = new Map(), by = new Map();
  q.faces.forEach((f, i) => { const { n } = faceInfo(s, i); if (n) for (const e of f.edges) by.set(e.hashCode, [...(by.get(e.hashCode) || []), { i, n }]); });
  q.edges.forEach((x, i) => {
    const e = edgeInfo(s, i), fs = by.get(x.hashCode); if (!fs) return;
    const put = (p, label, side) => { const k = p.map((v) => (Math.round(v * 1e3) || 0)).join(), o = at.get(k); if (!o) at.set(k, { p, label, side, faces: [...fs] }); else { if (!side) delete o.side; for (const f of fs) if (!o.faces.some((g) => g.i === f.i)) o.faces.push(f); } };
    if (e.t === 'CIRCLE') put(e.c, `φ${fmtNum(e.r * 2)} の中心`); if (!e.closed) { put(e.a, '角'); put(e.b, '角'); } if (e.t === 'LINE') put(e.m, '辺の中点', [e.a, e.b]);
  });
  spotC.set(s, (l = [...at.values()])); return l;
}

// スケッチの線 { seg 実線, cons 補助線（[x, y, z] を 2 点ずつ）, curves [{ ent, type, q 点の並び }], pts 実線の点 }
function sketchLines(f, doc) {
  const seg = [], cons = [], curves = [], pts = [];
  for (const eid in doc.ents) {
    const e = doc.ents[eid]; if (!['line', 'arc', 'circle'].includes(e.type)) continue; const lay = doc.layers?.find((l) => l.id === e.layer); if (lay?.visible === false || lay?.locked && e.cons) continue;
    const p = (k) => doc.pts[e[k]]; let g; if (e.type === 'line') g = { a: p('a'), b: p('b') }; else { const c = p('c'), r = e.type === 'circle' ? e.r : G.dist(p('a'), c), a = e.type === 'circle' ? { x: c.x + r, y: c.y } : p('a'), b = e.type === 'circle' ? a : p('b'); g = { a, b, c, r, s: e.type === 'circle' ? TAU : G.wrap2pi(G.ang(G.sub(b, c)) - G.ang(G.sub(a, c))) }; }
    const q = [...piecePts(g), [g.b.x, g.b.y]].map(([x, y]) => toWorld(f, x, y)); for (let i = 1; i < q.length; i++) (e.cons ? cons : seg).push(...q[i - 1], ...q[i]); if (!e.cons) pts.push(...q);
    curves.push({ ent: eid, type: e.type, q });
  }
  for (const r of regionsOf(doc)) if (r.shapes) { for (const s of r.shapes) for (const l of [s.poly, ...s.holePolys]) l.forEach(([x, y], i) => { const [u, v] = l[(i + 1) % l.length]; seg.push(...toWorld(f, x, y), ...toWorld(f, u, v)); }); pts.push(...r.poly.map(([x, y]) => toWorld(f, x, y))); }
  return { seg, cons, curves, pts };
}

export class View {
  constructor(cv, cubeEl) {
    this.cv = cv; this.stage = cv.parentElement;
    this.ren = new TH.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
    this.scene = new TH.Scene(); this.cam = new TH.OrthographicCamera(-1, 1, 1, -1, -20000, 20000); this.cam.up.set(0, 0, 1); this.cam.position.set(700, -900, 700);
    this.scene.add(new TH.HemisphereLight('#ffffff', '#8b95a1', 2.2), this.cam);
    const l = new TH.DirectionalLight('#ffffff', 1.7); l.position.set(-0.5, 1, 1.5); this.cam.add(l);
    this.g = {}; for (const k of ['grid', 'skgrid', 'erase', 'planes', 'bodies', 'tool', 'sketches', 'hi', 'mark', 'arrow', 'spots']) { this.g[k] = new TH.Group(); this.scene.add(this.g[k]); }
    const c = (this.ctl = new TH.OrbitControls(this.cam, cv)); c.addEventListener('end', () => this.onturn?.()); c.zoomToCursor = true; c.enableDamping = false; c.mouseButtons = { LEFT: 0, MIDDLE: 2, RIGHT: null };
    c.addEventListener('change', () => this.draw());
    this.pivot = grabPivot({ cv, cam: this.cam, ctl: c, hit: (x, y) => this.hitBody(x, y)?.p, center: () => this.box().getCenter(new TH.Vector3()) });   // padNav より先に（どちらもホイールを見る）
    padNav(cv, { ok: () => c.enabled, pan: (x, y) => this.panBy(x, y), rotate: (x, y) => { this.rotateBy(x, y); this.onturn?.(); }, zoom: (f, e) => { this.zoomAt(f, e); this.onturn?.(); } });
    this.half = 150; this.pickList = []; this.regions = []; this.planes = []; this.spots = null;
    this.buildCube(cubeEl); this.buildGrid();
    new ResizeObserver(() => { this.frustum(); this.onsize?.(); this.draw(); }).observe(this.stage);
    this.g.erase.visible = false; this.frustum();
  }
  // ---------- カメラ ----------
  get w() { return this.stage.clientWidth || 1; } get h() { return this.stage.clientHeight || 1; }
  frustum() {
    const { w, h, cam } = this, k = this.half / Math.min(w, h); this.k = k;
    cam.left = -w * k; cam.right = w * k; cam.top = h * k; cam.bottom = -h * k; cam.updateProjectionMatrix();
    this.ren.setPixelRatio(Math.min(2, devicePixelRatio || 1)); this.ren.setSize(w, h, false);
  }
  get mmPerPx() { return (2 * this.k) / this.cam.zoom; }
  draw() { if (!this.raf) this.raf = requestAnimationFrame(() => { this.raf = 0; this.sizeArrow(); this.drawSpots(); this.ren.render(this.scene, this.cam); this.turnCube(); this.onframe?.(); }); }
  screen(p) { const q = v3(p).project(this.cam); return [((q.x + 1) / 2) * this.w, ((1 - q.y) / 2) * this.h]; }
  box() { const b = new TH.Box3(); for (const x of this.pickList) { const m = meshOf(x.shape).pos; for (let i = 0; i < m.length; i += 3) b.expandByPoint(new TH.Vector3(m[i], m[i + 1], m[i + 2])); } for (const r of this.sketchPts || []) b.expandByPoint(v3(r)); if (b.isEmpty()) b.set(v3([-60, -60, -20]), v3([60, 60, 40])); return b; }
  // 向き dir（カメラのある方向）・上 up へなめらかに。fit = 全体が入る大きさに
  look(dir, { up = [0, 0, 1], fit = true, target, zoom, ms = 260, after } = {}) {
    const { cam, ctl } = this, b = this.box(), c = target ? v3(target) : fit ? b.getCenter(new TH.Vector3()) : ctl.target.clone(), d = v3(V.norm(dir));
    if (Math.abs(d.z) > 0.9999 && up[2] === 1) d.add(new TH.Vector3(0, -1e-4 * 1, 0)).normalize();   // 真上・真下: 画面の上が +Y（下からは −Y）
    const tmp = new TH.OrthographicCamera(); tmp.up.copy(v3(up)); tmp.position.copy(c).addScaledVector(d, 3000); tmp.lookAt(c); tmp.updateMatrixWorld();
    let z1 = zoom ?? cam.zoom;
    if (fit && zoom === undefined) { let mx = 1, my = 1; const inv = tmp.matrixWorld.clone().invert(); for (let i = 0; i < 8; i++) { const q = new TH.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(inv); mx = Math.max(mx, Math.abs(q.x)); my = Math.max(my, Math.abs(q.y)); } z1 = Math.min((this.w * this.k) / mx, (this.h * this.k) / my) / 1.25; }
    const q0 = cam.quaternion.clone(), q1 = tmp.quaternion, t0 = ctl.target.clone(), z0 = cam.zoom, s = performance.now(); ctl.enabled = false; cancelAnimationFrame(this.anim);
    const step = (now) => {
      const u = ms ? Math.min(1, (now - s) / ms) : 1, e = u * u * (3 - 2 * u), t = t0.clone().lerp(c, e);
      cam.quaternion.copy(q0).slerp(q1, e); cam.position.copy(t).add(new TH.Vector3(0, 0, 3000).applyQuaternion(cam.quaternion)); cam.zoom = z0 * (z1 / z0) ** e; cam.updateProjectionMatrix(); ctl.target.copy(t); cam.updateMatrixWorld();
      if (u < 1) this.anim = requestAnimationFrame(step); else { cam.up.copy(v3(up)); if (up[2] === 1) { ctl.enabled = true; ctl.update(); } after?.(); this.onturn?.(); }
      this.draw();
    };
    step(ms ? s : s + 1);
  }
  // スケッチ中: 2D 画面の見ている位置（中心 cx,cy・倍率 s・画面の中心 px,py）にカメラを合わせる
  syncSketch(f, v) {
    const { cam } = this; this.skView = v;
    if (v.tilt) {   // 回して見ているとき: カメラの向きはそのまま（turnSketch が回す）、見ている位置だけ合わせる
      const [r, u, b] = this.axes(), k = this.w / 2 - v.px - v.tilt.x, l = this.h / 2 - v.py - v.tilt.y, c = V.add(toWorld(f, v.cx, v.cy), V.add(V.mul(r, k / v.s), V.mul(u, -l / v.s)));
      cam.position.copy(v3(V.add(c, V.mul(b, 3000)))); cam.zoom = 2 * this.k * v.s; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); this.ctl.target.copy(v3(c)); this.draw(); return;
    }
    const c = toWorld(f, v.cx - (v.px - this.w / 2) / v.s, v.cy + (v.py - this.h / 2) / v.s);
    cam.up.copy(v3(f.y)); cam.position.copy(v3(V.add(c, V.mul(f.z, 3000)))); cam.lookAt(v3(c)); cam.zoom = 2 * this.k * v.s; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); this.ctl.target.copy(v3(c)); this.draw();
  }
  axes(q = this.cam.quaternion) { return [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((a) => v3(a).applyQuaternion(q).toArray()); }   // 画面の右・上・手前の向き
  facing(x, y, z) { return new TH.Quaternion().setFromRotationMatrix(new TH.Matrix4().makeBasis(v3(x), v3(y), v3(z))); }
  // スケッチを回して見る。支点は 3D の画面と同じ（掴んだ所か原点。何もない所なら、立体とスケッチのまん中）
  turnStart(x, y, mid) {
    let p = pivotMode() === 'origin' ? [0, 0, 0] : this.hitBody(x, y)?.p;
    if (!p) { const b = new TH.Box3(); for (const s of this.pickList) b.expandByObject(new TH.Mesh(this.geo(s.shape).geo)); b.expandByPoint(v3(mid)); p = b.getCenter(new TH.Vector3()).toArray(); }
    this.skP = p;
  }
  // 動かした px だけ回した向き。たてに回すのは、真上・真下まで（3D の画面と同じ）
  turned(dx, dy) {
    const a = (2 * Math.PI) / this.h, q = new TH.Quaternion().setFromAxisAngle(v3([0, 0, 1]), -dx * a).multiply(this.cam.quaternion), [r, u, b] = this.axes(q); let t = -dy * a;
    if (u[2] > -1e-6 && u[2] * Math.cos(t) + b[2] * Math.sin(t) < 0) t = Math.atan(-Math.max(0, u[2]) / b[2]);
    return new TH.Quaternion().setFromAxisAngle(v3(r), t).multiply(q).normalize();
  }
  // 向き q にして、2D 画面に渡す見せ方を返す（支点は画面の同じ場所にとどまる）
  turnSketch(f, q) {
    const v = this.skView, at = this.screen(this.skP); this.cam.quaternion.copy(q); this.cam.updateMatrixWorld();
    const [r, u] = this.axes(), w = V.sub(this.skP, toWorld(f, v.cx, v.cy));
    const tilt = { a: V.dot(f.x, r), b: -V.dot(f.x, u), c: -V.dot(f.y, r), d: V.dot(f.y, u), x: at[0] - v.px - v.s * V.dot(w, r), y: at[1] - v.py + v.s * V.dot(w, u) };
    this.syncSketch(f, { ...v, tilt }); return tilt;
  }
  // スケッチのグリッド。立体の面に描くとき（face）は、立体の上にも出す。原点の平面などに描くときは、立体と重なる所を、立体の形で消してから立体を描く（立体は透けているので、後ろに回すだけでは見えてしまう）
  sketchGrid(f, v, face) {
    const g = v?.grid, key = g && g.key + !!v.tilt + face; this.g.erase.visible = !!g && !face; if (key === this.gridKey) return; this.gridKey = key; this.clear('skgrid'); if (!g) return;
    const P = (x, y) => toWorld(f, v.cx + (x - v.w / 2) / v.s, v.cy - (y - v.h / 2) / v.s);
    g.sets.forEach(({ color, l }, i) => {
      let o; const m = { color, transparent: true, depthTest: false, depthWrite: false };
      if (v.tilt) { o = this.lines(l.flatMap(([a, b, c, d]) => [...P(a, b), ...P(c, d)]), color); Object.assign(o.material, { transparent: true, depthTest: false, depthWrite: false }); }
      else {   // 正面: 2D 版と同じ 1px の線
        const e = new TH.BufferGeometry(); e.setAttribute('position', new TH.Float32BufferAttribute(l.flatMap(([a, b, c, d]) => { const h = a === c ? [0.5, 0] : [0, 0.5], q = [P(a - h[0], b - h[1]), P(a + h[0], b + h[1]), P(c + h[0], d + h[1]), P(c - h[0], d - h[1])]; return [0, 1, 2, 0, 2, 3].flatMap((n) => q[n]); }), 3)); o = new TH.Mesh(e, new TH.MeshBasicMaterial({ ...m, side: TH.DoubleSide }));
      }
      o.frustumCulled = false; o.renderOrder = (face ? 7 : -4) + i * 0.5; this.g.skgrid.add(o);
    });
  }
  // 画面の px だけ動かす・回す・その場所を中心に拡大する
  panBy(dx, dy) { const { cam, ctl } = this, m = this.mmPerPx, v = new TH.Vector3().setFromMatrixColumn(cam.matrixWorld, 0).multiplyScalar(-dx * m).add(new TH.Vector3().setFromMatrixColumn(cam.matrixWorld, 1).multiplyScalar(dy * m)); cam.position.add(v); ctl.target.add(v); ctl.update(); this.draw(); }
  zoomAt(f, e) { const r = this.cv.getBoundingClientRect(), x = e.clientX - r.left - this.w / 2, y = e.clientY - r.top - this.h / 2, z = this.cam.zoom, z1 = Math.max(1e-3, Math.min(1e3, z * f)); this.cam.zoom = z1; this.cam.updateProjectionMatrix(); const k = 1 - z1 / z; this.panBy(x * k, y * k); }
  rotateBy(dx, dy) {
    const o = this.cam.position.clone().sub(this.ctl.target), r = o.length(), el = Math.max(-1.5706, Math.min(1.5706, Math.asin(Math.max(-1, Math.min(1, o.z / r))) + dy * 0.006)), az = Math.atan2(o.y, o.x) - dx * 0.006;
    this.cam.position.copy(this.ctl.target).add(new TH.Vector3(Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)).multiplyScalar(r)); this.ctl.update(); this.draw();
  }
  // ---------- ビューキューブ ----------
  buildCube(el) {
    const F = [['上', [0, 0, 1], [1, 0, 0]], ['下', [0, 0, -1], [1, 0, 0]], ['前', [0, -1, 0], [1, 0, 0]], ['後', [0, 1, 0], [-1, 0, 0]], ['右', [1, 0, 0], [0, 1, 0]], ['左', [-1, 0, 0], [0, -1, 0]]];
    el.innerHTML = '<div class="cube"></div><button class="home" title="斜めから全体を見る（F6）" aria-label="斜めから全体を見る">⌂</button>'; const box = el.firstChild;
    this.cube = F.map(([t, n, r]) => { const d = document.createElement('div'); d.className = 'cf'; d.textContent = t; d.dataset.t = t; box.appendChild(d); return { d, n, r, u: V.cross(n, r) }; });
    el.querySelector('.home').addEventListener('click', () => this.home());
    let st = null;
    box.addEventListener('pointerdown', (e) => { st = { x: e.clientX, y: e.clientY, f: this.cube.find((c) => c.d === e.target), ox: e.offsetX, oy: e.offsetY, moved: false }; if (this.ctl.enabled) this.pivot.origin(e); box.setPointerCapture(e.pointerId); });
    box.addEventListener('pointermove', (e) => {
      if (!st) return; const dx = e.clientX - st.x, dy = e.clientY - st.y; if (!st.moved && Math.hypot(dx, dy) < 4) return; st.moved = true; st.x = e.clientX; st.y = e.clientY;
      if (!this.ctl.enabled) return; const o = this.cam.position.clone().sub(this.ctl.target), r = o.length(); let az = Math.atan2(o.y, o.x) - dx * 0.012, el2 = Math.asin(Math.max(-1, Math.min(1, o.z / r))) + dy * 0.012; el2 = Math.max(-1.5706, Math.min(1.5706, el2));
      this.cam.position.copy(this.ctl.target).add(new TH.Vector3(Math.cos(el2) * Math.cos(az), Math.cos(el2) * Math.sin(az), Math.sin(el2)).multiplyScalar(r)); this.ctl.update(); this.draw();
    });
    box.addEventListener('pointercancel', () => { st = null; });
    box.addEventListener('pointerup', () => {
      if (st && !st.moved && st.f && this.ctl.enabled) { const s = 56, k = (o) => (o < s * 0.24 ? -1 : o > s * 0.76 ? 1 : 0), a = k(st.ox), b = -k(st.oy); this.look(V.add(st.f.n, V.add(V.mul(st.f.r, a), V.mul(st.f.u, b)))); }
      st = null;
    });
  }
  turnCube() {
    const m = new TH.Matrix4().makeRotationFromQuaternion(this.cam.quaternion.clone().invert()), css = (a) => { const q = v3(a).applyMatrix4(m); return [q.x, -q.y, q.z]; };
    for (const { d, n, r, u } of this.cube) { const R = css(r), U = css(V.mul(u, -1)), N = css(n); d.style.transform = `matrix3d(${[...R, 0, ...U, 0, ...N, 0, ...V.mul(N, 28), 1].map((x) => x.toFixed(5)).join()})`; d.style.zIndex = N[2] > 0 ? 1 : 0; }
  }
  home(ms) { this.look([0.8, -1, 0.75], { ms }); }
  buildGrid() {
    const g = [], n = 10, s = 10; for (let i = -n; i <= n; i++) g.push(-n * s, i * s, 0, n * s, i * s, 0, i * s, -n * s, 0, i * s, n * s, 0);
    this.g.grid.add(this.lines(g, '#c3ccd5', 0.7), this.lines([0, 0, 0, 100, 0, 0], '#d84b4b', 1), this.lines([0, 0, 0, 0, 100, 0], '#3f9e57', 1), this.lines([0, 0, 0, 0, 0, 60], '#3a6fd8', 1));
  }
  lines(a, color, opacity = 1, top = false) { const g = new TH.BufferGeometry(); g.setAttribute('position', new TH.Float32BufferAttribute(a, 3)); const l = new TH.LineSegments(g, new TH.LineBasicMaterial({ color, transparent: opacity < 1 || top, opacity, depthTest: !top })); if (top) l.renderOrder = 8; return l; }
  clear(k) { const g = this.g[k]; g.traverse((o) => { if (!o.userData.shared) o.geometry?.dispose(); o.material?.dispose?.(); }); g.clear(); }
  geo(shape) { const m = meshOf(shape); if (!m.geo) { m.geo = new TH.BufferGeometry(); m.geo.setAttribute('position', new TH.BufferAttribute(m.pos, 3)); m.geo.setAttribute('normal', new TH.BufferAttribute(m.nor, 3)); m.geo.setIndex(new TH.BufferAttribute(m.tri, 1)); m.lgeo = new TH.BufferGeometry(); m.lgeo.setAttribute('position', new TH.BufferAttribute(m.lines, 3)); } return m; }
  // ---------- ボディ ----------
  // list = 表示する [{ id, shape, color, opacity }] / picks = 拾える [{ id, shape }]（編集中は、計算前の形を拾う）
  setBodies(list, picks = list) {
    this.clear('bodies'); this.clear('erase');
    for (const { shape, color, opacity = 1 } of list) {
      const m = this.geo(shape), tr = opacity < 1, me = new TH.Mesh(m.geo, new TH.MeshStandardMaterial({ color: color || COL.body, roughness: 0.55, metalness: 0.15, transparent: tr, opacity, depthWrite: !tr, side: TH.DoubleSide, ...BIAS })); me.userData.shared = true; me.renderOrder = tr ? 3 : 0;
      const l = new TH.LineSegments(m.lgeo, new TH.LineBasicMaterial({ color: dark(color) ? '#8c98a5' : COL.edge, transparent: tr, opacity: tr ? 0.5 : 1 })); l.userData.shared = true; l.renderOrder = 1; this.g.bodies.add(me, l);
      const er = new TH.Mesh(m.geo, new TH.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0, blending: TH.NoBlending, depthTest: false, depthWrite: false, side: TH.DoubleSide })); er.userData.shared = true; er.renderOrder = -2; this.g.erase.add(er);   // sketchGrid のグリッドを消す形
    }
    this.pickList = picks; this.draw();
  }
  setTool(shape, op) { this.clear('tool'); if (shape) { const me = new TH.Mesh(this.geo(shape).geo, new TH.MeshBasicMaterial({ color: COL.tool[op] || COL.tool.new, transparent: true, opacity: 0.28, depthWrite: false, side: TH.DoubleSide })); me.userData.shared = true; me.renderOrder = 4; this.g.tool.add(me); } this.draw(); }
  // 「開く」の画面に出す小さい絵（斜めから全体。画面の向き・表示はそのまま）。bodies = setBodies と同じ、sketches = [{ frame, doc }]
  thumb(bodies, sketches, w, h) {
    const scene = new TH.Scene(), cam = new TH.OrthographicCamera(-1, 1, 1, -1, -20000, 20000), old = new Set(this.g.bodies.children.map((o) => o.geometry)), b = new TH.Box3(), g = new TH.Group();
    const l = new TH.DirectionalLight('#ffffff', 1.7); l.position.set(-0.5, 1, 1.5); cam.add(l); scene.add(new TH.HemisphereLight('#ffffff', '#8b95a1', 2.2), cam, g);
    try {
      for (const { shape, color, opacity = 1 } of bodies) {
        const m = this.geo(shape), tr = opacity < 1, me = new TH.Mesh(m.geo, new TH.MeshStandardMaterial({ color: color || COL.body, roughness: 0.55, metalness: 0.15, transparent: tr, opacity, depthWrite: !tr, side: TH.DoubleSide, ...BIAS })); me.renderOrder = tr ? 3 : 0;
        const e = new TH.LineSegments(m.lgeo, new TH.LineBasicMaterial({ color: dark(color) ? '#8c98a5' : COL.edge, transparent: tr, opacity: tr ? 0.5 : 1 })); e.renderOrder = 1; g.add(me, e); m.geo.computeBoundingBox(); b.union(m.geo.boundingBox);
      }
      for (const { frame, doc } of sketches) { const { seg } = sketchLines(frame, doc); if (!seg.length) continue; for (let i = 0; i < seg.length; i += 3) b.expandByPoint(new TH.Vector3(seg[i], seg[i + 1], seg[i + 2])); g.add(this.lines(seg, COL.sketch)); }
      if (b.isEmpty()) return null;
      const c = b.getCenter(new TH.Vector3()), inv = new TH.Matrix4(); cam.up.set(0, 0, 1); cam.position.copy(c).addScaledVector(new TH.Vector3(0.8, -1, 0.75).normalize(), 3000); cam.lookAt(c); cam.updateMatrixWorld(); inv.copy(cam.matrixWorld).invert();
      let mx = 0.5, my = 0.5; for (let i = 0; i < 8; i++) { const q = new TH.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(inv); mx = Math.max(mx, Math.abs(q.x)); my = Math.max(my, Math.abs(q.y)); }
      const k = Math.max(mx / w, my / h) * 1.1; cam.left = -w * k; cam.right = w * k; cam.top = h * k; cam.bottom = -h * k; cam.updateProjectionMatrix();
      this.ren.setPixelRatio(1); this.ren.setSize(w, h, false); this.ren.render(scene, cam);
      const o = document.createElement('canvas'); o.width = w; o.height = h; const x = o.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(this.cv, 0, 0, w, h); return o.toDataURL('image/jpeg', 0.85);
    } finally {
      g.traverse((o) => { if (o.geometry && !old.has(o.geometry)) o.geometry.dispose(); o.material?.dispose?.(); });
      this.frustum(); this.sizeArrow(); this.ren.render(this.scene, this.cam);   // 画面を元の絵に戻す
    }
  }
  // ---------- スケッチ・平面 ----------
  setSketches(list) {   // [{ id, frame, doc, fill }]
    this.clear('sketches'); this.regions = []; this.sketchPts = []; this.curves = [];
    for (const { id, frame: f, doc } of list) {
      const { seg, cons, curves, pts } = sketchLines(f, doc); this.sketchPts.push(...pts); this.curves.push(...curves.map((c) => ({ sk: id, ...c })));
      if (seg.length) this.g.sketches.add(this.lines(seg, COL.sketch)); if (cons.length) this.g.sketches.add(this.lines(cons, '#d9822b', 0.6));
      const ps = []; for (const k in doc.pts) if (doc.pts[k].user && k !== 'O') { const w = toWorld(f, doc.pts[k].x, doc.pts[k].y); ps.push(...w); }
      if (ps.length) this.g.sketches.add(this.dots(ps, COL.sketch, 6));
      for (const r of regionsOf(doc)) { const o = { sk: id, f, r }; this.regions.push(o); const me = this.fill(o, COL.region, 0.13); me.renderOrder = 2; this.g.sketches.add(me); }
    }
    this.draw();
  }
  dots(a, color, size) { const g = new TH.BufferGeometry(); g.setAttribute('position', new TH.Float32BufferAttribute(a, 3)); const p = new TH.Points(g, new TH.PointsMaterial({ color, size, sizeAttenuation: false, depthTest: false })); p.renderOrder = 9; return p; }
  fill({ r, f }, color, opacity, top) {
    if (r.shapes) {   // 文字: 部分ごとの面をまとめて 1 つに
      if (!r.mesh) { const pos = [], idx = []; for (const s of r.shapes) { const cv = (p) => p.map(([x, y]) => new TH.Vector2(x, y)), n = pos.length; pos.push(...s.poly, ...s.holePolys.flat()); idx.push(...TH.ShapeUtils.triangulateShape(cv(s.poly), s.holePolys.map(cv)).flat().map((i) => i + n)); } r.mesh = { pos, idx }; }
      const g = new TH.BufferGeometry(); g.setAttribute('position', new TH.Float32BufferAttribute(r.mesh.pos.flatMap(([x, y]) => toWorld(f, x, y)), 3)); g.setIndex(r.mesh.idx); return new TH.Mesh(g, this.flat(color, opacity, top));
    }
    if (!r.tri) { const cv = (p) => p.map(([x, y]) => new TH.Vector2(x, y)); r.tri = TH.ShapeUtils.triangulateShape(cv(r.poly), r.holePolys.map(cv)); }
    const g = new TH.BufferGeometry(); g.setAttribute('position', new TH.Float32BufferAttribute([r.poly, ...r.holePolys].flat().flatMap(([x, y]) => toWorld(f, x, y)), 3)); g.setIndex(r.tri.flat());
    return new TH.Mesh(g, this.flat(color, opacity, top));
  }
  flat(color, opacity, top) { return new TH.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest: !top, side: TH.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); }
  setPlanes(list) {   // [{ ref, frame, color, label }]
    this.clear('planes'); this.planes = list;
    for (const p of list) { const s = p.size || 45, c = [[-s, -s], [s, -s], [s, s], [-s, s]].map(([x, y]) => toWorld(p.frame, x, y)), g = new TH.BufferGeometry(); g.setAttribute('position', new TH.Float32BufferAttribute(c.flat(), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const m = new TH.Mesh(g, new TH.MeshBasicMaterial({ color: p.color, transparent: true, opacity: 0.2, side: TH.DoubleSide, depthWrite: false })); m.renderOrder = 5; this.g.planes.add(m, this.lines([0, 1, 2, 3].flatMap((i) => [...c[i], ...c[(i + 1) % 4]]), p.color)); }
    this.draw();
  }
  // ---------- 強調 ----------
  highlight(list, hover, hovCol = COL.hov, hovOp = 0.5) {
    this.clear('hi');
    const add = (h, color, op) => {
      if (!h) return;
      if (h.k === 'region') { this.g.hi.add(this.fill(this.regions.find((r) => r.sk === h.sk && r.r === h.r) || h, color, op)); return; }
      if (h.k === 'plane') { const p = this.planes.find((q) => JSON.stringify(q.ref) === JSON.stringify(h.ref)); if (p) { const s = p.size || 45; this.g.hi.add(this.fill({ f: p.frame, r: { poly: [[-s, -s], [s, -s], [s, s], [-s, s]], holePolys: [] } }, color, op)); } return; }
      if (h.k === 'point') { this.g.hi.add(this.dots(h.p, color, 10)); return; }
      if (h.k === 'curve') { const a = []; for (let i = 1; i < h.q.length; i++) a.push(...h.q[i - 1], ...h.q[i]); this.g.hi.add(this.lines(a, color, 1, true)); return; }
      const b = this.pickList.find((x) => x.id === h.b); if (!b) return; const m = this.geo(b.shape);
      if (h.k === 'edge') { const [s, n] = m.edges[h.i] || [0, 0]; const a = Array.from(m.lines.subarray(s * 3, (s + n) * 3)); this.g.hi.add(this.tube(a, color)); return; }
      const g = new TH.BufferGeometry(); g.setAttribute('position', m.geo.getAttribute('position')); const [s, n] = h.k === 'face' ? m.faces[h.i] || [0, 0] : [0, m.tri.length]; g.setIndex(new TH.BufferAttribute(m.tri.slice(s, s + n), 1));
      this.g.hi.add(new TH.Mesh(g, new TH.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, side: TH.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })));
    };
    for (const h of list) add(h, COL.sel, 0.5); add(hover, hovCol, hovOp);
    for (const o of this.g.hi.children) o.renderOrder = 6; this.draw();
  }
  tube(a, color) {   // 選んだ角は太い線で（画面の横と縦に少しずらして重ねる）
    const g = new TH.Group(), px = this.mmPerPx * 0.8, r = new TH.Vector3(1, 0, 0).applyQuaternion(this.cam.quaternion), u = new TH.Vector3(0, 1, 0).applyQuaternion(this.cam.quaternion);
    for (const [i, j] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const l = this.lines(a, color, 1, true); l.position.copy(r).multiplyScalar(i * px).addScaledVector(u, j * px); g.add(l); } return g;
  }
  marks(pts, line) { this.clear('mark'); if (pts.length) this.g.mark.add(this.dots(pts.flat(), '#d6177f', 9)); if (line) this.g.mark.add(this.lines(line.flat(), '#d6177f', 1, true)); this.draw(); }
  // ---------- 拾い上げ ----------
  ray(x, y) { const rc = new TH.Raycaster(); rc.setFromCamera(new TH.Vector2((x / this.w) * 2 - 1, 1 - (y / this.h) * 2), this.cam); return rc; }
  hitBody(x, y, solid) {   // solid = 透けて見える物（扉）は素通りする
    const rc = this.ray(x, y); let best = null;
    for (const b of this.pickList) { if (solid && b.opacity < 1) continue; const m = this.geo(b.shape); this.rm ??= new TH.Mesh(undefined, new TH.MeshBasicMaterial({ side: TH.DoubleSide })); this.rm.geometry = m.geo; const h = rc.intersectObject(this.rm, false)[0]; if (h && (!best || h.distance < best.d)) best = { d: h.distance, b: b.id, shape: b.shape, tri: h.faceIndex * 3, p: h.point.toArray() }; }
    if (best) best.i = this.geo(best.shape).faces.findIndex(([s, n]) => best.tri >= s && best.tri < s + n);
    return best;
  }
  pick(x, y, want, touch) {   // want: Set('region','face','edge','body','plane','curve','point')
    const hit = this.hitBody(x, y), rc = this.ray(x, y), o = rc.ray.origin.toArray(), d = rc.ray.direction.toArray(), reach = touch ? 18 : 8, slack = this.mmPerPx * 4 + 0.02, near = (p) => V.dot(V.sub(p, o), d);
    if (want.has('point')) { const q = this.spotAt(x, y, reach + 3, hit); if (q) return { k: 'point', ...q }; }
    if (want.has('edge')) {
      let best = null;
      for (const b of this.pickList) { const m = this.geo(b.shape); m.edges.forEach(([s, n], i) => { for (let j = s; j + 1 < s + n; j += 2) { const a = [...m.lines.subarray(j * 3, j * 3 + 3)], c = [...m.lines.subarray(j * 3 + 3, j * 3 + 6)], A = this.screen(a), C = this.screen(c), t = Math.max(0, Math.min(1, ((x - A[0]) * (C[0] - A[0]) + (y - A[1]) * (C[1] - A[1])) / ((C[0] - A[0]) ** 2 + (C[1] - A[1]) ** 2 || 1))), r = Math.hypot(A[0] + (C[0] - A[0]) * t - x, A[1] + (C[1] - A[1]) * t - y); if (r > reach) continue; const z = near(V.add(a, V.mul(V.sub(c, a), t))); if (hit && z > hit.d + slack * 3) continue; if (!best || r < best.r - 1 || (r < best.r + 1 && z < best.z)) best = { r, z, b: b.id, i }; } }); }
      if (best) return { k: 'edge', b: best.b, i: best.i };
    }
    if (want.has('curve')) { let best = null; for (const c of this.curves || []) { if (c.type !== 'line') continue; const [A, C] = [this.screen(c.q[0]), this.screen(c.q[1])], t = Math.max(0, Math.min(1, ((x - A[0]) * (C[0] - A[0]) + (y - A[1]) * (C[1] - A[1])) / ((C[0] - A[0]) ** 2 + (C[1] - A[1]) ** 2 || 1))), r = Math.hypot(A[0] + (C[0] - A[0]) * t - x, A[1] + (C[1] - A[1]) * t - y); if (r < reach && (!best || r < best.r)) best = { r, c }; } if (best) return { k: 'curve', ...best.c }; }
    const onPlane = (f) => { const c = V.dot(d, f.z); if (Math.abs(c) < 1e-6) return null; const t = V.dot(V.sub(f.o, o), f.z) / c; return { t, l: toLocal(f, V.add(o, V.mul(d, t))) }; };
    if (want.has('region')) { let best = null; for (const q of this.regions) { const h = onPlane(q.f); if (!h || !inRegion(q.r, h.l[0], h.l[1]) || (hit && h.t > hit.d + slack)) continue; if (!best || h.t < best.t - 1e-6 || (h.t < best.t + 1e-6 && q.r.area < best.q.r.area)) best = { t: h.t, q }; } if (best) return { k: 'region', sk: best.q.sk, r: best.q.r, f: best.q.f }; }
    if (hit && want.has('face') && !(want.has('flat') && !faceInfo(hit.shape, hit.i).n)) return { k: 'face', b: hit.b, i: hit.i, p: hit.p };
    if (hit && want.has('body')) return { k: 'body', b: hit.b, p: hit.p };
    if (want.has('plane')) { let best = null; for (const p of this.planes) { const h = onPlane(p.frame), s = p.size || 45; if (h && Math.abs(h.l[0]) <= s && Math.abs(h.l[1]) <= s && (!best || h.t < best.t)) best = { t: h.t, p }; } if (best) return { k: 'plane', ref: best.p.ref }; }
    return null;
  }
  // 測るときに使う点: 端点・円の中心・直線の中点
  snap(x, y, touch) {
    const hit = this.hitBody(x, y), o = this.ray(x, y).ray, d = o.direction.toArray(), reach = touch ? 22 : 12; let best = null;
    for (const b of this.pickList) for (let i = 0, n = this.geo(b.shape).edges.length; i < n; i++) {
      const e = edgeInfo(b.shape, i), l = e.closed ? [] : [[e.a, '端点'], [e.b, '端点']]; if (e.t === 'CIRCLE') l.push([e.c, `φ${fmtNum(e.r * 2)} の中心`]); if (e.t === 'LINE') l.push([e.m, '中点']);
      for (const [p, label] of l) { const s = this.screen(p), r = Math.hypot(s[0] - x, s[1] - y); if (r > reach) continue; const z = V.dot(V.sub(p, o.origin.toArray()), d); if (!best || r < best.r - 1.5 || (r < best.r + 1.5 && z < best.z - 1e-6)) best = { r, z, p, label }; }
    }
    return best || (hit ? { p: hit.p, label: '面の上の点' } : null);
  }
  // ---------- 穴を開けられる点 ----------
  // l = スケッチの点 [{ sk, pt, p, label }]（null で消す）。ボディの角・辺の中点・円の中心は、ここで足す
  setSpots(l) { this.spots = l && [...l, ...this.pickList.flatMap((b) => spotsOf(b.shape).map((s) => ({ b: b.id, ...s })))]; this.spotKey = null; this.draw(); }
  // 今の向きで開けられる点か。ボディの点は、こちらを向いた平らな面が付いているもの。短い辺の中点は、角と重なるので出さない
  spotOn(q, e) { if (q.sk) return true; if (!q.faces.some((f) => V.dot(f.n, e) > 0.02)) return false; if (!q.side) return true; const [a, b] = q.side.map((p) => this.screen(p)); return Math.hypot(a[0] - b[0], a[1] - b[1]) > 50; }
  spotAt(x, y, reach, hit) {   // 近くの点。同じくらいの近さなら、スケッチの点を先に
    const e = this.toEye(), l = [];
    for (const q of this.spots || []) { const s = this.screen(q.p), r = Math.hypot(s[0] - x, s[1] - y); if (r < reach && this.spotOn(q, e)) l.push({ q, s, r: q.sk ? r - 2 : r }); }
    for (const { q, s } of l.sort((a, b) => a.r - b.r)) {
      if (q.sk) return q; const h = this.hitBody(...s, true); if (h && V.dot(V.sub(h.p, q.p), e) > this.mmPerPx * 3 + 0.02) continue;   // ほかの物の陰
      const f = q.faces.filter((g) => V.dot(g.n, e) > 0.02); return { ...q, i: (f.find((g) => hit?.b === q.b && hit.i === g.i) || f.reduce((a, g) => (V.dot(g.n, e) > V.dot(a.n, e) + 1e-6 ? g : a))).i };   // 押した側の面 → なければ、いちばんこちらを向いた面
    }
    return null;
  }
  drawSpots() {   // 白い丸。スケッチの点はいつも見え、ボディの点は物の陰に隠れる
    const key = this.spots ? [...this.cam.quaternion.toArray(), this.cam.zoom, this.k].join() : ''; if (key === this.spotKey) return; this.spotKey = key; this.clear('spots'); if (!this.spots) return;
    const e = this.toEye(), up = V.mul(e, this.mmPerPx * 8), on = this.spots.filter((q) => this.spotOn(q, e));
    for (const sk of [false, true]) { const a = on.filter((q) => !!q.sk === sk).flatMap((q) => (sk ? q.p : V.add(q.p, up))); if (!a.length) continue; const d = this.dots(a, '#ffffff', sk ? 13 : 11); d.material.depthTest = !sk; d.material.onBeforeCompile = (m) => { m.fragmentShader = m.fragmentShader.replace('#include <alphatest_fragment>', 'float rr = length(gl_PointCoord - 0.5) * 2.0; if (rr > 1.0) discard; if (rr > 0.6) diffuseColor.rgb = vec3(0.012, 0.145, 0.672);'); };   // 青いふちの白い丸
      d.renderOrder = 5; this.g.spots.add(d); }
  }
  // ---------- 矢印（距離をつかんで変える）----------
  setArrow(a) {   // { p, dir, d, on(d), k, g, color, free, tip }。並べて渡すと何本でも（移動の X・Y・Z）
    this.clear('arrow'); this.arrows = a ? [a].flat() : []; this.arrow = Array.isArray(a) ? null : a;
    for (const q of this.arrows) {
      const g = new TH.Group(), L = q.free ? 58 : 34, m = (geo, color, o) => { const x = new TH.Mesh(geo, new TH.MeshBasicMaterial({ color, depthTest: false, transparent: true })); x.renderOrder = o; g.add(x); };
      m(new TH.CylinderGeometry(3, 3, L + 1.4, 12).translate(0, L / 2, 0), '#ffffff', 9); m(new TH.ConeGeometry(8.4, 21, 20).translate(0, L + 7.6, 0), '#ffffff', 9);   // 同じような色の上でも見える白い縁取り
      m(new TH.CylinderGeometry(1.6, 1.6, L, 12).translate(0, L / 2, 0), q.color || '#1d7bf0', 10); m(new TH.ConeGeometry(6, 16, 20).translate(0, L + 8, 0), q.color || '#1d7bf0', 10); this.g.arrow.add(g);
    }
    this.draw();
  }
  toEye() { return new TH.Vector3(0, 0, 1).applyQuaternion(this.cam.quaternion).toArray(); }
  sign(a) { return a.d < 0 && !a.free ? -1 : 1; }   // free = 0 をまたいで動く矢印（いつも同じ向き）
  sizeArrow() { const e = this.toEye(); (this.arrows || []).forEach((a, i) => { const g = this.g.arrow.children[i]; g.visible = !this.endOn(a, e); g.position.copy(v3(V.add(a.p, V.mul(a.dir, a.d)))); g.quaternion.setFromUnitVectors(new TH.Vector3(0, 1, 0), v3(V.mul(a.dir, this.sign(a)))); g.scale.setScalar(this.mmPerPx); g.scale.y *= this.stretch(a); }); }
  endOn(a, e = this.toEye()) { return !!a.free && Math.abs(V.dot(a.dir, e)) > 0.985; }   // 真正面から見て点になる矢印は出さない（引けないため）
  stretch(a = this.arrow) { return a?.g ? Math.min(2.5, 1 / Math.sqrt(Math.max(0.01, 1 - V.dot(a.dir, this.toEye()) ** 2))) : 1; }   // 奥へ向かう矢印（フィレット）が短くつぶれて見えないように伸ばす
  arrowHit(x, y, touch) {   // 一番近い矢印の番号（なければ −1）
    let best = -1, bd = touch ? 22 : 11;
    (this.arrows || []).forEach((a, i) => {
      if (this.endOn(a)) return; const u = this.sign(a) * this.mmPerPx * this.stretch(a), o = V.add(a.p, V.mul(a.dir, a.d)), A = this.screen(V.add(o, V.mul(a.dir, a.free ? 12 * u : 0))), B = this.screen(V.add(o, V.mul(a.dir, (a.free ? 74 : 50) * u))), l = (B[0] - A[0]) ** 2 + (B[1] - A[1]) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - A[0]) * (B[0] - A[0]) + (y - A[1]) * (B[1] - A[1])) / l));
      const r = Math.hypot(A[0] + (B[0] - A[0]) * t - x, A[1] + (B[1] - A[1]) * t - y); if (r < bd) { bd = r; best = i; }
    });
    return best;
  }
  alongArrow(x, y, a = this.arrow) {   // 画面の点に一番近い、矢印の線の上の位置
    const r = this.ray(x, y).ray, d = r.direction.toArray(), w = V.sub(a.p, r.origin.toArray()), b = V.dot(a.dir, d), den = 1 - b * b; if (den < 1e-3) return null; return (b * V.dot(d, w) - V.dot(a.dir, w)) / den;
  }
}
