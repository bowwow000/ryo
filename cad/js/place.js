// ============================================================
// おすすめ配置: 離れて置かれた 2 つの錠ケースを、扉の先端と高さを合わせて重ねる（ストライクの元穴の見え方つき）
// ============================================================
// 高さをそろえられる所 [名前, 錠の下端 = 0 からの高さ]。前にあるものほど優先
function placeMarks(l) {
  const q = l.q, k = q.strike, out = [], ax = (re) => q.main.find((m) => re.test(m.label || 'シリンダー')), dead = q.bolts.find((b) => b.label === 'デッド');
  const h = ax(/ハンドル|ノブ/), c = ax(/シリンダー/); if (h) out.push(['ハンドル', h.y]); if (c) out.push(['シリンダー', c.y]);
  if (dead) out.push(['デッド', dead.y]); if (k) out.push(['ストライクの中心', placeStrike(l)], ['ストライクの上端', q.front.H - k.down], ['ストライクの下端', q.front.H - k.down - k.H]); out.push(['フロントの上端', q.front.H], ['フロントの下端', 0]);
  return out;
}
// 候補の見出し。長さが同じ部品は上端・下端（と中心）が同じ高さになるので、1 つにまとめて書く
const placeNames = (l) => l.join('・').replace('ストライクの中心・ストライクの上端・ストライクの下端', 'ストライクの上下端').replace('フロントの上端・フロントの下端', 'フロントの上下端');
const placeStrike = (l) => l.q.front.H - l.q.strike.down - l.q.strike.H / 2;
const placeSame = (a, b) => (Math.sign(a.x - a.tip) || 1) === (Math.sign(b.x - b.tip) || 1);   // 吊元の向きが同じ
// ストライクの板の形 [左, 右, 下, 上]。取付ねじの軸と板の上下の中心を 0 とする
function strikeRects(k) {
  const h = k.H / 2, te = k.te ?? k.screw?.[0] ?? 0, t = k.tongue || 0, out = [[-k.l, k.r, -h, h]];
  if (t) out.push(t < 0 ? [t, -k.l, te - h, h - te] : [k.r, t, te - h, h - te]);
  return out;
}
// ストライクの板の外形を 1 周 [x, y, 角の R]（0 = strikeRects と同じ）
function strikeLoop(k) {
  const h = k.H / 2, te = k.te ?? k.screw?.[0] ?? 0, t = k.tongue || 0, R = k.cr?.lip || 0, r = k.cr?.out || 0, l = k.l > k.r;
  if (!t) return [[-k.l, -h, l ? R : r], [k.r, -h, l ? r : R], [k.r, h, l ? r : R], [-k.l, h, l ? R : r]];
  const s = Math.sign(t), a = s > 0 ? k.r : -k.l, z = s > 0 ? -k.l : k.r;
  return [[z, -h, 0], [a, -h, 0], [a, te - h, 0], [t, te - h, R], [t, h - te, R], [a, h - te, 0], [a, h, 0], [z, h, 0]];
}
const strikeSpan = (k) => [Math.max(k.l, -(k.tongue || 0)), Math.max(k.r, k.tongue || 0)];   // 軸から左右の端まで
const strikeLip = (k) => { const [l, r] = strikeSpan(k); return Math.abs(l - r) < 1 ? 0 : Math.sign(r - l); };   // リップ（L 寸法）の側
// 前のストライクの跡（受座の外形・トロヨケの穴・ビス穴）が、新しいストライクの板からはみ出して見える所。y = 新しい錠の下端の高さ
//   rects = 見える所の長方形（前のストライクの軸と中心から）、level = 3 トロヨケの穴・2 ビス穴・1 受座の外形だけ・0 なし
function placeSeen(old, neu, y) {
  const k = old.q.strike, n = neu.q.strike; if (!k || !n) return null;
  const off = y + placeStrike(neu) - old.y - placeStrike(old), hi = off + n.H / 2, lo = off - n.H / 2, out = [], flip = strikeLip(k) * strikeLip(n) < 0;   // flip: リップの側が逆に描いてある品どうしは、上下だけ比べる
  const over = (h, s = 0) => [h + s - hi, lo + h - s].map((v) => (v > 0.05 ? v : 0)), side = (l, r) => { if (flip) return 0; const w = strikeSpan(n), v = Math.max(l - w[0], r - w[1]); return v > 1 ? v : 0; };
  const [bu, bd] = k.box ? over(k.box[0] / 2, k.by) : [0, 0], [su, sd] = k.screw ? over(k.H / 2 - k.screw[0] + k.screw[1] / 2, k.sy) : [0, 0], [pu, pd] = over(k.H / 2), bw = k.box ? side(k.box[1] / 2, k.box[1] / 2) : 0, pw = side(...strikeSpan(k));
  const say = (t, u, d, w) => { if (u || d || w) out.push(`${t}が${[u && `上に ${fmtNum(u, 1)}`, d && `下に ${fmtNum(d, 1)}`, w && `横に ${fmtNum(w, 1)}`].filter(Boolean).join('・')} mm`); };
  say('トロヨケの穴', bu, bd, bw); say('ビス穴', su, sd, 0); say('受座の外形', pu, pd, pw);
  // 前の板から新しい板を引いた残り: 辺で区切ったます目に分けて、縦に、次に横につなげる
  const A = [...strikeRects(k), ...(k.box ? [[-k.box[1] / 2, k.box[1] / 2, (k.by || 0) - k.box[0] / 2, (k.by || 0) + k.box[0] / 2]] : [])], B = strikeRects(n).map(([l, q, d, u]) => (flip ? [-999, 999, d + off, u + off] : [l, q, d + off, u + off]));
  const uniq = (i, j) => [...new Set([...A, ...B].flatMap((v) => [v[i], v[j]]).map((v) => +v.toFixed(3)))].sort((a, b) => a - b), X = uniq(0, 1), Y = uniq(2, 3), inn = (R, x, z) => R.some((v) => v[0] < x && x < v[1] && v[2] < z && z < v[3]);
  let rects = [];
  for (let i = 1; i < X.length; i++) for (let j = 1; j < Y.length; j++) {
    const x = (X[i - 1] + X[i]) / 2, z = (Y[j - 1] + Y[j]) / 2; if (!inn(A, x, z) || inn(B, x, z)) continue;
    const u = rects.find((v) => v[0] === X[i - 1] && v[3] === Y[j - 1]); if (u) u[3] = Y[j]; else rects.push([X[i - 1], X[i], Y[j - 1], Y[j]]);
  }
  rects = rects.reduce((l, v) => { const u = l.find((c) => c[1] === v[0] && c[2] === v[2] && c[3] === v[3]); if (u) u[1] = v[1]; else l.push(v); return l; }, []).filter((v) => v[1] - v[0] > 1 && v[3] - v[2] > 0.05);
  if (rects.length && !out.length) out.push('受座の外形の角が少し');
  return { out, rects, level: bu || bd || bw ? 3 : su || sd ? 2 : out.length ? 1 : 0 };
}
// 前の跡が隠れる高さのうち、y にいちばん近い所。left = 残る跡（placeSeen の level。0 なし・1 受座の外形・2 ビス穴も）。トロヨケの穴も隠せなければ null
function placeHide(old, neu, y) {
  const k = old.q.strike, n = neu.q.strike; if (!k || !n) return null;
  const mid = old.y + placeStrike(old) - placeStrike(neu);   // ストライクの中心がそろう高さ
  for (const [left, h] of [k.H / 2, k.box && k.screw && Math.max(k.box[0] / 2, k.H / 2 - k.screw[0] + k.screw[1] / 2), k.box && k.box[0] / 2].entries()) {
    if (h === null) continue;   // 図面から読み取れなかった所
    const room = n.H / 2 - h; if (room < -0.01) continue;
    const v = Math.min(Math.max(y, mid - room), mid + room); if (placeSeen(old, neu, v).level <= left) return { y: v, left };
  }
  return null;
}
// 見える所を、図面の専用レイヤーにハッチで入れる（置くたびに入れ替え、なくなれば消す）。on = 重なっていて、ハッチありを選んでいる
const SEEN_LAYER = '元穴の見える所';
const hatchOn = () => settings.seenHatch !== false;
function placeHatch(old, neu, y, on) {
  const z = on ? placeSeen(old, neu, y) : null, k = old.q.strike, at = k && { x: lockSplit(old).at.strike }, l0 = doc.layers.find((l) => l.name === SEEN_LAYER), keep = doc.curLayer;
  if (l0) { const mine = (e) => e && e.layer === l0.id; for (const c of Object.values(doc.cons)) if (conEnts(c).some((e) => mine(doc.ents[e]))) delete doc.cons[c.id]; for (const e of Object.values(doc.ents)) if (mine(e)) delete doc.ents[e.id]; }
  if (!z || at?.x === undefined || !z.rects.length) { if (l0) { doc.layers = doc.layers.filter((l) => l !== l0); if (keep === l0.id) doc.curLayer = neu.id; } return; }
  doc.curLayer = layerByName(SEEN_LAYER, freeLayerColor([30, 6, 200, 94, 4, 3])).id; const cy = old.y + placeStrike(old), dir = Math.sign(old.x - old.tip) || 1, cs = strikeLoop(k);
  for (const [a, b, c, d] of z.rects) {
    // 前の板の丸い角に当たる所は、ハッチも同じ R にする（細くて R が入らない所は四角のまま）
    const p = [[a, c], [b, c], [b, d], [a, d]].map(([x, v], i) => {
      const r0 = cs.find((q) => Math.abs(q[0] - x) < 0.01 && Math.abs(q[1] - v) < 0.01)?.[2] || 0, r = 2 * r0 < Math.min(b - a, d - c) - 0.05 ? r0 : 0, u = i === 0 || i === 3 ? 1 : -1, w = i < 2 ? 1 : -1, X = at.x + x * dir, Y = cy + v, pt = (m, n) => addPt(X + m * u * dir, Y + n * w);
      if (r < 0.05) { const o = pt(0, 0); return { in: o, out: o }; }
      const c0 = pt(r, r), h = pt(r, 0), z = pt(0, r), ccw = i % 2 ? [h, z] : [z, h]; return { in: ccw[0], out: ccw[1], c0 };
    });
    const loop = []; p.forEach((q, i) => { if (q.c0) loop.push({ e: dir > 0 ? addArc(q.c0, q.in, q.out) : addArc(q.c0, q.out, q.in), r: dir > 0 ? 0 : 1 }); const e = addLine(q.out, p[(i + 1) % 4].in); addCon({ type: i % 2 ? 'ver' : 'hor', e }); loop.push({ e, r: 0 }); });
    loop.forEach(({ e }, i) => { if (ENT(e).type === 'arc') for (const k of [i - 1, i + 1]) addCon(makeTan(loop[(k + loop.length) % loop.length].e, e)); });   // 角は両どなりの辺になめらかにつなぐ
    addHatch([loop], 'line', 45, 2);
  }
  doc.curLayer = keep;
}
// 置き方の候補。レバー錠どうしはハンドルの高さが基本で、元穴が見えるなら、隠れる高さも次に出す。ほかは、元穴が隠れる・合うエスカッションがある高さを先に
const HIDE_NAME = ['元穴が隠れる高さ', '穴が隠れる高さ', 'トロヨケの穴が隠れる高さ'];
let placeMemo = null;
function placeOptions(old, neu) {
  if (!placeSame(old, neu)) return [];
  const key = [old.id, old.t.id, neu.id, neu.t.id, ...[old.x, old.y, old.tip, neu.x - neu.tip].map((v) => v.toFixed(2))].join(); if (placeMemo && placeMemo.key === key) return placeMemo.opts;
  const mn = new Map(placeMarks(neu)), opts = [];
  const put = (name, y, more) => { const same = opts.find((o) => Math.abs(o.y - y) < 0.05); if (same) { if (name) same.names.push(name); Object.assign(same, more); } else opts.push({ names: name ? [name] : [], y, ...more }); };
  for (const [name, h] of placeMarks(old)) if (mn.has(name)) put(name, old.y + h - mn.get(name));
  const base = opts[0], lever = base.names.includes('ハンドル'), seen = placeSeen(old, neu, base.y);
  if (seen && seen.out.length) { const h = placeHide(old, neu, base.y); if (h && Math.abs(h.y - base.y) > 0.05 && h.left < seen.level) put(null, h.y, { hide: HIDE_NAME[h.left], off: h.y - base.y, from: base.names[0] }); }
  opts.forEach((o, i) => {
    o.x = neu.x + old.tip - neu.tip; o.i = i; o.esc = recommendEsc(old, { ...neu, x: o.x, y: o.y, tip: old.tip })[0] || null; o.none = escNone(old, { ...neu, x: o.x, y: o.y, tip: old.tip }); o.rank = o.none ? -1 : o.esc ? o.esc.rank : 3; o.seen = placeSeen(old, neu, o.y);
    o.first = lever ? (o === base ? 0 : o.hide ? 1 : 2) : 0; o.bad = o.seen ? o.seen.level : 0;
  });
  opts.sort((a, b) => a.first - b.first || a.bad - b.bad || a.rank - b.rank || a.i - b.i); opts.lever = lever;
  placeMemo = { key, opts }; return opts;
}
// 正面から見たフロント・ストライクの、上下の取付ねじの円。{ x, c: 中心の点 }。ねじの間隔が同じ品（UC-100 など）は、not = 先に見つけたフロントを除いて探す
function placeScrews(l, gap, r, not) {
  const cs = Object.values(doc.ents).filter((e) => e.type === 'circle' && e.layer === l.id && !e.cons && Math.abs(e.r - r) < 0.05);
  for (const a of cs) if (!not || Math.abs(PT(a.c).x - not.x) > 0.05) for (const b of cs) if (Math.abs(PT(b.c).y - PT(a.c).y - gap) < 0.05 && Math.abs(PT(a.c).x - PT(b.c).x) < 0.05) return { x: PT(a.c).x, c: a.c };
  return null;
}
// 新しい錠を候補 o の位置へ動かす。フロントとストライクの正面図は、前の錠の同じ部品に重ねる（o.keep なら上下だけ動かす）
function placeLock(old, neu, o) {
  if (layerById(neu.id).locked) { toast(`レイヤー「${neu.layer}」がロックされています。外してから押してください`); return false; }
  const { pts, part, at, tro, cut } = lockSplit(neu);
  if (pts.has('O') || Object.values(doc.ents).some((e) => lockLayer(e.layer) !== neu.id && entPts(e).some((p) => pts.has(p)))) { toast(`${neu.short} の点が、原点かほかのレイヤーの図形とくっついています。点を右クリックして切り離してから押してください`, 6000); return false; }
  const dx = o.x - neu.x, dy = o.y - neu.y, shift = {}, was = lockSplit(old), to = o.keep ? {} : was.at;
  for (const n of ['front', 'strike']) if (at[n] !== undefined && to[n] !== undefined) shift[n] = to[n] - at[n];
  if (shift.strike !== undefined) shift[SIDE_TRO] = tro !== undefined && was.tro !== undefined ? was.tro - tro : shift.strike;   // トロヨケの図も前の錠の図に重ねる
  return commit(() => {
    for (const id of cut) delete doc.cons[id];
    for (const p of pts) { PT(p).x += shift[part(p)] ?? dx; PT(p).y += dy; }
    placeHatch(old, neu, o.y, hatchOn() && Math.abs(o.x - neu.x - old.tip + neu.tip) < 0.5);
  }) && (renderLayers(), { cut: cut.length });
}
const placeSeenHtml = (z) => (!z ? '' : z.out.length ? `<span class="${z.level > 1 ? 'bad' : 'warn'}">前のストライクの跡が見える: ${z.out.map(escHtml).join('、')}</span>` : '<span class="ok">前のストライクの元穴は隠れます</span>');
const placeShort = (old, neu) => {
  if (!old.q.strike || !neu.q.strike) return ''; const h = placeHide(old, neu, 0); if (h && !h.left) return '';
  return `<div class="note">どの高さでも前の${h ? ['', '受座の外形', 'ビス穴'][h.left] : old.q.strike.box ? 'トロヨケの穴' : '受座の外形'}は隠しきれません。枠の補修か、大きいストライクを検討してください。</div>`;
};
// 候補の横に出す小さな図: 前（左）と新しい錠（右）を、その候補の高さで並べ、合わせる所に色を付けて点線で結ぶ
//   部品は簡単な形（ストライク・フロント・デッド・シリンダー・ハンドル）。位置と長さは実寸の比率。span = 図に入れる高さの範囲
function placeSpan(old, neu, opts) {
  const ends = (l, y) => { const k = l.q.strike, m = l.q.main.map((v) => v.y), a = [0, l.q.front.H, ...(k ? [l.q.front.H - k.down, l.q.front.H - k.down - k.H] : []), ...m.map((v) => v - 14), ...m.map((v) => v + 14)]; return [Math.min(...a) + y, Math.max(...a) + y]; };
  const all = [ends(old, old.y), ...opts.map((o) => ends(neu, o.y))]; return [Math.min(...all.map((v) => v[0])), Math.max(...all.map((v) => v[1]))];
}
function placeIcon(old, neu, o, span) {
  const W0 = 76, H0 = 76, top = 11, k = (H0 - top - 3) / (span[1] - span[0]), Y = (v) => +(top + (span[1] - v) * k).toFixed(1), n1 = (v) => +v.toFixed(1), G = '#b9c2cc', hit = (n) => o.names.some((v) => v.startsWith(n)), hide = !o.names.length;
  const col = (l) => aciHex(layerById(l.id).aci), out = [], box = (x, w, a, b, c, on) => `<rect x="${x}" y="${Y(a)}" width="${w}" height="${n1((a - b) * k)}" rx="1" fill="${on ? c : '#fff'}" fill-opacity="${on ? 0.28 : 1}" stroke="${on ? c : G}" stroke-width="${on ? 1.5 : 1}"/>`;
  const one = (l, y, x, name) => {
    const c = col(l), q = l.q, s = q.strike, f = y + q.front.H, dead = q.bolts.find((b) => b.label === 'デッド');
    out.push(`<text x="${x + 17}" y="8" fill="${c}">${name}</text>`);
    if (s) out.push(box(x, 8, f - s.down, f - s.down - s.H, c, hide || hit('ストライク')), !s.box ? '' : `<rect x="${x + 2.5}" y="${Y(f - s.down - s.H / 2 + (s.by || 0) + s.box[0] / 2)}" width="3" height="${n1(s.box[0] * k)}" fill="${hide || hit('ストライク') ? c : G}"/>`);
    if (dead) out.push(`<rect x="${x + 10}" y="${n1(Y(y + dead.y) - 2)}" width="4" height="4" fill="${hit('デッド') ? c : G}"/>`);
    out.push(box(x + 14, 4, f, y, c, hit('フロント')));
    for (const m of q.main) {
      const lever = /ハンドル|ノブ/.test(m.label || ''), on = hit(lever ? 'ハンドル' : 'シリンダー'), v = Y(y + m.y), e = on ? c : G;
      out.push(lever ? `<path d="M${x + 27} ${v}h7" stroke="${e}" stroke-width="3" stroke-linecap="round"/><circle cx="${x + 27}" cy="${v}" r="3" fill="${e}"/>` : `<circle cx="${x + 27}" cy="${v}" r="4" fill="${on ? c : '#fff'}" fill-opacity="${on ? 0.28 : 1}" stroke="${e}" stroke-width="${on ? 1.5 : 1}"/><path d="M${x + 27} ${n1(v - 1.6)}v3.2" stroke="${e}" stroke-width="1.2"/>`);
    }
  };
  one(old, old.y, 1, '前'); one(neu, o.y, 40, '新');
  // 合わせる高さの点線（隠れる高さの候補は、前のストライクの上下の端から）
  const at = new Map(placeMarks(old)), ys = hide ? [at.get('ストライクの上端'), at.get('ストライクの下端')] : o.names.map((v) => at.get(v));
  for (const v of new Set(ys.map((h) => Y(old.y + h)))) out.push(`<path d="M0 ${v}H${W0}" stroke="#e4570c" stroke-width="1.2" stroke-dasharray="3 2"/>`);
  return `<svg class="pl-ic" viewBox="0 0 ${W0} ${H0}" aria-hidden="true">${out.join('')}</svg>`;
}
// 候補のボタンと、上下にずらす欄。done = 動かしたあと
function placePanel(box, old, neu, opts, done) {
  const at = (o) => (sideOn || Math.abs(o.x - neu.x) < 0.05) && Math.abs(o.y - neu.y) < 0.05;
  const span = opts.length ? placeSpan(old, neu, opts) : null;
  box.innerHTML = opts.length ? `<div class="rec-list pics">${opts.map((o, i) => {
    const t = [o.names.length ? `${placeNames(o.names)}で合わせる` : '', o.hide ? `${o.hide}（${o.from}から ${fmtNum(Math.abs(o.off), 1)} mm ${o.off > 0 ? '上' : '下'}）` : ''].filter(Boolean).join(' = ');
    return `<button data-at="${i}" class="${at(o) ? 'on' : ''}">${placeIcon(old, neu, o, span)}<div><b>${escHtml(t)}${i ? '' : ` <em>${opts.lever ? '基本' : 'おすすめ'}</em>`}${at(o) ? '（いまの位置）' : ''}</b>${placeSeenHtml(o.seen)}<span>エスカッション: ${escHtml(o.none ? '要らない見込み（前の穴は新しい座の下）' : o.rank < 2 ? `${o.esc.t.name}（${o.rank ? '穴の加工が要る' : 'そのまま合いそう'}）` : '合う品なし → 自作')}</span></div></button>`;
  }).join('')}</div>${placeShort(old, neu)}`
    : '<div class="note">2 つの錠の左右の向きが逆です。「ミラー」で向きをそろえると、置き方を選べます。</div>';
  box.querySelectorAll('[data-at]').forEach((x) => x.addEventListener('click', () => {
    const o = opts[+x.dataset.at], r = sideOn ? placeSide(old, neu, o.y, sideParts()) : placeLock(old, neu, o); if (!r) return;
    toast(`${neu.short} を${sideOn ? '並べ' : '重ね'}ました。このあと「上下にずらす」で高さを変えられます${r.cut ? `（ほかの図形との拘束 ${r.cut} 個は外しました）` : ''}`); done();
  }));
}
// 上下にずらす: 基準（ハンドルかシリンダー）の高さの差を、数字か ▲▼ で変える
function placeNudge(box, old, neu, done) {
  const mn = new Map(placeMarks(neu)), [name, h] = placeMarks(old).find(([n]) => mn.has(n)), now = neu.y + mn.get(name) - old.y - h;
  box.innerHTML = `<div class="nudge"><span>上下にずらす</span><button data-up="-1" aria-label="1 mm 下へ">▼</button><input type="text" inputmode="decimal" value="${fmtNum(Math.abs(now) < 0.005 ? 0 : now, 2)}" aria-label="${escHtml(name)}の高さの差"><button data-up="1" aria-label="1 mm 上へ">▲</button><span class="scope">mm（${escHtml(name)}差）</span></div><div class="seen">${placeSeenHtml(placeSeen(old, neu, neu.y))}</div>`;
  const inp = box.querySelector('input'), go = (v, what) => { if (!Number.isFinite(v) || Math.abs(v - now) < 0.005) { inp.value = fmtNum(now, 2); return; } if (placeLock(old, neu, { x: neu.x, y: neu.y + v - now, keep: true })) done(what); else inp.value = fmtNum(now, 2); };
  box.querySelectorAll('[data-up]').forEach((b) => b.addEventListener('click', () => go(now + +b.dataset.up, `[data-up="${b.dataset.up}"]`)));
  inp.addEventListener('change', () => go(parseFloat(inp.value.normalize('NFKC').replace(/[−ー]/g, '-')), 'input'));
  inp.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') inp.blur(); const d = { ArrowUp: 1, ArrowDown: -1 }[ev.key]; if (d) { ev.preventDefault(); go(now + d, 'input'); } });
}

TOOLS.place = () => {
  let locks = [], pair = [0, 1], box = null, base = '', side0 = false;   // base = 欄を開いたときの図面（閉じるとここへ戻す）
  const panel = () => {
    if (!box) { box = document.createElement('div'); box.id = 'tidy-opts'; box.className = 'cmp rec'; stage.appendChild(box); }
    const [a, b] = pair.map((i) => locks[i]), opts = placeOptions(a, b);
    box.classList.toggle('side', sideOn);
    box.innerHTML = `<div class="ttl">おすすめ配置 <span class="scope">前の錠 → 新しい錠</span></div>${pairHtml(locks, pair)}
      <div class="lv view"><button data-side="" class="${sideOn ? '' : 'on'}">重ねる</button><button data-side="1" class="${sideOn ? 'on' : ''}">並べて比較</button></div>
      ${sideOn ? `<div class="side-parts"><span>並べる部品</span>${SIDE_PARTS.map(([k, t]) => `<label><input type="checkbox" data-part="${k}" ${sideParts()[k] ? 'checked' : ''}> ${t}</label>`).join('')}</div>${sideTable(a, b)}`
        : `<div class="note">${escHtml(b.short)} を動かして、${escHtml(a.short)} の扉の先端に重ねます。高さを選んでください。</div>`}
      <div class="at"></div><div class="updown"></div>
      ${sideOn ? '' : `<label class="hat"><input type="checkbox" ${hatchOn() ? 'checked' : ''}> 元穴の見える所をハッチで図面に入れる</label>`}
      <div class="btns"><button class="go">図面に追加</button><button class="cancel">閉じる</button></div>
      <button type="button" class="next">おすすめエスカへ</button>
      <div class="note">ストライクは標準の品の寸法で比べています。枠の形と扉の下がりは、実物で確かめてください。</div>`;
    pairBind(box, locks, (p) => { pair = p; seenNow(true); panel(); });
    placePanel(box.querySelector('.at'), a, b, opts, () => { again(); show(); });
    placeNudge(box.querySelector('.updown'), a, b, (what) => { again(); box?.querySelector(`.updown ${what}`)?.focus(); });
    box.querySelectorAll('[data-side]').forEach((x) => x.addEventListener('click', () => setSide(!!x.dataset.side)));
    box.querySelectorAll('[data-part]').forEach((x) => x.addEventListener('change', () => { settings.sideParts = { ...sideParts(), [x.dataset.part]: x.checked }; saveSettings(); setSide(true); }));
    box.querySelector('.hat input')?.addEventListener('change', (ev) => {
      settings.seenHatch = ev.target.checked; saveSettings(); const over = Math.abs(a.tip - b.tip) < 0.5;
      if (hatchOn() ? over : doc.layers.some((l) => l.name === SEEN_LAYER)) commit(() => placeHatch(a, b, b.y, hatchOn())); renderLayers(); redraw();
    });
    box.querySelector('.next').addEventListener('click', () => { lockPair = [a.id, b.id]; if (sideOn && opts.length && !setSide(false)) return; setTool('recommend'); });
    // まだどの高さも選んでいなければ、いちばんのおすすめで重ねる
    box.querySelector('.go').addEventListener('click', () => { if (!sideOn && Math.abs(a.tip - b.tip) >= 0.5 && opts.length && !placeLock(a, b, opts[0])) return; setTool('select'); toast(`${b.short} をこの位置に決めました`); });
    box.querySelector('.cancel').addEventListener('click', () => { cancel(); setTool('select'); });
  };
  // もう重なっている錠を開いた・前と新しい錠の向きを変えたとき: 見える所のハッチを、今の向きで入れ直す
  const seenNow = (turn) => {
    const [a, b] = pair.map((i) => locks[i]), on = hatchOn() && !sideOn && Math.abs(a.tip - b.tip) < 0.5 && !!placeSeen(a, b, b.y)?.rects.length, has = doc.layers.some((l) => l.name === SEEN_LAYER);
    if (on ? turn || !has : turn && has) { commit(() => placeHatch(a, b, b.y, on)); renderLayers(); redraw(); }
  };
  // 何もせず閉じる: 試しに動かした分を、開く前に戻す（「元に戻す」で、動かした状態にもできる）
  const cancel = () => {
    const s = snapshot(); if (!base || s === base) return; pushUndo(s); restore(base); base = ''; sideOn = side0; cleanup(); reanalyze(); autosave(); renderLayers(); redraw(); toast('試しに動かした錠を、開く前の位置に戻しました');
  };
  // 重ねる・並べるの切り替え。高さは今のまま（まだ合わせていないときは、いちばんのおすすめの高さ）
  const setSide = (on) => {
    const [a, b] = pair.map((i) => locks[i]), opts = placeOptions(a, b), y = sideOn || Math.abs(a.tip - b.tip) < 0.5 || !opts.length ? b.y : opts[0].y, was = sideOn;
    const ok = on ? placeSide(a, b, y, sideParts()) : !opts.length || placeLock(a, b, { x: opts[0].x, y });
    sideOn = ok ? on : was; again(); if (ok) show(); return !!ok;
  };
  // 重ねた錠を、この画面と右のパレットの間に見せる
  const show = () => {
    const x0 = box.offsetLeft + box.offsetWidth + 40, pal = $('#palette'), x1 = (pal && !pal.classList.contains('collapsed') && pal.offsetWidth ? pal.offsetLeft : W) - 60; if (x1 - x0 < 200) return;
    const ids = pair.map((i) => locks[i].id), ps = Object.values(doc.ents).filter((e) => ids.includes(e.layer) && isGeo(e)).flatMap(entPts).map(PT), xs = [...ps.map((p) => p.x), ...(sideOn ? pair.flatMap((i) => Object.values(lockSplit(locks[i]).box).flat()) : [])], ys = ps.map((p) => p.y);
    const a = Math.min(...xs), b = Math.max(...xs), c = Math.min(...ys), d = Math.max(...ys), ok = [toS({ x: a, y: d }), toS({ x: b, y: c })]; const tiny = ok[1].x - ok[0].x < (x1 - x0) * 0.3 && ok[1].y - ok[0].y < H * 0.3; if (!tiny && ok[0].x >= x0 && ok[1].x <= x1 + 20 && ok[0].y > 20 && ok[1].y < H - 60) return;
    view.s = Math.min((x1 - x0) / (b - a), (H - 170) / (d - c)); view.cx = (a + b) / 2 + (W / 2 - (x0 + x1) / 2) / view.s; view.cy = (c + d) / 2 - 20 / view.s; redraw();
  };
  // 錠が動いたとき（重ねた・ずらした・元に戻した）: 位置を調べ直す。選んでいる向きは変えない
  const again = () => { lockPair = pair.map((i) => locks[i].id); locks = findLocks(); if (locks.length < 2) { setTool('select'); return; } pair = pairOf(locks); panel(); redraw(); };
  return {
    hint: 'おすすめ配置: 前の錠 → 新しい錠の向きを選び、高さの候補を押すと、新しい錠が重なります。「上下にずらす」で高さを変えられます（Esc・「閉じる」で、開く前に戻して閉じる）',
    start() { locks = findLocks(); if (locks.length < 2) { toast(LOCK_NEED, 6000); setTool('select'); return; } sel.clear(); base = snapshot(); pair = pairOf(locks); if (isOver(...pair.map((i) => locks[i]))) sideOn = false; side0 = sideOn; seenNow(); panel(); redraw(); },
    stop() { if (box) box.remove(); box = null; },
    cancel,   // Esc も「閉じる」と同じ
    reset: () => { if (!box) return; locks = findLocks(); if (locks.length > 1 && isOver(...pairOf(locks).map((i) => locks[i]))) sideOn = false; again(); },
    move() {}, down() {}, draw() { if (sideOn && box) drawSide(...pair.map((i) => locks[i])); },
  };
};
