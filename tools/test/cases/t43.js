const { chromium } = require('playwright'); const fs = require('fs');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1400, height: 1000 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  for (const f of ['LA','AU']) {
  const buf = fs.readFileSync(((process.env.LSC_WORK||'/tmp/lsc-test')+'/dxfin/') + f + '.dxf');
  const r = await p.evaluate(async ([b64, f]) => { closeNewDialog(); $('#palette').classList.add('collapsed');
    const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); await onFileChosen(new File([bin], f + '.dxf'));
    const t0 = performance.now(); const res = tidyAnalyze(); const dt = performance.now() - t0;
    const cnt = {}; for (const k in res) cnt[k] = res[k].length;
    commit(() => tidyApply(res, { dup: 1, join: 1, text: 1, aux: 1, hatch: 1, table: 1 }, 'hide')); redraw();
    return { dt, cnt, left: Object.values(doc.ents).filter(e => entLayer(e).visible !== false).length };
  }, [buf.toString('base64'), f]);
  console.log(f, JSON.stringify(r));
  await p.waitForTimeout(200);
  await p.screenshot({ path: `${process.env.LSC_WORK||"/tmp/lsc-test"}/${f}_tidy3.png` });
  }
  await b.close(); })();
