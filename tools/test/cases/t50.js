const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 900 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') console.log('CONSOLE ' + m.text()); });
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  const out = await p.evaluate(() => {
    closeNewDialog(); const res = [];
    for (const t of TEMPLATES) {
      doc = newDoc(); let err = '';
      try { buildTemplate(t); cleanup(); } catch (e) { err = e.message; }
      const ok = solveAll(); reanalyze();
      // 確認: 各穴の中心と径、外形
      const circles = Object.values(doc.ents).filter(e => e.type === 'circle');
      let bad = [];
      for (const f of t.features) {
        const off = t.outline.type === 'circle' ? 0 : 0;
        if (!circles.some(e => Math.abs(e.r * 2 - f.d) < 1e-6 && Math.hypot(PT(e.c).x - f.x, PT(e.c).y - f.y) < 1e-6)) bad.push('φ' + f.d + '@' + f.x + ',' + f.y);
      }
      if (t.outline.type === 'rect') {
        const { W, H } = t.outline;
        for (const [x, y] of [[10, 10], [W - 10, 10], [10, H - 10], [W - 10, H - 10]]) if (!circles.some(e => Math.abs(e.r - 2) < 1e-6 && Math.hypot(PT(e.c).x - x, PT(e.c).y - y) < 1e-6)) bad.push('screw@' + x + ',' + y);
        const arcs = Object.values(doc.ents).filter(e => e.type === 'arc');
        if (arcs.filter(a => Math.abs(radius(a) - 5) < 1e-6).length < 4) bad.push('R5 arcs ' + arcs.length);
      }
      res.push(`${t.name.padEnd(30)} ok=${ok} dof=${analysis.dof} red=${analysis.redundant} ents=${Object.keys(doc.ents).length} ${err} ${bad.join(' ')}`);
    }
    return res.join('\n');
  });
  console.log(out);
  await b.close(); })();
