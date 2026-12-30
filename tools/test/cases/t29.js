const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1100, height: 800 } });
  p.on('pageerror', e => console.log('PAGEERR ' + e.message + e.stack));
  await p.goto('http://localhost:8123/cad/');
  await p.evaluate(() => { localStorage.clear(); }); await p.reload(); await p.waitForTimeout(200);
  // new with A4 1/2 frame
  await p.evaluate(() => { closeNewDialog(); newFile(); });
  await p.fill('#new-dlg [name=title]', '印刷テスト'); await p.selectOption('#new-dlg [name=size]', 'A4');
  await p.fill('#new-dlg [name=scale]', '2'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  console.log('sheet', await p.evaluate(() => JSON.stringify(doc.sheet)));
  await p.evaluate(() => { $('#palette').classList.add('collapsed'); });
  const box = await p.locator('#cv').boundingBox();
  const S = (x, y) => p.evaluate(([x, y]) => toS({x, y}), [x, y]);
  const mv = async (x, y) => { const s = await S(x, y); await p.mouse.move(box.x + s.x, box.y + s.y, {steps: 3}); };
  const click = async (x, y) => { await mv(x, y); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(60); };
  await p.keyboard.press('r'); await click(40, 60); await mv(120, 160); await p.keyboard.type('100'); await p.keyboard.press('Tab'); await p.keyboard.type('200'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
  await p.keyboard.press('c'); await click(90, 200); await mv(100, 200); await p.keyboard.type('38'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape');
  await p.keyboard.press('t'); await click(200, 250); await p.keyboard.type('LAエスカッション'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape');
  await p.keyboard.press('Escape');
  await p.evaluate(() => { const L = Object.values(doc.ents).find(e=>e.type==='line'); commit(()=>{ L.arw='b'; L.arwSz=1.5; }); });
  // capture print html instead of printing
  const html = await p.evaluate(() => { let h=null; const orig = HTMLIFrameElement.prototype; window.print = ()=>{}; printDrawing(); const f = $('#print-frame'); f.contentWindow.print = () => {}; return f.contentDocument.documentElement.outerHTML; });
  console.log('toast', await p.locator('#toast').textContent());
  fs.writeFileSync('print.html', '<!DOCTYPE html>' + html);
  const q = await b.newPage();
  await q.goto('file://' + process.cwd() + '/print.html');
  await q.pdf({ path: 'print.pdf', preferCSSPageSize: true, printBackground: true });
  await q.setViewportSize({ width: 1123, height: 794 }); await q.screenshot({ path: 'print.png' });
  console.log('svg size', await q.evaluate(() => { const s = document.querySelector('svg'); return s.getAttribute('width') + ' ' + s.getAttribute('height') + ' els ' + s.children.length; }));
  // no frame case: new tab with only a circle
  await p.evaluate(() => { newTab('t2'); view.s = 1; view.cx = 0; view.cy = 0; redraw(); cv.focus(); });
  await p.keyboard.press('c'); await click(0, 0); await mv(10, 0); await p.keyboard.type('300'); await p.keyboard.press('Enter'); await p.keyboard.press('Escape');
  console.log('t2 ents', await p.evaluate(() => Object.values(doc.ents).map(e=>e.type+(e.r||'')).join()));
  await p.evaluate(() => { printDrawing(); });
  console.log('toast2', await p.locator('#toast').textContent());
  await b.close();
})();
