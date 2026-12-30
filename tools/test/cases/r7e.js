// 0.64.1: Esc で「選択」に戻る（どの道具でも・入力の印がどこにあっても）
const {chromium}=require('playwright');const A=require('assert');(async()=>{const b=await chromium.launch();const errs=[];
const open=async()=>{const p=await(await b.newContext({viewport:{width:1400,height:900}})).newPage();p.on('pageerror',e=>errs.push(e.message));p.setDefaultTimeout(4000);await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
await p.evaluate(()=>{commit(()=>{buildSheet({size:'A4',scale:1,fields:{title:'t'}});const S=(n,x,y)=>ktAddSym(KT_SYMS.flatMap(g=>g.items).find(q=>q.n===n),{x,y});S('電気錠制御盤',110,165);window.E1=S('電気錠',150,125)});fitView()});return p};
const p=await open(),E=(f,a)=>p.evaluate(f,a),cur=()=>E(()=>tool.name),esc=async()=>{let n=0;while(n<4&&await cur()!=='select'){await p.keyboard.press('Escape');n++}return n};
const T=[['ktsym'],['ktwire'],['ktkb'],['ktdup'],['ktleg'],['ktwork'],['line'],['rect'],['rect',true],['circle'],['arc'],['point'],['text'],['hatch'],['dim'],['trim'],['offset'],['fillet'],['mirror'],['con','hv'],['move'],['measure'],['image'],['tidy']];
const go=([n,a])=>E(([n,a])=>{if($('#new-dlg'))closeNewDialog();setTool('select');sel=new Set(['e:'+E1]);if(n==='ktdup')ktDupAct();else if(n==='move')setTool(n);else{sel.clear();setTool(n,a)}},[n,a]);
for(const t of T){await go(t);A.equal(await cur(),t[0],t+' が始まらない');A.equal(await esc(),1,t+' は Esc 1 回で戻らない');
 // 右の欄（文字の高さ・ホイール）に入力の印が残っていても
 for(const s of ['#wheel-set select','#palette input[type=number]']){await go(t);const f=p.locator(s).first();await f.focus();A.equal(await E(()=>document.activeElement!==document.body&&document.activeElement!==cv),true,s);A.equal(await esc(),1,t+' '+s)}
 // 1 か所押したあと（描きかけ）は、2 回までに戻る
 await go(t);await p.mouse.move(620,420);await p.mouse.click(620,420);A((await esc())<=2,t+' 描きかけ')}
// 記号の欄で選んで、置く前と、置いたあと
await go(['ktsym']);await p.locator('#kt-bar button',{hasText:'出入管理装置'}).first().click();await p.mouse.move(700,400);await p.keyboard.press('Escape');A.equal(await cur(),'select');A.equal(await p.locator('#kt-bar').count(),0);const n0=await E(()=>Object.keys(doc.ents).length);await p.mouse.click(700,400);A.equal(await E(()=>Object.keys(doc.ents).length),n0,'戻ったあとに置けてしまう');
// 欄に打ちかけなら、まず元の値に戻る
await go(['line']);const f=p.locator('#palette input[type=number]').first(),v0=await f.inputValue();await f.focus();await p.keyboard.type('9');await p.keyboard.press('Escape');A.equal(await f.inputValue(),v0);A.equal(await cur(),'line');await p.keyboard.press('Escape');A.equal(await cur(),'select');
// 選んでいる図形も外れる
await E(()=>{sel=new Set(['e:'+E1])});await p.keyboard.press('Escape');A.equal(await E(()=>sel.size),0);
A.deepEqual(errs,[]);console.log('ok');await b.close()})().catch(e=>{console.error(e);process.exit(1)});
