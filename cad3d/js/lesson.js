// ============================================================
// 3D の練習: 案内のとおりに作って覚える。形を見て、できたら自動で次へ進む（2D の練習 cad/js/lesson.js と同じ考え方。2D の画面は使わないので、3D だけの一式でも動く）
//   立体 1〜3・5 = 3D の画面（app.js が startLesson を呼ぶ）。新しいタブで始める
//   立体 4 = 「合うか調べる」（fit.html?lesson=1）で始め、最後に 3D の画面へ戻る。ふだんの組み合わせには触らない（fit.js の STATE_KEY）
//   手順 { t 見出し, d 説明, ok(c, s) できたか, g(c) 次に触る所, sk(m, k) スケッチの中で次に触る所, once 一度できたら、元に戻ってもできたまま }。最初の「できていない手順」が今の手順
//   g の戻り値 { el 光らせる部品, say 「いま」に出す文, at: [{ p 立体の点, t 名前, z だいたいの場所 }] }
// ============================================================
const PRE = location.pathname.includes('/preview/') ? 'sketchcad3d.preview' : 'sketchcad3d', DONE_KEY = PRE + '.lesson';
export const FIT_LESSON = PRE + '.lesson4';   // 立体 4 の途中で 3D の画面へ戻る印（sessionStorage）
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
function plate(c, W, H, T, holes, inW) {
  const d = c.blank(), doc = c.SK.lessonDoc({ W, H, holes, inW }), r = c.regionsOf(doc).reduce((a, b) => (b.area > a.area ? b : a));
  d.feats = [{ id: 1, type: 'sketch', name: 'スケッチ1', plane: { kind: 'origin', p: 'XY' }, doc }, { id: 2, type: 'extrude', name: '押し出し1', profiles: [{ sk: 1, ents: r.ents, pt: r.pt }], mode: 'one', all: false, dist: T, dist2: 10, op: 'new', skip: [] }]; d.seq = 3; d.vis = { 1: false }; return d;
}
const lockOf = (c) => last(c, 'lockset'), outPlate = (c) => { const L = lockOf(c); return L && last(c, 'extrude', (f) => f.tpl && c.feat(f.profiles?.[0]?.sk)?.plane?.id?.startsWith(`${L.id}_out_`)); };
// 立体 1: 最初のスケッチ（板の形）と、板の上の面に描くスケッチ（穴の位置）
const firstSk = (c) => c.D.feats.find((f) => f.type === 'sketch' && !f.off), onFace = (f) => f?.plane?.kind === 'face', faceSk = (c) => last(c, 'sketch', onFace);
// 面のスケッチに描いた点のうち、φ20 の穴が板からはみ出さない物の id。d = スケッチの図面
const goodPts = (d) => { const e = Object.values(d.ents), lp = new Set(e.filter((x) => x.layer === 'LP').flatMap((x) => [x.a, x.b].filter(Boolean))), q = [...lp].map((k) => d.pts[k]), x = q.map((p) => p.x), y = q.map((p) => p.y), used = new Set(e.flatMap((t) => [t.a, t.b, t.c, t.p])); return Object.keys(d.pts).filter((k) => { const p = d.pts[k]; return k !== 'O' && p.user && !used.has(k) && p.x > Math.min(...x) + 11.5 && p.x < Math.max(...x) - 11.5 && p.y > Math.min(...y) + 11.5 && p.y < Math.max(...y) - 11.5; }); };
const faceDoc = (c) => (c.sketching ? (onFace(c.sketching.f) && document.body.classList.contains('sketching') ? js(c.SK.peek()) : null) : faceSk(c)?.doc);
const dir = (c) => c.view.toEye();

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

  { id: 's3', level: '立体 3', title: '扉と錠を置いて、板を付ける', min: 3, steps: [
    { t: '扉と錠を置く', d: '「<b>扉・錠を置く</b>」を押し、錠ケースは<b>美和 AU</b>のまま、扉の厚みに <b>36</b> を入れて「<b>OK</b>」。<br>板を作るときの下敷きになります。', g: (c) => into(c, 'lockset', '扉・錠を置く', (f) => (f.cid !== c.AU ? { el: q$('#cmd [data-lock]'), say: '錠ケースで、美和の AU を選ぶ' } : f.T !== 36 ? num('T', 36, '扉の厚み') : okBtn())), ok: (c) => { const f = lockOf(c); return f && f.cid === c.AU && f.T === 36; } },
    { t: 'エスカッションを、扉の外側に付ける', d: '「<b>板を作る</b>」を押し、置く所が「<b>扉の外側</b>」になっているのを見て、<b>NLS No.31</b> を選びます。<br>板の穴が、ハンドルの中心に自動で合います。', g: () => { const d = q$('#dlg[open]'), w = d?.querySelector('[data-w=out]'), b = d?.querySelector('[data-t=esc31]'), i = d?.querySelector('input.wide'); if (!w) return rib('tpl', '板を作る'); return !w.classList.contains('on') ? { el: w, say: '「扉の外側」を押す' } : shown(b) ? { el: b, say: '「NLS No.31」を押す' } : { el: i, say: '絞り込みに No.31 と入れる' }; }, ok: (c) => outPlate(c)?.tpl === 'esc31' },
    { once: true, t: 'ぶつかっている所を調べる', d: '「<b>干渉</b>」を押すと、板・扉・錠の重なっている所を探します。重なりがあれば赤く出ます。', g: () => rib('inter', '干渉'), ok: (c) => c.cmd?.type === 'inter' },
    { t: '扉を隠して、錠を見る', d: '左の一覧の「<b>扉</b>」の<b>目の印</b>を押すと、扉が隠れます。もう一度押すと出ます。', g: (c) => { if (c.cmd) return { el: q$('#cmd [data-c=cancel]'), say: '先に「閉じる」を押す' }; const e = q$(`#browser [data-eye="b${lockOf(c).id}_door"]`); return shown(e) ? { el: e, say: '「扉」の左の目の印を押す' } : { el: q$('#browser [data-fold=b]'), say: '「ボディ」を押して、一覧を開く' }; }, ok: (c) => lockOf(c) && c.D.vis[`b${lockOf(c).id}_door`] === false },
    { t: '板に色を付ける', d: '「<b>色</b>」を押して、<b>板</b>をクリックし、好きな色を選びます。何色でも大丈夫です。', g: (c) => into(c, 'color', '色', () => { const id = 'b' + outPlate(c).id, b = bb(c, id); return c.sel.some((s) => s.b === id) ? { el: q$('#cmd .sw'), say: '好きな色を押す' } : { at: [{ p: see(c, [0.12, 0.5, 0.9].map((k) => [(b[0][0] + b[1][0]) / 2, b[0][1], b[0][2] + (b[1][2] - b[0][2]) * k])), t: '板' }], say: '板をクリック' }; }), ok: (c) => { const f = outPlate(c); return f && !!c.D.colors['b' + f.id]; } },
  ], end: '扉と錠に、板を付けられました。板の穴や大きさは、履歴のスケッチから直せます。次の練習では、板を次々に替えて、合う物を探します。' },

  { id: 's4', level: '立体 4', title: '「合うか調べる」で、前の穴が隠れる板を探す', min: 3, fit: true },

  { id: 's5', level: '立体 5', title: '鍵の札に番号を浮き出させて、3D プリントに出す', min: 4, start: (c) => plate(c, 60, 24, 3, [[7, 12, 5]]), steps: [
    { t: '札の上の面に、スケッチを始める', d: '「<b>スケッチ</b>」を押して、今度は札の<b>上の面</b>をクリック。立体の面にも、そのまま描けます。', g: (c) => into(c, 'sketch', 'スケッチ', () => { const b = bb(c, first(c)); return { at: [{ p: [(b[0][0] + b[1][0]) / 2, (b[0][1] + b[1][1]) / 2, b[1][2]], t: '札の上の面' }], say: '札の上の面をクリック' }; }), ok: (c) => c.sketching?.f.plane?.kind === 'face' || last(c, 'sketch', (f) => f.plane.kind === 'face') },
    { sketch: true, face: true, t: '番号を書く', d: '「<b>文字</b>」を押して、札の左寄りをクリック。<b>101</b> と入れ、高さを <b>10</b> にして「<b>OK</b>」。', sk: (m, k) => { const f = k.edit(); if (!f) return { b: 'text', m: [{ k: 'z', w: k.at(18, 7), t: 'この辺りをクリック' }] }; return f.text.trim() !== '101' ? { el: f.ta, say: '101 と入れる' } : f.h !== 10 ? { el: f.hi, say: '「高さ」に 10 を入れる' } : { el: f.ok, say: '「OK」を押す' }; }, ok: (c) => c.m?.text.some((t) => t.str.trim() === '101' && eq(t.h, 10)) },
    { ...finish, g: () => ({ el: q$('#b-finish'), say: '「スケッチを終了」を押す' }), ok: (c) => !c.sketching && last(c, 'sketch', (f) => f.plane.kind === 'face') },
    { t: '番号を 1 mm 浮き出させる', d: '「<b>押し出し</b>」を押して、<b>番号</b>を選び、距離に <b>1</b> を入れて「<b>OK</b>」。<br>「操作」が「<b>結合</b>」なら、札とひとつになります。', g: (c) => into(c, 'extrude', '押し出し', (f) => { const t = c.view.regions.find((r) => r.r.text), b = t?.r.shapes?.[0].poly; if (!f.profiles.length) return { at: b ? [{ p: c.K.toWorld(t.f, ...[0, 1].map((i) => (b[0][i] + b[1][i] + b[2][i]) / 3)), t: '番号' }] : [], say: '番号の文字をクリック' }; return f.dist !== 1 ? num('dist', 1, '距離') : f.op !== 'join' ? { el: q$('#cmd [data-pop=op]'), say: '「操作」を「結合」にする' } : okBtn(); }), ok: (c) => { const s = last(c, 'sketch', (f) => f.plane.kind === 'face'), f = s && last(c, 'extrude', (q) => q.profiles.some((p) => p.sk === s.id)); return f && f.dist === 1 && f.op === 'join' && !bad(c, f); } },
    { once: true, t: '3D プリント用に書き出す', d: '「<b>3D プリント</b>」を押し、「<b>3MF</b>」で書き出します。ファイルはダウンロードに入ります。<br>そのまま、3D プリンターのソフト（スライサー）で開けます。', g: () => { const b = q$('#dlg[open] [data-x="3mf"]'); return b ? { el: b, say: '「3MF」を押す' } : rib('export', '3D プリント'); }, ok: (c) => c.exported === '3mf' },
  ], end: '番号の付いた鍵の札ができました。番号を変えるときは、履歴の「スケッチ2」を開いて、文字をダブルクリックします。<br>これで、3D の練習は全部です。' },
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
    const live = document.body.classList.contains('sketching'); if (x.sketch && live) { const r = c0.SK.lessonGuide((m, k) => x.sk(m, k)), f = q$('#sk').getBoundingClientRect(), b = q$('#sk').contentDocument.querySelector('.ls-glow')?.getBoundingClientRect(), at = r?.at || b && { x: b.left + b.width / 2, y: b.top + b.height / 2 }; return r ? { say: r.say, pts: at && [{ x: at.x + f.left, y: at.y + f.top, on: true }] } : {}; }
    c0.SK?.lessonGuide(null); if (x.sketch) { if (c0.sketching) return {}; const f = last(c0, 'sketch', (q) => !x.face || q.plane.kind === 'face'); return f ? openTl(c0, f, f.name) : {}; }
    return x.g(c0);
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
    const dlg = ui.dlg, d = doneIds(); dlg.innerHTML = `<h3>練習</h3><p class="note">案内のとおりに触ると、3D の使い方がひととおり分かります。新しいタブで始まるので、今のデザインはそのまま残ります。</p><div class="ls-list">${LESSONS.map((l, i) => `<button type="button" data-n="${i}" class="${d.includes(l.id) ? 'done' : ''}"><b>${l.level}</b><span>${l.title}</span><small>${d.includes(l.id) ? '✓ できた' : `${l.min} 分くらい`}</small></button>`).join('')}</div><div class="btns"><button type="button" class="cancel">閉じる</button></div>`;
    for (const b of dlg.querySelectorAll('[data-n]')) b.addEventListener('click', () => { dlg.close(); start(LESSONS[+b.dataset.n]); }); dlg.showModal();
  }
  // 立体 4 の続き: 3D の画面に移れたら完成
  function resume() {
    if (!sessionStorage.getItem(FIT_LESSON)) return; sessionStorage.removeItem(FIT_LESSON); markDone('s4'); stop();
    const nx = LESSONS[4], box = lessonBox({ level: '立体 4', steps: [], end: FIT_END, next: [`次は「${nx.level}」へ`, () => { box.close(); start(nx); }], stop: () => box.close() }); box.draw({ i: 0 });
  }
  return { list, start, stop, resume, get now() { return L; } };
}

// ============================================================
// 立体 4: 「合うか調べる」の画面
// ============================================================
const FIT_END = '選んだ組み合わせが、3D の画面に移りました。ここから、穴を足したり、形を直したり、3D プリントに出したりできます。';
const OLD_Y = 170;   // 前の穴の高さ。最初の板（高さ 250）からは外れ、高さ 320 の板なら隠れる所
const openPanel = () => { const p = q$('#panel'); return shown(p) ? null : { el: q$('#b-panel'), say: '「設定」を押して、欄を出す' }; };
const FIT_STEPS = [
  { t: '前の錠の穴を足す', d: 'ここは、板（エスカッション）を替えながら、合うかどうかを見る画面です。<br>錠を替えると、前の錠の穴が扉に残ります。右の欄の「<b>前の錠の穴</b>」を開いて、「<b>＋ 穴を追加</b>」を押します。', g: () => { const b = q$('#panel [data-act=addold]'), d = b.closest('details'); return openPanel() || (d.open ? { el: b, say: '「＋ 穴を追加」を押す' } : { el: d.querySelector('summary'), say: '「前の錠の穴」を押して開く' }); }, ok: (c) => c.st.door.old.length > 0 },
  { t: `穴の高さを ${OLD_Y} にする`, d: `穴の「<b>高さ</b>」を <b>${OLD_Y}</b> にして <kbd>Enter</kbd>。ハンドルの中心から測った高さです。<br>板の外に、前の穴が見えてしまいます。`, g: () => openPanel() || { el: q$('#panel [data-num="door.old.0.y"]'), say: `「高さ」に ${OLD_Y} を入れて Enter` }, ok: (c) => c.st.door.old.some((o) => eq(o.y, OLD_Y)) },
  { t: '穴が隠れる板を探す', d: '板の名前の下の <b>▶</b> を押すと、錠の穴に合う品だけが、順番に入れ替わります。<br>「<b>取付の確認</b>」の「前の穴が見える」が消えるまで、<b>外側と内側の両方</b>の板を替えます。', g: (c) => { const i = c.st.plates.findIndex((p) => p.on && p.face !== 'free' && c.checks.some((q) => q.k === 'warn' && /前の穴.*見える/.test(q.s) && q.s.startsWith((p.face === 'out' ? '外' : '内') + '・'))), p = c.st.plates[i]; return openPanel() || { el: q$(`#panel [data-act=next][data-i="${i}"]`), say: `${p?.face === 'in' ? '内側' : '外側'}の板の ▶ を、前の穴が隠れるまで押す` }; }, ok: (c) => c.st.plates.some((p) => p.on && p.face !== 'free') && !c.checks.some((q) => /前の穴.*見える/.test(q.s)) },
  { once: true, t: '先端から見る', d: '上の「<b>先端から</b>」を押すと、扉の厚みの側から見られます。板が外と内に付いているのが分かります。', g: () => ({ el: q$('[data-view=edge]'), say: '「先端から」を押す' }), ok: (c) => c.lastView === 'edge' },
  { once: true, t: '断面で、中を見る', d: '「<b>断面で見る</b>」にチェックを入れると、ハンドルの中心で切った中が見えます。位置のつまみで、切る所を動かせます。', g: () => openPanel() || { el: q$('#panel [data-chk="section.on"]'), say: '「断面で見る」にチェックを入れる' }, ok: (c) => c.st.section.on },
  { t: 'この組み合わせを、3D に送る', d: '決まったら「<b>この組み合わせを 3D で編集</b>」を押します。扉・錠・板が、3D の画面に移ります。', g: () => openPanel() || { el: q$('#panel [data-act=send]'), say: '「この組み合わせを 3D で編集」を押す' }, ok: () => false },
];
export function lessonFit(c, clear) {
  const did = new Set(), memo = []; let i = 0, tmr = 0;
  const box = lessonBox({ level: '立体 4', steps: FIT_STEPS, end: FIT_END, stop: () => { clearInterval(tmr); box.close(); }, redo: () => { clear(); location.reload(); } });
  const tick = () => { try { i = Math.min(nowAt(FIT_STEPS, did, memo, c), FIT_STEPS.length - 1); box.draw({ i, ...FIT_STEPS[i].g(c) }); } catch (e) { console.error(e); } };
  tmr = setInterval(tick, 250); tick();
}
