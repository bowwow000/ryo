'use strict';
// ============================================================
// 提出用の図枠（用紙の枠と表題欄）
//   「新規」で選ぶと、ロックした「図枠」レイヤーに作る。図面は実寸(mm)で描き、
//   図枠は 縮尺 1/N に合わせて N 倍の大きさにする（印刷すると用紙サイズになる）
//   doc.sheet = { size, scale, fields }
// ============================================================
const SHEET_SIZES = {
  A3: { label: 'A3 横', w: 420, h: 297 },
  A4: { label: 'A4 横', w: 297, h: 210 },
  A4P: { label: 'A4 縦', w: 210, h: 297 },
};
const SHEET_MARGIN = 10;   // 用紙の端から枠線まで (mm)
const SHEET_FIELDS = ['title', 'name', 'date', 'author', 'company', 'number'];

// 表題欄の行（右下）。cells: [ラベル, キー, 幅の割合] を左から並べる
const TITLE_ROWS = [
  [['件名', 'title', 1]],
  [['図面名', 'name', 1]],
  [['日付', 'date', 0.5], ['縮尺', 'scale', 0.5]],
  [['作成者', 'author', 0.5], ['図番', 'number', 0.5]],
  [['会社名', 'company', 1]],
];
const TITLE_RH = 8, TITLE_LW = 22;

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
}
const scaleLabel = (n) => '1/' + n;

// 図枠の配置（用紙上の mm。図面上では N 倍）
function sheetLayout(size) {
  const S = SHEET_SIZES[size] || SHEET_SIZES.A3;
  const W = S.w - SHEET_MARGIN * 2, H = S.h - SHEET_MARGIN * 2;
  const tw = Math.min(180, W - 20), th = TITLE_RH * TITLE_ROWS.length, x0 = W - tw;
  const cells = [];
  TITLE_ROWS.forEach((row, i) => {
    const yTop = th - TITLE_RH * i, yBot = yTop - TITLE_RH;
    let x = x0;
    for (const [label, key, frac] of row) {
      cells.push({ label, key, x, yBot, yTop, w: tw * frac, row: i });
      x += tw * frac;
    }
  });
  return { W, H, tw, th, x0, cells };
}
const valuePos = (c) => ({ x: c.x + TITLE_LW + 2.5, y: c.yBot + 2.2 });

// opts: { size, scale, fields }。layerId を渡すとそのレイヤーに作り直す
function buildSheet(opts, layerId) {
  if (!SHEET_SIZES[opts.size]) return;
  const N = opts.scale > 0 ? opts.scale : 1;
  const keepCur = doc.curLayer;
  let lay = layerId && doc.layers.find((l) => l.id === layerId);
  if (!lay) { lay = { id: nid('L'), name: '図枠', aci: 8, visible: true, locked: false, frame: true }; doc.layers.unshift(lay); }
  const wasLocked = layerId ? lay.locked : true;
  lay.locked = false; lay.frame = true;
  doc.curLayer = lay.id;

  // 図形の点は anno（ソルバーの対象外＝動かない）
  const P = (x, y) => addPt(x * N, y * N, { anno: true });
  const rect = (x0, y0, x1, y1) => {
    const a = P(x0, y0), b = P(x1, y0), c = P(x1, y1), d = P(x0, y1);
    addLine(a, b); addLine(b, c); addLine(c, d); addLine(d, a);
  };
  const line = (x0, y0, x1, y1) => addLine(P(x0, y0), P(x1, y1));
  const text = (x, y, str, h, key) => { if (str) { const id = addText(P(x, y), str, h * N, 0); if (key) doc.ents[id].sheetKey = key; } };

  const L = sheetLayout(opts.size);
  rect(0, 0, L.W, L.H);              // 枠線: 左下を原点に
  rect(L.x0, 0, L.W, L.th);          // 表題欄
  const f = opts.fields || {};
  for (let i = 1; i < TITLE_ROWS.length; i++) line(L.x0, L.th - TITLE_RH * i, L.W, L.th - TITLE_RH * i);
  for (const c of L.cells) {
    if (c.x > L.x0) line(c.x, c.yBot, c.x, c.yTop);
    line(c.x + TITLE_LW, c.yBot, c.x + TITLE_LW, c.yTop);
    text(c.x + 2, c.yBot + 2.6, c.label, 3);
    const v = valuePos(c);
    text(v.x, v.y, c.key === 'scale' ? scaleLabel(N) : f[c.key], c.key === 'title' ? 4.5 : 3.5, c.key);
  }

  lay.locked = wasLocked;
  doc.curLayer = keepCur;
  doc.sheet = { size: opts.size, scale: N, fields: { ...f } };
}

// 縮尺の記録がない図面でも、図枠の「1/N」の文字から読み取る
function inferSheet() {
  if (doc.sheet) return doc.sheet;
  const t = Object.values(doc.ents).find((e) => e.type === 'text' && entLayer(e).frame && /^1\/\d+(\.\d+)?$/.test(e.str));
  if (t) doc.sheet = { scale: parseFloat(t.str.slice(2)) };
  return doc.sheet || null;
}
const frameLayer = () => doc.layers.find((l) => l.frame);

// 表題欄の今の文字を読む（後から文字を直接書き換えていても、その内容を使う）
function readSheetFields() {
  const sh = inferSheet(); if (!sh) return {};
  const N = sh.scale || 1, L = sheetLayout(sh.size || 'A3');
  const texts = Object.values(doc.ents).filter((e) => e.type === 'text' && entLayer(e).frame);
  const out = { ...(sh.fields || {}) };
  for (const c of L.cells) {
    if (c.key === 'scale') continue;
    const v = valuePos(c);
    const t = texts.find((e) => e.sheetKey === c.key) || texts.find((e) => Math.hypot(PT(e.p).x - v.x * N, PT(e.p).y - v.y * N) < 0.5 * N);
    out[c.key] = t ? t.str : '';
  }
  return out;
}
// 図枠を作り直す（用紙・縮尺・表題欄の変更）
function rebuildSheet(opts) {
  const lay = frameLayer();
  if (lay) {
    for (const id in doc.ents) if (entLayer(doc.ents[id]).id === lay.id) delete doc.ents[id];
    cleanup();
  }
  if (opts.size === 'none') {
    if (lay) doc.layers = doc.layers.filter((l) => l !== lay);
    delete doc.sheet;
    return;
  }
  buildSheet(opts, lay && lay.id);
}
// 点 w（図面座標）が表題欄の中か
function inTitleBlock(w) {
  const sh = doc.sheet; if (!sh || !sh.size) return false;
  const N = sh.scale || 1, L = sheetLayout(sh.size);
  return w.x >= L.x0 * N && w.x <= L.W * N && w.y >= 0 && w.y <= L.th * N;
}

// 縮尺を途中で変える: 図枠を拡大縮小して表題欄の「縮尺」を書き換える（表題欄の他の文字はそのまま）
function rescaleSheet(newN) {
  inferSheet();
  if (!doc.sheet || !(newN > 0)) return false;
  const oldN = doc.sheet.scale || 1;
  if (oldN === newN) return false;
  const f = newN / oldN;
  const frameEnts = Object.values(doc.ents).filter((e) => entLayer(e).frame);
  if (!frameEnts.length) return false;
  const pts = new Set();
  for (const e of frameEnts) {
    for (const p of entPts(e)) pts.add(p);
    if (e.type === 'text') {
      e.h *= f;
      if (e.sheetKey === 'scale' || (!e.sheetKey && /^1\/\d+(\.\d+)?$/.test(e.str))) e.str = scaleLabel(newN);
    }
  }
  for (const p of pts) { if (p === 'O') continue; const q = doc.pts[p]; if (q) { q.x *= f; q.y *= f; } }
  doc.sheet.scale = newN;
  return true;
}
