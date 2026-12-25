// ============================================================
// 画面と操作。つながりの計算は core.js、部品の見た目は parts.js
// ============================================================
import * as TH from '#three';
import { Model, DEF, S, isPlate, slotW } from '#core';
import { COLORS, NAMES, geometry, material } from '#parts';
import { SAMPLES } from '#samples';
import { sound, snap, pop } from './sound.js';
import { guide } from './guide.js';

const $ = (id) => document.getElementById(id), cv = $('cv');
if (window.self !== window.top) document.documentElement.classList.add('framed');   // 埋め込み表示ではファイルを保存できない
const store = { get(k) { try { return JSON.parse(localStorage.getItem('pachi.' + k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem('pachi.' + k, JSON.stringify(v)); return true; } catch { return false; } } };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---------- 舞台 ----------
const ren = new TH.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
ren.toneMapping = TH.NeutralToneMapping; ren.shadowMap.enabled = true;
const scene = new TH.Scene(), cam = new TH.PerspectiveCamera(35, 1, 1, 3000);
scene.environment = new TH.PMREMGenerator(ren).fromScene(new TH.RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.75;
const sun = new TH.DirectionalLight('#fff', 1.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.normalBias = 0.15; scene.add(sun, sun.target);
const floor = new TH.Group(), mat = new TH.Mesh(new TH.CircleGeometry(75, 96), new TH.MeshBasicMaterial({ color: '#ffffff', toneMapped: false })), shade = new TH.Mesh(new TH.PlaneGeometry(1200, 1200), new TH.ShadowMaterial({ opacity: 0.22 }));
mat.rotation.x = shade.rotation.x = -Math.PI / 2; mat.position.y = -0.1; shade.receiveShadow = true; floor.add(mat, shade); scene.add(floor);
const ctl = new TH.OrbitControls(cam, cv); ctl.enableDamping = !calm; ctl.dampingFactor = 0.12; ctl.minDistance = 25; ctl.maxDistance = 900; ctl.autoRotateSpeed = 1.6;
ctl.addEventListener('change', () => { dirty = true; });
cam.position.set(60, 60, 90);
const box = new TH.Group(), ghost = new TH.Group(), okMat = new TH.MeshStandardMaterial({ transparent: true, opacity: 0.55 }), ngMat = new TH.MeshStandardMaterial({ color: '#e3262e', transparent: true, opacity: 0.35 }), hiMat = new TH.MeshBasicMaterial({ color: '#1d5fe0', transparent: true, opacity: 0.4, depthTest: false });
scene.add(box, ghost);

// ---------- 状態 ----------
let model = new Model(), tool = '1', jointT = 6, color = 'red', dirty = true, pref = 0, extra = 0, hover = null, drag = null, mouse = null, shift = false;
const undo = [], redo = [], meshes = new Map(), ray = new TH.Raycaster();
const flat = new TH.Quaternion().setFromAxisAngle(new TH.Vector3(1, 0, 0), -Math.PI / 2);
const links = (m) => { let n = 0; for (const x of m.parts.values()) for (const l of x.links) if (l) n++; return n / 2; };
let last = null, saved = 0;

function commit(act, extraSnap) {   // act で形を変え、つながりが増えた数だけ音を鳴らす。部品が重なる結果は取り消す
  const before = model.dump(), n = links(model), was = model.overlaps(); if (act() === false) return false;
  if ([...model.overlaps()].some((k) => !was.has(k))) { model.restore(before); sync(); hover = null; refresh(); say('ほかの部品と重なるので置けない'); return false; }
  undo.push(before); if (undo.length > 200) undo.shift(); redo.length = 0;
  const d = links(model) - n + (extraSnap || 0); if (d > 0) snap(d); else if (d < 0) pop();
  changed(); return true;
}
function swapTo(from, to) { if (!from.length) return; to.push(model.dump()); model = Model.load(from.pop()); pop(); changed(); }
function changed() { rev++; sync(); hover = null; refresh(); clearTimeout(saved); saved = setTimeout(save, 300); }
function save() { store.set('now', model.dump()); store.set('set', { tool, jointT, color, sound: sound.on }); }

function sync(jump) {
  for (const [id, m] of meshes) if (!model.get(id)) { box.remove(m); meshes.delete(id); }
  for (const x of model.parts.values()) {
    let m = meshes.get(x.id);
    if (!m) {
      m = new TH.Mesh(); m.castShadow = m.receiveShadow = true; m.userData.id = x.id; box.add(m); meshes.set(x.id, m);
      m.position.copy(x.p); m.quaternion.copy(x.q); if (!jump && !calm) m.position.addScaledVector(new TH.Vector3(0, 1, 0).applyQuaternion(cam.quaternion), 5);   // 少し離れた所から、はまりに来る
    }
    m.geometry = geometry(x.type); m.material = material(x.color);
    if (jump || calm) { m.position.copy(x.p); m.quaternion.copy(x.q); }
  }
  const n = {}; for (const x of model.parts.values()) n[x.type] = (n[x.type] || 0) + 1;
  $('count').innerHTML = model.parts.size ? `<b>${model.parts.size} 個</b><span>${Object.keys(n).map((k) => `${k}番 × ${n[k]}`).join('<br>')}</span>` : '';
  $('b-undo').disabled = !undo.length; $('b-redo').disabled = !redo.length; dirty = true;
}
function bounds() {
  const c = new TH.Vector3(), lo = new TH.Vector3(1e9, 1e9, 1e9), hi = lo.clone().negate(); if (!model.parts.size) return { c, r: 12, y: -1.1 };
  let y = 1e9;
  for (const x of model.parts.values()) { lo.min(x.p); hi.max(x.p); DEF[x.type].slots.forEach((_, i) => { const s = slotW(x, i); y = Math.min(y, s.p.y - 1.1 * Math.abs(s.n.y) - 4.8 * Math.abs(s.t.y)); }); }
  c.addVectors(lo, hi).multiplyScalar(0.5); return { c, r: hi.distanceTo(lo) / 2 + 7, y };
}
let floorY = 0;
function fit(dir) {
  const b = bounds(), d = (b.r * 1.25) / Math.sin((cam.fov * Math.PI) / 360) / Math.min(1, cam.aspect * 0.9);
  const v = dir || cam.position.clone().sub(ctl.target).normalize(); ctl.target.copy(b.c); cam.position.copy(b.c).addScaledVector(v, Math.max(d, 70)); ctl.update(); dirty = true;
}
function size() { const w = innerWidth, h = innerHeight; ren.setPixelRatio(Math.min(2, devicePixelRatio || 1)); ren.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); dirty = true; }
addEventListener('resize', size);
function light(b) { sun.position.copy(b.c).add(new TH.Vector3(0.45, 1, 0.55).multiplyScalar(b.r * 2 + 30)); sun.target.position.copy(b.c); const s = sun.shadow.camera, r = b.r + 12; s.left = s.bottom = -r * 1.3; s.right = s.top = r * 1.3; s.near = 1; s.far = b.r * 6 + 120; s.updateProjectionMatrix(); }
function frame() {
  requestAnimationFrame(frame); ctl.update();
  for (const x of model.parts.values()) {
    const m = meshes.get(x.id); if (!m) continue; const k = drag?.on ? 1 : 0.32;
    if (m.position.distanceToSquared(x.p) > 1e-5 || Math.abs(m.quaternion.dot(x.q)) < 0.999999) { m.position.lerp(x.p, k); m.quaternion.slerp(x.q, k); dirty = true; }
  }
  if (Math.abs(floor.position.y - floorY) > 0.01) { floor.position.y += (floorY - floor.position.y) * 0.25; dirty = true; }
  if (!dirty) return; dirty = false;
  const b = bounds(); if (!drag?.on) { floorY = b.y; mat.position.x = b.c.x; mat.position.z = b.c.z; mat.scale.setScalar(Math.max(1, (b.r * 1.7) / 75)); } light(b);
  floor.visible = cam.position.y > floor.position.y; ren.render(scene, cam);
}

// ---------- どこに付けるか ----------
const screen = (p) => { const v = p.clone().project(cam); return [((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight, v.z]; };
const aim = (e) => ray.setFromCamera(new TH.Vector2((e.x / innerWidth) * 2 - 1, 1 - (e.y / innerHeight) * 2), cam);
function hitPart(e) { aim(e); const h = ray.intersectObjects(box.children, false)[0]; return h ? model.get(h.object.userData.id) : null; }
const fits = (x, type) => (isPlate(x.type) ? true : isPlate(type));   // 板には何でも（板どうしは間につなぎ部品が入る）、つなぎ部品には板だけ
function target(e, type) {
  const x = hitPart(e); let list;
  if (x) { list = fits(x, type) ? model.freeSlots([x.id]) : []; if (!list.length) list = model.freeSlots([x.id, ...x.links.filter(Boolean).map((l) => l.id)]).filter((s) => fits(s.x, type)); } else list = model.freeSlots(model.parts.keys()).filter((s) => fits(s.x, type));
  let best = null, bd = x ? 90 : 34;
  for (const s of list) { const c = screen(s.w.p.clone().addScaledVector(s.w.o, 1)), d = Math.hypot(c[0] - e.x, c[1] - e.y) + (x ? 0 : c[2] * 4); if (d < bd) { bd = d; best = s; } }
  return best;
}
let rev = 0, tried = {};   // 同じ所を指している間は、ためした結果を使い回す
function choose(id, slot, type) {
  const o = model.options(id, slot, type, jointT); if (!o.length) return null;
  const key = [id, slot, type, jointT, rev].join(); if (tried.key !== key) tried = { key, o, i: model.closing(id, slot, o) }; else o.forEach((c, k) => { c.bad = tried.o[k].bad; });
  let i = tried.i; const auto = i >= 0; i = auto ? i + extra : pref + extra; i %= o.length;
  if (!auto && !extra && o[i].bad) { const k = o.findIndex((c) => !c.bad); if (k >= 0) i = k; }
  return { opt: o[i], n: o.length };
}
function show(parts, m) { ghost.clear(); for (const p of parts) { const g = new TH.Mesh(geometry(p.type), m); g.position.copy(p.p); g.quaternion.copy(p.q); ghost.add(g); } dirty = true; }
function say(t) { if ($('hint').textContent !== t) $('hint').textContent = t; }
const idle = () => ({ hand: 'かたまりをつかんで動かす。近づけるとつながる', erase: 'はずす部品を押す', paint: '色を変える部品を押す' }[tool] || (isPlate(+tool) ? '板のふちを押すと、つなぎ部品ごとつながる' : '板のふちを押す。付いているつなぎ部品を押すと取りかわる'));

function refresh() {
  ghost.clear(); dirty = true; hover = null; const e = mouse; if (!e || drag) return say(drag?.text || idle());
  const x = hitPart(e), type = +tool;
  if (!type) { if (x) { hover = { part: x }; const ids = tool === 'hand' && !shift ? [...model.lump(x.id)] : [x.id]; show(ids.map((i) => model.get(i)), hiMat); } cv.style.cursor = x ? 'pointer' : 'default'; return say(idle()); }
  cv.style.cursor = 'crosshair';
  // つなぎ部品の上: つなぎ部品を選んでいれば取りかえ。同じ番号か、板を選んだまま（空いた口がないとき）なら、向きを変える
  if (x && !isPlate(x.type) && x.links.some(Boolean) && (!isPlate(type) || (x.type > 4 && x.links.every(Boolean)))) {
    const to = isPlate(type) ? x.type : type, n = model.seats(x.id, to).list.length;
    if (!n || (x.type === to && n < 2)) return say(n ? 'もう付いている' : '板が 3 枚付いているので、取りかえられない');
    hover = { swap: x, type: to }; show([x], hiMat); return say(x.type !== to ? `押すと${NAMES[to]}に取りかわる` : to === 7 ? '押すたびに回る' : '押すと反対側に向く');
  }
  const t = target(e, type);
  if (t) {
    if (!last || last.id !== t.x.id || last.i !== t.i) { extra = 0; last = { id: t.x.id, i: t.i }; }
    const c = choose(t.x.id, t.i, type); if (!c) return say(idle());
    okMat.color.set(COLORS[color][1]); show(c.opt.parts, c.opt.bad ? ngMat : okMat); hover = { t, ...c };
    return say(c.opt.bad ? 'ほかの部品と重なるので置けない' + (c.n > 1 ? '。R で向きを変える' : '') : c.n > 1 ? '押すとつながる。R で向きを変える' : '押すとつながる');
  }
  if (x) return say(idle());
  aim(e); const p = new TH.Vector3(), y = model.parts.size ? floorY + 1.1 : 0;
  if (ray.ray.intersectPlane(new TH.Plane(new TH.Vector3(0, 1, 0), -y), p) && p.distanceTo(ctl.target) < 400) {
    const one = { type, p, q: flat.clone() }; if (model.hits([one])) return say(idle());
    okMat.color.set(COLORS[color][1]); show([one], okMat); hover = { free: one }; say('ここに新しく置く');
  } else say(idle());
}
function act() {
  const h = hover; if (!h) return;
  if (h.part) {
    const id = h.part.id;
    if (tool === 'erase') commit(() => { model.take(id); });
    if (tool === 'paint' && h.part.color !== color) commit(() => { h.part.color = color; });
    return;
  }
  if (h.swap) { if (!commit(() => model.swap(h.swap.id, h.type), h.swap.links.filter(Boolean).length)) say('ここは輪になっているか、ほかの板とぶつかるので変えられない'); return; }
  if (h.free) return commit(() => { const x = model.add(h.free.type, color, h.free.p, h.free.q); model.weld(new Set([x.id])); });
  if (h.opt.bad) return;
  commit(() => {
    let { x, i } = h.t; const k = model.options(x.id, i, +tool, jointT).findIndex((o) => sameOpt(o, h.opt));
    model.place(x.id, i, h.opt, color);
    if (shift && isPlate(x.type)) [...x.links.keys()].forEach((j) => { if (x.links[j]) return; const o = model.options(x.id, j, +tool, jointT)[Math.max(0, k)]; if (!o || o.bad) return;
      const keep = model.dump(), was = model.overlaps(); model.place(x.id, j, o, color); if ([...model.overlaps()].some((q) => !was.has(q))) { model.restore(keep); x = model.get(x.id); }   // 重なる所だけ付けない
    });
  });
}
const sameOpt = (a, b) => a.parts.every((p, i) => p.p.distanceTo(b.parts[i].p) < 1e-3 && Math.abs(p.q.dot(b.parts[i].q)) > 0.9999);
function turn() { if (drag?.on) { drag.flip = !drag.flip; dragTo(); return; } if (hover?.t && tried.i >= 0) extra++; else { pref = (pref + extra + 1) % 12; extra = 0; } refresh(); }

// ---------- つかんで動かす ----------
function grab(e, x) {
  const alone = shift && x.links.some(Boolean), before = model.dump(), n = links(model);
  if (alone) { model.take(x.id, true); pop(); }
  const ids = model.lump(x.id), nrm = cam.getWorldDirection(new TH.Vector3());
  aim(e); const at = ray.intersectObject(meshes.get(x.id), false)[0]?.point || x.p.clone();
  drag = { x, ids, before, n, alone, at: at.clone(), plane: new TH.Plane().setFromNormalAndCoplanarPoint(nrm, at), rot: new TH.Quaternion(), home: new Map([...ids].map((id) => { const y = model.get(id); return [id, { p: y.p.clone(), q: y.q.clone() }]; })), flip: false, on: alone, e };
  ctl.enabled = false;
}
function moveLump(p, dq) { for (const [id, h] of drag.home) { const y = model.get(id); y.p.copy(h.p).sub(drag.at).applyQuaternion(dq).add(p); y.q.copy(dq).multiply(h.q); } }
function dragTo() {
  const e = drag.e, p = new TH.Vector3(); aim(e); if (!ray.ray.intersectPlane(drag.plane, p)) return;
  moveLump(p, drag.rot); drag.join = null;
  const mine = model.freeSlots(drag.ids), other = model.freeSlots([...model.parts.keys()].filter((id) => !drag.ids.has(id))); let best = null, bd = 30;
  const so = other.map((s) => screen(s.w.p));
  for (const a of mine) { const c = screen(a.w.p); other.forEach((b, i) => { if (isPlate(a.x.type) === isPlate(b.x.type)) return; const d = Math.hypot(c[0] - so[i][0], c[1] - so[i][1]) + (1 + a.w.o.dot(b.w.o)) * 5; if (d < bd) { bd = d; best = { a, b }; } }); }
  if (best) {
    const { a, b } = best, f = (a.w.n.dot(b.w.n) < 0) !== drag.flip, d = model.dock(drag.ids, a, b, f);
    if (d) { for (const m of d.moved) { m.y.p.copy(m.p); m.y.q.copy(m.q); } drag.join = { a, b, f, bend: d.b }; }
  }
  drag.text = drag.join ? '放すとつながる。R で向きを変える' : '矢印キーで回せる'; say(drag.text);
  ghost.clear(); if (drag.join) show([drag.join.b.x], hiMat); dirty = true;
}
function drop() {
  const d = drag; drag = null; ctl.enabled = true;
  if (d.on) {
    if (d.join) { const { a, b, f, bend } = d.join; model.link(a.x, a.i, b.x, b.i, f, bend); }
    model.weld(d.ids); const was = Model.load(d.before).overlaps(); if ([...model.overlaps()].some((k) => !was.has(k))) { model = Model.load(d.before); changed(); return say('ほかの部品と重なるので、元の場所に戻した'); }
    undo.push(d.before); redo.length = 0; const n = links(model) - (d.alone ? d.n - DEFlinks(d) : d.n); if (n > 0) snap(n); changed();
  } else refresh();
}
const DEFlinks = (d) => { const row = d.before.find((r) => r[0] === d.x.id); return row[5].filter(Boolean).length; };

// ---------- 入力 ----------
let down = null; const fingers = new Set();
const pos = (e) => ({ x: e.clientX, y: e.clientY });
cv.addEventListener('pointerdown', (e) => {
  fingers.add(e.pointerId); shift = e.shiftKey; mouse = pos(e); down = fingers.size === 1 ? { ...mouse, b: e.button } : null;
  if (drag && fingers.size > 1) { if (drag.on) { model = Model.load(drag.before); drag = null; ctl.enabled = true; sync(); } else { drag = null; ctl.enabled = true; } }
  if (tool === 'hand' && e.button === 0 && fingers.size === 1) { const x = hitPart(mouse); if (x) { try { cv.setPointerCapture(e.pointerId); } catch {} grab(mouse, x); if (drag.on) { dragTo(); } } }
}, true);
cv.addEventListener('pointermove', (e) => {
  const p = pos(e); shift = e.shiftKey;
  if (down && Math.hypot(p.x - down.x, p.y - down.y) > 5) { down.moved = true; if (drag) drag.on = true; }
  if (drag) { drag.e = p; if (drag.on) dragTo(); return; }
  if (e.buttons) { if (down?.moved && ghost.children.length) { ghost.clear(); dirty = true; } return; }
  mouse = p; moved = true;
});
let moved = false; setInterval(() => { if (moved && !drag) { moved = false; refresh(); } }, 30);
const release = (e) => {
  fingers.delete(e.pointerId); const d = down; down = null; mouse = pos(e); shift = e.shiftKey;
  if (drag) return drop(); if (!d || d.moved || e.type === 'pointercancel') { if (e.pointerType === 'touch') mouse = null; return refresh(); }
  if (d.b === 2) { const x = hitPart(mouse); if (x) commit(() => { model.take(x.id); }); return; }
  if (d.b) return; refresh(); act(); if (e.pointerType === 'touch') { mouse = null; refresh(); }
};
cv.addEventListener('pointerup', release); cv.addEventListener('pointercancel', release);
cv.addEventListener('pointerleave', () => { if (!drag) { mouse = null; refresh(); } }); cv.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]') || /INPUT|TEXTAREA/.test(e.target.tagName)) return; const k = e.key.toLowerCase();
  if (e.key === 'Shift') { shift = true; return; }
  if (e.ctrlKey || e.metaKey) { if (drag) return; if (k === 'z') { e.preventDefault(); e.shiftKey ? swapTo(redo, undo) : swapTo(undo, redo); } else if (k === 'y') { e.preventDefault(); swapTo(redo, undo); } return; }
  const ax = { arrowleft: [0, -1], arrowright: [0, 1], arrowup: [1, -1], arrowdown: [1, 1] }[k];
  if (drag?.on && ax) { e.preventDefault(); drag.rot.premultiply(new TH.Quaternion().setFromAxisAngle(ax[0] ? new TH.Vector3(1, 0, 0).applyQuaternion(cam.quaternion) : new TH.Vector3(0, 1, 0), (ax[1] * Math.PI) / 4)); return dragTo(); }
  if (k === 'r') return turn(); if (drag) return;
  if (/^[1-7]$/.test(k)) setTool(k); else if (k === 'h') setTool('hand'); else if (k === 'x') setTool('erase'); else if (k === 'c') setTool('paint'); else if (k === 'f') fit();
});
addEventListener('keyup', (e) => { if (e.key === 'Shift') shift = false; });

// ---------- 道具と色 ----------
function setTool(t) { tool = String(t); if (+t >= 3) jointT = +t; pref = extra = 0; marks(); refresh(); save(); }
function marks() {
  document.querySelectorAll('[data-tool]').forEach((b) => { b.setAttribute('aria-pressed', b.dataset.tool === tool); b.classList.toggle('sub', isPlateTool() && +b.dataset.tool === jointT); });
  document.querySelectorAll('[data-color]').forEach((b) => b.setAttribute('aria-checked', b.dataset.color === color));
}
const isPlateTool = () => tool === '1' || tool === '2';
const btn = (t) => `<button class="part" data-tool="${t}" title="${NAMES[t]}（${t}）"><img alt=""><span>${t}番<br>${NAMES[t]}</span></button>`;
$('plates').innerHTML = [1, 2].map(btn).join(''); $('joints').innerHTML = [3, 4, 5, 6, 7].map(btn).join('');
$('colors').innerHTML = Object.entries(COLORS).map(([k, [n, h, c]]) => `<button role="radio" data-color="${k}" class="${c ? 'clear' : ''}" style="--c:${h}" title="${n}" aria-label="${n}"></button>`).join('');
$('tools').addEventListener('click', (e) => { const b = e.target.closest('[data-tool]'); if (b) setTool(b.dataset.tool); });
$('colors').addEventListener('click', (e) => { const b = e.target.closest('[data-color]'); if (!b) return; color = b.dataset.color; icons(); marks(); refresh(); save(); });

// 小さな絵は、同じ描画のしくみで描いて画像にする
function picture(list, px, dir) {
  const g = new TH.Group(), c = new TH.Vector3(); let r = 0;
  for (const x of list) { const m = new TH.Mesh(geometry(x.type), material(x.color)); m.position.copy(x.p); m.quaternion.copy(x.q); g.add(m); c.add(x.p); }
  c.multiplyScalar(1 / Math.max(1, list.length)); for (const x of list) r = Math.max(r, x.p.distanceTo(c) + (isPlate(x.type) ? 7 : 5));
  const k = new TH.PerspectiveCamera(20, 1, 1, 5000), vis = [floor.visible, box.visible, ghost.visible]; floor.visible = box.visible = ghost.visible = false; scene.add(g);
  k.position.copy(c).addScaledVector(dir.clone().normalize(), (r * 1.02) / Math.sin(Math.PI / 18)); k.lookAt(c);
  sun.position.copy(k.position).add(new TH.Vector3(-r, r * 3, 0)); sun.target.position.copy(c); const cast = sun.castShadow; sun.castShadow = false;
  ren.setPixelRatio(1); ren.setSize(px, px, false); ren.render(scene, k); const url = cv.toDataURL('image/png');
  sun.castShadow = cast; scene.remove(g); [floor.visible, box.visible, ghost.visible] = vis; size(); return url;
}
// つなぎ部品は、角度が分かるように横から見た図にする
const side = (t) => { const L = t === 4 ? 21 : 15, c = COLORS[color][1], a = DEF[t].deg.map((d) => [Math.cos((d * Math.PI) / 180), -Math.sin((d * Math.PI) / 180)]), x = t === 6 ? 16 : 24, y = t === 3 || t === 4 ? 24 : 32, line = (r0, r1, w, col) => a.map(([i, j]) => `<path d="M${x + i * r0} ${y + j * r0}L${x + i * r1} ${y + j * r1}" stroke="${col}" stroke-width="${w}" stroke-linecap="round"/>`).join(''); return 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">${line(0, L, 11, '#17264a')}${line(0, L, 8, c)}<circle cx="${x}" cy="${y}" r="2.5" fill="#17264a" opacity=".45"/></svg>`); };
function icons() { document.querySelectorAll('.part').forEach((b) => { const t = +b.dataset.tool; b.querySelector('img').src = isPlate(t) ? picture([{ type: t, color, p: new TH.Vector3(), q: new TH.Quaternion() }], 128, new TH.Vector3(0.3, -0.5, 1.2)) : side(t); }); }
const VIEW = new TH.Vector3(0.8, 0.62, 1.15);

// ---------- 作品だな ----------
function open(data) { const m = data instanceof Model ? data : Model.load(data); undo.push(model.dump()); redo.length = 0; model = m; sync(); fit(VIEW.clone().normalize()); changed(); }
const works = () => { const w = store.get('works'); return Array.isArray(w) ? w : []; };
function card(name, img, del) {
  const d = document.createElement('div'), b = document.createElement('button'), i = new Image(), s = document.createElement('span'); d.className = 'work'; i.alt = ''; if (img) i.src = img; s.textContent = name; b.append(i, s); d.append(b);
  if (del) { const x = document.createElement('button'); x.className = 'del'; x.textContent = '消す'; x.setAttribute('aria-label', `${name}を消す`); x.onclick = () => { if (x.dataset.sure) del(); else { x.dataset.sure = 1; x.textContent = '本当に消す'; } }; d.append(x); }
  return [d, b];
}
let sampleReady = false;
function drawShelf() {
  const w = works(), box = $('works'); box.replaceChildren(); if (!w.length) box.innerHTML = '<p>まだありません。名前を付けてしまうと、ここに並びます。</p>';
  w.forEach((x, i) => { const [d, b] = card(x.name, x.img, () => { const a = works(); a.splice(i, 1); store.set('works', a); drawShelf(); }); b.onclick = () => { try { open(x.data); $('shelf').close(); } catch { say('この作品は開けません'); $('shelf').close(); } }; box.append(d); });
  if (!sampleReady) { sampleReady = true; for (const s of SAMPLES) { const [d, b] = card(s.name, picture([...s.make().parts.values()], 240, s.top ? new TH.Vector3(0.2, 1.4, 0.6) : VIEW)); b.onclick = () => { const m = s.make(); open(m); snap(links(m)); $('shelf').close(); }; $('samples').append(d); } }
}
$('b-shelf').onclick = () => { drawShelf(); $('shelf').showModal(); };
$('b-save').onclick = () => {
  if (!model.parts.size) return; const w = works(), name = $('wname').value.trim() || `作品 ${w.length + 1}`;
  w.unshift({ name, data: model.dump(), img: picture([...model.parts.values()], 200, VIEW) });
  if (store.set('works', w)) { $('wname').value = ''; drawShelf(); } else { $('works').innerHTML = '<p>このブラウザには、これ以上しまえません。いらない作品を消してください。</p>'; }
};
const down2 = (name, url) => { const a = document.createElement('a'); a.href = url; a.download = name; a.click(); };
$('b-new').onclick = () => { open([]); $('shelf').close(); };
$('b-export').onclick = () => { const u = URL.createObjectURL(new Blob([JSON.stringify({ app: 'pachi', v: 1, parts: model.dump() })], { type: 'application/json' })); down2('ブロック作品.json', u); setTimeout(() => URL.revokeObjectURL(u), 5000); };
$('b-photo').onclick = () => down2('ブロック作品.png', picture([...model.parts.values()], 1600, cam.position.clone().sub(ctl.target)));
$('b-import').onclick = () => $('file').click();
$('file').onchange = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; $('shelf').close(); try { open(JSON.parse(await f.text()).parts); } catch { mouse = null; say('このファイルは、作品として開けませんでした'); } };
document.querySelectorAll('dialog').forEach((d) => { d.addEventListener('click', (e) => { if (e.target === d || e.target.closest('.close')) d.close(); }); });
$('b-undo').onclick = () => swapTo(undo, redo); $('b-redo').onclick = () => swapTo(redo, undo); $('b-fit').onclick = () => fit(); $('b-turn').onclick = turn; $('b-help').onclick = () => { $('guide').innerHTML ||= guide(picture); $('help').showModal(); };
$('b-spin').onclick = (e) => { ctl.autoRotate = !ctl.autoRotate; e.currentTarget.setAttribute('aria-pressed', ctl.autoRotate); };
const soundMark = () => { $('b-sound').setAttribute('aria-pressed', sound.on); $('b-sound').textContent = sound.on ? '音 あり' : '音 なし'; };
$('b-sound').onclick = () => { sound.on = !sound.on; soundMark(); snap(2); save(); };
document.querySelectorAll('.bar button, #tools button, #colors button, #b-turn').forEach((b) => b.addEventListener('pointerup', () => setTimeout(() => b.blur())));   // 押したあとの Space キーで、もう一度押したことにならないように

// ---------- はじまり ----------
const set = store.get('set') || {}; if (/^([1-7]|hand|erase|paint)$/.test(set.tool)) tool = set.tool; if (set.jointT >= 3 && set.jointT <= 7) jointT = set.jointT; if (COLORS[set.color]) color = set.color; if (set.sound === false) { sound.on = false; soundMark(); }
size(); try { const n = store.get('now'); model = n ? Model.load(n) : SAMPLES[1].make(); } catch { model = SAMPLES[1].make(); }
icons(); sync(true); floorY = floor.position.y = bounds().y; fit(VIEW.clone().normalize()); marks(); say(idle()); frame();
window.pachi = { get model() { return model; }, sound, screen, slotW };   // 動作確認用
if ('serviceWorker' in navigator && window.self === window.top) navigator.serviceWorker.register('sw.js').catch(() => {});
