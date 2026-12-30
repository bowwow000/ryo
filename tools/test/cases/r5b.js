const {chromium,devices}=require('playwright');const A=require('assert');const D=((process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/');(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:1300,height:850}});const p=await c.newPage();const errs=[];const watch=(p)=>{p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/404|Failed to load/.test(m.text()))errs.push(m.text())})};watch(p);p.setDefaultTimeout(5000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const setup=()=>{commit(()=>{buildSheet({size:'A4P',scale:1,fields:{title:'施工区分'}});const sy=(k,t,n,x,y,o={})=>{const id=ktAddSym({k,t,n},{x,y});Object.assign(ENT(id),o);return id};
const h=sy('s','02','制御器',140,220,{lb:'制御器',at:'r'}),e=sy('box','E','電気錠',40,240),q1=sy('box','QR','QRリーダー',70,200,{lb:'入室側'}),q2=sy('box','QR','QRリーダー',70,175,{lb:'退室側'}),f=sy('box','火','火災報知器',140,255,{at:'r'});
const w=(a,b,c,o={})=>{const id=nid('e');doc.ents[id]={id,type:'wire',a:ENT(a).p,b:Array.isArray(b)?addPt(b[0],b[1],{anno:true}):ENT(b).p,sa:true,...(Array.isArray(b)?{}:{sb:true}),...(c?{w:c}:{}),...o,layer:'L0'};if(Array.isArray(b))ktFollow(ENT(id).b,ENT(a).p)};
w(h,e,'c3');w(h,q1,'c3');w(h,q2,'c3');w(h,f,'c4');w(h,[160,205],'',{to:'AC100V'});addText(addPt(20,260,{anno:true}),'開き扉（建築工事）',3)});fitView()};
await p.evaluate(setup);
const S=(x,y)=>p.evaluate(([x,y])=>{const r=cv.getBoundingClientRect(),q=toS({x,y});return [q.x+r.left,q.y+r.top]},[x,y]);const click=async(x,y,o)=>{const q=await S(x,y);await p.mouse.move(q[0],q[1],{steps:2});await p.mouse.click(q[0],q[1],o)};
const kb=()=>p.evaluate(()=>Object.values(doc.ents).filter(e=>isKt(e)||e.str==='開き扉（建築工事）').map(e=>(e.t||e.to||e.w||e.str||e.type)+':'+(e.kb||'')).join(' '));
const run=id=>p.evaluate(id=>runRibbon(RIBBON.find(g=>g.group==='系統図').items.find(i=>i.id===id)),id);
A.equal(await p.evaluate(()=>printColor().on),false);
// 塗る: システム → QR を 1 つ押すと 2 つとも、制御器
await run('ktkb');A.equal(await p.locator('#kt-bar .kt-k button').count(),4);await p.click('#kt-bar [data-k=k3]');await click(70,200);await click(140,220);
await p.click('#kt-bar [data-k=k1]');await click(40,240);await click(30,261);
await p.click('#kt-bar [data-k=k2]');await click(140,255);await click(160,206.4);const w3=await p.evaluate(()=>{const e=Object.values(doc.ents).find(e=>e.w==='c3'),r=ktRoutes().get(e.id).pts;return [(r[0].x+r[1].x)/2,(r[0].y+r[1].y)/2]});await click(...w3);const w4=[140,240];await click(...w4);
console.log(await kb());A.equal(await kb(),'02:k3 E:k1 QR:k3 QR:k3 火:k2 c3:k2 c3:k2 c3:k2 c4:k2 AC100V:k2 開き扉（建築工事）:k1');A.equal(await p.locator('#kt-bar .kt-own').count(),0);await p.screenshot({path:D+'r5ba.png'});
// まとめてを外すと 1 つだけ・元に戻す
await p.uncheck('#kt-bar .ck input');await p.click('#kt-bar [data-k=""]');await click(70,200);A.equal((await kb()).match(/QR:k3/g).length,1);A(/記号 1 個/.test(await p.innerText('#kt-bar')));await p.keyboard.press('Control+z');A.equal((await kb()).match(/QR:k3/g).length,2);await p.check('#kt-bar .ck input');
await p.keyboard.press('Escape');A.equal(await p.evaluate(()=>tool.name),'select');
// 表・凡例
await run('ktwork');await click(5,135);let rows=await p.evaluate(()=>ktWorkRows(Object.values(doc.ents).find(e=>e.type==='work')).map(r=>r.s+':'+[...r.k]));console.log(rows);A.equal(rows.length,6);A(rows.includes('電気錠　手配・取付・結線・調整:k1')&&rows.includes('各種配管・配線工事:k2')&&rows.includes('電源（AC100V）　手配・設置:k2'));
await run('ktleg');await click(5,80);
// 行を足す・直す・消す
const wid=await p.evaluate(()=>Object.values(doc.ents).find(e=>e.type==='work').id);await p.evaluate(i=>ktEdit(i),wid);await p.click('.kt-add');await p.locator('.kt-cl .kt-c').last().locator('[data-f=s]').fill('通電金具　枠側結線');await p.locator('.kt-cl .kt-c').last().locator('[type=checkbox]').nth(2).check();A(await p.locator('.kt-cl .kt-c').first().locator('[type=checkbox]').first().isDisabled());
await p.locator('.kt-cl .kt-c').nth(0).locator('[data-f=s]').fill('ALLIGATE制御器　手配・取付');await p.locator('.kt-cl .kt-c').nth(3).locator('.x').click();await p.locator('.kt-cl .kt-c').last().locator('.up').click();await p.screenshot({path:D+'r5bb.png'});await p.click('#new-dlg .ok');
rows=await p.evaluate(i=>ktWorkRows(ENT(i)).filter(r=>!r.off).map(r=>r.s+':'+[...r.k]),wid);console.log(rows);A.equal(rows.length,6);A.equal(rows[0],'ALLIGATE制御器　手配・取付:k3');A.equal(rows[4],'通電金具　枠側結線:k3');
await p.evaluate(()=>{sel.clear();redraw()});await p.waitForTimeout(60);await p.screenshot({path:D+'r5bc.png'});
// 図の色を変えると表の印も変わる（選んでから区分を押す）
await p.evaluate(()=>{sel=new Set(['e:'+Object.values(doc.ents).find(e=>e.t==='E').id])});await run('ktkb');A(/選んだ 1 個/.test(await p.innerText('#kt-bar')));await p.click('#kt-bar [data-k=k3]');rows=await p.evaluate(i=>ktWorkRows(ENT(i)).map(r=>r.s+':'+[...r.k]),wid);A(rows.includes('電気錠　手配・取付・結線・調整:k3'));
// 区分を足す・使っているものは消せない・右クリックで変える
await p.click('.kt-ed');A(await p.locator('.kt-cl .x').first().isDisabled());await p.click('.kt-add');await p.locator('.kt-cl .kt-c').last().locator('input').fill('鍵');await p.screenshot({path:D+'r5bd.png'});await p.click('#new-dlg .ok');A.equal(await p.locator('#kt-bar .kt-k button').count(),5);await p.keyboard.press('Escape');await p.evaluate(()=>setTool('select'));
await click(40,240,{button:'right'});await p.locator('#pop-menu .chip:text-is("鍵")').click();const kid=await p.evaluate(()=>ktKinds()[3].id);A((await kb()).includes('E:'+kid));
// 印刷は最初から色つき、黒も選べる。DXF に色番号
A.equal(await p.evaluate(()=>printColor().on),true);const svg=await p.evaluate(()=>[buildPrintSVG(printLayout(),{on:true}),buildPrintSVG(printLayout(),{on:false})]);A(svg[0].includes('#1c5fd4')&&svg[0].includes('#2f9e44')&&!/NaN|undefined/.test(svg[0]));A(!svg[1].includes('#1c5fd4')&&(svg[1].match(/〇/g)||[]).length===(svg[0].match(/〇/g)||[]).length);require('fs').writeFileSync(D+'r5b.svg',svg[0]);
await p.evaluate(()=>printDialog());A(await p.isChecked('[name=ink][value="1"]'));await p.evaluate(()=>closeNewDialog());
const dx=await p.evaluate(()=>{const u=exportDXF({textH:2.5,dims:true}).text||new TextDecoder('shift_jis').decode(exportDXF({textH:2.5,dims:true}).buffer);const l=u.split(/\r\n/);let bad=0,n={};for(let i=0;i+1<l.length;i+=2){if(!/^\s*\d+$/.test(l[i]))bad++;if(l[i].trim()==='62')n[l[i+1]]=(n[l[i+1]]||0)+1}return [bad,n]});console.log(JSON.stringify(dx));A(dx[0]===0&&dx[1]['5']>5&&dx[1]['3']>3);
// 別タブへコピー: 区分「鍵」も・表の行も。保存と再読込
const wk=await p.evaluate(i=>JSON.stringify(ktWorkRows(ENT(i)).map(r=>[r.s,[...r.k].map(k=>ktKind(k).n)])),wid);await p.evaluate(()=>{selectAll();copySel();newTab();pasteClip()});await p.mouse.move(600,500);await p.keyboard.press('Enter');A.equal(await p.evaluate(()=>JSON.stringify(ktWorkRows(Object.values(doc.ents).find(e=>e.type==='work')).map(r=>[r.s,[...r.k].map(k=>ktKind(k).n)]))),wk);A.equal(await p.evaluate(()=>ktKinds().map(k=>k.n).join()),'建築,電気,システム,鍵');
await p.evaluate(()=>switchTab(0));const before=await p.evaluate(()=>JSON.stringify(doc));await p.waitForTimeout(700);await p.reload();await p.waitForTimeout(400);A.equal(await p.evaluate(()=>JSON.stringify(doc)),before);
// 組で増やしても色が付いてくる・表は動かせる
await p.evaluate(()=>{sel=new Set(['e:'+Object.values(doc.ents).find(e=>e.t==='E').id]);ktDupAct()});await p.click('#kt-bar .ok');A.equal((await kb()).match(new RegExp('E:'+kid,'g')).length,2);await p.keyboard.press('Control+z');
await p.setContent('<style>body{margin:0}svg{width:210mm;height:297mm}</style>'+svg[0]).catch(()=>{});await p.setViewportSize({width:794,height:1123});await p.screenshot({path:D+'r5be.png'});errs.splice(0,errs.length,...errs.filter(e=>!/clientWidth/.test(e)));
const m=await(await b.newContext({...devices['iPhone 13']})).newPage();watch(m);await m.goto('http://localhost:8123/cad/');await m.waitForTimeout(300);await m.evaluate(setup);await m.evaluate(()=>{commit(()=>{for(const e of Object.values(doc.ents))if(e.type==='sym')e.kb='k2';const id='W';doc.ents[id]={id,type:'work',p:addPt(5,130,{anno:true}),wd:170,layer:'L0'}});setTool('ktkb')});await m.screenshot({path:D+'r5bf.png'});await m.evaluate(()=>ktEdit('W'));await m.screenshot({path:D+'r5bg.png'});A(await m.evaluate(()=>{const f=$('form.kt'),r=$('#ribbon');return f.scrollWidth<=f.clientWidth&&r.scrollWidth<=r.clientWidth}));
A.deepEqual(errs,[]);console.log('ok');await b.close()})().catch(e=>{console.log(String(e.stack).split('\n').slice(0,14).join('\n'));process.exit(1)})
