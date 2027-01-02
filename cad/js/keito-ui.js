'use strict';
// ============================================================
// 系統図の操作: 記号を置く・配線でつなぐ・凡例・配線種（データと描き方は keito.js）
// ============================================================
let ktPick = { ...KT_SYMS[0].items[0] }, ktCab = 'c1', ktLastTo = '';   // 最後に選んだ記号（練習の始めだけ null = まだ選んでいない）・配線種・行き先

// ---------- ほかの機能から呼ばれるもの ----------
// 記号が消えたら、つないでいた配線も消す
function ktCleanup() {
  const at = new Set(), rooms = []; let any = false;
  for (const id in doc.ents) { const e = doc.ents[id]; if (e.type === 'sym') at.add(e.p); else if (e.type === 'wire') any = true; else if (e.type === 'room') rooms.push(e); }
  for (let go = any; go;) { go = false; for (const id in doc.ents) { const e = doc.ents[id]; if (e.type === 'wire' && (e.a === e.b || !ktEndsOk(e, at, doc.ents))) { delete doc.ents[id]; go = true; } } }   // 元の線が消えたら、分かれた線も
  for (const e of rooms) { if (e.ps.some((p) => !at.has(p))) e.ps = e.ps.filter((p) => at.has(p)); if (!e.ps.length) delete doc.ents[e.id]; }
}
const ktEndsOk = (e, at, ents) => (e.ja ? ents[e.ja]?.type === 'wire' : at.has(e.a)) && (e.jb ? ents[e.jb]?.type === 'wire' : !e.sb || at.has(e.b));
const ktFreeEnds = (e) => (ktTied(e) ? [] : [e.b]);
// コピー: 両端の記号がそろっている配線だけ。使っている配線種も持っていく
function ktExtract(ents, pts) {
  const at = new Set(Object.values(ents).filter((e) => e.type === 'sym').map((e) => e.p)), used = new Set(), kb = new Set(); let cut = false;
  for (let go = true; go;) { go = false; for (const id in ents) if (ents[id].type === 'wire' && !ktEndsOk(ents[id], at, ents)) { delete ents[id]; cut = go = true; } }
  for (const e of Object.values(ents)) if (e.type === 'wire' && e.w) used.add(e.w);
  for (const id in ents) { const e = ents[id]; if (e.type !== 'room' || e.ps.every((p) => at.has(p))) continue; cut = true; e.ps = e.ps.filter((p) => at.has(p)); if (!e.ps.length) delete ents[id]; }
  if (cut) { const keep = new Set(Object.values(ents).flatMap(entPts)); for (const p in pts) if (!keep.has(p) && !pts[p].user) delete pts[p]; }
  for (const e of Object.values(ents)) { if (e.kb) kb.add(e.kb); for (const x of ktIns(e)) if (x.kb) kb.add(x.kb); if (e.type === 'work') for (const r of e.rows || []) for (const k of r.k || []) kb.add(k); }
  const pickUp = (l, u) => l.filter((c) => u.has(c.id)).map((c) => ({ ...c })), ktc = pickUp(ktCables(), used), ktk = pickUp(ktKinds(), kb);
  return { ...(ktc.length ? { ktc } : {}), ...(ktk.length ? { ktk } : {}) };
}
const ktSame = (a, b) => a.n === b.n && (a.sl | 0) === (b.sl | 0) && (a.tx || '') === (b.tx || '');
function ktPaste(clip, ids, emap) {
  for (const id of ids) { const e = doc.ents[id]; for (const j of ['ja', 'jb']) if (e[j]) e[j] = emap[e[j]]; }
  if (clip.ktk) {   // 施工区分: 名前が同じなら、貼り付けた先の区分（色も先のもの）を使う
    const map = {}; for (const c of clip.ktk) { const hit = ktKinds().find((x) => x.n === c.n); if (hit) { map[c.id] = hit.id; continue; } const id = nid('c'); doc.ktk = [...ktKinds().map((x) => ({ ...x })), { ...c, id }]; map[c.id] = id; }
    for (const id of ids) { const e = doc.ents[id], l = entLayer(e); if (e.kb) { e.kb = map[e.kb] || e.kb; if (clip.layers && l.kb) { l.kb = e.kb; l.aci = ktKind(e.kb).aci; } else ktToLayer(e, e.kb); } if (e.in) e.in = ktIns(e).map((x) => (x.kb ? { ...x, kb: map[x.kb] || x.kb } : x)); if (e.type === 'work' && e.rows) e.rows = e.rows.map((r) => (r.k ? { ...r, k: r.k.map((k) => map[k] || k) } : r)); }
  }
  if (!clip.ktc) return; const map = {};
  for (const c of clip.ktc) {
    const l = ktCables(), hit = l.find((x) => x.id === c.id && ktSame(x, c)) || l.find((x) => ktSame(x, c)); if (hit) { map[c.id] = hit.id; continue; }
    const id = nid('c'); doc.ktc = [...l.map((x) => ({ ...x })), { ...c, id }]; map[c.id] = id;
  }
  for (const id of ids) { const e = doc.ents[id]; if (e.type === 'wire' && e.w) e.w = map[e.w] || e.w; }
}
function ktMirror(list, refl) {
  const map = {}, ents = list.map((id) => ENT(id)).filter(isKt), pt = (p) => { const q = refl(PT(p)); return addPt(q.x, q.y, { anno: true }); };
  const side = (s) => { const v = G.sub(refl(KT_U[s]), refl({ x: 0, y: 0 })); return Math.abs(v.x) >= Math.abs(v.y) ? (v.x < 0 ? 'l' : 'r') : v.y < 0 ? 'd' : 'u'; };   // つないだ辺も裏返す
  const put = (e, o) => { const id = nid('e'); doc.ents[id] = { ...JSON.parse(JSON.stringify(e)), id, ...o }; return id; };
  for (const e of ents) if (e.type === 'sym') put(e, { p: map[e.p] = pt(e.p) });
  const slot = (s, v) => { const k = KT_U[s].x ? 'y' : 'x', n = KT_U[side(s)].x ? 'y' : 'x'; return v * Math.sign(G.sub(refl({ x: 0, y: 0, [k]: 1 }), refl({ x: 0, y: 0 }))[n] || 1); };
  const wm = {}, rest = new Set(ents.filter((e) => e.type === 'wire'));
  for (let go = true; go;) {   // 分かれる元の線から順に
    go = false;
    for (const e of rest) {
      if (!(e.ja ? wm[e.ja] : map[e.a]) || (e.jb ? !wm[e.jb] : e.sb && !map[e.b])) continue; rest.delete(e); go = true;
      const a = e.ja ? pt(e.a) : map[e.a], b = e.sb ? map[e.b] : pt(e.b), o = { a, b, m: undefined }; if (!ktTied(e)) ktFollow(b, a);
      for (const k of ['a', 'b']) { if (e['j' + k]) o['j' + k] = wm[e['j' + k]]; if (e['d' + k]) o['d' + k] = side(e['d' + k]); if (e['p' + k] !== undefined) o['p' + k] = slot(e['d' + k], e['p' + k]); }
      wm[e.id] = put(e, o);
    }
  }
  for (const e of ents) if (e.type === 'room' && e.ps.every((p) => map[p])) put(e, { ps: e.ps.map((p) => map[p]) });
}
// 行き先を書いた端は、つないだ記号に付いて動く
function ktFollow(p, a) { Object.assign(PT(p), { follow: a, fx: PT(p).x - PT(a).x, fy: PT(p).y - PT(a).y }); }
function ktGhost(e, P) {
  if (e.type === 'wire') { strokePreview({ type: 'line', a: P(e.a), b: P(e.b) }, COL.preview, [4, 4]); return; }
  ktDraw(e, COL.preview, false, e.type === 'room' ? P : P(e.p));
}

// ---------- 位置をそろえる: ほかの記号の中心 → 2.5mm きざみ ----------
function ktAlign(w, skip = new Set()) {
  const r = { x: w.x, y: w.y, kind: 'none', guides: [] }; if (!setOn('osnap')) return r;
  let dx = 7, dy = 7, gx = null, gy = null; const st = 2.5 * ktZ();
  for (const id in doc.ents) {
    const e = doc.ents[id]; if ((e.type !== 'sym' && e.type !== 'wire') || !entVisible(e)) continue;
    const p = e.type === 'sym' ? e.p : ktTied(e) ? null : e.b; if (!p || skip.has(p)) continue; const q = PT(p), ax = Math.abs(q.x - w.x) * view.s, ay = Math.abs(q.y - w.y) * view.s;
    if (ax < dx) { dx = ax; gx = q; } if (ay < dy) { dy = ay; gy = q; }
  }
  const round = (v) => (st * view.s >= 3 ? Math.round(v / st) * st : v);
  if (gx) { r.x = gx.x; r.guides.push({ axis: 'x', from: { x: gx.x, y: gx.y } }); } else r.x = round(w.x);
  if (gy) { r.y = gy.y; r.guides.push({ axis: 'y', from: { x: gy.x, y: gy.y } }); } else r.y = round(w.y);
  return r;
}
// 選択ツールのドラッグ。true = ここで決めた
function ktBeginDrag(st, id) {
  if (st.in) { st.kind = 'ktin'; return true; }
  if (st.mark) { st.kind = 'ktmark'; st.at = ktMarkBox(ENT(id)).M; return true; }
  const e = ENT(id); if (!isKt(e)) return false;
  if (e.type !== 'wire') { st.kt = e.type === 'room' ? e.ps[0] : e.p; return false; }
  if (sel.size > 1 && sel.has(st.k)) { st.kt = ktTied(e) ? null : e.b; return false; }
  const R = ktRoutes().get(id); if (!R) { st.mode = 'none'; return true; }
  st.eid = id; const end = st.end || ktEndNear(R, st.w) || (ktTied(e) ? null : 'b');   // 行き先の線は、どこをつかんでも先が動く
  if (end) { st.kind = 'ktend'; st.end = end; st.at = end === 'a' ? R.pts[0] : R.pts[R.pts.length - 1]; return true; }
  let best = Infinity; for (let i = 0; i + 1 < R.pts.length; i++) { const p = R.pts[i], q = R.pts[i + 1], d = G.dist(st.w, G.segNearest(st.w, p, q).p); if (d < best) { best = d; st.slide = e.ja && i === 0 ? e.a : e.jb && i === R.pts.length - 2 ? e.b : null; st.flat = Math.abs(p.y - q.y) < Math.abs(p.x - q.x); } }
  st.kind = 'ktbend'; return true;
}
// 線の途中をつかんで動かす。横の線は上下に、縦の線は左右に動く。記号の高さ（幅）まで戻すと、記号の横（縦）からまっすぐ出る
function ktBend(st, w) {
  const x = ENT(st.eid), k = st.flat ? 'y' : 'x', q = setOn('osnap') ? ktAlign(w) : w;
  if (st.slide) { const p = PT(st.slide); p[k] = q[k]; return; }   // 分かれる所につながる線: 元の線の上をすべらせる
  if (x.da || x.db || x.ja || x.jb) { const g = 1.25 * ktZ(), m = w[k] - PT(x.a)[k]; x.rt = st.flat ? 'vv' : 'hh'; x.m = setOn('osnap') ? Math.round(m / g) * g : m; return; }   // つないだ辺はそのまま
  const e = x, z = ktZ(), at = ktSymAt(), R = (p) => { const S = ktShape(at.get(p)), q = PT(p); return st.flat ? { u: q.y, v: q.x, a: S.h / 2 * z, b: S.w / 2 * z } : { u: q.x, v: q.y, a: S.w / 2 * z, b: S.h / 2 * z }; };
  const A = R(e.a), B = R(e.b), c = st.flat ? w.y : w.x, inA = Math.abs(c - A.u) < A.a, inB = Math.abs(c - B.u) < B.a, far = Math.abs(A.v - B.v) > A.b + B.b, side = st.flat ? 'h' : 'v', out = st.flat ? 'v' : 'h', g = 1.25 * z;
  delete e.m;
  if (inA && inB && Math.abs(A.u - B.u) < 0.02 * z && far) e.rt = side + side;
  else if (inA && !inB && Math.abs(A.u - B.u) > B.a + z && Math.abs(A.v - B.v) > A.b + z) e.rt = side + out;
  else if (inB && !inA && Math.abs(A.u - B.u) > A.a + z && Math.abs(A.v - B.v) > B.b + z) e.rt = out + side;
  else { e.rt = out + out; const m = c - A.u; e.m = setOn('osnap') ? Math.round(m / g) * g : m; }
}

function ktDragMove(st, dx, dy) {
  const b = st.kt && st.base[st.kt]; if (!b) return { dx, dy };
  const q = ktAlign({ x: b.x + dx, y: b.y + dy }, new Set(Object.keys(st.base))); snapNow = q.guides.length ? q : null;
  return { dx: q.x - b.x, dy: q.y - b.y };
}

// ---------- 横に出る選択欄 ----------
function ktBar(html) { ktBarOff(); const d = document.createElement('div'); d.id = 'kt-bar'; d.innerHTML = html; stage.appendChild(d); for (const k of ['pointerdown', 'wheel', 'dblclick']) d.addEventListener(k, (ev) => ev.stopPropagation()); return d; }
function ktBarOff() { $('#kt-bar')?.remove(); }
const ktSvg = (o, x0, y0, w, h, cls = '') => `<svg class="${cls}" viewBox="${x0} ${y0} ${w} ${h}" fill="none" stroke="currentColor" stroke-width="${w / 45}" stroke-linecap="round">${o.lines.map(([a, b]) => `<path d="M${a.x} ${-a.y}L${b.x} ${-b.y}"${o.dash ? ` stroke-dasharray="${w / 14} ${w / 22}"` : ''}/>`).join('')}${o.texts.map((t) => `<text x="${t.x}" y="${-t.y}" font-size="${t.h}" fill="currentColor" stroke="none" text-anchor="${{ l: 'start', c: 'middle', r: 'end' }[t.al]}">${escHtml(t.s)}</text>`).join('')}${(o.tris || []).map((t) => `<path d="M${t.map((p) => p.x + ' ' + -p.y).join('L')}Z" fill="currentColor" stroke-width="${w / 90}" stroke-linejoin="round"/>`).join('')}${(o.dots || []).map((d) => `<circle cx="${d.c.x}" cy="${-d.c.y}" r="${d.r}" fill="currentColor" stroke="none"/>`).join('')}</svg>`;
const ktSymSvg = (s) => ktSvg(ktSymParts({ ...s, lb: '' }, { x: 0, y: 0 }, 1), ...(ktShape(s).in ? [-7.7, -4.9, 15.4, 9.8] : [-11, -7, 22, 14]));
const ktCabSvg = (c) => { const o = ktEmpty(), a = { x: -10, y: 0 }, b = { x: 10, y: 0 }; o.lines.push([a, b]); ktMark(o, a, b, c, 1); return ktSvg(o, -11, -5, 22, 7); };

// ---------- 記号 ----------
function ktAddSym(s, p) { const id = nid('e'); doc.ents[id] = { id, type: 'sym', p: addPt(p.x, p.y, { anno: true }), k: s.k, t: s.t || '', n: s.n || '', m: s.m || '', ...(s.old ? { old: true } : {}), ...(s.nl ? { nl: true } : {}), ...(ktKind(s.kb) ? { kb: s.kb } : {}), layer: doc.curLayer }; return id; }
const ktSymHit = (sx, sy) => { const k = pick(sx, sy, { pts: false, glyphs: false, dims: false, entFilter: (e) => e.type === 'sym' }); return k ? k.slice(2) : null; };
TOOLS.ktsym = () => {
  let cur = null, list = [], T = null;   // T = 線の途中に入れる記号の、入る所
  const bar = () => {
    const mine = ktUsed().syms.map(({ k, t, n, m, old, nl, kb }) => ({ k, t, n, m, ...(old ? { old } : {}), ...(nl ? { nl } : {}), ...(kb ? { kb } : {}) })), my = kmSyms(), gs = [...(mine.length ? [{ group: 'この図面で使った記号', items: mine }] : []), ...(my.length ? [{ group: '自分の記号', items: my }] : []), ...KT_SYMS]; list = gs.flatMap((g) => g.items); let i = 0;
    const top = $('#kt-bar .kt-l')?.scrollTop || 0;
    const d = ktBar(`<h4>記号を選ぶ</h4><div class="kt-l">${gs.map((g) => `<h5>${g.group}</h5><div class="kt-g">${g.items.map((s) => `<button type="button" data-i="${i++}" title="${escHtml([s.n, s.m, s.old ? '点線' : ''].filter(Boolean).join('・'))}">${ktSymSvg(s)}<span>${escHtml(s.n || s.t)}${s.m ? `<small>${escHtml(s.m)}</small>` : ''}</span></button>`).join('')}</div>`).join('')}</div>${kmBarHtml(ktPick)}`);
    const mark = () => { let hit = false; for (const b of d.querySelectorAll('[data-i]')) { const on = !hit && !!ktPick && ktKey(list[b.dataset.i]) === ktKey(ktPick); hit ||= on; b.setAttribute('aria-pressed', on); } };
    d.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; const a = b.dataset.km, use = (s) => { ktPick = s; bar(); cv.focus(); };
      if (a) { if (a === 'new') kmDialog(null, use); else if (a === 'edit') kmDialog(ktPick, use); else if (a === 'del') { if (kmDelete(ktPick)) { ktPick = { ...KT_SYMS[0].items[0] }; bar(); } } else if (a === 'exp') kmExport(); else kmImport(bar); return; }
      const was = kmIs(ktPick?.k); ktPick = { ...list[b.dataset.i] }; delete ktPick.id; if (was || kmIs(ktPick.k)) bar(); else mark(); cv.focus();
    }); mark(); d.querySelector('.kt-l').scrollTop = top;
  };
  const inl = () => !!ktPick && !!ktShape(ktPick).in;
  return {
    hint: '記号の欄で選び、置く所をクリック（続けて置けます）／Esc で「選択」に戻る／通電金具と2線変換アダプターは、電気錠か線の上を押すと、線の途中に入ります／置いたあと、選択に戻してダブルクリックすると、文字・名前を変えられます',
    start: bar, stop: ktBarOff, reset: () => bar(),
    move(sx, sy) { T = inl() ? ktInAim(ktPick, sx, sy) : null; hoverKey = T?.id ? 'e:' + T.id : null; cur = ktAlign(toW(sx, sy)); snapNow = T ? null : cur; redraw(); },
    down(ev, sx, sy) {
      if (ev.button !== 0) return;
      const I = inl() ? ktInAim(ktPick, sx, sy) : null; T = null;
      if (I) { if (I.no) toast(I.no); else if (commit(() => ktInAdd(I))) bar(); return; }
      const q = ktAlign(toW(sx, sy)), at = toS(q);
      if (ktSymHit(at.x, at.y)) { toast('そこには記号があります。少し離して置いてください'); return; }
      if (!ktPick) { toast('先に、左の欄で記号を選んでください'); return; }
      if (commit(() => { ktAddSym(ktPick, q); })) bar();
    },
    draw() { if (T && mouse.inside) { if (T.id && ENT(T.id)) ktInGhost(T); return; } if (cur && ktPick && mouse.inside) { ctx.globalAlpha = 0.7; ktDraw({ ...ktPick, type: 'sym' }, COL.preview, false, cur); } },
  };
};
function ktSymDialog(id) {
  const e = ENT(id), same = Object.values(doc.ents).filter((x) => x.type === 'sym' && x.id !== id && entEditable(x) && ktKey(x) === ktKey(e));
  ktForm(`<h3>記号</h3><div class="grid">
    <label>形</label><select name="k">${[...Object.entries(KT_SHAPES).map(([k, s]) => [k, s.label]), ...[...new Map([...(kmIs(e.k) ? [[e.k, e.n || '自分の記号']] : []), ...kmSyms().filter((s) => s.k !== e.k).map((s) => [s.k, s.n])])].map(([k, n]) => [k, `自分の記号: ${n}`])].map(([k, l]) => `<option value="${escHtml(k)}"${k === e.k ? ' selected' : ''}>${escHtml(l)}</option>`).join('')}</select>
    <label>記号の文字</label><input name="t" value="${escHtml(e.t || '')}" placeholder="例: E、CR、02" maxlength="12">
    <label>名前</label><input name="n" value="${escHtml(e.n || '')}" placeholder="凡例に出ます（例: 電気錠）">
    <label>品番など</label><textarea name="m" rows="2" placeholder="凡例で名前の下に出ます（例: XR-10W、別途工事）">${escHtml(e.m || '')}</textarea>
    <label>図に出す文字</label><textarea name="lb" rows="2" placeholder="記号のそばに出ます（例: 入室用）">${escHtml(e.lb || '')}</textarea>
    <label>その位置</label><select name="at">${[['u', '上'], ['d', '下'], ['l', '左'], ['r', '右']].map(([v, l]) => `<option value="${v}"${ktAt(e) === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
    <label class="ck"><input type="checkbox" name="old"${e.old ? ' checked' : ''}> 点線で描く（既設・移設など）</label>
    <label class="ck"><input type="checkbox" name="leg"${e.nl ? '' : ' checked'}> 凡例に出す</label>
    ${same.length ? `<label class="ck"><input type="checkbox" name="all" checked> 同じ記号のほかの ${same.length} 個も直す（「図に出す文字」と位置は、この記号だけ）</label>` : ''}`, (f) => {
    const v = { k: f.k.value, t: f.t.value.trim(), n: f.n.value.trim(), m: f.m.value.trim() }, old = f.old.checked;
    return commit(() => {
      for (const x of [e, ...(f.all?.checked ? same : [])]) { Object.assign(ENT(x.id), v); if (old) ENT(x.id).old = true; else delete ENT(x.id).old; if (f.leg.checked) delete ENT(x.id).nl; else ENT(x.id).nl = true; }
      const x = ENT(id); x.lb = f.lb.value.trim(); x.at = f.at.value; if (!x.lb) { delete x.lb; delete x.at; }
    });
  });
}

// ---------- 配線（引く・つなぎ直すは keito-wire.js） ----------
// 行き先の候補: 図にある盤・装置の「品番など」か名前 + 「へ」
function ktToList() {
  const s = new Set(); for (const e of ktUsed().syms) if (!ktSq(e) && !ktShape(e).in) { const m = ktLines(e.m)[0] || e.n; if (m) s.add(m + 'へ'); }
  for (const id in doc.ents) if (doc.ents[id].to) s.add(doc.ents[id].to); s.add('AC100V'); s.add('火報連動'); return [...s];
}
const ktToFields = (v) => `<label>行き先の文字</label><input name="to" value="${escHtml(v.to || '')}" list="kt-to" placeholder="例: 制御器へ、AC100V" autocomplete="off"><datalist id="kt-to">${ktToList().map((x) => `<option value="${escHtml(x)}">`).join('')}</datalist>`;
function ktToDialog(v, done) {   // v.cab = これから引く線の配線種の名前。電源のときは印を付けないので、その場で知らせる
  ktForm(`<h3>配線の行き先</h3><div class="grid">${ktToFields(v)}</div><label class="ck"><input type="checkbox" name="arw"${v.arw ? ' checked' : ''}> 先に矢印を付ける</label>${v.cab ? `<p class="kt-ac" role="status" hidden>電源の線なので、選んでいる「${escHtml(v.cab)}」の印は付けず、ただの線で描きます。付けたいときは、あとで線を右クリックして配線種を選びます。</p>` : ''}`, (f) => done(f.to.value.trim(), f.arw.checked), (f) => {
    const p = f.querySelector('.kt-ac'), note = () => { if (p) p.hidden = !/^AC/i.test(f.to.value.trim()); }; f.to.addEventListener('input', note); note();
    let hand = false; f.arw.addEventListener('change', () => { hand = true; }); f.to.addEventListener('input', () => { if (!hand) f.arw.checked = !/^AC/i.test(f.to.value); });   // 電源は矢印なし
  });
}
const KT_ENDS = ['da', 'db', 'pa', 'pb'];   // つなぐ辺と、辺の上の位置
const KT_ROUTES = [['', '自動'], ['hh', '横から出て横へ'], ['vv', '縦から出て縦へ'], ['hv', '横から出て縦へ'], ['vh', '縦から出て横へ']];
function ktSetRoute(ids, v) { return commit(() => { for (const id of ids) { const e = ENT(id); if (v) e.rt = v; else delete e.rt; delete e.m; for (const k of KT_ENDS) delete e[k]; } }); }
function ktWireDialog(id) {
  const e = ENT(id);
  ktForm(`<h3>配線</h3><div class="grid"><label>配線種</label><select name="w">${[...ktCables(), { id: '', n: '印を付けない' }].map((c) => `<option value="${c.id}"${(e.w || '') === c.id ? ' selected' : ''}>${escHtml(c.n)}</option>`).join('')}</select>
    <label>通り方</label><select name="rt">${e.da || e.db ? '<option value="side" selected>つないだ辺のまま</option>' : ''}${KT_ROUTES.map(([v, l]) => `<option value="${v}"${!e.da && !e.db && (e.rt || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select>${ktTied(e) ? '' : ktToFields(e)}</div>
    ${ktTied(e) ? '' : `<label class="ck"><input type="checkbox" name="arw"${e.arw ? ' checked' : ''}> 先に矢印を付ける</label>`}`, (f) => commit(() => {
    const x = ENT(id); if (f.w.value) x.w = f.w.value; else delete x.w;
    if (f.rt.value !== 'side' && (x.da || x.db || (x.rt || '') !== f.rt.value)) { for (const k of KT_ENDS) delete x[k]; if (f.rt.value) x.rt = f.rt.value; else delete x.rt; delete x.m; }
    if (!ktTied(x)) { const to = f.to.value.trim(); if (to) x.to = to; else delete x.to; if (f.arw.checked) x.arw = true; else delete x.arw; }
  }));
}

// ---------- 配線種 ----------
function ktCableDialog() {
  const used = new Set(Object.values(doc.ents).filter((e) => e.type === 'wire' && e.w).map((e) => e.w));
  const row = (c) => `<div class="kt-c" data-id="${escHtml(c.id)}"><span class="kpv"></span><input data-f="n" value="${escHtml(c.n)}" placeholder="例: CPEVS1.2-2P" aria-label="名前"><select data-f="sl" aria-label="斜線の数">${[0, 1, 2, 3, 4, 5].map((n) => `<option${(c.sl | 0) === n ? ' selected' : ''}>${n}</option>`).join('')}</select><input data-f="tx" value="${escHtml(c.tx || '')}" maxlength="8" aria-label="線に付ける文字"><input data-f="note" value="${escHtml(c.note || '')}" placeholder="例: MAX100m" aria-label="注記"><button type="button" class="x" title="${used.has(c.id) ? '図で使っているので消せません' : 'この配線種を消す'}"${used.has(c.id) ? ' disabled' : ''}>×</button></div>`;
  ktForm(`<h3>配線種</h3><div class="kt-c hd"><span></span><b>名前</b><b>斜線</b><b>文字</b><b>注記</b><i></i></div><div class="kt-cl">${ktCables().map(row).join('')}</div><button type="button" class="kt-add">＋ 配線種を足す</button><p class="note">名前と注記は凡例に、斜線と文字は線の上に出ます。この図面に保存されます。</p>`, (f) => {
    const l = [...f.querySelectorAll('.kt-cl .kt-c')].map((d) => ({ d, v: read(d) }));
    const bad = l.find((x) => !x.v.n && (used.has(x.v.id) || x.v.tx || x.v.sl || x.v.note)); if (bad) { toast('配線種の名前を入れてください'); bad.d.querySelector('[data-f="n"]').focus(); return false; }
    const ok = commit(() => { doc.ktc = l.filter((x) => x.v.n).map((x) => ({ ...x.v, id: x.v.id || nid('c') })); }); if (ok && tool?.name === 'ktwire') tool.reset(); return ok;
  }, (f) => {
    const show = (d) => { d.querySelector('.kpv').innerHTML = ktCabSvg(read(d)); }; f.querySelectorAll('.kt-cl .kt-c').forEach(show);
    f.addEventListener('input', (ev) => { const d = ev.target.closest('.kt-cl .kt-c'); if (d) show(d); });
    f.addEventListener('click', (ev) => {
      if (ev.target.closest('.x')) ev.target.closest('.kt-c').remove();
      else if (ev.target.closest('.kt-add')) { const l = f.querySelector('.kt-cl'); l.insertAdjacentHTML('beforeend', row({ id: '', n: '', sl: 1, tx: '' })); show(l.lastElementChild); l.lastElementChild.querySelector('[data-f="n"]').focus(); }
    });
  }, 'ktc');
  function read(d) { const v = (k) => d.querySelector(`[data-f="${k}"]`).value.trim(), note = v('note'); return { id: d.dataset.id, n: v('n'), sl: +v('sl'), tx: v('tx'), ...(note ? { note } : {}) }; }
}

// ---------- 凡例 ----------
// type = legend（凡例）/ work（施工区分の表）。図に 1 つずつ
const KT_TBL = { legend: ['凡例', '置いた記号と配線から自動で変わります'], work: ['施工区分の表', '図の色分けから自動で変わります。ダブルクリックで行を足したり直したりできます'] };
function ktTableAct(type) {
  const old = Object.values(doc.ents).find((e) => e.type === type && entEditable(e));
  if (old) { setTool('select'); sel = new Set(['e:' + old.id]); redraw(); toast(`${KT_TBL[type][0]}はもうあります。ドラッグで動かせます。中身は、${KT_TBL[type][1]}`); return; }
  setTool(type === 'work' ? 'ktwork' : 'ktleg');
}
const ktTableTool = (type) => () => {
  let cur = null; const S = doc.sheet?.size && SHEET_SIZES[doc.sheet.size], w = S ? S.w - SHEET_MARGIN * 2 - 10 : 0, wd = type === 'work' ? Math.min(KT_WORK_W, w || KT_WORK_W) : 0, o = wd ? { type, wd } : { type };
  return {
    hint: `${KT_TBL[type][0]}の左上の位置をクリック／中身は、${KT_TBL[type][1]}／Esc でやめる`,
    move(sx, sy) { cur = ktAlign(toW(sx, sy)); redraw(); },
    down(ev, sx, sy) { if (ev.button !== 0) return; const q = ktAlign(toW(sx, sy)); let id; if (commit(() => { id = nid('e'); doc.ents[id] = { id, ...o, p: addPt(q.x, q.y, { anno: true }), layer: ktPlain() || doc.curLayer }; })) { setTool('select'); sel = new Set(['e:' + id]); redraw(); } },
    draw() { if (cur && mouse.inside) ktDraw(o, COL.preview, false, cur); },
  };
};
TOOLS.ktleg = ktTableTool('legend'); TOOLS.ktwork = ktTableTool('work');
function ktLegendDialog(id) {
  const e = ENT(id);
  ktForm(`<h3>凡例</h3><div class="grid"><label>いちばん広い幅（紙の mm）</label><input name="wd" inputmode="decimal" placeholder="自動（図枠に収まるまで）" value="${e.wd > 0 && (e.wf || e.wd !== KT_LEG_W) ? fmtNum(e.wd, 1) : ''}"></div><p class="note">上の線は、中身に合わせて伸び縮みします。この幅か図枠に入りきらない分は、次の段に送ります。空にすると自動です。中身は、置いた記号と配線から自動で変わります。名前を直すときは、図の記号をダブルクリックしてください。</p>`, (f) => {
    const s = f.wd.value.trim(), v = s && evalExpr(s); if (s && !(v >= 40)) { toast('幅は 40 以上の数字を入れるか、空にしてください'); return false; } return commit(() => { const x = ENT(id); delete x.wd; delete x.wf; if (s) { x.wd = v; x.wf = true; } });
  });
}

// ---------- 共通 ----------
const ktEdit = (id) => ({ sym: ktSymDialog, wire: ktWireDialog, legend: ktLegendDialog, room: ktRoomDialog, work: ktWorkDialog })[ENT(id).type](id);
function ktForm(html, done, init, cls = '') {
  closeNewDialog(); const dlg = document.createElement('div'); dlg.id = 'new-dlg';
  dlg.innerHTML = `<form class="kt ${cls}" autocomplete="off">${html}<div class="btns"><button type="button" class="no">やめる</button><button type="submit" class="ok">決定</button></div></form>`;
  document.body.appendChild(dlg); const f = dlg.querySelector('form'); init?.(f);
  dlg.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') closeNewDialog(); else if (ev.key === 'Enter' && ev.target.tagName === 'INPUT' && ev.isComposing) ev.preventDefault(); });
  dlg.querySelector('.no').addEventListener('click', closeNewDialog); dlg.addEventListener('pointerdown', (ev) => { if (ev.target === dlg) closeNewDialog(); });
  f.addEventListener('submit', (ev) => { ev.preventDefault(); if (done(f) !== false) closeNewDialog(); });
  const i = f.querySelector('input:not([type=checkbox]), select'); if (i && lastPointerType !== 'touch') { i.focus(); i.select?.(); }
}
function ktMenu(id, x, y) {
  ktInSel = null;
  const k = 'e:' + id, e = ENT(id); if (!sel.has(k)) { sel.clear(); sel.add(k); growSel(); redraw(); }
  const pickd = [...sel].filter((s) => s[0] === 'e' && ENT(s.slice(2))?.type === e.type).map((s) => s.slice(2)), wires = () => pickd, rows = [];
  if (e.type === 'wire') {
    rows.push({ row: '配線種', opts: [...ktCables(), { id: '', n: '印なし' }].map((c) => ({ label: c.n, on: (e.w || '') === c.id, act: () => commit(() => { for (const i of wires()) if (c.id) ENT(i).w = c.id; else delete ENT(i).w; }) })) });
    rows.push({ row: '通り方', opts: KT_ROUTES.map(([v, l]) => ({ label: l, on: !e.da && !e.db && (e.rt || '') === v, act: () => ktSetRoute(wires(), v) })) });
  }
  if (e.type === 'sym' && /錠/.test(e.n || '') && ktSq(e)) rows.push(...ktInRow(pickd));
  const mks = e.type === 'wire' ? pickd.filter((i) => ENT(i).mk !== undefined) : [];
  if (e.type === 'sym') rows.push({ row: '線', opts: [[false, '― 実線'], [true, '- - 点線']].map(([v, l]) => ({ label: l, title: '点線は、既設・移設の機器などに', on: !!e.old === v, act: () => commit(() => { for (const i of pickd) if (v) ENT(i).old = true; else delete ENT(i).old; }) })) });
  if (e.type === 'sym' || e.type === 'wire') rows.push({ row: '施工区分', opts: [...ktKinds(), { id: '', n: 'なし' }].map((c) => ({ label: c.n, on: (ktKind(e.kb)?.id || '') === c.id, act: () => commit(() => ktSetKb([...sel].filter((s) => s[0] === 'e').map((s) => s.slice(2)), c.id)) })) });
  popMenu({ getBoundingClientRect: () => ({ left: x, bottom: y }) }, [...rows, { label: { sym: '文字・名前を変える…', wire: '配線を直す…', legend: '凡例の幅を変える…', room: '名前・形を変える…', work: '表の行を足す・直す…' }[e.type], act: () => ktEdit(id) },
    ...(mks.length ? [{ label: '印を元の所に戻す', act: () => commit(() => { for (const i of mks) delete ENT(i).mk; }) }] : []),
    ...(e.type === 'sym' ? [{ label: 'この記号を続けて置く', act: () => { const { k: kk, t, n, m, old, nl, kb } = e; ktPick = { k: kk, t, n, m, ...(old ? { old } : {}), ...(nl ? { nl } : {}), ...(kb ? { kb } : {}) }; setTool('ktsym'); } }] : []),
    ...(e.type === 'sym' ? [{ label: '部屋・階で囲む…', act: ktRoomAct }] : []), ...(e.type === 'sym' || e.type === 'room' ? [{ label: '組で増やす…', act: ktDupAct }] : []),
    ...(e.type === 'legend' ? [{ label: '配線種を足す・直す…', act: ktCableDialog }] : []), ...(e.type === 'work' ? [{ label: '施工区分を足す・直す…', act: ktKindDialog }] : []), ...blockRow(e), { sep: true }, { label: '削除', danger: true, act: deleteSelection }]);
}
