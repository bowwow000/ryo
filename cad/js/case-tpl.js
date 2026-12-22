// ============================================================
// 錠ケースのテンプレート（MIWA 総合カタログ 第 34 版の外形図・切欠図、TK5LT・ALN は SD カタログ 2026 とも照合。GOAL は総合カタログ GA-33）
//   高さは すべて フロントの下端が 0。単位 mm。寸法の数字はカタログ、memo に書いた所だけ図からの読み取り
//   図はケース・フロントの正面・ストライクの正面を同じ高さにそろえて描く
//   front: フロントの幅 W・長さ H・厚み T（座板ごと）/ case: 下端 y0・上端 y1・厚み t / bs: バックセット / back: 軸からケースの奥 / sets: 選べるバックセット [値, ケース深さ, 変わる所 { dead・latch 出、box トロヨケの深さ }]
//   main: 軸（シリンダー・ハンドルなど）の穴、holes: 扉だけに開ける穴。d 丸 / eye 左右がすぼまった穴 / pill 長穴 / pair 左右の丸穴 / tap 図では省いた上下のタップ穴の間隔（おすすめの判定用） / rect 角穴（y = 下の辺）
//   bolts: フロント面に出る物の中心の高さと 幅 w・高さ h・出 out / screw: 取付ねじ [端から, 径]
//   strike: ストライク。down フロントの上端からストライクの上端まで / H 長さ / l・r ねじの芯から左右の端 / tongue ねじの高さの間だけ出っぱる端（- が左。te があれば上下の端から te の間）/ fit L 寸法に合う扉厚
//           open: 開口 [下・上（ストライクの下端から）, 芯から左, 芯から右] / box: トロヨケ [高さ, 幅, 深さ] / wide: 開口の幅が一番広い所の値
// ============================================================
// 片側だけに開ける穴。図の中には部品名を書かないので、ここで高さと径を示す
function sideNote(q) {
  const l = [...q.main, ...(q.holes || [])].filter((m) => /室[内外]側/.test(m.label || ''));
  return l.length ? ['片側だけの穴（高さはフロントの下端から）\n' + l.map((m) => (/^\d-φ/.test(m.label) ? `高さ ${m.y} の ${m.label}` : `高さ ${m.y} の φ${m.d}: ${m.label}`)).join('\n')] : [];
}
// ストライクの大きさと、ボルトが開口に入るときの上下のすき間
const strikeNote = (q) => {
  const k = q.strike, y0 = q.front.H - k.down - k.H, n = (v) => fmtNum(Math.round(v * 100) / 100), L = k.tongue ? Math.abs(k.tongue) : Math.max(k.l, k.r);
  const gap = [...k.open].reverse().map((o) => { const l = q.bolts.filter((b) => b.label && y0 + o[0] < b.y && b.y < y0 + o[1]).sort((a, b) => b.y - a.y), a = l[0], b = l[l.length - 1]; return `${a.label}の上 ${n(y0 + o[1] - a.y - a.h / 2)}・${b.label}の下 ${n(b.y - b.h / 2 - y0 - o[0])}`; }).join('、');
  return `ストライク 長さ ${n(k.H)}、フロント上端から下へ ${n(k.down)}。トロヨケ 高さ ${k.box[0]}・幅 ${k.box[1]}・深さ ${k.box[2]}\n開口とのすき間: ${gap}${L > 15 ? `\nストライクの L 寸法 ${L} は${k.fit ? k.fit : q.id.startsWith('caseALVJ') ? '扉厚 36～42' : '扉厚 33～42'} 用${k.fit ? '' : '（DP 型）'}。ほかの扉厚は変える` : ''}${k.wide ? '\n開口の幅は一番広い所（爪の逃げの形は省略）' : ''}`;
};
// 寸法のデータ → テンプレート。sets があれば、選べるバックセットを説明に書く
function caseTemplate(q) {
  return ({ kind: '錠ケース', layer: q.name.replace(/（.*/, ''), name: q.name.replace('）', `・BS ${q.bs}）`), code: '', lock: q, id: q.id, memo: q.memo, screws: false, cornerR: 0, features: [],
  outline: { type: 'rect', W: q.bs + q.back, H: q.front.H },
  notes: [`フロント ${q.front.W}×${q.front.H}・厚み ${q.front.T}、ケース 高さ ${fmtNum(q.case.y1 - q.case.y0)}・厚み ${q.case.t}`, q.bolts.filter((b) => b.label).map((b) => `${b.label} ${b.w}×${b.h}・出 ${b.out}`).join('、'), strikeNote(q), ...(q.sets ? [`バックセット ${q.bs}（ケース深さ ${fmtNum(q.bs + q.back)}）。ほかに ${q.sets.map((v) => v[0]).filter((v) => v !== q.bs).join('・')} もある`] : []), ...sideNote(q), ...q.notes, `取付ねじ M${q.screw[1]}（皿）。寸法は ${q.name.split(' ')[0]} カタログ ${q.page} ページ`] });
}
// バックセット違い。id は「caseLA@38」。元と同じ値なら元のテンプレート
function caseVariant(t, bs) {
  const v = t && t.lock && t.lock.sets && t.lock.sets.find((x) => x[0] === +bs); if (!v || v[0] === t.lock.bs) return t;
  const q = t.lock, c = v[2] || {}, k = { デッド: c.dead, ラッチ: c.latch }, base = t.id;
  const n = caseTemplate({ ...q, id: base, bs: v[0], back: v[1] - v[0], bolts: q.bolts.map((b) => ({ ...b, out: k[b.label] || b.out })), strike: c.box ? { ...q.strike, box: [q.strike.box[0], q.strike.box[1], c.box] } : q.strike });
  return Object.assign(n, { id: `${base}@${v[0]}`, base });
}
// seat = ハンドル・ノブの丸座の標準の径（自作エスカッションの最初の値。0 は丸座なし = 本体にハンドルが付く。LA は 65 型 φ72・67 型 φ50 だけ違う）
const CASE_TPL = [
  { id: 'caseDA', name: 'MIWA DA ケース（本締錠）', page: '279', bs: 64, back: 21, sets: [[31, 49], [38, 56, { dead: 17, box: 18 }], [51, 72], [64, 85], [76, 97], [100, 118]], front: { W: 25, H: 130, T: 4.5 }, case: { y0: 21, y1: 109, t: 21 },
    main: [{ y: 83, d: 38, label: 'シリンダー' }], bolts: [{ y: 53, w: 12, h: 25, out: 21, label: 'デッド' }], screw: [10, 4],
    strike: { down: 39, H: 76, l: 12.5, r: 12.5, screw: [8, 4], open: [[20, 56, 7.25, 7.25]], box: [42, 20, 22] },
    notes: ['DAS 型はフロント幅 22'] },
  { id: 'caseLA', name: 'MIWA LA ケース（レバーハンドル錠）', page: '181', bs: 64, back: 18, sets: [[31, 49, { dead: 17, latch: 11 }], [38, 56, { dead: 17, latch: 11 }], [51, 69], [64, 82], [76, 97, { latch: 11 }], [100, 121, { latch: 11 }]], seat: 48, front: { W: 25, H: 170, T: 4.5 }, case: { y0: 20.5, y1: 149.5, t: 21 },
    main: [{ y: 123.5, d: 38, label: 'シリンダー' }, { y: 43.5, d: 15, pair: { p: 34, d: 8 }, label: 'ハンドル' }],
    bolts: [{ y: 93.5, w: 12, h: 25, out: 21, label: 'デッド' }, { y: 62.5, w: 15, h: 20, out: 11.5, label: 'ラッチ' }], screw: [10, 4],
    strike: { down: 39, H: 110, l: 24, r: 12.5, screw: [10, 4], open: [[21.5, 88.5, 9, 7]], box: [70, 24, 22] },
    notes: ['片面ハンドルは 2-φ8 が 2-M4 タップ、LA-0 はシリンダー穴なし'] },
  { id: 'caseLH', name: 'MIWA LH ケース（レバーハンドル錠・LHS）', page: '174', bs: 64, back: 31, sets: [[64, 95], [76, 107]], seat: 55, front: { W: 29, H: 240, T: 6 }, case: { y0: 29, y1: 211, t: 23 },
    main: [{ y: 183, d: 38, label: 'シリンダー' }, { y: 88, d: 25, pair: { p: 34, d: 9 }, label: 'ハンドル' }],
    bolts: [{ y: 150, w: 13, h: 32, out: 21, label: 'デッド' }, { y: 90, w: 16, h: 24, out: 14, label: 'ラッチ' }], screw: [10, 4],
    strike: { down: 40, H: 160, l: 24, r: 15, screw: [10, 4], open: [[28, 72, 9, 8], [88, 132, 9, 8]], box: [109, 24, 22.5] },
    notes: ['フロント幅 26 は別のテンプレート（6LH）', 'ケースの高さ 182 は、下のケースフレ止メ金具まで含む', 'ストライクの開口の左の角は、上下とも外へ少し広がる（省略）', 'エスカチオン 11・12 型は φ11 の穴が 2 つ増える（シリンダーの 30 上とハンドルの 40 下）', '丸座は φ55。AU と同じ切欠用の φ62 もある', '-Z 型はハンドルの穴が φ15・2-φ11（間隔 34）と 2-M4 タップ', 'LHT 型は穴とストライクが同じで、高さ 60 にトリガー（16×8・出 11.5）が付く'],
    memo: 'ケース本体の下端は高さ約 40、その下は金具（図から読み取り）' },
  { id: 'case6LH', name: 'MIWA 6LH ケース（レバーハンドル錠・6LHS・フロント幅 26）', page: '174', bs: 64, back: 31, sets: [[64, 95], [76, 107]], seat: 55, front: { W: 26, H: 240, T: 6 }, case: { y0: 29, y1: 211, t: 23 },
    main: [{ y: 183, d: 38, label: 'シリンダー' }, { y: 88, d: 25, pair: { p: 34, d: 9 }, label: 'ハンドル' }],
    bolts: [{ y: 150, w: 13, h: 32, out: 21, label: 'デッド' }, { y: 90, w: 16, h: 24, out: 14, label: 'ラッチ' }], screw: [10, 4],
    strike: { down: 40, H: 160, l: 24, r: 15, screw: [10, 4], open: [[28, 72, 9, 8], [88, 132, 9, 8]], box: [109, 24, 22.5] },
    notes: ['型式 6LHS（フロント幅以外は LHS と同じ）', 'ケースの高さ 182 は、下のケースフレ止メ金具まで含む', 'ストライクの開口の左の角は、上下とも外へ少し広がる（省略）', 'エスカチオン 11・12 型は φ11 の穴が 2 つ増える（シリンダーの 30 上とハンドルの 40 下）', '丸座は φ55。AU と同じ切欠用の φ62 もある', '-Z 型はハンドルの穴が φ15・2-φ11（間隔 34）と 2-M4 タップ', 'LHT 型は穴とストライクが同じで、高さ 60 にトリガー（16×8・出 11.5）が付く'],
    memo: 'ケース本体の下端は高さ約 40、その下は金具（図から読み取り）' },
  { id: 'caseAL4M', name: 'MIWA AL4M ケース（本締電気錠）', page: '731', bs: 64, back: 19, sets: [[38, 57], [51, 70], [64, 83]], front: { W: 25, H: 260, T: 5 }, case: { y0: 25, y1: 235, t: 22.5 },
    main: [{ y: 95, d: 38, label: 'シリンダー' }], bolts: [{ y: 55.5, w: 13, h: 29, out: 20, label: 'デッド' }], screw: [10, 4],
    strike: { down: 97.5, H: 148, l: 15, r: 15, screw: [8, 4], open: [[18.5, 59.5, 8.5, 8.5]], box: [116, 23, 22] },
    notes: ['切欠は通線とブッシングの余裕を 10mm 程度みる'] },
  { id: 'caseALN', name: 'MIWA ALN ケース（狭框の本締電気錠）', page: '736', bs: 26, back: 18, front: { W: 25, H: 270, T: 4.5 }, case: { y0: 25, y1: 245, t: 22.5 },
    main: [{ y: 89, d: 34, pill: { w: 23, h: 38 } }], bolts: [{ y: 55, w: 10, h: 27, out: 16, label: 'デッド' }], screw: [10, 4],
    strike: { down: 87, H: 166, l: 12, r: 12, screw: [8, 4], open: [[18.5, 54.5, 7, 7]], box: [134, 23, 19] },
    notes: ['バックセット 26 のみ・外開き扉のみ', '扉の穴は φ34 = シリンダー側、23×38 = サムターン側（両面シリンダーは両側 φ34）', '切欠は通線とブッシングの余裕を 10mm 程度みる'] },
  { id: 'caseAU', name: 'MIWA AU ケース（電気錠）', page: '716・717', bs: 76, back: 28, sets: [[76, 104], [100, 128]], seat: 62, front: { W: 29, H: 240, T: 6 }, case: { y0: 54, y1: 212, t: 25 },
    main: [{ y: 183, d: 38, label: 'シリンダー' }, { y: 88, d: 30, pair: { p: 44, d: 9 }, tap: 44, label: 'ハンドル' }], bolts: [{ y: 124, w: 14, h: 22, out: 21.5, label: 'ラッチ' }], screw: [10, 4],
    strike: { down: 40, H: 160, l: 24, r: 15, screw: [10, 4], open: [[28.5, 131.5, 9.5, 9.5]], box: [109, 24, 22.5] },
    notes: ['フロント幅 26 は別のテンプレート（6AU）。AUS のラッチの出は 22', 'ハンドルの穴はカタログ 717 ページの固定ハンドル座（AU※Z）の切欠 φ30・2-φ9。上下の 2-M4 タップ穴（間隔 44）は省略', '標準の切欠は 44×44 の四角を 45° に傾けた形（角 R5.5、ケースハンドル付きは R7）', 'AUTA・AURA のシリンダー穴はシリンダー側のみ', '切欠は通線とブッシングの余裕を 10mm 程度みる'] },
  { id: 'case6AU', name: 'MIWA 6AU ケース（電気錠・フロント幅 26）', page: '716・717', bs: 76, back: 28, sets: [[76, 104], [100, 128]], seat: 62, front: { W: 26, H: 240, T: 6 }, case: { y0: 54, y1: 212, t: 25 },
    main: [{ y: 183, d: 38, label: 'シリンダー' }, { y: 88, d: 30, pair: { p: 44, d: 9 }, tap: 44, label: 'ハンドル' }], bolts: [{ y: 124, w: 14, h: 22, out: 21.5, label: 'ラッチ' }], screw: [10, 4],
    strike: { down: 40, H: 160, l: 24, r: 15, screw: [10, 4], open: [[28.5, 131.5, 9.5, 9.5]], box: [109, 24, 22.5] },
    notes: ['型式 6AUS・6AUT・6AUR・6AUTA・6AURA（フロント幅以外は AU と同じ）', '6AUS のラッチの出は 22', 'ハンドルの穴はカタログ 717 ページの固定ハンドル座（AU※Z）の切欠 φ30・2-φ9。上下の 2-M4 タップ穴（間隔 44）は省略', '標準の切欠は 44×44 の四角を 45° に傾けた形（角 R5.5、ケースハンドル付きは R7）', '6AUTA・6AURA のシリンダー穴はシリンダー側のみ', '切欠は通線とブッシングの余裕を 10mm 程度みる'] },
  { id: 'caseHM', name: 'MIWA HM ケース（本締付モノロック）', page: '244', bs: 64, back: 19, sets: [[51, 70], [64, 83], [76, 95], [100, 119], [127, 146]], seat: 76, front: { W: 25, H: 130, T: 4 }, case: { y0: 28, y1: 102, t: 20 },
    main: [{ y: 65, eye: { d: 30, p: 44, r: 5.5 }, label: 'ノブ' }], bolts: [{ y: 83.5, w: 15, h: 20, out: 11.5, label: 'ラッチ' }, { y: 46.5, w: 13, h: 22, out: 17, label: 'デッド' }], screw: [10, 4],
    strike: { down: 17, H: 96, l: 12.5, r: 12.5, tongue: -24, screw: [8, 4], open: [[14.5, 81.5, 9, 7]], box: [70, 22, 18] },
    notes: ['ノブの所は φ33 で厚み 25', '0・4 型は穴の形が違う（44 の四角を 45° に傾けた形）', 'ケースハンドル付きは穴の端 R7'], memo: 'ラッチとデッドの間 37 は、ノブの中心から上下に 18.5 ずつと図から読み取り' },
  { id: 'caseTK5LT', name: 'MIWA TK5LT ケース（テンキーカードロック）', page: 'SD 50', bs: 64, back: 31, sets: [[51, 82], [64, 95]], seat: 55, front: { W: 25, H: 170, T: 4.5 }, case: { y0: 20.5, y1: 149.5, t: 21 },
    main: [{ y: 123.5, d: 38, label: 'シリンダー' }, { y: 43.5, d: 20, pair: { p: 34, d: 8 }, label: 'ハンドル' }],
    holes: [{ y: 156.5, d: 15 }, { y: 186.5, d: 26, label: '室内側のみ' }, { y: 239.5, d: 15 }],
    bolts: [{ y: 67.5, w: 16, h: 22, out: 17, label: 'ラッチ' }, { y: 40.5, w: 16, h: 6, out: 11 }], screw: [10, 4],
    strike: { down: 39, H: 110, l: 24, r: 12.5, screw: [10, 4], open: [[25, 85, 9.5, 8]], box: [70, 25, 18] },
    notes: ['木製建具は φ26 と φ15 の所が違う（SD カタログ 50 ページ右下の図）'] },
  { id: 'caseALVJS', name: 'MIWA ALV JS ケース（ホテルカードロック）', page: '795', bs: 70, back: 44, sets: [[70, 114], [100, 144]], seat: 0, front: { W: 27, H: 203.2, T: 6 }, case: { y0: 19.6, y1: 183.6, t: 22 },
    main: [{ y: 153.1, d: 20, label: '内ハンドル（室内側）' }, { y: 103.1, d: 33, label: '外ハンドル（室外側）' }, { y: 38.1, d: 30, pair: { p: 60, d: 8 }, label: '2-φ8（室内側）' }],
    holes: [{ y: 68.1, d: 15 }, { y: 15.1, d: 10 }, { y: -12.9, d: 30 }, { y: 169.6, rect: { w: 30, h: 57, r: 5 } }],
    bolts: [{ y: 128.6, w: 14, h: 24, out: 19, label: 'ラッチ' }, { y: 107.6, w: 14, h: 6, out: 12.5 }, { y: 85.6, w: 13, h: 28, out: 20, label: 'デッド' }], screw: [9.55, 5],
    strike: { down: 30, H: 124, l: 15, r: 26, screw: [9.5, 5], open: [[18.5, 53.5, 8, 9.5], [63.5, 94.5, 11, 8]], box: [89, 24, 23], wide: true },
    notes: ['ALV3 JS・ALV2 JS・ALVB JS', '（室内側）（室外側）の穴は扉の中心まで、ほかは貫通'] },
  { id: 'caseALVJP', name: 'MIWA ALV JP・JA ケース（ホテルカードロック）', page: '796', bs: 70, back: 44, sets: [[70, 114], [100, 144]], seat: 0, front: { W: 27, H: 203.2, T: 6 }, case: { y0: 19.6, y1: 183.6, t: 22 },
    main: [{ y: 153.1, d: 20, label: '内ハンドル（室内側のみ）' }, { y: 103.1, d: 20, label: '外ハンドル（室外側のみ）' }, { y: 38.1, d: 38, pair: { p: 60, d: 8 }, label: 'シリンダー' }],
    holes: [{ y: 68.1, d: 15 }, { y: 17.1, d: 10 }, { y: 182.1, rect: { w: 69, h: 65, notch: { r: 15, up: 5 } } }],
    bolts: [{ y: 128.6, w: 14, h: 24, out: 19, label: 'ラッチ' }, { y: 107.6, w: 14, h: 6, out: 12.5 }, { y: 85.6, w: 13, h: 28, out: 20, label: 'デッド' }], screw: [9.55, 5],
    strike: { down: 30, H: 124, l: 15, r: 26, screw: [9.5, 5], open: [[18.5, 53.5, 8, 9.5], [63.5, 94.5, 11, 8]], box: [89, 24, 23], wide: true },
    notes: ['ALV3・ALV2・ALVB の JP と JA'] },
  { id: 'caseALVJT', name: 'MIWA ALV JT・JR ケース（ホテルカードロック）', page: '797・798', bs: 76, back: 31, sets: [[76, 107], [100, 131]], seat: 0, front: { W: 29, H: 250, T: 6 }, case: { y0: 28.5, y1: 217, t: 25 },
    main: [{ y: 170, d: 40, label: 'シリンダー' }, { y: 75, d: 20, label: 'ハンドル' }],
    holes: [{ y: 140.5, d: 40 }, { y: 107, d: 15 }, { y: 45, d: 11 }, { y: 200, rect: { w: 67, h: 67 } }],
    bolts: [{ y: 145, w: 11.5, h: 28, out: 20, label: 'デッド' }, { y: 85, w: 15, h: 24, out: 12.5, label: 'ラッチ' }], screw: [10, 4],
    strike: { down: 60, H: 150, l: 15, r: 15, tongue: 24, screw: [10, 4], open: [[29, 63, 11, 8.5], [87, 121, 11, 8.5]], box: [95, 24, 23], wide: true },
    notes: ['ALV2 JT・ALVB JT・ALV2 JR', '木扉はフロントの切欠が別に要る（カタログの図）', 'ラッチの下の小さい部品（16×7.5・出 11.5）は、図に高さの数字がないので省略'] },
  // GOAL（ゴール）
  { id: 'caseGLX', name: 'GOAL LX ケース（レバーハンドル錠）', page: '213', bs: 64, back: 17.5, sets: [[38, 55.5], [51, 68.5], [64, 81.5]], seat: 50, front: { W: 25, H: 166, T: 4.5 }, case: { y0: 24, y1: 142, t: 20 },
    main: [{ y: 124.5, d: 33, label: 'シリンダー' }, { y: 49.5, d: 25, pair: { p: 34, d: 8 }, label: 'ハンドル' }],
    bolts: [{ y: 96.5, w: 12, h: 25, out: 21, label: 'デッド' }, { y: 68, w: 15.5, h: 20, out: 11, label: 'ラッチ' }], screw: [10, 4],
    strike: { down: 36, H: 96, l: 12.25, r: 12.25, tongue: -25, fit: '扉厚 33～43', screw: [8, 4], open: [[16.5, 79.5, 8.5, 7]], box: [65, 22.8, 22] },
    notes: ['バックセット 32 は座と穴の形が違うので、入れていない', 'ハンドルの丸座 φ50', '室内間仕切錠 LX-4・45 はデッドの出 16'] },
  { id: 'caseGLG', name: 'GOAL LG ケース（レバーハンドル錠）', page: '209', bs: 64, back: 21, sets: [[38, 56], [51, 72], [64, 85], [76, 97]], seat: 50, front: { W: 25, H: 170, T: 4.5 }, case: { y0: 20.5, y1: 149.5, t: 20 },
    main: [{ y: 123.5, d: 33, label: 'シリンダー' }, { y: 43.5, d: 25, pair: { p: 34, d: 8 }, label: 'ハンドル' }],
    bolts: [{ y: 93.5, w: 12, h: 25, out: 21, label: 'デッド' }, { y: 62, w: 15.5, h: 20, out: 12, label: 'ラッチ' }], screw: [10, 4],
    strike: { down: 39, H: 110, l: 24, r: 12.5, fit: '扉厚 33～43', screw: [10, 4], open: [[21.5, 88.5, 9, 7]], box: [70, 24, 22] },
    notes: ['バックセット 32 は座と穴の形が違うので、入れていない', 'ハンドルの丸座 φ50', '室内間仕切錠 LG-4・45 はデッドの出 16（バックセット 76 は 21）'] },
  { id: 'caseGHD', name: 'GOAL HD ケース（本締錠）', page: '359', bs: 64, back: 17.5, sets: [[38, 54.5], [51, 68.5], [64, 81.5], [76, 93.5]], front: { W: 25, H: 130, T: 4.5 }, case: { y0: 23, y1: 107, t: 20 },
    main: [{ y: 89.5, d: 33, label: 'シリンダー' }], bolts: [{ y: 61.5, w: 12, h: 25, out: 21, label: 'デッド' }], screw: [10, 4],
    strike: { down: 20.5, H: 96, l: 12.3, r: 12.3, screw: [8, 4], open: [[21, 75, 8, 8]], box: [65, 21, 22] },
    notes: ['ストライクの開口は角が丸い（図は省略）', 'デッドの出 16 の型もある'] },
  { id: 'caseGEM', name: 'GOAL EM ケース（本締電気錠・モーター錠）', page: '655', bs: 64, back: 20, sets: [[38, 58], [51, 71], [64, 84], [76, 96]], front: { W: 25, H: 255, T: 5 }, case: { y0: 25, y1: 230, t: 22 },
    main: [{ y: 212.5, d: 33, label: 'シリンダー' }], bolts: [{ y: 161, w: 12, h: 30, out: 21, label: 'デッド' }], screw: [10, 4],
    strike: { down: 22, H: 124, l: 15, r: 15, screw: [8.5, 4], open: [[31.5, 72.5, 8, 8]], box: [85, 21, 21.5] },
    notes: ['EM（6P コネクター）・EMV（9P）は同じ形', '非常装置付きの EMH・EMVH は、ほかにも穴が要る', '磁石が上になる向きで受座を付ける', '切欠は通線とブッシングの余裕を 30mm 程度みる'] },
  { id: 'caseGEU', name: 'GOAL EU ケース（電気錠）', page: '646・649', bs: 76, back: 33.5, seat: 62, front: { W: 26, H: 220, T: 6 }, case: { y0: 25, y1: 195, t: 24 },
    main: [{ y: 140.5, d: 33, label: 'シリンダー' }, { y: 60.5, eye: { d: 38, p: 44, r: 5.5 }, label: 'ハンドル' }],
    bolts: [{ y: 90.5, w: 17, h: 25, out: 21, label: 'ラッチ' }, { y: 53.5, w: 15.5, h: 8, out: 10 }], screw: [10, 4],
    strike: { down: 59.5, H: 140, l: 14, r: 14, tongue: -25, te: 20, fit: '扉厚 33～43', screw: [10, 4], open: [[52, 88, 10, 10]], box: [104, 26, 22] },
    notes: ['EUT・EUR・EUS（アンチパニックの EUTP・EURP・EUSP も同じ形）', 'バックセットは 76 のみ', 'ラッチの出は閉扉時 21・開扉時 12', 'ハンドルの丸座 φ62', 'ノブ型のハンドルの穴は φ30 と 2-φ12（間隔 44）', '磁石が上になる向きで受座を付ける', 'ケースの奥の切欠は通線とブッシングの余裕を 30mm 程度みる'],
    memo: 'ストライクの開口（幅 20）の左右の位置は、図から読み取り' },
].map((q) => caseTemplate(q));
