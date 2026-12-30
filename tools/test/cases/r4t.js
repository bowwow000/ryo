const {chromium}=require('playwright');const A=require('assert');const fs=require('fs');const D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:1280,height:860},deviceScaleFactor:2}),p=await c.newPage();p.setDefaultTimeout(6000);p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});
const go=async()=>{await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400)};await go();
const draw=()=>p.evaluate(()=>{doc=newDoc();ensureLayers();rebuildSheet({size:'A3',scale:2,fields:{title:'色の印刷',name:'LA → AU',date:'',author:'',company:'',number:''}});for(const [id,at] of [['caseLA',{x:120,y:180}],['caseAU',{x:420,y:150}]]){const t=templateById(id);doc.curLayer=layerByName(t.layer,freeLayerColor()).id;buildTemplate(t,{at})}cleanup();solveAll();renderLayers();reanalyze();fitView()});await draw();
const cols=(sel)=>p.evaluate((s)=>{const m={};for(const e of document.querySelectorAll(s+' svg *'))for(const k of ['stroke','fill']){const v=e.getAttribute(k);if(v&&v!=='none')m[v]=(m[v]||0)+1}return m},sel);
const lay=await p.evaluate(()=>doc.layers.map(l=>[l.name,aciHex(l.aci)]));console.log(JSON.stringify(lay));const [la,au]=lay.filter(l=>/ケース/.test(l[0])).map(l=>l[1]);A(la!==au);
// 初期値は黒だけ、寸法の欄は使えない
await p.keyboard.press('Control+p');let m=await cols('.pv');A.deepEqual(Object.keys(m),['#000']);A(await p.isDisabled('[name=dims]'));A(await p.isHidden('form.print .col'));await p.screenshot({path:D+'pr1.png'});
// 色つき（寸法は黒）→ 寸法も色
await p.check('[name=ink][value="1"]');m=await cols('.pv');console.log(m);A(m[la]&&m[au]&&m['#000']);A(!m['#868e96']);const n1=m[la];
await p.check('[name=dims]');m=await cols('.pv');console.log(m);A(m[la]>n1);await p.screenshot({path:D+'pr2.png'});
// 印刷: iframe の中身も同じ色。画面で色を切っていても印刷は選んだ色
await p.evaluate(()=>{settings.layerColor=false;window.__n=0;const o=document.body.appendChild.bind(document.body);document.body.appendChild=(e)=>{const r=o(e);if(e.id==='print-frame'){const w=e.contentWindow;setTimeout(()=>{w.print=()=>{window.__n++}},0)}return r}});
await p.click('form.print .ok');await p.waitForTimeout(300);A.equal(await p.locator('#new-dlg').count(),0);A.equal(await p.evaluate(()=>window.__n),1);
const html=await p.evaluate(()=>'<!DOCTYPE html>'+document.getElementById('print-frame').contentDocument.documentElement.outerHTML);A(html.includes(la)&&html.includes(au));const q=await c.newPage();await q.setContent(html);await q.pdf({path:D+'pr.pdf',preferCSSPageSize:true});await q.close();
// 覚えている・読み直しても残る。黒に戻すと全部黒
await go();await draw();await p.evaluate(()=>printDialog());A(await p.isChecked('[name=ink][value="1"]'));A(await p.isChecked('[name=dims]'));await p.check('[name=ink][value=""]');m=await cols('.pv');A.deepEqual(Object.keys(m),['#000']);
await p.keyboard.press('Escape');A.equal(await p.locator('#new-dlg').count(),0);await p.evaluate(()=>printDialog());A(await p.isChecked('[name=ink][value="1"]'),'やめたら変えない');await p.keyboard.press('Escape');
// 図枠の色を変えたら、その色で出る。隠したレイヤーは出ない
A(await p.evaluate(()=>{const f=doc.layers.find(l=>l.frame);f.aci=1;const s=buildPrintSVG(printLayout(),{on:true});f.aci=8;return s.includes('#e03131')}));
A(!await p.evaluate((h)=>{const f=doc.layers.find(l=>/AU/.test(l.name));f.visible=false;const s=buildPrintSVG(printLayout(),{on:true,dims:true});f.visible=true;return s.includes(h)},au));
// 塗りつぶしハッチも色
A(await p.evaluate(()=>{const f=doc.layers.find(l=>/LA/.test(l.name));doc.curLayer=f.id;const q=[[0,0],[9,0],[9,9],[0,9]].map(([x,y])=>addPt(x,y)),ls=q.map((v,i)=>addLine(v,q[(i+1)%4]));addHatch([ls.map(e=>({e,r:0}))],'solid',45,2);return buildPrintSVG(printLayout(),{on:true}).includes(`fill="${aciHex(f.aci)}" fill-opacity`)}));
await p.setViewportSize({width:390,height:780});await p.evaluate(()=>printDialog());await p.waitForTimeout(200);const bx=await p.locator('form.print').boundingBox();A(bx.x>=0&&bx.x+bx.width<=390&&bx.y>=0&&bx.y+bx.height<=780);await p.screenshot({path:D+'pr3.png'});
console.log('OK');await b.close()})().catch(e=>{console.log('FAIL',e.stack);process.exit(1)})
