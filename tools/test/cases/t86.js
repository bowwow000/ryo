// おすすめ配置の「元穴の見える所をハッチで図面に入れる」: 重なったまま向きを変えたとき・開き直したときも、すぐ入る
const {chromium}=require('playwright');const A=require('assert');const D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1500,height:950}});p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const n=()=>p.evaluate(()=>{const l=doc.layers.find(l=>l.name===SEEN_LAYER);return l?Object.values(doc.ents).filter(e=>e.layer===l.id&&e.type==='hatch').length:0});
await p.evaluate(()=>{doc=newDoc();for(const [id,x] of [['caseLA',0],['caseAU',600]]){const t=templateById(id);doc.curLayer=layerByName(t.layer,freeLayerColor()).id;buildTemplate(t,{at:{x,y:0}})}doc.curLayer=doc.layers[0].id;cleanup();solveAll();settings.dims=false;reanalyze();renderLayers();fitView();window.s0=JSON.stringify(doc.ents);setTool('place')});
// LA → AU を重ねる → 向きを AU → LA に変えたら、その場でハッチが出る。戻せば消える
await p.click('#tidy-opts [data-at="0"]');A.equal(await n(),0);await p.click('#tidy-opts [data-p="1,0"]');const k=await n();console.log('向きを変えたあと',k);A(k>0);await p.waitForTimeout(100);await p.screenshot({path:D+'t86.png'});
await p.click('#tidy-opts [data-p="0,1"]');A.equal(await n(),0);await p.click('#tidy-opts [data-p="1,0"]');A.equal(await n(),k);
await p.click('#tidy-opts .hat input');A.equal(await n(),0);await p.click('#tidy-opts .hat input');A.equal(await n(),k);
// 決めて残る。ハッチを消して開き直すと、また出る。何もせず閉じれば開く前のまま
await p.click('#tidy-opts .go');A.equal(await n(),k);await p.evaluate(()=>{commit(()=>placeHatch(findLocks()[0],findLocks()[1],0,false));setTool('place')});A.equal(await n(),k);await p.click('#tidy-opts .cancel');A.equal(await n(),0);
// 元に戻すで、向きを変える前へ
await p.evaluate(()=>setTool('place'));A.equal(await n(),k);await p.keyboard.press('Control+z');A.equal(await n(),0);
await b.close()})().catch(e=>{console.log('FAIL',e.stack);process.exit(1)})
