'use strict';
// ============================================================
// 並べて比較: おすすめ配置の 2 つの錠を、高さはそろえたまま、ストライク・フロント・錠ケースごとに横に並べる
//   前の錠ケースは動かさず、扉の先端の側へ、フロント（前・新）、ストライク（前・新）、トロヨケを横から見た図（前・新）、反対側へ新しい錠ケースを置く
// ============================================================
const SIDE_PARTS = [['strike', 'ストライク'], ['front', 'フロント'], ['case', '錠ケース']];
const SIDE_TRO = 'tro';   // トロヨケを横から見た図。並べる・重ねるは、ストライクと一緒に切り替える
let sideOn = false;   // 今の見せ方（false = 重ねる）
const sideParts = () => ({ strike: true, front: true, case: true, ...(settings.sideParts || {}) });   // 並べる部品。false の部品は重ねたまま

// 錠の点を、左右がつながった組に分け、ストライク・フロント・錠ケースのどれかを付ける（見分けられない組は錠ケースと一緒に動かす）
//   高さだけの拘束ではつながない。cut = 錠の外の図形とつながった拘束
function lockSplit(l) {
  const pts = new Set(), mine = (id) => doc.ents[id] && lockLayer(doc.ents[id].layer) === l.id;
  for (const id in doc.ents) if (mine(id)) for (const p of entPts(doc.ents[id])) pts.add(p);
  for (const [p, k] of userPtLayers()) if (lockLayer(k) === l.id) pts.add(p);
  const up = new Map([...pts].map((p) => [p, p])), root = (p) => { while (up.get(p) !== p) p = up.get(p); return p; }, join = (a) => a.forEach((p) => up.set(root(p), root(a[0])));
  for (const id in doc.ents) if (mine(id)) join(entPts(doc.ents[id]));
  const cut = [], dims = [];
  for (const c of Object.values(doc.cons)) {
    const ps = conPts(c), es = conEnts(c), inn = [...ps.map((p) => pts.has(p)), ...es.map(mine)]; if (!inn.some(Boolean)) continue;
    if (!inn.every(Boolean)) { cut.push(c.id); continue; }
    if (isDim(c)) dims.push(c);
    if (!['hor', 'vdist', 'equal', 'rad', 'dia'].includes(c.type)) join([...ps, ...es.flatMap((e) => entPts(doc.ents[e]))]);
  }
  const side = new Set(Object.values(doc.ents).filter((e) => mine(e.id) && isCirc(e) && Math.abs(PT(e.c).x - l.x) < 0.05).map((e) => root(e.c))), name = new Map(), at = {}, q = l.q, k = q.strike;
  const f0 = q.screw && placeScrews(l, q.front.H - 2 * q.screw[0], q.screw[1] / 2);
  for (const [n, s] of [['front', f0], ['strike', k?.screw && placeScrews(l, k.H - 2 * k.screw[0], k.screw[1] / 2, f0)]]) if (s && !side.has(root(s.c)) && !name.has(root(s.c))) { name.set(root(s.c), n); at[n] = s.x; }
  lockViews(l, root, side, name, at);
  // ストライクより外側の図（トロヨケを横から見た形など）は、ストライクとは別の組にする
  if (at.strike !== undefined) {
    const dir = Math.sign(l.x - l.tip) || 1, far = new Map(); for (const id in doc.ents) if (mine(id) && isGeo(doc.ents[id])) { const b = tidyBox(doc.ents[id]), r = root(entPts(doc.ents[id])[0]), d = dir > 0 ? at.strike - b.x1 : b.x0 - at.strike; far.set(r, Math.min(far.get(r) ?? Infinity, d)); }
    for (const [r, d] of far) if (d > 0 && !name.has(r) && !side.has(r)) name.set(r, SIDE_TRO);
  }
  at.case = l.tip;
  const head = [...name.values()].includes(SIDE_TRO) ? Object.values(doc.ents).filter((e) => e.type === 'text' && mine(e.id) && TRO_HEAD.test(e.str)) : [];   // トロヨケの図の見出し
  for (const e of head) name.set(root(e.p), SIDE_TRO);
  const part = (p) => name.get(root(p)) || 'case', box = {};
  const grow = (n, x) => { const b = box[n] || (box[n] = [x, x]); b[0] = Math.min(b[0], x); b[1] = Math.max(b[1], x); };
  // 部品の左右の端（寸法線とトロヨケの見出しも入れる。説明の文字と、部品をまたぐ寸法は入れない）
  for (const id in doc.ents) { const e = doc.ents[id]; if (mine(id) && isGeo(e)) { const b = tidyBox(e), n = part(entPts(e)[0]); grow(n, b.x0); grow(n, b.x1); } }
  const tro = box[SIDE_TRO]?.[(Math.sign(l.x - l.tip) || 1) > 0 ? 1 : 0];   // トロヨケの図の、ストライクの板の表。重ねるときに合わせる所
  for (const e of head) { const b = noteBox(e); grow(SIDE_TRO, b.x0); grow(SIDE_TRO, b.x1); }
  if (setOn('dims')) for (const c of dims) {
    const ns = new Set([...conPts(c), ...conEnts(c).flatMap((e) => entPts(doc.ents[e]))].map(part)), g = ns.size === 1 && dimGeom(c, 0.3); if (!g) continue;
    const n = [...ns][0]; for (const s of g.segs) for (const v of s) grow(n, v.x); grow(n, g.text.x - 3); grow(n, g.text.x + 3);
  }
  return { l, pts, part, at, tro, box, cut };
}
const TRO_HEAD = /^トロヨケ/, noteBox = (e) => { const p = PT(e.p), b = textLocalBox(e); return { x0: p.x + b.x0, x1: p.x + b.x1, y0: p.y + b.y0, y1: p.y + b.y1 }; };
// メーカーの図面などから作った錠（自作のテンプレート）: ねじ穴の径が違う・端の穴がない・部品の線がつながっていないときも、外形と穴の間隔からフロントとストライクの正面図を見つける
function lockViews(l, root, side, name, at) {
  const q = l.q, k = q.strike, dir = Math.sign(l.x - l.tip) || 1, ents = Object.values(doc.ents).filter((e) => e.layer === l.id && !e.cons && isGeo(e)), bb = new Map();
  for (const e of ents) { const b = tidyBox(e), r = root(entPts(e)[0]), v = bb.get(r); bb.set(r, v ? { x0: Math.min(v.x0, b.x0), x1: Math.max(v.x1, b.x1), y0: Math.min(v.y0, b.y0), y1: Math.max(v.y1, b.y1) } : { ...b }); }
  const whole = (n, h) => [...name].some(([r, m]) => m === n && bb.has(r) && bb.get(r).y1 - bb.get(r).y0 > h * 0.8); if (whole('front', q.front.H) && (!k || whole('strike', k.H))) return;   // 部品がひとまとまりで見つかっている
  const out = (x) => (l.tip - x) * dir > 1, cs = ents.filter((e) => e.type === 'circle' && out(PT(e.c).x)), ups = ents.filter((e) => e.type === 'line' && Math.abs(PT(e.a).x - PT(e.b).x) < 0.05 && out(PT(e.a).x)).map((e) => { const a = PT(e.a), b = PT(e.b); return { x: a.x, m: (a.y + b.y) / 2, h: Math.abs(a.y - b.y) }; });
  const holes = (gap) => { for (const a of cs) for (const b of cs) { const p = PT(a.c), r = PT(b.c); if (Math.abs(r.y - p.y - gap) < 0.3 && Math.abs(p.x - r.x) < 0.1 && Math.abs(a.r - b.r) < 0.05 && a.r < 8) return p.x; } };   // 上下の取付ねじの穴（径は問わない）
  const edges = (w, h) => { if (w) for (const a of ups) for (const b of ups) if (Math.abs(b.x - a.x - w) < 0.6 && Math.abs(a.m - b.m) < 1 && [a, b].every((v) => v.h > h * 0.7 && v.h < h + 0.6)) return [a.x, b.x]; };   // 外形の左右の辺（角の丸みの分は短い）
  if (at.front === undefined) { const e = edges(q.front.W, q.front.H), x = e ? (e[0] + e[1]) / 2 : q.screw ? holes(q.front.H - 2 * q.screw[0]) : undefined; if (x !== undefined) at.front = x; }
  if (k && at.strike === undefined) { let x = k.screw ? holes(k.H - 2 * k.screw[0]) : undefined; if (x === undefined) { const e = edges(k.l + k.r, k.H); if (e) x = dir > 0 ? e[0] + k.l : e[1] - k.l; } if (x !== undefined) at.strike = x; }
  // ほかの線は、正面図の中にあればその部品に。ストライクより外側の図（横から見た形など）は、トロヨケの図の組に
  const half = k ? Math.max(...strikeSpan(k)) : 0;
  for (const [r, b] of bb) {
    if (name.has(r) || side.has(r)) continue; const c = (b.x0 + b.x1) / 2; if (!out(c)) continue;
    const f = at.front === undefined ? Infinity : Math.abs(c - at.front), s = at.strike === undefined ? Infinity : Math.abs(c - at.strike);
    if (f <= q.front.W / 2 + 1 && f <= s) name.set(r, 'front'); else if (s <= half) name.set(r, 'strike'); else if ((at.strike - c) * dir > 0) name.set(r, SIDE_TRO);
  }
}
// 前の錠の説明文が、横に来た新しい錠と重なるときは、図の下へ逃がす
function sideNotes(old, neu, A, B) {
  const texts = (l) => Object.values(doc.ents).filter((e) => e.type === 'text' && e.layer === l.id), box = noteBox;
  const all = [...B.pts].map(PT), geo = { x0: Math.min(...all.map((p) => p.x)), x1: Math.max(...all.map((p) => p.x)), y0: Math.min(...all.map((p) => p.y)), y1: Math.max(...all.map((p) => p.y)) }, low = [geo, ...texts(neu).map(box)];
  let y = Math.min(old.y, ...low.map((b) => b.y0)) - 24;
  for (const e of texts(old)) {
    if (TRO_HEAD.test(e.str)) continue;   // 図の見出しは、トロヨケの図から離さない
    const b = box(e); if (!low.some((o) => b.x0 < o.x1 && o.x0 < b.x1 && b.y0 < o.y1 && o.y0 < b.y1)) continue;
    const p = PT(e.p), d = y - b.y1; p.y += d; if (p.follow) p.fy += d; y = b.y0 + d - 6;
  }
}
// 並べる。neuY = 新しい錠の下端の高さ、want = 並べる部品
function placeSide(old, neu, neuY, want) {
  const gap = 12, dir = Math.sign(old.x - old.tip) || 1, A = lockSplit(old), B = lockSplit(neu), all = new Set([...A.pts, ...B.pts]);
  for (const l of [old, neu]) if (layerById(l.id).locked) { toast(`レイヤー「${l.layer}」がロックされています。外してから押してください`); return false; }
  const near = (s, n) => (dir > 0 ? s.box[n][0] : s.box[n][1]), far = (s, n) => (dir > 0 ? s.box[n][1] : s.box[n][0]);   // near = 扉の先端の側の端
  const mvA = {}, mvB = {};
  // 新しい錠ケース: 前の錠ケースの奥へ
  mvB.case = want.case ? far(A, 'case') + dir * gap - near(B, 'case') : A.at.case - B.at.case;
  let edge = want.case ? near(A, 'case') : dir * Math.min(dir * near(A, 'case'), dir * (near(B, 'case') + mvB.case));
  const show = { ...want, [SIDE_TRO]: want.strike }, mid = (s, n) => (n === SIDE_TRO ? s.tro : s.at[n]);
  for (const n of ['front', 'strike', SIDE_TRO]) {   // 錠ケースから先端の側へ順に: 新しい方、前の方
    const a = A.box[n], b = B.box[n]; if (!a && !b) continue;
    if (a && b && !show[n]) {   // 重ねたまま: ねじの軸（トロヨケの図は板の表）を合わせる
      const d = mid(A, n) - mid(B, n); mvA[n] = edge - dir * gap - dir * Math.max(dir * far(A, n), dir * (far(B, n) + d)); mvB[n] = d + mvA[n];
      edge = dir * Math.min(dir * (near(A, n) + mvA[n]), dir * (near(B, n) + mvB[n])); continue;
    }
    if (b) { mvB[n] = edge - dir * gap - far(B, n); edge = near(B, n) + mvB[n]; }
    if (a) { mvA[n] = edge - dir * gap - far(A, n); edge = near(A, n) + mvA[n]; }
  }
  const dy = neuY - neu.y, go = [];
  for (const [s, mv, y] of [[A, mvA, 0], [B, mvB, dy]]) for (const p of s.pts) { const x = mv[s.part(p)] || 0; if (Math.abs(x) > 1e-6 || Math.abs(y) > 1e-6) go.push([p, x, y]); }
  const move = new Set(go.map((v) => v[0]));
  if (move.has('O') || Object.values(doc.ents).some((e) => ![old.id, neu.id].includes(lockLayer(e.layer)) && entPts(e).some((p) => move.has(p))) || [...A.pts].some((p) => B.pts.has(p))) { toast('動かす部品の点が、原点かほかの図形とくっついています。点を右クリックして切り離してから押してください', 6000); return false; }
  // 動かす点と、動かない所をつなぐ拘束は外す（2 つの錠どうしの拘束も）
  const cut = [...new Set([...A.cut, ...B.cut])].filter((id) => { const c = doc.cons[id], ps = [...conPts(c), ...conEnts(c).flatMap((e) => entPts(doc.ents[e]))]; return ps.some((p) => move.has(p)) && (ps.some((p) => !all.has(p)) || ps.some((p) => A.pts.has(p)) && ps.some((p) => B.pts.has(p))); });
  return commit(() => {
    for (const id of cut) delete doc.cons[id];
    for (const [p, x, y] of go) { PT(p).x += x; PT(p).y += y; }
    placeHatch(old, neu, neuY, false);
    sideNotes(old, neu, A, B);
  }) && (renderLayers(), { cut: cut.length });
}
// 部品ごとの差の表。dy = 新しい錠の下端 − 前の錠の下端
function sideTable(old, neu) {
  const a = old.q, b = neu.q, dy = neu.y - old.y, n = (v) => (v == null ? '—' : fmtNum(Math.abs(v) < 0.005 ? 0 : v, 1)), ud = (v) => (Math.abs(v) < 0.05 ? '同じ' : `${n(Math.abs(v))} ${v > 0 ? '上' : '下'}`), rows = [];
  const put = (t, sa, sb, d) => rows.push(`<tr><th>${t}</th><td>${sa}</td><td>${sb}</td><td>${d}</td></tr>`), span = (t, p, q) => { put(`${t}の長さ`, n(p[1] - p[0]), n(q[1] - q[0]), `上端 ${ud(q[1] + dy - p[1])}<br>下端 ${ud(q[0] + dy - p[0])}`); };
  const st = (q) => [q.front.H - q.strike.down - q.strike.H, q.front.H - q.strike.down];
  if (a.strike && b.strike) span('ストライク', st(a), st(b));
  span('フロント', [0, a.front.H], [0, b.front.H]); put('フロントの幅', n(a.front.W), n(b.front.W), '');
  const bore = (q) => (q.case.bore ? `丸穴 φ${n(q.case.t)}` : null);   // 円筒錠は、先端に丸い穴を 1 つあける
  if (bore(a) || bore(b)) put(bore(a) && bore(b) ? '先端の穴' : 'ケースの長さ', bore(a) || n(a.case.y1 - a.case.y0), bore(b) || n(b.case.y1 - b.case.y0), `芯 ${ud((b.case.y0 + b.case.y1) / 2 + dy - (a.case.y0 + a.case.y1) / 2)}`); else span('ケース', [a.case.y0, a.case.y1], [b.case.y0, b.case.y1]);
  put('ケースの厚み', bore(a) ? '—' : n(a.case.t), bore(b) ? '—' : n(b.case.t), ''); put('バックセット', n(a.bs), n(b.bs), '');
  const mb = new Map(placeMarks(neu)); for (const [t, h] of placeMarks(old)) if (/ハンドル|シリンダー|デッド/.test(t) && mb.has(t)) put(t, '', '', ud(mb.get(t) + dy - h));
  return `<table class="side-tbl"><tr><th></th><th>前</th><th>新</th><th>新しい方の位置</th></tr>${rows.join('')}</table>`;
}
// 前の錠の上端・下端・軸の高さから、新しい錠まで引く目安の線（図面には入らない）
function drawSide(old, neu) {
  const all = sideParts(), want = { ...all, [SIDE_TRO]: all.strike }, parts = [...SIDE_PARTS, [SIDE_TRO, 'トロヨケ']], A = lockSplit(old), B = lockSplit(neu), q = old.q, k = q.strike;
  const ys = { strike: k ? [q.front.H - k.down, q.front.H - k.down - k.H] : [], front: [0, q.front.H], case: q.main.map((m) => m.y) }; ys[SIDE_TRO] = ys.strike;
  ctx.save(); ctx.strokeStyle = COL.sel; ctx.globalAlpha = 0.55; ctx.lineWidth = 1; ctx.setLineDash([7, 4]); ctx.beginPath();
  for (const [n] of parts) if (want[n] && A.box[n] && B.box[n]) for (const y of ys[n]) { const xs = [...A.box[n], ...B.box[n]], p = toS({ x: Math.min(...xs), y: old.y + y }), r = toS({ x: Math.max(...xs), y: old.y + y }); ctx.moveTo(p.x, p.y); ctx.lineTo(r.x, r.y); }
  ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; ctx.fillStyle = COL.sel; ctx.font = '600 12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  const top = Math.max(old.y + old.q.front.H, neu.y + neu.q.front.H);
  for (const [n, t] of parts) for (const [s, w] of [[A, '前'], [B, '新']]) if (s.box[n]) {
    ctx.fillStyle = settings.layerColor && want[n] ? aciHex(layerById(s.l.id).aci) : COL.sel;
    if (!want[n] && w === '新') continue;
    const p = toS({ x: (s.box[n][0] + s.box[n][1]) / 2, y: top }); ctx.fillText(want[n] ? `${w} ${s.l.short.replace(/ .*/, '')}` : '重ねた' + t, p.x, p.y - 34);
  }
  ctx.restore();
}
// どの部品も重なっている（元に戻したときなどに、見せ方のボタンを合わせる）
const isOver = (a, b) => { const p = lockSplit(a).at, q = lockSplit(b).at; return Object.keys(p).every((n) => q[n] === undefined || Math.abs(p[n] - q[n]) < 0.5); };
