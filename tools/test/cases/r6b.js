// 練習: この手順をやり直す・前の手順へ
const {chromium}=require('playwright'),A=require('assert'),D=(process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/';(async()=>{const b=await chromium.launch(),er=[];const p=await(await b.newContext({viewport:{width:1300,height:850}})).newPage();p.on('pageerror',e=>er.push(e.message));p.setDefaultTimeout(4000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);const E=(f,a)=>p.evaluate(f,a);
const start=(id)=>E(id=>startLesson(LESSONS.findIndex(l=>l.id===id)),id),redo=p.locator('#lesson [data-l=redo]'),prev=p.locator('#lesson [data-l=prev]'),W=()=>p.waitForTimeout(700),st=async()=>(await p.innerText('#lesson header span')).trim(),n=()=>E(()=>Object.values(doc.ents).filter(e=>!entLayer(e).frame).map(e=>e.type==='sym'?e.n+(e.lb||''):e.type+(e.to||'')).join('|')),now=()=>p.innerText('#lesson .ls-now'),snap=()=>E(()=>JSON.stringify(doc));
await start('k1');await W();A.equal(await redo.isDisabled(),true);A.equal(await prev.isDisabled(),true);
const sym=async(t,x,y)=>{await E(([t,x,y])=>commit(()=>ktAddSym(KT_SYMS.flatMap(g=>g.items).find(q=>q.n===t),{x,y})),[t,x,y]);await W()};
await sym('電気錠制御盤',0,40);A.equal(await st(),'2 / 8');
// 手順の始め: 図は変わらず、前の手順にも戻らない
await p.click('.rbtn[data-id=ktsym]');await W();A.equal(await redo.isDisabled(),false);await redo.click();A.equal(await st(),'2 / 8');A.equal(await n(),'電気錠制御盤');A.equal(await redo.isDisabled(),true);
// 間違えて 2 つ置いた → 1 回で手順の始めに
await sym('自動扉',-20,5);await sym('センサー',20,5);await p.screenshot({path:D+'r6b1.png'});await redo.click();A.equal(await n(),'電気錠制御盤');A.equal(await st(),'2 / 8');await p.click('.rbtn[data-id=ktsym]');await W();A.match(await now(),/「電気錠」を押す/);
await sym('電気錠',-20,5);await sym('カードリーダー',20,5);A.equal(await st(),'4 / 8');
const wire=(a,b,o)=>E(([a,b,o])=>{commit(()=>{const id=nid('e'),A=lsKt(a)[0].p;doc.ents[id]={id,type:'wire',a:A,sa:true,layer:doc.curLayer,...(b?{b:lsKt(b)[0].p,sb:true}:{b:addPt(40,40,{anno:true})}),...o}})},[a,b,o]).then(W);
await wire('電気錠制御盤','電気錠',{w:'c1'});await wire('電気錠制御盤','カードリーダー',{w:'c2'});await wire('電気錠制御盤',null,{to:'AC100V'});A.equal(await st(),'7 / 8');const s7=await snap();
// いただいた場面: 名前を「通用」と間違えて次へ進んだ。やり直すでは戻らず、「前の手順へ」で名前の手順の始めへ
await E(()=>commit(()=>{lsKt('電気錠')[0].lb='通用'}));await W();A.equal(await st(),'8 / 8');const s8=await snap();
await E(()=>{sel.add('e:'+lsKt('電気錠')[0].id);redraw()});await W();await redo.click();A.equal(await st(),'8 / 8');A.equal(await snap(),s8);
await prev.click();A.equal(await st(),'7 / 8');A.equal(await snap(),s7);A.equal(await E(()=>tool.name+sel.size),'select0');
// 続けて前へ・画面が開いたままでも
await prev.click();A.equal(await st(),'6 / 8');await prev.click();A.equal(await st(),'5 / 8');
// 引きかけでやり直す
await E(()=>{setTool('ktwire');const q=toS(lsKtAt('電気錠制御盤'));tool.down({button:0},q.x,q.y);tool.up({button:0},q.x,q.y)});A.equal(await E(()=>tool.n),1);await W();await redo.click();A.equal(await E(()=>tool.name),'select');A.equal(await st(),'5 / 8');
// Ctrl+Z で前の手順に戻ったあとも、つじつまが合う
await p.keyboard.press('Control+z');await W();A.equal(await st(),'4 / 8');A.equal(await redo.isDisabled(),true);A.equal((await n()).split('|').length,3);
await prev.click();await prev.click();await prev.click();A.equal(await st(),'1 / 8');A.equal(await n(),'');A.equal(await prev.isDisabled(),true);await p.click('.rbtn[data-id=ktsym]');await W();A.match(await now(),/「電気錠制御盤」を押す/);
// 完成のあとも、最後の手順をやり直せる
await start('k2');await W();A.equal(await redo.isDisabled(),true);const k0=await snap();
await E(()=>{window.L=lesson.l.steps.map(x=>x.ok);lesson.l.steps.forEach((x,i)=>{x.ok=()=>undoStack.length>i})});for(let i=0;i<4;i++)await sym('自動扉',60+i*20,0);A.match(await p.innerText('#lesson'),/できました/);await p.screenshot({path:D+'r6b2.png'});A.equal(await redo.count(),0);await prev.click();A.equal(await st(),'4 / 4');await prev.click();await prev.click();await prev.click();A.equal(await st(),'1 / 4');A.equal(await snap(),k0);
// 作図線モードのまま始めても、切ってから始まる
await E(()=>{lesson.l.steps.forEach((x,i)=>{x.ok=L[i]});settings.construction=true;updateRibbon()});await start('b').catch(()=>{});await E(()=>startLesson(0));A.equal(await E(()=>settings.construction),false);
A.deepEqual(er,[]);console.log('ok');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
