// 0.36.0: スマホの 3D。「スケッチを終了」がほかのボタンに隠れない（縦・横・途中の幅）、指の長押し = 右クリックのメニュー
const {chromium}=require('playwright');const A=require('assert');(async()=>{const b=await chromium.launch();const errs=[];
const open=async(w,h,touch=true)=>{const cx=await b.newContext({viewport:{width:w,height:h},hasTouch:touch,isMobile:touch,deviceScaleFactor:1});const p=await cx.newPage();p.on('pageerror',e=>errs.push(e.message));
await p.goto('http://localhost:8123/cad3d/');await p.waitForFunction(()=>window.cad3d?.SK,null,{timeout:40000});return{cx,p,W:(n)=>p.waitForTimeout(n)};};
const plate=(p)=>p.evaluate(()=>{cad3d.addTemplate(cad3d.TPL.find(t=>t.id==='eal19'),'flat');});
// ---- スケッチを終了 ----
const sizes=[[375,553],[390,664],[667,280],[844,300],[932,340],[800,1000],[1180,740],[1300,700],[1320,700]];
const {p,cx,W}=await open(390,664);
const sketch=async()=>{await p.evaluate(()=>{cad3d.startCmd('sketch');cad3d.cmd.feat.plane={kind:'origin',p:'XY'};cad3d.okCmd();});await p.waitForFunction(()=>document.body.classList.contains('sketching'));await W(150);};
await sketch();
const vis=(id)=>p.evaluate((id)=>{const r=document.getElementById(id).getBoundingClientRect();return[[4,r.height/2],[r.width/2,r.height/2],[r.width-4,r.height/2],[r.width/2,4],[r.width/2,r.height-4]].every(([x,y])=>document.elementFromPoint(r.x+x,r.y+y)?.id===id)&&r.right<=innerWidth;},id);
for(const [w,h] of sizes){await p.setViewportSize({width:w,height:h});await W(250);A(await vis('b-finish'),'終了 '+w);if(w>400)A(await vis('b-paste2d'),'2D 貼り付け '+w);
 const q=await p.evaluate(()=>{const f=document.getElementById('sk').contentWindow;return[cad3d.view.cam.zoom/(2*cad3d.view.k),f.eval('view.s'),f.eval('H')]});A(Math.abs(q[0]/q[1]-1)<1e-3,'3D と 2D の倍率 '+w+' '+q);A(q[2]>=110,'描く高さ '+w+' '+q[2]);await p.screenshot({path:`shots/t77-sk-${w}.png`});}
await p.setViewportSize({width:844,height:300});await W(200);
// ---- 長押し（スケッチの中 = 2D の画面）----
const cdp=await cx.newCDPSession(p),T=(type,pts=[])=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map((q,i)=>({x:q[0],y:q[1],id:i}))});
const hold=async(q,ms=650)=>{await T('touchStart',[q]);await W(ms);await T('touchEnd');await W(120);};
await hold([300,200]);A(await p.evaluate(()=>/線分/.test(document.getElementById('sk').contentDocument.querySelector('#pop-menu')?.innerText)),'スケッチの長押し');A(await p.evaluate(()=>document.getElementById('menu').hidden));await p.screenshot({path:'shots/t77-skmenu.png'});
await p.evaluate(()=>document.getElementById('sk').contentWindow.eval('closeMenu()'));
const br=await p.locator('#b-finish').boundingBox();await p.touchscreen.tap(br.x+br.width/2,br.y+br.height/2);await W(500);A(!await p.evaluate(()=>document.body.classList.contains('sketching')),'終了で抜ける');
// ---- 横向き: コマンドの OK が見える ----
await plate(p);await W(400);await p.evaluate(()=>cad3d.startCmd('extrude'));await W(150);const c=await p.evaluate(()=>{const m=document.getElementById('cmd'),r=m.getBoundingClientRect(),o=[...m.querySelectorAll('footer button')].pop().getBoundingClientRect();return{in:r.top>=0&&r.bottom<=innerHeight,hit:m.contains(document.elementFromPoint(o.x+o.width/2,o.y+o.height/2)),body:m.querySelector('.body').clientHeight}});A(c.in&&c.hit&&c.body>100,JSON.stringify(c));await p.screenshot({path:'shots/t77-cmd.png'});await p.evaluate(()=>cad3d.endCmd(false));
// ---- 長押し（3D）----
await p.setViewportSize({width:390,height:664});await W(300);await p.evaluate(()=>cad3d.view.home(0));await W(400);
const M=()=>p.evaluate(()=>{const m=document.getElementById('menu');return m.hidden?null:m.innerText}),close=()=>p.evaluate(()=>{document.getElementById('menu').hidden=true}),cam=()=>p.evaluate(()=>[...cad3d.view.cam.position.toArray(),cad3d.view.cam.zoom].map(v=>+v.toFixed(3)).join());
const on=await p.evaluate(()=>{const r=document.getElementById('cv').getBoundingClientRect(),v=cad3d.view;for(let y=80;y<r.height-40;y+=6)for(let x=60;x<r.width-60;x+=6){const h=v.pick(x,y,new Set(['region','edge','face','plane']),true);if(h?.k==='face')return[r.x+x,r.y+y];}});A(on);
const empty=[60,560];const c0=await cam();
await T('touchStart',[on]);await W(300);A.equal(await M(),null);await W(320);A(/スケッチ|フィレット/.test(await M()));A(await p.evaluate(()=>document.getElementById('menu').classList.contains('held')));
await T('touchMove',[[on[0]+60,on[1]+30]]);await T('touchEnd');await W(150);A(await M());A.equal(await cam(),c0,'長押しのあと指を動かしても回らない');A.equal(await p.evaluate(()=>cad3d.sel.length),1);A(!await p.evaluate(()=>document.getElementById('menu').classList.contains('held')));await p.screenshot({path:'shots/t77-face.png'});
// 項目を押せる
await W(300);await p.locator('#menu button',{hasText:'フィレット'}).first().tap();await W(150);A.equal(await p.evaluate(()=>cad3d.cmd?.type),'fillet');
await hold([200,300]);A(/OK/.test(await M()));await close();await p.evaluate(()=>cad3d.endCmd(false));
// 何もない所・右下の端
await hold(empty);A(/全体を表示/.test(await M()));A(/✓/.test(await M()));const mb=await p.locator('#menu').boundingBox();A(mb.x>=0&&mb.y>=0&&mb.x+mb.width<=390&&mb.y+mb.height<=664);await p.screenshot({path:'shots/t77-empty.png'});await close();
const n0=await p.evaluate(()=>JSON.stringify(cad3d.D));await hold([380,600]);A(await M());A.equal(await p.evaluate(()=>JSON.stringify(cad3d.D)),n0);await close();
// 少し揺れても出て、向きは変わらない
await T('touchStart',[empty]);for(const d of [2,4,5]){await W(60);await T('touchMove',[[empty[0]+d,empty[1]+d]]);}await W(500);A(await M());await T('touchEnd');await W(100);A.equal(await cam(),c0);await close();await W(350);
// 回す（すぐ・少し止めてから）・2 本指: メニューは出ず、これまでどおり動く
for(const w of [10,300]){const a=await cam();await T('touchStart',[[200,300]]);await W(w);for(let i=1;i<=6;i++){await T('touchMove',[[200+i*10,300]]);await W(20);}await W(700);A.equal(await M(),null);await T('touchEnd');await W(60);A.notEqual(await cam(),a);}
{const z=await p.evaluate(()=>cad3d.view.cam.zoom);await T('touchStart',[[150,300]]);await W(200);await T('touchStart',[[150,300],[210,300]]);await W(600);A.equal(await M(),null);for(let i=1;i<=6;i++){await T('touchMove',[[150-i*8,300],[210+i*8,300]]);await W(20);}await T('touchEnd');await W(80);A.equal(await M(),null);A(await p.evaluate(()=>cad3d.view.cam.zoom)>z*1.3);}
// 長押しのあとも、回す・タップがふつうに効く
await hold(empty);await p.touchscreen.tap(375,600);await W(450);A.equal(await M(),null);{const a=await cam();await T('touchStart',[[200,300]]);for(let i=1;i<=6;i++){await T('touchMove',[[200+i*10,300]]);await W(20);}await T('touchEnd');await W(60);A.notEqual(await cam(),a,'長押しのあとの回転');}
// キューブ・タブ・履歴・一覧
const mid=async(s)=>{const r=await p.locator(s).first().boundingBox();return[r.x+r.width/2,r.y+r.height/2]};const c1=await cam();
await hold(await mid('#viewcube .cube'));A(/支点/.test(await M()));await W(350);A.equal(await cam(),c1,'キューブの長押しで向きが変わらない');await close();
await hold(await mid('#tabs3 .tab'));A(/複製/.test(await M()));await close();
await hold(await mid('#tl [data-i]'));A(/抑制/.test(await M()));await close();
await W(350);await p.locator('#browser [data-fold=b]').click();await hold(await mid('#browser .bi[data-k=body] span'));A(/ボディを隠す/.test(await M()));await close();await cx.close();
// ---- パソコンの右クリックは今までどおり ----
const q=await open(1400,800,false);await q.p.mouse.click(500,600,{button:'right'});A(/全体を表示/.test(await q.p.evaluate(()=>document.getElementById('menu').innerText)));
A.deepEqual(errs,[]);console.log('ok');await b.close()})().catch(e=>{console.log(e.message,e.stack.split('\n').find(l=>/t77/.test(l)));process.exit(1)})
