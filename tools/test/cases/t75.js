// AU の 3 つ穴（φ30・2-φ9）、55 でひし形、前の保存データの入れ替え、左右のビス穴の確認、LA のケースのシリンダーの穴
const {chromium}=require('playwright'),assert=require('assert');
(async()=>{const b=await chromium.launch(),p=await b.newPage({viewport:{width:1300,height:900}}),errs=[];p.on('pageerror',e=>errs.push(e.message));
const open=async()=>{await p.goto('http://localhost:8123/cad3d/fit.html');await p.waitForFunction(()=>window.cad3d);};
const vol=(k)=>p.evaluate((k)=>cad3d.bodies.find(b=>b.key===k).solid.volume(),k), near=(a,b,m)=>assert(Math.abs(a-b)<Math.abs(b)*0.01,`${m}: ${a} / ${b}`);
const dims=(o)=>p.evaluate((o)=>{const s=JSON.parse(JSON.stringify(cad3d.st));Object.assign(s.case.dims,o);cad3d.st=s;},o);
await open(); assert.equal(await p.evaluate(()=>cad3d.st.case.dims.levD),30);
// 扉の残り（ケースの両側 14mm 分）から、穴の形ごとの差を確かめる
const v3=await vol('door'); await dims({levD:30.001}); const v1=await vol('door'), side=40-25-1, A=(d)=>Math.PI*d*d/4;
near(v1-v3,2*A(9)*side,'左右の φ9');
await dims({levD:55}); const vd=await vol('door'); assert(v3-vd>1000,'55 でひし形');
// 保存し直した 55 はひし形のまま。前の版の保存データ（印なし）は 3 つ穴に
const K='sketchcad3d.state';
await p.evaluate((K)=>{const s=JSON.parse(JSON.stringify(cad3d.st));localStorage.setItem(K,JSON.stringify(s));},K); await open(); assert.equal(await p.evaluate(()=>cad3d.st.case.dims.levD),55);
await p.evaluate((K)=>{const s=JSON.parse(JSON.stringify(cad3d.st));delete s.au3;localStorage.setItem(K,JSON.stringify(s));},K); await open(); assert.equal(await p.evaluate(()=>cad3d.st.case.dims.levD),30);
// 左右のビス穴: AU 用の板は合う、LA にすると かぶる
const txt=()=>p.evaluate(()=>document.querySelector('#panel').textContent);
assert(!/左右のビス穴/.test(await txt())); assert(/ハンドル穴（φ30）は板の穴の中/.test(await txt()));
await p.selectOption('#case-sel','caseLA'); await p.waitForTimeout(400); assert(/左右のビス穴（φ8・間隔 34）に板がかぶる/.test(await txt()));
// LA のケース: BS 64 でもシリンダーの穴が開く。3D の画面の形も同じ
const r=await p.evaluate(async()=>{const M=await import('#cases'),q=M.caseStart('caseLA',64),x=(id,bs,side,o)=>{const c=M.caseStart(id,bs);Object.assign(c.dims,o);return M.caseBoxes({T:40,bs:c.bs,side,dims:c.dims,cid:id,door:true});};
return{la:x('caseLA',64,'R').caseBores.map(b=>b.d),la76:x('caseLA',76,'R').caseBores.map(b=>b.d),au:x('miwaAU',76,'L').doorBores.map(b=>[b.d,b.x]),au6:x('case6AU',76,'R').doorBores.map(b=>b.d),dia:x('miwaAU',76,'R',{levD:55}).doorBores.map(b=>!!b.chain)};});
assert.deepEqual(r,{la:[33],la76:[38],au:[[38,76],[30,76],[9,98],[9,54]],au6:[38,30,9,9],dia:[false,true]});
assert.deepEqual(errs,[]); console.log('OK'); await b.close();})().catch(e=>{console.error(e);process.exit(1);});
