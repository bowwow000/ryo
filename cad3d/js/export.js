// ============================================================
// STL・3MF の書き出し    meshes: [{ name, pos, tri, np }]（mm）
// ============================================================
export function stlFile(meshes) {
  const n = meshes.reduce((s, m) => s + m.tri.length / 3, 0);
  const dv = new DataView(new ArrayBuffer(84 + n * 50));
  'LOCKSMITHCAD 3D (mm)'.split('').forEach((c, i) => dv.setUint8(i, c.charCodeAt(0)));
  dv.setUint32(80, n, true);
  let o = 84;
  for (const { pos, tri, np } of meshes) for (let i = 0; i < tri.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => { const j = tri[i + k] * np; return [pos[j], pos[j + 1], pos[j + 2]]; });
    const u = b.map((v, k) => v - a[k]), w = c.map((v, k) => v - a[k]);
    const q = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...q) || 1;
    for (const v of [q.map((x) => x / l), a, b, c]) for (const x of v) { dv.setFloat32(o, x, true); o += 4; }
    o += 2;
  }
  return new Uint8Array(dv.buffer);
}

const xml = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function mf3File(meshes) {
  const f = (v) => +v.toFixed(5);
  const cols = [...new Set(meshes.map((m) => m.color).filter(Boolean))], cid = meshes.length + 1;   // 色（付けたボディだけ）
  const mat = cols.length ? `<basematerials id="${cid}">${cols.map((c) => `<base name="${c}" displaycolor="${c.toUpperCase()}"/>`).join('')}</basematerials>` : '';
  const obj = meshes.map(({ name, pos, tri, np, color }, i) => {
    let v = '', t = '';
    for (let j = 0; j < pos.length; j += np) v += `<vertex x="${f(pos[j])}" y="${f(pos[j + 1])}" z="${f(pos[j + 2])}"/>`;
    for (let j = 0; j < tri.length; j += 3) t += `<triangle v1="${tri[j]}" v2="${tri[j + 1]}" v3="${tri[j + 2]}"/>`;
    return `<object id="${i + 1}" type="model" name="${xml(name)}"${color ? ` pid="${cid}" pindex="${cols.indexOf(color)}"` : ''}><mesh><vertices>${v}</vertices><triangles>${t}</triangles></mesh></object>`;
  }).join('');
  const H = '<?xml version="1.0" encoding="UTF-8"?>\n';
  return zipFile([
    ['[Content_Types].xml', H + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>'],
    ['_rels/.rels', H + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>'],
    ['3D/3dmodel.model', H + `<model unit="millimeter" xml:lang="ja-JP" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02"><metadata name="Application">LOCKSMITHCAD 3D</metadata><resources>${mat}${obj}</resources><build>${meshes.map((_, i) => `<item objectid="${i + 1}"/>`).join('')}</build></model>`],
  ]);
}

// 圧縮なしの ZIP
let crcT = null;
function crc32(u8) {
  crcT ??= Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  let c = ~0; for (const b of u8) c = crcT[(c ^ b) & 255] ^ (c >>> 8);
  return ~c >>> 0;
}
function zipFile(files) {
  const parts = [], dir = []; let off = 0;
  const rec = (n, f) => { const d = new DataView(new ArrayBuffer(n)); f(d); return new Uint8Array(d.buffer); };
  for (const [name, text] of files) {
    const nm = new TextEncoder().encode(name), data = new TextEncoder().encode(text), crc = crc32(data);
    const common = (d, o) => { d.setUint16(o, 20, true); d.setUint16(o + 2, 0x800, true); d.setUint16(o + 8, 0x21, true); d.setUint32(o + 10, crc, true); d.setUint32(o + 14, data.length, true); d.setUint32(o + 18, data.length, true); d.setUint16(o + 22, nm.length, true); };
    parts.push(rec(30, (d) => { d.setUint32(0, 0x04034b50, true); common(d, 4); }), nm, data);
    const at = off; off += 30 + nm.length + data.length;
    dir.push(rec(46, (d) => { d.setUint32(0, 0x02014b50, true); d.setUint16(4, 20, true); common(d, 6); d.setUint32(42, at, true); }), nm);
  }
  const dl = dir.reduce((s, x) => s + x.length, 0);
  const all = [...parts, ...dir, rec(22, (d) => { d.setUint32(0, 0x06054b50, true); d.setUint16(8, files.length, true); d.setUint16(10, files.length, true); d.setUint32(12, dl, true); d.setUint32(16, off, true); })];
  const out = new Uint8Array(all.reduce((s, x) => s + x.length, 0)); let p = 0;
  for (const x of all) { out.set(x, p); p += x.length; }
  return out;
}
