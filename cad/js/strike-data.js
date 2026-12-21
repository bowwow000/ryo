// ストライク（受座）の形のデータ。日本ロックセキュリティ協同組合の参考図（LA→AU 交換、2024.10）から読み取り
// 原点 = プレートの左下、x 右・y 上、単位 mm。右の辺がフロント側（ドア枠の見付け側）
// corners: 丸める角（0 右下・1 右上・2 左上・3 左下）/ screwPos: ビス穴の位置（共通の φ4・皿φ6）
const STRIKE_DATA = (() => {
const MEMO = 'プレートの外形 36.5×110・ビス穴の径は図面に寸法がなく推定。実物で確認してください';
const plate = { type: 'rect', W: 36.5, H: 110 };
const screws = [[24, 10], [24, 100]];
return [
  { id: 'strikeLA', kind: 'ストライク', name: 'JL ストライク LA用', layer: 'JL ストライク LA用',
    outline: plate, cornerR: 3, corners: [2, 3], screwPos: screws,
    features: [{ type: 'rect', w: 16, h: 67, x: 24, y: 55 }], memo: MEMO },
  { id: 'strikeAU', kind: 'ストライク', name: 'JL AU.SK_LA（AU用）', layer: 'JL AU.SK_LA（AU用）',
    outline: plate, cornerR: 3, corners: [2, 3], screwPos: screws,
    features: [{ type: 'rect', w: 19, h: 70, x: 24, y: 55 }], memo: MEMO },
];
})();
