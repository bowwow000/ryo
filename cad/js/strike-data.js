// JL（日本ロックセキュリティ協同組合）の品などの形のデータ。協同組合の参考図・申込書の図面から読み取り
// 原点 = プレートの左下、x 右・y 上、単位 mm。右の辺がフロント側（ドア枠の見付け側）
// corners: 丸める角（0 右下・1 右上・2 左上・3 左下）/ screwPos: ビス穴の位置（共通の φ4・皿φ6）
const STRIKE_DATA = (() => {
const MEMO = 'プレートの外形 36.5×110・ビス穴の径は図面に寸法がなく推定。実物で確認してください';
const plate = { type: 'rect', W: 36.5, H: 110 };
const screws = [[24, 10], [24, 100]];
return [
  { id: 'strikeAU', kind: 'ストライク', name: 'JL AU.SK_LA（AU用）', layer: 'JL AU.SK_LA（AU用）',
    outline: plate, cornerR: 3, corners: [2, 3], screwPos: screws,
    features: [{ type: 'rect', w: 19, h: 70, x: 24, y: 55 }], memo: MEMO },
  // JL エスカ SET.TK5LT（MIWA TK4L 等 → TK5L 交換の穴隠し、2026.8.1 改訂の申込書の図面）。上から 15・41・53・30・33・80・48・10
  { id: 'jlTK5LT', kind: 'エスカッション', name: 'JL エスカ SET.TK5LT（TK4L→TK5L 穴隠し）', layer: 'JL エスカ SET.TK5LT',
    material: 'SUS304 t1.5 ヘアライン縦目仕上げ・内外 2 枚 1 セット',
    outline: { type: 'rect', W: 85, H: 310 }, cornerR: 3,
    screwPos: [[12.5, 295], [72.5, 295], [12.5, 10], [72.5, 10]], screwD: 4.2, screwCsk: 6, screwNote: '皿穴（下穴 φ4.2・皿 D6）',
    features: [{ type: 'circle', d: 15, x: 42.5, y: 254 }, { type: 'circle', d: 26, x: 42.5, y: 201 }, { type: 'circle', d: 15, x: 42.5, y: 171 },
      { type: 'circle', d: 38, x: 42.5, y: 138 }, { type: 'circle', d: 20, x: 42.5, y: 58 }, { type: 'circle', d: 8, x: 25.5, y: 58 }, { type: 'circle', d: 8, x: 59.5, y: 58 }] },
  // 同じ参考図の緑の線: MIWA EAL19-1 の外形（上 70・下 86・高さ 190、シリンダー中心は上から 41、レバー中心はその 95 下）
  { id: 'eal19', kind: 'エスカッション', name: 'MIWA EAL19-1 外形（参考）', layer: 'MIWA EAL19-1 外形',
    outline: { type: 'taper', W: 86, Wt: 70, H: 190 }, cornerRs: [10, 5, 5, 10], screws: false,
    features: [{ type: 'circle', d: 36, x: 43, y: 149 }, { type: 'mark', x: 43, y: 54 }],
    memo: '角 R（上 R5・下 R10）と、左右の辺のゆるいカーブ（直線で近似）は図面に寸法がなく推定。レバー側の穴は寸法がないので中心の位置だけ' },
];
})();
