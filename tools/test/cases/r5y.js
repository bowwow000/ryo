// 練習 系統図 1: 記号を選ぶ所から始まる
const {chromium}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch(),er=[];const p=await(await b.newContext({viewport:{width:1300,height:850}})).newPage();p.on('pageerror',e=>er.push(e.message));p.setDefaultTimeout(4000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const now=()=>p.innerText('#lesson .ls-now'),n=()=>p.evaluate(()=>Object.values(doc.ents).filter(e=>!entLayer(e).frame).map(e=>e.n).join());
await p.click('.tab-how');await p.locator('.hp-les').getByText('系統図 1').first().click();await p.waitForTimeout(500);
if(!await p.locator('#lesson').count())await p.evaluate(()=>startLesson(LESSONS.findIndex(l=>l.id==='k1')));await p.waitForTimeout(400);
A.match(await now(),/「記号」を押す/);await p.click('.rbtn[data-id=ktsym]');await p.waitForTimeout(500);
A.match(await now(),/左の欄で「電気錠制御盤」を押す/);A.equal(await p.locator('#kt-bar [aria-pressed=true]').count(),0);A.equal(await p.locator('#kt-bar .ls-glow span').innerText(),'電気錠制御盤');
// 選ばずに図面を押しても、置かれず案内が出る
await p.mouse.move(700,300);await p.mouse.down();await p.mouse.up();await p.waitForTimeout(100);A.equal(await n(),'');A.match(await p.evaluate(()=>document.body.innerText),/先に、左の欄で記号を選んで/);await p.screenshot({path:D+'r5ya.png'});
await p.click('#kt-bar .ls-glow');await p.waitForTimeout(500);A.match(await now(),/薄い丸の辺り/);await p.mouse.move(690,310);await p.mouse.down();await p.mouse.up();await p.waitForTimeout(800);A.equal(await n(),'電気錠制御盤');A.match(await now(),/「電気錠」を押す/);
// もう一度始めても同じ。練習でないときは、最初から選んである
await p.evaluate(()=>startLesson(LESSONS.findIndex(l=>l.id==='k1')));await p.click('.rbtn[data-id=ktsym]');await p.waitForTimeout(500);A.match(await now(),/「電気錠制御盤」を押す/);
await p.reload();await p.waitForTimeout(400);await p.evaluate(()=>setTool('ktsym'));A.equal(await p.locator('#kt-bar [aria-pressed=true]').count(),1);
A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
