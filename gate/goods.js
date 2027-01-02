// 使う商品: 扉ごとに、品と数を図を見ながら選ぶ。選んだ品は、現場全体で合計した一覧（見積用）になる。
// 金額は入れない。外のサービスにもつながない（2026/12/30 利用者の希望）。
//   扉の goods = [{ u 印, id 一覧の品（自分で書いた品は空）, m メーカー, n 品名, code 品番, bs バックセット, col 色・仕上げなど, k 数 }]
//   品名は選んだときのものを写して持つ。一覧（goods-data.js）から品がなくなっても、名前は残る。
//   左右の勝手は商品には持たない。扉の開く向き（施工で変わる扉は、施工後）をそのまま使う。同じことを 2 回選ぶと食い違うため。
import { GOODS } from './goods-data.js';
import { swingList, swingOf, swingAfter, swingSvg } from './swing.js';

const TABS = ['錠ケース', 'エスカ・部材', 'シリンダー', '電気・機器'], OWN = TABS.length;   // OWN = 前に書いた品
const LIST = GOODS.map(([id, tab, maker, name, code, sets, bs, use, box, d]) => ({ id, tab, maker, name, code, sets, bs, use, box, d }));
const BY = new Map(LIST.map((g) => [g.id, g]));
export const goodsOf = (it) => (Array.isArray(it?.goods) ? it.goods : []);
export const goodName = (g) => [g.m, g.n].filter(Boolean).join(' ');
const spec = (g) => [g.bs && `BS${g.bs}`, g.col].filter(Boolean).join('　');
export const goodsLines = (it) => goodsOf(it).map((g) => `${[goodName(g), spec(g)].filter(Boolean).join(' ')} ×${g.k}`);   // 1 品ずつ（色などに「、」が入ることがあるので、つなげたものを切り分けない）
export const goodsText = (it) => goodsLines(it).join('、');
const hand = (g) => (BY.get(g.id)?.tab ?? 0) === 0;   // 向きを出す品: 錠ケースと、自分で書いた品
const isLock = (g) => BY.get(g.id)?.tab === 0;          // 錠（1 枚の扉に 1 つがふつう。2 つになるのは 2 ロックの扉だけ）
const swingFor = (it) => swingAfter(it) || it;        // 商品に使う向き
// 錠の名前（例「MIWA AL4M」）から、その錠にある BS。一覧にない錠は空。ALV は形ごとに分かれているので、全部を合わせる
export function lockSets(lock) {
  const [, mk, c] = /^(\S+) (.+)$/.exec(lock || '') || [];
  if (!c) return [];
  return [...new Set(LIST.filter((g) => g.tab === 0 && g.maker === mk && (g.name.startsWith(`${c} ケース`) || (c === 'ALV' && /^ALV/.test(g.name)))).flatMap((g) => g.sets))].sort((a, b) => a - b).map(String);
}
const useOf = (g) => BY.get(g.id)?.use || '';

const pic = (id, cls = '') => {
  const g = BY.get(id);
  if (!g) return cls ? '' : '<svg class="g-pic" viewBox="0 0 62 62" aria-hidden="true"><path d="M14 48l4-12 22-22 8 8-22 22zM34 20l8 8"/></svg>';
  const [x, y, w, h] = g.box.split(' ').map(Number), p = Math.max(w, h) * 0.04;
  return `<svg class="g-pic ${cls}" viewBox="${x - p} ${y - p} ${w + 2 * p} ${h + 2 * p}" aria-hidden="true"><path d="${g.d}"/></svg>`;
};

// 扉の画面の「使う商品」の中身
export function goodsCards(it, esc) {
  return goodsOf(it).map((g) => `<button type="button" class="g-card" data-good="${esc(g.u)}">${pic(g.id)}<span>${useOf(g) ? `<em>${esc(useOf(g))}</em>` : ''}<b>${esc(goodName(g))}</b>${spec(g) ? `<small>${esc(spec(g))}</small>` : ''}</span><strong aria-label="数">${g.k}</strong></button>`).join('')
    + '<button type="button" class="g-card g-add" data-good="">＋ 商品を足す</button>';
}

// 商品を選ぶ・直すシート。u = 直す品の印（空なら足す）。
// h = { set(goods) 扉に入れる, setSwing(欄, 印) 開く向きを変える, own 前に書いた品の名前 }
export function goodsSheet(it, u, x, h) {
  const { esc } = x, old = goodsOf(it).find((g) => g.u === u);
  const S = { tab: 0, mk: '', q: '', cur: old ? { ...old } : null, swing: false };
  const s = x.openSheet('<div class="g-head"><button type="button" class="g-back"></button><b></b><button type="button" data-x aria-label="閉じる">✕</button></div><div class="g-body"></div>');
  s.el.querySelector('.sheet').classList.add('g-sheet');
  const body = s.el.querySelector('.g-body'), q = (v) => s.el.querySelector(v);

  const hits = () => {
    const w = S.q.trim().toLowerCase().split(/\s+/).filter(Boolean), ok = (t) => w.every((v) => t.toLowerCase().includes(v));
    return { all: LIST.filter((g) => (w.length ? ok(`${g.maker} ${g.name} ${g.code} ${g.use}`) : g.tab === S.tab)), own: h.own.filter((n) => (w.length ? ok(n) : S.tab === OWN)) };
  };
  const rows = () => {
    const { all, own } = hits(), mks = [...new Set(all.map((g) => g.maker))].sort();
    if (!mks.includes(S.mk)) S.mk = '';
    const l = all.filter((g) => !S.mk || g.maker === S.mk).sort((a, b) => (a.maker < b.maker ? -1 : a.maker > b.maker ? 1 : 0)), name = S.q.trim();
    q('[data-mks]').innerHTML = mks.length > 1 ? ['', ...mks].map((m) => `<button type="button" class="chip ${m === S.mk ? 'on' : ''}" data-mk="${esc(m)}">${esc(m || 'すべて')}</button>`).join('') : '';
    q('[data-tabs]').innerHTML = [...TABS, ...(h.own.length ? ['前に書いた品'] : [])].map((t, i) => `<button type="button" class="chip ${!name && i === S.tab ? 'on' : ''}" data-tab="${i}">${t}</button>`).join('');
    q('[data-rows]').innerHTML = `<button type="button" class="g-card g-add" data-own="${esc(name)}">${name ? `「${esc(name)}」をこの名前で足す` : '✎ ほかの品を書く'}</button>`
      + (S.mk ? [] : own).map((n) => `<button type="button" class="g-card" data-own="${esc(n)}">${pic('')}<span><b>${esc(n)}</b><small>前に書いた品</small></span></button>`).join('')
      + l.map((g) => `<button type="button" class="g-card" data-pick="${esc(g.id)}">${pic(g.id)}<span>${g.use ? `<em>${esc(g.use)}</em>` : ''}<b>${esc(`${g.maker} ${g.name}`)}</b>${g.code ? `<small>${esc(g.code)}</small>` : ''}</span></button>`).join('');
  };
  const swing = () => {
    const w = swingFor(it), cur = swingOf(w), l = swingList(it);
    if (!l.length) return it.openType ? '' : '<div class="fld full"><span>扉の開く向き</span><small>扉の「情報」で「開き方」を選ぶと、ここで向きを図で選べます</small></div>';
    return `<div class="fld full"><span>扉の開く向き${swingAfter(it) ? '（施工後）' : ''}</span>${cur && !S.swing ? `<div class="g-swing">${swingSvg(cur)}<button type="button" class="btn sm" data-swopen>変える</button></div>`
      : `<div class="swings">${l.map((o) => `<button type="button" class="swing ${o === cur ? 'on' : ''}" data-sw="${o.v}" aria-pressed="${o === cur}">${swingSvg(o)}</button>`).join('')}</div>`}</div>`;
  };
  const draw = () => {
    const c = S.cur, g = c && BY.get(c.id);
    q('.g-back').textContent = c && !old ? '‹ 戻る' : ''; q('.g-head b').textContent = !c ? '商品を選ぶ' : old ? '商品を直す' : 'くわしく';
    if (!c) {
      body.innerHTML = `<div class="g-find"><input type="search" placeholder="品名・品番でさがす" aria-label="品名・品番でさがす" value="${esc(S.q)}" autocomplete="off"><div class="chips" data-tabs></div><div class="chips" data-mks></div></div><div class="g-rows" data-rows></div><p class="notice">${x.NOTICE}</p>`;
      rows();
      q('[type=search]').addEventListener('input', (e) => { S.q = e.target.value; rows(); body.scrollTop = 0; });
    } else {
      const sets = g?.sets.length ? g.sets.map(String) : [];
      body.innerHTML = `<form class="sheet-form g-form" novalidate>${pic(c.id, 'big')}
        ${c.id ? `<div>${useOf(c) ? `<em>${esc(useOf(c))}</em>` : ''}<b>${esc(goodName(c))}</b>${c.code ? `<small>${esc(c.code)}</small>` : ''}</div>` : `<label class="fld full"><span>メーカーと品名</span><input name="n" value="${esc(c.n)}" placeholder="例: メーカー名 品番" autocomplete="off"></label>`}
        ${sets.length ? `<div class="fld full"><span>バックセット</span><div class="chips g-wrap">${sets.map((v) => `<button type="button" class="chip ${v === c.bs ? 'on' : ''}" data-bs="${v}" aria-pressed="${v === c.bs}">${v}</button>`).join('')}</div></div>` : ''}
        ${hand(c) ? swing() : ''}
        <label class="fld full"><span>色・仕上げ・扉の厚みなど</span><input name="col" value="${esc(c.col)}" placeholder="例: シルバー、扉厚 40" autocomplete="off"></label>
        <div class="fld full"><span>数</span><div class="g-num"><button type="button" data-k="-1" aria-label="減らす">−</button><input name="k" type="number" inputmode="numeric" min="1" max="999" value="${c.k}" aria-label="数"><button type="button" data-k="1" aria-label="増やす">＋</button></div><small class="g-two" data-two hidden></small></div>
        <div class="row">${old ? '<button type="button" class="btn danger" data-del>外す</button>' : ''}<button class="btn primary">${old ? '決定' : 'この扉に入れる'}</button></div><p class="notice">${x.NOTICE}</p></form>`;
      two();
    }
  };
  // 錠が 2 つ以上になるときだけ、ひとこと出す（止めはしない）
  const two = () => {
    const box = q('[data-two]'), c = S.cur; if (!box || !c) return;
    const k = num(q('[name=k]').value), same = isLock(c) ? goodsOf(it).filter((g) => g.u !== c.u && g.id === c.id).reduce((n, g) => n + g.k, 0) : 0;
    box.hidden = !isLock(c) || k + same < 2;
    box.textContent = box.hidden ? '' : same ? `この扉には、同じ錠がもう ${same} つ入っています。2 ロックの扉ですか？` : `同じ錠が ${k} つになります。2 ロックの扉ですか？ ふつうは 1 です。`;
  };
  const num = (v) => Math.min(999, Math.max(1, Math.round(+v) || 1));
  const read = () => { const f = body.querySelector('form'); if (!f) return; if (f.elements.n) S.cur.n = f.elements.n.value; S.cur.col = f.elements.col.value; S.cur.k = num(f.elements.k.value); };
  const redraw = () => { const t = body.scrollTop; read(); draw(); body.scrollTop = t; };
  const open = (g) => { S.cur = { u: x.uid(), id: '', m: '', n: '', code: '', bs: '', col: '', k: 1, ...g }; S.swing = false; draw(); body.scrollTop = 0; if (!S.cur.id && !S.cur.n) body.querySelector('[name=n]').focus(); };
  s.el.addEventListener('click', (e) => {
    const b = e.target.closest('button'), d = b?.dataset;
    if (e.target === s.el || (d && 'x' in d)) return s.close();
    if (!b) return;
    if (b.classList.contains('g-back')) { if (S.cur && !old) { S.cur = null; draw(); } }
    else if (d.tab) { S.tab = +d.tab; S.q = ''; q('[type=search]').value = ''; rows(); body.scrollTop = 0; }
    else if ('mk' in d) { S.mk = d.mk; rows(); body.scrollTop = 0; }
    else if ('own' in d) open({ n: d.own });
    else if (d.pick) { const g = BY.get(d.pick); open({ id: g.id, m: g.maker, n: g.name, code: g.code, bs: g.bs ? String(g.bs) : '' }); }
    else if (d.bs) { S.cur.bs = d.bs; redraw(); }
    else if (d.k) { const f = body.querySelector('[name=k]'); f.value = num(num(f.value) + +d.k); two(); }
    else if ('swopen' in d) { S.swing = true; redraw(); }
    else if (d.sw) { h.setSwing(swingAfter(it) ? 'newSwing' : 'swing', d.sw); S.swing = false; redraw(); }
    else if ('del' in d) { h.set(goodsOf(it).filter((g) => g.u !== u)); s.close(); }
  });
  s.el.addEventListener('input', (e) => { if (e.target.name === 'k') two(); });
  s.el.addEventListener('submit', (e) => {
    e.preventDefault(); read();
    const c = { ...S.cur, n: S.cur.n.trim(), col: S.cur.col.trim() };
    if (!c.n) { x.toast('品名を書いてください'); return body.querySelector('[name=n]')?.focus(); }
    const l = goodsOf(it);
    h.set(l.some((g) => g.u === c.u) ? l.map((g) => (g.u === c.u ? c : g)) : [...l, c]); s.close();
  });
  draw();
}

// これまでに自分で書いた品の名前（新しい扉のものから）
export const ownGoods = (items) => [...new Set([...items].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).flatMap((i) => goodsOf(i).filter((g) => !g.id).map(goodName)))].slice(0, 60);

// 現場全体の合計。同じ品・同じバックセット・同じ色などを 1 行にし、向きは図ごとに数を分ける
export function goodsTotal(doors) {
  const m = new Map();
  for (const it of doors) for (const g of goodsOf(it)) {
    const key = JSON.stringify([goodName(g), g.bs || '', g.col || '']);
    if (!m.has(key)) m.set(key, { g, n: 0, doors: [], swings: new Map() });
    const r = m.get(key); r.n += g.k;
    if (!r.doors.includes(it)) r.doors.push(it);
    if (hand(g)) { const o = swingOf(swingFor(it)), v = o?.v || ''; r.swings.set(v, { o, n: (r.swings.get(v)?.n || 0) + g.k }); }
  }
  const at = (g) => BY.get(g.id)?.tab ?? OWN;
  return [...m.values()].sort((a, b) => at(a.g) - at(b.g) || (goodName(a.g) < goodName(b.g) ? -1 : 1));
}
// 報告書 PDF 用: 現場全体の合計を、表の行（文字だけ）にする
export const goodsRows = (doors, noCode) => goodsTotal(doors).map((r) => ({
  name: [useOf(r.g) && `【${useOf(r.g)}】`, goodName(r.g)].filter(Boolean).join(' '), spec: [spec(r.g), r.g.code].filter(Boolean).join('\n'),
  swing: [...r.swings.values()].map((v) => `${v.o ? v.o.text.replace('室外から見て、', '') : '向き 未定'} ×${v.n}`).join('\n'),
  doors: r.doors.map((i) => i.code || noCode(i)).join('、'), n: String(r.n),
}));
export function goodsListSheet(p, doors, x) {
  const { esc } = x, l = goodsTotal(doors), code = (i) => i.code || x.noCode(i), none = doors.filter((i) => !goodsOf(i).length);
  const s = x.openSheet(`<div class="g-head"><button type="button" class="g-back"></button><b>使う商品の一覧</b><button type="button" data-x aria-label="閉じる">✕</button></div><div class="g-body"><p class="g-site">${esc(p.name)}</p>
    ${l.length ? `<table class="g-table"><tr><th>品名</th><th>扉</th><th>数</th></tr>${l.map((r) => `<tr><td>${useOf(r.g) ? `<em>${esc(useOf(r.g))}</em>` : ''}${esc(goodName(r.g))}<small>${esc([spec(r.g), r.g.code].filter(Boolean).join('　'))}</small>${r.swings.size ? `<div class="g-ways">${[...r.swings.values()].map((v) => `<span>${v.o ? swingSvg(v.o) : '<i>向き 未定</i>'}<b>${v.n}</b></span>`).join('')}</div>` : ''}</td><td>${r.doors.map((i) => `<span>${esc(code(i))}</span>`).join('、')}</td><td>${r.n}</td></tr>`).join('')}</table>`
    : '<p class="g-none">まだ商品が入っていません。扉を開いて「使う商品」から足してください。</p>'}
    ${l.length && none.length ? `<p class="g-none">商品がまだ入っていない扉（${none.length}）: ${none.map((i) => esc(code(i))).join('、')}</p>` : ''}${l.length ? `<p class="notice">${x.NOTICE}</p>` : ''}</div>`);
  s.el.querySelector('.sheet').classList.add('g-sheet', 'wide');
  s.el.addEventListener('click', (e) => { if (e.target === s.el || e.target.closest('[data-x]')) s.close(); });
}
