// キレイ: 間隔・位置の違うハッチが混ざっても全部拾い、形の線は拾わない
const { chromium } = require('playwright'); const fs = require('fs'); const OLD = process.argv[2] === 'old';
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1400, height: 1000 } }); let ng = 0;
  const ok = (n, c, x) => { console.log((c ? 'ok ' : 'NG ') + n + (x === undefined ? '' : ' ' + JSON.stringify(x))); if (!c) ng++; };
  p.on('pageerror', e => { console.log('PAGEERR ' + e.message); ng++; });
  if (OLD) await p.route('**/js/tidy.js*', r => r.fulfill({ contentType: 'text/javascript', body: fs.readFileSync((process.env.LSC_WORK||'/tmp/lsc-test') + '/tidy_old.js', 'utf8') }));
  await p.goto('http://localhost:8123/cad/'); await p.waitForTimeout(300);
  const r = await p.evaluate(() => { const out = {};
    const run = (name, regs, extra) => { doc = newDoc(); const want = new Set(), L = (a, c) => addLine(addPt(...a), addPt(...c));
      const idOf = x => typeof x === 'string' ? x : x.id;
      for (const [q, st, ph, deg = 45] of regs) { q.forEach((a, i) => L(a, q[(i + 1) % q.length]));
        const t = deg * Math.PI / 180, nx = -Math.sin(t), ny = Math.cos(t), f = v => v[0] * nx + v[1] * ny, ks = q.map(f);
        for (let k = Math.min(...ks) + ph; k < Math.max(...ks) - 1e-6; k += st) { const h = []; q.forEach((a, i) => { const c = q[(i + 1) % q.length], u = f(a) - k, v = f(c) - k; if (u * v < 0) { const s = u / (u - v); h.push([a[0] + (c[0] - a[0]) * s, a[1] + (c[1] - a[1]) * s]); } }); if (h.length === 2) want.add(idOf(L(...h))); } }
      if (extra) extra(L); cleanup(); const got = new Set(tidyAnalyze().hatch);
      out[name] = { want: want.size, miss: [...want].filter(i => !got.has(i)).length, over: [...got].filter(i => !want.has(i)).length }; };
    const B = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]];
    const lock = [[B(-21, 81, 0, 106), 2.8, 1.1], [[[0, 52.5], [0, 72.5], [-4, 72.5], [-11.5, 60], [-11.5, 52.5]], 2.8, 1.7], [B(0, 0, 4.5, 170), 3.5, .9], [B(-58.5, 81, -46.5, 106), 2.8, .4], [B(-60, 52.5, -45, 72.5), 2.8, 2.1], [B(-141.5, 42.5, -125.5, 109.5), 3.5, 1.3]];
    run('錠ケース（間隔・位置が違う 6 か所）', lock);
    run('軸の四角（ひし形）は残す', lock, L => { const q = [[64, 37.8], [69.7, 43.5], [64, 49.2], [58.3, 43.5]]; q.forEach((a, i) => L(a, q[(i + 1) % 4])); });
    run('隣り合う 2 枚で間隔が違う', [[B(0, 0, 30, 60), 3, 1], [B(30, 0, 60, 60), 4.3, 2]]);
    run('隣り合う 2 枚で逆向き', [[B(0, 0, 30, 60), 3, 1], [B(30, 0, 60, 60), 3, 2, 135]]);
    run('30°と 60°', [[B(0, 0, 40, 60), 3, 1, 30], [B(50, 0, 90, 60), 5, 2, 60]]);
    run('細い板に粗いハッチ', [[B(0, 0, 3, 100), 5, 1]]);
    run('ハッチなし・面取りした板 5 枚', [], L => { for (let k = 0; k < 5; k++) { const x = k * 37, c = 3 + k; const q = [[x + c, 0], [x + 25 - c, 0], [x + 25, c], [x + 25, 80 - c], [x + 25 - c, 80], [x + c, 80], [x, 80 - c], [x, c]]; q.forEach((a, i) => L(a, q[(i + 1) % 8])); } });
    // 速さ
    doc = newDoc(); for (let k = 0; k < 6; k++) { const x = k * 60; const q = B(x, 0, x + 50, 300); q.forEach((a, i) => addLine(addPt(...a), addPt(...q[(i + 1) % 4]))); for (let y = 1 + k * .3; y < 250; y += .5) addLine(addPt(x, y), addPt(x + 50, y + 50)); }
    cleanup(); const t = performance.now(), n = tidyAnalyze().hatch.length; out.speed = { n, ms: Math.round(performance.now() - t) }; return out; });
  for (const k in r) if (k !== 'speed') ok(k, r[k].miss === 0 && r[k].over === 0, r[k]);
  ok('3000 本でも 3 秒以内', r.speed.n > 2900 && r.speed.ms < 3000, r.speed);
  for (const f of ['LA', 'AU']) { const buf = fs.readFileSync((process.env.LSC_WORK||'/tmp/lsc-test') + '/dxfin/' + f + '.dxf').toString('base64');
    const x = await p.evaluate(async ([s, f]) => { closeNewDialog && closeNewDialog(); await onFileChosen(new File([Uint8Array.from(atob(s), c => c.charCodeAt(0))], f + '.dxf')); const h = new Set(tidyAnalyze().hatch); return { n: h.size, all: Object.keys(doc.ents).length, h: [...h].map(i => { const e = doc.ents[i]; return [PT(e.a), PT(e.b)].map(v => v.x.toFixed(2) + ',' + v.y.toFixed(2)).join(' '); }).sort() }; }, [buf, f]);
    fs.writeFileSync(`${(process.env.LSC_WORK||'/tmp/lsc-test')}/tidy/h_${f}_${OLD ? 'old' : 'new'}.txt`, x.h.join('\n') + '\n'); console.log(f, x.n, '/', x.all); }
  await b.close(); process.exit(ng ? 1 : 0); })();
