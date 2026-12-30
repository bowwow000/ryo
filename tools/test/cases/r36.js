const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1500,height:950}});p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
// 前の錠・新しい錠を、先端とハンドル（最後の軸）の高さでそろえて置く
const r=await p.evaluate(()=>{const out={};const put=(a,b)=>{doc=newDoc();for(const [id,at] of [[a,{x:200,y:100}],[b,null]]){const t=templateById(id),A=templateById(a).lock.main.at(-1).y,q=at||{x:200,y:100+A-t.lock.main.at(-1).y};doc.curLayer=layerByName(t.layer,freeLayerColor()).id;buildTemplate(t,{at:q});}cleanup();solveAll();};
for(const [a,b] of [['caseLA','caseAU'],['caseAU','caseLA'],['caseLA','case6AU'],['caseHM','caseLA'],['caseDA','caseALN'],['caseALVJS','caseALVJP']]){put(a,b);const L=findLocks(),t0=performance.now(),z=recommendEsc(L[0],L[1]);out[a+'>'+b+' '+L.map(l=>[l.short,l.x,l.y,l.tip].join(',')).join(' / ')+' '+Math.round(performance.now()-t0)+'ms']=z.slice(0,14).map(r=>r.rank+' '+r.t.name+' at '+[r.at.x,r.at.y].map(v=>v.toFixed(1))+' '+[...r.todo,...r.care].join('・'))}
put('caseLA','caseAU');renderLayers();reanalyze();fitView();return out});console.log(JSON.stringify(r,null,1));
await p.click('text=おすすめエスカ');await p.waitForTimeout(300);await p.screenshot({path:((process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/r36a.png')});
await p.click('#tidy-opts [data-p="1,0"]');await p.waitForTimeout(300);await p.screenshot({path:((process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/r36b.png')});
await p.click('#tidy-opts .go');await p.waitForTimeout(300);console.log(await p.evaluate(()=>[doc.layers.map(l=>l.name),sel.size,tool&&tool.name]));await p.screenshot({path:((process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/r36c.png')});
await p.keyboard.press('Control+z');console.log(await p.evaluate(()=>doc.layers.length));
await p.evaluate(()=>{doc=newDoc();redraw()});await p.click('text=おすすめエスカ');console.log(await p.evaluate(()=>[!!document.querySelector('.rec'),document.querySelector('#toast')?.innerText]));
await b.close()})()
