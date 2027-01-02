// ============================================================
// 錠前ケースの寸法（mm）。基準 = ハンドル（レバー）の中心、上が +
//   provisional に書いた項目は図面で確かめていない「仮」の値（画面に「仮」と出る）
// ============================================================
// ---------- 3D の画面と取付確認の共通の道具 ----------
// 数字の並び ↔ 文字（ブラウザに保存するため）
export function toB64(a) { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }
export const fromB64 = (s, T) => new T(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);
// 書き出すファイルの名前: 前後の空白と、付けてしまった拡張子を取る
export const fileTitle = (s) => String(s || '').trim().replace(/\.(stl|3mf|step|stp)$/i, '').trim();
// 画面を移っても「戻る」「進む」を続けられるように、このタブの間だけ覚えておく（中身が変わっていたら使わない）
export function keepUndo(key, now, undo, redo) {
  try { const q = JSON.parse(sessionStorage.getItem(key)); if (q && q.now === now()) { undo.push(...q.undo); redo.push(...q.redo); } } catch { /* */ }
  addEventListener('pagehide', () => { for (const n of [30, 5, 0]) try { sessionStorage.setItem(key, JSON.stringify({ now: now(), undo: n ? undo.slice(-n) : [], redo: n ? redo.slice(-n) : [] })); return; } catch { sessionStorage.removeItem(key); } });
}
export const CASE_FIELDS = [
  ['pitch', 'ハンドル中心 → シリンダー中心'],
  ['top', 'ハンドル中心 → ケース上端'],
  ['bottom', 'ハンドル中心 → ケース下端'],
  ['back', 'ハンドル中心 → ケースの奥'],
  ['thick', 'ケースの厚み'],
  ['frontW', 'フロントの幅'],
  ['frontTop', 'ハンドル中心 → フロント上端'],
  ['frontBottom', 'ハンドル中心 → フロント下端'],
  ['frontT', 'フロントの厚み'],
  ['cylD', '扉のシリンダー穴 φ'],
  ['levD', '扉のハンドル穴 φ'],
];
// bs: 選べるバックセット（先頭が最初の値）/ lev: 丸でないハンドル穴。寸法 levD がこの d のままの間だけ、この形で開ける（数字を変えたら φ の丸穴）
//   tri: 3 つ穴（中央 d と、左右 p の間隔に s）。levD がこの d の間、左右の穴も開ける
export const CASES = [
  { id: 'miwaAU', name: 'MIWA AU', bs: [76, 100],   // MIWA 総合カタログ 第 34 版 716・717 ページ
    dims: { pitch: 95, top: 124, bottom: 34, back: 28, thick: 25, frontW: 29, frontTop: 152, frontBottom: 88, frontT: 6, cylD: 38, levD: 30 },   // 717 ページの φ30・2-φ9（2D と同じ。上下のタップ穴は省略）
    lev: { type: 'diamond', d: 55, r: 5.5 }, tri: { d: 30, p: 44, s: 9 }, provisional: [] },
];
// 扉に開けるほかの穴（AU は、ハンドルの左右の穴を足す）
// 扉に開けるほかの穴。バックセットで変わる品は sets の値で選ぶ。old = 0.40.2 までに置いた扉（形を変えない）
export const extOf = (c, dims, bs, old) => [...((old && c.ext0) || c.exts?.[bs] || c.ext || []), ...(c.tri && Math.abs(c.tri.d - dims.levD) < 1e-6 ? [-1, 1].map((g) => ({ y: 0, dx: g * c.tri.p / 2, side: '', d: c.tri.s })) : [])];
// ケースのシリンダーの穴の径。扉の穴の径がケースに収まらない錠（LA）は、シリンダーの胴 φ33（総合カタログ 180 ページ）が通る穴にする。0 = 描かない
export const caseCyl = (d, bs) => [d.cylD, ...(d.cylD > 33 ? [33] : [])].find((v) => d.pitch + v / 2 < d.top && d.pitch - v / 2 > -d.bottom && v / 2 < Math.min(d.back, bs - d.frontT)) || 0;
const chainOf = (l) => (l.type === 'eye' ? eyeHole : l.type === 'pill' ? pillHole : diamondHole)(l).map((g) => (g.c ? { ...g, s: G.wrap2pi(G.ang(G.sub(g.b, g.c)) - G.ang(G.sub(g.a, g.c))) } : g));
// ハンドル穴がひし形などなら輪郭（中心 x, y）、丸なら null
export function levChain(cid, dims, x, y) {
  const l = CASES.find((c) => c.id === cid)?.lev;
  return l && l.type && Math.abs(l.d - dims.levD) < 1e-6 ? chainOf({ ...l, x, y }) : null;
}
// 2D 版の錠ケース（cad/js/case-tpl.js）→ 取付確認の錠ケース。高さは、ハンドル（なければシリンダー）の中心を 0 に直す
//   cyl・lev: false = その軸がない / def: 最初のバックセット / sets: [バックセット, 軸からケースの奥] / ext: 扉に開けるほかの穴 { y, dx, d 丸 | chain 輪郭 | box 角穴, side 'out'|'in' 片側だけ } / upper: 上に離れて付くケース
export function caseFromTpl(t) {
  const q = t.lock, AU = /^case6?AU$/.test(q.id), has = (re) => q.main.find((m) => re.test(m.label || '')), cyl = has(/シリンダー/) || (q.main.length === 1 && !q.main[0].label ? q.main[0] : null), lev = has(/^(外?ハンドル|ノブ)/), o = (lev || cyl).y;
  const side = (m) => (/室外側/.test(m.label || '') ? 'out' : /室内側/.test(m.label || '') ? 'in' : ''), sub = (m) => /^\d-φ/.test(m.label || '');   // 「2-φ8（室内側）」は、左右の小さい穴だけが片側
  const extFrom = (q, old) => { const ext = [], put = (m, body) => {
    const y = m.y - o, k = { y, dx: 0, side: side(m) };
    if (body && m.d) ext.push({ ...k, ...(!old && sub(m) && { side: '' }), d: m.d });
    if (m.vpair) for (const v of [m.vpair.up, -m.vpair.dn]) ext.push({ ...k, y: y + v, d: m.vpair.d, v: true });
    if (m.pair && !AU) for (const g of [-1, 1]) ext.push({ ...k, dx: g * m.pair.p / 2, d: m.pair.d });
    if (m.pill) ext.push({ ...k, side: 'in', chain: { type: 'pill', ...m.pill } });   // ALN: サムターン側だけ
    if (m.rect) { ext.push({ ...k, box: [m.rect.w, m.rect.h] }); if (m.rect.notch) ext.push({ ...k, y: y + m.rect.notch.up, d: m.rect.notch.r * 2 }); }
  };
  for (const m of q.main) put(m, m !== cyl && m !== lev); for (const m of q.holes || []) put(m, true); return ext; };
  const ext = extFrom(q), ext0 = extFrom(q, true), exts = Object.fromEntries((q.sets || []).filter((v) => v[2]?.over).map((v) => [v[0], extFrom(caseVariant(t, v[0]).lock)]));
  const au = CASES[0], eye = lev && lev.eye;
  return { id: q.id, name: t.layer.replace(/ ケース$/, ''), title: q.name, bs: (q.sets || [[q.bs]]).map((v) => v[0]), def: q.bs, sets: (q.sets || [[q.bs, q.bs + q.back]]).map((v) => [v[0], v[1] - v[0]]), cyl: !!cyl, lev: lev ? (AU ? au.lev : eye ? { type: 'eye', ...eye } : { side: side(lev) }) : false, ext, ext0, exts,
    upper: q.upper && { y0: q.upper.y + q.case.y0 - o, y1: q.upper.y + q.case.y1 - o, f0: q.upper.y - o, f1: q.upper.y + q.front.H - o, t: q.upper.t }, bodies: (q.bodies || []).length > 0, provisional: [], ...(AU && { tri: au.tri }),
    dims: { pitch: cyl ? cyl.y - o : 0, top: q.case.y1 - o, bottom: o - q.case.y0, back: q.back, thick: q.case.t, frontW: q.front.W, frontTop: q.front.H - o, frontBottom: o, frontT: q.front.T, cylD: cyl ? cyl.d : 38, levD: lev ? (AU ? au.dims.levD : eye ? eye.d : lev.d) : 20 } };
}
// 前の錠が扉に残す穴（「合うか調べる」の前の錠の穴）。新しい錠（to, pitch = ハンドル → シリンダー）と、ハンドル（どちらかになければシリンダー）の高さをそろえた位置。x = 扉の先端から
//   old = 丸い穴 / ex = 四角い穴・長穴 / dy = 高さをそろえるために動かした分
export function oldHoles(id, bs, to, pitch) {
  const c = caseBy(id), d = c.dims, l = c.lev, hl = hasLev(c), dy = oldShift(c, to, pitch), old = [], ex = [], put = (D, dx, y, side) => old.push({ d: D, x: +(bs - dx).toFixed(3), y: +(y + dy).toFixed(3), ...(side && { side }), lk: 1 });
  if (hasCyl(c)) put(d.cylD, 0, d.pitch);
  if (hl) { put(d.levD, 0, 0, l.side); if (l.type === 'eye') for (const k of [-1, 1]) put(l.r * 2, k * l.p / 2, 0); }
  for (const e of extOf(c, d, bs)) if (e.d) put(e.d, e.dx, e.y, e.side); else ex.push({ x: +(bs - e.dx).toFixed(3), y: +(e.y + dy).toFixed(3), side: e.side, ...(e.box ? { box: e.box } : { chain: e.chain }), lk: 1 });
  return { old, ex, dy };
}
export const oldShift = (c, to, pitch) => (hasLev(c) === hasLev(to) ? 0 : hasLev(c) ? (hasCyl(c) ? -c.dims.pitch : 0) : (hasCyl(to) ? pitch : 0));
// 扉に開けるほかの穴の輪郭（x = 軸の位置）
export const extLoop = (e, x) => (e.chain ? chainOf({ ...e.chain, x: x + e.dx, y: e.y }) : null);
// 2D 版と同じ品をそろえる（case-tpl.js を先に読み込んでおく）。AU は先頭のまま（前からの保存データの番号を変えない）
const AU_TPL = CASE_TPL.find((t) => t.id === 'caseAU'); CASES[0].title = AU_TPL.lock.name;
CASES.push(...CASE_TPL.filter((t) => t !== AU_TPL).map(caseFromTpl));
export const caseBy = (id) => CASES.find((c) => c.id === id) || CASES[0], hasCyl = (c) => c.cyl !== false, hasLev = (c) => c.lev !== false;
const backAt = (c, bs) => (c.sets || []).find((v) => v[0] === bs)?.[1];   // バックセットごとの、軸からケースの奥
// 錠ケースを替えたときの最初の値。バックセットは、その品にあれば今のまま
export function caseStart(id, bs) { const c = caseBy(id), b = c.bs.includes(bs) ? bs : c.def ?? c.bs[0]; return { bs: b, dims: { ...c.dims, back: backAt(c, b) ?? c.dims.back }, prov: [...c.provisional] }; }
// バックセットを選び直したら、ケースの奥行きもその品の値にする（手で直した奥行きは変えない）
export function caseBack(id, dims, bs) { const c = caseBy(id), b = backAt(c, bs); if (b !== undefined && [c.dims.back, ...c.sets.map((v) => v[1])].some((v) => Math.abs(v - dims.back) < 1e-6)) dims.back = b; }
// 画面に出す寸法（ない軸のものは出さない）と、錠ケースの選択肢（一覧で隠した品は出さない）
export const caseFields = (c) => CASE_FIELDS.filter(([k]) => (hasCyl(c) || (k !== 'cylD' && k !== 'pitch')) && (hasLev(c) || (k !== 'levD' && k !== 'pitch'))).map(([k, l]) => [k, (hasLev(c) ? l : l.replace('ハンドル中心', 'シリンダー中心')) + (k === 'levD' && c.lev?.type ? `（${c.tri ? `${c.tri.d} で 3 つ穴・` : ''}${c.lev.d} で${c.lev.type === 'eye' ? '左右がすぼまった形' : 'ひし形'}）` : '')]);
export const caseOptions = (id, hide) => [...new Set(CASES.map((c) => c.name.split(' ')[0]))].map((m) => `<optgroup label="${m}">${CASES.filter((c) => c.name.split(' ')[0] === m && (c.id === id || !hide.has(c.id === CASES[0].id ? 'caseAU' : c.id))).map((c) => `<option value="${c.id}" ${c.id === id ? 'selected' : ''}>${c.title.replace(' ケース', '')}</option>`).join('')}</optgroup>`).join('');

// 3D モデル用: 扉・ケースの箱と穴（x = 横・先端が 0、y = 厚み方向・外側が −、z = 高さ・ハンドル中心が 0）
//   q = { T 扉の厚み, bs バックセット, side 'R'|'L'（外から見て先端が右・左）, dims, door }
export function caseBoxes(q) {
  const { T, bs, dims: d } = q, g = q.side === 'L' ? -1 : 1, c = 0.5, C = caseBy(q.cid), u = C.upper, use = new Map(caseFields(C));
  // 円筒錠（UH・US・ULW）は、ケースが軸の手前で終わるので「ケースの奥」が負の値になる。先端からケースの奥までが残っていればよい
  for (const [k, v] of Object.entries({ ...d, T, bs })) if (!(v > 0) && k !== 'back' && (k === 'T' || k === 'bs' || (use.has(k) && k !== 'pitch'))) throw new Error(`${use.get(k) || (k === 'T' ? '扉の厚み' : 'バックセット')}は 0 より大きい値にしてください`);
  if (!(bs + d.back > d.frontT)) throw new Error(`${use.get('back')}が小さすぎます（扉の先端から ${bs + d.back} mm で、フロントの厚み ${d.frontT} より奥にしてください）`);
  if (Math.max(d.thick, u ? u.t : 0) + 2 * c >= T || d.frontW > T) throw new Error(`扉の厚み ${T} に、ケース（厚み ${Math.max(d.thick, u ? u.t : 0)}・フロント幅 ${d.frontW}）が収まりません`);
  const box = (x0, x1, y0, y1, z0, z1) => { const a = [x0 * g, x1 * g].sort((p, r) => p - r); return [[a[0], y0, z0], [a[1], y1, z1]]; };
  const h = T / 2, t = d.thick / 2, w = d.frontW / 2, x = -bs * g, cy = hasCyl(C) && caseCyl(d, bs);
  const bore = (z, dia, y, side) => ({ x, z, d: dia, y0: side === 'in' ? 0 : -y, y1: side === 'out' ? 0 : y });   // side: 片側だけの穴は扉の中心まで
  const pocket = (z0, z1, k) => box(-(bs + d.back + c), 1, -k / 2 - c, k / 2 + c, z0 - c, z1 + c), recess = (z0, z1) => box(-d.frontT, 1, -w, w, z0, z1);
  const doorBores = [], doorBoxes = [], ys = [-d.bottom, -d.frontBottom, d.top, d.frontTop, ...(u ? [u.f1] : [])];
  if (hasCyl(C)) doorBores.push(bore(d.pitch, d.cylD, h + 1));
  if (hasLev(C)) doorBores.push({ ...bore(0, d.levD, h + 1, C.lev && C.lev.side), chain: levChain(q.cid, d, x, 0) });
  for (const e of extOf(C, d, bs, !q.rev)) {
    const y = [e.side === 'in' ? 0 : -h - 1, e.side === 'out' ? 0 : h + 1]; ys.push(e.y - (e.d || 0) / 2, e.y + (e.box ? e.box[1] : (e.d || 0) / 2));
    if (e.box) doorBoxes.push([[x + e.dx * g - e.box[0] / 2, y[0], e.y], [x + e.dx * g + e.box[0] / 2, y[1], e.y + e.box[1]]]);
    else doorBores.push({ x: x + e.dx * g, z: e.y, d: e.d, y0: y[0], y1: y[1], chain: extLoop(e, x) });
  }
  return {
    door: box(-(bs + d.back + 65), 0, -h, h, Math.min(...ys) - 60, Math.max(...ys) + 60),
    pocket: pocket(-d.bottom, d.top, d.thick), recess: recess(-d.frontBottom, d.frontTop), doorBores, doorBoxes: [...(u ? [pocket(u.y0, u.y1, u.t), recess(u.f0, u.f1)] : []), ...doorBoxes],
    case: box(-(bs + d.back), -d.frontT, -t, t, -d.bottom, d.top), front: box(-d.frontT, 0, -w, w, -d.frontBottom, d.frontTop),
    caseBores: cy ? [bore(d.pitch, cy, t + 1)] : [], spindle: hasLev(C) && box(-bs - 4, -bs + 4, -t - 1, t + 1, -4, 4),
    upper: u && { case: box(-(bs + d.back), -d.frontT, -u.t / 2, u.t / 2, u.y0, u.y1), front: box(-d.frontT, 0, -w, w, u.f0, u.f1) },
  };
}
