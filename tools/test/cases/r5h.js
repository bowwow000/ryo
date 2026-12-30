// 配線の印をつかんで動かす
const {chromium}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1300,height:850}});const er=[];p.on('pageerror',e=>er.push(e.message));p.setDefaultTimeout(5000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
await p.evaluate(()=>{commit(()=>{const s=(t,x,y)=>ktAddSym({k:'box',t,n:t},{x,y});const w=ktCables().find(c=>c.sl>1).id,m=s('M',20,100),x=s('X',120,40),r=s('R',60,20),W=(a,b,o={})=>{const id=nid('e');doc.ents[id]={id,type:'wire',sa:true,sb:true,a:ENT(a).p,b:ENT(b).p,w,layer:doc.curLayer,...o};return id};window.I={m,x,r,w1:W(m,x),w2:W(r,x)}});view.cx=70;view.cy=60;view.s=6;setTool('select');sel.clear();redraw();
window.M=(id=I.w1)=>{const e=ENT(id),R=ktRoutes().get(id),K=ktMarkAt(e,R.pts,ktZ());return{mk:e.mk,m:[+K.M.x.toFixed(2),+K.M.y.toFixed(2)],pts:R.pts.map(q=>[+q.x.toFixed(2),+q.y.toFixed(2)]),on:+ktOnPath(R.pts,K.M).d.toFixed(6),rt:e.rt,em:e.m}}});
const mv=async(x,y,n=8)=>p.mouse.move(...await p.evaluate(([x,y])=>{const r=cv.getBoundingClientRect(),q=toS({x,y});return[q.x+r.left,q.y+r.top]},[x,y]),{steps:n});
const drag=async(q,...l)=>{await mv(...q);await p.mouse.down();for(const k of l)await mv(...k);await p.mouse.up()},M=(i)=>p.evaluate(i=>M(i&&I[i]),i),esc=()=>p.keyboard.press('Escape'),undo=()=>p.keyboard.press('Control+z');
const s0=await M();console.log(JSON.stringify(s0));A.equal(s0.mk,undefined);
await mv(...s0.m);await p.screenshot({path:D+'r5ha.png'});
// 同じ線の上で横へ（カーソルが線から離れても線の上）。通り道は変わらない
const t=[s0.pts[0][0]+8,s0.pts[0][1]];await mv(...s0.m);await p.mouse.down();await mv(t[0],t[1]+4);await p.screenshot({path:D+'r5hb.png'});await p.mouse.up();
let a=await M();A(Math.abs(a.m[0]-t[0])<.3&&a.m[1]===t[1]&&a.on===0,JSON.stringify(a));A.deepEqual([a.pts,a.rt,a.em],[s0.pts,s0.rt,s0.em]);
await undo();A.deepEqual(await M(),s0);await esc();
// 角を越えて最後の線へ
const l=s0.pts.at(-1),k=s0.pts.at(-2),v=[l[0]+(k[0]-l[0])*.3,l[1]+(k[1]-l[1])*.3];await drag(s0.m,s0.pts[1],v);a=await M();A(Math.hypot(a.m[0]-v[0],a.m[1]-v[1])<.3,JSON.stringify([a,v]));A.deepEqual(a.pts,s0.pts);
// 角の上: 線分の中に寄る
await drag(a.m,s0.pts[1]);a=await M();const c=Math.hypot(a.m[0]-s0.pts[1][0],a.m[1]-s0.pts[1][1]);A(c>1&&c<3.5,'角 '+c);
// 記号を動かしても線の上
await esc();await drag([20,100],[25,110]);a=await M();A(a.on===0&&a.mk!==undefined);await undo();await esc();
// 真ん中へ戻すと mk が消える
a=await M();await drag(a.m,s0.m);A.equal((await M()).mk,undefined);
// 右クリックで戻す
await drag(s0.m,v);a=await M();A(a.mk);await p.evaluate(()=>ktMenu(I.w1,300,300));await p.screenshot({path:D+'r5hc.png'});await p.getByText('印を元の所に戻す').click();A.equal((await M()).mk,undefined);await undo();A.equal((await M()).mk,a.mk);
// 印以外の所では、今までどおり通り道が動く
await esc();const u=[(s0.pts[1][0]+s0.pts[2][0])/2,s0.pts[1][1]+(s0.pts[2][1]-s0.pts[1][1])*.2];const has=await p.evaluate(()=>M().m);if(Math.hypot(u[0]-has[0],u[1]-has[1])>4){await drag(u,[u[0]+10,u[1]]);A.notDeepEqual((await M()).pts,s0.pts);A.equal((await M()).mk,a.mk);await undo();await esc()}
// コピー・印刷・読み込み直し・印なし・Esc 相当（中断）
const cp=await p.evaluate(()=>{const c=extract([I.m,I.x,I.w1]);let r;commit(()=>{r=insertClip(c,200,0)});return r.map(i=>ENT(i)).find(e=>e.type==='wire').mk});A.equal(cp,a.mk);await undo();
await p.evaluate(()=>{delete ENT(I.w1).w;redraw()});A.equal(await p.evaluate(()=>{const q=toS({x:M().m[0],y:M().m[1]});return ktMarkHit(q.x,q.y,null)}),null);await p.evaluate(()=>{ENT(I.w1).w=ENT(I.w2).w;commit(()=>{ENT(I.x)})});
// 行き先の線: 端を付け替えて向きが裏返っても割合が残る
// 指
const tc=await p.evaluate(()=>{lastPointerType='touch';const q=toS({x:M().m[0],y:M().m[1]});return [ktMarkHit(q.x+9,q.y+12,null)===I.w1,ktMarkHit(q.x+60,q.y+60,null)]});A.deepEqual(tc,[true,null]);
A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.log('NG',e.message.slice(0,900),e.stack.split('\n').find(l=>/r5h/.test(l)));process.exit(1)});
