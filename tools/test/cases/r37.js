const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:390,height:800}});p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
console.log(JSON.stringify(await p.evaluate(()=>{const f=()=>findLocks().map(l=>[l.short,+l.x.toFixed(2),+l.y.toFixed(2),+l.tip.toFixed(2)].join(',')),o={};insertTemplate('caseLA',false);insertTemplate('caseAU',false);insertTemplate('caseLA',false);o.ins=f();
 // バックセットを変える
 const bs=Object.values(doc.cons).find(c=>c.type==='hdist'&&!c.ref&&Math.abs((c.v??c.val??c.value)-76)<.01);o.key=bs&&Object.keys(bs);const k=bs&&['v','val','value'].find(k=>k in bs);if(k){bs[k]=100;solveAll();}o.bs=f();
 // 左右反転（先端が右）
 for(const id in doc.pts)if(id!=='O')doc.pts[id].x=1000-doc.pts[id].x;o.mir=f();const L=findLocks();o.n=recommendEsc(L[0],L[2]).length;return o})));
await p.evaluate(()=>{doc=newDoc();insertTemplate('caseLA',false);insertTemplate('caseAU',false);insertTemplate('caseLA',false);sel.clear();setTool('recommend')});await p.waitForTimeout(300);await p.screenshot({path:((process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/r37.png')});console.log(await p.evaluate(()=>[...document.querySelectorAll('[data-pair] option')].map(o=>o.innerText)));await b.close()})()
