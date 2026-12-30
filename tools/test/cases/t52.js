const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 900 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  for (const id of process.argv.slice(2)) {
    await p.evaluate((id) => { closeNewDialog(); insertTemplate(id, true); }, id);
    await p.waitForTimeout(300);
    await p.screenshot({ path: 'tpl_' + id + '.png' });
  }
  await b.close(); })();
