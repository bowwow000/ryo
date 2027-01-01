// メーカーの図面から作った錠（ねじ穴の径違い・端の穴なし・線がばらばら・図の間隔違い）でも、フロントとストライクが重なる
const {chromium}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch(),er=[];
const run=async(rev,mir,frontHole)=>{const p=await b.newPage({viewport:{width:1500,height:900}});p.on('pageerror',e=>er.push(e.message));p.on('dialog',d=>d.accept());await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(300);
await p.evaluate(([mir,fh])=>{const q=CASE_TPL.find(t=>t.id==='caseLA').lock;doc=newDoc();const L=layerByName('MIWA LA ケース (自作)',7);doc.curLayer=L.id;const m=mir?-1:1,X0=300,ln=(a,b,c,d)=>addLine(addPt(X0+m*a,b),addPt(X0+m*c,d)),rc=(a,b,c,d)=>{ln(a,b,c,b);ln(c,b,c,d);ln(c,d,a,d);ln(a,d,a,b)},ci=(x,y,r)=>addCircle(addPt(X0+m*x,y),r);
commit(()=>{rc(0,0,4.5,170);rc(4.5,20.5,82,149.5);ci(64,123.5,19);ci(64,43.5,7.5);ci(47,43.5,4);ci(81,43.5,4);rc(-21,81,0,106);
 rc(-75,0,-50,170);if(fh){ci(-62.5,10,4.15);ci(-62.5,160,4.15)}else{ci(-62.5,27,4.15);ci(-62.5,143,4.15)}rc(-69,81,-57,106);
 // ストライク: 角丸なし・皿の径。l=24 r=12.5、軸 -166
 rc(-190,21,-153.5,131);ci(-166,31,4.15);ci(-166,121,4.15);rc(-175,42.5,-159,109.5);
 rc(-250,21,-248,131);rc(-248,41,-228,111)});insertTemplate('caseAU');if(mir){}reanalyze();fitView()},[mir,frontHole]);
const at=()=>p.evaluate(()=>{const[a,b]=findLocks(),A=lockSplit(a),B=lockSplit(b);return[A.at,B.at,a.y,b.y]});
const r0=await at();for(const k of['front','strike'])A(r0[0][k]!==undefined,k+' なし');if(mir){A(Math.abs(r0[0].front-362.5)<.05&&Math.abs(r0[0].strike-466)<.05,JSON.stringify(r0[0]));await p.close();return}
if(rev)await p.evaluate(()=>{lockPair=findLocks().map(l=>l.id).reverse()});
await p.evaluate(()=>setTool('place'));await p.locator('#tidy-opts [data-at="0"]').click();await p.waitForTimeout(200);await p.screenshot({path:D+`r6g${+rev}${+mir}${+frontHole}.png`});
const r=await at();for(const k of['front','strike','case'])A(Math.abs(r[0][k]-r[1][k])<.05,`${k} ${r[0][k]} ${r[1][k]}`);
// 部品の中身も一緒に動いている（自作の方の形がくずれない）
const sh=await p.evaluate(()=>{const l=findLocks()[0],s=lockSplit(l);return Object.fromEntries(['front','strike','tro','case'].map(n=>[n,[...s.pts].filter(p=>s.part(p)===n).length]))});A.deepEqual(sh,{front:sh.front,strike:sh.strike,tro:sh.tro,case:sh.case});A(sh.front>=10&&sh.strike+sh.tro>=18&&sh.tro>=8,JSON.stringify(sh));
const w=await p.evaluate(()=>{const l=findLocks()[0],s=lockSplit(l),v=n=>[...s.pts].filter(p=>s.part(p)===n).map(p=>PT(p).x);return['front','strike','tro'].map(n=>+(Math.max(...v(n))-Math.min(...v(n))).toFixed(2))});A.deepEqual(w,[25,36.5,22]);
await p.locator('#tidy-opts [data-side="1"]').click();await p.waitForTimeout(200);await p.screenshot({path:D+`r6gs${+rev}${+mir}${+frontHole}.png`});A(await p.locator('.side-tbl').count());
await p.locator('#tidy-opts [data-side=""]').click();await p.waitForTimeout(150);const r2=await at();for(const k of['front','strike'])A(Math.abs(r2[0][k]-r2[1][k])<.05,'戻し '+k);
// 元穴が見える高さではハッチが入る
if(!rev){await p.locator('#tidy-opts [data-at]').last().click();await p.waitForTimeout(150);const h=await p.evaluate(()=>doc.layers.some(l=>l.name===SEEN_LAYER)),bad=await p.evaluate(()=>{const[a,b]=findLocks();return placeSeen(a,b,b.y).rects.length});A.equal(h,bad>0)}
console.log(rev,mir,frontHole,JSON.stringify(sh));await p.close()};
await Promise.all([run(false,false,false),run(true,false,false),run(false,true,false),run(false,false,true)]);A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.error('NG',e.message);process.exit(1)});
