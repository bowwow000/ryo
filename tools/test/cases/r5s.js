// 画像の下絵
const {chromium}=require('playwright'),A=require('assert'),fs=require('fs'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/',I=(process.env.LSC_WORK||'/tmp/lsc-test')+'/img/';(async()=>{const b=await chromium.launch(),c=await b.newContext({viewport:{width:1400,height:900},acceptDownloads:true}),p=await c.newPage(),er=[];p.on('pageerror',e=>er.push(e.message));p.on('dialog',d=>d.accept(d.type()==='prompt'?'絵つき':undefined));p.setDefaultTimeout(6000);
await p.addInitScript(()=>{delete window.showSaveFilePicker;delete window.showOpenFilePicker});await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(300);
const E=(f,a)=>p.evaluate(f,a),near=(a,b,m,t=0.6)=>A(Math.abs(a-b)<t,`${m}: ${a} != ${b}`),im=()=>E(()=>doc.imgs?.at(-1)),scr=(x,y)=>E(([x,y])=>{const r=cv.getBoundingClientRect(),s=toS({x,y});return[s.x+r.left,s.y+r.top]},[x,y]),px=async(x,y)=>{const m=await im();return scr(m.x+(x/4000-.5)*m.w,m.y+(.5-y/3000)*m.h)};
const ready=()=>p.waitForFunction(()=>doc.imgs?.every(m=>imgMem.get(m.src)?.el?.complete&&imgMem.get(m.src).el.naturalWidth));
// ボタンから入れる
await E(()=>setTool('image'));A(await p.isVisible('#tidy-opts [data-add].big'));await p.screenshot({path:D+'r5s0.png'});
let [fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('[data-add]')]);await fc.setFiles(I+'door.jpg');await p.waitForFunction(()=>doc.imgs?.length===1);await ready();
let m=await im();near(m.w/m.h,4/3,'縦横比',.01);A.equal(await E(()=>imgMem.get(doc.imgs[0].src).el.naturalWidth),3000);A(!(await E(()=>atob(imgMem.get(doc.imgs[0].src).url.split(',')[1]))).includes('SECRETCAM'),'撮影の情報は残らない');A((await E(()=>snapshot())).length<2000,'図面のデータは軽い');
// 2 点で実寸: ドア高さ 2400px = 2000mm
await p.mouse.click(...await px(2000,300));await p.mouse.click(...await px(2000,2700));await p.fill('[name=len]','2000');await p.screenshot({path:D+'r5s1.png'});await p.press('[name=len]','Enter');await p.waitForTimeout(150);
m=await im();near(m.h,2500,'高さ',12);near(m.w,3333,'幅',16);A.equal(await E(()=>tool.mode),'move');await p.screenshot({path:D+'r5s2.png'});
await p.keyboard.press('Control+z');A(Math.abs((await im()).h-m.h)>1);await p.keyboard.press('Control+y');near((await im()).h,m.h,'やり直し');
// ドラッグで移動・元に戻す
let a=await px(2000,1500);await p.mouse.move(...a);await p.mouse.down();await p.mouse.move(a[0]+60,a[1]+30,{steps:4});await p.mouse.up();let n=await im(),vs=await E(()=>view.s);near(n.x-m.x,60/vs,'右',3/vs);near(n.y-m.y,-30/vs,'下',3/vs);
// 点に合わせる: ドアの左上を原点へ
await E(()=>{view.s=.2;redraw()});await p.click('[data-m=align]');await p.mouse.click(...await px(1200,300));await p.mouse.click(...await scr(0,0));m=await im();near(m.x-m.w*.2,0,'原点 x',6);near(m.y+m.h*.4,0,'原点 y',6);
// 傾き: 角度を入れてから横 2 点でそろえる
await p.fill('[name=ang]','5');await p.press('[name=ang]','Enter');near((await im()).ang,5,'角度',.01);await p.click('[data-m=scale]');const at=(u,v)=>E(([u,v])=>{const m=doc.imgs[0],t=m.ang*Math.PI/180,x=u*m.w,y=v*m.h,r=cv.getBoundingClientRect(),s=toS({x:m.x+x*Math.cos(t)-y*Math.sin(t),y:m.y+x*Math.sin(t)+y*Math.cos(t)});return[s.x+r.left,s.y+r.top]},[u,v]);
await p.mouse.click(...await at(.2,-.3));await p.mouse.click(...await at(-.2,-.3));await p.fill('[name=len]','1333');await p.click('[data-tilt=h]');A.equal(await p.inputValue('[name=len]'),'1333');await p.click('[data-fit]');near((await im()).ang,0,'水平に',.5);near((await im()).w,3333,'幅',20);
await p.click('[data-turn="90"]');near((await im()).ang,90,'90°',.5);await p.keyboard.press('Control+z').catch(()=>{});await p.evaluate(()=>{if(Math.abs(doc.imgs[0].ang)>45)undo()});
// 濃さは 1 回で戻る。印刷に出す・出さない
const u0=await E(()=>undoStack.length);await E(()=>{const r=document.querySelector('[name=op]');for(const v of [.5,.4,.3]){r.value=v;r.dispatchEvent(new Event('input'))}r.dispatchEvent(new Event('change'))});A.equal((await im()).op,.3);A.equal(await E(()=>undoStack.length),u0+1);await E(()=>undo());A.equal((await im()).op,.6);
const svg=()=>E(()=>{const L=printLayout();return L&&buildPrintSVG(L)});A.equal(await svg(),null);await p.check('[name=print]');A.match(await svg(),/<image href="data:image\/jpeg/);await E(()=>printDialog());await p.waitForTimeout(300);await p.screenshot({path:D+'r5s3.png'});await E(()=>closeNewDialog());
// 閉じると動かない・上からなぞれる・DXF に出ない
await p.click('#tidy-opts .cancel');m=await im();a=await px(2000,1500);await p.mouse.move(...a);await p.mouse.down();await p.mouse.move(a[0]+80,a[1],{steps:3});await p.mouse.up();n=await im();A.equal(n.x,m.x);
await E(()=>{commit(()=>{addLine(addPt(0,0),addPt(0,-2000))})});A(!(await E(()=>String.fromCharCode(...exportDXF({dims:false,textH:2.5}).slice(0,60000)))).includes('image'));
await p.click('#img-row input');A.equal((await im()).hide,true);await p.waitForTimeout(60);await p.click('#img-row input');A.equal((await im()).hide,undefined);await p.waitForTimeout(80);await p.screenshot({path:D+'r5s4.png'});
// 保存 → 別の人のブラウザで開く
const [dl]=await Promise.all([p.waitForEvent('download'),p.keyboard.press('Control+s')]);const f=I+'saved.lsc2';await dl.saveAs(f);const j=JSON.parse(fs.readFileSync(f,'utf8'));A.equal(Object.keys(j.imgData).length,1);
const c2=await b.newContext(),q=await c2.newPage();q.on('pageerror',e=>er.push('q '+e.message));await q.goto('http://localhost:8123/cad/');await q.waitForTimeout(300);await q.setInputFiles('#file-open',f);await q.waitForFunction(()=>doc.imgs&&imgMem.get(doc.imgs[0].src)?.el?.naturalWidth);A.equal(await q.evaluate(()=>'imgData' in doc),false);
// 中身がないとき・おかしな中身
j.imgs.push({...j.imgs[0],id:'"><b>',src:'a'.repeat(24)},{src:'../x',w:1,h:1});j.imgs[0].w='9';j.imgData={[j.imgs[1].src]:'data:text/html;base64,AAAA'};fs.writeFileSync(I+'odd.lsc2',JSON.stringify(j));await q.setInputFiles('#file-open',I+'odd.lsc2');await q.waitForTimeout(500);A.deepEqual(await q.evaluate(()=>doc.imgs.map(m=>m.id)),['im1','im2']);await q.screenshot({path:D+'r5s5.png'});
// 読み直しても残る
await p.reload();await p.waitForFunction(()=>doc.imgs&&imgMem.get(doc.imgs[0].src)?.el?.naturalWidth);
// 落とす・貼り付け・向きのある写真・開けないもの
const send=(kind,file,type)=>E(async([kind,b64,name,type])=>{const f=new File([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],name,{type}),d=new DataTransfer();d.items.add(f);if(kind==='drop')stage.dispatchEvent(new DragEvent('drop',{dataTransfer:d,bubbles:true,cancelable:true}));else dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,cancelable:true}))},[kind,fs.readFileSync(I+file).toString('base64'),file,type]);
await E(()=>newTab());await send('drop','rot.jpg','image/jpeg');await p.waitForFunction(()=>doc.imgs?.length===1);m=await im();near(m.w/m.h,.75,'写真の向き',.01);await p.click('#tidy-opts .cancel');
await send('paste','small.png','image/png');await p.waitForFunction(()=>doc.imgs?.length===2);await ready();A.match(await E(()=>imgMem.get(doc.imgs[1].src).url.slice(0,20)),/png/);A.equal(await p.locator('[name=cur] option').count(),2);await p.screenshot({path:D+'r5s6.png'});
await send('drop','bad.png','image/png');await p.waitForTimeout(200);A.equal(await E(()=>doc.imgs.length),2);await p.click('[data-del]');A.equal(await E(()=>doc.imgs.length),1);await p.click('[data-del]');A.equal(await E(()=>doc.imgs),undefined);await p.waitForFunction(()=>!document.querySelector('#img-row'));await E(()=>undo());A.equal(await E(()=>doc.imgs.length),1);
A.equal(await E(()=>isImageFile(new File([],'a.dxf',{type:'image/vnd.dxf'}))),false);
// スマホ
const h=await(await b.newContext({viewport:{width:390,height:780},isMobile:true,hasTouch:true})).newPage();h.on('pageerror',e=>er.push('h '+e.message));await h.goto('http://localhost:8123/cad/');await h.waitForTimeout(300);await h.setInputFiles('#file-open',I+'door.jpg');await h.waitForFunction(()=>doc.imgs&&imgMem.get(doc.imgs[0].src)?.el?.naturalWidth);await h.waitForTimeout(200);A(await h.evaluate(()=>document.querySelector('#tidy-opts').offsetHeight)<260);await h.screenshot({path:D+'r5s7.png'});
A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.error(e.message,(e.stack.match(/r5s.js:\d+:\d+/)||[])[0]);process.exit(1)});
