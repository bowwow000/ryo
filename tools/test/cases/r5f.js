// 新しい配線: つなぐ点の印と、つく辺
const {chromium,devices}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch();const er=[];
const open=async(o)=>{const c=await b.newContext(o);const p=await c.newPage();p.on('pageerror',e=>er.push(e.message));p.setDefaultTimeout(5000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
await p.evaluate(()=>{commit(()=>{const s=(t,x,y,k='box')=>ktAddSym({k,t,n:t},{x,y});window.I={R:s('R',20,90),E:s('E',90,90),C:s('CR',90,40)}});const g=$('#pal-toggle');g&&g.offsetParent&&g.click();view.cx=55;view.cy=innerWidth<600?100:60;view.s=innerWidth<600?3.4:6;redraw();setTool('ktwire');window.zL=()=>{const e=Object.values(doc.ents).filter(e=>e.type==='wire').at(-1);if(!e)return null;const R=ktRoutes().get(e.id);return[R.sa,R.sb,e.da||'',e.db||'',Object.values(doc.ents).filter(e=>e.type==='wire').length].join()}});
p.S=(x,y)=>p.evaluate(([x,y])=>{const r=cv.getBoundingClientRect(),q=toS({x,y});return[q.x+r.left,q.y+r.top]},[x,y]);p.mv=async(x,y)=>p.mouse.move(...await p.S(x,y),{steps:8});p.L=()=>p.evaluate(()=>zL());return p};
const p=await open({viewport:{width:1300,height:850}});const cl=async()=>{await p.mouse.down();await p.mouse.up()};
// 元: まん中 = 自動、先: 上から
await p.mv(20,90);await p.screenshot({path:D+'r5fa.png'});await cl();await p.mv(90,60);await p.mv(90,41);await p.screenshot({path:D+'r5fb.png'});await cl();A.equal(await p.L(),'r,u,,u,1');
// 元: 下のふち → 先: 左から
await p.mv(20,86);await p.screenshot({path:D+'r5fc.png'});await cl();await p.mv(60,40);await p.mv(89,40);await p.screenshot({path:D+'r5fd.png'});await cl();A.equal(await p.L(),'d,l,d,l,2');
// ドラッグでつなぐ・右側へ回り込む
await p.mv(24,90);await p.mouse.down();await p.mv(60,105);await p.mv(110,105);await p.mv(110,90);await p.mv(91,90);await p.screenshot({path:D+'r5fe.png'});await p.mouse.up();A.equal(await p.L(),'r,r,r,r,3');
// 先の記号の中で別のふちへ
await p.mv(90,40);await cl();await p.mv(90,80);await p.mv(90,86);await p.mv(94,90);await cl();A.equal((await p.L()).split(',')[3],'r');
// 行き先を書く線も、ふちから
await p.mv(20,94);await cl();await p.mv(40,110);await cl();await p.fill('[name=to]','XA-02へ');await p.click('#new-dlg .ok');A.equal(await p.evaluate(()=>{const e=Object.values(doc.ents).find(e=>e.to);return e.da+ktRoutes().get(e.id).sa}),'uu');
await p.keyboard.press('Control+z');A.equal(await p.evaluate(()=>Object.values(doc.ents).some(e=>e.to)),false);
// スマホ: 軽く押す（まん中 = 自動、ふち = その辺）
const q=await open({...devices['iPhone 13']});await q.touchscreen.tap(...await q.S(20,90));await q.touchscreen.tap(...await q.S(90,90));A.equal(await q.L(),'r,l,,,1');await q.touchscreen.tap(...await q.S(20,90));await q.touchscreen.tap(...await q.S(90,36));A.equal((await q.L()).split(',')[3],'d');await q.screenshot({path:D+'r5ff.png'});
A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.log('NG',e.message.slice(0,700),e.stack.split('\n').find(l=>/r5f/.test(l)));process.exit(1)});
