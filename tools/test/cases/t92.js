// 2 回目の点検の直し: バックセット違いの錠の数字、同じ形の穴、「A→B」の板、自作エスカの現場名、円筒錠の表
const {chromium}=require('playwright');const A=require('assert');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1280,height:900}});p.setDefaultTimeout(8000);p.on('dialog',d=>d.accept());p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
// 図面に入れた LA（バックセット 38）と DA（38）: 表のバックセット、トロヨケの深さ、デッドの出
const put=(ids)=>p.evaluate((ids)=>{doc=newDoc();ids.forEach((id,i)=>{const t=templateById(id);doc.curLayer=layerByName(t.layer,freeLayerColor()).id;buildTemplate(t,{at:{x:i*600,y:0}})});cleanup();solveAll();reanalyze();renderLayers();return findLocks().map((l)=>({bs:l.q.bs,box:l.q.strike&&l.q.strike.box&&l.q.strike.box[2],out:l.q.bolts.map((v)=>v.out),id:l.t.id}))},ids);
let r=await put(['caseLA@38','caseDA@38']);console.log(JSON.stringify(r));A.deepEqual(r.map((v)=>v.bs),[38,38]);A.equal(r[1].box,18);A.equal(r[1].out[0],17);A.deepEqual(r.map((v)=>v.id),['caseLA','caseDA']);
let t=await p.evaluate(()=>{const [a,b]=findLocks();return {tbl:sideTable(a,b),rows:kokanRows(kokanData(a,{...b,x:a.x,tip:a.tip,y:a.y}),0)}});A(/バックセット<\/th><td>38<\/td><td>38</.test(t.tbl),t.tbl);A(t.rows.some((v)=>v[0]==='枠のトロヨケ'&&/深さ 18/.test(v[1])),JSON.stringify(t.rows));
r=await put(['caseLA','caseDA']);A.deepEqual(r.map((v)=>[v.bs,v.box]),[[64,22],[64,22]]);
// 同じ形の穴は「今の穴のまま」、円筒錠は「先端の穴」
t=await p.evaluate(()=>{const f=(o,obs,n,nbs)=>{kj=kjNew();const O=kjLock(o,obs),N=kjLock(n,nbs);N.y=kjLevel(O,N);return kokanRows(kokanData(O,N),0).filter((v)=>/穴$/.test(v[0])&&!/ケース|丸穴/.test(v[0])).map((v)=>v[2])};const q=(id)=>kjLock(id,templateById(id).lock.bs);
  return {eu:f('caseGEU',templateById('caseGEU').lock.bs,'caseGHLP',templateById('caseGEU').lock.bs),la:f('caseLA',64,'caseAU',76),us:sideTable(q('caseGUS'),q('caseGUH')),mix:sideTable(q('caseLA'),q('caseGUS'))}});console.log(JSON.stringify([t.eu,t.la]));
A(t.eu.includes('今の穴のまま')&&!t.eu.some((v)=>/広げる/.test(v)&&/高さ 0 /.test(v)),t.eu);A(t.la.every((v)=>/に開ける/.test(v)),t.la);A(/先端の穴<\/th><td>丸穴 φ/.test(t.us),t.us);A(/ケースの長さ<\/th><td>129<\/td><td>丸穴 φ/.test(t.mix),t.mix);
// 「A→B」の板は、新しい錠が B のときだけ「そのまま合いそう」
t=await p.evaluate(()=>{const f=(o,obs,n,nbs)=>{kj=kjNew();const O=kjLock(o,obs),N=kjLock(n,nbs);N.y=kjLevel(O,N);return recommendEsc(O,N).filter((v)=>/→/.test(v.t.name)&&/[A-Z]$|用|入り|B\/S64$/.test(v.t.name)).map((v)=>[v.t.name,v.rank,v.care.some((c)=>/用の板/.test(c))])};return {hm:f('caseHM',100,'caseHM',100),au:f('caseHM',100,'caseAU',76),la:f('caseTK5LT',64,'caseLA',64)}});console.log(JSON.stringify(t));
for(const v of t.hm)if(/No\.(39|40)/.test(v[0])){A(v[1]>=2&&v[2],v)}A(t.hm.some((v)=>/No\.39/.test(v[0])));for(const v of t.au)if(/No\.(39|40|41)/.test(v[0]))A(!v[2],v);for(const v of t.la)if(/No\.43/.test(v[0]))A(!v[2],v);for(const v of t.la)if(/No\.44/.test(v[0]))A(v[2],v);
// 錠の交換: 図面の題があっても、自作エスカの現場名は画面で入れたもの
t=await p.evaluate(()=>{doc=newDoc();doc.sheet={fields:{title:'べつの現場'}};kj=kjNew();kj.site='山田ビル 101';kj.esc='own';return [kjOwn().v.ord.site,ownOrd().site]});A.deepEqual(t,['山田ビル 101','べつの現場']);
t=await p.evaluate(()=>{kj=kjNew();kj.esc='own';return kjOwn().v.ord.site});A.equal(t,'');
console.log('ok');await b.close()})().catch(e=>{console.log('FAIL',e.stack);process.exit(1)})
