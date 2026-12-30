// 近づけた側の辺につなぐ
const {chromium}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:1300,height:850}});const p=await c.newPage();const er=[];p.on('pageerror',e=>er.push(e.message));p.setDefaultTimeout(5000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
await p.evaluate(()=>{commit(()=>{const s=(t,x,y,k='box')=>ktAddSym({k,t,n:t},{x,y});window.I={R:s('R',20,90),E:s('E',100,90),C:s('CR',75,45),H:s('',20,30,'hub')};const w=(a,b,o)=>{const id=nid('e');doc.ents[id]={id,type:'wire',a:ENT(a).p,b:ENT(b).p,sa:true,sb:true,w:'c5',...o,layer:'L0'};return id};I.w=w(I.R,I.E)});$('#pal-toggle').click();view.cx=60;view.cy=60;view.s=6;redraw();window.zI=()=>{const R=ktRoutes().get(I.w),e=ENT(I.w);return{a:e.a,b:e.b,sa:R.sa,sb:R.sb,pts:R.pts,da:e.da,db:e.db}}});
const S=(x,y)=>p.evaluate(([x,y])=>{const r=cv.getBoundingClientRect(),q=toS({x,y});return[q.x+r.left,q.y+r.top]},[x,y]);const R=()=>p.evaluate(()=>zI());
const drag=async(end,path,shot)=>{const r=await R(),e=r.pts.at(end);await p.mouse.move(...await S(e.x,e.y),{steps:2});await p.mouse.down();for(const q of path)await p.mouse.move(...await S(...q),{steps:8});if(shot)await p.screenshot({path:D+shot});await p.mouse.up();return R()};
const ck=(r,s)=>{const q=r.pts;for(let i=0;i+1<q.length;i++)A(Math.abs(q[i].x-q[i+1].x)<1e-6||Math.abs(q[i].y-q[i+1].y)<1e-6,'斜め '+JSON.stringify(q));A.equal(r.sb,s,JSON.stringify(r))};
// 4 方向から CR のまん中まで
let r;const C=[75,45];let i=0;for(const [s,q] of [['l',[55,45]],['r',[95,45]],['u',[75,65]],['d',[75,20]]]){r=await drag(-1,[[60,70],...(s==='r'||s==='d'?[[95,70],[95,20]]:[]),q,C],'r5e'+'abcd'[i++]+'.png');ck(r,s);A.equal(r.db,s);await p.keyboard.press('Escape')}
await p.screenshot({path:D+'r5ee.png'});
// 同じ記号の別の辺へ・元に戻す・同じ辺なら変わらない
r=await drag(-1,[[88,38],[88,45],[78,45]]);ck(r,'r');await p.keyboard.press('Control+z');ck(await R(),'d');await p.keyboard.press('Control+y');ck(await R(),'r');
await p.screenshot({path:D+'r5ef.png'});
// 始点側も。HUB の上
r=await drag(0,[[20,60],[20,31]]);A.equal(r.sa,'u');ck(r,'r');await p.keyboard.press('Escape');await p.screenshot({path:D+'r5eg.png'});
// 途中を動かしても、つないだ辺のまま
for(const k of [0,1,2,3]){r=await R();const q=r.pts;let bi=1;for(let i=1;i+2<q.length;i++)if(Math.hypot(q[i].x-q[i+1].x,q[i].y-q[i+1].y)>Math.hypot(q[bi].x-q[bi+1].x,q[bi].y-q[bi+1].y))bi=i;const m={x:(q[bi].x+q[bi+1].x)/2,y:(q[bi].y+q[bi+1].y)/2},fl=Math.abs(q[bi].y-q[bi+1].y)<.01,dd=[8,-20,30,5][k];
await p.mouse.move(...await S(m.x,m.y));await p.mouse.down();await p.mouse.move(...await S(m.x+(fl?0:dd),m.y+(fl?dd:0)),{steps:6});await p.mouse.up();r=await R();A.equal(r.sa,'u');ck(r,'r')}
await p.screenshot({path:D+'r5eh.png'});
// 記号を動かしても辺は変わらない（どこへ動かしても斜めにならない）
for(const q of [[20,60],[50,90],[110,30],[20,10],[75,45]]){await p.evaluate(([x,y])=>commit(()=>{Object.assign(PT(ENT(I.C).p),{x,y})}),q);r=await R();A.equal(r.sa,'u');ck(r,'r')}
// 保存・読み込み・鏡・印刷・通り方で元の自動に
await p.evaluate(()=>{const j=JSON.parse(JSON.stringify(doc));commit(()=>{ktMirror(['R','E','C','H','w'].map(k=>I[k]),q=>({x:-q.x,y:q.y}))})});A.deepEqual(await p.evaluate(()=>Object.values(doc.ents).filter(e=>e.type==='wire').map(e=>e.da+e.db)),['ur','ul']);
await p.evaluate(()=>{ktWireDialog(I.w)});A.equal(await p.locator('[name=rt]').inputValue(),'side');await p.click('#new-dlg .ok');A.equal((await R()).db,'r');await p.evaluate(()=>{ktWireDialog(I.w)});await p.selectOption('[name=rt]','');await p.click('#new-dlg .ok');A.equal((await R()).db,undefined);
// 総当たり: 辺の組合せ × 位置で、斜め・記号の中を通る線がない
const bad=await p.evaluate(()=>{let n=0,bad=[];const A={x:0,y:0,w:5,h:5};for(const da of ['l','r','u','d',undefined])for(const db of ['l','r','u','d',undefined])for(const f of [0,1])for(let x=-40;x<=40;x+=10)for(let y=-40;y<=40;y+=10){if(!da&&!db||Math.abs(x)<16&&Math.abs(y)<16||f&&!da)continue;const B=f?{x,y,w:0,h:0}:{x,y,w:5,h:5},r=ktPath(A,B,'hh',undefined,1,-1,[0,3],da,f?undefined:db);n++;let ok=(!da||r.sa===da)&&(f||!db||r.sb===db);for(let i=0;i+1<r.pts.length;i++){const p=r.pts[i],q=r.pts[i+1];if(Math.abs(p.x-q.x)>1e-6&&Math.abs(p.y-q.y)>1e-6)ok=false;for(const R of [A,B])if(R.w&&Math.max(p.x,q.x)>R.x-R.w+.05&&Math.min(p.x,q.x)<R.x+R.w-.05&&Math.max(p.y,q.y)>R.y-R.h+.05&&Math.min(p.y,q.y)<R.y+R.h-.05)ok=false}if(!ok)bad.push([da,db,f,x,y].join())}return [n,bad.length,bad.slice(0,12)]});console.log(JSON.stringify(bad));A.equal(bad[1],0);
A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.log('NG',e.message.slice(0,700),e.stack.split('\n').find(l=>/r5e/.test(l)));process.exit(1)});
