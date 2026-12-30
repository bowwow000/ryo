const {chromium}=require('playwright');const A=require('assert');const D=((process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1600,height:950}});p.setDefaultTimeout(5000);p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const setup=(x,y,o)=>p.evaluate(([x,y,o])=>{sideOn=false;lockPair=null;doc=newDoc();for(const [id,at] of [[x,o?null:{x:0,y:0}],[y,{x:500,y:30}]]){const t=templateById(id);doc.curLayer=layerByName(t.layer,freeLayerColor()).id;buildTemplate(t,at?{at}:{});}cleanup();solveAll();renderLayers();reanalyze();fitView();setTool('place')},[x,y,o]);
const st=()=>p.evaluate(()=>{const L=findLocks().map(lockSplit);return L.map(s=>({y:s.l.y,tip:s.l.tip,box:s.box,at:s.at}))});
const flat=s=>s.flatMap(l=>Object.entries(l.box).map(([n,b])=>[n,...b]));
for(const [x,y,o] of [['caseLA','caseAU',0],['caseLA','caseLH',1],['caseDA','caseGLX',0],['caseALVJS','caseTK5LT',0],['caseHM','caseALN',0],['caseGLG','caseGEU',0]]){
 await setup(x,y,o);await p.click('[data-side="1"]');await p.waitForTimeout(150);let s=await st();const parts=flat(s);A.equal(s.length,2);
 for(let i=0;i<parts.length;i++)for(let j=i+1;j<parts.length;j++)A(parts[i][2]<parts[j][1]+.01||parts[j][2]<parts[i][1]+.01,JSON.stringify([x,y,parts[i],parts[j]]));
 A.equal(parts.length,6,x+y);A(await p.$eval('[data-side="1"]',e=>e.classList.contains('on')));
 if(y==='caseAU'){console.log(await p.innerText('.side-tbl'));await p.screenshot({path:D+'s1.png'});const y0=s[1].y;
  await p.click('.nudge [data-up="1"]');A(Math.abs((await st())[1].y-y0-1)<1e-4);
  await p.click('.rec-list button >> nth=1');s=await st();A(flat(s).length===6);A(/いまの位置/.test(await p.innerText('.rec-list button >> nth=1')));
  await p.click('[data-part=front]');await p.waitForTimeout(150);s=await st();A(Math.abs(s[0].at.front-s[1].at.front)<1e-4&&Math.abs(s[0].at.strike-s[1].at.strike)>20&&Math.abs(s[0].tip-s[1].tip)>20);await p.screenshot({path:D+'s2.png'});
  await p.click('[data-part=front]');
  const yy=(await st())[1].y;await p.click('[data-side=""]');await p.waitForTimeout(150);s=await st();A(Math.abs(s[0].tip-s[1].tip)<1e-4&&Math.abs(s[0].at.front-s[1].at.front)<1e-4&&Math.abs(s[0].at.strike-s[1].at.strike)<1e-4&&Math.abs(s[1].y-yy)<1e-4);await p.screenshot({path:D+'s3.png'});
  await p.click('[data-side="1"]');await p.evaluate(()=>undo());await p.waitForTimeout(100);s=await st();A(Math.abs(s[0].tip-s[1].tip)<1e-4);A(await p.$eval('[data-side=""]',e=>e.classList.contains('on')),'元に戻したら重ねるに戻る');
  await p.click('[data-side="1"]');await p.click('.next');await p.waitForTimeout(300);s=await st();A(Math.abs(s[0].tip-s[1].tip)<1e-4);A.equal(await p.evaluate(()=>tool.name),'recommend');}
 const d=await p.evaluate(()=>{const c=JSON.stringify(doc.cons);reanalyze();return [analysis.redundant,analysis.dof]});console.log(x,y,d);}
// 左右逆の錠どうしも並べられる
await setup('caseLA','caseAU',0);await p.setViewportSize({width:390,height:780});await p.waitForTimeout(150);await p.evaluate(()=>setTool('place'));await p.click('[data-side="1"]');await p.waitForTimeout(150);await p.screenshot({path:D+'s4.png'});await b.close()})()
