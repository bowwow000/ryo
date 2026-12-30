// 0.59.0: 指の長押し = 右クリックのメニュー。描いている途中・指の移動・2 本指・タップの邪魔をしない
const {chromium}=require('playwright');const A=require('assert');(async()=>{const b=await chromium.launch();
const cx=await b.newContext({viewport:{width:390,height:740},hasTouch:true,isMobile:true,deviceScaleFactor:2});const p=await cx.newPage();p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});
await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
await p.evaluate(()=>{closeNewDialog();document.querySelector('#palette').classList.add('collapsed');commit(()=>{addLine(addPt(-50,20),addPt(50,20));addCircle(addPt(0,-30),15);});fitView();setTool('select');view.s*=.7;redraw();});
const cdp=await cx.newCDPSession(p),W=(n)=>p.waitForTimeout(n);
const at=(x,y)=>p.evaluate(([x,y])=>{const s=toS({x,y}),r=cv.getBoundingClientRect();return[s.x+r.left,s.y+r.top]},[x,y]);
const T=(type,pts=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map((q,i)=>({x:q[0],y:q[1],id:i}))});
const hold=async(q,ms=650)=>{await T('touchStart',[q]);await W(ms);await T('touchEnd');await W(120);};
const S=()=>p.evaluate(()=>({m:document.querySelector('#pop-menu')?.innerText||null,held:!!document.querySelector('#pop-menu.held'),sel:[...sel],n:Object.keys(doc.ents).length,tool:tool.name,tn:tool.n||0,x:+view.cx.toFixed(3),s:view.s,geo:Object.values(doc.pts).map(q=>[q.x,q.y].map(v=>+v.toFixed(3))).join()}));
const close=()=>p.evaluate(()=>closeMenu());
const line=await at(25,20),empty=await at(-40,-10);let s=await S();const g0=s.geo;
// 図形の上: その図形のメニュー。指を離しても残り、図形は動かない
await T('touchStart',[line]);await W(300);A.equal((await S()).m,null);await W(350);s=await S();A(/線の種類/.test(s.m));A(s.held);await p.screenshot({path:'shots/t74-line.png'});
await T('touchMove',[[line[0]+40,line[1]+40]]);await T('touchEnd');await W(150);s=await S();A(/線の種類/.test(s.m));A(!s.held);A.equal(s.geo,g0);A.equal(s.sel.length,1);
// 何もない所: よく使う道具。選んだものはそのまま（コピー・削除に使える）
await close();await hold(empty);s=await S();A(/全体表示/.test(s.m)&&/線分/.test(s.m));A.equal(s.sel.length,1);await p.screenshot({path:'shots/t74-empty.png'});
await p.locator('#pop-menu button',{hasText:'線分'}).tap();await W(80);A.equal((await S()).tool,'line');
// 画面の右下の端でも、指の下に出た項目は押されない
await p.evaluate(()=>setTool('select'));const br=await p.evaluate(()=>{const r=cv.getBoundingClientRect();return[r.right-12,r.bottom-60]});const u0=await p.evaluate(()=>undoStack.length);
await hold(br);s=await S();A(s.m);A.equal(s.tool,'select');A.equal(await p.evaluate(()=>undoStack.length),u0);await close();
// 線: 引く前の長押しはメニュー（点は置かない）。引いている途中は、ゆっくり押しても点が置かれるだけ
await p.evaluate(()=>setTool('line'));await hold(empty);s=await S();A(s.m);A.equal(s.tn,0);await close();
await p.touchscreen.tap(...empty);await W(60);A.equal((await S()).tn,1);
await hold(await at(-40,0),800);s=await S();A.equal(s.m,null);A.equal(s.n,3);
await p.evaluate(()=>{setTool('select');undo();});
// 寸法: 途中は出ない
await p.evaluate(()=>setTool('dim'));await p.touchscreen.tap(...line);await W(60);A.equal((await S()).tn,1);
await hold(await at(0,30),800);s=await S();A.equal(s.m,null);A(await p.evaluate(()=>!!dimEdit));await p.evaluate(()=>{dimEdit.finish();setTool('select');sel.clear();});
const dq=await p.evaluate(()=>{const r=cv.getBoundingClientRect(),q=dimBoxes[0];return[(q.x0+q.x1)/2+r.left,(q.y0+q.y1)/2+r.top]});
await hold(dq);s=await S();A(/値を変更/.test(s.m));await p.screenshot({path:'shots/t74-dim.png'});const bx=await p.locator('#pop-menu').boundingBox();A(bx.x>=0&&bx.x+bx.width<=390&&bx.y>=0&&bx.y+bx.height<=740);
await close();await p.evaluate(()=>{sel.clear();undo();redraw();});
// ふつうのタップ・少し長めのタップ・囲む・動かす は今までどおり
await p.touchscreen.tap(...line);await W(60);A.equal((await S()).sel.length,1);await p.touchscreen.tap(...empty);await W(60);A.equal((await S()).sel.length,0);
await hold(line,350);s=await S();A.equal(s.m,null);A.equal(s.sel.length,1);await W(450);
const drag=async(a,c,wait)=>{await T('touchStart',[a]);await W(wait);for(let i=1;i<=5;i++){await T('touchMove',[[a[0]+(c[0]-a[0])*i/5,a[1]+(c[1]-a[1])*i/5]]);await W(25);}await T('touchEnd');await W(80);};
for(const w of [10,250]){await drag(await at(-60,40),await at(60,-60),w);s=await S();A.equal(s.m,null);A.equal(s.sel.filter(k=>k[0]==='e').length,2);await p.touchscreen.tap(...empty);await W(500);}
await drag(line,await at(25,30),250);s=await S();A.equal(s.m,null);A.notEqual(s.geo,g0);A(Math.abs(await p.evaluate(()=>Object.values(doc.pts).find(q=>q.x<-40).y)-30)<.5);await p.evaluate(()=>undo());A.equal((await S()).geo,g0);
// 2 本指: 1 本目を置いて 0.3 秒後でも移動・拡大。長く押してもメニューは出ない
s=await S();const c=[195,350];await T('touchStart',[c]);await W(300);await T('touchStart',[c,[c[0]+60,c[1]]]);await T('touchMove',[c,[c[0]+120,c[1]]]);await W(700);const z=await S();A.equal(z.m,null);A(z.s>s.s*1.5);await T('touchEnd');await W(80);A.equal((await S()).geo,g0);
// 長押しのあと、次のタップがふつうに効く
await p.evaluate(()=>{fitView();sel.clear();});await hold(await at(-40,-10));await close();await p.touchscreen.tap(...await at(25,20));await W(80);A.equal((await S()).sel.length,1);
console.log('ok');await b.close()})().catch(e=>{console.log(e.message,e.stack.split('\n').find(l=>/t74/.test(l)));process.exit(1)})
