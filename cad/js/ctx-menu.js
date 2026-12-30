'use strict';
// ============================================================
// 作図する所の右ボタン
//   短く押す: 図形の上ならその図形のメニュー、何もない所なら「よく使う道具」のメニュー（中身と順番は自分で選べる）
//   押したまま（長押し・ドラッグ）: 画面をつかんで動かす
// 指の長押しは、右ボタンを短く押したのと同じメニュー
// ============================================================
const RIGHT_HOLD = 300, RIGHT_MOVE = 5;   // 長押しとみなす時間（ミリ秒）・ドラッグとみなす動き（px）
let rightBtn = null, rightSeen = false;   // rightBtn = { ev, sx, sy, grab, timer }
function rightDown(ev) {
  const { sx, sy } = evPos(ev); clearTimeout(rightBtn?.timer); rightSeen = true;
  try { cv.setPointerCapture(ev.pointerId); } catch { /* */ }
  const r = rightBtn = { ev, sx, sy, grab: false }; r.timer = setTimeout(() => { if (rightBtn === r) rightGrab(); }, RIGHT_HOLD);
}
function rightGrab() {
  const r = rightBtn; clearTimeout(r.timer); r.grab = true; $('#rtip')?.remove();
  pan = { sx: r.sx, sy: r.sy, cx: view.cx, cy: view.cy }; cv.style.cursor = 'grabbing';
}
const rightMove = (sx, sy) => { if (rightBtn && !rightBtn.grab && Math.hypot(sx - rightBtn.sx, sy - rightBtn.sy) > RIGHT_MOVE) rightGrab(); };
function rightCancel() { if (!rightBtn) return; clearTimeout(rightBtn.timer); if (rightBtn.grab) { pan = null; cv.style.cursor = ''; } rightBtn = null; }
// 右ボタンを離した。true = ここで済んだ
function rightUp() {
  const r = rightBtn; if (!r) return false; rightCancel();
  if (!r.grab) rightClick(r);
  return true;
}
function rightClick({ ev, sx, sy }) {
  if (!tool || textDraft) return;
  if (tool.name === 'select') { if (!shapeMenu(sx, sy, ev.clientX, ev.clientY)) quickMenu(ev.clientX, ev.clientY); return; }
  // 描いている途中なら、これまでどおり終わるだけ。途中でなければメニューを出す
  if (['mirror', 'paste'].includes(tool.name)) { tool.down?.(ev, sx, sy); return; }
  const keep = new Set(sel); if (tool.esc && tool.esc()) { sel = keep; redraw(); return; }
  if (['con', 'dim'].includes(tool.name) && conMenu(sx, sy, ev.clientX, ev.clientY)) return;
  quickMenu(ev.clientX, ev.clientY);
}
// ---------- 指の長押し = 右ボタンを短く押したのと同じメニュー ----------
// 描いている途中と、下の一覧にない道具では出さない（これまでどおり、押した所がすぐ効く）
const HOLD_MS = 500, HOLD_MOVE = 8, HOLD_TOOLS = ['select', 'line', 'rect', 'circle', 'arc', 'point', 'text', 'dim', 'trim', 'offset', 'fillet', 'con'];
let holdEnd = -1e9;   // 長押しの指を離した時刻（すぐあとのタップと合わせて、ダブルクリックにしない）
const touchHoldOk = () => !!tool && HOLD_TOOLS.includes(tool.name) && !tool.n && !textDraft && !dimEdit && !spaceDown;
// 押している間は、離したら何を押すことになるかだけ見せる（まだ押さない）
function touchHoldWait() {
  const p = touchPending; if (!p) return;
  mouse.sx = p.x; mouse.sy = p.y; tool.move?.(p.x, p.y, p.ev);
  p.timer = setTimeout(touchHold, HOLD_MS - 90);
}
function touchHold() {
  const p = touchPending; if (!p) return;
  touchPending = null; lastTap = null; touchRest = true;   // 離すまで、指の動きは使わない
  hoverKey = snapNow = null; if (tool.name === 'trim') tool.reset(); redraw();
  rightClick({ ev: p.ev, sx: p.x, sy: p.y });
  const m = $('#pop-menu'); m?.classList.add('held');   // 押したままの指を離したとき、下に出た項目が押されないように
  const free = () => { holdEnd = performance.now(); setTimeout(() => m?.classList.remove('held'), 60); };
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, free, { once: true, capture: true });
}
// 図形の上のメニュー（寸法 → 点 → 線・円の順に探す）。false = 出すものがない
function shapeMenu(sx, sy, x, y) {
  const k = pick(sx, sy, { pts: false, ents: false, glyphs: false });
  if (k && isDim(doc.cons[k.slice(2)])) { dimMenu(k.slice(2), x, y); return true; }
  if (conMenu(sx, sy, x, y)) return true;
  const kp = nearPt(sx, sy, 10); if (kp) { pointMenu(kp, x, y); return true; }
  const inl = ktInHit(sx, sy); if (inl) { ktInMenu(inl, x, y); return true; }
  const ke = pick(sx, sy, { pts: false, glyphs: false, dims: false });
  if (ke && isKt(ENT(ke.slice(2)))) { ktMenu(ke.slice(2), x, y); return true; }
  if (ke && ke[0] === 'e' && isGeo(ENT(ke.slice(2)))) { lineMenu(ke.slice(2), x, y); return true; }
  return false;
}

// 拘束の記号のメニュー: 名前と削除。ほかの記号も一緒に選んであれば、まとめて消せる
const conName = (c) => ({ hor: c.e ? '水平' : '高さをそろえる', ver: c.e ? '垂直' : '左右をそろえる', on: '一致' })[c.type] || CON_INFO[c.type]?.label || '拘束';
function conMenu(sx, sy, x, y) {
  const k = settings.glyphs && pick(sx, sy, { pts: false, ents: false, dims: false }), c = k && doc.cons[k.slice(2)]; if (!c || isDim(c)) return false;
  if (!sel.has(k)) { sel.clear(); sel.add(k); }
  hoverKey = k; redraw();
  const ids = [...sel].filter((s) => s[0] === 'k' && doc.cons[s.slice(2)] && !isDim(doc.cons[s.slice(2)]));
  const del = (l) => { commit(() => { deleteItems(l); }); sel.clear(); hoverKey = null; redraw(); };
  popMenu({ getBoundingClientRect: () => ({ left: x, bottom: y }) }, [
    { note: `拘束: ${conName(c)}` },
    { label: `「${conName(c)}」を削除`, key: ids.length > 1 ? '' : 'Delete', danger: true, act: () => del([k]) },
    ...(ids.length > 1 ? [{ label: `選んだ ${ids.length} 個の拘束を削除`, key: 'Delete', danger: true, act: () => del(ids) }] : []),
  ]);
  return true;
}

// ---------- 何もない所のメニュー ----------
const ctxKey = () => SETTINGS_KEY + '.ctxmenu', CTX_FIRST = ['undo', 'redo', 'copy', 'paste', 'line', 'rect', 'circle', 'dim', 'move', 'measure', 'fit'];
const CTX_MORE = [
  { id: 'copy', label: 'コピー', key: 'Ctrl+C', act: () => copySel() },
  { id: 'paste', label: '貼り付け', key: 'Ctrl+V', act: () => pasteClip() },
  { id: 'all', label: '全部選ぶ', key: 'Ctrl+A', act: () => { setTool('select'); selectAll(); } },
];
// 登録できるもの: 上のメニューの全部のボタン + コピーなど。3D 版の中のスケッチでは使えないものを除く
const ctxGroups = () => [...RIBBON.map((g) => ({ group: g.group, items: g.group === '編集' ? [...g.items, ...CTX_MORE] : g.items }))]
  .filter((g) => !EMBED || !['ファイル', '重ね合わせ', '系統図'].includes(g.group)).map((g) => ({ ...g, items: g.items.filter((it) => !EMBED || it.id !== 'hatch') }));
const ctxLoad = () => { const v = safeJSON(localStorage.getItem(ctxKey())); return Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string'))] : [...CTX_FIRST]; };
const ctxSave = (l) => { try { if (l.join() === CTX_FIRST.join()) localStorage.removeItem(ctxKey()); else localStorage.setItem(ctxKey(), JSON.stringify(l)); } catch { toast('メニューの中身を保存できませんでした'); } };
// 今は押しても何も起きないものは薄くする
const ctxOff = (id) => (id === 'undo' ? !undoStack.length : id === 'redo' ? !redoStack.length : id === 'paste' ? !clipboard
  : id === 'copy' ? !laySelWhole() && ![...sel].some((k) => k[0] === 'e') : ['del', 'group', 'ungroup'].includes(id) ? !sel.size : false);
function quickMenu(x, y) {
  const all = ctxGroups().flatMap((g) => g.items), l = ctxLoad().map((id) => all.find((it) => it.id === id)).filter(Boolean);
  popMenu({ getBoundingClientRect: () => ({ left: x, bottom: y }) }, [
    ...l.map((it) => ({ label: it.label, svg: it.icon ? icon(it.icon) : ' ', key: it.key, disabled: ctxOff(it.id), act: () => runRibbon(it) })),
    ...(l.length ? [{ sep: true }] : []), { label: 'メニューの中身を選ぶ…', act: ctxDialog },
  ]);
}
// ---------- 中身を選ぶ画面: 左 = 出すもの（順番）、右 = 足せるもの ----------
function ctxDialog() {
  closeNewDialog(); const gs = ctxGroups(), all = gs.flatMap((g) => g.items), saved = ctxLoad();
  let l = saved.filter((id) => all.some((it) => it.id === id)); const rest = saved.filter((id) => !l.includes(id));   // rest = ここでは使えないが、2D 版で登録してあるもの
  const dlg = document.createElement('div'); dlg.id = 'new-dlg';
  dlg.innerHTML = `<form class="ctx"><h3>右クリックのメニューの中身</h3><div class="ctx-b"><section><h4>出すもの（上から順）</h4><div class="ctx-l"></div></section><section><h4>押すと、足す・外す</h4><div class="ctx-r"></div></section></div>
    <p class="note">図形のない所で、右ボタンを短く押す（スマホは指で長押しする）と出るメニューです。${EDITION ? '' : '2D と、3D のスケッチで共通です。'}</p>
    <div class="btns"><button type="button" class="first">最初に戻す</button><button type="button" class="no">やめる</button><button type="submit" class="ok">決定</button></div></form>`;
  const L = dlg.querySelector('.ctx-l'), R = dlg.querySelector('.ctx-r'), ic = (it) => (it.icon ? icon(it.icon) : '<svg></svg>');
  const draw = () => {
    L.innerHTML = l.map((id, i) => { const it = all.find((x) => x.id === id), n = escHtml(it.label); return `<div class="ctx-i" data-id="${id}">${ic(it)}<span>${n}</span><button type="button" data-mv="-1" aria-label="${n}を上へ" ${i ? '' : 'disabled'}>▲</button><button type="button" data-mv="1" aria-label="${n}を下へ" ${i < l.length - 1 ? '' : 'disabled'}>▼</button><button type="button" data-mv="0" aria-label="${n}を外す">×</button></div>`; }).join('') || '<p class="note">右から選んでください</p>';
    R.innerHTML = gs.map((g) => `<div class="ctx-g">${escHtml(g.group)}</div><div class="ctx-c">${g.items.map((it) => `<button type="button" data-add="${it.id}" aria-pressed="${l.includes(it.id)}">${escHtml(it.label)}</button>`).join('')}</div>`).join('');
  };
  dlg.addEventListener('click', (ev) => {
    const b = ev.target.closest('button'); if (!b) return; const add = b.dataset.add, mv = b.dataset.mv;
    if (add) { l = l.includes(add) ? l.filter((x) => x !== add) : [...l, add]; draw(); R.querySelector(`[data-add="${add}"]`).focus({ preventScroll: true }); if (l.includes(add)) L.lastElementChild.scrollIntoView({ block: 'nearest' }); }
    else if (mv) {
      const id = b.closest('.ctx-i').dataset.id, i = l.indexOf(id); l.splice(i, 1); if (+mv) l.splice(i + +mv, 0, id); draw();
      const row = L.querySelector(`[data-id="${id}"]`); if (row) { (row.querySelector(`[data-mv="${mv}"]:enabled`) || row.querySelector('[data-mv]:enabled')).focus(); row.scrollIntoView({ block: 'nearest' }); }
    } else if (b.classList.contains('first')) { l = CTX_FIRST.filter((id) => all.some((it) => it.id === id)); draw(); } else if (b.classList.contains('no')) closeNewDialog();
  });
  dlg.querySelector('form').addEventListener('submit', (ev) => { ev.preventDefault(); ctxSave([...l, ...rest.filter((id) => !l.includes(id))]); closeNewDialog(); toast('右クリックのメニューの中身を変えました'); });
  dlg.addEventListener('pointerdown', (ev) => { if (ev.target === dlg) closeNewDialog(); });
  draw(); document.body.appendChild(dlg); dlg.querySelector('.ok').focus();
}
