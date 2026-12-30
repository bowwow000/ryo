const {chromium}=require('playwright');const A=require('assert');(async()=>{const b=await chromium.launch();
for(const touch of [false,true]){const cx=await b.newContext({viewport:{width:1300,height:900},hasTouch:touch});const p=await cx.newPage();p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
await p.evaluate(()=>{closeNewDialog();commit(()=>{addLine(addPt(-50,20),addPt(50,20));addLine(addPt(-30,-40),addPt(40,-40));});fitView();setTool('dim')});
const W=(n=60)=>p.waitForTimeout(n);
const scr=(x,y)=>p.evaluate(([x,y])=>{const s=toS({x,y}),r=cv.getBoundingClientRect();return[s.x+r.left,s.y+r.top]},[x,y]);
const box=(i)=>p.evaluate((i)=>{const r=cv.getBoundingClientRect(),q=dimBoxes[i];return[(q.x0+q.x1)/2+r.left,(q.y0+q.y1)/2+r.top]},i);
const st=()=>p.evaluate(()=>{const i=document.querySelector('#dim-edit');return i?[i.value,i.value.slice(i.selectionStart,i.selectionEnd),document.activeElement===i]:null});
const vals=()=>p.evaluate(()=>Object.values(doc.cons).filter(isDim).map(c=>+c.v.toFixed(3)));
const tap=async(q)=>{if(touch)await p.touchscreen.tap(...q);else{await p.mouse.move(...q);await p.mouse.click(...q);}await W(150)};
const place=async(a,c)=>{await tap(await scr(...a));await tap(await scr(...c));};
await place([-20,20],[-20,5]);A.deepEqual(await st(),['100','100',true]);
if(!touch){await p.mouse.dblclick(...await scr(-20,5));await W();A.deepEqual(await st(),['100','100',true]);await W(600);await p.mouse.dblclick(...await scr(-20,5));await W();A.deepEqual(await st(),['100','100',true]);}
await p.keyboard.press('Enter');await W();
await place([-10,-40],[-10,-25]);A.deepEqual(await st(),['70','70',true]);
let d0=await box(0);
if(!touch){await p.mouse.move(...d0);await W();A(await p.evaluate(()=>hoverKey&&hoverKey[0]==='k'),'写す寸法が水色');}
await tap(d0);A.deepEqual((await st()).slice(0,1),['100']);A((await st())[2]);await p.keyboard.type('/2+5');await p.keyboard.press('Enter');await W(120);
A.deepEqual(await vals(),[100,55]);
// 寸法ツールのまま: 水色・クリックで変更
d0=await box(0);if(!touch){await p.mouse.move(...d0);await W();A(await p.evaluate(()=>hoverKey&&hoverKey[0]==='k'),'重ねて水色');}
await tap(d0);A.deepEqual(await st(),['100','100',true]);await p.keyboard.type('80');await p.keyboard.press('Enter');await W(120);A.deepEqual(await vals(),[80,55]);
// 選択ツール: ダブルクリック→別の寸法をダブルクリックしても閉じない→外をクリックで閉じる
await p.evaluate(()=>setTool('select'));await W();
if(!touch){await p.mouse.dblclick(...await box(1));await W();A.equal((await st())[0],'55');await p.mouse.click(...await box(0));await W();A.equal((await st())[0],'80');await p.screenshot({path:'shots/r40.png'});
await p.mouse.click(...await scr(0,0));await W();A.equal(await st(),null);A.deepEqual(await vals(),[80,80]);A.equal(await p.evaluate(()=>dimEdit),null);   // 0.57.4: 外をクリックしたら、入れた値を使う（黙って捨てない）
await p.evaluate(()=>undo());await W();A.deepEqual(await vals(),[80,55]);await p.evaluate(()=>undo());await W();A.deepEqual(await vals(),[100,55]);
// Esc ならやめる
await p.mouse.dblclick(...await box(1));await W(600);await p.keyboard.type('33');await p.keyboard.press('Escape');await W();A.deepEqual(await vals(),[100,55]);
// 開いて 0.5 秒より後に入力欄をクリックしても全体が選ばれたまま。Enter を押さずに外をクリックで入る
await p.mouse.dblclick(...await box(1));await W(700);const ib=await p.locator('#dim-edit').boundingBox();await p.mouse.click(ib.x+ib.width/2,ib.y+ib.height/2);await W();A.deepEqual(await st(),['55','55',true]);await p.keyboard.type('60');await p.mouse.click(...await scr(0,0));await W(120);A.deepEqual(await vals(),[100,60]);}
await cx.close();}
console.log('ok');await b.close()})().catch(e=>{console.log(e.message,e.stack.split('\n').find(l=>/r40/.test(l)));process.exit(1)})
