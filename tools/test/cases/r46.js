const {chromium}=require('playwright');const A=require('assert');const S=((process.env.LSC_WORK||'/tmp/lsc-test')+'/');
const run=async(b,f)=>{const p=await b.newPage({viewport:{width:1700,height:1000}});const errs=[];p.on('pageerror',e=>errs.push(e.message));await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
await p.setInputFiles('#file-open',S+'dxfin/'+f+'.dxf');await p.waitForTimeout(1200);
await p.evaluate(()=>setTool('tidy'));await p.waitForTimeout(300);await p.screenshot({path:S+'shots/r46'+f+'a.png'});
console.log(f,await p.textContent('.grp'));const n=await p.evaluate(()=>+document.querySelector('.grp b').textContent);A.equal(n,4);
let t=Date.now();await p.click('#tidy-opts .go');console.log(f,'run',Date.now()-t,'ms');await p.evaluate(()=>{setTool('select');fitView()});
const st=()=>p.evaluate(()=>{const m={};for(const e of Object.values(doc.ents)){if(!isGeo(e)||!entVisible(e))continue;for(const q of entPts(e)){const o=PT(q);const k=o.bk||'none';(m[k]=m[k]||{n:0,row:o.row,x0:1e9,x1:-1e9,y0:1e9,y1:-1e9,pts:{}});const g=m[k];if(!g.pts[q]){g.pts[q]=[o.x,o.y];g.n++}g.x0=Math.min(g.x0,o.x);g.x1=Math.max(g.x1,o.x);g.y0=Math.min(g.y0,o.y);g.y1=Math.max(g.y1,o.y)}}return m});
let s=await st();console.log(f,Object.keys(s).length,'blocks none=',s.none&&s.none.n,await p.evaluate(()=>[analysis.dof,analysis.redundant]));
const cnt={};for(const k in s)if(k!=='none')cnt[s[k].row]=(cnt[s[k].row]||0)+1;const row=Object.keys(cnt).sort((a,b)=>cnt[b]-cnt[a])[0];A.equal(cnt[row],4);
const mem=Object.keys(s).filter(k=>s[k].row===row).sort((a,b)=>s[a].x0-s[b].x0);
const diff=(a,b)=>{const o={};for(const k in a){let v=null;for(const q in a[k].pts){const d=[b[k].pts[q][0]-a[k].pts[q][0],b[k].pts[q][1]-a[k].pts[q][1]].map(z=>+z.toFixed(4)+0);if(!v)v=d;else if(k!=='none')A.deepEqual(d,v,'形がくずれた '+k)}o[k]=v}return o};
const drag=async(k,dx,dy,kind='line')=>{if(kind==='circle')await p.evaluate(k=>{const e=Object.values(doc.ents).find(e=>e.type==='circle'&&entVisible(e)&&PT(e.c).bk===k),c=toS(PT(e.c));zoomAt(c.x,c.y,4)},k);const c=await p.evaluate(([k,kind])=>{for(const e of Object.values(doc.ents)){if(e.type!==kind||!entVisible(e)||PT(entPts(e)[0]).bk!==k)continue;const w=e.type==='line'?{x:PT(e.a).x*.6+PT(e.b).x*.4,y:PT(e.a).y*.6+PT(e.b).y*.4}:{x:PT(e.c).x+e.r*.766,y:PT(e.c).y+e.r*.643};const s=toS(w),r=cv.getBoundingClientRect();const h=pick(s.x,s.y);if(h&&h==='e:'+e.id)return{x:s.x+r.left,y:s.y+r.top}}},[k,kind]);A(c,'pick '+k+kind);const z=await p.evaluate(()=>view.s);
 await p.mouse.move(c.x,c.y);await p.mouse.down();const t=Date.now();await p.mouse.move(c.x+dx*z/2,c.y-dy*z/2,{steps:5});await p.mouse.move(c.x+dx*z,c.y-dy*z,{steps:5});await p.mouse.up();await p.evaluate(()=>fitView());return Date.now()-t};
// 左右
for(const [i,kind] of [[1,'line'],[2,'circle'],[3,'line']]){const a=await st();const ms=await drag(mem[i],20,0,kind);const d=diff(a,await st());for(const k in d){const e=k===mem[i]?20:0;A(d[k]===null||(Math.abs(d[k][0]-e)<.6&&Math.abs(d[k][1])<.6),k+JSON.stringify(d[k]))}A(Math.abs(d[mem[i]][0]-20)<.6);console.log(f,'drag x',i,ms,'ms')}
// 斜め: 上下は 4 つ一緒、左右はその図だけ
{const a=await st();await drag(mem[1],-10,15);const d=diff(a,await st());for(const k in d){if(k==='none')continue;const inn=mem.includes(k);A(Math.abs(d[k][0]-(k===mem[1]?-10:0))<.6&&Math.abs(d[k][1]-(inn?15:0))<.6,k+d[k])}}
// 元に戻す
await p.evaluate(()=>{for(let i=0;i<4;i++)undo()});let u=diff(s,await st());for(const k in u)A(Math.abs(u[k][0])+Math.abs(u[k][1])<1e-6);
// 移動ツール（選んだ図だけ）
{const a=await st();await p.evaluate(([k])=>{sel.clear();for(const e of Object.values(doc.ents))if(isGeo(e)&&PT(entPts(e)[0]).bk===k)sel.add('e:'+e.id);commit(()=>{for(const [q,m] of blockMove(selMovePts().pts)){if(m.x)PT(q).x+=7;if(m.y)PT(q).y+=3}})},[mem[3]]);const d=diff(a,await st());A.deepEqual(d[mem[3]],[7,3]);A.deepEqual(d[mem[0]],[0,3]);await p.evaluate(()=>undo())}
// 高さ・縦をそろえる拘束: 図は形のまま動く
{const a=await st();const r=await p.evaluate(([k,o])=>{const c=Object.values(doc.ents).find(e=>e.type==='circle'&&PT(e.c).bk===k);const q=addPt(PT(c.c).x+33,PT(c.c).y+9,{user:true});return commit(()=>{addCon({type:'hor',p:c.c,q});addCon({type:'ver',p:c.c,q})})},[mem[2]]);A(r);diff(a,await st());await p.evaluate(()=>undo())}
// 点どうしの一致: まとまりはくずれない
{const a=await st();const r=await p.evaluate(([k,o])=>{const g=(k)=>Object.values(doc.ents).find(e=>e.type==='circle'&&PT(e.c).bk===k).c;const x=g(k);return commit(()=>mergePts('O',x))},[mem[2]]);A(r);const d=diff(a,await st());A(Math.abs(d[mem[0]][1]-d[mem[2]][1])<1e-6);await p.evaluate(()=>undo())}
// 寸法（まとまりの間は動かせる・中は測るだけ）
{const a=await st();const r=await p.evaluate(([k,o])=>{const g=(k)=>entPts(Object.values(doc.ents).find(e=>e.type==='line'&&entVisible(e)&&PT(e.a).bk===k))[0];const P=g(k),Q=g(o);const v=PT(Q).x-PT(P).x;let id;const ok=commit(()=>{id=addCon({type:'hdist',p:P,q:Q,s:1,v})},{check:true});return [ok,setDimValue(id,v+25),PT(Q).x-PT(P).x-v]},[mem[2],mem[3]]);A(r[0]&&r[1]);A(Math.abs(r[2]-25)<1e-6);diff(a,await st());await p.evaluate(()=>{undo();undo()})}
// コピー: 貼り付けた側は別の組
{const r=await p.evaluate(()=>{const ids=Object.keys(doc.ents);const old=new Set(Object.values(doc.pts).map(q=>q.bk));const n=insertClip(extract(ids),500,0);const nb=new Set(n.flatMap(i=>entPts(doc.ents[i])).map(q=>PT(q).bk).filter(Boolean));const c=[nb.size,[...nb].some(x=>old.has(x))];return c});A(r[0]>=4&&!r[1]);await p.evaluate(()=>{const s=snapshot();})}
await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(500);A(await p.evaluate(()=>Object.values(doc.pts).filter(q=>q.bk).length)>100,'保存');
// 右クリックで解く
const k2=await p.evaluate(()=>{fitView();for(const e of Object.values(doc.ents)){if(e.type!=='line'||!entVisible(e)||!PT(e.a).bk)continue;const w={x:PT(e.a).x*.6+PT(e.b).x*.4,y:PT(e.a).y*.6+PT(e.b).y*.4};if(G.dist(PT(e.a),PT(e.b))<40)continue;const s=toS(w),r=cv.getBoundingClientRect();if(pick(s.x,s.y)==='e:'+e.id&&!nearPt(s.x,s.y,10))return{x:s.x+r.left,y:s.y+r.top,k:PT(e.a).bk}}});
await p.mouse.click(k2.x,k2.y,{button:'right'});await p.waitForTimeout(200);await p.screenshot({path:S+'shots/r46'+f+'b.png'});await p.click('text="解く"');A.equal(await p.evaluate(k=>Object.values(doc.pts).filter(q=>q.bk===k).length,k2.k),0);
A.deepEqual(errs,[]);console.log(f,'ok')};
(async()=>{const b=await chromium.launch();const r=await Promise.allSettled(['LA','AU'].map(f=>run(b,f)));await b.close();for(const x of r)if(x.status==='rejected'){console.log(x.reason.stack.slice(0,900));process.exitCode=1}})()
