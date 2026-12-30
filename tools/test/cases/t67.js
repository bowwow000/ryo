const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 900 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message));
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  await p.evaluate(() => closeNewDialog());
  await p.click('.app-title'); await p.waitForTimeout(200);
  await p.screenshot({ path: 'about.png' });
  await p.keyboard.press('Escape'); console.log('closed', await p.evaluate(() => !document.querySelector('#new-dlg')));
  await b.close(); })();
