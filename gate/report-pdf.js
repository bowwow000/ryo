// 報告書PDFの作成
// 各ページを画像（キャンバス）として描き、それを並べた PDF ファイルを作る。
// 日本語フォントを埋め込まなくても端末の文字がそのまま使えるので、ファイルが軽く確実。

import { swingOf, swingAfter, drawSwing } from './swing.js';

const A4 = { w: 595.28, h: 841.89 }; // pt
const K = 2;                          // 1pt あたりのピクセル数（約144dpi）
const M = 28;                         // 余白
const TOP = M + 30;                   // 本文の開始位置
const FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Noto Sans JP","Yu Gothic","Meiryo",sans-serif';
const font = (size, bold = false) => `${bold ? 'bold ' : ''}${size}px ${FONT}`;
const LIST_ROWS = 34;                 // 一覧表 1ページの行数

const DETAIL = {
  2: { blockH: 368, cropW: 190, cropH: 142, cols: 4, rows: 1, imgH: 100 },
  1: { blockH: 755, cropW: 250, cropH: 188, cols: 3, rows: 3, imgH: 132 },
};

// ------------------------------------------------------------
// 描画の部品
// ------------------------------------------------------------
function newPage(landscape) {
  const w = landscape ? A4.h : A4.w;
  const h = landscape ? A4.w : A4.h;
  const c = document.createElement('canvas');
  c.width = Math.round(w * K);
  c.height = Math.round(h * K);
  const ctx = c.getContext('2d');
  ctx.scale(K, K);
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = 'top';
  ctx.lineJoin = 'round';
  return { c, ctx, w, h };
}

function fitText(ctx, s, maxW) {
  s = String(s ?? '');
  if (ctx.measureText(s).width <= maxW) return s;
  while (s && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
  return s + '…';
}

function wrap(ctx, s, maxW, maxLines) {
  const lines = [];
  for (const para of String(s ?? '').split('\n')) {
    let cur = '';
    for (const ch of para) {
      if (cur && ctx.measureText(cur + ch).width > maxW) { lines.push(cur); cur = ch; } else cur += ch;
    }
    lines.push(cur);
  }
  if (lines.length > maxLines) {
    const out = lines.slice(0, maxLines);
    out[maxLines - 1] = fitText(ctx, out[maxLines - 1], maxW - ctx.measureText('…').width).replace(/…$/, '') + '…';
    return out;
  }
  return lines;
}

function line(ctx, x1, y1, x2, y2, color = '#111', width = 0.6) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function pill(ctx, x, y, text, color, size = 8) {
  ctx.font = font(size, true);
  const w = ctx.measureText(text).width + size * 1.4;
  const h = size * 1.75;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect ? ctx.roundRect(x, y, w, h, h / 2) : ctx.rect(x, y, w, h);
  ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.fillText(text, x + size * 0.7, y + (h - size) / 2 - 0.5);
  return w;
}

function drawContain(ctx, img, x, y, w, h, bg = '#f2f2f2') {
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  const s = Math.min(w / iw, h / ih);
  ctx.drawImage(img, x + (w - iw * s) / 2, y + (h - ih * s) / 2, iw * s, ih * s);
}

// 表: cols = [{ label, w, align }], rows = [[セル...]]（セルは文字列 または { text, color }）
function table(ctx, x, y, cols, rows, { rowH = 18, headH = 19, size = 8.5 } = {}) {
  const totalW = cols.reduce((a, c) => a + c.w, 0);
  ctx.fillStyle = '#e9ecef';
  ctx.fillRect(x, y, totalW, headH);
  ctx.font = font(size, true);
  ctx.fillStyle = '#222';
  let cx = x;
  for (const c of cols) {
    ctx.textAlign = 'center';
    ctx.fillText(fitText(ctx, c.label, c.w - 4), cx + c.w / 2, y + (headH - size) / 2);
    cx += c.w;
  }
  ctx.textAlign = 'left';
  let cy = y + headH;
  rows.forEach((r, ri) => {
    if (ri % 2 === 1) { ctx.fillStyle = '#fafafa'; ctx.fillRect(x, cy, totalW, rowH); }
    cx = x;
    r.forEach((cell, i) => {
      const c = cols[i];
      const t = typeof cell === 'object' && cell ? cell : { text: cell };
      ctx.font = font(size, !!t.bold || !!t.color);
      ctx.fillStyle = t.color || '#111';
      const s = fitText(ctx, t.text ?? '', c.w - 6);
      if (c.align === 'center') { ctx.textAlign = 'center'; ctx.fillText(s, cx + c.w / 2, cy + (rowH - size) / 2); }
      else if (c.align === 'right') { ctx.textAlign = 'right'; ctx.fillText(s, cx + c.w - 3, cy + (rowH - size) / 2); }
      else ctx.fillText(s, cx + 3, cy + (rowH - size) / 2);
      ctx.textAlign = 'left';
      cx += c.w;
    });
    cy += rowH;
    line(ctx, x, cy, x + totalW, cy, '#ccc', 0.5);
  });
  // 罫線
  ctx.strokeStyle = '#888';
  ctx.lineWidth = 0.6;
  ctx.strokeRect(x, y, totalW, cy - y);
  cx = x;
  for (const c of cols.slice(0, -1)) { cx += c.w; line(ctx, cx, y, cx, cy, '#bbb', 0.5); }
  return cy;
}

// 寸法・品番が出る所に添える断り書き（画面と PDF で同じ文。2026/12/30 利用者の希望）
export const NOTICE = '寸法は目安です。加工や発注の前に、現物またはメーカーの最新のカタログ・図面で確認してください。';

function frame(pg, { title, right, footer, pageNo, total, notice }) {
  const { ctx, w, h } = pg;
  ctx.fillStyle = '#111';
  ctx.font = font(13, true);
  ctx.fillText(fitText(ctx, title, w - 2 * M - 170), M, M);
  if (right) {
    ctx.font = font(9);
    ctx.fillStyle = '#444';
    ctx.textAlign = 'right';
    ctx.fillText(fitText(ctx, right, 165), w - M, M + 3);
    ctx.textAlign = 'left';
  }
  line(ctx, M, M + 20, w - M, M + 20, '#111', 1.2);
  const fy = h - M + (notice ? 2 : 9);   // 断り書きは、家庭用のプリンターでも切れない高さまで上げる
  ctx.font = font(7.5);
  ctx.fillStyle = '#777';
  ctx.fillText(fitText(ctx, footer, w - 2 * M - 60), M, fy);
  if (notice) ctx.fillText(NOTICE, M, fy + 8.5);
  ctx.textAlign = 'right';
  ctx.fillText(`${pageNo} / ${total}`, w - M, fy);
  ctx.textAlign = 'left';
}

// ------------------------------------------------------------
// 各ページ
// ------------------------------------------------------------
function drawCover(pg, o, tables) {
  const { ctx, w } = pg;
  const cx = w / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#111';
  ctx.font = font(28, true);
  ctx.fillText(fitText(ctx, o.title, w - 2 * M), cx, 170);
  line(ctx, cx - 150, 212, cx + 150, 212, '#111', 1.5);
  ctx.font = font(18, true);
  ctx.fillText(fitText(ctx, o.project.name, w - 2 * M), cx, 240);
  ctx.font = font(11);
  ctx.fillStyle = '#444';
  if (o.project.address) ctx.fillText(fitText(ctx, o.project.address, w - 2 * M), cx, 270);
  ctx.fillText(`作成日　${o.date}`, cx, 300);
  if (o.author) ctx.fillText(`作成者　${o.author}`, cx, 320);
  ctx.textAlign = 'left';

  drawCoverTables(pg, tables, 372);
}

// 集計表。図面が多くて表紙に入りきらない分は、次のページに続ける。[[{ title, cols, rows, note }…]…]（1 ページ目が表紙）
const COVER_ROW = 20;
function layoutCover(o, deps) {
  const S = deps.STATUSES;
  const cols = [{ label: '図面', w: 219 }, { label: '件数', w: 50, align: 'center' }, ...S.map((s) => ({ label: s.label, w: 50, align: 'center' }))];
  const row = (name, l, bold) => [{ text: name, bold }, { text: String(l.length), bold }, ...S.map((s) => {
    const n = l.filter((it) => (it.status || 'todo') === s.v).length;
    return bold ? { text: String(n), bold } : n ? { text: String(n), color: s.v === 'todo' ? '#333' : s.color } : '—';
  })];
  const doors = o.sections.flatMap((x) => x.its), devs = o.sections.flatMap((x) => x.devs || []);
  const kinds = [...new Set(devs.map((i) => i.kind || '（種類なし）'))];
  const all = [{ title: devs.length ? '集計（扉）' : '集計', cols, rows: [...o.sections.map(({ d, its }) => row(d.name, its)), row('合計', doors, true)] }];
  if (devs.length) all.push({ title: '集計（機器）', cols: [{ label: '種類', w: 219 }, ...cols.slice(1)], rows: [...kinds.map((k) => row(k, devs.filter((i) => (i.kind || '（種類なし）') === k))), row('合計', devs, true)] });
  const pages = [[]], end = A4.h - M - 24;
  let y = 372;
  for (const t of all) {
    let rest = t.rows, title = t.title;
    while (rest.length) {
      // 見出しと表の頭（40）のあとに入る行の数。「合計」だけが次のページに行かないように、1 行は一緒に送る
      let n = Math.floor((end - y - 40) / COVER_ROW);
      if (n < Math.min(3, rest.length)) { pages.push([]); y = TOP; continue; }
      if (n < rest.length) n = Math.min(n, rest.length - 2);
      const rows = rest.slice(0, n);
      pages[pages.length - 1].push({ title, cols: t.cols, rows });
      rest = rest.slice(n); y += 40 + rows.length * COVER_ROW + 20; title = `${t.title}（続き）`;
      if (rest.length) { pages.push([]); y = TOP; }
    }
  }
  if (o.filterLabel) pages[pages.length - 1].at(-1).note = `※ 対象: ${o.filterLabel}`;
  return pages;
}
function drawCoverTables({ ctx, w }, tables, y) {
  for (const { title, cols, rows, note } of tables) {
    const x = (w - cols.reduce((a, c) => a + c.w, 0)) / 2;
    ctx.font = font(11, true);
    ctx.fillStyle = '#111';
    ctx.fillText(title, x, y);
    y = table(ctx, x, y + 20, cols, rows, { rowH: COVER_ROW, headH: 20, size: 9 }) + 20;
    if (note) { ctx.font = font(8.5); ctx.fillStyle = '#666'; ctx.fillText(note, x, y - 12); }
  }
}

async function drawPlan(pg, d, its, deps, extra = []) {
  const { ctx, w, h } = pg;
  const ax = M, ay = TOP, aw = w - 2 * M, ah = h - M - TOP - 22;
  const img = await deps.getDrawingImage(d);
  const s = Math.min(aw / d.width, ah / d.height);
  const dw = d.width * s, dh = d.height * s;
  const ox = ax + (aw - dw) / 2, oy = ay + (ah - dh) / 2;
  ctx.drawImage(img, ox, oy, dw, dh);
  ctx.strokeStyle = '#999';
  ctx.lineWidth = 0.6;
  ctx.strokeRect(ox, oy, dw, dh);
  deps.drawMarks([...extra, ...its].map((it) => {
    const lead = typeof it.lx === 'number' && typeof it.ly === 'number' ? [ox + it.lx * dw, oy + it.ly * dh] : [null, null];
    return [ctx, it, ox + it.x * dw, oy + it.y * dh, ...lead, 0.7, 1, it._pc];
  }));
  // 凡例
  let x = M;
  const y = h - M - 14;
  for (const st of deps.STATUSES) {
    const n = its.filter((it) => (it.status || 'todo') === st.v).length;
    x += pill(ctx, x, y, `${st.label} ${n}`, st.color, 8) + 6;
  }
}

function drawList(pg, rows, deps) {
  const cols = [
    { label: '符号', w: 46 }, { label: '室名・場所', w: 76 }, { label: '種別', w: 28, align: 'center' },
    { label: '開き方', w: 40, align: 'center' }, { label: 'W', w: 30, align: 'right' }, { label: 'H', w: 30, align: 'right' },
    { label: '扉厚', w: 28, align: 'right' }, { label: '防火', w: 42, align: 'center' }, { label: 'メーカー・品番', w: 78 }, { label: 'BS', w: 24, align: 'right' },
    { label: '取り付ける錠', w: 73 }, { label: '状態', w: 44, align: 'center' },
  ];
  table(pg.ctx, M, TOP, cols, rows.map((it) => {
    const st = deps.statusOf(it.status);
    return [
      { text: it.code || '(符号なし)', bold: true }, it.room, it.kind, it.openType, it.w, it.h, it.t,
      it.fire && it.fire !== 'なし' ? it.fire : (it.fire || ''), [it.maker, it.model].filter(Boolean).join(' '), it.bs, [it.newLock && it.newWork === '追加' && '追加', it.newLock].filter(Boolean).join(' '),
      { text: st.label, color: st.v === 'todo' ? '#555' : st.color },
    ];
  }), { rowH: 20, headH: 20, size: 8.5 });
}

function drawDevList(pg, rows, deps) {
  const cols = [
    { label: '番号', w: 50 }, { label: '種類', w: 92 }, { label: 'メーカー・型番', w: 110 }, { label: '場所', w: 104 },
    { label: 'つながる扉', w: 70 }, { label: 'メモ', w: 69 }, { label: '状態', w: 44, align: 'center' },
  ];
  table(pg.ctx, M, TOP, cols, rows.map((it) => {
    const st = deps.statusOf(it.status);
    return [
      { text: it.code || '(番号なし)', bold: true }, it.kind, [it.maker, it.model].filter(Boolean).join(' '), it.room, it._links,
      String(it.note || '').replace(/\s*\n\s*/g, ' '), { text: st.label, color: st.v === 'todo' ? '#555' : st.color },
    ];
  }), { rowH: 20, headH: 20, size: 8.5 });
}

// 不具合・交換の履歴の表。扉ごと（item）か日付ごと（day）のまとまりに、見出しの帯を付ける。1 ページずつに分けて返す
const LOG_COLS = {
  item: [['日付', 60, 'date'], ['不具合の内容', 165, 'trouble'], ['したこと・メモ', 262, 'act'], ['今の様子', 52]],
  day: [['符号', 62, 'code'], ['室名・場所', 92, 'room'], ['不具合の内容', 135, 'trouble'], ['したこと・メモ', 198, 'act'], ['今の様子', 52]],
};
const LOG_HEAD = 19, LOG_LINES = 40;   // 見出しの帯の高さ、1 行に入れる文の行数（超えた分は次の行に分け、文は切らない）
function layoutLogs(logs) {
  const ctx = document.createElement('canvas').getContext('2d');
  const cols = LOG_COLS[logs.by] || LOG_COLS.item, top = TOP + 20, room = A4.h - M - 14 - top;
  const pages = [];
  let left = -1;
  const next = () => { pages.push([]); left = room; };
  const put = (r) => { pages[pages.length - 1].push(r); left -= r.h; };
  for (const g of logs.groups) {
    const rows = g.rows.flatMap((l) => {
      const cells = cols.slice(0, -1).map(([, w, k]) => { ctx.font = font(8.5, k === 'code'); return wrap(ctx, l[k], w - 7, Infinity); });
      const out = [], n = Math.max(...cells.map((c) => c.length));
      for (let k = 0; k < n; k += LOG_LINES) {
        const part = cells.map((c) => c.slice(k, k + LOG_LINES));
        out.push({ cells: part, h: Math.max(...part.map((c) => c.length)) * 11 + 8, res: k ? null : l.res });
      }
      return out;
    });
    const head = (cont) => ({ head: g.head + (cont ? '（続き）' : ''), sub: g.sub, n: g.rows.length, h: LOG_HEAD });
    // 短いまとまり（ページの 4 割まで）は途中で分けない。長いものも、見出しだけがページの下に残らないようにする
    const sum = rows.reduce((a, r) => a + r.h, LOG_HEAD);
    if (left < (sum <= room * 0.4 ? sum : LOG_HEAD + rows[0].h)) next();
    put(head());
    for (const r of rows) { if (left < r.h) { next(); put(head(true)); } put(r); }
  }
  return pages;
}
function drawLogs(pg, rows, by) {
  const { ctx } = pg, cols = LOG_COLS[by] || LOG_COLS.item, last = cols.length - 1;
  let y = table(ctx, M, TOP, cols.map(([label, w]) => ({ label, w })), [], { headH: 20 });
  const right = M + cols.reduce((a, c) => a + c[1], 0);
  for (const r of rows) {
    if (r.head) {
      ctx.fillStyle = '#f3f6f9'; ctx.fillRect(M, y, right - M, r.h);
      ctx.font = font(8.5); ctx.fillStyle = '#555'; ctx.textAlign = 'right';
      ctx.fillText(`${r.n} 件`, right - 5, y + 5.5); ctx.textAlign = 'left';
      ctx.font = font(9.5, true); ctx.fillStyle = '#111';
      const t = fitText(ctx, r.head, 220); ctx.fillText(t, M + 4, y + 5);
      const x = M + 4 + ctx.measureText(t).width + 10;
      ctx.font = font(8.5); ctx.fillStyle = '#333'; ctx.fillText(fitText(ctx, r.sub, right - 45 - x), x, y + 5.5);
    } else {
      let x = M;
      r.cells.forEach((ls, i) => {
        ctx.font = font(8.5, cols[i][2] === 'code'); ctx.fillStyle = '#111';
        ls.forEach((t, k) => ctx.fillText(t, x + 4, y + 5 + k * 11));
        line(ctx, x, y, x, y + r.h, '#bbb', 0.5);
        x += cols[i][1];
      });
      line(ctx, x, y, x, y + r.h, '#bbb', 0.5);
      if (r.res) { ctx.font = font(8.5, true); ctx.fillStyle = r.res.color; ctx.textAlign = 'center'; ctx.fillText(r.res.label, x + cols[last][1] / 2, y + 5); ctx.textAlign = 'left'; }
    }
    y += r.h;
    line(ctx, M, y, right, y, '#ccc', 0.5);
  }
  line(ctx, M, TOP, M, y, '#bbb', 0.5); line(ctx, right, TOP, right, y, '#bbb', 0.5);
}

// 使う商品の一覧（現場全体の合計）。履歴の表と同じく、文字が多い行は折り返す
const GOODS_COLS = [['品名', 178], ['バックセット・色・品番', 100], ['開く向きごとの数', 122], ['扉', 100], ['数', 39]];
function layoutGoods(goods) {
  const ctx = document.createElement('canvas').getContext('2d');
  ctx.font = font(8.5);
  const pages = [];
  let y = Infinity;
  for (const g of goods) {
    const cells = [g.name, g.spec, g.swing, g.doors].map((v, i) => wrap(ctx, v, GOODS_COLS[i][1] - 7, 12));
    const h = Math.max(...cells.map((c) => c.length)) * 11 + 8;
    if (y + h > A4.h - M - 24) { pages.push([]); y = TOP + 20; }
    pages[pages.length - 1].push({ cells, h, n: g.n });
    y += h;
  }
  return pages;
}
function drawGoods(pg, rows) {
  const { ctx } = pg;
  let y = table(ctx, M, TOP, GOODS_COLS.map(([label, w]) => ({ label, w })), [], { headH: 20 });
  const right = M + GOODS_COLS.reduce((a, c) => a + c[1], 0);
  for (const r of rows) {
    let x = M;
    r.cells.forEach((ls, i) => {
      ctx.font = font(8.5, i === 0); ctx.fillStyle = '#111';
      ls.forEach((t, k) => ctx.fillText(t, x + 4, y + 5 + k * 11));
      x += GOODS_COLS[i][1];
    });
    ctx.font = font(10, true); ctx.fillStyle = '#111'; ctx.textAlign = 'center';
    ctx.fillText(r.n, x + GOODS_COLS[4][1] / 2, y + 4); ctx.textAlign = 'left';
    y += r.h;
    line(ctx, M, y, right, y, '#ccc', 0.5);
  }
  let x = M;
  for (const [, w] of [...GOODS_COLS, ['', 0]]) { line(ctx, x, TOP, x, y, '#bbb', 0.5); x += w; }
}

async function drawDetail(ctx, x, y, w, it, d, siblings, photos, L, deps) {
  const st = deps.statusOf(it.status);
  // 見出し
  ctx.fillStyle = '#111';
  ctx.font = font(14, true);
  const dev = deps.isDev(it), memo = deps.isMemo(it);   // memo = 図面のメモ。状態や錠の欄はなく、文と写真だけ
  const code = memo ? `メモ ${it.code || ''}`.trim() : it.code || (dev ? '(番号なし)' : '(符号なし)');
  ctx.fillText(code, x, y);
  let hx = x + ctx.measureText(code).width + 10;
  if (!memo) hx += pill(ctx, hx, y + 1, st.label, st.color, 8.5) + 10;
  ctx.font = font(10);
  ctx.fillStyle = '#444';
  ctx.fillText(fitText(ctx, [it.room, d.name].filter(Boolean).join('　/　'), x + w - hx), hx, y + 3);
  line(ctx, x, y + 21, x + w, y + 21, '#999', 0.6);

  // 位置図
  const by = y + 28;
  const cv = document.createElement('canvas');
  try {
    await deps.renderCrop(d, it, siblings, cv, L.cropW * 1.5, L.cropH * 1.5, 0.3);
    ctx.drawImage(cv, x, by, L.cropW, L.cropH);
  } catch (e) {
    ctx.fillStyle = '#eee';
    ctx.fillRect(x, by, L.cropW, L.cropH);
  }
  cv.width = cv.height = 0;
  ctx.strokeStyle = '#aaa';
  ctx.lineWidth = 0.6;
  ctx.strokeRect(x, by, L.cropW, L.cropH);

  // 情報
  const tx = x + L.cropW + 10;
  const tw = w - L.cropW - 10;
  const dims = [it.w && `W${it.w}`, it.h && `H${it.h}`, it.t && `t${it.t}`].filter(Boolean).join(' × ');
  const mm = [it.maker, it.model].filter(Boolean).join(' ');
  const sw = dev || memo ? null : swingOf(it), chg = dev || memo ? null : swingAfter(it), aft = chg && swingOf(chg);   // aft = 施工で変わる扉の、変更後の向き
  // 行 = [見出し, 中身, 折り返してよい行数, 右に入れる図]
  const rows = memo ? [] : dev ? [
    ['種類', it.kind],
    ['メーカー・型番', mm],
    ['場所', it.room],
    ['つながる扉', it._links, 3],
  ] : [
    ['種別 / 開き方', [[it.kind, it.openType].filter(Boolean).join(' / '), sw?.text].filter(Boolean).join('\n'), 3, sw],
    // 機器や開く向きの図があるときは、メモの場所がせまくならないように、寸法と防火を 1 行にする
    ...(it._links || sw || aft ? [['寸法 / 防火', [dims, it.fire && (it.fire === 'なし' ? '防火なし' : it.fire)].filter(Boolean).join(' / ')], ...(it._links ? [['この扉の機器', it._links]] : [])] : [['寸法 (mm)', dims], ['防火', it.fire]]),
    [it.newWork === '追加' ? '既存錠（残す）' : 'メーカー・品番', [mm, it.bs && `BS${it.bs}`].filter(Boolean).join(' / ')],
    [deps.newWord(it), [aft && `開く向きを変更：${aft.text}`, [it.newLock, deps.newBsText(it) && `BS${deps.newBsText(it)}`, it.newNote].filter(Boolean).join(' / ')].filter(Boolean).join('\n'), aft ? 4 : 1, aft],
    ['その他金物', it.otherHw],
    // 使う商品（入れてある扉だけ）。1 品 1 行で、入りきらない分は「…」
    ...(it._goods ? [['使う商品', it._goods, aft ? 2 : 3]] : []),
  ];
  // 変更後の図や使う商品も入る扉は、メモが 2 行入る高さまで枠をのばす
  let boxH = L.cropH;
  const lay = rows.map(([k, v, n = 1, fig]) => {
    ctx.font = font(8.5);
    const fw = fig ? 62 : 0;   // 開く向きの図の幅
    const ls = n > 1 ? wrap(ctx, String(v || '').trim() || '—', tw - 80 - fw, n) : [fitText(ctx, v || '—', tw - 80)];
    return { k, ls, fig, fw, rh: Math.max(17 + (ls.length - 1) * 11, fig ? 38 : 0) };
  });
  if (aft || it._goods) boxH = Math.max(boxH, lay.reduce((a, r) => a + r.rh, 0) + 29);
  let ry = by;
  for (const { k, ls, fig, fw, rh } of lay) {
    ctx.fillStyle = '#f1f3f5';
    ctx.fillRect(tx, ry, 72, rh);
    ctx.font = font(8, true);
    ctx.fillStyle = '#444';
    ctx.fillText(k, tx + 4, ry + 4.5);
    ctx.font = font(8.5);
    ctx.fillStyle = '#111';
    ls.forEach((l, i) => ctx.fillText(l, tx + 77, ry + 4 + i * 11));
    if (fig) drawSwing(ctx, fig, tx + tw - fw - 1, ry + 1, fw, font);
    ry += rh;
    line(ctx, tx, ry, tx + tw, ry, '#ddd', 0.5);
  }
  // メモ
  const memoH = boxH - (ry - by);
  if (memoH > 14) {
    ctx.fillStyle = '#f1f3f5';
    ctx.fillRect(tx, ry, 72, memoH);
    ctx.font = font(8, true);
    ctx.fillStyle = '#444';
    ctx.fillText('メモ', tx + 4, ry + 4.5);
    ctx.font = font(8.5);
    ctx.fillStyle = '#111';
    const lines = wrap(ctx, it.note || '—', tw - 80, Math.max(1, Math.floor((memoH - 6) / 11)));
    lines.forEach((l, i) => ctx.fillText(l, tx + 77, ry + 4 + i * 11));
  }
  ctx.strokeStyle = '#aaa';
  ctx.strokeRect(tx, by, tw, boxH);
  line(ctx, tx + 72, by, tx + 72, by + boxH, '#ddd', 0.5);

  // 写真
  if (!photos) return;
  const py = by + boxH + 10;
  const gap = 6;
  const cw = (w - gap * (L.cols - 1)) / L.cols;
  const max = L.cols * L.rows;
  const shown = photos.slice(0, max);
  if (!photos.length) {
    ctx.font = font(8.5);
    ctx.fillStyle = '#888';
    ctx.fillText('写真なし', x, py);
    return;
  }
  for (let i = 0; i < shown.length; i++) {
    const ph = shown[i];
    const px = x + (i % L.cols) * (cw + gap);
    const pyy = py + Math.floor(i / L.cols) * (L.imgH + 16);
    try {
      const img = await deps.loadImageFromBlob(ph.blob);
      drawContain(ctx, img, px, pyy, cw, L.imgH);
    } catch (e) {
      ctx.fillStyle = '#eee';
      ctx.fillRect(px, pyy, cw, L.imgH);
    }
    const tag = deps.phStageLabel && !memo ? deps.phStageLabel(ph) : '';
    if (tag) {   // 現場調査・施工前・施工後の札
      ctx.font = font(7, true); const tw2 = ctx.measureText(tag).width + 8;
      ctx.fillStyle = { 現場調査: '#495057', 施工前: '#c26a00', 施工後: '#2b8a3e', その他: '#5f3dc4' }[tag] || '#495057'; ctx.fillRect(px, pyy + L.imgH + 2, tw2, 11);
      ctx.fillStyle = '#fff'; ctx.fillText(tag, px + 4, pyy + L.imgH + 4);
      ctx.font = font(7.5); ctx.fillStyle = '#333'; ctx.fillText(fitText(ctx, ph.caption || '', cw - tw2 - 4), px + tw2 + 4, pyy + L.imgH + 3);
    } else {
      ctx.font = font(7.5); ctx.fillStyle = '#333'; ctx.fillText(fitText(ctx, ph.caption || `写真${i + 1}`, cw), px, pyy + L.imgH + 3);
    }
  }
  if (photos.length > max) {
    ctx.font = font(8);
    ctx.fillStyle = '#666';
    ctx.textAlign = 'right';
    ctx.fillText(`ほか ${photos.length - max} 枚`, x + w, py - 10);
    ctx.textAlign = 'left';
  }
}

// ------------------------------------------------------------
// PDF ファイルの組み立て（ページ画像を JPEG のまま埋め込む）
// ------------------------------------------------------------
function buildPdf(pages, title) {
  const enc = new TextEncoder();
  const parts = [];
  let offset = 0;
  const offsets = [];
  const push = (d) => { const b = typeof d === 'string' ? enc.encode(d) : d; parts.push(b); offset += b.length; };
  const obj = (n, fn) => { offsets[n] = offset; push(`${n} 0 obj\n`); fn(); push('\nendobj\n'); };
  // PDF の文字列（UTF-16BE）
  const pdfText = (s) => {
    let hex = 'FEFF';
    for (const ch of String(s)) {
      const cp = ch.codePointAt(0);
      if (cp > 0xffff) { const v = cp - 0x10000; hex += ((0xd800 + (v >> 10)).toString(16) + (0xdc00 + (v & 0x3ff)).toString(16)).toUpperCase(); }
      else hex += cp.toString(16).padStart(4, '0').toUpperCase();
    }
    return `<${hex}>`;
  };

  push(new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a, 0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a])); // %PDF-1.4
  const n = pages.length;
  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  obj(1, () => push('<< /Type /Catalog /Pages 2 0 R >>'));
  obj(2, () => push(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`));
  pages.forEach((p, i) => {
    const pageN = 3 + i * 3, contN = pageN + 1, imgN = pageN + 2;
    const W = p.wPt.toFixed(2), H = p.hPt.toFixed(2);
    obj(pageN, () => push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /XObject << /Im0 ${imgN} 0 R >> >> /Contents ${contN} 0 R >>`));
    const content = `q ${W} 0 0 ${H} 0 0 cm /Im0 Do Q`;
    obj(contN, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
    obj(imgN, () => {
      push(`<< /Type /XObject /Subtype /Image /Width ${p.wPx} /Height ${p.hPx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.bytes.length} >>\nstream\n`);
      push(p.bytes);
      push('\nendstream');
    });
  });
  const infoN = 3 + n * 3;
  obj(infoN, () => push(`<< /Title ${pdfText(title)} /Producer (Genba Pin) >>`));
  const xref = offset;
  let x = `xref\n0 ${infoN + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= infoN; i++) x += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  push(x);
  push(`trailer\n<< /Size ${infoN + 1} /Root 1 0 R /Info ${infoN} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

// ------------------------------------------------------------
// 公開関数
// o = { project, sections: [{ d, its（扉）, devs（機器）, memos（写真を付けたメモ）, siblings, extra（メモ・文字）}], title, author, date, footer,
//       logs（履歴 { by: 'item'|'day', n, label, groups: [{ head, sub, rows: [{ date, code, room, trouble, act, res }] }] } か null）, cover, plan, list, detail, perPage(1|2), photos(bool), filterLabel,
//       dayPages（日報のページ。day-report.js の dayReport） }
// deps = { STATUSES, statusOf, fmtDate, getDrawingImage, renderCrop, drawPinMarker, loadImageFromBlob, photosOf(itemId) }
// ------------------------------------------------------------
export async function makeReportPdf(o, deps, onProgress = () => {}) {
  const L = DETAIL[o.perPage] || DETAIL[2];
  const plan = [];
  if (o.cover) layoutCover(o, deps).forEach((tables, i) => plan.push({ type: i ? 'cover2' : 'cover', tables }));
  plan.push(...(o.dayPages || []));   // 作業報告書（日報）。表紙のすぐあと
  for (const sec of o.sections) {
    if (o.plan) plan.push({ type: 'plan', sec });
    if (o.list && sec.its.length) {
      for (let i = 0; i < sec.its.length; i += LIST_ROWS) plan.push({ type: 'list', sec, rows: sec.its.slice(i, i + LIST_ROWS) });
    }
    const devs = sec.devs || [];
    if (o.list) for (let i = 0; i < devs.length; i += LIST_ROWS) plan.push({ type: 'devlist', sec, rows: devs.slice(i, i + LIST_ROWS) });
    if (o.detail) {
      const all = [...sec.its, ...devs, ...(o.photos ? sec.memos || [] : [])];   // 写真を付けたメモも、最後に入れる
      for (let i = 0; i < all.length; i += o.perPage) plan.push({ type: 'detail', sec, its: all.slice(i, i + o.perPage) });
    }
  }
  if (o.logs) for (const rows of layoutLogs(o.logs)) plan.push({ type: 'logs', rows });
  for (const rows of layoutGoods(o.goods || [])) plan.push({ type: 'goods', rows });
  if (!plan.length) throw new Error('出力する内容がありません');

  const pages = [];
  for (let i = 0; i < plan.length; i++) {
    onProgress(i + 1, plan.length);
    const p = plan[i];
    const landscape = p.type === 'plan' && p.sec.d.width > p.sec.d.height;
    const pg = newPage(landscape);
    const meta = { footer: o.footer, pageNo: i + 1, total: plan.length, notice: ['list', 'devlist', 'detail', 'goods'].includes(p.type) };
    if (p.type === 'cover') {
      drawCover(pg, o, p.tables);
      pg.ctx.font = font(7.5);
      pg.ctx.fillStyle = '#777';
      pg.ctx.textAlign = 'right';
      pg.ctx.fillText(`${i + 1} / ${plan.length}`, pg.w - M, pg.h - M + 9);
      pg.ctx.textAlign = 'left';
    } else if (p.type === 'cover2') {
      drawCoverTables(pg, p.tables, TOP);
      frame(pg, { title: '集計（続き）', ...meta });
    } else if (p.type === 'day') {   // 見出しはページの中にあるので、下の文字だけ
      await p.draw(pg);
      pg.ctx.font = font(7.5); pg.ctx.fillStyle = '#777';
      pg.ctx.fillText(fitText(pg.ctx, o.footer, pg.w - 2 * M - 50), M, pg.h - M + 4);
      pg.ctx.textAlign = 'right'; pg.ctx.fillText(`${i + 1} / ${plan.length}`, pg.w - M, pg.h - M + 4); pg.ctx.textAlign = 'left';
    } else if (p.type === 'plan') {
      const dn = p.sec.devs?.length || 0;
      await drawPlan(pg, p.sec.d, [...p.sec.its, ...(p.sec.devs || [])], deps, p.sec.extra);
      frame(pg, { title: `${p.sec.d.name}　配置図`, right: dn ? `扉 ${p.sec.its.length} 件・機器 ${dn} 件` : `${p.sec.its.length} 件`, ...meta });
    } else if (p.type === 'devlist') {
      drawDevList(pg, p.rows, deps);
      frame(pg, { title: `${p.sec.d.name}　機器一覧表`, right: `${p.sec.devs.length} 件`, ...meta });
    } else if (p.type === 'logs') {
      drawLogs(pg, p.rows, o.logs.by);
      frame(pg, { title: '不具合・交換の履歴', right: [o.logs.label, `${o.logs.n} 件`].filter(Boolean).join('　'), ...meta });
    } else if (p.type === 'goods') {
      drawGoods(pg, p.rows);
      frame(pg, { title: '使う商品の一覧', right: `${o.goods.length} 品`, ...meta });
    } else if (p.type === 'list') {
      drawList(pg, p.rows, deps);
      frame(pg, { title: `${p.sec.d.name}　一覧表`, right: `${p.sec.its.length} 件`, ...meta });
    } else {
      let y = TOP;
      for (const [k, it] of p.its.entries()) {
        if (k > 0) line(pg.ctx, M, y - 8, pg.w - M, y - 8, '#ccc', 0.5);
        const photos = o.photos ? await deps.photosOf(it.id) : null;
        await drawDetail(pg.ctx, M, y, pg.w - 2 * M, it, p.sec.d, p.sec.siblings, photos, L, deps);
        y += L.blockH + 12;
      }
      frame(pg, { title: `${p.sec.d.name}　詳細`, right: p.its.map((it) => (deps.isMemo(it) ? `メモ ${it.code || ''}`.trim() : it.code || '—')).join('・'), ...meta });
    }
    const blob = await new Promise((res, rej) => pg.c.toBlob((b) => (b ? res(b) : rej(new Error('ページの画像化に失敗しました'))), 'image/jpeg', 0.88));
    pages.push({ bytes: new Uint8Array(await blob.arrayBuffer()), wPx: pg.c.width, hPx: pg.c.height, wPt: pg.w, hPt: pg.h });
    pg.c.width = pg.c.height = 0;
    await new Promise((r) => setTimeout(r, 0)); // 画面を固まらせない
  }
  return { blob: buildPdf(pages, `${o.project.name} ${o.title}`), pageCount: pages.length };
}

export { A4, M, font, fitText, wrap, line, pill, drawContain };
