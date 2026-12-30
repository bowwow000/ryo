// 拘束の記号の右クリック → 削除
const {chromium}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch(),er=[];
const run=async(o,url)=>{const p=await(await b.newContext({viewport:{width:1200,height:800},...o})).newPage();p.on('pageerror',e=>er.push(e.message));p.setDefaultTimeout(4000);await p.goto('http://localhost:8123/'+url);await p.waitForTimeout(400);const E=(f,a)=>p.evaluate(f,a);
const box=t=>E(t=>{const g=glyphBoxes.find(g=>doc.cons[g.id].type===t),r=cv.getBoundingClientRect();return g&&{x:(g.x0+g.x1)/2+r.left,y:(g.y0+g.y1)/2+r.top,id:g.id}},t),types=()=>E(()=>Object.values(doc.cons).map(c=>c.type).sort().join()),txt=()=>E(()=>document.querySelector('#pop-menu')?.innerText||''),R=async q=>{await p.mouse.move(q.x-30,q.y-30);await p.mouse.move(q.x,q.y);await p.waitForTimeout(50);await p.mouse.down({button:'right'});await p.mouse.up({button:'right'});await p.waitForTimeout(60)};
await E(()=>{commit(()=>{const q=[[0,0],[80,0],[80,50],[0,50]].map(([x,y])=>addPt(x,y)),l=q.map((a,i)=>addLine(a,q[(i+1)%4]));addCon({type:'hor',e:l[0]});addCon({type:'ver',e:l[1]});addCon({type:'par',e:l[0],f:l[2]});addCon({type:'dia',e:addCircle(addPt(40,25),10),v:20})});sel.clear();fitView();setTool('select');document.querySelector('#pal-toggle')?.click()});await p.waitForTimeout(150);await E(()=>{fitView();view.s*=.7;redraw()});await p.waitForTimeout(80);
A.equal(await types(),'dia,hor,par,ver');
let q=await box('hor');await R(q);A.match(await txt(),/拘束: 水平[\s\S]*「水平」を削除/);A(!/元に戻す/.test(await txt()));await p.screenshot({path:D+'r5w.png'});await p.getByText('「水平」を削除').click();A.equal(await types(),'dia,par,ver');await p.keyboard.press('Control+z');A.equal(await types(),'dia,hor,par,ver');
// Esc・外を押す: 消えない
await R(await box('ver'));A.match(await txt(),/「垂直」を削除/);await p.mouse.click(300,700);A.equal(await txt(),'');A.equal(await types(),'dia,hor,par,ver');
// まとめて: 寸法も一緒に選ばれていても、消えるのは拘束だけ
await p.keyboard.press('Escape');await p.waitForTimeout(60);const v=await box('ver');await p.mouse.click(v.x,v.y);const h=await box('hor');await p.keyboard.down('Shift');await p.mouse.click(h.x,h.y);await p.keyboard.up('Shift');await E(()=>{sel.add('k:'+Object.values(doc.cons).find(c=>c.type==='dia').id);redraw()});await p.waitForTimeout(60);await R(await box('hor'));A.match(await txt(),/選んだ 2 個の拘束を削除/);await p.getByText('選んだ 2 個').click();A.equal(await types(),'dia,par');await p.keyboard.press('Control+z');
// 寸法・拘束の道具の間も使える。線を引く間は今までどおり
await E(()=>{sel.clear();setTool('con','hv')});await p.waitForTimeout(80);await R(await box('par'));A.match(await txt(),/「平行」を削除/);await p.getByText('「平行」を削除').click();A.equal(await types(),'dia,hor,ver');A.equal(await E(()=>tool.name),'con');
await E(()=>setTool('line'));await p.waitForTimeout(80);await R(await box('hor'));A.match(await txt(),/元に戻す/);await p.keyboard.press('Escape');await p.mouse.click(300,700);
// 記号を隠しているとき・図形の上・何もない所
await E(()=>{setTool('select');sel.clear();settings.glyphs=false;redraw()});await p.waitForTimeout(80);await R(h);A(!/拘束:/.test(await txt()));await p.keyboard.press('Escape');await p.close()};
await Promise.all([run({},'cad/'),run({},'cad/?embed=1')]);A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.log('NG',e.message.slice(0,700),(e.stack.match(/r5w.js:\d+:\d+/)||[])[0]);process.exit(1)});
