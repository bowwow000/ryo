const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1500,height:950}});p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});p.on('dialog',d=>d.accept());await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const r=await p.evaluate(()=>{const bad=[];let n=0;
 for(const t of TEMPLATES)for(const old of [0,1]){doc=newDoc();const base=doc.layers[0].id;addLine(addPt(-50,-50),addPt(-20,-50));const l=layerByName('X',5);doc.curLayer=l.id;buildTemplate(t,{at:{x:100,y:100}});doc.curLayer=base;cleanup();
  if(old)for(const q of Object.values(doc.pts))delete q.corner;
  const users=Object.values(doc.pts).filter(q=>q.user&&q.id!=='O').length;
  l.visible=false;const v=ptStates().vis;const shown=Object.values(doc.pts).filter(q=>q.user&&q.id!=='O'&&v.has(q.id)).length;l.visible=true;
  deleteLayer(l.id);const left=Object.keys(doc.pts).length;n++;if(shown||left!==3)bad.push([t.id,old,users,shown,left])}
 return{n,bad}});console.log(JSON.stringify(r));if(r.bad.length)process.exitCode=1;
// 角 R の付いた四角を選んで Delete / 手で置いた点は残る
console.log(await p.evaluate(()=>{doc=newDoc();const t=templateById('miwaEBH9');buildTemplate(t,{at:{x:0,y:0}});const u=addPt(300,300,{user:true,layer:doc.curLayer});cleanup();deleteItems(Object.keys(doc.ents).map(e=>'e:'+e));return JSON.stringify(Object.keys(doc.pts).map(k=>k===u?'手の点':k))}));
await p.evaluate(()=>{doc=newDoc();let x=0;for(const id of ['miwaEBH9','miwaEBH9R','miwaEBH9L','miwaEMA17','miwaEHM17','miwaELA18']){const t=templateById(id);buildTemplate(t,{at:{x,y:0}});x+=t.outline.W+120}cleanup();solveAll();reanalyze();renderLayers();fitView()});await p.waitForTimeout(300);await p.screenshot({path:((process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/r38a.png')});
await p.evaluate(()=>{doc=newDoc();let x=0;for(const id of ['miwaEHM7','miwaEHM10','miwaEHM15','miwaEHM18A','miwaEHK12','miwaEMA011','miwaEPM17','miwaELA2074']){const t=templateById(id);if(!t){console.log('none',id);continue}const w=t.outline.W||t.outline.D;buildTemplate({...t,note:false},{at:{x:x+(t.outline.D?w/2:0),y:t.outline.D?w/2:0}});x+=w+60}cleanup();solveAll();reanalyze();renderLayers();fitView()});await p.waitForTimeout(300);await p.screenshot({path:((process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/r38b.png')});
await b.close()})()
