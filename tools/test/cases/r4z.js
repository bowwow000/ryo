const {chromium,devices}=require('playwright');const A=require('assert');const D=((process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/');(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:1300,height:850}});const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/404|Failed to load/.test(m.text()))errs.push(m.text())});p.setDefaultTimeout(5000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const S=(x,y)=>p.evaluate(([x,y])=>{const r=cv.getBoundingClientRect(),q=toS({x,y});return [q.x+r.left,q.y+r.top]},[x,y]);
const click=async(x,y,o)=>{const q=await S(x,y);await p.mouse.move(q[0],q[1],{steps:3});await p.mouse.click(q[0],q[1],o)};
const n=t=>p.evaluate(t=>Object.values(doc.ents).filter(e=>e.type===t).length,t);
// 用紙 A4 縦の図枠
await p.evaluate(()=>{commit(()=>buildSheet({size:'A4P',scale:1,fields:{title:'系統図'}}));fitView()});await p.waitForTimeout(100);
await p.screenshot({path:D+'r4z0.png'});
await p.evaluate(()=>setTool('ktsym'));A.equal(await p.locator('#kt-bar').count(),1);
const pickS=async s=>{await p.locator('#kt-bar button[title="'+s+'"]').first().click()};
await pickS('出入管理装置');await click(40,240);await pickS('電気錠');await click(100,225);await pickS('カードリーダー');await click(120,225);await click(120,225);A.equal(await n('sym'),3);
await pickS('HUB');await click(60,120);await pickS('パソコン');await click(110,120);A.equal(await n('sym'),5);await p.screenshot({path:D+'r4za.png'});
// 配線: 行き先・記号どうし
await p.evaluate(()=>setTool('ktwire'));await click(100,225);await click(90,245);A.equal(await p.locator('#new-dlg').count(),1);await p.fill('[name=to]','AC100V');A.equal(await p.isChecked('[name=arw]'),false);await p.fill('[name=to]','XA-02へ');A(await p.isChecked('[name=arw]'));await p.click('#new-dlg .ok');A.equal(await n('wire'),1);
await p.click('#kt-bar [data-c=c2]');await click(120,225);await click(110,245);await p.click('#new-dlg .ok');
await p.click('#kt-bar [data-c=c5]');await click(60,120);await click(40,240);await click(60,120);await click(110,120);A.equal(await n('wire'),4);
await click(40,240);await click(55,228);await p.fill('[name=to]','AC100V');await p.click('#new-dlg .ok');A.equal(await n('wire'),5);
A.equal(await p.evaluate(()=>Object.values(doc.ents).find(e=>e.to==='AC100V').w||''),'');A.deepEqual(await p.evaluate(()=>[ktUsed().syms.length,ktUsed(true).syms.length]),[5,3]);await p.screenshot({path:D+'r4zb.png'});
// 記号を動かすと配線が付いてくる・行き先も一緒に動く
await p.keyboard.press('Escape');const ends=()=>p.evaluate(()=>Object.values(doc.ents).filter(e=>e.type==='wire').map(e=>({b:[PT(e.b).x,PT(e.b).y],pts:ktRoutes().get(e.id).pts})));const e0=await ends();
await p.evaluate(()=>setTool('select'));let q=await S(100,225);await p.mouse.move(...q);await p.mouse.down();const q2=await S(100,205);await p.mouse.move(...q2,{steps:8});await p.mouse.up();const e1=await ends();
A.equal(await p.evaluate(()=>PT(Object.values(doc.ents).find(e=>e.t==='E').p).y),205);A(Math.abs(e1[0].b[1]-e0[0].b[1]+20)<.01);A.deepEqual(e1[1],e0[1]);
await p.keyboard.press('Control+z');A.deepEqual(await ends(),e0);
// 折れる所をドラッグ（HUB → 装置を左へ回す）
const hid=await p.evaluate(()=>Object.values(doc.ents).find(e=>e.type==='wire'&&e.sb&&ENT(Object.keys(doc.ents).find(i=>ENT(i).p===e.b)).k==='s').id);await p.evaluate(i=>ktSetRoute([i],'hh'),hid);
let mid=await p.evaluate(i=>{const r=ktRoutes().get(i).pts;return [r[1].x+(r[2].x-r[1].x)*.2,r[1].y+(r[2].y-r[1].y)*.2]},hid);q=await S(mid[0],mid[1]);await p.mouse.move(...q);await p.mouse.down();q=await S(20,mid[1]);await p.mouse.move(...q,{steps:8});await p.mouse.up();
A(Math.abs(await p.evaluate(i=>ktRoutes().get(i).pts[1].x,hid)-20)<1);
// ダブルクリックで名前。同じ記号もまとめて
await p.evaluate(()=>setTool('ktsym'));await pickS('電気錠');await click(160,225);await p.keyboard.press('Escape');q=await S(100,225);await p.mouse.move(...q);await p.mouse.dblclick(...q);await p.fill('[name=m]','(別途工事)');await p.fill('[name=lb]','正面入口');await p.click('#new-dlg .ok');
A.deepEqual(await p.evaluate(()=>Object.values(doc.ents).filter(e=>e.t==='E').map(e=>[e.m,e.lb||''])),[['(別途工事)','正面入口'],['(別途工事)','']]);
// 凡例: 自動
await p.evaluate(()=>ktTableAct("legend"));await click(5,100);A.equal(await n('legend'),1);let u=await p.evaluate(()=>{const u=ktUsed();return [u.syms.map(s=>s.t||s.n),u.cables.map(c=>c.n)]});A.deepEqual(u,[['02','E','CR','HUB','パソコン'],['CPEV0.9-3P','CPEVS0.9-2P','CAT5e相当']]);
// 配線種を足す・使っているものは消せない
await p.evaluate(()=>ktCableDialog());await p.screenshot({path:D+'r4zc.png'});A(await p.locator('.kt-cl .kt-c').first().locator('.x').isDisabled());await p.click('.kt-add');await p.locator('.kt-cl .kt-c').last().locator('[data-f=n]').fill('CPEVS1.2-3P');await p.click('#new-dlg .ok');A.equal(await p.evaluate(()=>ktCables().length),6);
// 右クリック: 配線種を変える
mid=await p.evaluate(()=>{const e=Object.values(doc.ents).find(e=>e.type==='wire'&&e.w==='c1'),r=ktRoutes().get(e.id).pts;return [(r[0].x+r[1].x)/2,(r[0].y+r[1].y)/2]});await click(mid[0],mid[1],{button:'right'});await p.screenshot({path:D+'r4zd.png'});await p.click('#pop-menu .chip:has-text("CPEVS1.2-3P")');A((await p.evaluate(()=>ktUsed().cables.map(c=>c.n))).includes('CPEVS1.2-3P'));
// コピー → 別のタブ: 配線・配線種も
await p.evaluate(()=>{selectAll();copySel()});const cnt=await p.evaluate(()=>[clipboard.ktc.length,Object.values(clipboard.ents).filter(e=>e.type==='wire').length]);A.equal(cnt[1],5);await p.evaluate(()=>{newTab();pasteClip()});await p.mouse.move(600,500);await p.keyboard.press('Enter');A.equal(await n('wire'),5);A((await p.evaluate(()=>ktUsed().cables.map(c=>c.n))).includes('CPEVS1.2-3P'));
await p.evaluate(()=>{sel=new Set(Object.keys(doc.ents).filter(i=>ENT(i).t==='E').map(i=>'e:'+i));deleteSelection()});A.equal(await n('wire'),4);A.equal(await p.evaluate(()=>Object.keys(doc.pts).filter(i=>i!=='O'&&!Object.values(doc.ents).some(e=>entPts(e).includes(i))).length),0);
await p.evaluate(()=>switchTab(0));A.equal(await n('wire'),5);await p.evaluate(()=>{sel.clear();setTool('select');fitView()});await p.waitForTimeout(100);await p.screenshot({path:D+'r4ze.png'});
// 印刷・DXF・保存・再読込
const svg=await p.evaluate(()=>buildPrintSVG(printLayout(),{on:true}));A(/XA-02へ/.test(svg)&&/正面入口/.test(svg)&&/【凡例】/.test(svg)&&!/NaN/.test(svg));require('fs').writeFileSync(D+'r4z.svg',svg);
const dx=await p.evaluate(()=>{const s=importDXF(decodeDXF(exportDXF({textH:2.5,dims:true}).buffer));return [s.filter(x=>x.type==='text').map(x=>x.str),s.length]});A(dx[0].includes('XA-02へ')&&dx[0].includes('AC100V'));
const before=await p.evaluate(()=>JSON.stringify(doc));await p.waitForTimeout(700);await p.reload();await p.waitForTimeout(400);A.equal(await p.evaluate(()=>JSON.stringify(doc)),before);
// 移動・ミラー・グループ・範囲選択・ロック・キレイ でも壊れない
await p.evaluate(()=>{selectAll();groupSel();ungroupSel();render();selectAll();const s=analyzeDoc();const l=doc.layers.find(x=>x.frame);TOOLS.move().draw();sel=new Set(Object.keys(doc.ents).filter(i=>isKt(ENT(i))).map(i=>'e:'+i));setTool('move')});await p.mouse.move(500,400);await p.mouse.click(500,400);await p.mouse.move(520,400,{steps:3});await p.mouse.click(520,400);A.equal(await n('wire'),5);
await p.evaluate(()=>{sel.clear();setTool('tidy');setTool('select');setTool('compare');setTool('measure');setTool('select')});
const rib=await p.evaluate(()=>[document.querySelector('#ribbon-groups').scrollWidth-document.querySelector('#ribbon-groups').clientWidth,innerWidth-document.documentElement.scrollWidth]);A.deepEqual(rib,[0,0]);
// iPhone と 3D の中のスケッチ
const m=await(await b.newContext({...devices['iPhone 13']})).newPage();m.on('pageerror',e=>errs.push('m '+e.message));await m.goto('http://localhost:8123/cad/');await m.waitForTimeout(300);await m.evaluate(()=>setTool('ktsym'));await m.waitForTimeout(100);await m.screenshot({path:D+'r4zf.png'});
await m.evaluate(()=>ktCableDialog());await m.screenshot({path:D+'r4zg.png'});A(await m.evaluate(()=>{const f=document.querySelector('form.kt');return f.scrollWidth<=f.clientWidth}));
await p.goto('http://localhost:8123/cad/?embed=1');await p.waitForTimeout(300);A.equal(await p.locator('[data-group="系統図"]').count(),0);
A.equal(await m.evaluate(()=>{const r=$('#ribbon');return r.scrollWidth-r.clientWidth}),0);
// 保存 → 前の版にもある読み込み口で開く、縮尺 1/10 でも紙の上の大きさは同じ、同じ辺から出る 3 本は重ならない
await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(300);A.deepEqual(await p.evaluate(()=>{newTab();const at=(k,x,y)=>ktAddSym({k,t:'E'},{x,y});let h,l;commit(()=>{doc.sheet={size:'A3',scale:10};h=at('v',0,0);l=[at('box',600,300),at('box',600,100),at('box',600,-200)];for(const i of l){const id=nid('e');doc.ents[id]={id,type:'wire',a:ENT(h).p,b:ENT(i).p,sa:true,sb:true,rt:'hh',w:'c1',layer:'L0'}}});
const r=[...ktRoutes().values()].map(x=>x.pts),b=ktBox({...ENT(h),t:''});let cross=0;for(let i=0;i<3;i++)for(let j=0;j<i;j++)for(let a=0;a<r[i].length-1;a++)for(let c=0;c<r[j].length-1;c++){const P=r[i][a],Q=r[i][a+1],U=r[j][c],V=r[j][c+1],q=G.llInter(P,Q,U,V);if(q&&[[P,Q],[U,V]].every(([s,t])=>{const k=G.projT(q,s,t);return k>=0&&k<=1}))cross++}
return [new Set(r.map(x=>Math.round(x[0].y))).size,cross,b.x1-b.x0]}),[3,0,200]);
A.deepEqual(errs,[]);console.log('ok');await b.close()})().catch(e=>{console.log(String(e.stack).split('\n').slice(0,6).join('\n'));process.exit(1)})
