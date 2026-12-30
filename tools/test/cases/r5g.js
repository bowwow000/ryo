// 同じ辺の 2 本目・線の途中から分ける
const {chromium}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:1300,height:850}});const p=await c.newPage();const er=[];p.on('pageerror',e=>er.push(e.message));p.setDefaultTimeout(5000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
await p.evaluate(()=>{commit(()=>{const s=(t,x,y,k='box')=>ktAddSym({k,t,n:t},{x,y});window.I={M:s('M',20,100),X:s('X',110,40),R:s('R',60,75),P:s('P',110,10),H:s('',30,20,'hub')}});$('#pal-toggle').click();view.cx=65;view.cy=58;view.s=6;redraw();setTool('ktwire');window.zW=()=>Object.values(doc.ents).filter(e=>e.type==='wire');window.zP=(i)=>{const e=zW().at(i),R=ktRoutes().get(e.id);return{id:e.id,sa:R.sa,sb:R.sb,pts:R.pts.map(q=>[+q.x.toFixed(2),+q.y.toFixed(2)]),ja:e.ja,jb:e.jb,pa:e.pa,pb:e.pb,a:[PT(e.a).x,PT(e.a).y],b:[PT(e.b).x,PT(e.b).y]}}});
const S=(x,y)=>p.evaluate(([x,y])=>{const r=cv.getBoundingClientRect(),q=toS({x,y});return[q.x+r.left,q.y+r.top]},[x,y]);const mv=async(x,y,n=8)=>p.mouse.move(...await S(x,y),{steps:n});const cl=async(x,y)=>{if(x!==undefined)await mv(x,y);await p.mouse.down();await p.mouse.up()};const P=(i=-1)=>p.evaluate(i=>zP(i),i),N=()=>p.evaluate(()=>zW().length),shot=(n)=>p.screenshot({path:D+'r5g'+n+'.png'});
const drag=async(x,y,...q)=>{await mv(x,y);await p.mouse.down();for(const k of q)await mv(...k);await p.mouse.up()};const sq=(q)=>q.pts.every((v,i,l)=>!i||Math.abs(v[0]-l[i-1][0])<.02||Math.abs(v[1]-l[i-1][1])<.02);
// 1 本目 M→X（右から上へ）、2 本目も M の右: 点が下にずれ、1 本目は対称の位置へ上がる
await cl(20,100);await mv(110,70);await cl(110,42);let w1=await P();A.deepEqual(w1.pts[0],[25,100]);
await mv(24,99);await shot('a');await cl(24,98);await mv(80,70);await shot('b');await cl(80,70);await p.fill('[name=to]','XA-02へ');await p.click('#new-dlg .ok');let w2=await P();A.deepEqual([w2.pa,w2.pts[0]],[-3,[25,97]]);A.deepEqual((await P(0)).pts,[[25,103],[110,103],[110,45]]);w1=await P(0);
// 3 本目: 残った真ん中へ。3 本が等しい間隔で並ぶ
await cl(24,103);await mv(60,115);await cl(60,81);let w3=await P();A.deepEqual(w3.pts[0],[25,100]);A.deepEqual((await P(0)).pts,w1.pts);A(sq(w3));
// 4 本目はさらに間
await cl(24,100);await mv(40,40);await cl(30,24);let w4=await P();A(Math.abs(w4.pa)===1.5,JSON.stringify(w4));await p.keyboard.press('Control+z');A.equal(await N(),3);
// 線の上から分かれて P へ（縦の線の途中 → 右向き…）
await mv(70,103);await shot('c');await cl(70,103);A.equal(await N(),3);await mv(70,60);await mv(100,10);await shot('d');await cl(107,10);let j=await P();A.equal(j.ja,w1.id);A.deepEqual(j.pts[0],[70,103]);A.equal(j.sb,'l');A(sq(j));A.equal(j.pts.length,3);
// 記号 → 線の途中（縦の線）
await cl(30,20);await mv(100,60);await cl(110,60);let k=await P();A.equal(k.jb,w1.id);A.deepEqual(k.pts.at(-1),[110,60]);A(sq(k));A.equal(k.pts.at(-2)[1],60);
// 線 → 何もない所（行き先）・枝の枝
await cl(70,50);await mv(50,50);await cl(45,50);await p.fill('[name=to]','AC100V');await p.click('#new-dlg .ok');let n=await P();A.equal(n.ja,j.id);A.deepEqual(n.pts[0],[70,50]);await p.keyboard.press('Escape');await p.keyboard.press('Escape');await mv(2,2);await shot('e');
// 元の記号を動かす: 枝がついてくる・線の上にいる・元に戻すで同じ
await p.evaluate(()=>setTool('select'));const all=()=>p.evaluate(()=>zW().map((_,i)=>zP(i)));const s0=await all();const on=async()=>{const e=await p.evaluate(()=>{const R=ktRoutes();let m=0;for(const e of zW())for(const [j,k,i] of [['ja','a',0],['jb','b',-1]])if(e[j])m=Math.max(m,ktOnPath(R.get(e[j]).pts,PT(e[k])).d,G.dist(PT(e[k]),R.get(e.id).pts.at(i)));return m});A(e<1e-6,'線から外れた '+e)};
await drag(20,100,[30,108],[20,92.5]);await on();let s1=await all();A.deepEqual(s1[3].pts[0],[70,95.5]);await shot('f');await p.keyboard.press('Control+z');A.deepEqual(await all(),s0);
await drag(20,100,[105,20],[20,100]);A.deepEqual((await all())[3].pts,s0[3].pts);
await p.keyboard.press('Escape');
// 枝の根元の線をつかんで、元の線の上をすべらせる
await drag(70,70,[85,70]);await on();A.deepEqual((await P(3)).pts[0],[85,103]);await p.keyboard.press('Control+z');await p.keyboard.press('Escape');
// 端をつかみ直す: P の端を、線 2 の上へ。自分の枝にはつかない。線の途中の端を記号へ
let e=(await P(3)).pts.at(-1);await drag(e[0]-1,e[1],[60,50],[58,50]);A.equal((await P(3)).jb,undefined);await p.click('#new-dlg .no');
e=(await P(4)).pts.at(-1);await drag(e[0]-1,e[1],[70,66],[65.5,74]);let q=await P(4);A.equal(q.jb,undefined);A.equal(await p.evaluate(()=>zW()[4].b===ENT(I.R).p&&zW()[4].sb),true);await p.keyboard.press('Control+z');A.equal((await P(4)).jb,w1.id);await p.keyboard.press('Escape');
// 全部まとめて動かす・コピー・ミラー・組・保存
await p.evaluate(()=>{selectAll();redraw()});const b0=await all();await drag(60,75,[65,70]);const b1=await all();b0.forEach((w,i)=>w.pts.forEach((v,m)=>A(Math.abs(v[0]+5-b1[i].pts[m][0])<.6&&Math.abs(v[1]-5-b1[i].pts[m][1])<.6,i+' '+JSON.stringify([w.pts,b1[i].pts]))));await p.keyboard.press('Control+z');
const cp=await p.evaluate(()=>{selectAll();const c=extract([...sel].filter(k=>k[0]==='e').map(k=>k.slice(2)));let r;commit(()=>{r=insertClip(c,200,0)});return r.map(i=>ENT(i)).filter(e=>e.type==='wire').map(e=>[(e.ja&&r.includes(e.ja))||!e.ja,(e.jb&&r.includes(e.jb))||!e.jb,ktRoutes().get(e.id).pts.map(q=>[+(q.x-200).toFixed(2),+q.y.toFixed(2)])])});A.equal(cp.length,6);cp.forEach((v,i)=>{A(v[0]&&v[1]);A.deepEqual(v[2],b0[i].pts)});await p.keyboard.press('Control+z');
const mi=await p.evaluate(()=>{const l=Object.keys(doc.ents),n=zW().length;commit(()=>ktMirror(l,q=>({x:-q.x,y:q.y})));return zW().slice(n).map(e=>ktRoutes().get(e.id).pts.map(q=>[+(-q.x).toFixed(2),+q.y.toFixed(2)]))});A.equal(mi.length,6);mi.forEach((v,i)=>A.deepEqual(v[0],b0[i].pts[0],i+''));await on();await p.keyboard.press('Control+z');
// 部分コピー: 元の線がなければ枝は入らない
A.equal(await p.evaluate(()=>Object.values(extract([I.P,zW()[3].id]).ents).filter(e=>e.type==='wire').length),0);
// 印刷・DXF に ●
const out=await p.evaluate(()=>{const e=zW()[3];return ktParts(e).dots.length});A.equal(out,1);
// 組で増やす: 記号と枝だけ（元の線は外）
await p.evaluate(()=>{sel=new Set(['e:'+I.H]);ktDupAct()});await p.waitForTimeout(100);await shot('g');const d0=await N();await p.click('#kt-bar .ok');A.equal(await N(),d0+1);let g=await P();A.equal(g.jb,w1.id);await on();await p.keyboard.press('Control+z');
// 元の線を消すと枝も消える。戻せる
await p.evaluate(()=>{sel=new Set(['e:'+zW()[0].id]);deleteSelection()});A.equal(await N(),2);await p.keyboard.press('Control+z');A.equal(await N(),6);
// 読み込み直し
await p.waitForTimeout(700);await p.reload();await p.waitForTimeout(500);A.equal(await p.evaluate(()=>Object.values(doc.ents).filter(e=>e.type==='wire'&&(e.ja||e.jb)).length),3);
A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.log('NG',e.message.slice(0,900),e.stack.split('\n').find(l=>/r5g/.test(l)));process.exit(1)});
