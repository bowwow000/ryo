'use strict';
// ============================================================
// 上のメニューを作り、画面の幅に合わせる（2D 版と 3D 版で共通。中身の RIBBON はそれぞれの app.js）
//   入りきらないときは、欄ごとに 4 個 → 3 個（スマホではさらに 2 個・1 個）まで減らす
//   欄の名前を押すと、その欄の全部のアイコンが出る。そこで固定すると、狭くても上に残る
// ============================================================
let ribPins = { items: [], groups: [], order: [] };   // items: 固定したアイコン / groups: 全部出したままの欄 / order: 並べ替えた欄の順（空 = 最初の並び）
const ribKey = () => SETTINGS_KEY + '.ribbon';   // 3D 版の中のスケッチ画面でも覚える
const loadRibPins = () => { const v = safeJSON(localStorage.getItem(ribKey())) || {}, l = (a) => (Array.isArray(a) ? a : []); ribPins = { items: l(v.items), groups: l(v.groups), order: l(v.order) }; };
const saveRibPins = () => { try { localStorage.setItem(ribKey(), JSON.stringify(ribPins)); } catch { /* */ } };
// 減らしたときに残す順（書いていない品は、並びの順でこのあと）
const RIB_FIRST = {
  ファイル: ['save', 'open', 'tpl', 'print'], 作成: ['line', 'rect', 'circle', 'text'], 修正: ['trim', 'tidy', 'offset', 'fillet'],
  系統図: ['ktsym', 'ktwire', 'ktdup', 'ktkb', 'ktroom', 'ktleg', 'ktwork', 'ktcab'],
  拘束: ['con-hv', 'con-coin', 'con-coll', 'con-fix'], 重ね合わせ: ['place', 'recommend', 'overlay', 'move'], 編集: ['undo', 'redo', 'del', 'fit'],
};
// 減らす順。使う回数が少ない欄から
const RIB_SHRINK = ['系統図', '拘束', '重ね合わせ', 'ファイル', '検査', '鍵屋', '修正', '作成', '選択', '編集'];   // 検査・鍵屋は 3D 版の欄

// カーソルを乗せると、ボタンの下にすぐ出る注釈（タッチでは出さない）
function ribbonTip(b, it) {
  let tmr = 0; const hide = () => { clearTimeout(tmr); $('#rtip')?.remove(); };
  b.addEventListener('pointerenter', (ev) => {
    hide(); if (ev.pointerType === 'touch') return;
    tmr = setTimeout(() => {
      const t = document.createElement('div'), r = b.getBoundingClientRect(); t.id = 'rtip'; t.setAttribute('role', 'tooltip');
      t.innerHTML = `<b>${escHtml(it.label)}${it.key ? ` <kbd>${escHtml(it.key)}</kbd>` : ''}</b>${it.tip ? `<div>${escHtml(it.tip)}</div>` : ''}`;
      document.body.appendChild(t); t.style.left = `${Math.max(6, Math.min(r.left + r.width / 2 - t.offsetWidth / 2, innerWidth - t.offsetWidth - 6))}px`; t.style.top = `${r.bottom + 6}px`;
    }, 250);
  });
  for (const k of ['pointerleave', 'pointerdown', 'click']) b.addEventListener(k, hide);
}
function buildRibbon() {
  const root = $('#ribbon-groups');
  for (const g of RIBBON) {
    if (EMBED && ['ファイル', '重ね合わせ', '系統図'].includes(g.group)) continue;
    const gEl = document.createElement('div'); gEl.className = 'rgroup';
    const items = document.createElement('div'); items.className = 'ritems';
    for (const it of g.items) {
      if (EMBED && it.id === 'hatch') continue;   // 3D のスケッチでは使わない
      const b = document.createElement('button');
      b.className = 'rbtn'; b.dataset.id = it.id;
      b.innerHTML = icon(it.icon) + `<span>${it.lines || it.label}</span>`; if (it.lines) b.classList.add('two');
      b.setAttribute('aria-label', it.label); ribbonTip(b, it);
      b.addEventListener('click', () => runRibbon(it));
      items.appendChild(b);
    }
    const lab = document.createElement('button'); lab.className = 'rlabel'; lab.textContent = g.group; lab.title = `「${g.group}」のアイコンを全部見る・固定する`; lab.setAttribute('aria-expanded', 'false');
    gEl.dataset.group = g.group; lab.addEventListener('click', () => openRibMenu(gEl));
    gEl.append(items, lab); root.appendChild(gEl);
  }
}
function ribbonShow(gEl, max) {
  const g = RIBBON.find((x) => x.group === gEl.dataset.group), btns = [...gEl.querySelectorAll('.rbtn')], ids = btns.map((b) => b.dataset.id);
  const rank = (id) => { const f = RIB_FIRST[g.group] || [], i = f.indexOf(id); return (ribPins.items.includes(id) ? 0 : 100) + (i < 0 ? 50 + ids.indexOf(id) : i); };
  // 固定したアイコンは、4 個・3 個に減らすときは数を超えても残す
  const n = max > 2 ? Math.max(max, ids.filter((id) => ribPins.items.includes(id)).length) : max;
  const keep = new Set([...ids].sort((a, b) => rank(a) - rank(b)).slice(0, n)), hid = ids.length - Math.min(n, ids.length);
  for (const b of btns) b.classList.toggle('off', !keep.has(b.dataset.id));
  gEl.classList.toggle('more', hid > 0); gEl.classList.toggle('pinned', ribPins.groups.includes(g.group));
}
function fitRibbon() {
  const bar = $('#ribbon'), gs = [...document.querySelectorAll('.rgroup')]; if (!bar || !gs.length) return;
  for (const g of gs) ribbonShow(g, 99);
  const over = () => bar.scrollWidth > bar.clientWidth, by = (n) => gs.find((g) => g.dataset.group === n);
  // 固定した欄は減らさない。固定しすぎて入りきらない分は、横に送って見る
  shrink: for (const max of [8, 6, 4, 3, 2, 1]) for (const n of RIB_SHRINK) {
    if (!over()) break shrink;
    const g = by(n); if (g && !ribPins.groups.includes(n)) ribbonShow(g, n === '系統図' && max < 5 ? Math.max(1, max - 1) : max);   // 系統図は先に減らして、ほかの欄を残す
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
  m.appendChild(all);
  if (ribPins.order.length) { const b = document.createElement('button'); b.className = 'rm-reset'; b.textContent = '欄の並びを最初に戻す'; b.addEventListener('click', () => { closeRibMenu(); resetRibOrder(); }); m.appendChild(b); }   // 右クリックのない iPhone などのため
  document.body.appendChild(m); lab.setAttribute('aria-expanded', 'true');
  const r = gEl.getBoundingClientRect(); m.style.left = `${Math.max(6, Math.min(r.left, innerWidth - m.offsetWidth - 6))}px`; m.style.top = `${r.bottom + 1}px`; m.style.maxHeight = `${innerHeight - r.bottom - 12}px`;
  document.addEventListener('pointerdown', ribOutside, true); document.addEventListener('keydown', ribEsc, true);
}
function runRibbon(it) { if (it.act) it.act(); else setTool(it.tool, it.arg); if (!it.keepFocus) cv.focus(); }
// ---------- 欄の並べ替え ----------
const ribNames = () => RIBBON.map((g) => g.group);
// 覚えた順に、覚えていない欄（あとから増えた欄）を元の位置の近くへ足す
function ribOrder() {
  const all = ribNames(), out = [...new Set(ribPins.order)].filter((n) => all.includes(n));
  all.forEach((n, i) => { if (!out.includes(n)) { const prev = all.slice(0, i).reverse().find((x) => out.includes(x)); out.splice(prev ? out.indexOf(prev) + 1 : 0, 0, n); } });
  return out;
}
function applyRibOrder() { const root = $('#ribbon-groups'); for (const n of ribOrder()) { const g = root.querySelector(`[data-group="${n}"]`); if (g) root.appendChild(g); } }
function resetRibOrder() { ribPins.order = []; saveRibPins(); applyRibOrder(); fitRibbon(); toast('欄の並びを、最初の位置に戻しました'); }
// name を、target の前か後ろへ
function moveRibGroup(name, target, after) {
  const l = ribOrder().filter((n) => n !== name); l.splice(l.indexOf(target) + (after ? 1 : 0), 0, name);
  ribPins.order = l.join() === ribNames().join() ? [] : l; saveRibPins(); applyRibOrder(); fitRibbon();
}
function bindRibDrag() {
  const root = $('#ribbon-groups'), bar = $('#ribbon'); let d = null;   // d = { g, x, y, on, mark, to }
  const end = () => { if (!d) return; d.g.classList.remove('dragging'); d.mark?.remove(); document.body.classList.remove('rib-drag'); d = null; };
  root.addEventListener('pointerdown', (ev) => {
    const g = ev.target.closest('.rgroup'); if (!g || ev.button !== 0) return;
    if (ev.pointerType === 'touch' && !ev.target.closest('.rlabel')) return;   // 指では、欄の名前をつかんだときだけ（アイコンの上は横送り）
    d = { g, id: ev.pointerId, x: ev.clientX, y: ev.clientY, on: false };
  });
  addEventListener('pointermove', (ev) => {
    if (!d || ev.pointerId !== d.id) return;
    if (!d.on) {
      if (Math.abs(ev.clientX - d.x) < 8) return;
      d.on = true; closeRibMenu(); closeMenu(); $('#rtip')?.remove(); d.g.classList.add('dragging'); document.body.classList.add('rib-drag');
      d.mark = document.createElement('div'); d.mark.id = 'rib-mark'; document.body.appendChild(d.mark);
    }
    ev.preventDefault();
    const r0 = bar.getBoundingClientRect(); if (ev.clientX > r0.right - 24) bar.scrollLeft += 12; else if (ev.clientX < r0.left + 24) bar.scrollLeft -= 12;
    const gs = [...root.querySelectorAll('.rgroup')]; let t = gs[gs.length - 1], after = true;
    for (const g of gs) { const r = g.getBoundingClientRect(); if (ev.clientX < r.left + r.width / 2) { t = g; after = false; break; } }
    const i = gs.indexOf(d.g), j = gs.indexOf(t) + (after ? 1 : 0); d.to = j === i || j === i + 1 ? null : { n: t.dataset.group, after };   // 今と同じ位置なら動かさない
    const r = t.getBoundingClientRect(); Object.assign(d.mark.style, { left: `${(after ? r.right : r.left) - 2}px`, top: `${r.top}px`, height: `${r.height}px` }); d.mark.classList.toggle('same', !d.to);
  });
  addEventListener('pointerup', (ev) => {
    if (!d || ev.pointerId !== d.id) return; const { on, to, g } = d; end(); if (!on) return;
    // 離した所のボタンが押されないようにする
    const stop = (e) => { e.stopPropagation(); e.preventDefault(); }; addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => removeEventListener('click', stop, true), 50);
    if (to) moveRibGroup(g.dataset.group, to.n, to.after);
  });
  addEventListener('pointercancel', end);
  addEventListener('keydown', (ev) => { if (d?.on && ev.key === 'Escape') { ev.stopPropagation(); ev.preventDefault(); end(); } }, true);
  root.addEventListener('dragstart', (ev) => ev.preventDefault());
  bar.addEventListener('contextmenu', (ev) => {
    ev.preventDefault(); end(); closeRibMenu(); $('#rtip')?.remove(); const x = ev.clientX, y = ev.clientY;
    popMenu({ getBoundingClientRect: () => ({ left: x, bottom: y }) }, [
      { label: '欄の並びを最初に戻す', disabled: !ribPins.order.length, act: resetRibOrder },
      { label: '固定を全部外す', disabled: !ribPins.items.length && !ribPins.groups.length, act: () => { ribPins.items = []; ribPins.groups = []; saveRibPins(); fitRibbon(); toast('アイコンと欄の固定を外しました'); } },
      { note: '欄はドラッグで左右に入れ替えられます。' },
    ]);
  });
}
function watchRibbon() {
  try { loadRibPins(); } catch { /* */ }
  applyRibOrder(); bindRibDrag();
  fitRibbon(); let w = 0;
  new ResizeObserver(() => { const n = $('#ribbon').clientWidth; if (n === w) return; w = n; closeRibMenu(); fitRibbon(); }).observe($('#ribbon'));
  document.fonts?.ready.then(fitRibbon);
}
