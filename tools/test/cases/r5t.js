// おすすめ配置の「図面に追加」「閉じる」「おすすめエスカへ」
const {chromium}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch(),p=await(await b.newContext({viewport:{width:1500,height:950}})).newPage(),er=[];p.on('pageerror',e=>er.push(e.message));p.setDefaultTimeout(5000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(300);
const E=(f,a)=>p.evaluate(f,a),snap=()=>E(()=>snapshot()),name=()=>E(()=>tool.name),over=()=>E(()=>{const l=findLocks();return isOver(l[0],l[1])}),open=()=>E(()=>setTool('place'));
await E(()=>{for(const [id,x] of [['caseLA',0],['caseAU',400]]){const t=TEMPLATES.find(t=>t.id===id);commit(()=>{doc.curLayer=layerByName(t.layer||t.name,3).id;buildTemplate(t,{at:{x,y:0}})})}fitView()});const s0=await snap();
await open();await p.locator('[data-at="1"]').click();A(await over());A.notEqual(await snap(),s0);await p.screenshot({path:D+'r5ta.png'});
await p.click('#tidy-opts .cancel');A.equal(await snap(),s0,'閉じる=元どおり');A.equal(await name(),'select');
await p.keyboard.press('Control+z');A(await over(),'元に戻すで動かした状態');await p.keyboard.press('Control+y');A.equal(await snap(),s0);
await open();await p.locator('[data-at="0"]').click();await p.keyboard.press('Escape');A.equal(await snap(),s0,'Esc');
await open();const n=await E(()=>undoStack.length);await p.click('#tidy-opts .cancel');A.equal(await E(()=>undoStack.length),n,'動かさなければ何も残らない');
await open();await p.click('[data-side="1"]');A.notEqual(await snap(),s0);await p.click('#tidy-opts .cancel');A.equal(await snap(),s0,'並べて比較も戻る');
await open();await p.click('#tidy-opts .go');A(await over(),'選ばずに追加=基本');await p.keyboard.press('Control+z');
await open();await p.locator('[data-at="2"]').click();const s1=await snap();await p.click('#tidy-opts .go');A.equal(await snap(),s1);A.equal(await name(),'select');
await open();await p.click('#tidy-opts .cancel');A.equal(await snap(),s1,'決めたあとに開いて閉じても動かない');
await open();await p.click('#tidy-opts .next');A.equal(await name(),'recommend');A.equal(await snap(),s1);await p.screenshot({path:D+'r5tb.png'});
A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.error(e.message);process.exit(1)});
