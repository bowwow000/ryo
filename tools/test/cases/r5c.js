// 説明書: 開くボタン・F1・sw が index を壊さない・オフラインでも開ける
const {chromium}=require('playwright');let ng=0;const ok=(n,c)=>{if(!c)ng++;console.log(c?'ok':'NG',n)};
const U='http://localhost:8123/';
(async()=>{const b=await chromium.launch();
const c=await b.newContext({viewport:{width:1280,height:760}});const p=await c.newPage();const er=[];p.on('pageerror',e=>er.push(e.message));
await p.goto(U+'cad/');await p.waitForTimeout(600);
ok('タブの右端',await p.evaluate(()=>{const r=document.querySelector('.tab-links').getBoundingClientRect();return r.right>1240&&r.width>130}));
let q;const [rq]=await Promise.all([c.waitForEvent('request',{predicate:r=>/cad\/manual\.pdf$/.test(r.url()),timeout:6000}).catch(()=>null),p.click('.tab-help')]);ok('ボタンで開く',!!rq);await p.waitForTimeout(400);for(const x of c.pages())if(x!==p)await x.close();
[q]=await Promise.all([c.waitForEvent('page'),p.keyboard.press('F1')]);ok('F1 で開く',!!q);await q.close();
for(let i=0;i<12;i++)await p.evaluate(()=>newTab());ok('タブが多くても見える',await p.evaluate(()=>{const r=document.querySelector('.tab-links').getBoundingClientRect();return r.right<=1280&&r.right>1240}));
await p.screenshot({path:(process.env.LSC_WORK||'/tmp/lsc-test')+'/h1.png',clip:{x:640,y:0,width:640,height:200}});
await p.click('.palette, #palette summary');await p.screenshot({path:(process.env.LSC_WORK||'/tmp/lsc-test')+'/h2.png'});
const m=await p.evaluate(async()=>{const r=await fetch('manual.pdf');return [r.status,(await r.arrayBuffer()).byteLength]});ok('2D の PDF '+m,m[0]===200&&m[1]>1e6);
ok('sw の準備',await p.evaluate(()=>Promise.race([navigator.serviceWorker.ready.then(()=>true),new Promise(r=>setTimeout(()=>r(false),8000))])).catch(()=>false));
await p.reload();await p.waitForTimeout(800);
[q]=await Promise.all([c.waitForEvent('page'),p.click('.tab-notes')]);await q.waitForTimeout(700);ok('リリースノートの先頭が今の版',await q.locator('dt').first().textContent()===await p.evaluate(()=>APP_VER.cad)&&/notes/.test(q.url()));await q.screenshot({path:(process.env.LSC_WORK||'/tmp/lsc-test')+'/h8.png'});await q.close();
const f=await c.newPage();await f.goto(U+'cad/manual.pdf').catch(()=>{});await f.waitForTimeout(1200);await f.close();
const s=await p.evaluate(async()=>{const o={};for(const k of await caches.keys()){const c=await caches.open(k);for(const q of await c.keys()){if(/index\.html$|manual\.pdf$/.test(q.url)){const r=await c.match(q);o[new URL(q.url).pathname]=(await r.clone().text()).slice(0,15)}}}return o});
console.log(JSON.stringify(s));ok('index は HTML のまま',/^<!doctype html/i.test(s['/cad/index.html']||''));ok('PDF を保存',/^%PDF/.test(s['/cad/manual.pdf']||''));
await c.setOffline(true);ok('電波がなくてもリリースノート',await p.evaluate(async()=>/リリースノート/.test(await (await fetch('notes.html')).text())));ok('電波がなくても PDF',await p.evaluate(async()=>(await fetch('manual.pdf')).status===200));await p.reload();ok('電波がなくても画面',await p.locator('.tab-help').count()===1);await c.setOffline(false);
const d=await b.newContext({viewport:{width:1280,height:760}});const t=await d.newPage();t.on('pageerror',e=>er.push(e.message));await t.goto(U+'cad3d/');await t.waitForSelector('#b-help');await t.waitForTimeout(2500);
[q]=await Promise.all([d.waitForEvent('page'),t.click('#b-help')]);ok('3D ボタン',true);await q.close();[q]=await Promise.all([d.waitForEvent('page'),t.keyboard.press('F1')]);ok('3D F1',true);await q.close();
[q]=await Promise.all([d.waitForEvent('page'),t.click('.b-notes')]);await q.waitForTimeout(700);ok('3D リリースノート',/^0\.(2[2-9]|[3-9]\d)|^[1-9]/.test(await q.locator('dt').first().textContent()));await q.close();await t.click('#b-file');await t.screenshot({path:(process.env.LSC_WORK||'/tmp/lsc-test')+'/h3.png'});ok('3D メニュー',await t.getByText('図解の説明書（PDF）').count()===1);
await t.goto(U+'cad3d/fit.html');await t.waitForTimeout(1500);await t.screenshot({path:(process.env.LSC_WORK||'/tmp/lsc-test')+'/h4.png'});ok('取付確認',/page=12$/.test(await t.getAttribute('#b-help','href')));
for(const [i,u] of ['cad/','cad3d/','cad3d/fit.html'].entries()){const e=await b.newContext({viewport:{width:390,height:760},hasTouch:true,isMobile:true});const w=await e.newPage();await w.goto(U+u);await w.waitForTimeout(1800);ok('スマホ '+u,await w.evaluate(()=>{const a=document.querySelector('.tab-notes,.b-notes').getBoundingClientRect();return a.right<=innerWidth+1&&a.width>15}));await w.screenshot({path:(process.env.LSC_WORK||'/tmp/lsc-test')+`/h${5+i}.png`,clip:{x:0,y:0,width:390,height:330}})}
ok('エラーなし '+er,!er.length);await b.close();process.exit(ng?1:0)})();
