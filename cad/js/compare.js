// ============================================================
// 重ね合わせ: 重ねる（DXF を今の図面に読み込む）・移動（基準点→移動先）・測る・比較
// ============================================================

// 重ねた図面の色（ACI）: 赤・青・紫・緑・橙
const OVERLAY_ACI = [1, 5, 6, 3, 30];
// 図形のグループ名: 「AU:AM_0」のようなレイヤー名なら「AU」、それ以外は元の図面
const BASE_GROUP = '元の図面';
const isLockLayer = (n) => CASE_TPL.some((c) => n === c.layer || n.startsWith(c.layer + ' (')) || doc.layers.some((l) => l.lk && l.name === n);
function entGroup(e) {
  const n = entLayer(e).name; const i = n.indexOf(':');
  return i > 0 ? n.slice(0, i) : isLockLayer(n) ? n : BASE_GROUP;   // 錠ケースのレイヤー（テンプレート・キレイでまとめた錠）は 1 つずつ比べられる
}
function overlayGroups() {
  const s = new Set();
  for (const l of doc.layers) { const i = l.name.indexOf(':'); if (i > 0) s.add(l.name.slice(0, i)); }
  return [...s];
}

// ---------- 重ねる ----------
function overlayFile() {
  let inp = $('#file-overlay');
  if (!inp) {
    inp = document.createElement('input'); inp.type = 'file'; inp.id = 'file-overlay'; inp.accept = '.dxf'; inp.hidden = true;
    inp.addEventListener('change', (ev) => overlayDXF(ev.target.files[0]));
    document.body.appendChild(inp);
  }
  inp.value = ''; inp.click();
}
async function overlayDXF(file) {
  if (!file) return;
  if (!/\.dxf$/i.test(file.name)) { toast('重ねられるのは DXF ファイルです'); return; }
  const shapes = importDXF(decodeDXF(await file.arrayBuffer()));
  if (!shapes.length) { toast('読み込める図形がありませんでした' + skippedNote(shapes)); return; }
  // 名前（レイヤー名の頭に付ける）: 既にあれば 2, 3 … を付ける
  const base = file.name.replace(/\.[^.]+$/, '').replace(/[:\s]+/g, '_').slice(0, 16) || '重ね';
  const used = new Set(overlayGroups());
  let name = base; for (let k = 2; used.has(name); k++) name = base + k;
  const aci = freeLayerColor([...OVERLAY_ACI, ...NEW_LAYER_ACI.filter((c) => !OVERLAY_ACI.includes(c))]);
  const tbl = new Map((shapes.layers || []).map((l) => [l.name, l]));
  for (const s of shapes) {
    const src = s.layer ?? '0';
    s.layer = name + ':' + src;
    if (!tbl.has(src)) tbl.set(src, { name: src, aci: 7, visible: true, locked: false });
  }
  shapes.layers = [...tbl.values()].map((l) => ({ ...l, name: name + ':' + l.name, aci, locked: false }));
  const before = new Set(Object.keys(doc.ents));
  let n = 0;
  const ok = commit(() => { n = addShapes(shapes); });
  if (!ok) return;
  sel = new Set(Object.keys(doc.ents).filter((id) => !before.has(id) && entEditable(doc.ents[id])).map((id) => 'e:' + id));
  renderLayers(); fitView(); redraw();
  const cn = { 1: '赤', 5: '青', 6: '紫', 3: '緑', 30: '橙' }[aci];
  toast(`${name} を${cn}で重ねました（${n} 個・選択中）。錠ケースなら「キレイ」で整理すると、そのまま「おすすめ配置」で比べられます。ほかは「移動」で基準点を合わせます${skippedNote(shapes)}`);
}

// ---------- 吸着: 端点・中心・交点・中点・線上 ----------
function snapGeo(sx, sy, o = {}) {
  const w = toW(sx, sy);
  const ex = o.exclude || new Set();
  const ents = [];
  for (const id in doc.ents) {
    const e = doc.ents[id];
    if (ex.has(id) || !isGeo(e) || !entVisible(e)) continue;
    ents.push(e);
  }
  // 端点・中心（中心を優先: 鍵穴の絵など細かい端点が中心の近くに多いため）
  let bp = null, dp = 10, bc = null, dc = 12;
  for (const e of ents) {
    const list = e.type === 'line' ? [[e.a, 'pt'], [e.b, 'pt']] : e.type === 'circle' ? [[e.c, 'ctr']] : [[e.c, 'ctr'], [e.a, 'pt'], [e.b, 'pt']];
    for (const [pid, kind] of list) {
      const P0 = PT(pid); if (!P0) continue;
      const s = toS(P0); const d = Math.hypot(s.x - sx, s.y - sy);
      if (kind === 'ctr') { if (d < dc) { dc = d; bc = { x: P0.x, y: P0.y, kind, eid: e.id }; } }
      else if (d < dp) { dp = d; bp = { x: P0.x, y: P0.y, kind, eid: e.id }; }
    }
  }
  if (bc && !(bp && dp < 3 && dp < dc * 0.3)) return bc;
  if (bp) return bp;
  let best = null, bd;
  // 近くの線（交点・中点・線上の候補）
  const near = [];
  for (const e of ents) { const n = nearestOnEnt(e, w); const d = n.d * view.s; if (d < 12) near.push({ e, d, p: n.p }); }
  near.sort((p, q) => p.d - q.d);
  const cand = near.slice(0, 24);
  bd = 10;
  for (let i = 0; i < cand.length; i++) {
    for (let j = i + 1; j < cand.length; j++) {
      for (const q of entInter(cand[i].e, cand[j].e)) {
        const s = toS(q); const d = Math.hypot(s.x - sx, s.y - sy);
        if (d < bd) { bd = d; best = { x: q.x, y: q.y, kind: 'int' }; }
      }
    }
  }
  if (best) return best;
  bd = 9;
  for (const c of cand) {
    if (c.e.type !== 'line') continue;
    const m = G.mid(PT(c.e.a), PT(c.e.b)); const s = toS(m); const d = Math.hypot(s.x - sx, s.y - sy);
    if (d < bd) { bd = d; best = { x: m.x, y: m.y, kind: 'mid', eid: c.e.id }; }
  }
  if (best) return best;
  if (cand.length && cand[0].d < 7) return { x: cand[0].p.x, y: cand[0].p.y, kind: 'on', eid: cand[0].e.id };
  return { x: w.x, y: w.y, kind: 'none' };
}
// 2つの図形の交点（線・円・円弧）
function entInter(e, f) {
  const segOf = (x) => [PT(x.a), PT(x.b)];
  const onArc = (x, p) => {
    if (x.type !== 'arc') return true;
    const { c, r, a0, sweep } = arcInfo(x);
    const t = G.wrap2pi(G.ang(G.sub(p, c)) - a0);
    return t <= sweep + 1e-9 / Math.max(r, 1e-9) || t >= 2 * Math.PI - 1e-9;
  };
  const inSeg = (a, b, p) => { const d = G.sub(b, a), L2 = G.dot(d, d); if (L2 < 1e-18) return false; const t = G.dot(G.sub(p, a), d) / L2; return t > -1e-9 && t < 1 + 1e-9; };
  if (e.type === 'line' && f.type === 'line') {
    const [a, b] = segOf(e), [c, d] = segOf(f);
    const p = G.llInter(a, b, c, d);
    return p && inSeg(a, b, p) && inSeg(c, d, p) ? [p] : [];
  }
  const lineCirc = (ln, ci) => {
    const [a, b] = segOf(ln); const { c, r } = arcInfo(ci);
    const d = G.sub(b, a), fv = G.sub(a, c);
    const A = G.dot(d, d), B = 2 * G.dot(fv, d), C = G.dot(fv, fv) - r * r;
    const disc = B * B - 4 * A * C; if (A < 1e-18 || disc < 0) return [];
    const out = [];
    for (const s of [-1, 1]) { const t = (-B + s * Math.sqrt(disc)) / (2 * A); if (t > -1e-9 && t < 1 + 1e-9) { const p = G.add(a, G.mul(d, t)); if (onArc(ci, p)) out.push(p); } }
    return out;
  };
  if (e.type === 'line') return lineCirc(e, f);
  if (f.type === 'line') return lineCirc(f, e);
  const A = arcInfo(e), B = arcInfo(f);
  const dd = G.dist(A.c, B.c);
  if (dd < 1e-12 || dd > A.r + B.r || dd < Math.abs(A.r - B.r)) return [];
  const a = (A.r * A.r - B.r * B.r + dd * dd) / (2 * dd), h = Math.sqrt(Math.max(0, A.r * A.r - a * a));
  const u = G.mul(G.sub(B.c, A.c), 1 / dd), m = G.add(A.c, G.mul(u, a)), n = G.perp(u);
  return [G.add(m, G.mul(n, h)), G.sub(m, G.mul(n, h))].filter((p) => onArc(e, p) && onArc(f, p));
}
const SNAP_NAME = { pt: '端点', ctr: '中心', int: '交点', mid: '中点', on: '線上' };
function drawGeoSnap(sn) {
  if (!sn || sn.kind === 'none') return;
  const s = toS(sn);
  ctx.save(); ctx.lineWidth = 1.6; ctx.strokeStyle = COL.snap; ctx.setLineDash([]);
  ctx.beginPath();
  if (sn.kind === 'pt') ctx.rect(s.x - 6, s.y - 6, 12, 12);
  else if (sn.kind === 'ctr') { ctx.arc(s.x, s.y, 6, 0, Math.PI * 2); ctx.moveTo(s.x - 9, s.y); ctx.lineTo(s.x + 9, s.y); ctx.moveTo(s.x, s.y - 9); ctx.lineTo(s.x, s.y + 9); }
  else if (sn.kind === 'int') { ctx.moveTo(s.x - 6, s.y - 6); ctx.lineTo(s.x + 6, s.y + 6); ctx.moveTo(s.x + 6, s.y - 6); ctx.lineTo(s.x - 6, s.y + 6); ctx.rect(s.x - 7, s.y - 7, 14, 14); }
  else if (sn.kind === 'mid') { ctx.moveTo(s.x, s.y - 7); ctx.lineTo(s.x + 7, s.y + 5); ctx.lineTo(s.x - 7, s.y + 5); ctx.closePath(); }
  else { ctx.moveTo(s.x - 5, s.y - 5); ctx.lineTo(s.x + 5, s.y + 5); ctx.moveTo(s.x + 5, s.y - 5); ctx.lineTo(s.x - 5, s.y + 5); }
  ctx.stroke(); ctx.restore();
  inferBadge(sn, SNAP_NAME[sn.kind]);
}

// ---------- 移動（基準点 → 移動先） ----------
// 選んだ図形の点（固定点・ロックされたレイヤーの点は動かさない）
function selMovePts() {
  const ids = [...sel].filter((k) => k[0] === 'e').map((k) => k.slice(2)).filter((id) => doc.ents[id]);
  const pts = new Set();
  const frozen = frozenPts();
  for (const id of ids) for (const p of doc.ents[id].type === 'wire' ? ktFreeEnds(doc.ents[id]) : entPts(doc.ents[id])) if (doc.pts[p] && !doc.pts[p].fixed && !frozen.has(p)) pts.add(p);
  for (const k of sel) if (k[0] === 'p' && doc.pts[k.slice(2)] && !doc.pts[k.slice(2)].fixed) pts.add(k.slice(2));
  ktJoinPts(pts); return { ids, pts };
}
// Shift を押している間: 横だけ・縦だけに動かす
let shiftHeld = false;
window.addEventListener('keydown', (ev) => { if (ev.key === 'Shift' && !shiftHeld) { shiftHeld = true; if (tool && tool.name === 'move' && tool.move && mouse.inside) tool.move(mouse.sx, mouse.sy); } });
window.addEventListener('keyup', (ev) => { if (ev.key === 'Shift') { shiftHeld = false; if (tool && tool.name === 'move' && tool.move && mouse.inside) tool.move(mouse.sx, mouse.sy); } });
let moveOffOrigin = false;   // 原点にくっついた図形も、原点から離して動かす（レイヤーごと動かすとき）
TOOLS.move = () => {
  let base = null, cur = null; const off = moveOffOrigin; moveOffOrigin = false;
  // 移動先: Shift なら大きい方の向きだけ
  const dest = (sn) => {
    if (!base || !shiftHeld) return sn;
    const dx = sn.x - base.x, dy = sn.y - base.y;
    return Math.abs(dx) >= Math.abs(dy) ? { ...sn, y: base.y, axis: '横だけ' } : { ...sn, x: base.x, axis: '縦だけ' };
  };
  const T = {
    get hint() {
      if (!sel.size) return '移動: 先に動かす図形を選んでください（範囲選択でまとめて選べます）';
      return base ? '移動先をクリック（端点・中心・交点・中点に吸着。Shift を押すと横だけ・縦だけ）／Esc でやめる' : '基準点をクリック（例: シリンダーやレバーの中心・フロントの角）';
    },
    start() {
      if (![...sel].some((k) => k[0] === 'e')) { toast('先に動かす図形を選んでください（範囲選択でまとめて選べます）'); setTool('select'); return; }
      setHint(T.hint);
    },
    move(sx, sy) {
      cur = dest(snapGeo(sx, sy, base ? { exclude: new Set(selMovePts().ids) } : {}));
      redraw();
    },
    down(ev, sx, sy) {
      if (ev.button !== 0) return;
      const sn = dest(snapGeo(sx, sy, base ? { exclude: new Set(selMovePts().ids) } : {}));
      if (!base) { base = sn; setHint(T.hint); redraw(); return; }
      const dx = sn.x - base.x, dy = sn.y - base.y;
      const { ids, pts } = selMovePts();
      const ok = commit(() => {
        if (off) { const all = new Set([...ids.flatMap((i) => entAllPts(ENT(i))), ...pts]); if (leaveOrigin(ids, all)) for (const p of all) pts.add(p); }
        for (const [p, m] of blockMove(pts)) { if (m.x) doc.pts[p].x += dx; if (m.y) doc.pts[p].y += dy; }
        for (const p of pts) { const q = doc.pts[p], a = q.follow && doc.pts[q.follow]; if (a) { q.fx = q.x - a.x; q.fy = q.y - a.y; } }   // 文字だけ動かしたときは、付いていく位置を覚え直す
      });
      if (ok) toast(`移動しました（横 ${fmtNum(dx, 2)}・縦 ${fmtNum(dy, 2)}）`);
      base = null; cur = null; setTool('select');
    },
    draw() {
      if (base && cur) {
        const dx = cur.x - base.x, dy = cur.y - base.y;
        const { ids } = selMovePts();
        const P = (pid) => ({ x: PT(pid).x + dx, y: PT(pid).y + dy });
        let n = 0;
        for (const id of ids) {
          const e = doc.ents[id]; if (++n > 3000) break;
          if (e.type === 'line') strokePreview({ type: 'line', a: P(e.a), b: P(e.b) });
          else if (e.type === 'circle') strokePreview({ type: 'circle', c: P(e.c), r: e.r });
          else if (e.type === 'arc') { const c = P(e.c), a = P(e.a), b = P(e.b); strokePreview({ type: 'arc', c, r: G.dist(a, c), a0: G.ang(G.sub(a, c)), a1: G.ang(G.sub(b, c)) }); }
          else if (e.type === 'text') drawText(e, COL.preview, false, P(e.p));
          else if (isKt(e)) ktGhost(e, P);
        }
        strokePreview({ type: 'line', a: base, b: cur }, '#ff8a00', [5, 4]);
        dotS(base, '#ff8a00');
        if (cur.axis) { inferBadge(cur, cur.axis); return; }
      }
      drawGeoSnap(cur);
    },
    esc() { if (base) { base = null; setHint(T.hint); redraw(); return true; } return false; },
  };
  return T;
};

// ---------- 測る ----------
TOOLS.measure = () => {
  let a = null, b = null, cur = null;
  const T = {
    hint: '測る: 1点目 → 2点目をクリック（端点・中心・交点・中点に吸着）。円をクリックすると直径も表示／Esc で終わり',
    move(sx, sy) { cur = snapGeo(sx, sy); redraw(); },
    down(ev, sx, sy) {
      if (ev.button !== 0) return;
      const sn = snapGeo(sx, sy);
      if (!a || b) { a = sn; b = null; }
      else {
        b = sn;
        const dx = b.x - a.x, dy = b.y - a.y;
        toast(`距離 ${fmtNum(Math.hypot(dx, dy), 2)}（横 ${fmtNum(Math.abs(dx), 2)}・縦 ${fmtNum(Math.abs(dy), 2)}）`);
      }
      redraw();
    },
    draw() {
      const end = b || cur;
      if (a && end) {
        strokePreview({ type: 'line', a, b: end }, '#e8590c', b ? [] : [5, 4]);
        dotS(a, '#e8590c'); if (b) dotS(b, '#e8590c');
        const dx = end.x - a.x, dy = end.y - a.y;
        // 横・縦の補助線
        if (Math.abs(dx) > 1e-9 && Math.abs(dy) > 1e-9) {
          strokePreview({ type: 'line', a, b: { x: end.x, y: a.y } }, 'rgba(232,89,12,.45)', [3, 3]);
          strokePreview({ type: 'line', a: { x: end.x, y: a.y }, b: end }, 'rgba(232,89,12,.45)', [3, 3]);
        }
        const s = toS(G.mid(a, end));
        const txt = `${fmtNum(Math.hypot(dx, dy), 2)}  （横 ${fmtNum(Math.abs(dx), 2)} / 縦 ${fmtNum(Math.abs(dy), 2)}）`;
        ctx.font = 'bold 12px system-ui, sans-serif'; const w = ctx.measureText(txt).width + 12;
        ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.strokeStyle = '#e8590c'; ctx.lineWidth = 1;
        roundRect(s.x - w / 2, s.y - 28, w, 20, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#b3400a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(txt, s.x, s.y - 18);
      }
      // 円・円弧の上なら直径
      if (cur && cur.eid && doc.ents[cur.eid] && isCirc(doc.ents[cur.eid]) && cur.kind === 'on') {
        const e = doc.ents[cur.eid]; inferBadge(cur, `φ${fmtNum(radius(e) * 2, 2)}（R${fmtNum(radius(e), 2)}）`);
      } else drawGeoSnap(cur);
    },
    esc() { if (a) { a = b = null; redraw(); return true; } return false; },
  };
  return T;
};

// ---------- 比較: 片方にしかない線を色分け ----------
// A の各図形を細かく区切り、B のどの線からも tol より離れている所を「A だけ」とする
function compareGroups(gA, gB, tol) {
  const geo = (g) => Object.values(doc.ents).filter((e) => isGeo(e) && !e.cons && entVisible(e) && entGroup(e) === g);
  const A = geo(gA), B = geo(gB);
  const build = (list) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const e of list) for (const p of entSamples(e, 8)) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    const cell = Math.max(tol * 4, Math.hypot(x1 - x0, y1 - y0) / 150 || 1);
    const grid = new Map();
    for (const e of list) {
      const s = e.type === 'circle' ? (() => { const c = PT(e.c); return [{ x: c.x - e.r, y: c.y - e.r }, { x: c.x + e.r, y: c.y + e.r }]; })() : entSamples(e, 16);
      let bx0 = Infinity, by0 = Infinity, bx1 = -Infinity, by1 = -Infinity;
      for (const p of s) { bx0 = Math.min(bx0, p.x); by0 = Math.min(by0, p.y); bx1 = Math.max(bx1, p.x); by1 = Math.max(by1, p.y); }
      for (let i = Math.floor((bx0 - tol) / cell); i <= Math.floor((bx1 + tol) / cell); i++) {
        for (let j = Math.floor((by0 - tol) / cell); j <= Math.floor((by1 + tol) / cell); j++) {
          const k = i + ',' + j; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(e);
        }
      }
    }
    return { cell, grid };
  };
  const only = (list, other) => {
    const { cell, grid } = build(other);
    const near = (p) => {
      for (const e of grid.get(Math.floor(p.x / cell) + ',' + Math.floor(p.y / cell)) || []) if (nearestOnEnt(e, p).d <= tol) return true;
      return false;
    };
    const runs = [];   // [{ id, pts: [...] }]
    let len = 0;
    for (const e of list) {
      const L = e.type === 'line' ? G.dist(PT(e.a), PT(e.b)) : radius(e) * arcInfo(e).sweep;
      const n = Math.max(4, Math.min(600, Math.ceil(L / Math.max(tol, 0.25))));
      const ps = e.type === 'line'
        ? Array.from({ length: n + 1 }, (_, i) => G.add(PT(e.a), G.mul(G.sub(PT(e.b), PT(e.a)), i / n)))
        : entSamples(e, n);
      let run = null;
      for (let i = 0; i < ps.length; i++) {
        if (!near(ps[i])) { if (!run) { run = { id: e.id, pts: i ? [ps[i - 1]] : [] }; } run.pts.push(ps[i]); }
        else if (run) { run.pts.push(ps[i]); runs.push(run); run = null; }
      }
      if (run) runs.push(run);
    }
    for (const r of runs) for (let i = 1; i < r.pts.length; i++) len += G.dist(r.pts[i - 1], r.pts[i]);
    return { runs, len };
  };
  return { a: only(A, B), b: only(B, A), nA: A.length, nB: B.length };
}
TOOLS.compare = () => {
  const groups = () => {
    const s = new Set(); for (const id in doc.ents) { const e = doc.ents[id]; if (isGeo(e) && entVisible(e)) s.add(entGroup(e)); }
    return [...s].sort((p, q) => (p === BASE_GROUP ? -1 : q === BASE_GROUP ? 1 : 0));
  };
  let gA = null, gB = null, tol = 0.1, fade = true, res = null, box = null;
  const colA = '#1c7ed6', colB = '#e03131';
  const run = () => {
    if (!gA || !gB || gA === gB) { res = null; return; }
    try { res = compareGroups(gA, gB, tol); } catch (e) { console.error(e); res = null; toast('比較できませんでした: ' + e.message); }
  };
  const panel = () => {
    if (!box) { box = document.createElement('div'); box.id = 'tidy-opts'; box.className = 'cmp'; stage.appendChild(box); }
    const gs = groups();
    const opt = (sel0) => gs.map((g) => `<option ${g === sel0 ? 'selected' : ''}>${escHtml(g)}</option>`).join('');
    box.innerHTML = `<div class="ttl">比較 <span class="scope">表示中の線どうし</span></div>
      <label class="cmp-row"><i style="background:${colA}"></i><select data-g="a">${opt(gA)}</select><span>だけにある線</span></label>
      <label class="cmp-row"><i style="background:${colB}"></i><select data-g="b">${opt(gB)}</select><span>だけにある線</span></label>
      <label class="cmp-row">ずれの許容 <input type="number" step="0.05" min="0.01" value="${tol}" data-tol> mm</label>
      <label><input type="checkbox" data-fade ${fade ? 'checked' : ''}>同じ所（共通の線）を薄く</label>
      <div class="btns"><button class="go">再計算</button><button class="cancel">閉じる</button></div>
      <div class="note">${escHtml(gB)} を ${escHtml(gA)} に合わせたとき、<b style="color:${colB}">赤</b>は ${escHtml(gB)} にしかない線（追加の加工が要るかもしれない所）、<b style="color:${colA}">青</b>は ${escHtml(gA)} にしかない線（今の加工跡が残る所）です。文字・寸法などのレイヤーを隠すと見やすくなります</div>`;
    box.querySelectorAll('select').forEach((s) => s.addEventListener('change', () => { if (s.dataset.g === 'a') gA = s.value; else gB = s.value; run(); panel(); redraw(); }));
    box.querySelector('[data-tol]').addEventListener('change', (ev) => { const v = parseFloat(ev.target.value); if (v > 0) { tol = v; run(); panel(); redraw(); } });
    box.querySelector('[data-fade]').addEventListener('change', (ev) => { fade = ev.target.checked; redraw(); });
    box.querySelector('.go').addEventListener('click', () => { run(); panel(); redraw(); });
    box.querySelector('.cancel').addEventListener('click', () => setTool('select'));
  };
  return {
    hint: '比較: 2つの図面の、片方にしかない線を色分け（Esc で閉じる）。「重ねる」で読み込んだ図面どうしを比べます',
    start() {
      const gs = groups();
      if (gs.length < 2) { toast('比べる図面がありません。「重ねる」で DXF を読み込むか、「テンプレ」で錠ケースを 2 つ入れてください'); setTool('select'); return; }
      gA = gs[0]; gB = gs[gs.length - 1];
      sel.clear(); run(); panel(); redraw();
    },
    stop() { if (box) box.remove(); box = null; },
    move() {}, down() {},
    draw() {
      if (!res) return;
      if (fade) { ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(0, 0, cv.width, cv.height); }
      ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.setLineDash([]);
      for (const [r, col] of [[res.a, colA], [res.b, colB]]) {
        ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.globalAlpha = 0.9;
        ctx.beginPath();
        for (const run of r.runs) {
          run.pts.forEach((p, i) => { const s = toS(p); if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y); });
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    },
  };
};
