const {chromium}=require('playwright');const A=require('assert');const D=((process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1500,height:950}});p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
await p.evaluate(()=>{window.put=(a,b,mir)=>{doc=newDoc();for(const [id,at] of [[a,{x:200,y:100}],[b,null]]){const t=templateById(id),A=templateById(a).lock.main.at(-1).y,q=at||{x:200,y:100+A-t.lock.main.at(-1).y};doc.curLayer=layerByName(t.layer,freeLayerColor()).id;buildTemplate(t,{at:q});}cleanup();solveAll();};});
// 全部の組: 自動の寸法で作れて、描いた図の拘束が正しいか
const r=await p.evaluate(()=>{const ids=CASE_TPL.map(t=>t.id),out=[];for(const a of ids)for(const b of ids){if(a===b)continue;put(a,b);const L=findLocks(),o=L.find(l=>l.t.id===a),n=L.find(l=>l.t.id===b);if(!o||!n){out.push([a,b,'見つからない']);continue;}
const v=ownAuto(o,n),t=ownTemplate(v,o,n),at={x:n.x-v.ax,y:ownLow(n)-v.ay},c=ownCheck(v,t,at,o,n);doc.curLayer=layerByName('x',3).id;const k0=Object.keys(doc.cons).length;reanalyze();const r0=analysis.redundant,d0=analysis.dof;buildTemplate(t,{at});const ok=solveAll();reanalyze();
out.push([a.slice(4)+'>'+b.slice(4),v.W+'x'+v.H,'gap '+ownGap(v,o,n).toFixed(1),'err '+c.err.join(),c.care.join('・'),ok&&analysis.redundant===r0?'':'拘束NG '+(analysis.redundant-r0),'dof+'+(analysis.dof-d0)])}return out});
const bad=r.filter(x=>x[3]!=='err '||x[5]||x[6]!=='dof+2'||/はみ出/.test(x[4]));console.log(r.length,'組 NG',bad.length);bad.slice(0,20).forEach(x=>console.log(x.join(' | ')));
r.filter(x=>/^(LA>AU|AU>LA|LA>6AU|HM>LA|DA>LA|DA>ALN|LA>TK5LT)$/.test(x[0])).forEach(x=>console.log(x.join(' | ')));
// 画面
await p.evaluate(()=>{put('caseLA','caseAU');renderLayers();reanalyze();fitView()});await p.click('text=おすすめエスカ');p.setDefaultTimeout(5000);await p.click('#tidy-opts [data-own="1"]');await p.waitForTimeout(200);await p.screenshot({path:D+'r41a.png'});
const f=(k)=>p.inputValue(`[data-n="${k}"]`);const g0=[+await f('W'),+await f('gap'),+await f('H'),+await f('ay')];
await p.fill('[data-n="W"]',String(g0[0]+10));A.equal(+await f('gap'),g0[1]-5);await p.fill('[data-n="H"]','60');A(await p.isDisabled('.go'));await p.fill('[data-n="H"]','');A(await p.isDisabled('.go'));
await p.click('.own-auto');A.deepEqual([+await f('W'),+await f('gap'),+await f('H'),+await f('ay')],g0);A(!await p.isDisabled('.go'));
await p.fill('[data-n="seat"]','-5');await p.waitForTimeout(100);await p.fill('[data-n="seat"]','0');A(!await p.isDisabled('.go'));await p.fill('[data-n="seat"]','80');await p.waitForTimeout(100);await p.screenshot({path:D+'r41d.png'});await p.fill('[data-n="gap"]','-3');A(/はみ出す/.test(await p.innerText('.own-s')));await p.click('.own-auto');
await p.check('[data-c="tap"]');await p.click('#tidy-opts .go');await p.waitForTimeout(300);
console.log(await p.evaluate(()=>[doc.layers.map(l=>l.name),sel.size,tool.name,analysis.redundant||0]));await p.screenshot({path:D+'r41b.png'});
await p.keyboard.press('Control+z');A.equal(await p.evaluate(()=>doc.layers.length),3);
await p.click('text=おすすめエスカ');A.equal(await p.locator('.own').count(),0);await p.click('#tidy-opts [data-own="1"]');await p.click('#tidy-opts [data-p="1,0"]');await p.waitForTimeout(150);await p.screenshot({path:D+'r41c.png'});await p.keyboard.press('Escape');
console.log('ok');await b.close()})().catch(e=>{console.log(e.message.slice(0,500));process.exit(1)})
