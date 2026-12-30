const { chromium } = require('playwright');
(async()=>{ const br=await chromium.launch(); const p=await br.newPage(); await p.goto('http://localhost:8123/cad/'); await p.waitForTimeout(400);
 console.log(JSON.stringify(await p.evaluate(()=>{ doc=newDoc(); const b=addPt(50,0); const l=addLine('O',b); const n=addPt(60,5,{anno:true,follow:'O',fx:60,fy:5}); addText(n,'注記',3); reanalyze(); detachPoint('O'); const a=doc.ents[l].a; const f=PT(n).follow; commit(()=>{PT(a).x+=30;PT(b).x+=30;}); return {付け先が図形の点:f===a, 注記x:PT(n).x}; }))); await br.close(); })();
