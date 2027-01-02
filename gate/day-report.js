// 作業報告書（日報）: 日付を選ぶと、その日に入れた履歴と写真を 1 つの PDF にまとめる。
// 入力（時間・作業した人・そのほかの報告など）は、この端末にだけ残す（同期はしない）。
// 写真の日付は createdAt（GATE に入れた日）。撮った日ではない。
import * as db from './db.js';
import { prefs } from './mode.js';
import { A4, M, font, newPage, fitText, wrap, line, pill, drawContain, buildPdf } from './report-pdf.js';

const TITLE = '作業報告書';
const WEEK = '日月火水木金土';
const dayDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dayText = (s) => { const d = dayDate(s); return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日（${WEEK[d.getDay()]}）`; };
const dayShort = (s) => { const d = dayDate(s); return `${d.getMonth() + 1}/${d.getDate()}（${WEEK[d.getDay()]}）`; };

const load = (k) => { try { return JSON.parse(prefs().getItem(k) || '{}') || {}; } catch { return {}; } };
const store = (k, v) => { try { prefs().setItem(k, JSON.stringify(v)); } catch { /* 残せなくても、PDF は作れる */ } };

// その日の分を集める。[{ id, it, logs, photos, edit }]
// edit: 履歴も写真もなく、情報を直しただけの扉（はじめはチェックを付けない）
function collect(day, items, photos, x) {
  const by = new Map(items.map((i) => [i.id, i])), out = new Map();
  const at = (id, it) => { if (!out.has(id)) out.set(id, { id, it, logs: [], photos: [] }); return out.get(id); };
  for (const l of items) if (x.isLog(l) && x.logDay(l) === day) at(l.of, by.get(l.of)).logs.push(l);
  for (const ph of photos) {
    const it = by.get(ph.itemId);
    if (it && !x.isLog(it) && x.ymd(ph.createdAt || 0) === day) at(it.id, it).photos.push(ph);
  }
  for (const it of items) if (x.isWork(it) && !out.has(it.id) && x.ymd(it.updatedAt || 0) === day) at(it.id, it).edit = true;
  const code = (e) => e.it?.code || e.logs[0]?.ofCode || '';
  for (const e of out.values()) { e.logs.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0)); x.sortPhotos(e.photos); }
  return [...out.values()].sort((a, b) => !!a.edit - !!b.edit || x.natural(code(a), code(b)));
}

// 履歴か写真がある日（新しい順）
function daysOf(items, photos, x) {
  const logs = items.filter(x.isLog), ids = new Set(items.filter((i) => !x.isLog(i)).map((i) => i.id));
  return [...new Set([...logs.map(x.logDay), ...photos.filter((ph) => ids.has(ph.itemId)).map((ph) => x.ymd(ph.createdAt || 0))])].sort().reverse();
}

const nameOf = (e, x) => [e.it ? e.it.code || x.noCode(e.it) : `${e.logs[0]?.ofCode || '(符号なし)'}（消した${e.logs[0]?.ofDev ? '機器' : '扉'}）`, e.it?.room].filter(Boolean).join('　');
const SAME = '同じ品番で交換', FREE = 'その他（品番・メモに記入）';
// 取り付ける錠の名前。決まっていなければ空
function newLockText(it) {
  const now = [it.maker, it.model].filter(Boolean).join(' '), note = String(it.newNote || '').trim();
  const l = it.newLock === SAME ? now : it.newLock === FREE ? '' : it.newLock || '';
  return [l, note].filter(Boolean).join('　');
}
// 履歴がない扉の「したこと」の下書き。完了にした扉だけ、取り付ける錠から作る
function draftWork(it, x) {
  if (!it || !x.isDoor(it) || it.status !== 'done') return '';
  const to = newLockText(it), from = [it.maker, it.model].filter(Boolean).join(' ');
  if (!to) return '';
  if (it.newWork === '追加') return `錠を追加：${to}${from ? `（既存の ${from} はそのまま）` : ''}`;
  if (it.newWork === '交換' || it.newLock === SAME || / 交換シリンダー$/.test(it.newLock || '')) return from && from !== to ? `錠を交換：${from} → ${to}` : `錠を交換：${to}`;
  return `錠を取り付け：${to}`;   // 交換か追加かを選んでいない扉は、決めつけない
}

export async function dayReportDialog(p, x) {
  const { esc } = x;
  const [items, photos] = await Promise.all([db.by('items', 'projectId', p.id), db.by('photos', 'projectId', p.id)]);
  const days = daysOf(items, photos, x), today = x.ymd(Date.now());
  const key = `genba.day.${p.id}`, all = load(key), who = load('genba.day.who');
  all.days ??= {};
  let day = days.includes(today) || !days.length ? today : days[0], list = [];
  const s = x.openSheet(`<form class="sheet-form day-form">
    <div class="sheet-title">作業報告書（日報）</div>
    <label class="fld full"><span>作業日</span><input type="date" name="day" value="${day}" required></label>
    ${days.length ? `<div class="chips day-chips">${days.slice(0, 8).map((d) => `<button type="button" class="chip" data-day="${d}">${dayShort(d)}</button>`).join('')}</div>` : ''}
    <div class="row2"><label class="fld"><span>始めた時間</span><input type="time" name="from"></label>
      <label class="fld"><span>終わった時間</span><input type="time" name="to"></label></div>
    <label class="fld full"><span>会社名</span><input name="org" value="${esc(who.org || '')}" autocomplete="off"></label>
    <label class="fld full"><span>作業した人</span><input name="who" value="${esc(who.who || '')}" autocomplete="off"></label>
    <div class="fld full"><span>この日に記録した扉・機器</span><div class="day-list" data-list></div><small class="day-hint">履歴は「日付」の欄の日、写真は GATE に入れた日（撮った日ではありません）で選んでいます</small></div>
    <label class="fld full"><span>そのほかの報告</span><textarea name="other" rows="3" placeholder="例: 次回、2F の調査をします"></textarea></label>
    <div class="row"><button type="button" class="btn" data-cancel>キャンセル</button><button class="btn primary">PDFを作成</button></div></form>`);
  const form = s.el.querySelector('form'), box = form.querySelector('[data-list]');

  const keep = () => {
    const f = form.elements;
    all.from = f.from.value; all.to = f.to.value;
    const v = { from: f.from.value, to: f.to.value, other: f.other.value, on: {}, work: {} };
    // 残すのは、自分で変えた所だけ（on・work）。はじめの形のままの所まで残すと、あとで写真や履歴が増えても古いままになる
    const mine = { ...v, v: 2, on: {}, work: {} };
    list.forEach((e, i) => {
      const r = box.children[i], c = r.querySelector('[type=checkbox]').checked, w = r.querySelector('[data-work]')?.value;
      v.on[e.id] = c; if (c === !!e.edit) mine.on[e.id] = c;
      if (w !== undefined) { v.work[e.id] = w; if (w !== draftWork(e.it, x)) mine.work[e.id] = w; }
    });
    all.days[day] = mine;
    store(key, all);
    store('genba.day.who', { org: f.org.value.trim(), who: f.who.value.trim() });
    return v;
  };
  const show = () => {
    const v = all.days[day] || {}, f = form.elements;
    if (v.v !== 2) { delete v.on; for (const k of Object.keys(v.work || {})) if (!v.work[k]) delete v.work[k]; }   // 前の版が残したもの: 自分で変えた所かどうかわからない
    f.from.value = v.from ?? all.from ?? ''; f.to.value = v.to ?? all.to ?? ''; f.other.value = v.other || '';
    form.querySelectorAll('[data-day]').forEach((b) => b.classList.toggle('on', b.dataset.day === day));
    list = collect(day, items, photos, x);
    box.innerHTML = list.length ? list.map((e) => {
      const sub = e.edit ? '情報を直しただけ' : [e.logs.length && `履歴 ${e.logs.length} 件`, e.photos.length && `写真 ${e.photos.length} 枚`].filter(Boolean).join('・');
      return `<div class="day-e" data-e="${esc(e.id)}"><label class="check"><input type="checkbox" ${v.on?.[e.id] ?? !e.edit ? 'checked' : ''}><span>${esc(nameOf(e, x))} <small>${sub}</small></span></label>
        ${e.logs.length ? '' : `<input data-work value="${esc(v.work?.[e.id] ?? draftWork(e.it, x))}" placeholder="したこと（例: 錠ケースを取り付け）" aria-label="${esc(nameOf(e, x))} でしたこと" autocomplete="off">`}</div>`;
    }).join('') : '<div class="day-none">この日の記録はありません。日付を変えるか、下の「そのほかの報告」だけでも作れます。</div>';
  };
  const setDay = (d) => { if (!d || d === day) return; keep(); day = d; form.elements.day.value = d; show(); };
  show();
  form.elements.day.addEventListener('change', (e) => setDay(e.target.value));
  form.addEventListener('click', (e) => { const b = e.target.closest('[data-day]'); if (b) setDay(b.dataset.day); });
  s.el.addEventListener('click', (e) => { if (e.target === s.el || e.target.closest('[data-cancel]')) { keep(); s.close(); } });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const v = keep(), use = list.filter((x2) => v.on[x2.id]);
    if (!use.length && !v.other.trim()) return x.toast('入れる扉を選ぶか、「そのほかの報告」を書いてください', 4000);
    s.close();
    await build(p, x, { day, use, v, items, org: form.elements.org.value.trim(), who: form.elements.who.value.trim() });
  });
}

// ---------- PDF ----------
const W = A4.w - 2 * M, PAD = 8, PH = 104, CELL = (W - PAD * 2 - 6 * 3) / 4, LH = 13.5, BOTTOM = A4.h - M - 14;

async function build(p, x, o) {
  let small = 0;
  try {
    x.toast('PDFを作成中…', 0);
    // 扉ごとのまとまり: 履歴は 1 件ずつ、その日の写真は扉ごとに 1 つ
    const blocks = [];
    for (const e of o.use) {
      const name = nameOf(e, x);
      for (const l of e.logs) {
        const ph = x.sortPhotos(await db.by('photos', 'itemId', l.id));
        blocks.push({ name, tag: x.logRes(l), photos: ph, stage: (q) => (q.stage === 'after' ? '対応後' : '対応前'),
          text: [['不具合', l.trouble], ['したこと', x.logAct(l)], ['メモ', l.note], ['対応した人', l.by && l.by !== o.who ? l.by : '']] });
      }
      const work = (o.v.work[e.id] || '').trim();
      if (e.photos.length || !e.logs.length) {
        const memo = x.isMemo(e.it);
        blocks.push({ name, tag: x.isWork(e.it) ? x.statusOf(e.it.status) : null, photos: e.photos, stage: (q) => (memo ? '' : x.phStageLabel(q)),
          text: [['したこと', work], ['メモ', memo ? e.it.note : '']] });
      }
    }
    const time = [o.v.from, o.v.to].some(Boolean) ? `${o.v.from}〜${o.v.to}` : '';
    const pages = layout({ project: p, blocks, other: o.v.other.trim(), head: [
      ['現場名', p.name], ['住所・メモ', p.address], ['作業日時', [dayText(o.day), time].filter(Boolean).join('　')], ['作業者', [o.org, o.who].filter(Boolean).join('　')],
    ].filter(([, v]) => v) });
    const out = [], footer = `${p.name}　${TITLE}　${dayText(o.day)}`;
    for (let i = 0; i < pages.length; i++) {
      x.toast(`PDFを作成中… ${i + 1} / ${pages.length} ページ`, 0);
      const pg = newPage(false);
      for (const d of pages[i]) await d(pg.ctx, async (ph) => { const r = await x.photoFor(ph); if (r.small) small++; return x.loadImageFromBlob(r.blob); });
      pg.ctx.font = font(7.5); pg.ctx.fillStyle = '#777';
      pg.ctx.fillText(fitText(pg.ctx, footer, W - 50), M, A4.h - M + 4);
      pg.ctx.textAlign = 'right'; pg.ctx.fillText(`${i + 1} / ${pages.length}`, A4.w - M, A4.h - M + 4);
      const blob = await new Promise((res, rej) => pg.c.toBlob((b) => (b ? res(b) : rej(new Error('ページの画像化に失敗しました'))), 'image/jpeg', 0.88));
      out.push({ bytes: new Uint8Array(await blob.arrayBuffer()), wPx: pg.c.width, hPx: pg.c.height, wPt: pg.w, hPt: pg.h });
      pg.c.width = pg.c.height = 0;
      await new Promise((r) => setTimeout(r, 0));
    }
    x.toast('', 1);
    await x.pdfDone(buildPdf(out, `${p.name} ${TITLE}`), `${p.name}_${TITLE}_${o.day.replace(/-/g, '')}.pdf`, out.length, small);
  } catch (e) {
    console.error(e);
    x.toast(`PDFを作成できませんでした: ${e.message}`, 6000);
  }
}

// 描く手順をページごとに分ける。写真は描くときに 1 枚ずつ開く（枚数が多くても重くならないように）
function layout({ blocks, other, head }) {
  const m = document.createElement('canvas').getContext('2d');   // 文字の幅を測るだけ
  const pages = [[]];
  let y = M;
  const put = (fn) => pages[pages.length - 1].push(fn);
  const feed = () => { pages.push([]); y = M; };

  put((c) => { c.font = font(20, true); c.fillStyle = '#111'; c.textAlign = 'center'; c.fillText(TITLE, A4.w / 2, M + 4); c.textAlign = 'left'; });
  y += 38;
  for (const [k, v] of head) {
    m.font = font(10);
    const ls = wrap(m, v, W - 80, 4), h = ls.length * LH + 7, y0 = y;
    put((c) => {
      c.fillStyle = '#eef1f4'; c.fillRect(M, y0, 72, h);
      c.fillStyle = '#111'; c.font = font(9.5, true); c.fillText(k, M + 6, y0 + 5);
      c.font = font(10); ls.forEach((l, i) => c.fillText(l, M + 80, y0 + 5 + i * LH));
      line(c, M, y0, M + W, y0, '#888'); line(c, M, y0 + h, M + W, y0 + h, '#888');
    });
    y += h;
  }
  y += 12;

  // 文の行: [見出し（最初の行だけ）, 文]
  const linesOf = (text, w) => { m.font = font(9.5); return text.filter(([, v]) => String(v || '').trim()).flatMap(([k, v]) => wrap(m, String(v).trim(), w - 58, 9999).map((l, i) => [i ? '' : k, l])); };
  const drawLines = (c, ls, px, py) => ls.forEach(([k, l], i) => {
    c.fillStyle = '#111';
    if (k) { c.font = font(9, true); c.fillText(k, px, py + i * LH); }
    c.font = font(9.5); c.fillText(l, px + 58, py + i * LH);
  });
  const drawPhoto = async (c, img, ph, tag, px, py) => {
    try { drawContain(c, await img(ph), px, py, CELL, PH); } catch (e) { c.fillStyle = '#eee'; c.fillRect(px, py, CELL, PH); }
    c.font = font(7.5, true); c.fillStyle = '#333';
    c.fillText(tag, px, py + PH + 3);
    const tw = tag ? c.measureText(tag).width + 5 : 0;
    c.font = font(7.5); c.fillText(fitText(c, ph.caption || '', CELL - tw), px + tw, py + PH + 3);
  };

  for (const b of blocks) {
    let ls = linesOf(b.text, W / 2 - PAD * 2);
    const side = b.photos.length > 0 && b.photos.length <= 2 && ls.length * LH <= PH + 14;   // 写真 2 枚までなら、文を右に並べる
    const parts = [];   // { h, draw(c, img, y) }
    if (side) {
      parts.push({ h: PH + 18, draw: async (c, img, y0) => {
        for (const [i, ph] of b.photos.entries()) await drawPhoto(c, img, ph, b.stage(ph), M + PAD + i * (CELL + 6), y0);
        drawLines(c, ls, M + W / 2 + PAD, y0 + 2);
      } });
    } else {
      ls = linesOf(b.text, W - PAD * 2);
      for (let i = 0; i < ls.length; i += 12) { const l = ls.slice(i, i + 12); parts.push({ h: l.length * LH, draw: (c, img, y0) => drawLines(c, l, M + PAD, y0) }); }
      for (let i = 0; i < b.photos.length; i += 4) {
        const l = b.photos.slice(i, i + 4);
        parts.push({ h: PH + 18, draw: async (c, img, y0) => { for (const [j, ph] of l.entries()) await drawPhoto(c, img, ph, b.stage(ph), M + PAD + j * (CELL + 6), y0 + 2); } });
      }
    }
    let top = 0;
    const headBar = (more) => {
      top = y; const y0 = y;
      put((c) => {
        c.fillStyle = '#e3e9ee'; c.fillRect(M, y0, W, 20);
        let right = M + W - PAD;
        if (b.tag) { c.font = font(8.5, true); const pw = c.measureText(b.tag.label).width + 8.5 * 1.4; right -= pw; pill(c, right, y0 + 3, b.tag.label, b.tag.color, 8.5); right -= 8; }
        c.fillStyle = '#111'; c.font = font(11, true);
        c.fillText(fitText(c, b.name + (more ? '（続き）' : ''), right - M - PAD), M + PAD, y0 + 4.5);
      });
      y += 26;
    };
    const close = () => { const y0 = top, h = y + 4 - top; put((c) => { c.strokeStyle = '#555'; c.lineWidth = 0.7; c.strokeRect(M, y0, W, h); }); y += 14; };
    if (y + 26 + (parts[0]?.h || 0) + 6 > BOTTOM) feed();
    headBar(false);
    for (const part of parts) {
      if (y + part.h + 6 > BOTTOM) { close(); feed(); headBar(true); }
      const y0 = y; put((c, img) => part.draw(c, img, y0));
      y += part.h + 2;
    }
    close();
  }

  if (other) {
    m.font = font(10);
    const ls = wrap(m, other, W, 9999);
    if (y + 18 + LH * Math.min(ls.length, 3) > BOTTOM) feed();
    const y0 = y; put((c) => { c.fillStyle = '#111'; c.font = font(11, true); c.fillText('そのほかの報告', M, y0); });
    y += 18;
    for (const l of ls) { if (y + LH > BOTTOM) feed(); const y1 = y; put((c) => { c.fillStyle = '#111'; c.font = font(10); c.fillText(l, M, y1); }); y += LH; }
  }
  return pages;
}
