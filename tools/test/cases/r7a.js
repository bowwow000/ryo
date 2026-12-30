// 系統図: 階が多くても、制御盤から出る配線どうしが重ならない。階が少なければ 3mm おきのまま
const {chromium}=require('playwright');const A=require('assert');(async()=>{const b=await chromium.launch();const p=await(await b.newContext({viewport:{width:1300,height:850}})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.setDefaultTimeout(5000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const run=(n,dir,h)=>p.evaluate(([n,dir,h])=>{const Y=dir==='r'?150:240;newTab();commit(()=>{buildSheet({size:'A3',scale:1,fields:{title:'t'}});const S=(t,x,y)=>PT(ENT(ktAddSym(KT_SYMS.flatMap(g=>g.items).find(q=>q.n===t),{x,y})).p).id,a=S('電気錠制御盤',60,Y+h),e=S('電気錠',40,Y),c=S('カードリーダー',60,Y);
for(const [q,w] of [[e,'c1'],[c,'c2']]){const id=nid('e');doc.ents[id]={id,type:'wire',a,b:q,sa:true,sb:true,w,layer:'L0'}}const id=nid('e');doc.ents[id]={id,type:'room',ps:[e,c],n:'1F',layer:'L0'}});
sel=new Set(['e:'+Object.values(doc.ents).find(e=>e.type==='room').id]);ktDupAct();for(const [k,v] of [['dir',dir],['n',n-1]]){const i=document.querySelector(`#kt-bar [name=${k}]`);i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}))}document.querySelector('#kt-bar .ok').click();
const s=[];for(const [id,r] of ktRoutes())for(let i=0;i+1<r.pts.length;i++){const a=r.pts[i],b=r.pts[i+1];if(G.dist(a,b)>.01)s.push({id,h:Math.abs(a.y-b.y)<.01,a,b})}
let min=99;for(const u of s)for(const v of s){if(u.id>=v.id||u.h!==v.h)continue;const k=u.h?'x':'y',l=u.h?'y':'x';if(Math.min(Math.max(u.a[k],u.b[k]),Math.max(v.a[k],v.b[k]))-Math.max(Math.min(u.a[k],u.b[k]),Math.min(v.a[k],v.b[k]))>.5)min=Math.min(min,Math.abs(u.a[l]-v.a[l]))}
return {min,wires:ktRoutes().size,ys:s.filter(q=>q.h).map(q=>+(q.a.y-Y).toFixed(2)).sort((a,b)=>a-b)}},[n,dir,h]);
for(const [n,dir,h] of [[2,'r',40],[3,'r',40],[4,'r',40],[5,'r',40],[6,'r',40],[8,'r',40],[10,'r',40],[5,'r',25],[10,'r',25],[5,'d',40],[8,'d',40]]){const r=await run(n,dir,h);console.log(n,dir,h,r.min.toFixed(2));A.equal(r.wires,n*2);A(r.min>.4,`${n} 階 ${dir} ${h}: 間隔 ${r.min}`)}
A.deepEqual((await run(3,'r',40)).ys,[20,20,23,26,29]);   // 階が少ないときは、前と同じ位置
const y=(await run(6,'r',40)).ys;A(y[0]>=5+2&&y[y.length-1]<=35-1.9,'記号に付いている '+y);
A.deepEqual(errs,[]);console.log('ok');await b.close()})().catch(e=>{console.log(String(e.stack).split('\n').slice(0,8).join('\n'));process.exit(1)})
