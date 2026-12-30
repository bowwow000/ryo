// 0.57.4: DXF の読み込み（裏返しの円・円弧、2 点の閉じた線、インチの知らせ）、文字の入力中のタブ切り替え、2 つの窓、枠なしの図面の縮尺
const {chromium}=require('playwright');const A=require('assert');(async()=>{const b=await chromium.launch();
const cx=await b.newContext({viewport:{width:1300,height:900}});const p=await cx.newPage();p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});p.on('dialog',d=>d.accept());
await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const r=await p.evaluate(()=>{closeNewDialog();
  const dxf=(units,body)=>['0','SECTION','2','HEADER','9','$INSUNITS','70',units,'0','ENDSEC','0','SECTION','2','ENTITIES',...body,'0','ENDSEC','0','EOF'].join('\n');
  const m=importDXF(dxf(4,['0','CIRCLE','8','0','10','-30','20','10','40','5','210','0','220','0','230','-1','0','ARC','8','0','10','-30','20','50','40','8','50','0','51','90','230','-1']));
  const lw=importDXF(dxf(4,['0','LWPOLYLINE','8','0','90','2','70','1','10','0','20','0','42','1','10','10','20','0','42','1']));
  const sq=importDXF(dxf(4,['0','LWPOLYLINE','8','0','90','2','70','1','10','0','20','0','10','10','20','0']));
  const inch=importDXF(dxf(1,['0','LINE','8','0','10','0','20','0','11','1','21','0']));
  const deg=(a)=>Math.round(G.wrap2pi(a)*180/Math.PI);
  settings.scale=1;delete settings.scaleOwn;doc=newDoc();reanalyze();const s0=settings.scale;doc.sheet={size:'A3',scale:5};reanalyze();const s1=settings.scale;delete doc.sheet;reanalyze();
  return{cx:m[0].c.x,ax:m[1].c.x,a:[deg(m[1].a0),deg(m[1].a1)],lw:lw.map(s=>s.type),sq:sq.length,inch:skippedNote(inch),inchLen:inch[0].b.x,mm:skippedNote(m),sc:[s0,s1,settings.scale]};});
A.equal(r.cx,30);A.equal(r.ax,30);A.deepEqual(r.a,[90,180]);A.deepEqual(r.lw,['arc','arc']);A.equal(r.sq,1);A(/インチ/.test(r.inch)&&/25\.4 倍/.test(r.inch));A.equal(r.inchLen,25.4);A.equal(r.mm,'');A.deepEqual(r.sc,[1,5,1]);
// 文字を打ちかけてタブを替える → 元のタブに入る
await p.evaluate(()=>{doc=newDoc();reanalyze();newTab('二枚目');textDraft={pos:{x:0,y:0},str:'うちかけ',h:3,ang:0};switchTab(0);});
const t=await p.evaluate(()=>tabs.map((x,i)=>Object.values(i===tabIdx?doc.ents:x.doc.ents).filter(e=>e.type==='text').map(e=>e.str)));
A.deepEqual(t,[[],['うちかけ']]);
// 別の窓で開いていないタブに描く → この窓の控えも新しくなり、切り替えて直しても消えない
const q=await cx.newPage();q.on('dialog',d=>d.accept());await q.goto('http://localhost:8123/cad/');await q.waitForTimeout(400);
await q.evaluate(()=>{closeNewDialog();switchTab(1);commit(()=>{addLine(addPt(0,50),addPt(9,50));addLine(addPt(0,60),addPt(9,60));});});await p.waitForTimeout(300);
const n=await p.evaluate(()=>{switchTab(1);commit(()=>{addLine(addPt(0,70),addPt(9,70));});return Object.values(JSON.parse(localStorage.getItem(tabDocKey(tabs[1]))).ents).filter(e=>e.type==='line').length;});
A.equal(n,3);
console.log('ok');await b.close()})().catch(e=>{console.log(e.message,e.stack.split('\n').find(l=>/t72/.test(l)));process.exit(1)})
