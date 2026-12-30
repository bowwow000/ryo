const {chromium}=require('playwright');const A=require('assert');const D=((process.env.LSC_WORK||'/tmp/lsc-test')+'/shots/');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1500,height:900}});p.setDefaultTimeout(5000);p.on('pageerror',e=>{console.log('E',e.message);process.exitCode=1});await p.goto('http://localhost:8123/cad/');await p.waitForTimeout(400);
const scr=(x,y)=>p.evaluate(([x,y])=>{const s=toS({x,y}),r=cv.getBoundingClientRect();return [r.left+s.x,r.top+s.y]},[x,y]);
const click=async(x,y,o)=>{await p.mouse.move(...await scr(x,y));const m=o&&o.shift;if(m)await p.keyboard.down('Shift');await p.mouse.down();await p.mouse.up();if(m)await p.keyboard.up('Shift')};
const drag=async(x,y,dx,dy)=>{await p.mouse.move(...await scr(x,y));await p.mouse.down();await p.mouse.move(...await scr(x+dx/2,y+dy/2),{steps:3});await p.mouse.move(...await scr(x+dx,y+dy),{steps:3});await p.mouse.up()};
const toast=()=>p.textContent('#toast'),pos=()=>p.evaluate(()=>({p:Object.fromEntries(Object.entries(doc.pts).map(([k,v])=>[k,[v.x,v.y]])),r:Object.values(doc.ents).filter(e=>e.type==='circle').map(e=>e.r)}));
// 原点にくっついた寸法つきの四角・円・文字・ハッチ と、外の円
await p.evaluate(()=>{doc=newDoc();const a='O',b=addPt(80,0),c=addPt(80,50),d=addPt(0,50),k=addPt(30,20);const l=[addLine(a,b),addLine(b,c),addLine(c,d),addLine(d,a)];window.L=l;addCon({type:'hor',e:l[0]});addCon({type:'ver',e:l[1]});addCon({type:'hor',e:l[2]});addCon({type:'ver',e:l[3]});window.W1=addCon({type:'hdist',p:a,q:b,s:1,v:80,pos:{t:0,h:-10}});window.C1=addCircle(k,8);window.DI=addCon({type:'dia',e:C1,v:16});const t=addPt(20,40,{anno:true});doc.ents.T={id:'T',type:'text',p:t,str:'文字',h:5,layer:doc.curLayer};window.C2=addCircle(addPt(160,20),12);cleanup();solveAll();reanalyze();fitView();view.s*=.7;redraw();updateRibbon()});
const sig=await p.evaluate(()=>JSON.stringify([analysis.dof,analysis.redundant]));
A(await p.$eval('[data-id=select]',b=>b.classList.contains('active')));await p.click('[data-id=line]');A(!await p.$eval('[data-id=select]',b=>b.classList.contains('active')));await p.click('[data-id=select]');A.equal(await p.evaluate(()=>tool.name),'select');
await p.click('[data-id=group]');A(/2 つ以上/.test(await toast()));await p.click('[data-id=ungroup]');A(/先に/.test(await toast()));
// 囲んでまとめる
{const [x0,y0]=await scr(-15,60),[x1,y1]=await scr(95,-15);await p.mouse.move(x0,y0);await p.mouse.down();await p.mouse.move(x1,y1,{steps:4});await p.mouse.up();}
await p.keyboard.press('Control+g');console.log(await toast());A(/原点から切り離しました/.test(await toast()));A.equal(await p.evaluate(()=>analysis.dof),2+3);
A(!/冗長/.test(await p.innerText('#st-dof')));await p.keyboard.press('Escape');A.equal(await p.evaluate(()=>sel.size),0);await click(60,50);A.equal(await p.evaluate(()=>[...sel].filter(k=>k[0]==='e').length),6);await p.waitForTimeout(100);await p.screenshot({path:D+'g1.png'});
// 動かす: 形はそのまま
let a=await pos();await drag(60,50,25,15);let z=await pos();const d=Object.keys(a.p).filter(k=>k!=='O').map(k=>[+(z.p[k][0]-a.p[k][0]).toFixed(3),+(z.p[k][1]-a.p[k][1]).toFixed(3)]);const mv=d.filter(v=>v[0]);A.equal(mv.length,6);A(mv.every(v=>Math.abs(v[0]-mv[0][0])<1e-3&&Math.abs(v[1]-mv[0][1])<1e-3&&Math.abs(v[0]-25)<1&&Math.abs(v[1]-15)<1));A.deepEqual(a.r,z.r);
// 円をつかんでも大きさは変わらず動く
await p.keyboard.press('Escape');{const c=await p.evaluate(()=>{const e=ENT(C1),c=PT(e.c);return [c.x+e.r*.7071,c.y+e.r*.7071]});await drag(...c,-25,-15);const q=await pos();A.deepEqual(q.r,a.r)}
// 中の寸法: 注記 → 解除して変える
const dimAt=async id=>{const s=await p.evaluate(id=>{const s=toS(dimGeom(doc.cons[id],px(1)).text),r=cv.getBoundingClientRect();return [r.left+s.x,r.top+s.y]},id);return s};
await p.mouse.dblclick(...await dimAt(await p.evaluate(()=>W1)));await p.waitForTimeout(200);console.log(await p.innerText('#pop-menu'));A(/グループを解除すると変えられます/.test(await p.innerText('#pop-menu')));A.equal(await p.$('#dim-edit'),null);await p.screenshot({path:D+'g2.png'});
await p.click('#pop-menu button:has-text("やめる")');A(await p.evaluate(()=>!!entGrpId(L[0])));
await p.keyboard.press('d');await p.mouse.move(...await dimAt(await p.evaluate(()=>DI)));await p.mouse.down();await p.mouse.up();await p.waitForTimeout(150);A(/グループ/.test(await p.innerText('#pop-menu')));await p.click('#pop-menu button.main');await p.waitForTimeout(150);A(await p.$('#dim-edit'));await p.fill('#dim-edit','20');await p.press('#dim-edit','Enter');A(Math.abs(await p.evaluate(()=>ENT(C1).r)-10)<1e-6);
await p.keyboard.press('Control+g');A(await p.evaluate(()=>entGrpId(C1)&&entGrpId(C1)===entGrpId(L[0])&&entGrpId('T')===entGrpId(C1)));
// 外との寸法・拘束は付けられて、形を保って動く
{const r=await p.evaluate(()=>{const g=ENT(C1).c,q=ENT(C2).c,v=PT(q).x-PT(g).x;let id;const w0=PT(ENT(L[0]).b).x-PT(ENT(L[0]).a).x;const ok=commit(()=>{id=addCon({type:'hdist',p:g,q,s:1,v,pos:{t:0,h:40}})},{check:true});return [ok,dimBlock(doc.cons[id]),setDimValue(id,v+13),PT(q).x-PT(g).x-v,PT(ENT(L[0]).b).x-PT(ENT(L[0]).a).x-w0]});A(r[0]&&!r[1]&&r[2]);A(Math.abs(r[3]-13)<1e-6&&Math.abs(r[4])<1e-6)}
// 中どうしの拘束は理由を出す
{await p.keyboard.press('Escape');const m=await p.evaluate(()=>{sel.clear();setTool('con','equal');const mid=(i)=>{const e=ENT(i),s=toS({x:PT(e.a).x*.7+PT(e.b).x*.3,y:PT(e.a).y*.7+PT(e.b).y*.3});return s};for(const i of [L[0],L[1]]){const s=mid(i);tool.down({button:0},s.x,s.y)}return document.querySelector('#toast').textContent});console.log(m);A(/解除/.test(m));await p.keyboard.press('Escape');await p.keyboard.press('Escape')}
// コピーは別のグループ
A(await p.evaluate(()=>{const b=entGrpId(L[0]);const n=insertClip(extract(groupKeys(b).filter(k=>k[0]==='e').map(k=>k.slice(2))),0,150);const g=new Set(n.map(entGrpId));const ok=g.size===1&&![...g].includes(null)&&![...g].includes(b);window.G2=[...g][0];window.G1=b;return ok}));
// グループのグループ → 解除で中のグループに戻る
A.deepEqual(await p.evaluate(()=>{sel.clear();for(const g of [G1,G2])for(const k of groupKeys(g))sel.add(k);const r=[groupSel()];const o=entGrpId(L[0]);r.push(o!==G1,entGrpId(L[0])===[...new Set([...sel].map(keyGroup))][0]);ungroupSel();r.push(entGrpId(L[0])===G1);return r}),[true,true,true,true]);
// 保存 → 読み直し、元に戻す
await p.evaluate(()=>{sel.clear();redraw()});await p.reload();await p.waitForTimeout(500);A(await p.evaluate(()=>Object.values(doc.pts).filter(q=>q.grp).length>=6));
// 右クリック
{const [x,y]=await p.evaluate(()=>{fitView();const e=Object.values(doc.ents).find(e=>e.type==='line'&&entGrpId(e.id)&&Math.abs(PT(e.a).x-PT(e.b).x)>50);const s=toS({x:PT(e.a).x*.3+PT(e.b).x*.7,y:PT(e.a).y}),r=cv.getBoundingClientRect();return [r.left+s.x,r.top+s.y]});await p.mouse.click(x,y,{button:'right'});const t=await p.innerText('#pop-menu');A(/グループ/.test(t)&&/解除/.test(t));await p.click('#pop-menu .chip:text-is("解除")');A(/解除しました/.test(await toast()))}
// 錠ケースのテンプレート: まとめて解いても、上下のつながり・自由度は元どおり
{const r=await p.evaluate(()=>{doc=newDoc();buildTemplate(templateById('caseLA'),{at:{x:50,y:50}});cleanup();solveAll();reanalyze();const o=[[analysis.dof,analysis.redundant]];sel.clear();selectAll();groupSel();o.push([analysis.dof,analysis.redundant]);const c=Object.values(doc.cons).filter(c=>isDim(c)&&!c.ref);o.push(c.every(dimBlock));ungroupSel();o.push([analysis.dof,analysis.redundant],Object.values(doc.pts).some(q=>q.bk||q.grp||q.up));return o});console.log(JSON.stringify(r));A.deepEqual(r[0],r[3]);A.equal(r[1][0],2);A(r[2]&&!r[4])}
// スマホ・3D のスケッチ
await p.setViewportSize({width:390,height:780});await p.waitForTimeout(200);await p.screenshot({path:D+'g3.png'});await b.close()})()
