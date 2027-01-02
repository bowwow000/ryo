// ============================================================
// LOCKSMITHCAD 3D: 扉・錠前ケース・板（エスカッションなど）を立体で重ねて確かめる
//   座標（mm）: x = 横（扉の先端が 0）/ y = 高さ（ハンドル中心が 0）/ z = 厚み（扉の中央が 0、外側が +）
// ============================================================
import * as TH from '#three';
import { grabPivot, PIVOTS, pivotMode, setPivotMode } from '#pivot';
import * as P from '#profile';
import * as S from '#solid';
import { stepFile } from '#step';
import { lessonFit, FIT_LESSON } from '#lesson';
import { stlFile, mf3File, putExport } from '#export';
import { CASES, caseBy, caseFields, caseOptions, caseStart, caseBack, oldHoles, oldShift, hasCyl, hasLev, levChain, extLoop, extOf, caseCyl, fileTitle, fromB64, toB64, keepUndo } from '#cases';

const $ = (id) => document.getElementById(id);
const IS_PREVIEW = location.pathname.includes('/preview/');   // 試し版は本番と保存場所を分ける（2D 版と同じ決まり）
const KOKAN = new URLSearchParams(location.search).has('kokan');   // 2D 版の「錠の交換」の中に出すとき（cad/js/kokan.js の kj3D）。ふだんの組み合わせとは別に持つ
const LESSON = new URLSearchParams(location.search).has('lesson');   // 練習（lesson.js の立体 10）。ふだんの組み合わせとは別に持つ
const KOKAN_KEY = IS_PREVIEW ? 'sketchcad.preview.kokan3d' : 'sketchcad.kokan3d';
const STATE_KEY = (IS_PREVIEW ? 'sketchcad3d.preview.state' : 'sketchcad3d.state') + (KOKAN ? '.kokan' : LESSON ? '.lesson' : '');
const PARTS_KEY = (IS_PREVIEW ? 'sketchcad3d.preview.design' : 'sketchcad3d.design') + '.fit';   // 3D の画面から渡された形（js/app.js の openFit）
const FROM_FIT = PARTS_KEY.replace(/\.fit$/, '.fromfit');   // こちらから 3D の画面へ渡す組み合わせ
const TABS_KEY = IS_PREVIEW ? 'sketchcad.preview.tabs' : 'sketchcad.tabs';   // 2D 版の図面（cad/js/app.js と同じ）
const TPL = [...ESC_DATA, ...STRIKE_DATA];
const caseOf = (s = st) => caseBy(s.case.id);
const COLORS = ['#c3ccd6', '#d9b36c', '#8fb8a0', '#a9a4d6', '#d99a8f', '#8fb9d9'];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const json = (s) => { try { return JSON.parse(s); } catch { return null; } };
if (IS_PREVIEW) document.querySelector('.wm').insertAdjacentHTML('beforeend', '<span class="preview-badge">試し版</span>');

// ============================================================
// データ
// ============================================================
function initialState() {
  const c = CASES[0];
  const s = {
    v: 1, seq: 1, au3: 1,
    door: { on: true, T: 40, bs: c.bs[0], side: 'R', old: [] },
    case: { on: true, id: c.id, dims: { ...c.dims }, prov: [...c.provisional] },
    plates: [], section: { on: false, axis: 'x', pos: -c.bs[0], flip: false },
  };
  addPlate(s, fromTemplate('esc31'), 'out'); addPlate(s, fromTemplate('esc31'), 'in');
  return s;
}
function fromTemplate(id) {
  const t = TPL.find((x) => x.id === id);
  const rim = P.templateRim(t);
  return { name: t.name, src: id, ...(rim && { rim }), ...(t.cyl && { cyl: t.cyl, align: 'cyl' }), profile: P.templateProfile(t), t: P.templateThickness(t), memo: [t.material ? '' : '板厚は図面になく仮の 1.5', tplMemo(t)].filter(Boolean).join('。') };
}
function addPlate(s, part, face) {
  const p = { id: s.seq++, on: true, face, align: 'none', hole: 0, dx: 0, dy: 0, ...part };
  if (face !== 'free' && !p.cyl) autoAlign(s, p);
  s.plates.push(p); return p;
}
// 合わせる穴を自動で選ぶ: 「シリンダーとハンドルの間隔」で縦に並ぶ 2 つの穴 → なければ一番大きい穴
const alignHoles = (p) => P.profileMarks(p.profile).holes.map((h, i) => ({ ...h, i })).filter((h) => !h.csk && !h.center);
function pairHole(s, p) {
  const c = caseOf(s), hs = alignHoles(p), pitch = s.case.dims.pitch; let best = null; if (!hasCyl(c) || !hasLev(c)) return null;
  for (const a of hs) for (const b of hs)
    if (a !== b && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y - pitch) < 0.5 && (!best || (b.d || 0) > (best.d || 0))) best = b;
  return best;
}
function autoAlign(s, p) {
  const c = caseOf(s), hs = alignHoles(p); let best = pairHole(s, p);
  if (best) { p.align = 'lev'; p.hole = best.i; return; }
  if (!hs.length) { p.align = 'none'; return; }
  best = hs.reduce((m, h) => ((h.d || 0) > (m.d || 0) ? h : m));
  if (!hasLev(c)) best = hs.filter((h) => (h.d || 0) >= 20).reduce((m, h) => (h.y > m.y + 0.5 ? h : m), best);   // シリンダーだけの錠は、上の大きい穴
  const b = P.profileBox(p.profile);
  p.hole = best.i; p.align = !hasLev(c) || (hasCyl(c) && best.y > (b.y0 + b.y1) / 2) ? 'cyl' : 'lev';
}
// 「錠の交換」から渡された内容 → 組み合わせ。板の位置は、扉の先端・ハンドルの高さから見た左下の角（外から見た向き）
function fromKokan(k) {
  const id = k.neu === 'caseAU' ? 'miwaAU' : k.neu, c = caseStart(id, k.bs), s = { v: 1, seq: 1, au3: 1, door: { on: true, T: k.T, bs: k.bs, side: k.dir > 0 ? 'L' : 'R', old: k.old, ...(k.oldEx?.length && { oldEx: k.oldEx }) }, case: { on: true, id, dims: c.dims, prov: c.prov }, plates: [], section: { on: false, axis: 'x', pos: k.dir * k.bs, flip: false } };
  for (const q of k.plates) {
    const base = q.tpl ? fromTemplate(q.tpl) : { name: q.name, src: 'x', profile: P.templateProfile(q.t), t: q.thick, memo: '' }, b = P.profileBox(base.profile), mid = [(b.x0 + b.x1) / 2 + q.x, (b.y0 + b.y1) / 2 + q.y];
    if (q.face === 'in') { base.profile = P.flipProfile(base.profile); if (base.rim) base.rim = { ...base.rim, profile: P.flipProfile(base.rim.profile), ...(base.rim.core && { core: P.flipProfile(base.rim.core) }) }; }   // 内側の板は、内から見ると左右が逆（縁も一緒に裏返す）
    addPlate(s, { ...base, cyl: undefined }, 'free'); Object.assign(s.plates.at(-1), { face: q.face, align: 'none', hole: 0, dx: +(mid[0] * (k.dir > 0 ? -1 : 1) + k.bs).toFixed(4), dy: +(mid[1] - c.dims.pitch / 2).toFixed(4) });
  }
  return s;
}
let st = KOKAN ? null : json(localStorage.getItem(STATE_KEY));
if (KOKAN) { document.body.classList.add('kokan'); const k = json(sessionStorage.getItem(KOKAN_KEY)); if (k) st = fromKokan(k); }
if (!st || st.v !== 1) st = initialState();
// 前の版で入れた板のうち、縁がつくようになったもの（EAL19-1）は新しい形に入れ替える
for (const p of st.plates || []) {
  p.name = p.name.replace(/^エスカッション (?=No\.)/, 'NLS ');
  if (p.rim || !TPL.find((x) => x.id === p.src)?.outline.rim) continue;
  Object.assign(p, fromTemplate(p.src)); if (p.align !== 'none') autoAlign(st, p);
}
// 仮だったケースの寸法のうち、入れ直していないものはカタログの値にする
if (!CASES.some((c) => c.id === st.case.id)) { st.case.id = CASES[0].id; st.case.dims = { ...CASES[0].dims }; }
{ const c = CASES.find((x) => x.id === st.case.id); if (st.case.prov.length && !c.provisional.length) { for (const k of st.case.prov) st.case.dims[k] = c.dims[k]; st.case.prov = []; if (st.door.bs === 64) { if (st.section.axis === 'x' && Math.abs(st.section.pos) === 64) st.section.pos *= c.bs[0] / 64; st.door.bs = c.bs[0]; } } }
// AU のハンドル穴は 3 つ穴にした。前の版のひし形のままのものは、一度だけ入れ替える
if (!st.au3) { const c = caseOf(); if (c.tri && st.case.dims.levD === c.lev.d) st.case.dims.levD = c.tri.d; st.au3 = 1; }
let last = JSON.stringify(st); const undo = [], redo = [];
keepUndo(STATE_KEY + '.undo', () => last, undo, redo);
function commit() {   // 変更のあと: 元に戻す用に前の状態をしまい、保存して作り直す
  const now = JSON.stringify(st);
  if (now !== last) { undo.push(last); if (undo.length > 80) undo.shift(); redo.length = 0; last = now; }
  if (!KOKAN) try { localStorage.setItem(STATE_KEY, now); } catch { toast('ブラウザの保存容量がいっぱいで、保存できませんでした'); }
  refresh();
}
// 3D の画面で作った形 → 板。同じ厚みの板は輪郭（正確な円弧）で、それ以外は立体のまま持つ
const meshC = new Map();
function meshOf(p) {
  let m = meshC.get(p.mesh.pos); if (m) return m;
  m = { pos: fromB64(p.mesh.pos, Float32Array), tri: fromB64(p.mesh.tri, Uint32Array) }; if (meshC.size > 40) meshC.clear(); meshC.set(p.mesh.pos, m); return m;
}
const partsFrom3D = () => (KOKAN || LESSON ? null : json(sessionStorage.getItem(PARTS_KEY)));
const partSig = (q) => { const s = JSON.stringify([q.shapes, q.t, q.mesh]); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return h + ':' + s.length; };
function from3D(q, uid) {
  const p = { name: q.name, src: '3d', from: { uid, id: q.id, sig: partSig(q), turn: 0, flip: false, ...(q.tpl && { tpl: q.tpl }) }, t: q.t, memo: '' };
  if (q.shapes) return { ...p, profile: P.shapesProfile(q.shapes, 0.002).profile };
  p.mesh = q.mesh; const mark = S.markSolids();
  p.profile = P.polysProfile(S.outlinePolys(S.meshSolid(meshOf(p)))); S.freeSolids(mark);
  const exact = (l) => { const c = l.circle, k = c && q.circles.find((x) => Math.hypot(x.x - c.x, x.y - c.y) < 0.05 && Math.abs(x.r - c.r) < 0.05); return k ? P.circleLoop(k.x, k.y, k.r, l.segs[0].s > 0) : l; };   // 網目から読んだ丸を、元の正確な円に戻す
  for (const rg of p.profile) { rg.outer = exact(rg.outer); for (const h of rg.holes) h.loop = exact(h.loop); }
  for (const rg of p.profile) for (const h of rg.holes) { const c = h.loop.circle, k = c && q.csk.find((x) => Math.hypot(x.x - c.x, x.y - c.y) < 0.05); if (k) h.csk = k.D; }
  return p;
}
function mapMesh(p, f) { const m = meshOf(p), o = new Float32Array(m.pos.length); for (let i = 0; i < o.length; i += 3) o.set(f(m.pos[i], m.pos[i + 1], m.pos[i + 2]), i); p.mesh = { pos: toB64(o), tri: p.mesh.tri }; }
function turnPart(p) { p.profile = P.turnProfile(p.profile); if (p.mesh) mapMesh(p, (x, y, z) => [-y, x, z]); p.from.turn = (p.from.turn + 1) % 4; }
function flipPart(p) { p.profile = P.flipProfile(p.profile); if (p.mesh) { mapMesh(p, (x, y, z) => [-x, y, p.t - z]); for (const rg of p.profile) for (const h of rg.holes) delete h.csk; } p.from.flip = !p.from.flip; p.from.turn = (4 - p.from.turn) % 4; }
const hasCsk = (p) => p.profile.some((rg) => rg.holes.some((h) => h.csk));
// 3D の画面の「扉・錠を置く」の設定と、扉に付いている板を、同じ位置に入れる。3D の側が前に入れたときから変わっていなければ、ここで替えた組み合わせを残す
function applyLink() {
  const src = partsFrom3D(), L = src?.lock; if (!L) return false; const on = src.parts.filter((q) => q.on), cyls = src.cyls || [];
  const sig = JSON.stringify([L, on.map((q) => [q.id, q.on, partSig(q)]), cyls]); if (st.link?.uid === src.uid && st.link.sig === sig) return false;
  const same = st.link?.uid === src.uid, has = on.length + cyls.length > 0, of = (p) => (p.from || p.body)?.uid === src.uid;
  Object.assign(st.door, { on: L.door, T: L.T, bs: L.bs, side: L.side }); st.case = { on: true, id: L.cid, dims: { ...L.dims }, prov: [...L.prov] };
  // 3D に板があれば、扉の板はそれに入れ替える。同じデザインの続きなら、3D に板のない側に、ここで付けた物は残す
  if (has) st.plates = st.plates.filter((p) => p.face === 'free' || (same && !of(p) && !(p.cyl ? cyls : on).some((q) => (q.on || q.face) === p.face)));
  for (const p of st.plates) if (p.face !== 'free' && !p.cyl && p.align !== 'none') autoAlign(st, p);
  const bad = [];
  for (const q of [...on].sort((a, b) => a.lift - b.lift)) {
    try {
      const p = from3D(q, src.uid); if (!p.profile.length) throw new Error('輪郭がない');
      if ((q.dir[1] < 0) !== (q.on === 'out') && (p.mesh || !hasCsk(p))) flipPart(p);   // 表が扉の側を向いている
      const w = addPlate(st, p, q.on); place(w, [0, 0]); w.from.k = fromKey(w);
    } catch (e) { console.error(e); bad.push(q.name); }
  }
  for (const c of cyls) if (TPL.some((t) => t.id === c.tpl)) addPlate(st, { ...fromTemplate(c.tpl), body: { uid: src.uid, id: c.id } }, c.face);
  { const up = lifts(); for (const p of st.plates) if (p.from?.uid === src.uid) p.from.up = up.get(p.id) || 0; }   // 入れたときの重なり。変わったときだけ、3D の側も動かす
  if (st.section.on && st.section.axis === 'x') secCenter();
  st.link = { uid: src.uid, sig }; commit();
  toast(`3D の画面の「${caseOf().name}」${has ? `と、扉に付いている板 ${on.length + cyls.length - bad.length} 個` : ''}を入れました${bad.length ? `。「${bad.join('」「')}」は入れられませんでした` : ''}（「戻る」で前の組み合わせに戻せます）`);
  return true;
}
const fromKey = (p) => [p.face, p.from.turn, p.from.flip].join();
// 板の原点が、扉の先端・ハンドルの高さから見て o = [横, 高さ] に来るように、合わせる穴と「ずらす」を決める
function place(p, o) {
  const s = p.face === 'in' ? -1 : 1, hs = p.cyl ? [] : alignHoles(p), c = caseOf(), pitch = st.case.dims.pitch; let best = null;
  const off = (f, ty) => [(o[0] + s * f.x - levX()) * sgn(), o[1] + f.y - ty].map((v) => (Math.abs(v) < 1e-3 ? 0 : +v.toFixed(4)));
  for (const [a, y] of [['lev', 0], ['cyl', pitch]]) if (a === 'cyl' ? hasCyl(c) : hasLev(c)) for (const h of hs) { const d = off(h, y), e = Math.hypot(...d) - (h.d || 0) * 1e-4; if (!best || e < best.e) best = { e, a, i: h.i, d }; }
  if (!best || best.e > 5) { if (p.align === 'none') { const b = P.profileBox(p.profile); best = { a: 'none', i: 0, d: off({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }, pitch / 2) }; } else best = { a: p.align, i: p.hole, d: off(holeOf(p), p.align === 'cyl' ? pitch : 0) }; }
  Object.assign(p, { align: best.a, hole: best.i, dx: best.d[0], dy: best.d[1] });
}
// 「この組み合わせを 3D で編集」: 扉・錠と、扉に付けた板を 3D の画面に渡す（app.js の takeFit が受け取る）
function send3D() {
  const src = partsFrom3D(), mine = !!src?.lock && st.link?.uid === src.uid, items = [], miss = [], kept = new Set(), n = (v) => +v.toFixed(4), up = lifts();
  const shapesOf = (l) => (l.circle ? [{ type: 'circle', c: { x: l.circle.x, y: l.circle.y }, r: l.circle.r }] : l.segs.map((g) => (!g.c ? { type: 'line', a: g.a, b: g.b } : { type: 'arc', c: g.c, r: g.r, a0: G.ang(G.sub(g.s > 0 ? g.a : g.b, g.c)), a1: G.ang(G.sub(g.s > 0 ? g.b : g.a, g.c)) })));
  for (const p of st.plates) {
    if (p.face === 'free') continue; const f = plateFrame(p, 0), lift = n(up.get(p.id) || 0), o = [n(f.o[0]), n(f.o[1])], ref = p.from || p.body, id = ref?.id, there = mine && ref?.uid === src.uid && !kept.has(id) && (p.body ? src.cyls.some((c) => c.id === id && c.face === p.face && (!p.on || (Math.abs(c.lift - lift) < 1e-3 && Math.abs(c.dz - (20 - st.door.T / 2 - lift)) < 1e-3))) : src.parts.some((q) => q.id === id && q.on) && fromKey(p) === p.from.k);
    if (there) { kept.add(id); const o0 = p.cyl ? [levX(), hasCyl(caseOf()) ? st.case.dims.pitch : 0] : [0, 0]; items.push({ k: 'keep', id, on: p.on, face: p.face, cyl: !!p.cyl, o: [n(o[0] - o0[0]), n(o[1] - o0[1])], ...(!p.cyl && p.from.up !== undefined && { dl: n(lift - p.from.up) }) }); continue; }
    if (!p.on) continue; const it = { face: p.face, o, lift, name: p.name, t: p.t, w: p.cyl || p.align === 'cyl' || !hasLev(caseOf()) ? 'cyl' : 'lev' };
    if (!p.from && TPL.some((t) => t.id === p.src)) items.push({ ...it, k: 'tpl', tpl: p.src, rimH: p.rim?.h });
    else if (p.mesh) miss.push(p.name);
    else items.push({ ...it, k: 'shape', shapes: p.profile.flatMap((g) => [g.outer, ...g.holes.map((h) => h.loop)].flatMap(shapesOf)), rings: p.profile.map((g) => ({ outer: P.loopPts(g.outer), holes: g.holes.map((h) => P.loopPts(h.loop)) })), csk: p.profile.flatMap((g) => g.holes.filter((h) => h.csk && h.loop.circle).map((h) => ({ x: h.loop.circle.x, y: h.loop.circle.y, d: h.loop.circle.r * 2, D: h.csk }))) });
  }
  const gone = mine ? [...src.parts.filter((q) => q.on), ...src.cyls].map((q) => q.id).filter((id) => !kept.has(id)) : [];
  sessionStorage.setItem(FROM_FIT, JSON.stringify({ uid: mine ? src.uid : null, door: st.door, case: st.case, items, gone, miss })); if (LESSON) { sessionStorage.setItem(FIT_LESSON, '1'); localStorage.removeItem(STATE_KEY); } location.href = './';
}
// 3D の画面で直した形に入れ替える（付ける所・向き・合わせる穴はそのまま）
function syncParts() {
  const src = partsFrom3D(), done = []; if (!src) return;
  for (const p of st.plates) {
    const q = p.from && p.from.uid === src.uid && src.parts.find((x) => x.id === p.from.id); if (!q) continue;
    if (p.name !== q.name) p.name = q.name; if (partSig(q) === p.from.sig) continue;
    try {
      const n = from3D(q, src.uid), { turn, flip } = p.from, old = holeOf(p);
      if (flip && (n.mesh || !hasCsk(n))) flipPart(n); while (n.from.turn !== turn) turnPart(n);
      delete p.mesh; Object.assign(p, n);
      if (p.align !== 'none') { const hs = P.profileMarks(p.profile).holes, d = (h) => Math.hypot(h.x - old.x, h.y - old.y) + (h.csk ? 1e3 : 0); if (old && hs.length) p.hole = hs.reduce((b, h, i) => (d(h) < d(hs[b]) ? i : b), 0); else autoAlign(st, p); }
      done.push(p.name);
    } catch (e) { console.error(e); }
  }
  commit(); if (done.length) toast(`3D の画面で直した形に新しくしました: ${[...new Set(done)].join('、')}`);
}
const commitLater = () => setTimeout(commit, 0);   // Tab で次の欄へ移ってから作り直す
function travel(from, to) { if (!from.length) { toast('これ以上ありません'); return; } to.push(last); last = from.pop(); st = JSON.parse(last); try { localStorage.setItem(STATE_KEY, last); } catch { /* */ } refresh(); }
const doUndo = () => travel(undo, redo), doRedo = () => travel(redo, undo);

// ============================================================
// 立体を組み立てる
// ============================================================
const sgn = () => (st.door.side === 'R' ? 1 : -1);
const levX = () => -st.door.bs * sgn();
const turned = (f) => (st.door.side === 'R' ? f : S.turnFrame(f));
function casePrisms() {
  const d = st.case.dims, bs = st.door.bs, holes = [], c = caseOf(), u = c.upper, r = hasCyl(c) ? caseCyl(d, bs) / 2 : 0;
  // シリンダーの穴とハンドルの角芯（8mm 角）。寸法の直し途中でケースからはみ出す穴は描かない
  if (r) holes.push({ loop: P.circleLoop(-bs, d.pitch, r, false) });
  if (hasLev(c) && (Math.abs(d.pitch) - r > 4 || !holes.length)) holes.push({ loop: P.reverseLoop(P.rectLoop(-bs - 4, -4, -bs + 4, 4)) });
  const body = (name, y0, y1, t, h) => ({ name, profile: [{ outer: P.rectLoop(-(bs + d.back), y0, -d.frontT, y1), holes: h }], t, frame: turned({ o: [0, 0, -t / 2], x: [1, 0, 0], y: [0, 1, 0] }) });
  const front = (name, y0, y1) => ({ name, profile: [{ outer: P.rectLoop(-d.frontW / 2, y0, d.frontW / 2, y1), holes: [] }], t: d.frontT, frame: turned({ o: [-d.frontT, 0, 0], x: [0, 0, -1], y: [0, 1, 0] }) });
  return [body('ケース', -d.bottom, d.top, d.thick, holes), front('フロント', -d.frontBottom, d.frontTop), ...(u ? [body('上のケース', u.y0, u.y1, u.t, []), front('上のフロント', u.f0, u.f1)] : [])];
}
function doorBox() {
  const d = st.case.dims, bs = st.door.bs, c = caseOf(), ys = [-d.bottom, -d.frontBottom, d.top, d.frontTop, d.pitch, ...(c.upper ? [c.upper.f1] : []), ...[...extOf(c, d, bs), ...(st.door.oldEx || []), ...st.door.old.filter((o) => o.lk)].flatMap((e) => (e.box ? [e.y, e.y + e.box[1]] : [e.y - (e.d || 0) / 2, e.y + (e.d || 0) / 2]))];
  return { x0: -(bs + Math.max(d.back, 0) + 65), y0: Math.min(...ys) - 60, y1: Math.max(...ys) + 60 };
}
function doorSolid() {
  const { T, bs, old } = st.door, d = st.case.dims, b = doorBox(), h = T / 2, c = 0.5, C = caseOf(), u = C.upper;   // c = ケースのまわりのすき間
  const pocket = (y0, y1, t) => S.boxSolid([-(bs + d.back + c), y0 - c, -t / 2 - c], [1, y1 + c, t / 2 + c]), recess = (y0, y1) => S.boxSolid([-d.frontT, y0, -d.frontW / 2], [1, y1, d.frontW / 2]);
  const zr = (side) => { const g = side ? (side === 'out' ? 1 : -1) * sgn() : 0; return [g > 0 ? 0 : -h - 1, g < 0 ? 0 : h + 1]; };   // 片側だけの穴は扉の中心まで（先端が左のときは、あとで裏返す）
  const cut = (segs, z) => S.prismSolid({ profile: [{ outer: { segs }, holes: [] }], t: z[1] - z[0], frame: { o: [0, 0, z[0]], x: [1, 0, 0], y: [0, 1, 0] } });
  const chain = hasLev(C) && levChain(st.case.id, d, -bs, 0), lz = zr(C.lev && C.lev.side), cuts = [pocket(-d.bottom, d.top, d.thick), recess(-d.frontBottom, d.frontTop)];
  if (u) cuts.push(pocket(u.y0, u.y1, u.t), recess(u.f0, u.f1));
  if (hasCyl(C)) cuts.push(S.boreSolid(-bs, d.pitch, d.cylD, -h - 1, h + 1));
  if (hasLev(C)) cuts.push(chain ? cut(chain, lz) : S.boreSolid(-bs, 0, d.levD, ...lz));
  for (const e of [...extOf(C, d, bs).map((q) => ({ ...q, x: -bs + q.dx })), ...(st.door.oldEx || []).map((q) => ({ ...q, x: -q.x }))]) { const z = zr(e.side), x = e.x; cuts.push(e.chain ? cut(extLoop({ ...e, dx: 0 }, x), z) : e.box ? S.boxSolid([x - e.box[0] / 2, e.y, z[0]], [x + e.box[0] / 2, e.y + e.box[1], z[1]]) : S.boreSolid(x, e.y, e.d, ...z)); }
  cuts.push(...old.map((o) => S.boreSolid(-o.x, o.y, o.d, ...zr(o.side))));
  const s = S.cutSolid(S.boxSolid([b.x0, b.y0, -h], [0, b.y1, h]), cuts);
  return st.door.side === 'R' ? s : S.turnSolid(s);
}
const holeOf = (p) => P.profileMarks(p.profile).holes[p.hole] || null;
// 取り付けた板の位置。単品（free）は扉の横に並べる
function plateFrame(p, freeX, lift = 0) {
  const b = P.profileBox(p.profile);
  if (p.face === 'free') return { o: [freeX - b.x0, doorBox().y0 - b.y0, 0], x: [1, 0, 0], y: [0, 1, 0] };
  const f = (p.align !== 'none' && holeOf(p)) || { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 };
  const ty = p.align === 'cyl' ? st.case.dims.pitch : p.align === 'lev' ? 0 : st.case.dims.pitch / 2;
  const X = levX() + p.dx * sgn(), Y = ty + p.dy, h = st.door.T / 2 + lift;
  return p.face === 'out' ? { o: [X - f.x, Y - f.y, h], x: [1, 0, 0], y: [0, 1, 0] } : { o: [X + f.x, Y - f.y, -h], x: [-1, 0, 0], y: [0, 1, 0] };
}
// 同じ面で重なる板は、先の板の上に重ねる。シリンダーは板の上から付くので最後。板の id → 扉の面からの高さ
function lifts() {
  const laid = [], out = new Map();
  for (const p of st.plates.filter((q) => q.on && q.face !== 'free').sort((a, b) => !!a.cyl - !!b.cyl)) {
    const f = plateFrame(p, 0), b = P.profileBox(p.profile), xs = [b.x0, b.x1].map((x) => f.o[0] + f.x[0] * x).sort((a, c) => a - c), r = { face: p.face, x0: xs[0], x1: xs[1], y0: f.o[1] + b.y0, y1: f.o[1] + b.y1 };
    const up = Math.max(0, ...laid.filter((q) => q.face === r.face && q.x0 < r.x1 && q.x1 > r.x0 && q.y0 < r.y1 && q.y1 > r.y0).map((q) => q.top)); laid.push({ ...r, top: up + topOf(p) }); out.set(p.id, up);
  }
  return out;
}
const topOf = (p) => Math.max(p.t, p.rim ? p.rim.h : 0);   // 板のいちばん高い所
function buildBodies() {
  S.freeSolids();
  const out = [], push = (b) => out.push(b);
  const pts = (list, f, t) => list.flatMap((m) => [0, t].map((z) => ({ p: S.framePt(f, [m.x, m.y, z]), label: m.label || '角' })));
  if (st.door.on) {
    const h = st.door.T / 2, b = doorBox(), s = sgn(), d = st.case.dims, marks = [];
    for (const z of [-h, h]) {
      if (hasLev(caseOf())) marks.push({ p: [levX(), 0, z], label: 'ハンドル中心' }); if (hasCyl(caseOf())) marks.push({ p: [levX(), d.pitch, z], label: 'シリンダー中心' });
      for (const y of [b.y0, b.y1]) for (const x of [0, b.x0]) marks.push({ p: [x * s, y, z], label: '扉の角' });
      for (const o of st.door.old) marks.push({ p: [-o.x * s, o.y, z], label: `前の穴 φ${fmtNum(o.d)}` });
    }
    push({ key: 'door', name: '扉', color: '#b98d5f', opacity: 0.32, solid: doorSolid(), marks });
  }
  if (st.case.on) {
    const pr = casePrisms();
    push({ key: 'case', name: caseOf().name + ' ケース', color: '#5f7fa8', opacity: 1, prisms: pr, solid: S.unionSolids(pr.map(S.prismSolid)), marks: pr.flatMap((q) => pts(P.profileMarks(q.profile).corners, q.frame, q.t)) });
  }
  let fx = (st.door.side === 'R' ? 0 : -doorBox().x0) + 60;
  const ups = lifts();
  st.plates.map((p, i) => ({ p, i })).sort((a, b) => !!a.p.cyl - !!b.p.cyl).forEach(({ p, i }) => {   // シリンダーは板の上から付くので最後
    if (!p.on) return;
    const up = ups.get(p.id) || 0, frame = plateFrame(p, fx, up);
    if (p.cyl) {   // つばは扉か板の面に当たり、本体はケースに対して決まった位置
      const dz = p.face === 'free' ? 0 : 20 - st.door.T / 2 - up, h = cylinderHalf(p.cyl), q = [[0, h.top + dz, '頭の中心'], [0, h.bot + dz, '本体の先']], bx = P.profileBox(p.profile);
      push({ key: 'p' + p.id, name: p.name, color: COLORS[i % COLORS.length], opacity: 1, cyl: { up, dz, h }, prisms: [{ name: p.name, profile: p.profile, t: p.cyl.ring.h, frame }], solid: S.cylinderBody(p.cyl, frame, dz), marks: q.map(([x, z, label]) => ({ p: S.framePt(frame, [x, 0, z]), label })) });
      if (p.face === 'free') fx += bx.x1 - bx.x0 + 25; return;
    }
    if (p.mesh) {   // 3D の画面から来た、同じ厚みでない形
      const m = P.profileMarks(p.profile), bx = P.profileBox(p.profile);
      push({ key: 'p' + p.id, name: p.name, color: COLORS[i % COLORS.length], opacity: 1, mesh: true, prisms: [{ name: p.name, profile: p.profile, t: p.t, frame }], solid: S.meshSolid(meshOf(p), frame), marks: pts([...m.holes, ...m.corners], frame, p.t) });
      if (p.face === 'free') fx += bx.x1 - bx.x0 + 25; return;
    }
    const m = P.profileMarks(p.profile), pr = { name: p.name, profile: p.profile, t: p.t, frame };
    if (p.face === 'free') { const b = P.profileBox(p.profile); fx += b.x1 - b.x0 + 25; }
    const prisms = [pr], marks = pts([...m.holes, ...m.corners], frame, p.t);
    if (p.rim?.core && p.rim.h < p.t) {   // 中央が高く、縁が低い
      pr.profile = p.rim.core; if (p.rim.h > 0) prisms.push({ name: '縁', profile: p.rim.profile, t: p.rim.h, frame, dz: 0 });
    } else if (topOf(p) > p.t) {   // 縁は板の上に載せる
      prisms.push({ name: '縁', profile: p.rim.profile, t: p.rim.h - p.t, dz: p.t, frame: { ...frame, o: S.framePt(frame, [0, 0, p.t]) } });
      for (const c of P.profileMarks(p.rim.profile).corners) marks.push({ p: S.framePt(frame, [c.x, c.y, p.rim.h]), label: '縁の角' });
    }
    push({ key: 'p' + p.id, name: p.name, color: COLORS[i % COLORS.length], opacity: 1, prisms, solid: S.unionSolids(prisms.map(S.prismSolid)), marks });
  });
  return out;
}

// ============================================================
// 取付の確認
// ============================================================
// 板でふさいではいけない軸の穴（高さはハンドル中心から）
function axisTargets() {
  const d = st.case.dims, c = caseOf(), out = [];
  if (hasCyl(c)) out.push({ label: 'シリンダー穴', y: d.pitch, d: d.cylD });
  if (hasLev(c)) out.push(c.lev?.type !== 'eye' && levChain(c.id, d, 0, 0) ? { label: 'ハンドルの角芯', y: 0, d: 8 } : { label: 'ハンドル穴', y: 0, d: d.levD });
  return out;
}
// 板の穴に通す物の太さ（2D 版の「おすすめエスカ」と同じ見方）: シリンダーは胴（φ32）が通ればよく、ハンドルの穴は扉の穴より 2 mm 小さくても合う。角芯（8）はそのまま
const passD = (t) => (/シリンダー/.test(t.label) ? Math.min(t.d, 32) : t.d > 10 ? t.d - 2 : t.d);
// 今の錠ケースに合うエスカッション: 軸の穴に板がかぶらず（扉の穴はシリンダーなどより大きいので、まわり 2mm までのかぶりは合うとみなす）、扉の先端からはみ出さず、余分な大きい穴がない。名前に錠の型があるものを先に
const fitC = new Map();
function fitTpls(face) {
  const c = caseOf(), key = JSON.stringify([c.id, st.case.dims, st.door.bs, face]); if (fitC.has(key)) return fitC.get(key);
  const mark = S.markSolids(), ts = axisTargets(), out = [], g = face === 'in' ? -1 : 1, k = c.name.split(' ').slice(1).join(' ').replace(/^6(?=[A-Z])/, '').replace(/[^\w ]/g, ''), named = new RegExp(`(^|[^A-Z0-9])${k}([^A-Z0-9]|$)`);
  for (const t of TPL) {
    if (t.kind !== 'エスカッション' || t.cyl) continue;
    const p = { profile: P.templateProfile(t) }; autoAlign(st, p); const f = holeOf(p); if (p.align === 'none' || !f) continue;
    const b = P.profileBox(p.profile), y0 = p.align === 'cyl' ? st.case.dims.pitch : 0, x1 = g > 0 ? b.x1 - f.x : f.x - b.x0; if (x1 > st.door.bs + 0.01) continue;
    if (alignHoles(p).filter((h) => (h.d || 0) >= 20 && !ts.some((q) => Math.abs(h.x - f.x) < 0.5 + h.d / 2 && Math.abs(h.y - f.y + y0 - q.y) < 0.5 + h.d / 2)).length) continue;
    const sec = S.profileSection(p.profile); if (ts.every((q) => { const y = f.y + q.y - y0; return y > b.y0 && y < b.y1 && S.coverRatio(sec, f.x, y, passD(q)) < 0.002; })) out.push(t);
  }
  S.freeSolids(mark); const r = [...out.filter((t) => named.test(t.name)), ...out.filter((t) => !named.test(t.name))]; if (fitC.size > 30) fitC.clear(); fitC.set(key, r); return r;
}
// ◀ ▶ で替える順番
const srcOf = (p) => p.from?.tpl || p.src;   // 3D の画面で作った板は、もとにしたテンプレート
function swapList(p) {
  const t = TPL.find((x) => x.id === srcOf(p)); if (!t) return [];
  if (p.cyl) return TPL.filter((x) => x.cyl && x.cyl.side === t.cyl?.side && tplShown(x));
  return (p.face === 'free' || t.kind !== 'エスカッション' ? TPL.filter((x) => x.kind === t.kind && !x.cyl) : fitTpls(p.face)).filter(tplShown);
}
// 板を別の品に入れ替える。付ける所と並びはそのまま、合わせる穴は選び直し、ずらした分は 0 に戻す
function swapPlate(p, id) {
  const { id: pid, on, face } = p, n = { align: 'none', hole: 0, dx: 0, dy: 0, ...fromTemplate(id) }; for (const k of Object.keys(p)) delete p[k];
  Object.assign(p, { id: pid, on, face }, n); if (face !== 'free' && !p.cyl) autoAlign(st, p);
}
function setCase(id) {
  if (id === st.case.id) return; const c = caseBy(id), old = st.door.bs, { bs, ...q } = caseStart(id, old);
  Object.assign(st.case, { id, ...q }); st.door.bs = bs;
  for (const p of st.plates) if (p.face !== 'free' && !p.cyl && p.align !== 'none') autoAlign(st, p);
  const L = st.door.oldLock; if (L) { const dy = oldShift(caseBy(L.id), c, st.case.dims.pitch), k = dy - L.dy; L.dy = dy; if (k) for (const o of [...st.door.old, ...(st.door.oldEx || [])]) if (o.lk) o.y = +(o.y + k).toFixed(3); }   // ハンドルのない錠どうしで替えたときも、高さをそろえ直す
  if (st.section.on && st.section.axis === 'x') secCenter();
  commit(); setView('iso'); toast(`${c.name} ケースに替えました${bs !== old ? `（バックセットは ${bs}）` : ''}`);
}
// 前に付いていた錠を選ぶと、その錠の穴が扉に残る。手で足した穴は、そのまま
function setOld(id, bs) {
  const D = st.door, c = CASES.find((x) => x.id === id); D.old = D.old.filter((o) => !o.lk); D.oldEx = (D.oldEx || []).filter((o) => !o.lk); delete D.oldLock;
  if (c) { const b = bs ?? c.def ?? c.bs[0], r = oldHoles(id, b, caseOf(), st.case.dims.pitch); D.old.unshift(...r.old); D.oldEx.push(...r.ex); D.oldLock = { id, bs: b, dy: r.dy }; openOld = true; }
  if (!D.oldEx.length) delete D.oldEx; commit();
}
function oldNote() {
  const L = st.door.oldLock; if (!L) return ''; const c = caseBy(L.id), t = CASE_TPL.find((x) => x.id === L.id), both = hasLev(c) && hasLev(caseOf());
  return `${c.bs.length > 1 ? `<div class="row bs"><span>前の錠のバックセット</span><div class="seg">${c.bs.map((v) => `<button data-oldbs="${v}" class="${v === L.bs ? 'on' : ''}">${v}</button>`).join('')}</div></div>` : ''}<p class="note">${both ? 'ハンドル' : 'シリンダー'}の高さを、新しい錠とそろえた位置です。${t?.read || t?.est ? '<b>はっきりしない寸法があるので、実物で測ってください。</b>' : ''}</p>`;
}
function runChecks(bodies) {
  const out = [], add = (k, s) => out.push({ k, s }), d = st.case.dims, D = st.door, n = (v) => fmtNum(v, 1), u = caseOf().upper;
  const cs = [{ nm: u ? '下のケース' : 'ケース', y0: -d.bottom, y1: d.top, t: d.thick }, ...(u ? [{ nm: '上のケース', y0: u.y0, y1: u.y1, t: u.t }] : [])];   // ケースが上下 2 つの錠もある
  if (D.on && st.case.on) {
    const t = Math.max(...cs.map((c) => c.t)), wall = (c) => n((D.T - c.t) / 2);
    if (t >= D.T || d.frontW > D.T) add('bad', `扉の厚み ${n(D.T)} に、${cs.find((c) => c.t === t).nm}（厚み ${n(t)}・フロント幅 ${n(d.frontW)}）が収まりません`);
    else add('info', cs.length > 1 && cs[0].t !== cs[1].t ? `ケースの両側に残る扉の厚み: ${cs.map((c) => `${c.nm} ${wall(c)} mm`).join('、')} ずつ` : `ケースの両側に残る扉の厚み: ${wall(cs[0])} mm ずつ`);
  }
  const targets = st.case.on ? axisTargets().map((t) => ({ ...t, x: levX() })) : [];
  for (const p of st.plates) {
    const body = bodies.find((b) => b.key === 'p' + p.id);
    if (!body || p.face === 'free') continue;
    if (body.cyl) {
      const c = p.cyl, nm = `${p.face === 'out' ? '外' : '内'}・${p.name.replace(/（.*/, '')}`, T2 = D.T + body.cyl.up * 2, out1 = body.cyl.h.top + body.cyl.dz - c.ring.h;
      if (T2 < c.dt[0] - 1e-6 || T2 > c.dt[1] + 1e-6) add('warn', `${nm}: つば ${n(c.ring.h)} mm は扉厚 ${c.dt[0]}〜${c.dt[1]} 用。いまは${body.cyl.up ? `板 ${n(body.cyl.up)} mm を両側に足して` : ''} ${n(T2)} mm（別の長さのつばが必要）`);
      else add('ok', `${nm}: 扉厚 ${n(T2)} mm${body.cyl.up ? '（板を両側に足した厚み）' : ''} はつば ${n(c.ring.h)} mm の範囲内。頭は約 ${n(out1)} mm 出る`);
      if (D.on && d.cylD < c.lug.D) add('bad', `${nm}: 耳の幅 ${n(c.lug.D)} mm が扉の穴 φ${n(d.cylD)} を通りません`);
      if (st.case.on && !/^case(LA|DA)$/.test(st.case.id)) add('info', `${nm}: LA・DA 用の品です。${caseOf().name} ケースに付くかは品番で確かめてください`);
      continue;
    }
    const f = body.prisms[0].frame, sec = S.profileSection(p.profile), nm = `${p.face === 'out' ? '外' : '内'}・${p.name}`;
    const loc = (x, y) => [(x - f.o[0]) * f.x[0], y - f.o[1]];
    const box = P.profileBox(p.profile), inBox = ([x, y]) => x > box.x0 && x < box.x1 && y > box.y0 && y < box.y1;
    const lift = Math.abs(f.o[2]) - D.T / 2; if (lift > 1e-6) add('info', `${nm}: 下の板に重ねて表示（扉の面から ${n(lift)} mm）`);
    for (const t of targets) {
      const q = loc(t.x, t.y), r = S.coverRatio(sec, q[0], q[1], t.d), pd = passD(t);
      if (r < 0.002) { if (inBox(q)) add('ok', `${nm}: ${t.label}（φ${n(t.d)}）は板の穴の中`); else add('info', `${nm}: ${t.label}の所に板なし`); }
      else if (pd < t.d && S.coverRatio(sec, q[0], q[1], pd) < 0.002) add('ok', `${nm}: ${t.label}は、板の穴が扉の穴 φ${n(t.d)} より小さいが、${/シリンダー/.test(t.label) ? 'シリンダーの胴' : '軸のまわり'}（φ${n(pd)}）は通る`);   // 2D 版と同じ見方
      else if (r > 0.998) add('info', `${nm}: ${t.label}は板でふさがる（穴なし）`);
      else add('warn', `${nm}: ${t.label}（φ${n(t.d)}）に板が ${Math.max(1, Math.round(r * 100))}% かぶる`);
    }
    if (st.case.on && hasLev(caseOf())) {   // ハンドルの左右のビス穴（ハンドルごと板でふさぐときは、上の行だけ）
      const l = extOf(caseOf(), d, D.bs).filter((e) => (e.v || (e.y === 0 && e.dx)) && e.d && (!e.side || e.side === p.face)), at = (x, y, k) => S.coverRatio(sec, ...loc(x, y), k);
      // 扉の穴（φ8〜12）はねじより大きい。ねじ（φ4）の通り道に板があるときだけ知らせる
      if (l.length && at(levX(), 0, 8) < 0.998 && l.some((e) => at(levX() + e.dx * sgn(), e.y, Math.min(e.d, 4)) > 0.002)) add('warn', `${nm}: ハンドルの${l[0].v ? `上下のビス（軸の上 ${n(Math.max(...l.map((e) => e.y)))}・下 ${n(-Math.min(...l.map((e) => e.y)))}` : `左右のビス（間隔 ${n(Math.abs(l[0].dx) * 2)}`}）の所に、板の穴がない`);
    }
    // 3 mm² より小さいすき間は「見える」に数えない。前の穴のうち、新しい錠の穴と、ハンドルの座のねじの間に重なる所は、もう穴なので「見える」に数えない（2D 版と同じ）
    const under = !st.case.on ? [] : [...targets.map((t) => [...loc(t.x, t.y), t.label === 'ハンドルの角芯' ? d.levD / Math.SQRT2 + 2 : t.label === 'ハンドル穴' && caseOf().lev?.type === 'eye' && levChain(caseOf().id, d, 0, 0) ? caseOf().lev.p + caseOf().lev.r * 2 + 2 : t.d + 2]), ...extOf(caseOf(), d, D.bs).filter((e) => e.d && (!e.side || e.side === p.face)).flatMap((e) => [[...loc(levX() + e.dx * sgn(), e.y), e.d + 2], ...(e.y === 0 && e.dx > 0 ? [[...loc(levX(), 0), e.dx * 2 + e.d + 2]] : [])])];
    // 同じ面のほかの板で隠れる所も、隠れると数える（上下 2 枚に分けて付けたときなど）
    const mates = bodies.filter((b) => b !== body && b.key[0] === 'p' && !b.cyl && st.plates.find((x) => 'p' + x.id === b.key).face === p.face), all = S.joinSections([sec, ...mates.map((b) => { const g = b.prisms[0].frame; return S.moveSection(S.profileSection(st.plates.find((x) => 'p' + x.id === b.key).profile), (g.o[0] - f.o[0]) * f.x[0], g.o[1] - f.o[1]); })]);
    const see = (nm2, r, r2, ar, own) => { const ok = (v) => v > 0.998 || (1 - v) * ar < 3; if (ok(r)) add('ok', `${nm}: ${nm2}は隠れる${under.length && !own() ? '（新しい錠の穴に重なる所を除く）' : ''}`); else if (ok(r2)) add('ok', `${nm}: ${nm2}は、ほかの板と合わせて隠れる`); else add('warn', `${nm}: ${nm2}が見える（隠れるのは ${Math.floor(r2 * 100)}%）`); };
    for (const o of D.old) { if (o.side && o.side !== p.face) continue; const q = loc(-o.x * sgn(), o.y); see(`前の穴 φ${n(o.d)} `, S.hiddenRatio(sec, q[0], q[1], o.d, under), S.hiddenRatio(all, q[0], q[1], o.d, under), Math.PI * o.d * o.d / 4, () => S.coverRatio(sec, q[0], q[1], o.d) > 0.998); }
    for (const o of D.oldEx || []) {   // 四角い穴・長穴（左右対称なので、先端の向きで形は変わらない）
      if (o.side && o.side !== p.face) continue; const q = loc(-o.x * sgn(), o.y), lp = o.box ? P.rectLoop(q[0] - o.box[0] / 2, q[1], q[0] + o.box[0] / 2, q[1] + o.box[1]) : { segs: extLoop({ ...o, dx: 0, y: q[1] }, q[0]) }, s = S.profileSection([{ outer: lp, holes: [] }]);
      see(o.box ? `前の四角い穴 ${n(o.box[0])}×${n(o.box[1])} ` : o.chain.type === 'pill' ? `前の長穴 ${n(o.chain.w)}×${n(o.chain.h)} ` : `前のひし形の穴 `, S.hiddenRatio(sec, 0, 0, 0, under, s), S.hiddenRatio(all, 0, 0, 0, under, s), s.area(), () => S.hiddenRatio(sec, 0, 0, 0, [], s) > 0.998);
    }
    const xs = [box.x0, box.x1].map((x) => (f.o[0] + f.x[0] * x) * sgn()), over = Math.max(...xs);
    if (over > 0.01) add('bad', `${nm}: 扉の先端から ${n(over)} mm はみ出す`); else add('info', `${nm}: 扉の先端まで ${n(-over)} mm`);
    if (st.case.on) {
      for (const c of cs) {
        const hit = P.profileMarks(p.profile).holes.filter((h) => h.csk).filter((h) => { const w = S.framePt(f, [h.x, h.y, 0]), x = w[0] * sgn(), r = h.d / 2; return x + r > -(D.bs + d.back) && x - r < 0 && w[1] + r > c.y0 && w[1] - r < c.y1; });
        if (hit.length) add('warn', `${nm}: ビス ${hit.length} 本が${c.nm}の上。扉に入る長さは ${n((D.T - c.t) / 2)} mm まで`);
      }
    }
  }
  return out;
}

// ============================================================
// 表示（three.js）
// ============================================================
const cv = $('cv'), stage = $('stage');
let ren, scene, cam, ctl, root, mark3, raf = 0, bodies = [], shown = [];
function initView() {
  ren = new TH.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  scene = new TH.Scene(); root = new TH.Group(); mark3 = new TH.Group(); scene.add(root, mark3);
  cam = new TH.OrthographicCamera(-1, 1, 1, -1, -5000, 5000);
  scene.add(new TH.HemisphereLight('#ffffff', '#8d97a3', 2.1), cam);
  const l = new TH.DirectionalLight('#ffffff', 1.9); l.position.set(-0.6, 1, 1.6); cam.add(l);
  ctl = new TH.OrbitControls(cam, cv); ctl.addEventListener('change', draw); ctl.zoomToCursor = true;
  const mm = () => (cam.right - cam.left) / cam.zoom / (stage.clientWidth || 1), col = (i, k) => new TH.Vector3().setFromMatrixColumn(cam.matrixWorld, i).multiplyScalar(k);
  const pan = (x, y) => { const v = col(0, -x * mm()).add(col(1, y * mm())); cam.position.add(v); ctl.target.add(v); ctl.update(); draw(); };
  grabPivot({ cv, cam, ctl, center: () => { const b = new TH.Box3(); for (const m of shown) b.expandByObject(m); return b.isEmpty() ? ctl.target.clone() : b.getCenter(new TH.Vector3()); },
    hit: (x, y) => { const rc = new TH.Raycaster(); rc.setFromCamera(new TH.Vector2((x / stage.clientWidth) * 2 - 1, 1 - (y / stage.clientHeight) * 2), cam); return rc.intersectObjects(shown, false)[0]?.point.toArray(); } });
  padNav(cv, { ok: () => ctl.enabled, pan,
    zoom: (f, e) => { const r = cv.getBoundingClientRect(), z = cam.zoom, z1 = Math.max(0.01, Math.min(200, z * f)); cam.zoom = z1; cam.updateProjectionMatrix(); const k = 1 - z1 / z; pan((e.clientX - r.left - r.width / 2) * k, (e.clientY - r.top - r.height / 2) * k); },
    rotate: (x, y) => { const o = cam.position.clone().sub(ctl.target), r = o.length(), az = Math.atan2(o.x, o.z) - x * 0.006, el = Math.max(-1.57, Math.min(1.57, Math.asin(Math.max(-1, Math.min(1, o.y / r))) + y * 0.006)); cam.position.copy(ctl.target).add(new TH.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).multiplyScalar(r)); ctl.update(); draw(); } });
  new ResizeObserver(() => { frustum(); draw(); }).observe(stage);
}
const VIEWS = { iso: [0.75, 0.42, 1], out: [0, 0, 1], in: [0, 0, -1], edge: [1, 0, 0], top: [0, 1, 0.0001] };
let fitR = 200;
function frustum() {
  const w = stage.clientWidth || 1, h = stage.clientHeight || 1, k = fitR / Math.min(w, h);
  cam.left = -w * k; cam.right = w * k; cam.top = h * k; cam.bottom = -h * k; cam.updateProjectionMatrix();
  ren.setPixelRatio(Math.min(3, window.devicePixelRatio || 1)); ren.setSize(w, h, false);
}
const lessonEnv = { checks: [], lastView: '', get st() { return st; } };
function setView(name) { lessonEnv.lastView = name; turning++;
  const d = [...VIEWS[name]]; if (name === 'edge' || name === 'iso') d[0] *= sgn();
  const dir = new TH.Vector3(...d).normalize(), box = new TH.Box3();
  for (const b of bodies) { const q = b.solid.boundingBox(); box.expandByPoint(new TH.Vector3(...q.min)); box.expandByPoint(new TH.Vector3(...q.max)); }
  if (box.isEmpty()) box.set(new TH.Vector3(-100, -100, -100), new TH.Vector3(100, 100, 100));
  const c = box.getCenter(new TH.Vector3());
  cam.position.copy(c).addScaledVector(dir, 1000); cam.zoom = 1; cam.lookAt(c); cam.updateMatrixWorld();
  // 画面の縦横それぞれに収まる大きさ
  const inv = cam.matrixWorldInverse, w = stage.clientWidth || 1, h = stage.clientHeight || 1; let mx = 1, my = 1;
  for (let i = 0; i < 8; i++) { const v = new TH.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(inv); mx = Math.max(mx, Math.abs(v.x)); my = Math.max(my, Math.abs(v.y)); }
  fitR = Math.max(mx / w, my / h) * Math.min(w, h) * 1.1;
  frustum(); ctl.target.copy(c); ctl.update(); draw();
}
// 板を替える・直すときは、その板のある側から見る。もう見えている向きなら動かさない。大きさと場所は変えず、横から回り込む
let turning = 0;
function seeSide(p, now) {
  if (!p || p.face === 'free' || !p.on) return; const s = p.face === 'out' ? 1 : -1, o = cam.position.clone().sub(ctl.target), r = o.length(); if (o.z * s > r * 0.25) return;
  const flat = Math.abs(o.z) <= r * 0.25, az0 = Math.atan2(o.x, o.z), el0 = Math.asin(Math.max(-1, Math.min(1, o.y / r))), g = o.x < -1e-6 * r || (Math.abs(o.x) <= 1e-6 * r && sgn() < 0) ? -1 : 1;
  const az1 = flat ? g * (s > 0 ? 0.64 : Math.PI - 0.64) : g * Math.PI - az0, el1 = flat ? Math.max(-0.33, Math.min(0.33, el0)) : el0, t0 = performance.now(), me = ++turning;
  const put = (k) => { const az = az0 + (az1 - az0) * k, el = el0 + (el1 - el0) * k; cam.position.copy(ctl.target).add(new TH.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).multiplyScalar(r)); ctl.update(); draw(); };
  if (now) { put(1); return; }
  toast(`${s > 0 ? '外' : '内'}側の板が見える向きに回しました`); const step = () => { if (me !== turning) return; const k = Math.min(1, (performance.now() - t0) / 350); put(k * k * (3 - 2 * k)); if (k < 1) requestAnimationFrame(step); }; step();
}
for (const k of ['pointerdown', 'wheel']) cv.addEventListener(k, () => { turning++; }, { capture: true, passive: true });   // 自分で動かし始めたら、途中でやめる
function draw() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; ren.render(scene, cam); placeLabel(); }); }

// 立体 → three の形（平らな面はくっきり、丸い面はなめらか）。断面の切り口は別の色
function geometry(solid, cut) {
  const { pos, tri, np } = S.solidMesh(solid), nt = tri.length / 3, fn = new Float32Array(nt * 3), at = new Map();
  const V = (i) => [pos[i * np], pos[i * np + 1], pos[i * np + 2]], keys = new Array(tri.length);
  for (let f = 0; f < nt; f++) {
    const [a, b, c] = [0, 1, 2].map((k) => V(tri[f * 3 + k]));
    const q = S.cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]), l = Math.hypot(...q) || 1;
    fn.set(q.map((x) => x / l), f * 3);
    for (let k = 0; k < 3; k++) { const i = tri[f * 3 + k]; keys[f * 3 + k] = i; if (!at.has(i)) at.set(i, []); at.get(i).push({ f, l }); }
  }
  const groups = [[], []];
  for (let f = 0; f < nt; f++) {
    const onCut = cut && Math.abs(fn[f * 3 + cut.i]) > 0.9999 && Math.abs(pos[tri[f * 3] * np + cut.i] - cut.pos) < 1e-3;
    groups[onCut ? 1 : 0].push(f);
  }
  const P3 = new Float32Array(tri.length * 3), N3 = new Float32Array(tri.length * 3); let o = 0;
  for (const g of groups) for (const f of g) for (let k = 0; k < 3; k++) {
    const nx = fn[f * 3], ny = fn[f * 3 + 1], nz = fn[f * 3 + 2]; let sx = 0, sy = 0, sz = 0;
    for (const { f: h, l } of at.get(keys[f * 3 + k])) { const a = fn[h * 3], b = fn[h * 3 + 1], c = fn[h * 3 + 2]; if (a * nx + b * ny + c * nz > 0.9) { sx += a * l; sy += b * l; sz += c * l; } }
    const L = Math.hypot(sx, sy, sz) || 1; P3.set(V(keys[f * 3 + k]), o); N3.set([sx / L, sy / L, sz / L], o); o += 3;
  }
  const geo = new TH.BufferGeometry();
  geo.setAttribute('position', new TH.BufferAttribute(P3, 3)); geo.setAttribute('normal', new TH.BufferAttribute(N3, 3));
  geo.addGroup(0, groups[0].length * 3, 0); geo.addGroup(groups[0].length * 3, groups[1].length * 3, 1);
  return geo;
}
const cutPlane = () => { const s = st.section; if (!s.on) return null; const i = 'xyz'.indexOf(s.axis); const n = [0, 0, 0]; n[i] = s.flip ? 1 : -1; return { i, pos: s.pos, n, off: s.pos * n[i] }; };
let solidMark = 0;
function showBodies() {
  root.traverse((o) => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) m.dispose(); }); root.clear();
  S.freeSolids(solidMark);
  const cut = cutPlane(); shown = [];
  for (const b of bodies) {
    const s = cut ? S.trimSolid(b.solid, cut.n, cut.off) : b.solid;
    if (s.isEmpty()) continue;
    const geo = geometry(s, cut), tr = b.opacity < 1;
    const mat = new TH.MeshStandardMaterial({ color: b.color, roughness: 0.55, metalness: 0.1, transparent: tr, opacity: b.opacity, depthWrite: !tr, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const cap = new TH.MeshBasicMaterial({ color: new TH.Color(b.color).multiplyScalar(0.62), transparent: tr, opacity: tr ? 0.75 : 1, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const mesh = new TH.Mesh(geo, [mat, cap]); mesh.userData.body = b; mesh.renderOrder = tr ? 2 : 0;
    const edge = new TH.LineSegments(new TH.EdgesGeometry(geo, 25), new TH.LineBasicMaterial({ color: tr ? '#7a5a36' : '#2b3440', transparent: true, opacity: tr ? 0.6 : 0.85 })); edge.renderOrder = 1;
    root.add(mesh, edge); shown.push(mesh);
  }
  if (st.case.on || st.door.on) for (const y of axisTargets().map((q) => q.y)) {   // シリンダー・ハンドルの軸
    const z = st.door.T / 2 + 35, g = new TH.BufferGeometry().setFromPoints([new TH.Vector3(levX(), y, -z), new TH.Vector3(levX(), y, z)]);
    const l = new TH.Line(g, new TH.LineDashedMaterial({ color: '#c0262d', dashSize: 7, gapSize: 3 })); l.computeLineDistances(); root.add(l);
  }
  draw();
}

// ============================================================
// 測る
// ============================================================
let measuring = false, mpts = [];
function setMeasure(on) {
  measuring = on; mpts = []; $('b-measure').classList.toggle('on', on); stage.classList.toggle('measuring', on);
  $('hint').hidden = !on; $('hint').textContent = '1 点目をクリック（穴の中心・角にくっつきます）'; $('tip').hidden = true; drawMeasure();
}
function pick(ev) {   // 近くの穴の中心・角 → なければ面の上の点
  const r = cv.getBoundingClientRect(), x = ev.clientX - r.left, y = ev.clientY - r.top, cut = cutPlane();
  const reach = ev.pointerType === 'touch' ? 24 : 13, dir = cam.getWorldDirection(new TH.Vector3()); let best = null;
  for (const b of bodies) for (const m of b.marks) {
    if (cut && (m.p[cut.i] - cut.pos) * cut.n[cut.i] < -1e-3) continue;
    const v = new TH.Vector3(...m.p), depth = v.dot(dir), q = v.clone().project(cam), d = Math.hypot((q.x + 1) / 2 * r.width - x, (1 - q.y) / 2 * r.height - y);
    if (d < reach && (!best || d < best.d - 1.5 || (d < best.d + 1.5 && depth < best.depth))) best = { d, depth, p: m.p, label: m.label };   // 重なって見えるときは手前
  }
  if (best) return best;
  const rc = new TH.Raycaster(); rc.setFromCamera(new TH.Vector2((x / r.width) * 2 - 1, 1 - (y / r.height) * 2), cam);
  const h = rc.intersectObjects(shown, false)[0];
  return h ? { p: h.point.toArray(), label: `${h.object.userData.body.name}の面` } : null;
}
function measureText() {
  const [a, b] = mpts, d = [0, 1, 2].map((i) => Math.abs(b.p[i] - a.p[i]));
  return { len: fmtNum(Math.hypot(...d), 2), t: `距離 ${fmtNum(Math.hypot(...d), 2)} mm（横 ${fmtNum(d[0], 2)}・高さ ${fmtNum(d[1], 2)}・厚み方向 ${fmtNum(d[2], 2)}）` };
}
function drawMeasure() {
  mark3.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); }); mark3.clear();
  if (mpts.length) {
    const g = new TH.BufferGeometry().setFromPoints(mpts.map((m) => new TH.Vector3(...m.p)));
    const a = new TH.Points(g, new TH.PointsMaterial({ color: '#d6177f', size: 9, sizeAttenuation: false, depthTest: false })); a.renderOrder = 9; mark3.add(a);
    if (mpts.length === 2) { const l = new TH.Line(g.clone(), new TH.LineBasicMaterial({ color: '#d6177f', depthTest: false })); l.renderOrder = 9; mark3.add(l); }
  }
  draw();
}
function placeLabel() {
  const el = $('mlabel'); el.hidden = mpts.length < 2; if (el.hidden) return;
  const v = new TH.Vector3(...[0, 1, 2].map((i) => (mpts[0].p[i] + mpts[1].p[i]) / 2)).project(cam);
  el.textContent = measureText().len + ' mm'; el.style.left = ((v.x + 1) / 2) * stage.clientWidth + 'px'; el.style.top = ((1 - v.y) / 2) * stage.clientHeight + 'px';
}
let downAt = null;
cv.addEventListener('pointerdown', (e) => { downAt = e.isPrimary ? [e.clientX, e.clientY] : null; });
cv.addEventListener('pointerup', (e) => {
  if (!measuring || !downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
  const q = pick(e); if (!q) return;
  if (mpts.length === 2) mpts = [];
  mpts.push(q);
  $('hint').textContent = mpts.length === 1 ? `1 点目: ${q.label}。2 点目をクリック` : `${mpts[0].label} → ${q.label}: ${measureText().t}`;
  drawMeasure();
});
cv.addEventListener('pointermove', (e) => {
  const tip = $('tip'); if (!measuring || e.buttons || e.pointerType === 'touch') { tip.hidden = true; return; }
  const q = pick(e); tip.hidden = !q; if (!q) return;
  const r = cv.getBoundingClientRect(); tip.textContent = q.label; tip.style.left = e.clientX - r.left + 'px'; tip.style.top = e.clientY - r.top + 'px';
});
cv.addEventListener('pointerleave', () => { $('tip').hidden = true; });

// ============================================================
// 設定パネル
// ============================================================
const num = (path, label, unit = 'mm', extra = '') => `<label class="row"><span>${label}${extra}</span><input type="text" inputmode="decimal" data-num="${path}" value="${fmtNum(get(path))}"><span class="unit">${unit}</span></label>`;
const get = (path) => path.split('.').reduce((o, k) => o?.[k], st);
const set = (path, v) => { const k = path.split('.'), l = k.pop(); k.reduce((o, x) => o[x], st)[l] = v; };
const chk = (path, label) => `<label><input type="checkbox" data-chk="${path}" ${get(path) ? 'checked' : ''}> ${label}</label>`;
const seg = (path, opts) => `<div class="seg">${opts.map(([v, l]) => `<button data-set="${path}" data-val='${JSON.stringify(v)}' class="${get(path) === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
// 入力欄から直接ボタンを押したとき、押している途中でパネルを作り直すとクリックが効かなくなるので、離すまで待つ
let pressing = false, waiting = null;
addEventListener('pointerdown', () => { pressing = true; }, true);
for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { setTimeout(() => { pressing = false; const c = waiting; waiting = null; if (c) renderPanel(c); }, 0); }, true);
const focusKey = (el) => { const D = el?.dataset; if (!D || !$('panel').contains(el)) return null; const k = ['num', 'chk', 'align', 'set', 'act', 'exp'].find((x) => D[x] !== undefined); return k ? `[data-${k}="${D[k]}"]` + (k === 'set' ? `[data-val='${D.val}']` : k === 'act' && D.i ? `[data-i="${D.i}"]` : '') : el.id ? '#' + el.id : null; };
let openOld = false, openDims = false, expWhat = 'plates', expLay = 'flat', expName = '';   // expName: 書き出しで付ける名前（空 = 自動）
const expPicks = () => bodies.filter((b) => expWhat === 'all' || (expWhat === 'plates' ? b.key[0] === 'p' : b.key === expWhat)), autoTitle = (l) => (l.length === 1 ? l[0].name : 'LOCKSMITHCAD 3D');
tplHideLoad();   // 一覧で隠した品は、◀ ▶ にも出さない
function renderPanel(checks) {
  if (pressing) { waiting = checks; return; }
  waiting = null;
  const el = $('panel'), top = el.scrollTop, foc = focusKey(document.activeElement);
  const C = st.case, c0 = caseOf(), sec = st.section, r = secRange();
  el.innerHTML = `
  <section><h3>${chk('door.on', '扉')}</h3>
    ${num('door.T', '厚み')}
    <div class="row bs"><span>バックセット</span>${seg('door.bs', c0.bs.map((v) => [v, String(v)]))}<input type="text" inputmode="decimal" data-num="door.bs" value="${fmtNum(st.door.bs)}" style="width:50px" aria-label="バックセット"></div>
    <div class="row"><span>先端（外から見て）</span>${seg('door.side', [['R', '右'], ['L', '左']])}</div>
    <details id="olds" ${openOld || st.door.old.length ? 'open' : ''}><summary>前の錠の穴（${st.door.old.length + (st.door.oldEx || []).length}）</summary>
      <p class="note">交換前から扉にある穴。板で隠れるかを確かめます。前に付いていた錠を選ぶと、その錠の穴が入ります。</p>
      <select id="old-sel" class="wide" aria-label="前に付いていた錠"><option value="">前に付いていた錠を選ぶ…</option>${caseOptions(st.door.oldLock?.id, tplHide)}</select>
      ${oldNote()}
      ${st.door.old.length ? '<p class="note">位置は、先端からの距離と、ハンドル中心からの高さ。数字で直せます。「内φ」「外φ」は、その面だけの穴です。</p>' : ''}
      ${st.door.old.map((o, i) => `<div class="row oldh">${[['d', o.side ? `${o.side === 'in' ? '内' : '外'}φ` : 'φ'], ['x', '先端から'], ['y', '高さ']].map(([k, l]) => `<label>${l} <input type="text" inputmode="decimal" data-num="door.old.${i}.${k}" value="${fmtNum(o[k])}" style="width:46px"></label>`).join('')}<button class="x" data-act="delold" data-i="${i}" aria-label="この穴を消す">×</button></div>`).join('')}
      ${(st.door.oldEx || []).map((o, i) => (o.lk ? `<div class="row oldh"><span>${o.box ? `四角い穴 ${fmtNum(o.box[0])}×${fmtNum(o.box[1])}` : `長穴 ${fmtNum(o.chain.w)}×${fmtNum(o.chain.h)}`}${o.side ? `（${o.side === 'in' ? '内' : '外'}だけ）` : ''}</span><button class="x" data-act="delex" data-i="${i}" aria-label="この穴を消す">×</button></div>` : '')).join('')}
      <div class="btns"><button data-act="addold">＋ 穴を追加</button></div></details>
  </section>
  <section><h3>${chk('case.on', esc(c0.name) + ' ケース')}${C.prov.length ? '<span class="prov">仮の寸法あり</span>' : ''}</h3>
    <select id="case-sel" class="wide" aria-label="錠ケースを選ぶ">${caseOptions(c0.id, tplHide)}</select>
    ${c0.bodies ? '<p class="note">この錠は、扉の面に本体が付きます。本体は図に入っていません。</p>' : ''}
    ${C.prov.length ? '<p class="note">「仮」は図面で確かめていない値です。数字を入れ直すと「仮」が外れます。</p>' : ''}
    <details id="dims" ${openDims ? 'open' : ''}><summary>寸法を見る・直す</summary>
      ${caseFields(c0).map(([k, l]) => num('case.dims.' + k, l, 'mm', C.prov.includes(k) ? ' <span class="prov">仮</span>' : '')).join('')}
      <div class="btns"><button data-act="casereset">最初の寸法に戻す</button></div></details>
  </section>
  <section><h3>板・押し出し</h3>
    ${st.plates.map((p, i) => {
      const hs = P.profileMarks(p.profile).holes, k = 'plates.' + i, sw = swapList(p), at = sw.findIndex((t) => t.id === srcOf(p)), roles = [['cyl', 'シリンダー'], ['lev', 'ハンドル']].filter(([a]) => (a === 'cyl' ? hasCyl(c0) : hasLev(c0)));
      return `<div class="plate"><div class="plate-head"><input type="checkbox" data-chk="${k}.on" ${p.on ? 'checked' : ''} aria-label="表示"><span class="swatch" style="background:${COLORS[i % COLORS.length]}"></span><b>${esc(p.name)}</b><button class="x" data-act="del" data-i="${i}" aria-label="この板を消す">×</button></div>
      <div class="row swap">${sw.length > 1 || (sw.length && at < 0) ? `<button data-act="prev" data-i="${i}" title="前の品に替える" aria-label="前の品に替える">◀</button><span class="cnt">${at < 0 ? '—' : at + 1} / ${sw.length}</span><button data-act="next" data-i="${i}" title="次の品に替える" aria-label="次の品に替える">▶</button>` : '<span class="cnt"></span>'}<button data-act="swap" data-i="${i}" title="一覧から選んで、この板と入れ替える">変更…</button></div>
      ${p.cyl ? '' : p.from ? `<div class="row"><span>厚み（3D の画面で直す）</span>${fmtNum(p.t, 2)}<span class="unit">mm</span></div>` : num(k + '.t', '厚み')}${p.rim ? num(k + '.rim.h', '縁の高さ') : ''}
      <div class="row"><span>付ける所</span>${seg(k + '.face', [['out', '外'], ['in', '内'], ['free', '単品']])}</div>
      ${p.from ? `<div class="row"><span>向き</span><button data-act="turn" data-i="${i}">90° 回す</button>${p.mesh || !hasCsk(p) ? `<button data-act="flip" data-i="${i}" title="扉に当てる面を反対にする">裏返す</button>` : ''}</div>` : ''}
      ${p.face === 'free' ? '' : `${p.cyl ? '' : `<div class="row"><span>合わせる</span><select data-align="${i}"><option value="none">中央に置く</option>${hs.map((h, j) => (h.csk || (h.d < 20 && j !== p.hole && hs.some((q) => q.d >= 20)) ? '' : roles.map(([a, l]) => `<option value="${a}:${j}" ${p.align === a && p.hole === j ? 'selected' : ''}>${l} ← ${esc(h.label)}（高さ ${fmtNum(h.y, 1)}）</option>`).join(''))).join('')}</select></div>`}
      ${num(k + '.dx', 'ずらす 横（＋で先端へ）')}${num(k + '.dy', 'ずらす 高さ')}`}
      ${p.memo ? `<p class="note">${p.memo.includes('【') ? '' : '※ '}${esc(p.memo).replace(/【[^】]*】/, (m) => `<i class="est${m === EST_HEAD.要実測 ? ' need' : ''}">${m.slice(1, -1)}</i> `)}</p>` : ''}</div>`; }).join('')}
    <div class="btns"><button class="primary" data-act="tpl">＋ テンプレートから</button><button class="primary" data-act="from3d">＋ 3D のモデルから</button>${EDITION ? '' : '<button data-act="tabs">＋ 2D の図面から</button>'}<button data-act="dxf">＋ DXF</button></div>
  </section>
  <section><h3>取付の確認</h3>
    ${checks.length ? `<ul class="checks">${checks.map((c) => `<li class="${c.k}">${esc(c.s)}</li>`).join('')}</ul>` : '<p class="note">扉に付けた板がありません。</p>'}
    ${C.on && C.prov.length ? '<p class="note">ケースの寸法に「仮」があるので、結果は目安です。</p>' : ''}
  </section>
  <section><h3>決まったら</h3>
    <button class="primary wide" data-act="send">この組み合わせを 3D で編集</button>
    <p class="note">扉・錠ケースと、扉に付けた板を 3D の画面に送ります。穴を足す、形を直す、3D プリントするときに使います。${st.plates.some((p) => p.on && p.face === 'free') ? '「単品」の板は送りません。' : ''}</p>
  </section>
  <section><h3>${chk('section.on', '断面で見る')}</h3>
    ${sec.on ? `<div class="row"><span>切る向き</span>${seg('section.axis', [['x', '横位置'], ['y', '高さ'], ['z', '厚み']])}</div>
    <div class="row"><input type="range" id="sec-pos" min="${r[0]}" max="${r[1]}" step="0.5" value="${sec.pos}" aria-label="切る位置"><input type="text" inputmode="decimal" data-num="section.pos" value="${fmtNum(sec.pos)}"><span class="unit">mm</span></div>
    <div class="btns"><button data-set="section.flip" data-val="${!sec.flip}">残す側を反対に</button><button data-act="seccyl">軸の中心で切る</button></div>` : ''}
  </section>
  <section><h3>表示</h3>
    <div class="row"><span>回転の支点</span><select id="pv" aria-label="回転の支点">${PIVOTS.map(([v, t]) => `<option value="${v}" ${pivotMode() === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
    <p class="note">ここの原点は、扉の先端の、ハンドルの高さです。3D の画面と同じ設定です。</p>
  </section>
  <section><h3>書き出し</h3>
    <div class="row"><span>部品</span><select id="exp-what"><option value="plates">表示中の板すべて</option>${bodies.map((b) => `<option value="${b.key}" ${expWhat === b.key ? 'selected' : ''}>${esc(b.name)}${b.key[0] === 'p' ? `（${b.prisms[0].frame.x[0] < 0 ? '内' : st.plates.find((p) => 'p' + p.id === b.key).face === 'out' ? '外' : '単品'}）` : ''}</option>`).join('')}<option value="all" ${expWhat === 'all' ? 'selected' : ''}>表示中のものすべて</option></select></div>
    <div class="row"><span>向き</span><select id="exp-lay"><option value="flat">寝かせて並べる（印刷用）</option><option value="as" ${expLay === 'as' ? 'selected' : ''}>画面の配置のまま</option></select></div>
    <label class="row xname"><span>ファイル名</span><input type="text" id="exp-name" value="${esc(expName)}" placeholder="${esc(autoTitle(expPicks()))}" autocomplete="off"></label>
    <div class="btns"><button data-exp="stl">STL</button><button data-exp="3mf">3MF</button><button data-exp="step">STEP</button></div>
    <p class="note">STEP は穴や皿を正確な円筒・円すいで書くので、Fusion で続きを編集できます（扉とシリンダーは STEP に入りません）。</p>
  </section>`;
  el.scrollTop = top;
  if (foc) { const f = el.querySelector(foc); if (f) { f.focus({ preventScroll: true }); if (f.type === 'text') f.select(); } }
}
function secRange() {
  const i = 'xyz'.indexOf(st.section.axis); let a = Infinity, b = -Infinity;
  for (const q of bodies) { const x = q.solid.boundingBox(); a = Math.min(a, x.min[i]); b = Math.max(b, x.max[i]); }
  return a < b ? [Math.floor(a), Math.ceil(b)] : [-100, 100];
}
const MINS = { h: 0, T: 5, t: 0.1, d: 0.5, thick: 1, frontW: 1, frontT: 0.1, cylD: 1, levD: 1, bs: 10, pitch: -1e3, back: 5, top: 5, bottom: 5, frontTop: 5, frontBottom: 5 };
const panel = $('panel');
panel.addEventListener('change', (e) => {
  const t = e.target, D = t.dataset;
  if (D.num) {
    const v = evalExpr(t.value.replace(/^[-−ー－]/, '0-')), k = D.num.split('.').pop();
    if (!isFinite(v) || v < (MINS[k] ?? -1e4) || v > 1e4) { toast(isFinite(v) ? `${MINS[k] !== undefined ? `${MINS[k]} 以上の` : '10000 以内の'}数字を入れてください` : '数字か式（例: 1200/2）を入れてください'); t.value = fmtNum(get(D.num)); return; }
    set(D.num, v); if (D.num === 'door.bs') caseBack(st.case.id, st.case.dims, v);
    if (D.num.startsWith('case.dims.')) st.case.prov = st.case.prov.filter((x) => x !== k);
    commitLater(); if (D.num.startsWith('plates.')) seeSide(st.plates[+D.num.split('.')[1]]);
  } else if (D.chk) { set(D.chk, t.checked); if (D.chk === 'section.on' && t.checked) secCenter(); commit(); }
  else if (D.align) { const p = st.plates[+D.align], [a, h] = t.value.split(':'); p.align = a; p.hole = +(h || 0); commit(); seeSide(p); }
  else if (t.id === 'case-sel') setCase(t.value);
  else if (t.id === 'old-sel') setOld(t.value);
  else if (t.id === 'pv') setPivotMode(t.value);
  else if (t.id === 'sec-pos') commit();
  else if (t.id === 'exp-what') { expWhat = t.value; expName = ''; $('exp-name').value = ''; $('exp-name').placeholder = autoTitle(expPicks()); }
  else if (t.id === 'exp-name') expName = fileTitle(t.value);
  else if (t.id === 'exp-lay') expLay = t.value;
});
panel.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset.num) e.target.dispatchEvent(new Event('change', { bubbles: true })); });
panel.addEventListener('toggle', (e) => { if (e.target.id === 'dims') openDims = e.target.open; else if (e.target.id === 'olds') openOld = e.target.open; }, true);
panel.addEventListener('input', (e) => { if (e.target.id !== 'sec-pos') return; st.section.pos = +e.target.value; panel.querySelector('[data-num="section.pos"]').value = fmtNum(st.section.pos); showBodies(); });
function secCenter() { const s = st.section; s.pos = s.axis === 'x' ? levX() : 0; s.flip = s.axis === 'x' && st.door.side === 'L'; }
panel.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const D = b.dataset;
  if (D.oldbs) { setOld(st.door.oldLock.id, +D.oldbs); return; }
  if (D.set) {
    const old = get(D.set), v = JSON.parse(D.val); set(D.set, v); if (D.set === 'door.bs') caseBack(st.case.id, st.case.dims, v);
    if (D.set === 'section.axis') secCenter();
    if ((D.set === 'door.side' || D.set === 'door.bs') && old !== v && st.section.on && st.section.axis === 'x') secCenter();
    if (D.set.endsWith('.face') && old === 'free' && v !== 'free') { const p = st.plates[+D.set.split('.')[1]]; if (p.align === 'none') autoAlign(st, p); }
    commit(); if (D.set === 'door.side' || D.set.endsWith('.face')) setView('iso'); if (D.set.endsWith('.face')) seeSide(st.plates[+D.set.split('.')[1]], true); return;
  }
  if (D.exp) { doExport(D.exp); return; }
  switch (D.act) {
    case 'del': st.plates.splice(+D.i, 1); commit(); toast('板を消しました（「戻す」で元に戻せます）'); break;
    case 'addold': st.door.old.push({ d: 38, x: st.door.bs, y: st.case.dims.pitch + 20 }); commit(); break;
    case 'delold': st.door.old.splice(+D.i, 1); commit(); break;
    case 'delex': st.door.oldEx.splice(+D.i, 1); commit(); break;
    case 'prev': case 'next': { const p = st.plates[+D.i], l = swapList(p), n = l.findIndex((t) => t.id === srcOf(p)); swapPlate(p, l[n < 0 ? (D.act === 'next' ? 0 : l.length - 1) : (n + (D.act === 'next' ? 1 : -1) + l.length) % l.length].id); commit(); seeSide(p); break; }
    case 'send': send3D(); break;
    case 'swap': tplDialog(st.plates[+D.i]); break;
    case 'casereset': { const { dims, prov } = caseStart(st.case.id, st.door.bs); Object.assign(st.case, { dims, prov }); caseBack(st.case.id, dims, st.door.bs); commit(); break; }
    case 'seccyl': secCenter(); commit(); break;
    case 'tpl': tplDialog(); break;
    case 'from3d': partsDialog(); break;
    case 'turn': case 'flip': { const p = st.plates[+D.i], h = p.align !== 'none' && holeOf(p); (D.act === 'turn' ? turnPart : flipPart)(p); if (h) p.hole = Math.max(0, holeAfter(p, h, D.act)); commit(); break; }
    case 'tabs': tabsDialog(); break;
    case 'dxf': $('file').value = ''; $('file').click(); break;
  }
});

// ============================================================
// 板を追加（テンプレート・2D 版の図面・DXF）
// ============================================================
const dlg = $('dlg');
dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('.cancel')) dlg.close(); });
function addAndShow(part, face) { const p = addPlate(st, part, face); commit(); setView('iso'); seeSide(p, true); dlg.close(); }
// old = 入れ替える板（なければ追加）
function tplDialog(old) {
  const cyl = !!old?.cyl, face = old && old.face !== 'free' ? old.face : 'out', all = old ? TPL.filter((t) => !!t.cyl === cyl && (!cyl || t.cyl.side === old.cyl.side)) : TPL, fit = cyl ? [] : fitTpls(face), fid = new Set(fit.map((t) => t.id));
  const mate = old && !cyl && old.face !== 'free' && st.plates.find((p) => p !== old && p.on && !p.cyl && p.face === (old.face === 'out' ? 'in' : 'out')), box = (c, t, on) => `<label class="opt"><input type="checkbox" class="${c}" ${on ? 'checked' : ''}> ${t}</label>`;
  dlg.innerHTML = `<h3>${old ? `「${esc(old.name)}」を別の品に替える` : 'テンプレートから板を追加'}</h3>${tplMakerSelect(all)}<input type="text" placeholder="絞り込み（例: AU、LA、90×250、φ38）" aria-label="絞り込み">
    ${cyl ? '' : box('only', `${esc(caseOf().name)} の穴の位置に合うエスカッションだけ（${fit.length} 点）`, old && old.face !== 'free' && fit.length)}${mate ? box('both', `${old.face === 'out' ? '内側' : '外側'}の「${esc(mate.name)}」も同じ品に替える`, srcOf(mate) === srcOf(old)) : ''}<div class="grid"></div><p class="note">テンプレートは参考です。加工の前に、実際の図面や実物と照らし合わせてください。</p><button class="cancel">閉じる</button>`;
  const g = dlg.querySelector('.grid'), only = dlg.querySelector('.only'), text = dlg.querySelector('input[type=text]'), size = (o) => (o.type === 'circle' ? `φ${o.D}` : `${o.W}×${o.H}`);
  const hay = (t) => `${t.kind} ${t.name} ${t.code || ''} ${size(t.outline)} ${(t.features || []).map((f) => (f.d ? 'φ' + f.d : '')).join(' ')}`.toLowerCase();
  const relabel = tplFoldInit(g, dlg.querySelector('.tpl-fold'), () => !!text.value.trim() || !!only?.checked);
  const list = () => { const w = text.value.toLowerCase().replace(/[x*]/g, '×').split(/\s+/).filter(Boolean), src = only?.checked && !tplEdit ? fit : all; g.innerHTML = tplGroups(src.filter((t) => tplMakerHit(t) && w.every((x) => hay(t).replace(/x/g, '×').includes(x))), (t) => `<button data-t="${t.id}" ${(old && srcOf(old)) === t.id ? 'class="now"' : ''}>${t.cyl ? cylSvg(t.cyl, 'width="120" height="120" ') : P.profileSVG(P.templateProfile(t))}<span>${esc(t.name)}<br>${size(t.outline)}${(old && srcOf(old)) === t.id ? '<br>（今の品）' : ''}</span>${tplBadge(t)}</button>`, w.length > 0 || src === fit, 'display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px;padding:8px 0') || `<p class="note">見つかりません${only?.checked ? '。「合うエスカッションだけ」のチェックを外すと、ほかの品も出ます' : ''}</p>`; relabel(); };
  text.addEventListener('input', list); only?.addEventListener('change', list); list();
  dlg.querySelector('.tpl-maker').addEventListener('change', (e) => { tplMaker = e.target.value; list(); });
  g.addEventListener('click', (e) => { const b = e.target.closest('[data-t]'); if (!b) return; const id = b.dataset.t, t = TPL.find((x) => x.id === id), strike = !t.cyl && t.kind !== 'エスカッション';
    if (old) { const both = mate && dlg.querySelector('.both').checked; swapPlate(old, id); if (both) swapPlate(mate, id); commit(); seeSide(old); dlg.close(); toast(`「${t.name}」に替えました${both ? '（内側・外側とも）' : ''}`); return; }
    addAndShow(fromTemplate(id), strike ? 'free' : t.cyl ? t.cyl.side : 'out'); });   // 扉に付けない品は単品で置く
  dlg.showModal();
}
// 回した・裏返したあと、同じ穴を探す（並びは変わらないが、念のため位置で見る）
function holeAfter(p, h, act) { const q = act === 'turn' ? { x: -h.y, y: h.x } : { x: -h.x, y: h.y }; return P.profileMarks(p.profile).holes.findIndex((o) => Math.hypot(o.x - q.x, o.y - q.y) < 0.01); }
function add3D(q, uid) {
  let p; try { p = from3D(q, uid); if (!p.profile.length) throw new Error('輪郭がない'); } catch (e) { console.error(e); toast(`「${q.name}」の形は取り込めませんでした`); return; }
  addAndShow(p, 'out'); toast(`「${p.name}」を扉の外側に付けました。向きや合わせる穴は「板・押し出し」で変えられます`);
}
function partsDialog() {
  const src = partsFrom3D(), l = src?.parts || [], view1 = (q) => { try { return P.profileSVG(from3D(q, src.uid).profile); } catch { return ''; } };
  dlg.innerHTML = `<h3>3D のモデルから板を追加</h3><p class="note">${l.length ? `3D の画面の「${esc(src.name)}」のボディです。広い面を扉に当てます。3D の画面で形を直してから「合うか調べる」を開くと、ここの板も新しくなります。` : '使えるボディがありません。3D の画面で板を作ってから、「鍵屋」の「合うか調べる」を押してください。'}</p>
    ${src?.bad?.length ? `<p class="note">渡せなかったボディ: ${esc(src.bad.join('、'))}</p>` : ''}
    <div class="grid">${l.map((q, i) => `<button data-i="${i}">${view1(q)}<span>${esc(q.name)}<br>厚み ${fmtNum(q.t, 2)}</span></button>`).join('')}</div><button class="cancel">閉じる</button>`;
  dlg.querySelector('.grid').onclick = (e) => { const b = e.target.closest('[data-i]'); if (b) add3D(l[+b.dataset.i], src.uid); };
  dlg.showModal();
}
function addShapesPart(shapes, name) {
  const { profile, open } = P.shapesProfile(shapes);
  if (!profile.length) { toast('閉じた輪郭が見つかりません（線がつながっているか確かめてください）'); return; }
  addAndShow({ name, src: '2d', profile, t: 3, memo: open ? `閉じていない線 ${open} 本は使っていません` : '' }, 'free');
}
function tabsDialog() {
  const idx = json(localStorage.getItem(TABS_KEY));
  const docs = (idx?.tabs || []).map((t) => ({ name: t.name || 'スケッチ', d: json(localStorage.getItem(TABS_KEY + '.' + t.id)) })).filter((x) => x.d?.pts && x.d.ents);
  dlg.innerHTML = `<h3>2D 版の図面から押し出し</h3><p class="note">LOCKSMITHCAD（2D）で開いているタブの、閉じた輪郭を板にします。二重の円（同じ中心）は皿穴になります。作図線は使いません。</p>
    <div class="grid"></div><button class="cancel">閉じる</button>`;
  const items = docs.flatMap(({ name, d }) => {
    const used = (d.layers || []).filter((l) => P.docShapes(d, l.id).length), all = [{ name, sh: P.docShapes(d) }];
    return used.length > 1 ? [...all, ...used.map((l) => ({ name: `${name} / ${l.name}`, sh: P.docShapes(d, l.id) }))] : all;
  }).map((x) => ({ ...x, pr: P.shapesProfile(x.sh).profile })).filter((x) => x.pr.length);
  const g = dlg.querySelector('.grid');
  g.innerHTML = items.map((x, i) => `<button data-i="${i}">${P.profileSVG(x.pr)}<span>${esc(x.name)}</span></button>`).join('') || '<p class="note">使える図面がありません。2D 版で閉じた輪郭を描いてから開き直してください。</p>';
  g.addEventListener('click', (e) => { const b = e.target.closest('[data-i]'); if (b) addShapesPart(items[+b.dataset.i].sh, items[+b.dataset.i].name); });
  dlg.showModal();
}
$('file').addEventListener('change', async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try { addShapesPart(importDXF(decodeDXF(await f.arrayBuffer())), f.name.replace(/\.dxf$/i, '')); } catch (err) { console.error(err); toast('DXF を読み込めませんでした'); }
});

// ============================================================
// 書き出し
// ============================================================
function exportData(kind, what, lay) {
  const pickd = bodies.filter((b) => what === 'all' || (what === 'plates' ? b.key[0] === 'p' : b.key === what)).filter((b) => kind !== 'step' || (b.prisms && !b.cyl && !b.mesh));   // シリンダーの円すいは STEP に書けない
  if (!pickd.length) return null;
  const mark = S.markSolids(); let x = 0;
  const parts = pickd.map((b) => {
    if (lay !== 'flat' || !b.prisms) return b;
    if (b.cyl) { const p = st.plates.find((q) => 'p' + q.id === b.key), r = p.cyl.ring.d0 / 2, s = S.cylinderBody(p.cyl, { o: [x + r, r, Math.max(0, -b.cyl.h.bot - b.cyl.dz)], x: [1, 0, 0], y: [0, 1, 0] }, b.cyl.dz); x += r * 2 + 5; return { ...b, solid: s, prisms: null }; }
    if (b.mesh) { const p = st.plates.find((q) => 'p' + q.id === b.key), bx = P.profileBox(p.profile), s = S.meshSolid(meshOf(p), { o: [x - bx.x0, -bx.y0, 0], x: [1, 0, 0], y: [0, 1, 0] }); x += bx.x1 - bx.x0 + 5; return { ...b, solid: s, prisms: null }; }
    // 寝かせる: 板は裏を下に、ケースは側面を下に（フロントの幅の分だけ持ち上げる）
    const main = b.prisms[0], z = b.key === 'case' ? Math.max(st.case.dims.frontW / 2, st.case.dims.thick / 2) : 0;
    const bx = P.profileBox(b.prisms[1]?.dz === 0 ? b.prisms[1].profile : main.profile);
    let prisms;
    if (b.key !== 'case') { prisms = b.prisms.map((q) => ({ ...q, frame: { o: [x - bx.x0, -bx.y0, q.dz || 0], x: [1, 0, 0], y: [0, 1, 0] } })); x += bx.x1 - bx.x0 + 5; }
    else { const inv = b.prisms.map((q) => turned(q.frame)); prisms = b.prisms.map((q, i) => ({ ...q, frame: { ...inv[i], o: [inv[i].o[0] + x - bx.x0, inv[i].o[1] + st.case.dims.frontBottom, inv[i].o[2] + z] } })); x += bx.x1 - bx.x0 + st.case.dims.frontT + 5; }
    return { ...b, prisms, solid: null };
  });
  const title = expName || autoTitle(pickd); if (parts.length === 1) parts[0] = { ...parts[0], name: title };
  let data;
  if (kind === 'step') data = stepFile(parts.flatMap((b) => b.prisms.map((q, i) => ({ ...q, name: i ? `${b.name} ${q.name}` : b.name }))), title);
  else { const ms = parts.map((b) => ({ name: b.name, ...S.solidMesh(b.solid || S.unionSolids(b.prisms.map(S.prismSolid))) })); data = kind === 'stl' ? stlFile(ms) : mf3File(ms); }
  S.freeSolids(mark);
  return { data, title };
}
async function doExport(kind) {
  const r = exportData(kind, expWhat, expLay), left = kind === 'step' && bodies.filter((b) => b.mesh && (expWhat === 'all' || expWhat === 'plates' || b.key === expWhat));
  if (left?.length && !r) { toast('この形の STEP は、3D の画面の「3D プリント」から書き出してください'); return; }
  if (!r) { toast(kind === 'step' && expWhat !== 'plates' ? '扉とシリンダーは STEP に書き出せません（STL・3MF を使うか、シリンダーは 3D 版で開いて書き出してください）' : '書き出すものが表示されていません'); return; }
  const keep = expName, q = await putExport(kind, r.title, (t) => { if (t === r.title) return r.data; try { expName = t; return exportData(kind, expWhat, expLay).data; } finally { expName = keep; } }); if (!q) return;
  toast(`${q.name} を書き出しました${left?.length ? `（${left.map((b) => b.name).join('、')} は入っていません。3D の画面から書き出してください）` : ''}`);
}

// ============================================================
// 起動
// ============================================================
let toastT = 0;
function toast(s) { const t = $('toast'); t.textContent = s; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3500); }
function refresh() {
  bodies = buildBodies(); const checks = lessonEnv.checks = runChecks(bodies); solidMark = S.markSolids();
  if (!bodies.some((b) => b.key === expWhat) && expWhat !== 'all') expWhat = 'plates';
  showBodies(); renderPanel(checks); if (mpts.length) setMeasure(measuring); $('b-undo').disabled = !undo.length; $('b-redo').disabled = !redo.length;
}
document.querySelector('.views').addEventListener('click', (e) => { const v = e.target.dataset.view; if (v) setView(v); });
$('b-measure').addEventListener('click', () => setMeasure(!measuring));
$('b-undo').addEventListener('click', doUndo); $('b-redo').addEventListener('click', doRedo);
addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });   // ブラウザの「戻る」で開いたときも、3D の画面の新しい形を使う
$('b-panel').addEventListener('click', () => panel.classList.toggle('closed'));
addEventListener('keydown', (e) => {
  if (dlg.open || e.target.matches?.('input[type=text]')) return;
  const k = e.key.toLowerCase(), mod = e.ctrlKey || e.metaKey;
  if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); doRedo(); } else if (mod && k === 'z') { e.preventDefault(); doUndo(); } else if (e.key === 'Escape') setMeasure(false);
});
const ver = /v=(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})/.exec(document.querySelector('script[type=module]').src);
if (ver) $('ver').textContent = verText('cad3d', ver.slice(1));
try {
  await S.initSolid(new URL('../vendor/manifold.wasm?v=4.0.0', import.meta.url).href);
  initView();
  try { refresh(); } catch (e) { console.error(e); st = initialState(); last = JSON.stringify(st); refresh(); toast('前回のデータを読み込めなかったので、最初の状態で開きました'); }
  if (!applyLink()) syncParts(); setView('iso'); $('busy').hidden = true;
  const add = /^#add=(.+)/.exec(location.hash);
  if (add) { history.replaceState(null, '', location.pathname + location.search); const src = partsFrom3D(), q = src?.parts.find((x) => x.id === decodeURIComponent(add[1])); if (q && !st.plates.some((p) => p.from?.uid === src.uid && p.from.id === q.id)) add3D(q, src.uid); }
  if (LESSON) lessonFit(lessonEnv, () => { localStorage.removeItem(STATE_KEY); });
  // インストールしたアプリ: この画面のときにアイコンやファイルが押されたら、その画面へ移る（3D のアイコンだけなら、このまま）
  if ('launchQueue' in window) window.launchQueue.setConsumer(async (q) => {
    try { if (await launchPass(q, '../cad/', () => { location.href = '../cad/'; }) || !q.files?.length) return; await launchPass(q, './', () => { location.href = './'; }); } catch (e) { console.error(e); toast('ファイルを開けませんでした'); }
  });
  window.cad3d = { get st() { return st; }, set st(v) { st = v; commit(); }, eye: () => cam.position.clone().sub(ctl.target).normalize().toArray(), exportData, get bodies() { return bodies; }, P, S, TPL };   // 動作確認用
} catch (e) { console.error(e); $('busy').textContent = '3D を表示できませんでした。ブラウザを新しくするか、別のブラウザで開いてください。'; }
