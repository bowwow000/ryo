'use strict';
// ============================================================
// グループ: 選んだ図形を 1 つにまとめ、形を変えずに動かす
//   点に bk（組）・row（上下の組）・grp（グループの印）を付ける。キレイの「まとまり」と同じ仕組み
//   up = まとめる前の組（グループの中のグループ、キレイのまとまり）。解除すると元に戻る
// ============================================================
const ptGroup = (p) => (p && p.grp ? p.bk : null);
const entAllPts = (e) => (e.type === 'hatch' ? hatchEnts(e).filter((x) => doc.ents[x]).flatMap((x) => entPts(doc.ents[x])) : entPts(e));
function entGrpId(id) { const e = doc.ents[id]; if (!e) return null; const ps = entAllPts(e), b = sameBlock(ps); return b && doc.pts[ps[0]].grp ? b : null; }
function keyGroup(k) { const [t, id] = splitKey(k); return t === 'e' ? entGrpId(id) : t === 'p' ? ptGroup(doc.pts[id]) : null; }
// グループに入っている図形・点のキー
function groupKeys(b) {
  const out = [], pe = ptStates().edit;
  for (const id in doc.ents) if (entEditable(doc.ents[id]) && entGrpId(id) === b) out.push('e:' + id);
  for (const id in doc.pts) if (doc.pts[id].user && pe.has(id) && doc.pts[id].bk === b) out.push('p:' + id);
  return out;
}
// 選んだものがグループの一部なら、グループ全体を選ぶ
function growSel() {
  const gs = new Set([...sel].map(keyGroup).filter(Boolean));
  for (const k of [...sel]) if (k[0] === 'p' && keyGroup(k)) sel.delete(k);
  for (const b of gs) for (const k of groupKeys(b)) sel.add(k);
}

// 図形 ents（その点 all）を原点から離す。中だけの拘束は図形の方へ移す。離したら true
function leaveOrigin(ents, all) {
  if (!all.has('O')) return false;
  all.delete('O'); const np = addPt(PT('O').x, PT('O').y), geo = new Set(ents.flatMap((i) => (ENT(i).type === 'hatch' ? hatchEnts(ENT(i)) : [i])));
  for (const i of geo) { const e = ENT(i); if (e) for (const f of ['a', 'b', 'c', 'p']) if (e[f] === 'O') e[f] = np; }
  all.add(np);
  for (const id in doc.cons) { const c = doc.cons[id]; if (conPts(c).includes('O') && [...conPts(c).filter((p) => p !== 'O'), ...conEnts(c).flatMap((x) => entPts(ENT(x)))].every((p) => all.has(p))) for (const f of PT_FIELDS) if (c[f] === 'O') c[f] = np; }
  for (const p of all) if (PT(p).follow === 'O') PT(p).follow = np;
  return true;
}

function groupSel() {
  growSel();
  const ents = [...sel].filter((k) => k[0] === 'e' && doc.ents[k.slice(2)]).map((k) => k.slice(2)), pts = [...sel].filter((k) => k[0] === 'p' && k !== 'p:O' && doc.pts[k.slice(2)]?.user).map((k) => k.slice(2));
  if (ents.length + pts.length < 2) { toast('先に、まとめる図形を 2 つ以上選んでください（囲むか、Shift を押しながらクリック）'); return false; }
  const gs = new Set([...ents.map((i) => 'e:' + i), ...pts.map((i) => 'p:' + i)].map(keyGroup));
  if (gs.size === 1 && !gs.has(null)) { toast('もう 1 つのグループになっています'); return false; }
  let off = false;
  const ok = commit(() => {
    // 原点にくっついた図形は、原点から離す（離さないと動かせない）。中だけの拘束は図形の方へ移す
    const all = new Set([...ents.flatMap((i) => entAllPts(ENT(i))), ...pts]);
    off = leaveOrigin(ents, all);
    // キレイのまとまりは、一部だけ選んでも図ごと入れる
    const bks = new Set([...all].map((p) => PT(p).bk).filter(Boolean));
    for (const id in doc.pts) if (bks.has(doc.pts[id].bk)) all.add(id);
    // 寸法や中点のための点（線の端でない点）も、選んだ図形だけにつながっていれば入れる
    const used = new Set(Object.values(doc.ents).flatMap(entPts)), refs = Object.values(doc.cons).map((c) => [...conPts(c), ...conEnts(c).flatMap((x) => entPts(ENT(x)))]);
    const more = new Set(Object.keys(doc.pts).filter((id) => id !== 'O' && !used.has(id) && !all.has(id) && !PT(id).bk && refs.some((r) => r.includes(id))));
    for (let n = -1; n !== more.size;) { n = more.size; for (const r of refs) if (r.some((p) => !all.has(p) && !more.has(p))) for (const p of r) more.delete(p); }
    if (more.size) for (let n = -1; n !== all.size;) { n = all.size; for (const r of refs) if (r.some((p) => all.has(p))) for (const p of r) if (more.has(p)) all.add(p); }
    const g = { bk: nid('b'), row: nid('b'), grp: true }, lead = [...all].find((p) => !PT(p).anno);
    for (const id of all) {
      const p = PT(id); if (p.bk) p.up = blockAttr(p);
      Object.assign(p, g);
      if (p.anno && lead && !all.has(p.follow)) Object.assign(p, { follow: lead, fx: p.x - PT(lead).x, fy: p.y - PT(lead).y });   // 文字は図形に付いて動く
    }
  });
  if (!ok) return false;
  growSel(); redraw();
  toast('グループにしました' + (off ? '（原点から切り離しました）' : '') + '。どこか 1 か所をつかむと、全体が動きます');
  return true;
}
// 組を 1 段ほどく（まとめる前の組があれば、それに戻す）
function dissolve(bks) {
  for (const id in doc.pts) {
    const p = doc.pts[id]; if (!bks.has(p.bk)) continue;
    const up = p.up; delete p.bk; delete p.row; delete p.grp; delete p.up;
    if (up) Object.assign(p, up);
  }
}
function ungroupSel() {
  const of = (k) => { const [t, id] = splitKey(k); return t === 'e' && ENT(id) ? sameBlock(entAllPts(ENT(id))) : t === 'p' ? PT(id)?.bk : null; };
  const grp = new Set([...sel].map(keyGroup).filter(Boolean)), bks = grp.size ? grp : new Set([...sel].map(of).filter(Boolean));
  if (!bks.size) { toast(sel.size ? '選んだ図形は、グループになっていません' : '先に、解除するグループを選んでください'); return false; }
  if (!commit(() => dissolve(bks))) return false;
  toast(grp.size ? 'グループを解除しました。1 つずつ直せます' : 'キレイのまとまりを解きました。線を 1 本ずつ動かせます');
  return true;
}

// ---------- 中の寸法を変えようとしたときの注記 ----------
// 寸法がまるごと 1 つの組の中にあって変えられないとき、その組
function dimBlock(c) {
  if (!c || c.ref || !isDim(c)) return null;
  const es = conEnts(c).map(ENT), ps = [...conPts(c), ...es.flatMap(entPts)], b = sameBlock(ps);
  if (!b || (!PT(ps[0]).grp && !conPts(c).length && es.length === 1 && es[0].type === 'circle')) return null;   // キレイのまとまりは、円の大きさだけ変えられる
  return b;
}
function dimBlockNote(cid) {
  const b = dimBlock(doc.cons[cid]), grp = Object.values(doc.pts).some((p) => p.bk === b && p.grp), s = toV(toS(dimGeom(doc.cons[cid], px(1)).text)), r = cv.getBoundingClientRect();
  popMenu({ getBoundingClientRect: () => ({ left: r.left + s.x - 40, bottom: r.top + s.y + 10 }) }, [
    { note: grp ? 'この寸法はグループの中なので、今は変えられません。\nグループを解除すると変えられます。' : 'この寸法は「キレイ」で 1 つにまとめた図の中なので、今は変えられません。\nまとまりを解くと変えられます。' },
    { label: grp ? 'グループを解除して、寸法を変える' : 'まとまりを解いて、寸法を変える', main: true, act: () => {
      const keys = grp ? groupKeys(b) : [];
      if (!commit(() => { for (let x; (x = dimBlock(doc.cons[cid]));) dissolve(new Set([x])); })) return;
      sel = new Set(keys); redraw(); editDim(cid);
      toast(grp ? 'グループを解除しました。直したあと「グループ」（Ctrl+G）を押すと、また 1 つにまとまります' : 'まとまりを解きました');
    } },
    { label: 'やめる', act: () => {} },
  ]);
}
// 拘束を付けられなかったとき、相手がどれも同じ組の中なら、その理由
function sameBlockKeys(keys) { const ps = keys.flatMap((k) => { const [t, id] = splitKey(k); return t === 'p' ? [id] : ENT(id) ? entPts(ENT(id)) : []; }); return ps.length ? sameBlock(ps) : null; }

// 選んだグループと、カーソルの下のグループを点線で囲む
function drawGroups() {
  const on = new Set([...sel].map(keyGroup).filter(Boolean)), h = hoverKey && keyGroup(hoverKey), list = new Set(on); if (h) list.add(h);
  if (!list.size) return;
  const box = new Map();
  for (const id in doc.ents) { const b = entVisible(doc.ents[id]) && doc.ents[id].type !== 'hatch' && entGrpId(id); if (!list.has(b)) continue; const q = tidyBox(doc.ents[id]); box.set(b, box.has(b) ? tidyUnion([box.get(b), q]) : q); }
  for (const [b, q] of box) {
    const p = toS({ x: q.x0, y: q.y1 }), r = toS({ x: q.x1, y: q.y0 });
    ctx.save(); ctx.strokeStyle = COL.sel; ctx.globalAlpha = on.has(b) ? 0.9 : 0.45; ctx.lineWidth = 1; ctx.setLineDash([6, 4]); ctx.strokeRect(p.x - 7, p.y - 7, r.x - p.x + 14, r.y - p.y + 14);
    ctx.setLineDash([]); ctx.fillStyle = COL.sel; ctx.font = '11px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText('グループ', p.x - 6, p.y - 11); ctx.restore();
  }
}
