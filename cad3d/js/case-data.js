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
