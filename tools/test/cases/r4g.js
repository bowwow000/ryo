const {chromium}=require('playwright');const A=require('assert');const D=((process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/');(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:2100,height:800}}),p=await c.newPage();p.setDefaultTimeout(5000);p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const n=()=>p.evaluate(()=>({over:document.querySelector('#ribbon').scrollWidth-document.querySelector('#ribbon').clientWidth,g:Object.fromEntries([...document.querySelectorAll('.rgroup')].map(g=>[g.dataset.group,[...g.querySelectorAll('.rbtn:not(.off)')].map(b=>b.dataset.id)]))}));
const len=s=>Object.entries(s.g).map(([k,v])=>k+v.length).join(' '),size=async(w,h=800)=>{await p.setViewportSize({width:w,height:h});await p.waitForTimeout(120);const s=await n();console.log(w,s.over,len(s));return s};
let s=await size(2450);A(s.over<=0&&s.g['作成'].length===8&&s.g['重ね合わせ'].length===6&&!await p.$('.rgroup.more'));
for(const w of [1500,1366,1200,1000,900]){s=await size(w);A(s.over<=0,'はみ出し '+w);A(await p.$('.rgroup.more'));A(['ファイル','作成','修正','重ね合わせ'].every(k=>s.g[k].length>=(w<=1000&&k==='重ね合わせ'?2:3)||w<1000));if([1366,1000].includes(w))await p.screenshot({path:D+'rb'+w+'.png',clip:{x:0,y:0,width:w,height:140}})}
s=await size(1000);const lab=t=>`.rgroup[data-group="${t}"] .rlabel`;
A(!s.g['作成'].includes('hatch'));await p.click(lab('作成'));A.equal(await p.$$eval('#rib-menu .rm-item',l=>l.length),8);await p.screenshot({path:D+'rb-menu.png',clip:{x:0,y:0,width:1000,height:480}});
await p.click('[data-run=hatch]');A.equal(await p.evaluate(()=>tool.name),'hatch');A(!await p.$('#rib-menu'));A(await p.$eval(lab('作成'),e=>e.classList.contains('has-active')));await p.keyboard.press('Escape');A(!await p.$eval(lab('作成'),e=>e.classList.contains('has-active')));
// 固定
await p.click(lab('作成'));await p.click('[data-pin=hatch]');A(await p.$('#rib-menu'));s=await n();A(s.g['作成'].includes('hatch'));A(s.over<=0);await p.keyboard.press('Escape');A(!await p.$('#rib-menu'));
await p.click(lab('修正'));await p.check('#rib-menu .rm-all input');s=await n();A.equal(s.g['修正'].length,6);console.log('修正を固定',s.over,len(s));await p.click(lab('修正'));A(!await p.$('#rib-menu'));
await p.reload();await p.waitForTimeout(400);s=await n();A(s.g['作成'].includes('hatch')&&s.g['修正'].length===6,'読み直しても残る');
await p.click(lab('修正'));await p.uncheck('#rib-menu .rm-all input');await p.mouse.click(500,600);A(!await p.$('#rib-menu'));A((await n()).g['修正'].length<6);
await p.click(lab('作成'));await p.click('[data-pin=hatch]');await p.keyboard.press('Escape');A(!(await n()).g['作成'].includes('hatch'));
s=await size(390,780);A(s.over<=0);await p.screenshot({path:D+'rb390.png'});await p.click(lab('重ね合わせ'));await p.waitForTimeout(80);await p.screenshot({path:D+'rb390m.png'});A(await p.$eval('#rib-menu',m=>{const r=m.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight}));await p.keyboard.press('Escape');
s=await size(2450);A.equal(s.g['作成'].length,8);
// 3D のスケッチ
await p.setViewportSize({width:800,height:600});await p.goto('http://localhost:8123/cad/?embed=1');await p.waitForTimeout(400);s=await n();console.log('embed',s.over,len(s));A(s.over<=0);await b.close()})()
