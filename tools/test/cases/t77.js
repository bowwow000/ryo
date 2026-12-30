// 0.63.0 / 3D 0.36.0: 寸法のはっきりしない品の注記（目安あり・要実測）。一覧・選んだとき・置いた図面・3D・取付確認に出る。はっきりした品には出ない
const {chromium}=require('playwright');const A=require('assert');(async()=>{const b=await chromium.launch();
const p=await b.newPage({viewport:{width:1300,height:900}});p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});
await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const m=await p.evaluate(()=>Object.fromEntries(TEMPLATES.map(t=>[t.id,tplMark(t)])));
for(const k of ['esc22','strikeAU','miwaEPM20','miwaELA2074','miwaEA100','miwaMMTHS2KNR','miwaMMTHS2KNR0','miwaADBOXP','miwaStay'])A.equal(m[k],'要実測',k);
for(const k of ['esc38','eal19','miwaEHM7','miwaU9DACY','caseALV3JM','artBANFs01'])A.equal(m[k],'目安あり',k);
for(const k of ['esc1','jlTK5LT','miwa44','miwaADBOX','caseLA','caseHM','caseGEU'])A.equal(m[k],'',k);
A(await p.evaluate(()=>TEMPLATES.every(t=>!t.need||t.est)&&!TEMPLATES.some(t=>/推定|読み取り/.test(t.memo||'')&&!t.est)));
// 一覧と、選んだときの説明
const open=(mk)=>p.evaluate((mk)=>{closeNewDialog();tplCls='';tplMaker=mk;templateDialog();},mk),est=p.locator('.tpl-est');
await open('MIWA');A.equal(await p.locator('label:has(input[value=miwaEPM20]) i.est.need').innerText(),'要実測');A.equal(await p.locator('label:has(input[value=caseLA]) i.est').count(),0);
await p.locator('input[value=caseLA]').check();A(!(await est.isVisible()));await p.locator('input[value=miwaEPM20]').check();A(/^【要実測】穴の径.*実物を測って/.test(await est.innerText()));
A(await p.locator('.tpl-care').isVisible());await p.screenshot({path:'shots/t77-2d.png'});
await p.fill('#new-dlg input[name=q]','要実測');A(await p.evaluate(()=>[...document.querySelectorAll('.tpl-list label')].every(l=>l.querySelector('.est.need'))));
// 置いたあと: 図面の説明文と、下の知らせ
const put=(id,nt)=>p.evaluate(([id,nt])=>{closeNewDialog();insertTemplate(id,nt);const s=Object.values(doc.ents).filter(e=>e.type==='text').map(e=>e.str).pop();return[s.split('\n').slice(0,2),s,document.querySelector('#toast').textContent];},[id,nt]);
let r=await put('miwaEPM20',true);A(r[0][1].startsWith('【要実測】'));A(/必ず実物を測ってください/.test(r[1]));A(/要実測/.test(r[2]));
r=await put('artT3830SA',false);A(r[0][1].startsWith('【目安の寸法あり】'));A(/目安の寸法あり/.test(r[2]));
r=await put('caseLA',false);A(!/目安の寸法|要実測/.test(r[1]+r[2]));
await b.close();const c=await chromium.launch();
// 3D の板の一覧と、取付確認の板の説明
const q=await c.newPage({viewport:{width:1300,height:900}});q.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});
await q.goto('http://localhost:8123/cad3d/');await q.waitForFunction(()=>window.cad3d?.SK,null,{timeout:60000});await q.getByText('板を作る').first().click();
A.equal(await q.locator('[data-t=miwaEPM20] i.est.need').count(),1);A.equal(await q.locator('[data-t=esc1] i.est').count(),0);
await q.locator('[data-t=miwaEPM20]').click();await q.waitForTimeout(500);A(/要実測/.test(await q.locator('body').innerText()));
await q.goto('http://localhost:8123/cad3d/fit.html');await q.waitForFunction(()=>window.cad3d?.TPL,null,{timeout:60000});await q.locator('[data-act=tpl]').first().click();await q.locator('.grid').waitFor();await q.locator('[data-t=eal19]').click();await q.waitForTimeout(500);
A((await q.locator('.plate i.est').allInnerTexts()).some(s=>/目安の寸法あり/.test(s)));await q.screenshot({path:'shots/t77-fit.png'});
console.log('ok');await c.close()})().catch(e=>{console.log(e.message,e.stack.split('\n').find(l=>/t77/.test(l)));process.exit(1)})
