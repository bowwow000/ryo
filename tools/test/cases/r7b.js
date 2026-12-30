// 系統図: 通電金具・2線変換アダプターを線の途中に入れる（置く・動かす・消す・増やす・凡例・施工区分・DXF・印刷）
const {chromium}=require('playwright');const A=require('assert');const D=((process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/');(async()=>{const b=await chromium.launch();const p=await(await b.newContext({viewport:{width:1300,height:850}})).newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.setDefaultTimeout(5000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const E=(f,a)=>p.evaluate(f,a);
await E(()=>{commit(()=>{buildSheet({size:'A4',scale:1,fields:{title:'t'}});const S=(n,x,y)=>ktAddSym(KT_SYMS.flatMap(g=>g.items).find(q=>q.n===n),{x,y});window.I={P:S('電気錠制御盤',90,160),E:S('電気錠',120,110),C:S('カードリーダー',150,110),N:S('電気錠',200,110)};const w=(a,b,c)=>{const id=nid('e');doc.ents[id]={id,type:'wire',a:ENT(a).p,b:ENT(b).p,sa:true,sb:true,w:c,layer:'L0'};return id};I.w=w(I.P,I.E,'c1');I.v=w(I.P,I.C,'c2');const r=nid('e');doc.ents[r]={id:r,type:'room',ps:[ENT(I.E).p,ENT(I.C).p],n:'会議室1',layer:'L0'};I.r=r});fitView();$('#pal-toggle')?.offsetParent&&$('#pal-toggle').click()});
const S=(x,y)=>E(([x,y])=>{const r=cv.getBoundingClientRect(),q=toS({x,y});return [q.x+r.left,q.y+r.top]},[x,y]);const click=async(x,y,o)=>{const q=await S(x,y);await p.mouse.move(q[0]-3,q[1]);await p.mouse.move(q[0],q[1]);await p.mouse.click(q[0],q[1],o)};
const ins=(k='w')=>E(k=>(ENT(I[k]).in||[]).map(x=>[x.k,x.end,x.d,x.kb||''].join()),k);const spot=(i,k='w')=>E(([i,k])=>{const e=ENT(I[k]);return ktInSpots(e,ktRoutes().get(I[k]).pts,ktZ()).find(s=>s.x===e.in[i]).M},[i,k]);
const route=()=>E(()=>JSON.stringify([I.w,I.v].map(i=>ktRoutes().get(i).pts)));const before=await route();
// 電気錠を押すと、すぐそばの線の途中に入る。2 つ目はその外側。通り道は変わらない
await E(()=>setTool('ktsym'));const choose=n=>p.locator('#kt-bar button',{hasText:n}).last().click();await choose('通電金具');await click(120,110);A.deepEqual(await ins(),['tk,b,4,']);
await click(120,110);A.equal((await ins()).length,1);A(/もう付いて/.test(await p.innerText('body')));
await choose('2線変換アダプター');await click(120,110);A.deepEqual(await ins(),['tk,b,4,','ad,b,10.5,']);A.equal(await route(),before);
const m=await spot(0);A(Math.abs(m.x-120)<.01&&Math.abs(m.y-119)<.01,JSON.stringify(m));
// 線のない電気錠には付かず、知らせる。何もない所には、ふつうの記号として置ける
const n0=await E(()=>Object.keys(doc.ents).length);await click(200,110);A.equal(await E(()=>Object.keys(doc.ents).length),n0);A(/先に「配線」/.test(await p.innerText('body')));
await click(230,150);A.equal(await E(()=>Object.values(doc.ents).filter(e=>e.type==='sym'&&e.k==='ad').length),1);await p.keyboard.press('Control+z');
// 線の上を押しても入る。線は切れて描かれる（箱の中を通らない）
const q=await E(()=>{const p=ktRoutes().get(I.v).pts;return G.mid(p[p.length-2],p[p.length-1])});await click(q.x,q.y);A.equal((await ins('v')).length,1);
A(await E(()=>[I.w,I.v].every(id=>{const e=ENT(id),R=ktRoutes().get(id),S=ktInSpots(e,R.pts,ktZ());return ktWireParts(e,R,ktZ()).lines.filter(([a,b])=>Math.abs(a.x-b.x)<1e-6||Math.abs(a.y-b.y)<1e-6).every(([a,b])=>S.every(s=>{const m=G.mid(a,b);return Math.abs(m.x-s.M.x)>=2.4||Math.abs(m.y-s.M.y)>=2.4}))})),'線が記号の中を通っている');
await p.screenshot({path:D+'r7ba.png'});await p.keyboard.press('Control+z');A.equal((await ins('v')).length,0);
// 電気錠を動かすと付いてくる
await E(()=>setTool('select'));await E(()=>commit(()=>{PT(ENT(I.E).p).x-=5;PT(ENT(I.E).p).y-=10}));const m2=await spot(0);A(Math.abs(m2.x-115)<.01&&Math.abs(m2.y-109)<.01,JSON.stringify(m2));await p.keyboard.press('Control+z');
// 記号だけを動かす・記号だけを消す
const a1=await spot(1),s1=await S(a1.x,a1.y),s2=await S(a1.x,a1.y+6);await p.mouse.move(...s1);await p.mouse.down();await p.mouse.move(s1[0],s1[1]-5);await p.mouse.move(...s2,{steps:4});await p.mouse.up();const d=await E(()=>ENT(I.w).in[1].d);A(d>=15&&d<=18,'d='+d);A.equal(await route(),before);
const a2=await spot(1);await click(a2.x,a2.y);await p.screenshot({path:D+'r7bb.png'});await p.keyboard.press('Delete');A.deepEqual(await ins(),['tk,b,4,']);A(await E(()=>!!ENT(I.w)));await p.keyboard.press('Control+z');A.equal((await ins()).length,2);
// 線を押して Delete なら、線ごと
await E(()=>{sel=new Set(['e:'+I.w]);deleteSelection()});A(await E(()=>!ENT(I.w)));await p.keyboard.press('Control+z');
// 施工区分: 記号だけに色が付き、表に行ができる
await E(()=>{setTool('ktkb')});await p.click('#kt-bar [data-k=k1]');const a3=await spot(0);await click(a3.x,a3.y);A(/tk,b,4,k1/.test((await ins())[0]));A.equal(await E(()=>ENT(I.w).kb||''),'');
await p.click('#kt-bar [data-k=k2]');const w1=await E(()=>{const p=ktRoutes().get(I.w).pts;return G.mid(p[0],p[1])});await click(w1.x,w1.y);A.equal(await E(()=>ENT(I.w).kb),'k2');A(/k1/.test((await ins())[0]));
A(await E(()=>[...ktWorkAuto()].some(([k,v])=>k==='通電金具'&&[...v.k].join()==='k1')));await E(()=>setTool('select'));
// 右クリックで消す・区分
await click(a3.x,a3.y,{button:'right'});A(/通電金具を消す/.test(await p.innerText('#pop-menu')));await p.keyboard.press('Escape');
// 組で増やす: 盤への線に付いた記号も増える。元と別の物になる
await E(()=>{setTool('select');sel=new Set(['e:'+I.r]);ktDupAct()});await p.fill('#kt-bar [name=n]','2');await p.screenshot({path:D+'r7bc.png'});await p.click('#kt-bar .ok');A.equal(await E(()=>Object.values(doc.ents).filter(e=>e.type==='wire'&&e.in?.length===2).length),3);
A.equal(await E(()=>{const l=Object.values(doc.ents).filter(e=>e.in);commit(()=>ktInPaint([{id:l[0].id,i:0}],'k3'));return l.slice(1).map(e=>ENT(e.id).in[0].kb).join()}),'k1,k1');
// 凡例に 1 つずつ
A.deepEqual(await E(()=>ktUsed(true).syms.filter(s=>KT_SHAPES[s.k].in).map(s=>s.n).sort()),['2線変換アダプター','通電金具']);
// まとめて付け外し
await E(()=>{const l=Object.values(doc.ents).filter(e=>e.type==='sym'&&e.t==='E'&&ktInWires(e.id).length).map(e=>e.id);window.L=l;ktInRow(l)[0].opts[0].act()});A.equal(await E(()=>Object.values(doc.ents).filter(e=>ktIns(e).some(x=>x.k==='tk')).length),0);await E(()=>ktInRow(L)[0].opts[0].act());A.equal(await E(()=>Object.values(doc.ents).filter(e=>ktIns(e).some(x=>x.k==='tk')).length),3);
// コピー貼り付け・鏡写し・保存して開き直し・DXF
A.equal(await E(()=>{const n=()=>Object.values(doc.ents).filter(e=>ktIns(e).length).length,a=n();const c=extract([I.P,I.E,I.w]);commit(()=>insertClip(c,0,-200));return n()-a}),1);
A(await E(()=>{const d=JSON.parse(JSON.stringify(doc));return Object.values(d.ents).some(e=>e.in?.[0].k)}));
await p.reload();await p.waitForTimeout(500);A(await E(()=>ktInAll().length)>5,'開き直すと消えた');
A(await E(()=>Object.values(doc.ents).filter(e=>e.type==='wire').every(e=>{const x=ktInSpots(e,ktRoutes().get(e.id).pts,ktZ());return x.length===ktIns(e).length&&x.every(s=>[s.M.x,s.M.y].every(Number.isFinite))})));
// DXF: 四角・線と、区分の色で出る
A(await E(()=>{const t=new TextDecoder('latin1').decode(exportDXF({}));return t.length>1000&&/\nLINE/.test(t)&&!/NaN|undefined/.test(t)}));
A.deepEqual(errs,[]);console.log('OK');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
