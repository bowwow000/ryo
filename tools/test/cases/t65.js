const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1366, height: 900 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message)); p.on('console', m => { if (m.type() === 'error') console.log('CONSOLE ' + m.text()); });
  await p.goto('http://localhost:8123/cad/'); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForTimeout(300);
  await p.evaluate(() => { closeNewDialog(); insertTemplate('esc1', false); });
  const before = await p.evaluate(() => JSON.stringify(doc).length);
  await p.evaluate(() => templateDialog());
  const rows = await p.$$('#new-dlg .tpl-list label');
  await rows[21].hover(); await p.waitForTimeout(100);
  await p.screenshot({ path: 'tplprev.png' });
  console.log(await p.textContent('.tpl-prev-name'));
  for (const i of [0, 7, 33, 34]) { await rows[i].hover(); await p.waitForTimeout(30); console.log(await p.textContent('.tpl-prev-name')); }
  console.log('doc unchanged', before === await p.evaluate(() => JSON.stringify(doc).length), 'undo', await p.evaluate(() => undoStack.length));
  await b.close(); })();
