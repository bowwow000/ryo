'use strict';
// ============================================================
// 錠ケースの外装: 扉の面に見える部品（テンキー・カードロックの本体、丸座、レバー、シリンダーの座）
//   錠ケースとは別のレイヤーに描く。レイヤーの of = 錠ケースのレイヤーの id（「おすすめ配置」で一緒に動かす）
//   図は室外側から見た形。室内側の部品は扉の向こうになるので破線
// ============================================================
// MIWA 50 型レバー（総合カタログ 164・174・716 ページ）: 首 φ25、全長 137。握りの幅 19 と先の丸みは図からの読み取り
const LEVER50 = { neck: 25, L: 137, w: 19, r: 3 };
const lockAxis = (q) => q.main.find((m) => /ハンドル|ノブ/.test(m.label || ''));
// 選べる外装 [{ key, label, parts: [{ name レイヤー名, body / seat / lever, dash }] }]。先頭が標準
function caseTrims(q) {
  const base = q.name.replace(/ ケース.*/, ''), out = [], ax = lockAxis(q);
  for (const [type, v] of q.bodies || []) {
    const nm = `${base.replace(/ ALV.*/, ' ALV')}${base.includes(type) ? '' : ' ' + type} 本体`, seat = !!q.seat, same = v.out.every((n, i) => n === v.in[i]);
    if (same) { out.push({ key: type, label: `${type} 本体（両側とも同じ形）`, parts: [{ name: `${nm}（両側）`, body: v.out, seat }] }); continue; }
    const o = { name: `${nm}（室外側）`, body: v.out, seat }, i = { name: `${nm}（室内側）`, body: v.in, seat, dash: true };
    out.push({ key: type, label: `${type} 本体 両側（室内側は破線）`, parts: [o, i] }, { key: type + ':out', label: `${type} 本体 室外側だけ`, parts: [o] }, { key: type + ':in', label: `${type} 本体 室内側だけ`, parts: [i] });
  }
  if (out.length || (q.id === 'caseLA' && q.bs === 31)) return out;   // LA のバックセット 31 は小判座で、形が違う
  if (q.lever) {
    const all = { name: `${base} 外装（丸座・レバー）`, seat: true, ring: true, lever: true }, rd = { name: `${base} 外装（リーダー・室外側）`, reader: true };
    out.push({ key: 'lever50', label: '丸座・レバー・リーダー', parts: [all, rd] }, { key: 'seat', label: '丸座・リーダー', parts: [{ name: `${base} 外装（丸座）`, seat: true, ring: true }, rd] });
  } else if (ax && q.seat) {
    if (/^MIWA/.test(q.name) && /ハンドル/.test(ax.label)) out.push({ key: 'lever50', label: '丸座・50 番レバー', parts: [{ name: `${base} 外装（丸座・50 番レバー）`, seat: true, ring: true, lever: true }] });
    out.push({ key: 'seat', label: '丸座だけ', parts: [{ name: `${base} 外装（丸座）`, seat: true, ring: true }] });
  } else if (q.ring) out.push({ key: 'seat', label: 'シリンダーの座', parts: [{ name: `${base} 外装（シリンダーの座）`, ring: true }] });
  return out;
}
const trimTemplate = (q, part) => ({ id: `trim:${q.id}:${q.bs}:${part.name}`, kind: '外装', name: part.name, layer: part.name, code: '', features: [], outline: { type: 'rect', W: 0, H: 0 }, trim: { q, part } });
// 今の選択（テンプレートの画面で選んだものを、次の錠ケースでも使う）。'' = 描かない
let trimPick = '';
const trimOf = (q) => { const l = trimPick ? caseTrims(q) : []; return l.find((o) => o.key === trimPick) || l[0] || null; };
// buildTemplate から呼ばれる。on = 錠ケースのレイヤー（軸の点を共有して、錠と一緒に動くようにする）
function buildTrim(t, K, on) {
  const { P, C, L, dim, made, box, roundBox } = K, { q, part } = t.trim, bs = q.bs, con = (type, x) => addCon({ type, ...x });
  const pl = on ? userPtLayers() : null, axis = new Map();
  const at = (y) => {
    if (axis.has(y)) return axis.get(y);
    const w = K.W0({ x: bs, y }); let id = null;
    if (pl) for (const [p, l] of pl) if (l === on && p !== 'O' && Math.hypot(PT(p).x - w.x, PT(p).y - w.y) < 1e-3) { id = p; break; }
    id = id || P(bs, y, { user: true }); axis.set(y, id); return id;
  };
  const dia = (c, d, k) => dim({ type: 'dia', e: C(c, d / 2) }, { x: bs - d * 0.36 - 8, y: k + d * 0.36 + 4 });
  const a = lockAxis(q), cy = q.main.find((m) => !m.label || /シリンダー/.test(m.label));
  if (part.seat && a && q.seat) dia(at(a.y), q.seat, a.y);
  if (part.ring && q.ring && cy) dia(at(cy.y), q.ring, cy.y);
  if (part.reader) dia(at(q.reader.y), q.reader.d, q.reader.y);
  if (part.lever && a && q.lever) {   // 軸の手前まで出た、まっすぐな丸棒のレバー
    const v = q.lever, c = at(a.y), x0 = bs - v.back, b = box(x0, a.y - v.w / 2, x0 + v.L, a.y + v.w / 2), m = P(x0, a.y, { user: true }); con('mid', { p: m, e: b.lines[3] }); con('hor', { p: m, q: c });
    dim({ type: 'hdist', p: b.pts[0], q: b.pts[1] }, { x: x0 + v.L / 2, y: a.y - v.w / 2 - 15 }); dim({ type: 'hdist', p: m, q: c }, { x: bs - v.back / 2, y: a.y - v.w / 2 - 8 }); dim({ type: 'vdist', p: b.pts[1], q: b.pts[2] }, { x: x0 + v.L + 8, y: a.y });
  } else if (part.lever && a) {   // 握りは軸から、扉の先端と反対の側へ
    const v = LEVER50, c = at(a.y), x1 = bs + v.L - v.neck / 2, h = v.w / 2; dia(c, v.neck, a.y);
    const p = [[bs, -h], [x1, -h], [x1, h], [bs, h]].map(([x, y]) => P(x, a.y + y)), ls = [L(p[0], p[1]), L(p[1], p[2]), L(p[2], p[3])], ax = L(p[0], p[3], true);
    con('hor', { e: ls[0] }); con('ver', { e: ls[1] }); con('hor', { e: ls[2] }); con('ver', { e: ax }); con('mid', { p: c, e: ax });
    dim({ type: 'hdist', p: c, q: p[1] }, { x: (bs + x1) / 2, y: a.y - h - 8 }); dim({ type: 'vdist', p: p[1], q: p[2] }, { x: x1 + 8, y: a.y });
    roundBox({ lines: ls }, v.r, () => ({ x: x1 + 6, y: a.y - h - 5 }), [0, 1]);
  }
  if (part.body) {
    const [W, y0, y1, r] = part.body, g = q.main.reduce((m, k) => (Math.abs(k.y - (y0 + y1) / 2) < Math.abs(m.y - (y0 + y1) / 2) ? k : m)), c = at(g.y);
    const b = box(bs - W / 2, y0, bs + W / 2, y1), m = P(bs, y0, { user: true }), x = part.dash ? bs - W / 2 - 8 : bs + W / 2 + 8;
    con('mid', { p: m, e: b.lines[0] }); con('ver', { p: c, q: m });
    dim({ type: 'hdist', p: b.pts[3], q: b.pts[2] }, { x: bs, y: y1 + (part.dash ? 15 : 8) }); dim({ type: 'vdist', p: b.pts[1], q: b.pts[2] }, { x, y: (y0 + y1) / 2 }); dim({ type: 'vdist', p: c, q: b.pts[2] }, { x: x + (part.dash ? -7 : 7), y: (g.y + y1) / 2 });
    roundBox(b, r, () => ({ x: bs + W / 2 + 6, y: y0 - (part.dash ? 9 : 4) }));
  }
}
// 錠ケース（レイヤー on、図の左下 at）に外装を付ける。commit の中で呼ぶ。戻り値: 作った図形の id
function addTrim(q, opt, at, on) {
  const keep = doc.curLayer, made = [], colors = [3, 6, 200, 94, 4, 30, 2, 1, 5];
  for (const part of opt.parts) {
    let name = part.name; for (let k = 2; doc.layers.some((l) => l.name === name); k++) name = `${part.name} (${k})`;
    const l = layerByName(name, freeLayerColor(colors)); l.of = on; if (part.dash) l.dash = true;
    doc.curLayer = l.id; made.push(...buildTemplate(trimTemplate(q, part), { at, on })); doc.curLayer = keep;
  }
  return made;
}
// 図形の持ち主の錠ケースのレイヤー（外装なら、付いている錠ケース）
const lockLayer = (id) => { const l = doc.layers.find((x) => x.id === id); return l && l.of && doc.layers.some((x) => x.id === l.of) ? l.of : id; };
// レイヤーの「⋯」のメニューに出す項目（錠ケースのレイヤーのときだけ）
function trimMenu(id) {
  const s = doc.layers.find((l) => l.id === id); if (!s || s.locked || s.lk || !CASE_TPL.some((c) => s.name.startsWith(c.layer))) return [];
  const k = findLocks().find((l) => l.id === id); if (!k) return [];
  return caseTrims(k.q).map((o) => ({ label: `外装を描く: ${o.label}`, act: () => { if (commit(() => addTrim(k.q, o, { x: k.x - k.q.bs, y: k.y }, id))) { renderLayers(); redraw(); } } }));
}
