// 使っている道具のアイコンをもう一度押すと「選択」に戻る
const {chromium}=require('playwright'),A=require('assert');(async()=>{const b=await chromium.launch(),er=[];const p=await(await b.newContext({viewport:{width:2300,height:900}})).newPage();p.on('pageerror',e=>er.push(e.message));p.setDefaultTimeout(5000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(300);
const E=(f,a)=>p.evaluate(f,a),nm=()=>E(()=>tool.name+(typeof tool.arg==='string'||tool.arg===true?':'+tool.arg:'')),btn=id=>p.locator(`.rbtn[data-id="${id}"]`),on=id=>btn(id).evaluate(x=>x.classList.contains('active')),press=async id=>{await btn(id).click();await p.waitForTimeout(20)};
await E(()=>{for(const [id,x] of [['caseLA',0],['caseAU',400]]){const t=TEMPLATES.find(t=>t.id===id);commit(()=>{doc.curLayer=layerByName(t.layer||t.name,3).id;buildTemplate(t,{at:{x,y:0}})})}fitView()});
const ids=await E(()=>RIBBON.flatMap(g=>g.items).filter(i=>i.tool&&i.tool!=='select'&&!i.act).map(i=>i.id));A(ids.length>20);let n=0;for(const id of ids){if(id==='compare'||!await btn(id).isVisible())continue;n++;if(id==='move')await E(()=>selectAll());await press(id);if(await nm()==='select')throw Error(id+' が始まらない');A(await on(id),id);await p.waitForTimeout(520);await press(id);A.equal(await nm(),'select',id);A(await on('select'));}
A(n>20,'見えた数 '+n);
// 別の道具・引数違いへは、そのまま移る
await press('rect');await press('rectc');A.equal(await nm(),'rect:true');await press('con-coll');await press('con-fix');A.equal(await nm(),'con:fix');
// ダブルクリックでは消えない
await btn('line').dblclick();A.equal(await nm(),'line');await p.waitForTimeout(520);
// 描きかけは捨てる・図形は増えない。選択をもう一度押しても選択のまま
const c=await E(()=>Object.keys(doc.ents).length);await p.mouse.click(700,500);await p.waitForTimeout(520);await press('line');A.equal(await nm(),'select');A.equal(await E(()=>Object.keys(doc.ents).length),c);await press('select');A.equal(await nm(),'select');
// 作図線モードは、道具と一緒に付く
await E(()=>{sel.clear()});await press('cons');await press('con-coll');A(await on('cons')&&await on('con-coll'));await p.waitForTimeout(520);await press('con-coll');A(await on('cons'));await press('cons');A(!await on('cons'));
// 欄の一覧から・3D
await p.setViewportSize({width:1000,height:800});await p.waitForTimeout(200);await p.locator('.rgroup[data-group="作成"] .rlabel').click();await p.click('[data-run=arc]');A.equal(await nm(),'arc');await p.waitForTimeout(520);await p.locator('.rgroup[data-group="作成"] .rlabel').click();await p.click('[data-run=arc]');A.equal(await nm(),'select');
const q=await b.newPage();q.on('pageerror',e=>er.push('3D '+e.message));await q.goto('http://localhost:8123/cad3d/');await q.waitForTimeout(1500);await q.locator('.rbtn:visible').nth(2).click();await q.waitForTimeout(200);
A.deepEqual(er,[]);console.log('ok',n);await b.close()})().catch(e=>{console.error(e.message,(e.stack.match(/r5v.js:\d+/)||[])[0]);process.exit(1)});
