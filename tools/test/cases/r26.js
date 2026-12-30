const { chromium } = require('playwright'); (async()=>{ const br=await chromium.launch(); const p=await (await br.newContext({viewport:{width:1500,height:900}})).newPage(); p.on('pageerror',e=>console.log('E',e.message)); await p.goto('http://localhost:8123/cad/'); await p.waitForTimeout(300);
 const st=()=>p.evaluate(()=>doc.layers.map(l=>l.name.slice(0,14)+'='+l.aci).join(' | ')+' 重複なし:'+(new Set(doc.layers.map(l=>aciHex(l.aci))).size===doc.layers.length));
 await p.evaluate(()=>{for(const i of ['case6AU','caseLA','caseDA','eal19'])insertTemplate(i,false);}); console.log(await st());
 await p.evaluate(()=>{sel.clear();fitView();}); await p.waitForTimeout(3300); await p.screenshot({path:((process.env.LSC_WORK||'/tmp/lsc-test')+'/eal/col.png')});
 for(let i=0;i<6;i++){ await p.evaluate(()=>addLayer()); await p.waitForTimeout(60); await p.keyboard.press('Enter'); } console.log(await st());
 await p.evaluate(()=>insertTemplate('caseLA',true)); console.log('新しい図面',await st()); await br.close(); })().catch(e=>{console.log('FAIL',e.message.slice(0,400));process.exit(1)});
