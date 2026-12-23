'use strict';
// ============================================================
// レイヤーの複数選択: レイヤー欄のチェックで選び、中の図形をまとめて動かす・コピーする・別のレイヤーへ入れる・隠す・削除する
//   チェックは画面だけのもの（図面には保存しない）
// ============================================================
let laySel = new Set(), laySelLast = null;
const laySelReset = () => { laySel.clear(); laySelLast = null; };
// 選択を変える。range = Shift を押していた（前に押した所から、まとめて）
function laySelToggle(id, range) {
  const ids = doc.layers.map((l) => l.id), i = ids.indexOf(id), j = ids.indexOf(laySelLast);
  if (range && j >= 0) for (const x of ids.slice(Math.min(i, j), Math.max(i, j) + 1)) laySel.add(x);
  else if (!laySel.delete(id)) laySel.add(id);
  laySelLast = id; laySelShapes(); renderLayers(); redraw();
}
// 選んだレイヤーの図形を、図面の上でも選ぶ（隠れている・ロック中のレイヤーは除く）。除いたレイヤーの数を返す
function laySelShapes() {
  const pl = userPtLayers(), ok = new Set([...laySel].filter((id) => { const l = layerById(id); return l.visible !== false && !l.locked; }));
  sel = new Set(Object.values(doc.ents).filter((e) => ok.has(entLayer(e).id)).map((e) => 'e:' + e.id));
  for (const [p, l] of pl) if (ok.has(l) && ptStates().edit.has(p)) sel.add('p:' + p);
  growSel(); return laySel.size - ok.size;
}
// 図面で選択を外したあとでも、チェックしたレイヤーの図形をまとめて選び直す
function laySelPick() {
  setTool('select'); const skip = laySelShapes(), n = [...sel].filter((k) => k[0] === 'e').length; renderLayers(); redraw();
  toast(`${n ? `図形を ${n} 個選びました` : '選べる図形がありません'}${skip ? `（隠れている・ロック中の ${skip} レイヤーは除く）` : ''}`);
}
function laySelMove() {
  const skip = laySelShapes(); renderLayers(); redraw();
  if (![...sel].some((k) => k[0] === 'e')) { toast(skip ? '選んだレイヤーは、隠れているかロック中です。表示・ロック解除してから押してください' : '選んだレイヤーに、動かす図形がありません'); return; }
  moveOffOrigin = true; setTool('move');
  toast(`図面の上で、基準点 → 移動先の順にクリックしてください${skip ? `（隠れている・ロック中の ${skip} レイヤーは動きません）` : ''}`, 5000);
}
// 選んだレイヤーを、レイヤーごとコピーする（隠れている・ロック中のレイヤーも入る。図枠は除く）
function laySelCopy() {
  const ls = doc.layers.filter((l) => laySel.has(l.id) && !l.frame), ids = new Set(ls.map((l) => l.id)), pl = userPtLayers();
  if (!ls.length) { toast('図枠のレイヤーはコピーできません'); return false; }
  const own = Object.values(doc.ents).filter((e) => ids.has(entLayer(e).id)).map((e) => e.id), clip = extract(own, [...pl].filter(([p, l]) => p !== 'O' && ids.has(l)).map(([p]) => p));
  for (const id in clip.ents) clip.ents[id].layer = entLayer(clip.ents[id]).id;
  for (const id in clip.pts) if (clip.pts[id].user) clip.pts[id].layer = pl.get(id);
  clip.layers = ls.map((l) => ({ id: l.id, name: l.name, aci: l.aci })); clipboard = clip; renderLaySel();
  const lost = own.length - Object.keys(clip.ents).length;
  toast(`レイヤーを ${ls.length} 個コピーしました。別のタブを開いてから、Ctrl+V か「貼り付け」でも貼れます${lost ? `（囲む線が別のレイヤーにあるハッチ ${lost} 個は入りません）` : ''}`, 5000);
  return true;
}
// 図面で選んでいる図形が、チェックしたレイヤーの中身ちょうどか（Ctrl+C でレイヤーごとコピーするかの判断）
function laySelWhole() {
  if (!laySel.size) return false;
  const want = Object.values(doc.ents).filter((e) => laySel.has(entLayer(e).id) && entEditable(e)), have = [...sel].filter((k) => k[0] === 'e');
  return want.length === have.length && want.every((e) => sel.has('e:' + e.id));
}
// 貼り付け先にレイヤーを作る（commit の中で呼ぶ）。戻り値 { 元の id: 新しい id }
//   同じ名前があれば「(2)」を付ける（空なら、そのレイヤーに入れる）。色は、使われていれば別の色にする
function clipLayers(list) {
  const map = {}, cnt = layerCounts(), used = new Set();
  for (const s of list) {
    const same = doc.layers.find((l) => l.name === s.name && !l.frame);
    if (same && !cnt[same.id] && !used.has(same.id)) { map[s.id] = same.id; used.add(same.id); same.visible = true; same.locked = false; continue; }
    const base = s.name.replace(/ \(\d+\)$/, ''); let name = s.name;
    for (let k = 2; doc.layers.some((l) => l.name === name); k++) name = `${base} (${k})`;
    const l = { id: nid('L'), name, aci: doc.layers.some((x) => x.aci === s.aci && (cnt[x.id] || used.has(x.id))) ? freeLayerColor() : s.aci, visible: true, locked: false };
    doc.layers.push(l); map[s.id] = l.id; used.add(l.id);
  }
  return map;
}
function laySelInto(anchor) {
  const to = doc.layers.filter((l) => !(laySel.size === 1 && laySel.has(l.id)) && !l.locked && !l.frame);
  if (!to.length) { toast('入れる先のレイヤーがありません。「＋ 追加」で作ってください'); return; }
  popMenu(anchor, [{ note: '選んだレイヤーの図形を、どのレイヤーに入れますか？' }, ...to.map((l) => ({ swatch: aciHex(l.aci), label: l.name, act: () => {
    const from = new Set(laySel); let n = 0;
    if (!commit(() => {
      const pl = userPtLayers();
      for (const e of Object.values(doc.ents)) if (e.layer !== l.id && from.has(entLayer(e).id)) { e.layer = l.id; n++; }
      for (const [p, k] of pl) if (k !== l.id && from.has(k)) PT(p).layer = l.id;
    })) return;
    laySelReset(); sel.clear(); renderLayers(); redraw(); toast(`図形 ${n} 個を、レイヤー「${l.name}」に入れました`);
  } }))]);
}
function laySelDelete() {
  const ids = new Set(laySel), cnt = layerCounts(), n = [...ids].reduce((a, id) => a + (cnt[id] || 0), 0), names = doc.layers.filter((l) => ids.has(l.id)).map((l) => `「${l.name}」`);
  if (n && !confirm(`レイヤー ${names.length} 個と、その中の図形 ${n} 個を削除しますか？\n${names.join('')}`)) return;
  if (!commit(() => dropLayers(ids))) return;
  laySelReset(); sel.clear(); renderLayers(); redraw(); toast(`レイヤーを ${names.length} 個削除しました（元に戻す: Ctrl+Z）`);
}
// レイヤーと、その中の図形・点を消す（commit の中で呼ぶ）。全部消すときは空のレイヤーを 1 つ残す
function dropLayers(ids) {
  const pl = userPtLayers();   // 図形を消す前に調べておく
  for (const eid in doc.ents) if (ids.has(entLayer(doc.ents[eid]).id)) delete doc.ents[eid];
  for (const pid in doc.pts) if (pid !== 'O' && doc.pts[pid].user && ids.has(layerById(pl.get(pid)).id)) delete doc.pts[pid];
  doc.layers = doc.layers.filter((x) => !ids.has(x.id));
  if (!doc.layers.length) { doc.layers.push({ id: nid('L'), name: '0', aci: 7, visible: true, locked: false }); doc.curLayer = doc.layers[0].id; }
  ensureLayers();
}
// レイヤー欄の下の操作（選んでいる間だけ）
function renderLaySel() {
  const bar = $('#lay-sel'); if (!bar) return;
  const cb = $('#lay-clip'), cl = clipboard && clipboard.layers; cb.hidden = !cl;   // レイヤーをコピーしてある間は、どのタブでも貼り付けのボタンを出す
  cb.innerHTML = cl ? `<div title="${escHtml(cl.map((l) => l.name).join('、'))}"><b>${cl.length}</b> レイヤーをコピー中<button data-c="x">やめる</button></div><div class="ls-act"><button data-c="put" title="図面の上で、置く所をクリックして貼り付ける（Ctrl+V）">貼り付け</button><button data-c="same" title="コピー元と同じ座標に貼り付ける">同じ位置に貼り付け</button></div>` : '';
  if (cl) for (const [k, f] of [['put', pasteClip], ['same', () => pasteAt({ x: 0, y: 0 })], ['x', () => { clipboard = null; if (tool.name === 'paste') setTool('select'); renderLaySel(); }]]) cb.querySelector(`[data-c="${k}"]`).addEventListener('click', f);
  for (const id of [...laySel]) if (!doc.layers.some((l) => l.id === id)) laySel.delete(id);
  bar.hidden = !laySel.size; if (!laySel.size) { bar.innerHTML = ''; return; }
  const ls = doc.layers.filter((l) => laySel.has(l.id)), hid = ls.some((l) => l.visible === false);
  bar.innerHTML = `<div><b>${ls.length}</b> レイヤーを選択中<button data-l="all">全部</button><button data-l="none">選択をやめる</button></div>
    <div class="ls-act three"><button data-l="pick" title="中の図形を、図面の上でまとめて選ぶ">選択</button><button data-l="copy" title="レイヤーごとコピーする（Ctrl+C）。別のタブにも貼り付けられる">コピー</button><button data-l="move" title="図面の上で、基準点 → 移動先をクリックして、まとめて動かす">移動</button><button data-l="into" title="中の図形を、ほかのレイヤーに入れる">別レイヤーへ</button><button data-l="hide">${hid ? '表示' : '隠す'}</button><button data-l="del" class="danger">削除</button></div>`;
  const act = {
    all: () => { laySel = new Set(doc.layers.map((l) => l.id)); laySelShapes(); renderLayers(); redraw(); },
    none: () => { laySelReset(); sel.clear(); renderLayers(); redraw(); },
    pick: laySelPick, move: laySelMove, copy: laySelCopy, into: (b) => laySelInto(b), del: laySelDelete,
    hide: () => { const ids = new Set(laySel); if (!hid && ids.has(doc.curLayer)) { const o = doc.layers.find((l) => !ids.has(l.id) && !l.locked); if (!o) { toast('作図するレイヤーが 1 つは要るので、全部は隠せません'); return; } }
      commit(() => { if (!hid && ids.has(doc.curLayer)) { doc.curLayer = doc.layers.find((l) => !ids.has(l.id) && !l.locked).id; } for (const l of doc.layers) if (ids.has(l.id)) l.visible = hid; ensureLayers(); }); if (hid) laySelShapes(); else sel.clear(); renderLayers(); redraw(); },
  };
  bar.querySelectorAll('[data-l]').forEach((b) => b.addEventListener('click', () => act[b.dataset.l](b)));
}
