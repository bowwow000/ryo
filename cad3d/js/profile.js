// ============================================================
// 板の形（2D の輪郭）: テンプレート・2D 版の図面・DXF から作る
//   region = { outer: loop, holes: [{ loop, csk? }] }     profile = region の配列
//   loop   = { segs: [{ a, b } | { a, b, c, r, s }], circle?: { x, y, r } }   s = 回る角度（反時計回りが +）
//   outer は反時計回り、holes は時計回り。csk = 皿の直径（表側 = z が大きい側に 90° の皿）
// ============================================================
export const ESC_RULE = { cornerR: 5, screwEdge: 10, screwD: 4, screwCsk: 6 };   // cad/js/templates.js と同じ決まり
const EPS = 1e-6;

export function circleLoop(x, y, r, ccw = true) {
  const c = { x, y }, p = { x: x + r, y }, q = { x: x - r, y }, s = ccw ? Math.PI : -Math.PI;
  return { circle: { x, y, r }, segs: [{ a: p, b: q, c, r, s }, { a: q, b: p, c, r, s }] };
}
export function reverseLoop(l) {
  return { ...l, segs: l.segs.map((g) => (g.c ? { a: g.b, b: g.a, c: g.c, r: g.r, s: -g.s } : { a: g.b, b: g.a })).reverse() };
}
// 多角形（反時計回り）の角を丸める。radii[i] = pts[i] の角の R
export function roundPoly(pts, radii) {
  const n = pts.length, cut = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i], r = radii[i] || 0;
    const u = G.norm(G.sub(pts[(i + n - 1) % n], p)), v = G.norm(G.sub(pts[(i + 1) % n], p));
    if (!(r > 0)) { cut.push({ a: p, b: p }); continue; }
    const half = Math.acos(Math.max(-1, Math.min(1, G.dot(u, v)))) / 2, d = r / Math.tan(half);
    const c = G.add(p, G.mul(G.norm(G.add(u, v)), r / Math.sin(half)));
    cut.push({ a: G.add(p, G.mul(u, d)), b: G.add(p, G.mul(v, d)), c, r, s: Math.PI - 2 * half });
  }
  const segs = [];
  for (let i = 0; i < n; i++) {
    const k = cut[i], m = cut[(i + 1) % n];
    if (k.c) segs.push({ a: k.a, b: k.b, c: k.c, r: k.r, s: k.s });
    if (G.dist(k.b, m.a) > EPS) segs.push({ a: k.b, b: m.a });
  }
  return { segs };
}
export function rectLoop(x0, y0, x1, y1, r = 0) {
  return roundPoly([{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }], [r, r, r, r]);
}

// ---------- 折れ線に（立体の計算・表示用）。円弧との差は 0.01mm まで ----------
export function arcSteps(r, sweep, tol = 0.01) {
  const full = Math.max(32, Math.ceil(Math.PI / Math.acos(1 - Math.min(0.5, tol / r)) / 4) * 4);
  return Math.max(1, Math.ceil((full * Math.abs(sweep)) / TAU - 1e-9));
}
export function loopPts(l) {
  const out = [];
  for (const g of l.segs) {
    out.push([g.a.x, g.a.y]);
    if (!g.c) continue;
    const n = arcSteps(g.r, g.s), a0 = Math.atan2(g.a.y - g.c.y, g.a.x - g.c.x);
    for (let i = 1; i < n; i++) out.push([g.c.x + g.r * Math.cos(a0 + (g.s * i) / n), g.c.y + g.r * Math.sin(a0 + (g.s * i) / n)]);
  }
  return out;
}
export function polyArea(p) { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return s / 2; }
export function inPoly(x, y, p) {
  let ins = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++)
    if ((p[i][1] > y) !== (p[j][1] > y) && x < ((p[j][0] - p[i][0]) * (y - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) ins = !ins;
  return ins;
}
export function profileBox(profile) {
  const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  for (const rg of profile) for (const [x, y] of loopPts(rg.outer)) { b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); }
  return b;
}
// 位置合わせ・測るときに使う点: 穴の中心と外形の角
export function profileMarks(profile) {
  const holes = [], corners = [];
  for (const rg of profile) {
    for (const g of rg.outer.segs) if (!g.soft) corners.push({ x: g.a.x, y: g.a.y });
    if (rg.outer.circle) holes.push({ x: rg.outer.circle.x, y: rg.outer.circle.y, label: `外形 φ${fmtNum(rg.outer.circle.r * 2)}`, center: true });
    for (const h of rg.holes) {
      const c = h.loop.circle;
      if (c) holes.push({ x: c.x, y: c.y, d: c.r * 2, csk: h.csk, label: h.csk ? `皿穴 φ${fmtNum(c.r * 2)}` : `穴 φ${fmtNum(c.r * 2)}` });
      else {
        const p = loopPts(h.loop), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
        holes.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, label: `穴 ${fmtNum(x1 - x0, 1)}×${fmtNum(y1 - y0, 1)}` });
        for (const g of h.loop.segs) if (!g.soft) corners.push({ x: g.a.x, y: g.a.y });
      }
    }
  }
  return { holes, corners };
}

// ---------- テンプレート（cad/js/esc-data.js・strike-data.js の形）から ----------
const arcs = (l) => ({ segs: l.map((g) => (g.c ? { ...g, s: G.wrap2pi(G.ang(G.sub(g.b, g.c)) - G.ang(G.sub(g.a, g.c))) } : { ...g })) });   // geom.js の円弧の並び → 輪郭
export function templateProfile(t) {
  const o = t.outline, holes = [];
  let outer;
  if (o.type === 'circle') outer = circleLoop(0, 0, o.D / 2);
  else if (OUTLINE_CHAINS[o.type]) outer = arcs(OUTLINE_CHAINS[o.type](o));
  else {
    const W = o.W, H = o.H, off = o.type === 'taper' ? (W - o.Wt) / 2 : 0;
    const R = t.cornerRs || [0, 1, 2, 3].map((i) => (!t.corners || t.corners.includes(i) ? t.cornerR ?? ESC_RULE.cornerR : 0));   // 0 右下・1 右上・2 左上・3 左下
    outer = roundPoly([{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W - off, y: H }, { x: off, y: H }], [R[3], R[0], R[1], R[2]]);
  }
  for (const f of t.features || []) {
    const ls = featureLoops(f);
    if (ls) for (const l of ls) holes.push({ loop: l.circle ? circleLoop(l.circle.x, l.circle.y, l.circle.r, false) : reverseLoop(arcs(l.chain)) });
    else if (f.type === 'rect' || f.type === 'slot')
      holes.push({ loop: reverseLoop(rectLoop(f.x - f.w / 2, f.y - f.h / 2, f.x + f.w / 2, f.y + f.h / 2, f.type === 'slot' ? Math.min(f.w, f.h) / 2 : f.r || 0)) });
  }
  if (o.type !== 'circle' && t.screws !== false) {
    const e = ESC_RULE.screwEdge;
    for (const [x, y] of t.screwPos || [[e, o.H - e], [o.W - e, o.H - e], [e, e], [o.W - e, e]])
      holes.push({ loop: circleLoop(x, y, (t.screwD || ESC_RULE.screwD) / 2, false), csk: t.screwCsk || ESC_RULE.screwCsk });
  }
  return [{ outer, holes }];
}
// まわりの縁（EAL19-1）: 外周と内側の線の間。h = 扉側の面からの高さ。縁のない板は null
export function templateRim(t) {
  const o = t.outline; if (!o.rim) return null;
  if (o.type === 'circle') {   // 縁の方が低い品（非常カバー）: core = 中央の高い所
    const r = o.D / 2 - o.rim.w;
    return { h: o.rim.h, ...(o.rim.h < templateThickness(t) && { core: [{ outer: circleLoop(0, 0, r), holes: [] }] }), profile: [{ outer: circleLoop(0, 0, o.D / 2), holes: [{ loop: circleLoop(0, 0, r, false) }] }] };
  }
  const g = curvedPlate(o); return { h: o.rim.h, profile: [{ outer: arcs(g.outer), holes: [{ loop: reverseLoop(arcs(g.inner)) }] }] };
}
export function templateThickness(t) { const m = /t\s*(\d+(?:\.\d+)?)/.exec(t.material || ''); return m ? +m[1] : 1.5; }

// ---------- 2D 版の図面（スケッチ）・DXF の図形から ----------
// 図面データ → {type:'line'|'arc'|'circle'} の並び。作図線・文字・隠したレイヤーは除く。layer = レイヤー id（省略で全部）
// 2D 版のテンプレートのトロヨケ（裏の形の破線）は、錠の図と一緒のときは形に数えない（ストライクの面が分かれてしまう）
const refLayer = (d, l) => !!l?.ref && Object.values(d.ents).some((e) => e.layer === l.of);
export function docShapes(d, layer) {
  const lay = new Map((d.layers || []).map((l) => [l.id, l])), base = d.layers && d.layers[0], out = [];
  for (const id in d.ents) {
    const e = d.ents[id], l = lay.get(e.layer) || base;
    if (e.cons || !['line', 'circle', 'arc'].includes(e.type)) continue;
    if (layer ? !l || l.id !== layer : l && (l.visible === false || refLayer(d, l))) continue;
    const P = (k) => { const p = d.pts[e[k]]; return p && { x: p.x, y: p.y }; };
    if (e.type === 'line') { if (P('a') && P('b')) out.push({ type: 'line', a: P('a'), b: P('b') }); }
    else if (e.type === 'circle') { if (P('c')) out.push({ type: 'circle', c: P('c'), r: e.r }); }
    else if (P('a') && P('b') && P('c')) out.push({ type: 'arc', a: P('a'), b: P('b'), c: P('c'), r: G.dist(P('a'), P('c')) });
  }
  return out;
}
// 図形の並び → 閉じた輪郭を探して板の形に。戻り値 { profile, open: 閉じていない図形の数, regions }
export function shapesProfile(shapes, tol = 0.02) {
  const loops = [], segs = [], seen = new Set();
  const K = (v) => Math.round(v / tol), key = (p) => K(p.x) + ',' + K(p.y);
  const once = (k) => (seen.has(k) ? false : (seen.add(k), true));
  for (const s of shapes) {
    if (s.type === 'circle') { if (s.r > EPS && once(`c${key(s.c)},${K(s.r)}`)) loops.push(circleLoop(s.c.x, s.c.y, s.r)); continue; }
    if (s.type === 'line') { if (G.dist(s.a, s.b) > tol && once('l' + [key(s.a), key(s.b)].sort().join('|'))) segs.push({ a: s.a, b: s.b }); continue; }
    if (s.type !== 'arc' || !(s.r > EPS)) continue;
    const a = s.a || G.add(s.c, G.polar(s.r, s.a0)), b = s.b || G.add(s.c, G.polar(s.r, s.a1));
    const sw = G.wrap2pi(G.ang(G.sub(b, s.c)) - G.ang(G.sub(a, s.c)));
    if (sw < 1e-9 || G.dist(a, b) < tol && sw > Math.PI) { if (once(`c${key(s.c)},${K(s.r)}`)) loops.push(circleLoop(s.c.x, s.c.y, s.r)); continue; }
    if (once(`a${key(a)}|${key(b)}|${K(s.r)}`)) segs.push({ a, b, c: s.c, r: s.r, s: sw });
  }
  // 端点が同じ図形をつないで輪にする
  const left = new Set(segs); let open = 0;
  const near = (p) => { let best = null, bd = tol; for (const g of left) for (const e of ['a', 'b']) { const d = G.dist(g[e], p); if (d <= bd) { bd = d; best = { g, e }; } } return best; };
  while (left.size) {
    const g0 = left.values().next().value; left.delete(g0);
    const chain = [g0]; let end = g0.b, closed = false;
    for (;;) {
      if (chain.length > 1 && G.dist(end, g0.a) <= tol) { closed = true; break; }
      const nx = near(end); if (!nx) break;
      left.delete(nx.g);
      const g = nx.e === 'a' ? { ...nx.g } : nx.g.c ? { a: nx.g.b, b: nx.g.a, c: nx.g.c, r: nx.g.r, s: -nx.g.s } : { a: nx.g.b, b: nx.g.a };
      if (!g.c) g.a = end;   // わずかなすき間は直線の端で吸収
      chain.push(g); end = g.b;
    }
    if (!closed) { open += chain.length; continue; }
    for (let i = 0; i < chain.length; i++) { const n = chain[(i + 1) % chain.length]; chain[i] = { ...chain[i], b: n.a }; }   // 端点をぴったり共有
    loops.push({ segs: chain });
  }
  // 包含関係で外形と穴に分ける
  const L = loops.map((l) => { const p = loopPts(l), a = polyArea(p); return { l: a < 0 ? reverseLoop(l) : l, p: a < 0 ? p.reverse() : p, area: Math.abs(a) }; })
    .filter((x) => x.area > 1e-3).sort((a, b) => b.area - a.area);
  const profile = [];
  L.forEach((x, i) => {
    x.parent = null; x.depth = 0;
    for (let j = i - 1; j >= 0; j--) if (x.p.every((q) => inPoly(q[0], q[1], L[j].p))) { x.parent = L[j]; x.depth = L[j].depth + 1; break; }
    const c = x.l.circle, pc = x.parent && x.parent.l.circle;
    if (x.depth % 2 === 1) { x.hole = { loop: reverseLoop(x.l) }; x.parent.region.holes.push(x.hole); }
    else if (x.parent && c && pc && Math.hypot(c.x - pc.x, c.y - pc.y) <= tol) {   // 穴の中の同心円 = 皿穴（大きい円が皿、小さい円が下穴）
      x.parent.hole.csk = pc.r * 2; x.parent.hole.loop = reverseLoop(x.l); x.region = { holes: [] };
    } else { x.region = { outer: x.l, holes: [] }; profile.push(x.region); }
  });
  return { profile, open };
}
// 多角形の並び（外形は反時計回り、穴は時計回り）→ 板の形。丸い穴は円に戻す。soft = 丸い所の途中の点（角ではない）
export function polysProfile(polys) {
  const list = polys.map((p) => {
    const a = polyArea(p), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), x = (Math.min(...xs) + Math.max(...xs)) / 2, y = (Math.min(...ys) + Math.max(...ys)) / 2, ds = p.map((q) => Math.hypot(q[0] - x, q[1] - y)), r = Math.max(...ds);
    if (p.length >= 12 && r - Math.min(...ds) < 0.03 && Math.abs(a) > Math.PI * r * r * 0.96) return { a, p, l: circleLoop(x, y, r, a > 0) };
    const v = p.map((q) => ({ x: q[0], y: q[1] })), n = v.length;
    return { a, p, l: { segs: v.map((q, i) => { const s = G.norm(G.sub(q, v[(i + n - 1) % n])), e = G.norm(G.sub(v[(i + 1) % n], q)); return { a: q, b: v[(i + 1) % n], ...(G.dot(s, e) > 0.94 && { soft: 1 }) }; }) } };
  }).filter((x) => Math.abs(x.a) > 1e-3);
  const outs = list.filter((x) => x.a > 0).sort((a, b) => a.a - b.a).map((x) => ({ ...x, rg: { outer: x.l, holes: [] } }));
  for (const h of list) if (h.a < 0) outs.find((o) => -h.a < o.a && inPoly(h.p[0][0], h.p[0][1], o.p))?.rg.holes.push({ loop: h.l });
  return outs.map((o) => o.rg);
}
// 90° 回す（反時計回り）・裏返す（左右が入れ替わる）
const mapLoop = (l, f, k) => ({ ...(l.circle && { circle: { ...f(l.circle), r: l.circle.r } }), segs: l.segs.map((g) => ({ ...g, a: f(g.a), b: f(g.b), ...(g.c && { c: f(g.c), s: g.s * k }) })) });
const mapProfile = (p, fn) => p.map((rg) => ({ outer: fn(rg.outer), holes: rg.holes.map((h) => ({ ...h, loop: fn(h.loop) })) }));
export const turnProfile = (p) => mapProfile(p, (l) => mapLoop(l, (q) => ({ x: -q.y, y: q.x }), 1));
export const flipProfile = (p) => mapProfile(p, (l) => { const r = mapLoop(l, (q) => ({ x: -q.x, y: q.y }), -1), n = r.segs.length, o = reverseLoop(r); o.segs = o.segs.map((g, i) => { const { soft, ...q } = g; return r.segs[(n - i) % n].soft ? { ...q, soft: 1 } : q; }); return o; });
// 形の見本（SVG のパス）
export function profileSVG(profile, w = 120, h = 120) {
  const b = profileBox(profile), W = b.x1 - b.x0, H = b.y1 - b.y0, m = Math.max(W, H) * 0.04;
  const path = (l) => 'M' + loopPts(l).map(([x, y]) => `${(x - b.x0).toFixed(2)} ${(b.y1 - y).toFixed(2)}`).join('L') + 'Z';
  const d = profile.map((rg) => path(rg.outer) + rg.holes.map((q) => path(q.loop)).join('')).join('');
  return `<svg width="${w}" height="${h}" viewBox="${-m} ${-m} ${W + 2 * m} ${H + 2 * m}"><path d="${d}" fill="#dfe6ee" fill-rule="evenodd" stroke="#1d4f91" stroke-width="1.2" vector-effect="non-scaling-stroke"/></svg>`;
}
