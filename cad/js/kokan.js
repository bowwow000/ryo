'use strict';
// ============================================================
// 錠の交換: 今の扉 → 新しい錠 → 加工とエスカ → 3D で確認 → 出力 を、順に進む。3D が入っていない一式（2D だけ）では「3D で確認」を飛ばす
//   図面を描かずに、テンプレートの寸法だけで進める。計算は place.js・recommend.js・esc-own.js・kokan-print.js と同じもの
//   途中の内容はブラウザに残す（KJ_KEY）。3D の画面（cad3d/fit.html?kokan=1）へは sessionStorage の KJ_3D で渡す
//   座標: 扉の先端が x = 0、前の錠の下端が y = 0。先端が右の扉は、錠の軸が負の側
// ============================================================
const KJ_KEY = IS_PREVIEW ? 'sketchcad.preview.kokan' : 'sketchcad.kokan', KJ_3D = KJ_KEY + '3d';
const kj3dOn = () => EDITION !== '2d';
const kjSteps = () => [0, 1, 2, 3, 4].filter((i) => i !== 3 || kj3dOn()), kjNext = (d) => { const l = kjSteps(); return l[l.indexOf(kj.i) + d]; };   // 使う画面
const KJ_STEP = ['今の扉', '新しい錠', '加工とエスカ', '3D で確認', '出力'], KJ_ESC = '#13804a';
let kj = null, kjBox = null, kjMore = false, kjCalc = null;
const kjNew = () => ({ i: 0, T: 40, W: 900, dir: 1, old: 'caseLA', obs: 64, neu: 'caseAU', nbs: 76, y: null, esc: null, own: null, off: [], gap: 0, site: '' });
const kjSets = (id) => { const q = templateById(id).lock; return (q.sets || [[q.bs]]).map((v) => v[0]); };
const kjBs = (id, want) => { const l = kjSets(id); return l.includes(want) ? want : l.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a)); };
const kjKey = () => (lsKjOn() ? KJ_KEY + '.lesson' : KJ_KEY);   // 練習の間は、ふだんの内容に触らない
const kjSave = () => { try { localStorage.setItem(kjKey(), JSON.stringify(kj)); } catch { /* 残せなくても使える */ } };
function kjLoad() {
  const v = safeJSON(localStorage.getItem(kjKey())), s = kjNew(), has = (id) => CASE_TPL.some((t) => t.id === id); if (!v || typeof v !== 'object') return s;
  for (const k in s) if (v[k] !== undefined) s[k] = v[k];
  if (!has(s.old) || !has(s.neu) || s.old === s.neu) return kjNew();
  s.obs = kjBs(s.old, s.obs); s.nbs = kjBs(s.neu, s.nbs); s.i = kjSteps().includes(s.i) ? s.i : 0; s.gap = 0; s.dir = s.dir < 0 ? -1 : 1; if (s.own && !(s.own.v && s.own.v.ord && Array.isArray(s.own.v.ds))) s.own = null; if (!Array.isArray(s.off)) s.off = []; return s;
}
// 図面に置かずに使う錠（recommend.js の findLocks と同じ形）
function kjLock(id, bs, y = 0) { const t = caseVariant(templateById(id), bs), q = t.lock; return { id: 'kj:' + t.id, layer: t.layer, t, q, x: kj.dir * q.bs, y, tip: 0, short: t.layer.replace(/^(MIWA|GOAL) /, '').replace(/ ケース/, '') }; }
// ハンドル（どちらかになければシリンダー、フロント）の高さをそろえたときの、新しい錠の下端
const kjLevel = (o, n) => { const m = new Map(placeMarks(n)), h = placeMarks(o).find((v) => m.has(v[0])); return h ? h[1] - m.get(h[0]) : 0; };
// いま選んでいる組の計算。錠・高さが変わったときだけやり直す
function kjPair() {
  const key = [kj.old, kj.obs, kj.neu, kj.nbs, kj.dir, kj.y].join(); if (kjCalc && kjCalc.key === key) return kjCalc;
  const old = kjLock(kj.old, kj.obs), n0 = kjLock(kj.neu, kj.nbs), opts = placeOptions(old, n0), op = opts.find((o) => kj.y !== null && Math.abs(o.y - kj.y) < 0.05) || opts[0], neu = { ...n0, y: op.y };
  kj.y = op.y; const k2 = [kj.old, kj.obs, kj.neu, kj.nbs, kj.dir, kj.y].join();
  if (kj.own && kj.own.key !== k2) kj.own = { key: k2, v: ownAuto(old, neu, { ord: kj.own.v.ord }) };
  kjCalc = { key: k2, old, neu, opts, op, D: kokanData(old, neu), bod: bodyFits(old, neu), res: recommendEsc(old, neu), none: escNone(old, neu), st: null };
  const c = kjCalc, ok = kj.esc === 'own' || kj.esc === 'none' || c.bod.some((b) => 'body:' + b.type === kj.esc) || c.res.some((r) => 'tpl:' + r.t.id === kj.esc);
  if (!ok) { const b = c.bod.find((v) => v.ok), r = c.res[0]; kj.esc = b ? 'body:' + b.type : c.none ? 'none' : r && r.rank === 0 ? 'tpl:' + r.t.id : 'own'; }
  return c;
}
// 「新しい錠」の画面で使う軽い計算。高さの候補（市販のエスカとの組み合わせ）は、次の画面へ進んだときに調べる
function kjNow() {
  if (kj.i !== 1) return kjPair(); const old = kjLock(kj.old, kj.obs), neu = kjLock(kj.neu, kj.nbs); neu.y = kj.y ?? kjLevel(old, neu); return { old, neu, D: kokanData(old, neu) };
}
function kjOwn() {   // 自作の板 { v, t, at, res }
  const c = kjPair(); if (!kj.own) kj.own = { key: c.key, v: ownAuto(c.old, c.neu, { ord: { ...ownOrd(), site: kj.site } }) };   // 現場名は、この画面で入れたもの（開いている図面の題は使わない）
  const v = kj.own.v; if (!c.st || c.st.v !== v) { const t = ownTemplate(v, c.old, c.neu), at = { x: c.neu.x - v.ax, y: ownLow(c.neu) - v.ay }; c.st = { v, t, at, res: ownCheck(v, t, at, c.old, c.neu) }; }
  return c.st;
}
// 選んでいるエスカ。{ name, parts: [{ t, at, dash }], care: [], bad }。エスカなしは parts が空
function kjEsc() {
  const c = kjPair();
  if (kj.esc === 'own') { const s = kjOwn(), bad = s.res.err.length > 0; return { name: '自作エスカ', parts: bad ? [] : [{ t: s.t, at: s.at }], care: [...s.res.err, ...s.res.care], bad }; }
  const b = c.bod.find((v) => 'body:' + v.type === kj.esc); if (b) return { name: `エスカなし（${b.t.name}）`, body: b, parts: b.parts, care: b.sides.filter((s) => s.bad.length).map(bodyText) };
  const r = c.res.find((v) => 'tpl:' + v.t.id === kj.esc); if (r) return { name: r.t.name, parts: [{ t: r.t, at: r.at }], care: [...r.todo.map((s) => 'エスカの' + s), ...r.care, ...(r.t.est || r.t.read ? [tplEstText(r.t)] : [])], tpl: r.t };
  if (c.none) return { name: 'エスカなし', parts: [], care: c.none.care };
  return { name: 'エスカなし', parts: [], care: ['エスカで隠さないので、前の穴が見えないかを確かめる'] };
}
const kjWarn = () => { const c = kjNow(); return [...(kj.T > 0 ? [] : ['扉の厚みが入っていない']), ...kokanCares(c.D, { T: kj.T, gap: kj.gap }), ...[c.old, c.neu].filter((l) => l.t.read || l.t.est).map((l) => `${l.short} は、はっきりしない寸法がある。実物で測る`)]; };

// ---------- 図 ----------
const kjPath = (t) => templateShapes(t).map((g) => {
  if (g.t === 'c') return `<circle cx="${g.c.x}" cy="${g.c.y}" r="${g.r}"/>`; if (g.t === 'l') return `<path d="M${g.a.x} ${g.a.y}L${g.b.x} ${g.b.y}"/>`;
  const a = G.add(g.c, G.polar(g.r, g.a0)), b = G.add(g.c, G.polar(g.r, g.a1)); return `<path d="M${a.x} ${a.y}A${g.r} ${g.r} 0 ${G.wrap2pi(g.a1 - g.a0) > Math.PI ? 1 : 0} 1 ${b.x} ${b.y}"/>`;
}).join('');
// 今の扉（全体と、錠のまわり）。高さ 2000・錠の高さは見本
function kjDoor() {
  const l = kjLock(kj.old, kj.obs), o = kokanLock(l, (l.q.main.find(isLever) || l.q.main[0]).y), d = kj.dir, W = kj.W > 0 ? kj.W : 900, X = (u) => (d > 0 ? u : W - u), hy = 1000, b = o.bodies;
  const lo = Math.min(...b.map((v) => v.f0)) - 25, hi = Math.max(...b.map((v) => v.f1), ...o.holes.map(kTop)) + 25, k = Math.min(1700 / (hi - lo), 1000 / (o.deep + 90)), bx = W + 220, x0 = bx + (d > 0 ? 60 * k : (o.deep + 30) * k), w = 1.1, line = `fill="none" stroke="${KP.old}" stroke-width="${w}"`;
  const big = `<g transform="translate(${x0} ${-1000 + (hi + lo) / 2 * k}) scale(${k})"><path d="M${d * (o.deep + 30)} ${-hi}H0V${-lo}H${d * (o.deep + 30)}" fill="#fbf7f0" stroke="${KP.ink}" stroke-width="${w}"/>${b.map((v) => kRect(d * o.ft, d * o.deep, v.c0, v.c1, line + ' stroke-dasharray="5 3"') + kRect(0, d * o.ft, v.f0, v.f1, `fill="${KP.old}" fill-opacity=".25" stroke="${KP.old}" stroke-width="${w}"`)).join('')}${o.holes.map((h) => kHole(h.m, d * o.bs, h.y, line)).join('')}${kDimH(0, d * o.bs, -lo + 12, `バックセット ${kn(o.bs)}`, 9, KP.old, -(o.holes[0]?.y ?? 0))}</g>`;
  const right = x0 + (d > 0 ? (o.deep + 90) * k : 60 * k);
  return `<svg viewBox="-120 -2140 ${right + 160} 2340" role="img" aria-label="今の扉"><rect x="0" y="-2000" width="${W}" height="2000" fill="#fbf7f0" stroke="${KP.ink}" stroke-width="6"/>${b.map((v) => `<rect x="${d > 0 ? 0 : W - 14}" y="${-hy - v.f1}" width="14" height="${v.f1 - v.f0}" fill="${KP.old}"/>`).join('')}${o.holes.filter((h) => h.main).map((h) => (isLever(h.m) ? `<circle cx="${X(o.bs)}" cy="${-hy - h.y}" r="26" fill="${KP.old}"/><path d="M${X(o.bs)} ${-hy - h.y}h${d * 115}" stroke="${KP.old}" stroke-width="20" stroke-linecap="round"/>` : `<circle cx="${X(o.bs)}" cy="${-hy - h.y}" r="22" fill="none" stroke="${KP.old}" stroke-width="8"/>`)).join('')}
    ${kj.W > 0 ? kDimH(0, W, 80, `扉幅 ${kn(W)}`, 60, KP.ink, 0) : ''}${big}${kText(W / 2, -2040, '外から見た扉', 'font-size="52" text-anchor="middle"')}${kText((bx + right) / 2, -2040, '錠のまわり', 'font-size="52" text-anchor="middle"')}</svg>`;
}
// 前の錠・新しい錠・削る所・エスカを重ねた図
function kjFig(esc) {
  const { D: { o, n }, neu } = kjNow(), d = kj.dir, g = kj.gap || 0, X = (u) => d * u, y0 = neu.y + (neu.q.main.find(isLever) || neu.q.main[0]).y, w = 1.1, ps = esc ? kjEsc().parts : [];
  const lo = Math.min(...[...o.bodies, ...n.bodies].map((b) => b.f0), ...ps.map((p) => p.at.y - y0)) - 22, hi = Math.max(...ps.map((p) => p.at.y - y0 + (p.t.outline.H || 0)), ...[...o.bodies, ...n.bodies].map((b) => b.f1), ...[...o.holes, ...n.holes].map(kTop)) + 22, R = Math.max(o.deep, n.deep) + 45, L = d > 0 ? 0 : -R;
  const all = (l, a, s = 0) => l.bodies.map((b) => kRect(X(l.ft), X(l.deep + s), b.c0 - s, b.c1 + s, a) + kRect(0, X(l.ft), b.f0, b.f1, a)).join(''), OL = `fill="none" stroke="${KP.old}" stroke-width="${w}" stroke-dasharray="5 2.5"`, NL = `fill="none" stroke="${KP.neu}" stroke-width="${w * 1.2}"`, NH = `fill="${KP.neu}" fill-opacity=".16" stroke="${KP.neu}" stroke-width="${w * 1.2}"`;
  const e = ps.map((p) => `<g transform="translate(${p.at.x} ${y0 - p.at.y}) scale(1 -1)" fill="none"><g stroke="#fff" stroke-width="4.5">${kjPath(p.t)}</g><g stroke="${KJ_ESC}" stroke-width="2.2" ${p.dash ? 'stroke-dasharray="7 4"' : ''}>${kjPath(p.t)}</g></g>`).join('');
  const tx = d > 0 ? R + 12 : 14, key = [[KP.cut, '橙 = 新しく削る所'], [KP.neu, '青 = 新しい錠'], [KP.old, '茶の点線 = 前の錠'], ...(e ? [[KJ_ESC, '緑 = ' + (kjEsc().body ? '錠の本体' : 'エスカ')], ...(ps.some((p) => p.dash) ? [[KJ_ESC, '（点線は室内側）']] : [])] : [])];
  return `<svg viewBox="${L - 16} ${-hi - 18} ${R + 118} ${hi - lo + 54}" role="img" aria-label="前の錠と新しい錠を重ねた図"><defs><pattern id="kj-h" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V5" stroke="${KP.cut}" stroke-width="1.6"/></pattern><mask id="kj-m" maskUnits="userSpaceOnUse" x="${L - 10}" y="${-hi}" width="${R + 20}" height="${hi - lo}"><rect x="${L - 10}" y="${-hi}" width="${R + 20}" height="${hi - lo}" fill="#fff"/>${all(o, 'fill="#000"', g)}</mask></defs>
    <path d="M${X(R)} ${-hi}H0V${-lo}H${X(R)}" fill="#fbf7f0" stroke="${KP.ink}" stroke-width="${w}"/><g mask="url(#kj-m)" opacity=".6">${all(n, 'fill="url(#kj-h)"', g)}</g>${all(o, OL)}${o.holes.map((h) => kHole(h.m, X(o.bs), h.y, OL)).join('')}${all(n, NL, g)}${n.holes.map((h) => kHole(h.m, X(n.bs), h.y, NH)).join('')}${e}
    ${kDimH(0, X(n.bs), -lo + 12, kn(n.bs), 8, KP.neu, 0)}${kDimH(0, X(o.bs), -lo + 26, kn(o.bs), 8, KP.old, 0)}${kText(0, -hi - 6, '扉の先端', `font-size="8" text-anchor="${d > 0 ? 'start' : 'end'}"`)}${key.map(([c, s], i) => kText(tx, -hi + 12 + i * 14, s, `font-size="8" fill="${c}"`)).join('')}</svg>`;
}
// 「出力」で出せる紙。{ k, name, to, w, h, svg, why, on }。why = 出せない理由。印を外した紙は kj.off に残す
function kjPapers() {
  const c = kjPair(), C = cutPaper(c.old, c.neu, { T: kj.T, W: kj.W, gap: kj.gap, site: kj.site }), cut = C.svg.split(/(?<=<\/svg>)(?=<svg)/), err = kj.esc === 'own' ? kjOwn().res.err : null, E = err && !err.length ? escPaper(c.old, c.neu, kjOwn()) : null;
  const why = err ? '寸法を直すと出せます: ' + err.join('、') : kj.esc.startsWith('tpl:') ? '市販のエスカを選んでいるので、作ってもらう図面はありません。「自作する」にすると出せます' : 'エスカを付けないので、図面はありません。「自作する」にすると出せます';
  return [{ k: 'door', name: '切り欠き図 1　扉の側', to: '作業者用・A4 横', w: C.w, h: C.h, svg: cut[0] }, { k: 'frame', name: '切り欠き図 2　枠の側', to: '作業者用・A4 横', w: C.w, h: C.h, svg: cut[1], why: cut[1] ? '' : 'ストライクの寸法がないので出せません' },
    { k: 'esc', name: 'エスカ図面', to: '金物屋用・A4 縦', ...(E && { w: E.w, h: E.h, svg: E.svg }), why: E ? '' : why }].map((p) => ({ ...p, on: !p.why && !kj.off.includes(p.k) }));
}
function kjPrint() {
  const c = kjPair(), on = kjPapers().filter((p) => p.on); if (!on.length) return;
  const name = on.every((p) => p.k === 'esc') ? 'エスカ図面' : on.some((p) => p.k === 'esc') ? '錠の交換' : '切り欠き図'; printPages(on, [name, `${c.old.short}→${c.neu.short}`, kj.site].filter(Boolean).join(' ')); toast('印刷の画面で「倍率: 100%（実際のサイズ）」「余白: なし」にしてください');
}

// ---------- 3D（合うか調べる）へ渡す ----------
function kj3D() {
  const { old, neu } = kjPair(), y0 = neu.y + (neu.q.main.find(isLever) || neu.q.main[0]).y, holes = [], ext = [], put = (d, dx, y) => holes.push({ d, x: Math.abs(old.x) + dx * kj.dir, y: y - y0 });
  for (const m of [...old.q.main, ...(old.q.holes || [])]) {
    const y = old.y + m.y, x = m.dx || 0; if (m.d) put(m.d, x, y); if (m.eye) { put(m.eye.d, x, y); for (const k of [-1, 1]) put(m.eye.r * 2, x + k * m.eye.p / 2, y); } if (m.pair) for (const k of [-1, 1]) put(m.pair.d, x + k * m.pair.p / 2, y); if (m.vpair) { put(m.vpair.d, x, y + m.vpair.up); put(m.vpair.d, x, y - m.vpair.dn); }
    const at = { x: Math.abs(old.x) + x * kj.dir, y: y - y0 }, side = { 室内側: 'in', 室外側: 'out' }[kSide(m)] || '';   // 丸でない穴は別の並び（oldEx）で渡す。角穴の y は下の辺、長穴は真ん中
    if (m.rect) { ext.push({ ...at, side, box: [m.rect.w, m.rect.h], ...(m.rect.r && { r: m.rect.r }) }); if (m.rect.notch) put(m.rect.notch.r * 2, x, y + m.rect.notch.up); }
    if (m.pill) ext.push({ ...at, side: 'in', chain: { type: 'pill', ...m.pill } });   // 長穴はサムターン側だけ
  }
  const E = kjEsc(), plates = [], add = (face, name, t, at, thick, tpl) => plates.push({ face, name, t, thick, tpl, x: at.x, y: at.y - y0 });
  if (E.body) for (const [k, face] of [['out', 'out'], ['in', 'in']]) { const [W, b0, b1, r] = neu.q.bodies.find((v) => v[0] === E.body.type)[1][k]; add(face, E.body.t.name, { outline: { type: 'rect', W, H: b1 - b0 }, cornerR: r, features: [], screws: false }, { x: neu.x - W / 2, y: neu.y + b0 }, KJ_BODY_T); }
  else for (const p of E.parts) for (const face of ['out', 'in']) add(face, E.tpl ? E.tpl.name : '自作エスカ', E.tpl ? null : { ...p.t, notes: undefined }, p.at, E.tpl ? null : kj.own.v.ord.t, E.tpl && E.tpl.id);
  return { T: kj.T > 0 ? kj.T : 40, dir: kj.dir, neu: kj.neu, bs: neu.q.bs, old: holes, oldEx: ext, plates };
}
const KJ_BODY_T = 20;   // 錠の本体の厚みは、図面にないので仮の値

// ---------- 2D の図面にする ----------
// 左右を裏返す（先端が右の扉）。寸法と文字の位置も合わせる
function kjMirror() {
  const at = new Map(Object.values(doc.cons).filter(isDim).map((c) => [c.id, dimLabel(c)]));
  for (const k in doc.pts) if (k !== 'O') doc.pts[k].x *= -1;
  for (const e of Object.values(doc.ents)) if (e.type === 'arc') [e.a, e.b] = [e.b, e.a];
  for (const c of Object.values(doc.cons)) if (isDim(c)) { const v = c.v; measureDim(c); if (c.type === 'ang') c.v = v; const p = at.get(c.id); if (p) setDimLabel(c, { x: -p.x, y: p.y }); }
}
function kjToDoc() {
  const c = kjPair(), E = kjEsc(), name = `${c.old.short}→${c.neu.short}${kj.site ? ' ' + kj.site : ''}`; if (E.bad) { toast('エスカの寸法を直してから押してください'); return; }
  const own = kj.esc === 'own' ? kj.own.v : null, save = { T: kj.T, W: kj.W, gap: kj.gap, site: kj.site, ...(own && { own }) }, flip = kj.dir < 0, dy = c.neu.y;
  kjClose(); useTabFor(name); let ok = false; const before = snapshot();
  try {
    doc = newDoc(); fileName = name; const lay = [];
    for (const [l, x] of [[c.old, 0], [c.neu, 600]]) { const L = layerByName(l.layer, freeLayerColor()); lay.push(L.id); doc.curLayer = L.id; buildTemplate(l.t, { at: { x, y: 0 } }); }
    cleanup(); solveAll(); const f = () => { const l = findLocks(); return lay.map((id) => l.find((v) => v.id === id)); }; let [o, n] = f();
    if (!placeLock(o, n, { x: n.x + o.tip - n.tip, y: o.y + dy })) throw new Error('重ねられない'); if (flip) kjMirror(); [o, n] = f();
    if (E.body) { if (flip) kjMirror(); const m = f()[1]; addTrim(m.q, E.body.opt, { x: m.x - m.q.bs, y: m.y }, m.id); if (flip) kjMirror(); }
    else for (const p of E.parts) { doc.curLayer = layerByName(p.t.layer || p.t.name, freeLayerColor([3, 6, 200, 94, 4, 30, 2, 1, 5])).id; noteAway(buildTemplate(p.t, { at: { x: p.at.x + o.tip, y: p.at.y + o.y } })); }
    doc.curLayer = lay[1]; cleanup(); solveAll(); lockPair = lay; doc.kokan = JSON.parse(JSON.stringify({ old: lay[0], neu: lay[1], ...save })); ok = true;
  } catch (e) { console.error(e); toast('図面にできませんでした: ' + e.message); }
  if (!ok) { restore(before); reanalyze(); renderLayers(); redraw(); return; }
  undoStack.length = 0; redoStack.length = 0; sel.clear(); reanalyze(); renderLayers(); autosave(); setTool('select'); fitView();
  toast(`「${name}」の図面を作りました。「おすすめエスカ」から、同じ図をまた出せます`, 6000);
}

// ---------- 画面 ----------
const kjOpt = (l, v) => l.map(([k, t]) => `<option value="${escHtml(k)}" ${String(k) === String(v) ? 'selected' : ''}>${escHtml(t)}</option>`).join('');
const kjName = (t) => t.name.replace(/ ケース.*/, ''), kjKind = (t) => ((/（(.*)）/.exec(t.name) || [])[1] || '').replace(/・?BS [\d.]+$/, '');
const kjGroups = (list, html) => ['MIWA', 'GOAL'].map((m) => { const l = list.filter((t) => tplMakerOf(t) === m); return l.length ? html(m, l) : ''; }).join('');
const kjList = (l, ok) => (l.length ? l.map((s) => `<p class="warn">${escHtml(s)}</p>`).join('') : ok ? `<p class="ok">${ok}</p>` : '');
const kjNum = (k, l) => `<label>${l}<input data-v="${k}" type="number" step="any" min="0" inputmode="decimal" value="${escHtml(kj[k])}"></label>`;
const kjPick = (v, on, name, sub, badge = '') => `<button type="button" class="pick ${on ? 'on' : ''}" aria-pressed="${on}" ${v}><b>${escHtml(name)}</b>${badge}${sub.filter(Boolean).map((s) => `<small>${escHtml(s)}</small>`).join('')}</button>`;
function kjSide() {
  if (kj.i === 0) return `<h2>今の扉と、付いている錠を入れてください</h2><div class="two">${kjNum('T', '扉の厚み（mm）')}${kjNum('W', '扉の幅（mm）')}</div>
    <label>付いている錠<select data-v="old">${kjGroups(CASE_TPL.filter((t) => tplShown(t) || t.id === kj.old), (m, l) => `<optgroup label="${m}">${kjOpt(l.map((t) => [t.id, `${kjName(t)}　${kjKind(t)}`]), kj.old)}</optgroup>`)}</select></label>
    <label>バックセット（扉の先端から、ハンドルや鍵の芯まで）<select data-v="obs">${kjOpt(kjSets(kj.old).map((b) => [b, `${kn(b)} mm`]), kj.obs)}</select></label>
    <div class="f"><span>扉の先端（錠の付く側）は、外から見て</span><div class="seg">${[[1, '左'], [-1, '右']].map(([d, t]) => `<button type="button" data-dir="${d}" class="${kj.dir === d ? 'on' : ''}" aria-pressed="${kj.dir === d}">${t}</button>`).join('')}</div></div>
    <label>現場名・扉の名前<input data-v="site" value="${escHtml(kj.site)}"></label><p class="note">高さは測らなくて大丈夫です。新しい錠は、今のハンドルや鍵の高さに合わせます。</p>`;
  if (kj.i === 1) {
    const old = kjLock(kj.old, kj.obs), one = (t) => {
      const on = t.id === kj.neu, bs = on ? kj.nbs : kjBs(t.id, kj.obs), n = kjLock(t.id, bs); n.y = kjLevel(old, n); const d = bs - kj.obs, w = kokanCares(kokanData(old, n), { T: kj.T, gap: kj.gap }).length;
      return kjPick(`data-new="${t.id}"`, on, kjName(t), [kjKind(t), Math.abs(d) > 0.05 ? `バックセット ${kn(kj.obs)} → ${kn(bs)}（穴が${d > 0 ? '奥' : '先端の側'}へ ${kn(Math.abs(d))} mm ずれる）` : `バックセット ${kn(bs)} のまま`, w ? `気をつける所 ${w} 件` : ''], tplBadge(t))
        + (on && kjSets(t.id).length > 1 ? `<label class="sub">新しい錠のバックセット<select data-v="nbs">${kjOpt(kjSets(t.id).map((b) => [b, `${kn(b)} mm`]), kj.nbs)}</select></label>` : '');
    };
    return `<h2>どの錠に替えますか</h2>${one(CASE_TPL.find((t) => t.id === kj.neu))}${kjList(kjWarn(), '寸法の上では、気をつける所はありません')}<h3>ほかの錠に替える</h3>${kjGroups(CASE_TPL.filter((t) => t.id !== kj.old && t.id !== kj.neu && tplShown(t)), (m, l) => l.map(one).join(''))}`;
  }
  if (kj.i === 2) {
    const c = kjPair(), todo = kokanRows(c.D, kj.gap).filter((r) => r[3]), good = c.res.filter((r) => r.rank < 2), list = (kjMore ? c.res : (good.length ? good : c.res).slice(0, 3)), cur = c.res.find((r) => 'tpl:' + r.t.id === kj.esc), rows = cur && !list.includes(cur) ? [cur, ...list] : list, HEAD = ['そのまま合いそう', '穴の加工をすれば使えそう', '合わない所がある'];
    return `<h2>足す加工と、前の穴を隠すエスカ</h2>${c.opts.length > 1 ? `<label>高さの合わせ方<select data-v="y">${kjOpt(c.opts.map((o) => [o.y, (o.names.length ? placeNames(o.names) + 'を合わせる' : `前の跡を${o.hide || '隠す'}`) + (Math.abs(o.y - c.opts[0].y) > 0.05 ? `（${o.y > c.opts[0].y ? '上' : '下'}へ ${kn(Math.abs(o.y - c.opts[0].y))}）` : '')]), c.op.y)}</select></label>` : ''}
      <h3>扉と枠に足す加工</h3><dl>${todo.map((r) => `<dt>${escHtml(r[0])}</dt><dd>${escHtml(r[2])}<small>${escHtml(r[1])}</small></dd>`).join('') || '<dd>足す加工はありません</dd>'}</dl>${kjList(kjWarn(), '')}
      <h3>エスカ</h3>${c.none ? kjPick('data-esc="none"', kj.esc === 'none', 'エスカは要らない見込み', [c.none.why, ...c.none.care]) + '<p class="sub">付けたいとき</p>' : ''}${c.bod.map((b) => kjPick(`data-esc="body:${b.type}"`, kj.esc === 'body:' + b.type, `エスカなし（${b.t.name}）`, [b.ok ? '錠の本体だけで、前の穴が隠れる' : '本体だけでは、前の穴が隠れない'])).join('')}
      ${rows.map((r) => kjPick(`data-esc="tpl:${r.t.id}"`, r === cur, r.t.name, [HEAD[r.rank], [`先端まで ${kn(r.gap)} mm`, ...r.todo, ...r.care].join('・')], tplBadge(r.t))).join('')}${c.res.length > rows.length ? '<button type="button" class="link" data-more>ほかの市販品も見る</button>' : ''}
      ${kjPick('data-esc="own"', kj.esc === 'own', '自作する', ['寸法を決めて、金物屋に作ってもらう'])}${kj.esc === 'own' ? '<div class="own"></div>' : ''}
      ${c.bod.length || c.none ? '' : kjPick('data-esc="none"', kj.esc === 'none', 'エスカなし', ['前の穴が、新しい錠で隠れるとき'])}`;
  }
  if (kj.i === 3) {
    const E = kjEsc(); return `<h2>付けたときの形を確かめる</h2><p class="note">図は、つかむと回ります。ホイールか 2 本の指で、大きさが変わります。</p><p><b>${escHtml(E.name)}</b></p>${kjList([...E.care, ...kjWarn()], '寸法の上では、気をつける所はありません')}
      <p class="note">ハンドルと丸座は、3D には出ません。扉の外に出る形は、実物とメーカーの資料で確かめてください。${E.body ? `錠の本体の厚みは仮の ${KJ_BODY_T} mm です。` : ''}${kj.T > 0 ? '' : '扉の厚みは、仮の 40 mm で出しています。'}</p>`;
  }
  const L = kjPapers(), on = L.filter((p) => p.on), esc = on.some((p) => p.k === 'esc'), ord = esc && kj.own.v.ord, n = on.length;
  return `<h2>出力</h2><div class="outs">${L.map((p) => `<label class="${p.why ? 'off' : ''}"><input type="checkbox" data-paper="${p.k}" ${p.on ? 'checked' : ''} ${p.why ? 'disabled' : ''}><span>${p.name}<small>${escHtml(p.why || p.to)}</small></span></label>`).join('')}</div>${kj.esc === 'own' ? '' : '<button type="button" class="link" data-go="2">「加工とエスカ」でエスカを選び直す</button>'}
    <label>現場名・扉の名前<input data-v="site" value="${escHtml(kj.site)}"></label>${esc ? `${ord.site !== kj.site ? `<label>エスカ図面の現場名<input data-o="site" value="${escHtml(ord.site)}"></label>` : ''}<div class="two"><label>エスカの数量（枚）<input data-o="qty" type="number" min="1" step="1" value="${ord.qty}"></label><label>希望納期<input data-o="due" value="${escHtml(ord.due)}"></label></div><p class="note">材質と厚みは、「加工とエスカ」の「発注の内容」で変えられます。</p>` : ''}
    <button type="button" class="go" data-print ${n ? '' : 'disabled'}>${n > 1 ? `${n} 枚をまとめて印刷・PDF` : n ? '印刷・PDF' : '出す紙を選んでください'}</button><p class="note">次の画面で「倍率: 100%」「余白: なし」にします。PDF にするときは、送り先を「PDF に保存」にします。${n > 1 ? '1 つの PDF になります。渡す相手ごとに分けるときは、いらない紙の印を外して、1 回ずつ出します。' : ''}</p><button type="button" class="sec" data-doc>2D の図面にする</button><p class="note">同じ内容を新しい図面に描いて、寸法や形を細かく直せます。</p>`;
}
function kjPic() {
  const p = kjBox.querySelector('.pic'), was = p.dataset.k; p.dataset.k = kj.i;
  if (kj.i === 3) {
    const s = JSON.stringify(kj3D()); if (was === '3' && p.dataset.s === s) return; p.dataset.s = s;
    try { sessionStorage.setItem(KJ_3D, s); } catch { p.textContent = 'ブラウザの保存容量がいっぱいで、3D を出せません'; return; }
    p.innerHTML = '<iframe title="3D で付けた形" src="../cad3d/fit.html?kokan=1"></iframe>'; return;
  }
  p.innerHTML = kj.i === 0 ? kjDoor() : kj.i === 4 ? `<div class="papers">${kjPapers().filter((q) => q.on).map((q) => `<div class="paper ${q.h > q.w ? 'v' : ''}">${q.svg}</div>`).join('') || '<p>出す紙が選ばれていません</p>'}</div>` : kjFig(kj.i === 2);
}
// 画面を描き直す。keep = 欄の並びは残して、図だけ
function kjDraw(keep) {
  kjSave(); if (keep) { kjPic(); return; }
  const a = kjBox.querySelector('aside'), top = a.dataset.i === String(kj.i) ? a.scrollTop : 0, f = document.activeElement, foc = a.contains(f) && ['data-v', 'data-new', 'data-esc', 'data-dir', 'data-paper'].map((k) => f.hasAttribute(k) && `[${k}="${CSS.escape(f.getAttribute(k))}"]`).find(Boolean);
  kjBox.querySelector('nav').innerHTML = kjSteps().map((i, k) => `<button type="button" data-go="${i}" class="${i === kj.i ? 'on' : ''}" ${i === kj.i ? 'aria-current="step"' : ''}>${k + 1}. ${KJ_STEP[i]}</button>`).join('');
  a.dataset.i = kj.i; a.innerHTML = `<div class="in">${kjSide()}</div><div class="foot">${kj.i ? `<button type="button" class="sec" data-go="${kjNext(-1)}">もどる</button>` : '<button type="button" class="sec" data-reset>最初から</button>'}${kj.i < 4 ? `<button type="button" class="go" data-go="${kjNext(1)}">次へ: ${KJ_STEP[kjNext(1)]}</button>` : '<button type="button" class="go" data-close>終わる</button>'}</div>`;
  const own = a.querySelector('.own'); if (own) { const c = kjPair(); kjOwn(); ownForm(own, c.st, c.old, c.neu, () => { kjSave(); if (kjBox && kjBox.contains(own)) kjPic(); }); }
  kjPic(); a.scrollTop = top; const g = foc && a.querySelector(foc); if (g) g.focus({ preventScroll: true }); else if (!kjBox.contains(document.activeElement)) kjBox.focus({ preventScroll: true });
}
function kjClose() { if (!kjBox) return; kjSave(); kjBox.remove(); kjBox = null; kjCalc = null; if (typeof cv !== 'undefined') cv.focus(); }
function kjGo(i) { kj.i = i; kjDraw(); kjBox.querySelector('aside').scrollTop = 0; kjBox.scrollTop = 0; kjBox.focus({ preventScroll: true }); }
const kjNewLock = () => { kj.y = null; kj.esc = null; kjMore = false; };
function kokanStart() {
  if (kjBox) return; closeNewDialog(); setTool('select'); tplHideLoad(); kj = kjLoad(); kjCalc = null; kjMore = false;
  kjBox = document.createElement('div'); kjBox.id = 'kokan'; kjBox.tabIndex = -1; kjBox.setAttribute('role', 'dialog'); kjBox.setAttribute('aria-modal', 'true'); kjBox.setAttribute('aria-label', '錠の交換');
  kjBox.innerHTML = '<header><b>錠の交換</b><span>入れた内容は、閉じても残ります</span><button type="button" data-close>閉じる</button></header><nav aria-label="手順"></nav><main><div class="pic"></div><aside></aside></main>';
  document.body.appendChild(kjBox);
  for (const k of ['paste', 'copy', 'cut', 'drop', 'dragover']) kjBox.addEventListener(k, (ev) => { ev.stopPropagation(); if (k[0] === 'd') ev.preventDefault(); });
  kjBox.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') { ev.preventDefault(); kjClose(); } else if ((ev.ctrlKey || ev.metaKey) && ['s', 'o', 'p'].includes(ev.key.toLowerCase())) { ev.preventDefault(); if (ev.key.toLowerCase() === 'p') kjBox.querySelector('[data-print]')?.click(); } });
  kjBox.addEventListener('click', (ev) => {
    const b = ev.target.closest('button'), d = b && b.dataset; if (!b || b.closest('.own')) return;
    if (d.close !== undefined) kjClose();
    else if (d.go !== undefined) kjGo(+d.go);
    else if (d.reset !== undefined) { if (confirm('入れた内容を消して、最初から始めますか？')) { kj = kjNew(); kjCalc = null; kjDraw(); } }
    else if (d.dir) { kj.dir = +d.dir; kj.own = null; kj.esc = null; kjDraw(); }
    else if (d.new) { if (kj.neu !== d.new) { kj.neu = d.new; kj.nbs = kjBs(d.new, kj.obs); kjNewLock(); } kjGo(1); }
    else if (d.esc) { kj.esc = d.esc; kjDraw(); }
    else if (d.more !== undefined) { kjMore = true; kjDraw(); }
    else if (d.print !== undefined) kjPrint();
    else if (d.doc !== undefined) kjToDoc();
  });
  kjBox.addEventListener('input', (ev) => {
    const e = ev.target; if (e.closest('.own')) return; const k = e.dataset.v, o = e.dataset.o;
    if (o) { const v = kj.own.v.ord; v[o] = o === 'qty' ? Math.max(1, Math.round(+e.value) || 1) : e.value; kjDraw(true); return; }
    if (!k || e.tagName === 'SELECT') return;
    if (k === 'site') { const was = kj.site; kj.site = e.value; if (kj.own && kj.own.v.ord.site === was) kj.own.v.ord.site = kj.site; } else kj[k] = e.value.trim() === '' || !(+e.value >= 0) ? (k === 'gap' ? 0 : '') : +e.value;
    kjDraw(true);
  });
  kjBox.addEventListener('change', (ev) => {
    const e = ev.target, k = e.dataset.v; if (e.dataset.paper) { kj.off = kj.off.filter((v) => v !== e.dataset.paper); if (!e.checked) kj.off.push(e.dataset.paper); kjDraw(); return; } if (!k || e.tagName !== 'SELECT' || e.closest('.own')) return;
    if (k === 'old') { kj.old = e.value; kj.obs = kjBs(kj.old, kj.obs); if (kj.neu === kj.old) kj.neu = CASE_TPL.find((t) => t.id !== kj.old && tplShown(t) && kjSets(t.id).includes(kj.obs))?.id || CASE_TPL.find((t) => t.id !== kj.old).id; kj.nbs = kjBs(kj.neu, kj.obs); kjNewLock(); }
    else if (k === 'obs') { kj.obs = +e.value; kj.nbs = kjBs(kj.neu, kj.obs); kjNewLock(); }
    else if (k === 'nbs') { kj.nbs = +e.value; kjNewLock(); }
    else if (k === 'y') { if (kj.esc !== 'own' && !(kj.esc === 'none' && !kjPair().none)) kj.esc = null; kj.y = +e.value; }   // 高さが変われば、エスカのおすすめも選び直す（自分で選んだ「自作」「なし」は残す）
    kjDraw();
  });
  kjDraw();
}
