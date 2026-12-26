'use strict';
// ============================================================
// 画像（写真・紙の図面）を下絵に敷く
//   doc.imgs = [{ id, src, name, x, y 中心, w, h 大きさ(mm), ang 角度(度), op 濃さ, hide 隠す, print 印刷にも出す }]
//   絵の中身は重いので図面のデータとは分け、このブラウザの中（IndexedDB）に置く。src = 中身から作った名前
//   「保存」のファイルには中身も入れる（imgData）。取り込むときに必ず描き直すので、写真の撮影場所などの情報は残らない
// ============================================================
const IMG_MAX = 3000, IMG_URL = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/, IMG_KEY = /^[0-9a-f]{24}$/;
const imgMem = new Map();   // src → { url, el, bad }
const imgList = () => doc.imgs || [];
function imgDb(mode, fn) {
  return new Promise((ok) => {
    let r; try { r = indexedDB.open(IS_PREVIEW ? 'locksmithcad-preview-images' : 'locksmithcad-images', 1); } catch { ok(null); return; }
    r.onupgradeneeded = () => r.result.createObjectStore('imgs'); r.onerror = r.onblocked = () => ok(null);
    r.onsuccess = () => { const db = r.result, end = (v) => { db.close(); ok(v); }; try { const t = db.transaction('imgs', mode), q = fn(t.objectStore('imgs')); t.oncomplete = () => end(q ? { v: q.result } : { v: null }); t.onerror = t.onabort = () => end(null); } catch { end(null); } };
  });
}
async function imgName(url) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(url)); return [...new Uint8Array(h)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join(''); }
function imgMemPut(src, url) { const el = new Image(), m = { url, el, bad: false }; imgMem.set(src, m); el.onload = () => redraw(); el.onerror = () => { m.bad = true; redraw(); }; el.src = url; return m; }
async function imgPut(url) {
  const src = await imgName(url); if (!imgMem.get(src)?.url) imgMemPut(src, url);
  if (!await imgDb('readwrite', (s) => s.put({ url, t: Date.now() }, src))) toast('画像をブラウザに覚えられませんでした。閉じる前に「保存」でファイルに残してください');
  return src;
}
async function imgLoad(src) {
  if (imgMem.has(src)) return; imgMem.set(src, { url: null, el: null, bad: false });
  const r = await imgDb('readonly', (s) => s.get(src)), u = r?.v?.url; if (imgMem.get(src).url) return; if (u) imgMemPut(src, u); else { imgMem.get(src).bad = true; redraw(); }
}
// 保存の前に、この図面の画像の中身をそろえる
const imgReady = async () => { for (const m of imgList()) { if (!imgMem.has(m.src)) await imgLoad(m.src); for (let i = 0; i < 100 && !imgMem.get(m.src).url && !imgMem.get(m.src).bad; i++) await new Promise((k) => setTimeout(k, 20)); } };
const imgDocText = () => { const l = imgList(); if (!l.length) return null; const imgData = {}; for (const m of l) { const u = imgMem.get(m.src)?.url; if (u) imgData[m.src] = u; } return JSON.stringify({ ...doc, imgData }, null, 1); };
// 開いたファイルの画像を取り込む。形のおかしいものは捨てる
async function imgTake(d) {
  const data = d.imgData && typeof d.imgData === 'object' ? d.imgData : {}; delete d.imgData; if (!Array.isArray(d.imgs)) { delete d.imgs; return; }
  const ren = {}; for (const k in data) if (IMG_KEY.test(k) && typeof data[k] === 'string' && IMG_URL.test(data[k])) ren[k] = await imgPut(data[k]);
  const n = (v, a, b, f) => (typeof v === 'number' && isFinite(v) ? Math.max(a, Math.min(b, v)) : f);
  d.imgs = d.imgs.filter((m) => m && typeof m.src === 'string' && IMG_KEY.test(m.src) && m.w > 0 && m.h > 0).map((m, i) => ({ id: 'im' + (i + 1), src: ren[m.src] || m.src, name: String(m.name || '画像').slice(0, 80), x: n(m.x, -1e7, 1e7, 0), y: n(m.y, -1e7, 1e7, 0), w: n(m.w, 1e-3, 1e7, 100), h: n(m.h, 1e-3, 1e7, 100), ang: n(m.ang, -360, 360, 0), op: n(m.op, 0.05, 1, 0.6), ...(m.hide ? { hide: true } : {}), ...(m.print ? { print: true } : {}) }));
  if (!d.imgs.length) delete d.imgs;
}

// ---------- 取り込み ----------
const isImageFile = (f) => !!f && !/\.(dxf|dwg|svg|json|lsc\d)$/i.test(f.name || '') && (/^image\//.test(f.type) || /\.(png|jpe?g|webp|gif|bmp|heic|heif|avif)$/i.test(f.name || ''));
async function imgDecode(file) {
  try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* 下の方法で */ }
  const u = URL.createObjectURL(file); try { const el = new Image(); el.src = u; await el.decode(); return el; } finally { URL.revokeObjectURL(u); }
}
async function imgAddFile(file) {
  if (EMBED) { toast('画像は 2D 版で使えます'); return false; }
  if (/svg/.test(file.type)) { toast('SVG は読めません。PNG か JPEG にしてください'); return false; }
  let b; try { b = await imgDecode(file); } catch { toast(/hei[cf]/i.test(file.type + file.name) ? 'このブラウザでは HEIC の写真を開けません。JPEG にしてから入れてください' : 'この画像は開けませんでした。PNG か JPEG にしてください'); return false; }
  const bw = b.naturalWidth || b.width, bh = b.naturalHeight || b.height; if (!bw || !bh) { toast('この画像は開けませんでした'); return false; }
  const k = Math.min(1, IMG_MAX / Math.max(bw, bh)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(bw * k)); c.height = Math.max(1, Math.round(bh * k));
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; let url = '';
  if (/png|gif/.test(file.type)) { g.drawImage(b, 0, 0, c.width, c.height); url = c.toDataURL('image/png'); }
  if (!url || url.length > 2e6) { g.globalCompositeOperation = 'source-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); url = c.toDataURL('image/jpeg', 0.85); }
  b.close?.(); if (!IMG_URL.test(url)) { toast('この画像は開けませんでした'); return false; }
  const home = tabs[tabIdx], src = await imgPut(url); if (tabs[tabIdx] !== home) { toast('図面を切り替えたので、画像は入れませんでした'); return false; }
  const s = Math.min(W * 0.6 / c.width, H * 0.7 / c.height) / view.s, id = 'im' + (Math.max(0, ...imgList().map((m) => +m.id.slice(2) || 0)) + 1);
  if (!commit(() => { doc.imgs = [...imgList(), { id, src, name: baseName(file.name || '貼り付けた画像').slice(0, 80) || '画像', x: view.cx, y: view.cy, w: c.width * s, h: c.height * s, ang: 0, op: 0.6 }]; })) return false;
  setTool('image', { id, mode: 'scale' }); toast('画像を下絵に敷きました。次に、長さの分かる 2 点を押すと実寸になります'); return true;
}
async function imgPasted(ev) {
  if (EMBED || (tool?.name !== 'image' && (clipboard || $('#new-dlg') || textDraft)) || /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') && document.activeElement.type !== 'range') return;
  const f = [...(ev.clipboardData?.files || [])].find(isImageFile); if (f) { ev.preventDefault(); await imgAddFile(f); } else if (tool?.name === 'image') toast('クリップボードに画像がありません');
}
addEventListener('paste', imgPasted);

// ---------- 描画 ----------
const imgRad = (m) => m.ang * Math.PI / 180;
// 画像の中の位置（中心から、右・上が +。mm）と図面の位置の行き来
const imgIn = (m, p) => { const d = G.sub(p, m), a = -imgRad(m); return { x: d.x * Math.cos(a) - d.y * Math.sin(a), y: d.x * Math.sin(a) + d.y * Math.cos(a) }; };
const imgCorners = (m) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => { const x = a * m.w / 2, y = b * m.h / 2, t = imgRad(m); return { x: m.x + x * Math.cos(t) - y * Math.sin(t), y: m.y + x * Math.sin(t) + y * Math.cos(t) }; });
const imgAt = (p) => [...imgList()].reverse().find((m) => { if (m.hide) return false; const q = imgIn(m, p); return Math.abs(q.x) <= m.w / 2 && Math.abs(q.y) <= m.h / 2; });
function drawImages() {
  imgRow();
  for (const m of imgList()) {
    if (m.hide) continue; if (!imgMem.has(m.src)) imgLoad(m.src); const r = imgMem.get(m.src), s = toS(m), w = m.w * view.s, h = m.h * view.s;
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(-imgRad(m)); ctx.globalAlpha = m.op;
    if (r?.el?.complete && r.el.naturalWidth) { ctx.imageSmoothingQuality = 'high'; ctx.drawImage(r.el, -w / 2, -h / 2, w, h); }
    else { ctx.globalAlpha = 1; ctx.strokeStyle = '#9aa7b4'; ctx.lineWidth = 1; ctx.setLineDash([6, 5]); ctx.strokeRect(-w / 2, -h / 2, w, h); ctx.fillStyle = '#6b7785'; ctx.font = '12px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(r?.bad ? '画像の中身が見つかりません' : '画像を読み込み中…', 0, 0); }
    ctx.restore();
  }
}
// 範囲に画像も足す（print = 印刷に出すものだけ）
function withImgs(bb, print = false) {
  for (const m of imgList()) { if (m.hide || (print && !m.print)) continue; for (const p of imgCorners(m)) bb = bb ? { x0: Math.min(bb.x0, p.x), y0: Math.min(bb.y0, p.y), x1: Math.max(bb.x1, p.x), y1: Math.max(bb.y1, p.y) } : { x0: p.x, y0: p.y, x1: p.x, y1: p.y }; }
  return bb;
}
const imgPrint = () => imgList().filter((m) => m.print && !m.hide && imgMem.get(m.src)?.url);
const imgSVG = (L) => imgPrint().map((m) => { const x = (m.x - L.ox) / L.N, y = L.h - (m.y - L.oy) / L.N, w = m.w / L.N, h = m.h / L.N, f = (v) => +v.toFixed(3); return `<image href="${imgMem.get(m.src).url}" x="${f(x - w / 2)}" y="${f(y - h / 2)}" width="${f(w)}" height="${f(h)}" opacity="${f(m.op)}" preserveAspectRatio="none" transform="rotate(${f(-m.ang)} ${f(x)} ${f(y)})"/>`; }).join('');

// ---------- パレットの「画像」の行 ----------
let imgRowKey = '';
function imgRow() {
  const l = imgList(), on = l.some((m) => !m.hide), k = `${l.length} ${on}`; if (k === imgRowKey) return; imgRowKey = k;
  let r = $('#img-row'); if (!l.length) { r?.remove(); return; }
  if (!r) { r = document.createElement('div'); r.id = 'img-row'; ($('#lay-grip') || $('#layer-list')).after(r); }
  r.innerHTML = `<label><input type="checkbox" ${on ? 'checked' : ''}> 画像を表示（${l.length} 枚）</label><button type="button">画像の設定</button>`;
  r.querySelector('input').addEventListener('change', (ev) => { const v = ev.target.checked; imgRowKey = ''; commit(() => { for (const m of doc.imgs) { if (v) delete m.hide; else m.hide = true; } }); if (tool.name === 'image') tool.panel(); });
  r.querySelector('button').addEventListener('click', () => setTool('image'));
}

// ---------- 道具 ----------
const IMG_HINT = { move: '画像: ドラッグで動かす。濃さ・向き・大きさは左の欄で（Esc で閉じる。閉じると画像は動かなくなり、上からなぞれます）', scale: '画像の中で、長さの分かる 2 点を順にクリック → 実際の長さを mm で入れて Enter（ホイールで大きくして押すと正確）', align: '画像の中の点 → 図面の点（端点・中心などに吸い付く）の順にクリック' };
TOOLS.image = (arg) => {
  let id = arg?.id || imgList().at(-1)?.id, mode = 'move', pts = [], drag = null, box = null, len = '', tilt = '';
  const cur = () => imgList().find((m) => m.id === id) || null, near = (i, sx, sy) => { const s = toS(pts[i]); return Math.hypot(s.x - sx, s.y - sy) < 12; };
  const set = (fn) => { const ok = commit(() => { fn(cur()); }); T.panel(); return ok; };
  const go = (m) => { mode = m; pts = []; len = ''; tilt = ''; snapNow = null; T.hint = IMG_HINT[m]; setHint(T.hint); T.panel(); redraw(); };
  const choose = () => { const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*'; f.addEventListener('change', () => { if (f.files[0]) imgAddFile(f.files[0]); }); f.click(); };
  // 2 点の間が L mm になるように、1 点目を動かさずに大きさ（と向き）を変える
  const fit = () => {
    const L = evalExpr(String(len)), d = G.dist(pts[0], pts[1]); if (!(L > 0) || !isFinite(L)) { toast('長さを mm で入れてください'); box.querySelector('[name=len]').focus(); return; }
    if (d < 1e-9) { toast('2 点が同じ場所です。離れた 2 点を押してください'); return; }
    const k = L / d, a = G.ang(G.sub(pts[1], pts[0])), step = Math.PI, off = tilt === 'v' ? Math.PI / 2 : 0, t = tilt ? off + Math.round((a - off) / step) * step - a : 0, o = pts[0];
    if (!commit(() => { const m = cur(), v = G.sub(m, o); m.x = o.x + k * (v.x * Math.cos(t) - v.y * Math.sin(t)); m.y = o.y + k * (v.x * Math.sin(t) + v.y * Math.cos(t)); m.w *= k; m.h *= k; m.ang = imgDeg(m.ang + t * 180 / Math.PI); })) return;
    go('move'); fitView(); toast(`2 点の間を ${fmtNum(L, 2)} mm に合わせました。上から線を引いてなぞれます`);
  };
  const T = {
    hint: IMG_HINT.move, get n() { return pts.length; }, get mode() { return mode; }, get cur() { return cur(); },
    start() { if (!imgList().length) { T.panel(); return; } go(arg?.mode || 'move'); },
    stop() { box?.remove(); box = null; if (drag) T.abort(); },
    esc() { if (mode === 'move') return false; go('move'); return true; },
    reset() { pts = []; drag = null; if (!cur()) { mode = 'move'; id = imgList().at(-1)?.id; } T.panel(); },
    abort() { if (drag?.m) Object.assign(drag.m, { x: drag.x, y: drag.y }); drag = null; redraw(); },
    down(ev, sx, sy) {
      if (ev.button === 2) { T.esc(); return; } if (ev.button !== 0 || !cur()) return; const w = toW(sx, sy);
      if (mode === 'scale') { const i = pts.length === 2 ? [0, 1].find((j) => near(j, sx, sy)) : undefined; if (i !== undefined) { drag = { i }; return; } if (pts.length === 2) return; pts.push(w); if (pts.length === 2) { T.panel(); box.querySelector('[name=len]').focus(); } else T.panel(); redraw(); return; }
      if (mode === 'align') { if (!pts.length) { pts.push(w); T.panel(); redraw(); return; } const s = snapPoint(sx, sy), a = pts[0]; if (set((m) => { m.x += s.x - a.x; m.y += s.y - a.y; })) go('move'); return; }
      const m = imgAt(w); if (!m) return; if (m.id !== id) { id = m.id; T.panel(); } drag = { m, w, x: m.x, y: m.y }; redraw();
    },
    move(sx, sy) {
      const w = toW(sx, sy); if (drag?.m) { drag.m.x = drag.x + w.x - drag.w.x; drag.m.y = drag.y + w.y - drag.w.y; } else if (drag) pts[drag.i] = w;
      snapNow = mode === 'align' && pts.length ? snapPoint(sx, sy) : null; cv.style.cursor = mode === 'move' ? (imgAt(w) ? 'move' : '') : 'crosshair'; redraw();
    },
    up() { if (!drag) return; const d = drag; drag = null; if (!d.m) return; const x = d.m.x, y = d.m.y, i = d.m.id; if (Math.hypot(x - d.x, y - d.y) * view.s < 3) { Object.assign(d.m, { x: d.x, y: d.y }); redraw(); return; } Object.assign(d.m, { x: d.x, y: d.y }); commit(() => { Object.assign(imgList().find((m) => m.id === i), { x, y }); }); },
    draw() {
      const m = cur(); if (!m || m.hide) return; ctx.strokeStyle = COL.sel; ctx.lineWidth = 1.5; ctx.setLineDash([6, 4]); ctx.beginPath(); imgCorners(m).forEach((p, i) => { const s = toS(p); if (i) ctx.lineTo(s.x, s.y); else ctx.moveTo(s.x, s.y); }); ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
      const q = pts.map(toS); ctx.strokeStyle = ctx.fillStyle = '#e8590c'; if (q.length === 1 && mouse.inside) q.push({ x: mouse.sx, y: mouse.sy }); if (q.length === 2) { ctx.beginPath(); ctx.moveTo(q[0].x, q[0].y); ctx.lineTo(q[1].x, q[1].y); ctx.stroke(); }
      pts.map(toS).forEach((s, i) => { ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(s.x, s.y, 7, 0, TAU); ctx.moveTo(s.x - 11, s.y); ctx.lineTo(s.x + 11, s.y); ctx.moveTo(s.x, s.y - 11); ctx.lineTo(s.x, s.y + 11); ctx.stroke(); ctx.font = 'bold 12px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(i + 1, s.x + 13, s.y - 11); });
    },
    // 図面が変わったあと（元に戻す・タブの切り替え）も、中身を合わせる
    panel() {
      if (!box) { box = document.createElement('div'); box.id = 'tidy-opts'; box.className = 'cmp imgp'; for (const k of ['pointerdown', 'wheel', 'dblclick']) box.addEventListener(k, (ev) => ev.stopPropagation()); stage.appendChild(box); }
      const l = imgList(), m = cur() || (id = l.at(-1)?.id, cur()), step = mode === 'scale' ? (pts.length < 2 ? `<p>長さの分かる <b>${pts.length ? '2 点目' : '1 点目'}</b> をクリック。<br>例: ドアの上の端と下の端、錠のフロントの上と下</p>` : `<div class="cmp-row"><span>2 点の間は</span><input name="len" type="text" inputmode="decimal" autocomplete="off" value="${escHtml(len)}"><span>mm</span></div><div class="lv">${[['', 'そのまま'], ['v', '縦にそろえる'], ['h', '横にそろえる']].map(([k, t]) => `<button type="button" data-tilt="${k}" class="${tilt === k ? 'on' : ''}">${t}</button>`).join('')}</div><p>印をドラッグすると、位置を直せます。</p><button type="button" class="big" data-fit>この長さに合わせる</button>`) : mode === 'align' ? `<p>${pts.length ? '図面の、合わせたい点をクリック（端点や中心に吸い付きます）' : '画像の中の、目印にする点をクリック'}</p>` : '';
      box.classList.toggle('work', !!m && mode !== 'move'); if (innerWidth <= 760) $('#palette').classList.add('collapsed');   // スマホでは、押す所が見えるように欄を小さく
      box.innerHTML = `<div class="ttl">画像（下絵）${m ? `<span class="scope">${fmtNum(m.w, 1)} × ${fmtNum(m.h, 1)} mm</span>` : ''}</div>
        <button type="button" class="${m ? 'add' : 'big'}" data-add>${m ? '＋ 画像を足す…' : '画像を選ぶ…'}</button>
        ${m ? `${l.length > 1 ? `<select name="cur" aria-label="画像を選ぶ">${l.map((x) => `<option value="${x.id}" ${x.id === id ? 'selected' : ''}>${escHtml(x.name)}</option>`).join('')}</select>` : ''}
        <div class="lv"><button type="button" data-m="scale" class="${mode === 'scale' ? 'on' : ''}">実寸に合わせる</button><button type="button" data-m="align" class="${mode === 'align' ? 'on' : ''}">点に合わせる</button></div>${step ? `<div class="step">${step}</div>` : ''}
        <label>濃さ <input name="op" type="range" min="0.1" max="1" step="0.05" value="${m.op}"></label>
        <div class="cmp-row turn"><span>向き</span><button type="button" data-turn="90">↺ 90°</button><button type="button" data-turn="-90">↻ 90°</button><input name="ang" type="number" step="0.1" value="${+m.ang.toFixed(2)}" aria-label="角度"><span>°</span></div>
        <label><input name="show" type="checkbox" ${m.hide ? '' : 'checked'}> 表示する</label><label><input name="print" type="checkbox" ${m.print ? 'checked' : ''}> 印刷にも出す</label>` : '<div class="note">写真や、紙の図面をスキャンした画像を下に敷いて、上からなぞれます。図面の上へドラッグして落とすか、この欄を開いたまま Ctrl+V で貼り付けてもかまいません。</div>'}
        <div class="btns">${m ? '<button type="button" data-del>画像を消す</button>' : ''}<button type="button" class="cancel">閉じる</button></div>
        ${m ? '<div class="note">真正面から撮った写真ほど正確です。DXF には出ません。画像はこのブラウザの中だけに置き、「保存」のファイルには一緒に入ります。</div>' : ''}`;
      const q = (s) => box.querySelector(s), on = (s, e, f) => q(s)?.addEventListener(e, f);
      on('[data-add]', 'click', choose); on('.cancel', 'click', () => setTool('select')); on('[data-del]', 'click', () => { commit(() => { doc.imgs = imgList().filter((x) => x.id !== id); if (!doc.imgs.length) delete doc.imgs; }); id = imgList().at(-1)?.id; go('move'); });
      on('[name=cur]', 'change', (ev) => { id = ev.target.value; go('move'); }); box.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => go(mode === b.dataset.m ? 'move' : b.dataset.m)));
      on('[name=len]', 'input', (ev) => { len = ev.target.value; }); on('[name=len]', 'keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter' && !ev.isComposing) { ev.preventDefault(); fit(); } else if (ev.key === 'Escape') { go('move'); cv.focus(); } }); on('[data-fit]', 'click', fit); box.querySelectorAll('[data-tilt]').forEach((b) => b.addEventListener('click', () => { tilt = b.dataset.tilt; T.panel(); q('[name=len]').focus(); }));
      const op0 = m?.op; on('[name=op]', 'input', (ev) => { cur().op = +ev.target.value; redraw(); }); on('[name=op]', 'change', (ev) => { const v = +ev.target.value; cur().op = op0; set((x) => { x.op = v; }); });
      const turn = (a) => set((x) => { x.ang = imgDeg(a); }); box.querySelectorAll('[data-turn]').forEach((b) => b.addEventListener('click', () => { pts = []; turn(cur().ang + +b.dataset.turn); })); on('[name=ang]', 'change', (ev) => { pts = []; turn(+ev.target.value || 0); });
      on('[name=show]', 'change', (ev) => set((x) => { if (ev.target.checked) delete x.hide; else x.hide = true; })); on('[name=print]', 'change', (ev) => set((x) => { if (ev.target.checked) x.print = true; else delete x.print; }));
    },
  };
  return T;
};
function imgDeg(a) { a = ((a + 180) % 360 + 360) % 360 - 180; return Math.abs(a) < 1e-9 ? 0 : a === -180 ? 180 : a; }

// ---------- 使わなくなった画像の片付け（起動のあと）。どの図面にもなく、入れてから 7 日たったもの ----------
if (!EMBED) setTimeout(async () => {
  try {
    const used = new Set(), look = (s) => { for (const m of String(s).matchAll(/"src":"([0-9a-f]{24})"/g)) used.add(m[1]); }; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(TABS_KEY)) look(localStorage.getItem(k)); }
    look(JSON.stringify(doc)); undoStack.forEach(look); redoStack.forEach(look); for (const t of tabs) { look(JSON.stringify(t.doc)); t.undo.forEach(look); t.redo.forEach(look); }
    const keys = (await imgDb('readonly', (s) => s.getAllKeys()))?.v || []; for (const k of keys) if (!used.has(k)) { const r = (await imgDb('readonly', (s) => s.get(k)))?.v; if (!r || Date.now() - r.t > 7 * 864e5) await imgDb('readwrite', (s) => s.delete(k)); }
  } catch (e) { console.warn(e); }
}, 8000);

redraw();   // 起動の最初の描画は、このファイルより先に済んでいる
