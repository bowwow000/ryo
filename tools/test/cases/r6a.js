// 電源の線: 配線種の印が付かないことを知らせる
const {chromium}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch(),er=[];
for(const v of[{width:1300,height:850},{width:390,height:780}]){const p=await(await b.newContext({viewport:v})).newPage();p.on('pageerror',e=>er.push(e.message));p.setDefaultTimeout(4000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);const E=(f,a)=>p.evaluate(f,a);
await E(()=>{commit(()=>{window.S=ktAddSym(KT_SYMS[0].items[0],{x:0,y:0})});setTool('ktwire')});
let dx=0;const open=()=>E(dx=>{const q=toS({x:0,y:0}),r=toS({x:dx*ktZ(),y:-25*ktZ()});tool.down({button:0},q.x,q.y);tool.up({button:0},q.x,q.y);tool.move(r.x,r.y);tool.down({button:0},r.x,r.y)},dx+=7),note=p.locator('.kt-ac'),last=()=>E(()=>{const e=Object.values(doc.ents).filter(e=>e.type==='wire').at(-1);return[e.w||'',e.to||'',!!e.arw].join()});
await open();A.equal(await note.isVisible(),false);await p.fill('[name=to]','制御器へ');A.equal(await note.isVisible(),false);await p.fill('[name=to]','ac100V');A.equal(await note.isVisible(),true);A.match(await note.innerText(),/CPEV0.9-3P/);await p.fill('[name=to]','AC100V');await p.screenshot({path:D+'r6a'+v.width+'.png'});
const bx=await p.locator('#new-dlg form').boundingBox();A(bx.x>=0&&bx.x+bx.width<=v.width);await p.click('#new-dlg .ok');A.equal(await last(),',AC100V,false');
// 2 回目は最初から AC100V なので、最初から出ている。消して別の行き先なら印が付く
await open();A.equal(await note.isVisible(),true);await p.fill('[name=to]','火報連動');A.equal(await note.isVisible(),false);await p.click('#new-dlg .ok');A.equal(await last(),'c1,火報連動,true');
// 「印を付けない」を選んでいるときは出さない
await E(()=>{ktCab=''});await open();await p.fill('[name=to]','AC100V');A.equal(await note.count(),0);await p.click('#new-dlg .no')}
A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
