<<<<<<< HEAD
// MIWA の通電金具のテンプレート（製品に出る・拘束がそろう・図面の数字は紙に出て、測った値は出ない）
const {chromium}=require('playwright');const A=require('assert');(async()=>{const b=await chromium.launch();
const p=await b.newPage({viewport:{width:1300,height:900}});p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});
await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const r=await p.evaluate(()=>TSUDEN_DATA.map(t=>{closeNewDialog();doc=newDoc();buildTemplate(t);const ok=solveAll();reanalyze();const a=[ok,analysis.dof,!!analysis.redundant];
  doc=newDoc();insertTemplate(t.id,true);reanalyze();return{id:t.id,a,dof:analysis.dof,cls:tplClsOf(t),mk:tplMakerOf(t),mark:tplMark(t)};}));
A.equal(r.length,7);for(const x of r){A.deepEqual(x.a,[true,0,false],JSON.stringify(x));A.equal(x.dof,2,x.id);A.equal(x.cls+x.mk+x.mark,'prodMIWA目安あり');}
// 紙に出る寸法
const nums=(id)=>p.evaluate(id=>{closeNewDialog();doc=newDoc();insertTemplate(id,true);const s=buildPrintSVG(printLayout(),{});return[...s.matchAll(/>\(?(\d+(?:\.\d+)?)\)?</g)].map(m=>m[1]);},id);
const k=await nums('miwaTEK9CC');for(const n of ['160','25','42','20','118'])A(k.includes(n),'TEK '+n);for(const n of ['84','73','43'])A(!k.includes(n),'TEK 灰色 '+n);
const w=await nums('miwaTEWL9CC');for(const n of ['160','140','10','25','21','3','118'])A(w.includes(n),'TEWL '+n);
const d=await nums('miwaTED8CC');A.deepEqual([...new Set(d)].sort(),['114','134']);
// 「TEK-9」で探せる
await p.evaluate(()=>{closeNewDialog();tplCls='prod';tplMaker='';templateDialog();});await p.fill('#new-dlg [name=q]','TEK-9CC');await p.waitForTimeout(200);
A.equal(await p.locator('#new-dlg input[name=t]').count(),1);
console.log('ok');await b.close()})().catch(e=>{console.log(e.message,e.stack.split('\n').find(l=>/t80/.test(l)));process.exit(1)})
=======
// インストールしたアプリ: 2D と 3D の範囲（scope）が同じで、もう一方あてのアイコン・ファイルが押されたら正しい画面へ移って開く
const { chromium } = require('playwright'), assert = require('assert');
const B = 'http://localhost:8123/', R2 = () => typeof newDoc === 'function' && !!window.__lq, R3 = () => !!window.cad3d && !!window.__lq;
(async () => {
  const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] }), c = await br.newContext();
  await c.addInitScript(() => Object.defineProperty(window, 'launchQueue', { value: { setConsumer(f) { window.__lq = f; } }, configurable: true }));
  const p = await c.newPage(); p.on('pageerror', (e) => { console.log('ERR', e.message); process.exitCode = 1; });
  for (const a of ['cad', 'cad3d']) {
    const m = await (await p.request.get(B + a + '/manifest.webmanifest')).json(), base = B + a + '/', scope = new URL(m.scope, base).href;
    assert.equal(scope, B + 'cad'); assert.equal(new URL(m.start_url, base).href, base); assert.equal(m.id, undefined);   // id は start_url のまま（変えると別のアプリになる）
  }
  // file: [名前, 中身] か null。起動の知らせをまねる
  const launch = (to, file) => p.evaluate(async ([to, file]) => {
    const files = [];
    if (file) { const h = await (await navigator.storage.getDirectory()).getFileHandle(file[0], { create: true }), w = await h.createWritable(); await w.write(file[1]); await w.close(); files.push(h); }
    window.__lq({ targetURL: new URL(to, location.origin).href, files });
  }, [to, file]);
  await p.goto(B + 'cad/'); await p.waitForFunction(R2);
  const f2 = ['図2.lsc2', await p.evaluate(() => JSON.stringify(newDoc()))];
  await launch('/cad3d/'); await p.waitForURL(B + 'cad3d/'); await p.waitForFunction(R3, null, { timeout: 45000 });
  const f3 = ['扉3.lsc3', await p.evaluate(() => JSON.stringify({ ...cad3d.D, name: '扉3' }))];
  const at2 = async () => { await p.waitForURL(B + 'cad/'); await p.waitForFunction(() => typeof fileName !== 'undefined' && fileName === '図2'); };
  await launch('/cad/', f2); await at2(); console.log('3D の画面 → .lsc2');
  await launch('/cad3d/', f3); await p.waitForURL(B + 'cad3d/'); await p.waitForFunction(() => window.cad3d?.D.name === '扉3', null, { timeout: 45000 }); console.log('2D の画面 → .lsc3');
  await p.goto(B + 'cad3d/fit.html'); await p.waitForFunction(R3, null, { timeout: 45000 });
  await launch('/cad3d/'); await p.waitForTimeout(500); assert(p.url().includes('fit.html'));
  await launch('/cad3d/', ['扉4.lsc3', f3[1].replace('扉3', '扉4')]); await p.waitForURL(B + 'cad3d/'); await p.waitForFunction(() => window.cad3d?.D.name === '扉4', null, { timeout: 45000 }); console.log('合うか調べる → .lsc3');
  await launch('/cad/'); await p.waitForURL(B + 'cad/'); await p.waitForFunction(R2); console.log('3D の画面 → 2D のアイコン');
  await br.close();
})().catch((e) => { console.error(e); process.exit(1); });
>>>>>>> origin/main
