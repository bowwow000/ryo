'use strict';
// ============================================================
// 印刷（図枠の用紙サイズ・縮尺どおりに 1 枚に）
//   図面を用紙の mm で描いた SVG にして、見えない iframe から印刷する
//   図枠がないときは、図形が収まる縮尺で A4 に印刷する
// ============================================================
const PRINT_SCALES = [1, 2, 2.5, 5, 10, 20, 25, 50, 100, 200, 500, 1000];
const PRINT_LW = { shape: 0.35, thin: 0.18, frame: 0.3 };   // 線の太さ (mm)

// 選択中の図形と、その中だけで付いている寸法（選んだ寸法も）。何も選んでいなければ null
function printPick() {
  const ents = new Set(), dims = new Set(), pts = new Set();
  for (const k of sel) { const id = k.slice(2); if (k[0] === 'e' && ENT(id) && !ENT(id).cons && entVisible(ENT(id))) ents.add(id); else if (k[0] === 'k' && doc.cons[id] && isDim(doc.cons[id])) dims.add(id); }
  for (const id of ents) for (const p of entPts(ENT(id))) if (p !== 'O') pts.add(p);
  for (const c of Object.values(doc.cons)) if (isDim(c) && conEnts(c).every((e) => ents.has(e)) && conPts(c).every((p) => pts.has(p))) dims.add(c.id);
  return ents.size || dims.size ? { ents, dims, n: ents.size } : null;
}
// 選んだ物の範囲。寸法線と文字は紙の上の大きさが決まっているので、縮尺 1/N ごとに変わる
function pickBox(pick, N) {
  const xs = [], ys = [], put = (x, y) => { xs.push(x); ys.push(y); }, th = settings.textH * N, vis = ptStates().vis;
  for (const id of pick.ents) {
    const e = ENT(id); if (e.type === 'circle') { const c = PT(e.c); put(c.x - e.r, c.y - e.r); put(c.x + e.r, c.y + e.r); }
    else if (e.type === 'hatch') hatchPolys(e).flat().forEach((p) => put(p.x, p.y)); else for (const p of isKt(e) ? ktCorners(e) : entSamples(e, 16)) put(p.x, p.y);
  }
  for (const id of pick.dims) {
    const c = doc.cons[id], g = c.noPrint || !conVisible(c, vis) ? null : dimGeom(c, th / 3); if (!g) continue;
    for (const v of g.segs.flat()) put(v.x, v.y);
    for (const k of [-1, 1]) { const w = G.polar(th * (0.35 * String(g.str).length + 0.3) * k, g.textAng), h = G.mul(G.perp(G.polar(1, g.textAng)), th * 1.3); for (const v of [G.add(g.text, w), G.add(G.add(g.text, w), h)]) put(v.x, v.y); }
  }
  const lim = (a, f) => a.reduce((p, q) => f(p, q)); return xs.length ? { x0: lim(xs, Math.min), x1: lim(xs, Math.max), y0: lim(ys, Math.min), y1: lim(ys, Math.max) } : null;
}
// 選んだ物だけを、収まる縮尺で A4 の真ん中に
function pickLayout(pick) {
  for (const N of [...PRINT_SCALES, 2000, 5000]) {
    const b = pickBox(pick, N); if (!b) return null;
    const w = b.x1 - b.x0, h = b.y1 - b.y0, S = w >= h ? SHEET_SIZES.A4 : SHEET_SIZES.A4P; if (N < 5000 && (w / N > S.w - 30 || h / N > S.h - 30)) continue;
    return { w: S.w, h: S.h, N, ox: (b.x0 + b.x1 - S.w * N) / 2, oy: (b.y0 + b.y1 - S.h * N) / 2, label: S.label + '・' + scaleLabel(N), auto: true, pick, frame: false };
  }
}
// pick = 選んだ物だけ（printPick の結果）。frame = 図枠も入れる（図の位置と縮尺は図枠どおり）
function printLayout(pick = null, frame = true) {
  const sh = inferSheet();
  if (pick && !(frame && sh && frameLayer())) return pickLayout(pick);
  if (sh && frameLayer()) {
    const S = SHEET_SIZES[sh.size] || SHEET_SIZES.A3;
    const N = sh.scale > 0 ? sh.scale : 1;
    // 枠線の左下が原点。用紙の左下はそこから余白分だけ外
    return { w: S.w, h: S.h, N, ox: -SHEET_MARGIN * N, oy: -SHEET_MARGIN * N, label: S.label + '・' + scaleLabel(N), pick, frame: true };
  }
  const bb = withImgs(docBBox(false), true);
  if (!bb) return null;
  // 寸法線と文字も紙に入るように、縮尺ごとに範囲を測り直す（紙の上の大きさが決まっているので、図面の上では縮尺で変わる）
  const all = { ents: new Set(), dims: new Set(Object.keys(doc.cons).filter((id) => isDim(doc.cons[id]))) }, m = 15;
  const fit = (N) => {
    const d = pickBox(all, N), b = d ? { x0: Math.min(bb.x0, d.x0), x1: Math.max(bb.x1, d.x1), y0: Math.min(bb.y0, d.y0), y1: Math.max(bb.y1, d.y1) } : bb, bw = Math.max(b.x1 - b.x0, 1e-6), bh = Math.max(b.y1 - b.y0, 1e-6), S = bw >= bh ? SHEET_SIZES.A4 : SHEET_SIZES.A4P;
    return { b, S, need: Math.max(bw / (S.w - m * 2), bh / (S.h - m * 2)) };
  };
  let N, f; for (N of PRINT_SCALES) { f = fit(N); if (f.need <= N) break; }
  for (let i = 0; i < 20 && f.need > N; i++) { N = Math.ceil(f.need); f = fit(N); }
  // 真ん中に置く
  const S = f.S, cx = (f.b.x0 + f.b.x1) / 2, cy = (f.b.y0 + f.b.y1) / 2;
  return { w: S.w, h: S.h, N, ox: cx - S.w * N / 2, oy: cy - S.h * N / 2, label: S.label + '・' + scaleLabel(N), auto: true };
}

// color = { on: レイヤーの色で, dims: 寸法線も }。省くとすべて黒
function buildPrintSVG(L, color = {}) {
  const N = L.N, BLACK = '#000'; let ink = BLACK, dash = '';   // ink = いま描いている物の色
  // 図枠の色が初期値（灰）のままなら、表題欄が読みやすいように黒で出す
  const inkOf = (lay) => (!color.on || (lay.frame && lay.aci === 8) ? BLACK : aciHex(lay.aci));
  const inkE = (e) => { const k = color.on && ktKind(e.kb); return k ? aciHex(k.aci) : inkOf(entLayer(e)); };   // 施工区分の色を先に
  const X = (p) => +((p.x - L.ox) / N).toFixed(3), Y = (p) => +(L.h - (p.y - L.oy) / N).toFixed(3);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const out = [];
  const stroke = (lw) => `stroke="${ink}" stroke-width="${lw}" fill="none"${dash}`;
  const lineEl = (a, b, lw) => out.push(`<line x1="${X(a)}" y1="${Y(a)}" x2="${X(b)}" y2="${Y(b)}" ${stroke(lw)}/>`);
  const arcEl = (c, r, a0, sweep, lw) => {
    if (sweep < 0) { a0 += sweep; sweep = -sweep; }
    if (sweep >= TAU - 1e-9) { out.push(`<circle cx="${X(c)}" cy="${Y(c)}" r="${+(r / N).toFixed(3)}" ${stroke(lw)}/>`); return; }
    const s = G.add(c, G.polar(r, a0)), e = G.add(c, G.polar(r, a0 + sweep)), rr = +(r / N).toFixed(3);
    out.push(`<path d="M${X(s)} ${Y(s)}A${rr} ${rr} 0 ${sweep > Math.PI ? 1 : 0} 0 ${X(e)} ${Y(e)}" ${stroke(lw)}/>`);
  };
  const marks = (m, lw) => {
    for (const [a, b] of m.lines) lineEl(a, b, lw);
    for (const t of m.tris) out.push(`<polygon points="${t.map((p) => X(p) + ',' + Y(p)).join(' ')}" fill="${ink}"/>`);
    for (const d of m.dots) out.push(`<circle cx="${X(d.c)}" cy="${Y(d.c)}" r="${+(d.r / N).toFixed(3)}" fill="${ink}"/>`);
  };
  const th = settings.textH * N;   // 寸法・矢印の基準の大きさ（図面の単位）

  if (!L.pick) out.push(imgSVG(L));
  // 塗り・模様 → 線 → 文字 の順
  const ents = Object.values(doc.ents).filter((e) => !e.cons && entVisible(e) && (!L.pick || L.pick.ents.has(e.id) || (L.frame && entLayer(e).frame)));
  for (const e of ents) {
    if (e.type !== 'hatch') continue;
    ink = inkOf(entLayer(e));
    if (e.pat === 'solid') {
      const d = hatchPolys(e).map((poly) => 'M' + poly.map((p) => X(p) + ' ' + Y(p)).join('L') + 'Z').join('');
      out.push(`<path d="${d}" fill="${ink}" fill-opacity=".35" fill-rule="evenodd"/>`);
    } else for (const [a, b] of hatchLines(e, 20000)) lineEl(a, b, PRINT_LW.thin);
  }
  for (const e of ents) {
    ink = inkOf(entLayer(e)); const lw = entLayer(e).frame ? PRINT_LW.frame : PRINT_LW.shape;
    dash = e.hid || entLayer(e).dash ? ' stroke-dasharray="3 1.8"' : '';   // 破線のレイヤー（紙の上の mm）
    if (e.type === 'line') {
      lineEl(PT(e.a), PT(e.b), lw); dash = '';
      for (const a of lineArrows(e)) marks(endMarks(a.at, a.dir, e.arwSt || 'arrow', th * 0.9 * (e.arwSz || 1)), lw);
    } else if (e.type === 'circle' || e.type === 'arc') {
      const { c, r, a0, sweep } = arcInfo(e); arcEl(c, r, a0, e.type === 'circle' ? TAU : sweep, lw);
    }
    dash = '';
  }
  for (const e of ents) {   // 系統図
    if (!isKt(e)) continue;
    const all = ktParts(e), DASH = ' stroke-dasharray="1.6 1"';
    for (const o of [all, ...(all.sub || [])]) {
      ink = o.aci && color.on ? aciHex(o.aci) : inkE(e);
      dash = o.dash ? DASH : ''; for (const [a, b] of o.lines) lineEl(a, b, 0.25); dash = DASH; for (const [a, b] of o.dashed || []) lineEl(a, b, 0.25); dash = '';
      marks({ lines: [], tris: o.tris, dots: o.dots }, 0.25);
      for (const t of o.texts) out.push(`<text x="${X(t)}" y="${Y(t)}" font-size="${+(t.h / N).toFixed(3)}" fill="${ink}" text-anchor="${{ l: 'start', c: 'middle', r: 'end' }[t.al]}">${esc(t.s)}</text>`);
    }
  }
  for (const e of ents) {
    if (e.type !== 'text') continue;
    ink = inkE(e);
    const p = PT(e.p), fs = +(e.h / N).toFixed(3);
    const tsp = textLines(e).map((s, i) => `<tspan x="${X(p)}" dy="${i ? +(fs * TEXT_LINE).toFixed(3) : 0}">${esc(s) || ' '}</tspan>`).join('');
    out.push(`<text x="${X(p)}" y="${Y(p)}" font-size="${fs}" fill="${ink}" transform="rotate(${-(e.ang || 0)} ${X(p)} ${Y(p)})">${tsp}</text>`);
  }
  // 寸法（「図面に出さない」は除く）
  const vis = ptStates().vis, dimInk = color.on && color.dims ? dimLayerColor(true) : () => null;
  for (const id in doc.cons) {
    const c = doc.cons[id];
    if (!isDim(c) || c.noPrint || (L.pick && !L.pick.dims.has(id)) || !conVisible(c, vis)) continue;
    const dg = dimGeom(c, th / 3); if (!dg) continue;
    ink = dimInk(c) || BLACK;
    for (const [a, b] of dg.segs) lineEl(a, b, PRINT_LW.thin);
    for (const ar of dg.arcs) arcEl(ar.c, ar.r, ar.a0, ar.sweep, PRINT_LW.thin);
    for (const a of dg.arrows) marks(endMarks(a.at, a.dir, dg.end, th * 0.9 * dg.endSz), PRINT_LW.thin);
    const tp = G.add(dg.text, G.mul(G.perp(G.polar(1, dg.textAng)), th * 0.3));
    const deg = -dg.textAng * 180 / Math.PI;
    out.push(`<text x="${X(tp)}" y="${Y(tp)}" font-size="${settings.textH}" fill="${ink}" text-anchor="middle" transform="rotate(${+deg.toFixed(3)} ${X(tp)} ${Y(tp)})">${esc(dg.str)}</text>`);
  }
  // 縮尺を確かめる目盛り: 紙の上でちょうど 50 mm の線（左下のすみ）。定規を当てて 50 mm なら、図面は縮尺どおりに出ている
  if (color.ruler) {
    const x0 = 12, y = L.h - (L.frame ? 6 : 11), len = 50, k = '#000';   // 図枠があるときは枠の外（下の余白）、ないときは紙の端から 11 mm（図形は 15 mm より内側にある）
    out.push(`<g class="ruler"><line x1="${x0}" y1="${y}" x2="${x0 + len}" y2="${y}" stroke="${k}" stroke-width="0.18"/>`);
    for (let i = 0; i <= len; i += 5) out.push(`<line x1="${x0 + i}" y1="${y}" x2="${x0 + i}" y2="${y - (i % 50 === 0 ? 2 : i % 10 === 0 ? 1.4 : 0.8)}" stroke="${k}" stroke-width="0.18"/>`);
    out.push(`<text x="${x0 + len + 2}" y="${y}" font-size="2" fill="${k}">この線が 50 mm なら縮尺どおり（${scaleLabel(N)}${N !== 1 ? `・図面では ${len * N} mm` : ''}）</text></g>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${L.w}mm" height="${L.h}mm" viewBox="0 0 ${L.w} ${L.h}" font-family='${TEXT_FONT}' stroke-linecap="round" stroke-linejoin="round">${out.join('')}</svg>`;
}

const printColor = () => ({ on: ktHasKb() ? settings.printKb !== false : settings.printColor === true, dims: settings.printDims ?? settings.dimLayer === true, ruler: settings.printRuler !== false });
// 印刷の前に、何を・何色で出すかを選ぶ画面（出来上がりの見本つき）。色と図枠の選び方は次も同じ。only = 「選択中の図形だけ」を選んで開く
function printDialog(only = false) {
  closeNewDialog();
  const pick = printPick(), hasFrame = !!(inferSheet() && frameLayer()); if (!printLayout()) { toast('印刷する図形がありません'); return; }
  const now = printColor(), dlg = document.createElement('div'); dlg.id = 'new-dlg'; only = only && !!pick;
  dlg.innerHTML = `<form class="print">
    <h3>印刷 <span class="scope"></span></h3>
    <div class="pv"></div>
    <div class="what"><label><input type="radio" name="what" value="" ${only ? '' : 'checked'}> 全部</label><label class="${pick ? '' : 'off'}"><input type="radio" name="what" value="1" ${only ? 'checked' : ''} ${pick ? '' : 'disabled'}> 選択中の図形だけ${pick ? '' : '（先に図形を選ぶ）'}</label>${hasFrame ? `<label class="frame"><input type="checkbox" name="frame" ${settings.printFrame === false ? '' : 'checked'}> 図枠も入れる</label>` : ''}</div>
    <div class="ink"><label><input type="radio" name="ink" value="" ${now.on ? '' : 'checked'}> 黒</label><label><input type="radio" name="ink" value="1" ${now.on ? 'checked' : ''}> ${ktHasKb() ? '施工区分・レイヤーの色' : 'レイヤーの色のまま'}</label><label class="dims"><input type="checkbox" name="dims" ${now.dims ? 'checked' : ''}> 寸法線も</label></div>
    <div class="rul"><label title="紙の左下に、ちょうど 50 mm の線を出します。印刷したあと定規を当てて 50 mm なら、縮尺どおりです（プリンターが「用紙に合わせる」で縮めていないかが分かります）"><input type="checkbox" name="ruler" ${now.ruler ? 'checked' : ''}> 縮尺を確かめる目盛り（左下に 50 mm の線）</label></div>
    <p class="note">次の画面で「倍率: 100%」「余白: なし」にします。PDF にするときは、送り先を「PDF に保存」にします。<span class="col">色で出すには、プリンターの設定もカラーにします。</span></p>
    <div class="btns"><button type="button" class="cancel">キャンセル</button><button type="submit" class="ok">印刷・PDF</button></div>
  </form>`;
  document.body.appendChild(dlg);
  const form = dlg.querySelector('form'), read = () => ({ on: form.ink.value === '1', dims: form.dims.checked, ruler: form.ruler.checked });
  const layout = () => (form.what.value ? printLayout(pick, !form.frame || form.frame.checked) : printLayout());
  const sync = () => { const c = read(), L = layout(); form.querySelector('.scope').textContent = L.label; if (form.frame) form.querySelector('.frame').hidden = !form.what.value; form.dims.disabled = !c.on; form.querySelector('.dims').classList.toggle('off', !c.on); form.querySelector('.col').hidden = !c.on; form.querySelector('.pv').innerHTML = buildPrintSVG(L, c); };
  form.addEventListener('change', sync); sync();
  dlg.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') closeNewDialog(); else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'p') { ev.preventDefault(); form.requestSubmit(); } });
  dlg.querySelector('.cancel').addEventListener('click', closeNewDialog);
  dlg.addEventListener('pointerdown', (ev) => { if (ev.target === dlg) closeNewDialog(); });
  form.addEventListener('submit', (ev) => { ev.preventDefault(); const c = read(); settings[ktHasKb() ? 'printKb' : 'printColor'] = c.on; settings.printDims = c.dims; settings.printRuler = c.ruler; if (form.frame && form.what.value) settings.printFrame = form.frame.checked; const L = layout(); saveSettings(); closeNewDialog(); printDrawing(L); });
  form.querySelector('.ok').focus();
}

function printDrawing(L = printLayout()) {
  if (!L) { toast('印刷する図形がありません'); return; }
  printSheet(buildPrintSVG(L, printColor()), L.w, L.h, fileName, !L.pick && imgPrint().length ? 700 : 100);   // 画像があるときは、出るまで待つ
  toast(`印刷: ${L.label}${L.pick ? '（選択中の図形だけ）' : L.auto ? '（図枠がないので図形が収まる縮尺で）' : ''}。印刷の画面で「倍率: 100%（実際のサイズ）」「余白: なし」にしてください`);
}
// 紙 1 枚の SVG（w×h mm）を、見えない iframe から印刷する
const printSheet = (svg, w, h, title, wait) => printPages([{ svg, w, h }], title, wait);
// 何枚かをまとめて印刷する。list = [{ svg, w, h }]。縦と横が混ざるときは、紙ごとに向きを変える（できないブラウザでは、1 枚目の向きに回して入れる）
function printPages(list, title, wait = 100) {
  const { w, h } = list[0], mix = list.some((p) => p.w !== w), name = mix && CSS.supports('page', 'p0');
  const svg = !mix ? list.map((p) => p.svg).join('') : list.map((p, i) => (name ? `<div style="page:p${i}">${p.svg}</div>` : p.w === w ? p.svg : `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"><g transform="translate(${w} 0) rotate(90)">${p.svg.replace(/width="([\d.]+)mm" height="([\d.]+)mm"/, 'width="$1" height="$2"')}</g></svg>`)).join('');
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escHtml(title)}</title>
<style>@page { size: ${w}mm ${h}mm; margin: 0 }${name ? list.map((p, i) => ` @page p${i} { size: ${p.w}mm ${p.h}mm; margin: 0 }`).join('') : ''} html, body { margin: 0; padding: 0 } svg { display: block; -webkit-print-color-adjust: exact; print-color-adjust: exact }</style>
</head><body>${svg}</body></html>`;
  const old = document.getElementById('print-frame'); if (old) old.remove();
  const f = document.createElement('iframe');
  f.id = 'print-frame';
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden';
  document.body.appendChild(f);
  const d = f.contentDocument; d.open(); d.write(html); d.close();
  setTimeout(() => { f.contentWindow.focus(); f.contentWindow.print(); }, wait);
}
