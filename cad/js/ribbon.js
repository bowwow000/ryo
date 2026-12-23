'use strict';
// ============================================================
// 上のメニューを画面の幅に合わせる
//   入りきらないときは、欄ごとに 4 個 → 3 個（スマホではさらに 2 個・1 個）まで減らす
//   欄の名前を押すと、その欄の全部のアイコンが出る。そこで固定すると、狭くても上に残る
// ============================================================
let ribPins = { items: [], groups: [] };   // items: 固定したアイコン / groups: 全部出したままの欄
const ribKey = () => SETTINGS_KEY + '.ribbon';   // 3D 版の中のスケッチ画面でも覚える
const loadRibPins = () => { const v = safeJSON(localStorage.getItem(ribKey())) || {}, l = (a) => (Array.isArray(a) ? a : []); ribPins = { items: l(v.items), groups: l(v.groups) }; };
const saveRibPins = () => { try { localStorage.setItem(ribKey(), JSON.stringify(ribPins)); } catch { /* */ } };
// 減らしたときに残す順（書いていない品は、並びの順でこのあと）
const RIB_FIRST = {
  ファイル: ['save', 'open', 'tpl', 'print'], 作成: ['line', 'rect', 'circle', 'text'], 修正: ['trim', 'tidy', 'offset', 'fillet'],
  拘束: ['con-hv', 'con-coin', 'con-coll', 'con-fix'], 重ね合わせ: ['place', 'recommend', 'overlay', 'move'],
};
// 減らす順。使う回数が少ない欄から
const RIB_SHRINK = ['重ね合わせ', 'ファイル', '修正', '作成', '拘束', '選択', '編集'];

function ribbonShow(gEl, max) {
  const g = RIBBON.find((x) => x.group === gEl.dataset.group), btns = [...gEl.querySelectorAll('.rbtn')], ids = btns.map((b) => b.dataset.id);
  const rank = (id) => { const f = RIB_FIRST[g.group] || [], i = f.indexOf(id); return (ribPins.items.includes(id) ? 0 : 100) + (i < 0 ? 50 + ids.indexOf(id) : i); };
  // 固定したアイコンは、4 個・3 個に減らすときは数を超えても残す
  const n0 = g.compact ? (max > 4 ? max : max > 2 ? 4 : 2) : max;   // 小さいアイコンの欄は 2 段なので、偶数にする
  const n = max > 2 ? Math.max(n0, ids.filter((id) => ribPins.items.includes(id)).length) : n0;
  const keep = new Set([...ids].sort((a, b) => rank(a) - rank(b)).slice(0, n)), hid = ids.length - Math.min(n, ids.length);
  for (const b of btns) b.classList.toggle('off', !keep.has(b.dataset.id));
  if (g.compact) gEl.querySelector('.ritems').style.gridTemplateColumns = `repeat(${hid ? Math.ceil(keep.size / 2) : g.cols || 6}, 26px)`;
  gEl.classList.toggle('more', hid > 0); gEl.classList.toggle('pinned', ribPins.groups.includes(g.group));
}
function fitRibbon() {
  const bar = $('#ribbon'), gs = [...document.querySelectorAll('.rgroup')]; if (!bar || !gs.length) return;
  for (const g of gs) ribbonShow(g, 99);
  const over = () => bar.scrollWidth > bar.clientWidth + 1, by = (n) => gs.find((g) => g.dataset.group === n);
  // 固定した欄は減らさない。固定しすぎて入りきらない分は、横に送って見る
  shrink: for (const max of [4, 3, 2, 1]) for (const n of RIB_SHRINK) {
    if (!over()) break shrink;
    const g = by(n); if (g && !ribPins.groups.includes(n)) ribbonShow(g, max);
  }
  ribbonActive();
}
// 今の道具が隠れているときは、欄の名前に色を付ける
function ribbonActive() { for (const g of document.querySelectorAll('.rgroup')) g.querySelector('.rlabel').classList.toggle('has-active', !!g.querySelector('.rbtn.off.active')); }

const PIN_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M9 3h6l-1 7 4 4H6l4-4zM12 14v7"/></svg>';
function closeRibMenu() {
  const m = $('#rib-menu'); if (!m) return;
  m.remove(); document.querySelectorAll('.rlabel[aria-expanded=true]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
  document.removeEventListener('pointerdown', ribOutside, true); document.removeEventListener('keydown', ribEsc, true);
}
function ribOutside(ev) { if (!ev.target.closest('#rib-menu') && !ev.target.closest('.rlabel')) closeRibMenu(); }
function ribEsc(ev) { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closeRibMenu(); cv.focus(); } }
function openRibMenu(gEl) {
  const name = gEl.dataset.group, lab = gEl.querySelector('.rlabel'), was = lab.getAttribute('aria-expanded') === 'true'; closeRibMenu(); closeMenu(); if (was) return;
  const m = document.createElement('div'); m.id = 'rib-menu'; m.setAttribute('role', 'group'); m.setAttribute('aria-label', name);
  const items = RIBBON.find((g) => g.group === name).items.filter((it) => gEl.querySelector(`[data-id="${it.id}"]`));
  for (const it of items) {
    const r = document.createElement('div'); r.className = 'rm-row';
    const b = document.createElement('button'); b.className = 'rm-item'; b.dataset.run = it.id; if (it.tip) b.title = it.tip;
    b.classList.toggle('active', gEl.querySelector(`[data-id="${it.id}"]`).classList.contains('active'));
    b.innerHTML = `${icon(it.icon)}<span>${escHtml(it.label)}</span>${it.key ? `<kbd>${escHtml(it.key)}</kbd>` : ''}`;
    b.addEventListener('click', () => { closeRibMenu(); runRibbon(it); });
    const p = document.createElement('button'); p.className = 'rm-pin'; p.dataset.pin = it.id; p.innerHTML = PIN_SVG;
    const show = () => { const on = ribPins.items.includes(it.id); p.classList.toggle('on', on); p.setAttribute('aria-pressed', on); p.title = on ? '固定を外す' : '固定: 画面が狭くても上に出しておく'; p.setAttribute('aria-label', `${it.label}を固定`); };
    p.addEventListener('click', () => { ribPins.items = ribPins.items.includes(it.id) ? ribPins.items.filter((x) => x !== it.id) : [...ribPins.items, it.id]; saveRibPins(); show(); fitRibbon(); });
    show(); r.append(b, p); m.appendChild(r);
  }
  const all = document.createElement('label'); all.className = 'rm-all';
  all.innerHTML = `<input type="checkbox" ${ribPins.groups.includes(name) ? 'checked' : ''}> 「${escHtml(name)}」を全部出したままにする`;
  all.querySelector('input').addEventListener('change', (ev) => { ribPins.groups = ribPins.groups.filter((x) => x !== name).concat(ev.target.checked ? [name] : []); saveRibPins(); fitRibbon(); });
  m.appendChild(all); document.body.appendChild(m); lab.setAttribute('aria-expanded', 'true');
  const r = gEl.getBoundingClientRect(); m.style.left = `${Math.max(6, Math.min(r.left, innerWidth - m.offsetWidth - 6))}px`; m.style.top = `${r.bottom + 1}px`; m.style.maxHeight = `${innerHeight - r.bottom - 12}px`;
  document.addEventListener('pointerdown', ribOutside, true); document.addEventListener('keydown', ribEsc, true);
}
function runRibbon(it) { if (it.tool) setTool(it.tool, it.arg); else it.act(); cv.focus(); }
function watchRibbon() {
  try { loadRibPins(); } catch { /* */ }
  fitRibbon(); let w = 0;
  new ResizeObserver(() => { const n = $('#ribbon').clientWidth; if (n === w) return; w = n; closeRibMenu(); fitRibbon(); }).observe($('#ribbon'));
  document.fonts?.ready.then(fitRibbon);
}
