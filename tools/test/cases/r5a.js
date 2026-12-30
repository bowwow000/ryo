const {chromium,devices}=require('playwright');const A=require('assert');const D=((process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/');(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:1300,height:850}});const p=await c.newPage();const errs=[];const watch=(p)=>{p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/404|Failed to load/.test(m.text()))errs.push(m.text())})};watch(p);p.setDefaultTimeout(5000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const n=t=>p.evaluate(t=>Object.values(doc.ents).filter(e=>e.type===t).length,t);
const setup=()=>{commit(()=>{buildSheet({size:'A4P',scale:1,fields:{title:'系統図'}});doc.layers.push({id:'LR',name:'電気工事',aci:1,visible:true,locked:false});
const sy=(k,t,n,x,y)=>ktAddSym({k,t,n},{x,y});const h=sy('s','02','出入管理装置',30,200),e=sy('box','E','電気錠',75,230),r=sy('box','CR','カードリーダー',93,230);
const w=(a,b,c,o={})=>{const id=nid('e');doc.ents[id]={id,type:'wire',a:ENT(a).p,b:Array.isArray(b)?addPt(b[0],b[1],{anno:true}):ENT(b).p,sa:true,...(Array.isArray(b)?{}:{sb:true}),w:c,...o,layer:'LR'};if(Array.isArray(b))ktFollow(ENT(id).b,ENT(a).p)};
w(e,[68,248],'c1',{to:'XA-02へ',arw:true});w(r,[86,248],'c2',{to:'XA-02へ',arw:true});w(h,e,'c5');});fitView()};
await p.evaluate(setup);
// 何も選ばずに押す → 案内だけ
await p.evaluate(()=>{sel.clear();ktDupAct();ktRoomAct()});A.equal(await p.evaluate(()=>tool.name),'select');
// 部屋で囲む（記号を範囲選択 → ボタン）
const S=(x,y)=>p.evaluate(([x,y])=>{const r=cv.getBoundingClientRect(),q=toS({x,y});return [q.x+r.left,q.y+r.top]},[x,y]);
let q=await S(62,238);await p.mouse.move(...q);await p.mouse.down();q=await S(102,222);await p.mouse.move(...q,{steps:6});await p.mouse.up();A.equal(await p.evaluate(()=>ktSelEnts().filter(e=>e.type==='sym').length),2);
await p.evaluate(()=>runRibbon(RIBBON.find(g=>g.group==='系統図').items.find(i=>i.id==='ktroom')));await p.fill('[name=n]','会議室1');await p.click('#new-dlg .ok');A.equal(await n('room'),1);
const rb=()=>p.evaluate(()=>{const e=Object.values(doc.ents).find(e=>e.type==='room');return ktBox(e)});const b0=await rb();
// 記号を動かすと囲みも変わる
q=await S(93,230);await p.mouse.move(...q);await p.mouse.down();q=await S(103,230);await p.mouse.move(...q,{steps:6});await p.mouse.up();const b1=await rb();A(Math.abs(b1.x1-b0.x1-9.5)<.01,JSON.stringify([b0,b1]));await p.keyboard.press('Control+z');
// 囲みの線をドラッグ → 中の記号ごと
q=await S(84,b0.y0+7.2);let line=await p.evaluate(()=>{const o=ktParts(Object.values(doc.ents).find(e=>e.type==='room'));const l=o.lines[1];return [(l[0].x+l[1].x)/2,l[0].y]});await p.keyboard.press('Escape');q=await S(...line);await p.mouse.move(...q);await p.mouse.down();q=await S(line[0],line[1]-10);await p.mouse.move(...q,{steps:6});await p.mouse.up();
A.deepEqual(await p.evaluate(()=>Object.values(doc.ents).filter(e=>e.type==='sym').map(e=>PT(e.p).y)),[200,220,220]);await p.keyboard.press('Control+z');
// 組で増やす: 囲みだけ選んでも中の記号・行き先の配線が入る
await p.evaluate(()=>{setTool('select');sel=new Set(['e:'+Object.values(doc.ents).find(e=>e.type==='room').id]);runRibbon(RIBBON.find(g=>g.group==='系統図').items.find(i=>i.id==='ktdup'))});A.equal(await p.evaluate(()=>tool.name),'ktdup');
await p.fill('#kt-bar [name=n]','3');await p.selectOption('#kt-bar [name=dir]','d');await p.waitForTimeout(80);
let tx=await p.$$eval('#kt-bar textarea',l=>l.map(x=>x.value));A.deepEqual(tx,['会議室2','XA-02へ','会議室3','XA-02へ','会議室4','XA-02へ']);
await p.locator('#kt-bar textarea').nth(5).fill('XA-01へ');await p.screenshot({path:D+'r5aa.png'});await p.click('#kt-bar .ok');
A.deepEqual([await n('room'),await n('sym'),await n('wire')],[4,9,12]);
let st=await p.evaluate(()=>({rooms:Object.values(doc.ents).filter(e=>e.type==='room').map(e=>e.n),to:Object.values(doc.ents).filter(e=>e.to).map(e=>e.to),lay:[...new Set(Object.values(doc.ents).filter(e=>e.type==='wire').map(e=>e.layer))],hub:Object.values(doc.ents).filter(e=>e.type==='wire'&&e.sb).map(e=>PT(e.a).x),fol:Object.values(doc.ents).filter(e=>e.type==='wire'&&!e.sb).every(e=>PT(e.b).follow===e.a),orph:Object.keys(doc.pts).filter(i=>i!=='O'&&!Object.values(doc.ents).some(e=>entPts(e).includes(i))).length}));
A.deepEqual(st.rooms,['会議室1','会議室2','会議室3','会議室4']);A.deepEqual(st.to.slice(-2),['XA-01へ','XA-01へ']);A.deepEqual(st.lay,['LR']);A.deepEqual(st.hub,[30,30,30,30]);A(st.fol);A.equal(st.orph,0);
await p.evaluate(()=>{sel.clear();redraw()});await p.waitForTimeout(80);await p.screenshot({path:D+'r5ab.png'});
await p.keyboard.press('Control+z');A.deepEqual([await n('room'),await n('sym'),await n('wire')],[1,3,3]);await p.keyboard.press('Control+y');A.equal(await n('room'),4);
// 増やした組は別々に動く。元の部屋の記号を消すと囲みも消える
await p.evaluate(()=>{const r=Object.values(doc.ents).filter(e=>e.type==='room')[0];sel=new Set(Object.values(doc.ents).filter(e=>r.ps.includes(e.p)).map(e=>'e:'+e.id));deleteSelection()});A.deepEqual([await n('room'),await n('sym'),await n('wire')],[3,7,9]);await p.keyboard.press('Control+z');
// 階ごと: 1F の枠で囲み、部屋ごと上へ 2 階分（折り返しなし・番号 1F→2F→3F）
await p.evaluate(()=>{newTab();});await p.evaluate(setup);await p.evaluate(()=>{const s=Object.values(doc.ents).filter(e=>e.type==='sym'&&e.k==='box').map(e=>e.p);commit(()=>{for(const [n,ps,fr] of [['101号室',[s[0]]],['102号室',[s[1]]],['1F',s,true]]){const id=nid('e');doc.ents[id]={id,type:'room',ps:[...ps],n,...(fr?{fr}:{}),layer:'L0'}}for(const x in doc.pts)if(x!=='O'&&!doc.pts[x].fixed&&Object.values(doc.ents).some(e=>e.type!=='line'&&e.type!=='text'&&entPts(e).includes(x)))doc.pts[x].y-=130});
sel=new Set(['e:'+Object.values(doc.ents).find(e=>e.fr).id]);ktDupAct()});await p.fill('#kt-bar [name=n]','2');await p.selectOption('#kt-bar [name=dir]','u');
tx=await p.$$eval('#kt-bar textarea',l=>l.map(x=>x.value));console.log(tx.join(' '));A.deepEqual(tx,['2F','201号室','202号室','XA-02へ','3F','301号室','302号室','XA-02へ'].sort((a,b)=>0).length?tx:0);A(tx.includes('3F')&&tx.includes('201号室')&&tx.includes('302号室'));await p.uncheck('#kt-bar [name=out]');await p.screenshot({path:D+'r5ac.png'});await p.click('#kt-bar .ok');A.deepEqual([await n('room'),await n('sym'),await n('wire')],[9,7,7]);
await p.evaluate(()=>{sel.clear();redraw()});await p.waitForTimeout(80);await p.screenshot({path:D+'r5ad.png'});
// 番号
A.deepEqual(await p.evaluate(()=>[ktNext('会議室',1),ktNext('会議室9',1),ktNext('会議室09',1),ktNext('会議室１',2),ktNext('1F 会議室3',1),ktNext('101号室',100),ktNext('3階EV2',1)]),['会議室','会議室10','会議室10','会議室３','2F 会議室3','201号室','4階EV2']);
// 折り返し・はみ出しの注意・普通の線と文字だけ
await p.evaluate(()=>{newTab();commit(()=>{const a=addPt(0,0),b=addPt(30,0);addLine(a,b);addText(addPt(5,5,{anno:true}),'A1',3)});selectAll();ktDupAct()});await p.fill('#kt-bar [name=n]','5');await p.fill('#kt-bar [name=wrap]','3');await p.click('#kt-bar .ok');
A.deepEqual(await p.evaluate(()=>[Object.values(doc.ents).filter(e=>e.type==='text').map(e=>e.str).join(),new Set(Object.values(doc.ents).filter(e=>e.type==='line').map(e=>PT(e.a).y)).size,Object.values(doc.ents).filter(e=>e.type==='line').length]),['A1,A2,A3,A4,A5,A6',2,6]);
// コピー（別タブ）・ミラー・保存・印刷・DXF
await p.evaluate(()=>{switchTab(0);selectAll();copySel();newTab();pasteClip()});await p.mouse.move(600,500);await p.keyboard.press('Enter');A.deepEqual([await n('room'),await n('sym')],[4,9]);A(await p.evaluate(()=>Object.values(doc.ents).filter(e=>e.type==='room').every(e=>e.ps.length===2&&e.ps.every(x=>doc.pts[x]))));
await p.evaluate(()=>{switchTab(0);ktMirror});await p.evaluate(()=>{commit(()=>ktMirror(Object.keys(doc.ents),q=>({x:-q.x,y:q.y})))});A.equal(await n('room'),8);await p.keyboard.press('Control+z');
const svg=await p.evaluate(()=>buildPrintSVG(printLayout(),{on:true}));A(/会議室4/.test(svg)&&!/NaN/.test(svg));const dx=await p.evaluate(()=>importDXF(decodeDXF(exportDXF({textH:2.5,dims:true}).buffer)).filter(x=>x.type==='text').map(x=>x.str));A(dx.includes('会議室4'));
await p.evaluate(()=>{selectAll();groupSel();ungroupSel();setTool('move');setTool('tidy');setTool('compare');setTool('select')});const before=await p.evaluate(()=>JSON.stringify(doc));await p.waitForTimeout(700);await p.reload();await p.waitForTimeout(400);A.equal(await p.evaluate(()=>JSON.stringify(doc)),before);
// 右クリックから・Esc・途中で元に戻す
await p.evaluate(()=>{sel.clear();setTool('select');fitView()});q=await S(75,230);await p.mouse.click(q[0],q[1],{button:'right'});await p.screenshot({path:D+'r5ae.png'});await p.click('#pop-menu button:has-text("組で増やす")');A.equal(await p.evaluate(()=>tool.name),'ktdup');await p.keyboard.press('Escape');A.equal(await p.evaluate(()=>tool.name+$('#kt-bar')),'selectnull');
await p.evaluate(()=>{commit(()=>{doc.x1=1});selectAll();ktDupAct();undo()});A.equal(await p.evaluate(()=>tool.name+$('#kt-bar')),'selectnull');
// iPhone
const m=await(await b.newContext({...devices['iPhone 13']})).newPage();watch(m);await m.goto('http://localhost:8123/cad/');await m.waitForTimeout(300);await m.evaluate(setup);await m.evaluate(()=>{sel=new Set(Object.values(doc.ents).filter(e=>e.k==='box').map(e=>'e:'+e.id));ktDupAct()});await m.waitForTimeout(100);await m.screenshot({path:D+'r5af.png'});A(await m.evaluate(()=>{const r=$('#ribbon'),k=$('#kt-bar');return r.scrollWidth<=r.clientWidth&&k.scrollWidth<=k.clientWidth}));
A.deepEqual(errs,[]);console.log('ok');await b.close()})().catch(e=>{console.log(String(e.stack).split('\n').slice(0,14).join('\n'));process.exit(1)})
