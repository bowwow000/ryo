// GATE の「使う商品」の一覧（gate/goods-data.js）を、2D のテンプレートから書き出す。
// 使い方: node tools/gate-goods.js（リポジトリのどこからでも。2D のテンプレートを足した・直したら、もう一度動かして GATE を公開する）
// GATE は 2D なしでも、電波がなくても動くように、図と品名だけを写しておく。goods-data.js は手で直さない
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), http = require('http');
const root = path.join(__dirname, '..'), out = path.join(root, 'gate/goods-data.js');
// 選ぶ画面の分け方（goods.js の TABS の順）
const TAB = { 錠ケース: 0, ガラス戸錠: 0, プッシュ・プル錠: 0, エスカッション: 1, ストライク: 1, ライナー: 1, 面付ボックス: 1, カバー: 1, 取付金具: 1, シリンダー: 2, 通電金具: 3, 制御盤: 3, コントローラー: 3, リーダー: 3 };
// 「A→B」の名前の板は、新しい錠（B）用。品名だけでは A 用に見えるので、どの錠用かを品名の上に出す（2026/12/30 利用者の指摘）
const HM = 'AL・AU 用（HM100 から交換）';
const USE = { esc38: 'TK4L 用（バックセット 100 を 64 に変更）', esc39: HM, 'esc39.5': HM, esc40: HM, 'esc40.5': HM, esc41: 'AU 用（TK4L から交換）', esc43: 'LA 用（TK4L から交換）', esc44: 'TK4L 用（AU から交換）', jlTK5LT: 'TK5L 用（TK4L から交換）' };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

(async () => {
  const srv = http.createServer((q, r) => {
    const f = path.join(root, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
    r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
  }).listen(0, '127.0.0.1');
  await new Promise((ok) => srv.once('listening', ok));
  const b = await chromium.launch();
  try {
    const p = await (await b.newContext({ serviceWorkers: 'block' })).newPage();
    await p.goto(`http://127.0.0.1:${srv.address().port}/cad/`); await p.waitForFunction(() => typeof TEMPLATES !== 'undefined' && typeof templateShapes === 'function');
    const l = await p.evaluate(() => TEMPLATES.map((t) => {
      const X = [], Y = [], n = (v) => +v.toFixed(1), at = (g, a) => [g.c.x + g.r * Math.cos(a), -(g.c.y + g.r * Math.sin(a))]; let d = '';
      for (const g of templateShapes(t)) {
        if (g.t === 'l') { X.push(g.a.x, g.b.x); Y.push(-g.a.y, -g.b.y); d += `M${n(g.a.x)} ${n(-g.a.y)}L${n(g.b.x)} ${n(-g.b.y)}`; }
        else if (g.t === 'c') { X.push(g.c.x - g.r, g.c.x + g.r); Y.push(-g.c.y - g.r, -g.c.y + g.r); d += `M${n(g.c.x - g.r)} ${n(-g.c.y)}a${n(g.r)} ${n(g.r)} 0 1 0 ${n(2 * g.r)} 0a${n(g.r)} ${n(g.r)} 0 1 0 ${n(-2 * g.r)} 0`; }
        else { const s = at(g, g.a0), e = at(g, g.a1); X.push(s[0], e[0]); Y.push(s[1], e[1]); d += `M${n(s[0])} ${n(s[1])}A${n(g.r)} ${n(g.r)} 0 ${G.wrap2pi(g.a1 - g.a0) > Math.PI ? 1 : 0} 0 ${n(e[0])} ${n(e[1])}`; }
      }
      const x = Math.min(...X), y = Math.min(...Y);
      return { id: t.id, kind: t.kind, name: t.name, code: t.code || '', sets: t.lock ? (t.lock.sets || [[t.lock.bs]]).map((s) => s[0]) : [], bs: t.lock?.bs || 0, box: [x, y, Math.max(...X) - x, Math.max(...Y) - y].map(n), d, ver: APP_VER.cad };
    }));
    const bad = [], ids = new Set();
    const rows = l.map((t) => {
      const [, maker, rest] = /^(\S+)\s+(.+)$/.exec(t.name) || [];
      if (!maker || !(t.kind in TAB) || !t.d || ids.has(t.id)) bad.push(`${t.id} ${t.kind} ${t.name}`);
      if (/→/.test(t.name) && !USE[t.id]) bad.push(`どの錠用かが USE にない: ${t.id} ${t.name}`);
      ids.add(t.id);
      return [t.id, TAB[t.kind], maker, rest?.replace(/・BS [\d.]+）/, '）'), t.code, t.sets, t.bs, USE[t.id] || '', t.box.join(' '), t.d];
    });
    for (const id in USE) if (!ids.has(id)) bad.push(`USE にあるが、2D にない: ${id}`);
    if (bad.length) throw new Error('書き出せない品:\n' + bad.join('\n'));
    fs.writeFileSync(out, `// 自動で作ったファイル。手で直さない（node tools/gate-goods.js で、2D のテンプレートから書き出す）。元: LOCKSMITHCAD 2D ${l[0].ver}
// [id, 分け方, メーカー, 品名, 品番, バックセット, はじめのバックセット, どの錠用か, 図の範囲, 図の線]
export const GOODS = [
${rows.map((r) => JSON.stringify(r)).join(',\n')},
];
`);
    console.log(`${rows.length} 点を書き出した（2D ${l[0].ver}、${Math.round(fs.statSync(out).size / 1024)} KB）`);
  } finally { await b.close(); srv.close(); }
})().catch((e) => { console.error(e.message); process.exit(1); });
