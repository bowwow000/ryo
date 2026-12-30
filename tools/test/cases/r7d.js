// 系統図: 自分で記号を作る（下地・部品・文字）→ 置く・つなぐ・線の途中・凡例・表・増やす・直す・別のパソコン・ファイル・DXF・印刷
const {chromium,devices}=require('playwright');const A=require('assert');const D=((process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/');(async()=>{const b=await chromium.launch();const open=async(o={viewport:{width:1300,height:850}})=>{const p=await(await b.newContext(o)).newPage();p.on('pageerror',e=>errs.push(e.message));p.on('dialog',d=>d.accept());p.setDefaultTimeout(5000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);return p};const errs=[];const p=await open();const E=(f,a)=>p.evaluate(f,a);
await E(()=>{commit(()=>{buildSheet({size:'A4',scale:1,fields:{title:'t'}});const S=(n,x,y)=>ktAddSym(KT_SYMS.flatMap(g=>g.items).find(q=>q.n===n),{x,y});window.I={P:S('電気錠制御盤',110,165),E:S('電気錠',150,125)};const id=I.w=nid('e');doc.ents[id]={id,type:'wire',a:ENT(I.P).p,b:ENT(I.E).p,sa:true,sb:true,w:'c1',rt:'hv',layer:'L0'}});fitView();$('#pal-toggle')?.offsetParent&&$('#pal-toggle').click();setTool('ktsym')});
const S=(x,y)=>E(([x,y])=>{const r=cv.getBoundingClientRect(),q=toS({x,y});return [q.x+r.left,q.y+r.top]},[x,y]);const click=async(x,y)=>{const q=await S(x,y);await p.mouse.move(q[0]-3,q[1]);await p.mouse.move(...q);await p.mouse.click(...q)};
const make=async(base,parts,t,pos,n)=>{await p.click('#kt-bar [data-km=new]');await p.click(`#new-dlg [data-b=${base}]`);if((await p.getAttribute('#new-dlg [data-p=sl]','aria-pressed'))==='true')await p.click('#new-dlg [data-p=sl]');for(const x of parts)await p.click(`#new-dlg [data-p=${x}]`);await p.fill('#new-dlg [name=t]',t);await p.selectOption('#new-dlg [name=pos]',pos);await p.fill('#new-dlg [name=n]',n)};
// 名前がないと決定できない
await make('s',['sl','t4'],'K','o','');await p.click('#new-dlg .ok');A(await p.isVisible('#new-dlg'));await p.fill('#new-dlg [name=n]','特別な錠');await p.screenshot({path:D+'r7da.png'});await p.click('#new-dlg .ok');A.equal(await E(()=>ktPick.k),'my:s:sl,t4:o');
// そのまま置ける。大きさは電気錠と同じ
await click(190,125);A.deepEqual(await E(()=>{const e=Object.values(doc.ents).find(e=>e.n==='特別な錠'),s=ktShape(e);I.M=e.id;return [s.w,s.h,e.t,ktAt(e)]}),[10,10,'K','d']);
// 小さい正方形: 線の途中に入る
await make('q',['sl','bs','q4'],'','c','自動扉用');await p.click('#new-dlg .ok');await click(150,125);A.deepEqual(await E(()=>ENT(I.w).in),[{k:'my:q:sl,bs,q4:c',n:'自動扉用',end:'b',d:4}]);
await make('w',['fl','vt'],'7','c','新しい盤');await p.click('#new-dlg .ok');await click(110,120);
A.deepEqual(await E(()=>Object.values(doc.ents).filter(e=>e.n==='新しい盤').map(e=>[ktShape(e).w,ktAt(e)])),[[20,'u']]);A.equal(await p.locator('#kt-bar h5',{hasText:'自分の記号'}).count(),1);
// つなぐ・凡例・施工区分・塗りは DXF と印刷にも
await E(()=>{commit(()=>{const id=I.v=nid('e');doc.ents[id]={id,type:'wire',a:ENT(I.P).p,b:ENT(I.M).p,sa:true,sb:true,w:'c2',rt:'hv',layer:'L0'};doc.ents.LG={id:'LG',type:'legend',p:addPt(10,95,{anno:true}),layer:'L0'};ENT(I.M).kb='k1';ktInPaint([{id:I.w,i:0}],'k3')});setTool('ktsym')});
A.deepEqual(await E(()=>ktUsed(true).syms.map(s=>s.n)),['電気錠制御盤','電気錠','特別な錠','新しい盤','自動扉用']);A.deepEqual(await E(()=>[...ktWorkAuto()].map(([k,v])=>k+[...v.k])),['特別な錠k1','自動扉用k3']);
A(await E(()=>ktParts(ENT('LG')).tris.length>=3&&ktParts(ENT(I.w)).sub[0].tris.length===2));A(await E(()=>{const n=t=>(new TextDecoder('latin1').decode(exportDXF({})).match(new RegExp('\\n'+t+'\\r?\\n','g'))||[]).length;return n('SOLID')+n('HATCH')>=5}),'DXF に塗りがない');await p.screenshot({path:D+'r7db.png'});
// 組で増やす
await E(()=>{setTool('select');sel=new Set(['e:'+I.E]);ktDupAct()});await p.click('#kt-bar .ok');A.equal(await E(()=>Object.values(doc.ents).filter(e=>e.in?.[0].n==='自動扉用').length),2);
// 直す: 図の同じ記号も変わる（線の途中も）
await E(()=>setTool('ktsym'));await p.locator('#kt-bar button',{hasText:'自動扉用'}).first().click();await p.click('#kt-bar [data-km=edit]');A(/2 個も直す/.test(await p.innerText('#new-dlg')));await p.click('#new-dlg [data-p=q4]');await p.fill('#new-dlg [name=n]','自動扉アダプター');await p.click('#new-dlg .ok');
A.deepEqual(await E(()=>Object.values(doc.ents).filter(e=>e.in).map(e=>[e.in[0].k,e.in[0].n,e.in[0].kb].join())),['my:q:sl,bs:c,自動扉アダプター,k3','my:q:sl,bs:c,自動扉アダプター,k3']);A.equal(await E(()=>kmLoad().length),3);
// 電気錠の右クリックで、まとめて付け外しできる所にも出る
A.deepEqual(await E(()=>ktInRow([I.E])[0].opts.map(o=>[o.label,o.on])),[['通電金具',false],['2線変換アダプター',false],['自動扉アダプター',true]]);
// 登録していない別のパソコンで開いても、同じ形。そこから登録できる
const file=await E(()=>JSON.stringify(doc)),parts=()=>JSON.stringify(Object.values(doc.ents).filter(isKt).map(e=>{const o=ktParts(e);return [o.lines.length,o.tris.length,o.texts.length]}));const was=await E(parts);
const q=await open(devices['iPhone 13']);A.equal(await q.evaluate(()=>kmLoad().length),0);await q.evaluate(f=>{doc=JSON.parse(f);ensureLayers();fitView();setTool('ktsym')},file);A.equal(await q.evaluate(parts),was);
await q.locator('#kt-bar button',{hasText:'特別な錠'}).first().tap();await q.tap('#kt-bar [data-km=edit]');await q.screenshot({path:D+'r7dc.png'});A(await q.evaluate(()=>{const f=$('form.ktm');return f.scrollWidth<=f.clientWidth+1}),'スマホではみ出す');A(await q.evaluate(()=>{const r=$('#new-dlg .ok').getBoundingClientRect();return r.bottom<=innerHeight&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===$('#new-dlg .ok')}),'スマホで決定が見えない');await q.tap('#new-dlg .ok');A.deepEqual(await q.evaluate(()=>kmLoad().map(x=>x.n)),['特別な錠']);
// ファイルで渡す: 同じ物は増やさない・違うファイルは断る・壊れた形は安全に
const out=await E(()=>({kind:'ktmy',items:kmLoad()}));A.equal(await q.evaluate(d=>kmImportData(d),out),2);A.equal(await q.evaluate(d=>kmImportData(d),out),0);A.equal(await q.evaluate(()=>kmImportData({kind:'mytpl',items:[]})),-1);
A.deepEqual(await q.evaluate(()=>[kmClean({k:'my:zz:"><img>,sl,__proto__:x',n:'a'}).k,kmClean({k:'box',n:'a'}),kmShape('my::').w]),['my:s:sl:c',null,10]);
// 消しても、図面の物は残る
await p.click('#kt-bar [data-km=del]');A.equal(await E(()=>kmLoad().length),2);A.equal(await E(()=>Object.values(doc.ents).filter(e=>e.in).length),2);
A.deepEqual(errs,[]);console.log('OK');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
