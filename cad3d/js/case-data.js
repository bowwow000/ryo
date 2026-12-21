// ============================================================
// 錠前ケースの寸法（mm）。基準 = ハンドル（レバー）の中心、上が +
//   provisional に書いた項目は図面で確かめていない「仮」の値（画面に「仮」と出る）
// ============================================================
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
  ['levD', '扉のハンドル穴 φ'],
];
export const CASES = [
  { id: 'miwaAU', name: 'MIWA AU',
    // pitch 95 は NLS エスカ No.31（178−83）・No.41（182−87）の穴の間隔から。ほかは図面待ちの仮の値
    dims: { pitch: 95, top: 130, bottom: 45, back: 25, thick: 19, frontW: 25, frontTop: 160, frontBottom: 75, frontT: 3, cylD: 34, levD: 24 },
    provisional: ['top', 'bottom', 'back', 'thick', 'frontW', 'frontTop', 'frontBottom', 'frontT', 'cylD', 'levD'] },
];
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
    doorBores: [bore(d.pitch, d.cylD, h + 1), bore(0, d.levD, h + 1)],
    case: box(-(bs + d.back), -d.frontT, -t, t, -d.bottom, d.top), front: box(-d.frontT, 0, -w, w, -d.frontBottom, d.frontTop),
    caseBores: d.pitch + r < d.top && r < Math.min(d.back, bs - d.frontT) ? [bore(d.pitch, d.cylD, t + 1)] : [], spindle: box(-bs - 4, -bs + 4, -t - 1, t + 1, -4, 4),
  };
}
