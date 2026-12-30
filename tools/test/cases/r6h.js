// 2D から移ったときに、使う図面と置く平面を選ぶ
const {chromium}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/',U='http://localhost:8123/';(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist']}),er=[];
const run=async(v,t)=>{const p=await(await b.newContext({viewport:v})).newPage();p.on('pageerror',e=>er.push(e.message));p.setDefaultTimeout(30000);await p.goto(U+'cad/');await p.waitForTimeout(400);
const go=async()=>{await p.click('#tabs .d23 a');await p.waitForURL(/cad3d/);await p.waitForFunction(()=>window.cad3d?.SK);await p.waitForTimeout(400)},open=()=>p.locator('dialog[open]').count(),back=async()=>{await p.click('#b-2d');await p.waitForURL(/\/cad\/$/);await p.waitForTimeout(400)},F=()=>p.evaluate(()=>cad3d.D.feats.map(x=>[x.type,x.name,x.plane&&(x.plane.p||x.plane.kind)]));
await go();A.equal(await open(),0,'空なら聞かない');await back();
const rect=(n)=>p.evaluate(n=>{commit(()=>{const q=[[100,50],[190,50],[190,300],[100,300]].map(([x,y])=>addPt(x+n,y));for(let i=0;i<4;i++)addLine(q[i],q[(i+1)%4])})},n);await rect(0);
await p.evaluate(()=>{const n=document.title;newTab();commit(()=>{addCircle(addPt(0,0),30)})});await go();A.equal(await open(),1);await p.screenshot({path:D+`r6h${t}1.png`});
A.deepEqual(await p.$$eval('dialog .tab2d button',l=>l.map(x=>x.innerText.trim()+x.getAttribute('aria-pressed')).sort()),['図面1false','図面2true']);A.equal(await p.evaluate(()=>{const d=document.querySelector('dialog');return d.scrollWidth<=d.clientWidth+1&&d.getBoundingClientRect().bottom<=innerHeight}),true);
await p.click('dialog .cancel');A.deepEqual(await F(),[]);await back();
// 正面に置いて厚み
await go();await p.click('dialog [data-p=XZ]');await p.click('dialog .put');await p.waitForFunction(()=>cad3d.cmd?.type==='extrude');A.deepEqual((await F())[0],['sketch','図面2','XZ']);await p.evaluate(()=>{cad3d.okCmd()});await p.waitForFunction(()=>!cad3d.cmd);
const bb=await p.evaluate(()=>{const s=[...cad3d.stateAt(cad3d.end()).bodies.values()][0].boundingBox;return s.bounds});const w=[0,1,2].map(i=>bb[1][i]-bb[0][i]);A(Math.abs(w[0]-60)<.1&&Math.abs(w[2]-60)<.1&&w[1]<59,w.join());
await back();await go();A.equal(await open(),0,'同じ図面なら聞かない');await back();
// 直したらまた聞く。面を選んで置く
await p.evaluate(()=>{commit(()=>{Object.values(doc.ents).find(e=>e.type==='circle').r=10})});await go();A.equal(await open(),1);await p.click('dialog [data-p=pick]');await p.click('dialog .put');await p.waitForFunction(()=>cad3d.cmd?.type==='sketch');
const c=await p.evaluate(()=>{const v=cad3d.view,r=document.getElementById('cv').getBoundingClientRect(),s0=[...cad3d.stateAt(cad3d.end()).bodies.values()][0].boundingBox.bounds,s=v.screen([0,s0[0][1],0]);return[s[0]+r.left,s[1]+r.top]});await p.mouse.move(...c);await p.mouse.click(...c);await p.waitForFunction(()=>cad3d.cmd?.type==='extrude');const l=await F();A.equal(l.length,3);A(l[2][2]==='face','面 '+l[2][2]);await p.waitForTimeout(300);await p.screenshot({path:D+`r6h${t}2.png`});
await p.evaluate(()=>cad3d.endCmd(false));
// 出さない設定
await p.evaluate(()=>cad3d.startCmd('from2d'));await p.click('.ask2d input');await p.keyboard.press('Escape');await back();await p.evaluate(()=>commit(()=>{addCircle(addPt(90,0),5)}));await go();A.equal(await open(),0,'出さない設定');await p.context().close()};
await Promise.all([run({width:1500,height:850},'a'),run({width:390,height:780},'b')]);A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.error('NG',e.message,e.stack.split('\n').find(l=>/r6h/.test(l)));process.exit(1)});
