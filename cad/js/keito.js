'use strict';
// ============================================================
// 系統図（電気錠・入退室管理などの、機器と配線の図）
//   図形として doc.ents に入れる。どれも点だけを持ち、線や文字は描くたびに作る（記号を動かすと配線も付いてくる）
//     sym   : { p, k(形), t(記号の文字), n(名前), m(品番など), lb(図に出す文字), at(文字の位置 u/d/l/r), old(点線), nl(凡例に出さない) }  p = 中心
//     wire  : { a, b, sa, sb(記号につないだ端), w(配線種の id), rt(通り方 hh/vv/hv/vh。なし = 自動), m(折れる位置。a からの mm), to(行き先の文字), arw(先の矢印) }
//     legend: { p(左上), wd(幅。紙の mm) }  中身は、図にある記号と配線種から自動で作る
//     room  : 部屋・階の囲み { ps(中の記号の点), n(名前), fr(枠で囲む) }  大きさは中の記号に合わせて毎回決める
//   doc.ktc = 配線種 [{ id, n(名前), sl(斜線の数), tx(線に付ける文字), note }]（なければ KT_CABLES）
//   大きさは紙の上の mm。図枠の縮尺が 1/N なら N 倍で描く
// ============================================================
const KT_TYPES = new Set(['sym', 'wire', 'legend', 'room']);
const isKt = (e) => !!e && KT_TYPES.has(e.type);
const ktZ = () => (doc.sheet && doc.sheet.scale > 0 ? doc.sheet.scale : 1);

const KT_CABLES = [
  { id: 'c1', n: 'CPEV0.9-3P', sl: 3, tx: '' }, { id: 'c2', n: 'CPEVS0.9-2P', sl: 2, tx: 'S' }, { id: 'c3', n: 'CPEVS0.9-3P', sl: 3, tx: 'S' },
  { id: 'c4', n: 'HP1.2-2C', sl: 0, tx: 'HP' }, { id: 'c5', n: 'CAT5e相当', sl: 1, tx: '' },
];
const ktCables = () => (Array.isArray(doc.ktc) ? doc.ktc : KT_CABLES);
const ktCable = (id) => ktCables().find((c) => c.id === id) || null;

// 形: w × h と中の線（中心から。紙の mm）。num = 文字の場所 [x, y, そろえ]
const KT_SHAPES = {
  box: { label: '四角', w: 10, h: 10, ln: [] },
  x: { label: '盤（×）', w: 20, h: 10, ln: [[-10, -5, 10, 5], [-10, 5, 10, -5]], num: [0, -4.3, 'c'] },
  s: { label: '盤（斜線）', w: 20, h: 10, ln: [[-10, -5, 10, 5]], num: [9.2, -4.2, 'r'] },
  v: { label: '盤（V）', w: 20, h: 10, ln: [[-10, 5, 0, -5], [0, -5, 10, 5]], num: [9.4, -4.2, 'r'] },
  sv: { label: '盤（浅いV）', w: 20, h: 10, ln: [[-10, 5, 0, 0], [0, 0, 10, 5]], num: [0, -4, 'c'] },
  a: { label: '盤（山）', w: 20, h: 10, ln: [[-10, -5, 0, 5], [0, 5, 10, -5]], num: [0, -4, 'c'] },
  sa: { label: '盤（低い山）', w: 20, h: 10, ln: [[-10, -5, 0, 0], [0, 0, 10, -5]], num: [0, 1.2, 'c'] },
  h: { label: '盤（ひし形）', w: 20, h: 10, ln: [[0, 5, -10, 0], [-10, 0, 0, -5], [0, -5, 10, 0], [10, 0, 0, 5]], num: [0, -1, 'c'] },
  hub: { label: 'HUB', w: 20, h: 7, ln: [[-8, -2, -8, 0], [-8, 0, -5, 0], [-5, 0, -5, -2], [-5, -2, -8, -2], [-4, -2, -4, 0], [-4, 0, -1, 0], [-1, 0, -1, -2], [-1, -2, -4, -2], [0, -2, 0, 0], [0, 0, 3, 0], [3, 0, 3, -2], [3, -2, 0, -2], [4, -2, 4, 0], [4, 0, 7, 0], [7, 0, 7, -2], [7, -2, 4, -2]], num: [9, 0.9, 'r'] },
  pc: { label: 'パソコン', w: 18, h: 13, open: true, ln: [[-6.5, 6.5, 6.5, 6.5], [6.5, 6.5, 6.5, -3], [6.5, -3, -6.5, -3], [-6.5, -3, -6.5, 6.5], [-5.3, 5.3, 5.3, 5.3], [5.3, 5.3, 5.3, -1.8], [5.3, -1.8, -5.3, -1.8], [-5.3, -1.8, -5.3, 5.3], [-6.5, -3, -9, -6.5], [-9, -6.5, 9, -6.5], [9, -6.5, 6.5, -3]], num: [0, 0.8, 'c'] },
};
const KT_SYMS = [
  { group: '盤・装置', items: [['v', '1', '電気錠制御盤'], ['s', '02', '出入管理装置'], ['x', '', '集中管理装置'], ['sv', '', 'KHB'], ['a', '', 'センサー制御装置'], ['sa', '', 'その他の制御装置'], ['h', '', 'ホストコンピュータ'], ['hub', '', 'HUB'], ['pc', '', 'パソコン']] },
  { group: '扉まわり', items: [['box', 'E', '電気錠'], ['box', 'A', '自動扉'], ['box', 'S', '操作表示器'], ['box', 'B', '操作子器'], ['box', 'PS', 'センサー'], ['box', 'IP', 'インターホン']] },
  { group: 'リーダー', items: [['box', 'CR', 'カードリーダー'], ['box', 'R', 'テンキーカードリーダー'], ['box', 'T', 'テンキーリーダー'], ['box', 'TC', 'テンキーコントローラー'], ['box', 'C', '磁気カードリーダー'], ['box', 'CT', 'テンキー付き磁気カードリーダー'], ['box', 'X', '非接触カードリーダー'], ['box', 'XT', 'テンキー付き非接触カードリーダー'], ['box', 'M', 'マイフェアカードリーダー'], ['box', 'MT', 'テンキー付きマイフェアカードリーダー'], ['box', 'F', '指紋リーダー'], ['box', 'FT', 'テンキー付き指紋リーダー'], ['box', 'N', 'ノンタッチリーダー'], ['box', '3', 'スリーキー'], ['box', 'T3', 'T-3820']] },
  { group: 'その他', items: [['box', 'ELV', 'エレベーター'], ['box', 'TB', '宅配ボックス'], ['box', 'TB/IF', '宅配ボックス（IF）'], ['box', 'P', 'プリンター'], ['box', 'KS', 'コンバーター'], ['box', '?', '（自由に決める）']] },
].map((g) => ({ ...g, items: g.items.map(([k, t, n]) => ({ k, t, n, m: '', ...(k === 'hub' || k === 'pc' ? { nl: true } : {}) })) }));   // HUB とパソコンは見れば分かるので、凡例には出さない
const ktShape = (e) => KT_SHAPES[e.k] || KT_SHAPES.box;
const ktAt = (e) => e.at || (e.k === 'box' ? 'd' : 'u');   // 図に出す文字の位置。四角は上に配線が出ることが多いので下
const ktKey = (e) => JSON.stringify([e.k, e.t || '', e.n || '', e.m || '', !!e.old]);
const ktLines = (s) => String(s || '').split('\n').filter((x) => x.trim());

// ---------- 配線の通り道 ----------
const ktFlip = (p) => ({ x: p.y, y: p.x });
// A・B = { x, y, w, h（半分の大きさ） }。oa・ob = 出口のずれ、sh = [A 側, B 側] 自動のときに折れる位置をずらす量。戻り値 { pts, sa, sb（出る辺） }
function ktPath(A, B, rt, m, oa = 0, ob = 0, sh = [0, 0]) {
  if (rt === 'vv' || rt === 'vh') {
    const f = (r) => ({ x: r.y, y: r.x, w: r.h, h: r.w }), r = ktPath(f(A), f(B), rt === 'vv' ? 'hh' : 'hv', m, oa, ob, sh), S = { l: 'd', r: 'u', d: 'l', u: 'r' };
    return { pts: r.pts.map(ktFlip), sa: S[r.sa], sb: S[r.sb], bend: r.bend };
  }
  const out = (R, right, y) => ({ x: R.x + (right ? R.w : -R.w), y });
  if (rt === 'hv') {
    const right = B.x >= A.x, up = B.y >= A.y, c = { x: B.x + ob, y: A.y + oa };
    return { pts: [out(A, right, c.y), c, { x: c.x, y: B.y + (up ? -B.h : B.h) }], sa: right ? 'r' : 'l', sb: up ? 'd' : 'u' };
  }
  const right = B.x >= A.x, gap = right ? (B.x - B.w) - (A.x + A.w) : (A.x - A.w) - (B.x + B.w), z = ktZ(), flat = Math.abs(A.y - B.y) < 0.02 * z;
  if (flat && gap > 0) return { pts: [out(A, right, A.y + oa), out(B, !right, A.y + oa)], sa: right ? 'r' : 'l', sb: right ? 'l' : 'r' };
  let X = Number.isFinite(m) ? A.x + m : gap > 2 * z ? (right ? A.x + A.w + gap / 2 : A.x - A.w - gap / 2) + (right ? 1 : -1) * Math.max(-gap / 2, Math.min(gap / 2, sh[1] - sh[0])) : Math.max(A.x + A.w, B.x + B.w) + 6 * z + Math.max(...sh);
  for (let i = 0; i < 2; i++) for (const R of [A, B]) if (Math.abs(X - R.x) < R.w + 2 * z) X = X >= R.x ? R.x + R.w + 2 * z : R.x - R.w - 2 * z;
  const ra = X >= A.x, rb = X >= B.x, ya = A.y + oa, yb = B.y + ob;
  return { pts: [out(A, ra, ya), { x: X, y: ya }, { x: X, y: yb }, out(B, rb, yb)], sa: ra ? 'r' : 'l', sb: rb ? 'r' : 'l', bend: true };
}
function ktAuto(A, B, free) {
  const dx = Math.abs(A.x - B.x), dy = Math.abs(A.y - B.y), e = 0.02 * ktZ();
  if (dy < e) return 'hh'; if (dx < e) return 'vv';
  return free ? 'vh' : dx - A.w - B.w >= dy - A.h - B.h ? 'hh' : 'vv';
}
let _kt = { sig: '', map: new Map() };
const ktSymAt = () => { const m = new Map(); for (const id in doc.ents) { const e = doc.ents[id]; if (e.type === 'sym') m.set(e.p, e); } return m; };
// 全部の配線の通り道 { 配線の id: { pts, rt, ... } }。同じ辺から出る線は少しずつ離す
function ktRoutes() {
  const z = ktZ(), wires = [], at = ktSymAt(); let sig = z + '|';
  for (const [p, s] of at) { const q = doc.pts[p]; if (q) sig += p + s.k + q.x + ',' + q.y + ';'; }
  for (const id in doc.ents) { const e = doc.ents[id]; if (e.type !== 'wire' || !doc.pts[e.a] || !doc.pts[e.b]) continue; wires.push(e); const b = doc.pts[e.b]; sig += `${id}:${e.a}>${e.b},${e.sb ? '' : b.x + ',' + b.y},${e.rt || ''},${e.m ?? ''};`; }
  if (sig === _kt.sig) return _kt.map;
  const rect = (p) => { const s = at.get(p), q = doc.pts[p], S = s && ktShape(s); return { x: q.x, y: q.y, w: S ? S.w / 2 * z : 0, h: S ? S.h / 2 * z : 0 }; };
  const L = wires.map((e) => { const A = rect(e.a), B = rect(e.b), rt = e.rt || ktAuto(A, B, !e.sb); return { e, A, B, rt, ...ktPath(A, B, rt, e.m) }; });
  const side = new Map(), add = (p, s, r, end) => { const k = p + s; if (!side.has(k)) side.set(k, []); side.get(k).push({ r, end }); };
  for (const r of L) { add(r.e.a, r.sa, r, 'a'); if (r.e.sb) add(r.e.b, r.sb, r, 'b'); }
  for (const [k, l] of side) {
    if (l.length < 2) continue;
    const s = k.slice(-1), lr = s === 'l' || s === 'r', far = (o) => { const R = o.end === 'a' ? o.r.B : o.r.A; return lr ? R.y : R.x; }, me = l[0].end === 'a' ? l[0].r.A : l[0].r.B, c = lr ? me.y : me.x;
    const straight = (o) => o.r.pts.length === 2, back = (o) => o.r.bend && o.r.sa === o.r.sb, v = (o) => (straight(o) ? c : back(o) ? 2 * c - far(o) : far(o));   // 折り返す線は、遠くへ行くほど外側
    l.sort((p, q) => v(p) - v(q) || (p.r.e.id < q.r.e.id ? -1 : 1));
    const st = l.map((o, i) => (straight(o) ? i : -1)).filter((i) => i >= 0), mid = st.length ? (st[0] + st[st.length - 1]) / 2 : (l.length - 1) / 2;
    const half = (lr ? me.h : me.w) - z, reach = Math.max(mid, l.length - 1 - mid), g = Math.min(3 * z, half / Math.max(reach, 0.5));
    l.forEach((o, i) => { const f = (i - mid) * g; if (o.end === 'a' || !straight(o)) o.r[o.end === 'a' ? 'oa' : 'ob'] = f; });
    for (const up of [true, false]) l.filter((o) => !straight(o) && far(o) > c === up).sort((p, q) => Math.abs(far(p) - c) - Math.abs(far(q) - c)).forEach((o, i) => { (o.r.sh ||= [0, 0])[o.end === 'a' ? 0 : 1] = i * 3 * z; });
  }
  const map = new Map();
  for (const r of L) map.set(r.e.id, { ...ktPath(r.A, r.B, r.rt, r.e.m, r.oa || 0, r.ob || 0, r.sh), rt: r.rt, A: r.A });
  _kt = { sig, map }; return map;
}

// ---------- 描く部品（図面の座標）{ lines: [[a, b]], tris, dots, dash, texts: [{ x, y(文字の下), s, h, al: l/c/r }] } ----------
const ktEmpty = () => ({ lines: [], tris: [], dots: [], texts: [], dash: false });
function ktSymParts(e, c, z, o = ktEmpty()) {
  const S = ktShape(e), P = (x, y) => ({ x: c.x + x * z, y: c.y + y * z }), w = S.w / 2, h = S.h / 2;
  if (!S.open) for (const [a, b, d, f] of [[-w, -h, w, -h], [w, -h, w, h], [w, h, -w, h], [-w, h, -w, -h]]) o.lines.push([P(a, b), P(d, f)]);
  for (const [a, b, d, f] of S.ln) o.lines.push([P(a, b), P(d, f)]);
  if (e.t) {
    if (S.num) { const p = P(S.num[0], S.num[1]); o.texts.push({ ...p, s: e.t, h: 2.6 * z, al: S.num[2] }); } else {
      const l = e.t.split('/'), th = Math.min(4, 8.4 / Math.max(0.1, ...l.map(textWidth)), 7 / (l.length * 1.25)); l.forEach((s, i) => o.texts.push({ ...P(0, ((l.length - 1) / 2 - i) * th * 1.25 - th * 0.37), s, h: th * z, al: 'c' }));
    }
  }
  const lb = ktLines(e.lb), H = 3, G0 = 1.45;
  lb.forEach((s, i) => {
    const at = ktAt(e), y = at === 'u' ? h + 1.5 + (lb.length - 1 - i) * H * G0 : at === 'd' ? -h - 1.2 - H - i * H * G0 : ((lb.length - 1) / 2 - i) * H * G0 - H * 0.37;
    o.texts.push({ ...P(at === 'l' ? -w - 1.8 : at === 'r' ? w + 1.8 : 0, y), s, h: H * z, al: at === 'l' ? 'r' : at === 'r' ? 'l' : 'c' });
  });
  o.dash = !!e.old; return o;
}
// 配線種の印: 線分 a-b の真ん中に、斜線と文字
function ktMark(o, a, b, cab, z) {
  if (!cab) return;
  const u = G.norm(G.sub(b, a)), M = G.mid(a, b), flat = Math.abs(u.x) >= Math.abs(u.y), d = flat ? { x: 0.65, y: 1.25 } : { x: 1.25, y: 0.65 }, n = Math.max(0, Math.min(6, cab.sl | 0));
  for (let i = 0; i < n; i++) { const c = G.add(M, G.mul(flat ? { x: 1, y: 0 } : { x: 0, y: 1 }, (i - (n - 1) / 2) * 1.2 * z)); o.lines.push([G.sub(c, G.mul(d, z)), G.add(c, G.mul(d, z))]); }
  if (cab.tx) o.texts.push(flat ? { x: M.x, y: M.y + (n ? 1.7 : 0.8) * z, s: cab.tx, h: 2.4 * z, al: 'c' } : { x: M.x + (n ? 1.8 : 0.9) * z, y: M.y - 0.9 * z, s: cab.tx, h: 2.4 * z, al: 'l' });
}
function ktWireParts(e, R, z) {
  const o = ktEmpty(), p = R.pts; let best = 0, bl = -1;
  for (let i = 0; i + 1 < p.length; i++) { const d = G.dist(p[i], p[i + 1]); if (d > 1e-9) o.lines.push([p[i], p[i + 1]]); if (d > bl + 1e-6) { bl = d; best = i; } }
  if (bl > 0) ktMark(o, p[best], p[best + 1], ktCable(e.w), z);
  if (!e.sb) {
    let i = p.length - 2; while (i > 0 && G.dist(p[i], p[i + 1]) < 1e-9) i--;
    const E = p[p.length - 1], u = G.norm(G.sub(E, p[i])), l = ktLines(e.to), H = 3, flat = Math.abs(u.x) >= Math.abs(u.y);
    if (e.arw) { const m = endMarks(E, u, 'arrow', 2.6 * z); o.lines.push(...m.lines); o.tris.push(...m.tris); o.dots.push(...m.dots); }
    const over = flat && i > 0 && e.arw;   // 曲がった先の矢印は、となりと重ならないように文字を上に
    l.forEach((s, k) => {
      const up = l.length - 1 - k;
      if (over) o.texts.push({ x: E.x, y: E.y + (1.7 + up * H * 1.45) * z, s, h: H * z, al: 'c' });
      else if (flat) o.texts.push({ x: E.x + Math.sign(u.x) * 1.5 * z, y: E.y + ((l.length - 1) / 2 - k) * H * 1.45 * z - H * 0.37 * z, s, h: H * z, al: u.x > 0 ? 'l' : 'r' });
      else o.texts.push({ x: E.x, y: E.y + (u.y > 0 ? 1.5 + up * H * 1.45 : -1.2 - H - k * H * 1.45) * z, s, h: H * z, al: 'c' });
    });
  }
  return o;
}
// 凡例に出すもの（見えているレイヤーの記号・配線種を、置いた順に 1 つずつ）
function ktUsed(leg) {
  const s = new Map(), w = new Set();
  for (const id in doc.ents) { const e = doc.ents[id]; if (!isKt(e) || !entVisible(e)) continue; if (e.type === 'sym') { if (leg && e.nl) continue; const k = ktKey(e); if (!s.has(k)) s.set(k, e); } else if (e.type === 'wire' && ktCable(e.w)) w.add(e.w); }
  return { syms: [...s.values()], cables: ktCables().filter((c) => w.has(c.id)) };
}
const KT_LEG_W = 180;
function ktLegendParts(e, p, z) {
  const o = ktEmpty(), W = e.wd > 0 ? e.wd : KT_LEG_W, P = (x, y) => ({ x: p.x + x * z, y: p.y - y * z }), T = 2.6, R = 3.8, { syms, cables } = ktUsed(true); let y = 0;
  const row = (title, cells) => {
    if (!cells.length) return;
    o.texts.push({ ...P(1, y + 5), s: title, h: 3 * z, al: 'l' }); let x = 6, n = 0; y += 7;
    for (const c of cells) {
      const cw = Math.max(c.w, ...c.l.map((s) => textWidth(s) * T)) + 6;
      if (x > 6 && x + cw > W) { y += c.h + 2 + n * R + 3; x = 6; n = 0; }
      c.put(P(x + cw / 2, y + c.h / 2)); c.l.forEach((s, i) => o.texts.push({ ...P(x + cw / 2, y + c.h + 3.6 + i * R), s, h: T * z, al: 'c' }));
      n = Math.max(n, c.l.length); x += cw; o.wide = Math.max(o.wide || 0, x);
    }
    y += cells[0].h + 2 + n * R + 3;
  };
  const dashed = [];
  row('【凡例】', syms.map((s) => ({ w: ktShape(s).w, h: 13, l: [s.n, ...ktLines(s.m)].filter(Boolean), put: (c) => { const q = ktSymParts({ ...s, lb: '' }, c, z); (s.old ? dashed : o.lines).push(...q.lines); o.texts.push(...q.texts); } })));
  row('【配線種】', cables.map((c) => ({ w: 20, h: 7, l: [c.n, c.note].filter(Boolean), put: (q) => { const a = { x: q.x - 10 * z, y: q.y - 1 * z }, b = { x: q.x + 10 * z, y: q.y - 1 * z }; o.lines.push([a, b]); ktMark(o, a, b, c, z); } })));
  if (!y) { o.texts.push({ ...P(2, 7), s: '凡例（記号や配線を置くと、ここに出ます）', h: 3 * z, al: 'l' }); y = 11; }
  o.lines.push([P(0, 0), P(Math.max(W, o.wide || 0), 0)]); o.dashed = dashed; o.box = { x0: p.x, x1: p.x + Math.max(W, o.wide || 0) * z, y1: p.y, y0: p.y - y * z };
  return o;
}
// 部屋・階の囲み。P(点の id) = 位置
const ktUnion = (l) => l.reduce((a, b) => ({ x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
function ktPartsBox(o) {
  if (o.box) return o.box; const l = [];
  for (const s of [...o.lines, ...o.tris]) for (const p of s) l.push({ x0: p.x, x1: p.x, y0: p.y, y1: p.y });
  for (const t of o.texts) { const [x, w] = ktTextX(t); l.push({ x0: x, x1: x + w, y0: t.y - t.h * 0.2, y1: t.y + t.h }); }
  return ktUnion(l);
}
function ktRoomParts(e, P, z) {
  const o = ktEmpty(), at = ktSymAt(), own = new Set(e.ps), l = e.ps.map((p) => ktPartsBox(ktSymParts(at.get(p) || { k: 'box' }, P(p), z)));
  // 中に小さい囲みがあれば、それごと囲む。枠のときは、行き先だけの配線も入れる
  for (const id in doc.ents) {
    const x = doc.ents[id];
    if (x.type === 'room' && x.id !== e.id && x.ps.length < e.ps.length && x.ps.every((p) => own.has(p))) l.push(ktPartsBox(ktRoomParts(x, P, z)));
    else if (e.fr && x.type === 'wire' && !x.sb && own.has(x.a)) { const R = ktRoutes().get(id); if (R) { const a = PT(x.a), b = P(x.a); l.push(ktPartsBox(ktShift(ktWireParts(x, R, z), b.x - a.x, b.y - a.y))); } }
  }
  const b = ktUnion(l), n = ktLines(e.n), H = 3, m = 4 * z, x0 = b.x0 - m, x1 = b.x1 + m, line = (...a) => o.lines.push([{ x: a[0], y: a[1] }, { x: a[2], y: a[3] }]);
  if (e.fr) {
    const y0 = b.y0 - m, y1 = b.y1 + m + n.length * H * 1.45 * z; line(x0, y0, x1, y0); line(x1, y0, x1, y1); line(x1, y1, x0, y1); line(x0, y1, x0, y0);
    n.forEach((s, i) => o.texts.push({ x: x0 + 1.5 * z, y: y1 - (1.2 + H + i * H * 1.45) * z, s, h: H * z, al: 'l' }));
  } else {
    const y1 = b.y0 - 1 * z, y0 = y1 - m; line(x0, y1, x0, y0); line(x0, y0, x1, y0); line(x1, y0, x1, y1);
    n.forEach((s, i) => o.texts.push({ x: (x0 + x1) / 2, y: y0 - (1.5 + H + i * H * 1.45) * z, s, h: H * z, al: 'c' }));
  }
  return o;
}
function ktShift(o, dx, dy) {
  const q = (p) => ({ ...p, x: p.x + dx, y: p.y + dy }), l = (a) => (a || []).map((s) => s.map(q));
  return { ...o, lines: l(o.lines), tris: l(o.tris), dashed: l(o.dashed), dots: o.dots.map((d) => ({ ...d, c: q(d.c) })), texts: o.texts.map(q), ...(o.box ? { box: { x0: o.box.x0 + dx, x1: o.box.x1 + dx, y0: o.box.y0 + dy, y1: o.box.y1 + dy } } : {}) };
}
function ktParts(e, at) {
  const z = ktZ();
  if (e.type === 'sym') return ktSymParts(e, at || PT(e.p), z);
  if (e.type === 'legend') return ktLegendParts(e, at || PT(e.p), z);
  if (e.type === 'room') return ktRoomParts(e, at || PT, z);
  const R = ktRoutes().get(e.id); return R ? ktWireParts(e, R, z) : ktEmpty();
}
const ktTextX = (t) => { const w = textWidth(t.s) * t.h; return [t.al === 'c' ? t.x - w / 2 : t.al === 'r' ? t.x - w : t.x, w]; };
function ktBox(e, at) {
  const o = ktParts(e, at); if (o.box) return o.box; const b = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const put = (x, y) => { b.x0 = Math.min(b.x0, x); b.x1 = Math.max(b.x1, x); b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); };
  for (const l of [...o.lines, ...o.tris]) for (const p of l) put(p.x, p.y);
  for (const t of o.texts) { const [x, w] = ktTextX(t); put(x, t.y - t.h * 0.2); put(x + w, t.y + t.h); }
  return b;
}
const ktCorners = (e) => { const b = ktBox(e); return [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }]; };
// 範囲選択に使う形: 配線は通り道、ほかは外形
function ktSamples(e) { if (e.type === 'wire') { const R = ktRoutes().get(e.id); return R ? R.pts : [PT(e.a), PT(e.b)]; } const c = ktCorners(e); return [...c, c[0]]; }
function ktNearest(e, p) {
  const inBox = (b) => { const q = { x: Math.max(b.x0, Math.min(b.x1, p.x)), y: Math.max(b.y0, Math.min(b.y1, p.y)) }; return { p: q, d: G.dist(p, q), t: 0 }; };
  if (e.type === 'legend') { const r = inBox(ktBox(e)); return r.d ? r : { ...r, d: 5.5 / view.s }; }   // 凡例の上に重なった図形を先に選ぶ
  let best = { p, d: Infinity, t: 0 }; const o = ktParts(e), z = ktZ();
  if (e.type === 'sym') { const c = PT(e.p), S = ktShape(e); best = inBox({ x0: c.x - S.w / 2 * z, x1: c.x + S.w / 2 * z, y0: c.y - S.h / 2 * z, y1: c.y + S.h / 2 * z }); }
  else for (const [a, b] of o.lines) { const r = G.segNearest(p, a, b), d = G.dist(p, r.p); if (d < best.d) best = { p: r.p, d, t: r.t }; }
  for (const t of o.texts) { const [x, w] = ktTextX(t), r = inBox({ x0: x, x1: x + w, y0: t.y, y1: t.y + t.h }); if (r.d < best.d) best = r; }
  return best;
}

// ---------- 画面・印刷・DXF ----------
function ktDraw(e, color, hi, at, parts) {
  const o = parts || ktParts(e, at), path = (l) => { ctx.beginPath(); for (const [a, b] of l) { const p = toS(a), q = toS(b); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); } };
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.setLineDash([]);
  if (hi && e.type === 'legend') { const a = toS({ x: o.box.x0, y: o.box.y1 }), b = toS({ x: o.box.x1, y: o.box.y0 }); ctx.setLineDash([4, 3]); ctx.lineWidth = 1; ctx.strokeStyle = color; ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y); ctx.setLineDash([]); }
  else if (hi) { path(o.lines); ctx.strokeStyle = 'rgba(0,162,255,.22)'; ctx.lineWidth = 7; ctx.stroke(); }
  const dl = [5, 3].map((v) => Math.max(1.5, v * Math.min(1, ktZ() * view.s / 3)));
  ctx.strokeStyle = ctx.fillStyle = color; ctx.lineWidth = hi ? 2 : 1.5;
  ctx.setLineDash(o.dash || entLayer(e)?.dash ? dl : []); path(o.lines); ctx.stroke();
  if (o.dashed?.length) { ctx.setLineDash(dl); path(o.dashed); ctx.stroke(); }
  ctx.setLineDash([]);
  for (const t of o.tris) { ctx.beginPath(); t.forEach((p, i) => { const s = toS(p); if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y); }); ctx.closePath(); ctx.fill(); }
  ctx.textBaseline = 'alphabetic';
  for (const t of o.texts) {
    const s = toS(t), fs = t.h * view.s; if (fs < 1.5) continue;
    ctx.font = `${fs}px ${TEXT_FONT}`; ctx.textAlign = { l: 'left', c: 'center', r: 'right' }[t.al]; ctx.fillText(t.s, s.x, s.y);
  }
  ctx.restore();
}
