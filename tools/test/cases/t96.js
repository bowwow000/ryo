// 並べて比較: トロヨケを横から見た図どうし・ストライクどうしが隣に並び、見出しも図も重ならない。重ねる・高さの変更に戻しても崩れない（時間がかかるので、錠の組は間引く）
const {chromium}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch(),er=[],p=await b.newPage({viewport:{width:1500,height:900},deviceScaleFactor:2});p.on('pageerror',e=>er.push(e.message));p.setDefaultTimeout(8000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(300);
const r=await p.evaluate(()=>{const out=[],has=CASE_TPL.filter(t=>{const q=t.lock;return q&&q.strike&&q.strike.box}).map(t=>t.id);
const put=(x,y,mir)=>{sideOn=false;lockPair=null;doc=newDoc();for(const [id,X] of [[x,200],[y,700]]){const t=templateById(id);doc.curLayer=layerByName(t.layer,freeLayerColor()).id;buildTemplate(t,{at:{x:X,y:100}})}cleanup();solveAll();
 if(mir){const ps=new Set(Object.values(doc.ents).flatMap(entPts));for(const q of ps)PT(q).x=1000-PT(q).x;for(const e of Object.values(doc.ents))if(e.type==='arc')[e.a,e.b]=[e.b,e.a];doc.cons={};for(const q of ps)delete PT(q).follow}};
const two=(x,y)=>{const l=findLocks();return[x,y].map(i=>l.find(v=>v.t.id===i))};
const see=(x,y)=>two(x,y).map(l=>{const s=lockSplit(l);return{box:s.box,tro:s.tro,at:s.at}});
for(const dims of [false,true])for(const mir of [false,true])for(const [i,x] of has.entries()){if(i%(dims||mir?8:3)!==(dims?2:0)+(mir?1:0)%3)continue;const y=has[(i+4)%has.length],id=[x,y,dims,mir].join();settings.dims=dims;put(x,y,mir);let [a,c]=two(x,y);if(!a||!c){out.push(id+' 錠が見つからない');continue}
 const s=mir?-1:1,all={strike:true,front:true,case:true};if(!placeSide(a,c,a.y,all)){out.push(id+' 並ばない');continue}
 const order=()=>{const[A,B]=see(x,y),l=[];for(const n of ['tro','strike','front','case'])for(const [k,v] of [['前',A],['新',B]])if(v.box[n])l.push([k+n,...v.box[n].map(q=>q*s).sort((p,q)=>p-q)]);else l.push([k+n,NaN,NaN]);return l};
 const chk=(w)=>{const l=order();for(let j=0;j<l.length;j++){if(!(l[j][1]<=l[j][2]))out.push(id+w+l[j][0]+'がない');if(j&&!(l[j][1]-l[j-1][2]>11.9))out.push(`${id} ${w} ${l[j-1][0]}→${l[j][0]} ${(l[j][1]-l[j-1][2]).toFixed(1)}`)}return JSON.stringify(l.map(v=>v.slice(1).map(q=>+q.toFixed(2))))};
 const one=chk('1回目');[a,c]=two(x,y);placeSide(a,c,c.y,all);if(chk('2回目')!==one)out.push(id+' 押すたびに動く');
 const lap=(w,f=['strike','front'])=>{const[A,B]=see(x,y);for(const n of f)if(Math.abs(A.at[n]-B.at[n])>.01)out.push(`${id} ${w} ${n}がずれる ${A.at[n]} ${B.at[n]}`);if(Math.abs(A.tro-B.tro)>.01)out.push(id+w+'トロヨケがずれる')};
 [a,c]=two(x,y);placeSide(a,c,c.y,{...all,strike:false});lap('ストライクだけ重ねる',['strike']);
 [a,c]=two(x,y);placeSide(a,c,c.y,all);[a,c]=two(x,y);placeLock(a,c,placeOptions(a,c)[0]);lap('重ねる');[a,c]=two(x,y);if(!isOver(a,c))out.push(id+' 重なっていない');
 placeLock(a,c,{x:c.x,y:c.y+5,keep:true});lap('上下にずらす');
}return{n:has.length,out}});
console.log(r.n,r.out.length);A(r.n>=15);A.deepEqual(r.out,[]);
for(const [n,x,y] of [['a','caseLA','caseAU'],['b','caseLH','caseDA']]){await p.evaluate(([x,y])=>{settings.dims=false;sideOn=false;lockPair=null;doc=newDoc();for(const [id,X] of [[x,200],[y,700]]){const t=templateById(id);doc.curLayer=layerByName(t.layer,freeLayerColor()).id;buildTemplate(t,{at:{x:X,y:100}})}cleanup();solveAll();renderLayers();reanalyze();fitView();setTool('select');setTool('place')},[x,y]);await p.click('[data-side="1"]');await p.waitForTimeout(300);await p.screenshot({path:D+`t96${n}.png`})}
A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.error('NG',e.message);process.exit(1)});
