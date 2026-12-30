const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1500,height:950}});p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const r=await p.evaluate(()=>CASE_TPL.map(t=>{insertTemplate(t.id,true);return [t.id,Object.values(doc.ents).filter(e=>e.type==='text').map(e=>e.text??e.s??JSON.stringify(e))]}));
for(const[i,x]of r){console.log(i,x.length);if(/TK5|ALV/.test(i))console.log(x[0]);if(x.length!==1)process.exitCode=1}
await p.evaluate(()=>{insertTemplate('caseALVJS',true);fitView()});await p.waitForTimeout(300);await p.screenshot({path:((process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/r35.png')});await b.close()})()
