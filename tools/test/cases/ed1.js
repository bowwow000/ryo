// 片方だけの一式（tools/edition/build.py）: もう片方のファイルがなくても動き、移るボタンが出ない。両方そろった方は今までどおり
const {chromium}=require('playwright');const A=require('assert');const fs=require('fs'),path=require('path'),http=require('http');
const OUT=(process.env.LSC_WORK||'/tmp/lsc-test')+'/edition',D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';
const MIME={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',wasm:'application/wasm',webmanifest:'application/manifest+json',txt:'text/plain; charset=utf-8',pdf:'application/pdf',png:'image/png'};
const serve=(root)=>new Promise(ok=>{const s=http.createServer((q,r)=>{let f=path.join(root,decodeURIComponent(new URL(q.url,'http://x').pathname));if(f.endsWith('/'))f+='index.html';fs.readFile(f,(e,d)=>{r.writeHead(e?404:200,{'content-type':MIME[f.split('.').pop()]||'application/octet-stream'});r.end(e?'':d)})}).listen(0,()=>ok(s))});
(async()=>{require('child_process').execFileSync('python3',[process.env.LSC_REPO+'/tools/edition/build.py','all',OUT]);
const s2=await serve(OUT+'/2d'),s3=await serve(OUT+'/3d'),u2=`http://localhost:${s2.address().port}/`,u3=`http://localhost:${s3.address().port}/`;
const b=await chromium.launch(),ctx=await b.newContext({viewport:{width:1280,height:820}}),miss=[];ctx.on('response',r=>{if(r.status()>=400)miss.push(r.url())});
const open=async(u)=>{const p=await ctx.newPage();p.setDefaultTimeout(30000);p.on('pageerror',e=>{console.log('E',u,e.message);process.exitCode=1});await p.goto(u);return p};
// 2D だけ
let p=await open(u2);await p.waitForURL(/\/cad\/$/);await p.waitForSelector('#tabs .tab');
A.equal(await p.locator('.d23').count(),0);A.equal(await p.locator('.rbtn[data-id=to3d]').count(),0);
A.deepEqual(await p.evaluate(()=>[EDITION,RIBBON.flatMap(g=>g.items).some(i=>i.id==='to3d')]),['2d',false]);
await p.evaluate(()=>{closeNewDialog();helpDialog()});A(!(await p.textContent('#new-dlg')).includes('3D 版'));
await p.evaluate(()=>{closeNewDialog();buildTemplate(templateById(TEMPLATES[0].id),{at:{x:0,y:0}});solveAll();redraw()});A(await p.evaluate(()=>Object.keys(doc.ents).length)>3);
A(!/3D/.test(await p.evaluate(()=>{const e=Object.values(doc.ents)[0];sel.clear();sel.add('e:'+e.id);return document.body.innerText})));await p.screenshot({path:D+'ed2.png'});await p.close();
// 3D だけ
p=await open(u3);await p.waitForURL(/\/cad3d\/$/);await p.waitForFunction(()=>window.cad3d?.SK);await p.click('#b-lesson');A(!/2D/.test(await p.textContent('#dlg')));await p.click('.ls-list [data-n="1"]');await p.waitForFunction(()=>/ダブルクリック/.test(document.querySelector('#lesson .ls-now')?.textContent));await p.click('#lesson [data-l=stop]');await p.evaluate(()=>cad3d.reset(cad3d.blank()));

A.equal(await p.locator('.d23').isVisible(),false);A.equal(await p.locator('.rbtn[data-id=from2d]').count(),0);A.equal(await p.locator('.rbtn[data-id=dxf]').count(),1);
await p.click('#b-file');A(!(await p.textContent('#menu')).includes('2D'));await p.keyboard.press('Escape');await p.mouse.click(640,500);
await p.click('.app-title');A.equal(await p.locator('#dlg a[href="../LICENSES.txt"]').count(),1);await p.click('#dlg .cancel');
// スケッチ画面を使って、テンプレートを立体にする
await p.evaluate(()=>cad3d.startCmd('sketch'));
await p.screenshot({path:D+'ed3.png'});
const n=await p.evaluate(async()=>{cad3d.endCmd(false,true);cad3d.addTemplate(cad3d.TPL.find(t=>!t.cyl),'flat');await new Promise(r=>setTimeout(r,1500));if(cad3d.cmd)cad3d.okCmd();return cad3d.stateAt(cad3d.end()).bodies.size});A(n>=1,'立体 '+n);
await p.screenshot({path:D+'ed3b.png'});await p.close();
p=await open(u3+'cad3d/fit.html');await p.waitForSelector('[data-act=dxf]',{state:'attached'});await p.waitForFunction(()=>document.querySelector('#busy').hidden||!document.querySelector('#busy').offsetHeight);A.equal(await p.locator('[data-act=tabs]').count(),0);A.equal(await p.locator('.d23').isVisible(),false);await p.close();
// 3D だけの一式で 2D の画面を単独で開くと、3D に移る
p=await open(u3+'cad/');await p.waitForURL(/\/cad3d\/$/);await p.close();
A(fs.readFileSync(OUT+'/3d/LICENSES.txt','utf8').includes('LESSER GENERAL PUBLIC LICENSE'));for(const f of ['/2d/cad','/3d/cad3d'])A.equal(JSON.parse(fs.readFileSync(OUT+f+'/manifest.webmanifest')).scope,'./');A(!fs.existsSync(OUT+'/3d/cad/manual.pdf'));A(!fs.existsSync(OUT+'/2d/cad3d'));
A.deepEqual(miss.filter(u=>!u.includes('favicon')),[]);
// 両方そろった方は変わらない
p=await open('http://localhost:8123/cad/');A.equal(await p.locator('.d23 a').count(),1);A.equal(await p.locator('.rbtn[data-id=to3d]').count(),1);await p.close();
p=await open('http://localhost:8123/cad3d/');await p.waitForSelector('.rbtn[data-id=from2d]',{state:'attached'});A.equal(await p.locator('.d23').isVisible(),true);await p.close();
await b.close();s2.close();s3.close()})().catch(e=>{console.log('FAIL',e.stack);process.exit(1)})
