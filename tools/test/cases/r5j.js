// テンプレートの分け方とカスタム
const {chromium}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:1300,height:850}});const p=await c.newPage();const er=[],dl=[];let ans='';p.on('pageerror',e=>er.push(e.message));p.on('dialog',d=>{dl.push(d.message());d.type()==='prompt'?d.accept(ans):d.accept()});p.setDefaultTimeout(4000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const E=(f,a)=>p.evaluate(f,a),open=async(k)=>{await E(()=>templateDialog());if(k!==undefined)await p.click(`.tpl-tabs [data-cls="${k}"]`)},names=()=>E(()=>[...document.querySelectorAll('.tpl-list label')].map(l=>l.querySelector('span').textContent)),close=()=>E(()=>closeNewDialog()),shot=n=>p.screenshot({path:D+'r5j'+n+'.png'});
// 分け方
await open('');const n0=(await names()).length;await open('part');const n1=(await names()).length;await shot('a');await open('prod');const l2=await names();await shot('b');A(l2.every(x=>/ケース/.test(x)||/^ART |^MIWA TE|^GOAL (2510|BGU|PXK) /.test(x)));A.equal(n0,n1+l2.length);A.equal(await E(()=>[...document.querySelector('[name=maker]').options].filter(o=>!o.hidden).map(o=>o.value).join()),',MIWA,GOAL,ART');
await open('my');A.equal((await names()).length,0);A(await p.locator('.my-add').isDisabled());await shot('c');await close();
// 登録: 寸法つきのエスカ（原点にくっついたもの）
await E(()=>{commit(()=>{buildTemplate(TEMPLATES.find(t=>t.kind==='エスカッション'&&t.outline.type==='rect'))});reanalyze();selectAll();fitView();window.S0={dof:analysis.dof,e:Object.keys(doc.ents).length,c:Object.keys(doc.cons).length}});
const s0=await E(()=>S0);const pt=await E(()=>{const e=Object.values(doc.ents).find(e=>e.type==='line'),q=toS({x:PT(e.a).x*.6+PT(e.b).x*.4,y:PT(e.a).y*.6+PT(e.b).y*.4}),r=cv.getBoundingClientRect();return[q.x+r.left,q.y+r.top]});
await p.mouse.move(...pt);await p.mouse.down({button:'right'});await p.mouse.up({button:'right'});await p.waitForTimeout(100);await shot('d');await p.getByText('テンプレートに登録…').click();await p.fill('[name=n]','現場A用');await shot('e');await p.click('#new-dlg .ok');A.equal((await E(()=>myLoad())).length,1);
// 2 つめ: 複数レイヤー（錠ケースと外装）、3 つめ: 系統図
await E(()=>{trimPick='lever50';insertTemplate('caseALV3JM',true);selectAll()});await E(()=>myAddDialog());await p.fill('[name=n]','錠と外装');await p.click('#new-dlg .ok');
await E(()=>{newTab?.();});await E(()=>{sel.clear();commit(()=>{const a=ktAddSym({k:'box',t:'M',n:'M'},{x:500,y:0}),b=ktAddSym({k:'box',t:'X',n:'X'},{x:560,y:30}),id=nid('e');doc.ents[id]={id,type:'wire',sa:true,sb:true,a:ENT(a).p,b:ENT(b).p,w:ktCables()[0].id,layer:doc.curLayer};sel=new Set([a,b,id].map(i=>'e:'+i))})});await E(()=>myAddDialog());await p.fill('[name=n]','系統の組');await p.click('#new-dlg .ok');
await open('my');A.deepEqual(await names(),['現場A用','錠と外装','系統の組']);
A.equal(await p.locator('.tpl-list label b').first().textContent(),'90×250');
// 並べ替え・名前
const row=(n)=>p.locator('.tpl-list label',{hasText:n});await row('系統の組').locator('[data-mv="-1"]').click();A.deepEqual(await names(),['現場A用','系統の組','錠と外装']);await row('系統の組').locator('[data-mv="-1"]').dblclick();await p.waitForTimeout(100);A(await p.locator('#new-dlg').count(),'2 回押しで入ってしまった');A.equal((await names()).length,3);
ans='錠と外装';await row('現場A用').locator('[data-mv="name"]').click();A((await names()).includes('現場A用'));ans='現場B用 <b>';await row('現場A用').locator('[data-mv="name"]').click();A((await names()).includes('現場B用 <b>'));
for(const n of ['系統の組','錠と外装','現場B用']){await row(n).hover();await p.waitForTimeout(60);A(await E(()=>[...document.querySelector('.tpl-prev canvas').getContext('2d').getImageData(0,0,150,150).data].some((v,i)=>i%4===3&&v)),'見本なし '+n);if(n==='錠と外装')await shot('f')}
// 新しい図面で開く: 寸法・拘束が同じ、自由度は +2（原点から離れた分）
await row('現場B用').locator('span').first().click();await p.click('#new-dlg .new');let q=await E(()=>{reanalyze();return{dof:analysis.dof,red:!!analysis.redundant,e:Object.keys(doc.ents).length,c:Object.keys(doc.cons).length,l:doc.layers.map(l=>l.name),d:Object.values(doc.cons).filter(isDim).every(c=>{const m={...c};measureDim(m);return Math.abs(m.v-c.v)<1e-4})}});console.log(JSON.stringify([s0,q]));A.deepEqual([q.dof-s0.dof,q.red,q.e,q.d],[2,false,s0.e,true]);A(q.l.includes('現場B用 <b>'));await shot('g');
// 今の図面に追加: 複数レイヤー → 錠として見つかる。元に戻す 1 回
await open('my');await row('錠と外装').locator('span').first().click();await p.click('#new-dlg .ok');q=await E(()=>({l:doc.layers.map(l=>l.name),k:findLocks().map(l=>l.short),of:doc.layers.filter(l=>l.of).length,s:sel.size}));A.deepEqual(q.k,['ALV3 JM']);A.equal(q.of,2);A(q.s>50);await p.keyboard.press('Control+z');A.equal(await E(()=>Object.keys(doc.ents).length),s0.e);
await open('my');await row('系統の組').locator('span').first().dblclick();A.equal(await E(()=>Object.values(doc.ents).filter(e=>e.type==='wire'&&ktRoutes().get(e.id)).length),1);
// 同じ名前で置き換え・絞り込み・すべての中・表示を選ぶ
await E(()=>myAddDialog());await p.fill('[name=n]','系統の組');await p.click('#new-dlg .ok');A.equal((await E(()=>myLoad())).length,3);A(dl.some(x=>/置き換え/.test(x)));
await open('my');await p.fill('[name=q]','系統');A.equal((await names()).length,1);A.equal(await p.locator('.my-b [data-mv="1"]').count(),0);await open('');A.equal((await names()).length,n0+3);await p.click('.tpl-edit');A.equal(await p.locator('.tpl-h').count(),n0);await close();
// 削除・別タブと合わせる・読み込み直し
const p2=await c.newPage();await p2.goto('http://localhost:8123/cad/');await p2.waitForTimeout(400);A.equal(await p2.evaluate(()=>myLoad().length),3);await p2.close();
await open('my');await row('系統の組').locator('[data-mv="del"]').click();A.equal((await names()).length,2);await close();await p.reload();await p.waitForTimeout(400);A.equal(await E(()=>myLoad().length),2);
// 壊れた保存でも開ける・いっぱいのとき
A.equal(await E(()=>{const f=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw 1};const r=mySave(l=>[]);Storage.prototype.setItem=f;return r+','+myLoad().length}),'false,2');await E(()=>localStorage.setItem(MY_KEY,'{bad'));await open('my');A.equal((await names()).length,0);
// スマホ
await p.setViewportSize({width:390,height:800});await close();await E(()=>{selectAll()});await open('my');await shot('h');A(await E(()=>document.querySelector('#new-dlg form').scrollWidth<=document.querySelector('#new-dlg form').clientWidth+1));
A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.log('NG',e.message.slice(0,900),e.stack.split('\n').find(l=>/r5j/.test(l)));process.exit(1)});
