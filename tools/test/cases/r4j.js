const {chromium}=require('playwright');const A=require('assert');const D=((process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1400,height:900}});p.setDefaultTimeout(5000);let ans=true,msg='';p.on('dialog',d=>{msg=d.message();ans?d.accept():d.dismiss()});p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
await p.evaluate(()=>{doc=newDoc();for(const [id,at] of [['caseLA',null],['caseAU',{x:300,y:0}],['caseDA',{x:600,y:0}]]){const t=templateById(id);doc.curLayer=layerByName(t.layer,freeLayerColor()).id;buildTemplate(t,at?{at}:{});}doc.curLayer=doc.layers[0].id;cleanup();solveAll();renderLayers();reanalyze();fitView()});
const box=()=>p.evaluate(()=>Object.fromEntries(doc.layers.slice(1).map(l=>{const q=Object.values(doc.ents).filter(e=>e.layer===l.id).flatMap(entPts).map(PT);return [l.name.split(' ')[1],[Math.min(...q.map(v=>v.x)),Math.min(...q.map(v=>v.y)),Math.max(...q.map(v=>v.x))]]})));
const pick=i=>p.click(`.lay-row:nth-child(${i}) .lay-pick`);const n=()=>p.evaluate(()=>[laySel.size,sel.size,doc.layers.length,Object.keys(doc.ents).length]);
A(await p.isHidden('#lay-sel'));await pick(2);await pick(3);A.equal((await n())[0],2);A(/2 レイヤーを選択中/.test(await p.textContent('#lay-sel')));await p.waitForTimeout(100);await p.screenshot({path:D+'ly1.png'});
// 移動: 選んだ 2 つだけが同じだけ動く（原点にくっついた LA も）
const a=await box();await p.click('[data-l=move]');A.equal(await p.evaluate(()=>tool.name),'move');
const at=async(x,y)=>{const s=await p.evaluate(([x,y])=>{const s=toS({x,y}),r=cv.getBoundingClientRect();return [r.left+s.x,r.top+s.y]},[x,y]);await p.mouse.move(...s);await p.mouse.down();await p.mouse.up()};
await at(150,-150);await at(190,-120);const z=await box();const dd=k=>z[k].map((v,i)=>+(v-a[k][i]).toFixed(3));console.log(dd('LA'),dd('AU'),dd('DA'));A.deepEqual(dd('LA'),dd('AU'));A(Math.abs(dd('LA')[0]-40)<3&&Math.abs(dd('LA')[1]-30)<3);A(dd('DA').every(v=>v===0));
A.equal(await p.evaluate(()=>{reanalyze();return analysis.redundant}),0);await p.keyboard.press('Control+z');const u=await box();for(const k in u)u[k].forEach((v,i)=>A(Math.abs(v-a[k][i])<1e-6));
// 行を Ctrl / Shift で
await p.click('[data-l=none]');A(await p.isHidden('#lay-sel'));await p.click('.lay-row:nth-child(2) .lay-name',{modifiers:['Control']});await p.click('.lay-row:nth-child(4) .lay-name',{modifiers:['Shift']});A.equal((await n())[0],3);A.equal(await p.evaluate(()=>doc.curLayer===doc.layers[0].id),true);
// 隠す・表示
A(!await p.$('[data-l=hide]'));A.equal(await p.locator('.ls-act.four button').count(),4);await p.evaluate(()=>commit(()=>{for(const l of doc.layers)if(l.id!==doc.curLayer)l.visible=false}));await p.click('[data-l=move]');A(/隠れている/.test(await p.textContent('#toast')));await p.evaluate(()=>commit(()=>{for(const l of doc.layers)l.visible=true}));
// 別レイヤーへ
const k0=await n();A(!await p.$('[data-l=into]'));await p.evaluate(()=>{laySelReset();sel.clear();renderLayers()});
// 削除: 確認 → 点も残らない → 元に戻せる
await pick(2);await pick(3);ans=false;await p.click('[data-l=del]');A.equal((await n())[2],4);console.log(msg);ans=true;await p.click('[data-l=del]');const e=await p.evaluate(()=>[doc.layers.length,Object.values(doc.ents).every(e=>layerById(e.layer).name.includes('DA')),Object.values(doc.pts).some(q=>q.user&&!layerById(userPtLayers().get(q.id)).name.includes('DA'))]);A.deepEqual(e,[2,true,false]);await p.evaluate(()=>undo());A.deepEqual((await n()).slice(2),k0.slice(2));
// 全部削除しても、空のレイヤーが 1 つ残る。1 つだけの削除は前と同じ
await pick(2);await p.click('[data-l=all]');await p.click('[data-l=del]');A.deepEqual(await p.evaluate(()=>[doc.layers.length,Object.keys(doc.ents).length,!!layerById(doc.curLayer)]),[1,0,true]);await p.evaluate(()=>undo());
await p.click('.lay-row:nth-child(2) .lay-menu');await p.click('#pop-menu .danger');A.equal((await n())[2],3);await p.evaluate(()=>undo());
await pick(2);await p.click('.tab-add');await p.waitForTimeout(150);await p.keyboard.press('Escape');console.log(await n());
await p.setViewportSize({width:390,height:780});await p.evaluate(()=>{const s=(n)=>{doc.layers.push({id:'Z'+n,name:n,aci:5,visible:true,locked:false})};s('MIWA LA ケース');s('MIWA AU ケース');laySel=new Set(['ZMIWA LA ケース']);renderLayers()});await p.waitForTimeout(100);await p.screenshot({path:D+'ly2.png'});await b.close()})()
