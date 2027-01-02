'use strict';
// ============================================================
// 図面のデータから、「開く」の画面に出す小さい絵を作る（2D）
//   今の図面はそのまま。印刷と同じ描き方（buildPrintSVG）を、見やすい線の太さにして使う
// ============================================================
// fn の間だけ、別の図面 d を今の図面として扱う（途中で待たないこと）
function withDoc(d, fn) { const keep = doc; doc = d; geoVer++; try { return fn(); } finally { doc = keep; geoVer++; } }
// data = ファイルに入っている画像の中身 { src: URL }
function picSVG(data = {}) {
  ensureLayers(); const add = [];
  try {
    if (Array.isArray(doc.imgs)) doc.imgs = doc.imgs.filter((m) => m && ['x', 'y', 'w', 'h', 'ang', 'op'].every((k) => Number.isFinite(m[k])) && IMG_KEY.test(m.src)).map((m) => ({ ...m, print: true })); else delete doc.imgs;
    for (const m of imgList()) if (!imgMem.get(m.src)?.url && typeof data[m.src] === 'string' && IMG_URL.test(data[m.src])) { add.push([m.src, imgMem.get(m.src)]); imgMem.set(m.src, { url: data[m.src] }); }
    const L = printLayout(); if (!L) return null;
    let v = [0, 0, L.w, L.h];
    if (!L.frame) {   // 図枠がなければ、図形のある所だけ
      const all = { ents: new Set(), dims: new Set(Object.keys(doc.cons).filter((id) => isDim(doc.cons[id]))) }, l = [withImgs(docBBox(false), true), pickBox(all, L.N)].filter(Boolean), at = (f, k) => Math[f](...l.map((b) => b[k]));
      const w = (at('max', 'x1') - at('min', 'x0')) / L.N, h = (at('max', 'y1') - at('min', 'y0')) / L.N, p = Math.max(w, h, 1) * 0.05;
      v = [(at('min', 'x0') - L.ox) / L.N - p, L.h - (at('max', 'y1') - L.oy) / L.N - p, w + p * 2, h + p * 2];
    }
    const px = Math.max(v[2] / OL_W, v[3] / OL_H), lw = [[PRINT_LW.shape, 1.5], [PRINT_LW.frame, 0.8], [0.25, 1], [PRINT_LW.thin, 0.6]].map(([a, b]) => `[stroke-width="${a}"]{stroke-width:${Math.max(a, b * px).toFixed(4)}}`).join('');
    const W2 = Math.max(1, v[2] / px), H2 = Math.max(1, v[3] / px), s = buildPrintSVG(L, { on: true, dims: true }).replace(/^<svg[^>]*>/, `<svg xmlns="http://www.w3.org/2000/svg" width="${W2 * 2}" height="${H2 * 2}" viewBox="${v.join(' ')}" font-family='${TEXT_FONT}' stroke-linecap="round" stroke-linejoin="round"><style>${lw}</style>`);
    return { s, w: W2, h: H2 };
  } finally { for (const [k, v] of add) if (v) imgMem.set(k, v); else imgMem.delete(k); }
}
async function picDraw(src, w, h) {   // 白い紙の真ん中に置いた JPEG
  const c = document.createElement('canvas'), k = Math.min(OL_W / w, OL_H / h); c.width = OL_W; c.height = OL_H; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, OL_W, OL_H); g.imageSmoothingQuality = 'high'; g.drawImage(src, (OL_W - w * k) / 2, (OL_H - h * k) / 2, w * k, h * k); return c.toDataURL('image/jpeg', 0.85);
}
async function picOfDoc(d, data) {
  const r = withDoc(d, () => picSVG(data)); if (!r) return null;
  const m = new Image(), u = URL.createObjectURL(new Blob([r.s], { type: 'image/svg+xml' })); try { m.src = u; await m.decode(); return await picDraw(m, r.w, r.h); } finally { URL.revokeObjectURL(u); }
}
async function picOfFile(f) {
  if (isImageFile(f)) { const b = await createImageBitmap(f, { imageOrientation: 'from-image' }); try { return await picDraw(b, b.width, b.height); } finally { b.close(); } }
  if (/\.dxf$/i.test(f.name)) { if (f.size > 8e6) return null; const sh = importDXF(decodeDXF(await f.arrayBuffer())); if (!sh.length) return null; const d = newDoc(); withDoc(d, () => addShapes(sh)); return picOfDoc(d); }
  return picOfText(await f.text());
}
async function picOfText(t) { const d = safeJSON(t); if (!d || !d.pts || !d.ents || !d.cons) return null; const data = d.imgData; delete d.imgData; return picOfDoc(d, data && typeof data === 'object' ? data : {}); }
// 保存した・開いた図面を「最近使ったもの」に足す。text = ファイルの中身、h = 上書きできるファイル
async function noteFile(name, text, h) {
  if (EMBED) return; let pic = null; try { pic = await picOfText(text); } catch (e) { console.warn(e); }
  await olNote('2d', h ? { name, pic, h } : { name, pic, text, key: name });
}
