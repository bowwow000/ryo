// ============================================================
// 3D の練習: 案内のとおりに作って覚える。形を見て、できたら自動で次へ進む（2D の練習 cad/js/lesson.js と同じ考え方。2D の画面は使わないので、3D だけの一式でも動く）
//   描く練習（立体 1〜8）が先、錠の合わせ（9・10）が最後。番号は並び順で、「できた」の印は id に付く（並べ替えても動かない）
//   立体 1〜9 = 3D の画面（app.js が startLesson を呼ぶ）。新しいタブで始める
//   立体 10 = 「合うか調べる」（fit.html?lesson=1）で始め、最後に 3D の画面へ戻る。ふだんの組み合わせには触らない（fit.js の STATE_KEY）
//   手順 { t 見出し, d 説明, ok(c, s) できたか, g(c) 次に触る所, sk(m, k) スケッチの中で次に触る所, once 一度できたら、元に戻ってもできたまま }。最初の「できていない手順」が今の手順
//   g の戻り値 { el 光らせる部品, say 「いま」に出す文, at: [{ p 立体の点, t 名前, z だいたいの場所 }] }
// ============================================================
const PRE = location.pathname.includes('/preview/') ? 'sketchcad3d.preview' : 'sketchcad3d', DONE_KEY = PRE + '.lesson';
export const FIT_LESSON = PRE + '.lesson4';   // 立体 10 の途中で 3D の画面へ戻る印（sessionStorage）
const js = (s) => { try { return JSON.parse(s); } catch { return null; } }, q$ = (s) => document.querySelector(s), eq = (a, b) => Math.abs(a - b) < 0.02;
const doneIds = () => { const l = js(localStorage.getItem(DONE_KEY)); return Array.isArray(l) ? l : []; };
const markDone = (id) => { if (!doneIds().includes(id)) try { localStorage.setItem(DONE_KEY, JSON.stringify([...doneIds(), id])); } catch { /* 印が残らないだけ */ } };
const html = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const shown = (e) => !!e && e.getClientRects().length > 0;

// ============================================================
// 説明の箱・光る枠・印（2 つの画面で共通）
//   o = { level, steps, end, next: [名前, 押したとき], redo 始めからやり直す, stop やめる, place() 印の位置を出す [{ x, y, t, n, z, on }], here() 別のタブなら { text, go } }
// ============================================================
export function lessonBox(o) {
  const box = document.createElement('section'), layer = document.createElement('div'); box.id = 'lesson'; layer.id = 'ls-marks'; box.setAttribute('aria-label', `練習 ${o.level}`); document.body.append(box); q$('#stage').append(layer);
  let now = '', was = '', fold = false, last = -1, glowEl = null, raf = 0, st = { i: 0 };
  const glow = (el) => { if (el === glowEl && (!el || el.classList.contains('ls-glow'))) return; for (const x of document.querySelectorAll('.ls-glow')) x.classList.remove('ls-glow'); glowEl = el; if (el) { el.classList.add('ls-glow'); el.scrollIntoView({ block: el.closest('#panel, #dlg, #cmd .body') ? 'center' : 'nearest', inline: el.closest('#bar, #ribbon') ? 'center' : 'nearest' }); } };
  box.addEventListener('click', (e) => { const k = e.target.closest('[data-l]')?.dataset.l; if (k === 'stop') o.stop(); else if (k === 'redo') o.redo(); else if (k === 'next') o.next[1](); else if (k === 'back') st.away.go(); else if (k === 'fold') { fold = !fold; draw(st); } });
  // 触る所が箱に隠れるときは、上と下を入れ替える
  const dodge = (pts) => {
    const r = box.getBoundingClientRect(), g = glowEl && shown(glowEl) ? glowEl.getBoundingClientRect() : null, cmd = q$('#cmd'), cr = innerWidth <= 760 && shown(cmd) ? cmd.getBoundingClientRect() : null, H = r.height, up = box.classList.contains('up');
    const cs = getComputedStyle(box), top = up ? r.top : (innerWidth <= 760 ? 128 : 154), low = up ? innerHeight - (innerWidth <= 760 ? 50 : 58) - H : r.top; if (cs.display === 'none') return;
    const on = (b, y) => !!b && b.left < r.right + 6 && b.right > r.left - 6 && b.top < y + H + 6 && b.bottom > y - 6, pt = pts.filter((p) => p.on).map((p) => ({ left: p.x - 24, right: p.x + 24, top: p.y - 24, bottom: p.y + 24 }));
    const cost = (y) => (on(g, y) ? 2 : 0) + (pt.some((b) => on(b, y)) ? 2 : 0) + (on(cr, y) ? 1 : 0);   // 触る所を隠すより、スマホのコマンドの欄に重なる方がよい
    if (cost(up ? top : low) > cost(up ? low : top)) box.classList.toggle('up');
  };
  function marks() {
    const l = fold || st.i >= o.steps.length ? [] : o.place?.() || [], s = q$('#stage').getBoundingClientRect(); while (layer.children.length > l.length) layer.lastChild.remove();
    l.forEach((m, i) => { let d = layer.children[i]; if (!d) { d = document.createElement('div'); d.innerHTML = '<i></i><span></span>'; layer.append(d); } const c = `${m.z ? 'zone' : ''}${m.on ? '' : ' later'}`; if (d.className !== c) d.className = c; const t = (l.length > 1 ? `${i + 1} ` : '') + (m.t || ''); if (d.lastChild.textContent !== t) d.lastChild.textContent = t; d.style.transform = `translate(${m.x}px, ${m.y}px)`; });
    return l.map((m) => ({ ...m, x: m.x + s.left, y: m.y + s.top }));
  }
  (function loop() { marks(); raf = requestAnimationFrame(loop); })();
  // s = { i 今の手順, d 説明, say, el, away, pts 印の代わりに避ける点 }
  function draw(s) {
    st = s; const n = o.steps.length, end = s.i >= n, x = o.steps[s.i]; if (s.i !== last) { if (s.i > last && last >= 0) { fold = false; box.classList.remove('hit'); void box.offsetWidth; box.classList.add('hit'); } last = s.i; }
    now = `<header><b>練習：${o.level}</b><span>${end ? '完成' : `${s.i + 1} / ${n}`}</span><button type="button" data-l="fold" aria-label="${fold ? '広げる' : 'たたむ'}">${fold ? '▲' : '▼'}</button><button type="button" data-l="stop" aria-label="練習をやめる" title="練習をやめる（作った物は残ります）">×</button></header>` + (fold ? '' : `<div class="ls-bar"><i style="width:${(s.i / n) * 100}%"></i></div>` + (s.away ? `<p>${s.away.text}</p><button type="button" class="go" data-l="back">練習に戻る</button>`
      : end ? `<h4>できました！</h4><p>${o.end}</p>${o.next ? `<button type="button" class="go" data-l="next">${o.next[0]}</button>` : ''}`
        : `<h4>${x.t}</h4><p class="ls-d">${s.d ?? x.d}</p>${s.say ? `<p class="ls-now"><b>いま</b>${html(s.say)}</p>` : ''}<div class="ls-undo"><button type="button" data-l="redo">↶ 始めからやり直す</button></div>`));
    const dlg = q$('dialog[open]'), home = dlg || document.body; if (box.parentElement !== home) home.append(box);   // 開いている画面の上に出す
    if (now !== was) { was = now; box.innerHTML = now; } glow(fold || end || s.away ? null : s.el || null); dodge([...marks(), ...(s.pts || [])]);
  }
  return { draw, close() { cancelAnimationFrame(raf); glow(null); box.remove(); layer.remove(); } };
}
// 最初の「できていない手順」
const nowAt = (steps, did, memo, c) => { const i = steps.findIndex((x, k) => { if (did.has(k)) return false; const ok = x.ok(c, (memo[k] ||= {})); if (ok && x.once) did.add(k); return !ok; }); return i < 0 ? steps.length : i; };

// ============================================================
// 3D の画面の練習
// ============================================================
const touch = () => matchMedia('(pointer: coarse)').matches;
// 上のアイコン（隠れているときは欄の名前か、開いた一覧の行）
const rib = (id, name) => { const b = q$(`.rbtn[data-id="${id}"]`), off = b.classList.contains('off'), row = q$(`#rib-menu [data-run="${id}"]`); return { el: !off ? b : row || b.closest('.rgroup').querySelector('.rlabel'), say: off && !row ? `上の「${b.closest('.rgroup').dataset.group}」を押して、「${name}」を選ぶ` : `「${name}」を押す` }; };
const num = (k, v, l) => ({ el: q$(`#cmd [data-num="${k}"]`), say: `「${l}」に ${v} を入れる` }), okBtn = () => ({ el: q$('#cmd [data-c=ok]'), say: '「OK」を押す' });
const into = (c, id, name, f) => (c.cmd?.type === id ? f(c.cmd.feat) : rib(id, name));
// 履歴の feat を開く
const openTl = (c, f, name) => { const m = [...document.querySelectorAll('#menu button')].find((b) => b.textContent.startsWith('編集')); if (shown(m)) return { el: m, say: '「編集」を押す' }; return { el: q$(`#tl [data-i="${c.D.feats.indexOf(f)}"]`), say: touch() ? `下の履歴の「${name}」を押して、「編集」を選ぶ` : `下の履歴の「${name}」をダブルクリック` }; };
const last = (c, type, ok = () => true) => c.D.feats.findLast((f) => f.type === type && !f.off && ok(f));
const bad = (c, f) => c.hist[c.D.feats.indexOf(f)]?.error;
const bb = (c, id) => { const s = c.stateAt(c.end()).bodies.get(id); return s && c.K.shapeInfo(s).bb; };
// 候補の点のうち、ほかの欄に隠れていないもの
const see = (c, l) => l.find((p) => { const [x, y] = c.view.screen(p), r = q$('#cv').getBoundingClientRect(); return document.elementFromPoint(x + r.left, y + r.top)?.id === 'cv'; }) || l[0];
const first = (c) => [...c.stateAt(c.end()).bodies.keys()][0];
const finish = { t: 'スケッチを終了する', d: '上の「<b>✓ スケッチを終了</b>」を押すと、立体の画面に戻ります。描いた線は、下の<b>履歴</b>に残ります。' };
const dims = (W, H) => [
  { sketch: true, t: `幅を ${W} にする`, d: `「<b>寸法</b>」を押して、四角の<b>上の線</b>をクリック。少し上でもう 1 回クリックして、<b>${W}</b>、<kbd>Enter</kbd>。`, sk: (m, k) => ({ b: 'dim', v: W, m: [k.lsTop(m), k.lsZ(m.W / 2, 0, 0, -30)] }), ok: (c) => c.m1 && eq(c.m1.W, W) },
  { sketch: true, t: `高さを ${H} にする`, d: `同じように<b>左の線</b>をクリックし、少し左でクリック。<b>${H}</b>、<kbd>Enter</kbd>。`, sk: (m, k) => ({ b: 'dim', v: H, m: [k.lsLeft(m), k.lsZ(0, m.H / 2, -45, 0)] }), ok: (c) => c.m1 && eq(c.m1.W, W) && eq(c.m1.H, H) },
];
// 見本の板（寸法つきのスケッチ → 押し出し）を作る
function plate(c, W, H, T, holes, inW, p = 'XY') {
  const d = c.blank(), doc = c.SK.lessonDoc({ W, H, holes, inW }), r = c.regionsOf(doc).reduce((a, b) => (b.area > a.area ? b : a));
  d.feats = [{ id: 1, type: 'sketch', name: 'スケッチ1', plane: { kind: 'origin', p }, doc }, { id: 2, type: 'extrude', name: '押し出し1', profiles: [{ sk: 1, ents: r.ents, pt: r.pt }], mode: 'one', all: false, dist: T, dist2: 10, op: 'new', skip: [] }]; d.seq = 3; d.vis = { 1: false }; return d;
}
const lockOf = (c) => last(c, 'lockset'), outPlate = (c) => { const L = lockOf(c); return L && last(c, 'extrude', (f) => f.tpl && c.feat(f.profiles?.[0]?.sk)?.plane?.id?.startsWith(`${L.id}_out_`)); };
// 立体 1: 最初のスケッチ（板の形）と、板の上の面に描くスケッチ（穴の位置）
const firstSk = (c) => c.D.feats.find((f) => f.type === 'sketch' && !f.off), onFace = (f) => f?.plane?.kind === 'face', faceSk = (c) => last(c, 'sketch', onFace);
// 面のスケッチに描いた点のうち、φ20 の穴が板からはみ出さない物の id。d = スケッチの図面
const goodPts = (d) => { const e = Object.values(d.ents), lp = new Set(e.filter((x) => x.layer === 'LP').flatMap((x) => [x.a, x.b].filter(Boolean))), q = [...lp].map((k) => d.pts[k]), x = q.map((p) => p.x), y = q.map((p) => p.y), used = new Set(e.flatMap((t) => [t.a, t.b, t.c, t.p])); return Object.keys(d.pts).filter((k) => { const p = d.pts[k]; return k !== 'O' && p.user && !used.has(k) && p.x > Math.min(...x) + 11.5 && p.x < Math.max(...x) - 11.5 && p.y > Math.min(...y) + 11.5 && p.y < Math.max(...y) - 11.5; }); };
const faceDoc = (c) => (c.sketching ? (onFace(c.sketching.f) && document.body.classList.contains('sketching') ? js(c.SK.peek()) : null) : faceSk(c)?.doc);
const dir = (c) => c.view.toEye();

// ---------- 立体 4〜8 の手順で使う道具 ----------
const floor = (c) => into(c, 'sketch', 'スケッチ', () => ({ at: [{ p: [1, -1, 0].map((v) => v * planeR(c) * 0.55), t: '青い面をクリック' }], say: '青い面（床の面）をクリック' }));
const finishBtn = () => ({ el: q$('#b-finish'), say: '「スケッチを終了」を押す' }), firstDone = (c) => shut(c, 0, true);
// n 番目のスケッチ（0 = 最初の板の形、1〜 = 面に描いた物）
const nthSk = (c, n) => c.D.feats.filter((f) => f.type === 'sketch' && !f.off)[n], faceNo = (c, n) => onFace(c.sketching?.f) && sketchNo(c) === n || onFace(nthSk(c, n)), shut = (c, n, any) => !(c.sketching && sketchNo(c) === n) && (any ? nthSk(c, n) : onFace(nthSk(c, n)));
const sketchNo = (c) => { const l = c.D.feats.filter((f) => f.type === 'sketch' && !f.off), i = l.findIndex((f) => f.id === c.sketching?.f.id); return i < 0 ? l.length : i; };
// 面のスケッチの中身（lessonFace）。描いている途中なら、その中身
const faceOf = (c, n) => { if (c.sketching && sketchNo(c) === n) return document.body.classList.contains('sketching') ? c.SK.lessonFace() : null; const f = nthSk(c, n); return f ? c.SK.lessonFace(f.doc) : null; };
const cirs = (c, n, d) => faceOf(c, n)?.c.filter((q) => eq(q.d, d)).length || 0;
const isAt = (c, n, d, x, y) => { const F = faceOf(c, n), q = F?.c.find((v) => eq(v.d, d)); return !!q && eq(q.x - F.f.x, x) && eq(F.f.y + F.f.H - q.y, y); };   // 左から x・上から y
const cirOf = (m, d) => m.c.find((q) => eq(q.d, d)), cir1 = (c, d) => c.m1 && cirOf(c.m1, d);
const ring = (d, x, y) => ({ b: 'circle', v: d, m: [{ k: 'z', w: { x, y }, t: 'この辺りをクリック' }] });
// 寸法を付ける。l = 線か円の並び（{ a, b } の線、{ c, x, y } の中心）。もう付いているのに値が違えば、その数字を直す
const dimTo = (k, v, l, names, w, dx, dy) => { const h = k.had(l.map((q) => q.c || q.id)); return h ? { b: 'select', v, m: [{ k: 'p', w: h.w, t: 'この数字', dbl: true, n: h.n }] } : { b: 'dim', v, m: [...l.map((q, i) => (q.c ? { k: 'p', w: { x: q.x, y: q.y }, t: names[i] } : { k: 'l', w: q.a, w2: q.b, t: names[i] })), { k: 'z', w, dx, dy, t: 'この辺りをクリック' }] }; };
const putAt = (k, d, x, y) => { const { f, c } = k.face(), q = c.find((v) => eq(v.d, d)); return !eq(q.x - f.x, x) ? dimTo(k, x, [f.L, q], ['左の線', '丸の中心'], { x: (f.x + q.x) / 2, y: q.y }, 0, 62) : dimTo(k, y, [f.T, q], ['上の線', '丸の中心'], { x: q.x, y: q.y }, 62, 0); };
// 引き足の穴: ハンドルの穴（φ30）から見て、その向きにある φ12
const leg = (F, x, y) => { const h = F.old.find((q) => eq(q.d, 30)); return F.c.filter((q) => eq(q.d, 12)).map((q) => ({ ...q, h, dx: q.x - h.x, dy: q.y - h.y })).find((q) => q.dx * x + q.dy * y > Math.abs(q.dx * y) + Math.abs(q.dy * x)); };
const legGuide = (k, x, y) => { const F = k.face(), h = F.old.find((q) => eq(q.d, 30)), q = leg(F, x, y); if (!q) return ring(12, h.x + x * 28 + Math.abs(y) * 4, h.y + y * 28 + Math.abs(x) * 4); const ps = ['ハンドルの穴の中心', '描いた丸の中心']; if (!eq(q.dx * y + q.dy * x, 0)) return k.con('hv', [[h, ps[0]], [q, ps[1]]].map(([p, t]) => ({ k: 'p', w: { x: p.x, y: p.y }, t }))); return dimTo(k, 22, [h, q], ps, { x: (h.x + q.x) / 2, y: (h.y + q.y) / 2 }, y ? 70 : 0, x ? 70 : 0); };
// 最初の立体の、向き ax（0 x・1 y・2 z）の面（s = 1 なら大きい側）に描く
const onto = (c, t, ax, s) => into(c, 'sketch', 'スケッチ', () => { const b = bb(c, first(c)); return { at: [{ p: [0, 1, 2].map((i) => (i === ax ? b[s][i] : (b[0][i] + b[1][i]) / 2)), t }], say: `${t}をクリック` }; });
// n 番目のスケッチの、まだ選んでいない囲みを選ばせる。全部選んだら null
const same = (p, r) => p.ents.length === r.ents.length && r.ents.every((e) => p.ents.includes(e));
const pickRing = (c, f, n, name) => {
  const s = nthSk(c, n), l = c.view.regions.filter((r) => r.sk === s.id); if (f.profiles.some((p) => p.sk !== s.id || !l.some((r) => same(p, r.r)))) return { el: q$('#cmd [data-clear=profiles]'), say: `描いた${name}ではない所です。「×」を押して選び直す` };
  const i = l.findIndex((r) => !f.profiles.some((p) => same(p, r.r))); return i < 0 ? null : { at: l.map((r) => ({ p: c.K.toWorld(r.f, r.r.pt.x, r.r.pt.y), t: name })), cur: i, say: l.length > 1 ? `${i + 1} つ目の${name}をクリック` : `${name}をクリック` };
};
const push = (c, n, d, name) => into(c, 'extrude', '押し出し', (f) => (f.profiles.length && f.dist !== d && num('dist', d, '距離')) || pickRing(c, f, n, name) || (opTo(f, 'cut', '切り取り') || okBtn()));
const ofSk = (c, n) => { const s = nthSk(c, n); return s && last(c, 'extrude', (f) => f.profiles.some((p) => p.sk === s.id)); }, peg = (c) => ofSk(c, 1);
const pushed = (c, n, k, d) => { const f = ofSk(c, n); return f && f.profiles.length >= k && f.dist === d && f.op === 'cut' && !bad(c, f); };
const opTo = (f, v, name) => (f.op === v ? null : { el: q$('#cmd [data-pop=op]'), say: `「操作」で「${name}」を選ぶ` });
const plateRegion = (c) => { const l = c.view.regions.filter((r) => r.sk === nthSk(c, 0)?.id); return l.length ? l.reduce((a, b) => (b.r.area > a.r.area ? b : a)).r : null; };
// コマンドの途中でも使う、始める前のボディの箱と、上のまん中
const boxIn = (c, id) => c.K.shapeInfo((c.cmd?.base || c.stateAt(c.end())).bodies.get(id)).bb, topOf = (c, id) => { const b = boxIn(c, id); return [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2, b[1][2]]; };

export const LESSONS = [
  { id: 's1', level: '立体 1', title: 'はじめての立体。描いて厚みを付け、穴をあける', min: 5, steps: [
    { t: 'スケッチを始める', d: '立体は「<b>平らな絵を描く → 厚みを付ける</b>」の順に作ります。<br>「<b>スケッチ</b>」を押して、描く面を選びます。床に寝かせて描くときは、青い「上から見た面」です。', g: (c) => into(c, 'sketch', 'スケッチ', () => ({ at: [{ p: [0, 0, 0].map((v, i) => v + [1, -1, 0][i] * planeR(c) * 0.55), t: '青い面をクリック' }], say: '青い面（床の面）をクリック' })), ok: (c) => c.sketching || last(c, 'sketch') },
    { sketch: true, t: '四角を描く', d: '「<b>長方形</b>」を押して、<b>原点</b>（線が交わる所）でクリック。右上へ動かして、もう 1 回クリック。<br>大きさは、だいたいで大丈夫です。', sk: (m, k) => ({ b: 'rect', m: [{ k: 'p', w: { x: 0, y: 0 }, t: '原点' }, { k: 'z', w: { x: 45, y: 45 }, t: 'この辺りをクリック' }] }), ok: (c) => c.m1 && c.m1.W > 3 && c.m1.H > 3 },
    ...dims(60, 120),
    { ...finish, g: () => ({ el: q$('#b-finish'), say: '「スケッチを終了」を押す' }), ok: (c) => last(c, 'sketch') && (!c.sketching || c.sketching.f.id !== firstSk(c).id) },
    { t: '押し出して、厚み 3 の板にする', d: '「<b>押し出し</b>」を押すと、囲まれた所が青くなります。<b>距離</b>に <b>3</b> を入れて「<b>OK</b>」。<br>矢印を引っぱっても、厚みを変えられます。', g: (c) => into(c, 'extrude', '押し出し', (f) => (!f.profiles.length ? { at: [{ p: [20, 20, 0], t: '四角の中' }], say: '四角の中をクリック' } : f.dist !== 3 ? num('dist', 3, '距離') : okBtn())), ok: (c) => { const f = last(c, 'extrude'); return f && f.dist === 3 && !bad(c, f); } },
    { t: '板の上の面に、スケッチを始める', d: '穴は「<b>点を描く → その点に開ける</b>」の順に作ります。<br>「<b>スケッチ</b>」を押して、今度は板の<b>上の面</b>をクリック。', g: (c) => (c.sketching ? { el: q$('#b-finish'), say: '上の面ではないので、「スケッチを終了」を押す' } : into(c, 'sketch', 'スケッチ', () => { const b = bb(c, first(c)); return { at: [{ p: [(b[0][0] + b[1][0]) / 2, b[0][1] + (b[1][1] - b[0][1]) * 0.72, b[1][2]], t: '上の面' }], say: '板の上の面をクリック' }; })), ok: (c) => onFace(c.sketching?.f) || faceSk(c) },
    { sketch: true, face: true, t: '穴の位置に、点を描く', d: '「<b>点</b>」を押して、板の上の方をクリック。ここが穴の中心になります。だいたいで大丈夫です。<br>きっちり決めたいときは、四角と同じように「<b>寸法</b>」で、線から点までの長さを入れます。', sk: (m, k) => ({ b: 'point', m: [{ k: 'z', w: k.at(30, 90), t: 'この辺りをクリック' }] }), ok: (c) => { const d = faceDoc(c); return d && goodPts(d).length > 0; } },
    { ...finish, d: '上の「<b>✓ スケッチを終了</b>」を押すと、立体の画面に戻ります。板の上に、描いた点が見えます。', g: () => ({ el: q$('#b-finish'), say: '「スケッチを終了」を押す' }), ok: (c) => !c.sketching && faceSk(c) },
    { t: '点に、穴 φ20 をあける', d: '「<b>穴</b>」を押すと、開けられる所に<b>白い丸</b>が出ます。描いた<b>点</b>をクリックし、直径に <b>20</b> を入れて「<b>OK</b>」。<br>板の角や、円の中心も選べます。', g: (c) => into(c, 'hole', '穴', (f) => { const s = faceSk(c), ok = goodPts(s.doc), q = s.doc.pts[ok[0]], fr = c.stateAt(c.end()).frames.get(s.id); if (!f.pos.length) return { at: [{ p: c.K.toWorld(fr, q.x, q.y), t: '描いた点' }], say: '描いた点（白い丸）をクリック' }; if (f.pos.length > 1 || !ok.includes(f.pos[0].pt)) return { el: q$('#cmd [data-clear=pos]'), say: '描いた点ではない所です。「×」を押して選び直す' }; return f.d !== 20 ? num('d', 20, '直径') : okBtn(); }), ok: (c) => { const f = last(c, 'hole'), s = faceSk(c); return f && f.d === 20 && f.pos.some((p) => p.sk === s.id) && !bad(c, f); } },
    { t: '角を 1 mm 落とす', d: '「<b>面取り</b>」を押して、板の<b>上の面</b>をクリック。面を選ぶと、まわりの角と穴のふちが、まとめて選ばれます。<br>距離は <b>1</b> のまま「<b>OK</b>」。', g: (c) => into(c, 'chamfer', '面取り', (f) => { const b = bb(c, first(c)); return !f.edges.length ? { at: [{ p: [(b[0][0] + b[1][0]) / 2, b[0][1] + (b[1][1] - b[0][1]) * 0.3, b[1][2]], t: '上の面' }], say: '板の上の面をクリック' } : f.r !== 1 ? num('r', 1, '距離') : okBtn(); }), ok: (c) => { const f = last(c, 'chamfer'); return f && f.r === 1 && f.edges.length && !bad(c, f); } },
    { once: true, t: '回して見る', d: '何もない所を押したまま動かすと、立体が回ります（スマホは指 1 本）。ホイール（スマホは指 2 本）で、大きくしたり小さくしたりできます。<br>迷ったら <kbd>F6</kbd> で、全体が見えます。', g: () => ({ say: '画面を押したまま動かして、裏側も見る' }), ok: (c, s) => { const e = dir(c); s.e ||= e; return e.reduce((t, v, i) => t + v * s.e[i], 0) < 0.94; } },
  ], end: '穴のあいた、厚み 3 の板ができました。作った順番は、下の<b>履歴</b>に並んでいます。次の練習では、この履歴を使って、あとから大きさを直します。' },

  { id: 's2', level: '立体 2', title: '厚みや幅を、あとから直す。測る・断面で見る', min: 3, start: (c) => plate(c, 60, 120, 3, [[30, 90, 20]], 12), steps: [
    { t: '厚みを 3 から 5 に直す', d: () => `下に並んでいるのが<b>履歴</b>です。「<b>押し出し1</b>」を${touch() ? '押して「編集」を選び' : 'ダブルクリックして'}、距離を <b>5</b> にして「<b>OK</b>」。`, g: (c) => { const f = last(c, 'extrude'); return c.cmd?.feat?.id !== f.id ? openTl(c, f, '押し出し1') : c.cmd.feat.dist !== 5 ? num('dist', 5, '距離') : okBtn(); }, ok: (c) => last(c, 'extrude')?.dist === 5 },
    { sketch: true, t: '幅を 60 から 80 に直す', d: () => `履歴の「<b>スケッチ1</b>」を${touch() ? '押して「編集」を選びます' : 'ダブルクリックします'}。描いた絵に戻るので、<b>60</b> の寸法をダブルクリックして <b>80</b>、<kbd>Enter</kbd>。`, sk: (m, k) => { const a = k.lsDimAt(m); return { b: 'select', v: 80, m: a ? [{ k: 'p', a, t: 'ダブルクリック', dbl: true, n: String(+m.W.toFixed(2)) }] : [] }; }, ok: (c) => c.m && eq(c.m.W, 80) },
    { ...finish, d: '上の「<b>✓ スケッチを終了</b>」を押します。幅を変えた絵から、板が<b>自動で作り直されます</b>。', g: () => ({ el: q$('#b-finish'), say: '「スケッチを終了」を押す' }), ok: (c) => !c.sketching },
    { once: true, t: '幅を測って確かめる', d: '「<b>測る</b>」を押して、板の手前の<b>左の角</b>と<b>右の角</b>を順にクリック。80 mm と出ます。<br>角や穴の中心には、近づくだけで吸い付きます。', g: (c) => into(c, 'measure', '測る', () => { const b = bb(c, first(c)), n = c.mpts.length % 2; return { at: [{ p: [b[0][0], b[0][1], b[1][2]], t: '左の角' }, { p: [b[1][0], b[0][1], b[1][2]], t: '右の角' }], cur: n, say: n ? '光っている「右の角」をクリック' : '光っている「左の角」をクリック' }; }), ok: (c) => c.cmd?.type === 'measure' && c.mpts.length === 2 && eq(Math.hypot(...c.mpts[0].p.map((v, i) => v - c.mpts[1].p[i])), 80) },
    { once: true, t: '断面で見る', d: '「<b>断面</b>」を押すと、切った所の中が見えます。つまみを動かすと、切る位置が変わります。<br>見え方だけで、形は変わりません。', g: () => rib('section', '断面'), ok: (c) => !!c.sect },
    { once: true, t: '断面をやめる', d: 'つまみを動かして穴の中を見たら、「<b>断面をやめる</b>」で元の見え方に戻します。', g: (c) => (c.cmd?.type === 'section' ? { el: q$('#cmd [data-c=cancel]'), say: 'つまみを動かして見たら、「断面をやめる」を押す' } : rib('section', '断面')), ok: (c) => !c.sect },
  ], end: '数字を直すだけで、形が作り直されました。間違えても、作り直さずに履歴から直せます。<br>残しておきたいデザインは、「<b>ファイル</b>」→「<b>保存</b>」で、フォルダと名前を選んで保存します。元を残して別のファイルにするときは「<b>名前を変えて保存</b>」です。' },

  { id: 's5', level: '立体 3', title: '鍵の札に番号を浮き出させて、3D プリントに出す', min: 4, start: (c) => plate(c, 60, 24, 3, [[7, 12, 5]]), steps: [
    { t: '札の上の面に、スケッチを始める', d: '「<b>スケッチ</b>」を押して、今度は札の<b>上の面</b>をクリック。立体の面にも、そのまま描けます。', g: (c) => into(c, 'sketch', 'スケッチ', () => { const b = bb(c, first(c)); return { at: [{ p: [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2, b[1][2]], t: '札の上の面' }], say: '札の上の面をクリック' }; }), ok: (c) => c.sketching?.f.plane?.kind === 'face' || last(c, 'sketch', (f) => f.plane.kind === 'face') },
    { sketch: true, face: true, t: '番号を書く', d: '「<b>文字</b>」を押して、札の左寄りをクリック。<b>101</b> と入れ、高さを <b>10</b> にして「<b>OK</b>」。', sk: (m, k) => { const f = k.edit(); if (!f) return { b: 'text', m: [{ k: 'z', w: k.at(18, 7), t: 'この辺りをクリック' }] }; return f.text.trim() !== '101' ? { el: f.ta, say: '101 と入れる' } : f.h !== 10 ? { el: f.hi, say: '「高さ」に 10 を入れる' } : { el: f.ok, say: '「OK」を押す' }; }, ok: (c) => c.m?.text.some((t) => t.str.trim() === '101' && eq(t.h, 10)) },
    { ...finish, g: () => ({ el: q$('#b-finish'), say: '「スケッチを終了」を押す' }), ok: (c) => !c.sketching && last(c, 'sketch', (f) => f.plane.kind === 'face') },
    { t: '番号を 1 mm 浮き出させる', d: '「<b>押し出し</b>」を押して、<b>番号</b>を選び、距離に <b>1</b> を入れて「<b>OK</b>」。<br>「操作」が「<b>結合</b>」なら、札とひとつになります。', g: (c) => into(c, 'extrude', '押し出し', (f) => { const t = c.view.regions.find((r) => r.r.text), b = t?.r.shapes?.[0].poly; if (!f.profiles.length) return { at: b ? [{ p: c.K.toWorld(t.f, ...[0, 1].map((i) => (b[0][i] + b[1][i] + b[2][i]) / 3)), t: '番号' }] : [], say: '番号の文字をクリック' }; return f.dist !== 1 ? num('dist', 1, '距離') : f.op !== 'join' ? { el: q$('#cmd [data-pop=op]'), say: '「操作」を「結合」にする' } : okBtn(); }), ok: (c) => { const s = last(c, 'sketch', (f) => f.plane.kind === 'face'), f = s && last(c, 'extrude', (q) => q.profiles.some((p) => p.sk === s.id)); return f && f.dist === 1 && f.op === 'join' && !bad(c, f); } },
    { once: true, t: '3D プリント用に書き出す', d: () => `「<b>3D プリント</b>」を押し、「<b>3MF</b>」を押します。${window.showSaveFilePicker ? '<b>保存する場所と名前</b>を選ぶ画面が出るので、決めて保存します。' : 'ファイルはダウンロードに入ります。'}<br>そのまま、3D プリンターのソフト（スライサー）で開けます。`, g: () => { const b = q$('#dlg[open] [data-x="3mf"]'); return b ? { el: b, say: '「3MF」を押す' } : rib('export', '3D プリント'); }, ok: (c) => c.exported === '3mf' },
  ], end: '番号の付いた鍵の札ができました。番号を変えるときは、履歴の「スケッチ2」を開いて、文字をダブルクリックします。次からは、いろいろな形の作り方を、もう少し練習します。' },

  { id: 's6', level: '立体 4', title: 'サイコロ。立体の面に描いて、へこませる', min: 5, steps: [
    { t: 'スケッチを始める', d: '四角い箱を作って、面に丸を描き、目の所をへこませます。<br>「<b>スケッチ</b>」を押して、青い「上から見た面」をクリック。', g: floor, ok: (c) => c.sketching || last(c, 'sketch') },
    { sketch: true, t: '四角を描く', d: '「<b>長方形</b>」を押して、<b>原点</b>でクリック。右上へ動かして、もう 1 回クリック。', sk: (m, k) => ({ b: 'rect', m: [{ k: 'p', w: { x: 0, y: 0 }, t: '原点' }, { k: 'z', w: { x: 45, y: 45 }, t: 'この辺りをクリック' }] }), ok: (c) => c.m1 && c.m1.W > 3 && c.m1.H > 3 },
    ...dims(30, 30),
    { ...finish, g: finishBtn, ok: firstDone },
    { t: '押し出して、さいころの形にする', d: '「<b>押し出し</b>」を押して、距離に <b>30</b> を入れて「<b>OK</b>」。', g: (c) => into(c, 'extrude', '押し出し', (f) => (!f.profiles.length ? { at: [{ p: [15, 15, 0], t: '四角の中' }], say: '四角の中をクリック' } : f.dist !== 30 ? num('dist', 30, '距離') : okBtn())), ok: (c) => { const f = ofSk(c, 0); return f && f.dist === 30 && !bad(c, f); } },
    { t: '角を丸める', d: '「<b>フィレット</b>」を押して、<b>上・前・右の面</b>を順にクリック。面を選ぶと、そのまわりの角がまとめて選ばれます。<br>半径に <b>3</b> を入れて「<b>OK</b>」。', g: (c) => into(c, 'fillet', 'フィレット', (f) => { const b = bb(c, first(c)), [x, y, z] = [0, 1, 2].map((i) => (b[0][i] + b[1][i]) / 2), n = f.edges.length, i = n, t = ['上の面', '前の面', '右の面']; return n < 3 ? { at: [[x, y, b[1][2]], [x, b[0][1], z], [b[1][0], y, z]].map((p, j) => ({ p, t: t[j] })), cur: i, say: `光っている「${t[i]}」をクリック` } : f.r !== 3 ? num('r', 3, '半径') : okBtn(); }), ok: (c) => { const f = last(c, 'fillet'); return f && f.r === 3 && f.edges.length >= 3 && !bad(c, f); } },
    { t: '上の面に、スケッチを始める', d: '作った立体の面にも、絵を描けます。「<b>スケッチ</b>」を押して、<b>上の面</b>をクリック。', g: (c) => onto(c, '上の面', 2, 1), ok: (c) => faceNo(c, 1) },
    { sketch: true, nth: 1, t: '「1」の目を描く', d: '「<b>円</b>」を押して、面のまん中あたりをクリック。<b>8</b>、<kbd>Enter</kbd>。', sk: (m, k) => { const F = k.face(); return ring(8, F.f.x + F.f.W / 2, F.f.y + F.f.H / 2); }, ok: (c) => cirs(c, 1, 8) >= 1 },
    { ...finish, g: finishBtn, ok: (c) => shut(c, 1) },
    { t: '目を 2 mm へこませる', d: '「<b>押し出し</b>」を押して、描いた<b>丸</b>をクリック。距離に <b>-2</b> を入れます。<br>立体の中へ向かって押すので、操作は自動で「<b>切り取り</b>」になります。', g: (c) => push(c, 1, -2, '丸'), ok: (c) => pushed(c, 1, 1, -2) },
    { once: true, t: 'キューブで、前を向く', d: '右上の<b>キューブ</b>の「<b>前</b>」を押すと、まっすぐ前から見られます。ふちや角を押すと、斜めからも見られます。', g: () => ({ el: q$('#viewcube [data-t="前"]'), say: '右上のキューブの「前」を押す' }), ok: (c) => dir(c)[1] < -0.99 },
    { t: '前の面に、スケッチを始める', d: '「<b>スケッチ</b>」を押して、<b>前の面</b>をクリック。', g: (c) => onto(c, '前の面', 1, 0), ok: (c) => faceNo(c, 2) },
    { sketch: true, nth: 2, t: '「2」の目を描く', d: '「<b>円</b>」で、<b>6</b> の丸を 2 つ描きます。左上と右下の辺りを、だいたいで大丈夫です。', sk: (m, k) => { const F = k.face(), up = F.c.some((c) => c.y > F.f.y + F.f.H / 2), q = up ? [0.72, 0.28] : [0.28, 0.72]; return ring(6, F.f.x + F.f.W * q[0], F.f.y + F.f.H * q[1]); }, ok: (c) => cirs(c, 2, 6) >= 2 },
    { ...finish, g: finishBtn, ok: (c) => shut(c, 2) },
    { t: '2 つまとめて、へこませる', d: '「<b>押し出し</b>」を押して、丸を 1 つクリックし、距離に <b>-2</b>。続けて<b>もう 1 つの丸</b>もクリックして「<b>OK</b>」。', g: (c) => push(c, 2, -2, '丸'), ok: (c) => pushed(c, 2, 2, -2) },
    { once: true, t: '斜めから見る', d: 'キューブの左上の <b>⌂</b>（<kbd>F6</kbd>）で、いつでも斜めの見え方に戻れます。', g: () => ({ el: q$('#viewcube .home'), say: 'キューブの ⌂ を押す' }), ok: (c) => { const e = dir(c); return e[0] > 0.3 && e[1] < -0.3 && e[2] > 0.3; } },
  ], end: '「<b>面に描く → 押し出す</b>」で、へこませたり、出っ張らせたりできます。ほかの面の目も、同じように作れます。次は、これを使ってエスカッションを作ります。' },

  { id: 's7', level: '立体 5', title: 'エスカッション 前半。図面の寸法どおりに板を作る', min: 6, steps: [
    { t: '立てた向きで、スケッチを始める', d: '90 × 250、厚み 1.5 の板に、シリンダーとハンドルの穴をあけます。<br>扉に付ける向きで作るので、「<b>スケッチ</b>」を押して、今度は<b>前から見た面</b>をクリック。', g: (c) => into(c, 'sketch', 'スケッチ', () => { const s = planeR(c); return { at: [{ p: see(c, [[0.6, 0, -0.6], [-0.6, 0, 0.6], [0.6, 0, 0.6]].map((p) => p.map((v) => v * s))), t: '前から見た面をクリック' }], say: '前から見た面（立っている面）をクリック' }; }), ok: (c) => c.sketching?.f.plane?.p === 'XZ' || last(c, 'sketch') },
    { sketch: true, t: 'だいたいの四角を描く', d: '「<b>長方形</b>」で、<b>原点から少し離れた所</b>に四角を描きます。大きさも場所も、だいたいで大丈夫です。あとから寸法で決めます。', sk: () => ({ b: 'rect', m: [{ k: 'z', w: { x: 12, y: -10 }, t: 'この辺りをクリック' }, { k: 'z', w: { x: 42, y: -45 }, t: 'この辺りをクリック' }] }), ok: (c) => c.m1 && c.m1.W > 3 && c.m1.H > 3 },
    ...dims(90, 250),
    { sketch: true, t: '左上の角を、原点に合わせる', d: '「<b>一致</b>」を押して、四角の<b>左上の角</b>、<b>原点</b>の順にクリック。<br>形の場所が決まるので、ほかの線に引っぱられて動くことがなくなります。', sk: (m, k) => k.con('coin', [k.lsP(0, 0, '左上の角'), { k: 'p', w: { x: 0, y: 0 }, t: '原点' }]), ok: (c) => c.m1 && eq(c.m1.x0, 0) && eq(c.m1.y1, 0) && eq(c.m1.W, 90) && eq(c.m1.H, 250) },
    { sketch: true, t: 'シリンダーの穴を描く', d: '「<b>円</b>」を押して、板の上の方をクリック。<b>38</b>、<kbd>Enter</kbd>。', sk: () => ring(38, 40, -62), ok: (c) => cir1(c, 38) },
    { sketch: true, t: '穴の位置を、寸法で決める', d: '「<b>寸法</b>」で、左の線から穴の<b>中心</b>までを <b>45</b>、上の線から中心までを <b>72</b> にします。<br>線、中心、数字を置く所の順にクリックします。', sk: (m, k) => k.lsPut(m, cirOf(m, 38), 45, 72, '穴の中心'), ok: (c) => { const q = cir1(c, 38); return q && eq(q.x, 45) && eq(q.y, 72); } },
    { sketch: true, t: 'ハンドルの穴を描く', d: 'もう一度「<b>円</b>」で、板の下の方をクリック。<b>30</b>、<kbd>Enter</kbd>。', sk: () => ring(30, 52, -175), ok: (c) => cir1(c, 30) },
    { sketch: true, t: '2 つの穴を、縦にそろえる', d: '「<b>水平／垂直</b>」を押して、<b>上の穴の中心</b>、<b>下の穴の中心</b>の順にクリック。45 をもう一度測らなくても、まっすぐ縦に並びます。', sk: (m, k) => { const a = cirOf(m, 38), b = cirOf(m, 30); return k.con('hv', [k.lsP(a.x, a.y, '上の穴の中心'), k.lsP(b.x, b.y, '下の穴の中心')]); }, ok: (c) => { const a = cir1(c, 38), b = cir1(c, 30); return a && b && eq(a.x, b.x); } },
    { sketch: true, t: 'ハンドルの高さを決める', d: '「<b>寸法</b>」で、<b>下の線</b>から穴の中心までを <b>83</b> にします。', sk: (m, k) => k.lsPut(m, cirOf(m, 30), 45, 167, '穴の中心'), ok: (c) => { const q = cir1(c, 30); return q && eq(q.x, 45) && eq(q.y, 167); } },
    { ...finish, g: finishBtn, ok: firstDone },
    { t: '厚み 1.5 の板にする', d: '「<b>押し出し</b>」を押して、穴ではない所（板の所）が青くなっているのを見ます。距離に <b>1.5</b> を入れて「<b>OK</b>」。<br>穴も、いっしょにあきます。', g: (c) => into(c, 'extrude', '押し出し', (f) => { const ok = f.profiles.length === 1 && c.stateAt(c.end()) && plateRegion(c)?.ents.every((e) => f.profiles[0].ents.includes(e)); return !f.profiles.length ? { at: [{ p: [45, 0, -125], t: '板の所' }], say: '板の所（穴ではない所）をクリック' } : !ok ? { el: q$('#cmd [data-clear=profiles]'), say: '板の所だけを選びます。「×」を押して選び直す' } : f.dist !== 1.5 ? num('dist', 1.5, '距離') : okBtn(); }), ok: (c) => { const f = last(c, 'extrude'); return f && f.dist === 1.5 && !bad(c, f) && c.stateAt(c.end()).bodies.size === 1; } },
  ], end: '図面どおりの板ができました。「<b>だいたいで描く → 寸法と拘束で決める</b>」が、スケッチの基本です。<br>次は、この板に引き足の穴を足して、角を丸めます。' },

  { id: 's8', level: '立体 6', title: 'エスカッション 後半。引き足の穴と、角の丸み', min: 6, start: (c) => plate(c, 90, 250, 1.5, [[45, 178, 38], [45, 83, 30]], 0, 'XZ'), steps: [
    { t: '板に、スケッチを始める', d: 'できている板に、引き足の穴 φ12 を 4 つ足します。<br>「<b>スケッチ</b>」を押して、板の<b>前の面</b>をクリック。', g: (c) => into(c, 'sketch', 'スケッチ', () => { const b = bb(c, first(c)); return { at: [{ p: [(b[0][0] + b[1][0]) / 2, b[0][1], b[0][2] + 128], t: '板の面' }], say: '板の面をクリック' }; }), ok: (c) => faceNo(c, 1) },
    ...[['右', 1, 0], ['左', -1, 0], ['上', 0, 1], ['下', 0, -1]].map(([n, x, y], i) => ({ sketch: true, nth: 1, t: `${n}の穴を、中心から 22 の所に描く`, d: i ? `同じように、ハンドルの穴の<b>${n}</b>にも φ12 の穴を描いて、そろえて、<b>22</b> にします。` : '① 「<b>円</b>」で、ハンドルの穴の<b>右</b>に <b>12</b> の丸を描く<br>② 「<b>水平／垂直</b>」で、ハンドルの穴と<b>中心をそろえる</b><br>③ 「<b>寸法</b>」で、中心から中心までを <b>22</b> にする', sk: (m, k) => legGuide(k, x, y), ok: (c) => { const F = faceOf(c, 1), q = F && leg(F, x, y); return !!q && eq(q.dx * x + q.dy * y, 22) && eq(q.dx * y + q.dy * x, 0); } })),
    { ...finish, g: finishBtn, ok: (c) => shut(c, 1) },
    { t: '4 つまとめて、穴をあける', d: '「<b>押し出し</b>」を押して、丸を 1 つクリックし、距離に <b>-1.5</b>（板の厚み）を入れます。続けて<b>残りの 3 つ</b>もクリックして「<b>OK</b>」。', g: (c) => push(c, 1, -1.5, '丸'), ok: (c) => pushed(c, 1, 4, -1.5) },
    { sketch: true, nth: 0, t: '板の角を R5 に丸める', d: () => `角の丸みは、<b>最初のスケッチに戻って</b>付けます。履歴の「スケッチ1」を${touch() ? '押して「編集」を選びます' : 'ダブルクリックします'}。<br>「<b>フィレット</b>」で、角をはさむ<b>2 本の線</b>をクリックして <b>5</b>。4 つの角とも丸めます。`, sk: (m, k) => k.lsCorner(m), ok: (c) => c.m1 && c.m1.r.filter((r) => eq(r, 5)).length >= 4 },
    { ...finish, d: '上の「<b>✓ スケッチを終了</b>」を押します。丸めた絵から板が作り直されます。あとから足した<b>引き足の穴も、そのまま</b>残ります。', g: finishBtn, ok: (c) => !c.sketching },
  ], end: '引き足の穴と、角の丸みの付いたエスカッションができました。<br>同じ形の板は「<b>板を作る</b>」のテンプレートにもあります。無い形のときに、この作り方を使ってください。' },

  { id: 's9', level: '立体 7', title: 'ビット立て。同じ形を並べて、まとめて穴にする', min: 4, start: (c) => plate(c, 100, 30, 25, []), steps: [
    { t: '台の上の面に、スケッチを始める', d: '台に、6.35 の六角ビットが入る穴 φ7 を、4 つ並べてあけます。<br>「<b>スケッチ</b>」を押して、台の<b>上の面</b>をクリック。', g: (c) => onto(c, '上の面', 2, 1), ok: (c) => faceNo(c, 1) },
    { sketch: true, nth: 1, t: '1 つ目の丸を描く', d: '「<b>円</b>」を押して、左の方をクリック。<b>7</b>、<kbd>Enter</kbd>。', sk: (m, k) => { const F = k.face(); return ring(7, F.f.x + 20, F.f.y + 11); }, ok: (c) => cirs(c, 1, 7) >= 1 },
    { sketch: true, nth: 1, t: '丸の位置を、寸法で決める', d: '「<b>寸法</b>」で、左の線から丸の<b>中心</b>までを <b>14</b>、上の線から中心までを <b>15</b> にします。', sk: (m, k) => putAt(k, 7, 14, 15), ok: (c) => isAt(c, 1, 7, 14, 15) },
    { ...finish, g: finishBtn, ok: (c) => shut(c, 1) },
    { t: '穴の形の棒を作る', d: '「<b>押し出し</b>」で丸を選び、方向を「<b>対称</b>」、距離を <b>20</b> にします。上と下に 20 ずつ伸びた棒になります。<br>操作は「<b>新規ボディ</b>」を選びます。台とは別の物になります。', g: (c) => into(c, 'extrude', '押し出し', (f) => pickRing(c, f, 1, '丸') || (f.mode !== 'sym' ? { el: q$(`#cmd [data-seg=mode][data-v='"sym"']`), say: '「対称」を押す' } : f.half && f.dist !== 20 ? num('dist', 20, '距離') : !f.half && f.dist !== 40 ? { el: q$('#cmd [data-seg=half][data-v=true]'), say: '「片側の長さ」を押す' } : opTo(f, 'new', '新規ボディ') || okBtn())), ok: (c) => { const f = peg(c); return f && f.mode === 'sym' && f.dist === (f.half ? 20 : 40) && f.op === 'new' && !bad(c, f); } },
    { t: '棒を 4 本に並べる', d: '「<b>パターン</b>」を押して、<b>棒</b>をクリック。個数を <b>4</b>、間隔を <b>24</b> にして「<b>OK</b>」。', g: (c) => into(c, 'pattern', 'パターン', (f) => (!f.bodies.length ? { at: [{ p: topOf(c, 'b' + peg(c).id), t: '棒' }], say: '棒をクリック' } : f.bodies.length > 1 || f.bodies[0] !== 'b' + peg(c).id ? { el: q$('#cmd [data-clear=bodies]'), say: '棒だけを選びます。「×」を押して選び直す' } : f.n !== 4 ? num('n', 4, '個数') : f.step !== 24 ? num('step', 24, '間隔') : okBtn())), ok: (c) => { const f = last(c, 'pattern'); return f && f.n === 4 && f.step === 24 && f.axis === 'X' && f.n2 === 1 && !bad(c, f); } },
    { t: '棒の所を、まとめて抜く', d: '「<b>結合</b>」を押して、先に<b>台</b>、次に<b>棒を 4 本とも</b>クリック。操作を「<b>切り取り</b>」にして「<b>OK</b>」。<br>棒の形が、台から抜けます。', g: (c) => into(c, 'combine', '結合', (f) => { const B = first(c), pegs = [...c.cmd.base.bodies.keys()].filter((k) => k !== B), rest = pegs.filter((k) => !f.tools.includes(k)), b = boxIn(c, B), i = pegs.indexOf(rest[0]); if (!f.target?.length) return { at: [{ p: [b[1][0] - 1.5, b[0][1], (b[0][2] + b[1][2]) / 2], t: '台' }], say: '台をクリック' }; if (f.target[0] !== B) return { el: q$('#cmd [data-clear=target]'), say: '先に選ぶのは台です。「×」を押して選び直す' }; return rest.length ? { at: pegs.map((k) => ({ p: topOf(c, k), t: '棒' })), cur: i, say: `${i + 1} 本目の棒をクリック` } : opTo(f, 'cut', '切り取り') || okBtn(); }), ok: (c) => { const f = last(c, 'combine'); return f && f.op === 'cut' && f.tools.length === 4 && !bad(c, f); } },
    { t: '穴の入口と、まわりの角を落とす', d: '「<b>面取り</b>」を押して、台の<b>上の面</b>をクリック。穴のふちも、いっしょに選ばれます。距離 <b>1</b> のまま「<b>OK</b>」。<br>ビットが入れやすくなります。', g: (c) => into(c, 'chamfer', '面取り', (f) => { const b = bb(c, first(c)); return !f.edges.length ? { at: [{ p: [b[0][0] + 26, (b[0][1] + b[1][1]) / 2, b[1][2]], t: '上の面' }], say: '台の上の面をクリック' } : f.r !== 1 ? num('r', 1, '距離') : okBtn(); }), ok: (c) => { const f = last(c, 'chamfer'); return f && f.r === 1 && f.edges.length && !bad(c, f); } },
  ], end: 'ビット立てができました。底は 5 mm 残っています。<br>本数や間隔は、履歴の「パターン1」から直せます。本数を増やしたときは、「結合1」を開いて、増えた棒も選びます。' },

  { id: 's10', level: '立体 8', title: '描く練習の仕上げ。錠のサンプル台', min: 8, start: (c) => plate(c, 120, 120, 10, []), steps: [
    { t: '台の上の面に、スケッチを始める', d: '錠を付けて見せる台を作ります。今まで使った道具だけで作れます。土台の板は、できています。<br>「<b>スケッチ</b>」を押して、土台の<b>上の面</b>をクリック。', g: (c) => onto(c, '上の面', 2, 1), ok: (c) => faceNo(c, 1) },
    { sketch: true, nth: 1, t: '扉になる所の四角を描く', d: '「<b>長方形</b>」で、土台の線から離して、縦長の四角を描きます。だいたいで大丈夫です。', sk: (m, k) => { const { f } = k.face(); return { b: 'rect', m: [{ k: 'z', w: { x: f.x + 34, y: f.y + 20 }, t: 'この辺りをクリック' }, { k: 'z', w: { x: f.x + 84, y: f.y + 98 }, t: 'この辺りをクリック' }] }; }, ok: (c) => !!faceOf(c, 1)?.box },
    { sketch: true, nth: 1, t: '大きさを 40 × 100 にする', d: '「<b>寸法</b>」で、四角の<b>上の線</b>を <b>40</b>、<b>左の線</b>を <b>100</b> にします。', sk: (m, k) => { const { box: b } = k.face(); return !eq(b.W, 40) ? dimTo(k, 40, [b.T], ['四角の上の線'], { x: b.x + b.W / 2, y: b.y + b.H }, 0, -34) : dimTo(k, 100, [b.L], ['四角の左の線'], { x: b.x, y: b.y + b.H / 2 }, -38, 0); }, ok: (c) => { const b = faceOf(c, 1)?.box; return b && eq(b.W, 40) && eq(b.H, 100); } },
    { sketch: true, nth: 1, t: '土台のまん中に置く', d: '「<b>寸法</b>」で、土台の左の線と四角の左の線の間を <b>40</b>、手前の線どうしの間を <b>10</b> にします。<br>線を 2 本クリックすると、間の長さになります。', sk: (m, k) => { const { f, box: b } = k.face(); return !eq(b.x - f.x, 40) ? dimTo(k, 40, [f.L, b.L], ['土台の左の線', '四角の左の線'], { x: (f.x + b.x) / 2, y: b.y + b.H * 0.3 }, 0, 0) : dimTo(k, 10, [f.B, b.B], ['土台の手前の線', '四角の手前の線'], { x: b.x + b.W + 20, y: (f.y + b.y) / 2 }, 30, 0); }, ok: (c) => { const F = faceOf(c, 1); return F?.box && eq(F.box.x - F.f.x, 40) && eq(F.box.y - F.f.y, 10); } },
    { ...finish, g: finishBtn, ok: (c) => shut(c, 1) },
    { t: '150 の高さに押し出す', d: '「<b>押し出し</b>」で四角を選び、距離を <b>150</b>、操作を「<b>新規ボディ</b>」にして「<b>OK</b>」。<br>次で中をくり抜くので、土台とは別の物にしておきます。', g: (c) => into(c, 'extrude', '押し出し', (f) => pickRing(c, f, 1, '四角') || (f.dist !== 150 ? num('dist', 150, '距離') : opTo(f, 'new', '新規ボディ') || okBtn())), ok: (c) => { const f = peg(c); return f && f.dist === 150 && f.op === 'new' && !bad(c, f); } },
    { t: '中をくり抜く', d: '「<b>シェル</b>」を押して、箱の<b>上の面</b>をクリック。内側の厚みを <b>5</b> にして「<b>OK</b>」。<br>選んだ面が開いて、厚み 5 の箱になります。', g: (c) => into(c, 'shell', 'シェル', (f) => (!f.faces.length ? { at: [{ p: topOf(c, 'b' + peg(c).id), t: '箱の上の面' }], say: '箱の上の面をクリック' } : f.t !== 5 ? num('t', 5, '内側の厚み') : okBtn())), ok: (c) => { const f = last(c, 'shell'); return f && f.t === 5 && f.faces.length === 1 && !bad(c, f); } },
    { t: '土台と箱を、ひとつにする', d: '「<b>結合</b>」を押して、<b>土台</b>、<b>箱</b>の順にクリック。操作は「<b>結合</b>」のまま「<b>OK</b>」。', g: (c) => into(c, 'combine', '結合', (f) => { const B = first(c), b = boxIn(c, B), h = boxIn(c, 'b' + peg(c).id); return !f.target?.length ? { at: [{ p: [b[0][0] + 20, b[0][1] + 20, b[1][2]], t: '土台' }], say: '土台をクリック' } : f.target[0] !== B ? { el: q$('#cmd [data-clear=target]'), say: '先に選ぶのは土台です。「×」を押して選び直す' } : !f.tools.length ? { at: [{ p: [(h[0][0] + h[1][0]) / 2, h[0][1], h[1][2] * 0.6], t: '箱' }], say: '箱をクリック' } : opTo(f, 'join', '結合') || okBtn(); }), ok: (c) => { const f = last(c, 'combine'); return f && f.op === 'join' && !bad(c, f) && c.stateAt(c.end()).bodies.size === 1; } },
    { t: '箱の右の面に、スケッチを始める', d: '「<b>スケッチ</b>」を押して、箱の<b>右の面</b>をクリック。', g: (c) => into(c, 'sketch', 'スケッチ', () => { const b = bb(c, first(c)); return { at: [{ p: [b[0][0] + 80, (b[0][1] + b[1][1]) / 2, b[1][2] * 0.6], t: '箱の右の面' }], say: '箱の右の面をクリック' }; }), ok: (c) => faceNo(c, 2) },
    { sketch: true, nth: 2, t: 'シリンダーの穴を描く', d: '「<b>円</b>」を押して、上の方をクリック。<b>38</b>、<kbd>Enter</kbd>。', sk: (m, k) => { const { f } = k.face(); return ring(38, f.x + 42, f.y + f.H - 52); }, ok: (c) => cirs(c, 2, 38) >= 1 },
    { sketch: true, nth: 2, t: '穴の位置を、寸法で決める', d: '「<b>寸法</b>」で、左の線から<b>中心</b>までを <b>50</b>、上の線から中心までを <b>60</b> にします。', sk: (m, k) => putAt(k, 38, 50, 60), ok: (c) => isAt(c, 2, 38, 50, 60) },
    { ...finish, g: finishBtn, ok: (c) => shut(c, 2) },
    { t: '片側の壁だけに、穴をあける', d: '「<b>押し出し</b>」で丸を選び、距離を <b>-5</b>（壁の厚み）にして「<b>OK</b>」。手前の壁だけに穴があきます。', g: (c) => push(c, 2, -5, '丸'), ok: (c) => pushed(c, 2, 1, -5) },
  ], end: 'サンプル台ができました。箱の前の面に錠のフロントの四角を足せば、本物の錠を入れて見せられます。「<b>3D プリント</b>」で書き出せば、そのまま印刷できます。<br>描く練習はここまでです。次からは、扉と錠を置いて、板が合うかを見ます。' },

  { id: 's3', level: '立体 9', title: '扉と錠を置いて、板を付ける', min: 3, steps: [
    { t: '扉と錠を置く', d: '「<b>扉・錠を置く</b>」を押し、錠ケースは<b>美和 AU</b>のまま、扉の厚みに <b>36</b> を入れて「<b>OK</b>」。<br>板を作るときの下敷きになります。', g: (c) => into(c, 'lockset', '扉・錠を置く', (f) => (f.cid !== c.AU ? { el: q$('#cmd [data-lock]'), say: '錠ケースで、美和の AU を選ぶ' } : f.T !== 36 ? num('T', 36, '扉の厚み') : okBtn())), ok: (c) => { const f = lockOf(c); return f && f.cid === c.AU && f.T === 36; } },
    { t: 'エスカッションを、扉の外側に付ける', d: '「<b>板を作る</b>」を押し、置く所が「<b>扉の外側</b>」になっているのを見て、<b>NLS No.31</b> を選びます。<br>板の穴が、ハンドルの中心に自動で合います。', g: () => { const d = q$('#dlg[open]'), w = d?.querySelector('[data-w=out]'), b = d?.querySelector('[data-t=esc31]'), i = d?.querySelector('input.wide'); if (!w) return rib('tpl', '板を作る'); return !w.classList.contains('on') ? { el: w, say: '「扉の外側」を押す' } : shown(b) ? { el: b, say: '「NLS No.31」を押す' } : { el: i, say: '絞り込みに No.31 と入れる' }; }, ok: (c) => outPlate(c)?.tpl === 'esc31' },
    { once: true, t: 'ぶつかっている所を調べる', d: '「<b>干渉</b>」を押すと、板・扉・錠の重なっている所を探します。重なりがあれば赤く出ます。', g: () => rib('inter', '干渉'), ok: (c) => c.cmd?.type === 'inter' },
    { t: '扉を隠して、錠を見る', d: '左の一覧の「<b>扉</b>」の<b>目の印</b>を押すと、扉が隠れます。もう一度押すと出ます。', g: (c) => { if (c.cmd) return { el: q$('#cmd [data-c=cancel]'), say: '先に「閉じる」を押す' }; const e = q$(`#browser [data-eye="b${lockOf(c).id}_door"]`); return shown(e) ? { el: e, say: '「扉」の左の目の印を押す' } : { el: q$('#browser [data-fold=b]'), say: '「ボディ」を押して、一覧を開く' }; }, ok: (c) => lockOf(c) && c.D.vis[`b${lockOf(c).id}_door`] === false },
    { t: '板に色を付ける', d: '「<b>色</b>」を押して、<b>板</b>をクリックし、好きな色を選びます。何色でも大丈夫です。', g: (c) => into(c, 'color', '色', () => { const id = 'b' + outPlate(c).id, b = bb(c, id); return c.sel.some((s) => s.b === id) ? { el: q$('#cmd .sw'), say: '好きな色を押す' } : { at: [{ p: see(c, [0.12, 0.5, 0.9].map((k) => [(b[0][0] + b[1][0]) / 2, b[0][1], b[0][2] + (b[1][2] - b[0][2]) * k])), t: '板' }], say: '板をクリック' }; }), ok: (c) => { const f = outPlate(c); return f && !!c.D.colors['b' + f.id]; } },
  ], end: '扉と錠に、板を付けられました。板の穴や大きさは、履歴のスケッチから直せます。次の練習では、板を次々に替えて、合う物を探します。' },

  { id: 's4', level: '立体 10', title: '「合うか調べる」で、前の穴が隠れる板を探す', min: 3, fit: true },
];
const planeR = (c) => c.view.planes.find((p) => p.ref.p === 'XY')?.size || 45;

// c0 = app.js の中身（getter）。戻り値 { list 一覧の画面, resume 「合うか調べる」から戻ったとき, stop }
export function lessons3D(c0, ui) {
  let L = null;   // { l, tab, d0 始めのデザイン, did, memo, i, box, tmr, g }
  function stop() { if (!L) return; clearInterval(L.tmr); L.box.close(); L = null; c0.SK?.lessonGuide(null); c0.SK?.lessonOn(false); }
  function open(l, tab) {
    const n = LESSONS.indexOf(l), nx = LESSONS[n + 1]; L = { l, tab, did: new Set(), memo: [], i: 0, seen: -1, g: {} };
    L.box = lessonBox({ level: l.level, steps: l.steps, end: l.end, next: nx && [`次は「${nx.level}」へ`, () => start(nx)], stop, redo, place }); L.tmr = setInterval(tick, 250); tick();
  }
  function start(l) {
    if (!c0.SK) { ui.toast('準備中です。少し待ってからもう一度押してください'); return; } stop();
    if (l.fit) { if (!c0.leaveTab()) return; sessionStorage.removeItem(FIT_LESSON); localStorage.removeItem(PRE + '.state.lesson'); location.href = 'fit.html?lesson=1'; return; }
    const d = { ...(l.start ? l.start(c0) : c0.blank()), name: `練習 ${l.level}` }, d0 = JSON.stringify(d); if (!c0.newTab(d)) return;
    c0.exported = null; open(l, c0.tabId); L.d0 = d0;
  }
  function redo() { const { l, tab, d0 } = L; if (c0.sketching) c0.finishSketch(); if (c0.tabId !== tab) return; stop(); q$('dialog[open]')?.close(); c0.exported = null; c0.reset({ ...JSON.parse(d0), uid: c0.D.uid }); open(l, tab); L.d0 = d0; }
  // 今のスケッチ（描いている物か、履歴の最後の物）の大きさ
  const model = () => { const s = c0.sketching ? undefined : last(c0, 'sketch')?.doc; return c0.sketching ? (document.body.classList.contains('sketching') ? c0.SK.lessonModel() : null) : s && c0.SK.lessonModel(s); };
  // 最初のスケッチ（板の形）の大きさ。あとから面に描いているときも、板の方を見る
  const model1 = () => { const f = firstSk(c0), s = c0.sketching; return s && (!f || s.f.id === f.id) ? c0.m : f ? c0.SK.lessonModel(f.doc) : null; };
  function guide(x) {
    const live = document.body.classList.contains('sketching'); if (x.sketch && live && x.nth !== undefined && sketchNo(c0) !== x.nth) { c0.SK.lessonGuide(null); return finishBtn(); }   // 別のスケッチを開いている
    if (x.sketch && live) { const r = c0.SK.lessonGuide((m, k) => x.sk(m, k)), f = q$('#sk').getBoundingClientRect(), b = q$('#sk').contentDocument.querySelector('.ls-glow')?.getBoundingClientRect(), at = r?.at || b && { x: b.left + b.width / 2, y: b.top + b.height / 2 }; return r ? { say: r.say, pts: at && [{ x: at.x + f.left, y: at.y + f.top, on: true }] } : {}; }
    c0.SK?.lessonGuide(null); if (x.sketch) { if (c0.sketching) return {}; const f = x.nth !== undefined ? nthSk(c0, x.nth) : last(c0, 'sketch', (q) => !x.face || q.plane.kind === 'face'); return f ? openTl(c0, f, f.name) : {}; }
    const g = x.g(c0), p = g?.at?.[g.cur || 0]; if (!p || c0.sketching) return g;
    const r = q$('#cv').getBoundingClientRect(), [u, v] = c0.view.screen(p.p); if (u < 4 || v < 4 || u > r.width - 4 || v > r.height - 4) return { el: q$('#viewcube .home'), say: '画面からはみ出しています。キューブの ⌂ を押して、全体を見る' };
    // スマホで、触る所が下のコマンドの欄に隠れるときは、見える所まで画面をずらす（同じ所では 1 回だけ）
    const cmd = q$('#cmd'), k = `${L.i}:${g.cur || 0}:${g.say}`; if (L.moved !== k && shown(cmd) && cmd.contains(document.elementFromPoint(u + r.left, v + r.top))) { L.moved = k; c0.view.panBy(0, (r.top + cmd.getBoundingClientRect().top) / 2 + 20 - r.top - v); }
    return g;
  }
  function tick() {
    if (!L) return; const { l } = L; if (!c0.hasTab(L.tab)) { stop(); return; }
    c0.SK?.lessonOn(c0.tabId === L.tab); if (c0.tabId !== L.tab) { c0.SK?.lessonGuide(null); L.g = {}; L.box.draw({ i: L.i, away: { text: '別のタブを開いています。', go: () => { c0.switchTab(L.tab); tick(); } } }); return; }
    try {
      c0.m = model(); c0.m1 = model1(); const i = nowAt(l.steps, L.did, L.memo, c0); if (i === L.seen && i !== L.i) { L.i = i; if (i === l.steps.length) markDone(l.id); } L.seen = i;   // 2 回続けて同じときだけ進める
      const x = l.steps[L.i]; if (!x) c0.SK?.lessonGuide(null); L.g = x ? guide(x) || {} : {}; L.box.draw({ i: L.i, ...L.g, ...(x && typeof x.d === 'function' && { d: x.d(c0) }) });
    } catch (e) { console.error(e); }
  }
  function place() { const g = L?.g; if (!g?.at || c0.sketching) return []; const n = g.cur || 0; return g.at.map((a, i) => { const [x, y] = c0.view.screen(a.p); return { x, y, t: a.t, z: a.z, on: i === n }; }).filter((m, i) => i >= n); }
  function list() {
    const dlg = ui.dlg, d = doneIds(); dlg.innerHTML = `<h3>練習</h3><p class="note">案内のとおりに触ると、3D の使い方がひととおり分かります。新しいタブで始まるので、今のデザインはそのまま残ります。</p><div class="ls-list">${LESSONS.map((l, i) => `<button type="button" data-n="${i}" data-les="${l.id}" class="${d.includes(l.id) ? 'done' : ''}"><b>${l.level}</b><span>${l.title}</span><small>${d.includes(l.id) ? '✓ できた' : `${l.min} 分くらい`}</small></button>`).join('')}</div><div class="btns"><button type="button" class="cancel">閉じる</button></div>`;
    for (const b of dlg.querySelectorAll('[data-n]')) b.addEventListener('click', () => { dlg.close(); start(LESSONS[+b.dataset.n]); }); dlg.showModal();
  }
  // 立体 10 の続き: 3D の画面に移れたら完成
  function resume() {
    if (!sessionStorage.getItem(FIT_LESSON)) return; sessionStorage.removeItem(FIT_LESSON); markDone('s4'); stop();
    const box = lessonBox({ level: FIT_LEVEL, steps: [], end: FIT_END, stop: () => box.close() }); box.draw({ i: 0 });
  }
  return { list, start, stop, resume, get now() { return L; } };
}

// ============================================================
// 立体 10: 「合うか調べる」の画面
// ============================================================
const FIT_END = '選んだ組み合わせが、3D の画面に移りました。ここから、穴を足したり、形を直したり、3D プリントに出したりできます。<br>これで、3D の練習は全部です。';
const FIT_LEVEL = LESSONS.find((l) => l.fit).level;
const OLD_ID = 'caseTK5LT';   // 前に付いていた錠。最初の板（No.31）からは上の穴が見え、大きい板（No.41）なら隠れる品
const openPanel = () => { const p = q$('#panel'); return shown(p) ? null : { el: q$('#b-panel'), say: '「設定」を押して、欄を出す' }; };
const FIT_STEPS = [
  { t: '前に付いていた錠を選ぶ', d: 'ここは、板（エスカッション）を替えながら、合うかどうかを見る画面です。<br>錠を替えると、前の錠の穴が扉に残ります。右の欄の「<b>前の錠の穴</b>」で、前に付いていた <b>MIWA TK5LT</b> を選ぶと、穴の位置が自動で入ります。', g: () => { const b = q$('#old-sel'), d = b.closest('details'); return openPanel() || (d.open ? { el: b, say: '「前に付いていた錠を選ぶ」で「MIWA TK5LT（テンキーカードロック）」を選ぶ' } : { el: d.querySelector('summary'), say: '「前の錠の穴」を押して開く' }); }, ok: (c) => c.st.door.oldLock?.id === OLD_ID },
  { t: '穴が隠れる板を探す', d: '板の上に、前の穴が見えてしまっています。板の名前の下の <b>▶</b> を押すと、錠の穴に合う品だけが、順番に入れ替わります。<br>「<b>取付の確認</b>」の「前の穴が見える」が消えるまで、<b>外側と内側の両方</b>の板を替えます。替える板が見える向きに、自動で回ります。', g: (c) => { const i = c.st.plates.findIndex((p) => p.on && p.face !== 'free' && c.checks.some((q) => q.k === 'warn' && /前の穴.*見える/.test(q.s) && q.s.startsWith((p.face === 'out' ? '外' : '内') + '・'))), p = c.st.plates[i]; return openPanel() || { el: q$(`#panel [data-act=next][data-i="${i}"]`), say: `${p?.face === 'in' ? '内側' : '外側'}の板の ▶ を、前の穴が隠れるまで押す` }; }, ok: (c) => c.st.plates.some((p) => p.on && p.face !== 'free') && !c.checks.some((q) => /前の穴.*見える/.test(q.s)) },
  { once: true, t: '先端から見る', d: '上の「<b>先端から</b>」を押すと、扉の厚みの側から見られます。板が外と内に付いているのが分かります。', g: () => ({ el: q$('[data-view=edge]'), say: '「先端から」を押す' }), ok: (c) => c.lastView === 'edge' },
  { once: true, t: '断面で、中を見る', d: '「<b>断面で見る</b>」にチェックを入れると、ハンドルの中心で切った中が見えます。位置のつまみで、切る所を動かせます。', g: () => openPanel() || { el: q$('#panel [data-chk="section.on"]'), say: '「断面で見る」にチェックを入れる' }, ok: (c) => c.st.section.on },
  { t: 'この組み合わせを、3D に送る', d: '決まったら「<b>この組み合わせを 3D で編集</b>」を押します。扉・錠・板が、3D の画面に移ります。', g: () => openPanel() || { el: q$('#panel [data-act=send]'), say: '「この組み合わせを 3D で編集」を押す' }, ok: () => false },
];
export function lessonFit(c, clear) {
  const did = new Set(), memo = []; let i = 0, tmr = 0;
  const box = lessonBox({ level: FIT_LEVEL, steps: FIT_STEPS, end: FIT_END, stop: () => { clearInterval(tmr); box.close(); }, redo: () => { clear(); location.reload(); } });
  const tick = () => { try { i = Math.min(nowAt(FIT_STEPS, did, memo, c), FIT_STEPS.length - 1); box.draw({ i, ...FIT_STEPS[i].g(c) }); } catch (e) { console.error(e); } };
  tmr = setInterval(tick, 250); tick();
}
