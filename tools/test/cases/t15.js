const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1400, height: 850 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message + e.stack));
  await p.goto('http://localhost:8123/cad/');
  await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(200);
  console.log('ribbon', await p.evaluate(() => { const r = $('#ribbon'); return [r.scrollWidth, r.clientWidth]; }));
  const r = await p.evaluate(() => {
    commit(() => {
      const a = addPt(0, 0), b = addPt(0, 20), c = addPt(0, 10);
      addLine(a, b); addArc(c, a, b);  // arc CCW from a(0,0) to b(0,20) passes x=+10? a0=-90 sweep 180 -> through angle 0 -> x=10
      const p1 = addPt(30,0), p2 = addPt(50,0), p3 = addPt(50,20), p4 = addPt(30,20);
      addLine(p1,p2); addLine(p2,p3); addLine(p3,p4); addLine(p4,p1);
      addLine(p1,p3);  // diagonal splits the square
    });
    const f = findFaces();
    const out = f.map(x => Math.abs(x.area).toFixed(1));
    const r1 = regionAt({x:5,y:10}, f), r2 = regionAt({x:45,y:5}, f), r3 = regionAt({x:-5,y:10}, f);
    return [out.join(','), r1 && Math.abs(polyArea(r1.polys[0])).toFixed(1), r2 && Math.abs(polyArea(r2.polys[0])).toFixed(1), r3];
  });
  console.log(r);
  await b.close();
})();
