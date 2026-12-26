'use strict';
// ============================================================
// 図面の上の欄（おすすめ配置・おすすめエスカ・キレイ・重ねる・記号・パレット）の大きさを、端や角をつかんで変える。
// パレットの設定（表示・作図の補助・DXF 出力）は見出しで閉じる。どちらもこのブラウザに覚えておく
// ============================================================
const pzKey = () => SETTINGS_KEY + '.panels', pzLoad = () => { const v = safeJSON(localStorage.getItem(pzKey())); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }, pzShut = () => { const l = pzLoad().shut; return Array.isArray(l) ? l : []; };
const pzSave = (fn) => { const v = pzLoad(); fn(v); try { localStorage.setItem(pzKey(), JSON.stringify(v)); } catch { /* 保存できなくても使える */ } };
// side = 動く方の端（右寄せのパレットは左）。min = いちばん小さい幅
const PZ = { 'tidy-opts': { side: 'r', min: 240, key: (b) => (b.classList.contains('rec') ? 'rec' : b.classList.contains('cmp') ? 'cmp' : 'tidy') }, palette: { side: 'l', min: 220, key: () => 'pal' }, 'kt-bar': { side: 'r', min: 200, key: () => 'kt' } };
const pzFrames = new Map();   // 欄 → つまみの枠（欄の中身は描き直されるので、外に重ねて置く）

function pzApply(box) {
  const o = PZ[box.id], s = innerWidth > 640 ? pzLoad()[o.key(box)] || {} : {}, w = +s.w > 0 ? s.w : 0, h = +s.h > 0 ? s.h : 0;
  box.style.width = w ? `${Math.max(o.min, w)}px` : ''; box.style.height = h ? `${Math.max(140, h)}px` : ''; box.toggleAttribute('data-pzw', !!w); box.toggleAttribute('data-pzh', !!h);
}
function pzPlace(box) {
  const f = pzFrames.get(box); if (!f) return; const on = innerWidth > 640 && box.offsetWidth > 0; f.hidden = !on; if (!on) return;
  Object.assign(f.style, { left: `${box.offsetLeft}px`, top: `${box.offsetTop}px`, width: `${box.offsetWidth}px`, height: `${box.offsetHeight}px` }); f.classList.toggle('shut', box.classList.contains('collapsed'));
}
const pzSeen = new ResizeObserver((l) => { for (const x of l) { if (x.target.id === 'stage') for (const b of pzFrames.keys()) { pzApply(b); pzPlace(b); } else pzPlace(x.target); } });
function pzAdd(box) {
  const o = PZ[box.id], f = document.createElement('div'); f.className = `pz pz-${o.side}`; f.innerHTML = '<i data-g="w"></i><i data-g="h"></i><i data-g="wh"></i>'; stage.appendChild(f); pzFrames.set(box, f); pzApply(box); pzPlace(box); pzSeen.observe(box);
  f.querySelectorAll('i').forEach((g) => {
    const k = g.dataset.g; let d = null; g.title = 'つかんで大きさを変える（ダブルクリックで元の大きさ）';
    g.addEventListener('pointerdown', (ev) => { if (ev.button) return; ev.preventDefault(); ev.stopPropagation(); g.setPointerCapture(ev.pointerId); d = { x: ev.clientX, y: ev.clientY, w: box.offsetWidth, h: box.offsetHeight, moved: false }; f.classList.add('on'); });
    g.addEventListener('pointermove', (ev) => {
      if (!d) return; const dx = (ev.clientX - d.x) * (o.side === 'l' ? -1 : 1), dy = ev.clientY - d.y; if (!d.moved && Math.hypot(dx, dy) < 3) return; d.moved = true;
      const lim = (v, a, b) => Math.round(Math.max(a, Math.min(Math.max(a, b), v)));
      pzSave((v) => { const s = v[o.key(box)] = { ...v[o.key(box)] }; if (k.includes('w')) s.w = lim(d.w + dx, o.min, stage.clientWidth - 60); if (k.includes('h')) s.h = lim(d.h + dy, 140, stage.clientHeight - box.offsetTop - 14); }); pzApply(box); pzPlace(box);
    });
    const end = () => { d = null; f.classList.remove('on'); }; g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end);
    g.addEventListener('dblclick', (ev) => { ev.stopPropagation(); pzSave((v) => { delete v[o.key(box)]; }); pzApply(box); pzPlace(box); });
  });
}
function pzScan() {
  for (const [b, f] of pzFrames) if (!b.isConnected) { pzSeen.unobserve(b); f.remove(); pzFrames.delete(b); }
  for (const id in PZ) { const b = document.getElementById(id); if (b && !pzFrames.has(b)) pzAdd(b); }
}
pzSeen.observe(stage); new MutationObserver(pzScan).observe(stage, { childList: true }); pzScan();

// ---------- レイヤーの一覧だけの高さ ----------
(() => {
  const list = $('#layer-list'), g = document.createElement('div'); g.id = 'lay-grip'; g.title = 'つかんで、レイヤーの一覧の高さを変える（ダブルクリックで元の高さ）'; list.after(g);
  const show = () => { const h = +pzLoad().lay?.h; list.style.height = h > 0 ? `${Math.max(54, h)}px` : ''; list.style.maxHeight = h > 0 ? 'none' : ''; };
  let d = null; const end = () => { d = null; g.classList.remove('on'); };
  g.addEventListener('pointerdown', (ev) => { if (ev.button) return; ev.preventDefault(); g.setPointerCapture(ev.pointerId); d = { y: ev.clientY, h: list.offsetHeight }; g.classList.add('on'); });
  g.addEventListener('pointermove', (ev) => { if (!d || (!d.moved && Math.abs(ev.clientY - d.y) < 3)) return; d.moved = true; pzSave((v) => { v.lay = { h: Math.round(Math.max(54, Math.min(stage.clientHeight, d.h + ev.clientY - d.y))) }; }); show(); });
  g.addEventListener('pointerup', end); g.addEventListener('pointercancel', end); g.addEventListener('dblclick', () => { pzSave((v) => { delete v.lay; }); show(); }); show();
})();

// ---------- パレットの設定を閉じる ----------
(() => {
  const secs = [...document.querySelectorAll('#palette section')].filter((s) => !s.querySelector('.lay-head')), name = (s) => s.querySelector('h3').dataset.fold, all = document.createElement('button');
  all.type = 'button'; all.id = 'pal-fold';
  const show = () => {
    const shut = pzShut(); for (const s of secs) { const on = shut.includes(name(s)); s.classList.toggle('shut', on); s.querySelector('h3 > span').setAttribute('aria-expanded', String(!on)); }
    all.textContent = secs.every((s) => s.classList.contains('shut')) ? '設定をすべて開く' : '設定をすべて閉じる';
  };
  const put = (l) => { pzSave((v) => { v.shut = l; }); show(); };
  for (const s of secs) {
    const h = s.querySelector('h3'), t = h.dataset.fold = h.textContent.trim(), b = document.createElement('span'); b.textContent = t; b.tabIndex = 0; b.setAttribute('role', 'button'); h.replaceChildren(b);
    const flip = () => { const l = pzShut(); put(l.includes(t) ? l.filter((x) => x !== t) : [...l, t]); };
    b.addEventListener('click', flip); b.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); flip(); } });
  }
  secs[0].before(all); all.addEventListener('click', () => put(secs.every((s) => s.classList.contains('shut')) ? [] : secs.map(name))); show();
})();
