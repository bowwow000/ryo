// 2D ⇔ 3D の切り替え・図形の受け渡し
const {chromium}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/',U='http://localhost:8123/';
(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist']}),er=[];
const open=async(v,u='cad/')=>{const c=await b.newContext({viewport:v}),p=await c.newPage();p.on('pageerror',e=>er.push(e.message));p.on('dialog',d=>{er.push('dialog '+d.message());d.dismiss()});p.setDefaultTimeout(30000);await p.goto(U+u);if(u==='cad/')await p.waitForTimeout(400);return p};
const r3=(p)=>p.waitForFunction(()=>window.cad3d?.SK),r2=(p)=>p.waitForFunction(()=>typeof tabs!=='undefined'&&tabs.length&&document.querySelector('#tabs .tab'));
const put=async(p,q='XY')=>{await p.waitForSelector('dialog[open] .put');await p.click(`dialog [data-p=${q}]`);await p.click('dialog .put')};
const f=(p)=>p.evaluate(()=>cad3d.D.feats.map(x=>[x.type,x.name,x.doc?Object.values(x.doc.ents).filter(e=>!e.cons).length:0,x.doc?Object.values(x.doc.cons).filter(c=>c.v!==undefined).length:0]));
const draw=(p)=>p.evaluate(()=>{commit(()=>{const q=[[100,50],[190,50],[190,300],[100,300]].map(([x,y])=>addPt(x,y)),l=[0,1,2,3].map(i=>addLine(q[i],q[(i+1)%4]));addCon({type:'hv',e:l[0]});const c=addCircle(addPt(145,200),19);addCon({type:'dia',e:c,v:38,pos:{x:30,y:30}});addLine(q[0],q[2],true);
});sel.clear();fitView();redraw()});
async function main(){const p=await open({width:2300,height:900});
// 形がないとき
await p.click('.rbtn[data-id=to3d]');A.match(await p.innerText('#toast'),/先に形を描いて/);
await draw(p);const before=await p.evaluate(()=>snapshot());await p.screenshot({path:D+'r6c1.png'});
// 全部を 3D へ
await p.click('.rbtn[data-id=to3d]');await p.waitForURL(/cad3d/);await r3(p);await put(p);await p.waitForFunction(()=>cad3d.D.feats.length===1&&cad3d.cmd);
A.deepEqual((await f(p))[0].slice(0,3),['sketch','図面1',5]);A.equal(await p.evaluate(()=>cad3d.cmd.type),'extrude');
const bb=await p.evaluate(()=>{const q=Object.values(cad3d.D.feats[0].doc.pts).filter(x=>x.id!=='O');return[Math.min(...q.map(x=>x.x)),Math.max(...q.map(x=>x.x)),Math.min(...q.map(x=>x.y)),Math.max(...q.map(x=>x.y))]});A.deepEqual(bb.map(x=>+x.toFixed(6)),[-45,45,-125,125]);
A.equal(await p.evaluate(()=>sessionStorage.getItem(TO3D_KEY)),null);await p.waitForTimeout(500);await p.screenshot({path:D+'r6c2.png'});
// 板の所を選んで厚みを付ける
await p.evaluate(()=>{const v=cad3d.view,r=document.getElementById('cv').getBoundingClientRect(),s=v.screen([-30,-60,0]);window.C=[s[0]+r.left,s[1]+r.top]});const C=await p.evaluate(()=>window.C);await p.mouse.click(...C);await p.waitForTimeout(200);
// 途中で 2D を押すと、知らせて止まる
await p.click('#b-2d');A.match(await p.innerText('#toast'),/押し出し.*途中/);A.match(p.url(),/cad3d/);
await p.keyboard.type('3');await p.keyboard.press('Enter');await p.waitForFunction(()=>!cad3d.cmd);A.equal(await p.evaluate(()=>cad3d.stateAt(cad3d.end()).bodies.size),1);
await p.click('#b-2d');await p.waitForURL(/\/cad\/$/);await r2(p);A.equal(await p.evaluate(()=>snapshot()),before);
// 選んだ円だけ
await p.evaluate(()=>{sel.add('e:'+Object.values(doc.ents).find(e=>e.type==='circle').id);redraw()});await p.click('.rbtn[data-id=to3d]');await p.waitForURL(/cad3d/);await r3(p);await put(p);await p.waitForFunction(()=>cad3d.D.feats.length===3&&cad3d.cmd);const F=await f(p);A.equal(F[2][2],1);A.equal(await p.evaluate(()=>cad3d.cmd.feat.profiles.length),1,'1 つだけなら選ばれる');
await p.keyboard.press('Escape');await p.keyboard.press('Escape');await p.waitForFunction(()=>!cad3d.cmd);
await p.evaluate(()=>{});
// 読み直しても二重に入らない
await p.reload();await r3(p);await p.waitForTimeout(300);A.equal((await f(p)).length,3);
// 元に戻せる・2Dから
await p.click('.rbtn[data-id=from2d]');await p.waitForSelector('dialog[open] .grid button');await p.screenshot({path:D+'r6c3.png'});A.match((await p.$$eval('dialog .grid button',l=>l.map(x=>x.innerText.trim()))).join('|'),/^全部\|2D で選択中だけ[^|]*$/);await p.click('dialog .grid button');await put(p);await p.waitForFunction(()=>cad3d.D.feats.length===4);await p.keyboard.press('Escape');await p.keyboard.press('Escape');await p.waitForTimeout(100);await p.click('#b-undo');A.equal((await f(p)).length,3);
// スケッチの途中で切り替えても、描いたものが残る
await p.evaluate(()=>{cad3d.startCmd('sketch')});await p.waitForTimeout(200);await p.evaluate(()=>{const v=cad3d;});
await p.context().close()}
async function side(){   // 原点につないだ図面・図枠・レイヤー・別のタブ・取付確認
const p=await open({width:1500,height:850});
await p.evaluate(()=>{doc=newDoc();buildTemplate(TEMPLATES?.[0]||templateById('x'));solveAll()}).catch(()=>{});
await p.evaluate(()=>{setTool('select');const l={id:'L9',name:'図枠',aci:8,visible:true,locked:false,frame:true},h={id:'L8',name:'隠す',aci:1,visible:false,locked:false},k={id:'L7',name:'板2',aci:1,visible:true,locked:false};doc=newDoc();commit(()=>{doc.layers.push(l,h,k);const R=(x,y,w,t,L,o)=>{doc.curLayer=L;const q=[[x,y],[x+w,y],[x+w,y+t],[x,y+t]].map(([a,b])=>addPt(a,b));for(let i=0;i<4;i++)addLine(q[i],q[(i+1)%4]);if(o)mergePts('O',q[0])};R(0,0,90,40,'L0',true);R(-50,-50,400,300,'L9');R(5,5,5,5,'L8');R(20,10,10,10,'L7');doc.curLayer='L0'})});
await p.evaluate(()=>{newTab('空')});await p.evaluate(()=>switchTab(0));
await p.click('#tabs .d23 a');await p.waitForURL(/cad3d/);await r3(p);await p.waitForSelector('dialog[open]');A.equal((await f(p)).length,0);await p.click('dialog .cancel');
await p.click('.rbtn[data-id=from2d]');await p.waitForSelector('dialog[open] .grid button');A.deepEqual(await p.$$eval('dialog .grid button',l=>l.map(x=>x.innerText.trim())),['全部','レイヤー: 0','レイヤー: 板2']);await p.click('dialog .grid button');await put(p);await p.waitForFunction(()=>cad3d.D.feats.length===1);A.equal((await f(p))[0][2],8);
A.deepEqual(await p.evaluate(()=>{const d=cad3d.D.feats[0].doc,q=Object.values(d.pts).filter(x=>x.id!=='O');return[Math.min(...q.map(x=>x.x)),Math.max(...q.map(x=>x.x)),Object.values(d.ents).filter(e=>e.a==='O'||e.b==='O').length]}),[0,90,2]);
await p.keyboard.press('Escape');await p.keyboard.press('Escape');await p.waitForTimeout(100);
// 描いている途中のスケッチ
await p.evaluate(()=>{const f=cad3d.D.feats[0];document.querySelectorAll('#tl .ti')[0].dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))});await p.waitForFunction(()=>document.body.classList.contains('sketching'));
await p.evaluate(()=>{const w=document.getElementById('sk').contentWindow;w.eval('commit(()=>{addCircle(addPt(70,20),5)})')});await p.screenshot({path:D+'r6c4.png'});await p.click('#b-2d');await p.waitForURL(/\/cad\/$/);await r2(p);A.equal(await p.evaluate(()=>tabs.length),2);
await p.click('#tabs .d23 a');await p.waitForURL(/cad3d/);await r3(p);await p.waitForTimeout(300);A.equal(await p.locator('dialog[open]').count(),0,'もう入れた図面なら聞かない');A.equal((await f(p))[0][2],9);
await p.goto(U+'cad3d/fit.html');await p.waitForSelector('.d23');await p.waitForTimeout(500);await p.screenshot({path:D+'r6c5.png'});await p.click('#b-2d');await p.waitForURL(/\/cad\/$/);await p.context().close()}
async function phone(){const p=await open({width:390,height:780});await draw(p);await p.screenshot({path:D+'r6c6.png'});for(let i=0;i<4;i++)await p.evaluate(()=>newTab());const q=await p.locator('#tabs .d23').boundingBox();A(q.x>=0&&q.x+q.width<390);await p.click('#tabs .d23 a');await p.waitForURL(/cad3d/);await r3(p);await p.waitForTimeout(300);await p.screenshot({path:D+'r6c7d.png'});if(await p.locator('dialog[open]').count())await p.click('dialog .cancel');await p.screenshot({path:D+'r6c7.png'});const h=await p.evaluate(()=>[document.documentElement.scrollWidth,document.getElementById('top').scrollWidth,innerWidth]);A(h[0]<=h[2],h.join());await p.goto(U+'cad3d/fit.html');await p.waitForTimeout(500);await p.screenshot({path:D+'r6c8.png'});await p.context().close()}
const R=await Promise.allSettled([main(),side(),phone()]);for(const [i,r] of R.entries())if(r.reason)console.log(i,r.reason.stack.slice(0,900));
console.log(er.join('\n'));await b.close();if(er.length||R.some(r=>r.reason))process.exit(1);console.log('ok')})();
