const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1300,height:900}});p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
await p.evaluate(()=>insertTemplate('case6AU',true));await p.waitForTimeout(300);
console.log(await p.evaluate(()=>JSON.stringify(Object.values(doc.ents).filter(e=>e.type==='circle').map(e=>[+(PT(e.c).x).toFixed(1),+PT(e.c).y.toFixed(1),e.r*2]))+' red '+(analysis.redundant||0)));
await p.screenshot({path:((process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/r39.png')});await b.close()})()
