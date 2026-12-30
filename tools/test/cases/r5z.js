// Esc で「選択」だけが光る（作図線モードも切る。修正の道具は途中でも 1 回）
const {chromium}=require('playwright'),A=require('assert');(async()=>{const b=await chromium.launch(),er=[];
for(const url of['cad/','cad/?embed=1']){const p=await(await b.newContext({viewport:{width:1700,height:850}})).newPage();p.on('pageerror',e=>er.push(e.message));p.setDefaultTimeout(4000);await p.goto('http://localhost:8123/'+url);await p.waitForTimeout(400);const E=(f,a)=>p.evaluate(f,a);
const on=()=>E(()=>[...document.querySelectorAll('.rbtn.active')].map(x=>x.dataset.id).sort().join()),esc=()=>p.keyboard.press('Escape'),at=(x,y)=>E(([x,y])=>{const r=cv.getBoundingClientRect(),q=toS({x,y});return[q.x+r.left,q.y+r.top]},[x,y]),cl=async(x,y)=>{await p.mouse.move(...await at(x,y),{steps:2});await p.mouse.down();await p.mouse.up()};
await E(()=>{commit(()=>{const q=[[0,0],[60,0],[60,40]].map(([x,y])=>addPt(x,y));addLine(q[0],q[1]);addLine(q[1],q[2])});sel.clear();fitView();view.s*=.6;redraw();setTool('select')});
const cons=()=>E(()=>Object.values(doc.ents).map(e=>+!!e.cons+(e.construction?1:0)).join());const c0=await cons();
// 選択のまま作図線だけ光っている（いただいた画像の状態）
await p.keyboard.press('x');A.equal(await on(),'cons,select');await esc();A.equal(await on(),'select');A.equal(await E(()=>settings.construction),false);
// 作図線を描いて Esc 1 回 → 選択だけ。描いた線は作図線のまま、選んだ線も変わらない
await p.keyboard.press('x');await p.keyboard.press('l');await cl(5,15);await cl(35,20);await esc();A.equal(await on(),'select');const n=await E(()=>Object.keys(doc.ents).length);A.equal(n,3);const c1=await cons();A.equal(c1.split(',').slice(0,2).join(),c0);
await cl(30,0);A.equal(await E(()=>sel.size),1);await E(()=>{settings.construction=true;updateRibbon()});await esc();A.equal(await cons(),c1);A.equal(await on(),'select');
// 始点だけのときの Esc は、始点をやめるだけ（モードはそのまま）
await p.keyboard.press('x');await p.keyboard.press('l');await cl(5,30);await esc();A.equal(await on(),'cons,line');await esc();A.equal(await on(),'select');
// 修正の道具: 選んだだけ・途中。どちらも Esc 1 回
for(const t of['trim','offset','fillet','mirror',...(url==='cad/'?['tidy']:[])])for(const mid of[0,1]){await E(()=>{sel.clear();setTool('select');settings.construction=true;updateRibbon()});await E(t=>setTool(t),t);if(mid&&t!=='tidy'&&t!=='trim')await cl(30,0);await esc();A.equal(await on(),'select',t+mid);A.equal(await E(()=>tool.name),'select')}
A.equal(await E(()=>Object.keys(doc.ents).length),3);A.equal(await p.locator('#tidy-opts').count(),0);
await p.reload();await p.waitForTimeout(300);A.equal(await E(()=>!!settings.construction),false)}
A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
