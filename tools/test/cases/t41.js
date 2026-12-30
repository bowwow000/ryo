const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1400, height: 1000 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  for (const f of ['LA', 'AU']) {
    const buf = fs.readFileSync(((process.env.LSC_WORK||'/tmp/lsc-test')+'/dxfin/') + f + '.dxf');
    const r = await p.evaluate(async ([b64, f]) => {
      closeNewDialog(); $('#palette').classList.add('collapsed');
      const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
      const file = new File([bin], f + '.dxf');
      await onFileChosen(file);
      const bb = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
      for (const id in doc.pts) { const q = doc.pts[id]; bb.x0 = Math.min(bb.x0, q.x); bb.y0 = Math.min(bb.y0, q.y); bb.x1 = Math.max(bb.x1, q.x); bb.y1 = Math.max(bb.y1, q.y); }
      return { n: Object.keys(doc.ents).length, bb, layers: doc.layers.map(l => l.name + ':' + l.aci) };
    }, [buf.toString('base64'), f]);
    console.log(f, JSON.stringify(r));
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${process.env.LSC_WORK||"/tmp/lsc-test"}/${f}_all.png` });
  }
  await b.close(); })();
