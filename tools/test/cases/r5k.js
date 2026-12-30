// アイコンの並べ替え
const {chromium}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch();
await Promise.all([['cad/','作成','拘束'],['cad3d/','作成','修正']].map(async([u,G0,G1],k)=>{const c=await b.newContext({viewport:{width:1300,height:800},hasTouch:true});const p=await c.newPage();const er=[];p.on('pageerror',e=>er.push(e.message));p.setDefaultTimeout(8000);await p.goto('http://localhost:8123/'+u);await p.waitForSelector('.rgroup');await p.waitForTimeout(k?1500:400);
const g=n=>`.rgroup[data-group="${n}"]`,ids=(n,vis)=>p.$$eval(g(n)+' .rbtn'+(vis?':not(.off)':''),l=>l.map(x=>x.dataset.id)),grp=()=>p.$$eval('.rgroup',l=>l.map(x=>x.dataset.group).join()),box=async s=>(await p.$(s)).boundingBox();
const drag=async(a,t,after,shot,v)=>{const x=await box(a),y=await box(t);await p.mouse.move(x.x+x.width/2,x.y+x.height/2);await p.mouse.down();if(v)await p.mouse.move(y.x+30,after?y.y+y.height-2:y.y+2,{steps:6});else await p.mouse.move(after?y.x+y.width-2:y.x+2,y.y+15,{steps:6});if(shot)await p.screenshot({path:D+shot+'.png'});await p.mouse.up();await p.waitForTimeout(90)};
const o0=await ids(G0),g0=await grp(),vis=await ids(G0,1);
// 上でドラッグ: 出ているものは入れ替わらない。欄は動かない
await drag(`${g(G0)} [data-id="${vis[0]}"]`,`${g(G0)} [data-id="${vis[vis.length-1]}"]`,true,'r5k'+k+'a');A.deepEqual(await ids(G0,1),[...vis.slice(1),vis[0]]);A.equal(await grp(),g0);
// よその欄まで引いても、その欄の端で止まる
await drag(`${g(G0)} [data-id="${vis[0]}"]`,g(g0.split(',')[0]),false);A.deepEqual(await ids(G0,1),vis);
await drag(`${g(G0)} [data-id="${vis[1]}"]`,`${g(G0)} [data-id="${vis[0]}"]`,false);const o1=await ids(G0);
// 読み直しても残る
await p.reload();await p.waitForSelector('.rgroup');await p.waitForTimeout(k?1500:400);A.deepEqual(await ids(G0),o1);
// 一覧で動かす
const row=i=>`#rib-menu [data-row="${i}"]`,rows=()=>p.$$eval('#rib-menu .rm-row',l=>l.map(x=>x.dataset.row)),o2=await ids(G1);
await p.click(g(G1)+' .rlabel');A.deepEqual(await rows(),o2);A.equal(await p.$('.rm-reset.one'),null);await drag(row(o2[0])+' .rm-item',row(o2[2]),true,'r5k'+k+'b',1);A.deepEqual((await rows()).slice(0,3),[o2[1],o2[2],o2[0]]);A.deepEqual(await rows(),await ids(G1));
await p.focus(row(o2[0])+' .rm-grip');await p.keyboard.press('ArrowUp');A.deepEqual((await rows()).slice(0,3),[o2[1],o2[0],o2[2]]);
// 固定は今までどおり押せる。欄ごとのリセットは、ほかの欄に影響しない
await p.click(row(o2[1])+' .rm-pin');A.deepEqual(await p.evaluate(()=>JSON.parse(localStorage[Object.keys(localStorage).find(k=>/\.ribbon$/.test(k))]).items),[o2[1]]);
await p.screenshot({path:D+'r5k'+k+'c.png'});await p.click('.rm-reset.one');A.deepEqual(await rows(),o2);A.deepEqual(await ids(G1),o2);A.deepEqual(await ids(G0),o1);A.equal(await p.$('.rm-reset.one'),null);
// 指: 左のつまみだけ
const cd=await c.newCDPSession(p),R=await box(row(o2[0])+' .rm-grip'),T=await box(row(o2[1])),ty=(type,x,y)=>cd.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y}]});await ty('touchStart',R.x+9,R.y+14);for(const f of [.3,.6,1])await ty('touchMove',R.x+9,R.y+14+(T.y+T.height-2-R.y-14)*f);await ty('touchEnd');await p.waitForTimeout(120);A.deepEqual((await rows()).slice(0,2),[o2[1],o2[0]]);
await p.keyboard.press('Escape');A.equal(await p.$('#rib-menu'),null);
// 右クリックで欄ごとに戻す
await p.click(g(G0)+' .rlabel',{button:'right'});await p.screenshot({path:D+'r5k'+k+'d.png'});await p.getByText(`「${G0}」のアイコンの並びを最初に戻す`).click();A.deepEqual(await ids(G0),o0);A.notDeepEqual(await ids(G1),o2);
// 狭いとき: 並べ替えた順の上から残る。動かしても数は同じ
await p.setViewportSize({width:760,height:800});await p.waitForTimeout(200);const v2=await ids(G0,1);console.log(u,v2.join(),(await ids(G1,1)).join());if(v2.length>1){await drag(`${g(G0)} [data-id="${v2[0]}"]`,`${g(G0)} [data-id="${v2[1]}"]`,true);A.deepEqual((await ids(G0,1)).slice().sort(),v2.slice().sort())}
// 壊れた保存でも出る
await p.evaluate(()=>{const k=Object.keys(localStorage).find(k=>/\.ribbon$/.test(k));localStorage[k]='{"sort":{"作成":5,"無い欄":["x"],"修正":["x","trim"]}}'});await p.reload();await p.waitForTimeout(k?1500:400);A.equal((await ids(G0)).length,o0.length);A.deepEqual(er,[])}));
console.log('ok');await b.close()})().catch(e=>{console.log('NG',e.message.slice(0,700),e.stack.split('\n').find(l=>/r5k/.test(l)));process.exit(1)});
