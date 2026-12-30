// 配線の左右対称
const {chromium}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch(),er=[];const p=await(await b.newContext({viewport:{width:1300,height:850}})).newPage();p.on('pageerror',e=>er.push(e.message));p.setDefaultTimeout(4000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);const E=(f,a)=>p.evaluate(f,a);
const at=(x,y)=>E(([x,y])=>{const r=cv.getBoundingClientRect(),q=toS({x,y});return[q.x+r.left,q.y+r.top]},[x,y]);
// 線分: 続けて引いた線は、最後の線を消す
await E(()=>{commit(()=>{const s=(n,x,y)=>ktAddSym(KT_SYMS.flatMap(g=>g.items).find(q=>q.n===n),{x,y});window.I={P:s('電気錠制御盤',0,40),E:s('電気錠',-20,5),C:s('カードリーダー',20,5),M:s('自動扉',0,5)}});setTool('ktwire');fitView();view.s*=.6;redraw()});
// --- 対称。実際にクリックで引く
const wire=async(a,c)=>{for(const q of[a,c]){const w=await E(q=>{const s=PT(ENT(I[q]).p);return[s.x,s.y-(q==='P'?4.3*ktZ():0)]},q);await p.mouse.move(...await at(...w),{steps:3});await p.mouse.down();await p.mouse.up();await p.waitForTimeout(40)}return E(()=>Object.values(doc.ents).filter(e=>e.type==='wire').at(-1).id)};
const xs=()=>E(()=>{const z=ktZ();return Object.values(doc.ents).filter(e=>e.type==='wire').map(e=>{const R=ktRoutes().get(e.id),q=e.a===ENT(I.P).p?R.pts[0]:R.pts.at(-1);return +((q.x)/z).toFixed(2)})});
await E(()=>commit(()=>{for(const k in I)if(!ENT(I[k]))throw 1}));
const w1=await wire('P','E');A.deepEqual(await xs(),[0]);await wire('P','C');let v=await xs();console.log(v);A.equal(v.length,2);A(Math.abs(v[0]+v[1])<.01&&v[0]<-1,String(v));await p.screenshot({path:D+'r5xb.png'});
await p.keyboard.press('Control+z');A.deepEqual(await xs(),[0]);await p.keyboard.press('Control+y');A.deepEqual(await xs(),v);
await wire('P','M');v=await xs();console.log(v);A.equal(new Set(v).size,3);A(Math.abs(v.reduce((a,c)=>a+c))<.01,String(v));await p.screenshot({path:D+'r5xc.png'});
// 真下にまっすぐ → 横へもう 1 本。まっすぐのまま寄る
await E(()=>commit(()=>{for(const e of Object.values(doc.ents))if(e.type==='wire')delete doc.ents[e.id]}));await wire('P','M');A.deepEqual(await xs(),[0]);await wire('P','C');v=await xs();console.log(v);A(Math.abs(v[0]+v[1])<.01&&v[0],String(v));
const st=await E(()=>Object.values(doc.ents).filter(e=>e.type==='wire').map(e=>ktRoutes().get(e.id).pts));A.equal(st[0].length,2);A.equal(st[0][0].x,st[0][1].x);await p.screenshot({path:D+'r5xd.png'});
// 2 本目を消すと中心に戻る
await E(()=>commit(()=>{const l=Object.values(doc.ents).filter(e=>e.type==='wire');delete doc.ents[l[1].id]}));A.deepEqual(await xs(),[0]);
A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
