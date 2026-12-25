'use strict';
// ============================================================
// 系統図の操作: 部屋・階で囲む、組で増やす（データと描き方は keito.js）
// ============================================================
// ---------- 部屋・階で囲む ----------
const ktSelEnts = () => [...sel].filter((k) => k[0] === 'e').map((k) => ENT(k.slice(2))).filter((e) => e && entEditable(e));
function ktRoomAct() {
  const es = ktSelEnts(), ps = [...new Set(es.flatMap((e) => (e.type === 'sym' ? [e.p] : e.type === 'room' ? e.ps : [])))];
  if (!ps.length) { setTool('select'); toast('先に、同じ部屋（階）の記号を選んでから押してください（左上から右下へ囲むと、まとめて選べます）'); return; }
  const same = Object.values(doc.ents).find((e) => e.type === 'room' && entEditable(e) && e.ps.length === ps.length && e.ps.every((p) => ps.includes(p)));
  if (same) { ktRoomDialog(same.id); return; }
  ktRoomForm({ n: '', fr: es.some((e) => e.type === 'room') }, (v) => {
    let id; const ok = commit(() => { id = nid('e'); doc.ents[id] = { id, type: 'room', ps, ...v, layer: doc.curLayer }; });
    if (ok) { setTool('select'); sel = new Set(['e:' + id]); redraw(); toast('囲みを付けました。同じ形の部屋を増やすには「組で増やす」を押してください'); } return ok;
  });
}
const ktRoomDialog = (id) => ktRoomForm(ENT(id), (v) => commit(() => { const e = ENT(id); delete e.fr; Object.assign(e, v); }));
function ktRoomForm(e, done) {
  ktForm(`<h3>部屋・階</h3><div class="grid"><label>名前</label><input name="n" value="${escHtml(e.n || '')}" placeholder="例: 会議室1、1F">
    <label>形</label><select name="fr"><option value="">下にカッコ</option><option value="1"${e.fr ? ' selected' : ''}>枠で囲む</option></select></div>
    <p class="note">中の記号を動かすと、囲みも合わせて変わります。囲みの線をドラッグすると、中の記号ごと動きます。</p>`, (f) => done({ n: f.n.value.trim(), ...(f.fr.value ? { fr: true } : {}) }));
}

// ---------- 組で増やす ----------
// 名前の中の番号を増やす。「1F」「2階」があればそれを、なければ最後の番号を
const KT_FLOOR = /[0-9０-９]+(?=\s*[FＦ階])/, KT_LAST = /[0-9０-９]+(?=[^0-9０-９]*$)/, KT_HUND = /[0-9０-９]{3}(?=[^0-9０-９]*$)/;
function ktNext(s, k) {
  return s.replace(KT_FLOOR.test(s) ? KT_FLOOR : KT_LAST, (d) => {
    const wide = /[０-９]/.test(d), v = Math.max(0, +d.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)) + k), r = String(v).padStart(d.length, '0');
    return wide ? r.replace(/\d/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xFEE0)) : r;
  });
}
// 選んだものから、組に入れるもの（ids）と、外の記号へつながる配線（out）を決める
function ktDupSet() {
  const ids = new Set(ktSelEnts().filter((e) => !ktTable(e)).map((e) => e.id)), all = Object.values(doc.ents).filter((e) => isKt(e) && entEditable(e)), ps = new Set(), out = [];
  for (const id of ids) { const e = ENT(id); if (e.type === 'room') e.ps.forEach((p) => ps.add(p)); }
  for (const e of all) if (e.type === 'sym') { if (ps.has(e.p)) ids.add(e.id); else if (ids.has(e.id)) ps.add(e.p); }
  for (const e of all) {   // 線の途中につく端は、元の線が組に入るなら中、入らないなら外
    if (e.type === 'wire' && (e.ja || e.jb)) continue;
    if (e.type === 'room') { if (e.ps.every((p) => ps.has(p))) ids.add(e.id); else ids.delete(e.id); }
    if (e.type !== 'wire') continue;
    const a = ps.has(e.a), b = e.sb && ps.has(e.b);
    if (a && (b || !e.sb)) ids.add(e.id); else { ids.delete(e.id); if (a || b) out.push(e.id); }
  }
  const rest = new Set(all.filter((e) => e.type === 'wire' && (e.ja || e.jb))); for (const e of rest) ids.delete(e.id);
  for (let n = -1; n !== rest.size;) {
    n = rest.size;
    for (const e of rest) { if (rest.has(ENT(e.ja)) || rest.has(ENT(e.jb))) continue; rest.delete(e); const a = e.ja ? ids.has(e.ja) : ps.has(e.a), b = e.jb ? ids.has(e.jb) : e.sb ? ps.has(e.b) : a; if (a && b) ids.add(e.id); else if (a || b) out.push(e.id); }
  }
  return { ids: [...ids], out, ps };
}
const KT_DIRS = { r: ['右へ', 1, 0], d: ['下へ', 0, -1], u: ['上へ', 0, 1], l: ['左へ', -1, 0] };
const ktDupText = { room: 'n', sym: 'lb', wire: 'to', text: 'str' };
let ktDup = null;   // 増やす組（ktDupAct で決める）
function ktDupAct() {
  const S = ktDupSet();
  if (!S.ids.length) { setTool('select'); toast('先に、増やしたい記号・配線・部屋の囲みを選んでから押してください（左上から右下へ囲むと、まとめて選べます）'); return; }
  ktDup = S; setTool('ktdup');
}
TOOLS.ktdup = () => {
  const S = ktDup, z = ktZ(), ents = S.ids.map((id) => ENT(id)), geo = ents.filter((e) => e.type !== 'hatch');
  const box = ktUnion(geo.map((e) => { if (isKt(e)) return ktPartsBox(ktParts(e)); const l = e.type === 'circle' ? [{ x: PT(e.c).x - e.r, y: PT(e.c).y - e.r }, { x: PT(e.c).x + e.r, y: PT(e.c).y + e.r }] : entSamples(e, 16); return ktUnion(l.map((p) => ({ x0: p.x, x1: p.x, y0: p.y, y1: p.y }))); }));
  const W = box.x1 - box.x0, H = box.y1 - box.y0, SZ = doc.sheet?.size && SHEET_SIZES[doc.sheet.size], page = SZ && { x0: 0, y0: 0, x1: (SZ.w - SHEET_MARGIN * 2) * z, y1: (SZ.h - SHEET_MARGIN * 2) * z };
  // 組ごとに変えられる文字（部屋の名前・行き先・図に出す文字・文字）。電源は変えないので出さない
  const cols = []; for (const type of ['room', 'text', 'wire', 'sym']) for (const e of ents) { const s = e.type === type && e[ktDupText[type]]; if (s && !(type === 'wire' && /^AC/i.test(s)) && !cols.some((c) => c.type === type && c.s === s)) cols.push({ type, s, auto: type === 'room' || type === 'text' }); }
  const v = { n: 1, dir: !page || box.x1 + W + 5 * z <= page.x1 ? 'r' : 'd', wrap: 0, gap: 5, step: 1, out: true }, own = new Map();
  const step0 = () => { const l = cols.filter((c) => c.auto && KT_LAST.test(c.s)).map((c) => c.s); if (!l.length || l.some((s) => KT_FLOOR.test(s))) return 1; return (v.dir === 'u' || v.dir === 'd') && l.every((s) => KT_HUND.test(s)) ? 100 : l.length; };
  let stepSet = false;
  // 「1F」と「101号室」が一緒のときは、101 → 201 と階の分だけ増やす
  const floor = cols.some((c) => c.auto && KT_FLOOR.test(c.s)), by = (s) => (floor && !KT_FLOOR.test(s) ? (KT_HUND.test(s) ? 100 : 0) : 1) * v.step;
  const val = (k, i) => own.get(k + '|' + i) ?? (cols[i].auto ? ktNext(cols[i].s, by(cols[i].s) * k) : cols[i].s);
  const swap = (e, k) => { const f = ktDupText[e.type], i = f ? cols.findIndex((c) => c.type === e.type && c.s === e[f]) : -1; return i < 0 ? e : { ...e, [f]: val(k, i) }; };
  const off = (k) => {   // k 番目の組のずれ（0 = 元の組）
    const [, ux, uy] = KT_DIRS[v.dir], st = 2.5 * z, px = Math.ceil((W + v.gap * z) / st - 1e-6) * st, py = Math.ceil((H + v.gap * z) / st - 1e-6) * st, i = v.wrap > 0 ? k % v.wrap : k, j = v.wrap > 0 ? Math.floor(k / v.wrap) : 0;
    return ux ? { x: ux * px * i, y: -py * j } : { x: px * j, y: uy * py * i };
  };
  const ks = () => Array.from({ length: v.n }, (_, i) => i + 1);
  // 外の記号への配線: となりの組を横切らないよう、縦に並べるなら横から、横に並べるなら縦から出す。決めてある折れる所は、元の線にそろえる
  const outWire = (e, d) => { if (e.ja || e.jb) return { ...e }; const m = { ...e, ...(e.rt ? {} : { rt: KT_DIRS[v.dir][1] ? 'vv' : 'hh' }) }; if (S.ps.has(e.a) && Number.isFinite(e.m)) m.m = e.m - (e.rt === 'vv' ? d.y : d.x); return m; };
  const warn = () => {
    const l = ks().map((k) => { const d = off(k); return { x0: box.x0 + d.x, x1: box.x1 + d.x, y0: box.y0 + d.y, y1: box.y1 + d.y }; }), t = 0.01 * z, w = [];
    if (page && l.some((b) => b.x0 < page.x0 - t || b.y0 < page.y0 - t || b.x1 > page.x1 + t || b.y1 > page.y1 + t)) w.push('用紙からはみ出します');
    const mine = new Set(S.ids); if (Object.values(doc.ents).some((e) => { if (mine.has(e.id) || !entVisible(e) || (e.type !== 'sym' && !ktTable(e))) return false; const q = ktBox(e); return l.some((b) => q.x0 < b.x1 && q.x1 > b.x0 && q.y0 < b.y1 && q.y1 > b.y0); })) w.push('ほかの記号や凡例に重なります');
    return w.join('。');
  };
  let bar;
  const names = () => {
    bar.querySelector('.kt-n').innerHTML = !cols.length ? '' : ks().map((k) => `<fieldset><legend>${k + 1} 組目</legend>${cols.map((c, i) => `<textarea rows="${ktLines(c.s).length || 1}" data-k="${k}" data-i="${i}" title="元: ${escHtml(c.s)}" aria-label="${k + 1} 組目の「${escHtml(c.s)}」">${escHtml(val(k, i))}</textarea>`).join('')}</fieldset>`).join('');
  };
  const show = () => { const w = warn(), d = bar.querySelector('.kt-warn'); d.textContent = w && `⚠ ${w}`; d.hidden = !w; bar.querySelector('.ok').textContent = `${v.n} 組増やす`; redraw(); };
  const go = () => {
    const made = [];
    const ok = commit(() => {
      const clip = extract(S.ids), old = Object.keys(clip.ents);
      for (const k of ks()) {
        const d = off(k), ids = insertClip(clip, d.x, d.y), at = {}, wm = Object.fromEntries(old.map((o, i) => [o, ids[i]]));
        old.forEach((o, i) => {
          const s = clip.ents[o], e = ENT(ids[i]), f = ktDupText[e.type]; e.layer = s.layer; if (s.type === 'sym') at[s.p] = e.p;   // 今のレイヤーではなく、元と同じレイヤーに
          if (f) { const t = swap(s, k)[f]; if (t?.trim()) e[f] = t; else if (e.type === 'text') delete doc.ents[e.id]; else delete e[f]; }
        });
        if (v.out) for (const o of S.out) { const e = outWire(ENT(o), d), id = nid('e'); if (e.m === undefined) delete e.m; const x = doc.ents[id] = { ...e, id, a: at[e.a] || e.a, b: at[e.b] || e.b }; for (const [j, q] of [['ja', 'a'], ['jb', 'b']]) if (e[j]) { x[j] = wm[e[j]] || e[j]; x[q] = addPt(PT(e[q]).x + d.x, PT(e[q]).y + d.y, { anno: true }); } wm[o] = id; ids.push(id); }
        made.push(...ids);
      }
    });
    if (!ok) return;
    setTool('select'); sel = new Set(made.filter((id) => ENT(id)).map((id) => 'e:' + id)); redraw(); toast(`${v.n} 組増やしました（元に戻す: Ctrl+Z）`);
  };
  return {
    hint: '左の欄で、数・向き・名前を決めて「増やす」を押してください（薄い色が、増えるもの）／Esc でやめる',
    start() {
      bar = ktBar(`<h4>組で増やす</h4><div class="kt-l"><div class="kt-f">
        <label>増やす数</label><input name="n" type="number" min="1" max="50" value="${v.n}">
        <label>向き</label><select name="dir">${Object.entries(KT_DIRS).map(([k, d]) => `<option value="${k}"${k === v.dir ? ' selected' : ''}>${d[0]}</option>`).join('')}</select>
        <label title="元の組も数えます。その数だけ並んだら、次の列（行）に移ります">折り返す数</label><input name="wrap" type="number" min="0" max="50" placeholder="なし">
        <label>間のあき（mm）</label><input name="gap" type="number" step="2.5" value="${v.gap}">
        ${cols.some((c) => c.auto && KT_LAST.test(c.s)) ? '<label title="名前の中の番号を、1 組ごとにいくつ増やすか">番号の増え方</label><input name="step" type="number">' : ''}</div>
        ${S.out.length ? '<label class="ck"><input type="checkbox" name="out" checked> 外の記号（盤など）への配線も増やす</label>' : ''}<div class="kt-n"></div></div>
        <p class="kt-warn" hidden></p><div class="kt-go"><button type="button" class="no">やめる</button><button type="button" class="ok"></button></div>`);
      bar.classList.add('dup'); const step = bar.querySelector('[name=step]'), auto = () => { if (!stepSet) { v.step = step0(); if (step) step.value = v.step; } }; auto(); names(); show();
      bar.addEventListener('input', (ev) => {
        const t = ev.target; if (t.dataset.k) { own.set(t.dataset.k + '|' + t.dataset.i, t.value); redraw(); return; }
        const x = Number(t.value); if (t.name === 'n') { if (!(x >= 1)) return; v.n = Math.min(50, Math.round(x)); } else if (t.name === 'dir') { v.dir = t.value; auto(); } else if (t.name === 'wrap') v.wrap = x >= 1 ? Math.round(x) : 0;
        else if (t.name === 'gap') { if (t.value === '' || !(x > -500)) return; v.gap = x; } else if (t.name === 'step') { stepSet = true; v.step = Math.round(x) || 0; } else if (t.name === 'out') v.out = t.checked;
        names(); show();
      });
      bar.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') setTool('select'); else if (ev.key === 'Enter' && !ev.isComposing && ev.target.tagName === 'INPUT') { ev.preventDefault(); go(); } });
      bar.querySelector('.no').addEventListener('click', () => setTool('select')); bar.querySelector('.ok').addEventListener('click', go);
      if (lastPointerType !== 'touch') { const i = bar.querySelector('[name=n]'); i.focus(); i.select(); }
    },
    stop: ktBarOff, reset() { setTool('select'); },   // 元に戻す などで図面が変わったら、選び直してもらう
    down() {}, enter: go,
    draw() {
      const R = ktRoutes();
      for (const k of ks()) {
        const d = off(k), Q = (p) => ({ x: PT(p).x + d.x, y: PT(p).y + d.y });
        for (const e of geo) {
          if (isKt(e)) { const x = swap(e, k); ktDraw(x, COL.preview, false, null, ktShift(x.type === 'wire' ? ktWireParts(x, R.get(e.id), z) : ktParts(x), d.x, d.y)); }
          else if (e.type === 'text') drawText(swap(e, k), COL.preview, false, Q(e.p)); else if (e.type === 'line') strokePreview({ type: 'line', a: Q(e.a), b: Q(e.b) }); else if (e.type === 'circle') strokePreview({ type: 'circle', c: Q(e.c), r: e.r });
          else if (e.type === 'arc') { const c = Q(e.c), a = Q(e.a), b = Q(e.b); strokePreview({ type: 'arc', c, r: G.dist(a, c), a0: G.ang(G.sub(a, c)), a1: G.ang(G.sub(b, c)) }); }
        }
        if (v.out) for (const id of S.out) {
          const e = outWire(ENT(id), d), at = ktSymAt(), r = (p) => { const s = ktShape(at.get(p)), q = S.ps.has(p) ? Q(p) : PT(p); return { x: q.x, y: q.y, w: s.w / 2 * z, h: s.h / 2 * z }; }, dd = { a: e.da, b: e.db }, j = (q) => { const w = e['j' + q]; if (!w) return r(e[q]); const own = S.ids.includes(w) || S.out.includes(w), U = R.get(w); if (own) { dd[q] = ktOnPath(U.pts, PT(e[q])).flat ? 'ud' : 'lr'; return { ...Q(e[q]), w: 0, h: 0 }; } const n = ktOnPath(U.pts, Q(e[q])); dd[q] = n.flat ? 'ud' : 'lr'; return { ...n.p, w: 0, h: 0 }; }, A = j('a'), B = j('b');
          ktDraw(e, COL.preview, false, null, ktWireParts(e, ktPath(A, B, e.rt || ktAuto(A, B), e.m, 0, 0, [0, 0], dd.a, dd.b, e.pa, e.pb), z));
        }
      }
    },
  };
};
