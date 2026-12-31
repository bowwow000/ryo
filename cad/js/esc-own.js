// ============================================================
// 自作エスカッション: 前の錠の穴を隠して、新しい錠の穴を開けた長方形の板を作る（「おすすめ」の「自作する」）
// ============================================================
// v = { W, H, ax 左の辺→新しい錠の軸, ay 下の辺→いちばん下の軸, ds 軸ごとの穴の径, tap 上下のねじ穴も, seat 座の径, r 角 R, sc ビスあり, edge ビスの辺からの距離, nx・ny ビスの横・縦の数, mid 縦 3 本のときの中段の高さ（下の辺から。null = 自動）,
//   off[i] = 軸 i の穴を開けない, ex = 追加の穴 [{ t: 'circle', d } か { t: 'rect', w, h, r }、dx・dy = いちばん下の軸から穴の中心まで], ord = 発注の内容 }
const ownOn = (neu, v) => neu.q.main.filter((_, i) => !(v.off || [])[i]);   // 板に穴を開ける軸
const ownEx = (v) => v.ex || [];
// 追加の穴の端までの幅の半分
const exHalf = (h) => (h.t === 'rect' ? [h.w / 2, h.h / 2] : [h.d / 2, h.d / 2]);
// 追加の穴のふちから、点までの距離（中は負）
function exDist(h, x, y) {
  if (h.t !== 'rect') return Math.hypot(x - h.dx, y - h.dy) - h.d / 2;
  const a = Math.abs(x - h.dx) - h.w / 2, b = Math.abs(y - h.dy) - h.h / 2;
  return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0);
}
const exGap = (a, b) => {
  if (b.t !== 'rect') return exDist(a, b.dx, b.dy) - b.d / 2; if (a.t !== 'rect') return exDist(b, a.dx, a.dy) - a.d / 2;
  const x = Math.abs(a.dx - b.dx) - (a.w + b.w) / 2, y = Math.abs(a.dy - b.dy) - (a.h + b.h) / 2; return Math.hypot(Math.max(x, 0), Math.max(y, 0)) + Math.min(Math.max(x, y), 0);
};
// 扉だけに開ける穴（TK5LT など）を、追加の穴の形にする
const doorHoles = (neu) => (neu.q.holes || []).filter((h) => h.rect || h.d).map((h, i) => { const b = { door: i, dx: h.dx || 0, dy: neu.y - ownLow(neu) + h.y }; return h.rect ? { ...b, t: 'rect', w: h.rect.w, h: h.rect.h, r: h.rect.r || 0, dy: b.dy + h.rect.h / 2 } : { ...b, t: 'circle', d: h.d }; });
const ORD_MAT = ['ステンレス ヘアーライン', 'ステンレス 鏡面', 'アルミ', '真鍮', 'スチール'];
let ownOrdLast = { mat: ORD_MAT[0], t: 1.5, dir: '縦' };   // 材質・厚み・向きは、次に作る板にも引き継ぐ
const ownOrd = () => ({ ...ownOrdLast, qty: 1, site: doc.sheet?.fields?.title || '', due: '' });
const ordLines = (o) => [`材質：${o.mat || '（未定）'}${/ヘアーライン/.test(o.mat) ? `（${o.dir}目）` : ''}　板厚：${fmtNum(o.t)}t　数量：${o.qty} 枚`, ...(o.site ? ['現場名：' + o.site] : []), ...(o.due ? ['希望納期：' + o.due] : [])];
const ownLow = (neu) => neu.y + Math.min(...neu.q.main.map((m) => m.y));
// ビスは板のまわりに並べる（四隅の間を等間隔に。横 1 列は左右の中央）。上の段から順に
function ownScrews(v) {
  if (!v.sc) return [];
  const nx = v.nx || 2, ny = v.ny || 2, e = v.edge, xs = nx === 1 ? [v.W / 2] : Array.from({ length: nx }, (_, i) => e + (v.W - 2 * e) * i / (nx - 1)), ys = Array.from({ length: ny }, (_, i) => v.H - e - (v.H - 2 * e) * i / (ny - 1));
  if (ny === 3 && v.midY !== undefined) ys[1] = v.midY;
  return ys.flatMap((y, j) => xs.filter((_, i) => j === 0 || j === ny - 1 || i === 0 || i === nx - 1).map((x) => [x, y]));
}
// 縦 3 本の中段の高さ: 数字を入れてあればそこ、なければ上下の中央。扉の穴か座に近いときは、いちばん近い空いた所へずらす
function ownMid(v, old, neu) {
  const half = v.H / 2; if (v.mid != null) return v.mid; if (v.ny !== 3 || !v.sc || !(v.H > 0)) return half;
  const base = ownScrewHits({ ...v, midY: -9999 }, old, neu), ok = (y) => ownScrewHits({ ...v, midY: y }, old, neu) === base;
  for (let d = 0; d <= half - v.edge - 15; d++) for (const y of d ? [half + d, half - d] : [half]) if (ok(y)) return y;
  return half;
}
const ownTip = (old, neu) => { const dir = Math.sign(neu.x - neu.tip) || 1; return { dir, tip: dir > 0 ? Math.max(neu.tip, old.tip) : Math.min(neu.tip, old.tip) }; };
const ownGap = (v, old, neu) => { const { dir, tip } = ownTip(old, neu), x0 = neu.x - v.ax; return dir > 0 ? x0 - tip : tip - x0 - v.W; };
const ownAxisName = (m) => (m.label ? m.label.replace(/（.*/, '') : 'シリンダー');
// 座（ハンドル・ノブの丸座）が載る軸。シリンダーは穴のまわりだけ
const ownSeatAxes = (neu, v) => ownOn(neu, v).filter((m) => /ハンドル|ノブ/.test(m.label || '')).map((m) => ({ x: neu.x + (m.dx || 0), y: neu.y + m.y, r: v.seat / 2, m }));
const ownSeats = (neu, v) => ownSeatAxes(neu, v).flatMap((s) => (neu.q.seatPill ? pillSeat(neu.q, s.x, s.y).map((d) => ({ ...d, m: s.m })) : [s]));
// 画面に点線で描く座の形。h = 縦に伸びる長さ（丸座は 0。y は下の丸みの芯）
const ownSeatRings = (neu, v) => ownSeatAxes(neu, v).map((s) => { const p = neu.q.seatPill; return p ? { x: s.x, y: s.y - p.dn + p.w / 2, r: p.w / 2, h: p.up + p.dn - p.w } : { ...s, h: 0 }; });
function ownHoles(old, neu, v) {
  const at = (l, ms) => ms.flatMap((m) => lockDiscs(m, l.x, l.y + m.y));
  return { oldD: at(old, [...old.q.main, ...(old.q.holes || [])]), newD: at(neu, ownOn(neu, v)) };
}
// ちょうどよい大きさ: 穴のまわりに 8 mm、座のまわりに 3 mm。軸を左右の中央に置き、扉の先端に近すぎるときだけ片側を詰める
function ownAuto(old, neu, keep = {}) {
  const v = { r: 5, sc: true, nx: 2, ny: 2, mid: null, edge: 10, seat: neu.q.seat ?? 62, tap: false, ds: neu.q.main.map((m) => m.d || 0), off: neu.q.main.map(() => false), ex: [], ord: ownOrd(), ...keep }, { dir, tip } = ownTip(old, neu), { oldD, newD } = ownHoles(old, neu, v);
  const ds = [...[...oldD, ...newD].map((d) => ({ x: d.x, y: d.y, r: d.r + 8 })), ...ownSeats(neu, v).map((s) => ({ ...s, r: s.r + 3 })), ...ownEx(v).filter((h) => Number.isFinite(h.dx + h.dy + exHalf(h)[0] + exHalf(h)[1])).flatMap((h) => [-1, 1].map((k) => ({ x: neu.x + h.dx + k * exHalf(h)[0], y: ownLow(neu) + h.dy + k * exHalf(h)[1], r: 8 })))], up5 = (x) => Math.ceil(x / 5 - 1e-6) * 5;
  const u = (d) => (d.x - neu.x) * dir, far = Math.max(...ds.map((d) => u(d) + d.r)), half = Math.max(far, ...ds.map((d) => d.r - u(d))), room = (neu.x - tip) * dir - 5;   // room = 先端の側に取れる幅
  v.W = up5(half * 2); let side = v.W / 2;
  if (side > room) { side = Math.max(5, Math.floor(room * 2) / 2); v.W = up5(side + far); }
  v.ax = dir > 0 ? side : v.W - side;
  const lo = Math.min(...ds.map((d) => d.y - d.r)), hi = Math.max(...ds.map((d) => d.y + d.r)), low = ownLow(neu);
  v.H = up5(hi - lo);
  for (let i = 0; ; i++) {   // ビスが穴や座にかかる間は、上下にのばす
    v.ay = Math.round((low - (hi + lo) / 2 + v.H / 2) * 2) / 2;
    if (i >= 20 || !ownScrewHits({ ...v, ny: 2 }, old, neu)) return v;   // 大きさは上下の段だけで決める
    v.H += 5;
  }
}
const ownScrewHits = (v, old, neu) => {
  const { oldD, newD } = ownHoles(old, neu, v), x0 = neu.x - v.ax, y0 = ownLow(neu) - v.ay;
  return ownScrews(v).filter(([x, y]) => [...oldD, ...newD, ...ownSeats(neu, v)].some((d) => Math.hypot(x0 + x - d.x, y0 + y - d.y) < d.r + 5) || ownEx(v).some((h) => exDist(h, x - v.ax, y - v.ay) < 5)).length;
};
let ownNo = 0;   // 形の控え（templateShapes・plateShape）が前の寸法のものを返さないように、作るたびに別の id にして、前の控えは消す
function ownTemplate(v, old, neu) {
  for (const id of ['ownEsc' + ownNo, `ownEsc${ownNo}:plate`]) { tplPreviewCache.delete(id); plateCache.delete(id); }
  ownNo++;
  const y0 = v.ay - Math.min(...neu.q.main.map((m) => m.y)), features = neu.q.main.flatMap((m, i) => {
    if ((v.off || [])[i]) return [];
    const c = { x: v.ax + (m.dx || 0), y: y0 + m.y }, l = [];
    if (m.dia) l.push({ type: 'diamond', d: m.dia, r: 5, ...c });
    if (v.ds[i] > 0) l.push({ type: 'circle', d: v.ds[i], ...c });
    if (m.pair) l.push({ type: m.tap && v.tap ? 'quad' : 'pair', p: m.pair.p, d: m.pair.d, dy: v.ds[i] / 2 + 8, ...c });
    if (m.vpair) for (const k of [m.vpair.up, -m.vpair.dn]) l.push({ type: 'circle', d: m.vpair.d, x: c.x, y: c.y + k });
    if (m.eye) l.push({ type: 'eye', ...m.eye, ...c });
    return l;
  }).concat(ownEx(v).map((h) => ({ x: v.ax + h.dx, y: v.ay + h.dy, ...(h.t === 'rect' ? { type: 'rect', w: h.w, h: h.h, r: h.r } : { type: 'circle', d: h.d }) })));
  const name = `自作エスカッション ${old.short}→${neu.short}`;
  return { id: 'ownEsc' + ownNo, kind: 'エスカッション', name, layer: name, outline: { type: 'rect', W: v.W, H: v.H }, cornerR: v.r, features, screws: v.sc, screwPos: v.sc ? ownScrews(v) : undefined,
    notes: [`${fmtNum(v.W)}×${fmtNum(v.H)}、扉の先端まで ${fmtNum(ownGap(v, old, neu), 1)}`, ...(v.ord ? ordLines(v.ord) : [])] };
}
// 作れない・気をつける所。err があるときは図面に追加できない
function ownCheck(v, t, at, old, neu) {
  const err = [], care = [], ex = ownEx(v), on = (i) => !(v.off || [])[i], { oldD, newD } = ownHoles(old, neu, v), x1 = at.x + v.W, y1 = at.y + v.H;
  if (![v.W, v.H, v.ax, v.ay, v.seat, v.r, v.edge, ...v.ds].every(Number.isFinite) || v.W <= 0 || v.H <= 0 || v.r < 0 || v.ds.some((d, i) => on(i) && (d < 0 || (neu.q.main[i].d && !d))) || ex.some((h) => ![h.dx, h.dy, ...(h.t === 'rect' ? [h.w, h.h] : [h.d])].every(Number.isFinite) || Math.min(...exHalf(h)) <= 0 || (h.t === 'rect' && !(h.r >= 0)))) return { err: ['数字を正しく入れてください'], care };
  if (v.r * 2 >= Math.min(v.W, v.H)) err.push('角 R が板より大きい');
  if (v.sc && (v.edge < 3 || v.edge * 2 >= Math.min(v.W, v.H))) err.push('ビスの位置が板に合わない');
  if (v.sc && v.ny === 3 && !(v.midY > v.edge && v.midY < v.H - v.edge)) err.push('中段のビスが、上下のビスの間に入っていない');
  const sp = ownScrews(v); if (sp.some((a, i) => sp.some((b, j) => j > i && Math.hypot(a[0] - b[0], a[1] - b[1]) < 8))) err.push('ビスどうしが近すぎる');
  const cut = neu.q.main.flatMap((m, i) => !on(i) ? [] : lockDiscs({ ...m, d: v.ds[i] }, neu.x, neu.y + m.y).concat(m.tap && v.tap ? [-1, 1].map((k) => ({ x: neu.x, y: neu.y + m.y + k * m.tap / 2, r: m.pair.d / 2 })) : [])).filter((d) => d.r > 0);
  const inset = (d) => Math.min(d.x - d.r - at.x, x1 - d.x - d.r, d.y - d.r - at.y, y1 - d.y - d.r);
  if (cut.some((d) => inset(d) <= 0)) err.push('新しい錠の穴が板からはみ出す'); else if (cut.some((d) => inset(d) < 5)) care.push('穴から板の端までが 5 mm より狭い');
  const no = (i) => `追加の穴 ${i + 1}`;
  ex.forEach((h, i) => {
    const [a, b] = exHalf(h), e = Math.min(v.ax + h.dx - a, v.W - v.ax - h.dx - a, v.ay + h.dy - b, v.H - v.ay - h.dy - b);
    if (e <= 0) err.push(`${no(i)}が板からはみ出す`); else if (e < 5) care.push(`${no(i)}から板の端までが 5 mm より狭い`);
    if (h.t === 'rect' && h.r * 2 >= Math.min(h.w, h.h)) err.push(`${no(i)}の角 R が大きすぎる`);
    const g = Math.min(...cut.map((d) => exDist(h, d.x - neu.x, d.y - ownLow(neu)) - d.r), Infinity), j = ex.findIndex((o, k) => k < i && exGap(h, o) < 3);
    if (g < 3) care.push(`${no(i)}が、錠の穴と${g <= 0 ? '重なる' : '近すぎる'}`);
    if (j >= 0) care.push(`${no(i)}が、${no(j)}と${exGap(h, ex[j]) <= 0 ? '重なる' : '近すぎる'}`);
  });
  if (err.length) return { err, care };
  const S = plateShape(t);
  let bare = false, seen = false;
  const hid = [...ownSeats(neu, v), ...newD.map((d) => ({ ...d, r: d.r + 1 }))];
  for (const d of oldD) for (const k of d.r ? [1, 0.6, 0] : [0]) for (let i = 0; i < (k ? 48 : 1); i++) {
    const a = i * Math.PI / 24, p = { x: d.x + d.r * k * Math.cos(a), y: d.y + d.r * k * Math.sin(a) }, c = S.at({ x: p.x - at.x, y: p.y - at.y });
    if (c === 'out') bare = true; else if (c === 'hole' && !hid.some((h) => Math.hypot(p.x - h.x, p.y - h.y) <= h.r)) seen = true;
  }
  if (bare) care.unshift('前の錠の穴が板からはみ出して見える');
  if (seen) care.push('前の錠の穴が、板の穴から少し見える');
  if (ownGap(v, old, neu) < -0.01) care.unshift('板が扉の先端からはみ出す');
  if (ownSeats(neu, v).some((s) => inset(s) < 0)) care.push(`${neu.q.seatPill ? '小判座' : `座 φ${fmtNum(v.seat)}`} が板からはみ出す`);
  const n = ownScrewHits(v, old, neu); if (n) care.push(`ビス ${n} 本が、穴か座に近い`);
  const rest = doorHoles(neu).filter((d) => !ex.some((h) => h.door === d.door)).length;
  if (rest) care.push(`${neu.short} は扉だけに開ける穴がほかに ${rest} か所。板にも要るか確かめる`);
  if (ownOn(neu, v).some((m) => m.pill && m.d)) care.push('サムターン側は穴の形が違う（長穴）');
  return { err, care };
}
// 新しく足す穴の置き場所: 軸の上で、ほかの穴・座・ビスから離れた所（なければ板の中央）
function exSpot(h, v, old, neu) {
  const b = exHalf(h)[1], low = ownLow(neu), ds = [...ownHoles(old, neu, v).newD, ...ownSeats(neu, v)], half = v.H / 2;
  const ok = (y) => y - b >= 8 && y + b <= v.H - 8 && ds.every((d) => exDist({ ...h, dx: 0, dy: y - v.ay }, d.x - neu.x, d.y - low) - d.r >= 5) && ownEx(v).every((o) => exGap({ ...h, dx: 0, dy: y - v.ay }, o) >= 5) && ownScrews(v).every(([sx, sy]) => exDist({ ...h, dx: 0, dy: y - v.ay }, sx - v.ax, sy - v.ay) >= 5);
  let at = half; for (let d = 0; d <= half; d++) { const y = [half + d, half - d].find(ok); if (y !== undefined) { at = y; break; } }
  return { ...h, dx: 0, dy: Math.round((at - v.ay) * 2) / 2 };
}
// 入れた板の説明の文字が、ほかの説明と重なるときは、その下へ逃がす
function noteAway(made) {
  const box = (e) => { const p = PT(e.p), b = textLocalBox(e); return { x0: p.x + b.x0, x1: p.x + b.x1, y0: p.y + b.y0, y1: p.y + b.y1 }; };
  const rest = Object.values(doc.ents).filter((e) => e.type === 'text' && !made.includes(e.id) && layerById(e.layer)?.visible !== false).map(box);
  for (const e of made.map((id) => doc.ents[id])) if (e?.type === 'text') for (let i = 0; i <= rest.length; i++) {
    const b = box(e), hit = rest.filter((o) => b.x0 < o.x1 && o.x0 < b.x1 && b.y0 < o.y1 && o.y0 < b.y1); if (!hit.length) break;
    const p = PT(e.p), d = Math.min(...hit.map((o) => o.y0)) - 6 - b.y1; p.y += d; if (p.follow) p.fy += d;
  }
}
// 入力欄。cb() = 数字が変わったあと（仮表示の描き直し）
function ownForm(host, st, old, neu, cb) {
  const v = st.v, num = (k, label, val, min = 0) => `<label class="own-n"><span>${label}</span><input type="number" step="any" min="${min}" data-n="${k}" value="${fmtNum(val)}"></label>`;
  const low = neu.q.main.reduce((a, m) => (m.y < a.y ? m : a)), hasTap = ownOn(neu, v).some((m) => m.tap), ex = ownEx(v), rest = doorHoles(neu).filter((d) => !ex.some((h) => h.door === d.door)), o = v.ord, hair = /ヘアーライン/.test(o.mat), free = st.free || !ORD_MAT.includes(o.mat);
  const exn = (i, k, label, val, min = 0) => `<label>${label}<input type="number" step="any" ${min === '' ? '' : `min="${min}"`} data-x="${i},${k}" aria-label="追加の穴 ${i + 1} ${label}" value="${fmtNum(val)}"></label>`;
  st.fold ??= { ex: ex.length > 0, ord: false };
  host.innerHTML = `<div class="own-on"><span>開ける穴</span>${neu.q.main.map((m, i) => `<label><input type="checkbox" data-on="${i}" ${(v.off || [])[i] ? '' : 'checked'}>${escHtml(ownAxisName(m))}</label>`).join('')}</div>
    <div class="own-g">
    ${num('W', '幅', v.W)}${num('H', '高さ', v.H)}
    ${num('gap', '扉の先端まで', ownGap(v, old, neu), '')}${num('ay', `下端〜${escHtml(ownAxisName(low))}芯`, v.ay)}
    ${neu.q.main.map((m, i) => (m.d && !(v.off || [])[i] ? num('d' + i, `${escHtml(ownAxisName(m))} φ`, v.ds[i]) : '')).join('')}
    ${ownSeats(neu, v).length && !neu.q.seatPill ? num('seat', '座 φ（参考）', v.seat) : ''}${num('r', '角 R', v.r)}${num('edge', 'ビス 辺から', v.edge)}${v.sc && v.ny === 3 ? num('mid', 'ビス 中段の高さ', ownMid(v, old, neu)) : ''}</div>
    <label><input type="checkbox" data-c="sc" ${v.sc ? 'checked' : ''}>M4 皿ビス</label>
    <div class="own-k"><span>ビスの数</span>横 <select data-k="nx" aria-label="ビスの横の数">${[1, 2, 3, 4].map((n) => `<option ${n === v.nx ? 'selected' : ''}>${n}</option>`).join('')}</select> × 縦 <select data-k="ny" aria-label="ビスの縦の数">${[2, 3, 4, 5, 6].map((n) => `<option ${n === v.ny ? 'selected' : ''}>${n}</option>`).join('')}</select><b></b></div>
    ${hasTap ? `<label><input type="checkbox" data-c="tap" ${v.tap ? 'checked' : ''}>ハンドルの上下にもねじの穴を開ける</label>` : ''}
    <details class="own-ex" data-f="ex" ${st.fold.ex ? 'open' : ''}><summary>穴を追加${ex.length ? `（${ex.length} か所）` : ''}</summary>
      ${ex.map((h, i) => `<div class="own-h"><b>${i + 1}</b><div>${h.t === 'rect' ? `${exn(i, 'w', '幅', h.w)}${exn(i, 'h', '高さ', h.h)}${exn(i, 'r', '角 R', h.r)}` : exn(i, 'd', '丸 φ', h.d)}<br>${exn(i, 'x', '左の端から', v.ax + h.dx, '')}${exn(i, 'y', '下の端から', v.ay + h.dy, '')}</div><button data-del="${i}" title="この穴をやめる" aria-label="追加の穴 ${i + 1} をやめる">×</button></div>`).join('')}
      <div class="own-add"><button data-add="circle">＋ 丸穴</button><button data-add="rect">＋ 四角穴</button>${rest.length ? `<button data-add="door">扉の穴に合わせる（${rest.length}）</button>` : ''}</div>${ex.length ? '<div class="note">端からの寸法は、穴の中心までです。</div>' : ''}</details>
    <details class="own-ord" data-f="ord" ${st.fold.ord ? 'open' : ''}><summary>発注の内容</summary><div class="own-o">
      <span>材質</span><div><select data-o="mat" aria-label="材質">${ORD_MAT.map((m) => `<option ${!free && m === o.mat ? 'selected' : ''}>${m}</option>`).join('')}<option value="" ${free ? 'selected' : ''}>その他（入力）</option></select>${free ? `<input data-o="mat2" aria-label="その他の材質" placeholder="材質を入力" value="${escHtml(o.mat)}">` : ''}</div>
      ${hair ? `<span>ヘアーライン</span><div>${['縦', '横'].map((d) => `<label><input type="radio" name="own-dir" data-o="dir" value="${d}" ${o.dir === d ? 'checked' : ''}>${d}目</label>`).join('')}</div>` : ''}
      <span>厚み（t）</span><input type="number" step="any" min="0" data-o="t" aria-label="厚み" value="${fmtNum(o.t)}"><span>数量（枚）</span><input type="number" step="1" min="1" data-o="qty" aria-label="数量" value="${o.qty}">
      <span>現場名</span><input data-o="site" aria-label="現場名" value="${escHtml(o.site)}"><span>希望納期</span><input data-o="due" aria-label="希望納期" placeholder="例: 1/20 必着" value="${escHtml(o.due)}"></div>
      <div class="note">図面の説明の文字に入ります。</div></details>
    <div class="own-s"></div><button class="own-auto">自動の寸法に戻す</button>`;
  const show = (skip) => {
    v.midY = ownMid(v, old, neu); const mid = host.querySelector('[data-n="mid"]'); if (mid && skip !== 'mid') mid.value = fmtNum(v.midY);
    host.querySelectorAll('[data-k]').forEach((s) => { s.disabled = !v.sc; }); host.querySelector('.own-k b').textContent = v.sc ? `計 ${ownScrews(v).length} 本` : 'なし';
    const val = { W: v.W, H: v.H, gap: ownGap(v, old, neu), ay: v.ay };
    for (const k in val) if (k !== skip) host.querySelector(`[data-n="${k}"]`).value = fmtNum(val[k]);
    host.querySelector('[data-n="edge"]').disabled = !v.sc;
    st.t = ownTemplate(v, old, neu); st.at = { x: neu.x - v.ax, y: ownLow(neu) - v.ay }; st.res = ownCheck(v, st.t, st.at, old, neu);
    if (!(o.t > 0)) st.res.err.push('厚みを正しく入れてください'); if (!(o.qty >= 1 && Number.isInteger(o.qty))) st.res.err.push('数量を正しく入れてください');
    ownEx(v).forEach((h, i) => { for (const [k, x] of [['x', v.ax + h.dx], ['y', v.ay + h.dy]]) if (skip !== `${i},${k}` && Number.isFinite(x)) host.querySelector(`[data-x="${i},${k}"]`).value = fmtNum(x); });
    const { err, care } = st.res, s = host.querySelector('.own-s');
    s.innerHTML = [...err.map((x) => `<div class="bad">${escHtml(x)}</div>`), ...care.map((x) => `<div class="warn">${escHtml(x)}</div>`)].join('') || '<div class="ok">前の錠の穴は、板と座ですべて隠れます</div>';
    cb();
  };
  host.querySelectorAll('[data-n]').forEach((i) => i.addEventListener('input', () => {
    const k = i.dataset.n, x = i.value.trim() === '' ? NaN : +i.value, ok = Number.isFinite(x), { dir, tip } = ownTip(old, neu);
    if (ok && k === 'W') { v.ax += (x - v.W) / 2; v.W = x; }          // 幅・高さは、中央を変えずに両側へ
    else if (ok && k === 'H') { v.ay += (x - v.H) / 2; v.H = x; }
    else if (ok && k === 'gap') v.ax = dir > 0 ? neu.x - tip - x : neu.x - tip + x + v.W;
    else if (k[0] === 'd') v.ds[+k.slice(1)] = x;
    else if (ok) v[k] = x;
    if (!ok) { st.res = { err: ['数字を正しく入れてください'], care: [] }; host.querySelector('.own-s').innerHTML = '<div class="bad">数字を正しく入れてください</div>'; cb(); return; }
    show(k);
  }));
  const redo = () => ownForm(host, st, old, neu, cb);
  host.querySelectorAll('[data-f]').forEach((d) => d.addEventListener('toggle', () => { st.fold[d.dataset.f] = d.open; }));
  host.querySelectorAll('[data-on]').forEach((i) => i.addEventListener('change', () => { v.off[+i.dataset.on] = !i.checked; redo(); host.querySelector(`[data-on="${i.dataset.on}"]`).focus(); }));
  host.querySelectorAll('[data-x]').forEach((i) => i.addEventListener('input', () => {
    const [n, k] = i.dataset.x.split(','), h = v.ex[n], x = i.value.trim() === '' ? NaN : +i.value;
    if (k === 'x') h.dx = x - v.ax; else if (k === 'y') h.dy = x - v.ay; else h[k] = x;
    show(i.dataset.x);
  }));
  host.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => { v.ex.splice(+b.dataset.del, 1); redo(); }));
  host.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.add;
    if (k === 'door') v.ex.push(...rest); else v.ex.push(exSpot(k === 'rect' ? { t: 'rect', w: 30, h: 50, r: 3 } : { t: 'circle', d: 20 }, v, old, neu));
    st.fold.ex = true; redo();
  }));
  host.querySelectorAll('[data-o]').forEach((i) => i.addEventListener(i.matches('select, [type=radio]') ? 'change' : 'input', () => {
    const k = i.dataset.o;
    if (k === 'mat') { st.free = !i.value; o.mat = i.value; } else if (k === 'mat2') o.mat = i.value.trim(); else if (k === 't' || k === 'qty') o[k] = i.value.trim() === '' ? NaN : +i.value; else o[k] = i.value.trim();
    if (o.t > 0) ownOrdLast = { mat: o.mat || ORD_MAT[0], t: o.t, dir: o.dir };
    if (k === 'mat') { redo(); host.querySelector(st.free ? '[data-o="mat2"]' : '[data-o="mat"]').focus(); } else show();
  }));
  host.querySelectorAll('[data-c]').forEach((i) => i.addEventListener('change', () => { v[i.dataset.c] = i.checked; ownForm(host, st, old, neu, cb); }));
  host.querySelectorAll('[data-k]').forEach((i) => i.addEventListener('change', () => { v[i.dataset.k] = +i.value; v.mid = null; const k = i.dataset.k; ownForm(host, st, old, neu, cb); host.querySelector(`[data-k="${k}"]`).focus(); }));
  host.querySelector('.own-auto').addEventListener('click', () => { st.v = ownAuto(old, neu, { nx: v.nx, ny: v.ny, sc: v.sc, off: v.off, ex: v.ex, ord: v.ord }); ownForm(host, st, old, neu, cb); });
  show();
}
