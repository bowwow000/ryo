// ============================================================
// 出力: おすすめエスカで合わせた 前の錠 → 新しい錠 から、作業者用の切り欠き図と、金物屋用のエスカ図面を作る
//   図は扉の外から見た向き。高さは新しい錠のハンドル（なければシリンダー）の芯が 0、横は扉の先端から。単位 mm
//   入れた内容は図面に残す: doc.kokan = { old・neu レイヤーの id, T 扉厚, W 扉幅（空でもよい）, gap ケースの穴のすき間（片側）, site 現場名, own 自作エスカの寸法 }
// ============================================================
const KP = { ink: '#17212e', sub: '#546273', neu: '#1d6ad6', old: '#8a5a2b', cut: '#e4570c', warn: '#c2470a' };
const kn = (v) => fmtNum(v, 1), kSame = (a, b) => Math.abs(a - b) < 0.05, isLever = (m) => /ハンドル|ノブ/.test(m.label || '');
const kokanOf = (old, neu) => (doc.kokan && doc.kokan.old === old.id && doc.kokan.neu === neu.id ? doc.kokan : null);
function kokanSave(old, neu, v) { doc.kokan = JSON.parse(JSON.stringify({ ...kokanOf(old, neu), old: old.id, neu: neu.id, ...v })); autosave(); }

// 錠 1 つを、紙の座標（先端 = 0、y0 の高さ = 0）に直す
function kokanLock(l, y0) {
  const q = l.q, o = l.y - y0, bs = +Math.abs(l.x - l.tip).toFixed(2), set = (q.sets || []).find((v) => Math.abs(v[0] - bs) < 0.5), deep = set ? set[1] : bs + q.back, k = q.strike, F = q.front;
  const body = (dy, t) => ({ bore: !!q.case.bore, c0: q.case.y0 + dy + o, c1: q.case.y1 + dy + o, t, f0: dy + o, f1: F.H + dy + o });
  const holes = [...q.main, ...(q.holes || [])].map((m, i) => ({ m, y: m.y + o, main: i < q.main.length, name: m.rect ? '四角い穴' : /^(\d-φ|室)/.test(m.label || '') || (i >= q.main.length && !m.label) ? 'ほかの穴' : ownAxisName(m) + 'の穴' }));
  return { id: l.t.id || '', short: l.short, bs, deep, fw: F.W, ft: F.T, bodies: [body(0, q.case.t), ...(q.upper ? [body(q.upper.y, q.upper.t)] : [])], holes, k: k && { ...k, y1: F.H - k.down + o, y0: F.H - k.down - k.H + o } };
}
function kokanData(old, neu) {
  const y0 = neu.y + (neu.q.main.find(isLever) || neu.q.main[0]).y, o = kokanLock(old, y0), n = kokanLock(neu, y0);
  return { o, n, zero: ownAxisName(neu.q.main.find(isLever) || neu.q.main[0]), seen: placeSeen(old, { ...neu, x: old.tip + (neu.x - neu.tip), tip: old.tip }, neu.y) };
}
const kSize = (m, sub = '') => [m.d ? `φ${kn(m.d)}` : '', m.dia ? `角穴（対角 ${kn(m.dia)}）` : '', m.eye ? `φ${kn(m.eye.d)}・左右 φ${kn(m.eye.r * 2)}（間隔 ${kn(m.eye.p)}）` : '', m.pair ? `2-φ${kn(m.pair.d)}（間隔 ${kn(m.pair.p)}${sub}）` : '', m.vpair ? `2-φ${kn(m.vpair.d)}（縦に、芯の上 ${kn(m.vpair.up)}、下 ${kn(m.vpair.dn)}${sub}）` : '', m.pill ? `長穴 ${kn(m.pill.w)}×${kn(m.pill.h)}（室内側）` : '', m.rect ? `${kn(m.rect.w)}×${kn(m.rect.h)}${m.rect.notch ? `・下の辺に半円 R${kn(m.rect.notch.r)}` : ''}` : ''].filter(Boolean).join('・');
// 片側だけの穴。名前が「2-φ8（室内側）」のときは、その小穴だけが片側で、真ん中の穴は貫通
const kLbSide = (m) => (/室[内外]側/.exec(m.label || '') || [''])[0], kSubOnly = (m) => /^\d-φ/.test(m.label || '');
const kSide = (m) => (kSubOnly(m) ? '' : kLbSide(m)), kSubSide = kLbSide, kHalf = (m) => (/扉の中心まで/.test(m.label || '') ? '・扉の中心まで' : '');
const kSizeRow = (m) => { const s = kLbSide(m), t = s && `${s}だけ${kHalf(m)}`; return !s ? kSize(m) : kSubOnly(m) ? kSize(m, `。${t}`) : kSize(m) + (m.pill ? '' : `（${t}）`); };
// 前の錠の穴のうち、新しい穴（side = その穴を開ける側）に使えるもの: 丸 [x, y, r] と四角 [x0, x1, y0, y1]。x は先端から
function kokanOld(o, side) {
  const out = [], ok = (s) => !s || s === side;
  for (const h of o.holes) {
    const m = h.m; if (ok(kSide(m)) && !m.pill) { for (const d of m.d || m.eye ? lockDiscs({ d: m.d, eye: m.eye }, o.bs, h.y) : []) out.push({ h, c: d }); if (m.rect) out.push({ h, b: [o.bs - m.rect.w / 2, o.bs + m.rect.w / 2, h.y, h.y + m.rect.h] }); }
    if (ok(kSubSide(m))) for (const d of lockDiscs({ pair: m.pair, vpair: m.vpair }, o.bs, h.y)) out.push({ h, c: d });
  }
  return out;
}
const kInside = (v, ds) => ds.every((d) => (v.c ? Math.hypot(d.x - v.c.x, d.y - v.c.y) + d.r <= v.c.r + 0.05 : d.x - d.r >= v.b[0] - 0.05 && d.x + d.r <= v.b[1] + 0.05 && d.y - d.r >= v.b[2] - 0.05 && d.y + d.r <= v.b[3] + 0.05));
// 加工する所の一覧 [名前, 大きさ, すること, 色を付けるか]
function kokanRows({ o, n }, gap) {
  const rows = [], to = (l) => l.filter(Boolean).join('、');
  n.bodies.forEach((b, i) => {
    const a = o.bodies[i], nm = i ? '上の' : '';
    const c = a && to([n.deep > o.deep + 0.05 && `奥へ ${kn(n.deep - o.deep)}`, b.c1 > a.c1 + 0.05 && `上へ ${kn(b.c1 - a.c1)}`, b.c0 < a.c0 - 0.05 && `下へ ${kn(a.c0 - b.c0)}`, b.t && a.t && b.t > a.t && `幅 ${kn(a.t)}→${kn(b.t)}`]);
    const f = a && to([b.f1 > a.f1 + 0.05 && `上へ ${kn(b.f1 - a.f1)}`, b.f0 < a.f0 - 0.05 && `下へ ${kn(a.f0 - b.f0)}`, n.fw && o.fw && n.fw > o.fw && `幅 ${kn(o.fw)}→${kn(n.fw)}`, n.ft > o.ft && `深さ ${kn(o.ft)}→${kn(n.ft)}`]);
    rows.push([b.bore ? '先端の丸穴' : nm + 'ケースの穴', `${b.bore ? `φ${kn(b.t + 2 * gap)}` : `高さ ${kn(b.c1 - b.c0 + 2 * gap)}・幅 ${b.t ? kn(b.t + 2 * gap) : '（実物で）'}`}・先端から ${kn(n.deep + gap)}`, !a ? `高さ ${kn(b.c0 - gap)}〜${kn(b.c1 + gap)} に開ける` : c || '足す加工なし', !a || !!c]);
    rows.push([i ? '上のフロント' : 'フロントの彫り込み', `高さ ${kn(b.f1 - b.f0)}・幅 ${n.fw ? kn(n.fw) : '（実物で）'}・深さ ${kn(n.ft)}`, !a ? `高さ ${kn(b.f0)}〜${kn(b.f1)} に彫る` : f || '足す加工なし', !a || !!f]);
  });
  for (const h of n.holes) {
    const m = h.m, y = m.rect ? h.y + m.rect.h / 2 : h.y, side = kSide(m), was = o.holes.find((v) => kSame(v.y, h.y) && kSame(o.bs, n.bs) && (!kSide(v.m) || kSide(v.m) === side)), at = `先端から ${kn(n.bs)}・${m.rect ? '芯の高さ' : '高さ'} ${y > 0.05 ? '+' : ''}${kn(y)}`;
    // 真ん中の穴と、左右・上下の小穴に分けて、前の錠の穴の中に入るかを見る
    const core = lockDiscs({ ...m, dx: 0, pair: null, vpair: null }, n.bs, h.y), subs = lockDiscs({ pair: m.pair, vpair: m.vpair }, n.bs, h.y), sub = m.pair || m.vpair, into = core.length ? kokanOld(o, side).find((v) => kInside(v, core)) : null, oldSub = kokanOld(o, kSubSide(m)), rest = subs.some((d) => !oldSub.some((v) => kInside(v, [d]))), add = sub ? `2-φ${kn(sub.d)} を足す` : '';
    const in1 = into || (core.length ? null : oldSub.find((v) => kInside(v, subs.slice(0, 1)))), own = into && was === into.h, name = (v) => (v.c ? `φ${kn(v.c.r * 2)}` : `${kn(v.b[1] - v.b[0])}×${kn(v.b[3] - v.b[2])}`);
    const todo = was && kSize(was.m) === kSize(m) && !rest ? '今の穴のまま' : into && rest ? `中央は今の穴${own ? 'のまま' : 'に入る'}。${add}` : in1 && !rest ? (own && m.d && was.m.d ? (kSame(was.m.d, m.d) ? '今の穴のまま' : `今の穴 φ${kn(was.m.d)} の方が大きい`) : own ? '今の穴の方が大きい' : `今の穴 ${name(in1)} の中に入る`) : was ? `${at} の今の穴を広げる` : `${at} に開ける`;
    rows.push([h.name, kSizeRow(m), todo, !/まま$|大きい。?$|入る$/.test(todo)]);
  }
  if (n.k) {
    const g = o.k && to([n.k.y1 > o.k.y1 + 0.05 && `上へ ${kn(n.k.y1 - o.k.y1)}`, n.k.y0 < o.k.y0 - 0.05 && `下へ ${kn(o.k.y0 - n.k.y0)}`]), box = (k) => `高さ ${kn(k.box[0])}・幅 ${kn(k.box[1])}・深さ ${kn(k.box[2])}`;
    rows.push(['枠のストライク', `長さ ${kn(n.k.H)}・高さ ${kn(n.k.y0)}〜${kn(n.k.y1)}`, !o.k ? '前のストライクの寸法なし' : g || '足す加工なし', !!g]);
    if (n.k.box) {
      const e = (k) => { const m = (k.y0 + k.y1) / 2 + (k.by || 0); return [m - k.box[0] / 2, m + k.box[0] / 2]; }, a = o.k && o.k.box && e(o.k), b = e(n.k), w = a && to([b[1] > a[1] + 0.05 && `上へ ${kn(b[1] - a[1])}`, b[0] < a[0] - 0.05 && `下へ ${kn(a[0] - b[0])}`, n.k.box[1] > o.k.box[1] && `幅 ${kn(o.k.box[1])}→${kn(n.k.box[1])}`, n.k.box[2] > o.k.box[2] && o.k.box[2] && `深さ ${kn(o.k.box[2])}→${kn(n.k.box[2])}`]);
      rows.push(['枠のトロヨケ', box(n.k), !a ? '前の寸法なし' : w || '足す加工なし', !!w]);
    }
  }
  return rows;
}
// 気をつける所
function kokanCares({ o, n, seen }, { T, gap }) {
  const out = [], b = n.bodies[0], a = o.bodies[0], t = Math.max(...n.bodies.map((v) => v.t || 0));
  if (T > 0 && t) { const wall = (T - t) / 2 - gap; if (wall <= 0 || (n.fw && n.fw > T)) out.push(`扉の厚み ${kn(T)} に、ケース（厚み ${kn(t)}）${n.fw ? `とフロント（幅 ${kn(n.fw)}）` : ''}が収まらない`); else if (wall < 5) out.push(`ケースの両側に残る扉は ${kn(wall)} mm ずつ`); }
  const left = [a.f1 > b.f1 + 0.05 && `上に ${kn(a.f1 - b.f1)}`, b.f0 > a.f0 + 0.05 && `下に ${kn(b.f0 - a.f0)}`, o.fw && n.fw && o.fw > n.fw && `幅で ${kn(o.fw - n.fw)}`].filter(Boolean);
  if (left.length) out.push(`扉の先端に、前のフロントの跡が${left.join('、')} mm 残る`);
  // 前の錠の上のケース: 新しい錠のフロントで隠れない所
  o.bodies.slice(1).forEach((u) => { let l = [[u.f0, u.f1]]; for (const v of n.bodies) l = l.flatMap(([p, q]) => [[p, Math.min(q, v.f0)], [Math.max(p, v.f1), q]].filter(([x, y]) => y - x > 0.05)); if (l.length) out.push(`扉の先端に、前の錠の上のケースの跡が残る（高さ ${l.map(([p, q]) => `${kn(p)}〜${kn(q)}`).join('、')}）`); });
  if (seen && seen.out.length) out.push('枠に前の跡が見える: ' + seen.out.join('、'));
  const L = n.k ? (n.k.tongue ? Math.abs(n.k.tongue) : Math.max(n.k.l, n.k.r)) : 0, fit = /([\d.]+)～([\d.]+)/.exec(n.k?.fit || (/^caseALVJ/.test(n.id) ? '36～42' : '33～42'));   // リップのあるストライクは、扉厚で品が変わる（以上～未満）
  if (T > 0 && L > 15 && (T < +fit[1] || T >= +fit[2])) out.push(`枠のストライク（張り出し ${kn(L)}）は扉厚 ${fit[0]} 用。扉厚 ${kn(T)} に合う品を選ぶ`);
  return out;
}

// ---------- 図の部品（SVG。y は下向きなので、高さは符号を変えて渡す）----------
const kText = (x, y, s, o = '') => `<text x="${+x.toFixed(2)}" y="${+y.toFixed(2)}" ${o}>${escHtml(s)}</text>`;
const kRect = (x0, x1, y0, y1, a) => `<rect x="${Math.min(x0, x1)}" y="${-y1}" width="${Math.abs(x1 - x0)}" height="${y1 - y0}" ${a}/>`;
// 寸法線。from = 引出線の始まり
function kDimH(a, b, y, s, fs, col = KP.ink, from) {
  const l = Math.min(a, b), r = Math.max(a, b), out = r - l < String(s).length * fs * 0.62 + 2, e = from === undefined ? '' : [a, b].map((x) => `M${x} ${from}V${y + fs * 0.4 * Math.sign(y - from)}`).join('');
  return `<g stroke="${col}" stroke-width="${fs * 0.06}" fill="none"><path d="${e}" stroke-opacity=".55"/><path d="M${l} ${y}H${r}"/></g>${[l, r].map((x) => `<circle cx="${x}" cy="${y}" r="${fs * 0.13}" fill="${col}"/>`).join('')}` + kText(out ? r + fs * 0.4 : (l + r) / 2, y - fs * 0.3, s, `font-size="${fs}" fill="${col}"${out ? '' : ' text-anchor="middle"'}`);
}
function kDimV(a, b, x, s, fs, col = KP.ink, from) {
  const t = Math.min(a, b), u = Math.max(a, b), e = from === undefined ? '' : [a, b].map((y) => `M${from} ${y}H${x + fs * 0.4 * Math.sign(x - from)}`).join('');
  return `<g stroke="${col}" stroke-width="${fs * 0.06}" fill="none"><path d="${e}" stroke-opacity=".55"/><path d="M${x} ${t}V${u}"/></g>${[t, u].map((y) => `<circle cx="${x}" cy="${y}" r="${fs * 0.13}" fill="${col}"/>`).join('')}<text transform="translate(${x - fs * 0.3} ${(t + u) / 2}) rotate(-90)" font-size="${fs}" fill="${col}" text-anchor="middle">${escHtml(s)}</text>`;
}
// 円弧と直線の並び（geom.js の eyeHole など）→ 1 本の道
const kChain = (l) => l.map((g, i) => `${i ? '' : `M${g.a.x} ${-g.a.y}`}${g.c ? `A${g.r} ${g.r} 0 ${G.wrap2pi(G.ang(G.sub(g.b, g.c)) - G.ang(G.sub(g.a, g.c))) > Math.PI ? 1 : 0} 0 ${g.b.x} ${-g.b.y}` : `L${g.b.x} ${-g.b.y}`}`).join('') + 'Z';
// b = 左右・上下の小穴だけ違う線で描くとき
function kHole(m, x, y, a, b = a) {
  const c = (dx, d, at = a, dy = 0) => `<circle cx="${x + dx}" cy="${-y - dy}" r="${d / 2}" ${at}/>`, p = (l) => `<path d="${kChain(l)}" ${a}/>`;
  return (m.d ? c(0, m.d) : '') + (m.pair ? [-1, 1].map((k) => c(k * m.pair.p / 2, m.pair.d, b)).join('') : '') + (m.vpair ? c(0, m.vpair.d, b, m.vpair.up) + c(0, m.vpair.d, b, -m.vpair.dn) : '') + (m.eye ? p(eyeHole({ x, y, ...m.eye })) : '') + (m.pill ? p(pillHole({ x, y, ...m.pill })) : '') + (m.dia ? p(diamondHole({ x, y, d: m.dia, r: 5 })) : '') + (m.rect ? (m.rect.notch ? kNotch(m.rect, x, y, a) : kRect(x - m.rect.w / 2, x + m.rect.w / 2, y, y + m.rect.h, a)) : '');
}
// 下の辺の真ん中が、半円にふくらんだ角穴
const kNotch = (r, x, y, a) => { const n = r.notch, e = Math.sqrt(n.r * n.r - n.up * n.up); return `<path d="M${x - r.w / 2} ${-y}V${-y - r.h}H${x + r.w / 2}V${-y}H${x + e}A${n.r} ${n.r} 0 0 1 ${x - e} ${-y}Z" ${a}/>`; };
const kTop = (h) => h.y + (h.m.vpair ? h.m.vpair.up + h.m.vpair.d / 2 : h.m.rect ? h.m.rect.h : (h.m.d || h.m.dia || h.m.pill?.h || h.m.pair?.d || 0) / 2);
// 決めた幅に収まるように、長い字は小さくする
const kWide = (s) => [...String(s)].reduce((a, c) => a + (/[ -~φ×]/.test(c) ? 0.58 : 1), 0);
const kFit = (x, y, s, w, fz, o = '') => kText(x, y, s, `font-size="${+Math.min(fz, w / Math.max(kWide(s), 1)).toFixed(2)}" ${o}`);
const kSheet = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}" font-family='${TEXT_FONT}'><rect width="${w}" height="${h}" fill="#fff"/><rect x="6" y="6" width="${w - 12}" height="${h - 12}" fill="none" stroke="${KP.ink}" stroke-width=".4"/>${body}</svg>`;
// 長い文を、句読点の所で折る
function kWrap(s, n) { const out = ['']; for (const w of s.split(/(?<=[、。:])/)) { if ((out[out.length - 1] + w).length > n && out[out.length - 1]) { out.push('　' + w.trimStart()); continue; } out[out.length - 1] += w; } return out; }

// 上から見た断面: 入口はフロントの幅、その奥はケースの幅。先端の向きは「外から見た図」と同じ。[x, y, w, h] = 使ってよい所
function kSection({ o, n }, T, gap, dir, [bx, by, bw, bh]) {
  const b = n.bodies[0], a = o.bodies[0], fs = 3.2; if (!b.t || !n.fw) return kText(bx, by + 6, 'フロントやケースの幅が分からない。実物で測る。', `font-size="3.4" fill="${KP.warn}"`);
  const De = n.deep + gap, H = T || Math.max(n.fw, b.t, o.fw || 0) + 10, end = Math.max(De, o.deep) + 14, N = [1.5, 2, 2.5, 3, 4, 5].find((v) => H / v <= bh - 17 && end / v <= bw - 50) || 5, k = 1 / N, m = by + 4 + H * k / 2, x0 = dir > 0 ? bx + 14 : bx + bw - 14, X = (u) => x0 + u * k * dir, w = 0.3;
  const step = (l, c, g, at) => { const f = (l.fw || c.t) / 2 * k, t = (c.t + 2 * g) / 2 * k; return `<path d="M${X(0)} ${m - f}H${X(l.ft)}V${m - t}H${X(l.deep + g)}V${m + t}H${X(l.ft)}V${m + f}H${X(0)}Z" ${at}/>`; }, box = `x="${Math.min(X(0), X(end))}" y="${m - H * k / 2}" width="${end * k}" height="${H * k}"`;
  const col = dir > 0 ? 0 : 1, dv = (h, x, from, t) => { const y0 = m - h * k / 2, y1 = m + h * k / 2; return `<g stroke="${KP.neu}" stroke-width=".2" fill="none"><path d="M${from} ${y0}H${x}M${from} ${y1}H${x}" stroke-opacity=".55"/><path d="M${x} ${y0}V${y1}"/></g>` + t.map((v, i) => kText(x + 1.4 * dir, m + 1.1 + (i - (t.length - 1) / 2) * 3.9, v, `font-size="${fs}" fill="${KP.neu}"${col ? ' text-anchor="end"' : ''}`)).join(''); };
  const bot = m + H * k / 2, dim = (u, y, t, from) => `<g stroke="${KP.neu}" stroke-width=".2" fill="none"><path d="M${X(0)} ${bot}V${y + 1}M${X(u)} ${from}V${y + 1}" stroke-opacity=".55"/><path d="M${X(0)} ${y}H${X(u)}"/></g>` + kText(X(u) + 1.5 * dir, y + 1.1, t, `font-size="${fs}" fill="${KP.neu}"${col ? ' text-anchor="end"' : ''}`);
  const fx = x0 - 3 * dir, ft = `フロント ${kn(n.fw)}`, fm = Math.max(m, by + 0.8 + kWide(ft) * fs / 2);   // fm: 見出しにかからない高さ
  return `<rect ${box} fill="#fbf7f0"/><path d="M${X(end)} ${m - H * k / 2}H${X(0)}V${bot}H${X(end)}" fill="none" stroke="${KP.ink}" stroke-width="${T ? w : 0}"/>
    <defs><pattern id="kp-h2" width="2.5" height="2.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V2.5" stroke="${KP.cut}" stroke-width=".8"/></pattern><mask id="kp-m2" maskUnits="userSpaceOnUse" ${box}><rect ${box} fill="#fff"/>${a.t ? step(o, a, 0, 'fill="#000"') : ''}</mask></defs>
    ${step(n, b, gap, 'fill="#fff"')}<g mask="url(#kp-m2)" opacity=".6">${step(n, b, gap, 'fill="url(#kp-h2)"')}</g>${a.t ? step(o, a, 0, `fill="none" stroke="${KP.old}" stroke-width=".25" stroke-dasharray="1.6 .8"`) : ''}${step(n, b, gap, `fill="none" stroke="${KP.neu}" stroke-width="${w + 0.1}"`)}
    ${dv(b.t + 2 * gap, X(end) + 3 * dir, X(De), b.bore ? ['丸い穴', `φ${kn(b.t + 2 * gap)}`] : ['ケースの幅', kn(b.t + 2 * gap)])}<g transform="rotate(-90 ${fx} ${fm})">${kText(fx, fm - (dir > 0 ? 1.2 : -3.6), ft, `font-size="${fs}" fill="${KP.neu}" text-anchor="middle"`)}</g><g stroke="${KP.neu}" stroke-width=".2" fill="none"><path d="M${X(0)} ${m - n.fw * k / 2}H${fx}M${X(0)} ${m + n.fw * k / 2}H${fx}" stroke-opacity=".55"/><path d="M${fx} ${m - n.fw * k / 2}V${m + n.fw * k / 2}"/></g>
    ${dim(n.ft, bot + 4, `フロントの深さ ${kn(n.ft)}`, m + n.fw * k / 2)}${dim(De, bot + 9, `ケースの奥まで ${kn(De)}`, m + (b.t / 2 + gap) * k)}`;
}
const kIsFrame = (v) => /^枠/.test(v);   // 枠の側の紙に書く行

// ---------- 切り欠き図（A4 横。1 枚目 = 扉の側、2 枚目 = 枠の側）。o = { T, W, gap, site } ----------
function cutPaper(old, neu, opt) {
  const D = kokanData(old, neu), { o, n } = D, gap = opt.gap || 0, dir = Math.sign(neu.x - neu.tip) || 1, T = opt.T > 0 ? opt.T : 0, X = (u) => u * dir, fs = 6.4, b0 = n.bodies[0], lv = n.holes.filter((h) => h.main);
  const lo = Math.min(...[...o.bodies, ...n.bodies].map((b) => b.f0), ...n.holes.map((h) => h.y - kTop(h) + h.y)) - 18, hi = Math.max(...[...o.bodies, ...n.bodies].map((b) => b.f1), ...[...o.holes, ...n.holes].map(kTop)) + 18, R = Math.max(o.deep, n.deep, ...[o, n].map((l) => (l.deep < l.bs ? l.bs : 0))) + 40;
  const N = [2, 2.5, 3, 4, 5].find((v) => (hi - lo) / v < 152 && (R + 45 + (T || 40)) / v < 118) || 5, k = 1 / N, x0 = dir > 0 ? 44 : 14 + (R + 22) * k, y0 = 27 + hi * k, f = fs / 2 * N, w = 0.45 * N;
  const OL = `fill="none" stroke="${KP.old}" stroke-width="${w * 0.8}" stroke-dasharray="${w * 4} ${w * 2}"`, NL = `fill="none" stroke="${KP.neu}" stroke-width="${w}"`, NH = `fill="${KP.neu}" fill-opacity=".16" stroke="${KP.neu}" stroke-width="${w}"`;
  const all = (l, a, g = 0) => l.bodies.map((b) => kRect(X(l.ft), X(l.deep + g), b.c0 - g, b.c1 + g, a) + kRect(0, X(l.ft), b.f0, b.f1, a)).join('');
  const L = Math.min(0, X(R)) - 10;
  let s = `<defs><pattern id="kp-h" width="${2.5 * N}" height="${2.5 * N}" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V${2.5 * N}" stroke="${KP.cut}" stroke-width="${0.8 * N}"/></pattern><mask id="kp-m" maskUnits="userSpaceOnUse" x="${L}" y="${-hi}" width="${R + 20}" height="${hi - lo}"><rect x="${L}" y="${-hi}" width="${R + 20}" height="${hi - lo}" fill="#fff"/>${all(o, 'fill="#000"', gap)}</mask></defs>
    <path d="M${X(R)} ${-hi}H0V${-lo}H${X(R)}" fill="#fbf7f0" stroke="${KP.ink}" stroke-width="${w}"/><g mask="url(#kp-m)" opacity=".6">${all(n, 'fill="url(#kp-h)"', gap)}</g>
    ${all(o, OL)}${o.holes.map((h) => kHole(h.m, X(o.bs), h.y, OL)).join('')}${all(n, NL, gap)}${n.holes.map((h) => kHole(h.m, X(n.bs), h.y, ...[kSide(h.m), kSubSide(h.m)].map((v) => (v === '室内側' ? NH + ` stroke-dasharray="${w * 2} ${w}"` : NH)))).join('')}
    <path d="M${X(-20)} 0H${X(R)}" stroke="${KP.neu}" stroke-width="${w * 0.4}" stroke-dasharray="${4 * N} ${N} ${N} ${N}"/>`;
  const q = 5 * N, C1 = b0.c1 + gap, C0 = b0.c0 - gap, De = n.deep + gap;
  s += [b0.f1, b0.f0].map((y) => kDimV(0, -y, X(-3.4 * q), kn(Math.abs(y)), f, KP.neu, 0)).join('') + [C1, C0].map((y) => kDimV(0, -y, X(De + 1.6 * q), kn(Math.abs(y)), f, KP.neu, X(De))).join('');
  lv.filter((h) => Math.abs(h.y) > 1).slice(0, 2).forEach((h, i) => { s += kDimV(0, -h.y, X(-(1.8 - i * 0.9) * q), kn(Math.abs(h.y)), f, KP.neu, X(n.bs)); });
  s += kDimH(0, X(n.bs), -lo + 1.3 * q, kn(n.bs), f, KP.neu, 0) + kDimH(0, X(De), -lo + 2.7 * q, kn(De), f, KP.neu, -C0) + `<g stroke-dasharray="${w * 4} ${w * 2}">${kDimH(0, X(o.bs), -hi - 0.8 * q, kn(o.bs), f, KP.old, -(o.holes[0]?.y ?? 0))}</g>`;   // 前の錠の寸法は、白黒でも分かるように破線
  // 扉の先端から見た図
  const ex = (dir > 0 ? x0 + (R + 22) * k : x0 + 34) + 4, c = T / 2, mid = (v, y1, y2, a) => (v ? kRect(c - v / 2, c + v / 2, y1, y2, a) : ''), txL = Math.max(158, ex + T * k + 12),
    name = (y, t, hw) => { const left = ex + (c + hw + f * (0.6 + kWide(t))) * k > txL - 1; return kText(c + (left ? -1 : 1) * (hw + f * 0.6), y + f * 0.35, t, `font-size="${f}" fill="${KP.neu}"${left ? ' text-anchor="end"' : ''}`); };   // 字は線の右（線に重ねない）。右の説明にかかるときは左
  let e = '';
  if (T) e = `<g transform="translate(${ex} ${y0}) scale(${k})"><rect x="0" y="${-hi}" width="${T}" height="${hi - lo}" fill="#fbf7f0" stroke="${KP.ink}" stroke-width="${w}"/>${n.bodies.map((b) => mid(n.fw, b.f0, b.f1, `fill="#fff" stroke="${KP.neu}" stroke-width="${w}"`) + (b.bore ? `<circle cx="${c}" cy="${-(b.c0 + b.c1) / 2}" r="${b.t / 2 + gap}" ${NH}/>` : mid(b.t && b.t + 2 * gap, b.c0 - gap, b.c1 + gap, NH))).join('')}${o.bodies.map((b) => mid(o.fw, b.f0, b.f1, OL) + (b.bore ? `<circle cx="${c}" cy="${-(b.c0 + b.c1) / 2}" r="${b.t / 2}" ${OL}/>` : mid(b.t, b.c0, b.c1, OL))).join('')}
    ${kDimH(0, T, -hi - 0.8 * q, `扉厚 ${kn(T)}`, f)}${n.fw ? kDimH(c - n.fw / 2, c + n.fw / 2, -lo + 1.3 * q, '', f, KP.neu, -b0.f0) + name(-lo + 1.3 * q, `フロント ${kn(n.fw)}`, n.fw / 2) : ''}${b0.t ? kDimH(c - b0.t / 2 - gap, c + b0.t / 2 + gap, -lo + 2.7 * q, '', f, KP.neu, -C0) + name(-lo + 2.7 * q, `${b0.bore ? '丸穴 φ' : 'ケース '}${kn(b0.t + 2 * gap)}`, b0.t / 2 + gap) : ''}</g>`;
  // 右の一覧
  const tx = txL, rows = kokanRows(D, gap).filter((r) => !kIsFrame(r[0])), warn = kokanCares(D, { T, gap }).filter((v) => !kIsFrame(v)).map((v) => kWrap('・' + v, 30)).flat(), foot = 180, sec = 45, z = Math.min(13, (foot - sec - 34 - warn.length * 4.6) / rows.length), fz = Math.min(3.5, z * 0.36); let y = 30;
  let t = rows.map((r) => { const v = `<path d="M${tx} ${y - fz * 1.3}H287" stroke="#aab4c0" stroke-width=".2"/>` + kFit(tx, y, r[0], 34.5, fz, 'font-weight="700"') + kFit(tx + 36, y, r[1], 251 - tx, fz) + kFit(tx + 36, y + z * 0.41, r[2], 251 - tx, fz, `font-weight="700" fill="${r[3] ? KP.warn : KP.sub}"`); y += z; return v; }).join('');
  t += warn.map((v) => { const u = kText(tx, y + 1, v, `font-size="3.4" fill="${KP.warn}"`); y += 4.6; return u; }).join('');
  const est = [old, neu].filter((l) => l.t.read || l.t.est).map((l) => l.short), tap = neu.q.main.find((m) => m.tap);
  const notes = [`高さは、新しい錠の${D.zero}の芯を 0 とした寸法。`, gap ? `ケースの穴は、まわりに片側 ${kn(gap)} mm のすき間を足した寸法。` : 'ケースの穴は錠の寸法のまま（すき間は足していない）。', kWire(neu.q), tap ? `ハンドルの上下のタップ穴（間隔 ${kn(tap.tap)}）は、図にない。` : '', est.length ? `${est.join('・')} は、はっきりしない寸法がある。実物で測る。` : ''].filter(Boolean);
  const body = `${kText(10, 14, `切り欠き図 1　扉の側　${old.short} → ${neu.short}`, 'font-size="6" font-weight="700"')}${kText(287, 14, opt.site || '', 'font-size="4" text-anchor="end"')}${kText(tx, foot - sec + 1, '上から見た断面（ケースの所）', 'font-size="3.6" font-weight="700"')}${kSection(D, T, gap, dir, [tx, foot - sec + 2, 287 - tx, sec - 3])}${kText(tx, 22, '加工する所（mm）', 'font-size="4.2" font-weight="700"')}${t}
    <g transform="translate(${x0} ${y0}) scale(${k})">${s}</g>${e}${kText(dir > 0 ? x0 : x0 - R * k, 201, `外から見た図（扉の先端が${dir > 0 ? '左' : '右'}）`, 'font-size="3.4"')}${T ? kText(Math.max(ex, (dir > 0 ? x0 : x0 - R * k) + 53), 201, '先端から見た図', 'font-size="3.4"') : ''}
    <g transform="translate(${tx} ${foot})"><rect width="8" height="4" fill="#fdd9c6" stroke="${KP.cut}" stroke-width=".3"/>${kText(10, 3.5, '新しく削る所', 'font-size="3.2"')}<path d="M36 2h8" stroke="${KP.neu}" stroke-width=".5"/>${kText(46, 3.5, '新しい錠', 'font-size="3.2"')}<path d="M66 2h8" stroke="${KP.old}" stroke-width=".5" stroke-dasharray="1.6 .8"/>${kText(76, 3.5, '前の錠', 'font-size="3.2"')}</g>
    ${notes.map((v, i) => kText(tx, foot + 8 + i * 3.2, v, 'font-size="2.9"')).join('')}${kText(tx, 203, [T ? `扉 厚み ${kn(T)}` : '', opt.W > 0 ? `扉幅 ${kn(opt.W)}` : '', `図の縮尺 1:${kn(N)}（A4）`].filter(Boolean).join('　'), 'font-size="3"')}`;
  return { w: 297, h: 210, title: `切り欠き図 ${old.short}→${neu.short}`, svg: kSheet(297, 210, body) + (n.k ? framePaper(old, neu, opt, D) : '') };
}
const kWire = (q) => (q.notes || []).map((v) => /(\d+) ?mm 程度みる/.exec(v)).filter(Boolean).map((v) => `電気錠は、配線の分、ケースの穴に ${v[1]} mm ほど余裕を見る（図にはない）。`)[0] || '';

// 角を丸めた多角形の道すじ（紙の上の座標 [x, y, 半径]）
function kLoop(p) {
  const n = p.length, go = ([x, y], [u, v], r) => { const d = Math.hypot(u - x, v - y) || 1; return `${kn4(x + (u - x) * r / d)} ${kn4(y + (v - y) * r / d)}`; };
  return p.map((c, i) => { const a = p[(i + n - 1) % n], b = p[(i + 1) % n], r = c[2]; if (!(r > 0)) return `${i ? 'L' : 'M'}${kn4(c[0])} ${kn4(c[1])}`; const turn = (c[0] - a[0]) * (b[1] - c[1]) - (c[1] - a[1]) * (b[0] - c[0]); return `${i ? 'L' : 'M'}${go(c, a, r)}A${kn4(r)} ${kn4(r)} 0 0 ${turn > 0 ? 1 : 0} ${go(c, b, r)}`; }).join('') + 'Z';
}
const kn4 = (v) => +v.toFixed(3);
// ストライクの彫り込みの角。cr がない品は CAD 図面で未確認
const kCorner = (k) => (!k.cr ? '角の R は未確認（実物で）' : [k.cr.lip && `リップの角 2-R${kn(k.cr.lip)}`, k.cr.out && `反対側 2-R${kn(k.cr.out)}`].filter(Boolean).join('、'));
// 2 枚目: 枠の側（ストライクとトロヨケ）。扉の先端の図と同じ高さに並べる
function framePaper(old, neu, opt, D) {
  const { o, n } = D, T = opt.T > 0 ? opt.T : 0, gap = opt.gap || 0, K = n.k, about = K.box && (neu.t.read || !/^GOAL/.test(neu.layer)),   // about: トロヨケの上下の位置が目安。カタログに数字があるのは GOAL だけで、MIWA は図でストライクの真ん中にある
    P = o.k, f0 = n.bodies[0], mid = (k) => (k.y0 + k.y1) / 2, both = [K, ...(P ? [P] : [])], bh = (k) => (k.box && k.box[0]) || 0, mb = (k) => mid(k) + (k.by || 0);   // mb = トロヨケの真ん中の高さ
  const lo = Math.min(f0.f0, ...both.map((k) => k.y0)) - 14, hi = Math.max(f0.f1, ...both.map((k) => k.y1)) + 14, N = [1.5, 2, 2.5, 3, 4, 5].find((v) => (hi - lo) / v < 148) || 5, k = 1 / N, y0 = 32 + hi * k, Y = (y) => y0 - y * k, fs = 3.2, w = 0.3;
  const OL = `fill="none" stroke="${KP.old}" stroke-width=".25" stroke-dasharray="1.6 .8"`, NL = `fill="none" stroke="${KP.neu}" stroke-width=".35"`, NH = `fill="${KP.neu}" fill-opacity=".16" stroke="${KP.neu}" stroke-width=".35"`, rc = (x, a, b, c, d, at) => `<rect x="${x + a * k}" y="${Y(d)}" width="${(b - a) * k}" height="${(d - c) * k}" ${at}/>`;
  const dw = T || (n.fw || 25) + 10, d0 = 32, dc = d0 + dw * k / 2, bot = Y(lo), flip = P && strikeLip(P) * strikeLip(K) < 0;
  let s = `<rect x="${d0}" y="${Y(hi)}" width="${dw * k}" height="${(hi - lo) * k}" fill="#fbf7f0" stroke="${KP.ink}" stroke-width="${w}"/>` + (n.fw ? rc(dc, -n.fw / 2, n.fw / 2, f0.f0, f0.f1, `fill="#fff" stroke="${KP.neu}" stroke-width=".35"`) : '') + (neu.q.bolts || []).filter((b) => b.w && b.h && b.y).map((b) => { const y = b.y + f0.f0; return rc(dc, -b.w / 2, b.w / 2, y - b.h / 2, y + b.h / 2, `fill="none" stroke="${KP.neu}" stroke-width=".25"`); }).join('');
  s += kDimV(Y(0), Y(f0.f1), d0 - 6, kn(f0.f1), fs, KP.neu, d0) + kDimV(Y(0), Y(f0.f0), d0 - 6, kn(-f0.f0), fs, KP.neu, d0);
  // 枠を正面から
  const sp = strikeSpan(K), op = P ? strikeSpan(P) : [0, 0], om = flip ? [op[1], op[0]] : op, lip = strikeLip(K), ol = lip || !P ? 0 : strikeLip(P) * (flip ? -1 : 1),   // 枠の線: リップの先は枠の面とそろう（実物は同じか、少し外へ出る）。新しい方にリップがなければ、前の錠のリップから。リップのない側は 10 mm 余らせて描く
    fl = lip < 0 ? sp[0] : ol < 0 ? Math.max(sp[0], om[0]) : Math.max(sp[0], om[0]) + 10, fr = lip > 0 ? sp[1] : ol > 0 ? Math.max(sp[1], om[1]) : Math.max(sp[1], om[1]) + 10, el = Math.max(fl, om[0]), er = Math.max(fr, om[1]), a0 = d0 + dw * k + 24, ax = a0 + el * k,
    plate = (p, at, m = 1) => `<path d="${kLoop(strikeLoop(p).map(([x, y, r]) => [ax + x * m * k, Y(y + mid(p)), r * k]))}" ${at}/>`, bl = (p) => p.bl ?? p.box[1] / 2, tro = (p, at) => (p.box ? rc(ax, -bl(p), p.box[1] - bl(p), mb(p) - bh(p) / 2, mb(p) + bh(p) / 2, at) : '');
  const area = `x="${a0}" y="${Y(hi)}" width="${(el + er) * k}" height="${(hi - lo) * k}"`, f0x = ax - fl * k, f1x = ax + fr * k;
  s += `<defs><pattern id="kp-h3" width="2.5" height="2.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V2.5" stroke="${KP.cut}" stroke-width=".8"/></pattern><mask id="kp-m3" maskUnits="userSpaceOnUse" ${area}><rect ${area} fill="#fff"/>${P ? plate(P, 'fill="#000"', flip ? -1 : 1) + tro(P, 'fill="#000"') : ''}</mask></defs><rect x="${f0x}" y="${Y(hi)}" width="${f1x - f0x}" height="${(hi - lo) * k}" fill="#f3f5f8"/><path d="M${f0x} ${Y(hi)}V${bot}M${f1x} ${Y(hi)}V${bot}" stroke="${KP.ink}" stroke-width="${w}"/><g mask="url(#kp-m3)" opacity=".6">${plate(K, 'fill="url(#kp-h3)"')}</g>${P ? plate(P, OL, flip ? -1 : 1) + tro(P, OL) : ''}${tro(K, NH)}${plate(K, NL)}`
    + (K.screw ? [-1, 1].map((q) => `<circle cx="${ax}" cy="${Y(mid(K) + (K.sy || 0) + q * (K.H / 2 - K.screw[0]))}" r="${K.screw[1] / 2 * k}" ${NL}/>`).join('') : '');
  const e0 = a0 + (el + er) * k, t1 = mb(K) + bh(K) / 2, t0 = mb(K) - bh(K) / 2, sg = (v) => (v > 0.05 ? '+' : '') + kn(v);
  s += [K.y1, K.y0].map((y) => kDimV(Y(0), Y(y), a0 - 5, sg(y), fs, KP.neu, ax)).join('');
  const wide = (a, b, y, t) => kDimH(ax + a * k, ax + b * k, y, '', fs, KP.neu, y - 4) + kText(ax + Math.max(a, b) * k + 1.8, y + 1.1, t, `font-size="${fs}" fill="${KP.neu}"`);   // 字は線の右（線に重ねない）
  s += wide(-sp[0], sp[1], bot + 6, `ストライク ${kn(sp[0] + sp[1])}`) + (K.box ? wide(-bl(K), K.box[1] - bl(K), bot + 12, `トロヨケ ${kn(K.box[1])}`) : '');
  // 枠の断面（横から）: トロヨケの深さ
  const c0 = e0 + 26, dp = K.box && K.box[2], pd = P && P.box && P.box[2], cw = Math.max(dp || 20, pd || 0) + 14;
  s += `<rect x="${c0}" y="${Y(hi)}" width="${cw * k}" height="${(hi - lo) * k}" fill="#f3f5f8"/><path d="M${c0} ${Y(hi)}V${bot}" stroke="${KP.ink}" stroke-width="${w * 1.6}"/>${pd ? rc(c0, 0, pd, mb(P) - bh(P) / 2, mb(P) + bh(P) / 2, OL) : ''}${K.box ? rc(c0, 0, dp || 20, t0, t1, dp ? NH : NH + ' stroke-dasharray="1 .8"') : ''}<path d="M${c0} ${Y(K.y1)}V${Y(K.y0)}" stroke="${KP.neu}" stroke-width=".9"/>`;
  if (K.box) s += [t1, t0].map((y) => kDimV(Y(0), Y(y), c0 - 5, sg(y), fs, KP.neu, c0)).join('') + (dp ? kDimH(c0, c0 + dp * k, bot + 6, '', fs, KP.neu, Y(t0)) + kText(c0, bot + 11, `深さ ${kn(dp)}`, `font-size="${fs}" fill="${KP.neu}"`) : kText(c0, bot + 6, '深さ 要実測', `font-size="${fs}" fill="${KP.warn}"`));
  else s += kText(c0, Y(0) - 3, 'トロヨケ 要実測', `font-size="${fs}" fill="${KP.warn}"`);
  const c1 = c0 + cw * k; s += `<path d="M${d0 - 10} ${Y(0)}H${c1 + 2}" stroke="${KP.neu}" stroke-width=".18" stroke-dasharray="4 1 1 1"/>` + [[dc, '扉の先端'], [ax, '枠の正面'], [(c0 + c1) / 2, '枠の断面' + (about ? '（高さは目安）' : '')]].map(([x, t]) => kText(x, 28, t, 'font-size="3.6" font-weight="700" text-anchor="middle"')).join('');
  // 右の一覧
  const tx = Math.max(180, c1 + 10), nx = tx + 27, wr = Math.max(14, Math.floor((287 - tx) / 3.5) - 1), box = (p) => `高さ ${kn(p.box[0])}・幅 ${kn(p.box[1])}・深さ ${p.box[2] ? kn(p.box[2]) : '要実測'}`, rows = kokanRows(D, gap).filter((r) => kIsFrame(r[0])); let y = 30;
  const line = (h, l) => { let v = `<path d="M${tx} ${y - 4.6}H287" stroke="#aab4c0" stroke-width=".2"/>` + kText(tx, y, h, 'font-size="3.4" font-weight="700"'); for (const [t, c] of l) { v += kText(nx, y, t, `font-size="3.4"${c ? ` font-weight="700" fill="${c}"` : ''}`); y += 5; } y += 4; return v; }, st = [...rows[0]], side = P && !flip ? Math.max(sp[0] - op[0], sp[1] - op[1]) : 0;
  if (side > 0.05) { st[2] = (st[3] ? st[2] + '、' : '') + `横へ ${kn(side)}`; st[3] = true; }
  let t = line('ストライク', [[`長さ ${kn(K.H)}・幅 ${kn(sp[0] + sp[1])}`], ...(kCorner(K) ? [[kCorner(K)]] : []), [`高さ ${sg(K.y0)}〜${sg(K.y1)}`], [st[2], st[3] ? KP.warn : KP.sub]]);
  if (K.box) t += line('トロヨケの穴', [[box(K)], [`高さ ${sg(t0)}〜${sg(t1)}${about ? '（目安）' : ''}`], [rows[1][2], rows[1][3] ? KP.warn : KP.sub], ...(P && P.box ? [[`前は ${box(P)}`]] : [])]); else t += line('トロヨケの穴', [['要実測', KP.warn]]);
  t += line('ねじ', [[K.screw ? `${K.sy ? `上の端から ${kn(K.screw[0] - K.sy)}・下の端から ${kn(K.screw[0] + K.sy)}` : `上下の端から ${kn(K.screw[0])}`}・M${kn(K.screw[1])}（間隔 ${kn(K.H - 2 * K.screw[0])}）` : '（実物で）']]);
  const say = (l, c) => l.map((v) => kWrap('・' + v, wr)).flat().map((v) => { const u = kText(tx, y, v, `font-size="3.2"${c ? ` fill="${c}"` : ''}`); y += 4.5; return u; }).join('');
  t += say([...kokanCares(D, { T, gap }).filter(kIsFrame), ...(about ? ['トロヨケの上下の位置は目安。カタログに数字がなく、図からストライクの真ん中とした。彫る前に実物で確かめる。'] : [])], KP.warn); y += 1;
  t += say(['左右の位置は、扉を閉めたときのフロントの芯に合わせる。', ...(lip ? ['ストライクの張り出し（リップ）は、扉の勝手で左右が逆になる。', 'リップの先は、枠の面と同じか、少し外へ出る（図は同じに描いた）。引っ込むときは、張り出しの長い品にする。', '張り出しの長さは、片開きの扉で見ている。両開きの扉は、合う品が変わることがある。'] : []), K.box?.[3] ? `ストライクの彫り込みは、深さ ${kn(K.box[3])}（板とトロヨケのつばの厚み）。` : 'ストライクを彫り込む深さは、板の厚み（実物で測る）。', `トロヨケの深さは、ストライクの表から。${K.step ? '上の方は浅い。' : ''}`]);
  const est = [old, neu].filter((l) => l.t.read || l.t.est).map((l) => l.short); if (est.length) t += say([`${est.join('・')} は、はっきりしない寸法がある。実物で測る。`]);
  const body = `${kText(10, 14, `切り欠き図 2　枠の側　${old.short} → ${neu.short}`, 'font-size="6" font-weight="700"')}${kText(287, 14, opt.site || '', 'font-size="4" text-anchor="end"')}${kText(tx, 22, '枠の加工（mm）', 'font-size="4.2" font-weight="700"')}${t}${s}
    <g transform="translate(${tx} 190)"><rect width="8" height="4" fill="#fdd9c6" stroke="${KP.cut}" stroke-width=".3"/>${kText(10, 3.5, '新しく削る所', 'font-size="3.2"')}<path d="M36 2h8" stroke="${KP.neu}" stroke-width=".5"/>${kText(46, 3.5, '新しい錠', 'font-size="3.2"')}<path d="M66 2h8" stroke="${KP.old}" stroke-width=".5" stroke-dasharray="1.6 .8"/>${kText(76, 3.5, '前の錠', 'font-size="3.2"')}</g>${kText(tx, 202, `高さは、新しい錠の${D.zero}の芯が 0　図の縮尺 1:${kn(N)}（A4）`, 'font-size="3"')}`;
  return kSheet(297, 210, body);
}

// ---------- エスカ図面（A4 縦。入るときは原寸）。st = 自作中の板 { v, t } ----------
function escPaper(old, neu, st) {
  const v = st.v, o = v.ord, main = neu.q.main.map((m, i) => ({ m, d: v.ds[i], on: !(v.off || [])[i], y: v.ay + m.y - Math.min(...neu.q.main.map((p) => p.y)), x: v.ax + (m.dx || 0) })).filter((h) => h.on), ex = ownEx(v), sc = ownScrews(v);
  const uniq = (l) => [...new Set(l.map(kn))].sort((a, b) => a - b).join('・'), hair = /ヘアーライン/.test(o.mat), one = Math.abs(v.ax - v.W / 2) > 0.05 || ex.some((h) => Math.abs(h.dx + v.ax - v.W / 2) > 0.05);
  const info = [['品名', `エスカッション（${old.short} → ${neu.short} 用）`], ['材質', (o.mat || '（未定）') + (hair ? `（${o.dir}目）` : '')], ['板厚・数量', `${kn(o.t)} mm・${o.qty} 枚`], ['角', v.r ? `R${kn(v.r)}` : '角のまま'],
    ['ビスの穴', sc.length ? `${sc.length}-φ${kn(ESC_RULE.screwD)}（M4 皿ビス・皿 φ${kn(ESC_RULE.screwCsk)}）　左から ${uniq(sc.map((p) => p[0]))}、下から ${uniq(sc.map((p) => p[1]))}` : 'なし'],
    ...ex.map((h, i) => [`追加の穴 ${i + 1}`, `${h.t === 'rect' ? `${kn(h.w)}×${kn(h.h)}${h.r ? `・角 R${kn(h.r)}` : ''}` : `φ${kn(h.d)}`}　芯は 左から ${kn(v.ax + h.dx)}、下から ${kn(v.ay + h.dy)}`]), ['現場名', o.site || ''], ['希望納期', o.due || '']];
  const rh = info.length > 13 ? 5 : 7, top = 289 - info.length * rh, N = [1, 2, 2.5, 5].find((k) => v.W / k <= 118 && v.H / k <= top - 66) || 5, k = 1 / N, x0 = (210 - v.W * k) / 2 + 4, y1 = 40, X = (x) => x0 + x * k, Y = (y) => y1 + (v.H - y) * k, fs = 3.6;
  let d = kDimH(X(0), X(v.W), y1 - 10, kn(v.W), fs, KP.ink, y1) + kDimV(Y(0), Y(v.H), x0 - 14 - main.length * 7, kn(v.H), fs, KP.ink, x0);
  const row = [...main].sort((a, b) => a.y - b.y); let low = Y(0);   // low = 右の説明の、いちばん下
  row.forEach((h, i) => {
    const r = (h.d || h.m.dia || h.m.eye?.d || 10) / 2 * k, s = kSize({ ...h.m, d: h.d, pill: null }) + (h.m.tap && v.tap ? `・上下にも 2-φ${kn(h.m.pair.d)}` : '');
    low = Math.max(low, Y(h.y) + r * 0.71 + 6.2 + (s.split('・').length - 1) * 4.6);
    d += kDimV(Y(0), Y(h.y), x0 - 8 - i * 7, kn(h.y), fs, KP.ink, X(h.x)) + `<path d="M${X(h.x) - r - 3} ${Y(h.y)}h${r * 2 + 6}M${X(h.x)} ${Y(h.y) - r - 3}v${r * 2 + 6}" stroke="${KP.sub}" stroke-width=".18" stroke-dasharray="4 1 1 1"/><path d="M${X(h.x) + r * 0.71} ${Y(h.y) + r * 0.71}L${X(v.W) + 4} ${Y(h.y) + r * 0.71 + 5}h2" fill="none" stroke="${KP.ink}" stroke-width=".22"/>`
      + s.split('・').map((u, j) => kText(X(v.W) + 7, Y(h.y) + r * 0.71 + 6.2 + j * 4.6, u, 'font-size="3.6"')).join('');
  });
  if (row.length) d += kDimH(X(0), X(row[0].x), Y(0) + 9, kn(row[0].x), fs, KP.ink, Y(row[0].y));
  ex.forEach((h, i) => { d += kText(X(v.ax + h.dx), Y(v.ay + h.dy) + 1.3, String(i + 1), `font-size="3.6" text-anchor="middle" fill="${KP.neu}" font-weight="700"`); });
  if (sc.length) { const p = sc.reduce((a, b) => (b[0] + b[1] > a[0] + a[1] ? b : a)); d += kDimH(X(p[0]), X(v.W), y1 - 3, kn(v.W - p[0]), fs, KP.ink, Y(p[1])) + kDimV(Y(p[1]), y1, X(v.W) + 6, kn(v.H - p[1]), fs, KP.ink, X(p[0])); }
  const sh = templateShapes(st.t).map((g) => (g.t === 'l' ? `<path d="M${X(g.a.x)} ${Y(g.a.y)}L${X(g.b.x)} ${Y(g.b.y)}"/>` : g.t === 'c' ? `<circle cx="${X(g.c.x)}" cy="${Y(g.c.y)}" r="${g.r * k}"/>` : (() => { const a = G.add(g.c, G.polar(g.r, g.a0)), b = G.add(g.c, G.polar(g.r, g.a1)); return `<path d="M${X(a.x)} ${Y(a.y)}A${g.r * k} ${g.r * k} 0 ${G.wrap2pi(g.a1 - g.a0) > Math.PI ? 1 : 0} 0 ${X(b.x)} ${Y(b.y)}"/>`; })())).join('');
  // 角の丸み: 4 か所とも同じなので、右下の角から 1 か所だけ引き出す
  const ry = Math.max(Y(0) + 4.2, low + 4.6), rc = v.r * k * (1 - Math.SQRT1_2);
  if (v.r > 0) d += `<path d="M${X(v.W) - rc} ${Y(0) - rc}L${X(v.W) + 4} ${ry - 1.2}h2" fill="none" stroke="${KP.ink}" stroke-width=".22"/>` + kText(X(v.W) + 7, ry, `4-R${kn(v.r)}`, 'font-size="3.6"');
  const hx = X(v.W) + 10, hy = ry + 2.8;
  const body = `${kText(11, 15, 'エスカ図面', 'font-size="6.5" font-weight="700"')}${kText(199, 15, `${N === 1 ? '原寸 1:1' : `縮尺 1:${kn(N)}`}（A4）　単位 mm`, 'font-size="3.8" text-anchor="end"')}${kText(11, 22, `扉の外から見た図${one ? '。内側に付ける板は左右が逆' : ''}`, 'font-size="3.6"')}
    <g fill="none" stroke="${KP.ink}" stroke-width=".35">${sh}</g>${d}${hair ? `<path d="${o.dir === '縦' ? `M${hx} ${hy}v14` : `M${hx - 14} ${hy + 7}h14`}" stroke="${KP.sub}" stroke-width=".5"/>${kText(hx + 3, hy + 8.2, `目の向き ${o.dir}`, 'font-size="3.4"')}` : ''}
    ${info.map((r, i) => `<path d="M11 ${top + i * rh}H199" stroke="#aab4c0" stroke-width=".25"/>` + kText(13, top + (i + 0.7) * rh, r[0], `font-size="${rh * 0.53}" font-weight="700"`) + kText(42, top + (i + 0.7) * rh, r[1], `font-size="${rh * 0.53}"`)).join('')}`;
  return { w: 210, h: 297, N, title: `エスカ図面 ${old.short}→${neu.short}`, svg: kSheet(210, 297, body) };
}

// ---------- 印刷の画面（見本つき）。kind = 'cut' | 'esc' ----------
function kokanDialog(kind, old, neu, st) {
  closeNewDialog(); const was = kokanOf(old, neu) || {}, cut = kind === 'cut', v = { T: 40, W: '', gap: 0, site: doc.sheet?.fields?.title || '', ...was }, dlg = document.createElement('div'); dlg.id = 'new-dlg';
  const inp = (k, l, num) => `<label>${l}<input name="${k}" ${num ? 'type="number" step="any" min="0" inputmode="decimal"' : ''} value="${escHtml(v[k] ?? '')}"></label>`;
  dlg.innerHTML = `<form class="print kokan"><h3>${cut ? '切り欠き図（作業者用）' : 'エスカ図面（金物屋用）'} <span class="scope">${cut ? 'A4 横・2 枚' : 'A4 縦'}</span></h3><div class="pv"></div>
    ${cut ? `<div class="kp-in">${inp('T', '扉の厚み', 1)}${inp('W', '扉の幅', 1)}${inp('gap', 'ケースの穴のすき間（片側）', 1)}${inp('site', '現場名')}</div><p class="note">寸法は錠のテンプレートから入ります。すき間は 0 なら錠の寸法のままです。</p>` : '<p class="note">材質・厚み・数量・現場名・希望納期は、「自作する」の「発注の内容」で変えられます。</p>'}
    <p class="note">次の画面で「倍率: 100%」「余白: なし」にします。PDF にするときは、送り先を「PDF に保存」にします。</p><div class="btns"><button type="button" class="cancel">キャンセル</button><button type="submit" class="ok">印刷・PDF</button></div></form>`;
  document.body.appendChild(dlg); const form = dlg.querySelector('form'); let P;
  const read = () => { const o = {}; for (const k of ['T', 'W', 'gap']) o[k] = form[k].value.trim() === '' ? (k === 'gap' ? 0 : '') : Math.max(0, +form[k].value); o.site = form.site.value.trim(); return o; };
  const sync = () => { P = cut ? cutPaper(old, neu, read()) : escPaper(old, neu, st); form.querySelector('.pv').innerHTML = P.svg; }; sync(); form.addEventListener('input', sync);
  dlg.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Escape') closeNewDialog(); });
  dlg.querySelector('.cancel').addEventListener('click', closeNewDialog); dlg.addEventListener('pointerdown', (ev) => { if (ev.target === dlg) closeNewDialog(); });
  form.addEventListener('submit', (ev) => { ev.preventDefault(); kokanSave(old, neu, { ...(cut && read()), ...(st && { own: st.v }) }); closeNewDialog(); printSheet(P.svg, P.w, P.h, P.title); toast(`印刷: ${P.title}。印刷の画面で「倍率: 100%（実際のサイズ）」「余白: なし」にしてください`); });
  form.querySelector('.ok').focus();
}
