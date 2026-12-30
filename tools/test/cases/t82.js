// 錠の交換（kokan.js）: 今の扉 → 新しい錠 → 加工とエスカ → 3D で確認 → 出力
const {chromium}=require('playwright');const A=require('assert');const D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist']});const p=await b.newPage({viewport:{width:1280,height:800}});p.setDefaultTimeout(8000);p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});p.on('dialog',d=>d.accept());await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const shot=n=>p.screenshot({path:D+n+'.png'}),txt=()=>p.textContent('#kokan'),go=i=>p.click(`#kokan nav [data-go="${i}"]`);
await p.evaluate(()=>kokanStart());A.equal(await p.locator('#kokan nav button').count(),5);await shot('kj1');
await p.click('.foot .go');await shot('kj2');A((await txt()).includes('どの錠に替えますか'));
await p.click('.foot .go');await shot('kj3');let t=await txt();for(const s of ['奥へ 22、上へ 18、下へ 11、幅 21→25','エスカ','自作する'])A(t.includes(s),s);
await p.click('.foot .go');const f=p.frameLocator('#kokan iframe');await f.locator('canvas').first().waitFor();await p.waitForTimeout(2500);await shot('kj4');
await p.click('.foot .go');t=await txt();A(!/渡す紙/.test(t));A(t.includes('切り欠き図 2　枠の側　LA → AU'));await shot('kj5');
// 3D の左右・裏返し、自作、図面にする
const at3=()=>p.evaluate(()=>kj3D());let k=await at3();A.equal(k.bs,76);A.equal(k.plates.length,2);
await go(2);await p.click('[data-esc=own]');await p.fill('#kokan .own [data-n=W]','90');await go(4);await p.click('#kokan [data-paper=esc]');t=await txt();for(const s of ['エスカ図面','90','4-R5'])A(t.includes(s),s);await shot('kj6');
await go(0);await p.click('[data-dir="-1"]');await p.fill('[data-v=site]','<i>302</i>');await go(2);await shot('kj7');if(await p.locator('#kokan nav [data-go="3"]').count()){await go(3);await p.waitForTimeout(2500);await shot('kj8')}
await go(4);A.equal(await p.locator('#kokan i').count(),0);await p.click('[data-doc]');await p.waitForTimeout(500);A.equal(await p.locator('#kokan').count(),0);await shot('kj9');
const d=await p.evaluate(()=>{const l=findLocks();return{n:l.length,dir:l.map(v=>Math.sign(v.x-v.tip)),tip:Math.abs(l[0].tip-l[1].tip)<.01,k:!!doc.kokan,bs:l.map(v=>+Math.abs(v.x-v.tip).toFixed(2)).sort()}});A.deepEqual(d,{n:2,dir:[-1,-1],tip:true,k:true,bs:[64,76]});
// 途中の内容が残る。開き直すと最後の画面から
await p.evaluate(()=>kokanStart());A.equal(await p.textContent('#kokan nav .on'),'5. 出力');await p.keyboard.press('Escape');A.equal(await p.locator('#kokan').count(),0);
// 3D がない一式: 4 画面で最後まで
const c2=await b.newContext({viewport:{width:1280,height:800},serviceWorkers:'block'});{const p=await c2.newPage();p.setDefaultTimeout(8000);p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});await p.route('**/cad/',async r=>{const v=await r.fetch();await r.fulfill({response:v,body:(await v.text()).replace('<html','<html data-edition="2d"')})});await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);A.equal(await p.evaluate(()=>EDITION),'2d');await p.evaluate(()=>kokanStart());A.equal(await p.locator('#kokan nav button').count(),4);await p.click('#kokan nav [data-go="2"]');A((await p.textContent('.foot .go')).includes('出力'));await p.click('.foot .go');A.equal(await p.textContent('#kokan nav .on'),'4. 出力');A((await p.textContent('#kokan')).includes('切り欠き図 2'));A.equal(await p.locator('#kokan iframe').count(),0)}await p.evaluate(()=>kokanStart());
await p.evaluate(()=>{const t=document.querySelector('#toast');if(t)t.className=''});
// スマホ
await p.setViewportSize({width:390,height:780});for(const i of [0,1,2,3,4]){await go(i);A(await p.evaluate(()=>document.documentElement.scrollWidth<=390&&document.querySelector('#kokan').scrollWidth<=390),'横はみ出し '+i);await p.waitForTimeout(i===3?2500:100);await shot('kjm'+i)}
console.log('ok');await b.close()})().catch(e=>{console.log('FAIL',e.stack);process.exit(1)})
