// 円の中心とふちの寸法
const {chromium}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1300,height:850}});const er=[];p.on('pageerror',e=>er.push(e.message));p.setDefaultTimeout(4000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);const E=(f,a)=>p.evaluate(f,a);
const go=async()=>{await E(()=>{doc=newDoc();const q=(x,y)=>addPt(x,y);window.L=addLine(q(0,-60),q(0,60));window.C1=addCircle(q(50,10),15);window.C2=addCircle(q(110,-20),10);for(const i of [L]){doc.pts[ENT(i).a].fixed=doc.pts[ENT(i).b].fixed=true}solveAll();reanalyze();sel.clear();view.cx=60;view.cy=0;view.s=4;setTool('dim');redraw()});await p.waitForTimeout(60)};
const at=(x,y)=>E(([x,y])=>{const s=toS({x,y}),r=cv.getBoundingClientRect();return[s.x+r.left,s.y+r.top]},[x,y]),clk=async(x,y,sh)=>{if(sh)await p.keyboard.down('Shift');const q=await at(x,y);await p.mouse.move(q[0]-3,q[1]-2);await p.mouse.move(...q);await p.mouse.down();await p.mouse.up();if(sh)await p.keyboard.up('Shift');await p.waitForTimeout(40)};
const last=()=>E(()=>{const l=Object.values(doc.cons).filter(isDim),c=l[l.length-1];return c&&{t:c.type,v:+c.v.toFixed(3),f:c.f===C1?'C1':c.f===C2?'C2':c.f,g:c.g===C2?'C2':c.g===C1?'C1':c.g,fk:c.fk,gk:c.gk}}),pos=()=>E(()=>[C1,C2].map(i=>[PT(ENT(i).c).x,PT(ENT(i).c).y,ENT(i).r].map(v=>+v.toFixed(3))));
const val=async v=>{await p.keyboard.press('Control+a');await p.keyboard.type(String(v));await p.keyboard.press('Enter');await p.waitForTimeout(60)};
// 線 → 中心 / 近いふち / 遠いふち
for(const [x,y,v0,set,cx] of [[50,10,50,70,70],[35,10,35,20,35],[65,10,65,90,75]]){await go();await clk(0,-30);await clk(x,y,x!==50);await clk(20,40);const d=await last();A.equal(d.v,v0);A.equal(d.t,'pldist');A.equal(!!d.f,x!==50);if(x!==50)await p.screenshot({path:D+'r5n'+(x===35?'a':'b')+'.png'});await val(set);const q=(await pos())[0];A(Math.abs(q[0]-cx)<1e-3||Math.abs(q[2]-15)>1e-3,JSON.stringify(q));A(Math.abs(q[0]+(x===50?0:x===35?-q[2]:q[2])-set)<1e-3,JSON.stringify(q))}
// 円 → 円: ふち同士（横）、中心 → ふち。円から始めて線へ
await go();await clk(65,10,1);await clk(100,-20,1);await clk(83,50);let d=await last();A.deepEqual([d.t,d.v],['hdist',35]);await val(40);let q=await pos();A(Math.abs(q[1][0]-q[1][2]-q[0][0]-q[0][2]-40)<1e-3);
await go();await clk(50,10);await clk(110,-10,1);await clk(20,0);d=await last();A.deepEqual([d.t,d.v],['vdist',20]);
await go();await clk(35,10,1);await clk(0,-30);await clk(20,40);A.equal((await last()).v,35);
// 斜め
await go();await clk(50,10);await clk(100,-20,1);await clk(80,-5);d=await last();A.equal(d.t,'dist');A(Math.abs(d.v-(Math.hypot(60,30)-10))<1e-3);await val(70);q=await pos();A(Math.abs(Math.hypot(q[1][0]-q[0][0],q[1][1]-q[0][1])-q[1][2]-70)<1e-3);
// 円だけなら直径。φ を変えてもふちの寸法は保つ
await go();await clk(35,10);await clk(50,40);d=await last();A.equal(d.t,'dia');await val(30);await clk(0,-30);await clk(35,10,1);await clk(20,50);await val(35);await E(()=>{const c=Object.values(doc.cons).find(c=>c.type==='dia');commit(()=>{c.v=20})});q=await pos();A(Math.abs(q[0][0]-q[0][2]-35)<1e-3&&Math.abs(q[0][2]-10)<1e-3,JSON.stringify(q));
// コピー・保存・DXF・元に戻す
A(await E(()=>{const n=Object.keys(doc.cons).length;selectAll();const c=extract([L,C1]);commit(()=>{insertClip(c,0,300)});const l=Object.values(doc.cons).filter(c=>c.type==='pldist');return l.length===2&&l[1].f!==C1&&!!ENT(l[1].f)&&Math.abs(measureDim({...l[1]}).v-35)<1e-3}));A(await E(()=>/35/.test(JSON.stringify(dimGeom(Object.values(doc.cons).find(c=>c.type==='pldist'),1).str))));
// 小さい円でも両方押せる
await go();await E(()=>{commit(()=>{window.C3=addCircle(addPt(60,45),2)});reanalyze()});A.equal(await E(()=>{const s=toS({x:60,y:45});return tool.pick(s.x,s.y)[0]}),'p');A.equal(await E(()=>{const s=toS({x:62,y:45});return tool.pick(s.x,s.y)}),await E(()=>'e:'+C3));
// Shift なしは、円のどこを押しても中心。円 → 線、円 → 円も
await go();await clk(0,-30);await clk(35,10);await clk(20,40);d=await last();A.deepEqual([d.t,d.v,d.f],['pldist',50,undefined]);await p.keyboard.press('Escape');await p.keyboard.press('Escape');
// 右クリックで測る所を変える。形は動かない
const q0=await pos();for(const [l,v] of [['手前のふち',35],['向こうのふち',65],['円の中心',50]]){await E(()=>{dimMenu(Object.values(doc.cons).find(c=>c.type==='pldist').id,400,300)});if(v===35)await p.screenshot({path:D+'r5nc.png'});await p.locator('#pop-menu button',{hasText:l}).click();d=await last();A.equal(d.v,v,l);A.deepEqual(await pos(),q0)}
await go();await clk(35,10);await clk(0,-30);await clk(20,40);A.deepEqual([(await last()).v,(await last()).f],[50,undefined]);await go();await clk(35,10);await clk(100,-20);await clk(83,50);d=await last();A.deepEqual([d.t,d.v],['hdist',60]);await E(()=>dimMenu(Object.values(doc.cons).find(c=>c.type==='hdist').id,400,300));A.equal(await p.locator('#pop-menu button',{hasText:'手前のふち'}).count(),2);await p.locator('#pop-menu button',{hasText:'手前のふち'}).last().click();A((await last()).v===45||(await last()).v===50,JSON.stringify(await last()));
// 円だけ押して離れた所 = 直径
// 円を消すと寸法も消える
await go();await clk(0,-30);await clk(35,10,1);await clk(20,40);await p.keyboard.press('Escape');await E(()=>{commit(()=>{delete doc.ents[C1]})});A.equal(await last(),undefined);
A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.log('NG',e.message.slice(0,500),e.stack.split('\n').find(l=>/r5n\.js/.test(l)));process.exit(1)});
