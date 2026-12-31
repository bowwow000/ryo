'use strict';
// ============================================================
// DXF 入出力（JWCAD との受け渡し用）
//   出力: R12 形式 (AC1009)、文字は Shift_JIS
//   入力: LINE / CIRCLE / ARC / LWPOLYLINE / POLYLINE / POINT
// ============================================================

// ---------- 出力 ----------
function exportDXF(opts) {
  const out = [];
  let tint = 0;   // 施工区分の色（レイヤーの色と違う所だけ）
  const g = (code, val) => { out.push(String(code), String(val)); if (code === 8 && tint) out.push('62', String(tint)); };
  const num = (v) => (Math.round(v * 1e6) / 1e6).toString();
  // レイヤー表: スケッチのレイヤー + 作図線・寸法用
  const layers = doc.layers.map((l) => ({ name: l.name, aci: l.aci || 7, on: l.visible !== false, locked: !!l.locked, lt: l.dash ? 'DASHED' : 'CONTINUOUS' }));
  if (!layers.some((l) => l.name === 'CONSTRUCTION')) layers.push({ name: 'CONSTRUCTION', aci: 30, on: true, lt: 'DASHED' });
  if (!layers.some((l) => l.name === 'DIM')) layers.push({ name: 'DIM', aci: 3, on: true, lt: 'CONTINUOUS' });
  const lname = (e) => entLayer(e).name;

  g(0, 'SECTION'); g(2, 'HEADER');
  g(9, '$ACADVER'); g(1, 'AC1009');
  g(9, '$INSUNITS'); g(70, 4);
  const bb = docBBox(false) || { x0: 0, y0: 0, x1: 100, y1: 100 };
  g(9, '$EXTMIN'); g(10, num(bb.x0)); g(20, num(bb.y0));
  g(9, '$EXTMAX'); g(10, num(bb.x1)); g(20, num(bb.y1));
  g(0, 'ENDSEC');

  g(0, 'SECTION'); g(2, 'TABLES');
  g(0, 'TABLE'); g(2, 'LTYPE'); g(70, 2);
  g(0, 'LTYPE'); g(2, 'CONTINUOUS'); g(70, 0); g(3, 'Solid line'); g(72, 65); g(73, 0); g(40, 0);
  g(0, 'LTYPE'); g(2, 'DASHED'); g(70, 0); g(3, '__ __ __'); g(72, 65); g(73, 2); g(40, 9); g(49, 6); g(49, -3);
  g(0, 'ENDTAB');
  g(0, 'TABLE'); g(2, 'LAYER'); g(70, layers.length);
  for (const l of layers) { g(0, 'LAYER'); g(2, l.name); g(70, l.locked ? 4 : 0); g(62, l.on ? l.aci : -l.aci); g(6, l.lt); }
  g(0, 'ENDTAB');
  g(0, 'ENDSEC');

  g(0, 'SECTION'); g(2, 'ENTITIES');
  const line = (a, b, layer, lt) => { g(0, 'LINE'); g(8, layer); if (lt) g(6, lt); g(10, num(a.x)); g(20, num(a.y)); g(30, 0); g(11, num(b.x)); g(21, num(b.y)); g(31, 0); };
  // 端の印（矢印・斜線・黒丸）
  const marks = (m, layer) => {
    for (const [a, b] of m.lines) line(a, b, layer);
    for (const [p, q, r] of m.tris) {
      g(0, 'SOLID'); g(8, layer);
      g(10, num(p.x)); g(20, num(p.y)); g(30, 0); g(11, num(q.x)); g(21, num(q.y)); g(31, 0);
      g(12, num(r.x)); g(22, num(r.y)); g(32, 0); g(13, num(r.x)); g(23, num(r.y)); g(33, 0);
    }
    for (const d of m.dots) {   // 塗った丸 = 太さ付きの円は R12 にないので小さな SOLID を並べる
      const N = 12;
      for (let i = 0; i < N; i++) {
        const p = G.add(d.c, G.polar(d.r, i * TAU / N)), q = G.add(d.c, G.polar(d.r, (i + 1) * TAU / N));
        g(0, 'SOLID'); g(8, layer);
        g(10, num(d.c.x)); g(20, num(d.c.y)); g(30, 0); g(11, num(p.x)); g(21, num(p.y)); g(31, 0);
        g(12, num(q.x)); g(22, num(q.y)); g(32, 0); g(13, num(q.x)); g(23, num(q.y)); g(33, 0);
      }
    }
  };
  for (const id in doc.ents) {
    const e = doc.ents[id];
    if (e.type === 'hatch') {   // 模様は線（塗りつぶしは SOLID の三角形）に分解して出力
      if (e.pat === 'solid') {
        for (const [p, q, r] of triangulate(hatchPolys(e))) {
          g(0, 'SOLID'); g(8, lname(e));
          g(10, num(p.x)); g(20, num(p.y)); g(30, 0); g(11, num(q.x)); g(21, num(q.y)); g(31, 0);
          g(12, num(r.x)); g(22, num(r.y)); g(32, 0); g(13, num(r.x)); g(23, num(r.y)); g(33, 0);
        }
      } else for (const [p, q] of hatchLines(e, 20000)) line(p, q, lname(e));
      continue;
    }
    if (isKt(e)) {   // 系統図は線と文字に分けて出力
      const all = ktParts(e), l = lname(e);
      for (const o of [all, ...(all.sub || [])]) {
        tint = o.aci || ktKind(e.kb)?.aci || 0;
        for (const [a, b] of o.lines) line(a, b, l, o.dash && 'DASHED'); for (const [a, b] of o.dashed || []) line(a, b, l, 'DASHED');
        marks({ lines: [], tris: o.tris, dots: o.dots }, l);
        for (const t of o.texts) { g(0, 'TEXT'); g(8, l); g(10, num(ktTextX(t)[0])); g(20, num(t.y)); g(30, 0); g(40, num(t.h)); g(1, t.s); if (t.al !== 'l') { g(72, t.al === 'c' ? 1 : 2); g(11, num(t.x)); g(21, num(t.y)); g(31, 0); } }
      }
      tint = 0; continue;
    }
    if (e.type === 'text') {
      tint = ktKind(e.kb)?.aci || 0;
      textLines(e).forEach((str, i) => {
        if (!str) return;
        const p = textToWorld(e, { x: 0, y: -i * TEXT_LINE * e.h });
        g(0, 'TEXT'); g(8, lname(e)); g(10, num(p.x)); g(20, num(p.y)); g(30, 0); g(40, num(e.h)); g(1, str);
        if (e.ang) g(50, num(e.ang));
      });
      tint = 0; continue;
    }
    if (e.cons && !opts.construction) continue;
    const layer = e.cons ? 'CONSTRUCTION' : lname(e);
    if (e.type === 'line') {
      line(PT(e.a), PT(e.b), layer, e.hid && 'DASHED');
      for (const ar of lineArrows(e)) marks(endMarks(ar.at, ar.dir, e.arwSt || 'arrow', (opts.textH || 2.5) * 0.9 * (e.arwSz || 1)), layer);
    }
    else if (e.type === 'circle') { const c = PT(e.c); g(0, 'CIRCLE'); g(8, layer); g(10, num(c.x)); g(20, num(c.y)); g(30, 0); g(40, num(e.r)); }
    else {
      const { c, r, a0, a1 } = arcInfo(e);
      g(0, 'ARC'); g(8, layer); g(10, num(c.x)); g(20, num(c.y)); g(30, 0); g(40, num(r));
      g(50, num(G.wrap2pi(a0) * 180 / Math.PI)); g(51, num(G.wrap2pi(a1) * 180 / Math.PI));
    }
  }
  const ptLayer = userPtLayers();
  for (const id in doc.pts) {
    const p = doc.pts[id];
    if (!p.user) continue;
    g(0, 'POINT'); g(8, layerById(ptLayer.get(id)).name); g(10, num(p.x)); g(20, num(p.y)); g(30, 0);
  }
  if (opts.dims) {
    const th = opts.textH;   // 文字高さ（図面上の mm）
    const vis = ptStates().vis;   // 非表示レイヤーの図形の寸法は、画面・印刷と同じく出さない
    for (const id in doc.cons) {
      const c = doc.cons[id];
      if (!isDim(c) || c.noPrint || !conVisible(c, vis)) continue;
      const dg = dimGeom(c, th / 3);
      if (!dg) continue;
      for (const [a, b] of dg.segs) line(a, b, 'DIM');
      for (const ar of dg.arcs) {
        const s0 = ar.sweep >= 0 ? ar.a0 : ar.a0 + ar.sweep, s1 = ar.sweep >= 0 ? ar.a0 + ar.sweep : ar.a0;
        g(0, 'ARC'); g(8, 'DIM'); g(10, num(ar.c.x)); g(20, num(ar.c.y)); g(30, 0); g(40, num(ar.r));
        g(50, num(G.wrap2pi(s0) * 180 / Math.PI)); g(51, num(G.wrap2pi(s1) * 180 / Math.PI));
      }
      for (const a of dg.arrows) marks(endMarks(a.at, a.dir, dg.end, th * 0.9 * dg.endSz), 'DIM');
      // 文字（寸法線に沿わせ、中央下揃え）
      let rot = dg.textAng * 180 / Math.PI;
      const tp = G.add(dg.text, G.mul(G.perp(G.polar(1, dg.textAng)), th * 0.3));
      g(0, 'TEXT'); g(8, 'DIM'); g(10, num(tp.x)); g(20, num(tp.y)); g(30, 0); g(40, num(th));
      g(1, dg.str); if (rot) g(50, num(rot));
      g(72, 1); g(11, num(tp.x)); g(21, num(tp.y)); g(31, 0);
    }
  }
  g(0, 'ENDSEC');
  g(0, 'EOF');
  return encodeSJIS(out.join('\r\n') + '\r\n');
}

// Shift_JIS に変換（ブラウザには Shift_JIS のエンコーダーがないので、デコーダーから対応表を作る）
let _sjis = null;
function sjisMap() {
  if (_sjis) return _sjis;
  _sjis = new Map();
  const dec = new TextDecoder('shift_jis');
  for (let b = 0xa1; b <= 0xdf; b++) _sjis.set(dec.decode(new Uint8Array([b])), [b]);
  for (let lead = 0x81; lead <= 0xfc; lead++) {
    if (lead > 0x9f && lead < 0xe0) continue;
    for (let tr = 0x40; tr <= 0xfc; tr++) {
      if (tr === 0x7f) continue;
      const ch = dec.decode(new Uint8Array([lead, tr]));
      if (ch.length === 1 && ch !== '\ufffd' && !_sjis.has(ch)) _sjis.set(ch, [lead, tr]);
    }
  }
  return _sjis;
}
// Shift_JIS にない似た文字の置き換え
const SJIS_ALT = { '\u301c': '\uff5e', '\u2212': '\uff0d', '\u2014': '\u2015', '\u2016': '\u2225', '\u00a2': '\uffe0', '\u00a3': '\uffe1', '\u00ac': '\uffe2', 'Ø': 'φ', 'ø': 'φ' };
function encodeSJIS(str) {
  const map = sjisMap();
  const bytes = [];
  for (let ch of str) {
    const code = ch.codePointAt(0);
    if (code < 0x80) { bytes.push(code); continue; }
    if (SJIS_ALT[ch]) ch = SJIS_ALT[ch];
    const b = map.get(ch);
    if (b) bytes.push(...b); else bytes.push(0x3f);
  }
  return new Uint8Array(bytes);
}

// ---------- 入力 ----------
function decodeDXF(buf) {
  const u8 = new Uint8Array(buf);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch { /* Shift_JIS とみなす */ }
  try { return new TextDecoder('shift_jis').decode(u8); } catch { return new TextDecoder().decode(u8); }
}

function parseDXF(text) {
  const lines = text.split(/\r\n|\r|\n/);
  const pairs = [];
  for (let i = 0; i + 1 < lines.length; i += 2) pairs.push([parseInt(lines[i].trim(), 10), lines[i + 1].trim()]);
  // ENTITIES セクションを探す
  const ents = [];
  let i = 0;
  while (i < pairs.length && !(pairs[i][0] === 2 && pairs[i][1] === 'ENTITIES' && pairs[i - 1] && pairs[i - 1][1] === 'SECTION')) i++;
  if (i >= pairs.length) i = 0;
  let cur = null;
  for (; i < pairs.length; i++) {
    const [code, val] = pairs[i];
    if (code === 0) {
      if (cur) ents.push(cur);
      if (val === 'ENDSEC' || val === 'EOF') { cur = null; break; }
      cur = { type: val, g: [] };
    } else if (cur) cur.g.push([code, val]);
  }
  if (cur) ents.push(cur);
  // 用紙の側（レイアウト。コード 67 = 1）の図形は、図面と縮尺も場所も違うので分ける。図面の側に何もなければ、そのまま使う
  let paper = false; const inPaper = ents.map((e) => (paper = ['VERTEX', 'SEQEND', 'ATTRIB'].includes(e.type) ? paper : e.g.some((p) => p[0] === 67 && +p[1] === 1)));
  if (inPaper.some(Boolean) && ents.some((e, i) => !inPaper[i] && e.type !== 'VIEWPORT')) {
    const n = ents.filter((e, i) => inPaper[i] && !['VERTEX', 'SEQEND', 'ATTRIB', 'VIEWPORT'].includes(e.type)).length, keep = ents.filter((e, i) => !inPaper[i]); ents.length = 0; for (const e of keep) ents.push(e); ents.paper = n;
  }
  // レイヤー表（色・表示）
  const layers = [];
  for (let k = 0; k + 1 < pairs.length; k++) {
    if (pairs[k][0] !== 0 || pairs[k][1] !== 'LAYER' || pairs[k + 1][0] === 2 && pairs[k + 1][1] === 'LAYER') continue;
    const l = { name: null, aci: 7, visible: true, locked: false };
    for (let j = k + 1; j < pairs.length && pairs[j][0] !== 0; j++) {
      const [c, v] = pairs[j];
      if (c === 2) l.name = v;
      else if (c === 6) l.dash = /^(DASHED|HIDDEN)$/i.test(v.trim());
      else if (c === 62) { const n = parseInt(v, 10); l.aci = Math.abs(n) || 7; l.visible = n >= 0; }
      else if (c === 70) l.locked = (parseInt(v, 10) & 4) === 4;
    }
    if (l.name !== null) layers.push(l);
  }
  ents.layers = layers;
  // 図面の単位（$INSUNITS: 1 = インチ、2 = フィート、4 = mm、5 = cm、6 = m。0 や無しは決めていない）
  const iu = pairs.findIndex((p) => p[0] === 9 && p[1] === '$INSUNITS');
  ents.units = iu >= 0 && pairs[iu + 1] && pairs[iu + 1][0] === 70 ? parseInt(pairs[iu + 1][1], 10) || 0 : 0;
  return ents;
}

// 曲線（B スプライン）を、細かい折れ線の点にする。g = DXF の [コード, 値] の並び。制御点とノットがなければ、通過点を結ぶ
function splinePts(g) {
  const pick = (cx) => { const vs = []; for (const [code, val] of g) { if (code === cx) vs.push({ x: parseFloat(val), y: 0 }); else if (code === cx + 10 && vs.length) vs[vs.length - 1].y = parseFloat(val); } return vs; };
  const nums = (c) => g.filter((p) => p[0] === c).map((p) => parseFloat(p[1])), c = pick(10), t = nums(40), w = nums(41), p = nums(71)[0] || 3, n = c.length, fitPts = pick(11);
  if (n < p + 1 || t.length < n + p + 1) return fitPts.length > 1 ? fitPts : c;
  const at = (u, k) => {   // u は [t[k], t[k+1]] の中（de Boor の計算）
    const d = Array.from({ length: p + 1 }, (_, j) => { const i = j + k - p, q = w.length === n ? w[i] : 1; return [c[i].x * q, c[i].y * q, q]; });
    for (let r = 1; r <= p; r++) for (let j = p; j >= r; j--) { const i = j + k - p, a = t[i + p - r + 1] - t[i], s = a > 0 ? (u - t[i]) / a : 0; d[j] = d[j].map((v, m) => (1 - s) * d[j - 1][m] + s * v); }
    return { x: d[p][0] / d[p][2], y: d[p][1] / d[p][2] };
  };
  const xs = c.map((v) => v.x), ys = c.map((v) => v.y), lim = (a, f) => a.reduce((m, v) => f(m, v)), tol = Math.max(Math.hypot(lim(xs, Math.max) - lim(xs, Math.min), lim(ys, Math.max) - lim(ys, Math.min)) / 5000, 1e-6), out = [];
  const cut = (k, u, a, v, b, dep) => {   // 折れ線と曲線の差が小さくなるまで、半分ずつに分ける
    const m = (u + v) / 2, q = at(m, k), l = G.dist(a, b), far = l > 1e-12 ? Math.abs(G.cross(G.sub(b, a), G.sub(q, a))) / l : G.dist(a, q);
    if (dep < 8 && (far > tol || (p > 1 && dep < 2))) { cut(k, u, a, m, q, dep + 1); cut(k, m, q, v, b, dep + 1); } else out.push(b);
  };
  for (let k = p; k < n; k++) if (t[k + 1] - t[k] > 1e-12) { const a = at(t[k], k), b = at(t[k + 1], k); if (!out.length) out.push(a); cut(k, t[k], a, t[k + 1], b, 0); }
  return out.length > 1 ? out : c;
}

// 複数行の文字（MTEXT）の書式の記号を外す
function mtextPlain(s) {
  return s.replace(/\\(?:S([^;]*);|[ACcFfHQTWp][^;\\{}]*;|([PNX])|(~)|[LlOoKk]|([\\{}]))|[{}]/g, (all, st, nl, sp, ch) => (st !== undefined ? st.replace(/\^ ?|#/, '/').replace(/^\/|\/$/, '') : nl ? '\n' : sp ? ' ' : ch || ''));
}
// DXF の制御コード（%%c など）と、番号で書かれた文字（\U+30C6 など）を、ふつうの文字に
function dxfText(s) {
  const sj = (h) => { try { return new TextDecoder('shift_jis').decode(new Uint8Array([parseInt(h.slice(0, 2), 16), parseInt(h.slice(2), 16)])); } catch { return '〓'; } };
  return s.replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\M\+1([0-9A-Fa-f]{4})/g, (_, h) => sj(h)).replace(/%%[cC]/g, 'φ').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').replace(/%%%/g, '%').replace(/%%[uUoOkK]/g, '');
}

function importDXF(text) {
  const raw = parseDXF(text);
  const skipped = {};
  const shapes = []; // {type:'line',a,b} {type:'circle',c,r} {type:'arc',c,r,a0,a1} {type:'point',p}
  const first = (e, code, def = 0) => { const f = e.g.find((p) => p[0] === code); return f ? parseFloat(f[1]) : def; };
  const bulgeSeg = (p1, p2, b) => {
    if (!b || Math.abs(b) < 1e-9) { shapes.push({ type: 'line', a: p1, b: p2 }); return; }
    const th = 4 * Math.atan(Math.abs(b));
    const chord = G.dist(p1, p2); if (chord < 1e-12) return;
    const s = chord / 2;
    const r = s / Math.sin(th / 2);
    const d = s / Math.tan(th / 2) * Math.sign(b);
    const nL = G.perp(G.norm(G.sub(p2, p1)));
    const c = G.add(G.mid(p1, p2), G.mul(nL, d));
    const [sa, sb] = b > 0 ? [p1, p2] : [p2, p1];
    shapes.push({ type: 'arc', c, r, a0: G.ang(G.sub(sa, c)), a1: G.ang(G.sub(sb, c)) });
  };
  for (let k = 0; k < raw.length; k++) {
    const e = raw[k];
    const n0 = shapes.length;
    const lay = e.g.find((p) => p[0] === 8)?.[1] ?? '0';
    // 裏返しに描かれた図形（押し出し方向が -Z）: 円・円弧・ポリライン・文字は、左右を逆にした座標で書かれている
    const flip = first(e, 230, 1) < 0 && Math.abs(first(e, 210)) < 1e-6 && Math.abs(first(e, 220)) < 1e-6;
    const fx = (x) => (flip ? -x : x);
    switch (e.type) {
      case 'LINE':
        shapes.push({ type: 'line', a: { x: first(e, 10), y: first(e, 20) }, b: { x: first(e, 11), y: first(e, 21) } });
        break;
      case 'CIRCLE':
        shapes.push({ type: 'circle', c: { x: fx(first(e, 10)), y: first(e, 20) }, r: first(e, 40) });
        break;
      case 'ARC': {
        let a0 = first(e, 50) * Math.PI / 180, a1 = first(e, 51) * Math.PI / 180;
        if (flip) [a0, a1] = [Math.PI - a1, Math.PI - a0];
        shapes.push({ type: 'arc', c: { x: fx(first(e, 10)), y: first(e, 20) }, r: first(e, 40), a0, a1 });
        break;
      }
      case 'TEXT': {
        const str = dxfText(e.g.find((p) => p[0] === 1)?.[1] || '');
        // 揃え位置が指定されている場合も、まずは 10/20（左下）を使う
        if (str) shapes.push({ type: 'text', p: { x: fx(first(e, 10)), y: first(e, 20) }, h: first(e, 40, 2.5), ang: flip ? 180 - first(e, 50) : first(e, 50), str });
        break;
      }
      case 'MTEXT': {
        const raw = e.g.filter((p) => p[0] === 3).map((p) => p[1]).join('') + (e.g.find((p) => p[0] === 1)?.[1] || '');
        const str = dxfText(mtextPlain(raw));
        const h = first(e, 40, 2.5);
        let ang = first(e, 50);
        const dx = first(e, 11, NaN), dy = first(e, 21, NaN);
        if (isFinite(dx) && isFinite(dy) && (dx || dy)) ang = Math.atan2(dy, dx) * 180 / Math.PI;
        const att = first(e, 71, 1);
        const p = { x: first(e, 10), y: first(e, 20) };
        if (att <= 3) { const a = ang * Math.PI / 180; p.x += h * Math.sin(a); p.y -= h * Math.cos(a); }  // 上揃え → 1行目の左下へ
        if (str) shapes.push({ type: 'text', p, h, ang, str });
        break;
      }
      case 'POINT':
        shapes.push({ type: 'point', p: { x: first(e, 10), y: first(e, 20) } });
        break;
      case 'SPLINE': {
        const vs = splinePts(e.g);
        for (let j = 0; j + 1 < vs.length; j++) shapes.push({ type: 'line', a: vs[j], b: vs[j + 1] });
        break;
      }
      case 'LWPOLYLINE': {
        const closed = (first(e, 70) & 1) === 1;
        const vs = [];
        for (const [code, val] of e.g) {
          if (code === 10) vs.push({ x: fx(parseFloat(val)), y: 0, b: 0 });
          else if (code === 20 && vs.length) vs[vs.length - 1].y = parseFloat(val);
          else if (code === 42 && vs.length) vs[vs.length - 1].b = flip ? -parseFloat(val) : parseFloat(val);
        }
        for (let j = 0; j + 1 < vs.length; j++) bulgeSeg(vs[j], vs[j + 1], vs[j].b);
        if (closed && (vs.length > 2 || vs.length === 2 && (vs[0].b || vs[1].b))) bulgeSeg(vs[vs.length - 1], vs[0], vs[vs.length - 1].b);   // 2 点でも、ふくらみがあれば閉じる（半円 2 つの丸・長丸）
        break;
      }
      case 'POLYLINE': {
        const closed = (first(e, 70) & 1) === 1;
        const vs = [];
        while (k + 1 < raw.length && raw[k + 1].type === 'VERTEX') { k++; const v = raw[k]; vs.push({ x: fx(first(v, 10)), y: first(v, 20), b: flip ? -first(v, 42) : first(v, 42) }); }
        if (k + 1 < raw.length && raw[k + 1].type === 'SEQEND') k++;
        for (let j = 0; j + 1 < vs.length; j++) bulgeSeg(vs[j], vs[j + 1], vs[j].b);
        if (closed && (vs.length > 2 || vs.length === 2 && (vs[0].b || vs[1].b))) bulgeSeg(vs[vs.length - 1], vs[0], vs[vs.length - 1].b);   // 2 点でも、ふくらみがあれば閉じる（半円 2 つの丸・長丸）
        break;
      }
      default:
        if (!['ENDSEC', 'SEQEND', 'VERTEX', 'VIEWPORT', 'ATTDEF', 'SOLID'].includes(e.type)) skipped[e.type] = (skipped[e.type] || 0) + 1;
    }
    for (let q = n0; q < shapes.length; q++) shapes[q].layer = lay;
  }
  // 単位が mm でない図面（インチ・フィート・cm・m）は、mm に直す。単位が書かれていない図面と mm の図面は、数字のまま
  const k = DXF_UNITS[raw.units]?.[1];
  if (k) {
    const sp = (q) => { q.x *= k; q.y *= k; };
    for (const sh of shapes) { for (const key of ['a', 'b', 'c', 'p']) if (sh[key]) sp(sh[key]); if (sh.r !== undefined) sh.r *= k; if (sh.h !== undefined) sh.h *= k; }
  }
  shapes.layers = raw.layers; shapes.skipped = skipped; shapes.units = raw.units; shapes.paper = raw.paper || 0;
  return shapes;
}
// 読み込めなかった種類の知らせ（なければ空）。抜けたまま気づかないのを防ぐ
const DXF_NAMES = { INSERT: 'ブロック', ELLIPSE: '楕円', DIMENSION: '寸法', HATCH: 'ハッチング', LEADER: '引出線', '3DFACE': '面' };
const DXF_UNITS = { 1: ['インチ', 25.4], 2: ['フィート', 304.8], 5: ['cm', 10], 6: ['m', 1000] };
function skippedNote(shapes) {
  const l = Object.entries(shapes.skipped || {}), u = DXF_UNITS[shapes.units];
  return (l.length ? `※ 読み込めない図形があります: ${l.map(([k, n]) => `${DXF_NAMES[k] || k} ${n} 個`).join('・')}。元の図面と見比べてください` : '')
    + (shapes.paper ? `※ 用紙の側（レイアウト）に描かれた図形 ${shapes.paper} 個は、読み込んでいません` : '')
    + (u ? `※ この DXF は単位が${u[0]}だったので、${u[1]} 倍して mm に直しました（1 ${u[0]} = ${u[1]} mm）。大きさを確かめてください` : '');
}

// 読み込んだ図形をスケッチに追加（同じ位置の端点は共有）
function addShapes(shapes) {
  const grid = new Map();
  const key = (p) => Math.round(p.x * 1e4) + ',' + Math.round(p.y * 1e4);
  const ptAt = (p) => {
    const k = key(p);
    if (grid.has(k)) return grid.get(k);
    const id = addPt(p.x, p.y); grid.set(k, id); return id;
  };
  let n = 0;
  // レイヤーを名前で作成（既にあれば共有）
  const tbl = new Map((shapes.layers || []).map((l) => [l.name, l]));
  const layerFor = (name) => {
    if (name === undefined || name === null) return doc.curLayer;
    const t = tbl.get(name);
    const existed = doc.layers.some((l) => l.name === name);
    const l = layerByName(name, t ? t.aci : 7);
    if (!existed && t) { l.visible = t.visible; l.locked = t.locked; if (t.dash) l.dash = true; }
    return l.id;
  };
  const keepCur = doc.curLayer;
  for (const s of shapes) {
    doc.curLayer = layerFor(s.layer);   // add* は現在のレイヤーに作る
    if (s.type === 'line') { if (G.dist(s.a, s.b) < 1e-9) continue; addLine(ptAt(s.a), ptAt(s.b)); n++; }
    else if (s.type === 'circle') { if (s.r <= 0) continue; addCircle(addPt(s.c.x, s.c.y), s.r); n++; }
    else if (s.type === 'arc') {
      if (s.r <= 0) continue;
      const pa = G.add(s.c, G.polar(s.r, s.a0)), pb = G.add(s.c, G.polar(s.r, s.a1));
      addArc(addPt(s.c.x, s.c.y), ptAt(pa), ptAt(pb)); n++;
    } else if (s.type === 'point') { addPt(s.p.x, s.p.y, { user: true, layer: doc.curLayer }); n++; }
    else if (s.type === 'text') { addText(addPt(s.p.x, s.p.y, { anno: true }), s.str, s.h > 0 ? s.h : 2.5, s.ang || 0); n++; }
  }
  doc.curLayer = keepCur;
  ensureLayers();
  return n;
}
