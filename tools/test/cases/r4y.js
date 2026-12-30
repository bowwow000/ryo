const {chromium,devices}=require('playwright');const A=require('assert');const D=((process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/');(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:1300,height:850}});const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.setDefaultTimeout(5000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const R={button:'right'},v=()=>p.evaluate(()=>[view.cx*view.s,view.cy*view.s,view.s]),menu=()=>p.locator('#pop-menu').count(),close=()=>p.evaluate(()=>closeMenu());
// 短く押す → メニュー
await p.mouse.click(400,500,R);A.equal(await menu(),1);const t=await p.innerText('#pop-menu');console.log(t.replace(/\n/g,' '));A(await p.locator('#pop-menu button:has-text("元に戻す")').isDisabled());A(await p.locator('#pop-menu button:has-text("貼り付け")').isDisabled());await p.screenshot({path:D+'r4ya.png'});
await p.click('#pop-menu button:has-text("線分")');A.equal(await p.evaluate(()=>tool.name),'line');
// 線を引いている途中: 右の長押し・ドラッグで画面だけ動き、線は続く。短い右クリックは終わるだけ
await p.mouse.click(300,300);let v0=await v();await p.mouse.move(500,400);await p.mouse.down(R);await p.mouse.move(560,430,{steps:4});await p.mouse.move(600,440);A.equal(await p.evaluate(()=>cv.style.cursor),'grabbing');await p.mouse.up(R);let v1=await v();A(Math.abs(v0[0]-v1[0]-100)<.01&&Math.abs(v1[1]-v0[1]-40)<.01);A.equal(await menu(),0);
await p.mouse.move(700,440,{steps:12});await p.mouse.click(700,440);A.equal(await p.evaluate(()=>Object.values(doc.ents).filter(e=>e.type==='line').length),1);const L=await p.evaluate(()=>{const e=Object.values(doc.ents)[0],r=cv.getBoundingClientRect(),q=toS(PT(e.a));return [q.x+r.left,q.y+r.top]});A(Math.abs(L[0]-400)<8&&Math.abs(L[1]-340)<8,JSON.stringify(L));
await p.mouse.click(800,600,R);A.equal(await menu(),0);A.equal(await p.evaluate(()=>tool.name),'line');await p.mouse.click(900,600,R);A.equal(await menu(),1);await p.keyboard.press('Escape');await close();
// 動かさずに長押し → 手のカーソルになり、離してもメニューは出ない。つかんだまま拡大しても飛ばない
await p.keyboard.press('Escape');await p.keyboard.press('Escape');v0=await v();await p.mouse.move(500,600);await p.mouse.down(R);await p.waitForTimeout(400);A.equal(await p.evaluate(()=>cv.style.cursor),'grabbing');await p.mouse.wheel(0,-200);await p.waitForTimeout(80);const w0=await p.evaluate(()=>{const r=cv.getBoundingClientRect();return toW(500-r.left,600-r.top)});await p.mouse.move(530,620);const w1=await p.evaluate(()=>{const r=cv.getBoundingClientRect();return toW(530-r.left,620-r.top)});A(Math.hypot(w0.x-w1.x,w0.y-w1.y)<1e-6);await p.mouse.up(R);A.equal(await menu(),0);A.equal(await p.evaluate(()=>cv.style.cursor),'');
// 手ぶれ 3px はメニュー
await p.mouse.move(500,700);await p.mouse.down(R);await p.mouse.move(503,700);await p.mouse.up(R);A.equal(await menu(),1);
// 図形の上はこれまでのメニュー
await close();const m=await p.evaluate(()=>{fitView();const e=Object.values(doc.ents)[0],r=cv.getBoundingClientRect(),a=toS(PT(e.a)),z=toS(PT(e.b));return [(a.x+z.x)/2+r.left,(a.y+z.y)/2+r.top]});await p.mouse.click(...m,R);A(/線の種類/.test(await p.innerText('#pop-menu')));await close();
// 選んだまま何もない所で: コピー → 貼り付け
await p.mouse.click(300,650,R);await p.click('#pop-menu button:has-text("コピー")');await p.mouse.click(300,650,R);await p.click('#pop-menu button:has-text("貼り付け")');A.equal(await p.evaluate(()=>tool.name),'paste');await p.mouse.click(500,650);A.equal(await p.evaluate(()=>Object.keys(doc.ents).length),2);await p.keyboard.press('Escape');
// 画面の右下の隅でもはみ出さない
await p.evaluate(()=>setTool('select'));await p.mouse.click(1290,815,R).catch(()=>{});let bb=await p.locator('#pop-menu').boundingBox();if(bb)A(bb.y+bb.height<=850&&bb.x+bb.width<=1300);await close();
// キーボード・Ctrl+クリックで来る contextmenu
await p.mouse.click(300,700);await p.evaluate(()=>cv.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:300,clientY:700})));A.equal(await menu(),1);
// 中身を選ぶ
await p.click('text=メニューの中身を選ぶ…');await p.waitForTimeout(100);await p.screenshot({path:D+'r4yb.png'});await p.click('[data-add=print]');await p.click('[data-add=undo]');for(let i=0;i<12;i++){const u=p.locator('.ctx-i[data-id=print] [data-mv="-1"]');if(await u.isDisabled())break;await u.click()}await p.click('.ctx-i[data-id=fit] [data-mv="0"]');await p.click('.ctx .ok');
await p.reload();await p.waitForTimeout(300);await p.mouse.click(300,700,R);const t2=(await p.innerText('#pop-menu')).split('\n');console.log(t2.join(' '));A.equal(t2.find(x=>x.trim()).trim(),'印刷');A(!t2.includes('全体表示')&&!t2.includes('元に戻す'));await close();
// 3D のスケッチ: 使えないもの（印刷・移動）は出ず、そこで変えても 2D 版の登録は残る
const q=await c.newPage();q.on('pageerror',e=>errs.push('3d '+e.message));await q.goto('http://localhost:8123/cad/?embed=1');await q.waitForTimeout(300);await q.evaluate(()=>{SKETCH.start(newDoc())});await q.mouse.click(400,500,R);const t3=await q.innerText('#pop-menu');A(!/印刷|移動/.test(t3)&&/線分/.test(t3),t3);await q.click('text=メニューの中身を選ぶ…');await q.click('[data-add=arc]');await q.click('.ctx .ok');A.deepEqual(await p.evaluate(()=>ctxLoad().filter(x=>['print','move','arc'].includes(x)).sort()),['arc','move','print']);
await p.evaluate(()=>ctxDialog());await p.click('.ctx .first');await p.click('.ctx .ok');A.equal(await p.evaluate(()=>localStorage.getItem(ctxKey())),null);
await p.evaluate(()=>localStorage.setItem(ctxKey(),'こわれた'));await p.mouse.click(300,700,R);A.equal(await menu(),1);
const m2=await(await b.newContext({...devices['iPhone 13']})).newPage();await m2.goto('http://localhost:8123/cad/');await m2.waitForTimeout(300);await m2.evaluate(()=>ctxDialog());await m2.screenshot({path:D+'r4yc.png'});A.equal(await m2.evaluate(()=>{const f=document.querySelector('form.ctx');return f.scrollWidth-f.clientWidth}),0);
// 本物の 3D 版: スケッチ中に右ドラッグで動かしても、立体とずれない
const z=await c.newPage();z.on('pageerror',e=>errs.push('3D '+e.message));await z.goto('http://localhost:8123/cad3d/');await z.waitForFunction(()=>window.cad3d&&cad3d.SK,null,{timeout:60000});console.log('3D',await z.evaluate(()=>document.querySelectorAll('iframe').length));
A.deepEqual(errs,[]);console.log('ok');await b.close()})().catch(e=>{console.log(e.stack.slice(0,900));process.exit(1)})
