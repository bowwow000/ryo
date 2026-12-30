const {chromium}=require('playwright');const A=require('assert');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1700,height:1000}});const er=[];p.on('pageerror',e=>er.push(e.message));await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const put=(a,c)=>p.evaluate(([a,c])=>{setTool('select');doc=newDoc();for(const [i,at] of [[a,{x:200,y:100}],[c,{x:650,y:87}]]){const t=templateById(i);doc.curLayer=layerByName(t.layer,freeLayerColor()).id;buildTemplate(t,{at});}cleanup();solveAll();reanalyze();renderLayers();fitView();setTool('place')},[a,c]);
await put('caseGLX','caseLA');
for(const [n,f] of [['上端',l=>0],['下端',l=>1]]){const b1=p.locator('[data-at]',{hasText:`ストライクの${n}で合わせる`});A.equal(await b1.count(),1);await b1.click();await p.waitForTimeout(200);
const r=await p.evaluate((d)=>findLocks().map(l=>{const k=l.q.strike;return l.y+l.q.front.H-k.down-(d?k.H:0)}),n==='下端');A(Math.abs(r[0]-r[1])<1e-6);console.log(n,r);
if(n==='上端')await p.screenshot({path:'shots/r49.png'})}
for(const [a,c] of [['caseAU','caseLH'],['caseLA','caseGLG'],['caseGLX','caseLA']]){await put(a,c);await p.waitForTimeout(200);console.log(a,c,await p.locator('[data-at] b').allInnerTexts())}
A.deepEqual(er,[]);console.log('ok');await b.close()})()
