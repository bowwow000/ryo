// ============================================================
// 錠前ケースの寸法（mm）。基準 = ハンドル（レバー）の中心、上が +
//   provisional に書いた項目は図面で確かめていない「仮」の値（画面に「仮」と出る）
// ============================================================
// ---------- 3D の画面と取付確認の共通の道具 ----------
// 数字の並び ↔ 文字（ブラウザに保存するため）
export function toB64(a) { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }
export const fromB64 = (s, T) => new T(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);
// 画面を移っても「戻る」「進む」を続けられるように、このタブの間だけ覚えておく（中身が変わっていたら使わない）
export function keepUndo(key, now, undo, redo) {
  try { const q = JSON.parse(sessionStorage.getItem(key)); if (q && q.now === now()) { undo.push(...q.undo); redo.push(...q.redo); } } catch { /* */ }
  addEventListener('pagehide', () => { for (const n of [30, 5, 0]) try { sessionStorage.setItem(key, JSON.stringify({ now: now(), undo: n ? undo.slice(-n) : [], redo: n ? redo.slice(-n) : [] })); return; } catch { sessionStorage.removeItem(key); } });
}
export const CASE_FIELDS = [
  ['pitch', 'ハンドル中心 → シリンダー中心'],
  ['top', 'ハンドル中心 → ケース上端'],
  ['bottom', 'ハンドル中心 → ケース下端'],
  ['back', 'ハンドル中心 → ケースの奥'],
  ['thick', 'ケースの厚み'],
  ['frontW', 'フロントの幅'],
  ['frontTop', 'ハンドル中心 → フロント上端'],
  ['frontBottom', 'ハンドル中心 → フロント下端'],
  ['frontT', 'フロントの厚み'],
  ['cylD', '扉のシリンダー穴 φ'],
  ['levD', '扉のハンドル穴 φ（AU は 55 でひし形）'],
];
// bs: 選べるバックセット（先頭が最初の値）/ lev: 丸でないハンドル穴。寸法 levD がこの d のままの間だけ、この形で開ける（数字を変えたら φ の丸穴）
export const CASES = [
  { id: 'miwaAU', name: 'MIWA AU', bs: [76, 100],   // MIWA 総合カタログ 第 34 版 716・717 ページ
    dims: { pitch: 95, top: 124, bottom: 34, back: 28, thick: 25, frontW: 29, frontTop: 152, frontBottom: 88, frontT: 6, cylD: 38, levD: 55 },
    lev: { type: 'diamond', d: 55, r: 5.5 }, provisional: [] },
];
// ハンドル穴がひし形なら輪郭（中心 x, y）、丸なら null
export function levChain(cid, dims, x, y) {
  const l = CASES.find((c) => c.id === cid)?.lev;
  return l && Math.abs(l.d - dims.levD) < 1e-6 ? diamondHole({ ...l, x, y }).map((g) => (g.c ? { ...g, s: G.wrap2pi(G.ang(G.sub(g.b, g.c)) - G.ang(G.sub(g.a, g.c))) } : g)) : null;
}
// 3D モデル用: 扉・ケースの箱と穴（x = 横・先端が 0、y = 厚み方向・外側が −、z = 高さ・ハンドル中心が 0）
//   q = { T 扉の厚み, bs バックセット, side 'R'|'L'（外から見て先端が右・左）, dims, door }
export function caseBoxes(q) {
  const { T, bs, dims: d } = q, g = q.side === 'L' ? -1 : 1, c = 0.5;
  for (const [k, v] of Object.entries({ ...d, T, bs })) if (!(v > 0)) throw new Error(`${CASE_FIELDS.find((f) => f[0] === k)?.[1] || (k === 'T' ? '扉の厚み' : 'バックセット')}は 0 より大きい値にしてください`);
  if (d.thick + 2 * c >= T || d.frontW > T) throw new Error(`扉の厚み ${T} に、ケース（厚み ${d.thick}・フロント幅 ${d.frontW}）が収まりません`);
  const box = (x0, x1, y0, y1, z0, z1) => { const a = [x0 * g, x1 * g].sort((p, r) => p - r); return [[a[0], y0, z0], [a[1], y1, z1]]; };
  const h = T / 2, t = d.thick / 2, w = d.frontW / 2, x = -bs * g, bore = (z, dia, y) => ({ x, z, d: dia, y0: -y, y1: y }), r = d.cylD / 2;
  return {
    door: box(-(bs + d.back + 65), 0, -h, h, -Math.max(d.bottom, d.frontBottom) - 60, Math.max(d.top, d.frontTop) + 60),
    pocket: box(-(bs + d.back + c), 1, -t - c, t + c, -d.bottom - c, d.top + c), recess: box(-d.frontT, 1, -w, w, -d.frontBottom, d.frontTop),
    doorBores: [bore(d.pitch, d.cylD, h + 1), { ...bore(0, d.levD, h + 1), chain: levChain(q.cid, d, x, 0) }],
    case: box(-(bs + d.back), -d.frontT, -t, t, -d.bottom, d.top), front: box(-d.frontT, 0, -w, w, -d.frontBottom, d.frontTop),
    caseBores: d.pitch + r < d.top && r < Math.min(d.back, bs - d.frontT) ? [bore(d.pitch, d.cylD, t + 1)] : [], spindle: box(-bs - 4, -bs + 4, -t - 1, t + 1, -4, 4),
  };
}
