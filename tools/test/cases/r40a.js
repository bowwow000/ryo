const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1300,height:900}});await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
await p.evaluate(()=>{closeNewDialog();commit(()=>{addLine(addPt(-50,20),addPt(50,20));addLine(addPt(-30,-40),addPt(40,-40));});fitView();setTool('dim')});
const scr=(x,y)=>p.evaluate(([x,y])=>{const s=toS({x,y}),r=cv.getBoundingClientRect();return[s.x+r.left,s.y+r.top]},[x,y]);
const box=()=>p.evaluate(()=>{const r=cv.getBoundingClientRect();return dimBoxes.map(q=>[(q.x0+q.x1)/2+r.left,(q.y0+q.y1)/2+r.top])});
const st=()=>p.evaluate(()=>{const i=document.querySelector('#dim-edit');return i?{v:i.value,sel:i.value.slice(i.selectionStart,i.selectionEnd),f:document.activeElement===i}:null});
let q=await scr(0,20);await p.mouse.click(...q);q=await scr(-20,5);await p.mouse.move(...q);await p.mouse.click(...q);await p.waitForTimeout(80);console.log('配置直後',await st());
await p.mouse.click(...q);await p.waitForTimeout(80);console.log('入力欄をクリック',await st());
await p.keyboard.press('Escape');await p.waitForTimeout(80);let d=(await box())[0];
await p.mouse.move(d[0]+3,d[1]);await p.waitForTimeout(80);console.log('寸法ツールのまま重ねる hover=',await p.evaluate(()=>hoverKey));
await p.mouse.dblclick(...d);await p.waitForTimeout(80);console.log('寸法ツールのままダブルクリック',await st());
await b.close()})()
