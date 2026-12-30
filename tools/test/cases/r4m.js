const {chromium}=require('playwright');const A=require('assert');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1500,height:900}});p.setDefaultTimeout(5000);p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
await p.evaluate(()=>{doc=newDoc();const q=[[50,30],[140,30],[140,270],[50,270]].map(([x,y])=>addPt(x,y));q.forEach((a,i)=>addLine(a,q[(i+1)%4]));addCircle(addPt(250,150),30);cleanup();reanalyze();fitView();view.s=2;view.cx=150;view.cy=150;sel.clear();setTool('line');redraw()});
const at=(x,y)=>p.evaluate(([x,y])=>{const s=toS({x,y}),r=cv.getBoundingClientRect();return[s.x+r.left,s.y+r.top]},[x,y]);
const mv=async(x,y)=>p.mouse.move(...await at(x,y));const ck=async(x,y)=>{await mv(x,y);await p.mouse.down();await p.mouse.up()};
const h=()=>p.evaluate(()=>({l:hud.inputs?0:0,a:[...document.querySelectorAll('#hud input')].map(i=>i.value)}));
const last=()=>p.evaluate(()=>{const l=Object.values(doc.ents).filter(e=>e.type==='line').pop(),a=PT(l.a),b=PT(l.b);return{a:+(Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI).toFixed(6),bx:+b.x.toFixed(4),by:+b.y.toFixed(4),len:Math.hypot(b.x-a.x,b.y-a.y),cons:Object.values(doc.cons).filter(c=>c.e===l.id||c.p===l.b).map(c=>c.type).sort().join()}});
const draw=async(a,q,sh=true)=>{await p.evaluate(()=>{if(tool.name!=='line')setTool('line')});await ck(...a);await mv((a[0]+q[0])/2,(a[1]+q[1])/2);if(sh)await p.keyboard.down('Shift');await ck(...q);if(sh)await p.keyboard.up('Shift');await p.keyboard.press('Escape');return last()};
// 図の状態: 左の辺から 28.84° → 30°、押した瞬間・離した瞬間にも変わる
await p.evaluate(()=>setTool('line'));await ck(50,122);await mv(120,160.5);const a0=(await h()).a;await p.keyboard.down('Shift');const a1=(await h()).a;await p.keyboard.up('Shift');const a2=(await h()).a;console.log(a0,a1,a2);A.equal(+a1[1],30);A.notEqual(+a0[1],30);A.deepEqual(a0,a2);await p.keyboard.press('Escape');
for(const g of [0,15,30,45,60,75,90,105,135,165,180,-15,-45,-90,-120]){const r=(g+4)*Math.PI/180,z=await draw([200,60],[200+45*Math.cos(r),60+45*Math.sin(r)]);A(Math.abs(((z.a-g)%360+360)%360)<1e-5||Math.abs(((z.a-g)%360+360)%360-360)<1e-5,g+' '+JSON.stringify(z));A.equal(/hor|ver/.test(z.cons),g%90===0,g+z.cons);await p.keyboard.press('Control+z')}
// 向かいの辺・円の上で止まる
let z=await draw([50,122],[139,173]);console.log(z);A.equal(z.a,30);A.equal(z.bx,140);A(/on/.test(z.cons));await p.keyboard.press('Control+z');
z=await draw([200,60],[222,138]);console.log(z);A.equal(z.a,75);A(Math.abs(Math.hypot(z.bx-250,z.by-150)-30)<1e-3);A(/on/.test(z.cons));await p.keyboard.press('Control+z');
// 押さなければ今までどおり
z=await draw([200,60],[240,83],false);A(Math.abs(z.a-29.9)<.3&&z.a!==30);await p.keyboard.press('Control+z');
// 長さを打ってから Shift
await p.evaluate(()=>setTool('line'));await ck(200,60);await mv(240,85);await p.keyboard.type('40');await p.keyboard.down('Shift');await mv(241,85);await p.keyboard.up('Shift');await p.keyboard.down('Shift');await p.keyboard.press('Enter');await p.keyboard.up('Shift');await p.keyboard.press('Escape');z=await last();console.log(z);A(Math.abs(z.len-40)<1e-6&&Math.abs(z.a-30)<1e-5);
A(await p.evaluate(()=>{reanalyze();return solveAll()&&!analysis.redundant}));await b.close()})().catch(e=>{console.log('FAIL',e.stack);process.exit(1)})
