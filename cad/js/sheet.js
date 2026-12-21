'use strict';
// ============================================================
// 提出用の図枠（用紙の枠と表題欄）
//   「新規」で選ぶと、ロックした「図枠」レイヤーに作る。図面は実寸(mm)で描き、
//   図枠は 縮尺 1/N に合わせて N 倍の大きさにする（印刷すると用紙サイズになる）
// ============================================================
const SHEET_SIZES = {
  A3: { label: 'A3 横', w: 420, h: 297 },
  A4: { label: 'A4 横', w: 297, h: 210 },
  A4P: { label: 'A4 縦', w: 210, h: 297 },
};
const SHEET_MARGIN = 10;   // 用紙の端から枠線まで (mm)

// 表題欄の行（右下）。幅 180mm（A4縦は 190mm に収まるよう 170mm）
//   cells: [ラベル, キー, 幅] を左から並べる
const TITLE_ROWS = [
  [['件名', 'title', 1]],
  [['図面名', 'name', 1]],
  [['日付', 'date', 0.5], ['縮尺', 'scale', 0.5]],
  [['作成者', 'author', 0.5], ['図番', 'number', 0.5]],
  [['会社名', 'company', 1]],
];

function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
}

// opts: { size: 'A3'|'A4'|'A4P', scale: N, fields: { title, name, date, author, number, company } }
function buildSheet(opts) {
  const S = SHEET_SIZES[opts.size]; if (!S) return;
  const N = opts.scale > 0 ? opts.scale : 1;
  const keepCur = doc.curLayer;
  const lay = { id: nid('L'), name: '図枠', aci: 8, visible: true, locked: false, frame: true };
  doc.layers.unshift(lay);
  doc.curLayer = lay.id;

  // 図形の点は anno（ソルバーの対象外＝動かない）
  const P = (x, y) => addPt(x * N, y * N, { anno: true });
  const rect = (x0, y0, x1, y1) => {
    const a = P(x0, y0), b = P(x1, y0), c = P(x1, y1), d = P(x0, y1);
    addLine(a, b); addLine(b, c); addLine(c, d); addLine(d, a);
  };
  const line = (x0, y0, x1, y1) => addLine(P(x0, y0), P(x1, y1));
  const text = (x, y, str, h, key) => { if (str) { const id = addText(P(x, y), str, h * N, 0); if (key) doc.ents[id].sheetKey = key; } };

  // 枠線: 左下を原点に
  const W = S.w - SHEET_MARGIN * 2, H = S.h - SHEET_MARGIN * 2;
  rect(0, 0, W, H);

  // 表題欄
  const tw = Math.min(180, W - 20), rh = 8, lw = 22;
  const th = rh * TITLE_ROWS.length;
  const x0 = W - tw;
  rect(x0, 0, W, th);
  const f = opts.fields || {};
  TITLE_ROWS.forEach((row, i) => {
    const yTop = th - rh * i, yBot = yTop - rh;
    if (i) line(x0, yTop, W, yTop);
    let x = x0;
    for (const [label, key, frac] of row) {
      const cw = tw * frac;
      if (x > x0) line(x, yBot, x, yTop);
      line(x + lw, yBot, x + lw, yTop);
      text(x + 2, yBot + 2.6, label, 3);
      const val = key === 'scale' ? scaleLabel(N) : f[key];
      text(x + lw + 2.5, yBot + 2.2, val, key === 'title' ? 4.5 : 3.5, key);
      x += cw;
    }
  });

  lay.locked = true;
  doc.curLayer = keepCur;
  doc.sheet = { size: opts.size, scale: N };
}

const scaleLabel = (n) => '1/' + n;
// 縮尺を途中で変える: 図枠を拡大縮小して表題欄の「縮尺」を書き換える（表題欄の他の文字はそのまま）
// 縮尺の記録がない図面でも、図枠の「1/N」の文字から読み取る
function inferSheet() {
  if (doc.sheet) return doc.sheet;
  const t = Object.values(doc.ents).find((e) => e.type === 'text' && entLayer(e).frame && /^1\/\d+(\.\d+)?$/.test(e.str));
  if (t) doc.sheet = { scale: parseFloat(t.str.slice(2)) };
  return doc.sheet || null;
}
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
