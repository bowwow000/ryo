// 配線のつなぎ直し（端をつかむ・途中をつかむ・記号から記号へドラッグ）
const {chromium}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:1300,height:850}});const p=await c.newPage();const er=[];p.on('pageerror',e=>er.push(e.message));p.setDefaultTimeout(5000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
await p.evaluate(()=>{commit(()=>{const s=(t,x,y,k='box')=>ktAddSym({k,t,n:t},{x,y});window.I={R:s('R',20,100),E:s('E',100,100),C:s('CR',100,60),H:s('',20,60,'hub'),Q:s('Q',60,20)};const w=(a,b,o)=>{const id=nid('e');doc.ents[id]={id,type:'wire',a:ENT(a).p,b:ENT(b).p,sa:true,sb:true,w:'c5',...o,layer:'L0'};return id};I.w=w(I.R,I.E);I.v=w(I.H,I.C,{rt:'vv'})});$('#pal-toggle').click();view.cx=60;view.cy=60;view.s=6;redraw();window.zP=(id)=>{for(const k in I)if(ENT(I[k]).p===id)return k;return 'free'};window.zW=(id)=>{const e=ENT(id);return zP(e.a)+">"+zP(e.b)}});
const S=(x,y)=>p.evaluate(([x,y])=>{const r=cv.getBoundingClientRect(),q=toS({x,y});return[q.x+r.left,q.y+r.top]},[x,y]);
const end=(w,i)=>p.evaluate(([w,i])=>ktRoutes().get(I[w]).pts.at(i),[w,i]);const W=(w)=>p.evaluate(w=>zW(I[w]),w);const pts=(w)=>p.evaluate(w=>ktRoutes().get(I[w]).pts,w);
const drag=async(a,b,shot,o={})=>{await p.mouse.move(...await S(a.x,a.y),{steps:2});await p.mouse.down();await p.mouse.move(...await S(b.x,b.y),{steps:8});if(shot)await p.screenshot({path:D+shot});if(o.esc)await p.keyboard.press('Escape');await p.mouse.up()};
const undoN=()=>p.evaluate(()=>undoStack?.length).catch(()=>0);
// 選んでいない線の端の近くをつかむ → CR へ
let e=await end('w',-1);await drag({x:e.x-1,y:e.y},{x:100,y:60},'r5da.png');A.equal(await W('w'),'R>C');await p.screenshot({path:D+'r5db.png'});
await p.keyboard.press('Control+z');A.equal(await W('w'),'R>E');await p.keyboard.press('Control+y');A.equal(await W('w'),'R>C');
// 選んで ○ をつかむ（始点側）→ Q へ
await p.keyboard.press('Escape');let q=await pts('w');let m={x:(q[0].x+q[1].x)/2,y:(q[0].y+q[1].y)/2};await p.mouse.click(...await S(m.x,m.y));A.equal(await p.evaluate(()=>ktOneWire()?.id===I.w),true);
e=await end('w',0);await drag(e,{x:60,y:20});A.equal(await W('w'),'Q>C');
// Esc でやめる・同じ記号・自分自身
e=await end('w',0);await drag(e,{x:20,y:100},null,{esc:1});A.equal(await W('w'),'Q>C');
e=await end('w',0);await drag(e,{x:100,y:60});A.equal(await W('w'),'Q>C');
// 何もない所 → 行き先。やめる・決定
e=await end('w',0);await drag(e,{x:60,y:80},'r5dc.png');A.equal(await p.locator('#new-dlg').count(),1);await p.click('#new-dlg .no');A.equal(await W('w'),'Q>C');
e=await end('w',0);await drag(e,{x:130,y:80});await p.fill('[name=to]','XA-02へ');await p.click('#new-dlg .ok');A.equal(await W('w'),'C>free');A.equal(await p.evaluate(()=>ENT(I.w).to+!!ENT(I.w).arw+!!ENT(I.w).sb),'XA-02へtruefalse');
// 行き先の端を動かす・記号へつなぐ
e=await end('w',-1);await drag(e,{x:135,y:85});e=await end('w',-1);A(Math.abs(e.x-135)<2&&Math.abs(e.y-85)<2,JSON.stringify(e));
e=await end('w',-1);await drag(e,{x:100,y:100});A.equal(await W('w'),'C>E');A.equal(await p.evaluate(()=>[ENT(I.w).to,ENT(I.w).arw,ENT(I.w).sb].join()),',,true');
A.equal(await p.evaluate(()=>Object.keys(doc.pts).filter(i=>i!=='O'&&!Object.values(doc.ents).some(e=>entPts(e).includes(i))).length),0);
// 途中をつかむ: 縦から出る線の横の所を下へ → 記号の高さまで上げるとまっすぐ
await p.keyboard.press('Escape');q=await pts('v');console.log(JSON.stringify(q),await p.evaluate(()=>ENT(I.v).rt));let f=q.length>2?q[1]:q[0],g=q.length>2?q[2]:q[1];
await drag({x:48,y:f.y},{x:48,y:45},'r5dd.png');q=await pts('v');A(Math.abs(q[1].y-45)<1&&Math.abs(q[2].y-45)<1,JSON.stringify(q));
await drag({x:48,y:45},{x:48,y:60.2});q=await pts('v');A.equal(q.length,2,JSON.stringify(q));
await drag({x:48,y:60},{x:48,y:75});q=await pts('v');A(Math.abs(q[1].y-75)<1,JSON.stringify(q));
// 斜めの位置: 横の線を片方の記号の高さへ
await p.evaluate(()=>commit(()=>{I.d=nid('e');doc.ents[I.d]={id:I.d,type:'wire',a:ENT(I.H).p,b:ENT(I.Q).p,sa:true,sb:true,w:'c1',rt:'vv',layer:'L0'}}));
q=await pts('d');await drag({x:q[1].x+(q[2].x-q[1].x)*.3,y:q[1].y},{x:40,y:20});q=await pts('d');console.log(JSON.stringify(q));A.equal(await p.evaluate(()=>ENT(I.d).rt),'vh');
// 「配線」: 押してドラッグ、押して押す
await p.evaluate(()=>setTool('ktwire'));const n=()=>p.evaluate(()=>Object.values(doc.ents).filter(e=>e.type==='wire').length);let k=await n();
await drag({x:20,y:100},{x:100,y:100});A.equal(await n(),k+1);await p.mouse.click(...await S(20,100));await p.mouse.click(...await S(60,20));A.equal(await n(),k+2);
await p.keyboard.press('Escape');await p.keyboard.press('Escape');await p.evaluate(()=>{setTool('select');sel=new Set(['e:'+I.v]);redraw()});await p.screenshot({path:D+'r5de.png'});
// 記号そのもののドラッグは今までどおり
await p.evaluate(()=>{sel.clear();redraw()});await drag({x:60,y:20},{x:60,y:10});A(Math.abs(await p.evaluate(()=>PT(ENT(I.Q).p).y)-10)<1);
// 記号のふち（内側 4 ドット）をつかむと線が、まん中なら記号が動く。選んだ記号はふちでも記号
await p.evaluate(()=>{commit(()=>{for(const id in doc.ents)if(ENT(id).type==='wire')delete doc.ents[id];I.w=nid('e');doc.ents[I.w]={id:I.w,type:'wire',a:ENT(I.R).p,b:ENT(I.E).p,sa:true,sb:true,w:'c5',layer:'L0'}});sel.clear();redraw()});
e=await end('w',-1);await p.mouse.move(...await S(e.x+.6,e.y));await p.screenshot({path:D+'r5df.png'});await drag({x:e.x+.6,y:e.y},{x:100,y:60});A.equal(await W('w'),'R>C');await p.evaluate(()=>undo());
await p.keyboard.press('Escape');const Y=()=>p.evaluate(()=>PT(ENT(I.E).p).y);await drag({x:100,y:100},{x:100,y:90});A(Math.abs(await Y()-90)<1);A.equal(await W('w'),'R>E');
e=await end('w',-1);await p.mouse.click(...await S(100,90));await drag({x:e.x+.6,y:e.y},{x:e.x+.6,y:e.y+10});A(Math.abs(await Y()-100)<1);A.equal(await W('w'),'R>E');
A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.log('NG',e.message.slice(0,600),e.stack.split('\n').find(l=>/r5d/.test(l)));process.exit(1)});
