// 施工区分とレイヤーがいつもそろう・赤い枠・練習の図枠
const {chromium}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch(),er=[];const p=await b.newPage({viewport:{width:1500,height:900}});p.on('pageerror',e=>er.push(e.message));await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(300);const E=(f,a)=>p.evaluate(f,a);
const L=()=>E(()=>Object.fromEntries(Object.values(doc.ents).filter(e=>e.type==='sym'||e.type==='wire').map(e=>[e.t||e.id,[entLayer(e).name,entLayer(e).aci,e.kb||'']])));
await E(()=>{commit(()=>{window.I=[ktAddSym({k:'box',t:'E',n:'電気錠'},{x:0,y:0}),ktAddSym({k:'box',t:'CR',n:'カードリーダー'},{x:40,y:0}),ktAddSym({k:'box',t:'P',n:'盤'},{x:80,y:0})]})});
A.deepEqual(await E(()=>doc.layers.map(l=>l.name)),['0']);
await E(()=>commit(()=>{ktSetKb([I[0]],'k1');ktSetKb([I[1],I[2]],'k2')}));let l=await L();A.deepEqual([l.E[0],l.CR[0],l.P[0]],['建築','電気','電気']);A.deepEqual(await E(()=>doc.layers.map(l=>l.aci===ktKinds().find(k=>k.id===l.kb)?.aci||!l.kb)),[true,true,true]);
// 元に戻す・やり直し
await E(()=>undo());A.deepEqual(await E(()=>doc.layers.length),1);await E(()=>redo());A.equal(await E(()=>doc.layers.length),3);
// なし
await E(()=>commit(()=>ktSetKb([I[2]],'')));l=await L();A.deepEqual(l.P,['0',7,'']);
// レイヤーへ移すと区分も変わる・普通のレイヤーへ移すと外れる
await E(()=>{sel=new Set(['e:'+I[2]]);moveSelToLayer(doc.layers.find(l=>l.name==='電気').id)});l=await L();A.equal(l.P[2],'k2');
await E(()=>{sel=new Set(['e:'+I[2]]);moveSelToLayer('L0')});l=await L();A.deepEqual(l.P,['0',7,'']);
// 名前・色の変更は両方に
await E(()=>commit(()=>{const x=doc.layers.find(l=>l.name==='電気'),w=x.name;x.name='電気工事';x.aci=3;ktLayerEdited(x,w)}));A.deepEqual(await E(()=>{const k=ktKind('k2');return[k.n,k.aci]}),['電気工事',3]);
await E(()=>commit(()=>{const o=ktKinds();doc.ktk=o.map(k=>k.id==='k1'?{...k,n:'扉',aci:5}:k);ktKindsEdited(o)}));l=await L();A.deepEqual(l.E,['扉',5,'k1']);
// 前の版の図面（区分だけ付いていてレイヤーがない）を開く
const old=await E(()=>{const d=JSON.parse(JSON.stringify(doc));d.layers=[{id:'L0',name:'0',aci:7,visible:true,locked:false}];d.curLayer='L0';delete d.ktk;for(const e of Object.values(d.ents))e.layer='L0';doc=d;ensureLayers();return doc.layers.map(l=>l.name)});A.deepEqual(old,['0','建築','電気']);
// 同じ名前の別の色のレイヤーは取らない
A.deepEqual(await E(()=>{const d=JSON.parse(JSON.stringify(doc));d.layers=[{id:'L0',name:'0',aci:7,visible:true,locked:false},{id:'LX',name:'建築',aci:200,visible:true,locked:false}];for(const e of Object.values(d.ents))e.layer='L0';doc=d;ensureLayers();return doc.layers.map(l=>l.name)}),['0','建築','建築 (2)','電気']);
// 区分のレイヤーを隠すと消える。写し（コピー）はレイヤーを増やさない・別の図面では作る
A.deepEqual(await E(()=>{const n=doc.layers.length;const c=extract([I[0]]);let ids;commit(()=>{ids=insertClip(c,0,50)});const a=doc.layers.length===n&&entLayer(ENT(ids[0])).kb==='k1';const keep=doc;doc=newDoc();commit(()=>{ids=insertClip(c,0,0)});const q=doc.layers.map(l=>l.name).join();doc=keep;return[a,q]}),[true,'0,建築']);
// 作図のレイヤーが区分のとき、表・凡例は区分のない所へ
A.equal(await E(()=>{doc.curLayer=doc.layers.find(l=>l.kb==='k1').id;return layerById(ktPlain()).name}),'0');
// 全部の練習: 図枠があり、描く物が枠の中・表題欄の外。寸法も残る
for(let n=0;n<await E(()=>LESSONS.length);n++){if(await E(n=>LESSONS[n].free,n))continue;await E(n=>startLesson(n),n);const r=await E(()=>{lessonTick();const L=sheetLayout(doc.sheet.size),z=doc.sheet.scale,v=Object.values(doc.ents).filter(e=>!entLayer(e).frame).flatMap(e=>entSamples(e,8));return{f:doc.layers.filter(l=>l.frame).length,ok:v.every(q=>q.x>0&&q.x<L.W*z&&q.y>0&&q.y<L.H*z&&!(q.x>L.x0*z&&q.y<L.th*z)),d:Object.values(doc.cons).filter(isDim).length,i:lesson.i,u:undoStack.length}});A.deepEqual([r.f,r.ok,r.i,r.u],[1,true,0,0]);if(n===1)A(r.d>=3,'寸法 '+r.d)}
// 赤い枠は外側
await E(()=>{startLesson(7);const d=document.createElement('div');d.id='kt-bar';d.innerHTML='<input class="ls-glow" id="zz">';document.body.append(d)});const sh=await E(()=>getComputedStyle(document.querySelector('#zz')).boxShadow);A(/5px/.test(sh)&&!/inset/.test(sh),sh);
A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.error('NG',e.message);process.exit(1)});
