// ============================================================
// テンプレート: エスカッションなどを寸法・拘束つきで描く
// ============================================================
// 共通の決まり（エスカッション）
const ESC_RULE = { cornerR: 5, screwEdge: 10, screwD: 4, screwCsk: 6, screwNote: 'M4 皿ビス（φ4・皿φ6）' };

// 形のデータ: 原点 = プレートの左下、x 右・y 上（mm）
// outline: { type: 'rect', W, H } / { type: 'circle', D }（中心が原点）
// features: { type: 'circle', d, x, y } / { type: 'rect', w, h, x, y, r }（x,y は中心）/ { type: 'slot', w, h, x, y }
// screws: false で四隅のビス穴なし
const TEMPLATES = [...(typeof ESC_DATA !== 'undefined' ? ESC_DATA : []), ...(typeof STRIKE_DATA !== 'undefined' ? STRIKE_DATA : [])];

function templateById(id) { return TEMPLATES.find((t) => t.id === id); }

// t を今の図面に描く。opt.at = 左下の位置（省略で原点にくっつけて完全拘束）。戻り値: 作った図形の id
function buildTemplate(t, opt = {}) {
  const made = [];
  const ox = opt.at ? opt.at.x : 0, oy = opt.at ? opt.at.y : 0;
  const P = (x, y, extra) => addPt(ox + x, oy + y, extra);
  const W0 = (w) => ({ x: ox + w.x, y: oy + w.y });   // 寸法の文字位置（プレート基準 → 図面）
  const L = (a, b, c) => { const id = addLine(a, b, c); made.push(id); return id; };
  const C = (c, r) => { const id = addCircle(c, r); made.push(id); return id; };
  const dim = (o, at, ref) => { const id = addCon(o); const c = doc.cons[id]; measureDim(c); if (ref) c.ref = true; setDimLabel(c, W0(at)); return c; };
  // 角を丸める（フィレットと同じ: 角の点は「仮想の角」として残し、寸法の基準に使える）
  const round = (i1, i2, r) => {
    const p = filletPlan(i1, i2, r); if (!p || p.tooBig) return null;
    const e1 = ENT(p.i1), e2 = ENT(p.i2);
    const t1 = P(p.T1.x, p.T1.y), t2 = P(p.T2.x, p.T2.y), c = P(p.C.x, p.C.y);
    e1[p.n1] = t1; e2[p.n2] = t2;
    const arc = p.ccw ? addArc(c, t1, t2, e1.cons) : addArc(c, t2, t1, e1.cons);
    made.push(arc);
    addCon(makeTan(p.i1, arc)); addCon(makeTan(p.i2, arc));
    if (p.shared) { PT(p.shared).user = true; addCon({ type: 'on', p: p.shared, e: p.i1 }); addCon({ type: 'on', p: p.shared, e: p.i2 }); }
    return arc;
  };
  // 長方形（4 本の線・水平垂直）。戻り値 { pts:[左下,右下,右上,左上], lines:[下,右,上,左] }
  const box = (x0, y0, x1, y1, p0) => {
    const a = p0 || P(x0, y0), b = P(x1, y0), c = P(x1, y1), d = P(x0, y1);
    const ls = [L(a, b), L(b, c), L(c, d), L(d, a)];
    addCon({ type: 'hor', e: ls[0] }); addCon({ type: 'ver', e: ls[1] }); addCon({ type: 'hor', e: ls[2] }); addCon({ type: 'ver', e: ls[3] });
    return { pts: [a, b, c, d], lines: ls };
  };
  const roundBox = (bx, r, dimAt, which = [0, 1, 2, 3]) => {
    const arcs = [];
    for (const i of which) arcs.push(round(bx.lines[i], bx.lines[(i + 1) % 4], r));
    if (arcs[0]) {
      dim({ type: 'rad', e: arcs[0] }, dimAt(arcs[0]));
      for (const a of arcs.slice(1)) if (a) addCon({ type: 'equal', e: arcs[0], f: a });
    }
  };

  const o = t.outline;
  if (o.type === 'circle') {
    const R = o.D / 2;
    const c0 = opt.at ? P(0, 0) : 'O';
    const ce = C(c0, R);
    dim({ type: 'dia', e: ce }, { x: R * 0.75 + 8, y: R * 0.75 + 8 });
    for (const f of t.features || []) addFeature(f, { ref: c0, x0: 0, y0: 0, W: 0, H: 0, centered: true });
    if (t.note !== false) made.push(addText(P(R + 15, -R, { anno: true, follow: c0, fx: R + 15, fy: -R }), templateNote(t), 3.5));
    return made;
  }
  // ---- 長方形（taper: 下の幅 W・上の幅 Wt の台形、左右対称）のプレート ----
  const W = o.W, H = o.H, off = o.type === 'taper' ? (W - o.Wt) / 2 : 0;
  let plate;
  if (off) {
    const a = opt.at ? P(0, 0) : 'O', b = P(W, 0), c = P(W - off, H), d = P(off, H);
    const ls = [L(a, b), L(b, c), L(c, d), L(d, a)];
    addCon({ type: 'hor', e: ls[0] });   // 上の辺は直列寸法の所で水平に揃える
    plate = { pts: [a, b, c, d], lines: ls };
  } else plate = box(0, 0, W, H, opt.at ? null : 'O');
  const [p00, pW0, pWH, p0H] = plate.pts;
  // 寸法: 1 段目 = 端から穴・ビスまでを直列（差の寸法を一直線）、2 段目 = 全体（参考寸法）
  const STEP = 7;
  // 角 R
  // cornerRs: 角ごとの R（0 右下・1 右上・2 左上・3 左下）。同じ R の角どうしは「等しい」でまとめる
  const rs = t.cornerRs || [0, 1, 2, 3].map((i) => (!t.corners || t.corners.includes(i)) ? (t.cornerR ?? ESC_RULE.cornerR) : 0);
  for (const r of new Set(rs)) {
    if (!(r > 0)) continue;
    roundBox(plate, r, (arc) => {
      const c = PT(ENT(arc).c), sx = c.x - ox < W / 2 ? -1 : 1, sy = c.y - oy < H / 2 ? -1 : 1;
      return { x: c.x - ox + sx * r * 2.2, y: c.y - oy + sy * r * 2.2 };
    }, [0, 1, 2, 3].filter((i) => rs[i] === r));
  }

  // ---- 加工穴 ----
  const ctx0 = { x0: 0, y0: 0, W, H, top: p0H, bottom: p00 };
  // 同じ x / y の点は揃える拘束でまとめ、違う x / y は最後に直列寸法でつなぐ
  const xs = new Map([[0, p00], [Math.round(W * 100), pW0]]), ys = new Map([[0, p00], [Math.round(H * 100), p0H]]);
  function place(pid, x, y) {
    const kx = Math.round(x * 100), ky = Math.round(y * 100);
    if (xs.has(kx)) addCon({ type: 'ver', p: xs.get(kx), q: pid }); else xs.set(kx, pid);
    if (ys.has(ky)) addCon({ type: 'hor', p: ys.get(ky), q: pid }); else ys.set(ky, pid);
  }
  if (off) { xs.set(Math.round(off * 100), p0H); place(pWH, W - off, H); }
  function addFeature(f, cx) {
    if (f.type === 'circle') {
      if (cx.centered) {
        const c = f.x || f.y ? P(f.x, f.y) : cx.ref;
        const ce = C(c, f.d / 2);
        if (c !== cx.ref) { dim({ type: 'hdist', p: cx.ref, q: c }, { x: f.x / 2, y: f.y - f.d }); dim({ type: 'vdist', p: cx.ref, q: c }, { x: f.x - f.d, y: f.y / 2 }); }
        dim({ type: 'dia', e: ce }, { x: f.x + f.d * 0.4 + 6, y: f.y + f.d * 0.4 + 6 });
        return;
      }
      const c = P(f.x, f.y);
      const ce = C(c, f.d / 2);
      place(c, f.x, f.y);
      dim({ type: 'dia', e: ce }, { x: f.x + f.d * 0.38 + 7, y: f.y + f.d * 0.38 + 7 });
      return ce;
    }
    if (f.type === 'mark') {   // 穴の寸法がない所: 中心の点と名前だけ
      const m = P(f.x, f.y, { user: true });
      place(m, f.x, f.y);
      made.push(addText(P(f.x + 3, f.y + 3, { anno: true, follow: m, fx: 3, fy: 3 }), f.label || 'レバー中心', 3));
      return null;
    }
    if (f.type === 'rect' || f.type === 'slot') {
      const w = f.w, h = f.h, x0 = f.x - w / 2, y0 = f.y - h / 2;
      const bx = box(x0, y0, x0 + w, y0 + h);
      dim({ type: 'hdist', p: bx.pts[3], q: bx.pts[2] }, { x: f.x, y: y0 + h + 6 });
      dim({ type: 'vdist', p: bx.pts[1], q: bx.pts[2] }, { x: x0 + w + 6, y: f.y });
      // 中心: 対角の作図線の中点
      const ctr = P(f.x, f.y); PT(ctr).user = true;
      const dg = L(bx.pts[0], bx.pts[2], true);
      addCon({ type: 'mid', p: ctr, e: dg });
      place(ctr, f.x, f.y);
      const rr = f.type === 'slot' ? Math.min(w, h) / 2 - 1e-3 : f.r || 0;
      if (rr > 0) roundBox(bx, rr, (arc) => { const c = PT(ENT(arc).c); return { x: c.x - ox + rr + 6, y: c.y - oy + rr + 6 }; });
      return null;
    }
    return null;
  }
  for (const f of t.features || []) addFeature(f, ctx0);

  // ---- ビス穴（標準は四隅・各辺から 10。screwPos で位置を指定）----
  if (t.screws !== false) {
    const e = ESC_RULE.screwEdge, d = t.screwD || ESC_RULE.screwD, csk = t.screwCsk || ESC_RULE.screwCsk;
    const pos = t.screwPos || [[e, H - e], [W - e, H - e], [e, e], [W - e, e]];
    const ks = pos.map(([x, y]) => P(x, y));
    const q = ks.map((k) => C(k, d / 2));
    const cs = csk ? ks.map((k) => C(k, csk / 2)) : [];
    const [x0s, y0s] = pos[0];
    pos.forEach(([x, y], i) => place(ks[i], x, y));
    dim({ type: 'dia', e: q[0] }, { x: x0s + 9, y: y0s - 9 });
    for (const x of q.slice(1)) addCon({ type: 'equal', e: q[0], f: x });
    if (cs.length) {
      dim({ type: 'dia', e: cs[0] }, { x: x0s + 12, y: y0s + 4 });
      for (const x of cs.slice(1)) addCon({ type: 'equal', e: cs[0], f: x });
    }
  }
  // ---- 直列寸法（上側に横、左側に縦）----
  const kxs = [...xs.keys()].sort((a, b) => a - b), kys = [...ys.keys()].sort((a, b) => a - b);
  for (let i = 1; i < kxs.length; i++)
    dim({ type: 'hdist', p: xs.get(kxs[i - 1]), q: xs.get(kxs[i]) }, { x: (kxs[i - 1] + kxs[i]) / 200, y: H + STEP });
  for (let i = 1; i < kys.length; i++)
    dim({ type: 'vdist', p: ys.get(kys[i - 1]), q: ys.get(kys[i]) }, { x: -STEP, y: (kys[i - 1] + kys[i]) / 200 });
  // 全体寸法: 直列で決まるので参考寸法（間が 1 つだけなら直列がそのまま全体）
  if (kxs.length > 2) dim({ type: 'hdist', p: p0H, q: pWH }, { x: W / 2, y: H + STEP * 2 }, true);
  if (kys.length > 2) dim({ type: 'vdist', p: p00, q: p0H }, { x: -STEP * 2, y: H / 2 }, true);
  if (off) dim({ type: 'hdist', p: p00, q: pW0 }, { x: W / 2, y: -STEP }, true);   // 台形: 下の幅も参考寸法で
  if (t.note !== false) made.push(addText(P(W + 20, 0, { anno: true, follow: p00, fx: W + 20, fy: 0 }), templateNote(t), 3.5));   // 図形を動かすと一緒に付いてくる
  return made;
}
function templateNote(t) {
  const lines = [t.name];
  if (t.code) lines.push('商品コード ' + t.code);
  if (t.material) lines.push(t.material);
  if (t.outline.type === 'rect' || t.outline.type === 'taper') {
    const r = t.cornerR ?? ESC_RULE.cornerR;
    const corner = t.cornerRs ? '角 ' + [...new Set(t.cornerRs)].filter((x) => x > 0).map((x) => 'R' + x).join('・') : t.corners && t.corners.length < 4 ? `角 R${r}（${t.corners.length} か所）` : `角 R${r}`;
    lines.push(corner + (t.screws === false ? '' : t.screwPos ? `・${t.screwNote || ESC_RULE.screwNote} ${t.screwPos.length} か所` : `・四隅 ${ESC_RULE.screwNote}（辺から ${ESC_RULE.screwEdge}）`));
  }
  if (t.memo) lines.push('※' + t.memo);
  return lines.join('\n');
}

// ---------- 選ぶ画面の形の見本（作りかけの図面には触らない: 別の図面で描いて絵にし、すぐ元に戻す）----------
const tplPreviewCache = new Map();
function templateShapes(t) {
  if (tplPreviewCache.has(t.id)) return tplPreviewCache.get(t.id);
  const keep = doc; let out = null;
  try {
    doc = newDoc(); buildTemplate(t, { at: { x: 0, y: 0 } }); solveAll();
    out = [];
    for (const k in doc.ents) {
      const e = doc.ents[k];
      if (e.cons || !['line', 'circle', 'arc'].includes(e.type)) continue;
      if (e.type === 'line') out.push({ t: 'l', a: { ...PT(e.a) }, b: { ...PT(e.b) } });
      else { const g = arcInfo(e); out.push({ t: e.type === 'circle' ? 'c' : 'a', c: { ...g.c }, r: g.r, a0: g.a0, a1: g.a1 }); }
    }
  } catch (err) { console.error(err); out = []; }
  doc = keep;
  tplPreviewCache.set(t.id, out);
  return out;
}
function drawTemplatePreview(cvs, t) {
  const dpr = window.devicePixelRatio || 1, w = cvs.clientWidth, h = cvs.clientHeight;
  cvs.width = w * dpr; cvs.height = h * dpr;
  const c = cvs.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
  if (!t) return;
  const sh = templateShapes(t); if (!sh.length) return;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const ext = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const g of sh) if (g.t === 'l') { ext(g.a.x, g.a.y); ext(g.b.x, g.b.y); } else { ext(g.c.x - g.r, g.c.y - g.r); ext(g.c.x + g.r, g.c.y + g.r); }
  const pad = 14, k = Math.min((w - pad * 2) / Math.max(1e-6, x1 - x0), (h - pad * 2 - 18) / Math.max(1e-6, y1 - y0));
  const ox = (w - (x1 - x0) * k) / 2, oy = (h - 18 - (y1 - y0) * k) / 2;
  const S = (p) => ({ x: ox + (p.x - x0) * k, y: oy + (y1 - p.y) * k });
  c.strokeStyle = '#1d4f91'; c.lineWidth = 1.3;
  for (const g of sh) {
    c.beginPath();
    if (g.t === 'l') { const a = S(g.a), b = S(g.b); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); }
    else { const q = S(g.c); if (g.t === 'c') c.arc(q.x, q.y, g.r * k, 0, Math.PI * 2); else c.arc(q.x, q.y, g.r * k, -g.a0, -g.a1, true); }
    c.stroke();
  }
  c.fillStyle = '#5b6672'; c.font = '11px system-ui, sans-serif'; c.textAlign = 'center';
  const o = t.outline, size = o.type === 'circle' ? `φ${o.D}` : o.type === 'taper' ? `上${o.Wt}・下${o.W}×${o.H}` : `${o.W}×${o.H}`;
  c.fillText(size + ' mm', w / 2, h - 6);
}

// ---------- テンプレートを選ぶ画面 ----------
function templateDialog() {
  closeNewDialog();
  if (!TEMPLATES.length) { toast('テンプレートがありません'); return; }
  const dlg = document.createElement('div'); dlg.id = 'new-dlg';
  const size = (t) => t.outline.type === 'circle' ? `φ${t.outline.D}` : t.outline.type === 'taper' ? `${t.outline.Wt}/${t.outline.W}×${t.outline.H}` : `${t.outline.W}×${t.outline.H}`;
  dlg.innerHTML = `<form class="tpl">
    <h3>テンプレート</h3>
    <input name="q" placeholder="絞り込み（例: AU、LA、90×250、φ55）" autocomplete="off">
    <div class="tpl-body"><div class="tpl-list"></div><div class="tpl-prev"><canvas></canvas><p class="tpl-prev-name">カーソルを乗せると形を表示</p></div></div>
    <p class="note">角 R${ESC_RULE.cornerR}・四隅に ${ESC_RULE.screwNote}（辺から ${ESC_RULE.screwEdge}）で、寸法と拘束つきで描きます（丸座は角・ビスなし。JL の品は図面どおり）。寸法はあとから変えられます。</p>
    <div class="btns"><button type="button" class="cancel">閉じる</button><button type="button" class="new">新しい図面で開く</button><button type="submit" class="ok">今の図面に追加</button></div>
  </form>`;
  document.body.appendChild(dlg);
  const form = dlg.querySelector('form'), list = dlg.querySelector('.tpl-list');
  const pcv = dlg.querySelector('.tpl-prev canvas'), pname = dlg.querySelector('.tpl-prev-name');
  let cur = null, shown = null;
  const show = (id) => {
    if (id === shown) return; shown = id;
    const t = id && templateById(id);
    drawTemplatePreview(pcv, t);
    pname.textContent = t ? t.name + (t.memo ? '（※推定あり）' : '') : 'カーソルを乗せると形を表示';
  };
  const render = () => {
    const q = form.q.value.trim().toLowerCase().replace(/[xｘ]/g, '×');
    const hit = TEMPLATES.filter((t) => !q || (t.name + ' ' + (t.code || '') + ' ' + size(t) + ' ' + (t.memo || '')).toLowerCase().includes(q));
    list.innerHTML = hit.map((t) => `<label class="${t.id === cur ? 'on' : ''}"><input type="radio" name="t" value="${t.id}" ${t.id === cur ? 'checked' : ''}><span>${escHtml(t.name)}</span><b>${size(t)}</b>${t.memo ? `<i title="${escHtml(t.memo)}">※</i>` : ''}</label>`).join('') || '<p class="note">見つかりません</p>';
    list.querySelectorAll('input').forEach((r) => r.addEventListener('change', () => { cur = r.value; render(); show(cur); }));
    list.querySelectorAll('label').forEach((l) => l.addEventListener('pointerenter', (ev) => { if (ev.pointerType === 'mouse') show(l.querySelector('input').value); }));
    list.querySelectorAll('label').forEach((l) => l.addEventListener('dblclick', () => { cur = l.querySelector('input').value; insertTemplate(cur, false); }));
  };
  form.q.addEventListener('input', render);
  list.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse') show(cur); });   // 外れたら選んでいるものに戻す
  render();
  dlg.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') closeNewDialog(); });
  dlg.querySelector('.cancel').addEventListener('click', closeNewDialog);
  dlg.addEventListener('pointerdown', (ev) => { if (ev.target === dlg) closeNewDialog(); });
  dlg.querySelector('.new').addEventListener('click', () => { if (cur) insertTemplate(cur, true); else toast('テンプレートを選んでください'); });
  form.addEventListener('submit', (ev) => { ev.preventDefault(); if (cur) insertTemplate(cur, false); else toast('テンプレートを選んでください'); });
  setTimeout(() => form.q.focus(), 0);
}
// newTab: true = 新しいタブ（原点に固定・完全拘束）/ false = 今の図面の空いている所に、別レイヤーで
function insertTemplate(id, newTab) {
  const t = templateById(id); if (!t) return;
  closeNewDialog();
  const lname = t.layer || t.name;
  if (newTab) {
    const fresh = useTabFor(t.name);
    const before = snapshot();
    let ok = false;
    try {
      doc = newDoc(); fileName = t.name;
      const l = layerByName(lname, 7); doc.curLayer = l.id;
      buildTemplate(t); cleanup(); solveAll(); ok = true;
    } catch (e) { console.error(e); toast('作れませんでした: ' + e.message); }
    if (!ok) { restore(before); reanalyze(); redraw(); return; }
    sel.clear(); if (fresh) autosave(); else pushUndo(before);
    reanalyze(); renderLayers(); setTool('select'); fitView();
    toast(`${t.name} を新しい図面で開きました`);
    return;
  }
  // 今の図面: 描いてある図形の右側に置く
  let x1 = -Infinity, y0 = Infinity;
  for (const k in doc.ents) {
    const e = doc.ents[k]; if (!entVisible(e) || entLayer(e).frame) continue;
    for (const p of entSamples(e, 8)) { x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); }
  }
  const at = isFinite(x1) ? { x: Math.ceil((x1 + 40) / 10) * 10, y: Math.floor(y0 / 10) * 10 } : { x: 0, y: 0 };
  if (t.outline.type === 'circle') { at.x += t.outline.D / 2; at.y += t.outline.D / 2; }
  let made = [];
  const keep = doc.curLayer;
  let name = lname; for (let k = 2; doc.layers.some((l) => l.name === name); k++) name = lname + ' (' + k + ')';
  const ok = commit(() => {
    const l = layerByName(name, 5); doc.curLayer = l.id;
    made = buildTemplate(t, { at });
    doc.curLayer = keep;
  });
  if (!ok) return;
  sel = new Set(made.filter((m) => doc.ents[m]).map((m) => 'e:' + m));
  renderLayers(); setTool('select'); fitView();
  toast(`${t.name} をレイヤー「${name}」に追加しました（選択中。「移動」で位置を合わせられます）`);
}
