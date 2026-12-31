// 3 回目の点検の直し: 切り欠き図（扉厚が空・片側だけの穴・LA のバックセット 31・大きい穴に入る穴・上のケースの跡）、3D へ渡す四角い穴、印刷の範囲、DXF の曲線・用紙の側・文字の記号、オフセットの行きすぎ、新規作成
const {chromium}=require('playwright');const A=require('assert');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1280,height:900}});p.setDefaultTimeout(8000);let asked=0;p.on('dialog',d=>{asked++;d.accept()});p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const run=(o,n,T=40)=>p.evaluate(([o,n,T])=>{kj=kjNew();const bs=(v)=>v[1]||templateById(v[0]).lock.bs,O=kjLock(o[0],bs(o)),N=kjLock(n[0],bs(n));N.y=kjLevel(O,N);const D=kokanData(O,N);return {rows:kokanRows(D,0).map((v)=>v.slice(0,3)),cares:kokanCares(D,{T,gap:0}),svg:cutPaper(O,N,{T,W:900,gap:0}).svg}},[o,n,T]);
// 扉の厚みが空でも紙が出て、前に作った錠の図が残らない
await run(['caseLA'],['caseAU']);let r=await run(['caseDA'],['caseLH'],null);A(!/先端から見た図|扉厚/.test(r.svg));A(!/ケース 25</.test(r.svg));
// 「2-φ8（室内側）」は小穴だけが片側で、φ30 は貫通
r=await run(['caseAU'],['caseALVJS']);A(r.rows.some((v)=>v[1]==='φ30・2-φ8（間隔 60。室内側だけ・扉の中心まで）'),JSON.stringify(r.rows));A(r.rows.some((v)=>v[1]==='φ20（室内側だけ・扉の中心まで）'));
r=await run(['caseAU'],['caseALVJP']);A(r.rows.some((v)=>/半円 R15/.test(v[1])));A(/A15 15 0 0 1/.test(r.svg));
// LA のバックセット 31: 2-φ8 は縦（上 35・下 25）、トロヨケは 18
r=await run(['caseDA',31],['caseLA',31]);A(r.rows.some((v)=>v[1]==='φ15・2-φ8（縦に、芯の上 35、下 25）'),JSON.stringify(r.rows));A(r.rows.some((v)=>v[0]==='枠のトロヨケ'&&/深さ 18/.test(v[1])));
r=await p.evaluate(()=>['31','38','51','64'].map((v)=>{const t=templateById('caseLA@'+v);doc=newDoc();doc.curLayer=layerByName(t.layer).id;buildTemplate(t,{at:{x:0,y:0}});solveAll();cleanup();reanalyze();const at=Object.values(doc.ents).filter((e)=>e.type==='circle'&&Math.abs(e.r-4)<1e-6).map((e)=>[PT(e.c).x-+v,PT(e.c).y-43.5].map((n)=>Math.round(n))).filter((c)=>Math.abs(c[0])<20).sort((a,b)=>a[1]-b[1]||a[0]-b[0]);return [t.lock.strike.box[2],analysis.dof,at,findLocks().map((l)=>[l.q.bs,!!l.q.seatPill])]}));console.log(JSON.stringify(r));
A.deepEqual(r.map((v)=>v[0]),[18,18,22,22]);A.deepEqual(r[0][2],[[0,-25],[0,35]]);A.deepEqual(r[1][2],[[-17,0],[17,0]]);A(r.every((v)=>v[1]===r[3][1]),'自由度');A.deepEqual(r[0][3],[[31,true]]);A.deepEqual(r[3][3],[[64,false]]);
r=await p.evaluate(()=>{kj=kjNew();const o=kjLock('caseDA',31),n=kjLock('caseLA',31);n.y=kjLevel(o,n);const v=ownAuto(o,n);v.midY=0;const t=ownTemplate(v,o,n),y=v.ay;return [escNone(o,n)&&1,t.features.filter((f)=>f.d===8).map((f)=>+(f.y-y).toFixed(2)),ownSeats(n,v).every((s)=>s.r===15)]});A.deepEqual(r,[1,[35,-25],true]);
// 前の大きい穴の中に入る穴は、加工なし
r=await run(['caseGUH'],['caseLA']);A(r.rows.some((v)=>v[0]==='ハンドルの穴'&&v[2]==='今の穴 φ54 の中に入る'),JSON.stringify(r.rows));
// 上に離れたケースの跡
r=await run(['caseALV3JM'],['caseLA']);A(r.cares.some((v)=>/上のケースの跡/.test(v)),r.cares);r=await run(['caseALV3JM'],['caseALV2JM']);A(!r.cares.some((v)=>/上のケースの跡/.test(v)),r.cares);
// 3D へ渡す四角い穴・長穴
r=await p.evaluate(()=>['caseALVJP','caseALVJS','caseALN'].map((id)=>{kj=kjNew();Object.assign(kj,{old:id,obs:templateById(id).lock.bs,neu:'caseAU',nbs:76});const k=kj3D();return [k.oldEx.map((v)=>[v.x,v.side,v.box||v.chain]),k.old.every((v)=>v.d>0&&Number.isFinite(v.x+v.y)),k.old.some((v)=>v.d===30)]}));console.log(JSON.stringify(r));
A.deepEqual(r[0],[[[70,'',[69,65]]],true,true]);A.deepEqual(r[1][0],[[70,'',[30,57]]]);A.deepEqual(r[2][0],[[26,'in',{type:'pill',w:23,h:38}]]);
// 図枠なしの印刷: 外側の寸法も紙の中
r=await p.evaluate(()=>{doc=newDoc();const P=[[0,0],[260,0],[260,175],[0,175]].map((q)=>addPt(...q));P.forEach((q,i)=>addLine(q,P[(i+1)%4]));addCon({type:'dist',p:P[0],q:P[1],v:260,pos:{t:0,h:-30}});addCon({type:'dist',p:P[1],q:P[2],v:175,pos:{t:0,h:-35}});reanalyze();const L=printLayout(),b=pickBox({ents:new Set(Object.keys(doc.ents)),dims:new Set(Object.keys(doc.cons).filter((id)=>isDim(doc.cons[id])))},L.N);return [(b.x0-L.ox)/L.N,(b.y0-L.oy)/L.N,L.w-(b.x1-L.ox)/L.N,L.h-(b.y1-L.oy)/L.N]});A(r.every((v)=>v>=14.9),r);
// DXF
r=await p.evaluate(()=>{const dx=(e)=>importDXF(['0','SECTION','2','ENTITIES',...e,'0','ENDSEC','0','EOF'].join('\n')),w=Math.SQRT1_2,arc=['0','SPLINE','8','0','71','2',...[0,0,0,1,1,1].flatMap((v)=>['40',''+v]),...[1,w,1].flatMap((v)=>['41',''+v]),...[[100,0],[100,100],[0,100]].flatMap(([x,y])=>['10',''+x,'20',''+y])],ln=['0','LINE','8','0','67','1','10','0','20','0','11','5','21','5'],mt=(v)=>dx(['0','MTEXT','8','0','10','0','20','0','40','3','1',v])[0].str;
  const s=dx([...arc,...ln]);return {off:Math.max(...s.flatMap((v)=>[v.a,v.b,G.mid(v.a,v.b)]).map((q)=>Math.abs(Math.hypot(q.x,q.y)-100))),n:s.length,end:[s[0].a,s[s.length-1].b],note:skippedNote(s),only:dx(ln).length,t:[mt('{\\fArial|b0;\\LABC\\l}\\~D\\PE \\S1/2; \\U+30C6\\U+30B9%%c5'),mt('x\\\\y \\H1.5x;\\Oz\\o')]}});console.log(JSON.stringify(r));
A(r.off<0.05&&r.n>8);A(Math.abs(r.end[0].x-100)<1e-6&&Math.abs(r.end[1].y-100)<1e-6);A(/用紙の側.* 1 個/.test(r.note));A.equal(r.only,1);A.deepEqual(r.t,['ABC D\nE 1/2 テスφ5','x\\y z']);
// オフセット: 100×60 の内側は 30 未満まで
r=await p.evaluate(()=>{doc=newDoc();const q=[[0,0],[100,0],[100,60],[0,60]].map((v)=>addPt(...v));q.forEach((a,i)=>addLine(a,q[(i+1)%4]));const c=orderChains(Object.keys(doc.ents))[0];return [29,30,40,80,-40].map((d)=>!!offsetSegs(c,d))});A.deepEqual(r,[true,false,false,false,true]);
// 新規作成: 何も捨てないので聞かない。前の図面のタブは残る
r=await p.evaluate(()=>tabs.length);await p.evaluate(()=>sheetDialog());await p.click('#new-dlg .ok');await p.waitForTimeout(200);A.equal(await p.evaluate(()=>tabs.length),r+1);A.equal(asked,0);
console.log('ok');await b.close()})().catch(e=>{console.log('FAIL',e.stack);process.exit(1)})
