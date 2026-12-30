// キレイ → 錠ごとに 1 レイヤー → そのまま おすすめ配置
const {chromium}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch(),er=[];
const mk=async(v={width:1500,height:900})=>{const p=await b.newPage({viewport:v});p.on('pageerror',e=>er.push(e.message));p.setDefaultTimeout(8000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(300);
// 取り込んだ図面のように: 拘束なし・ふつうのレイヤー名。list = [錠, x, 頭, 左右反転]
p.put=(list)=>p.evaluate(list=>{doc=newDoc();for(const [id,x,pre,mir] of list){const keep=new Set(Object.keys(doc.ents)),lay=doc.layers.map(l=>l.id);insertTemplate(id);const nw=Object.values(doc.ents).filter(e=>!keep.has(e.id));doc.cons={};const P=new Set(nw.flatMap(entPts));const X=[...P].map(PT);const m=Math.min(...X.map(q=>q.x));for(const q of X){q.x=x+(mir?-1:1)*(q.x-m);q.y+=300}
if(mir)for(const e of nw)if(e.type==='arc')[e.a,e.b]=[e.b,e.a];
for(const e of nw)if(e.type==='text'||e.cons)delete doc.ents[e.id];const L=layerByName(pre+'AM_0',pre?1:3),L2=layerByName(pre+'AM_3',2);nw.forEach((e,i)=>{if(doc.ents[e.id])e.layer=(i%3?L:L2).id});doc.layers=doc.layers.filter(l=>lay.includes(l.id)||/AM_/.test(l.name));
doc.curLayer=L2.id;const y=150,a=addPt(x+(mir?-60:60),y),c=addPt(a?PT(a).x+90:0,y),d=addPt(PT(c).x,y+40),f=addPt(PT(a).x,y+40);[[a,c],[c,d],[d,f],[f,a]].forEach(([s,t])=>addLine(s,t))}doc.curLayer=doc.layers[0].id;cleanup();setTool('select');sel.clear();renderLayers();reanalyze();undoStack.length=0;fitView();setTool('tidy')},list);
p.st=()=>p.evaluate(()=>({l:findLocks().map(l=>[l.layer,l.q.bs,Object.keys(lockSplit(l).at).sort().join()]),vis:doc.layers.filter(l=>l.visible!==false&&Object.values(doc.ents).some(e=>e.layer===l.id)).map(l=>l.name),rest:Object.values(doc.ents).filter(e=>entLayer(e).name==='整理_ほかの図').length}));p.go=()=>p.click('#tidy-opts .go');return p};
const LA='MIWA LA ケース (自作)',AU='MIWA AU ケース (自作)',all='case,front,strike';
await Promise.all([(async()=>{const p=await mk();   // 重ねるで読み込んだ 2 つ
await p.put([['caseLA',100,''],['caseAU',650,'AU:']]);A.deepEqual(await p.$$eval('[data-kind]',l=>l.map(x=>x.selectedOptions[0].text)),['MIWA LA ケース','MIWA AU ケース']);await p.screenshot({path:D+'r6i1.png'});await p.go();let s=await p.st();A.deepEqual(s.l,[[LA,64,all],[AU,76,all]]);A.deepEqual(s.vis,[LA,AU]);await p.keyboard.press('Control+z');let u=await p.st();A.equal(u.l.length,0,'1 回で元に戻る');A.equal(u.rest,0);await p.keyboard.press('Control+y');await p.evaluate(()=>{setTool('select');setTool('tidy')});A.equal((await p.st()).l.length,2);A.equal(s.rest,8);A.match(await p.innerText('#toast'),/まとめました.*おすすめ配置/);
await p.click('#tidy-opts .toplace');await p.locator('[data-at="0"]').click();await p.waitForTimeout(150);const q=await p.evaluate(()=>{const[a,b]=findLocks(),A=lockSplit(a).at,B=lockSplit(b).at;return['case','front','strike'].map(k=>+(A[k]-B[k]).toFixed(3))});A.deepEqual(q,[0,0,0]);await p.screenshot({path:D+'r6i2.png'});await p.locator('[data-side="1"]').click();await p.waitForTimeout(150);A.match(await p.innerText('#tidy-opts'),/バックセット\s+64\s+76/);await p.evaluate(()=>{setTool('select');setTool('compare')});A.deepEqual(await p.$$eval('#tidy-opts [data-g=a] option',l=>l.map(x=>x.text)),[LA,AU]);
})(),
(async()=>{const p=await mk();   // 同じレイヤーに横並び・向きが逆
await p.put([['caseLA',100,''],['caseAU',650,'']]);await p.go();A.deepEqual((await p.st()).l,[[LA,64,all],[AU,76,all]]);
await p.put([['caseLA',900,'',true],['caseAU',1500,'',true]]);await p.go();const s=await p.st();A.deepEqual(s.l.map(x=>x[0]).sort(),[AU,LA].sort());A(s.l.every(x=>x[2]===all),JSON.stringify(s.l));
// 選び直し・しない・出したまま
await p.put([['caseLA',100,''],['caseAU',650,'B:']]);await p.selectOption('[data-kind="0"]',{label:'GOAL LG ケース'});await p.selectOption('[data-kind="1"]','');await p.click('[data-rest]');await p.screenshot({path:D+'r6i3.png'});await p.go();let t=await p.st();A.deepEqual(t.l.map(x=>x[0]),['GOAL LG ケース (自作)']);A.equal(t.rest,0);A(t.vis.includes('B:AM_0'));
// もう一度開くと、残りの方だけが候補
A.equal(await p.locator('[data-kind]').count(),1);
await p.put([['caseLA',100,'']]);await p.click('[data-lock]');await p.go();A.equal((await p.st()).l.length,0,'外せば今までどおり')})(),
(async()=>{const p=await mk();   // 1 つだけ整理 → テンプレを足す / 2 つ目が同じ錠 / 錠でない図 / くっついた点
await p.put([['caseLA',100,'']]);await p.evaluate(()=>{const e=Object.values(doc.ents).find(e=>e.type==='line');const o={...PT(e.a)};for(const i in doc.pts)if(i!=='O'){doc.pts[i].x-=o.x;doc.pts[i].y-=o.y}mergePts('O',e.a);doc.curLayer=doc.layers[0].id;const q=addPt(-50,-50);addLine(e.b,q);setTool('tidy')});await p.go();let s=await p.st();A.deepEqual(s.l,[[LA,64,all]]);A.equal(await p.locator('.toplace').count(),0);
A.equal(await p.evaluate(()=>{const l=findLocks()[0],p=lockSplit(l).pts;return p.has('O')||Object.values(doc.ents).some(e=>e.layer!==l.id&&entPts(e).some(x=>p.has(x)))}),false,'切り離す');
await p.evaluate(()=>{setTool('select');insertTemplate('caseAU');setTool('place')});await p.locator('[data-at="0"]').click();A.match(await p.innerText('#toast'),/重ねました/);
await p.put([['caseLA',100,''],['caseLA',700,'']]);await p.go();s=await p.st();A.deepEqual(s.l.map(x=>x[0]),[LA,'MIWA LA ケース (自作 2)']);
await p.evaluate(()=>{doc=newDoc();const q=[[0,0],[60,0],[60,240],[0,240]].map(([x,y])=>addPt(x,y));q.forEach((a,i)=>addLine(a,q[(i+1)%4]));addCircle(addPt(30,180),19);addCircle(addPt(30,100),7.5);setTool('tidy')});A.equal(await p.locator('[data-lock]').count(),0,'エスカは錠にしない')})(),
(async()=>{const p=await mk({width:390,height:780});await p.put([['caseLA',100,''],['caseAU',650,'AU:']]);await p.screenshot({path:D+'r6i4.png'});A(await p.evaluate(()=>{const r=document.querySelector('#tidy-opts');return r.scrollWidth<=r.clientWidth+1&&r.getBoundingClientRect().right<=innerWidth}));await p.go();A.equal((await p.st()).l.length,2)})()]);
A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.error('NG',e.message,e.stack.split('\n').find(l=>/r6i/.test(l)));process.exit(1)});
